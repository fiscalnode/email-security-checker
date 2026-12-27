'use strict';

const policyCheck = (() => {
  // RFC 9989 sections 4.10 and 4.10.1. After the exact name, keep at most seven labels.
  function targets(domain) {
    const labels = domain.split('.');
    const names = [domain];
    for (let n = Math.min(7,labels.length - 1); n > 0; n--) names.push(labels.slice(-n).join('.'));
    return names;
  }

  function parse(value) {
    const parts = value.split(';');
    if (!/^[vV][ \t]*=[ \t]*DMARC1[ \t]*$/.test(parts.shift())) return null;
    const tags = new Map();
    const repeated = new Set();
    for (const part of parts) {
      const pair = part.trim().match(/^([a-z]+)\s*=\s*(.*)$/i);
      if (!pair) continue;
      const key = pair[1].toLowerCase();
      if (tags.has(key)) repeated.add(key);
      tags.set(key,pair[2].toLowerCase());
    }
    return {tags,repeated};
  }

  function reporting(value) {
    return value?.split(',').some(item => {
      const uri = item.trim().replace(/!\d+[kmgt]?$/,'');
      if (/\s|%(?![0-9a-f]{2})/.test(uri)) return false;
      if (uri.startsWith('mailto:')) return /^mailto:[^@?]+@[^@?]+(?:\?.*)?$/.test(uri);
      try { return Boolean(new URL(uri).protocol); } catch { return false; }
    }) || false;
  }

  const guidance = 'Identify all legitimate senders and review reports before tightening the policy in stages.';
  const actions = {
    none:'monitor only, without asking for messages to be blocked',
    quarantine:'treat messages as suspicious, often by moving them to junk',
    reject:'reject messages'
  };

  async function dmarc(domain,lookup,exists = true) {
    const evidence = [];
    const duplicates = [];
    const finish = result => {
      if (duplicates.length) {
        result.state = 'problem';
        result.found = 'Multiple policies at ' + duplicates.join(', ') + ' are ignored. ' + result.found;
        result.next = 'Ask your provider to consolidate the duplicate records. ' + guidance;
      }
      return {...result,details:evidence.join('\n\n')};
    };
    let selected;
    for (const name of targets(domain)) {
      const owner = '_dmarc.' + name;
      const answer = await lookup(owner,'TXT');
      const policies = answer.records.map(row => parse(row.value)).filter(Boolean);
      evidence.push(owner + '\n' + (answer.records.map(row => row.raw).join('\n') || answer.state));
      if (answer.state === 'unknown') return finish({
        state:'unknown',retry:true,found:"We couldn't check this.",
        why:'A lookup failed, so we can’t confirm the policy that applies.',next:'Retry in a moment. Leave your settings unchanged.'
      });
      if (policies.length > 1) {
        duplicates.push(name);
        continue;
      }
      if (!policies.length) continue;
      const candidate = {...policies[0],name};
      const psd = candidate.tags.get('psd');
      if (name === domain || psd === 'n') {
        selected = candidate;
        break;
      }
      if (psd === 'y') {
        // A suffix policy is a fallback only if the organisation directly below has none.
        if (selected?.name.split('.').slice(1).join('.') !== name) selected = candidate;
        break;
      }
      selected = candidate;
    }
    if (!selected) return finish({
      state:'improve',absent:true,found:'We found no applicable policy for the visible sender address.',
      why:'Recipients have no instructions from this domain about messages that fail authentication.',
      next:'Ask your provider about starting with monitoring. ' + guidance
    });

    const {tags,repeated,name} = selected;
    const inherited = name !== domain;
    const source = inherited ? 'Inherited from ' + name + '. ' : 'Published for this domain. ';
    const reports = reporting(tags.get('rua'));
    const reportText = reports ? ' Summary reports are requested.' : tags.has('rua')
      ? ' We couldn’t confirm a reporting address.' : ' No summary reports are requested.';
    const old = ['pct','rf','ri'].filter(key => tags.has(key));
    const legacy = old.length ? ' Outdated settings (' + old.join(', ') + ') may still affect older receivers.' : '';
    if (['p','sp','np','t','psd','rua'].some(k => repeated.has(k))) return finish({
      state:'unknown',found:source+'A policy setting appears more than once.',
      why:'The intended behaviour is unclear.',next:'Ask your provider to check the repeated setting.'
    });
    const invalid = ['p','sp','np'].some(k => tags.has(k) && !Object.hasOwn(actions,tags.get(k)));
    if (invalid && !reports) return finish({
      state:'problem',found:source+'A policy action is invalid.'+reportText+legacy,
      why:'Recipients cannot apply this policy.',next:'Review the action with your provider. '+guidance
    });
    const primary = tags.get('p') ?? 'none';
    const sub = tags.get('sp') ?? primary;
    const requested = invalid ? 'none' : !inherited ? primary : exists ? sub : tags.get('np') ?? sub;
    const testing = tags.get('t') === 'y';
    const effective = testing ? {reject:'quarantine',quarantine:'none',none:'none'}[requested] : requested;
    const note = invalid ? 'An invalid action falls back to monitoring because reports are requested. '
      : testing ? 'Test mode is on. ' + (requested === 'reject' ? 'Instead of rejection, ' : requested === 'quarantine' ? 'Instead of quarantine, ' : '') : '';
    return finish({
      state:effective === 'none' ? 'improve' : 'good',effective,
      found:source+note+(note.endsWith(', ') ? 'the' : 'The')+' policy asks recipients to '+actions[effective]+'.'+reportText+legacy,
      why:'This applies when a message fails authentication for the address people see. Each recipient decides how to handle it.',
      next:effective === 'none' || testing ? guidance : 'Check that all genuine sending services pass authentication and review delivery reports regularly.'
    });
  }
  return {dmarc};
})();
if (typeof module !== 'undefined') module.exports = policyCheck;

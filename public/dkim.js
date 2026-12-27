'use strict';

const signing = (() => {
  function selectorOf(value, domain) {
    const selector = value.trim().toLowerCase();
    if (selector && (selector.length + domain.length + 12 > 253 ||
        !selector.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part)))) {
      throw Error('Enter just the selector from your email provider, such as selector1.');
    }
    return selector;
  }

  // Import only public keys to read their type and size. No message is verified.
  async function inspect(value) {
    const tags = new Map();
    for (const item of value.trim().replace(/;$/, '').split(';')) {
      const pair = item.trim().match(/^([a-zA-Z][a-zA-Z0-9_]*)\s*=\s*(.*)$/);
      if (!pair || tags.has(pair[1])) return null;
      if (pair[1] === 'v' && (tags.size || pair[2] !== 'DKIM1')) return null;
      tags.set(pair[1],pair[2]);
    }
    if (!tags.has('p')) return null;
    if (!tags.get('p')) return {state:'problem', note:'revoked'};
    if (tags.has('s') && !tags.get('s').split(':').some(service => ['*','email'].includes(service.trim()))) return null;
    const encoded = tags.get('p').replace(/[ \t]/g,'');
    if (encoded.length > 4096 || !/^[a-z0-9+/]+={0,2}$/i.test(encoded)) return null;
    try {
      const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
      const kind = tags.get('k') ?? 'rsa';
      if (kind === 'ed25519') {
        await crypto.subtle.importKey('raw',bytes,'Ed25519',false,['verify']);
        return {state:'good',note:'Ed25519'};
      }
      if (kind !== 'rsa') return null;
      const key = await crypto.subtle.importKey('spki',bytes,
        {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
      const bits = key.algorithm.modulusLength;
      return {state:bits < 1024 ? 'problem' : bits === 1024 ? 'improve' : 'good',note:bits + '-bit RSA'};
    } catch { return null; }
  }

  async function dkim(domain, lookup, custom = '') {
    const selector = selectorOf(custom,domain);
    const selectors = selector ? [selector] : ['selector1','selector2','google','default'];
    const entries = await Promise.all(selectors.map(async label => {
      const name = label + '._domainkey.' + domain;
      const reply = name.length > 253 ? {state:'unknown',records:[]} : await lookup(name,'TXT');
      const aliases = reply.aliases || [];
      const microsoft = aliases.some(host => /\.(onmicrosoft\.com|dkim\.mail\.microsoft)$/i.test(host));
      const key = reply.records.length === 1 ? await inspect(reply.records[0].value) : null;
      const summary = key?.note || (reply.state === 'unknown' ? 'Lookup failed' :
        reply.records.length ? 'Key could not be confirmed' : 'No key found');
      const details = [name, ...aliases.map(host => 'Alias → ' + host), summary,
        ...reply.records.map(r => r.raw)].join('\n');
      return {label, microsoft, key, details, failed:reply.state === 'unknown'};
    }));
    const keys = entries.filter(e => e.key);
    const retry = entries.some(e => e.failed);
    const ms = entries.some(e => e.microsoft);
    const state = ['problem','improve','good'].find(level => keys.some(e => e.key.state === level)) || 'unknown';
    let found = keys.length ? 'Published keys by selector — ' + keys.map(e => e.label + ' (' + e.key.note + ')').join(', ') + '.'
      : 'We couldn’t confirm a signing key under the names checked.';
    if (ms) found += ' We found a Microsoft 365 alias.';
    if (retry) found += " We couldn't check this fully. Retry the lookup.";
    const why = {
      unknown:'There is no public list of key names. Your provider may use a different one.',
      good:'A public key is available. This doesn’t prove that outgoing messages are signed.',
      improve:'A 1024-bit key meets the minimum size, but a larger key is recommended.',
      problem:'A revoked key or one below 1024 bits cannot verify mail under current rules. An old selector may be unused.'
    }[state];
    let next = state === 'unknown' ? 'Ask your provider for the selector used on outgoing mail and try it above.'
      : 'Check a recent outgoing message with your provider to confirm which key is signing mail.';
    if (state === 'problem' || state === 'improve') next += ' If affected keys are still used, arrange a replacement with your provider.';
    if (ms) next += ' For Microsoft 365, copy any required values directly from your own tenant.';
    return {state,found,why,next,retry,details:entries.map(e => e.details).join('\n\n')};
  }
  return {dkim,selectorOf};
})();
if (typeof module !== 'undefined') module.exports = signing;

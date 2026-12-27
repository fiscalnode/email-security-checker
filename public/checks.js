'use strict';

const mailChecks = (() => {
  const { validIPv4: ipv4, validIPv6: ipv6 } = typeof module === 'undefined'
    ? {validIPv4, validIPv6} : require('./dns.js');
  const result = (state, found, why, next) => ({state, found, why, next});
  const unavailable = () => ({
    ...result('unknown', "We couldn't check this.", 'A lookup failed or returned an unclear answer.',
      'Retry in a moment. Leave your settings unchanged.'), retry: true
  });
  const hostname = name => name.length <= 253 && name.includes('.') &&
    !/^\d+$/.test(name.split('.').at(-1)) &&
    name.split('.').every(label => /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/i.test(label));
  const addresses = (lookup, name) => Promise.all(['A','AAAA'].map(type => lookup(name,type)));

  async function mx(domain, answer, lookup) {
    if (answer.state === 'unknown') return unavailable();
    if (answer.state === 'empty') {
      const fallback = await addresses(lookup,domain);
      if (fallback.some(r => r.state === 'found')) return result('unknown',
        'No mail route is listed, but the domain has an internet address.',
        'Senders may try that address directly. We can’t tell whether it accepts mail.',
        'If you expect email, confirm the receiving settings with your provider.');
      if (fallback.some(r => r.state !== 'empty')) return unavailable();
      return result('not applicable', 'We found no route for incoming email.',
        'There is no listed mail server or fallback address. Others could still use your name to send email.',
        'If you expect incoming mail, ask your provider which records you need.');
    }
    const routes = answer.records.map(r => r.value.toLowerCase().split(/\s+/));
    if (routes.some(([,host]) => host === '.')) {
      if (routes.length === 1 && Number(routes[0][0]) === 0) return result('not applicable',
        'This domain explicitly declines incoming mail.', 'This can be intentional. It doesn’t prevent impersonation.',
        'Keep this setting if intentional. Otherwise ask your provider to confirm your mail route.');
      return result('problem', 'The instruction to decline incoming mail is inconsistent.',
        'A domain must publish that instruction on its own with priority zero.',
        'Confirm whether this domain should receive mail before correcting the records.');
    }
    const providers = new Set();
    for (const [priority, target] of routes) {
      const host = target.replace(/\.$/,'');
      if (Number(priority) > 65535 || !hostname(host) || host.includes('_')) return unavailable();
      if (/\.(mail\.protection\.outlook\.com|mx\.microsoft)$/.test(host)) providers.add('Microsoft 365');
      if (/^(smtp\.google\.com|(?:alt[1-4]\.)?aspmx\.l\.google\.com)$/.test(host)) providers.add('Google Workspace');
    }
    return result('good', providers.size ? 'Mail routes include ' + [...providers].join(' and ') + '.'
      : 'This domain lists a destination for incoming email.',
      'Senders can see where to deliver mail. We haven’t tested delivery or opened a mailbox.',
      'Check that the destinations match your chosen provider.');
  }

  function parsePolicy(value) {
    const terms = [];
    const modifiers = new Map();
    for (const word of value.toLowerCase().split(/ +/).slice(1).filter(Boolean)) {
      const modifier = word.match(/^([a-z][a-z0-9._-]*)=(.*)$/);
      if (modifier) {
        const [, key, arg] = modifier;
        if (['redirect','exp'].includes(key)) {
          if (modifiers.has(key) || !hostname(arg.replace(/\.$/,''))) return null;
          modifiers.set(key,arg);
        }
        continue;
      }
      const match = word.match(/^([+?~-]?)(all|include|exists|ptr|ip4|ip6|mx|a)(.*)$/);
      if (!match) return null;
      const [, sign, kind, tail] = match;
      let target;
      if (kind === 'ip4' || kind === 'ip6') {
        const ip = tail.match(/^:([^/]+)(?:\/(0|[1-9]\d{0,2}))?$/);
        if (!ip || (kind === 'ip4' ? !ipv4(ip[1]) || +ip[2] > 32 : !ipv6(ip[1]) || +ip[2] > 128)) return null;
      } else if (kind === 'a' || kind === 'mx') {
        const parts = tail.match(/^(?::([^/]+))?(?:\/(0|[1-9]\d?))?(?:\/\/(0|[1-9]\d{0,2}))?$/);
        if (!parts || +parts[2] > 32 || +parts[3] > 128) return null;
        target = parts[1];
      } else if (kind === 'all') {
        if (tail) return null;
      } else if (kind !== 'ptr' || tail) {
        if (!tail.startsWith(':') || tail.length < 2) return null;
        target = tail.slice(1);
      }
      if (target && !hostname(target.replace(/\.$/,''))) return null;
      const familyWide = (kind === 'ip4' || kind === 'ip6') && tail.endsWith('/0');
      terms.push({kind, sign:sign || '+', target, familyWide});
    }
    if (modifiers.has('redirect')) terms.push({kind:'redirect',target:modifiers.get('redirect')});
    return terms;
  }

  async function spf(domain, root, lookup) {
    const evidence = [];
    const voids = [0,0];
    let count = 0;
    const problem = (finding, why) => result('problem', finding, why,
      'List every service that sends mail for you, then ask your provider to review the rule before changing it.');
    const broadAccess = (finding, why) => ({...problem(finding, why), broadAccess:true});
    const uncertain = () => result('unknown', 'Part of this rule depends on the individual sender.',
      'We can’t evaluate it fully from a domain alone.', 'Ask your provider to check a genuine outgoing message.');
    const ending = sign => ({sign});

    // Follow the path where sender-specific matches miss. Share the budget
    // across includes, but only treat repeats on the active path as cycles.
    async function walk(name, path, answer) {
      if (path.includes(name)) return problem('The sending rules refer back to themselves.',
        'A receiving system following this loop can run out of lookups.');
      if (!answer) answer = await lookup(name,'TXT');
      if (answer.state === 'unknown') return unavailable();
      const policies = answer.records.filter(row => /^v=spf1(?: |$)/i.test(row.value));
      evidence.push(name + '\n' + (policies.map(r => r.raw).join('\n') || 'No SPF record'));
      if (!policies.length) return path.length
        ? problem('A linked domain has no sending rule.', 'Following that link can cause an error during verification.')
        : result('improve','No sender rule was found.', 'Other mail systems have no published list of approved senders to check.',
          'Identify every legitimate sender, even if you believe this domain sends no mail. Ask your provider to publish one rule.');
      if (policies.length > 1) return problem('We found multiple sender rules at ' + name + '.',
        'Receiving systems can’t use competing rules for the same domain.');
      const value = policies[0].value;
      if (value.includes('%') || /[^ -~]/.test(value)) return uncertain();
      if (!path.length && /^v=spf1 +-all *$/i.test(value)) return {declaresNoSenders:true, ...result('good',
        'This domain declares that no service should send mail using it as the return address.',
        'Recipients can flag any sender using that return address.',
        'Keep this rule if you send no mail. Check it before adding a sending service.')};
      const terms = parsePolicy(value);
      if (!terms) return problem('A sender rule has invalid syntax at ' + name + '.',
        'Receiving systems may be unable to interpret it.');
      for (const {kind, sign, target, familyWide} of terms) {
        if (kind === 'all') return ending(sign);
        if (familyWide && sign === '+') {
          if (path.length) return uncertain();
          return broadAccess('The rule allows every address in an entire internet address family.',
            'Unrelated senders using that type of address can pass this check.');
        }
        if (kind === 'ip4' || kind === 'ip6') continue;
        if (++count > 10) return problem('A sender check can exceed the 10-lookup limit.',
          'Mail systems that reach the eleventh lookup rule must stop with an error.');
        const host = target ? target.replace(/\.$/,'') : name;
        if (kind === 'ptr') return uncertain();
        if (kind === 'redirect' || kind === 'include') {
          const child = await walk(host, [...path,name]);
          if (child.state || kind === 'redirect') return child;
          // Only a pass in an included policy matches the parent mechanism.
          if (child.sign === '+') return ending(sign);
          continue;
        }
        const replies = kind === 'a' ? await addresses(lookup,host)
          : [await lookup(host,kind === 'mx' ? 'MX' : 'A')];
        if (replies.some(r => r.state === 'unknown')) return unavailable();
        if (kind === 'exists' && replies[0].state === 'found') return ending(sign);
        for (const family of [0,1]) {
          if ((replies[family] || replies[0]).state !== 'found') voids[family]++;
        }
      }
      return ending('?');
    }

    const outcome = await walk(domain,[],root);
    let assessment = outcome;
    if (!outcome.state) {
      if (outcome.sign === '+') assessment = broadAccess('The rule allows any remaining sender to pass.',
        'Someone outside your business could pass this sender check.');
      else if (outcome.sign === '?') assessment = result('improve','The rule gives no verdict on unlisted senders.',
        'Receiving systems get no clear guidance for these messages.',
        'Confirm all sending services before choosing a stricter ending with your provider.');
      else assessment = result('good', outcome.sign === '~' ? 'The rule marks unlisted senders as unlikely to be authorised.'
        : 'The rule marks unlisted senders as unauthorised.',
        'This helps recipients check the return address. It doesn’t verify the sender name people see.',
        'Confirm the rule covers all your sending services whenever you change providers.');
    }
    const empty = Math.max(...voids);
    if (empty > 2) {
      assessment.found += ' At least ' + empty + ' lookups returned nothing on one path.';
      assessment.why += ' Some receivers stop after two empty lookups.';
      if (assessment.state === 'good') assessment.state = 'improve';
      assessment.next += ' Review unused references with your provider.';
    }
    assessment.details = 'Lookup rules reached: ' + count + ' (limit 10). Assumes earlier sender-specific matches miss.\n' + evidence.join('\n\n');
    return assessment;
  }

  return {mx,spf};
})();
if (typeof module !== 'undefined') module.exports = mailChecks;

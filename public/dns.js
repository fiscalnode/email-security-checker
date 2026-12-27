'use strict';

function domainOf(input) {
  const raw = input.trim();
  const invalid = new Error('Enter one domain such as example.com, a web address or an email address.');
  if (!raw || /[\s\\]/.test(raw)) throw invalid;
  // A mailbox name may contain /, ? or #. Never interpret it as a host.
  const web = /^https?:\/\//i.test(raw) || (!raw.includes('@') && /^[^:/?#]+[/?#]/.test(raw));
  let host = raw;
  if (web) {
    const address = raw.replace(/^https?:\/\//i, '');
    if (!/^[^@:/?#]+(?::\d+)?(?:[/?#]|$)/.test(address)) throw invalid;
    host = address.split(/[/?#:]/)[0].replace(/^www\./i, '');
    try { new URL('https://' + address); } catch { throw invalid; }
  } else if (raw.includes('@')) {
    if (!/^[^@,;:]+@[^@]+$/.test(raw)) throw invalid;
    host = raw.split('@')[1];
  }
  host = host.replace(/[。．｡]/g, '.').replace(/\.$/, '');
  if (!/^[\p{L}\p{M}\p{N}.-]+$/u.test(host)) throw invalid;
  let domain;
  try { domain = new URL('https://' + host).hostname; } catch { throw invalid; }
  if (domain.length > 253 || !domain.includes('.') || /^\d+(\.\d+)*$/.test(domain)
      || domain.split('.').some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    throw invalid;
  }
  return domain;
}

function joinTxt(raw) {
  if (!raw.startsWith('"')) {
    if (raw.includes('"')) throw Error();
    return raw;
  }
  const parts = raw.match(/"(?:[^"\\]|\\.)*"/g);
  if (!parts || raw.replace(/"(?:[^"\\]|\\.)*"/g, '').trim()) throw Error();
  return parts.map(part => part.slice(1,-1).replace(/\\(["\\])/g, '$1')).join('');
}

const codes = { A: 1, AAAA: 28, MX: 15, TXT: 16 };
const normal = name => name.toLowerCase().replace(/\.$/, '');

function validIPv4(value) {
  return value.split('.').length === 4 &&
    value.split('.').every(n => /^(0|[1-9]\d{0,2})$/.test(n) && Number(n) <= 255);
}

function validIPv6(value) {
  if (!/^[a-f0-9:.]+$/i.test(value)) return false;
  try { return new URL('https://[' + value + ']').hostname.startsWith('['); }
  catch { return false; }
}

function parseResponse(body, name, type) {
  const question = body.Question?.[0];
  if (body.TC !== false || !Array.isArray(body.Question) || body.Question.length !== 1 ||
      question.type !== codes[type] || normal(question.name) !== name ||
      ![0,3].includes(body.Status)) throw Error();
  const answers = body.Answer === undefined ? [] : body.Answer;
  if (!Array.isArray(answers) || answers.length > 256) throw Error();
  const records = [];
  const seen = new Set();
  const aliases = [];
  let owner = name;
  for (const row of answers) {
    if (normal(row.name) !== owner || typeof row.data !== 'string' || !row.data ||
        row.data.length > 65535) throw Error();
    if (row.type === 5 && !records.length) {
      seen.add(owner);
      owner = normal(row.data);
      if (seen.has(owner) || !/^[\w.-]+$/.test(owner)) throw Error();
      aliases.push(owner);
      continue;
    }
    if (row.type !== codes[type] || body.Status === 3) throw Error();
    if (type === 'MX' && !/^\d{1,5}\s+[\w.-]+$/.test(row.data)) throw Error();
    if (type === 'A' && !validIPv4(row.data)) throw Error();
    if (type === 'AAAA' && !validIPv6(row.data)) throw Error();
    records.push({ raw: row.data, value: type === 'TXT' ? joinTxt(row.data) : row.data });
  }
  if (body.Status === 3 && seen.size && !name.includes("._domainkey.")) throw Error();
  return { state: body.Status === 3 ? 'missing' : records.length ? 'found' : 'empty', records, aliases };
}

function resolver(request = fetch, timeout = 6000) {
  const cache = new Map();
  const queue = [];
  let active = 0;
  async function run() {
    if (active >= 2 || !queue.length) return;
    active++;
    const { name, type, key, finish } = queue.shift();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const query = new URLSearchParams({ name, type });
      const response = await request('https://cloudflare-dns.com/dns-query?' + query, {
        headers: { accept: 'application/dns-json' }, signal: controller.signal,
        credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error'
      });
      if (!response.ok) throw Error();
      finish({ ...parseResponse(await response.json(), name, type), time: Date.now() });
    } catch {
      cache.delete(key);
      finish({ state: 'unknown', records: [], time: Date.now() });
    } finally {
      clearTimeout(timer);
      active--;
      run();
    }
  }
  return (name, type) => {
    const key = type + ':' + name;
    if (!cache.has(key)) {
      cache.set(key, new Promise(finish => queue.push({ name, type, key, finish })));
      run();
    }
    return cache.get(key);
  };
}

if (typeof module !== 'undefined') module.exports = { domainOf, resolver, validIPv4, validIPv6 };

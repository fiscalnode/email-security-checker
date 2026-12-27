const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const site = path.join(__dirname,'../public');
const read = file => fs.readFileSync(path.join(site,file),'utf8');
const html = read('index.html');

test('production heading has no preview label', () => {
  assert.match(html, /<strong>EMAIL SECURITY CHECKER<\/strong>/);
  assert.doesNotMatch(html, /\bpreview\b/i);
});
test('Pages publishes only referenced site assets and response rules', () => {
  const assets = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(assets.filter(file=>file==='https://emailcheck.fiscalnode.co.uk/').length,1);
  assets.splice(assets.indexOf('https://emailcheck.fiscalnode.co.uk/'),1);
  assert.ok(assets.every(file => /^[a-z0-9.-]+$/.test(file)));
  assert.deepEqual(fs.readdirSync(site).sort(),['_headers','index.html','404.html','sitemap.xml','robots.txt',...assets].sort());
  assert.doesNotMatch(html,/<script(?! defer src=)|\son\w+=/i);
});
test('Pages policy mirrors the offline restrictions and prevents embedding', () => {
  const rules = read('_headers');
  const meta = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const policy = rules.match(/Content-Security-Policy: (.+)/)[1];
  assert.ok(rules.startsWith('/*'));
  assert.equal(policy.replace("; frame-ancestors 'none'",''),meta);
  assert.match(policy,/; connect-src https:\/\/cloudflare-dns\.com;/);
  assert.match(policy,/default-src 'none'/);
  assert.match(policy,/form-action 'none'/);
  assert.doesNotMatch(policy,/unsafe-|\*/);
  assert.match(rules,/Referrer-Policy: no-referrer/);
  assert.match(rules,/X-Content-Type-Options: nosniff/);
});
test('no raw markup insertion, persistent browser storage or tracking APIs in site scripts', () => {
  for (const file of fs.readdirSync(site).filter(file=>file.endsWith('.js'))) {
    assert.doesNotMatch(read(file),/\b(innerHTML|outerHTML|insertAdjacentHTML|localStorage|sessionStorage|indexedDB|sendBeacon|document\.cookie|document\.write)\b/,file);
  }
});
test('search and sharing describe only the public homepage', () => {
  const home = 'https://emailcheck.fiscalnode.co.uk/';
  assert.ok(html.includes('<link rel="canonical" href="'+home+'">'));
  assert.ok(html.includes('<meta property="og:url" content="'+home+'">'));
  assert.match(html, /<meta name="description" content="[^"]*SPF[^"]*DKIM[^"]*DMARC[^"]*MX/);
  assert.ok(read('robots.txt').includes('Sitemap: '+home+'sitemap.xml'));
  assert.deepEqual([...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]),[home]);
  assert.match(read('404.html'), /name="robots" content="noindex"/);
});
test('Bing ownership verification appears once in the homepage head', () => {
  const [head,body] = html.split('</head>');
  assert.equal(head.match(/name="msvalidate\.01"/g)?.length,1);
  assert.match(head,/<meta name="msvalidate\.01" content="[A-F0-9]{32}" \/>/);
  assert.doesNotMatch(body,/msvalidate\.01/);
});
test('support drafts have separate topics and only one recipient', () => {
  const drafts = [...html.matchAll(/href="(mailto:[^"]+)"/g)].map(m=>new URL(m[1].replaceAll('&amp;','&')));
  assert.deepEqual(drafts.map(d=>d.searchParams.get('subject')),['Email security review quote','Ongoing IT support']);
  for (const draft of drafts) {
    assert.equal(draft.pathname,'hello@fiscalnode.co.uk');
    assert.deepEqual([...draft.searchParams.keys()],['subject','body']);
    assert.match(draft.searchParams.get('body'),/Email Security Checker/);
  }
});

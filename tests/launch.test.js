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
  assert.ok(assets.every(file => /^[a-z0-9.-]+$/.test(file)));
  assert.deepEqual(fs.readdirSync(site).sort(),['_headers','index.html',...assets].sort());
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

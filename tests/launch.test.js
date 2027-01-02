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
  const images = [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map(m=>m[1]);
  const fonts = [...read('site.css').matchAll(/src:url\(([^)]+)\)/g)].map(m=>m[1]);
  const social = html.match(/property="og:image" content="https:\/\/emailcheck\.fiscalnode\.co\.uk\/([^"]+)"/)[1];
  assets.push(...images,...fonts,social,'poppins-licence.txt');
  assert.ok(assets.every(file => /^[a-z0-9.-]+$/.test(file)));
  assert.deepEqual(fs.readdirSync(site).sort(),['_headers','index.html','404.html','sitemap.xml','robots.txt',...new Set(assets)].sort());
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
  assert.match(policy,/font-src 'self'/);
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
test('contact links use the central same-origin form and carry only a fixed product', () => {
  const contact = 'https://fiscalnode.co.uk/contact?product=email-checker#enquiry';
  for (const page of [html,read('404.html')]) {
    assert.doesNotMatch(page,/href="mailto:/);
    const links = [...page.matchAll(/href="(https:\/\/fiscalnode\.co\.uk\/contact[^"]*)"/g)].map(m=>m[1]);
    assert.ok(links.length>=2);
    assert.ok(links.every(href=>href===contact));
    for (const part of ['header','footer']) {
      const section = page.match(new RegExp('<'+part+'[\\s\\S]*?</'+part+'>'))[0];
      assert.match(section,/href="https:\/\/fiscalnode\.co\.uk\/" aria-label="FiscalNode home"/);
    }
  }
  assert.ok(read('report.js').includes(contact));
});
test('brand assets remain local and match approved design colours',()=>{
  for (const name of ['fiscalnode-logo-tm-colour.svg','fiscalnode-logo-tm-reversed.svg','favicon.svg']) {
    const svg=read(name);
    assert.doesNotMatch(svg,/<(?:script|foreignObject)|\bon\w+\s*=|(?:href|src)=["']https?[:]/i);
  }
  const css=read('site.css');
  for (const colour of ['#0B5CE8','#5AA2FF','#EAF1FD','#4A4F57']) assert.ok(css.includes(colour));
  assert.match(css,/\.hero\{[^}]*background:#000;color:#fff/);
  assert.match(html,/class="hero-orbit" aria-hidden="true"/);
  assert.match(css,/@font-face\{font-family:Poppins;src:url\(poppins-medium.woff2\)/);
  assert.match(css,/@font-face\{font-family:Poppins;src:url\(poppins-bold.woff2\)/);
  assert.match(read('poppins-licence.txt'),/SIL OPEN FONT LICENSE/i);
});

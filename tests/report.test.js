const test = require('node:test');
const assert = require('node:assert/strict');
const {sections,text} = require('../public/report.js');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

test('print target is unique and separate from the illustration', () => {
  const html = readFileSync(join(__dirname,'../public/index.html'),'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size,ids.length);
  assert.match(html,/<div id="print-report-body"><\/div>/);
});
const sample = {
  domain:'example.com',time:Date.UTC(2026,11,27,12,34,56),status:'Can someone easily pretend to be us?',
  assessment:{state:'improve',title:'Review your settings',reason:'Monitoring only.',
    priorities:[{title:'Review senders',next:'Check your services.'}],pending:['Signing keys'],delivery:'Review mail routing.'},
  checks:['DMARC','MX','SPF','DKIM'].map(title => ({
    title,state:title === 'DKIM' ? 'unknown' : 'improve',found:'Finding '+title,
    why:'Reason '+title,next:'Action '+title,raw:'<script> reports@example.com '+title,retry:title === 'DKIM'
  }))
};

test('report preserves timestamp, context, priority order and incomplete checks', () => {
  const copy = text(sections(sample));
  for (const phrase of ['example.com','2026-12-27 12:34:56 UTC',sample.status,'Overall assessment · improve',
    '1. Review senders','Signing keys','Review mail routing','Incomplete lookups','DKIM · unknown',
    'changes can take time','https://fiscalnode.co.uk/contact']) assert.ok(copy.includes(phrase),phrase);
  for (const check of sample.checks)
    for (const field of ['found','why','next']) assert.ok(copy.includes(check[field]));
  assert.doesNotMatch(copy,/reports@|<script>|Technical details/);
});
test('technical details are opt-in and follow all advice', () => {
  const basic = text(sections(sample));
  const extended = text(sections(sample,true));
  assert.ok(extended.startsWith(basic));
  for (const check of sample.checks) assert.ok(extended.includes(check.raw));
  assert.equal(text(sections(sample)),basic);
});
test('missing domain preserves parent policy without assigning an overall rating', () => {
  const report = text(sections({...sample,assessment:undefined,status:'Domain missing.',checks:[sample.checks[0]]}));
  assert.match(report,/No overall rating\nDomain missing/);
  assert.match(report,/Finding DMARC/);
  assert.doesNotMatch(report,/Overall assessment|Review senders|Finding SPF/);
});

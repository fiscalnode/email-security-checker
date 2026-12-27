const test = require('node:test');
const assert = require('node:assert/strict');
const {mx,spf} = require('../public/checks.js');
const {resolver} = require('../public/dns.js');

const domain = 'example.com';
const rows = (...values) => ({
  state: values.length ? 'found' : 'empty', records: values.map(value => ({value,raw:value}))
});
const unknown = {state:'unknown',records:[]};
const missing = {state:'missing',records:[]};
const lookup = data => async (name,type) => data[type + ':' + name] ?? rows();
const check = (rule,data={}) => spf(domain,rows('v=spf1 ' + rule),lookup(data));

test('explicit refusal, contradictory null routes and ordinary mail', async () => {
  assert.equal((await mx(domain,rows('0 .'))).state,'not applicable');
  for (const routes of [rows('1 .'),rows('0 .','10 mx.example.com')])
    assert.equal((await mx(domain,routes)).state,'problem');
  assert.equal((await mx(domain,rows('10 mx.example.com.'))).state,'good');
  assert.equal((await mx(domain,unknown)).state,'unknown');
});
test('provider identification uses full suffix boundaries', async () => {
  for (const target of ['a.mail.protection.outlook.com.', 'b.c.mx.microsoft'])
    assert.match((await mx(domain,rows('10 '+target))).found,/Microsoft 365/);
  for (const target of ['smtp.google.com','ALT1.ASPMX.L.GOOGLE.COM.'])
    assert.match((await mx(domain,rows('1 '+target))).found,/Google Workspace/);
  assert.doesNotMatch((await mx(domain,rows('1 smtp.google.com.example'))).found,/Google/);
});
test('implicit MX checks both address families without claiming delivery', async () => {
  assert.equal((await mx(domain,rows(),lookup({}))).state,'not applicable');
  const fallback = await mx(domain,rows(),lookup({'AAAA:example.com':rows('2001:db8::1')}));
  assert.match(fallback.found,/internet address/);
  assert.equal(fallback.state,'unknown');
  assert.equal((await mx(domain,rows(),lookup({'A:example.com':unknown}))).retry,true);
});
test('SPF selection ignores other TXT records and rejects duplicates', async () => {
  assert.equal((await spf(domain,rows())).state,'improve');
  assert.equal((await spf(domain,rows('v=spf10 -all','other'))).state,'improve');
  assert.equal((await spf(domain,rows('v=spf1 -all','V=SPF1 ~ALL'))).state,'problem');
  assert.match((await check('-all')).found,/no service/);
  assert.equal((await spf(domain,unknown)).state,'unknown');
});
test('split mixed-case TXT through real parser, with saved responses', async () => {
  const read = resolver(async () => ({ok:true,json:async () => ({
    Status:0,TC:false,Question:[{name:domain,type:16}],
    Answer:[{name:domain,type:16,data:'"V=Sp" "F1 ip4:192.0.2.1 ~ALL"'}]
  })}));
  const report = await spf(domain,await read(domain,'TXT'),read);
  assert.equal(report.state,'good');
  assert.match(report.details,/"V=Sp"/);
});
test('endings and malformed rules', async () => {
  for (const rule of ['+all','all','ip4:0.0.0.0/0 -all','ip6:::/0 ~all','ip4:300.0.0.1 -all','ip6:bad -all','a/33 -all','mx//129 -all',
      'include: -all','invalid -all','redirect=a.example redirect=b.example'])
    assert.equal((await check(rule)).state,'problem',rule);
  for (const rule of ['?all','','ip4:192.0.2.1']) assert.equal((await check(rule)).state,'improve');
  for (const rule of ['~all','ip6:2001:db8::/32 -all','a/24//64 ~all','-all redirect=example.com'])
    assert.equal((await check(rule)).state,'good',rule);
  for (const rule of ['ptr -all','exists:%{i}.example.com -all'])
    assert.equal((await check(rule)).state,'unknown');
});
test('nested include and redirect share the 10 term budget, even for repeated names', async () => {
  const data = {'TXT:a.example':rows('v=spf1 redirect=b.example'),
    'TXT:b.example':rows('v=spf1 -all'), 'MX:example.com':rows('10 mail.example.com')};
  const rule = n => 'mx '.repeat(n)+'include:a.example ~all';
  const ten = await check(rule(8),data);
  assert.equal(ten.state,'good');
  assert.match(ten.details,/reached: 10 /);
  assert.equal((await check(rule(9),data)).state,'problem');
  assert.equal((await check('include:a.example include:a.example -all',data)).state,'good');
});
test('loops, inherited endings, missing references and failed lookups', async () => {
  const linked = rule => ({'TXT:a.example':rows('v=spf1 '+rule)});
  assert.match((await check('include:a.example -all',linked('redirect=example.com'))).found,/themselves/);
  assert.equal((await check('redirect=a.example',linked('?all'))).state,'improve');
  assert.equal((await check('include:a.example -all',linked('+all'))).state,'problem');
  assert.equal((await check('include:a.example -all',linked('?all'))).state,'good');
  for (const reply of [rows(),missing])
    assert.equal((await check('redirect=a.example',{'TXT:a.example':reply})).state,'problem');
  for (const rule of ['redirect=a.example','include:a.example -all'])
    assert.equal((await check(rule,{'TXT:a.example':unknown})).state,'unknown');
  assert.equal((await check('a -all',{'A:example.com':unknown})).retry,true);
});
test('void lookups counted separately for each address family', async () => {
  assert.equal((await check('a mx ~all')).state,'good');
  const three = await check('a mx exists:n.example ~all');
  assert.equal(three.state,'improve');
  assert.match(three.found,/3 lookups/);
});

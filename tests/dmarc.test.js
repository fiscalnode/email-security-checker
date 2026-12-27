const test = require('node:test');
const assert = require('node:assert/strict');
const {dmarc} = require('../public/dmarc.js');
const {resolver} = require('../public/dns.js');

function read(data,seen=[]) {
  return resolver(async url => {
    const name = new URL(url).searchParams.get('name');
    seen.push(name);
    const saved = data[name.slice(7)] ?? [];
    const Status = typeof saved === 'number' ? saved : 0;
    const Answer = Status ? [] : [saved].flat().map(value => ({type:16,name,data:value}));
    return {ok:true,json:async () => ({TC:false,Question:[{name,type:16}],Status,Answer})};
  });
}
const check = value => dmarc('example.com',read({'example.com':value}));
const reject = 'v=DMARC1; p=reject';
test('absent, unrelated, duplicate and single policy records',async () => {
  assert.equal((await check([])).state,'improve');
  assert.equal((await check([])).absent,true);
  assert.equal((await check('v=dmarc1; p=reject')).effective,undefined);
  assert.equal((await check([reject,'v=DMARC1; p=none'])).state,'problem');
  assert.equal((await check(['unrelated','"v=DMARC1; " "P=ReJeCt"'])).effective,'reject');
  assert.equal((await check('v=DMARC1; p=none')).state,'improve');
  assert.equal((await check('v=DMARC1; p=quarantine')).state,'good');
});
test('test mode reduces each policy by one level',async () => {
  for (const [p,expected] of [['reject','quarantine'],['quarantine','none'],['none','none']]) {
    const policy = await check('v=DMARC1; p='+p+'; t=y');
    assert.equal(policy.effective,expected);
    assert.match(policy.found,/Test mode/);
  }
});
test('reporting, optional and outdated settings',async () => {
  for (const tail of ['pct=25; rf=afrf; ri=300','np=reject; psd=n; t=n','np=none; pct=50; t=n']) {
    const policy = await check(reject+'; rua=mailto:reports@example.com; '+tail);
    assert.equal(policy.effective,'reject');
    assert.match(policy.found,/reports are requested/);
    assert.equal(policy.found.includes('Outdated'),tail.includes('pct'));
  }
  assert.equal((await check('v=DMARC1; p=invalid')).state,'problem');
  assert.equal((await check('v=DMARC1; p=invalid; rua=mailto:reports@example.com')).effective,'none');
  assert.equal((await check('v=DMARC1; rua=mailto:reports@example.com')).effective,'none');
  assert.equal((await check(reject+'; p=none')).state,'unknown');
});
test('inherited policy, existing and nonexistent domains under co.uk',async () => {
  const seen = [];
  const rules = read({'example.co.uk':reject+'; sp=none; np=quarantine','co.uk':reject+'; psd=y'},seen);
  assert.equal((await dmarc('a.example.co.uk',rules)).effective,'none');
  assert.equal((await dmarc('a.example.co.uk',rules,false)).effective,'quarantine');
  assert.deepEqual(seen,['_dmarc.a.example.co.uk','_dmarc.example.co.uk','_dmarc.co.uk']);
  assert.equal((await dmarc('a.example.com',read({'example.com':reject+'; sp=none'}),false)).effective,'none');
});
test('organisation boundary, public suffix fallback and direct overrides',async () => {
  const seen = [];
  const data = {'a.example.com':reject+'; psd=n','example.com':'v=DMARC1; p=none'};
  assert.equal((await dmarc('x.a.example.com',read(data,seen))).effective,'reject');
  assert.equal(seen.length,2);
  assert.equal((await dmarc('a.example.com',read(data))).effective,'reject');
  assert.equal((await dmarc('a.example.co.uk',read({'co.uk':reject+'; psd=y'}))).effective,'reject');
  const fallback = await dmarc('a.example.com',read({'a.example.com':[reject,reject],'example.com':reject}));
  assert.equal(fallback.state,'problem');
  assert.equal(fallback.effective,'reject');
});
test('walk uses a maximum of eight queries and selects the highest applicable ancestor',async () => {
  const seen = [];
  const result = await dmarc('a.b.c.d.e.f.g.h.example.com',read({'example.com':reject,'h.example.com':'v=DMARC1; p=none'},seen));
  assert.equal(seen.length,8);
  assert.equal(seen[1],'_dmarc.d.e.f.g.h.example.com');
  assert.equal(result.effective,'reject');
});
test('failed policy lookup stops discovery and allows retry',async () => {
  const failure = await dmarc('a.example.com',read({'a.example.com':3,'example.com':2,com:reject}));
  assert.equal(failure.state,'unknown');
  assert.equal(failure.retry,true);
});

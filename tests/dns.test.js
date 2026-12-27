const test = require('node:test');
const assert = require('node:assert/strict');
const {domainOf, resolver} = require('../public/dns.js');
const name = 'example.com';
const txt = data => ({ name, type: 16, data });
const response = (body = {}) => async () => ({
  ok: true, json: async () => ({ Status: 0, TC: false, Question: [{name, type: 16}], ...body })
});
const read = body => resolver(response(body))(name,'TXT');

test('extract only the intended domain', () => {
  for (const raw of ['person@Example.com','https://www.example.com:443/a?x=1','example.com.', 'www.example.com/path'])
    assert.equal(domainOf(raw), name);
  assert.equal(domainOf('www.example.com'),'www.example.com');
  assert.equal(domainOf('a@www.example.com'),'www.example.com');
  assert.equal(domainOf('bücher.example'),'xn--bcher-kva.example');
});
test('mailbox punctuation cannot turn a username into a DNS target', () => {
  for (const ch of ['#','?','/','+']) {
    assert.equal(domainOf('first.last'+ch+'tag@example.com'),name);
    assert.equal(domainOf('first.last'+ch+'tag@www.example.com'),'www.example.com');
    assert.throws(() => domainOf('first.last'+ch+'tag@example.com@other.example'));
  }
  assert.equal(domainOf('https://www.example.com/path?mail=first.last@other.example'),name);
  assert.throws(() => domainOf('https://user@example.com'));
});
test('invalid inputs never reach the resolver', () => {
  for (const raw of ['127.0.0.1','127.1','https://[::1]','localhost','a..com','a-.org','@example.com','a@b@example.com','a.com,b.com','https://user@example.com','ftp://example.com'])
    assert.throws(() => domainOf(raw));
});
test('split and mixed case TXT, duplicates and hostile text', async () => {
  const raw = '<script>alert(1)</script>';
  const result = await read({Answer: [txt('"V=Sp" "F1"'),txt(raw),txt(raw)]});
  assert.deepEqual(result.records.map(row => row.value), ['V=SpF1',raw,raw]);
});
test('missing domain and empty answer stay distinct', async () => {
  assert.equal((await read({Status:3})).state,'missing');
  assert.equal((await read({})).state,'empty');
});
test('malformed, truncated and failed answers stay unknown', async () => {
  for (const body of [{Status:2},{TC:true},{Question:[]},{Answer:null},{Answer:[txt('"broken')]},{Answer:[txt(1)]}])
    assert.equal((await read(body)).state,'unknown');
});
test('offline and timeout allow retry', async () => {
  let count = 0;
  const lookup = resolver(async (_, {signal}) => {
    if (++count === 1) throw Error();
    if (count === 2) return new Promise((_, reject) => signal.onabort = reject);
    return response()();
  },10);
  for (const state of ['unknown','unknown','empty']) assert.equal((await lookup(name,'TXT')).state,state);
});
test('cache, concurrency and null MX', async () => {
  let calls = 0, active = 0;
  const lookup = resolver(async (url, options) => {
    calls++;
    assert.ok(++active <= 2);
    assert.equal(options.cache,'no-store');
    const name = new URL(url).searchParams.get('name');
    await new Promise(done => setTimeout(done,5));
    active--;
    return response({Question:[{name,type:15}], Answer:[{name,type:15,data:'0 .'}]})();
  });
  const results = await Promise.all([name,name,'a.example','b.example'].map(n => lookup(n,'MX')));
  assert.equal(calls,3);
  for (const result of results) assert.equal(result.records[0].value,'0 .');
});

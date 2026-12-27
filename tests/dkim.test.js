const test = require('node:test');
const assert = require('node:assert/strict');
const {generateKeyPairSync} = require('node:crypto');
const {resolver} = require('../public/dns.js');
const {dkim, selectorOf} = require('../public/dkim.js');
const domain = 'example.com';
const fixtures = {};
for (const bits of [512,1024,2048]) {
  const {publicKey} = generateKeyPairSync('rsa',{modulusLength:bits});
  fixtures[bits] = publicKey.export({type:'spki',format:'der'}).toString('base64');
}
function read(data) {
  return resolver(async url => {
    const name = new URL(url).searchParams.get('name');
    const {alias,key,status=0} = data[name.split('.')[0]] || {};
    const Answer = [];
    if (alias) Answer.push({type:5,name,data:alias});
    if (key) Answer.push({type:16,name:alias || name,data:key});
    return {ok:true,json:async () => ({TC:false,Question:[{name,type:16}],Status:status,Answer})};
  });
}
test('public RSA key size, split strings, revoked and invalid records', async () => {
  for (const [bits,state] of [[512,'problem'],[1024,'improve'],[2048,'good']]) {
    const key = '"v=DKIM1; k=rsa; p=" "' + fixtures[bits] + '"';
    const report = await dkim(domain,read({google:{key}}));
    assert.equal(report.state,state);
    assert.match(report.found,new RegExp(bits+'-bit'));
  }
  assert.match((await dkim(domain,read({default:{key:'v=DKIM1; p=;'}}))).found,/revoked/);
  for (const key of ['p=x','p=; p=abc','v=DKIM2; p=','<script>','v=DKIM1; k=rsa'])
    assert.equal((await dkim(domain,read({default:{key}}))).state,'unknown');
});
test('missing, failed and custom selectors', async () => {
  assert.equal((await dkim(domain,read({}))).state,'unknown');
  assert.equal((await dkim(domain,read({google:{status:2}}))).retry,true);
  const result = await dkim(domain,read({my:{key:'p='+fixtures[2048]}}),'My.key');
  assert.equal(result.state,'good');
  assert.doesNotMatch(result.details,/selector1/);
  for (const name of ['bad..key','mail@domain','-x','a'.repeat(64)]) assert.throws(()=>selectorOf(name,domain));
});
test('Microsoft alias formats with a second, unpublished selector', async () => {
  for (const alias of ['a.example.onmicrosoft.com.','a.example.dkim.mail.microsoft.']) {
    const result = await dkim(domain,read({selector1:{alias,key:'p='+fixtures[2048]},selector2:{alias,status:3}}));
    assert.equal(result.state,'good');
    assert.match(result.found,/Microsoft 365/);
    assert.equal(result.retry,false);
  }
  assert.doesNotMatch((await dkim(domain,read({selector1:{alias:'onmicrosoft.com.example'}}))).found,/Microsoft/);
});
test('Ed25519 public key', async () => {
  const {publicKey} = generateKeyPairSync('ed25519');
  const key = 'v=DKIM1; k=ed25519; p='+Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('base64');
  assert.equal((await dkim(domain,read({google:{key}}))).state,'good');
});

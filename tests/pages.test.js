const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {verify,origin} = require('../qa/pages.cjs');
const site = path.join(__dirname,'../public');
const files = fs.readdirSync(site).map(file=>({file,
  sha256:createHash('sha256').update(fs.readFileSync(path.join(site,file))).digest('hex')}));
const headers = Object.fromEntries(fs.readFileSync(path.join(site,'_headers'),'utf8').trim()
  .split(/\r?\n/).slice(1).map(rule=>rule.trim().split(/: (.*)/).slice(0,2)));
function fixture(change,visited=[]) {
  return async (url,options)=>{
    assert.equal(new URL(url).origin,origin);
    assert.equal(options.redirect,'error');
    assert.equal(options.credentials,'omit');
    const pathname = new URL(url).pathname.slice(1);
    const file = pathname === 'release-check-missing-page' ? '404.html' : pathname || 'index.html';
    visited.push(file);
    const mime = {'.txt':'text/plain','.xml':'application/xml','.js':'text/javascript','.html':'text/html','.css':'text/css','.png':'image/png'};
    const response = new Response(fs.readFileSync(path.join(site,file)),
      {status:file==='404.html'?404:200,headers:{...headers,'Content-Type':mime[path.extname(file)]}});
    return change ? change(response) : response;
  };
}
test('Pages verification reads only the published assets from the correct origin',async ()=>{
  const visited = [];
  await verify(files,fixture(null,visited));
  assert.deepEqual(visited,files.filter(f=>f.file!=='_headers').map(f=>f.file));
});
test('Pages verification flags changed assets, absent policy, wrong types and errors',async ()=>{
  await assert.rejects(verify(files,fixture(r=>new Response('changed',{status:r.status,headers:r.headers}))),/changed content/);
  await assert.rejects(verify(files,fixture(r=>{r.headers.delete('Content-Security-Policy');return r;})),/Content-Security-Policy/);
  await assert.rejects(verify(files,fixture(r=>{r.headers.set('Content-Type','text/plain');return r;})),/content type/);
  await assert.rejects(verify(files,fixture(()=>new Response(null,{status:503}))),/Unexpected response/);
});
test('Pages may consume only the two email protection comments',async ()=>{
  const homepage = files.filter(f=>f.file==='index.html');
  const html = fs.readFileSync(path.join(site,'index.html'),'utf8');
  const served = html.replace('<!--email_off-->','').replace('<!--/email_off-->','');
  const hosted = text=>fixture(r=>new Response(text,{headers:r.headers}));
  await verify(homepage,hosted(served));
  await assert.rejects(verify(homepage,hosted(served.replace('mailto:','invalid:'))),/changed content/);
});

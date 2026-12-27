'use strict';

// Offline by default. --live only reads our fixed public site after owner deployment.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname,'..');
const site = path.join(root,'public');
const origin = 'https://emailcheck.fiscalnode.co.uk';
const hash = data => createHash('sha256').update(data).digest('hex');
const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const types = {'.txt':['text/plain'],'.xml':['application/xml','text/xml'],'.html':['text/html'],'.png':['image/png'],'.js':['text/javascript','application/javascript'],'.css':['text/css']};

function inventory() {
  assert.ok(!fs.lstatSync(site).isSymbolicLink(),'Unexpected public directory link');
  const files = fs.readdirSync(site).sort();
  assert.deepEqual(files,git('ls-tree','--name-only','HEAD:public').split('\n').sort(),
    'The upload folder differs from the tracked release');
  assert.equal(git('status','--porcelain','--','public'),'','Commit or review local site changes first');
  assert.ok(files.includes('index.html') && files.includes('_headers') && files.length <= 1000);
  return files.map(file=>{
    const name = path.join(site,file);
    const stat = fs.lstatSync(name);
    assert.ok(stat.isFile() && stat.size > 0 && stat.size <= 25*1024*1024,'Unexpected file or size: '+file);
    assert.ok(file === '_headers' || (types[path.extname(file)] && /^[a-z0-9-]+\.[a-z]+$/.test(file)),
      'Unexpected asset: '+file);
    return {file,bytes:stat.size,sha256:hash(fs.readFileSync(name))};
  });
}

async function verify(files,request) {
  const rules = fs.readFileSync(path.join(site,'_headers'),'utf8').trim().split(/\r?\n/);
  assert.equal(rules.shift(),'/*');
  for (const {file,sha256} of files) {
    if (file === '_headers') continue;
    const missing = file === '404.html';
    const url = origin + '/' + (missing ? 'release-check-missing-page' : file === 'index.html' ? '' : file);
    const response = await request(url,{redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)});
    assert.equal(response.status,missing ? 404 : 200,'Unexpected response for '+file);
    const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    assert.ok(types[path.extname(file)].includes(mime),'Check content type for '+file);
    for (const rule of rules) {
      const [key,value] = rule.trim().split(/: (.*)/);
      assert.equal(response.headers.get(key),value,'Review '+key+' for '+file);
    }
    const actual = hash(new Uint8Array(await response.arrayBuffer()));
    if (file === 'index.html' && actual !== sha256) {
      // Cloudflare consumes these two directives around the enquiry links.
      const html = fs.readFileSync(path.join(site,file),'utf8');
      assert.equal(hash(html),sha256,'Review changed local homepage');
      const served = html.replace('<!--email_off-->','').replace('<!--/email_off-->','');
      assert.equal(actual,hash(served),'Review changed content for '+file);
    } else {
      assert.equal(actual,sha256,'Review changed content for '+file);
    }
  }
}

async function main() {
  const mode = process.argv[2] || '--local';
  assert.ok(['--local','--live'].includes(mode),'Use --local or --live');
  const files = inventory();
  const manifest = {origin,commit:git('rev-parse','HEAD'),files};
  const dir = path.join(root,'.local','release');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log('Local upload inventory:',files.length,'files,',files.reduce((n,f)=>n+f.bytes,0),'bytes',manifest.commit);
  if (mode === '--live') {
    await verify(files,fetch);
    console.log('Hosted files, types and security headers match:',origin);
  }
}
if (require.main === module) main().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports = {verify,origin};

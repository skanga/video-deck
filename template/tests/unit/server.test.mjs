import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {ROOT,serve} from '../../scripts/lib.mjs';

async function setup(t){
  await fs.mkdir(path.join(ROOT,'out/tests'),{recursive:true});
  const dir=await fs.mkdtemp(path.join(ROOT,'out/tests/server-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const root=path.join(dir,'public');await fs.mkdir(root);await fs.mkdir(root+'-private');
  await fs.writeFile(path.join(root,'index.html'),'index');await fs.writeFile(root+'-private/secret','secret');
  const {server,url}=await serve(root);
  t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  return {root,url};
}
function request(url,pathname,headers={}){
  return new Promise((resolve,reject)=>{
    const req=http.get(new URL(url),{path:pathname,headers},res=>{
      let body='';res.setEncoding('utf8');res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));res.on('error',reject);
    });req.on('error',reject);
  });
}
test('server contains paths and preserves index fallback',{timeout:5000},async t=>{
  const {url}=await setup(t);
  assert.equal((await request(url,'/index.html')).body,'index');
  assert.equal((await request(url,'/missing')).body,'index');
  assert.equal((await request(url,'/..%2fpublic-private/secret')).status,403);
});
test('server contains symlinks',{timeout:5000},async t=>{
  const {root,url}=await setup(t);
  try{await fs.symlink(root+'-private/secret',root+'/outside');await fs.symlink(root+'/index.html',root+'/inside');}
  catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code)){t.skip(`symlinks unavailable: ${e.code}`);return;}throw e;}
  assert.equal((await request(url,'/outside')).status,403);
  assert.equal((await request(url,'/inside')).body,'index');
});

test('bad URL returns 400 and server remains usable',{timeout:5000},async t=>{
  const {url}=await setup(t);
  assert.equal((await request(url,'/%')).status,400);
  assert.equal((await request(url,'/index.html')).body,'index');
});
test('byte ranges are bounded and invalid ranges do not crash',{timeout:5000},async t=>{
  const {root,url}=await setup(t);
  await fs.writeFile(root+'/empty','');
  for(const [range,status,body,contentRange] of [
    ['bytes=1-2',206,'nd','bytes 1-2/5'],['bytes=2-',206,'dex','bytes 2-4/5'],
    ['bytes=-2',206,'ex','bytes 3-4/5'],['bytes=-100',206,'index','bytes 0-4/5'],
    ['bytes=2-100',206,'dex','bytes 2-4/5'],['bytes=8-',416,'','bytes */5'],
    ['bytes=3-1',416,'','bytes */5'],['bytes=-0',416,'','bytes */5'],
    ['bytes=oops',200,'index',undefined],['bytes=0-1,3-4',200,'index',undefined],
  ]) {
    const res=await request(url,'/index.html',{range});
    assert.deepEqual([res.status,res.body,res.headers['content-range']],[status,body,contentRange],range);
    assert.equal((await request(url,'/index.html')).body,'index');
  }
  assert.equal((await request(url,'/empty',{range:'bytes=0-'})).status,416);
});

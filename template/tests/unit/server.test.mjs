import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import fsSync from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

// Test the actual HTTP helper without requiring the unrelated build dependencies.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const source = fsSync.readFileSync(new URL('../../scripts/lib.mjs', import.meta.url), 'utf8');
const serverSource = source.slice(source.indexOf('const TYPES ='), source.indexOf('// Uses a browser'));
const serve = vm.runInNewContext(serverSource.replace('export function serve', 'function serve') + '\nserve', {fs: fsSync, path, http, URL});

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
function request(url,pathname,headers={},method='GET'){
  return new Promise((resolve,reject)=>{
    const req=http.get(new URL(url),{path:pathname,headers,method},res=>{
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

async function singleFile(t) {
  const {root} = await setup(t);
  const name = 'clip = #%.mp4';
  await fs.writeFile(path.join(root, name), '0123456789');
  await fs.writeFile(path.join(root, 'private.txt'), 'private');
  await fs.mkdir(path.join(root, 'nested'));
  await fs.writeFile(path.join(root, 'nested', 'private.txt'), 'nested private');
  const {server, url} = await serve(root, {onlyFile: name});
  t.after(() => new Promise(resolve => {server.close(resolve); server.closeAllConnections();}));
  assert.equal(server.address().address, '127.0.0.1');
  return {root, name, url, route: '/' + encodeURIComponent(name)};
}

test('single-file server exposes no siblings, nested files, or index fallback', {timeout:5000}, async t => {
  const {url, route} = await singleFile(t);
  assert.equal((await request(url, route)).body, '0123456789');
  for (const target of ['/', '/index.html', '/private.txt', '/nested/private.txt', '/missing', '/..%2fpublic-private/secret', '/nested%5cprivate.txt']) {
    for (const method of ['GET', 'HEAD']) assert.equal((await request(url, target, {}, method)).status, 404, target);
  }
});

test('single-file server preserves MIME type, HEAD, and bounded byte ranges', {timeout:5000}, async t => {
  const {url, route} = await singleFile(t);
  const full = await request(url, route + '?cache=1');
  assert.equal(full.headers['content-type'], 'video/mp4');
  assert.equal(full.headers['accept-ranges'], 'bytes');
  assert.equal(full.headers['content-length'], '10');
  const head = await request(url, route, {}, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  assert.equal(head.headers['content-length'], '10');
  for (const [range, status, body, contentRange] of [
    ['bytes=2-4',206,'234','bytes 2-4/10'], ['bytes=-2',206,'89','bytes 8-9/10'],
    ['bytes=8-99',206,'89','bytes 8-9/10'], ['bytes=10-',416,'','bytes */10'],
  ]) {
    const response = await request(url, route, {range});
    assert.deepEqual([response.status, response.body, response.headers['content-range']], [status, body, contentRange]);
  }
  const partialHead = await request(url, route, {range:'bytes=2-4'}, 'HEAD');
  assert.equal(partialHead.status, 206);
  assert.equal(partialHead.body, '');
  assert.equal(partialHead.headers['content-length'], '3');
});

test('a missing selected file never falls back to index.html', {timeout:5000}, async t => {
  const {root, name, url, route} = await singleFile(t);
  await fs.unlink(path.join(root, name));
  assert.equal((await request(url, route)).status, 404);
});

test('single-file mode rejects invalid filename options', {timeout:5000}, async t => {
  const {root} = await setup(t);
  for (const onlyFile of ['', '.', '..', '../private.txt', 'nested/private.txt', 'nested\\private.txt', true, null]) {
    await assert.rejects(serve(root, {onlyFile}), /single filename/);
  }
});

test('single-file mode retains symlink containment', {timeout:5000}, async t => {
  const {root, name, url, route} = await singleFile(t);
  await fs.unlink(path.join(root, name));
  try { await fs.symlink(root + '-private/secret', path.join(root, name)); }
  catch (e) { if (['EPERM','EACCES','ENOSYS'].includes(e.code)) { t.skip(`symlinks unavailable: ${e.code}`); return; } throw e; }
  assert.equal((await request(url, route)).status, 403);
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

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {writeCacheFile,withCacheLock} from '../../scripts/voice/cache.mjs';

function fixture(t) {
  const parent=fileURLToPath(new URL('../../out/tests/',import.meta.url));
  fs.mkdirSync(parent,{recursive:true});
  const dir=fs.mkdtempSync(path.join(parent,'cache-helper-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('failed cache publication preserves existing data and removes staging files',t=>{
  const dir=fixture(t), file=path.join(dir,'voice.wav');
  fs.writeFileSync(file,'original');
  const rename=fs.renameSync;
  fs.renameSync=()=>{throw Error('simulated publish failure');};
  try {assert.throws(()=>writeCacheFile(file,Buffer.from('new')),/publish failure/);}
  finally {fs.renameSync=rename;}
  assert.equal(fs.readFileSync(file,'utf8'),'original');
  assert.deepEqual(fs.readdirSync(dir),['voice.wav']);
});
test('lock serializes callers and is released after errors',async t=>{
  const target=path.join(fixture(t),'runtime');let active=0, peak=0;
  await Promise.all(Array.from({length:4},()=>withCacheLock(target,async()=>{
    active++;peak=Math.max(peak,active);await sleep(20);active--;
  },{pollMs:5})));
  assert.equal(peak,1);
  await assert.rejects(withCacheLock(target,async()=>{throw Error('install failed');}),/install failed/);
  assert.equal(fs.existsSync(`${target}.lock`),false);
  assert.equal(await withCacheLock(target,async()=>42),42);
});
test('stale lock times out without stealing another writer lock',async t=>{
  const target=path.join(fixture(t),'runtime');fs.mkdirSync(`${target}.lock`);
  let called=false;
  await assert.rejects(withCacheLock(target,async()=>{called=true;},{timeoutMs:25,pollMs:5}),/Timed out.*cache lock/);
  assert.equal(called,false);
  assert.equal(fs.existsSync(`${target}.lock`),true);
});

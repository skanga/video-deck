import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const exec=promisify(execFile);
const root=fileURLToPath(new URL('../../',import.meta.url));
function fixture(t) {
  const parent=path.join(root,'out/tests');fs.mkdirSync(parent,{recursive:true});
  const dir=fs.mkdtempSync(path.join(parent,'cache-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('concurrent downloads use unique temporary files and publish complete assets',async t=>{
  const dir=fixture(t), previous=process.env.VIDEO_DECK_CACHE;
  const originalFetch=globalThis.fetch, rename=fs.renameSync;
  t.after(()=>{
    globalThis.fetch=originalFetch;fs.renameSync=rename;
    if(previous===undefined)delete process.env.VIDEO_DECK_CACHE;else process.env.VIDEO_DECK_CACHE=previous;
  });
  process.env.VIDEO_DECK_CACHE=dir;
  const sources=[];
  fs.renameSync=(from,to)=>{sources.push(from);return rename(from,to);};
  globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>{await sleep(20);return Buffer.alloc(256,7);}});
  // Give this isolated module a matching fixture digest; production pins remain intact.
  const digest=createHash('sha256').update(Buffer.alloc(256,7)).digest('hex');
  const original=fs.readFileSync(path.join(root,'scripts/voice/assets.mjs'),'utf8');
  const source=original.replace(/("voices\/af_alloy\.bin": ")[a-f0-9]{64}/,`$1${digest}`)
    .replace('"../npm.mjs"',JSON.stringify(pathToFileURL(path.join(root,'scripts/npm.mjs')).href))
    .replace('"./cache.mjs"',JSON.stringify(pathToFileURL(path.join(root,'scripts/voice/cache.mjs')).href));
  assert.ok(source.includes(`"voices/af_alloy.bin": "${digest}"`));
  const module=path.join(dir,'assets.mjs');fs.writeFileSync(module,source);
  const {voiceFile}=await import(pathToFileURL(module).href);
  const files=await Promise.all([voiceFile('af_alloy'),voiceFile('af_alloy')]);
  assert.equal(new Set(sources).size,2,'each writer owns a distinct temporary file');
  assert.deepEqual(fs.readFileSync(files[0]),Buffer.alloc(256,7));
  assert.deepEqual(fs.readdirSync(path.dirname(files[0])),['af_alloy.bin']);
});

test('concurrent runtime readers wait for one complete installation',async t=>{
  const dir=fixture(t), scripts=path.join(dir,'scripts'), cache=path.join(dir,'shared');
  fs.mkdirSync(path.join(scripts,'voice'),{recursive:true});
  for(const name of ['assets.mjs','cache.mjs']) {
    const source=path.join(root,'scripts/voice',name);
    if(fs.existsSync(source))fs.copyFileSync(source,path.join(scripts,'voice',name));
  }
  const started=path.join(dir,'started'), log=path.join(dir,'installs');
  fs.writeFileSync(path.join(scripts,'npm.mjs'),`
    import fs from 'node:fs';import path from 'node:path';
    export function runNpm(args){
      fs.appendFileSync(${JSON.stringify(log)},'install\\n');
      const dir=args[args.indexOf('--prefix')+1];
      const entry=path.join(dir,'node_modules/onnxruntime-web/dist/ort.node.min.mjs');
      fs.mkdirSync(path.dirname(entry),{recursive:true});
      fs.writeFileSync(entry,'export const ready=false;');
      fs.writeFileSync(${JSON.stringify(started)},'started');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1000);
      fs.writeFileSync(entry,'export const ready=true;');
    }
  `);
  const code=`import {loadOrt} from ${JSON.stringify(pathToFileURL(path.join(scripts,'voice/assets.mjs')).href)}; if(!(await loadOrt()).ready)throw Error('PARTIAL_RUNTIME');`;
  const options={env:{...process.env,VIDEO_DECK_CACHE:cache},timeout:15000};
  const first=exec(process.execPath,['--input-type=module','-e',code],options);
  const deadline=Date.now()+5000;
  while(!fs.existsSync(started)&&Date.now()<deadline)await sleep(10);
  assert.ok(fs.existsSync(started),'installer starts');
  const results=await Promise.allSettled([first,...Array.from({length:3},()=>exec(process.execPath,['--input-type=module','-e',code],options))]);
  for(const result of results)assert.equal(result.status,'fulfilled',result.reason?.stderr);
  assert.equal(fs.readFileSync(log,'utf8').trim().split('\n').length,1);
  assert.equal(fs.readdirSync(cache).filter(name=>name.endsWith('.lock')||name.includes('.install-')).length,0);
});

test('failed runtime installation is unpublished, cleaned up, and retryable',async t=>{
  const dir=fixture(t), scripts=path.join(dir,'scripts'), cache=path.join(dir,'shared');
  fs.mkdirSync(path.join(scripts,'voice'),{recursive:true});
  for(const name of ['assets.mjs','cache.mjs'])fs.copyFileSync(path.join(root,'scripts/voice',name),path.join(scripts,'voice',name));
  fs.writeFileSync(path.join(scripts,'npm.mjs'),`
    import fs from 'node:fs';import path from 'node:path';
    export function runNpm(args){
      const entry=path.join(args[args.indexOf('--prefix')+1],'node_modules/onnxruntime-web/dist/ort.node.min.mjs');
      fs.mkdirSync(path.dirname(entry),{recursive:true});
      fs.writeFileSync(entry,'export const ready=true;');
      if(process.env.CACHE_FAIL==='1')throw Error('simulated installation failure');
    }
  `);
  const code=`import {loadOrt} from ${JSON.stringify(pathToFileURL(path.join(scripts,'voice/assets.mjs')).href)}; if(!(await loadOrt()).ready)throw Error('PARTIAL_RUNTIME');`;
  const run=fail=>exec(process.execPath,['--input-type=module','-e',code],{env:{...process.env,VIDEO_DECK_CACHE:cache,CACHE_FAIL:fail},timeout:10000});
  await assert.rejects(run('1'),error=>{assert.match(error.stderr,/simulated installation failure/);return true;});
  assert.deepEqual(fs.readdirSync(cache),[]);
  await run('0');
  assert.equal(fs.readdirSync(cache).length,1);
});

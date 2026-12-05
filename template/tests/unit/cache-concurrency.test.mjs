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

function runtimeFixture(t) {
  const dir = fixture(t);
  const voice = path.join(dir, 'scripts/voice');
  const cache = path.join(dir, 'shared');
  const installs = path.join(dir, 'installs');
  fs.mkdirSync(voice, {recursive: true});
  for (const file of ['assets.mjs', 'cache.mjs', 'ort']) {
    fs.cpSync(path.join(root, 'scripts/voice', file), path.join(voice, file), {recursive: true});
  }
  fs.writeFileSync(path.join(dir, 'scripts/npm.mjs'), `
    import assert from 'node:assert/strict';
    import fs from 'node:fs';
    import path from 'node:path';
    export function runNpm(args, options) {
      const staging = args[2];
      assert.deepEqual(args, ['ci', '--prefix', staging, '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error']);
      assert.equal(options.timeout, 180000);
      for (const file of ['package.json', 'package-lock.json']) {
        assert.deepEqual(fs.readFileSync(path.join(staging, file)), fs.readFileSync(new URL('./voice/ort/' + file, import.meta.url)));
      }
      const pkg = path.join(staging, 'node_modules/onnxruntime-web');
      fs.mkdirSync(path.join(pkg, 'dist'), {recursive: true});
      fs.writeFileSync(path.join(pkg, 'dist/ort.node.min.mjs'), 'export const ready=true;');
      fs.appendFileSync(${JSON.stringify(installs)}, 'install\\n');
      if (process.env.INSTALL_MODE === 'fail') throw Error('simulated installation failure');
      if (process.env.INSTALL_MODE === 'slow') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
      if (process.env.INSTALL_MODE === 'incomplete') return;
      const manifest = JSON.parse(fs.readFileSync(path.join(staging, 'package.json')));
      fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({name: 'onnxruntime-web', version: manifest.dependencies['onnxruntime-web']}));
    }
  `);
  const code = `import {loadOrt} from ${JSON.stringify(pathToFileURL(path.join(voice, 'assets.mjs')).href)}; if (!(await loadOrt()).ready) throw Error('PARTIAL_RUNTIME');`;
  const run = (mode = '') => exec(process.execPath, ['--input-type=module', '-e', code], {
    env: {...process.env, VIDEO_DECK_CACHE: cache, INSTALL_MODE: mode}, timeout: 15000,
  });
  return {cache, installs, lock: path.join(voice, 'ort/package-lock.json'), run};
}

test('concurrent runtime readers wait for one complete installation', async t => {
  const {cache, installs, run} = runtimeFixture(t);
  await Promise.all(Array.from({length: 4}, () => run('slow')));
  assert.equal(fs.readFileSync(installs, 'utf8'), 'install\n');
  assert.equal(fs.readdirSync(cache).length, 1);
});

test('failed and incomplete runtime installations are unpublished and retryable', async t => {
  const {cache, run} = runtimeFixture(t);
  await assert.rejects(run('fail'), /simulated installation failure/);
  assert.deepEqual(fs.readdirSync(cache), []);
  await assert.rejects(run('incomplete'), /Incomplete runtime installation/);
  assert.deepEqual(fs.readdirSync(cache), []);
  await run();
  const [dir] = fs.readdirSync(cache);
  fs.writeFileSync(path.join(cache, dir, 'node_modules/onnxruntime-web/package.json'), '{}');
  await assert.rejects(run(), /Incomplete runtime cache/);
});

test('the bundled lockfile selects the runtime cache', async t => {
  const {cache, installs, lock, run} = runtimeFixture(t);
  const cacheName = () => 'onnxruntime-web-' + createHash('sha256').update(fs.readFileSync(lock)).digest('hex');
  const original = cacheName();
  await run();
  fs.appendFileSync(path.join(cache, original, 'package-lock.json'), ' ');
  await run();
  assert.equal(fs.readFileSync(installs, 'utf8'), 'install\n');
  fs.appendFileSync(lock, '\n');
  await run();
  assert.deepEqual(fs.readdirSync(cache).sort(), [original, cacheName()].sort());
  assert.equal(fs.readFileSync(installs, 'utf8'), 'install\ninstall\n');
});

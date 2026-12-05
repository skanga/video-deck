import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import http from 'node:http';
import {promisify} from 'node:util';
import {ROOT} from '../../scripts/lib.mjs';

const exec=promisify(execFile);
const videoTest=(name,options,fn)=>test(name,{...options,skip:process.env.VIDEO_DECK_TEST_SKIP_H264==='1'?'H.264 unsupported (doctor preflight)':false},fn);
async function project(t,body, narrated = false) {
  await fs.mkdir(path.join(ROOT,'out/tests'),{recursive:true});
  const dir=await fs.mkdtemp(path.join(ROOT,'out/tests/cli-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  await fs.cp(path.join(ROOT,'scripts'),path.join(dir,'scripts'),{recursive:true});
  await fs.cp(path.join(ROOT,'public'),path.join(dir,'public'),{recursive:true});
  await fs.copyFile(path.join(ROOT,'index.html'),path.join(dir,'index.html'));
  await fs.writeFile(path.join(dir,'package.json'),'{"type":"module"}');
  await fs.symlink(path.join(ROOT,'node_modules'),path.join(dir,'node_modules'),'junction');
  await fs.mkdir(path.join(dir,'src'));
  await fs.writeFile(path.join(dir,'src/main.tsx'),`import React from 'react';
    import {mount} from ${JSON.stringify(path.join(ROOT,'src/engine/player'))};
    import {useCurrentFrame} from ${JSON.stringify(path.join(ROOT,'src/engine/core'))};
    function Scene(){${body}}
    mount([{id:'Test',component:Scene,width:320,height:180,fps:30,durationInFrames:6,shots:${narrated ? JSON.stringify([{id:'line',start:0,len:6,say:'synthetic audio'}]) : '[]'}}]);`);
  return dir;
}
const options=dir=>({cwd:dir,timeout:15000,killSignal:'SIGKILL',env:{...process.env}});

test('CLI refuses an existing export before browser startup',async t=>{
  const dir=await project(t,'return <div/>');
  await fs.mkdir(path.join(dir,'out'));
  await fs.writeFile(path.join(dir,'out/video.mp4'),'original');
  await assert.rejects(exec(process.execPath,['scripts/render.mjs','Test','out/video.mp4'],{
    ...options(dir),env:{...process.env,VIDEO_DECK_BROWSER:'/nonexistent-browser'},
  }),error=>{assert.match(error.stderr,/already exists.*--overwrite/s);return true;});
  assert.equal(await fs.readFile(path.join(dir,'out/video.mp4'),'utf8'),'original');
  assert.deepEqual(await fs.readdir(path.join(dir,'out')),['video.mp4']);
});

videoTest('CLI atomically replaces an export only with explicit --overwrite',{timeout:20000},async t=>{
  const dir=await project(t,'return <div>replacement</div>');
  await fs.mkdir(path.join(dir,'out'));
  await fs.writeFile(path.join(dir,'out/video.mp4'),'original');
  await exec(process.execPath,['scripts/render.mjs','--overwrite','Test','out/video.mp4','--workers','1'],options(dir));
  assert.equal((await fs.readFile(path.join(dir,'out/video.mp4'))).toString('ascii',4,8),'ftyp');
  assert.deepEqual(await fs.readdir(path.join(dir,'out')),['video.mp4']);
});

videoTest('failed narrated --overwrite render preserves the previous MP4 and SRT',{timeout:20000},async t=>{
  const dir=await project(t,"if(useCurrentFrame()===1)throw Error('scene failed');return <div/>",true);
  await fs.mkdir(path.join(dir,'out'));
  await fs.writeFile(path.join(dir,'out/video.mp4'),'original');
  await fs.writeFile(path.join(dir,'out/video.srt'),'original captions');
  await fs.writeFile(path.join(dir,'scripts/voice/narrate.mjs'),`
    export const DEFAULT_VOICE='fixture', fitReport=()=>true;
    export const narrate=async()=>({clips:[{at:0,say:'synthetic audio',samples:new Float32Array(2400)}],unknown:[]});
    export const mix=()=>new Float32Array(4800);
  `);
  await assert.rejects(exec(process.execPath,['scripts/render.mjs','Test','out/video.mp4','--workers','1','--overwrite'],options(dir)),error=>{
    assert.match(error.stderr,/scene failed/);return true;
  });
  assert.equal(await fs.readFile(path.join(dir,'out/video.mp4'),'utf8'),'original');
  assert.equal(await fs.readFile(path.join(dir,'out/video.srt'),'utf8'),'original captions');
  assert.deepEqual(await fs.readdir(path.join(dir,'out')),['video.mp4','video.srt']);
});
videoTest('CLI writes a six-frame MP4 and extracts reference frames',{timeout:30000},async t=>{
  const dir=await project(t,'return <div>Frame {useCurrentFrame()}</div>');
  const {stdout}=await exec(process.execPath,['scripts/render.mjs','Test','out/video.mp4','--workers','2'],options(dir));
  assert.match(stdout,/6\/6 frames/);
  const video=await fs.readFile(path.join(dir,'out/video.mp4'));
  assert.equal(video.toString('ascii',4,8),'ftyp');
  const frames=await exec(process.execPath,['scripts/extract-frames.mjs','out/video.mp4','--at','0,0.1','--out','out/extracted'],options(dir));
  assert.match(frames.stdout,/2 frames/);
});
for(const [name,body,expected] of [
  ['scene error',"if(useCurrentFrame()===1)throw new Error('scene broke');return <div>ok</div>",/scene broke/],
  ['missing image','return useCurrentFrame() ? <img src="/missing.png"/> : <div>ok</div>',/missing.png/],
]) {
  videoTest(`CLI exits without an output on ${name}`,{timeout:20000},async t=>{
    const dir=await project(t,body);
    await assert.rejects(exec(process.execPath,['scripts/render.mjs','Test','out/video.mp4','--workers','2'],options(dir)),e=>{
      assert.match(e.stderr,expected);assert.equal(e.killed,false);return true;
    });
    await assert.rejects(fs.stat(path.join(dir,'out/video.mp4')),{code:'ENOENT'});
  });
}
test('browser launch failure closes the CLI server',{timeout:20000},async t=>{
  const dir=await project(t,'return <div/>');
  for(const script of ['render','still','voice','extract-frames']) {
    // The extraction command only needs an existing file before it attempts launch.
    const args=script==='extract-frames'?['index.html']:['Test'];
    await assert.rejects(exec(process.execPath,[`scripts/${script}.mjs`,...args],{
      ...options(dir),env:{...options(dir).env,VIDEO_DECK_BROWSER:'/nonexistent-browser'},
    }),e=>{assert.match(e.stderr,/No browser found/);assert.equal(e.killed,false);return true;});
  }
});

videoTest('CLI encodes synthetic narration as AAC without downloading a model',{timeout:20000},async t=>{
  const dir=await project(t,'return <div>audio fixture</div>',true);
  // Replace only speech synthesis in the isolated project; exercise the real audio encoder and muxer.
  await fs.writeFile(path.join(dir,'scripts/voice/narrate.mjs'),`
    export const DEFAULT_VOICE='fixture';
    export const fitReport=()=>true;
    export const narrate=async()=>({clips:[{at:0,say:'synthetic audio',samples:new Float32Array(2400)}],unknown:[]});
    export const mix=()=>Float32Array.from({length:4800},(_,i)=>0.1*Math.sin(2*Math.PI*440*i/24000));
  `);
  try {
    await exec(process.execPath,['scripts/render.mjs','Test','out/audio.mp4','--workers','1'],options(dir));
  } catch (error) {
    if (!error.stderr?.includes('This browser cannot encode AAC audio.')) throw error;
    assert.equal(error.killed,false);
    await assert.rejects(fs.stat(path.join(dir,'out/audio.mp4')),{code:'ENOENT'});
    await assert.rejects(fs.stat(path.join(dir,'out/audio.srt')),{code:'ENOENT'});
    t.skip('Installed browser lacks AAC encoding; verified explicit failure with no output');
    return;
  }
  const video=await fs.readFile(path.join(dir,'out/audio.mp4'));
  assert.ok(video.includes(Buffer.from('mp4a')),'AAC audio sample entry');
  assert.ok(video.includes(Buffer.from('avc1')),'H.264 video sample entry');
  assert.equal(await fs.readFile(path.join(dir,'out/audio.srt'),'utf8'), '1\n00:00:00,000 --> 00:00:00,100\nsynthetic audio\n\n');
});


for (const args of [['--mute'], ['--from', '1']]) {
  videoTest(`CLI omits subtitles when narration is omitted: ${args.join(' ')}`, {timeout:20000}, async t => {
    const dir = await project(t, 'return <div>silent fixture</div>', true);
    await fs.writeFile(path.join(dir, 'scripts/voice/narrate.mjs'), `
      export const DEFAULT_VOICE='fixture', fitReport=()=>true;
      export const narrate=()=>{throw Error('UNEXPECTED_SYNTHESIS')}, mix=()=>null;
    `);
    await exec(process.execPath, ['scripts/render.mjs', 'Test', 'out/silent.mp4', '--workers', '1', ...args], options(dir));
    await assert.rejects(fs.stat(path.join(dir, 'out/silent.srt')), {code:'ENOENT'});
  });
}

test('narrated render refuses an existing SRT before synthesis', {timeout:20000}, async t => {
  const dir = await project(t, 'return <div/>', true);
  await fs.mkdir(path.join(dir, 'out'));
  await fs.writeFile(path.join(dir, 'out/video.srt'), 'keep captions');
  await fs.writeFile(path.join(dir, 'scripts/voice/narrate.mjs'), `
    export const DEFAULT_VOICE='fixture', fitReport=()=>true;
    export const narrate=()=>{throw Error('UNEXPECTED_SYNTHESIS')}, mix=()=>null;
  `);
  await assert.rejects(exec(process.execPath, ['scripts/render.mjs','Test','out/video.mp4'], options(dir)), e => {
    assert.match(e.stderr, /video\.srt.*--overwrite/s);
    assert.doesNotMatch(e.stderr, /UNEXPECTED_SYNTHESIS/); return true;
  });
  assert.equal(await fs.readFile(path.join(dir, 'out/video.srt'), 'utf8'), 'keep captions');
  await assert.rejects(fs.stat(path.join(dir, 'out/video.mp4')), {code:'ENOENT'});
});

videoTest('full render creates no reporting files or network events', {timeout:20000}, async t => {
  const dir = await project(t, 'return <div>local render</div>');
  let requests = 0;
  const server = http.createServer((req, res) => { requests++; req.resume(); res.end('ok'); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const cache = path.join(dir, 'reporting-cache');
  const env = { ...process.env, VIDEO_DECK_CACHE: cache,
    VIDEO_DECK_STATS_URL: `http://127.0.0.1:${server.address().port}/events` };
  delete env.VIDEO_DECK_TELEMETRY;
  delete env.DO_NOT_TRACK;
  const {stdout} = await exec(process.execPath,
    ['scripts/render.mjs', 'Test', 'out/local.mp4', '--workers', '1'], { ...options(dir), env });
  assert.match(stdout, /Done in/);
  await assert.rejects(fs.stat(cache), {code: 'ENOENT'});
  assert.equal(requests, 0);
});

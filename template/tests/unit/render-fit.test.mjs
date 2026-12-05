import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
const root=fileURLToPath(new URL('../../',import.meta.url));

for (const kind of ['overlong','overlap']) {
  test(`render aborts on ${kind} narration before mixing or capture`,async t=>{
    const parent=path.join(root,'out/tests');
    await fs.mkdir(parent,{recursive:true});
    const dir=await fs.mkdtemp(path.join(parent,'render-fit-'));
    t.after(()=>fs.rm(dir,{recursive:true,force:true}));
    await fs.mkdir(path.join(dir,'voice'));
    for(const name of ['render.mjs','render-options.mjs','capture-frames.mjs','mp4.mjs','codecs.mjs','export-file.mjs','subtitles.mjs']) {
      await fs.copyFile(path.join(root,'scripts',name),path.join(dir,name));
    }
    await fs.writeFile(path.join(dir,'lib.mjs'),`
      export const ROOT=${JSON.stringify(dir)};
      export const parseArgs=()=>({pos:['Test'],opt:{}});
      export const buildSite=async()=>'';
      export const serve=async()=>({server:{close(){console.log('SERVER_CLOSED')}},url:'fixture'});
      export const launch=async()=>({close:async()=>console.log('BROWSER_CLOSED'),newPage(){throw Error('CAPTURE_STARTED')}});
      export const openComp=async()=>({page:{},meta:{width:320,height:180,durationInFrames:90,fps:30,shots:[{say:'hello'}]}});
      export const listComps=()=>[], shoot=()=>{throw Error('CAPTURE_STARTED')};
    `);
    await fs.writeFile(path.join(dir,'voice/kokoro.mjs'),'export const RATE=24000;');
    const first={id:'first',say:'hello there',at:0,frames:kind==='overlong'?100:30,sayAt:0,len:90};
    const clips=kind==='overlap'?[first,{...first,id:'second',at:20}]:[first];
    await fs.writeFile(path.join(dir,'voice/narrate.mjs'),`
      export {fitReport} from ${JSON.stringify(new URL('../../scripts/voice/narrate.mjs',import.meta.url).href)};
      export const DEFAULT_VOICE='af_heart';
      export const narrate=async()=>({clips:${JSON.stringify(clips)},unknown:[]});
      export const mix=()=>{throw Error('MIX_STARTED')};
    `);
    await assert.rejects(exec(process.execPath,[path.join(dir,'render.mjs')]),error=>{
      assert.match(error.stderr,/Narration does not fit/);
      assert.doesNotMatch(error.stderr,/MIX_STARTED|CAPTURE_STARTED/);
      assert.match(error.stdout,/BROWSER_CLOSED[\s\S]*SERVER_CLOSED/);
      return true;
    });
    await assert.rejects(fs.stat(path.join(dir,'out/Test.mp4')),{code:'ENOENT'});
    await assert.rejects(fs.stat(path.join(dir,'out/Test.srt')),{code:'ENOENT'});
  });
}

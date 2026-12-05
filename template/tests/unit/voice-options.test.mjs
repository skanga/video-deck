import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec = promisify(execFile);
const root = fileURLToPath(new URL('../../',import.meta.url));

// Isolate the real CLI from browsers and models; any work before validation fails loudly.
for (const mode of ['sentence','film']) {
  test(`voice ${mode} rejects invalid speeds before any work`, async t => {
    const parent = path.join(root,'out/tests');
    await fs.mkdir(parent,{recursive:true});
    const dir = await fs.mkdtemp(path.join(parent,'voice-options-'));
    t.after(() => fs.rm(dir,{recursive:true,force:true}));
    await fs.mkdir(path.join(dir,'voice'));
    for (const name of ['voice.mjs','render-options.mjs']) await fs.copyFile(path.join(root,'scripts',name),path.join(dir,name));
    await fs.writeFile(path.join(dir,'lib.mjs'), `
      export const ROOT=${JSON.stringify(dir)};
      export const parseArgs=()=>({pos:[],opt:{speed:process.argv[2],${mode === 'sentence' ? "say:'hello'" : ''}}});
      export const buildSite=()=>{throw Error('BUILD_STARTED')};
      export const launch=buildSite, listComps=buildSite, serve=buildSite;
    `);
    await fs.writeFile(path.join(dir,'voice/assets.mjs'), 'export const VOICES=[];');
    await fs.writeFile(path.join(dir,'voice/kokoro.mjs'), `
      export const RATE=24000;
      export const toPhonemes=()=>{throw Error('MODEL_STARTED')};
      export const toWav=toPhonemes;
      export const Speaker={load:toPhonemes};
    `);
    await fs.writeFile(path.join(dir,'voice/narrate.mjs'), `
      export const DEFAULT_VOICE='af_heart';
      export const readPronunciations=()=>({});
      export const fitReport=()=>true, mix=()=>null, narrate=()=>null;
    `);
    for (const speed of ['0','-1','Infinity','NaN','abc','']) {
      await assert.rejects(exec(process.execPath,[path.join(dir,'voice.mjs'),speed]), error => {
        assert.match(error.stderr,/--speed must be a positive finite number/);
        assert.doesNotMatch(error.stderr,/BUILD_STARTED|MODEL_STARTED/);
        return true;
      });
    }
  });
}

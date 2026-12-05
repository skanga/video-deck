import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

// Captions move above the subtitle area only in narrated films (and their per-shot compositions).
const root=fileURLToPath(new URL('../../',import.meta.url));
const bundled=await build({
  stdin:{contents:`
    import React from 'react';
    import {renderToStaticMarkup} from 'react-dom/server';
    import {FrameProvider} from './src/engine';
    import {filmCompositions} from './src/kit/timeline';
    import {Caption} from './src/kit/ui';
    const Scene=()=><Caption enter={1}>Remember this</Caption>;
    const Fixed=()=><Caption enter={1} bottom={70}>Remember this</Caption>;
    export const render=(component,say)=>filmCompositions('V',[{id:'a',component,len:60,say}]).map(c=>
      renderToStaticMarkup(<FrameProvider frame={20} config={c}><c.component/></FrameProvider>));
    export {Scene,Fixed};`,loader:'tsx',resolveDir:root},
  bundle:true,platform:'node',format:'esm',packages:'external',write:false,logLevel:'error',
});
// Written inside the project so Node resolves react/react-dom from node_modules.
fs.mkdirSync(path.join(root,'out/tests'),{recursive:true});
const file=path.join(fs.mkdtempSync(path.join(root,'out/tests/caption-')),'bundle.mjs');
fs.writeFileSync(file,bundled.outputFiles[0].text);
const {render,Scene,Fixed}=await import(pathToFileURL(file).href);
fs.rmSync(path.dirname(file),{recursive:true,force:true});
const bottoms=html=>[...html.matchAll(/bottom:(\d+)px/g)].map(m=>Number(m[1]));

test('silent films keep the caption at the default position',()=>{
  for(const html of render(Scene))assert.deepEqual(bottoms(html),[52]);
});
test('narrated films and their per-shot compositions lift the caption above subtitles',()=>{
  for(const html of render(Scene,'A spoken line.'))assert.deepEqual(bottoms(html),[190]);
});
test('an explicit bottom always wins',()=>{
  for(const html of render(Fixed,'A spoken line.'))assert.deepEqual(bottoms(html),[70]);
});

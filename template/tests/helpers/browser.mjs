import fs from 'node:fs/promises';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { ROOT, launch, serve } from '../../scripts/lib.mjs';

export async function fixture(t, components) {
  const parent = path.join(ROOT, 'out/tests');
  await fs.mkdir(parent, { recursive: true });
  const dir = await fs.mkdtemp(path.join(parent, 'browser-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'index.html'), '<div id="root"></div><script src="main.js"></script>');
  await esbuild.build({
    stdin: { contents: `import React from 'react';
      import {mount} from './src/engine/player';
      import {useCurrentFrame} from './src/engine/core';
      ${components}
      mount(comps.map(([id, component]) => ({id, component, width:320, height:180, fps:30, durationInFrames:6})));`,
      loader: 'tsx', resolveDir: ROOT },
    bundle: true, format: 'iife', outfile: path.join(dir, 'main.js'),
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const { server, url } = await serve(dir);
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const browser = await launch();
  t.after(() => browser.close());
  return { browser, url, dir };
}

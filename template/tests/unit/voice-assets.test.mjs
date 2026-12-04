import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Corrupt pinned cache entries must not reach dictionary parsing or trigger silent downloads.
test('cached pinned assets are checksummed before reuse', async t => {
  const parent = fileURLToPath(new URL('../../out/tests/',import.meta.url));
  await fs.mkdir(parent,{recursive:true});
  const dir = await fs.mkdtemp(path.join(parent,'voice-assets-'));
  const previous = process.env.VIDEO_DECK_CACHE;
  const fetch = globalThis.fetch;
  t.after(async () => {
    globalThis.fetch=fetch;
    if (previous === undefined) delete process.env.VIDEO_DECK_CACHE;
    else process.env.VIDEO_DECK_CACHE=previous;
    await fs.rm(dir,{recursive:true,force:true});
  });
  process.env.VIDEO_DECK_CACHE=dir;
  globalThis.fetch=async()=>{throw Error('unexpected download');};
  const assets = await import(`../../scripts/voice/assets.mjs?test=${Date.now()}`);
  const cached = path.join(dir,'misaki','fba1236595f2d2bf21d414ba6e57d25256afada3','us_gold.json');
  await fs.mkdir(path.dirname(cached),{recursive:true});
  await fs.writeFile(cached,'corrupt');
  await assert.rejects(assets.dictionaryFiles(), /checksum mismatch.*cached/i);
  assert.equal(await fs.readFile(cached,'utf8'),'corrupt','leave removal/recovery to the user');
});

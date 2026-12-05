import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {VOICES} from '../../scripts/voice/assets.mjs';

test('every supported voice has an expected SHA-256 digest', async () => {
  const source = await fs.readFile(new URL('../../scripts/voice/assets.mjs', import.meta.url), 'utf8');
  const pinned = new Map([...source.matchAll(/"voices\/([^"/]+)\.bin": "([a-f0-9]{64})"/g)].map(m => [m[1], m[2]]));
  assert.deepEqual([...pinned.keys()].sort(), [...VOICES].sort());
});

for (const cached of [false, true]) {
  test(`all voices reject corrupt ${cached ? 'cached files' : 'mirror downloads'}`, async t => {
    const parent = fileURLToPath(new URL('../../out/tests/', import.meta.url));
    await fs.mkdir(parent, {recursive: true});
    const dir = await fs.mkdtemp(path.join(parent, 'voice-integrity-'));
    const previous = {cache: process.env.VIDEO_DECK_CACHE, mirror: process.env.VIDEO_DECK_KOKORO_URL, fetch: globalThis.fetch};
    t.after(async () => {
      globalThis.fetch = previous.fetch;
      for (const [key, value] of [['VIDEO_DECK_CACHE', previous.cache], ['VIDEO_DECK_KOKORO_URL', previous.mirror]]) {
        if (value === undefined) delete process.env[key]; else process.env[key] = value;
      }
      await fs.rm(dir, {recursive: true, force: true});
    });
    process.env.VIDEO_DECK_CACHE = dir;
    process.env.VIDEO_DECK_KOKORO_URL = 'https://mirror.invalid/kokoro';
    const assets = await import(`../../scripts/voice/assets.mjs?integrity=${cached}`);
    for (const voice of assets.VOICES) {
      await t.test(voice, async () => {
        const file = path.join(dir, 'kokoro', assets.KOKORO_REV, 'voices', `${voice}.bin`);
        if (cached) {
          await fs.mkdir(path.dirname(file), {recursive: true});
          await fs.writeFile(file, 'corrupt');
        }
        let requests = 0;
        globalThis.fetch = async url => {
          requests++;
          assert.equal(url, `https://mirror.invalid/kokoro/voices/${voice}.bin`);
          return {ok: true, arrayBuffer: async () => new TextEncoder().encode('corrupt').buffer};
        };
        await assert.rejects(assets.voiceFile(voice), /checksum mismatch/i);
        assert.equal(requests, cached ? 0 : 1);
        if (cached) assert.equal(await fs.readFile(file, 'utf8'), 'corrupt');
        else await assert.rejects(fs.stat(file), {code: 'ENOENT'});
      });
    }
  });
}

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

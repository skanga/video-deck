import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../../scripts/still.mjs', import.meta.url), 'utf8').replace(/^import .*;\r?\n/gm, '');
const lib = fs.readFileSync(new URL('../../scripts/lib.mjs', import.meta.url), 'utf8');
const parseArgs = vm.runInNewContext(`(${lib.match(/export function parseArgs\([\s\S]*?\n\}/)[0].replace('export ', '')})`);

async function run(args = [], overrides = {}) {
  const captured = [], written = [], sheets = [];
  let builds = 0, launches = 0, closed = false, stopped = false, error;
  const meta = {id: 'Video', width: 320, height: 180, fps: 30, durationInFrames: 120,
    shots: [{id: 'first', start: 0, len: 60}, {id: 'second', start: 60, len: 60}], ...overrides};
  const context = vm.createContext({
    fs: {writeFileSync: file => written.push(file)}, path,
    process: {argv: ['node', 'still.mjs', 'Video', ...args]}, console: {log() {}}, parseArgs,
    buildSite: async () => { builds++; return 'site'; },
    serve: async () => ({url: 'fixture', server: {close() { stopped = true; }}}),
    launch: async () => { launches++; return {close: async () => { closed = true; }}; },
    openComp: async () => ({page: {}, meta}), listComps: async () => [meta],
    runDir: () => '/stills', shoot: async (_, frame) => { captured.push(frame); return Buffer.from('png'); },
    contactSheet: async (_, items, out) => { sheets.push(JSON.parse(JSON.stringify(items))); return out; },
  });
  try { await vm.runInContext(`(async () => {${source}\n})()`, context); }
  catch (e) { error = e; }
  return {captured, written, sheets, builds, launches, closed, stopped, error};
}

for (const args of [
  ['--shots', '--cuts'], ['--shots', '0'], ['--cuts', 'end'],
  ['0', '--shots', '--cuts'], ['bad-frame', '--shots'],
]) {
  test(`rejects conflicting selectors before build: ${args.join(' ')}`, async () => {
    const result = await run(args);
    assert.match(result.error?.message ?? '', /mutually exclusive/i);
    assert.equal(result.builds, 0);
    assert.equal(result.launches, 0);
  });
}

test('boundary cuts capture unique clamped frames and retain every label', async () => {
  const result = await run(['--cuts', '--sheet'], {durationInFrames: 20,
    shots: [{id: 'first', start: 0, len: 5}, {id: 'intro', start: 5, len: 15}]});
  assert.equal(result.error, undefined);
  assert.deepEqual(result.captured, [0, 13, 19]);
  assert.equal(new Set(result.written).size, result.written.length);
  assert.deepEqual(result.sheets[0].map(([, cap]) => cap), [
    'frame 0 · 0.00s · intro -24; intro -8',
    'frame 13 · 0.43s · intro +8',
    'frame 19 · 0.63s · intro +24',
  ]);
  assert.equal(result.closed, true);
  assert.equal(result.stopped, true);
});

test('overlapping transition samples preserve labels from both shots', async () => {
  const result = await run(['--cuts', '--sheet'], {shots: [
    {id: 'first', start: 0, len: 40}, {id: 'second', start: 40, len: 16}, {id: 'third', start: 56, len: 64},
  ]});
  assert.equal(result.error, undefined);
  assert.deepEqual(result.captured, [16, 32, 48, 64, 80]);
  const captions = result.sheets[0].map(([, cap]) => cap);
  assert.ok(captions.includes('frame 32 · 1.07s · second -8; third -24'));
  assert.ok(captions.includes('frame 48 · 1.60s · second +8; third -8'));
  assert.ok(captions.includes('frame 64 · 2.13s · second +24; third +8'));
});

test('positional duplicates and equivalent seconds keep first-request order', async () => {
  const result = await run(['end', '30', '1s', 'end', '0', '--sheet']);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.captured, [119, 30, 0]);
  assert.equal(result.sheets[0].length, 3);
});

test('one unique frame does not produce a redundant contact sheet', async () => {
  const result = await run(['0', '0', '--sheet']);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.captured, [0]);
  assert.deepEqual(result.sheets, []);
});

test('shot sampling retains its frame choices and labels', async () => {
  const result = await run(['--shots', '--sheet']);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.captured, [20, 80]);
  assert.deepEqual(result.sheets[0].map(([, cap]) => cap), [
    'frame 20 · 0.67s · first', 'frame 80 · 2.67s · second',
  ]);
});

test('default frame and single-shot cuts fallback remain frame zero', async () => {
  for (const [args, meta] of [[[], {}], [['--cuts'], {shots: [{id: 'only', start: 0, len: 120}]}]]) {
    const result = await run(args, meta);
    assert.equal(result.error, undefined);
    assert.deepEqual(result.captured, [0]);
  }
});

test('invalid positional frames and compositions without shots still reject', async () => {
  for (const [args, meta, pattern] of [
    [['bad-frame'], {}, /Invalid frame/], [['120'], {}, /past the end/],
    [['--shots'], {shots: []}, /need a film composition/],
  ]) {
    const result = await run(args, meta);
    assert.match(result.error?.message ?? '', pattern);
    assert.deepEqual(result.captured, []);
    assert.equal(result.closed, true);
    assert.equal(result.stopped, true);
  }
});

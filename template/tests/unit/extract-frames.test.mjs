import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../../scripts/extract-frames.mjs', import.meta.url), 'utf8').replace(/^import .*;\r?\n/gm, '');

// Run the CLI with a controlled media element: no browser or codec dependencies.
async function run(opt = {}, config = {}) {
  const writes = [], listeners = new Map(), timers = new Map();
  let launches = 0, closed = false, stopped = false, seeks = 0, captures = 0, served;
  let current = config.current ?? 0;
  const video = {
    readyState: config.readyState ?? 2, seeking: config.seeking ?? false,
    videoWidth: 16, videoHeight: 9, error: config.existingError ? {message: 'decode failed'} : null,
    addEventListener(name, fn) { listeners.set(name, fn); },
    removeEventListener(name, fn) { if (listeners.get(name) === fn) listeners.delete(name); },
    get currentTime() { return current; },
    set currentTime(value) {
      seeks++;
      if (config.setterError) throw new Error('setter failed');
      const same = current === value;
      current = value;
      if (config.stall || (same && !video.seeking && video.readyState >= 2)) return;
      queueMicrotask(() => {
        video.seeking = false;
        video.readyState = 2;
        const event = config.mediaError ? 'error' : 'seeked';
        if (config.mediaError) video.error = {message: 'decode failed'};
        try { (listeners.get(event) ?? video['on' + event])?.(); } catch { /* browser callback exceptions do not reject evaluate */ }
      });
    },
  };
  const document = {
    querySelector: () => video,
    createElement: () => ({
      getContext: () => ({drawImage() { captures++; if (config.captureError) throw new Error('capture failed'); }}),
      toDataURL: () => 'data:image/png;base64,cG5n',
    }),
  };
  let evaluations = 0;
  const context = vm.createContext({
    fs: {existsSync: () => true, writeFileSync: (...args) => writes.push(args)}, path, Buffer,
    process: {argv: [], exit() { throw new Error('unexpected exit'); }}, console: {log() {}, error() {}},
    parseArgs: () => ({pos: ['test.mp4'], opt}), runDir: () => '/frames', contactSheet: async () => {},
    serve: async (...args) => { served = args; return {url: 'http://localhost/', server: {close() { stopped = true; }}}; },
    launch: async () => { launches++; return {
      close: async () => { closed = true; },
      newPage: async () => ({goto: async () => {}, evaluate: async (fn, arg) => {
        if (++evaluations === 1) return {w: 16, h: 9, dur: config.duration ?? 5};
        return fn(arg);
      }}),
    }; },
    document,
    setTimeout(fn) { const id = setTimeout(() => { timers.delete(id); fn(); }, 10); timers.set(id, true); return id; },
    clearTimeout(id) { timers.delete(id); clearTimeout(id); },
  });
  let watchdog, error;
  try {
    await Promise.race([
      vm.runInContext(`(async () => { ${source}\n })()`, context),
      new Promise((_, reject) => { watchdog = setTimeout(() => reject(new Error('test watchdog: CLI hung')), 100); }),
    ]);
  } catch (e) { error = e; }
  finally { clearTimeout(watchdog); for (const id of timers.keys()) clearTimeout(id); }
  return {error, writes, launches, closed, stopped, seeks, captures, served, listeners: listeners.size, timers: timers.size};
}

test('frame extraction restricts serving to the selected video', async () => {
  const result = await run({at: '1'});
  assert.equal(result.error, undefined);
  assert.equal(result.served[0], path.dirname(path.resolve('test.mp4')));
  assert.equal(result.served[1]?.onlyFile, 'test.mp4');
});

for (const every of ['0', '-1', 'abc', 'Infinity', '', ' ', true]) {
  test(`rejects --every ${JSON.stringify(every)} before launching`, async () => {
    const result = await run({every});
    assert.match(result.error?.message ?? '', /--every must be/);
    assert.equal(result.launches, 0);
  });
}
for (const at of ['foo', '-1', 'Infinity', '', ' ', '1,,2', '1,', true]) {
  test(`rejects --at ${JSON.stringify(at)} before launching`, async () => {
    const result = await run({at});
    assert.match(result.error?.message ?? '', /--at must be/);
    assert.equal(result.launches, 0);
  });
}
test('validates every even when at is also supplied', async () => {
  assert.match((await run({at: '1', every: '0'})).error?.message ?? '', /--every must be/);
});
for (const duration of [NaN, Infinity, -1]) {
  test(`rejects invalid duration ${duration}`, async () => {
    assert.match((await run({at: '1'}, {duration})).error?.message ?? '', /duration/i);
  });
}
test('bounds generated frame counts before allocation', async () => {
  assert.match((await run({every: '1e-20'})).error?.message ?? '', /frame.*limit|at most/i);
});
test('clamps and deduplicates timestamps while preserving order', async () => {
  const result = await run({at: '1,1,10,20,2'});
  assert.equal(result.error, undefined);
  assert.deepEqual(result.writes.map(([name]) => path.basename(name)), ['test-001.00s.png', 'test-004.95s.png', 'test-002.00s.png']);
});
test('default interval captures zero immediately and then seeks', async () => {
  const result = await run();
  assert.equal(result.error, undefined);
  assert.equal(result.writes.length, 3);
  assert.equal(result.seeks, 2);
  assert.equal(result.listeners, 0);
  assert.equal(result.timers, 0);
  assert.equal(result.closed, true);
  assert.equal(result.stopped, true);
});
test('very short videos clamp all requested timestamps to zero', async () => {
  const result = await run({at: '0,1,2'}, {duration: 0.02});
  assert.equal(result.error, undefined);
  assert.equal(result.writes.length, 1);
  assert.equal(result.seeks, 0);
});
test('nearby decoded frame can be captured without seeking', async () => {
  const result = await run({at: '1'}, {current: 1.0005});
  assert.equal(result.error, undefined);
  assert.equal(result.seeks, 0);
  assert.equal(result.captures, 1);
});
test('shortcut capture errors reject too', async () => {
  const result = await run({at: '0'}, {captureError: true});
  assert.match(result.error?.message ?? '', /capture failed/);
  assert.equal(result.closed, true);
  assert.equal(result.stopped, true);
  assert.equal(result.writes.length, 0);
});
for (const config of [{seeking: true}, {readyState: 1}]) {
  test(`does not shortcut an undecoded or seeking frame ${JSON.stringify(config)}`, async () => {
    const result = await run({at: '0'}, config);
    assert.equal(result.error, undefined);
    assert.equal(result.seeks, 1);
    assert.equal(result.captures, 1);
  });
}
for (const [config, message] of [
  [{stall: true}, /timed out/i], [{mediaError: true}, /decode failed/],
  [{existingError: true}, /decode failed/], [{setterError: true}, /setter failed/],
  [{captureError: true}, /capture failed/],
]) {
  test(`rejects and cleans up ${JSON.stringify(config)}`, async () => {
    const result = await run({at: '1'}, config);
    assert.match(result.error?.message ?? '', message);
    assert.equal(result.closed, true);
    assert.equal(result.stopped, true);
    assert.equal(result.listeners, 0);
    assert.equal(result.timers, 0);
    assert.equal(result.writes.length, 0);
  });
}

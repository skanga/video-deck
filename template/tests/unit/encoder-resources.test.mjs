import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../../scripts/render.mjs', import.meta.url), 'utf8');
const functions = source.slice(source.indexOf('async function startEncoder'), source.indexOf('\nawait buildSite()'));

function harness(kind, failure) {
  const resources = [], events = [];
  let encoder, peak = 0;
  class Resource {
    constructor() {
      if (failure === 'construct') throw new Error('construct failed');
      this.closed = false;
      resources.push(this);
    }
    close() { assert.equal(this.closed, false); this.closed = true; }
  }
  class Encoder {
    static async isConfigSupported() { return {supported: true}; }
    constructor(callbacks) { encoder = this; this.callbacks = callbacks; this.state = 'unconfigured'; this.encodeQueueSize = 0; }
    configure() {
      if (failure === 'configure') throw new Error('configure failed');
      this.state = 'configured';
    }
    encode(input) {
      assert.equal(input.closed, false);
      if (failure === 'encode') throw new Error('encode failed');
      this.encodeQueueSize++;
      if (failure === 'async' && kind === 'video') this.encodeQueueSize = 7;
      peak = Math.max(peak, this.encodeQueueSize);
      setTimeout(() => {
        this.encodeQueueSize = Math.max(0, this.encodeQueueSize - 1);
        if (failure === 'async' && this.state !== 'closed') {
          this.state = 'closed';
          this.callbacks.error(new Error('async failed'));
        }
      }, 0);
    }
    async flush() {
      events.push('flush');
      if (failure === 'flush') throw new Error('flush failed');
      this.callbacks.output({byteLength: 1, copyTo: b => { b[0] = 1; }, type: 'key', timestamp: 0},
        {decoderConfig: {description: new Uint8Array([1, 2])}});
    }
    close() { assert.notEqual(this.state, 'closed', 'must not close an already closed codec'); this.state = 'closed'; events.push('close'); }
  }
  const context = vm.createContext({
    Buffer, Uint8Array, ArrayBuffer, Float32Array, Blob, atob, btoa, setTimeout,
    videoConfigs: () => [{codec: 'test'}], audioConfig: () => ({}), RATE: 24000,
    VideoEncoder: Encoder, AudioEncoder: Encoder, VideoFrame: Resource, AudioData: Resource,
    createImageBitmap: async () => {
      const bitmap = {closed: false, close() { assert.equal(this.closed, false); this.closed = true; }};
      resources.push(bitmap);
      return bitmap;
    },
    OfflineAudioContext: class {
      createBuffer() { return {copyToChannel() {}}; }
      createBufferSource() { return {connect() {}, start() {}}; }
      async startRendering() { return {getChannelData: () => new Float32Array(4800 * 20 + 1)}; }
    },
  });
  context.window = context;
  const page = {
    exposeFunction: async (name, fn) => { context[name] = async (...args) => {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (failure === 'delivery') throw new Error('delivery failed');
      const result = fn(...args);
      events.push('delivery');
      return result;
    }; },
    evaluate: async (fn, arg) => fn(arg),
  };
  const api = vm.runInContext(`${functions}\n({startEncoder, encodeAudio})`, context);
  return {
    resources, events,
    start: () => api.startEncoder(page, {width: 16, height: 16, fps: 30, bitrate: 1000}),
    get encoder() { return encoder; }, get peak() { return peak; },
    async run() {
      if (kind === 'audio') return api.encodeAudio(page, new Float32Array(10));
      const enc = await api.startEncoder(page, {width: 16, height: 16, fps: 30, bitrate: 1000});
      await enc.encode(Buffer.from('jpeg'), 0);
      return enc.finish();
    },
  };
}

for (const kind of ['audio', 'video']) {
  for (const failure of [undefined, 'configure', 'construct', 'encode', 'flush']) {
    test(`${kind} releases resources after ${failure ?? 'success'}`, async () => {
      const h = harness(kind, failure);
      if (failure) await assert.rejects(h.run(), new RegExp(`${failure} failed`));
      else await h.run();
      assert.equal(h.encoder.state, 'closed');
      assert.ok(h.resources.every(r => r.closed), 'all caller-owned media resources must close');
      if (!failure) assert.ok(h.events.indexOf('close') > h.events.indexOf('flush'));
      if (kind === 'video' && !failure) assert.ok(h.events.lastIndexOf('delivery') < h.events.indexOf('close'));
    });
  }
}
test('audio queue is bounded and every chunk is closed', async () => {
  const h = harness('audio');
  await h.run();
  assert.ok(h.peak <= 7, `queue grew to ${h.peak}`);
  assert.equal(h.resources.length, 21);
  assert.ok(h.resources.every(r => r.closed));
});
test('asynchronous audio errors stop queueing and preserve the original failure', async () => {
  const h = harness('audio', 'async');
  await assert.rejects(h.run(), /async failed/);
  assert.equal(h.encoder.state, 'closed');
  assert.ok(h.resources.length < 21);
  assert.ok(h.resources.every(r => r.closed));
});
test('video output delivery failure still closes the encoder', async () => {
  const h = harness('video', 'delivery');
  await assert.rejects(h.run(), /delivery failed/);
  assert.equal(h.encoder.state, 'closed');
});
test('video errors during backpressure preserve the failure without double closing', async () => {
  const h = harness('video', 'async');
  await assert.rejects(h.run(), /async failed/);
  assert.equal(h.encoder.state, 'closed');
  assert.ok(h.resources.every(r => r.closed));
});
test('video encoder can be closed without finish and closing is idempotent', async () => {
  const h = harness('video');
  const enc = await h.start();
  await enc.close();
  await enc.close();
  assert.equal(h.encoder.state, 'closed');
  assert.deepEqual(h.events, ['close']);
});

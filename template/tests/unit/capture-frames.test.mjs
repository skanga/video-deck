import test from 'node:test';
import assert from 'node:assert/strict';
import { captureFrames } from '../../scripts/capture-frames.mjs';

const sleep = ms=>new Promise(r=>setTimeout(r,ms));
for (const phase of ['capture', 'encode']) {
  for (const lateFailure of [false, true]) {
    test(`${phase} failure returns before pending capture ${lateFailure ? 'rejects' : 'resolves'}`, async () => {
      let started, resolvePending, rejectPending, timer, capturedAtFailure;
      const pendingStarted = new Promise(resolve => { started = resolve; });
      const pending = new Promise((resolve, reject) => { resolvePending = resolve; rejectPending = reject; });
      const original = new Error(`${phase} failed`);
      const captured = [], encoded = [];
      const task = captureFrames({from:0, to:4, workers:2,
        capture: async f => {
          captured.push(f);
          if (f === 2) { started(); return pending; }
          await pendingStarted;
          if (phase === 'capture') throw original;
          return f;
        },
        encode: async f => { encoded.push(f); throw original; },
      }).then(() => null, error => error);
      try {
        assert.equal(await Promise.race([task, new Promise(resolve => {
          timer = setTimeout(() => resolve('timed out waiting for failure'), 500);
        })]), original);
        capturedAtFailure = [...captured];
      } finally {
        clearTimeout(timer);
        if (lateFailure) rejectPending(new Error('browser closed'));
        else resolvePending(2);
        await task;
      }
      await sleep(10);
      assert.deepEqual(captured, capturedAtFailure);
      assert.ok(!captured.includes(3), 'pending worker must not capture its next frame');
      assert.deepEqual(encoded, phase === 'capture' ? [] : [0]);
    });
  }
}
test('parallel capture encodes each frame in order',async()=>{
  const frames=[];
  await captureFrames({from:2,to:8,workers:2,capture:async(f)=>{await sleep(f%2);return f;},encode:async(buf,i)=>frames.push([buf,i])});
  assert.deepEqual(frames,[[2,0],[3,1],[4,2],[5,3],[6,4],[7,5]]);
});
for(const phase of ['capture','encode']) {
  test(`${phase} failure cancels backpressure workers`,{timeout:2000},async()=>{
    let calls=0;
    await assert.rejects(captureFrames({from:0,to:600,workers:4,
      capture:async(f)=>{calls++;if(f===0){await sleep(30);if(phase==='capture')throw new Error('capture failed');}return f;},
      encode:async()=>{throw new Error('encode failed');},
    }),new RegExp(phase+' failed'));
    const stopped=calls;await sleep(30);assert.equal(calls,stopped);assert.ok(calls<600);
  });
}

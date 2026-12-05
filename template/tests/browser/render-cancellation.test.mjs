import test from 'node:test';
import assert from 'node:assert/strict';
import {launch} from '../../scripts/lib.mjs';
import {captureFrames} from '../../scripts/capture-frames.mjs';

test('capture failure reaches cleanup while another browser evaluation is pending', {timeout:15000}, async () => {
  const browser = await launch();
  let timer, task;
  try {
    const page = await browser.newPage();
    let started;
    const pendingStarted = new Promise(resolve => { started = resolve; });
    const original = new Error('scene failed');
    task = captureFrames({from:0, to:4, workers:2,
      capture: async f => {
        if (f === 0) { await pendingStarted; throw original; }
        const pending = page.evaluate(() => {
          window.capturePending = true;
          return new Promise(() => {});
        });
        await page.waitForFunction(() => window.capturePending);
        started();
        return pending;
      },
      encode: async () => {},
    }).then(() => null, error => error);
    assert.equal(await Promise.race([task, new Promise(resolve => {
      timer = setTimeout(() => resolve('failure did not reach browser cleanup'), 1000);
    })]), original);
  } finally {
    clearTimeout(timer);
    await browser.close();
    await task;
  }
});

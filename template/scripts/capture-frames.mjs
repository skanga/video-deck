import { setTimeout as sleep } from 'node:timers/promises';

// Capture contiguous ranges concurrently, with bounded lookahead and ordered encoding.
export async function captureFrames({ from, to, workers, capture, encode }) {
  const controller = new AbortController();
  const { signal } = controller;
  const ready = new Map(), waiters = new Map();
  let next = from;
  const fail = (error) => {
    if (!signal.aborted) {
      controller.abort(error);
      for (const { reject } of waiters.values()) reject(error);
      waiters.clear();
    }
    throw error;
  };
  const take = async (f) => {
    signal.throwIfAborted();
    if (!ready.has(f)) await new Promise((resolve, reject) => waiters.set(f, { resolve, reject }));
    const frame = ready.get(f);
    ready.delete(f);
    return frame;
  };
  const per = Math.ceil((to - from) / workers);
  const tasks = Array.from({ length: workers }, (_, w) => (async () => {
    for (let f = from + w * per; f < Math.min(to, from + (w + 1) * per); f++) {
      while (f - next > 90 && ready.size > 60) await sleep(5, undefined, { signal });
      signal.throwIfAborted();
      const frame = await capture(f, w);
      signal.throwIfAborted();
      ready.set(f, frame);
      waiters.get(f)?.resolve();
      waiters.delete(f);
    }
  })().catch(fail));
  tasks.push((async () => {
    for (let f = from; f < to; f++) {
      await encode(await take(f), f - from);
      next = f + 1;
    }
  })().catch(fail));
  // Return the first failure so the caller can close browser pages, releasing pending
  // captures. Promise.all observes late rejections; abort checks stop further work.
  await Promise.all(tasks);
}

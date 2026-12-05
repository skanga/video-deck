// Same-filesystem staging keeps readers from observing partial cache entries.
import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

export function writeCacheFile(file, data) {
  fs.mkdirSync(path.dirname(file), {recursive:true});
  const temporary = fs.mkdtempSync(`${file}.write-`);
  try {
    const staged = path.join(temporary, 'data');
    fs.writeFileSync(staged, data);
    fs.renameSync(staged, file);
  } finally {
    fs.rmSync(temporary, {recursive:true, force:true});
  }
}

// Never steal a lock on age alone: a slow installer may still own it. A crashed owner
// leaves a bounded, actionable failure rather than allowing a second writer in.
export async function withCacheLock(target, action, {timeoutMs=300000, pollMs=50}={}) {
  fs.mkdirSync(path.dirname(target), {recursive:true});
  const lock = `${target}.lock`;
  const started = Date.now();
  while (true) {
    try { fs.mkdirSync(lock); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (Date.now() - started >= timeoutMs) {
        throw new Error(`Timed out waiting for cache lock ${lock}. Stop any active installer before removing a stale lock and retrying.`);
      }
      await sleep(pollMs);
    }
  }
  try {
    fs.writeFileSync(path.join(lock,'owner.json'), JSON.stringify({pid:process.pid,started:new Date().toISOString()}));
    return await action();
  } finally {
    fs.rmSync(lock, {recursive:true, force:true});
  }
}

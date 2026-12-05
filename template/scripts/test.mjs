// Expand test files in Node, not the shell: directory arguments and shell globs vary by OS/Node version.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

try {
  const args=process.argv.slice(2);
  const directory=args.find(arg=>arg!=='--serial');
  if (!directory || args.length>(args.includes('--serial')?2:1)) throw new Error('usage: node scripts/test.mjs <test-directory> [--serial]');
  const files=fs.readdirSync(directory).filter(name=>name.endsWith('.test.mjs')).sort().map(name=>path.resolve(directory,name));
  if (!files.length) throw new Error(`No test files found in ${directory}`);
  const result=spawnSync(process.execPath,['--test',...(args.includes('--serial')?['--test-concurrency=1']:[]),...files],{stdio:'inherit'});
  if(result.error)throw result.error;
  process.exitCode=result.status??1;
} catch(error) {
  console.error(error.message);
  process.exitCode=1;
}

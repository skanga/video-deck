import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../../scripts/lib.mjs';
import { npmCommand } from '../../scripts/npm.mjs';

test('POSIX npm runs directly without a shell',()=>{
  assert.deepEqual(npmCommand({platform:'linux',env:{}}),{file:'npm',args:[]});
});
test('Windows resolves npm JS entrypoint in a PATH directory containing spaces',async t=>{
  await fs.mkdir(path.join(ROOT,'out/tests'),{recursive:true});
  const dir=await fs.mkdtemp(path.join(ROOT,'out/tests/npm space-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const cli=path.join(dir,'node_modules/npm/bin/npm-cli.js');
  await fs.mkdir(path.dirname(cli),{recursive:true});await fs.writeFile(cli,'');
  assert.deepEqual(npmCommand({platform:'win32',env:{Path:`"${dir}"`},executable:path.join(dir,'node.exe')}),{file:path.join(dir,'node.exe'),args:[cli]});
  assert.deepEqual(npmCommand({platform:'win32',env:{npm_execpath:cli},executable:path.join(dir,'other/node.exe')}),{file:path.join(dir,'other/node.exe'),args:[cli]});
  assert.throws(()=>npmCommand({platform:'win32',env:{},executable:path.join(dir,'missing/node.exe')}),/npm.*PATH/);
});
test('Windows prefers a globally installed npm over the bundled copy, like npm.cmd',async t=>{
  await fs.mkdir(path.join(ROOT,'out/tests'),{recursive:true});
  const dir=await fs.mkdtemp(path.join(ROOT,'out/tests/npm-global-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const bundled=path.join(dir,'node/node_modules/npm/bin'), global=path.join(dir,'global prefix');
  const globalCli=path.join(global,'node_modules/npm/bin/npm-cli.js');
  await fs.mkdir(bundled,{recursive:true});await fs.mkdir(path.dirname(globalCli),{recursive:true});
  await fs.writeFile(path.join(bundled,'npm-cli.js'),'');await fs.writeFile(globalCli,'');
  await fs.writeFile(path.join(bundled,'npm-prefix.js'),`console.log(${JSON.stringify(global)})`);
  const node=path.join(dir,'node/node.exe');
  assert.deepEqual(npmCommand({platform:'win32',env:{},executable:node}),{file:node,args:[globalCli]});
  // No global npm under the prefix: fall back to the bundled copy.
  await fs.rm(globalCli);
  assert.deepEqual(npmCommand({platform:'win32',env:{},executable:node}),{file:node,args:[path.join(bundled,'npm-cli.js')]});
});

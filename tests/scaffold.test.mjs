import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../template/', import.meta.url));

const exec = promisify(execFile);
async function fixture(t) {
  await fs.mkdir(path.join(ROOT, 'out/tests'), {recursive:true});
  const dir = await fs.mkdtemp(path.join(ROOT, 'out/tests/scaffold-'));
  t.after(() => fs.rm(dir, {recursive:true,force:true}));
  // A relocated skill with spaces verifies paths are relative to the script, not cwd.
  const skill = path.join(dir, 'Skill & examples');
  await fs.mkdir(path.join(skill, 'scripts'), {recursive:true});
  await fs.cp(path.resolve(ROOT, '../scripts'), path.join(skill, 'scripts'), {recursive:true});
  const template = path.join(skill, 'template');
  await fs.mkdir(path.join(template, 'scripts'), {recursive:true});
  await fs.cp(path.join(ROOT, 'scripts'), path.join(template, 'scripts'), {recursive:true});
  for (const file of ['package.json','package-lock.json','.gitignore']) await fs.copyFile(path.join(ROOT,file), path.join(template,file));
  for (const name of ['node_modules','.deck','out']) {
    await fs.mkdir(path.join(template,name));
    await fs.writeFile(path.join(template,name,'ignore-me'),'generated');
  }
  const script = path.join(skill,'scripts/new-project.mjs');
  const run = (args, env={}) => exec(process.execPath,[script,...args],{cwd:dir,timeout:5000,killSignal:'SIGKILL',env:{...process.env,...env}});
  return {dir,template,run};
}
test('scaffold copies dotfiles and lockfile to paths with spaces without generated output',async t=>{
  const {dir,template,run}=await fixture(t);
  const dest=path.join(dir,'My deck & notes');
  await run([dest,'--no-install']);
  assert.equal(await fs.readFile(path.join(dest,'package-lock.json'),'utf8'),await fs.readFile(path.join(template,'package-lock.json'),'utf8'));
  assert.ok(await fs.readFile(path.join(dest,'.gitignore'),'utf8'));
  for(const name of ['node_modules','.deck','out']) await assert.rejects(fs.stat(path.join(dest,name)),{code:'ENOENT'});
});
test('scaffold accepts an empty directory and rejects files or nonempty destinations',async t=>{
  const {dir,run}=await fixture(t);
  const empty=path.join(dir,'empty');await fs.mkdir(empty);await run(['--no-install',empty]);
  const file=path.join(dir,'file');await fs.writeFile(file,'keep me');
  for(const target of [file,empty]) await assert.rejects(run([target,'--no-install']),e=>{assert.match(e.stderr,/directory|not empty/);return true;});
  assert.equal(await fs.readFile(file,'utf8'),'keep me');
});
test('scaffold rejects template recursion and symlink destinations',async t=>{
  const {dir,template,run}=await fixture(t);
  await assert.rejects(run([path.join(template,'nested'),'--no-install']),e=>{assert.match(e.stderr,/inside the template/);return true;});
  const link=path.join(dir,'link');
  try {await fs.symlink(template,link,'junction');} catch(e){if(['EPERM','EACCES'].includes(e.code)){t.skip(e.code);return;}throw e;}
  await assert.rejects(run([link,'--no-install']),e=>{assert.match(e.stderr,/symlink|symbolic link/);return true;});
  await assert.rejects(run([path.join(link,'child'),'--no-install']),e=>{assert.match(e.stderr,/inside the template/);return true;});
});
test('scaffold gives usage errors and supports help',async t=>{
  const {run}=await fixture(t);
  assert.match((await run(['--help'])).stdout,/new-project.mjs/);
  for(const args of [[],['one','two'],['--bogus']])await assert.rejects(run(args),e=>{assert.match(e.stderr,/usage:/i);return true;});
});

async function fakeNpm(dir, fail = false) {
  const bin = path.join(dir,'fake npm');
  await fs.mkdir(bin);
  await fs.writeFile(path.join(bin,'package.json'),'{"type":"commonjs"}');
  const log = path.join(dir,'npm-calls.jsonl');
  const code = `#!/usr/bin/env node\nconst fs=require('node:fs');fs.appendFileSync(process.env.NPM_TEST_LOG,JSON.stringify({args:process.argv.slice(2),cwd:process.cwd()})+'\\n');if(process.argv[2]==='ci' && process.env.NPM_TEST_FAIL==='1')process.exit(7);`;
  const cli = path.join(bin,'npm-cli.js');
  await fs.writeFile(cli,code);
  await fs.writeFile(path.join(bin,'npm'),code,{mode:0o755});
  const pathKey=Object.keys(process.env).find(k=>k.toLowerCase()==='path') ?? 'PATH';
  return {log,env:{[pathKey]:bin+path.delimiter+process.env[pathKey],npm_execpath:cli,NPM_TEST_LOG:log,NPM_TEST_FAIL:fail?'1':'0'}};
}
test('default scaffolding runs locked install without needing a browser',async t=>{
  const {dir,run}=await fixture(t);
  const {log,env}=await fakeNpm(dir);
  const dest=path.join(dir,'Installed deck');
  await run([dest],{...env,VIDEO_DECK_BROWSER:'/absent-browser'});
  const calls=(await fs.readFile(log,'utf8')).trim().split('\n').map(JSON.parse);
  assert.deepEqual(calls.map(c=>c.args),[['--version'],['ci','--no-audit','--no-fund','--loglevel=error']]);
  assert.equal(calls[1].cwd,dest);
});
test('install failure keeps project files and prints a retry command',async t=>{
  const {dir,run}=await fixture(t);
  const {env}=await fakeNpm(dir,true);
  const dest=path.join(dir,'Retry deck');
  await assert.rejects(run([dest],env),e=>{assert.match(e.stderr,/files were kept.*npm ci/s);return true;});
  assert.ok(await fs.readFile(path.join(dest,'package-lock.json'),'utf8'));
});

test('npm preflight failure leaves destination untouched and copy-only bypasses npm',async t=>{
  const {dir,run}=await fixture(t);
  const {env}=await fakeNpm(dir);
  for(const name of ['npm','npm-cli.js'])await fs.writeFile(path.join(dir,'fake npm',name),'#!/usr/bin/env node\nprocess.exit(1);',{mode:0o755});
  const dest=path.join(dir,'No npm');
  await assert.rejects(run([dest],env),e=>{assert.match(e.stderr,/npm is required/);return true;});
  await assert.rejects(fs.stat(dest),{code:'ENOENT'});
  await run([dest,'--no-install'],env);
  assert.ok(await fs.readFile(path.join(dest,'package.json'),'utf8'));
});

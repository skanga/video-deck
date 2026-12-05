import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../../scripts/lib.mjs';
import { checkOutput, codecChecks } from '../../scripts/doctor.mjs';

test('doctor verifies output writes without leaving probe files', async t => {
  await fs.mkdir(path.join(ROOT,'out/tests'),{recursive:true});
  const dir = await fs.mkdtemp(path.join(ROOT,'out/tests/doctor-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const output = path.join(dir,'new output');
  assert.equal((await checkOutput(output)).status,'pass');
  assert.deepEqual(await fs.readdir(output),[]);
  const file=path.join(dir,'file');await fs.writeFile(file,'keep');
  assert.equal((await checkOutput(file)).status,'fail');
  assert.equal(await fs.readFile(file,'utf8'),'keep');
});
test('AAC is optional for silent video but required when requested',()=>{
  assert.deepEqual(codecChecks({h264:true,aac:false},false).map(c=>c.status),['pass','warn']);
  assert.deepEqual(codecChecks({h264:true,aac:false},true).map(c=>c.status),['pass','fail']);
  assert.equal(codecChecks({h264:false,aac:true},false)[0].status,'fail');
});

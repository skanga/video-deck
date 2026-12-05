import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {ROOT} from '../../scripts/lib.mjs';
const exec=promisify(execFile);
test('doctor reports a missing browser and exits without hanging',{timeout:15000},async()=>{
  await assert.rejects(exec(process.execPath,['scripts/doctor.mjs','--json'],{
    cwd:ROOT,timeout:10000,killSignal:'SIGKILL',env:{...process.env,VIDEO_DECK_BROWSER:'/nonexistent-browser'},
  }),error=>{
    assert.equal(error.killed,false);
    const report=JSON.parse(error.stdout);
    assert.equal(report.ok,false);
    assert.equal(report.checks.find(c=>c.id==='browser').status,'fail');
    assert.match(report.checks.find(c=>c.id==='browser').message,/VIDEO_DECK_BROWSER/);
    return true;
  });
});
test('doctor returns actual codec support without downloading models',{timeout:20000},async()=>{
  let stdout;
  try { ({stdout}=await exec(process.execPath,['scripts/doctor.mjs','--json'],{cwd:ROOT,timeout:15000,killSignal:'SIGKILL'})); }
  catch(error) { assert.equal(error.killed,false);stdout=error.stdout; }
  const report=JSON.parse(stdout);
  assert.equal(report.checks.find(c=>c.id==='browser').status,'pass');
  assert.equal(typeof report.capabilities.h264,'boolean');
  assert.equal(typeof report.capabilities.aac,'boolean');
  assert.equal(report.ok,report.capabilities.h264);
});

test('require-audio makes AAC readiness a required check',{timeout:20000},async()=>{
  let stdout,exitCode=0;
  try {({stdout}=await exec(process.execPath,['scripts/doctor.mjs','--json','--require-audio'],{cwd:ROOT,timeout:15000,killSignal:'SIGKILL'}));}
  catch(error){assert.equal(error.killed,false);stdout=error.stdout;exitCode=error.code;}
  const report=JSON.parse(stdout);
  assert.equal(report.checks.find(c=>c.id==='aac').status,report.capabilities.aac?'pass':'fail');
  assert.equal(exitCode,report.capabilities.h264 && report.capabilities.aac?0:1);
});

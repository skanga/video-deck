import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT } from '../../scripts/lib.mjs';

const exec=promisify(execFile);
for(const [flag,value] of [['workers','1.5'],['workers','NaN'],['workers','Infinity'],['workers','0'],['workers','-1'],['workers','abc'],['workers',null],['from','-1'],['from','0.5'],['to','NaN'],['mbps','0'],['speed','Infinity']]) {
  test(`CLI rejects --${flag} ${value} before launching browser`, {timeout:5000}, async()=>{
    await assert.rejects(exec(process.execPath,['scripts/render.mjs','Example','--'+flag,...(value===null?[]:[value])],{
      cwd:ROOT,timeout:3000,killSignal:'SIGKILL',env:{...process.env,VIDEO_DECK_BROWSER:'/nonexistent-browser'},
    }), error=>{assert.match(error.stderr,new RegExp(`--${flag} must be`));return true;});
  });
}

for(const value of ['false','true','0']) {
  test(`CLI rejects --overwrite=${value} rather than treating strings as consent`,async()=>{
    await assert.rejects(exec(process.execPath,['scripts/render.mjs','Example',`--overwrite=${value}`],{
      cwd:ROOT,timeout:3000,env:{...process.env,VIDEO_DECK_BROWSER:'/nonexistent-browser'},
    }),error=>{assert.match(error.stderr,/--overwrite must be/);return true;});
  });
}

test('declared boolean flags never consume the next argument or accept values',async()=>{
  const {parseArgs}=await import('../../scripts/lib.mjs');
  assert.deepEqual(parseArgs(['Video','--mute','out/cut.mp4'],{boolean:['mute']}),{pos:['Video','out/cut.mp4'],opt:{mute:true}});
  assert.deepEqual(parseArgs(['Video','--sheet','0','90'],{boolean:['sheet']}),{pos:['Video','0','90'],opt:{sheet:true}});
  assert.throws(()=>parseArgs(['--mute=false'],{boolean:['mute']}),/--mute must be a bare flag/);
});

test('valid numeric options normalize and cap workers',async()=>{
  const {renderOptions}=await import('../../scripts/render-options.mjs');
  for(const n of [1,2,8,20])assert.equal(renderOptions({workers:String(n)}).workers,Math.min(8,n));
  assert.deepEqual(renderOptions({from:'0',to:'6',mbps:'0.5',speed:'1.2'}),{from:0,to:6,mbps:0.5,speed:1.2});
});

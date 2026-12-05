import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkExportDestination,writeExport} from '../../scripts/export-file.mjs';

function fixture(t) {
  const parent=fileURLToPath(new URL('../../out/tests/',import.meta.url));
  fs.mkdirSync(parent,{recursive:true});
  const dir=fs.mkdtempSync(path.join(parent,'export-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return {dir,file:path.join(dir,'video.mp4')};
}
test('new exports publish complete bytes without temporary leftovers',t=>{
  const {dir,file}=fixture(t);
  writeExport(file,Buffer.from('complete MP4'));
  assert.equal(fs.readFileSync(file,'utf8'),'complete MP4');
  assert.deepEqual(fs.readdirSync(dir),['video.mp4']);
});

test('parts are written individually in order and synced before publication',t=>{
  const {dir,file}=fixture(t);
  const parts=[Buffer.from('header'),Buffer.alloc(0),Buffer.from('video'),Buffer.from('audio')];
  const write=fs.writeFileSync,sync=fs.fsyncSync,link=fs.linkSync;
  const received=[];let synced=false;
  fs.writeFileSync=(fd,data)=>{received.push(data);return write(fd,data);};
  fs.fsyncSync=fd=>{synced=true;return sync(fd);};
  fs.linkSync=(from,to)=>{assert.equal(synced,true);assert.equal(fs.readFileSync(from,'utf8'),'headervideoaudio');return link(from,to);};
  try {writeExport(file,parts);}
  finally {fs.writeFileSync=write;fs.fsyncSync=sync;fs.linkSync=link;}
  assert.equal(received.length,parts.length);
  parts.forEach((part,i)=>assert.equal(received[i],part,'write the original buffer without copying'));
  assert.equal(fs.readFileSync(file,'utf8'),'headervideoaudio');
  assert.deepEqual(fs.readdirSync(dir),['video.mp4']);
});

for(const overwrite of [false,true]) {
  test(`failure midway through parts preserves destination and removes staging (overwrite=${overwrite})`,t=>{
    const {dir,file}=fixture(t);
    if(overwrite)fs.writeFileSync(file,'original');
    const write=fs.writeFileSync;let writes=0;
    fs.writeFileSync=(fd,data)=>{
      if(++writes===2)throw Error('second part failed');
      return write(fd,data);
    };
    try {assert.throws(()=>writeExport(file,[Buffer.from('first'),Buffer.from('second')],{overwrite}),/second part failed/);}
    finally {fs.writeFileSync=write;}
    assert.equal(writes,2);
    if(overwrite)assert.equal(fs.readFileSync(file,'utf8'),'original');
    else assert.equal(fs.existsSync(file),false);
    assert.deepEqual(fs.readdirSync(dir),overwrite?['video.mp4']:[]);
  });
}
test('existing exports require explicit overwrite',t=>{
  const {dir,file}=fixture(t);fs.writeFileSync(file,'original');
  assert.throws(()=>writeExport(file,Buffer.from('replacement')),/already exists.*--overwrite/s);
  assert.equal(fs.readFileSync(file,'utf8'),'original');
  assert.deepEqual(fs.readdirSync(dir),['video.mp4']);
});
test('overwrite stages complete bytes before atomic rename',t=>{
  const {dir,file}=fixture(t);fs.writeFileSync(file,'original');
  const rename=fs.renameSync;let published=false;
  fs.renameSync=(from,to)=>{
    assert.equal(to,file);assert.equal(fs.readFileSync(file,'utf8'),'original');
    assert.equal(fs.readFileSync(from,'utf8'),'replacement');published=true;
    return rename(from,to);
  };
  try {writeExport(file,Buffer.from('replacement'),{overwrite:true});}
  finally {fs.renameSync=rename;}
  assert.equal(published,true);assert.equal(fs.readFileSync(file,'utf8'),'replacement');
  assert.deepEqual(fs.readdirSync(dir),['video.mp4']);
});
for(const failure of ['write','rename']) {
  test(`${failure} failure preserves previous export and removes staging`,t=>{
    const {dir,file}=fixture(t);fs.writeFileSync(file,'original');
    const original=fs[failure==='write'?'writeFileSync':'renameSync'];
    const key=failure==='write'?'writeFileSync':'renameSync';
    fs[key]=(...args)=>{
      if(failure==='write')original(args[0],Buffer.from('partial'));
      throw Error(`simulated ${failure} failure`);
    };
    try {assert.throws(()=>writeExport(file,Buffer.from('replacement'),{overwrite:true}),/simulated/);}
    finally {fs[key]=original;}
    assert.equal(fs.readFileSync(file,'utf8'),'original');
    assert.deepEqual(fs.readdirSync(dir),['video.mp4']);
  });
}
test('no-overwrite publication cannot clobber a file created after preflight',t=>{
  const {dir,file}=fixture(t);const link=fs.linkSync;
  fs.linkSync=(from,to)=>{fs.writeFileSync(to,'concurrent winner');return link(from,to);};
  try {assert.throws(()=>writeExport(file,Buffer.from('loser')),/already exists.*--overwrite/s);}
  finally {fs.linkSync=link;}
  assert.equal(fs.readFileSync(file,'utf8'),'concurrent winner');
  assert.deepEqual(fs.readdirSync(dir),['video.mp4']);
});
test('unsupported hard links fail safely without a non-atomic fallback',t=>{
  const {dir,file}=fixture(t);const link=fs.linkSync;
  fs.linkSync=()=>{throw Object.assign(Error('unsupported link'),{code:'ENOTSUP'});};
  try {assert.throws(()=>writeExport(file,Buffer.from('new')),/unsupported link/);}
  finally {fs.linkSync=link;}
  assert.equal(fs.existsSync(file),false);assert.deepEqual(fs.readdirSync(dir),[]);
});
test('directories and symlink destinations are not overwrite targets',t=>{
  const {dir,file}=fixture(t);
  assert.throws(()=>checkExportDestination(dir,{overwrite:true}),/regular file/);
  const source=path.join(dir,'source');fs.writeFileSync(source,'keep');
  try {fs.symlinkSync(source,file);}
  catch(error){if(['EPERM','EACCES'].includes(error.code)){t.skip('symlink creation unavailable');return;}throw error;}
  assert.throws(()=>writeExport(file,Buffer.from('new'),{overwrite:true}),/regular file/);
  assert.equal(fs.readFileSync(source,'utf8'),'keep');
});

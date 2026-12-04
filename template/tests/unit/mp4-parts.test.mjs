import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as mp4 from '../../scripts/mp4.mjs';

const input = withAudio => ({width:320,height:180,fps:30,avcC:Buffer.from([1,66,0,30]),
  samples:[{data:Buffer.from('frame0'),key:true},{data:Buffer.from('frame1-data'),key:false}],
  color:{primaries:'bt709',transfer:'bt709',matrix:'bt709',fullRange:false},
  audio:withAudio?{sampleRate:48000,channels:1,asc:Buffer.from([0x11,0x88]),samples:[Buffer.from('audio0'),Buffer.from('audio1')]}:undefined,
});

test("MP4 rejects an explicitly supplied empty audio track", () => {
  const args = input(true);
  args.audio.samples = [];
  assert.throws(() => mp4.buildMp4Parts(args), /no audio samples to write/);
  assert.throws(() => mp4.buildMp4(args), /no audio samples to write/);
});
// Baselines captured from the existing contiguous writer before changing assembly.
for(const [withAudio,length,digest] of [
  [false,703,'8f72123f00da3a2d13c8debac4c9ca0c36092acc9b8b29b354e3f7a6bb860848'],
  [true,1175,'cf0b3d8b260fb5caff42479fda5a1c2da471001c7da34d3f1b338951dead933f'],
]) {
  test(`MP4 parts preserve bytes and reference original samples (audio=${withAudio})`,()=>{
    const args=input(withAudio);
    const parts=(mp4.buildMp4Parts ?? mp4.buildMp4)(args);
    assert.ok(Array.isArray(parts),'assembly must return parts rather than a full-file copy');
    assert.equal(parts[1],args.samples[0].data);
    assert.equal(parts[2],args.samples[1].data);
    if(withAudio) {
      assert.equal(parts[3],args.audio.samples[0]);
      assert.equal(parts[4],args.audio.samples[1]);
    }
    const bytes=Buffer.concat(parts);
    assert.equal(bytes.length,length);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);
    assert.deepEqual(mp4.buildMp4(args),bytes,'legacy Buffer API remains compatible');
  });
}

test('MP4 assembly never concatenates encoded payload buffers',()=>{
  const args=input(true), payload=new Set([...args.samples.map(s=>s.data),...args.audio.samples]);
  const concat=Buffer.concat;
  Buffer.concat=(parts,...rest)=>{
    assert.ok(!parts.some(part=>payload.has(part)),'encoded payload was copied');
    return concat(parts,...rest);
  };
  try { (mp4.buildMp4Parts ?? mp4.buildMp4)(args); }
  finally { Buffer.concat=concat; }
});

test('parts assembly retains empty-input and 4 GB size guards',()=>{
  const build=mp4.buildMp4Parts ?? mp4.buildMp4;
  assert.throws(()=>build({...input(false),samples:[]}),/no samples/);
  assert.throws(()=>build({...input(false),samples:[{data:{length:0xffffffff},key:true}]}),/over 4 GB/);
});

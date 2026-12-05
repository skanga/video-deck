import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

const bundled=await build({entryPoints:[fileURLToPath(new URL('../../src/kit/timeline.tsx',import.meta.url))],bundle:true,platform:'node',format:'esm',write:false});
const {place,filmCompositions}=await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
for (const [enter,length,start] of [['cut',300,150],['dip',300,150],['handoff',270,120]]) {
  test(`${enter} timing matches the documented duration budget`, () => {
    const result=place([{id:'a',len:150},{id:'b',len:150,enter}]);
    assert.equal(result.length,length);
    assert.equal(result.placed[1].content,start);
  });
}

const shot=(extra={})=>({id:'a',len:150,component:()=>null,...extra});
for(const [name,shots,pattern] of [
  ['empty film',[],/at least one shot/i],
  ['duplicate IDs',[shot(),shot()],/duplicate.*a/i],
  ...['',' ', '../outside','a/b'].map(id=>[`unsafe ID ${JSON.stringify(id)}`,[shot({id})],/shot.*id/i]),
  ...[0,-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1].map(len=>[`invalid length ${len}`,[shot({len})],/a.*len/i]),
  ...[-1,0.5,NaN,Infinity,150].map(sayAt=>[`invalid offset ${sayAt}`,[shot({sayAt})],/a.*sayAt/i]),
  ['default speech offset outside shot',[shot({len:10,say:'hello'})],/a.*sayAt/i],
  ['invalid narration text',[shot({say:3})],/a.*say/i],
  ['unknown transition',[shot({enter:'fade'})],/a.*enter/i],
  ['short outgoing handoff',[shot({len:29}),shot({id:'b',enter:'handoff'})],/handoff.*30/i],
  ['short incoming handoff',[shot(),shot({id:'b',len:29,enter:'handoff'})],/handoff.*30/i],
  ['short outgoing default dip',[shot({len:10}),shot({id:'b'})],/dip.*22/i],
  ['short outgoing explicit dip',[shot({len:21}),shot({id:'b',enter:'dip'})],/dip.*22/i],
  ['short middle shot before dip',[shot(),shot({id:'b',len:10}),shot({id:'c'})],/dip.*22/i],
]) {
  test(`rejects ${name} during composition creation`,()=>{
    assert.throws(()=>filmCompositions('Video',shots),pattern);
  });
}
test('accepts boundary offsets, short cuts, and exactly thirty-frame handoffs',()=>{
  assert.equal(place([shot({len:1,enter:'cut',sayAt:0})]).length,1);
  assert.equal(place([shot({len:30}),shot({id:'b',len:30,enter:'handoff',sayAt:29})]).length,30);
});

test('dip accepts exactly 22 outgoing frames and a short final incoming shot',()=>{
  const result=place([shot({len:22}),shot({id:'b',len:1})]);
  assert.equal(result.length,23);
  assert.equal(result.placed[1].content,22);
  assert.equal(place([shot({len:1}),shot({id:'b',len:1,enter:'cut'})]).length,2);
});

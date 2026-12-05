import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePixels} from '../helpers/visual-diff.mjs';
const image=(value=255)=>({width:10,height:10,data:new Uint8ClampedArray(400).fill(value)});

test('identical pixels pass without differences',()=>{
  const result=comparePixels(image(),image());
  assert.equal(result.pass,true);assert.equal(result.different,0);
});
test('small channel noise is tolerated but visible changes fail',()=>{
  const actual=image();actual.data[0]=231;
  assert.equal(comparePixels(image(),actual).pass,true);
  actual.data[0]=230;
  const result=comparePixels(image(),actual);
  assert.equal(result.pass,false);assert.equal(result.different,1);
  assert.deepEqual([...result.diff.slice(0,4)],[255,0,80,255]);
});
test('difference budget has an explicit boundary',()=>{
  const actual=image();actual.data[0]=0;
  assert.equal(comparePixels(image(),actual,{maxDifferentRatio:0.01}).pass,true);
  actual.data[4]=0;
  assert.equal(comparePixels(image(),actual,{maxDifferentRatio:0.01}).pass,false);
});
test('dimension mismatch is never accepted as pixel noise',()=>{
  assert.throws(()=>comparePixels(image(),{...image(),width:5,height:20}),/dimensions/);
  assert.throws(()=>comparePixels(image(),{...image(),data:new Uint8ClampedArray(4)}),/pixel buffer/);
});

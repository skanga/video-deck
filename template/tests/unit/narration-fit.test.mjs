import test from 'node:test';
import assert from 'node:assert/strict';
import {fitReport} from '../../scripts/voice/narrate.mjs';

const clip = (extra = {}) => ({id:'line',say:'A short line',at:10,frames:30,sayAt:10,len:90,...extra});
test('required narration fit rejects speech extending beyond its shot', () => {
  assert.throws(() => fitReport([clip({frames:100})],30,{required:true}), /narration.*fit/i);
});
test('required narration fit rejects overlapping lines', () => {
  assert.throws(() => fitReport([clip(),clip({id:'next',at:40})],30,{required:true}), /narration.*fit/i);
});
test('required narration fit accepts valid lines and optional checks still return false', () => {
  assert.equal(fitReport([clip()],30,{required:true}),true);
  assert.equal(fitReport([clip({frames:100})],30),false);
});

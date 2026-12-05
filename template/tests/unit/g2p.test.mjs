import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../../scripts/lib.mjs';
import { Lexicon, phonemize } from '../../scripts/voice/g2p.mjs';
import { readPronunciations } from '../../scripts/voice/narrate.mjs';

async function setup(t) {
  await fs.mkdir(path.join(ROOT,'out/tests'),{recursive:true});
  const dir=await fs.mkdtemp(path.join(ROOT,'out/tests/g2p-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  await fs.writeFile(path.join(dir,'dict.json'),JSON.stringify({toString:'tˈu',hasOwnProperty:'hˈæz',constructor:'kˈɑn',hello:'həlˈO',world:'wˈɜɹld'}));
  return {dir,lex:new Lexicon(path.join(dir,'dict.json'),path.join(dir,'dict.json'))};
}
test('object prototype names follow ordinary dictionary lookup', async t=>{
  const {lex}=await setup(t);
  for(const [word,expected] of [['toString','tˈu'],['hasOwnProperty','hˈæz'],['constructor','kˈɑn']]) {
    assert.equal(phonemize(word,lex).phonemes,expected);
  }
});
test('overrides are case insensitive and support phonemes and sound-alikes', async t=>{
  const {lex}=await setup(t);
  assert.equal(phonemize('Widget',lex,{WIDGET:'hello world'}).phonemes,'həlˈO wˈɜɹld');
  assert.equal(phonemize('widget',lex,{Widget:'wˈɪʤɪt'}).phonemes,'wˈɪʤɪt');
  assert.throws(()=>phonemize('widget',lex,{widget:7}), /widget.*string/i);
});
test("possessive sound-alike overrides resolve the stem once", async (t) => {
  const { lex } = await setup(t);
  const word = lex.word.bind(lex);
  let calls = 0;
  lex.word = (text, ctx) => {
    if (text === "hello") calls++;
    return word(text, ctx);
  };
  assert.equal(phonemize("widget's", lex, { widget: "hello" }).phonemes, "həlˈOz");
  assert.equal(calls, 1);
  calls = 0;
  assert.equal(phonemize("widget's", lex, {
    widget: "hello", "widget's": "wˈɪʤɪts",
  }).phonemes, "wˈɪʤɪts");
  assert.equal(calls, 0, "a full-word override bypasses the stem lookup");
});

test('pronounce.json rejects invalid shapes and values with file context',async t=>{
  const {dir}=await setup(t);
  for(const invalid of [null,[],7,{widget:7}]) {
    await fs.writeFile(path.join(dir,'pronounce.json'),JSON.stringify(invalid));
    assert.throws(()=>readPronunciations(dir),/pronounce.json/);
  }
  await fs.writeFile(path.join(dir,'pronounce.json'),'{invalid');
  assert.throws(()=>readPronunciations(dir),/pronounce.json/);
});

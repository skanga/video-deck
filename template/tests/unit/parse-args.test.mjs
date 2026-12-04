import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Exercise the actual parser without loading lib.mjs's browser/build dependencies.
const source = fs.readFileSync(new URL('../../scripts/lib.mjs', import.meta.url), 'utf8');
const declaration = source.match(/export function parseArgs\([\s\S]*?\n\}/)[0];
const parseArgs = vm.runInNewContext(`(${declaration.replace('export ', '')})`);
const parse = (...args) => JSON.parse(JSON.stringify(parseArgs(...args)));

test('inline values retain every character after the first equals sign', () => {
  assert.deepEqual(parse(['--say=a = b', '--out=C:/clips/a=b.mp4', '--token=a=b=c==']), {
    pos: [], opt: {say: 'a = b', out: 'C:/clips/a=b.mp4', token: 'a=b=c=='},
  });
});

test('inline empty values and leading equals signs remain values', () => {
  assert.deepEqual(parse(['--say=', '--out==folder']), {pos: [], opt: {say: '', out: '=folder'}});
});

test('separate values, positionals, and bare flags retain their behavior', () => {
  assert.deepEqual(parse(['movie.mp4', '--say', 'a = b', '--out=frames', '--sheet'], {boolean: ['sheet']}), {
    pos: ['movie.mp4'], opt: {say: 'a = b', out: 'frames', sheet: true},
  });
  assert.deepEqual(parse(['--missing']), {pos: [], opt: {missing: true}});
});

test('boolean flags reject all inline values, including empty ones', () => {
  for (const flag of ['--sheet=', '--sheet=true', '--sheet=a=b']) {
    assert.throws(() => parse([flag], {boolean: ['sheet']}), /--sheet must be a bare flag without a value/);
  }
});

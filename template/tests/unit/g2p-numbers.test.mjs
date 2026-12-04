import test from 'node:test';
import assert from 'node:assert/strict';
import {cardinal, ordinal, numberWords, tokenize} from '../../scripts/voice/g2p.mjs';

const digits = 'zero one two three four five six seven eight nine'.split(' ');
const spell = text => [...text].map(d => digits[Number(d)]).join(' ');

for (const token of ['9'.repeat(309), '1' + '0'.repeat(308), '9007199254740993', '9007199254740992']) {
  test(`unsafe number preserves its original digits (${token.slice(0, 16)}, length ${token.length})`, () => {
    assert.deepEqual(numberWords(token), {words: spell(token), suffix: ''});
    assert.deepEqual(tokenize(token).map(t => t.text), spell(token).split(' '));
  });
}

test('unsafe numbers retain signs, fractional digits, commas, and possessive suffixes', () => {
  const raw = '9007199254740993';
  assert.deepEqual(numberWords("-9,007,199,254,740,993.05's"), {
    words: `minus ${spell(raw)} point zero five`, suffix: "'s",
  });
  assert.deepEqual(numberWords(raw + 's'), {words: spell(raw), suffix: 's'});
});

test('unsafe ordinals spell the digits and ordinalize the final digit', () => {
  assert.deepEqual(numberWords('9007199254740993rd'), {
    words: `${spell('900719925474099')} third`, suffix: '',
  });
  assert.deepEqual(numberWords('9'.repeat(309) + 'th'), {
    words: `${spell('9'.repeat(308))} ninth`, suffix: '',
  });
});

test('unsafe currency tokens are spoken instead of silently dropped', () => {
  assert.deepEqual(tokenize('$9007199254740993').map(t => t.text), [...spell('9007199254740993').split(' '), 'dollars']);
});

test('safe integers, years, decimals, and ordinals retain their pronunciation', () => {
  for (const [token, words] of [
    ['42', 'forty-two'], ['-42', 'minus forty-two'], ['2026', 'twenty twenty-six'],
    ['1,200', 'one thousand two hundred'], ['3.05', 'three point zero five'],
    ['23rd', 'twenty-third'], ['0', 'zero'], ['00042', 'forty-two'],
  ]) assert.deepEqual(numberWords(token), {words, suffix: ''});
  assert.equal(numberWords(String(Number.MAX_SAFE_INTEGER)).words, cardinal(Number.MAX_SAFE_INTEGER));
  assert.equal(cardinal(-42), 'minus forty-two');
  assert.equal(ordinal(12), 'twelfth');
  assert.equal(numberWords('not-a-number'), null);
});

test('exported cardinal and ordinal reject values outside their integer contract', () => {
  for (const value of [Infinity, -Infinity, NaN, 1.5, -1.5, Number.MAX_SAFE_INTEGER + 1, '42', null]) {
    for (const convert of [cardinal, ordinal]) assert.throws(() => convert(value), /safe integer/i);
  }
});

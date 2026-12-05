import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as subtitles from '../../scripts/subtitles.mjs';
const clip = (extra = {}) => ({ at: 10, say: 'Hello world.', samples: new Float32Array(24000), ...extra });

test('SRT uses absolute clip offsets and actual sample durations, not shot lengths', () => {
  assert.equal(subtitles.narrationSrt([clip(), clip({ at: 90, say: 'Next line.', samples: new Float32Array(12000) })], 30, 24000),
    '1\n00:00:00,333 --> 00:00:01,333\nHello world.\n\n2\n00:00:03,000 --> 00:00:03,500\nNext line.\n\n');
});
test('SRT timestamps carry milliseconds into minutes and hours', () => {
  assert.equal(subtitles.narrationSrt([clip({ at: 3599999, samples: new Float32Array(24024) })], 1000, 24000),
    '1\n00:59:59,999 --> 01:00:01,000\nHello world.\n\n');
});
const parse = srt => srt.trim().split('\n\n').map(block => {
  const [n, time, ...lines] = block.split('\n');
  const [from, to] = time.split(' --> ');
  return { n: Number(n), from, to, lines };
});
test('SRT preserves Unicode and words while splitting into cues of at most two 42-character lines', () => {
  const text = 'Café — hello!\n\n' + 'A longer sentence with several words. '.repeat(5);
  const cues = parse(subtitles.narrationSrt([clip({ say: text })], 30, 24000));
  assert.ok(cues.length > 1);
  assert.deepEqual(cues.map(c => c.n), cues.map((_, i) => i + 1));
  assert.equal(cues.flatMap(c => c.lines).join(' '), text.trim().replace(/\s+/gu, ' '));
  for (const c of cues) assert.ok(c.lines.length <= 2 && c.lines.every(l => l.length <= 42), c.lines.join('|'));
});
test('cues split at sentence ends before clauses, and at clauses before words', () => {
  assert.deepEqual(subtitles.splitCues('Short one. Another short one.'), ['Short one. Another short one.']);
  const long = 'Your weekly update now writes itself from the build bot. Every line links back to its source, so reviewers can check it.';
  const cues = subtitles.splitCues(long);
  assert.equal(cues[0], 'Your weekly update now writes itself from the build bot.');
  assert.match(cues[1], /^Every line links back to its source,/);
  assert.equal(cues.join(' '), long);
});
test('two-line cues are balanced', () => {
  const [a, b] = subtitles.wrap('The build passed, four tickets closed, and nothing is on fire.').split('\n');
  assert.ok(Math.abs(a.length - b.length) <= 12, `${a} | ${b}`);
});
test('a clip keeps its exact start and end; inner boundaries follow cue weights', () => {
  const cues = [{ text: 'First part.', weight: 30 }, { text: 'Second part.', weight: 10 }];
  const srt = parse(subtitles.narrationSrt([clip({ cues, samples: new Float32Array(96000) })], 30, 24000));
  assert.deepEqual(srt.map(c => [c.from, c.to]), [['00:00:00,333', '00:00:03,333'], ['00:00:03,333', '00:00:04,333']]);
});
test('no clips means no subtitle content', () => {
  assert.equal(subtitles.narrationSrt([], 30, 24000), '');
});
test('invalid subtitle timings fail rather than emitting corrupt cues', () => {
  for (const fps of [0, -1, NaN]) assert.throws(() => subtitles.narrationSrt([clip()], fps, 24000), /fps/);
  assert.throws(() => subtitles.narrationSrt([clip()], 30, 0), /sample rate/);
  for (const c of [clip({ at: -1 }), clip({ samples: [] }), clip({ say: ' ' })]) assert.throws(() => subtitles.narrationSrt([c], 30, 24000), /clip/i);
  assert.throws(() => subtitles.narrationSrt([clip(), clip({ at: 20 })], 30, 24000), /overlap/i);
});
test('sidecar naming replaces the last extension and cannot alias the video', () => {
  assert.equal(subtitles.subtitlePath('out/my.cut.mp4'), path.join('out', 'my.cut.srt'));
  assert.equal(subtitles.subtitlePath('out/video'), path.join('out', 'video.srt'));
  assert.throws(() => subtitles.subtitlePath('out/video.srt'), /same path/i);
});
test('sidecar publication failures explicitly report the already-published MP4', t => {
  const parent = fileURLToPath(new URL('../../out/tests/', import.meta.url));
  fs.mkdirSync(parent, { recursive: true });
  const dir = fs.mkdtempSync(path.join(parent, 'subtitles-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'video.mp4');
  fs.writeFileSync(subtitles.subtitlePath(file), 'existing captions');
  assert.throws(() => subtitles.writeNarratedExport(file, Buffer.from('MP4'), 'new captions'), /already exists/);
  assert.equal(fs.existsSync(file), false, 'preflight catches collisions before publishing video');
  fs.unlinkSync(subtitles.subtitlePath(file));
  const link = fs.linkSync;
  fs.linkSync = (from, to) => { if (to.endsWith('.srt')) throw Error('disk failure'); return link(from, to); };
  try { assert.throws(() => subtitles.writeNarratedExport(file, Buffer.from('MP4'), 'captions'), /MP4 saved.*subtitle.*failed/is); }
  finally { fs.linkSync = link; }
  assert.equal(fs.readFileSync(file, 'utf8'), 'MP4');
  assert.deepEqual(fs.readdirSync(dir), ['video.mp4']);
});
test('narrated overwrite replaces both files with explicit consent', t => {
  const parent = fileURLToPath(new URL('../../out/tests/', import.meta.url));
  fs.mkdirSync(parent, { recursive: true });
  const dir = fs.mkdtempSync(path.join(parent, 'subtitle-overwrite-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'video.mp4');
  fs.writeFileSync(file, 'old video'); fs.writeFileSync(subtitles.subtitlePath(file), 'old text');
  subtitles.writeNarratedExport(file, [Buffer.from('new '), Buffer.from('video')], 'new text', { overwrite: true });
  assert.equal(fs.readFileSync(file, 'utf8'), 'new video');
  assert.equal(fs.readFileSync(subtitles.subtitlePath(file), 'utf8'), 'new text');
});

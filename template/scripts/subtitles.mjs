// Subtitles for narrated exports. Each clip's text is split into short cues (at most two lines of
// 42 characters). A clip's first cue starts and its last cue ends exactly with the synthesized
// speech; boundaries between cues inside a clip are estimated from each cue's share of phonemes.
import path from 'node:path';
import { checkExportDestination, writeExport } from './export-file.mjs';

export function subtitlePath(video) {
  const parsed = path.parse(video);
  const file = path.join(parsed.dir, `${parsed.name}.srt`);
  if (path.resolve(file).toLowerCase() === path.resolve(video).toLowerCase()) {
    throw new Error('Video and subtitle output cannot use the same path. Use an .mp4 filename.');
  }
  return file;
}

function timestamp(ms) {
  const pad = (value, width = 2) => String(value).padStart(width, '0');
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

export const LINE = 42; // characters per subtitle line
const MAX_LINES = 2;

// One line, or two balanced lines. Greedy wrapping only for text that cannot be split further.
export function wrap(text) {
  const words = text.trim().split(/\s+/u);
  const one = words.join(' ');
  if (one.length <= LINE) return one;
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const worst = Math.max(a.length, b.length);
    if (!best || worst < best.worst) best = { worst, text: `${a}\n${b}` };
  }
  if (best && best.worst <= LINE) return best.text;
  const lines = [''];
  for (const word of words) {
    const last = lines.length - 1;
    if (lines[last] && lines[last].length + 1 + word.length > LINE) lines.push(word);
    else lines[last] += (lines[last] ? ' ' : '') + word;
  }
  return lines.join('\n');
}

const fits = (text) => wrap(text).split('\n').length <= MAX_LINES;

// Split narration into cues that fit, preferring sentence ends, then clause breaks, then words.
export function splitCues(text) {
  const clean = text.trim().replace(/\s+/gu, ' ');
  if (!clean || fits(clean)) return clean ? [clean] : [];
  for (const sep of [/(?<=[.!?…])\s+/u, /(?<=[,;:—–])\s+/u, /\s+/u]) {
    const parts = clean.split(sep);
    if (parts.length < 2) continue;
    const groups = [];
    let cur = '';
    for (const part of parts) {
      const next = cur ? `${cur} ${part}` : part;
      if (cur && !fits(next)) { groups.push(cur); cur = part; } else cur = next;
    }
    groups.push(cur);
    return groups.flatMap((g) => (fits(g) ? [g] : splitCues(g)));
  }
  return [clean];
}

// Fallback when phonemes are unavailable: letters and digits approximate speaking time.
const textWeight = (text) => Math.max(1, (text.match(/[\p{L}\p{N}]/gu) ?? []).length);

export function narrationSrt(clips, fps, sampleRate) {
  if (!Number.isFinite(fps) || fps <= 0) throw new Error('Subtitle fps must be positive.');
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error('Subtitle sample rate must be positive.');
  let previousEnd = 0;
  return clips.map((clip, i) => {
    if (!Number.isSafeInteger(clip.at) || clip.at < 0 || typeof clip.say !== 'string' || !clip.say.trim()
      || !Number.isSafeInteger(clip.samples?.length) || clip.samples.length <= 0) {
      throw new Error(`Invalid subtitle clip ${i + 1}.`);
    }
    const start = Math.round(clip.at / fps * 1000);
    const end = Math.round((clip.at / fps + clip.samples.length / sampleRate) * 1000);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end <= start) throw new Error(`Invalid subtitle clip ${i + 1} timing.`);
    if (start < previousEnd) throw new Error(`Subtitle clip ${i + 1} overlaps the previous clip.`);
    previousEnd = end;
    // `cues` (text + phoneme weight) comes from narrate(); otherwise split here and weigh by letters.
    const cues = clip.cues ?? splitCues(clip.say).map((text) => ({ text, weight: textWeight(text) }));
    const total = cues.reduce((sum, c) => sum + Math.max(1, c.weight), 0);
    let done = 0;
    return cues.map((cue) => {
      const from = start + Math.round(((end - start) * done) / total);
      done += Math.max(1, cue.weight);
      return { from, to: start + Math.round(((end - start) * done) / total), text: cue.text };
    }).filter((c) => c.to > c.from);
  }).flat().map((c, n) => `${n + 1}\n${timestamp(c.from)} --> ${timestamp(c.to)}\n${wrap(c.text)}\n\n`).join('');
}

export function writeNarratedExport(video, data, srt, options = {}) {
  if (typeof srt !== 'string' || !srt.trim()) throw new Error('Narrated export requires nonempty subtitles.');
  const file = subtitlePath(video);
  checkExportDestination(video, options);
  checkExportDestination(file, options);
  writeExport(video, data, options);
  try { writeExport(file, Buffer.from(srt, 'utf8'), options); }
  catch (error) {
    // Two files cannot be atomically published as a pair. Never hide a partial success or
    // delete a published MP4 (another process might already be using/replacing it).
    throw new Error(`MP4 saved to ${video}, but subtitle publication failed for ${file}. The SRT may be absent or from an older cut. ${error.message}`, { cause: error });
  }
  return file;
}

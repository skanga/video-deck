// Narration for a film: speaks each shot's `say` line, caches the audio, checks it fits the shot,
// and mixes everything into one track the length of the film.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { KOKORO_REV } from "./assets.mjs";
import { writeCacheFile } from "./cache.mjs";
import { RATE, Speaker, fromWav, toPhonemes, toWav } from "./kokoro.mjs";
import { splitCues } from "../subtitles.mjs";

export const DEFAULT_VOICE = "af_heart";
export const SAY_AT = 10; // frames after a shot's content starts before its line begins
const TAIL = 12; // frames of quiet to leave after a line before its shot ends
const THIN = 0.55; // a line filling less of its shot than this leaves the scene feeling silent

// Project pronunciations: { "Heimdall": "hˈImdɑl", "kubectl": "cube control" }. Keys match any capitalization.
export function readPronunciations(root) {
  const file = path.join(root, "pronounce.json");
  if (!fs.existsSync(file)) return {};
  try {
    const values = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!values || typeof values !== "object" || Array.isArray(values)) throw new Error("expected an object of pronunciation strings");
    for (const [key, value] of Object.entries(values)) {
      if (typeof value !== "string") throw new Error(`pronunciation for "${key}" must be a string`);
    }
    return values;
  } catch (error) { throw new Error(`${file}: ${error.message}`); }
}

export async function narrate(meta, { root, voice = DEFAULT_VOICE, speed = 1 }) {
  const lines = (meta.shots ?? []).filter((s) => s.say?.trim());
  const overrides = readPronunciations(root);
  const cacheDir = path.join(root, ".deck", "voice");
  fs.mkdirSync(cacheDir, { recursive: true });
  let speaker = null;
  const unknown = new Set(), spelled = new Set();
  const clips = [];
  for (const s of lines) {
    const { phonemes, unknown: miss, spelled: letters } = await toPhonemes(s.say, overrides);
    miss.forEach((w) => unknown.add(w));
    letters.forEach((w) => spelled.add(w));
    const key = crypto.createHash("sha1").update(JSON.stringify([KOKORO_REV, voice, speed, phonemes])).digest("hex").slice(0, 16);
    const file = path.join(cacheDir, `${key}.wav`);
    let samples;
    if (fs.existsSync(file)) samples = fromWav(fs.readFileSync(file));
    else {
      if (!speaker) { console.log("Loading the voice model ..."); speaker = await Speaker.load(); }
      samples = await speaker.speak(phonemes, voice, speed);
      writeCacheFile(file, toWav(samples));
    }
    // Subtitle cues weighted by phoneme count, so cue boundaries inside a clip track speaking time.
    const cues = [];
    for (const text of splitCues(s.say)) {
      const sounds = (await toPhonemes(text, overrides)).phonemes.replace(/[\sˈˌ]/gu, "");
      cues.push({ text, weight: Math.max(1, sounds.length) });
    }
    const at = s.start + (s.sayAt ?? SAY_AT);
    clips.push({ id: s.id, say: s.say, cues, at, end: s.start + s.len, samples, frames: Math.ceil((samples.length / RATE) * meta.fps), sayAt: s.sayAt ?? SAY_AT, len: s.len });
  }
  return { clips, unknown: [...unknown], spelled: [...spelled] };
}

// One line per shot: how long the speech is and whether the shot holds it. Returns false if any line
// is too long (must fix). Required checks throw before export can mix invalid speech.
// "thin" lines fit but leave most of the shot silent (worth extending).
export function fitReport(clips, fps, { required = false } = {}) {
  const rows = clips.map((c, i) => {
    const next = clips[i + 1];
    const overlap = next ? c.at + c.frames + TAIL - next.at : 0; // > 0: would talk over the next line
    const overlaps = overlap > 0;
    // Lengthening this shot pushes every later line back by the same amount.
    const need = Math.max(c.sayAt + c.frames + TAIL, overlaps ? c.len + overlap : 0);
    const ok = need <= c.len;
    const room = c.len - c.sayAt - TAIL;
    const wordsPerFrame = c.say.trim().split(/\s+/).length / c.frames;
    const spare = Math.floor((room * 0.8 - c.frames) * wordsPerFrame);
    return { ...c, need, ok, overlaps, thin: ok && c.frames < room * THIN && spare >= 3, spare };
  });
  const sec = (f) => `${(f / fps).toFixed(1)}s`;
  for (const r of rows) {
    const note = !r.ok ? (r.overlaps ? `runs into the next line: set len >= ${r.need}` : `too long: set len >= ${r.need}`)
      : r.thin ? `thin: room for about ${r.spare} more words` : "fits";
    const tag = !r.ok ? "FIX " : r.thin ? "thin" : "ok  ";
    console.log(`  ${tag} ${r.id.padEnd(14)} speech ${sec(r.frames).padStart(5)} in a ${sec(r.len).padStart(5)} shot  ${note}`);
  }
  const ok = rows.every((r) => r.ok);
  if (required && !ok) throw new Error('Narration does not fit. Lengthen the shots or shorten the lines, then run npm run voice.');
  return ok;
}

// Mixes the clips at their start frames into a track exactly `frames` long, peak-normalized.
export function mix(clips, frames, fps) {
  const out = new Float32Array(Math.round((frames / fps) * RATE));
  for (const c of clips) {
    const at = Math.round((c.at / fps) * RATE);
    for (let i = 0; i < c.samples.length && at + i < out.length; i++) out[at + i] += c.samples[i];
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) { const g = 0.89 / peak; for (let i = 0; i < out.length; i++) out[i] *= g; }
  return out;
}

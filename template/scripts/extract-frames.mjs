// Pull frames out of a reference video (an earlier cut, a screen recording) to compare against. No ffmpeg:
// it plays the file in the same Chrome or Edge the renderer uses.
//   npm run frames -- old.mp4 --every 2 --sheet        # a frame every 2 s, plus a labeled contact sheet
//   npm run frames -- old.mp4 --at 3,7.5,12 --sheet    # frames at those seconds
// Writes PNGs to out/frames/<time>/ inside the project.
// Intervals must be positive and timestamps nonnegative (all finite). Up to 10000
// requested frames per run; clamped duplicates are removed. Seeks time out after 30 s.
import fs from "node:fs";
import path from "node:path";
import { contactSheet, launch, parseArgs, runDir, serve } from "./lib.mjs";

const { pos, opt } = parseArgs(process.argv.slice(2), { boolean: ['sheet'] });
const file = pos[0] && path.resolve(pos[0]);
if (!file || !fs.existsSync(file)) {
  console.error("Usage: npm run frames -- <video.mp4> [--every 2 | --at 3,7.5] [--sheet] [--out dir]");
  process.exit(1);
}
const number = (value) => typeof value === 'boolean' || String(value).trim() === '' ? NaN : Number(value);
const every = number(opt.every ?? 2);
if (!Number.isFinite(every) || every <= 0) throw new Error('--every must be a positive finite number');
const requested = opt.at === undefined ? undefined : String(opt.at).split(',').map(number);
if (typeof opt.at === 'boolean' || requested?.some((t) => !Number.isFinite(t) || t < 0)) {
  throw new Error('--at must be a comma-separated list of nonnegative finite numbers');
}
const { server, url } = await serve(path.dirname(file), { onlyFile: path.basename(file) });
let browser;
try {
  browser = await launch();
  const page = await browser.newPage();
  await page.goto(url + encodeURIComponent(path.basename(file))); // Chrome wraps a video URL in a page with one <video>
  const meta = await page.evaluate(() => new Promise((ok, fail) => {
    const v = document.querySelector("video");
    const done = () => ok({ w: v.videoWidth, h: v.videoHeight, dur: v.duration });
    if (!v) return fail(new Error("This browser cannot open the video (try Google Chrome)."));
    v.pause(); v.muted = true;
    if (v.readyState >= 1) done(); else { v.onloadedmetadata = done; v.onerror = () => fail(new Error("This browser cannot decode the video (try Google Chrome).")); }
  }));
  if (!Number.isFinite(meta.dur) || meta.dur < 0) throw new Error('Video duration must be finite and nonnegative');
  // Bound allocation and extraction work, including very small positive intervals.
  const count = requested?.length ?? Math.floor(meta.dur / every) + 1;
  if (count > 10_000) throw new Error('Frame limit exceeded: request at most 10000 frames');
  const times = [...new Set((requested ?? Array.from({ length: count }, (_, i) => i * every))
    .map((t) => Math.min(t, Math.max(0, meta.dur - 0.05))))];
  const dir = runDir("frames", opt.out);
  const items = [];
  for (const t of times) {
    const png = await page.evaluate((at) => new Promise((ok, fail) => {
      const v = document.querySelector("video");
      if (!v) return fail(new Error('Video element is missing'));
      let timer;
      const cleanup = () => {
        clearTimeout(timer);
        v.removeEventListener('seeked', capture);
        v.removeEventListener('error', onError);
      };
      const reject = (error) => { cleanup(); fail(error); };
      const onError = () => reject(new Error(v.error?.message || 'This browser cannot decode the video'));
      const capture = () => {
        try {
          const c = document.createElement("canvas");
          c.width = v.videoWidth; c.height = v.videoHeight;
          c.getContext("2d").drawImage(v, 0, 0);
          const png = c.toDataURL("image/png").split(",")[1];
          cleanup();
          ok(png);
        } catch (error) { reject(error); }
      };
      if (v.error) return onError();
      // Accept sub-millisecond differences only when a decoded frame is settled.
      if (!v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - at) < 1e-3) return capture();
      v.addEventListener('seeked', capture);
      v.addEventListener('error', onError);
      timer = setTimeout(() => reject(new Error(`Timed out seeking to ${at}s`)), 30_000);
      try { v.currentTime = at; } catch (error) { reject(error); }
    }), t);
    const out = path.join(dir, `${path.parse(file).name}-${t.toFixed(2).padStart(6, "0")}s.png`);
    fs.writeFileSync(out, Buffer.from(png, "base64"));
    items.push([out, `${t.toFixed(2)}s`]);
    console.log(out);
  }
  console.log(`${meta.w}x${meta.h}, ${meta.dur.toFixed(1)} s, ${items.length} frames`);
  if (opt.sheet && items.length > 1) console.log(await contactSheet(browser, items, path.join(dir, "sheet.png"), { cols: items.length > 9 ? 4 : undefined, aspect: meta.w / meta.h }));
} finally {
  try { await browser?.close(); } finally { server.close(); }
}

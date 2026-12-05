// Render still frames for review.
//   npm run still -- <CompositionId> <frame> [frame ...] [--out dir] [--sheet]
//   npm run still -- Video --shots --sheet       # one settled frame per shot (deliverable overview)
//   npm run still -- Video --cuts --sheet        # frames before, during and after every transition
//   npm run still -- --list                      # compositions, lengths and where each shot starts
// Frames accept plain numbers, seconds ("2.5s") or "end". --sheet also writes one labeled contact sheet.
// Positional frames, --shots, and --cuts are mutually exclusive. Each unique frame
// is captured once; labels for samples that clamp to the same frame are combined.
// Each run writes to a new folder (out/stills/<time>/) so image viewers never show a cached older still.
import fs from "node:fs";
import path from "node:path";
import { buildSite, contactSheet, launch, listComps, openComp, parseArgs, runDir, serve, shoot } from "./lib.mjs";

const { pos, opt } = parseArgs(process.argv.slice(2), { boolean: ['sheet', 'shots', 'cuts', 'list'] });
if ((opt.shots && opt.cuts) || ((opt.shots || opt.cuts) && pos.length > 1)) {
  throw new Error('Positional frames, --shots, and --cuts are mutually exclusive; choose one selection mode.');
}
await buildSite().then(serve).then(async ({ server, url }) => {
  let browser;
  try {
    browser = await launch();
    if (opt.list || !pos[0]) {
      for (const c of await listComps(browser, url)) {
        console.log(`${c.id}  ${c.width}x${c.height}  ${c.durationInFrames} frames (${(c.durationInFrames / c.fps).toFixed(1)}s)`);
        for (const s of c.shots ?? []) console.log(`    ${s.id.padEnd(14)} starts at frame ${String(s.start).padStart(5)}  (${(s.start / c.fps).toFixed(2)}s), ${s.len} frames`);
      }
      return;
    }
    const id = pos[0];
    const { page, meta } = await openComp(browser, url, id);
    const last = meta.durationInFrames - 1;
    const toFrame = (s) => {
      const f = s === "end" ? last : /^\d+(\.\d+)?s$/.test(s) ? Math.round(parseFloat(s) * meta.fps) : /^\d+$/.test(s) ? Number(s) : NaN;
      if (Number.isNaN(f)) throw new Error(`Invalid frame "${s}". Use a frame number, seconds like 2.5s, or end.`);
      if (f > last) throw new Error(`Frame "${s}" is past the end of ${id} (last frame ${last}).`);
      return f;
    };
    const shots = meta.shots ?? [];
    if ((opt.shots || opt.cuts) && !shots.length) throw new Error(`--shots/--cuts need a film composition (e.g. Video), not "${id}"`);
    let picks = pos.slice(1).map((s) => [toFrame(s), '']);
    if (opt.shots) picks = shots.map((s) => [s.start + Math.max(0, s.len - 40), s.id]); // settled: before any dip or handoff exit
    if (opt.cuts) picks = shots.slice(1).flatMap((s) => [-24, -8, 8, 24].map((d) => [s.start + d, `${s.id} ${d > 0 ? "+" : ""}${d}`]));
    const labels = new Map();
    for (const [requested, label] of picks.length ? picks : [[0, '']]) {
      const f = Math.max(0, Math.min(last, requested));
      if (!labels.has(f)) labels.set(f, new Set());
      if (label) labels.get(f).add(label);
    }
    const dir = runDir("stills", opt.out);
    const files = [];
    for (const f of labels.keys()) {
      const file = path.join(dir, `${id}-${String(f).padStart(5, "0")}.png`);
      fs.writeFileSync(file, await shoot(page, f));
      files.push([f, file]);
      console.log(file);
    }
    if (opt.sheet && files.length > 1) {
      const items = files.map(([f, file]) => [file, `frame ${f} · ${(f / meta.fps).toFixed(2)}s${labels.get(f).size ? ` · ${[...labels.get(f)].join('; ')}` : ""}`]);
      console.log(await contactSheet(browser, items, path.join(dir, `${id}-sheet.png`), { cols: opt.cuts ? 4 : undefined, aspect: meta.width / meta.height }));
    }
  } finally {
    try { await browser?.close(); } finally { server.close(); }
  }
});

// Render a composition to MP4. Frames are captured in parallel headless pages, encoded to H.264
// inside the browser (WebCodecs) and written to MP4 by mp4.mjs. No ffmpeg needed.
// Shots with a `say` line get local narration (scripts/voice/), encoded to AAC the same way.
//   npm run render -- <CompositionId> [out.mp4] [--from N] [--to N] [--workers N] [--mbps 12]
//                     [--mute] [--voice af_heart] [--speed 1] [--overwrite]
import os from "node:os";
import path from "node:path";
import { ROOT, buildSite, launch, listComps, openComp, parseArgs, serve, shoot } from "./lib.mjs";
import { captureFrames } from "./capture-frames.mjs";
import { renderOptions } from "./render-options.mjs";
import { videoConfigs, audioConfig } from "./codecs.mjs";
import { buildMp4Parts } from "./mp4.mjs";
import { checkExportDestination, writeExport } from "./export-file.mjs";
import { narrationSrt, subtitlePath, writeNarratedExport } from "./subtitles.mjs";
import { RATE } from "./voice/kokoro.mjs";
import { DEFAULT_VOICE, fitReport, mix, narrate } from "./voice/narrate.mjs";

const { pos, opt } = parseArgs(process.argv.slice(2), { boolean: ["overwrite", "mute"] });
const options = renderOptions(opt);
if (pos.length > 2)
  throw new Error("usage: npm run render -- <CompositionId> [out.mp4] [--overwrite] [options]");
const requestedOut =
  pos[1] !== undefined
    ? path.resolve(pos[1])
    : pos[0]
      ? path.join(ROOT, "out", `${pos[0]}.mp4`)
      : undefined;
if (requestedOut) checkExportDestination(requestedOut, options);
const t0 = Date.now();

// Runs inside the browser page: configures a VideoEncoder and hands encoded chunks back to Node.
async function startEncoder(page, { width, height, fps, bitrate }) {
  const chunks = [];
  let config = null;
  await page.exposeFunction("__deckChunk", (b64, key, ts) =>
    chunks.push({ data: Buffer.from(b64, "base64"), key, ts }),
  );
  await page.exposeFunction("__deckConfig", (c) => {
    config = c;
  });
  const codec = await page.evaluate(
    async ({ configs, fps }) => {
      let picked = null;
      for (const cfg of configs) {
        if ((await VideoEncoder.isConfigSupported(cfg)).supported) {
          picked = cfg;
          break;
        }
      }
      if (!picked) return null;
      const toB64 = (u8) => {
        let s = "";
        for (let i = 0; i < u8.length; i += 0x8000)
          s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
        return btoa(s);
      };
      const w = window;
      w.__deckError = null;
      // Each exposed call resolves once Node has stored its data; finish() awaits them all.
      w.__deckPending = [];
      w.__deckEnc = new VideoEncoder({
        output: (chunk, meta) => {
          const dc = meta?.decoderConfig;
          if (dc?.description) {
            const d = dc.description;
            const bytes =
              d instanceof ArrayBuffer
                ? new Uint8Array(d)
                : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
            w.__deckPending.push(
              w.__deckConfig({ avcC: toB64(bytes), color: dc.colorSpace ?? null }),
            );
          }
          const buf = new Uint8Array(chunk.byteLength);
          chunk.copyTo(buf);
          w.__deckPending.push(w.__deckChunk(toB64(buf), chunk.type === "key", chunk.timestamp));
        },
        error: (e) => {
          w.__deckError = String(e);
        },
      });
      const close = () => {
        if (w.__deckEnc.state !== "closed") w.__deckEnc.close();
      };
      try {
        w.__deckEnc.configure(picked);
      } catch (error) {
        close();
        throw error;
      }
      w.__deckEncode = async (b64, i) => {
        try {
          if (w.__deckError) throw new Error(w.__deckError);
          const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const bmp = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
          try {
            const frame = new VideoFrame(bmp, {
              timestamp: Math.round((i * 1e6) / fps),
              duration: Math.round(1e6 / fps),
            });
            try {
              w.__deckEnc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
            } finally {
              frame.close();
            }
          } finally {
            bmp.close();
          }
          while (w.__deckEnc.encodeQueueSize > 6) {
            if (w.__deckError) throw new Error(w.__deckError);
            await new Promise((r) => setTimeout(r, 2));
          }
          if (w.__deckError) throw new Error(w.__deckError);
        } catch (error) {
          close();
          throw error;
        }
      };
      return picked.codec;
    },
    { configs: videoConfigs({ width, height, fps, bitrate }), fps },
  );
  if (!codec)
    throw new Error(
      "This browser cannot encode H.264. Use Google Chrome or Microsoft Edge (or set VIDEO_DECK_BROWSER).",
    );
  return {
    codec,
    close: () =>
      page.evaluate(() => {
        if (window.__deckEnc.state !== "closed") window.__deckEnc.close();
      }),
    encode: (jpeg, i) =>
      page.evaluate(([b64, n]) => window.__deckEncode(b64, n), [jpeg.toString("base64"), i]),
    finish: async () => {
      await page.evaluate(async () => {
        try {
          if (window.__deckError) throw new Error(window.__deckError);
          await window.__deckEnc.flush();
          if (window.__deckError) throw new Error(window.__deckError);
          await Promise.all(window.__deckPending);
        } finally {
          if (window.__deckEnc.state !== "closed") window.__deckEnc.close();
        }
      });
      if (!config) throw new Error("encoder produced no configuration");
      return { chunks, config };
    },
  };
}

// Resamples the 24 kHz narration to 48 kHz (the rate browsers encode AAC at) and encodes it in the page.
async function encodeAudio(page, pcm) {
  const b64 = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength).toString("base64");
  const res = await page.evaluate(
    async ({ b64, rate, cfg }) => {
      const OUT = 48000;
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const src = new Float32Array(bytes.buffer);
      const ctx = new OfflineAudioContext(1, Math.ceil((src.length * OUT) / rate), OUT);
      const buf = ctx.createBuffer(1, src.length, rate);
      buf.copyToChannel(src, 0);
      const node = ctx.createBufferSource();
      node.buffer = buf;
      node.connect(ctx.destination);
      node.start();
      const pcm = (await ctx.startRendering()).getChannelData(0);
      if (!(await AudioEncoder.isConfigSupported(cfg)).supported)
        return {
          error:
            "This browser cannot encode AAC audio. Use Google Chrome or Microsoft Edge, or render with --mute.",
        };
      const toB64 = (u8) => {
        let s = "";
        for (let i = 0; i < u8.length; i += 0x8000)
          s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
        return btoa(s);
      };
      const chunks = [];
      let asc = null,
        error = null;
      const enc = new AudioEncoder({
        output: (chunk, meta) => {
          const d = meta?.decoderConfig?.description;
          if (d && !asc)
            asc = toB64(
              d instanceof ArrayBuffer
                ? new Uint8Array(d)
                : new Uint8Array(d.buffer, d.byteOffset, d.byteLength),
            );
          const b = new Uint8Array(chunk.byteLength);
          chunk.copyTo(b);
          chunks.push(toB64(b));
        },
        error: (e) => {
          error = String(e);
        },
      });
      try {
        enc.configure(cfg);
        const STEP = 4800;
        for (let i = 0; i < pcm.length; i += STEP) {
          if (error) throw new Error(error);
          const data = pcm.slice(i, i + STEP);
          const ad = new AudioData({
            format: "f32",
            sampleRate: OUT,
            numberOfFrames: data.length,
            numberOfChannels: 1,
            timestamp: Math.round((i * 1e6) / OUT),
            data,
          });
          try {
            enc.encode(ad);
          } finally {
            ad.close();
          }
          // Closing our input does not release the encoder's queued references.
          while (enc.encodeQueueSize > 6) {
            if (error) throw new Error(error);
            await new Promise((r) => setTimeout(r, 2));
          }
        }
        if (error) throw new Error(error);
        await enc.flush();
        return { error, asc, chunks, sampleRate: OUT };
      } finally {
        if (enc.state !== "closed") enc.close();
      }
    },
    { b64, rate: RATE, cfg: audioConfig() },
  );
  if (res.error) throw new Error(res.error);
  if (!res.asc) throw new Error("audio encoder produced no configuration");
  return {
    sampleRate: res.sampleRate,
    channels: 1,
    asc: Buffer.from(res.asc, "base64"),
    samples: res.chunks.map((c) => Buffer.from(c, "base64")),
  };
}

await buildSite()
  .then(serve)
  .then(async ({ server, url }) => {
    let browser;
    try {
      browser = await launch();
      const id = pos[0] ?? (await listComps(browser, url))[0].id;
      const out = requestedOut ?? path.join(ROOT, "out", `${id}.mp4`);
      checkExportDestination(out, options);

      const { page: first, meta } = await openComp(browser, url, id);
      const from = options.from ?? 0;
      const to = Math.min(options.to ?? meta.durationInFrames, meta.durationInFrames);
      const total = to - from;
      if (total <= 0) throw new Error(`nothing to render: --from ${from} --to ${to}`);
      if (meta.width % 2 || meta.height % 2)
        throw new Error("width and height must be even for H.264");
      const workers = Math.max(
        1,
        Math.min(options.workers ?? Math.max(1, Math.floor(os.cpus().length / 2)), 8, total),
      );
      const bitrate = Math.round((options.mbps ?? 12) * 1e6);

      // Narration first: it is quick when cached, and a missing model or a bad line fails before the long capture.
      let narration = null;
      let subtitles = null;
      if (!opt.mute && meta.shots?.some((s) => s.say?.trim())) {
        if (from !== 0 || to !== meta.durationInFrames)
          console.log("Partial render: narration skipped (render the whole film to hear it).");
        else {
          checkExportDestination(subtitlePath(out), options);
          const voice = opt.voice ?? meta.narration?.voice ?? DEFAULT_VOICE;
          const speed = options.speed ?? renderOptions({ speed: meta.narration?.speed ?? 1 }).speed;
          console.log(`Narration: voice ${voice}`);
          const { clips, unknown } = await narrate(meta, { root: ROOT, voice, speed });
          fitReport(clips, meta.fps, { required: true });
          if (unknown.length)
            console.log(
              `  Spelled out letter by letter: ${unknown.join(", ")} (add them to pronounce.json)`,
            );
          subtitles = narrationSrt(clips, meta.fps, RATE);
          if (!subtitles) throw new Error("Narration produced no subtitle cues.");
          narration = mix(clips, meta.durationInFrames, meta.fps);
        }
      }

      const encPage = await browser.newPage();
      await encPage.goto(url);
      const enc = await startEncoder(encPage, {
        width: meta.width,
        height: meta.height,
        fps: meta.fps,
        bitrate,
      });
      console.log(
        `Rendering ${id}: frames ${from}-${to - 1} (${(total / meta.fps).toFixed(1)}s), ${workers} workers, ${enc.codec}`,
      );

      let chunks, config;
      try {
        const pages = [
          first,
          ...(await Promise.all(
            Array.from({ length: workers - 1 }, () =>
              openComp(browser, url, id).then((r) => r.page),
            ),
          )),
        ];
        await captureFrames({
          from,
          to,
          workers,
          capture: (f, w) => shoot(pages[w], f, "jpeg"),
          encode: async (jpeg, i) => {
            await enc.encode(jpeg, i);
            if ((i + 1) % 30 === 0 || i + 1 === total)
              process.stdout.write(`\r  ${i + 1}/${total} frames`);
          },
        });
        ({ chunks, config } = await enc.finish());
      } finally {
        // A failed capture can bypass finish(); browser.close() below is the fallback
        // if the page has already crashed or disconnected.
        await enc.close().catch(() => {});
      }
      process.stdout.write("\n");

      // Decode order must equal display order (no B-frames); the writer has no composition offsets.
      if (chunks.some((c, i) => i && c.ts <= chunks[i - 1].ts))
        throw new Error("encoder reordered frames (B-frames); not supported");
      if (chunks.length !== total)
        throw new Error(`encoder returned ${chunks.length} frames, expected ${total}`);
      const avcC = Buffer.from(config.avcC, "base64");
      const audio = narration ? await encodeAudio(encPage, narration) : undefined;
      const mp4 = buildMp4Parts({
        width: meta.width,
        height: meta.height,
        fps: meta.fps,
        avcC,
        color: config.color,
        samples: chunks,
        audio,
      });
      if (subtitles !== null) {
        const file = writeNarratedExport(out, mp4, subtitles, options);
        console.log(`Subtitles -> ${file}`);
      } else writeExport(out, mp4, options);
      console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(0)}s -> ${out}`);
    } finally {
      try {
        await browser?.close();
      } finally {
        server.close();
      }
    }
  });

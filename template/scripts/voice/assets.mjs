// Narration assets, fetched once on first use and shared by every project on this machine:
//   ~/.cache/video-deck/ (or VIDEO_DECK_CACHE)
// Downloads use fixed upstream commits. All supported assets are SHA-256 checked on download
// and reuse. npm checks runtime package integrity during installation.
// To use an internal mirror, set VIDEO_DECK_KOKORO_URL and
// VIDEO_DECK_MISAKI_URL to base URLs laid out like the upstream ones below.
import { runNpm } from "../npm.mjs";
import { writeCacheFile, withCacheLock } from "./cache.mjs";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Kokoro-82M v1.0 (Apache-2.0), ONNX export by onnx-community.
export const KOKORO_REV = "1939ad2a8e416c0acfeecc08a694d14ef25f2231";
const KOKORO_URL = process.env.VIDEO_DECK_KOKORO_URL ?? `https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/${KOKORO_REV}`;
// misaki (Apache-2.0) US English pronunciation dictionaries.
const MISAKI_REV = "fba1236595f2d2bf21d414ba6e57d25256afada3";
const MISAKI_URL = process.env.VIDEO_DECK_MISAKI_URL ?? `https://raw.githubusercontent.com/hexgrad/misaki/${MISAKI_REV}/misaki/data`;
// onnxruntime-web (MIT) runs the model on WebAssembly: no native binaries, same result on every OS.
const ortManifest = new URL("./ort/package.json", import.meta.url);
const ortLock = new URL("./ort/package-lock.json", import.meta.url);
const ortEntry = path.join("node_modules", "onnxruntime-web", "dist", "ort.node.min.mjs");

function validOrt(dir, version) {
  if (!fs.statSync(path.join(dir, ortEntry), { throwIfNoEntry: false })?.isFile()) return false;
  try {
    const installed = JSON.parse(fs.readFileSync(path.join(dir, "node_modules/onnxruntime-web/package.json"), "utf8"));
    return installed.name === "onnxruntime-web" && installed.version === version;
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return false;
    throw error;
  }
}

// Voice digests are the Git LFS SHA-256 object IDs at KOKORO_REV, verified against
// the resolved file bytes. Source: https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231/voices
const PINNED = {
  "onnx/model_quantized.onnx": "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478",
  "tokenizer.json": "77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34",
  "voices/af_heart.bin": "d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b",
  "voices/af_alloy.bin": "c4a6b876047fd7fb472edf4ebd63cfac7c3b958a7cae7c106e8f038ca6308c45",
  "voices/af_aoede.bin": "4a004c33430762e2461eedb2013fad808ef4ab3121f5300f554476caf58d8361",
  "voices/af_bella.bin": "f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b",
  "voices/af_jessica.bin": "a240a5e3c15b43563d6e923bdca8ef5613a23471d9b77653694012435df23bd8",
  "voices/af_kore.bin": "9be5221b6a941c04b561959b8ff0b06e809444dcc4ab7e75a7b23606f691819e",
  "voices/af_nicole.bin": "cd2191ab31b914ed7b318416b0e4440fdf392ddad9106a060819aa600a64f59a",
  "voices/af_nova.bin": "18778272caa0d0eebaea251c35fd635f038434f9eee5e691d02a174bd328414f",
  "voices/af_river.bin": "00a2bcf82b1d86e8f19902ede58c65ccf6c0e43b44b7d74fad54e5d8933c9c30",
  "voices/af_sarah.bin": "4409fbc125afabacc615d94db5398d847006a737b0247d6892b7a9a0007a2f0a",
  "voices/af_sky.bin": "4435255c9744f3f31659e0d714ab7689bf65d9e77ec1cce060f083912614f0b9",
  "voices/am_adam.bin": "162b035ed91cfc48b6046982184c645f72edcdd1b82843347f605d7bf7b15716",
  "voices/am_echo.bin": "3968b92c3c4cd1c4416dbded36c13eaa388a90d5788d02a13e4d781f5f8cf3c3",
  "voices/am_eric.bin": "e8b5be17edd1e3636901ce7598baafe2dc8dd8ff707a0c23bf9e461add7e2832",
  "voices/am_fenrir.bin": "c27989f741f7ee34d273a39d8a595cc0837d35f5ced9a29b7cc162614616df43",
  "voices/am_liam.bin": "52403be32fd047c6a44517cb0bcd6b134f2a18baa73e70ef41651e0eab921ade",
  "voices/am_michael.bin": "1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1",
  "voices/am_onyx.bin": "da5d135b424164916d75a68ffb4c2abce3d7d5ccc82dd1ee6cf447ce286145e6",
  "voices/am_puck.bin": "fcf73c989033e9233e0b98713eca600c8c74dcc1614b37009d5450ff4a2274a0",
  "voices/am_santa.bin": "61150cf726ab6c5ed7a99f90a304f91f5a72c00c592e89ec94e5df11c319227a",
  "voices/bf_alice.bin": "08afa6ba24da61ea5e8efa139e5aadc938d83f0a6da5a900adaf763ac1da5573",
  "voices/bf_emma.bin": "669fe0647f9dd04fcab92f1439a40eeb4c8b4ab1f82e4996fe3d918ce4a63b73",
  "voices/bf_isabella.bin": "3754352c4aaa46d17f27654ab7518d65b62ad6163a0f55a5f4330c2da2c4e94f",
  "voices/bf_lily.bin": "5e0ee32ebe64a467124976b14e69590746f1c4ce41a12b587a50c862edfea335",
  "voices/bm_daniel.bin": "6b3194bbceffb746733cbc22c8f593dd44e401a71d53895a2dca891bc595a1e8",
  "voices/bm_fable.bin": "f889083196807b4adb15e9204252165f503b8d33d3982e681c52443c49d798f1",
  "voices/bm_george.bin": "c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc",
  "voices/bm_lewis.bin": "b8f671cef828c30e66fdf0b0756a76bba58f6bb3398cbbf27058642acbcedb97",
  "us_gold.json": "dc414872a49a28ae6c141463d502fd945f3b2fde040484fdc47d00cc4612686f",
  "us_silver.json": "de8f67be911bb6c659187b4a65fd966b6a30e56350e0f790d763210b053ac475",
};

// American (a*) and British (b*) English voices, all covered by PINNED.
export const VOICES = ["af_heart", "af_alloy", "af_aoede", "af_bella", "af_jessica", "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky",
  "am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa",
  "bf_alice", "bf_emma", "bf_isabella", "bf_lily", "bm_daniel", "bm_fable", "bm_george", "bm_lewis"];

export const CACHE = process.env.VIDEO_DECK_CACHE ?? path.join(os.homedir(), ".cache", "video-deck");

async function fetchPinned(url, file, sha) {
  if (fs.existsSync(file)) {
    if (sha) {
      const got = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
      if (got !== sha) throw new Error(`checksum mismatch for cached asset ${file}\n  expected ${sha}\n  got      ${got}\nRemove this file and retry to download it again.`);
    }
    return file;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  process.stdout.write(`  downloading ${path.basename(file)} ... `);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = crypto.createHash("sha256").update(buf).digest("hex");
  if (sha && got !== sha) throw new Error(`checksum mismatch for ${url}\n  expected ${sha}\n  got      ${got}`);
  writeCacheFile(file, buf);
  console.log(`${(buf.length / 1e6).toFixed(1)} MB`);
  return file;
}

const kokoro = (rel) => fetchPinned(`${KOKORO_URL}/${rel}`, path.join(CACHE, "kokoro", KOKORO_REV, rel), PINNED[rel]);

export async function modelFiles() {
  return { model: await kokoro("onnx/model_quantized.onnx"), tokenizer: await kokoro("tokenizer.json") };
}

export function voiceFile(name) {
  if (!VOICES.includes(name)) throw new Error(`unknown voice "${name}". English voices: ${VOICES.join(", ")}`);
  return kokoro(`voices/${name}.bin`);
}

export async function dictionaryFiles() {
  const get = (name) => fetchPinned(`${MISAKI_URL}/${name}`, path.join(CACHE, "misaki", MISAKI_REV, name), PINNED[name]);
  return { gold: await get("us_gold.json"), silver: await get("us_silver.json") };
}

// Installed into the shared cache, not the project, so projects without narration stay small.
export async function loadOrt() {
  const manifest = fs.readFileSync(ortManifest);
  const version = JSON.parse(manifest).dependencies["onnxruntime-web"];
  const lock = fs.readFileSync(ortLock);
  const digest = crypto.createHash("sha256").update(lock).digest("hex");
  const dir = path.join(CACHE, `onnxruntime-web-${digest}`);
  await withCacheLock(dir, async () => {
    if (validOrt(dir, version)) return;
    if (fs.existsSync(dir)) throw new Error(`Incomplete runtime cache at ${dir}. Remove this directory after stopping active narration jobs, then retry.`);
    const staging = fs.mkdtempSync(`${dir}.install-`);
    try {
      fs.writeFileSync(path.join(staging, "package.json"), manifest);
      fs.writeFileSync(path.join(staging, "package-lock.json"), lock);
      console.log(`  installing onnxruntime-web@${version} into ${dir} (one time) ...`);
      runNpm(["ci", "--prefix", staging, "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"], { timeout: 180000 });
      if (!validOrt(staging, version)) throw new Error("Incomplete runtime installation.");
      fs.renameSync(staging, dir);
    } finally {
      fs.rmSync(staging, { recursive: true, force: true });
    }
  });
  return import(pathToFileURL(path.join(dir, ortEntry)).href);
}

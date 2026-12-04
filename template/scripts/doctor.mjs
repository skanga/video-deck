// Local readiness checks only: no build, browser download, model download, or external requests.
import fs from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runNpm } from "./npm.mjs";
import { videoConfigs, audioConfig } from "./codecs.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
export async function checkOutput(directory) {
  let probe;
  try {
    await fs.mkdir(directory, { recursive: true });
    probe = await fs.mkdtemp(path.join(directory, ".doctor-"));
    await fs.writeFile(path.join(probe, "write-test"), "video-deck");
    await fs.rm(probe, { recursive: true });
    return { id: "output", status: "pass", message: `Writable: ${directory}` };
  } catch (error) {
    if (probe) await fs.rm(probe, { recursive: true, force: true }).catch(() => {});
    return {
      id: "output",
      status: "fail",
      message: `Cannot write/remove files in ${directory}: ${error.message}. Choose a writable directory with --out.`,
    };
  }
}
export function codecChecks(capabilities, requireAudio) {
  return [
    {
      id: "h264",
      status: capabilities.h264 ? "pass" : "fail",
      message: capabilities.h264
        ? "H.264 encoder works at 1920×1080, 30 fps."
        : "H.264 encoding unavailable. Try Google Chrome or Microsoft Edge, or set VIDEO_DECK_BROWSER.",
    },
    {
      id: "aac",
      status: capabilities.aac ? "pass" : requireAudio ? "fail" : "warn",
      message: capabilities.aac
        ? "AAC encoder works at 48 kHz mono."
        : "AAC encoding unavailable. Silent exports work if H.264 passes; use --mute or a browser/platform supporting AAC.",
    },
  ];
}

async function probeBrowser() {
  const { launch } = await import("./lib.mjs");
  const browser = await launch();
  const server = http.createServer((_req, res) => {
    res.setHeader("content-type", "text/html");
    res.end("<!doctype html><title>Video Deck doctor</title>");
  });
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const capabilities = await page.evaluate(
      async ({ video, audio }) => {
        let h264 = false,
          aac = false;
        const encode = async (Encoder, config, input) => {
          let chunks = 0,
            failure,
            timer;
          const encoder = new Encoder({
            output: () => chunks++,
            error: (error) => {
              failure = error;
            },
          });
          try {
            encoder.configure(config);
            encoder.encode(input);
            await Promise.race([
              encoder.flush(),
              new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error("Encoder probe timed out")), 5000);
              }),
            ]);
            if (failure) throw failure;
            if (!chunks) throw new Error("Encoder produced no output");
          } finally {
            clearTimeout(timer);
            input.close();
            if (encoder.state !== "closed") encoder.close();
          }
        };
        if (typeof VideoEncoder === "function") {
          for (const config of video) {
            if (!(await VideoEncoder.isConfigSupported(config)).supported) continue;
            const canvas = new OffscreenCanvas(config.width, config.height);
            canvas.getContext("2d").fillRect(0, 0, config.width, config.height);
            await encode(
              VideoEncoder,
              config,
              new VideoFrame(canvas, { timestamp: 0, duration: 33333 }),
            );
            h264 = true;
            break;
          }
        }
        if (
          typeof AudioEncoder === "function" &&
          (await AudioEncoder.isConfigSupported(audio)).supported
        ) {
          await encode(
            AudioEncoder,
            audio,
            new AudioData({
              format: "f32",
              sampleRate: 48000,
              numberOfFrames: 4800,
              numberOfChannels: 1,
              timestamp: 0,
              data: new Float32Array(4800),
            }),
          );
          aac = true;
        }
        return { h264, aac };
      },
      {
        video: videoConfigs({ width: 1920, height: 1080, fps: 30, bitrate: 12000000 }),
        audio: audioConfig(),
      },
    );
    return { version: browser.version(), capabilities };
  } finally {
    try {
      await browser.close();
    } finally {
      if (server.listening)
        await new Promise((resolve) => {
          server.close(resolve);
          server.closeAllConnections();
        });
    }
  }
}

export async function diagnose({ output = path.join(root, "out"), requireAudio = false } = {}) {
  const checks = [
    {
      id: "node",
      status: Number(process.versions.node.split(".")[0]) >= 20 ? "pass" : "fail",
      message: `Node ${process.version}; minimum supported major is 20.`,
    },
  ];
  try {
    checks.push({
      id: "npm",
      status: "pass",
      message: `npm ${runNpm(["--version"], { stdio: "pipe", timeout: 10000 }).toString().trim()}`,
    });
  } catch (error) {
    checks.push({
      id: "npm",
      status: "fail",
      message: `npm unavailable: ${error.message}. Install npm with Node.js.`,
    });
  }
  checks.push(await checkOutput(path.resolve(output)));
  let capabilities = null;
  try {
    const result = await probeBrowser();
    capabilities = result.capabilities;
    checks.push({
      id: "browser",
      status: "pass",
      message: `Browser ${result.version}; local loopback connection works.`,
    });
    checks.push(...codecChecks(capabilities, requireAudio));
  } catch (error) {
    checks.push({
      id: "browser",
      status: "fail",
      message: `Browser/codec probe failed: ${error.message}. Run npm ci if dependencies are missing; check VIDEO_DECK_BROWSER and loopback permissions.`,
    });
    checks.push(
      { id: "h264", status: "skip", message: "Browser probe did not complete." },
      { id: "aac", status: "skip", message: "Browser probe did not complete." },
    );
  }
  return { ok: !checks.some((c) => c.status === "fail"), checks, capabilities };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    let json = false,
      requireAudio = false,
      output;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "--json") json = true;
      else if (args[i] === "--require-audio") requireAudio = true;
      else if (args[i] === "--out" && args[i + 1] && !args[i + 1].startsWith("--"))
        output = args[++i];
      else
        throw new Error("usage: npm run doctor -- [--json] [--require-audio] [--out <directory>]");
    }
    const report = await diagnose({ output, requireAudio });
    console.log(
      json
        ? JSON.stringify(report, null, 2)
        : report.checks
            .map((c) => `${c.status.toUpperCase().padEnd(4)} ${c.id}: ${c.message}`)
            .join("\n"),
    );
    if (!report.ok) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

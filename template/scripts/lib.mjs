// Shared helpers for dev.mjs, render.mjs and still.mjs: build, serve, and drive a headless browser.
import * as esbuild from "esbuild";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function parseArgs(argv, { boolean = [] } = {}) {
  const pos = [],
    opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const k = a.slice(2, eq === -1 ? undefined : eq);
      const v = eq === -1 ? undefined : a.slice(eq + 1);
      if (boolean.includes(k)) {
        if (v !== undefined) throw new Error(`--${k} must be a bare flag without a value`);
        opt[k] = true;
      } else if (v !== undefined) opt[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith("--")) opt[k] = argv[++i];
      else opt[k] = true;
    } else pos.push(a);
  }
  return { pos, opt };
}

export const esbuildOptions = (outdir, dev) => ({
  entryPoints: [path.join(ROOT, "src/main.tsx")],
  bundle: true,
  format: "esm",
  jsx: "automatic",
  target: "es2022",
  outdir,
  logLevel: "error",
  define: { __DEV__: String(dev), "process.env.NODE_ENV": dev ? '"development"' : '"production"' },
});

// Static site layout shared by dev and render: index.html, main.js, public/.
export function prepareDir(dir, linkPublic) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, "index.html"), path.join(dir, "index.html"));
  const src = path.join(ROOT, "public"),
    dst = path.join(dir, "public");
  if (linkPublic) {
    try {
      fs.symlinkSync(src, dst, "junction");
      return;
    } catch {
      /* fall back to a copy */
    }
  }
  fs.cpSync(src, dst, { recursive: true });
}

export async function buildSite() {
  const dir = path.join(ROOT, ".deck", "dist");
  prepareDir(dir, false);
  await esbuild.build(esbuildOptions(dir, false));
  return dir;
}

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
};

function inside(root, file) {
  const relative = path.relative(root, file);
  return (
    relative === "" ||
    (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
  );
}

// onlyFile limits requests to one filename and disables the site's index fallback.
export function serve(dir, { onlyFile } = {}) {
  return new Promise((resolve, reject) => {
    if (
      onlyFile !== undefined &&
      (typeof onlyFile !== "string" ||
        !onlyFile ||
        onlyFile === "." ||
        onlyFile === ".." ||
        /[/\\]/.test(onlyFile))
    ) {
      throw new Error("onlyFile must be a single filename");
    }
    dir = fs.realpathSync(dir);
    const server = http.createServer((req, res) => {
      let pathname;
      try {
        pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
        if (pathname.includes("\0")) throw new Error("invalid path");
      } catch {
        res.writeHead(400);
        res.end();
        return;
      }
      if (onlyFile !== undefined && pathname !== `/${onlyFile}`) {
        res.writeHead(404);
        res.end();
        return;
      }
      try {
        const p = path.join(dir, pathname);
        if (!inside(dir, p)) {
          res.writeHead(403);
          res.end();
          return;
        }
        const isFile = fs.existsSync(p) && fs.statSync(p).isFile();
        if (onlyFile !== undefined && !isFile) {
          res.writeHead(404);
          res.end();
          return;
        }
        const file = isFile ? p : path.join(dir, "index.html");
        if (!fs.existsSync(file)) {
          res.writeHead(404);
          res.end();
          return;
        }
        if (!inside(dir, fs.realpathSync(file))) {
          res.writeHead(403);
          res.end();
          return;
        }
        const type = TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
        const size = fs.statSync(file).size;
        const headers = { "content-type": type, "accept-ranges": "bytes", "content-length": size };
        // Ignore unsupported or malformed ranges; valid unsatisfiable ranges receive 416.
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
        let bounds,
          status = 200;
        if (range && (range[1] || range[2])) {
          const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
          const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
          if (
            !Number.isSafeInteger(start) ||
            !Number.isSafeInteger(end) ||
            start > end ||
            start >= size
          ) {
            res.writeHead(416, { "content-range": `bytes */${size}` });
            res.end();
            return;
          }
          bounds = { start, end };
          status = 206;
          headers["content-range"] = `bytes ${start}-${end}/${size}`;
          headers["content-length"] = end - start + 1;
        }
        if (req.method === "HEAD") {
          res.writeHead(status, headers);
          res.end();
          return;
        }
        const stream = fs.createReadStream(file, bounds);
        stream.on("error", (error) => {
          if (res.headersSent) res.destroy(error);
          else {
            res.writeHead(error.code === "ENOENT" ? 404 : 500);
            res.end();
          }
        });
        res.on("close", () => stream.destroy());
        stream.on("open", () => {
          res.writeHead(status, headers);
          stream.pipe(res);
        });
      } catch (error) {
        if (res.headersSent) res.destroy(error);
        else {
          res.writeHead(error.code === "ENOENT" ? 404 : 500);
          res.end();
        }
      }
    });
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () =>
      resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }),
    );
  });
}

// Uses a browser that is already installed: VIDEO_DECK_BROWSER (path), else Google Chrome, else Microsoft Edge,
// else a Chromium installed with `npx playwright-core install chromium`. Nothing is downloaded automatically.
export async function launch() {
  const { chromium } = await import("playwright-core");
  const args = ["--font-render-hinting=none", "--disable-lcd-text"];
  const tries = process.env.VIDEO_DECK_BROWSER
    ? [{ executablePath: process.env.VIDEO_DECK_BROWSER }]
    : [{ channel: "chrome" }, { channel: "msedge" }, {}];
  let last;
  for (const t of tries) {
    try {
      return await chromium.launch({ ...t, args });
    } catch (error) {
      last = error; /* try the next browser */
    }
  }
  const reason = last?.message?.split("\n")[0];
  throw new Error(
    `No browser found. Install Google Chrome or Microsoft Edge, or set VIDEO_DECK_BROWSER=/path/to/chrome.${reason ? `\n  Last error: ${reason}` : ""}`,
  );
}

// Page failures stay fatal even if React or browser callbacks swallow the original exception.
const pageFailures = new WeakMap();
function pageOperation(page, action) {
  if (!pageFailures.has(page)) {
    const failed = new Promise((_, reject) => page.on("pageerror", reject));
    failed.catch(() => {}); // an error may arrive between operations
    pageFailures.set(page, failed);
  }
  return Promise.race([pageFailures.get(page), Promise.resolve().then(action)]);
}

export async function openComp(browser, url, id) {
  const probe = await browser.newPage();
  let meta;
  try {
    await pageOperation(probe, async () => {
      await probe.goto(`${url}?render=1&comp=${encodeURIComponent(id)}`);
      await probe.waitForFunction(() => window.__deck);
      meta = await probe.evaluate(
        (cid) => window.__deck.compositions.find((c) => c.id === cid),
        id,
      );
    });
  } finally {
    await probe.close();
  }
  if (!meta) throw new Error(`Unknown composition "${id}"`);
  const page = await browser.newPage({
    viewport: { width: meta.width, height: meta.height },
    deviceScaleFactor: 1,
  });
  try {
    await pageOperation(page, async () => {
      await page.goto(`${url}?render=1&comp=${encodeURIComponent(id)}`);
      await page.waitForFunction(() => window.__deck);
    });
    return { page, meta };
  } catch (error) {
    await page.close();
    throw error;
  }
}

export async function listComps(browser, url) {
  const page = await browser.newPage();
  try {
    return await pageOperation(page, async () => {
      await page.goto(`${url}?render=1`);
      await page.waitForFunction(() => window.__deck);
      return page.evaluate(() => window.__deck.compositions);
    });
  } finally {
    await page.close();
  }
}

export async function shoot(page, frame, type = "png") {
  return pageOperation(page, async () => {
    await page.evaluate((f) => window.__deck.setFrame(f), frame);
    return page.screenshot({ type, quality: type === "jpeg" ? 95 : undefined });
  });
}

// Labeled contact sheet of PNG files. `items` are [file, caption]; cells are 640 px wide.
export async function contactSheet(browser, items, out, { cols, aspect = 16 / 9 } = {}) {
  const escapeHtml = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const n = cols ?? (items.length <= 4 ? 2 : 3);
  const w = 640,
    h = Math.round(w / aspect);
  const sheet = await browser.newPage({ viewport: { width: n * (w + 16) + 16, height: 400 } });
  const cells = items
    .map(
      ([file, cap]) =>
        `<figure><img src="data:image/png;base64,${fs.readFileSync(file).toString("base64")}"><figcaption>${escapeHtml(cap)}</figcaption></figure>`,
    )
    .join("");
  await sheet.setContent(
    `<style>body{margin:0;padding:16px;background:#222;display:grid;grid-template-columns:repeat(${n},${w}px);gap:16px;font:14px system-ui;color:#ddd}figure{margin:0}img{width:${w}px;height:${h}px;display:block;object-fit:contain;background:#000}figcaption{padding-top:4px}</style>${cells}`,
  );
  await sheet.screenshot({ path: out, fullPage: true });
  await sheet.close();
  return out;
}

// Folder for one run's output, e.g. out/stills/101530-123. A new folder per run keeps image viewers honest.
export function runDir(kind, custom) {
  const now = new Date();
  const stamp =
    now.toTimeString().slice(0, 8).replace(/:/g, "") +
    "-" +
    String(now.getMilliseconds()).padStart(3, "0");
  const dir = path.resolve(custom ?? path.join(ROOT, "out", kind, stamp));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

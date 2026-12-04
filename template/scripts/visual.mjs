// Pixel snapshots of the bundled examples. Baselines change only with explicit --update.
import fs from "node:fs";
import path from "node:path";
import * as esbuild from "esbuild";
import {
  ROOT,
  prepareDir,
  esbuildOptions,
  serve,
  launch,
  openComp,
  shoot,
  contactSheet,
} from "./lib.mjs";
import { comparePixels } from "../tests/helpers/visual-diff.mjs";
import { cases } from "../tests/visual/cases.mjs";

const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--update") || args.length > 1)
  throw new Error("usage: npm run test:visual [-- --update]");
const update = args.includes("--update");
if (update && process.env.CI)
  throw new Error("Baseline updates are forbidden in CI. Review and update locally.");
const baseline = path.join(ROOT, "tests/visual/baselines");
const manifest = path.join(baseline, "manifest.json");
if (!update && !fs.existsSync(manifest))
  throw new Error(
    "Missing visual baselines. Run npm run test:visual:update explicitly, then inspect the baseline contact sheet.",
  );
const parent = path.join(ROOT, "out/visual");
fs.mkdirSync(parent, { recursive: true });
const output = fs.mkdtempSync(path.join(parent, "run-"));
const site = path.join(output, "site");
let browser,
  server,
  keep = false;
try {
  prepareDir(site, false);
  await esbuild.build(esbuildOptions(site, false));
  const served = await serve(site);
  server = served.server;
  browser = await launch();
  const environment = {
    platform: process.platform,
    browser: browser.version(),
    node: process.version,
  };
  if (!update) {
    const previous = JSON.parse(fs.readFileSync(manifest, "utf8"));
    if (JSON.stringify(previous.cases) !== JSON.stringify(cases))
      throw new Error("Visual cases changed. Review the changes and explicitly update baselines.");
    if (previous.platform !== environment.platform || previous.browser !== environment.browser) {
      console.log(
        `Baseline environment: ${previous.platform}, browser ${previous.browser}; current: ${environment.platform}, browser ${environment.browser}. Pixel thresholds still apply; review platform drift, do not blindly rebaseline.`,
      );
    }
  }
  const comparator = await browser.newPage();
  await comparator.addScriptTag({ content: `window.comparePixels = ${comparePixels.toString()};` });
  const captures = [],
    results = [];
  for (const item of cases) {
    const { page, meta } = await openComp(browser, served.url, item.composition);
    let image;
    try {
      if (item.frame < 0 || item.frame >= meta.durationInFrames)
        throw new Error(`Frame outside composition: ${item.name}`);
      image = await shoot(page, item.frame);
    } finally {
      await page.close();
    }
    const actual = path.join(output, `${item.name}-actual.png`);
    fs.writeFileSync(actual, image);
    captures.push([actual, `${item.name}: ${item.composition} frame ${item.frame}`]);
    if (update) continue;
    const expected = path.join(baseline, `${item.name}.png`);
    if (!fs.existsSync(expected)) {
      results.push({ name: item.name, pass: false, error: "Missing baseline" });
      continue;
    }
    fs.copyFileSync(expected, path.join(output, `${item.name}-expected.png`));
    const result = await comparator.evaluate(
      async ({ expected, actual, options }) => {
        const decode = async (base64) => {
          const image = await createImageBitmap(
            await (await fetch(`data:image/png;base64,${base64}`)).blob(),
          );
          try {
            const canvas = document.createElement("canvas");
            canvas.width = image.width;
            canvas.height = image.height;
            const context = canvas.getContext("2d");
            context.drawImage(image, 0, 0);
            return {
              width: image.width,
              height: image.height,
              data: context.getImageData(0, 0, image.width, image.height).data,
            };
          } finally {
            image.close();
          }
        };
        const a = await decode(expected),
          b = await decode(actual);
        try {
          const { diff, ...result } = window.comparePixels(a, b, options);
          if (!result.pass) {
            const canvas = document.createElement("canvas");
            canvas.width = b.width;
            canvas.height = b.height;
            canvas.getContext("2d").putImageData(new ImageData(diff, b.width, b.height), 0, 0);
            result.diff = canvas.toDataURL("image/png").split(",")[1];
          }
          return result;
        } catch (error) {
          return { pass: false, error: error.message };
        }
      },
      {
        expected: fs.readFileSync(expected).toString("base64"),
        actual: image.toString("base64"),
        options: { maxDifferentRatio: item.maxDifferentRatio ?? 0.001 },
      },
    );
    if (result.diff) {
      fs.writeFileSync(
        path.join(output, `${item.name}-diff.png`),
        Buffer.from(result.diff, "base64"),
      );
      delete result.diff;
    }
    results.push({ name: item.name, ...result });
    console.log(
      `${result.pass ? "PASS" : "FAIL"} ${item.name}: ${result.error ?? `${result.different} pixels (${(result.ratio * 100).toFixed(4)}%)`}`,
    );
  }
  if (update) {
    // Capture every frame successfully before overwriting any approved baseline.
    fs.mkdirSync(baseline, { recursive: true });
    for (let i = 0; i < cases.length; i++)
      fs.copyFileSync(captures[i][0], path.join(baseline, `${cases[i].name}.png`));
    await contactSheet(browser, captures, path.join(baseline, "contact-sheet.png"));
    fs.writeFileSync(
      manifest,
      JSON.stringify(
        {
          ...environment,
          createdAt: new Date().toISOString(),
          channelThreshold: 24,
          maxDifferentRatio: 0.001,
          cases,
        },
        null,
        2,
      ) + "\n",
    );
    console.log(
      `Updated ${cases.length} baselines. Inspect ${path.join(baseline, "contact-sheet.png")} before accepting them.`,
    );
  } else if (results.some((result) => !result.pass)) {
    keep = true;
    fs.writeFileSync(
      path.join(output, "report.json"),
      JSON.stringify({ environment, results }, null, 2) + "\n",
    );
    await contactSheet(browser, captures, path.join(output, "actual-sheet.png"));
    throw new Error(
      `Visual regression: ${results.filter((result) => !result.pass).length}/${cases.length} failed. Expected/actual/diff images: ${output}`,
    );
  } else {
    console.log(`PASS: ${cases.length} visual snapshots. Temporary captures removed.`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  try {
    await browser?.close();
  } finally {
    if (server)
      await new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      });
    fs.rmSync(site, { recursive: true, force: true });
    if (!keep) fs.rmSync(output, { recursive: true, force: true });
  }
}

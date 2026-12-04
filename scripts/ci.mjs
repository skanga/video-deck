// The same entrypoint is used on every CI OS; no shell-specific commands or environment syntax.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { runNpm } from "../template/scripts/npm.mjs";

const skill = fileURLToPath(new URL("../", import.meta.url));
const template = path.join(skill, "template");
const artifacts = path.join(template, "out/ci");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "video-deck-ci-"));
const project = path.join(temporary, "Fresh deck & smoke");
const run = (args, cwd = skill) =>
  execFileSync(process.execPath, args, { cwd, stdio: "inherit", timeout: 180000 });
const note = (message) => {
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + "\n");
};
try {
  fs.rmSync(artifacts, { recursive: true, force: true });
  fs.mkdirSync(artifacts, { recursive: true });
  runNpm(["ci", "--no-audit", "--no-fund"], { cwd: template });
  run(["template/scripts/test.mjs", "tests"]);
  runNpm(["test"], { cwd: template });
  runNpm(["run", "typecheck"], { cwd: template });
  // Test the installed copy independently, including a path that requires shell quoting.
  run([path.join(skill, "scripts/new-project.mjs"), project], temporary);
  runNpm(["run", "typecheck"], { cwd: project });
  let output;
  try {
    output = execFileSync(process.execPath, ["scripts/doctor.mjs", "--json"], {
      cwd: project,
      encoding: "utf8",
      timeout: 45000,
    });
  } catch (error) {
    if (error.status !== 1) throw error;
    output = error.stdout;
  }
  fs.writeFileSync(path.join(artifacts, "doctor.json"), output);
  const report = JSON.parse(output);
  note(`### ${process.platform}, Node ${process.version}`);
  for (const check of report.checks)
    note(`- ${check.status.toUpperCase()} ${check.id}: ${check.message}`);
  if (report.checks.some((c) => c.status === "fail" && c.id !== "h264") || !report.capabilities)
    throw new Error("Required doctor checks failed.");
  process.env.VIDEO_DECK_TEST_SKIP_H264 = report.capabilities.h264 ? "0" : "1";
  runNpm(["run", "test:browser"], { cwd: project });
  try {
    runNpm(["run", "test:visual"], { cwd: project });
    note("- PASS: visual snapshots (cover, chart, handoffs, and redactions).");
  } finally {
    const visual = path.join(project, "out/visual");
    if (fs.existsSync(visual) && fs.readdirSync(visual).length) {
      fs.cpSync(visual, path.join(artifacts, "visual"), { recursive: true });
    }
  }
  if (report.capabilities.h264) {
    run(
      ["scripts/render.mjs", "Example", "out/ci-smoke.mp4", "--to", "6", "--workers", "2"],
      project,
    );
    fs.copyFileSync(path.join(project, "out/ci-smoke.mp4"), path.join(artifacts, "smoke.mp4"));
    run(["scripts/still.mjs", "Example", "0", "--out", "out/ci-still"], project);
    fs.cpSync(path.join(project, "out/ci-still"), path.join(artifacts, "stills"), {
      recursive: true,
    });
    note("- PASS: fresh scaffold, locked install, typecheck, tests, and six-frame video export.");
  } else {
    note(
      "- SKIP: H.264 exports and encoder-dependent tests (codec unsupported). Frame-capture tests still ran.",
    );
  }
  if (!report.capabilities.aac)
    note("- SKIP: AAC success path (codec unsupported); explicit export failure is covered.");
} catch (error) {
  note(`- FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}

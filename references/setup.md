# Setup

## Create or resume a project

Use Node.js 20+ and npm. From PowerShell, Command Prompt, Bash, or zsh, run:

```text
node "<skill-dir>/scripts/new-project.mjs" "<project-dir>"
```

Replace both placeholders with real paths and keep the quotes. The destination must be new or
empty and outside the template. The scaffolder rejects existing files, nonempty directories,
symlink/junction destinations, and paths that resolve into the template. It copies dotfiles and
the lockfile, excluding `node_modules`, `.deck`, `out`, and `.git`.

Setup uses Node filesystem APIs and `npm ci`; it does not need Bash, tar, or a browser. It downloads
npm dependencies but does not download browsers or narration models. Follow the host's installation
permissions. To copy first and install later:

```text
node "<skill-dir>/scripts/new-project.mjs" "<project-dir>" --no-install
```

After a copy-only run or failed dependency installation, change into the copied project and run:

```text
npm ci --no-audit --no-fund
npm run typecheck
npm run doctor
```

If installation fails, preserve the project and investigate the error. Retry `npm ci` there rather
than scaffolding again. Do not delete user files, remove the lockfile, or change dependency versions
just to make installation proceed. For an existing project, read its README and inspect its state
before deciding whether installation or migration is needed.

## Check the browser and codecs

Capture, composition listing, reference-frame extraction, and export need a local browser.
The launcher tries Chrome, then Edge, then an already-installed Playwright Chromium. It does not
download a browser automatically. `VIDEO_DECK_BROWSER` selects an explicit executable and disables fallback.

Run `npm run doctor` before rendering. For requested narration, run
`npm run doctor -- --require-audio` as well.

- A failure blocks the affected export path. Read the reported reason; do not bypass it silently.
- H.264 must work for MP4 video. AAC is optional for silent video but required for narrated MP4s.
- If AAC is unavailable, offer a supported browser/platform or ask whether silent output is acceptable.
  `--mute` changes the deliverable; it is not an equivalent fix for requested narration.
- Doctor tests baseline 1920×1080/30 fps video and 48 kHz mono audio. A pass does not prove every
  custom resolution, scene, image, or narration line will work.
- Browser errors may also involve executable permissions or local loopback access. Do not weaken
  security settings or install another browser without authorization.

Set an executable path using the syntax for the active shell:

PowerShell:

```powershell
$env:VIDEO_DECK_BROWSER = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run doctor
```

Command Prompt:

```bat
set "VIDEO_DECK_BROWSER=C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run doctor
```

Bash or zsh:

```sh
export VIDEO_DECK_BROWSER="/path/to/chrome"
npm run doctor
```

Replace example paths with installed executables. Use the same shell-specific syntax for
`VIDEO_DECK_CACHE` and the narration mirror variables in [the API reference](engine-api.md).
If automatic preview opening fails, use the printed local URL; minimal Linux desktops may lack `xdg-open`.

## npm and Windows paths

The scripts invoke npm's JavaScript entrypoint through Node on Windows to avoid `.cmd` quoting
problems. They pick npm the way Node's own `npm.cmd` does: an explicit `npm_execpath` first, then
a globally installed npm (`npm install -g npm`, found through the bundled `npm-prefix.js`), then the
copy bundled with Node, then npm installations on PATH. So when the bundled npm is broken but an
upgraded global npm works, setup uses the working one automatically. Test filenames are expanded by
a Node launcher instead of relying on shell globs or Node's platform-dependent handling of directory
arguments. Typechecking also calls TypeScript's JavaScript entrypoint directly, so a project path
containing spaces or `&` does not depend on its shim.

If no working npm is found that way, you can select a CLI explicitly for one run. Confirm the
installation exists before using this override:

```powershell
$previous = $env:npm_execpath
try {
  $env:npm_execpath = 'C:\path\to\node_modules\npm\bin\npm-cli.js'
  node scripts/ci.mjs
} finally {
  $env:npm_execpath = $previous
}
```

This is a process-scoped override, not an instruction to replace system npm or modify global settings.
An unrecognized npm layout requires a valid entrypoint or a supported installation; preserve the
original error when reporting the blocker.

## Maintainer validation

These commands test the skill itself. Run them from the skill directory after its template
dependencies are installed; do not run them merely to create a user's video:

```text
node template/scripts/test.mjs tests
npm --prefix template test
npm --prefix template run typecheck
npm --prefix template run test:browser
npm --prefix template run test:visual
```

The skill/scaffold tests stay outside the template so generated projects do not need the skill
installation. Browser/visual tests need an installed browser and local loopback permission. They do
not download narration models. See `template/tests/visual/README.md` for baseline review rules.

`node scripts/ci.mjs` is the shared CI entrypoint. It installs locked dependencies, runs checks,
scaffolds a fresh project in a path containing spaces and `&`, and tests that project independently.
It removes its previous `template/out/ci/` artifacts and its own temporary project. Do not keep user
deliverables in those locations.

A browser or probe failure fails CI. Explicitly unsupported H.264 skips encoder-dependent checks
and the smoke MP4 with a reason; capture and visual comparisons still run. Unsupported AAC skips its
success path. The runner sets `VIDEO_DECK_TEST_SKIP_H264` from doctor results; do not set it to hide failures.
Visual mismatches fail CI without changing baselines. Failure images/reports are copied to
`template/out/ci/visual/` before the temporary project is removed.

The script writes local artifacts and can append to `GITHUB_STEP_SUMMARY`. Hosted scheduling,
platform matrices, artifact uploads, and retention depend on the surrounding repository's workflow.
This installed skill does not establish that a `.github/workflows/video-deck.yml` exists or is active;
inspect the actual repository before claiming hosted CI coverage.

Browser updates, filesystem permissions, codec availability, and network restrictions can change
results. Run checks in the target environment and report actual passes, skips, and failures rather
than assuming compatibility from an earlier run.

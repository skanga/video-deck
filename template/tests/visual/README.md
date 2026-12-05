# Visual regression tests

From the generated project directory, run:

```text
npm run test:visual
```

The suite uses the installed Chrome/Edge (or `VIDEO_DECK_BROWSER`), bundled fonts, a 1920×1080 viewport,
and the export pipeline's frame-capture helpers. It needs project dependencies and local browser/
loopback access, but no narration models, encoder support, or additional packages.

`cases.mjs` selects ten fixed frames: the Example cover and chart, four points around its shared-card
handoff, a Gallery message lift, and screenshot redactions before/during/after zoom. Fixed frame
numbers detect timing changes as well as layout changes. These are tests of the bundled examples,
not automatic approval of the user's new scenes. Keep the examples unless you intentionally revise
the cases and their baselines too.

## What counts as a difference

The runner decodes PNGs to RGBA pixels in browser canvases. A pixel differs if any channel changes
by more than 24 out of 255. At most 0.1% of pixels may differ; redaction cases allow 0.01%. Dimensions
must match exactly. Unit tests check identical images, threshold boundaries, visible changes, and
invalid dimensions/buffers.

These tolerances allow small rendering differences, not known layout or privacy defects. A passing
snapshot cannot prove that every word is readable or every sensitive pixel is hidden throughout
an animation. Use the film critique and delivery checks separately.

## Normal runs and failures

A normal run never creates or changes baselines. Missing baseline metadata/images and changed case
definitions fail rather than being accepted automatically. Successful runs delete temporary builds
and captures.

Comparison mismatches retain `out/visual/run-*/` with `report.json`, actual captures/contact sheet,
and available expected images. Pixel mismatches also produce diff PNGs with changed pixels in pink.
Missing images or dimension mismatches may not have a pixel diff. Setup/capture failures can stop
before comparison artifacts exist; use the command error to diagnose those failures.

The skill's CI runner copies retained comparison artifacts to `template/out/ci/visual/` before
removing its temporary test project. This repository's GitHub Actions workflow uploads available
artifacts even after failures and retains them for 14 days. Generated projects need their own hosted
workflow. Remove failure artifacts only after review; do not delete baseline files as cleanup.

## Environment changes

`baselines/manifest.json` records the capture platform, browser/Node versions, thresholds, and cases.
A different OS or browser prints a warning but does not skip comparison or relax thresholds.

The shipped baselines were inspected on Windows. Cross-platform font rasterization may differ;
compare expected/actual/diff images in the target environment before attributing a failure to the OS.
Do not raise thresholds or replace baselines merely to obtain a green result. Document any justified
calibration and retain checks sensitive enough to catch the intended regressions.

## Intentional baseline updates

1. Identify the intended scene, timing, or renderer change. Inspect the failing images and distinguish
   that change from accidental clipping, duplicate objects, missing text, or broken redactions.
2. Run `npm run test:visual:update` locally. Updates are refused when the `CI` environment variable
   is nonempty. The command captures every case before writing replacement baseline images.
3. Inspect every frame in `baselines/contact-sheet.png`, then full-resolution PNGs where text,
   overlap, or redaction coverage matters. Verify a readable cover and one copy of each carried object.
4. Review the PNGs and manifest together and rerun `npm run test:visual`. Commit them together only
   when committing changes is authorized.

A new baseline records an accepted appearance, not independent proof of quality. Continue to review
full videos and narration, and mark checks you cannot perform as unverified.

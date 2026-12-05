# Video project

This project was created with the `video-deck` skill. It renders React scenes frame by frame in
an installed Chrome or Edge, then encodes an H.264 MP4 with the browser's WebCodecs encoder.
The default film format is 1920×1080 at 30 fps. Optional English narration uses local Kokoro-82M
inference and AAC audio encoding.

Run the commands below from this project directory. Keep the user's scene code here, not in the
installed skill template. Read the approved brief/storyboard before changing the message or format.

## Setup and recovery

The scaffolder runs `node "<skill-dir>/scripts/new-project.mjs" "<project-dir>"` and installs the
bundled lockfile with `npm ci`. It requires Node.js 20+ and npm; Bash, tar, and a browser are not
needed for copying/installing the template. If the project was copied with `--no-install` or npm
installation failed, preserve its files and run:

```text
npm ci --no-audit --no-fund
npm run typecheck
npm run doctor
```

Do not scaffold over an existing project. Investigate installation errors rather than deleting
files or changing dependency versions to bypass them.

Capture/export needs an installed browser. Set `VIDEO_DECK_BROWSER` to an executable path if discovery
fails. The default launcher tries Chrome, Edge, then an already-installed Playwright Chromium;
an explicit path disables fallback. No command automatically downloads a browser.

For requested narration, run `npm run doctor -- --require-audio`. Resolve failures before export.
If AAC is unavailable, ask before substituting silent output with `--mute`.

## Network activity

Capture and encoding run locally. The scripts send no usage reports or telemetry, but they do not
sandbox scene code or block remote requests. Put assets in `public/` and avoid hotlinks.

Setup downloads npm dependencies. First-use narration downloads about 100 MB of model/voice/dictionary
assets plus its speech runtime (about 150 MB installed). Tell the user before downloading and follow the host's permissions.
`scripts/voice/assets.mjs` defines the cache location, pinned versions/checksums, and mirror settings.
Warm caches can be reused locally; do not assume an offline machine has every requested voice cached.

## Working files

| Path | Purpose |
|---|---|
| `storyboard.md` | Create this before animation: exact copy, motion, timing, narration, and approval status. |
| `src/story.ts` | User-facing words and numbers, separate from scene layout. |
| `src/compositions.ts` | Shot order, lengths, transitions, and film registrations. `Video` plays the example until its own shots exist. |
| `src/scenes/*.tsx` | User scenes, normally one file per shot. Starts empty. |
| `src/examples/` | Fictional `Example` film and `Gallery` component tour. Keep them intact; bundled visual tests depend on them. |
| `src/kit/theme.ts` | Shared colors, fonts, type scale, shadows, and radii. Inspect component-specific colors after rebranding. |
| `src/kit/ui.tsx` | Headline, Caption, Card, Chip, Arrow, Bars, Cursor, and animation helpers. |
| `src/kit/timeline.tsx` | Shot validation, timeline, and cut/dip/handoff transitions. |
| `src/kit/flow.tsx` | Fan-in arrows, TicketCard, StatusChip, and layout helpers. |
| `src/kit/screens.tsx` | ChatWindow, LiftedMessage, BrowserWindow, Terminal, and Screenshot. |
| `src/kit/icons.tsx` | Consistent line icons and status markers; use instead of OS-dependent emoji. |
| `src/engine/` | Frame context, preview player, and render hooks. Reuse these rather than adding another engine. |
| `scripts/` | Preview, still capture, frame extraction, narration, MP4 export, and checks. |
| `pronounce.json` | Case-insensitive narration pronunciation overrides. Starts empty. |
| `public/` | Local fonts, images, and approved assets. Load them with `staticFile(...)`. |
| `.deck/` | Generated builds and synthesized-clip caches. Do not store user source files here. |
| `out/` | Exports, stills, and scratch artifacts. It can contain final deliverables; do not delete it wholesale without checking. |

## Commands

Replace sample filenames and IDs as needed. Quote paths containing spaces. `Video` is the default
user film; use an explicit composition ID for variants.

| Command | Purpose |
|---|---|
| `npm run doctor` | Check Node/npm, output access, browser/loopback access, and baseline codec support. |
| `npm run doctor -- --require-audio` | Require AAC support as well as video support. |
| `npm run dev` | Live preview with scrubber; rebuild/reload on save. |
| `npm run still -- --list` | List compositions, configured lengths, and shot content-start frames. Requires the browser. |
| `npm run still -- Video 0 2s 90 end --sheet` | Capture selected PNGs and, for multiple frames, a contact sheet. Open the paths printed by this run. |
| `npm run still -- Video --cuts --sheet` | Sample around incoming shot content starts; add frames for complete transition review. |
| `npm run still -- Video --shots --sheet` | Sample near each shot's end; verify the chosen frames are actually settled. |
| `npm run frames -- "old.mp4" --every 2 --sheet` | Extract frames from a supplied reference video using the local browser. |
| `npm run render -- Video out/video-v1.mp4` | Export a new MP4 and, when narrated, matching `out/video-v1.srt`; refuse existing destinations. |
| `npm run render -- Video out/video-v1.mp4 --overwrite` | Authorize replacing that MP4 and its SRT for a narrated cut. Use only when authorized. |
| `npm run render -- Video out/clip-v1.mp4 --from 300 --to 420` | Export frames 300–419, if present. Partial renders omit narration. |
| `npm run voice -- Video` | Synthesize/check the film's `say` lines and write `out/Video-voice.wav`. |
| `npm run voice -- --say "Try a sentence"` | Print phonemes and write one spoken sentence to `out/say.wav`. |
| `npm run voice -- --voices` | List supported English voices. |
| `npm run typecheck` | Check TypeScript without emitting output. |

Run build/capture/export commands sequentially within a project; they can share build directories.
Use separate project directories for concurrent jobs. The renderer manages its own parallel workers.

## Scene and narration checks

Animate from `useCurrentFrame()`. CSS animations/transitions, timers, wall-clock state, and unseeded
randomness are unreliable when frames are captured in parallel and out of order. Inspect actual
stills and clips; passing TypeScript is not a visual review.

Shot validation requires a nonempty film, unique filename-safe IDs, positive integer lengths,
valid narration offsets, known transitions, and at least 30 frames on both sides of a handoff.
Required text should remain readable after scaling. Keep the opening title visible at frame 0,
and preserve reading holds before outgoing transitions obscure the text.

Explicit render frame bounds must be nonnegative integers. Workers must be positive integers and
are capped at eight; bitrate and speed must be finite positive numbers. Scene exceptions, failed
image loads, and narration that does not fit abort export rather than producing a known-bad cut.

For narration, resolve every `FIX` report. Review `thin` and unknown-word messages; intentional
silence and correctly spoken acronyms need judgment, not automatic filler or overrides. Listen to
the complete track and check the full video's audio timing. The `voice` command may write a WAV
before returning a fit error. It also replaces `out/say.wav` and `out/<Comp>-voice.wav` on rerun;
preserve wanted versions first. MP4 overwrite protection does not apply to these review WAVs.

## Regression tests

- `npm test`: unit/script tests.
- `npm run test:browser`: browser capture/export tests; needs a local browser and loopback access.
- `npm run test:visual`: ten bundled-example snapshots covering a cover, chart, handoffs, and redactions.

These tests do not download narration models. They support, but do not replace, reviewing the user's
new scenes and final video. See [visual test guidance](tests/visual/README.md) for thresholds, retained
failure artifacts, and explicit baseline updates. Passing visual runs remove temporary captures.
If you deliberately remove the examples, revise their test cases and baselines rather than silently
skipping the suite.

## Narrated subtitles

Every full narrated MP4 export also writes a UTF-8 `.srt` with the same basename. Deliver both files.
Each `say` line is split into cues of at most two balanced lines of 42 characters, breaking at
sentence ends first, then at commas/semicolons/dashes, then between words. A line's first cue starts
at its absolute narration offset and its last cue ends with the synthesized audio (sample count,
rounded to milliseconds). Boundaries between cues inside one line are estimated from each cue's
share of phonemes; they are not word-aligned. Whitespace is normalized and text comes from `say`,
not from pronunciation overrides. A single word longer than 42 characters can still wrap further.

In narrated films, `Caption` sits at `bottom: 190` instead of 52 so it stays above player subtitles.
Keep other important content above roughly y = 830 in those films.

Inspect captions in a subtitle-capable player for readability and synchronization. The SRT is not
embedded/burned into the video; hosting services may require a separate subtitle upload. `--mute`,
partial renders, and films without narration produce no SRT. They also do not remove old sidecars:
use a fresh basename to avoid accidentally loading captions from another cut. `npm run voice` alone
still produces only its review WAV and fit report.

Both narrated destinations are checked before synthesis. The bare `--overwrite` authorizes replacement
of both. Each file uses atomic publication, but two files cannot be replaced as one transaction:
a subtitle publication failure after video publication leaves the new MP4 and an absent or older SRT.
The command exits with an explicit error naming those paths. Resolve it before delivery, and use
distinct basenames for concurrent jobs to avoid mixing cuts.

## Protecting MP4 exports

Use a new name for each cut unless replacement is authorized. Existing destinations require the
bare `--overwrite` flag. Assigned values such as `--overwrite=false` are rejected; they are not
interpreted as permission. Directories and symlinks are never overwrite targets.

After capture, encoding, and muxing succeed, the renderer writes and flushes a complete MP4 to a
unique sibling `.NAME.mp4.export-*/complete.mp4` file. With `--overwrite`, one atomic rename replaces
the destination; the renderer never deletes the old file first. Without the flag, atomic hard-link
publication also refuses a file created by another process during rendering. This path requires
hard-link support; an unsupported filesystem fails without falling back to a partial copy.

The MP4 header and encoded samples are written sequentially to that staging file, avoiding a
second full-size MP4 buffer. Encoded samples remain in memory until export completes; the writer
still limits the combined media payload plus its `mdat` header to 4 GiB minus one byte.

Concurrent authorized `--overwrite` exports use the last successful publication. Use distinct
filenames if both cuts must survive. Handled write/publication failures preserve the old export and
clean their staging files. A killed process may leave an `.export-*` directory: confirm the render
has stopped before removing only that directory. Atomic publication depends on the filesystem;
it is not a hardware-failure guarantee. Do not delete the old MP4 to bypass a publication error.

## Narration cache recovery

Assets default to `~/.cache/video-deck/`; `VIDEO_DECK_CACHE` changes the location. Model, tokenizer,
dictionaries, and all 28 supported voice files have SHA-256 checks on download and reuse,
including downloads from mirrors. The runtime uses a fixed npm package
version, not a locked dependency tree or this asset checksum manifest.

Asset and synthesized-clip cache writes use unique staging files and atomic rename. Runtime installs
use a per-version lock and a separate staging directory, published only after npm succeeds. Failed
installs clean up; a killed installer can leave a lock or staging directory. Lock waits time out after
five minutes, but a timeout alone does not prove the owner stopped.

For checksum errors, inspect the named path and obtain permission before removing that corrupt entry.
For stale locks or incomplete runtime directories, first confirm no active job owns them. Remove only
the affected entry and retry. Do not wipe shared caches, steal active locks, or disable checksum checks.

## Doctor results and final delivery

Doctor probes tiny synthetic inputs at 1920×1080/30 fps and 48 kHz mono audio. It does not build scenes
or download models/browsers. `FAIL` returns exit status 1; `WARN` is nonfatal. AAC becomes required
with `--require-audio`. Use `--out "path/to/output"` to test another directory, or `--json` for structured
results. The directory may be created; temporary probe files are removed.

Before delivery, compare the final video with the approved storyboard, inspect its current cover
and overview, check sensitive content throughout animations, and listen to requested narration.
Sanitize original assets before sharing the editable project. Report the final paths, actual format
(or explicitly labeled configured values), disclosures, and unverified checks. Local generation,
upload confirmation, remote playback, and listening are different claims; state only what you checked.

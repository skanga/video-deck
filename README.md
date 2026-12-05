
# video-deck

`video-deck` is an agent skill that lets you easily create animated explainer videos for your project. Your agent plans the story, builds scenes from reusable components, reviews captured frames, and renders a local MP4 with optional English narration and subtitles.

It comes with a bundled React video project that is used to generate the scenes. You can edit the storyboard and narration script before anything is rendered.

<!--
  Intro video, hosted as a GitHub attachment so it plays inline (a repository-relative .mp4 link
  only downloads). To set or replace it: edit this README on github.com, drag the MP4 into the
  editor, wait for the upload, and put the resulting https://github.com/user-attachments/assets/...
  URL on its own line below, with a blank line on each side, in place of VIDEO_URL.
-->
Here is a demo video created by this SKILL about itself.

https://github.com/user-attachments/assets/155b3226-bd0f-4143-8f4f-111c28653555

The default format is **1920×1080 at 30 fps**, with H.264 video and AAC audio for narrated exports.
Full narrated renders also produce a matching `.srt` subtitle file. Rendering and speech synthesis
run locally after the required dependencies and model assets have been downloaded.

## Contents

- [What you can make](#what-you-can-make)
- [Requirements](#requirements)
- [Manual installation](#manual-installation)
- [Ask your agent for a video](#ask-your-agent-for-a-video)
- [The creation workflow](#the-creation-workflow)
- [Run a project yourself](#run-a-project-yourself)
- [Narration and voice choices](#narration-and-voice-choices)
- [Subtitles](#subtitles)
- [Outputs and editable source](#outputs-and-editable-source)
- [Privacy, downloads, and caches](#privacy-downloads-and-caches)
- [Export safety](#export-safety)
- [Troubleshooting](#troubleshooting)
- [Development and testing](#development-and-testing)
- [Documentation](#documentation)
- [License](#license)

## What you can make

The skill suits short videos where words, diagrams, and interface elements carry the message:

- Product introductions and feature explanations.
- Animated decks for a proposal, launch, or internal update.
- Process diagrams with cards, arrows, and shared-element transitions.
- Animated charts and numerical comparisons using supplied or clearly labeled illustrative data.
- Recreated app screens, chat threads, terminals, and screenshot walkthroughs.

The template includes typography, cards, charts, cursors, icons, app-screen components, and a
neutral theme with an orange accent. The `Example` composition demonstrates a five-scene film;
`Gallery` demonstrates individual components and animation patterns.

This is not a footage generator, voice-cloning tool, general-purpose video editor, or PowerPoint
exporter. It produces an MP4 and editable React source, not an editable `.pptx` deck. The bundled
narration workflow supports English. Other languages, aspect ratios, and delivery formats require
separate work and verification.

## Requirements

| Requirement | Used for |
|---|---|
| An agent that can load `SKILL.md`, edit files, and run local commands | Guided creation from a brief |
| Node.js 20+ and npm | Project setup, building, and command-line tools |
| Installed Chrome or Microsoft Edge | Preview capture, frame extraction, and encoding |
| Working browser H.264 encoder | MP4 video export |
| Working browser AAC encoder | Narrated MP4 export |
| Network access during setup and first-use narration | npm packages and speech model assets |

An already-installed Playwright Chromium is a fallback if Chrome and Edge are not found. The skill
does not download a browser automatically. It uses browser encoders and its own MP4 writer; ffmpeg
is not required.

Codec support depends on the browser and operating system. Run `npm run doctor` in each generated
project rather than assuming that installing a browser guarantees export support. For narration,
use `npm run doctor -- --require-audio`.

## Manual installation

1. Download or clone this repository.
2. Create `~/.agents/skills/` if it does not exist.
3. Copy **all skill files and folders** into `~/.agents/skills/video-deck/`. Copy the repository
   contents, not just `SKILL.md`; the scaffolder needs `scripts/` and the complete `template/`.
4. Preserve dotfiles, the package lockfile, fonts, reference guides, and test assets.
5. Reload your agent's skill list or start a new session, according to that agent's instructions.

`~` means your home directory. The installed layout should look like this:

```text
~/.agents/skills/video-deck/
├── SKILL.md
├── README.md
├── references/
├── scripts/
│   ├── new-project.mjs
│   └── ci.mjs
├── template/
│   ├── package.json
│   ├── package-lock.json
│   ├── public/
│   ├── scripts/
│   ├── src/
│   └── tests/
└── tests/
```

On Windows, the equivalent is `%USERPROFILE%\.agents\skills\video-deck\`, or
`$HOME/.agents/skills/video-deck` in PowerShell. On macOS and Linux, use
`~/.agents/skills/video-deck/`.

Do not put the files directly into `~/.agents/`, and do not accidentally add a second nested
`video-deck` directory. The expected entry point is `~/.agents/skills/video-deck/SKILL.md`.
You do not need to copy generated `node_modules/`, `.deck/`, or `out/` directories from a working
checkout. Dependencies are installed when a video project is created.

Agent skill discovery varies. If your agent does not scan `~/.agents/skills/`, configure that
location or ask it explicitly to read the installed `SKILL.md`. Copying files alone does not
establish compatibility with every agent.

To update an installation, back up any local changes before replacing its source files. Keep video
projects outside the installed skill. Updating the skill affects newly scaffolded projects; it does
not automatically migrate projects you already created.

## Ask your agent for a video

After installation, give your agent a brief that names the skill and the intended result:

> Use video-deck to create a one-minute narrated introduction to our product. The audience is
> engineering managers. Explain the problem, demonstrate the workflow, and end with an invitation
> to try the demo. Use the attached product notes as the factual source. Show me the storyboard
> and voice options before building. Deliver a local MP4, subtitles, and editable source.

For a silent video:

> Use video-deck to create a 40-second silent animated deck explaining this onboarding process.
> Use our supplied colors and logo. Keep the text readable without audio and show me the storyboard
> before animation.

For a revision:

> Revise the existing video-deck project at this path. Keep the approved voice and duration,
> simplify the second scene, and export a new version without replacing the previous MP4.

Useful inputs include the audience, target duration, intended takeaway, factual source material,
brand assets, narration preference, and a reference video if you have one. The agent should ask
only for missing decisions that affect the result. It should not invent product claims or metrics
to fill a scene.

## The creation workflow

1. **Agree on the brief.** Establish the audience, message, duration, branding, and audio mode.
2. **Choose a voice when narrated.** Review the available voices or audition samples, then approve
   the voice and speed. The engine's default is not automatic consent to use it.
3. **Create a separate project.** Copy the template, install its locked dependencies, and check
   browser and codec readiness.
4. **Approve the storyboard.** Review exact on-screen copy, narration, scene lengths, and transitions.
   Voice approval can be included in this review.
5. **Build and inspect scenes.** Typecheck, capture important frames, and inspect text, layout, and
   transitions. Keep facts and user-facing copy separate from layout code.
6. **Check narration and the assembled film.** Resolve speech that does not fit, review pronunciation,
   and inspect scene overlaps and the finished audio/video timing.
7. **Export and deliver.** Provide the MP4, matching SRT for narrated output, cover/overview images,
   and editable project, with any unverified checks clearly disclosed.

A storyboard checkpoint can be explicitly waived, but that alone does not waive voice approval.
Publishing, posting comments, committing files, and replacing existing exports need their own
authorization. A request for a local video does not authorize an upload.

## Run a project yourself

You can use the bundled tools directly without having an agent execute each command.

### Create the project

The following paths work in Bash/zsh and PowerShell when the skill is installed as described above:

```text
node "$HOME/.agents/skills/video-deck/scripts/new-project.mjs" "$HOME/Videos/my-video"
cd "$HOME/Videos/my-video"
npm run doctor
```

For a narrated project, also run:

```text
npm run doctor -- --require-audio
```

The destination must be new or empty, outside the template, and not a symlink/junction. Setup copies
the template and runs `npm ci` with the bundled lockfile. To copy without installing dependencies,
append `--no-install` to the scaffolding command, then run this from the copied project when ready:

```text
npm ci --no-audit --no-fund
```

If installation fails, the project files are kept. Retry installation in that directory rather than
scaffolding over it. See the [setup guide](references/setup.md) for recovery and shell-specific details.

### Preview and inspect

Run these commands from the generated project, not the installed template:

| Command | Purpose |
|---|---|
| `npm run dev` | Open the live preview and scrub through frames |
| `npm run still -- --list` | List compositions, durations, and shot start frames |
| `npm run still -- Gallery 2s` | Inspect a frame from the component tour |
| `npm run still -- Video 0 2s end --sheet` | Capture selected frames and a contact sheet |
| `npm run still -- Video --shots --sheet` | Capture a near-end sample from each shot |
| `npm run still -- Video --cuts --sheet` | Sample around scene changes |
| `npm run frames -- "reference.mp4" --every 2 --sheet` | Extract frames from a supplied reference video |
| `npm run typecheck` | Check TypeScript |

`Video` initially plays the example until you supply its own shots. Write `storyboard.md`, put copy
in `src/story.ts`, add scenes under `src/scenes/`, and register shots in `src/compositions.ts`.
Keep the bundled examples intact: the visual regression suite uses them.

A `--shots` sample is not guaranteed to catch a late animation after it settles; choose extra frames
when needed. A single captured frame produces a PNG, not a multi-image contact sheet. Commands print
the actual output paths.

### Render

```text
npm run render -- Video out/video-v1.mp4
```

A full composition with `say` lines exports narration and `out/video-v1.srt` automatically. To render
a deliberately silent version, use a distinct name:

```text
npm run render -- Video out/video-silent-v1.mp4 --mute
```

For a short visual check, choose frame bounds that exist in the composition:

```text
npm run render -- Video out/transition-v1.mp4 --from 300 --to 420
```

`--from` is inclusive and `--to` is exclusive. Partial renders omit narration and subtitles. Optional
`--workers` and `--mbps` control capture workers and target video bitrate; see the
[API reference](references/engine-api.md) for accepted values.

Run build/capture/export commands sequentially within one project because they share build output.
Use separate projects for concurrent jobs; each render already manages parallel frame capture.

## Narration and voice choices

Narration uses Kokoro-82M locally. The bundled selection contains 28 English voices. Prefixes indicate
accent (`a` American, `b` British) and voice type (`f` female, `m` male).

| Accent / voice type | Available voice IDs |
|---|---|
| American female | `af_heart` (default), `af_alloy`, `af_aoede`, `af_bella`, `af_jessica`, `af_kore`, `af_nicole`, `af_nova`, `af_river`, `af_sarah`, `af_sky` |
| American male | `am_adam`, `am_echo`, `am_eric`, `am_fenrir`, `am_liam`, `am_michael`, `am_onyx`, `am_puck`, `am_santa` |
| British female | `bf_alice`, `bf_emma`, `bf_isabella`, `bf_lily` |
| British male | `bm_daniel`, `bm_fable`, `bm_george`, `bm_lewis` |

Voice names do not tell you how a voice sounds. Ask for a few samples of the same sentence before
choosing. The skill should obtain approval of both voice and speed before full synthesis, and again
before changing either on an approved cut. Speed `1` is the default.

To list the installed choices or generate a sample:

```text
npm run voice -- --voices
npm run voice -- --say "Your brief becomes an animated story." --voice am_michael
```

The sample is written to `out/say.wav`. Copy or rename it before auditioning another voice, because
the next run replaces it. Then check the whole film:

```text
npm run voice -- Video
```

This writes `out/Video-voice.wav` and reports fit for each spoken shot:

| Report | Action |
|---|---|
| `ok` | Speech fits the available timing; still review pronunciation and pacing |
| `thin` | Speech leaves substantial silence; decide whether that pause is intentional |
| `FIX` | Speech exceeds its shot or overlaps the next line; fix it before export |

A WAV can be written even when the fit check fails. Its existence does not mean the check passed.

Add pronunciation overrides to `pronounce.json` when necessary:

```json
{
  "kubectl": "cube control"
}
```

Overrides are case-insensitive and may use known sound-alike words or Kokoro phonemes. Check names,
acronyms, numbers, and times by listening. Unknown terms can be spelled letter by letter. Successful
audio decoding does not establish correct pronunciation or natural delivery.

## Subtitles

Every full narrated export produces a UTF-8 SRT beside its MP4:

```text
out/
├── video-v1.mp4
└── video-v1.srt
```

Subtitle text comes from the narration script, not from pronunciation substitutions. The generator
splits long speech lines into short cues, preferring sentence and clause boundaries. Cues target at
most two balanced lines of 42 characters; a single unusually long word can exceed that width.

The first cue begins at the spoken line's narration offset, and the last ends at the synthesized
clip's actual sample duration. Boundaries within a spoken line are estimated from phoneme weights,
not measured word alignment. Review them in a subtitle-capable player, especially after changing
voice, speed, copy, or timing.

SRT files are separate sidecars, not burned-in captions or an embedded subtitle track. A player or
hosting service may need you to load/upload the SRT separately. Silent films, `--mute`, and partial
renders produce no SRT and do not delete old sidecars. Never pair a new cut with stale captions.

For narrated films, the kit's `Caption` moves to `bottom: 190` to reserve room for player subtitles.
Keep other important content above roughly y = 830 at 1080p, and check the actual player's subtitle
appearance rather than relying only on scene stills.

## Outputs and editable source

| Path in a generated project | What it contains |
|---|---|
| `storyboard.md` | Approved copy, shot plan, narration, voice, and timing decisions |
| `src/story.ts` | User-facing copy and numbers |
| `src/scenes/` | React scene components |
| `src/compositions.ts` | Shot order, lengths, transitions, and narration settings |
| `src/kit/theme.ts` | Shared colors, typography, and other design tokens |
| `public/` | Local fonts, images, logos, and other scene assets |
| `pronounce.json` | Project pronunciation overrides |
| `out/` | MP4s, SRTs, WAVs, still images, and review artifacts |
| `.deck/` | Generated build output and synthesized-clip caches |

Animate from frame numbers, not CSS animations, timers, wall-clock state, or unseeded randomness.
Frames may be captured in parallel and out of order. The existing engine and kit handle the timeline;
you do not need to add a second animation/rendering framework.

The editable project is the source of truth for revisions. Preserve it along with approved assets
and the storyboard. `out/` can contain final deliverables, so do not treat the whole directory as
disposable. An overlay that hides a screenshot detail in the video does not remove that detail from
the original image; sanitize source assets before sharing the project.

## Privacy, downloads, and caches

The skill scripts do not send telemetry or usage reports. Capture, encoding, and speech inference
run locally. That does not make the project a network sandbox: scene code, hotlinked assets, or
other tools in your agent environment can still make network requests. Your agent provider's own
data-handling policies are separate from this skill's rendering behavior.

Downloads occur during:

- Project setup: npm dependencies from the bundled lockfile.
- First-use narration: about 100 MB of model, tokenizer, dictionary, and voice assets, plus the
  speech runtime (`onnxruntime-web`, about 150 MB once installed). Each additional voice is a
  small extra download.

Keep scene assets local in `public/`. Offline work requires the relevant dependencies, model/runtime,
and selected voices to be cached already.

| Environment variable | Purpose |
|---|---|
| `VIDEO_DECK_BROWSER` | Select an explicit browser executable; disables browser-discovery fallback |
| `VIDEO_DECK_CACHE` | Change the narration asset/runtime cache from `~/.cache/video-deck/` |
| `VIDEO_DECK_KOKORO_URL` | Use an authorized model/voice asset mirror with the expected file layout |
| `VIDEO_DECK_MISAKI_URL` | Use an authorized pronunciation dictionary mirror |

Model assets are pinned to fixed upstream revisions and checksum-verified. See
[asset integrity and cache recovery](references/engine-api.md#asset-integrity-and-cache-recovery)
for exactly what is covered and how to recover from a cache error.

## Export safety

Use a fresh filename for each cut. Existing MP4s and narrated SRT destinations require the bare
`--overwrite` flag:

```text
npm run render -- Video out/video-v1.mp4 --overwrite
```

Use it only when replacing the previous cut is intended; `--overwrite=false` and similar values are
rejected. Files are written completely before they replace anything, so a failed export never leaves
a half-written MP4. If render reports that the subtitles failed to save, the new MP4 may sit next to
a missing or older SRT: fix that before sharing, and never deliver a new cut with old captions.
The [generated project README](template/README.md) has the full publication and recovery details.

## Troubleshooting

| Symptom | What to check |
|---|---|
| The agent cannot find the skill | Verify `~/.agents/skills/video-deck/SKILL.md`, reload skill discovery, and check whether your agent supports that location |
| Scaffolding rejects the destination | Choose a new/empty directory outside the template; do not remove existing work just to make setup proceed |
| Dependency installation failed | Run `npm ci --no-audit --no-fund` in the copied project; keep the lockfile and inspect the original error |
| Browser not found | Install a supported browser through your normal approved process, or set `VIDEO_DECK_BROWSER` to its executable |
| H.264 unavailable | Use a browser/platform with a working encoder; doctor reports the actual probe result |
| AAC unavailable | Use a supported browser/platform for narration, or explicitly agree to silent output |
| Narration reports `FIX` | Adjust timing or approved copy, preserve reading time, and rerun the fit check |
| A name or acronym sounds wrong | Add a pronunciation override and audition that phrase |
| Export already exists | Choose a new name, or authorize intentional replacement with bare `--overwrite` |
| SRT publication failed | Inspect both output paths; do not deliver a new MP4 with old captions |
| Captions cover scene text | Reserve the lower subtitle area and inspect playback with subtitles enabled |
| Cache checksum or lock error | Follow the named path in the error; stop active jobs before recovering an abandoned entry; do not wipe shared caches or disable checks |
| npm crashes with `Class extends value undefined` during setup | The npm bundled with Node is damaged. Setup prefers a globally installed npm (`npm install -g npm`); otherwise repair Node with its installer. See [Setup](references/setup.md#npm-and-windows-paths) |
| Preview did not open automatically | Open the local URL printed by the command |

For browser-path syntax, Windows npm handling, and more detailed recovery instructions, see
[Setup](references/setup.md). Do not weaken security settings or silently change the requested
format to get past a failed check.

## Development and testing

The root contains the skill and scaffolder; `template/` contains the project copied for each video:

```text
SKILL.md       Agent instructions and approval gates
references/    API, design, review, setup, and delivery guides
scripts/       Scaffolding and shared CI entrypoint
template/      React project, engine, kit, CLI tools, fonts, and project tests
tests/         Skill metadata and scaffolding tests
```

From the repository root:

```text
npm --prefix template ci --no-audit --no-fund
node template/scripts/test.mjs tests
npm --prefix template test
npm --prefix template run typecheck
npm --prefix template run test:browser
npm --prefix template run test:visual
```

Browser tests require an installed browser and local loopback access. The regression suites do not
download narration models. Visual tests compare ten fixed frames covering the example cover, chart,
handoffs, and screenshot redactions. They test the bundled examples, not the quality of a new film.

Baseline replacement is a separate, deliberate command:

```text
npm --prefix template run test:visual:update
```

Inspect every changed image before accepting it. Updates are refused when `CI` is nonempty; normal
test runs never update baselines. See the [visual testing guide](template/tests/visual/README.md).
Cross-platform font rendering and browser versions can affect comparisons; do not relax thresholds
merely to obtain a pass.

For the complete maintainer check:

```text
node scripts/ci.mjs
```

The CI script installs locked dependencies, runs checks, scaffolds a fresh project in a path with
spaces and `&`, probes codecs, and performs a smoke export when supported. It manages its own
temporary project and writes artifacts under `template/out/ci/`.

[GitHub Actions](.github/workflows/ci.yml) runs this entrypoint on pushes, pull requests, and manual
dispatch with Windows, Node 24, and Chrome. Windows matches the visual baselines' capture platform.
The workflow uploads available doctor reports, visual comparison artifacts, and smoke exports even
after failures, retaining them for 14 days. Browser updates can expose visual differences; inspect
the artifacts before changing any baseline.

When contributing a renderer or kit change, include regression coverage and review affected frames.
Do not change visual baselines just to suppress a failure, and do not claim playback or listening
checks that were not performed.

JavaScript and TypeScript use double quotes, two-space indentation, semicolons, and standard
operator and brace spacing. Avoid compressed statements on a single line. The shared
Prettier configuration lives in `template/.prettierrc.json` and is copied into generated projects;
the repository root configuration reuses it. Format changed source files with
`npx prettier@3.6.2 --write <files>` and verify with `npx prettier@3.6.2 --check <files>`.
Older files are migrated as they are edited; avoid unrelated repository-wide formatting changes.

## Documentation

| Guide | Contents |
|---|---|
| [Skill instructions](SKILL.md) | Agent workflow, approvals, and scene rules |
| [Generated-project README](template/README.md) | Project commands and operational details |
| [Engine API](references/engine-api.md) | Components, shot timeline, narration, and export contracts |
| [Design system](references/design-system.md) | Typography, colors, layout, and assets |
| [Animation patterns](references/animation-patterns.md) | Entrances, handoffs, diagrams, and app screens |
| [Storyboard template](references/storyboard-template.md) | Exact copy, timing, and approval record |
| [Critique checklist](references/critique-checklist.md) | Frame, transition, and whole-film review |
| [Delivery checklist](references/delivery-checklist.md) | Final checks and handoff requirements |
| [Setup](references/setup.md) | Prerequisites, shell syntax, and recovery |
| [GitHub upload](references/github-upload.md) | Authorized upload and remote playback verification |

### Third-party assets

The project uses React, esbuild, Playwright Core, and TypeScript. Narration downloads the Kokoro-82M
model and voices (Apache-2.0), the misaki pronunciation dictionaries (Apache-2.0), and installs the
onnxruntime-web runtime (MIT). Dependencies and downloaded assets retain their own license terms;
review those terms for your intended use.
The bundled Source Sans 3 and Source Code Pro fonts use the SIL Open Font License. Preserve their
[Source Sans 3 license](template/public/fonts/LICENSE-SourceSans3.md) and
[Source Code Pro license](template/public/fonts/LICENSE-SourceCodePro.md) when distributing projects.

## License

video-deck is released under the [BSD 3-Clause License](LICENSE). Projects created from the template
include the kit and scripts under the same terms; your own scenes, copy, and assets are yours.
Third-party dependencies, fonts, and downloaded speech assets keep their own licenses (see above).

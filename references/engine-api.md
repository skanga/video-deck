# Engine, kit and timeline API

Use the project's `src/engine` and `src/kit` modules; do not assume APIs from another animation library.
The tables list common props, not complete TypeScript signatures. Check the named source module and
`src/examples/` when adapting a component. Run commands from the generated project directory.

## Engine (`src/engine`)

| API | What it does |
|---|---|
| `useCurrentFrame()` | Current frame, relative to the innermost `<Sequence>` (or the shot). |
| `useVideoConfig()` | `{ width, height, fps, durationInFrames }`. |
| `<AbsoluteFill style>` | Full-frame, absolutely positioned flex column. |
| `<Sequence from durationInFrames layout>` | Shows children only in `[from, from+duration)` and restarts their clock at 0. `layout="none"` skips the wrapper. |
| `<Freeze frame>` | Holds children at a fixed frame. |
| `interpolate(x, input[], output[], { easing, extrapolateLeft, extrapolateRight })` | Multi-segment mapping. Extrapolation: `"extend"` (default), `"clamp"`, `"identity"`. |
| `Easing.linear / quad / cubic / sin / exp / in(e) / out(e) / inOut(e) / bezier(x1,y1,x2,y2)` | Easing functions. |
| `spring({ frame, fps, config: { damping, stiffness, mass }, from, to, durationInFrames })` | Physical spring. `durationInFrames` stretches it to a fixed length. |
| `staticFile("path")` | URL for a file in `public/`. |

## Kit (`src/kit/ui.tsx`, `src/kit/theme.ts`)

| API | Use |
|---|---|
| `sp(frame, fps, delay, damping=16, stiffness=100, dur?)` | Entrance spring 0→1 starting at `delay`. |
| `ramp(frame, a, b)` | Linear clamped 0→1. For fades and stroke draws. |
| `glide(frame, a, b)` | Smooth in-out 0→1. For morphs and moves; feels slower and calmer than a spring. |
| `lerp`, `lerpRect`, `Rect` | Interpolate numbers and rectangles (shared-element morphs). |
| `<Headline kicker title enter exit top>` | Scene heading. |
| `<Caption enter strong bottom>` | Bottom caption. Defaults to secondary gray; `strong` uses `C.ink` for the main takeaway. Check contrast in the chosen theme. `bottom` defaults to 52, or 190 in narrated films to clear player subtitles. |
| `<Card style>` | White rounded card. Positioned absolutely; pass `left/top/width/height`. |
| `<Chip icon glow muted style>` | Monospace pill for tools, files, and commands. Supply its content as children. |
| `<Words text frame fps delay gap>` | Word-by-word rise. |
| `<Arrow x1 y1 x2 y2 draw color>` | Curved arrow. Put it inside a full-frame `<svg>`. |
| `<Cursor x y press opacity to t>` | Mouse pointer for click demos. With `to`, glides from (x, y) onto the element marked `data-target={to}` as `t` goes 0→1 (ChatWindow buttons are targets named by their label). |
| `<CountUp to t prefix suffix decimals>` | Counting number. |
| `<Bars data t width unit>` | Horizontal bar chart that grows in. |
| `C`, `FONT`, `MONO`, `TYPE`, `SHADOW`, `RADIUS` | Shared tokens from `theme.ts`. `C` holds `bg`, `card`, `ink`, `dim`, `line`, `accent`, `red`, `amber`, `green`, `blue`. Start brand changes here, then inspect all affected components; some surface colors are component-specific. |

## Icons (`src/kit/icons.tsx`)

| API | Use |
|---|---|
| `<Icon name size color stroke>` | Line icon. `ICONS` lists the names: check, cross, alert, info, clock, tool, file, folder, search, chart, bolt, user, chat, lock, link, play, sparkle, code, terminal, laptop, download, shield, cloud, globe, package. Add more to `PATHS`. |
| `<Status kind size>` | Colored status dot: `good`, `warn`, `bad`, `neutral`. |

Pass an `<Icon>` to `Chip`'s `icon` prop. Do not use emoji.

## Screens (`src/kit/screens.tsx`)

| API | Use |
|---|---|
| `<ChatWindow r channel messages enter focus sidebar scale look workspace lift>` | Recreated chat. `look="slack"` is the default; use `"neutral"` for an unbranded external demo unless the brief calls for actual app branding. `enter[i]` animates message i; `focus` dims other messages. `lift={{ index, to, t }}` moves message `index` into a card at `to` as `t` goes 0→1. Start at `scale >= 1` and inspect effective text size. |
| `<LiftedMessage r m t scale look>` | One chat message as its own card. Draw it at the `lift.to` rect in the next (handoff) scene to carry the message on. |
| ChatWindow `follow`, `dim` | `follow` pins the thread to the bottom as new messages push older ones out. `dim` (0..1) fades/blurs the window without dimming its lifted card. |
| `<BrowserWindow r url scale>` | Browser frame with an address bar; supply the content as children. |
| `<Terminal r lines typed title fontSize>` | Terminal. `typedChars(frame, fps, start, cps=28)` supplies the number of command characters to reveal. |
| `<Screenshot src imgW imgH r zoom focus highlight highlightOn redact frame>` | Local image, with source pixel dimensions `imgW`/`imgH`. `zoom` moves toward `focus`; `highlightOn` fades a highlight. `redact` draws solid overlays; `frame={false}` removes the wrapper frame. |

Chat messages can have `reactions` (`{ icon, count }` or a string) and `buttons` with a `label`,
optional `style`, `press`, and `target`. The cursor target defaults to the button label. Use distinct
targets for repeated labels. `result` with `resolve` (0..1) replaces the buttons with a result message.
These are visual depictions, not real tool actions; show only interactions supported by the brief.

`Screenshot` focus, highlight, and redaction rectangles use source-image pixels. Inspect their
coverage through every transform. An overlay does not sanitize the original file in `public/`.

## Flows and results (`src/kit/flow.tsx`)

| API | Use |
|---|---|
| `column(n, area, gap=24)` | `n` equal rects stacked in `area`. Lays out the sources of a fan-in. |
| `<FanIn from to draw color>` | Arrows from the right edge of each `from` rect into the left side of `to`; `draw[i]` (0..1) draws arrow i. Draw the cards yourself and keep the sources visible. |
| `<TicketCard r id title status tone fields footer kind>` | Generic issue-tracker card (no logos): key, title, status pill, label/value fields, link footer. |
| `<StatusChip tone icon enter>` | Small pill for results and states: "Retest #4354 passed", "3 signals". `tone` is `good`, `warn`, `bad` or `neutral`. |
`r` is a `Rect` (`{x, y, w, h}`) in the containing scene's coordinates. Nested screen content uses
its containing element's coordinates. See `src/examples/Gallery.tsx` (composition `Gallery`) for examples.

## Timeline (`src/kit/timeline.tsx`)

```ts
export const shots: Shot[] = [
  { id: "title", component: Title, len: 150 },                 // first shot: cut in
  { id: "problem", component: Problem, len: 240 },             // default enter: "dip"
  { id: "solution", component: Solution, len: 260, enter: "handoff" },
];
export const compositions = filmCompositions("Video", shots);  // "Video" + "Video-title", ...
```

Narration: give a shot `say: "…"` (spoken from `sayAt` frames into the shot, default 10) and optionally
pick the voice per film with `filmCompositions("Video", shots, { voice: "am_michael", speed: 1 })`.

- **`dip`** (default): the previous scene fades into the background color over `DIP` frames, then the new scene fades in.
- **`handoff`**: the new shot starts `HAND` frames before the previous one ends and draws on top. The previous scene
  fades out over `OUT` frames. Use it when the same object continues the story; use a dip for unrelated subjects or chapter breaks (see [animation patterns](animation-patterns.md)).
- **`cut`**: no transition.
- `useExit()` gives 0→1 during the outgoing handoff, for custom exit motion.
- `useHandingOff()` is true from the first overlapping frame. Hide shared elements with it so they don't appear twice.
- `shotStart(shots, id)` returns the shot's content start in the full film. It returns 0 if the ID is absent; verify the ID rather than treating that fallback as a successful lookup.
- `len` is the shot's own length. Cuts and dips add no time; each incoming `handoff` subtracts `HAND` (30) frames from the sum. A shot preceding a dip must be at least `DIP` (22) frames long; use an incoming `cut` after shorter shots. Use `place(shots).length` for the exact duration.

`place()` and `filmCompositions()` validate shots before rendering. A film needs at least one shot.
IDs must be unique, start with a letter or digit, and contain only letters, digits, `_` or `-`.
`len` must be a positive safe integer; `sayAt` must be a nonnegative integer smaller than `len`
(including the default offset of 10 for spoken shots). `say` must be a string. Unknown entry
transitions are rejected. Both shots on either side of a handoff must be at least `HAND` (30)
frames long. The first shot still enters with a cut regardless of its requested transition.

Keep scene backgrounds transparent when using the shared film canvas; `Film` paints `C.bg` once.
Opaque scene-sized backgrounds can conceal the outgoing scene before its handoff finishes.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Live preview in the browser: composition picker, scrubber, space to play, arrows to step. |
| `npm run still -- --list` | List compositions with lengths, and for films where each shot starts. |
| `npm run still -- <Comp> 0 45 2.5s end [--sheet] [--out dir]` | PNG stills, in a new `out/stills/<time>/` folder per run; `--sheet` adds a labeled contact sheet. |
| `npm run still -- Video --shots --sheet` | Samples 40 frames before each shot ends (or its start for shorter shots). Verify that the chosen frame is settled; capture another explicitly if needed. A sheet is written only when more than one frame is captured. |
| `npm run still -- Video --cuts --sheet` | Samples −24, −8, +8, +24 frames relative to each incoming shot's content start. Add frames to inspect the entire overlap. |
| `npm run frames -- old.mp4 --every 2 --sheet` / `--at 3,7.5` | Frames from a reference video into `out/frames/<time>/` (uses Chrome, no ffmpeg). Compare an earlier cut with yours. |
| `npm run render -- <Comp> [out.mp4] [--from F] [--to F] [--workers N] [--mbps 12] [--overwrite]` | H.264 MP4 (bitrate in Mbit/s). Defaults to `out/<Comp>.mp4`. Refuses an existing destination unless `--overwrite` is explicit. Adds narration and a same-basename `.srt` when shots have `say` (full renders only). |
| `npm run render -- Video --mute` / `npm run render -- Video --voice am_michael --speed 1.1` | Omit narration or override its voice/pace. Confirm any departure from approved audio. |
| `npm run voice -- <Comp>` | Speaks `say` lines, reports `ok` / `thin` / `FIX` and unknown words, and writes `out/<Comp>-voice.wav`. Exits 1 on fit errors but can still write that WAV; check the result, not just the file. Without an ID, selects the first film with narration. |
| `npm run voice -- --say "text" [--voice v]` | Speaks one sentence to `out/say.wav` and prints its phonemes. For checking pronunciations. |
| `npm run voice -- --voices` | Lists the English voices. |
| `npm run doctor [-- --require-audio]` | Probe local prerequisites and H.264/AAC encoders. AAC is required only with `--require-audio`. |
| `npm run typecheck` | TypeScript check. |
| `npm test` / `npm run test:browser` | Unit and browser regression suites; browser tests require local browser/loopback access. |
| `npm run test:visual` | Compare bundled example snapshots without changing baselines; see `tests/visual/README.md`. |

`--from` is inclusive and `--to` exclusive. Partial MP4 renders omit narration. Numeric frame bounds
must be nonnegative integers; workers must be positive integers (capped at eight). Bitrate and speed
must be finite positive numbers. Flags such as `--overwrite`, `--mute` and `--sheet` take no value.

A narrated full render also writes a same-basename `.srt`: each `say` line becomes cues of at most two
42-character lines, with inner cue boundaries estimated from phonemes (not word-aligned).
Both files refuse existing destinations unless `--overwrite` is given. The generated project README
("Narrated subtitles" and "Protecting MP4 exports") covers publication, failure and recovery details.

The launcher tries installed Chrome, Edge, then an already-installed Playwright Chromium. An explicit
`VIDEO_DECK_BROWSER` selects only that executable. Use the [setup guide](setup.md) for shell-specific
syntax. Encoding uses WebCodecs H.264/AAC; ffmpeg is not required.

## Narration and pronunciations

Pronunciations live in `pronounce.json` at the project root: `{ "word": "sound alike words" }` or
`{ "word": "Kokoro phonemes" }` (a value containing a stress mark `ˈ` is treated as phonemes). Possessives
("Heimdall's") follow automatically, and keys match any capitalization. Common tech names (Kubernetes,
kubectl, Jira, Grafana, Postgres, Redis, Kafka, nginx, JSON, YAML) have built-in entries; the project
file overrides them. Test important words with `npm run voice -- --say "text"`, then listen. Phoneme
output alone does not establish correct pronunciation. `thin` is advisory; `FIX` blocks export.

Model assets default to `~/.cache/video-deck/`; set `VIDEO_DECK_CACHE` to change that location.
`VIDEO_DECK_KOKORO_URL` and `VIDEO_DECK_MISAKI_URL` select authorized mirrors with the same relative
file layout. Synthesized clip caches live in the project's `.deck/voice/`. Named review outputs
`out/say.wav` and `out/<Comp>-voice.wav` are replaced on rerun and are not protected by MP4's
`--overwrite` policy; preserve versions you need before regenerating them.

### Asset integrity and cache recovery

Downloads are pinned to fixed upstream commits. SHA-256 checks cover the model, tokenizer, dictionaries
and all 28 supported voices on download and reuse, including downloads from mirrors.
Cache writes are atomic, and the runtime install is guarded by a per-version lock.

On a checksum error or a stale lock, confirm no job is using the named entry and get permission
before removing only that entry. Never wipe the shared cache, steal locks, or disable checksums.
The generated project README ("Narration cache recovery") has the details.

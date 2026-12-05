# Design system

The default theme uses a warm off-white canvas, white cards, near-black text, and one orange accent.
Change shared tokens in `src/kit/theme.ts` to apply an approved brand consistently. Avoid isolated
color/font overrides unless the scene has a specific reason for them.

These are starting points for a 1920×1080 film, not reasons to disregard the brief. Preserve
readability and hierarchy when adapting the layout.

## Layout

- Start with 140 px side margins and roughly 70 px top/bottom safe space for primary content.
- The kit places headlines near `top: 80`, body content roughly between y = 300 and y = 900,
  and captions at `bottom: 52`. Leave space between the body and caption; inspect the rendered result.
- Narrated films carry subtitles over the bottom of the frame. There, `Caption` moves to `bottom: 190`
  automatically; keep body content above roughly y = 830.
- Balance the visual weight. Enlarge or reposition undersized content, but keep whitespace when
  it helps the viewer understand one idea. Do not fill the canvas with extra claims or decoration.
- Prefer a simple row or column. Three to five items is a useful limit for a short explanatory shot;
  reduce the count if reading time or label length makes the frame crowded.

## Typography

| Token | px | Default use |
|---|---|---|
| `TYPE.hero` | 162 | Product name on a title card |
| `TYPE.title` | 82 | Scene headline |
| `TYPE.heading` | 48 | Card title or tagline |
| `TYPE.kicker` | 34 | Short context above a headline |
| `TYPE.body` | 32 | Body copy, captions, chart labels |
| `TYPE.small` | 24 | Labels and metadata; minimum intended reading size |

- Aim for headlines of six words or fewer and one-sentence captions. Preserve required wording;
  simplify the layout or seek approval for copy changes instead of silently rewriting facts.
- Check effective size after scaling. Small browser chrome or screenshot text is acceptable only
  when the viewer does not need to read it; zoom or recreate anything essential.
- Start with tight letter spacing on large type (about `-0.035em`) and normal spacing on body copy.
- Use `FONT` (Source Sans 3) for prose and `MONO` (Source Code Pro) for code, commands, and filenames.
- Avoid scaling readable text as an entrance effect. Prefer position/opacity changes; if text travels
  inside a transforming object, keep the final size readable and inspect the transition.

## Color and contrast

- Use `C.bg` for the canvas, `C.card` for surfaces, `C.ink` for important text, `C.dim` for secondary text,
  and `C.line` for borders and dividers. `C.blue` is a neutral extra (e.g. a chat author color), not a second accent.
- Use `C.accent` to establish one main focus at a time. It may appear on several parts of that same focus.
- Reserve `C.red`, `C.amber`, and `C.green` for bad, warning, and good states. Pair status colors with
  words or icons so color alone does not carry the meaning.
- Apply brand changes through the theme, then recheck contrast. Token names do not guarantee that
  every foreground/background combination is readable.

## Brand assets and fonts

Use approved assets with permission to include them in the deliverable. Put local logos in `public/`
and load them through `staticFile(...)`; prefer SVG where available. Do not fetch an arbitrary logo
or imply a brand association merely because the scene resembles a familiar app.

The `Mark` in `src/examples/scenes/Title.tsx` is a fictional placeholder, not the user's logo. For a
real project, replace it with an approved mark or use a text-only title. Keep it only when the user
explicitly accepts a placeholder and disclose that choice before delivery.

The template bundles Source Sans 3 and Source Code Pro under the SIL Open Font License. Preserve
the font license files. To use another font, obtain an appropriately licensed `.woff2`, put it in
`public/fonts/`, and update `fontFaces` plus `FONT`/`MONO` as needed. Test wrapping and layout again;
a font substitution can change every scene.

## Restraint

Keep one main idea and one moving focus per shot. Prefer fewer readable elements over a dense layout.
Use motion to explain origin, direction, change, or continuity. If an effect does not help the viewer
follow the story, leave it out.

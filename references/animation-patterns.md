# Animation patterns

Drive every animation from the frame number. Timing below assumes 30 fps (30 frames = one second).
These snippets illustrate patterns, not complete scene files: provide their imports, data, frame/fps
values, and layout constants. Inspect the bundled examples before adapting a pattern.

## Entrances

Stagger related elements in reading order. Start with 6–10 frames between siblings, then adjust
for the amount of text and the scene's focus. Keep the opening title visible at frame 0.

```tsx
// The opening shot's title is drawn static; animate it like this only in later shots.
const kicker = sp(frame, fps, 0, 20);                // sp(frame, fps, delay, damping): 20 = calmer, no overshoot
{items.map((it, i) => {
  const s = sp(frame, fps, 10 + i * 8);               // then items, 8 frames apart (default damping 16)
  return <Card style={{ opacity: s, transform: `translateY(${(1 - s) * 24}px)` }} />;
})}
```

- For a simple entrance, start with a 12–30 px rise. Reserve larger travel for movement that explains a relationship.
- Logos and marks can scale in from about 0.9. Prefer opacity/position changes for readable text.
- Use blur only while content is entering or leaving, not during its reading hold. Inspect the actual frames.

## Reading holds

Compute the scene length from when its last text lands:

```ts
const CAPTION_AT = 110;
export const LEN = CAPTION_AT + 20 + READ;   // READ = 120 frames ≈ 4 s
```

Export the length from the scene file and use it in `compositions.ts` so timing changes have one source.
The 20-frame landing allowance above is illustrative; inspect when the text actually settles. Add room
for the outgoing fade/handoff so it does not consume the reading hold. Narrated shots may need a longer
`len` than this visual budget; rerun the narration fit check after changing lengths.

## Shared-element handoff (morph between scenes)

Use a handoff when the same object continues from scene A into scene B. It should preserve a
recognizable relationship, not invent one between unrelated topics.

1. In scene A, export the element's final rectangle: `export const TARGET: Rect = {...}`.
2. In scene B (`enter: "handoff"`), draw the same element at `TARGET` on frame 0, then move it:
   `lerpRect(TARGET, DOCK, glide(frame, 0, 40))`.
3. In scene A, hide the original with `useHandingOff()`, so it is never drawn twice.
4. The rest of A fades over `OUT` (18 frames by default). Delay B's independent text until it no
   longer competes with A's readable headline or the moving object. A 40-frame morph is not mostly
   finished at frame 14; choose the delay from rendered frames, not a copied constant.

Start with `glide` for morphs. Its eased motion is usually easier to follow than a fast spring.
Both adjacent shots must be at least `HAND` (30) frames long. In the full composition, inspect the
frame before the overlap, its first/middle/last frames, and the settled incoming scene.

Useful ways to carry an object:
- **Lift out:** a chat message rises out of the window into a card (below), and the next scene uses the card.
- **Fan in:** many → one (alerts → one ticket). Keep the sources visible in a tidy column, draw arrows
  from each into the new card (see "Many to one"). Keep the sources visible long enough for viewers
  to follow the connection rather than hiding them in a pile of overlapping cards.
- **Shrink to chip:** a card shrinks into a pill that flies onto the row of a list or document where it belongs.
- **Grow to frame:** a small chip grows into the next scene's main panel, and its content fades in inside.
- **Dock:** the main card glides to a corner (smaller) and stays as context while the new content enters.

## Lift out of an app screen

```tsx
export const LIFT_TO: Rect = { x: 1080, y: 420, w: 640, h: 150 };
// Scene A: the message rises out of the chat (the window keeps an empty gap where it was).
<ChatWindow r={WIN} channel="alerts" messages={msgs} lift={{ index: 1, to: LIFT_TO, t: glide(f, 40, 80) }} />
// Scene B (enter: "handoff"): the same message, as a card, starting exactly at LIFT_TO.
<LiftedMessage r={lerpRect(LIFT_TO, DOCK, glide(f, 0, 40))} m={msgs[1]} />
```

`ChatWindow` measures the source message and hides its lifted copy during a handoff. Keep the message
content, `scale`, and `look` consistent across the two scenes, and inspect the overlap for duplicates or
position jumps. This built-in behavior does not hide custom objects you draw separately; use
`useHandingOff()` for those. Gallery shots `lift` and `lift-next` demonstrate the pattern.

## Many to one (flows and convergence)

Cards on the left, arrows that draw in, one result card on the right. `column` lays out the sources and
`FanIn` draws the arrows between them (`src/kit/flow.tsx`; Gallery shot `fan-in`):

```tsx
const SOURCES = column(3, { x: 140, y: 280, w: 620, h: 560 }, 28);
const ISSUE: Rect = { x: 1080, y: 400, w: 700, h: 320 };
{SOURCES.map((r, i) => <LiftedMessage key={i} r={r} m={alerts[i]} />)}
<FanIn from={SOURCES} to={ISSUE} draw={SOURCES.map((_, i) => ramp(f, 30 + i * 10, 52 + i * 10))} />
<TicketCard r={ISSUE} id="OPS-1042" title="…" status="Investigating" tone="warn" />  // fade in at ~f 68
```

Time the result's entrance around the last arrow's arrival. Keep source cards evenly spaced and
visible through the convergence. Use a count badge such as "3 signals" only when it matches the
shown data. For the next handoff, carry the result card and let the source cards fade with the outgoing scene.

## Fly-in from somewhere else

To show items being picked from a source (a list, a library, a document), animate each item's
rectangle from its source position to its destination with a staggered `glide`, then fade the source.
Draw the moving copies above both layouts.

## Data

- `Bars` with `t = ramp(frame, a, a + 50)`: bars grow in sequence, and values count up.
- `CountUp` for one big number. Pair it with a caption that says what the number means.
- Always say where the numbers come from, or caption them as illustrative.

## Highlight

Use the one accent color (`C.accent`) to point at a single thing per scene: a glow on a `Chip`
(`glow={1 - ramp(frame, a, a + 30)}` for a flash that settles), an underline, or a pupil or dot in a mark.

## Cursor and click

Aim the `Cursor` at a named target instead of guessing coordinates: `<Cursor x={1500} y={980} to="Approve"
t={glide(f, 60, 94)} press={...} />` glides from (x, y) onto the element marked `data-target="Approve"`.
ChatWindow buttons carry their label as the target (or `target` if two buttons share a label); add
`data-target` to anything else you want to click. Press with `press = ramp(f, t, t+4) - ramp(f, t+6, t+10)`,
then show the result. After the click, move the cursor off any text it covers.

## Busy chat channel

`<ChatWindow follow … />` pins the thread to the bottom: each entering message grows in and pushes the older
ones up and out, like a busy channel. Stagger `enter` about 9 frames apart for a flood. To pick one
message out, raise `dim` to 1 while you `lift` it: the window fades and blurs behind the lifted card
(Gallery shot `flood`).

## App screens

- **Chat thread.** `ChatWindow` with `enter={msgs.map((_, i) => sp(f, fps, 12 + i * 14, 18))}` so messages
  arrive one by one. Then set `focus` to the message that matters; the rest dim.
- **Terminal.** `typed={typedChars(f, fps, start)}` types about 28 characters per second from frame `start`.
  Commands type character by character; output lines appear whole once reached.
- **Screenshot zoom.** Show the whole screen first, then `zoom = glide(f, a, a + 40)` into `focus`, then
  fade in `highlight` with `highlightOn`. Apply solid `redact` boxes from the first visible frame and
  inspect their coverage throughout the zoom. An overlay setting alone does not prove the source is hidden.
- Use authorized source wording. Anonymize identities when required, without changing the meaning of
  the interaction. Do not imply a real person performed a fictional action.

## Blink or pulse a mark

If subtle motion suits the approved mark, use a short squash on one element: `scaleY = 1 - 0.9 * (ramp(f, t, t+4) - ramp(f, t+5, t+9))`.
Use it sparingly, away from important reading moments. Leave the mark still if the effect adds no meaning.

## Things to avoid

- CSS transitions/animations, timers, wall-clock state, or unseeded randomness: out-of-order frame capture makes them unreliable.
- Duplicate copies of a shared object during a handoff.
- Competing readable headlines across a transition.
- Multiple moving focal points or decorative accents that distract from the current message.

# Critique checklist

Inspect the images from the current render, not just the code or filenames. Use this checklist
while building scenes and again on the assembled film. Record failures and unverified checks;
a contact sheet is a review aid, not proof that every frame is correct.

## Still frames

- [ ] The frame has one main message and a clear place to look first.
- [ ] Required text is readable at the intended playback size. At 1080p, aim for at least 24 px
      after transforms/zoom. Check long titles, line wraps, card boundaries, and screenshot text.
- [ ] Important wording has enough contrast. Use `C.ink` or `<Caption strong>` when the caption
      carries the takeaway; do not assume the default gray is suitable for every background.
- [ ] Arrows, cursors, cards, and overlays do not obscure text the viewer must read.
- [ ] The layout is balanced, with consistent alignment and gaps. Follow the design guide's
      margins and body area as defaults; preserve intentional whitespace rather than adding filler.
- [ ] One accent focus leads the eye. Status colors retain their meaning and do not compete with it.
- [ ] Names, numbers, units, labels, and claims match the approved storyboard and source material.
      Illustrative metrics are labeled on screen, not only mentioned in the delivery message.
- [ ] Visible app controls and outcomes match the real product. Recreated screens do not imply
      capabilities, approvals, or data access that the product does not have.

## Scenes over time

Capture frame 0, each important text/animation landing, and the final frame. Add samples where
content may clip, collide, or become sensitive. Use short clips to judge motion.

- [ ] Entrances follow reading order; 6–10 frames between siblings is a starting point, not a requirement.
- [ ] Dense text has about four readable seconds after it settles; short headlines have about two
      to three. These holds finish before the outgoing transition obscures the content.
- [ ] The opening title is already readable at frame 0. Other elements enter deliberately rather
      than popping in unexpectedly.
- [ ] The settled composition works as a paused frame. Movement does not make essential text
      too small, blurred, or brief to read.

## Transitions

Run `npm run still -- Video --cuts --sheet`, then use `npm run still -- --list` to choose additional
frames. The default samples are relative to each incoming shot's content start, not every transition
boundary. Review the full film composition: isolated shot stills omit the outgoing scene.

- [ ] Each handoff carries a recognizable object from its outgoing position to its incoming role.
      Dips mark chapter breaks or unrelated subjects; cuts are intentional.
- [ ] The shared object appears once throughout the overlap. Custom outgoing copies use
      `useHandingOff()`; confirm the result visually rather than assuming the hook guarantees it.
- [ ] Incoming text does not compete with a still-readable outgoing headline. Adjust entrance
      delays if both can be read at once.
- [ ] The carried object does not jump, change size abruptly, or switch text unexpectedly.
- [ ] Timing suits the content. The default handoff lasts 30 frames (one second at 30 fps);
      use a clip to judge pacing, not a single image.

## Privacy-sensitive frames

- [ ] Secrets, internal hostnames, and identifying details outside the approved scope are absent.
- [ ] Redactions are solid and cover sensitive pixels from first appearance through every zoom,
      crop, movement, and transition. Sampled snapshots alone do not establish this.
- [ ] No duplicate or moving copy reveals the unredacted content.
- [ ] Any source assets included with the editable project are also safe to share. An overlay
      in the video does not sanitize the original screenshot.

## Whole film

- [ ] The approved beats, exact wording, branding, and call to action are present and in order.
- [ ] The total length meets the agreed target/tolerance. Use ±10% only if no tighter limit was
      specified, and disclose deviations. Confirm exported-file duration when tools permit.
- [ ] The frame-zero cover is readable. Do not assume every destination will use it as its thumbnail.

Preview images, narration fit, listening, and subtitles are checked on the final export with
[the delivery checklist](delivery-checklist.md). Passing this checklist requires actual inspection;
automated and visual-baseline tests are supporting evidence only.

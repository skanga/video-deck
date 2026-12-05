# Delivery checklist

Use this after rendering and before the final handoff. Record each check as passed, failed,
not applicable, or unverified. Do not mark a check passed because a file exists or a command exited 0.

## Before export

- [ ] Confirm the intended composition, approved cut, duration, and audio mode.
- [ ] Use a new MP4 filename unless replacement is authorized. Pass the bare `--overwrite` flag
      only for that intentional replacement; never add it automatically after an existing-file error.
- [ ] Resolve blocking type, scene, image-load, codec, and narration-fit errors. If the user accepts
      a different deliverable, such as silent video instead of narration, record that decision.

## Verify the final cut

- [ ] Check that the final MP4 is nonempty and can be opened/decoded. Where tools permit, verify
      its actual duration, resolution, frame rate, and audio track against the brief. Distinguish
      measured properties from values known only from the composition settings.
- [ ] Inspect the current frame-zero cover and shot overview. Review the full video for clipping,
      missing assets, unintended overlaps, duplicated handoff objects, and stray cursors.
- [ ] Compare the video with the approved storyboard: exact copy, facts, branding, and call to action.
      Confirm on-screen labels for illustrative data and disclose any remaining placeholders.
- [ ] For narration, resolve all `FIX` results. Review `thin` and unknown-word reports; record any
      checked exceptions. Listen to the full track for pronunciation, cutoffs, overlaps, and pacing,
      then check synchronization in the full video. Successful audio decoding is not a listening review.
- [ ] Repeat the [privacy checks](critique-checklist.md#privacy-sensitive-frames) on the final export,
      including source assets in any editable project you share.
- [ ] Confirm that the preview images belong to this cut. If `--shots` misses the settled content,
      capture suitable frames explicitly. For a one-shot film, provide the PNG that actually exists
      rather than claiming that the command created a contact sheet.
- [ ] For a narrated export, deliver its same-basename `.srt` alongside the MP4. Check that cue text
      matches the approved script and timings match this cut, including offsets and handoffs. Each
      cue has at most two lines; boundaries inside a spoken line are estimated, so check that cues
      change roughly with the speech. Review them in a subtitle-capable player;
      mark playback/synchronization unverified if that inspection is unavailable. Resolve sidecar write
      failures before delivery, and never attach old captions to a new, silent, or partial cut.
- [ ] Keep the editable project, approved storyboard, and requested narration assets available.
      Remove only known scratch/test artifacts when cleanup is requested.

If inspection tools are unavailable, deliver a draft labeled with the unverified checks and ask for
review. Do not describe it as fully verified. Resolve accuracy or privacy concerns before publication.

## Publication, only when authorized

- [ ] Confirm the destination and the specific action: uploading an attachment, editing a README,
      posting a comment, or another external change. Do not infer permission for all of them from one request.
- [ ] Follow [the GitHub upload guide](github-upload.md) when applicable. Preserve the local MP4.
- [ ] Distinguish upload attempted, upload confirmed, and remote playback verified. Report only the
      state supported by the tool result or inspection. If playback cannot be checked, say so.

## Final handoff

Keep the response short, but include these fields or their equivalents:

- **Video:** exact local MP4 path and matching SRT path for narrated output; include a remote URL only
  if one was actually obtained. A sidecar is not embedded or burned into the video; destinations may
  require a separate subtitle upload.
- **Format:** duration, resolution, frame rate, and silent/narrated status; voice if narrated.
  Label configured values as such when the exported file could not be inspected.
- **Preview:** current overview/settled image and frame-zero cover paths or links.
- **Editable source:** project directory and approved storyboard path; narration script/WAV when present.
- **Disclosures:** illustrative data, placeholders, assumptions, and departures from the brief, or "none."
- **Validation and limitations:** checks actually performed, warnings deliberately retained, and anything
  unverified. Do not equate tests, image inspection, playback, and listening.
- **Publication:** local only, confirmed upload, or verified remote playback at the stated destination.

Ask what the user wants changed. Do not imply that final delivery authorizes later deletion of source
files or replacement of previous exports.

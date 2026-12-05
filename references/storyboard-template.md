# Storyboard: <video title>

Replace every placeholder before requesting approval. Use exact copy for every headline, card,
chart label, caption, and call to action; do not approve a row that still says "3 card texts."
Keep unresolved facts in the questions below instead of inventing answers.

**Audience:** <who will watch>
**Goal:** <what they should understand or do>
**Target duration:** <seconds and agreed tolerance>
**Format:** <1920×1080, 30 fps unless another format is agreed>
**Audio:** <silent, or narrated with voice/speed>
**Brand:** <confirmed product name, colors, logo or text-only treatment>
**Evidence:** <sources for claims and numbers; identify illustrative data>
**Delivery:** <local files; any separately authorized publication destination>
**Review status:** <pending / approved / explicitly waived by user; record the actual decision>

## Shot plan

`Length` is the shot's `len`, including enough time for entrances, readable holds, speech, and its
outgoing transition. Convert frames to seconds at the agreed fps. Use IDs that start with a letter
or digit and contain only letters, digits, `_` or `-`.

| # | Scene ID | Exact on-screen copy | Layout and motion | Incoming transition | Length (frames / seconds) |
|---|---|---|---|---|---|
| 1 | title | <product name and confirmed tagline> | Product name readable at frame 0; supporting details enter later | cut | <frames / seconds> |
| 2 | problem | <headline, all card text, labels, caption> | <what enters and what the viewer follows> | dip | <frames / seconds> |
| 3 | solution | <exact copy and any illustrative-data label> | <where the carried object starts and how it changes> | handoff: <named object from the previous shot> | <frames / seconds> |
| … | <id> | <exact copy> | <one main visual idea> | <handoff with named object, dip, or intentional cut> | <frames / seconds> |
| n | end | <confirmed product name and call to action> | <readable closing composition> | <transition appropriate to the previous shot> | <frames / seconds> |

Use a handoff only when an object genuinely continues across shots. Use a dip for an unrelated
subject or chapter break. Each pair of shots joined by a handoff must be at least 30 frames long.

**Timing check:** <sum of shot lengths> − <handoff count × 30 frames> = <total frames / seconds>.
This shortcut applies to normal-length shots; verify the implemented total with `place(shots).length`
or `npm run still -- --list`. Confirm that reading holds finish before outgoing transitions begin.

## Narration, if requested

Write one continuous script first. Then label its sections with the shot IDs above and specify
any nondefault `sayAt`. Keep each shot's line to about two sentences (roughly 25 words) so its
subtitles stay short. Do not introduce facts or claims absent from the approved brief.

> **[title]** <spoken line>
> **[problem]** <next line, connected to the same story>
> **[solution]** <explanation that complements the screen>
> **[end]** <spoken close or deliberate silence>

Estimated speech timing is provisional until synthesis. If fitting the speech changes the message
or agreed duration, return for approval before treating the new cut as approved.

## Assumptions and open questions

- <Fact, wording, number, interaction, or brand detail to confirm; identify its source if available.>
- <Any illustrative data, fictional identities, or placeholders and how viewers will recognize them.>
- <Sensitive information to omit or redact; whether the editable project may be shared.>
- <Any deliberately silent beat, unusual transition, or departure from the brief.>

## Approval request

Show the proposed story, exact copy, narration, duration, and unresolved questions together.
Ask for approval or corrections. Record an explicit waiver if the user delegates this review;
do not mark an unanswered request as approval.

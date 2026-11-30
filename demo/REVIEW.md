# approved and promoted

all ten A/B choices are recorded. open [the chosen designs](review.html?chosen=1#workspace):
sectioned reading (B), core + advanced editing (B), and stacked workspace (A).
each opens at full width. dark and paper both work.

[the approved baseline](compare.html?approved=1) combines the decisions from
rounds 1-7 and links back to the chosen designs. [the alternatives](review.html)
and [the glyph comparison](compare.html) remain available.

these pages are local fixtures. forms save to the current page's memory only;
reload clears those edits. no import, retry, notification, or backend request
runs. the combined review was approved and the selected behaviors now ship in
the reusable packs. [refined components](refined.html) exercises those APIs,
including the new saved dice palette. the implementation and release review are
tracked in [PR #1](https://github.com/ak--47/ak-web-design/pull/1).
AK approved merging and shipping after the release review.

## rounds 11-15: instruments, depth, time (2026-11-30)

[the instrument studies](studio.html) hold rounds 11-15. they are prototypes in
`demo/studio*.js` and `demo/studio.css`. AK chose: **11 A** (arc knob),
**12 B** (channel strips), **13 B preferred, ship both** (ridges and columns,
both in the template), **14 A preferred, ship both** (playback and time as
depth), **15 B and D** (shaded meter by default, zones as an option). the
chosen designs are built as WONK 0.6.0: the arc knob and the
[channel strips](instruments.html#strip) in the instruments gallery, and the
[field pack](field.html). the study pages stay as the record of the
alternatives. status and open questions are in
[plan 016](../plans/completed/016-instruments-depth-time.md).

AK then reviewed the shipped pages: the knob and the strips stay as built. the
horizontal fader got a fill that gets stronger toward the high end, a zones
fill, and a grip that answers a press. the main gallery now has a
[field section](index.html#field) and the strips in its instruments section.

| round | A | B |
|---|---|---|
| 11 [knobs](studio.html#knobs) | arc ring, drag up or down, Shift for fine steps, pointer glides | lamp ring and knurled cap, drag around the cap, each step is a detent |
| 12 [faders](studio.html#faders) | one long console fader per row, bar meter under it | upright channel strips, lamp meter beside each |
| 13 [depth](studio.html#depth) | columns: one block per service and hour | ridges: one scope trace per service |
| 14 [time](studio.html#time) | playback: one day of services, the field moves | time as depth: 60 daily ridges, the strip lights one |

round 15, [meters](studio.html#meters), has four candidates for the strip's
lamp meter: A solid, B shaded, C peak, D zones. AK asked for shade options and
a pixel-exact indicator. the strip uses whole lamps on a 9px grid that
matches the fader's 9px step. AK chose B and D.

fixed in every round: answer first, grouped exact entry, the Flat / 3D switch,
orthographic height on one scale, the error-rate bands, the time strip, and
the same seeded fixture. the 3D field is a 2D canvas with no library.
`npm test -- studio` runs 26 checks; the full suite runs 341.

## review the chosen behavior together

the stacked workspace puts the list above its inline inspector. selection stays
when it still matches the filters; otherwise the first remaining record becomes
selected. empty results clear the old inspector.

the individual choices and combined preview are approved. the alternatives
remain for comparison; the shared components and skill defaults now use the
approved direction. the release workflow tests the merged revision before
deploying the public gallery to GitHub Pages.

## decisions already made

| decision | approved behavior |
|---|---|
| hierarchy | answer first, then evidence and controls |
| charts | sources together on the tested three-series chart, strongly preferred |
| record details | inline always, including count and chart drills |
| numeric controls | slider plus exact entry; 8px track, 24 x 32px rectangular grip, 44px input area |
| full numbers | comma grouping, including typed quantities; compact K/M values remain valid |
| density | compact rows with 8px vertical padding |
| opening motion | 6px slide over 250ms; closing stays immediate |
| changed results | 800ms accent: 80ms rise, 160ms hold, 560ms fade; actual values update immediately |
| glyph | unframed symbol shuffle; 200ms cadence, 120ms movement, keyboard/touch activation |
| variety | 561 unique symbols in a persistent shuffle bag; no repeat within a cycle or adjacent repeat across its boundary |
| reading | sectioned briefs: visible headlines with inline expandable explanations and expand/collapse all |
| editing | core fields visible; advanced settings folded inline, with explicit save/discard and hidden errors revealed on validation |
| workspace | stacked batch list above the inline inspector; keep compact rows and keyboard selection |

geometric pattern morphs remain a liked alternate. idle glyph behavior is still
experimental: the prototype stays still until interaction, while the shipped
helper also cycles slowly at rest. no decision generalized the three-series
chart preference to every chart or series count.

## checks are repeatable

```sh
npm test -- studies study-baseline
npm test
```

the new suites contain 19 checks. they cover matching reading content, exact
count drills, hidden validation errors, local save/discard, empty-state recovery,
keyboard selection, unique IDs, grouped entry, full-width inline evidence, two
complete glyph shuffle cycles, and approved motion timing. the polish checks
cover Escape and focus return, stationary focused fields, selection announcements,
and cancellation of hidden effects without losing drafts.
the chosen-design check pins B reading, B editing, and A workspace.

## release review

the complete local suite passes 254 checks. dependency audit reports no known
vulnerabilities. the review fixed numeric precision loss, comma-boundary
deletion, stale validity after native reset, external theme-switcher palette
repainting, reduced-motion glyph starts, inline focus and failed-replacement
safety, stale workbench details, and invalid motion-name handling. regression
checks cover each change; real browser input verified deletion and focus.

the Pages artifact includes only public assets, demos, templates, references,
and root documentation. development tooling and repository metadata are excluded.

selecting the current batch again keeps its open snapshot. moving to another
record announces the source, time, status, and record count. Escape closes the
current inline fold and returns to its summary; native select menus keep their
own Escape behavior.

browser checks also exercised dark/paper at 320, 390, 768, and 1,440px; full-width
comparison modes; reduced motion at startup and during an effect; and resource
loading. the glyph pool rendered without missing-character boxes in local
Chromium. other operating systems' font coverage is not established.

the repository's workflow runs on `main` pushes, not pull requests. local results
are recorded here; the Pages workflow run is the remote deployment gate.

## reusable APIs

WONK 0.4.0 promotes the console fader, grouped quantity adapter, inline drill,
compact rows, reading/advanced/workspace classes, long result accent, and
561-symbol shuffle. The starter template and refined gallery use these packs.

The shared motion pack now owns the 800ms accent and its matching safety budget.
The review pages use that shared implementation. Copy the new
`--ak-t-feedback` token with the pack. The new palette API saves a validated
seed with local/session/in-memory fallback; its chart slots come from existing
validated presets. Full color and storage details live in the pairs reference.

grouped numeric entry uses formatted text with explicit validation because native
number inputs cannot display commas. keep tests for character-by-character
typing, cursor position, malformed pasted grouping, invalid drafts, zero, and
explicit Apply. raw JSON and identifiers keep their original syntax.

the reference path `~/code/solutions-briefs` was absent. the session used DM4's
design notes and the voice guide; the reading round contains new fixture prose,
not customer material from that directory.
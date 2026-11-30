# 016 · Instruments, depth, and time (WONK 0.6.0)

Status: BUILT on branch `studio/instruments-depth-time`, stamped 0.6.0. Not
pushed, not merged. Waiting for AK's review of the shipped pages and the open
decisions at the end. Move this plan to `completed/` after the merge.

AK's goal (2026-11-30): take WONK further in knobs, faders, charts, and data
visualization. Keep the smooth, tactile feel of the scope. Add clean, useful
3D visuals (reference: the flat-to-raised columns of
`johnesco.github.io/usavote`) and ways to show time and change over time.

The studies live in `demo/studio.html` (`demo/studio*.js`, `demo/studio.css`).
`npm test -- studio` runs their checks.

## Decisions (AK, 2026-11-30)

| Round | Choice | Notes |
|---|---|---|
| 11 knobs | A, arc knob | Drag up or down, Shift for fine steps, double-click reset, gliding pointer, grouped exact entry. |
| 12 faders | B, upright channel strips | AK asked for shade options on the indicator and a "picture perfect" indicator. Round 15 answers this. |
| 13 depth | B, ridges, preferred | AK likes both forms for context. Ship both. The template must include both. |
| 14 time | A, playback, preferred | AK also likes B (time as depth). Ship both. |
| 15 meters | B shaded, and D zones | "B shaded feels right. I also like D, the amber to red is perfect." Shaded is the default; zones is `data-meter="zones"`. A and C stay in the study only. |
| findings | approved | "recommendations are fine". FOUND 6 is the exception: AK said rounds 08-10 look fine, so `demo/review.css` keeps `letter-spacing: 0`. |

"Indicator" was read as the lamp meter beside each strip. AK's round 15
answer confirmed that reading.

## Fixed geometry of the shipped strip (verified magnified at 1x)

- Body 204px. Grip 32 x 24px, `border-box`. Travel 180px = 20 steps of 9px.
- The track outline is an inset shadow, not a border. A border leaves 1px of
  track showing past the grip at min and max.
- Lamp meter: 20 lamps, 10 x 7px, 2px gap, 9px pitch, 13px margin top and
  bottom. Whole lamps only. Any value above zero lights one lamp.
- The grip's 2px centre line lands in the gap above a lamp.
- Grip lines use px stops, clipped to the padding box, over a solid
  `--ak-surface-2` base. The hairline token is translucent; without the base
  the track shows through, and without the clip the lines run under the border.
- The study strip in `demo/studio.css` keeps the earlier 206px / bordered
  geometry. The shipped strip is the reference.

## Promotion plan

| ACT | Work | Status |
|---|---|---|
| ACT 1 | Knob v2 in the base (`wonk.knob`): arc look, 76px, 160px drag for the full range, Shift = 1/10 speed, double-click resets to `data-default`, pointer glide (off under reduced motion), grouped display and grouped exact entry. Move `numberInput` to `wonk.numberInput`; `wonkControls.numberInput` stays as the same function. Fixes FOUND 2, 3, 4, 8. | DONE (`9043bf2`) |
| ACT 2 | Field pack: `assets/wonk-field.js` + `assets/wonk-field.css`. `wonkField.field` (modes `ridge` and `columns`, switchable live, Flat / 3D), `wonkField.time` (time strip with Play), `wonkField.legend`, optional Show table. `references/field.md`, `demo/field.html`, `demo/field-checks.js`, suite `field`. | DONE (`10cfbcb`), AK has not reviewed it |
| ACT 3 | Template: a field panel with Ridges / Columns, Flat / 3D, and the time strip. | DONE (`10cfbcb`), AK has not reviewed it |
| ACT 4 | Strip in `wonk-controls`: `.wonk-strip` wired by `wonkControls.strip` (the fader's wiring plus a meter), `data-meter="shade\|zones"`, `meter(fraction)` for a real reading. | DONE (release commit) |
| ACT 5 | Fader pixel fixes in `wonk-controls.css`: px grip lines over a solid base, the same grip in Firefox (FOUND 5), `background-clip: padding-box` on the track (FOUND 9). | DONE (`6f1813d` + release commit), Firefox not checked |
| ACT 6 | Base scope: size the canvas by `devicePixelRatio`, resize only when the size changes (FOUND 1). | DONE (`6f1813d`), checked at 2x: 1888 x 236 backing for 944 x 118 CSS px |
| ACT 7 | Release: `VERSION` 0.6.0 and every asset header, `wonk.version`, `--wonk-version`, CHANGELOG, SKILL.md rules, cheatsheet, README packs and suites, instruments.md. Full `npm test`. Dark and paper screenshots. | DONE on the branch (release commit). Not pushed or merged. |
| ACT 8 | Move the study pages to the shipped APIs, or mark them as a record, as rounds 08-10 did. Update `demo/REVIEW.md`. | DONE: marked as a record |

## Notes on the field pack (ACT 2), for review

- The root class is `.wonk-field-plot`. `.wonk-field` was already the base
  form field in `wonk.css`.
- Changes from the prototype: flat ridges pick by tile; `set()` no longer
  cuts a Flat / 3D glide short; frame deltas are clamped; unknown option keys
  throw; `colLabel` and `rowLabel` are required. The study files
  `demo/studio-3d.js` and `demo/studio-time.js` still have the old behaviour.
- The field is fitted to its full-height box, so on a wide canvas it fills
  about 40% of the width. Decide with AK whether to fit to the data instead.
- `npm run serve` lists six galleries and omits `refined`, `studio`, `field`.
- `.wonk-fold > .body` caps content at 65ch, so a table in it is clipped.

## Notes on knob v2 (ACT 1), for review

- The dial is 76px (was 56px) with a 96px minimum width. The `#exotic` grid
  in `demo/catalog.css` got wider columns to fit three knobs.
- A typed off-step value snaps on commit. The old native editor rejected it.
- Left as found: `data-value=""` reads as 0; a mouse press shows the focus
  ring; opening the editor widens a 96px knob by 8px; an invalid draft on
  blur pulls focus back until fixed or Escape.
- Found, not fixed: under reduced motion the base scope does not repaint on a
  theme change. `demo/index.html`, `instruments.html` and `workbench.html`
  never call `wonk.theme.init()`, so a saved theme is ignored there.

## ACT 1 brief (knob v2), as given

Keep the shipped contract: markup, `data-*`, throwing validation, idempotent
wiring, the handle, `input` / `change`, `pointercancel` never commits, keys,
`disabled`, editor semantics, aria, and class names. Port from
`demo/studio-knob.js` (`variant: "arc"`): the 76px arc look, 160px drag
accumulated per move, Shift = 1/10 speed, double-click reset to `data-default`
(else the initial value), a 55ms glide for pointer and arc only (number and
aria update first; none under reduced motion; `destroy()` cancels it), grouped
display, and a grouped exact editor. Move `numberInput` into `wonk.js` as
`wonk.numberInput` and alias it from `wonkControls`. Merge the duplicate knob
CSS rules and remove the dead `step * 10 || ...` fallback. Rewrite, do not
delete, the knob checks in `demo/controls-checks.js` and `demo/base-checks.js`.
Check every page with a knob after the size change: `demo/index.html`,
`instruments.html`, `workbench.html`, `refined.html`, `templates/app.html`.

## Open questions

- QUES 1: answered. Round 15 = B shaded (default) and D zones (option).
- QUES 4: Fit the field to the data so it fills a wide canvas, or keep the
  full-height fit (see the field pack notes).
- QUES 2: The data scope of round 11 (a scope that plots a real series with a
  threshold). Ship it in the field pack, or keep it as a study?
- QUES 3: Time as depth in the template: a third "Days" form, or only in the
  field gallery?

## Risks

- RISK 1: The band colours (quiet accent, accent, amber, error) are not
  validated for colour-blind contrast. In `ancient` the accent and the error
  colour are close.
- RISK 2: The Firefox grip cannot be checked here; the suite runs Chromium only.
- RISK 3: Knob v2 is 76px, the shipped knob is 56px. Apps that vendor WONK get
  a larger knob on upgrade. Say so in the CHANGELOG.

## Log

- 2026-11-30: rounds 11-14 built and chosen. Round 15 built. Commits:
  `f0077e7` studies, `6f1813d` round 15 + ACT 5 + ACT 6, `10cfbcb` field pack
  + template. `npm test`: 307 passed, 0 failed. Subagent delegation failed
  twice out of three tries (model not registered); ACT 1 was not started.
- 2026-11-30, later: AK chose round 15 (B and D). `9043bf2` knob v2 (by a
  subagent, re-tested here). Release commit: channel strip, track-end and
  grip-border pixel fixes for strip and fader, docs, CHANGELOG, 0.6.0 stamp,
  study pages marked as a record. `npm test`: 324 passed, 0 failed.

## Resume prompt for the next session

```text
/ak-web-design continue plan 016. Read plans/016-instruments-depth-time.md,
demo/REVIEW.md (rounds 11-15), and /memories/repo/design-preferences.md first.
Work on branch studio/instruments-depth-time. Do not push or merge.

1. Every ACT is built and stamped 0.6.0 on the branch. Review the shipped
   pages with me in the browser against the approved prototypes in
   demo/studio.html: demo/instruments.html (knob, channel strips),
   demo/field.html, and the template's #activity panel.
2. Read the two "Notes ... for review" sections. Ask me QUES 2, 3 and 4
   before you build them.
3. When I approve: run the full npm test, open a PR, and after the merge
   move this plan to plans/completed/ and update plans/README.md.
Keep the A/B habit: when a design choice is open, build both and let me pick.
```

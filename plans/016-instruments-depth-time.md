# 016 · Instruments, depth, and time (WONK 0.6.0)

Status: IN PROGRESS. Branch `studio/instruments-depth-time`. Not pushed.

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
| 15 meters | OPEN | A solid, B shaded, C peak, D zones. AK may keep more than one as options. |
| findings | approved | "recommendations are fine". FOUND 6 is the exception: AK said rounds 08-10 look fine, so `demo/review.css` keeps `letter-spacing: 0`. |

"Indicator" was read as the lamp meter beside each strip. Confirm with AK if
round 15 does not answer the request.

## Fixed geometry of the strip (verified at 1x and 2x, magnified)

- Body 206px. Track border 1px each end. Grip 32 x 24px, `border-box`.
  Travel 180px = 20 steps of 9px.
- Lamp meter: 20 lamps, 10 x 7px, 2px gap, 9px pitch, 14px margin top and
  bottom. Whole lamps only. Any value above zero lights one lamp.
- The grip's 2px centre line lands in the gap above a lamp.
- Grip lines use px stops over a solid `--ak-surface-2` base. The hairline
  token is translucent; without the base, the track shows through.
- Track fill needs `background-clip: padding-box`. Without it the gradient
  repeats under the translucent border.

## Promotion plan

| ACT | Work | Status |
|---|---|---|
| ACT 1 | Knob v2 in the base (`wonk.knob`): arc look, 76px, 160px drag for the full range, Shift = 1/10 speed, double-click resets to `data-default`, pointer glide (off under reduced motion), grouped display and grouped exact entry. Move `numberInput` to `wonk.numberInput`; `wonkControls.numberInput` stays as the same function. Fixes FOUND 2, 3, 4, 8. | TODO (brief below) |
| ACT 2 | Field pack: `assets/wonk-field.js` + `assets/wonk-field.css`. `wonkField.field` (modes `ridge` and `columns`, switchable live, Flat / 3D), `wonkField.time` (time strip with Play), `wonkField.legend`, optional Show table. `references/field.md`, `demo/field.html`, `demo/field-checks.js`, suite `field`. | DONE (`10cfbcb`), AK has not reviewed it |
| ACT 3 | Template: a field panel with Ridges / Columns, Flat / 3D, and the time strip. | DONE (`10cfbcb`), AK has not reviewed it |
| ACT 4 | Strip in `wonk-controls`: `.wonk-strip` wired by `wonkControls.fader`, lamp meter with the shade option(s) AK picks in round 15. | blocked on round 15 |
| ACT 5 | Fader pixel fixes in `wonk-controls.css`: px grip lines over a solid base, the same grip in Firefox (FOUND 5), `background-clip: padding-box` on the track (FOUND 9). | DONE (`6f1813d`), Firefox not checked |
| ACT 6 | Base scope: size the canvas by `devicePixelRatio`, resize only when the size changes (FOUND 1). | DONE (`6f1813d`), not checked on a 2x screenshot |
| ACT 7 | Release: `VERSION` 0.6.0 and every asset header, `wonk.version`, `--wonk-version`, CHANGELOG, SKILL.md rules, cheatsheet, README packs and suites, instruments.md. Full `npm test`. Dark and paper screenshots. | TODO |
| ACT 8 | Move the study pages to the shipped APIs, or mark them as a record, as rounds 08-10 did. Update `demo/REVIEW.md`. | TODO |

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

## ACT 1 brief (knob v2)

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

- QUES 1: Round 15 choice, one or several options.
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

## Resume prompt for the next session

```text
/ak-web-design continue plan 016. Read plans/016-instruments-depth-time.md,
demo/REVIEW.md (rounds 11-15), and /memories/repo/design-preferences.md first.
Work on branch studio/instruments-depth-time. Do not push or merge.

1. Ask me for the round 15 choice (strip meter shades) if the plan still
   lists it as OPEN. Then do ACT 4.
2. Do ACT 1 from the brief in the plan. Then review ACT 2-3 with me in the
   browser (demo/field.html and the template's #activity panel) against the
   approved prototypes in demo/studio.html. Read "Notes on the field pack"
   and raise the fit-to-data question.
3. Do ACT 7 (release 0.6.0) and ACT 8 last. Run the full npm test.
   Screenshot dark and paper. Report what you verified and what you did not.
4. Answer QUES 2 and QUES 3 with me before you build them.
Keep the A/B habit: when a design choice is open, build both and let me pick.
```

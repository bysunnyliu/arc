# Claims: every fact traces to its source

The video is projected at the final review and may be shared afterwards without the deck around it. Each frame has to hold up on its own.

## The claims table (Phase 1)

Write the table before the copy is approved, with one row per number or factual line. Recompute each value from its file; don't copy it from a doc or from memory.

The rows below show the format, with the values in the files on 2026-12-04. They are not approved copy.

| On screen | Value | Source | Checked |
|---|---|---|---|
| two pebbles, thigh and shin | 2 IMU pebbles (Seeed XIAO MG24 Sense), each sending its angle over Bluetooth | `CLAUDE.md` "What Arc is"; `RENDERS/controller (initial renders)/firmware/pebble_mg24/pebble_mg24.ino` | |
| what counts as a movement | the knee angle changes by more than 8° and stays changed for 2 s | `arc_firmware_simple/controller_simple/controller_simple.ino`: `MOVE_THRESHOLD_DEG`, `MOVE_HOLD_MS` | |
| warning | after 90 min without movement | same file: `REAL_YELLOW`. The app matches: `js/rules.js` `dueMin` | |
| the cushion inflates | after 120 min without movement | same file: `REAL_RED`. The app matches: `overdueMin` (stages C1 and C2) | |
| fill, hold, vent | 30 s fill (timed, no pressure sensor yet); held up to 20 min; 15 s vent | same file: `INFLATE_MS`, `REAL_MAX_HOLD`, `DEFLATE_MS` | |
| cushion size | about 160 × 170 mm | `CLAUDE.md` | |

Two cautions about these values:
- The firmware **boots in demo timing** (`demoTiming = true`): a 5 s warning, the cushion inflating at 10 s, and a 30 s hold. A live demo runs on those numbers; the video must state the real ones, or label the demo ones as demo.
- The app calls its numbers "starting values to test" (`js/rules.js`). If the copy states a time, the presenter should be ready to say so.

Also put each scene's source string in that scene's `source` field in the stage, so the stage file carries its own audit trail.

## Where the facts live

| Topic | Source of truth |
|---|---|
| What Arc is, its parts, its status | `CLAUDE.md` |
| How the controller behaves (thresholds, timings) | The firmware actually flashed: `arc_firmware_simple/controller_simple/controller_simple.ino` (2026-12-03). The team's branch sketch is in `arc_firmware_57ff41d/` |
| The pebble | `RENDERS/controller (initial renders)/firmware/pebble_mg24/` |
| How the app behaves (care stages, reminders, history) | The `web-app` branch: `js/rules.js`, `README.md` |
| How the cushion is built | `CLAUDE.md`, Views 07–08 |
| The problem (repositioning, pressure injuries, stiffness) | The papers in the PHYGITAL folder (`jrrdpatientrepositioning-1.pdf` and others), and the International Pressure Injury Guideline (internationalguideline.com) cited in `CLAUDE.md`. To see how the team framed the problem, read `deck/arc_phygital_pinup_preview.pdf`, then cite the deck's sources, not the deck |

## Rules that are not style

- **A prototype, not a proven treatment.**
  - Show what Arc does: it senses, notices stillness, inflates, vents and reports.
  - Don't claim outcomes it hasn't shown. Never write "prevents pressure injuries", "stops contractures", "clinically proven" or "saves nurses time".
  - The problem can be stated with a sourced number. The solution is described by what it does.
- **One number per fact.** Where sources disagree, stop and ask. Two disagreements are known now:
  - **The turn interval.** The firmware and the app both inflate at 120 min (warning at 90). The controller screen design (`screen_v2`) shows a 3 h gauge. Use 120 min unless the team says otherwise, and don't show `screen_v2`'s number.
  - **The knee angle.** The pressure-injury guideline asks for 5–10° of knee flexion. A full cushion bends the knee about 21–27° (see the design flag in `CLAUDE.md`). Don't put a target angle on screen until the team settles this.
- **Label sped-up time.** The real fill is 30 s and the vent 15 s, but the animations do it in a few seconds. Mark that scene with a small chip (for example "shown faster"), or make the copy say it. Ask the user which.
- **Renders are renders.**
  - Don't call a render a photo or "the working prototype".
  - The electronics in Views 2 and 4 are stand-ins. Don't caption them with real part names.
- **Current design only.** Show the garter, not the full sleeve. These are superseded:
  - the sleeve-era renders: `arc_09_in_situ_2560x1440.png`, and the team repo's `design/renders/*sleeve*`;
  - the knee-diagram drafts before draft 4.
- **No real patients.**
  - The in-situ body is a CC0 base mesh with the head out of frame.
  - The people in the app are demo personas.
  - Keep it that way. Don't use a stock photo of an identifiable person unless its licence is noted in the credits.
- **Credits** go at the end:
  - the team (ask how they want their names written);
  - Harvard MDE, PHYGITAL studio, Fall 2026;
  - the source of every outside number shown;
  - the music track and its licence, if music is used.

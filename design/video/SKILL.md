---
name: arc-video
description: Make a short video that explains Arc, the smart knee garter from the Harvard MDE PHYGITAL studio (two IMU pebbles, the controller, the air cushion, the app), from the team's own renders, render animations and app screens. It's composed in a seek(t) HTML stage in the Arc brand and rendered headlessly to a 1920×1080 mp4 for the final presentation. Use whenever someone asks for a video, explainer, clip, teaser, or a moving version of a render, diagram or app screen for Arc, or wants an existing cut re-rendered, re-cut or re-timed.
---

# Arc video

Build a video as **code, not a timeline**. It's an HTML stage in `video/stage/` where every visual is a pure function of `t`. It's rendered frame by frame from `window.seek(t)` and assembled with ffmpeg.

Footage is **what the team already made**: the approved renders, the render animations and the app. Everything lives in this folder, `PHYGITAL/video/`. Paths in this skill start from the PHYGITAL folder unless they start with `video/`.

This skill is adapted from Origin Unknown's `origin-video` skill (`STUDIO/ORIGIN UNKNOWN/mde-dataviz-studio/.claude/skills/origin-video/`), which was itself adapted from Kite's launch-video skill. What differs, and why:

| Origin Unknown | Arc | Why |
|---|---|---|
| An investigative piece for a partner NGO and for social | **Explains the product and its core functionality, for the final presentation** | One audience in one room: the studio jury |
| 16:9, 9:16 or 1:1 | **16:9 at 1920×1080** | It plays inside the deck on a projector. Make other formats only if asked |
| Footage is the live map and charts, filmed | **Footage is the approved renders, the render animations and the app** ([components.md](references/components.md)) | That's the product as the jury sees it in the deck. Don't invent a new visual when an approved one exists |
| Every number traces to the record | **Every product fact traces to the firmware, the app or CLAUDE.md. Every outside number traces to a named source** | A wrong number on screen is the first thing a juror asks about |
| A "presence is not cargo" caveat card | **Prototype honesty:** no clinical-outcome claims, sped-up time is labelled, and only the current design is shown ([claims.md](references/claims.md)) | Arc hasn't been tested on patients, and a jury pushes on overclaiming |
| Prototype tokens: Big Shoulders, Inter Tight, ink and gold | **Arc brand:** Feature Deck and General Sans Regular (brand kit 01's Bricolage and Figtree are out of date); Forest, Mint, Teal, Clinic blue, Sun and Linen; the eight brand graphics and the brand-v2 gradients | It has to match the deck it sits in |
| Ends on the caveat, then the credits | **Ends on the arc end card:** the logo and the script's last line | It closes a product story |
| Titles, chips and source tags on screen | **The script and nothing else on screen.** No eyebrows, labels, chips, counters or credits | The user's decision, 2026-12-04 |

There's no voice by default: on-screen text carries the story, and the presenter can talk over it. Add a voice only if the user asks for one.

## Phase 1: required inputs (hard gate)

Don't prepare footage, author a stage or render until all five inputs are settled. Ask and stop if any is missing. The user makes the decisions. Propose options and push back where something is weak, but don't decide for them.

1. **What it says, and how it plays.**
   - **Already known:** it's for the final presentation, in 16:9, and it explains the product and its core functionality.
   - **Still to settle:** does it play silently while someone presents, or does it stand on its own? If it stands alone, the copy has to carry the whole story.
   - **Also to settle:** where it sits in the deck: the opening, after the problem slide, or the close.
2. **Length.** The range is 30–60 s.
   - Budget about 2.4 words a second of on-screen copy.
   - A text scene needs at least 3 s to be read, and a render needs at least 2.5 s to be seen.
   - A 45 s cut holds about 8–10 scenes.
3. **The story beats,** in order, each with its footage from [components.md](references/components.md). Here's a starting spine to put to the user, not to assume:
   1. **The problem:** a person in bed who can't change position alone. One sourced line.
   2. **Arc, the whole system:** the family shot.
   3. **The pebbles sense the knee:** the pebble and the garter.
   4. **The controller notices the stillness and decides:** the controller and its screen.
   5. **The cushion lifts the knee, then vents:** the cushion loop, the knee diagram or the in-situ loop.
   6. **The care team sees it:** the app.
   7. **End card.**
4. **The claims table** ([claims.md](references/claims.md)). Every number and factual line needs a row with its source. Nothing enters the stage without a row.
5. **Line-level approval of the on-screen copy,** scene by scene. Get approval for the exact text that will render, not a summary of it. Confirm again after any change.

Ask about scope instead of deciding it. Examples: which renders and which app screens to use, whether to show sped-up time and how to label it, and whether to add music.

## Phase 2: build

0. **First run only: set up the toolchain.** It isn't built yet, and setting it up is building, so ask before doing it.
   - **Copy the scripts.** Copy the general scripts from Origin Unknown's `video/render/` into `video/render/`: `render.mjs`, `assemble.mjs`, `capture.mjs`, `walk.mjs`, `cursor.mjs`, `vtime.mjs` and `package.json`.
   - **Adapt `capture.mjs`:**
     - Set the base URL to the Arc web app (`http://127.0.0.1:5173/`).
     - Replace or drop its `CLEAN` selector list; it hides Origin Unknown's site chrome.
     - Drop the SwiftShader flags, since there's no WebGL map.
   - **Keep frames out of Dropbox.** A 60 s cut is 1,800 full-HD frames, several GB. Give `render.mjs` an absolute frames folder outside Dropbox (an `ARC_VIDEO_TMP` variable, as the renders do with `ARC_TMP`). Keep only the mp4, the timing sheet and the stills in `video/out/`.
   - **Write a new stage starter.** Write `video/stage/index.html` in Arc tokens ([stage.md](references/stage.md)). Don't copy Origin Unknown's stages: their scenes are about gold flights.
   - **Fonts:** Feature Deck (commercial; load the installed full Regular with `local()`, never the trial files) and General Sans Regular. See [stage.md](references/stage.md). Nothing loads from the web at render time.
   - **Install.** Run `cd video/render && npm install`. playwright-core uses the installed Chrome, and ffmpeg-static covers a missing system ffmpeg.
1. **Pick the footage** from [components.md](references/components.md), one shot per beat. If a shot doesn't exist, say so and propose a fix: reuse another shot, crop one, or make a new render. A new render goes through the renders' own draft-to-final process in `RENDERS/renders/`, not through this skill.
2. **Prepare the footage** in `video/stage/assets/shots/<id>/`: frames plus a `manifest.js` the stage reads.
   - **Stills** (the 2560×1440 finals) are used directly. The stage moves the camera over them.
   - **Render loops** (mp4): extract them to JPEG frames with `ffmpeg -i <in.mp4> -q:v 2 f_%04d.jpg`. A `<video>` element isn't frame-exact in headless Chrome.
   - **Pages with their own clock** are filmed as **sweeps** with `capture.mjs`, calling the page's own seek function. That way their timing can change without re-rendering anything. Two pages work like this:
     - the app on a phone: `RENDERS/renders/05_app/build/phone_26s.html`, `frame(t)`;
     - the knee diagram: `RENDERS/renders/11_knee_cushion_anim/knee_anim.html?static`, `renderAt(t)`.
   - **The live app:** serve the `web-app` branch (`python serve.py`, port 5173) and film a walk with `walk.mjs`. Freeze the browser clock at 2026-12-01 13:06 ET, as `05_app/build/screen_export.py` does, so the times shown match the mockups.
3. **Author the stage.** Copy `video/stage/index.html` to `video/stage/<slug>.html` and follow [stage.md](references/stage.md).
4. **Stills first.** Run `node render.mjs --stage <slug>.html --stills`. Check the stills against the gates, then show them to the user before any full render. Treat them like the renders' drafts: the user approves the stills, then you run the full render.

## Phase 3: render

```bash
cd video/render
node render.mjs --stage <slug>.html --jpg              # 16:9 frames, ~1–3 min per 30 s
node assemble.mjs --frames frames-<slug>-16x9 [--music bed.mp3]
```

- `render.mjs --from A --to B` re-renders a range of seconds.
- Run long renders in the background.
- **Sound:** silent is the default deliverable.
  - A music bed is optional. `--music` normalises it to −16 LUFS and fades it.
  - CC0 candidates are in Origin Unknown's `video/music/` (John Bartmann).
  - Never generate a voice unless the user asks for one.

## Phase 4: review gates

Run [references/review.md](references/review.md) before showing anyone a cut. Two gates can't be skipped:
- every on-screen fact matches its claims-table source;
- nothing claims more than the prototype does.

## Deliverables

- **In `video/out/`:**
  - `<slug>-16x9.mp4`: silent, H.264;
  - `<slug>-16x9-timing.txt`;
  - the stills, in `stills-<slug>-16x9/`;
  - the music version, if a bed was used.
- **After the user approves,** also copy the mp4 into `RENDERS/renders/FINAL RENDERS/` as `arc_video_<slug>_1920x1080.mp4`.

## Ship: archive the cut

When the user approves the cut, copy into `video/cuts/YYYY-MM-DD--<slug>/`:
- the stage HTML;
- the shot list it used;
- `slides/`, holding the stills as PNG and HTML;
- `timing.txt`;
- a `NOTES.md` with the approved copy, the claims table, the length, each shot's source file and date, and the exact commands.

Add a line about the cut to `CLAUDE.md`.

The mp4 and the frames are rebuilt from these files. PHYGITAL isn't a git repo. Push to the team repo (bysunnyliu/arc) only if asked, and then on a new branch, never `main`.

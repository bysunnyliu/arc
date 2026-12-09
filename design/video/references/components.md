# Components: what we can show, and where it is

Paths start from the PHYGITAL folder. Show the **current design**:
- **The garter:** two sage-knit bands, one above and one below the knee. The pebbles sit in knit pouches on the outer side of each band, and a connector strap runs down the back of the knee.
- **What's superseded:** anything that shows the old full knee sleeve.

Check a file's date and its entry in `CLAUDE.md` before using it. A view marked "waiting for review" isn't approved yet. Ask before putting it in a cut.

## Approved stills: `RENDERS/renders/FINAL RENDERS/` (2560×1440 PNG)

| Beat | File | What it shows |
|---|---|---|
| The whole system | `arc_08_family_2560x1440.png` | The controller, the two pebbles and the cushion joined by its tube, floating, on a light green background with shallow focus |
| Hero | `arc_01_hero_float_2560x1440.png` | The controller tilted on one corner with the pebbles on an arc around it. Moody green, amber pebble windows |
| Controller | `arc_03_controller_solo_2560x1440.png`, `arc_03_controller_pebbles_2560x1440.png` | The controller standing on bright mint, alone and then with the pebbles |
| Inside the controller | `arc_02_exploded_view_2560x1440.png` (also `_labelled`) | The controller exploded, on white. **The electronics are stand-ins** |
| Pebble | `arc_04_pebble_open_2560x1440.png` (the chosen version), `arc_04_pebble_exploded_2560x1440.png` (also `_labelled`) | The pebble opened in half: base, battery, board and lid. **The board and battery are stand-ins** |
| Cushion | `arc_07_cushion_2560x1440.png` | The knit "cloud" cushion and its tube, floating on vivid mint |
| Inside the cushion | `arc_08_cushion_inside_2560x1440.png` (also `_labelled`) | The knit cover, the A-frame TPU bladder (three chambers) and the vent |
| In use, at rest | `arc_09_in_situ_garter_flat_2560x1440.png` | Hospital bed, leg flat, garter on, cushion deflated under the knee |
| In use, turning | `arc_09_in_situ_garter_2560x1440.png` | The same scene with the cushion inflated and the knee bent |
| Superseded | `arc_09_in_situ_2560x1440.png` | The old sleeve version. Don't use it |

Use the plain versions. The labelled ones add text that isn't in the script.

## Animations (1920×1080, 30 fps, seamless loops)

| Beat | File | Length | Status and notes |
|---|---|---|---|
| The controller opens | `RENDERS/renders/10_controller_anim/final/arc_10_controller_explode_loop_1920x1080.mp4`, also in `FINAL RENDERS` | 8 s | Done. On white |
| The cushion inflates and vents | `RENDERS/renders/11_cushion_anim/final/arc_11_cushion_inflate_loop_1920x1080.mp4` | 8 s | Final rendered, **waiting for the user's review**, not in `FINAL RENDERS`. On white, with one bounce as it reaches full |
| How it works (2D diagram) | `RENDERS/renders/11_knee_cushion_anim/final/arc_11_knee_cushion_loop_1920x1080.mp4`, source `knee_anim.html` | 10 s | Draft 5, **waiting for review**. The pebbles detect stillness, air flows from the controller into the cushion, the knee lifts, then the cushion vents. No text. Re-time it by filming `knee_anim.html?static` with `renderAt(t)` as a sweep |
| In use, realistic | `RENDERS/renders/12_insitu_anim/final/arc_12_insitu_inflate_loop_1920x1080.mp4` | 12 s | **Still rendering:** `final/` doesn't exist yet. Use it only once it exists and is approved |

In all of these, the cushion inflates far faster than the real 30 s fill (see [claims.md](claims.md)).

## The app: `RENDERS/renders/05_app/`

| Want | Source |
|---|---|
| The care loop on a phone | `arc_app_care_loop_26s.mp4` (or `_15s`). It runs splash → home (overdue) → reminder sheet → guided session → history → nurse ward → clinician. For a different timing, film `build/phone_26s.html` with `frame(t)` as a sweep |
| One screen in a phone | `mockups/arc_app_0N_<name>.png`: 8 transparent PNGs, 1350×2736. The screens are intro, home, reminder, session, history, sleeve, ward and clinician |
| A bare screen, no phone | `screens/`. Only `03_reminder` is exported so far; `build/screen_export.py` makes the rest |
| A live walk with a cursor | The `web-app` branch of bysunnyliu/arc. Run `python serve.py` and open `http://127.0.0.1:5173`. Navigation uses hash routes. The demo people are Ana, Min (nurse ward) and Dr. Lee (clinician). Sleeve → "Run simulated Arduino" gives live pod readings. Freeze the clock, as `screen_export.py` does |

## The controller's screen

`RENDERS/renders_plan/screen_v2.html` / `.png` shows:
- a gauge toward the next turn;
- a 6-hour movement bar chart;
- a knee-angle diagram;
- turns-today dots;
- a countdown.

It's a **design**, not the screen the firmware draws today. Say so if it appears. Its 3 h gauge doesn't match the 120-minute trigger in the firmware and the app ([claims.md](claims.md)).

## Brand graphics: `BRAND/brand-kit/`

| Asset | File | Use in the video |
|---|---|---|
| Loop ribbon | `assets/arc_asset_01_loop-ribbon.svg` | Draws itself across a transition or under a title |
| Rising loops | `assets/arc_asset_02_rising-loops.svg` | Range of movement regained |
| Motion study | `assets/arc_asset_03_motion-study.svg` | The problem beat: a knee and its range of motion |
| Joint trace | `assets/arc_asset_04_joint-trace.svg` | Data, a timeline of the day, the system |
| Flex band | `assets/arc_asset_05_flex-band.svg` | A corner frame or a cover graphic |
| Supergraphic | `assets/arc_asset_06_supergraphic.svg` | A full-bleed section break, the end card |
| Pattern | `assets/arc_asset_07_pattern.svg` | A background |
| Range arc | `assets/arc_asset_08_range-arc.svg` | Showing an angle. It's the one place the kit uses Sun |
| Logo and icon | `logo.svg` (the wordmark, at the PHYGITAL root), `icon/arc_icon_*.svg`, `icon/arc_appicon_*.svg` | The title and the end card |
| Backgrounds | `BRAND/brand-v2/arc_bg_hero_{light,mint,dark}_nologo_4k.png` | Behind text cards |
| How the kit should look | `arc_brand_kit_01.png`, `arc_sample_slides_01.png`, `slides/arc_slide_0N.png` | Reference only |

Inline the SVG assets in the stage and animate them there, for example by driving `stroke-dashoffset` from `t`. Don't redraw or trace them.

## Drawn in the stage

Some things are better drawn directly in brand SVG when no footage shows them: a count, a timeline of a day, a simple angle gauge. Use claims-table values only.

## Missing: footage of the real prototype

The folder has no video of the working hardware. A few seconds of the real cushion inflating on the bench, or the pebbles on someone's leg, would be the most convincing shot in the cut. Without it, the video is renders only.

Ask the team for phone footage: shot horizontally, 1080p or better, on a plain background, with nobody's face in frame unless they agree. If footage arrives, add a row here with its file, date and what it shows.

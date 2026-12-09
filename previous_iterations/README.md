# Previous iterations

Earlier versions of arc, kept for the record. None of these match the tested build; the final work is in the folders at the top of the repo.

The READMEs inside each folder are kept as they were written, so their commands and paths (for example `cd design/3d/pebble`) refer to the repo layout of that time. The commits of every original branch are part of `main`'s history. When those branches are retired, each one is also kept as a tag, `archive/<branch-name>`.

## Controller enclosure

| Folder | Version | From |
|---|---|---|
| `enclosure_v1_2.8in/` | First enclosure, for the 2.8" CrowPanel Advance (PRINT / OPTIONAL PRINT / REFERENCE layers) | `main`, Nov 2026 |
| `enclosure_v2/` | Soomin's v2: 2 mm walls, balanced plates, box-only test plate; generator, Rhino file, renders | `enclosure-v2`, Nov 20 |
| `enclosure_v3/` | Cristóbal's v3 review copy based on v2 (smaller, v4 look); generator, print files, renders | `cristobal-design-photo-video`, Dec 9 |
| `enclosure_v3.1/` | v3.1 for the CrowPanel ESP32 3.5": breadboard build, rear tray and front panel on one plate, plus the light-ring fit test. Its small-parts plate is still used by v3.3. | `enclosure-v3.1`, `enclosure-v3.1-breadboard`, `appendix-revision` |
| `enclosure_v3.1_handle/` | v3.1 with Sunny's rigid drop-in carry handle | `enclosure-v3.1-handle`, Nov 25 |
| `enclosure_v3.1_mx_switches/` | v3.1 with MX-switch buttons, keycaps flush with the panel | `enclosure-v3.1-mx-switches`, Dec 2 |
| `enclosure_v3.2_two_board/` | v3.2 two-board layout | `appendix-revision` |
| `cushion_sketch/` | Quick Rhino sketch of the inflatable silicone cushion | `main` |

## Pebbles

| Folder | Version | From |
|---|---|---|
| `pebble_v1/` | First IMU pebble case: generator, Rhino and Blender files | Nov 18 |
| `pebble_v2_rounder/` | v2: rounder shape, fitted to the Seeed XIAO MG24 Sense | `pebble-rounder`, Nov 20 |
| `pebble_one_plate/` | Soomin's whole pebble set on one print plate. Sunny's `pebble_plate_all.3mf` in `cad/pebble/print/` does the same job. | `pebble-one-plate`, Nov 24 |

## Firmware and software

| Folder | What it is | From |
|---|---|---|
| `firmware/` | Earlier sketches: `airhold1116` (first wired sleeve, UNO, MPU-6050 pods), `controller_crowpanel35` and its `_uno`, `_uno_dark`, `_uno_imu`, `_uno_pump20` and `_uno_webui` variants, and the separate `pebble_thigh` / `pebble_shin` sketches that `pebble_mg24` replaced. `README_crowpanel-pebbles.md` is that branch's original README. | `crowpanel-pebbles` |
| `web_app_early/` | The early copy of the web app that lived next to the firmware | `crowpanel-pebbles` |

## Diagrams, renders and studio files

| Folder | What it is | From |
|---|---|---|
| `diagrams_v4_2.8in/` | v4 wiring (5 V 6 A adapter, timed inflation), the "start now" test sheet, and the 1:1 blueprint, all for the 2.8" layout | `main` |
| `renders_v4/` | v4 controller hero renders, fit cutaway and exploded view, pebble v1/v2 renders (leg, sleeve, cushion) | `main` |
| `phygital_studio_v4/` | Phygital Studio project (v4) with the cable list, wiring notes, earlier versions and the layout script | `main` |
| `design_notes_v4.md` | The design folder's README from that time, describing the v4 renders, diagrams and Phygital project | `main` |

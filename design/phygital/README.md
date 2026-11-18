# arc — Phygital Studio project

The controller pod as a [Phygital Studio](https://github.com/cristobalayalar/phygital-studio) project. It has every part with its size and position in the enclosure, every planned wire, and notes and decisions per part.

| File | What it is |
|---|---|
| `arc-controller.phygital.json` | **Current project (v4, final cart):** 20 parts, 39 wires. Wall power (5 V 6 A adapter), CrowPanel ESP32 3.5", XIAO MG24 Sense pebbles, IRF520 modules, MT3608 for the 12 V valve, WS2812B ring, timed inflation (no pressure sensor yet). |
| `arc-controller-cables.csv` | The same wires as a cable list (Phygital's cable-plan CSV format) |
| `WIRING.md` | The wiring in text: pins, power, switching, what is owned / still to buy |
| `archive/` | Earlier versions. v1: CrowPanel Advance 2.8". v2: 3.5" with an internal LiPo. v3: wall power. |
| `source/build_project.mjs`, `source/layout.json` | Script that generates the project from the Blender fit layout and checks it with Phygital's own engine |

## Open it
1. Run Phygital Studio (`npm ci` then `npm run dev` in the phygital-studio repo) and open http://127.0.0.1:5179.
2. Open a workspace, then **Layouts & snapshots → Import**, and choose `arc-controller.phygital.json`.

When you check it, expect these warnings:
- the pebbles and the wall adapter sit **outside** the enclosure on purpose (worn on the leg / at the outlet);
- the LED ring overlaps the power switch: a false positive, because the switch sits in the ring's hole;
- each custom part shows "compatibility unreviewed", Phygital's standard reminder for custom parts.

## Rebuild it
`node source/build_project.mjs <path-to-phygital-studio> source/layout.json <out-dir>`

Part positions are provisional. The layout was made for the 2.8" board, and the 3.5" board needs enclosure v2.

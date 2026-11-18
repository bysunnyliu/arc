# arc — design files

Renders, Rhino files, the Phygital Studio project, brand assets and wiring diagrams for the arc controller pod.

## renders/
| File | What it shows |
|---|---|
| `arc_controller_v4_front34_hq.png` | Controller pod, v4 exterior. Three-quarter view from the right, high-quality render. |
| `arc_controller_v4_front34L_hq.png` | Same, three-quarter view from the left (USB-C side) |
| `arc_controller_fit_cutaway_labelled.png` | Inside the pod, rear shell removed, every part labelled |
| `arc_controller_fit_exploded_labelled.png` | Exploded view: front panel → front shell → boards → rear shell |

The renders and the fit study were made for the **2.8" CrowPanel Advance**. The build now uses the **CrowPanel ESP32 3.5"**, so the screen window and inside layout will change in the next enclosure version. The hero renders also predate the Luer air port and the printed screen border.

## diagrams/
| File | What it is |
|---|---|
| `arc_controller_wiring_v4.pdf` (+ `_p1` / `_p2` PNG and SVG) | **Current wiring (v4):** page 1 is the full diagram, page 2 the build sheet (solder jobs, plug-in connections, pins, air path, checks). Wall-powered by a 5 V 6 A adapter, timed inflation, no pressure sensor yet. |
| `arc_controller_start_now.pdf` (+ PNG, SVG) | What to build and test before the parts arrive: J7 pin test, pebbles → screen over Bluetooth, valve blow test, measurements |
| `arc_controller_blueprint.pdf` (+ PNG, SVG) | Dimensioned layout of every part inside the enclosure, drawn at 1:1. Made for the **2.8" layout**, so it's out of date for the 3.5" board. |

The firmware these diagrams match is on the [`crowpanel-pebbles`](https://github.com/bysunnyliu/arc/tree/crowpanel-pebbles/firmware) branch (`firmware/pebble_mg24` and `firmware/controller_crowpanel35`). The web app is on [`web-app`](https://github.com/bysunnyliu/arc/tree/web-app).

## 3d/
| File | What it is |
|---|---|
| `arc_controller_enclosure.3dm` | Rhino: controller enclosure in mm, with PRINT / OPTIONAL PRINT / REFERENCE layers (2.8" layout). See `3d/README.md`. |
| `QuickSketch_Inflatable-Silicone.3dm` | Rhino: quick sketch of the inflatable silicone cushion |

## phygital/
| File | What it is |
|---|---|
| `arc-controller.phygital.json` | Phygital Studio project, current (v4): every part, position and wire. Import it in Phygital Studio. See `phygital/README.md`. |
| `arc-controller-cables.csv`, `WIRING.md` | Cable list and the wiring in text |
| `archive/`, `source/` | Earlier versions (v1–v3), and the script and layout that generate the project |

## brand/
| Path | What it is |
|---|---|
| `arc_logo.svg` | Logo |
| `arc_brand_kit_01.png` | Brand kit overview sheet |
| `icon/` | Icon and app icon in three colourways (forest on white, forest on linen, mint on forest) |
| `assets/` | Graphic assets: loop ribbon, rising loops, motion study, joint trace, flex band, supergraphic, pattern, range arc |
| `slides/`, `arc_sample_slides_01.png` | Sample slides |

Controller colours used in the renders: shell off-white `#EDEAE3`, panel `#F6F5F2`, inflate button arc green `#2FA58A`, power button / rubber cool grey `#B2B8BE`, strap `#3466D6`, ink `#163F33`.

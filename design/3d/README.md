# arc — Rhino files

| File | What it is |
|---|---|
| `arc_controller_enclosure.3dm` | Controller pod enclosure, in mm, organised in layers (below) |
| `QuickSketch_Inflatable-Silicone.3dm` | Quick sketch of the inflatable silicone cushion (53 objects, one layer) |
| `controller_v3_1/` | **Enclosure v3.1 for the 3.5" CrowPanel: printable, ready to slice.** Rhino file, print plates, generator, renders. See its README. |
| `arc_pebble_imu.3dm` | The wearable IMU pebble, in mm: one design, printed twice. Generated, don't edit by hand (see below). |
| `arc_pebble_imu.blend` | Blender scene of the two pebbles, used for `../renders/arc_pebble_v1_*`. Generated. |
| `pebble/` | The generator scripts and the printable STL / 3MF parts |

## arc_controller_enclosure.3dm
Its position matches the Blender fit model: X = width (+X = right side), Y = depth (−Y = front/screen), Z = up, with the table at Z = 0. The body sits 3.5 mm up on its feet.

| Layer | Contents |
|---|---|
| PRINT | Front shell (35.5 mm deep), rear shell (9.5 mm deep), front panel insert (6 mm) |
| OPTIONAL PRINT | Power and inflate buttons (cap + stem), light-pipe ring, strap mounts, strap release tabs, back clip, feet |
| REFERENCE - do not print | Screen glass + gasket, Luer port, USB-C receptacle, strap |
| REFERENCE - internal (hidden) | CrowPanel CAD, every internal part, tubing, plug keep-outs. Use these to design mounts. |

- **Meshes, not NURBS.** Every printable part is closed and watertight. To edit them as solids in Rhino, use QuadRemesh → ToSubD → ToNURBS, or remodel from the blueprint in `../diagrams`.
- **Made for the 2.8" CrowPanel Advance.** The build now uses the CrowPanel ESP32 3.5" (board 101.5 × 59.5 mm), which does not fit this version. Enclosure v2 is still to come.
- **Not designed yet:**
  - screw bosses, snap-fits or a lip at the parting line;
  - retention for the front panel;
  - internal mounts for the boards, pump and valve.
- **Fit tolerances:** the front panel has a 0.4 mm gap per side.

## IMU pebbles (`pebble/`)
A small wearable case for one IMU board, two per set. It clips onto a strap. A rounded, slightly asymmetric triangle (52 × 58 mm, 16 mm tall): the off-centre apex shows which way the IMU is facing. It has a flat back, a white shell and a translucent cap on the top surface at the apex that glows when the status LED is on. No light comes out of the side wall.

| File | What it is |
|---|---|
| `pebble.py` | Parametric generator. Every dimension is in the parameters block at the top. Writes the parts below and `../arc_pebble_imu.3dm`. |
| `pebble_base` `.stl` / `.3mf` | Base: IMU pocket frame (placeholder board 25 × 20 × 3 mm), 5 mm cable slot in the bottom edge (closed by the lid), two bosses with blind holes in the back for strap clips, 0.9 mm lip at the seam |
| `pebble_lid` `.stl` / `.3mf` | Lid: domed top, groove for the lip (0.2 mm clearance, press fit, no screws), window for the cap |
| `pebble_cap` `.stl` / `.3mf` | Translucent cap: sits flush in the window, with a glue flange under the roof and a 5.3 mm LED pocket underneath |
| `pebble_scene.py` | Blender scene + renders in the same style as the controller renders. Writes `../arc_pebble_imu.blend` and `../../renders/arc_pebble_v1_*_hq.png`. Views: `front34`, `top`, `open`, `leg`, `hand`. `--bg forest` (or mint, teal, blue, linen) swaps the white studio backdrop for a brand colour. |
| `pebble_leg.py` | Mannequin leg for the `leg` view: seated, knee bent ~100°, adult girths (thigh ~150 mm across). Also the two strap bands and the pebble mounting positions (outer thigh, outer shin). |
| `pebble_hand.py` | Mannequin hand for the `hand` view: right hand, palm down, ~195 mm wrist crease to fingertip. A scale reference, not a likeness. |

```
cd design/3d/pebble
uv run pebble.py          # geometry: STL, 3MF, .3dm
uv run pebble_scene.py    # .blend + renders (Blender 5.0 as the bpy module, Metal GPU)
```

- The parts are in assembled position: mm, flat back on Z = 0, apex toward +Y, seam at Z = 8. They are watertight in both STL and 3MF.
- **One design, print it twice.** Both pebbles (thigh and shin) are identical. The Rhino file holds one set; each part on PRINT is named `(print x2)`, and `PRINT_QTY` in `pebble.py` sets that.
- Rhino layers: **ASSEMBLED** (the closed pebble), **PRINT** (each part flat on Z = 0: base back-down, lid seam-down, cap flange-down), **REFERENCE - do not print** (placeholder IMU board).
- **Print:** white PLA/PETG for the base and lid, translucent/natural PETG or resin for the cap. The lid's curved roof prints seam-down, and its inside needs light supports or a tuned bridge.
- **Placeholder dimensions** until the real IMU board, LED and strap clips are measured: board size and position, boss positions, cable slot size.

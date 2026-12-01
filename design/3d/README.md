# arc — Rhino files

| File | What it is |
|---|---|
| `arc_controller_enclosure.3dm` | Controller pod enclosure, in mm, organised in layers (below) |
| `QuickSketch_Inflatable-Silicone.3dm` | Quick sketch of the inflatable silicone cushion (53 objects, one layer) |
| `arc_pebble_imu.3dm` | The wearable IMU pebble, in mm: one design, printed twice. Generated, don't edit by hand (see below). |
| `arc_pebble_imu.blend` | Blender scene of the two pebbles, used for `../renders/arc_pebble_v2_*`. Generated. |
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
A small wearable case for one **Seeed XIAO MG24 Sense** (Bluetooth + on-board IMU, the board `firmware/pebble_mg24` on the `crowpanel-pebbles` branch runs on) and a small LiPo, two per set. It clips onto a strap. A soft, slightly asymmetric triangle, halfway to a circle (about 51 × 56 mm, 16 mm tall): the sides bow out, every edge is rounded, and the off-centre apex still shows which way the IMU is facing. `ROUNDNESS` in `pebble.py` sets how round it is (0 = the old v1 triangle, 1 = a circle). It has a flat back, a white shell and a translucent cap on the top surface at the apex that glows when the status LED is on. No light comes out of the side wall.

| File | What it is |
|---|---|
| `pebble.py` | Parametric generator. Every dimension is in the parameters block at the top. Writes the parts below, the print plates in `print/` and `../arc_pebble_imu.3dm`. |
| `pebble_base` `.stl` / `.3mf` | Base: snug pocket for the XIAO (21 × 17.8 mm, 0.15 mm clearance, on a 1 mm ledge so the battery wires on its back pads have room), USB-C port in the bottom edge for charging and flashing, locating fence for a 402025 LiPo, two bosses with blind holes in the back for strap clips, 0.9 mm lip at the seam |
| `pebble_lid` `.stl` / `.3mf` | Lid: domed top, groove for the lip (0.2 mm clearance, press fit, no screws), window for the cap |
| `pebble_cap` `.stl` / `.3mf` | Translucent cap: sits flush in the window, with a glue flange under the roof and a pocket underneath for a 3 mm LED |
| `pebble_lid_solid` `.stl` / `.3mf` | The same lid with the triangle window closed: a smooth top, so no cap and no light showing, with the arc wordmark (`brand/arc_logo.svg`) debossed 0.6 mm in the bottom-right corner (18 mm wide, on the flat top, so it prints cleanly seam-down). Print it in place of the lid + cap. |
| `print/` | **Ready to slice.** `pebble_plate_white.3mf`: 2 bases + 2 lids (112 × 121 mm). `pebble_plate_cap.3mf`: 2 caps. `pebble_plate_solid.3mf`: 2 bases + 2 logo lids with no window (112 × 121 mm), one white print, no caps. `pebble_plate_all.3mf`: the whole set on one plate, 2 bases + 2 lids + 2 caps (112 × 152 mm), each a separate object so the slicer can put the caps on translucent filament. Each part is also there on its own (`*_print.stl` / `.3mf`). Everything is already in print orientation, on z = 0, in mm. |
| `pebble_scene.py` | Blender scene + renders in the same style as the controller renders. Writes `../arc_pebble_imu.blend` and `../../renders/arc_pebble_v2_*_hq.png`. Views: `front34`, `top`, `open`, `leg`, `hand`, `sleeve_side`, `sleeve_front34`, `sleeve_detail`, `sleeve_cushion`, `cushion` (the bladder and tube alone). `--bg forest` (or mint, teal, blue, linen) swaps the white studio backdrop for a brand colour. |
| `pebble_sleeve.py` | Knit knee sleeve for the `sleeve_side`, `sleeve_front34` and `sleeve_detail` views: ghost mannequin (no leg), on the same bent knee as `pebble_leg.py`, with ribbed cuffs, a kneecap ring, bunching behind the knee and a silicone saddle under each pebble. The knit itself is a shader in `pebble_scene.py`. |
| `pebble_cushion.py` | The white inflatable knee bladder for the `sleeve_cushion` and `cushion` views, attached under the knee sleeve: a short wedge, triangular from the side (160 × 170 mm footprint), its top shaped to the underside of the sleeve so the knee sits in it. Each triangular side balloons out about 9 mm between its welded seams, like an inflated panel, in soft matte TPU. Clear air tube. Render geometry only, not a print file. |
| `pebble_leg.py` | Mannequin leg for the `leg` view: seated, knee bent ~100°, adult girths (thigh ~150 mm across). Also the two strap bands and the pebble mounting positions (outer thigh, outer shin). |
| `pebble_hand.py` | Mannequin hand for the `hand` view: right hand, palm down, ~195 mm wrist crease to fingertip. A scale reference, not a likeness. |

```
cd design/3d/pebble
uv run pebble.py          # geometry: STL, 3MF, .3dm
uv run pebble_scene.py    # .blend + renders (Blender 5.0 as the bpy module, Metal GPU)
```

- The parts are in assembled position: mm, flat back on Z = 0, apex toward +Y, seam at Z = 8. They are watertight in both STL and 3MF.
- **One design, print it twice.** Both pebbles (thigh and shin) are identical. The Rhino file holds one set; each part on PRINT is named `(print x2)`, and `PRINT_QTY` in `pebble.py` sets that.
- Rhino layers: **ASSEMBLED** (the closed pebble), **PRINT** (each part flat on Z = 0: base back-down, lid seam-down, cap flange-down), **REFERENCE - do not print** (XIAO MG24 Sense and battery). They're also written as `ref_xiao_mg24.stl` and `ref_battery.stl` for the renders.
- **Print:** white PLA/PETG for the base and lid, translucent/natural PETG or resin for the cap. Drag the two plates from `print/` into the slicer.
  - **Base** prints back-down and needs no supports. The 2 mm round on the back edge is a small overhang right at the bed. The USB-C port is open up to the seam, so there's nothing to bridge.
  - **Lid** prints seam-down. Its domed roof is about 1,700 mm² of overhang on the inside, so turn on supports, **build plate only** (tree supports come out easiest). The outside needs none.
  - **Caps** print flange-down, with no supports.
  - Checked: every body is closed and on z = 0, the plates fit a 220 × 220 bed, and base, lid, cap, XIAO and battery don't overlap when assembled. Not sliced here (no slicer on this machine).
- **Inside:** the XIAO lies flat at the bottom edge, USB-C facing out through the wall (receptacle face 0.6 mm behind the outside, so any USB-C cable reaches it). The battery wires leave the pocket through a notch at its far end. The LiPo (402025: 4 × 20 × 25 mm, about 150 mAh) lies above it, under the light cap. The XIAO charges it over USB-C.
- **Assembly:** don't solder the pin headers that come with the XIAO (they won't fit). Solder the LiPo to the BAT pads on the back of the XIAO, then lower the board straight down into its pocket, USB-C toward the port. A dab of glue or a square of foam tape keeps it from rattling, which matters for an IMU. Then lay the battery in its fence and press the lid on.
- **Status light:** the XIAO's own LED sits by the USB-C port, far from the cap. For the cap to glow, glue a 3 mm LED (with a resistor) into the pocket under the cap and wire it to a spare pin. The firmware then needs to blink that pin as well as `LED_BUILTIN`; that change isn't made yet.
- **Bluetooth:** the XIAO's antenna is at the end facing the battery. Check the signal reaches the controller with the lid on before printing a full set.
- **Checked** (`pebble/verify_fit.py`, reads only the exported files): nothing overlaps when assembled; the XIAO drops straight into its pocket, the battery into its fence, and the lid presses straight down over both; 0.26 mm play around the PCB; USB-C receptacle 0.35 mm clear of the port edge and 0.58 mm behind the outside; 0.55 mm from the XIAO's top to the lid; 0.41 mm from the battery to the wall; 0.2 mm lip clearance; 0.15 mm around the cap; the print files hold the same parts. The lid with no window passes the same checks: it presses straight down, 0.55 mm above the XIAO, 0.2 mm lip clearance, and it's the normal lid with only the window filled in.
- **MEASURE** before a final print: the XIAO's thickness and how far its USB-C sticks out past the board (`USB_OVERHANG`, 1.2 mm assumed; anything from about 0.6 to 1.8 mm still lines up with the port), your battery's size (`BATTERY`), and the strap clips (boss positions).

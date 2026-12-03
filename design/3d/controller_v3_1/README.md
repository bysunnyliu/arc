# Controller enclosure v3.1: review copy

> **Breadboard build (branch `enclosure-v3.1-breadboard`).** The 4 × 6 cm logic perfboard is replaced by a 170-point mini breadboard (47 × 35 × 8.5 mm), and the rear tray is 8 mm deeper (box 58 mm deep instead of 50) so its jumper wires have about 20 mm of room. The seam didn't move: the front shell, front panel, buttons, strap mounts and feet are the same files as before. **Only the rear tray is new.** Everything on the back wall (pump, valve, modules, breadboard) sits 8 mm further back. `EXTRA_DEPTH` in the generator sets this.

> **MX switch buttons (branch `enclosure-v3.1-mx-switches`).** Both buttons are now standard plate-mount MX keyboard switches (Cherry MX / Gateron / Kailh footprint) with jumper wires soldered to their pins, going straight to the breadboard.
> - **Flush caps:** each switch clips into the floor of a cup sunk 14.4 mm behind the panel face, so the keycap top sits **flush with the panel face** and presses 4 mm in. The floor is 1.5 mm thick (the MX plate thickness) with a 14.1 mm square cutout, so the switch's side clips snap.
> - **Cups:** each cup drops into a Ø36 hole in the panel from the front, its edge flush with the panel face, and its Ø41 flange is glued to the panel back (2.4 mm lap). The **power cup is translucent**: the LED ring is glued under its floor, round the switch body, and the cup's 3 mm front edge glows round the cap. The inflate cup is white.
> - **Caps:** the same Ø29 round caps, now keycaps: a cross socket (arms 4.15 × 1.35 mm, a snug press fit on the 4.0 × 1.2 mm stem) and a Ø24 skirt that clears the switch housing. They run in the cup's Ø29.6 bore (0.3 mm round).
> - **Gone:** the button perfboard, its 4 posts and M2 screws, the tact switches, the cap washers, the inflate collar and the old light ring.
>
> **Assembly:** solder the wires, push each switch into its cup floor from the front (clips snap), glue the LED ring under the power cup floor, push both cups into the panel from the front and glue their flanges, then press the caps on. **Reprint:** `plate_3_front_panel_with_buttons.3mf` (panel, both caps, both cups; set the power cup to translucent). If a cap is loose or too tight on the stem, change `KEY_CROSS` in the generator (printers vary by ±0.1 mm). `plate_2_3_tray_and_panel.3mf` still holds the old panel; don't use it for this build.

v3.1 is the controller enclosure for the **CrowPanel ESP32 3.5"** build. It's based on Soomin's v2 generator (branch `enclosure-v2`, `design/3d/controller/`). v3 was an intermediate review copy; v3.1 fixes the margins around the screen and buttons and adds the v4 back clip.

See `renders/arc_controller_v3_vs_v3_1.png` for the before and after.

## What changed from v3
| | v3 | v3.1 |
|---|---|---|
| Outside (W × H × D) | 122 × 124 × 50 mm | **136 × 120.5 × 58 mm** (breadboard build: rear tray 8 mm deeper) (v4 concept: 135 × 105 × 45) |
| Panel margin, top | 24 mm | **13 mm** |
| Panel margin, bottom | 10.5 mm | **18 mm** (a little heavier, like a picture frame) |
| Panel margin, sides | 5 mm right, 3 mm left | **11.5 mm both** |
| Light ring to screen | 13 mm | 12.5 mm |
| CrowPanel | USB-C edge up | **upside down, USB-C edge down** |
| Power into the CrowPanel | 90° USB-C pigtail, 12 mm tall | **flat 90° USB-C ribbon (FPC) plug, about 6 mm, MEASURE** |
| Back clip | left out | **v4 clip, grey, centred on the back** |

**Why the screen is flipped:** the picture sits off-centre on the board, with 17 mm of board on one side and 11 mm on the other. The plug also adds space at the USB end. In v3 all of that was at the top. Flipping the board puts the short end at the top, and the thinner plug keeps the bottom from growing.

**Firmware:** `controller_crowpanel35.ino` already has `#define SCREEN_ROTATION`. Try 0 first; if the picture is upside down, set it to 2. Nothing else changes.

**To buy:** one flat 90° USB-C ribbon cable (the FPC kind used in drones, about $8, "up/down angle"). Measure its plug once it arrives. If it sticks out more than 6 mm below the board, change `USB_PLUG` in the generator and rerun it. The case grows by the same amount.

## Back clip (v4)
- 32 mm wide, hangs down from a base about 30 mm above the middle of the back.
- The leg leaves a 3.5 mm gap to the back, with a flared tip so it slides onto a bed rail, sheet edge or waistband.
- **Fixing:** 2 M3 heat-set inserts go in the clip's base. 2 M3 × 8 button-head screws go in from inside the rear tray, through the back wall. The spot inside is kept clear for the heads.
- **Printing:** on its side, so the layers run along the leg. It bends instead of snapping. Use PETG if you have it; it's springier than PLA.

## Hardware sizes used (MEASURE = not yet measured on your parts)
| Part | Size | Source |
|---|---|---|
| CrowPanel 3.5" | 101.5 × 59.5 board, glass 56 × 86.4, picture 48.96 × 73.44 | Elecrow drawing; glass-to-PCB 4 mm **MEASURE** |
| Flat 90° USB-C plug | 6 mm below the board's bottom edge, ribbon folds back | **MEASURE** (to buy) |
| J6 / J7 plugs (right edge now) | 9.5 mm out from the board edge; fold the cables straight back | **MEASURE** |
| WS2812B ring | Ø37 / Ø22.9 (0.9 in) × 3.3 mm | your ID, listing OD |
| Pump | Ø24.6 motor, 25.4 square head, 56 + 5 mm nozzle | your measurement |
| Valve (uxcell 12 V) | 35 × 15 × 15 | 0520-family listings, **MEASURE** |
| IRF520 modules | 34 × 26 × 18 | listings, **MEASURE** |
| MCP23017 module | 38 × 23 | listing type (Waveshare-style), **MEASURE** |
| MT3608 | 36 × 17 × 6 | listing |
| Mini breadboard (in place of the logic perfboard) | 47 × 35 × 8.5, 170 points | typical listing, **MEASURE** |
| MX switches (×2) | 14.0 cutout, 1.5 plate, housing 15.6 square × 6.6 above the plate, stem top 11.6 (cross 3.6 long), 4 mm travel, body 5 mm below the plate + 3.3 mm pins | MX standard, **MEASURE** yours |
| DC jack | Ø8.2 hole (fits M8) | thread not listed: **drill out** if yours is bigger |
| Luer bulkhead | Ø6.6 hole (1/4-28 UNF) | Hynec listing |

## Printing: everything prints without supports
**Ready to slice:** every file in `print_files/` is already in its print orientation and sitting on the bed (z = 0), in millimetres. Drag a plate `.3mf` into the slicer (PrusaSlicer, Bambu Studio, Orca, Cura) and slice. Single parts are there too, as `.stl` and `.3mf`, already laid down.

| Plate | Parts | Filament |
|---|---|---|
| `plate_1_front_shell.3mf` | front shell, face down | off-white |
| `plate_2_rear_tray.3mf` | rear tray, back down (`_box_only` = empty test version) | off-white |
| `plate_2_rear_tray_with_mounts.3mf` | breadboard build reprint: rear tray + both strap mounts + back clip on one 220 × 220 plate (clip on its side, mounts wall face down) | one filament for all four (PETG best for the clip), or set the mounts and clip to grey on an AMS |
| `plate_3_front_panel.3mf` | front panel, face down | white |
| `plate_3_front_panel_with_buttons.3mf` | front panel + the two MX keycaps + the two button cups (floor down) on one 220 × 220 plate | panel and inflate cup white, **power cup translucent PETG**; on an AMS set the power cap grey and the inflate cap green | white for the panel; on an AMS set the power cap grey and the inflate cap green, or print all three in one filament for a test fit |
| `plate_2_3_tray_and_panel.3mf` | rear tray + front panel on one plate, both turned 90° (234.5 × 136 mm) | needs a bed of 250 × 210 or bigger (Prusa MK4, Bambu); one filament for both |
| `plate_4_small_parts.3mf` | caps, both button cups, 2 feet, 2 strap mounts, back clip | power cap, mounts and feet grey; clip light grey; inflate cap green; power cup translucent PETG |

Every plate fits a 220 × 220 mm bed. The overhang check reports only the small items listed here:
- the 1.2 mm panel ledge;
- the bridges over the 4 screw-head counterbores on the back, and short bridges over the vents and peg holes;
- the 21 mm bridge over each strap-mount slot.

The clip adds nothing to that list.

## Checked before upload (`generator/verify_v3_1.py`, reads the exported files back from disk)
**Slicer readiness:** every STL and 3MF, read back the way a slicer reads it, is:
- one closed body, normals facing out, no degenerate triangles;
- in millimetres, on z = 0, inside the bed;
- the same in its `.stl` and `.3mf` versions.

On every plate, the parts sit inside the 10 mm bed margin and don't overlap.

**Dimensions, measured on the exported meshes:**

| Check | Measured |
|---|---|
| Outside | 136.0 × 120.5 × 58.0 mm (rear tray 17.5 mm deep instead of 9.5) |
| Front panel in the rim | 0.25 mm gap all round; rests on 0.95 mm of ledge |
| Screen window | 52.5 × 77.0 mm (picture 48.96 × 73.44 + 1.8 mm dark edge) |
| Glass pocket | 56.6 × 87.0 for the 56.0 × 86.4 glass; 0.8 mm front skin |
| CrowPanel posts | 51.90 × 93.90 mm apart (Elecrow: 51.9 × 93.9), 2.6 mm pilots for M3 self-tapping |
| Buttons | caps and cup edges flush with the panel face (0.00 mm); cups Ø35.6 in Ø36.0 holes, Ø41 flange with 2.4 mm glue lap; caps Ø29.0 in the Ø29.6 bore; MX cutouts 14.10 × 14.10 in a 1.50 mm floor, 14.4 mm behind the face; cross socket arms 4.15 × 1.35; pressed the full 4 mm the caps clear the housing and the cup and stop 1.0 mm short of the floor; LED ring under the power cup floor, Ø22.9 hole round the switch body (19.8 across corners); switch pins 20.1 mm in front of the breadboard face |
| Case screws | 4.0 mm insert holes, 3.4 clearance, 6.4 counterbore; all 4 lined up |
| Back clip | 4.0 mm insert holes 6 mm deep, lined up with the tray's 3.4 holes; leg 3.8 mm off the back |
| Strap mounts | 4.0 mm insert holes, lined up with the shell's screw holes; slot fits 20 mm webbing |
| Feet | Ø3.0 pegs in Ø3.3 holes, lined up |
| Ports | DC jack Ø8.2, Luer Ø6.6 (teardrop tops) |

**Fit check:** no overlaps between any printed part, electronics part, plug clearance or screw head.

**Not checked by a real slicer here:** PrusaSlicer isn't installed on this machine, so nothing was sliced to G-code. The checks above cover what a slicer's mesh repair looks for.

**Clean-up in this pass:**
- the stepped collar under the tray lip is now one smooth taper (the steps left 0.01 mm slivers that opened pin-holes when saved as STL);
- the logic board moved down 1 mm, and the MCP23017 0.7 mm, for the same reason;
- exports weld anything under 0.01 mm, and the generator refuses to write an STL that doesn't read back as one closed body.

## Hardware to assemble
- 4 × M3 heat-set inserts + 4 × M3 × 12 cap screws (case, from the back; the counterbores are 11.2 mm deep so the same screws still reach, use a long hex key)
- 4 × M3 heat-set inserts + 4 × M3 × 6 screws (strap mounts, from inside)
- **2 × M3 heat-set inserts + 2 × M3 × 8 button-head screws (back clip, from inside)**
- 4 × M3 × 5 self-tapping (CrowPanel → panel posts)
- 2 × MX-style plate-mount switches, jumper wires soldered to the pins
- Glue or VHB tape (panel on its ledge, cup flanges on the panel back, LED ring under the power cup); the breadboard's own sticky back holds it in its fence
- Cable ties for the pump
- 20 mm webbing for the strap

## Inside layout (rearranged for the wider, shorter case)
**Behind the CrowPanel:**
- pump, standing, nozzle down;
- pump's IRF520 above it;
- valve top right;
- MT3608 bottom right.

**Behind the buttons:**
- valve's IRF520, standing, bottom;
- MCP23017, standing, against the left wall;
- mini breadboard, standing in portrait at the top, sticky back on the back wall inside a 2.5 mm locating fence. The fence has gaps top and bottom for wires, and 20 mm in front of the board is kept clear for jumper wires (checked against the MX switch pins and wires).

**Back wall:** a clear strip in the middle for the clip screws.

The generator's fit check reports **no overlaps** between any printed part, reference part, plug clearance zone or screw head.

## Files
- **`arc_controller_enclosure_v3.1.3dm`:** Rhino file.
  - **ASSEMBLED:** the parts in place, coloured.
  - **REFERENCE:** all the electronics, and the strap.
  - **PRINT - plate_…:** each plate inside its bed outline.
- **`print_files/`:** ready to slice. The 4 plates (plus the box-only test tray), and every part as STL + 3MF, already in print orientation.
- **`assembly/`:** every part and the electronics reference parts in their assembled positions (STL, for CAD or renders).
- **`renders/`:** front three-quarter, front, back three-quarter, and v3 vs v3.1.
- **`generator/controller_v3_1.py`:** run it to rebuild everything (`uv run controller_v3_1.py`). It writes `print/` and `assembly/` next to itself. The margins are numbers at the top: `W`, `TOP_M`, `GAP_MID`, `USB_PLUG`.
  - `verify_v3_1.py` re-runs all the checks above (`uv run verify_v3_1.py`).
  - `render_v3_1.py` renders in the v4 studio from `assembly/`.

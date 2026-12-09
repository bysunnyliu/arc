# Controller enclosure v3: review copy

**Based on Soomin's v2.** That generator lives on the `enclosure-v2` branch, and the v2 files in `3D FILES/enclosure_v2_soomin/` are untouched.

v3 changes three things:
- **Smaller:** the case is shrunk around the 3.5" CrowPanel and the button column.
- **Same look as v4:** it matches `arc_controller_v4_front34_hq.png`.
- **Parts you bought:** it's sized for the bought hardware.

See `renders/arc_controller_v4_vs_v3.png` for the side-by-side.

## Size
| | v2 (Soomin) | v3 |
|---|---|---|
| Outside (W × H × D) | 140 × 128 × 52 mm | **122 × 124 × 50 mm** |
| Screen window | 49.5 × 74 mm, sharp corners, slanted white edge | picture + 1.5 mm of dark glass, 3 mm corners (v4), glass seated 1.6 mm closer to the front |

The picture itself can't get bigger: 49 × 73 mm *is* the 3.5" diagonal. What sets the case size:
- **Height:** the board's own height (101.5 mm), plus about 12 mm above it for the USB-C power plug.
- **Width:** the board's width plus the button column.

## Exterior changes, to match v4
- **Silhouette:** big rounded corners (20 mm). The front and back edges are soft, but never steeper than 45°, so they print without supports.
- **Front panel:** a white panel set 3 mm into an off-white rim, with a thin shadow gap around it. It's a separate part that drops in from the front and rests on a ledge; glue it or use VHB tape.
- **Buttons:**
  - two identical Ø29 mm caps, both 3 mm proud of the panel (flush with the rim);
  - the power cap sits in a translucent light ring;
  - same size and travel on both.
  - The v4 dish is flat here (soft chamfer instead), because a concave face can't print face-down.
- **Strap mounts:** grey blocks with a release tab on each side, as in v4. Each takes 20 mm webbing through a slot.
- **Seam:** a reveal groove 9.5 mm from the back, as in v4.
- **Feet and ports:**
  - two grey feet;
  - DC jack on the left and Luer port on the right, both at inflate-button height.
- **Left out:** the back clip. Say if you want it back.

## Hardware sizes used (MEASURE = not yet measured on your parts)
| Part | Size | Source |
|---|---|---|
| CrowPanel 3.5" | 101.5 × 59.5 board, glass 56 × 86.4, picture 48.96 × 73.44 | Elecrow drawing; glass-to-PCB 4 mm **MEASURE** |
| WS2812B ring | Ø37 / Ø22.9 (0.9 in) × 3.3 mm | your ID, listing OD |
| Pump | Ø24.6 motor, 25.4 square head, 56 + 5 mm nozzle | your measurement |
| Valve (uxcell 12 V) | 35 × 15 × 15 | 0520-family listings, **MEASURE** |
| IRF520 modules | 34 × 26 × 18 | listings, **MEASURE** |
| MCP23017 module | 38 × 23 | listing type (Waveshare-style), **MEASURE** |
| MT3608 | 36 × 17 × 6 | listing |
| Logic board / button board | 4 × 6 cm / 3 × 7 cm ELEGOO perfboard | listing |
| Tact switch | 6 × 6, body 3.5 + actuator 1.5 | **MEASURE** |
| DC jack | Ø8.2 hole (fits M8) | thread not listed: **drill out** if yours is bigger |
| Luer bulkhead | Ø6.6 hole (1/4-28 UNF) | Hynec listing |
| 90° USB-C pigtail | 12 mm above the board's top edge | **MEASURE** |

## Printing: everything prints without supports
| Plate | Parts | Filament |
|---|---|---|
| `plate_1_front_shell.3mf` | front shell, face down | off-white |
| `plate_2_rear_tray.3mf` | rear tray, back down (`_box_only` = empty test version) | off-white |
| `plate_3_front_panel.3mf` | front panel, face down | white |
| `plate_4_small_parts.3mf` | caps, light ring, 2 washers, 2 feet, 2 strap mounts | per part: power cap and mounts and feet grey, inflate cap green, light ring translucent PETG |

Every plate fits a 220 × 220 mm bed. Every part is watertight.

The generator's overhang check finds nothing that needs supports. What remains is normal for a printer:
- the 1.2 mm panel ledge;
- 2–4 mm bridges over the vents, peg holes and screw holes;
- one 21 mm bridge over each strap-mount slot;
- the counterbores for the screw heads on the back.

## Hardware to assemble
- 4 × M3 heat-set inserts + 4 × M3 × 12 cap screws (case, from the back)
- 4 × M3 heat-set inserts + 4 × M3 × 6 screws (strap mounts, from inside)
- 4 × M3 × 5 self-tapping (CrowPanel → panel posts)
- 4 × M2 × 6 self-tapping (button board)
- 4 × M2 × 6 self-tapping (logic board)
- Glue or VHB tape (panel on its ledge, LED ring on the light ring, washers on the cap stems)
- Cable ties for the pump
- 20 mm webbing for the strap

## Inside layout (changed from v2 to fit the smaller case)
**Behind the CrowPanel:**
- pump, standing, nozzle down;
- pump's IRF520 above it;
- valve top right;
- MT3608 bottom right.

**Behind the buttons:**
- MCP23017 at the bottom;
- valve's IRF520 above it;
- logic board standing, at the top.

The generator's fit check reports **no overlaps** between any printed part, reference part or plug clearance zone.

## Files
- **`arc_controller_enclosure_v3.3dm`:** Rhino file.
  - **ASSEMBLED:** the parts in place, coloured.
  - **REFERENCE:** all the electronics, and the strap.
  - **PRINT - plate_…:** each plate inside its bed outline.
- **`print_files/`:** STL + 3MF per part and the 4 plates.
- **`renders/`:** front three-quarter, front, and v4 vs v3.
- **`generator/controller_v3.py`:** run it to rebuild everything; change any number at the top. Then `render_v3.py` renders in the v4 studio.

Run it with:
`uv run controller_v3.py`

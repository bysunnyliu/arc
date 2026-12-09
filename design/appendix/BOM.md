# arc: bill of materials

Build: **controller v2, three power sources** (CrowPanel + Arduino UNO, breadboard, no solder) in the **v3.3 compact enclosure** (156 × 138 × 70 mm), with two wireless IMU pebbles. The same list as a spreadsheet: [`BOM.csv`](BOM.csv).

**Still to record** (marked *check* below): CrowPanel LiPo capacity, 5 V adapter current rating, fuse rating, pump make and model, tube inner diameter, cuff bladder size and make, and how each pebble is powered. Suppliers are not recorded yet; costs are in the purchases list below.

## Controller electronics
| Item | Part / spec | Qty | Role |
|---|---|---|---|
| Touch display controller | Elecrow CrowPanel ESP32 3.5" HMI (ESP32-WROVER, ILI9488 320 × 480) | 1 | Screen, Bluetooth pebbles, all decisions |
| LiPo for the CrowPanel | 3.7 V single cell, JST to the BAT socket (capacity: *check*) | 1 | CrowPanel power; charges over its USB-C |
| Arduino UNO R3 | — | 1 | Switches only: D3 pump, D4 valve, commands on D10 |
| MOSFET module | IRF520 driver module | 2 | Pump (5 V) and valve (9 V). Not logic-level: only partly on at the UNO's 5 V gate drive; a logic-level module (e.g. IRLZ44N) is the better choice for a rebuild |
| Flyback diode | 1N4007 | 2 | Across the pump and across the valve |
| Breadboard | half size, 82 × 55 mm | 1 | Shared GND rail, button wires |
| Push buttons | 6 × 6 mm tact switch on a 3 × 7 cm perfboard, under 29 mm printed caps (enclosure version; the tested breadboard build uses a pair of loose wires per button) | 2 | Power (IO32), inflate (IO21), each to GND |
| Light ring (optional) | WS2812B, 12 LEDs | 1 | Status colour around the power button; off in this build |
| Jumpers, CrowPanel JST cables | — | 1 set | |

## Power
| Item | Part / spec | Qty | Feeds |
|---|---|---|---|
| Wall adapter | 5 V DC, 5.5 × 2.1 mm, centre positive (current: *check*) | 1 | Pump and UNO |
| DC jack | 5.5 × 2.1 mm panel jack, screw terminals | 1 | Left wall, 10 mm hole |
| Fuse + holder | glass fuse, inline holder (rating: *check*) | 1 | Jack + → pump MOSFET VIN |
| 9 V battery + snap | PP3 | 1 | Valve only |

Three separate supplies (5 V adapter, 9 V battery, LiPo) share one ground on the breadboard rail. No supply goes into the breadboard itself.

## Air path
| Item | Part / spec | Qty |
|---|---|---|
| Air pump | 5 V DC mini pump (model: *check*) | 1 |
| 3-way solenoid valve | FA0520E (P / A / R), 12 V coil run at 9 V | 1 |
| Wall tube connector | screw-in panel fitting for the air tube (female Luer, 1/4-28 UNF thread); right wall, 10 mm hole | 1 |
| Air tubing | soft silicone (inner diameter: *check*) | 1 length |
| Calf air cushion | inflatable cuff bladder, its tube joined to the silicone air line (size / make: *check*) | 1 |
| Cushion sleeve | heavy linen, sewn to hold the bladder under the calf | 1 |
| Cushion straps | cotton webbing | 1 length |

## Knee sensing
| Item | Part / spec | Qty |
|---|---|---|
| IMU pebble | Seeed Studio XIAO MG24 Sense (EFR32MG24, LSM6DS3TR-C 6-axis IMU, Bluetooth LE) | 2 (thigh, shin) |
| Pebble power | small LiPo or USB-C per pebble (*check*) | 2 |
| Pebble shells | `design/3d/pebble`: base, lid, cap | 2 sets |
| Straps | soft hook-and-loop | 2 |

## Printed parts (v3.3)
| File | Contents |
|---|---|
| `print_three_files/1_front_shell.3mf` | front shell |
| `print_three_files/2_rear_tray.3mf` | rear tray with locating fences for every part |
| `print_three_files/3_front_panel_and_handle.3mf` | front panel, printed handle |
| v3.1 `plate_4_small_parts.3mf` (reused, same sizes) | power cap, inflate cap, light ring, 2 cap washers, 2 feet, 2 strap mounts, back clip |

## Fasteners
| Where | Hardware |
|---|---|
| Case (shell to tray) | 4 × M3 heat-set insert + 4 × M3 × 12 cap screw |
| Strap mounts | 4 × M3 heat-set insert + 4 × M3 × 6 screw |
| Back clip | 2 × M3 heat-set insert + 2 × M3 × 8 button-head screw |
| CrowPanel to panel | 4 × M3 × 5 self-tapping |
| Button board | 4 × M2 × 6 self-tapping |
| Misc. | VHB tape or glue, foam tape, cable ties |


## Purchases (expensed)

Everything bought for the project, one row per item, matched to where it is used. The same list as a spreadsheet: [`purchases.csv`](purchases.csv) (Supplier column still to fill in). **Status:** *In build* = part of the documented build; *Earlier version* / *Prototyping* = bought for a version that was replaced; *Tool* = not part of the device.

Cost is per expense line (one receipt line can cover several items), so it is shown once, on the line's first row.

| Expense line | Item | Used as | Status | Cost (USD) |
|---|---|---|---|---:|
| Air valve | Air valve | FA0520E 3-way solenoid valve | In build | 10.61 |
| Long breadboard jumper wires | Long breadboard jumper wires | Jumper wires | In build | 14.86 |
| IMU sensors (pack of 3) | IMU sensors (pack of 3) | Separate IMU boards; the final pebbles use the XIAO's on-board IMU | Prototyping (to confirm) | 15.93 |
| Buffer Gates, Luer-to-barb adapter, Booster Power Converter | Buffer gates | Logic buffer / level shifting; not in the v2 wiring | Prototyping (to confirm) | 25.04 |
| 〃 | Luer-to-barb adapter | Joins the silicone tube to the female Luer wall connector | In build | |
| 〃 | Booster power converter | Step-up converter; the v2 build uses three separate supplies instead | Prototyping (to confirm) | |
| LED ring light, female luer, usbc 90 degree cable, PCB board, DC Jacks, Expander Module | LED ring light | WS2812B status ring (HW_LED_RING = 0 in this build) | Optional, off | 62.12 |
| 〃 | Female Luer | Wall tube connector | In build | |
| 〃 | USB-C 90° cable | USB-C power/programming lead (which board: to confirm) | In build (to confirm) | |
| 〃 | PCB board | Perfboard for the button board (3 × 7 cm) | In build | |
| 〃 | DC jacks | 5.5 × 2.1 mm panel jack | In build | |
| 〃 | Expander module | MCP23017 I/O expander; removed in v2 (HW_MCP23017 = 0) | Earlier version | |
| Xiao Sense Pack, Elecrow Screen | XIAO Sense pack | Seeed XIAO MG24 Sense, one per pebble | In build | 81.79 |
| 〃 | Elecrow screen | CrowPanel ESP32 3.5" HMI | In build | |
| Soldering Kit, Masks | Soldering kit | Tool | Tool | 40.35 |
| 〃 | Masks | Safety (soldering / printing) | Tool | |
| Elegoo UNO r3, TPU, Power Adapter, Silicone tube, tee connectors, alligator clips, MOSFET modules, air pump, battery holder, battery clip | Elegoo UNO R3 | Arduino UNO R3 (switching board) | In build | 153.66 |
| 〃 | TPU filament | Flexible prints (which parts: to confirm) | In build (to confirm) | |
| 〃 | Power adapter | 5 V DC wall adapter | In build | |
| 〃 | Silicone tube | Air tubing | In build | |
| 〃 | Tee connectors | Tube tees (where used: to confirm) | To confirm | |
| 〃 | Alligator clips | Test leads | Tool | |
| 〃 | MOSFET modules | IRF520 MOSFET modules (pump, valve) | In build | |
| 〃 | Air pump | 5 V mini air pump | In build | |
| 〃 | Battery holder | Battery holder (which battery: to confirm) | To confirm | |
| 〃 | Battery clip | 9 V PP3 snap (valve supply) | In build | |
| Elegoo Starter Kit | Elegoo starter kit | Source of the breadboard, tact switches, 1N4007 diodes and jumpers (to confirm) | In build | 39.30 |
| Cotton Webbing | Cotton webbing | Straps holding the cushion sleeve on the calf (to confirm) | In build | 9.99 |
| Heavy Linen Fabric | Heavy linen fabric | Sleeve around the cuff bladder | In build | 14.86 |
| Cuff Bladder | Cuff bladder | Calf air cushion (bladder inside the linen sleeve) | In build | 9.02 |

**Total spent: $477.53.** Without the tools line (soldering kit, masks, $40.35): **$437.18** for parts and materials. Some of that went to parts that are not in the final build (marked *Prototyping*, *Earlier version* or *Optional, off*), and multi-packs (3 IMUs) were bought, so one unit costs less than this.

Parts in the build with no matching purchase (from stock or not yet listed): CrowPanel LiPo, 9 V PP3 battery, fuse and holder, M3 heat-set inserts and screws, PETG/PLA filament, hook-and-loop straps.

Wiring for these parts: [`../diagrams/two_board_wiring_v2_three_power.pdf`](../diagrams/two_board_wiring_v2_three_power.pdf).

# Arc controller pod — wiring v4 (final cart)

**v4 (this version):** the full diagram and build sheet are in `../diagrams/arc_controller_wiring_v4.pdf`. What to do before the parts arrive is in `../diagrams/arc_controller_start_now.pdf`.

Changes since v3:
- **No pressure sensor:** inflation is timed. Firmware vents first, then pumps for a fixed time, with a hard cap on total pump time.
- **LED ring:** a WS2812B RGB ring (DIYmall) replaces the NeoPixel.
- **No tee:** the air path is pump → valve P → valve A → Luer barb → female Luer bulkhead → male Luer → cushion.
- **Wiring:** J6 goes to the MCP23017 only; GPA3 is spare.
- **Still to get:**
  - 1 Grove 4-pin → female jumper cable;
  - a ~2 A PTC fuse.
- **Later:**
  - a ~1 psi relief valve, which is the physical over-pressure limit;
  - pebble LiPos;
  - the pressure sensor (optional).

The text below is v3. Where it differs, the v4 notes above take priority.

This is the short text version of the wiring. The v4 PDF in `../diagrams/` is the current diagram.
Archived versions: v1 = CrowPanel Advance 2.8" (`archive/WIRING_v1_crowpanel28.md`); v2 = 3.5" with an internal LiPo (`archive/WIRING_v2_owned_lipo.md`). Each has a matching `.phygital.json` file.
Everything here is **planned, not bench-tested**.

## Main board: CrowPanel ESP32 3.5" HMI (ESP32-WROVER-B), owned
| Connector | Pins | Used for |
|---|---|---|
| J5 BAT (PH2.0-2P) | + / − | unused (no battery) |
| J6 I2C (HY2.0-4P) | IO21 SCL · IO22 SDA · 3V3 · GND | MCP23017 (0x20) → MPRLS (0x18) |
| J7 GPIO_D (HY2.0-4P) | IO25 · IO32 · 3V3 · GND | IO25 = NeoPixel data (via 74AHCT125) · IO32 = power button (wakes from sleep) |
| J8 SPK (PH2.0-2P) | VOP+ / VON− | optional: the kit's passive buzzer |
| J10 UART0 | IO3 / IO1 | leave free (USB serial) |
| USB-C | — | 5 V in from the internal bus via a right-angle pigtail. Unplug it to program (case open), or update over Wi-Fi (OTA). |

## Control (MCP23017)
- GPA0 ← inflate button
- GPA1 → pump
- GPA2 → valve
- GPA3 → spare

## Power (v3: wall adapter, no battery)
- Your **BTF-LIGHTING 5 V 6 A adapter** plugs into a **5.5 × 2.1 mm panel DC jack** on the left wall, replacing the USB-C port.
- From the jack: + goes through a **~2 A PTC fuse** to the 5 V bus on the logic board.
- The 5 V bus feeds:
  - the CrowPanel, through a right-angle USB-C power pigtail;
  - the 74AHCT125, the LED ring and its 1000 µF capacitor;
  - the pump's IRF520 VIN;
  - an MT3608 set to **12.0 V**, which feeds the valve's IRF520 VIN.
- **Removed:** the LiPo, the Y-harness, the Pololu boost and the USB-C extension.
- **"Off":** the ESP32 sleeps with the screen dark, and the pump and valve stay off thanks to the pull-downs.
- **Power cut:** the device switches off and the valve stays shut, so the cushion keeps its air.
- **Check the adapter's barrel size and centre-positive marking** before buying the jack.

## Switching (your IRF520 modules)
- **Gate drive:** the MCP23017 gives 3.3 V, which the 74AHCT125 raises to 5 V for the IRF520 SIG pins. Never drive an IRF520 straight from 3.3 V.
- **Boot safety:** 100 k pull-downs (from the kit) on the 74AHCT125 inputs keep the pump and valve OFF while the controller starts up.
- **Flyback diodes:** solder one kit diode across the pump and one across the valve coil, with the stripe toward +.

## Parts you own that are now in the design
- CrowPanel 3.5"
- XIAO MG24 Sense pebbles
- 6 V pump
- uxcell 12 V valve
- 2 × IRF520 modules
- BTF-LIGHTING 5 V 6 A adapter (now the power source)
- From the kit:
  - tact switches
  - diodes
  - 100 k and 330 Ω resistors
  - passive buzzer
- Tube and T connectors

## Still to buy
- **Power:**
  - pebble LiPos
  - MT3608
  - 5.5 × 2.1 mm panel DC jack
  - ~2 A PTC fuse
  - right-angle USB-C power pigtail
- **Boards and sensors:**
  - MCP23017
  - MPRLS
  - NeoPixel Ring 12 RGBW
  - 74AHCT125
  - 1000 µF capacitor (if it isn't in the kit)
- **Build supplies:**
  - perfboard
  - one more HY2.0-4P → DuPont cable
- **Ports and air fittings:**
  - Luer fittings
  - ~2 mm ID tube

## Known issue
The 3.5" board (101.5 × 59.5 mm), plus its USB-C plug, doesn't fit the v1 enclosure. Removing the battery frees about 50 × 60 × 7 mm, which helps the v2 layout. Part positions in the Phygital project are provisional until enclosure v2 is agreed.

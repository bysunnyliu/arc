# Arc controller pod — wiring v2 (parts you own)

The full diagram and build sheet are in `../wiring/arc_controller_wiring.pdf`. This file is the short text version.
v1 (CrowPanel Advance 2.8") is archived as `WIRING_v1_crowpanel28.md` and `arc-controller_v1_crowpanel28.phygital.json`.
Everything here is **planned, not bench-tested**.

## Main board: CrowPanel ESP32 3.5" HMI (ESP32-WROVER-B), owned
| Connector | Pins | Used for |
|---|---|---|
| J5 BAT (PH2.0-2P) | + / − | LiPo through the Y-harness. Charged on board. Meter the polarity first. |
| J6 I2C (HY2.0-4P) | IO21 SCL · IO22 SDA · 3V3 · GND | MCP23017 (0x20) → MPRLS (0x18) |
| J7 GPIO_D (HY2.0-4P) | IO25 · IO32 · 3V3 · GND | IO25 = NeoPixel data (via 74AHCT125) · IO32 = power button (wakes from sleep) |
| J8 SPK (PH2.0-2P) | VOP+ / VON− | optional: the kit's passive buzzer |
| J10 UART0 | IO3 / IO1 | leave free (USB serial) |
| USB-C | — | charging and programming, brought to the left wall with a panel-mount extension |

## Control (MCP23017)
- GPA0 ← inflate button
- GPA1 → pump
- GPA2 → valve
- GPA3 → 5 V boost EN

## Power
- LiPo → Y-harness:
  - branch A → J5 BAT;
  - branch B → PTC → Pololu U3V40F5 5 V.
- The 5 V rail feeds:
  - the logic board (74AHCT125, the LED ring and its 1000 µF capacitor);
  - the pump's IRF520 module VIN;
  - an MT3608 set to **12.0 V**, which feeds the valve's IRF520 module VIN.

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
- From the kit:
  - tact switches
  - diodes
  - 100 k and 330 Ω resistors
  - passive buzzer
- Tube and T connectors

## Still to buy
- **Power:**
  - LiPo 2500 mAh
  - pebble LiPos
  - Pololu U3V40F5
  - MT3608
  - PTC + JST-PH cables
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
  - USB-C panel-mount extension
  - Luer fittings
  - ~2 mm ID tube

## Known issue
The 3.5" board (101.5 × 59.5 mm) doesn't fit the v1 enclosure corners. Part positions in the Phygital project are provisional until enclosure v2 is agreed.

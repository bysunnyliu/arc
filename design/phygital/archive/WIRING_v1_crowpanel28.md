# Arc controller pod — wiring map & power budget (v1)

Companion to `arc-controller.phygital.json` (import in Phygital Studio → Import JSON) and
`arc-controller-cables.csv` (the app's own cable-plan CSV format). Generated from the Blender
fit model's `layout.json` v1.4. Everything here is **planned, not bench-checked**.

Evidence tags: **[DS]** datasheet/listing · **[CAD]** manufacturer CAD/schematic · **[M]** you measured it · **[EST]** estimate, verify on the bench.

## Architecture in one line
1S LiPo → CrowPanel (ESP32-S3 + 2.8" screen; also the only charger) and → fused 5 V boost → driver board → pump, valve, LED ring. I²C carries the pressure sensor and a GPIO expander. Two pebbles talk to the CrowPanel over BLE only.

## Power

| From | To | Notes |
|---|---|---|
| LiPo 2500 mAh (JST-PH) | Battery Y-harness | ⚠️ Meter polarity. Adafruit and Elecrow JST-PH pinouts can be reversed. |
| Y-harness branch A | CrowPanel **J10** pin 1 VBAT / pin 2 GND (PH2.0) [CAD] | Its on-board TP4059 is the **only** charger. |
| Y-harness branch B, through a PTC polyfuse | Pololu U3V40F5 VIN/GND | Size the PTC for pump + valve + LED peak (~1.5–2 A [EST]). |
| U3V40F5 5 V out | Driver board 5 V in | One 5 V rail for the pump, valve and LED ring. |
| USB-C breakout VBUS/GND | CrowPanel **J5** pin 3 +5V_IN / pin 4 GND | ⚠️ The breakout needs 5.1 k CC pull-downs. I inferred J5 → charger from schematic net names (diode-OR); confirm by watching the charge LED. Leave J5 pins 1–2 (UART0) unconnected. |
| CrowPanel **J7** pin 3 (3V3_OUT2) | MCP23017 → (pass-through) MPRLS | 3.3 V logic supply. |

## Signals (CrowPanel exposes only 4 free GPIO)

| CrowPanel pin | Goes to | Role |
|---|---|---|
| J7-1 SCL / GPIO16, J7-2 SDA / GPIO15 [CAD] | MCP23017 (0x20) → MPRLS (0x18) | I²C. No address clash. ⚠️ J7 is HY2.0-4P; STEMMA QT boards use JST-SH, so an adapter cable is needed. |
| J6-2 TX / GPIO17 | Driver board 74AHCT1G125 → NeoPixel DIN | LED data, shifted from 3.3 V to 5 V. Add a 300–470 Ω series resistor and 1000 µF at the ring. |
| J6-1 RX / GPIO18 | Power button → GND | RTC GPIO, so it can wake the ESP32 from deep sleep. Internal pull-up. |
| J6-4 GND | Power button | |
| MCP23017 GPA0 | Inflate button → GND | Input, pull-up. |
| MCP23017 GPA1 | Pump MOSFET gate | **100 k pull-down → pump OFF at boot.** On/off only, no PWM. |
| MCP23017 GPA2 | Valve MOSFET gate | 100 k pull-down → valve unpowered = **holds air**. Energised only to deflate. |
| MCP23017 GPA3 | U3V40F5 EN | Boost (and LEDs, pump, valve) off when the device is off. Verify the EN default state. |

**Why MCP23017, not PCF8574:** a PCF8574 powers up with its outputs weakly HIGH, which would switch the pump and valve on at boot. MCP23017 pins start as high-Z inputs.

## Loads (driver board)

| Output | Load | Notes |
|---|---|---|
| Pump +/− (low-side MOSFET) | 6 V micro pump [M: 56 × 25.4 mm + 5 mm nozzle] | Schottky flyback diode across the motor. Logic-level MOSFET fully on at 3.3 V (AO3400-class). The owned IRF520 modules are **not** suitable at 3.3 V. |
| Valve +/− (low-side MOSFET) | 2/3 solenoid valve | Flyback diode. ⚠️ The owned uxcell valve is **12 V / 0.2 A [DS]** and won't switch from 5 V. For the final build: 6 V valve (~0.38 A [DS]) tested at 5 V, or a small dedicated 12 V boost. |
| LED 5 V / GND / DIN | NeoPixel Ring 12 RGBW Warm White #2851 [DS: 36.8 OD / 23.3 ID] | Cap brightness in firmware. |

## Air path (not modelled as cables in Phygital)

| From | To | Route |
|---|---|---|
| Pump nozzle | Valve **P** | Down, then across under the valve. |
| Valve **A** | Tee | Down, then back along the floor under the battery. |
| Tee | MPRLS port | Short rise. ⚠️ The MPRLS port is 2.5 mm OD [DS], so it needs a ~2 mm ID sleeve onto the 3 mm ID line. |
| Tee | Luer barb (right wall) | Along the bottom, then up at x = 5.6 cm. |
| Valve **R** | Exhaust inside the case | |

Silicone tube 3 mm ID / 5 mm OD [M]. Add a ~1 psi mechanical relief valve on the cushion line after the cushion has been measured.

## Pebbles (wireless)
2 × Seeed XIAO MG24 Sense (Silicon Labs EFR32MG24) (thigh + shin), each with a 100–150 mAh LiPo on the BAT pads. They use the on-board LSM6DS3TR-C 6-axis IMU and act as BLE 5.3 peripherals (Arduino: select the Silicon Labs BLE stack). Keep the on-board microphone off. Use the same board for every pebble. The CrowPanel ESP32-S3 is the BLE central. **No cables** to the controller.

## Power budget (battery side, 3.7 V)

| Load | Current | Duty | Evidence |
|---|---|---|---|
| CrowPanel: ESP32-S3 + BLE + IPS backlight, full | 150–250 mA | always while on | [EST], not published, measure |
| CrowPanel, backlight dimmed | 90–130 mA | always while on | [EST] |
| NeoPixel ring, warm white ~10 % + idle | ~35–50 mA | always while on | [EST] (full white ≈ 1 A at 5 V, never used) |
| MPRLS + MCP23017 + boost quiescent | ~5 mA | always | [EST] |
| Pump at 5 V (battery side, ÷ boost efficiency) | 300–600 mA | ~40 s per inflation | [EST], measure stall/run at 5 V |
| Valve 6 V at 5 V | ~0.3–0.45 A battery side | seconds per deflate | [DS] 0.38 A at 6 V |

**Battery life, 2500 mAh × 80 % usable = 2000 mAh [EST]:**
- **Screen on, full brightness, about 200 mA:** about **10 h** (range 8–13 h).
- **Screen on, dimmed after 1 min idle, about 120 mA:** about **17 h** (range 15–22 h).
- **Each inflation:** about 4–7 mAh, which is negligible.

Measure the real draw with a USB power meter or an inline ammeter before you size the battery. A bigger cell is possible but not free: since v1.4 the battery sits ~8 mm behind the CrowPanel (plug clearance for J5/J6/J7), with the expander, pressure sensor and driver board in the 6 mm behind it. A thicker cell means moving those boards.

## Layout v1.4 changes that affect wiring
- **Plug clearance:** J5, J6 and J7 take plugs from the rear; the battery was moved back to leave ~8 mm for plugs and wire bends. J10 (battery) takes its plug from the right edge of the board; the cushion tube was rerouted to clear it, but that corner (J10 plug + Luer barb) is the tightest spot in the build. Check it with the real plug.
- **Behind the battery:** MCP23017, MPRLS, driver board and the battery Y-harness now share the slot between the battery and the rear wall.

## Phase A bench rig (owned Elegoo ESP32 DevKit) — suggested pins
SDA 21 / SCL 22 → MPRLS + the kit's 0.96" OLED (0x3C). GPIO25 → pump MOSFET gate, GPIO26 → valve gate (each with a 100 k pull-down). GPIO32 power button, GPIO33 inflate button. GPIO27 → LED ring data or the kit's RGB LED. GPIO4 → buzzer. These avoid the strapping pins 0/2/12/15. Bench power: the 5 V 6 A adapter for the pump. The owned 12 V valve needs a 12 V source.

## Coordinate mapping used (Blender layout → Phygital)
`X_mm = −10·X_cm`, `Y_mm(up) = 10·Z_cm`, `Z_mm(depth) = 10·Y_cm`.

Phygital's "front" camera looks from −Z, so the device front (screen) is −Z. Flipping X keeps the device's right side (Luer port) on the right in that view. The mapping is a proper rotation, not a mirror.

- **CrowPanel:** rotation [−90, 90, 0]° (XYZ). That puts the antenna end at the top and the display toward −Z.
- **Enclosure bound:** [131, 106.5, 45] mm, i.e. the cavity width and height and the full outer depth, so the LCD stack can sit in the panel window. The box check ignores the rounded corners; the Blender model is the real wall-clearance check.

# Wireless version: pebbles + CrowPanel controller


The two wired MPU-6050 pods are replaced by two wireless **pebbles** (Seeed XIAO MG24 Sense, on-board IMU), and the UNO by the **controller** (Elecrow CrowPanel ESP32 3.5" HMI). The knee maths, movement rule and air states are the same as `airhold1116.ino`, and the controller prints the **same serial lines and takes the same one-letter commands**, so the web app in this repo works with it over USB unchanged.

### 1. Pebbles (`firmware/pebble_mg24`)
1. Arduino IDE → Preferences → Additional boards manager URLs: `https://siliconlabs.github.io/arduino/package_arduinosilabs_index.json`. Boards Manager: install **Silicon Labs**.
2. Library Manager: install **Seeed Arduino LSM6DS3**.
3. Board: **Seeed Studio XIAO MG24 (Sense)**; Tools → Protocol stack: **BLE (Silabs)**.
4. Set `#define PEBBLE_ROLE 1` and upload to the thigh pebble; set it to `2` and upload to the shin pebble.
5. Serial Monitor (115200) shows `tilt:` — tilt the pebble along the leg; if the number barely changes, set `AXIS_ALONG_LEG = 1`.
LED: slow blink = broadcasting, fast blink = IMU not found.

### 2. Controller (`firmware/controller_crowpanel35`)
1. Boards Manager: install **esp32** by Espressif. Library Manager: install **LovyanGFX**, **NimBLE-Arduino**, **Adafruit NeoPixel**, **Adafruit MCP23017 Arduino Library**.
2. Board: **ESP32 Wrover Module**. Upload over the CrowPanel's USB-C.
3. Switch both pebbles on, keep the leg straight while it boots (it sets the zero), then bend the knee.

Screen: live knee angle on an arc gauge; the mint band is the range of motion reached since the last reset (min and max), and the card below shows max − min. Also: which pebbles are connected, last moved, and the air state.

Extra commands: `r` resets the range of motion; `c` re-zeroes (leg straight). Power button (IO32): short press = screen on/off, hold 3 s = re-zero and reset range.

`HW_MCP23017` is `1` now: the MCP23017 (SG-IO-E017) is wired and answers at `MCP23017_ADDR` = `0x27` (its three address switches at 1; all at 0 would be `0x20`). If it isn't found, the Serial Monitor says so at boot and the air states run **simulated** (shown on screen). `HW_LED_RING` stays `0` until the LED ring is wired. Inflation is timed (no pressure sensor): every fill vents first, then pumps `INFLATE_MS`, with a hard cap `MAX_PUMP_MS`. Calibrate `INFLATE_MS` on the real cushion and supervise until a pressure relief valve is fitted.

## Files
| File | What it does |
|---|---|
| `firmware/pebble_mg24/pebble_mg24.ino` | Wireless pebble: XIAO MG24 Sense IMU → tilt over Bluetooth (one thigh, one shin) |
| `firmware/controller_crowpanel35/controller_crowpanel35.ino` | Controller: CrowPanel ESP32 3.5" screen, knee angle + range of motion from the two pebbles |

Both sketches compile (esp32 core 3.3.13, Silicon Labs core 5.0.0) but have not been tested on hardware yet.

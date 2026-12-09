# arc

A knee-movement sensing sleeve with a timed calf air cushion. Two wireless IMU "pebbles" (thigh and shin) report their tilt over Bluetooth; a CrowPanel ESP32 touch-screen controller works out the knee angle, counts movements, and after a long still period fills a calf air cushion through an Arduino UNO, two MOSFET modules, a 5 V pump and a 3-way valve. Every 5 minutes of data goes to a Google Sheet that a live dashboard reads.

**Start here: [technical appendix (PDF)](https://github.com/bysunnyliu/arc/blob/enclosure-v3.1-breadboard/design/appendix/arc_technical_appendix.pdf).** It has the schematic, the wiring, the build order, the enclosure and pebble drawings, the calibration procedure, the test results and the bill of materials.

## Where everything is

The work lives on three branches. `main` holds only this page and older design files (v4 wiring, 2.8" layout), which do **not** match the tested build.

| What | Branch | Path |
|---|---|---|
| Technical appendix, BOM, calibration notes | `enclosure-v3.1-breadboard` | [`design/appendix/`](https://github.com/bysunnyliu/arc/tree/enclosure-v3.1-breadboard/design/appendix) |
| Wiring diagram (as built) | `enclosure-v3.1-breadboard` | [`design/diagrams/two_board_wiring_v2_three_power.pdf`](https://github.com/bysunnyliu/arc/blob/enclosure-v3.1-breadboard/design/diagrams/two_board_wiring_v2_three_power.pdf) |
| Enclosure v3.3: Rhino file, STLs, print files, generator | `enclosure-v3.1-breadboard` | [`design/3d/controller_v3_3_compact/`](https://github.com/bysunnyliu/arc/tree/enclosure-v3.1-breadboard/design/3d/controller_v3_3_compact) |
| Pebble shells and generator | `enclosure-v3.1-breadboard` | [`design/3d/pebble/`](https://github.com/bysunnyliu/arc/tree/enclosure-v3.1-breadboard/design/3d/pebble) |
| Controller firmware (CrowPanel) | `crowpanel-pebbles` | [`firmware/controller_crowpanel35_uno_dark_cloud/`](https://github.com/bysunnyliu/arc/tree/crowpanel-pebbles/firmware/controller_crowpanel35_uno_dark_cloud) |
| Switch firmware (UNO) | `crowpanel-pebbles` | [`firmware/uno_switch/`](https://github.com/bysunnyliu/arc/tree/crowpanel-pebbles/firmware/uno_switch) |
| Pebble firmware (XIAO MG24 Sense) | `crowpanel-pebbles` | [`firmware/pebble_mg24/`](https://github.com/bysunnyliu/arc/tree/crowpanel-pebbles/firmware/pebble_mg24) |
| Web app | `web-app` | [branch root](https://github.com/bysunnyliu/arc/tree/web-app) |
| Telemetry archive (Apps Script) | `web-app` | [`cloud/arc_telemetry.gs`](https://github.com/bysunnyliu/arc/blob/web-app/cloud/arc_telemetry.gs) |
| Live dashboard | `gh-pages` | [bysunnyliu.github.io/arc/dashboard.html](https://bysunnyliu.github.io/arc/dashboard.html) |

The other branches (`enclosure-v2`, `enclosure-v3.1*`, `pebble-*`, and so on) are earlier design iterations.

## Build in short

1. Buy the parts in the [BOM](https://github.com/bysunnyliu/arc/blob/enclosure-v3.1-breadboard/design/appendix/BOM.md).
2. Print the enclosure (three files + small-parts plate) and two pebble shells. Settings: appendix section 2.4.
3. Flash the three boards (appendix section 2.4):
   - pebbles: `pebble_mg24.ino`, `PEBBLE_ROLE` 1 on the thigh pebble and 2 on the shin pebble;
   - UNO: `uno_switch.ino`;
   - CrowPanel: `controller_crowpanel35_uno_dark_cloud.ino`, after copying `arc_secrets.example.h` to `arc_secrets.h` and filling it in.
4. Wire the controller following the build order in appendix section 2.2.
5. Calibrate: axis check, mount, zero with the leg straight, threshold check ([CALIBRATION.md](https://github.com/bysunnyliu/arc/blob/enclosure-v3.1-breadboard/design/appendix/CALIBRATION.md)).

**Safety:** the cushion fill is timed, not pressure-controlled. Supervise every fill. This is a breadboard prototype for testing, not for unsupervised clinical use.

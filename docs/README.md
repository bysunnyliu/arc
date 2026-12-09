# arc: technical appendix

**PDF (16 pages: wiring diagram, schematic, power architecture, CAD, pebbles, system figures, physical & environmental resilience, test data, costs, web app and live dashboard, product concept): [arc_technical_appendix.pdf](arc_technical_appendix.pdf)** (source: `arc_technical_appendix.html`).

One page that links every piece of the design package. Repository: [github.com/bysunnyliu/arc](https://github.com/bysunnyliu/arc). Everything is on `main`: CAD in `cad/`, firmware in `firmware/`, the web app and telemetry in `web-app/`, this appendix in `docs/`, test data in `data/`. Older versions are in `previous_iterations/`.

| Part | Where |
|---|---|
| **CAD assemblies** | v3.3 compact enclosure, 156 × 138 × 70 mm: [Rhino assembly (.3dm)](https://github.com/bysunnyliu/arc/blob/main/cad/enclosure_v3.3/arc_controller_enclosure_v3.3_compact.3dm) · [part STLs](https://github.com/bysunnyliu/arc/tree/main/cad/enclosure_v3.3/generator/assembly) · [print files](https://github.com/bysunnyliu/arc/tree/main/cad/enclosure_v3.3/generator/print_three_files) · [parametric generator](https://github.com/bysunnyliu/arc/blob/main/cad/enclosure_v3.3/generator/controller_v3_3.py) · [pebbles](https://github.com/bysunnyliu/arc/tree/main/cad/pebble) |
| **Circuit schematic** | Figure 2 of the PDF (annotated schematic) |
| **Wiring diagram (as built)** | [two-board wiring v2, three power sources (PDF)](https://github.com/bysunnyliu/arc/blob/main/design/wiring/two_board_wiring_v2_three_power.pdf) |
| **Sensor calibration notes** | [CALIBRATION.md](CALIBRATION.md) |
| **Bill of materials** | [BOM.md](BOM.md) · [BOM.csv](BOM.csv) · purchases: [purchases.csv](purchases.csv) |
| **Code** | Controller: [controller_crowpanel35_uno_dark_ble.ino](https://github.com/bysunnyliu/arc/blob/main/firmware/controller_crowpanel35_uno_dark_ble/controller_crowpanel35_uno_dark_ble.ino) · UNO: [uno_switch.ino](https://github.com/bysunnyliu/arc/blob/main/firmware/uno_switch/uno_switch.ino) · Pebbles: [pebble_mg24.ino](https://github.com/bysunnyliu/arc/blob/main/firmware/pebble_mg24/pebble_mg24.ino) · Web app: [branch web-app](https://github.com/bysunnyliu/arc/tree/main/web-app) · Telemetry: [cloud/](https://github.com/bysunnyliu/arc/tree/main/web-app/cloud) |
| **Live dashboard + telemetry archive** | [bysunnyliu.github.io/arc/dashboard.html](https://bysunnyliu.github.io/arc/dashboard.html?src=https%3A%2F%2Fscript.google.com%2Fmacros%2Fs%2FAKfycbxXgp940t9g-RZeeDi746u9COnWxlAFW7c1XFxog8RyUv-Cvps-FbZyGE7cdJ1Bj7wz%2Fexec) (Google Sheet archive, 5-minute rows, CSV download) |

## System in one paragraph

Two Bluetooth IMU pebbles (thigh, shin) send their tilt 10 times a second. A CrowPanel ESP32 3.5" works out the knee angle, counts moves (more than 8° held 2 s), and after a long still stretch fills a calf air cushion through an Arduino UNO, two IRF520 MOSFET modules, a 5 V pump and a 3-way valve, then lets the air out when the person moves or the hold time ends. A web app logs the angle in 5-minute rows and sends them to a Google Sheet, which the live dashboard reads.

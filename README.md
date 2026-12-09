# arc

A knee-movement sensing sleeve with a timed calf air cushion.
- **Sensing:** two wireless IMU "pebbles", on the thigh and the shin, report their tilt over Bluetooth.
- **Control:** a CrowPanel ESP32 touch-screen controller works out the knee angle and counts movements.
- **Stretch:** after a long still period it fills a calf air cushion through an Arduino UNO, two MOSFET modules, a 5 V pump and a 3-way valve.
- **Data:** every 5 minutes of data goes to a Google Sheet that a live dashboard reads.

**Start here: [technical appendix (PDF)](docs/arc_technical_appendix.pdf).** It has the schematic, the wiring, the build order, the enclosure and pebble drawings, the calibration procedure, the test results and the bill of materials.

| Live | |
|---|---|
| Web app | https://bysunnyliu.github.io/arc/ (Bluetooth link to the controller, uploads 5-minute rows) |
| Dashboard | https://bysunnyliu.github.io/arc/dashboard.html |

## Where everything is

Everything final is on `main`, in these folders. Older versions are kept in [`previous_iterations/`](previous_iterations/).

| What | Path |
|---|---|
| Technical appendix, BOM, purchases, calibration notes | [`docs/`](docs/) |
| Test data: archive rows and empirical summary | [`data/`](data/) |
| Enclosure v3.3: Rhino file, STEP assembly, STLs, print files, generator | [`cad/enclosure_v3.3/`](cad/enclosure_v3.3/) |
| Pebble shells and generator | [`cad/pebble/`](cad/pebble/) |
| Controller firmware (CrowPanel, Bluetooth link to the web app; as tested) | [`firmware/controller_crowpanel35_uno_dark_ble/`](firmware/controller_crowpanel35_uno_dark_ble/) |
| Controller firmware, Wi-Fi upload variant | [`firmware/controller_crowpanel35_uno_dark_cloud/`](firmware/controller_crowpanel35_uno_dark_cloud/) |
| Switch firmware (UNO) | [`firmware/uno_switch/`](firmware/uno_switch/) |
| Pebble firmware (XIAO MG24 Sense) | [`firmware/pebble_mg24/`](firmware/pebble_mg24/) |
| Web app, dashboard and telemetry archive (Apps Script) | [`web-app/`](web-app/) |
| Wiring diagram (as built) | [`design/wiring/`](design/wiring/) |
| Brand, concepts, presentation data graphics, photo look, explainer video | [`design/`](design/) |

The live site is served by GitHub Pages from the `gh-pages` branch. After changing `web-app/`, copy it there to publish.

## Build in short

1. Buy the parts in the [BOM](docs/BOM.md). [`purchases.csv`](docs/purchases.csv) has what was actually bought and the costs.
2. Print the enclosure (three files plus the small-parts plate) and two pebble shells. Settings are in appendix section 2.4.
3. Flash the three boards (appendix section 2.4):
   - **Pebbles:** `pebble_mg24.ino`, with `PEBBLE_ROLE` 1 on the thigh pebble and 2 on the shin pebble.
   - **UNO:** `uno_switch.ino`.
   - **CrowPanel:** `controller_crowpanel35_uno_dark_ble.ino`. The `_dark_cloud` variant uploads over Wi-Fi instead: copy `arc_secrets.example.h` to `arc_secrets.h` and fill it in first.
4. Wire the controller following the build order in appendix section 2.2.
5. Calibrate: axis check, mount, zero with the leg straight, threshold check ([CALIBRATION.md](docs/CALIBRATION.md)).
6. Open the [web app](https://bysunnyliu.github.io/arc/) in Chrome or Edge, then go to Sleeve → Connect sleeve (Bluetooth) → **arc-controller**.

**Safety:** the cushion fill is timed, not pressure-controlled. Supervise every fill. This is a breadboard prototype for testing, not for unsupervised clinical use.

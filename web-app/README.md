# arc

Web app for the arc knee sleeve, for people who are bedridden or mostly in bed, whatever the cause (for example dementia, stroke, frailty, or recovery after illness or surgery), and the family and care team around them.

It reminds carers when a change of position is due, tells own moves from moves with help, shows day and night side by side, compares each week with the person's own baseline (drawn as a grey "usual" band), tracks the knee range reached in passive stretches, and gives the family and care team one place to share what they notice and the plan (Communication). Care stages (C1–C3) set by the clinician change the reminders. A short knee check measures how far the knee straightens. Each passive stretch (one cycle of the calf cushion, started by the sleeve after a long still stretch or by the carer from Home) is saved with the knee angle at the start and the angle it reached. The angle log is saved in 5-minute rows for research.

Plain HTML, CSS and JavaScript. No build step, no install.

## Run

```
python serve.py
```

Open http://127.0.0.1:5173 in Chrome or Edge.

## Connect the sleeve

1. Flash the controller with `../firmware/controller_crowpanel35_uno_dark_ble/` (current build; connects over Bluetooth or USB). The first wired sleeve used `../previous_iterations/firmware/airhold1116/airhold1116.ino` on an UNO.
2. In the app: Sleeve → Connect sleeve (USB) → pick the port.
3. No board? Sign in as Dr. Lee → Clinician → Research data → Demo & testing → Simulated Arduino.

## Notes

- All times are US Eastern Time (America/New_York). Night is 22:00–06:00 ET.
- Data is saved in the browser (localStorage and IndexedDB). With the cloud archive set up, the angle log is also sent every minute to a Google Sheet (see below).
- The angle log (one row per 5 minutes) and CSV download are on Clinician → Research data, signed in as Dr. Lee.

## Files

| File | What it does |
|---|---|
| `index.html` | App shell |
| `css/style.css` | Styles |
| `js/store.js` | Saved state, demo people, Eastern Time helpers |
| `js/rules.js` | Care stages, reminder status, day/night and sleep |
| `js/signals.js` | Weekly signals vs the person's own baseline, rest-activity rhythm (IS, IV, RA) |
| `js/comm.js` | Communication tab: one card per week (what changed, noticed, checking with results, plan with reasons), closed weeks in the arc timeline, knee-check schedule |
| `js/cloudsync.js` | Sends the angle log to the Google Sheet archive every minute |
| `dashboard.html`, `js/dashboard.js` | Live dashboard: reads the archive, redraws every minute |
| `cloud/arc_telemetry.gs` | Apps Script for the Google Sheet (stores and serves the rows) |
| `js/device.js` | USB serial link to the sleeve |
| `js/fakeboard.js` | Simulated Arduino |
| `js/anglelog.js` | 5-minute angle log and CSV |
| `js/ui.js` | Shared pieces (icons, knee drawing, sheets) |
| `js/screens.js` | All screens |
| `js/app.js` | Router |
| `serve.py` | Local server without caching |
| `../previous_iterations/firmware/airhold1116/airhold1116.ino` | First wired sleeve (Arduino UNO sketch: two MPU-6050 pods, thigh 0x68 and calf 0x69, pump, valve and LED). The current controller firmware is in `../firmware/`. |

## Wiring (MPU-6050)

| MPU-6050 | UNO |
|---|---|
| VCC | 5V |
| GND | GND |
| SCL | A5 |
| SDA | A4 |
| AD0 | thigh pod: not connected (0x68) · calf pod: 5V (0x69) |

## Live dashboard and telemetry archive

The sleeve's 5-minute rows go from the web app to a Google Sheet (the archive), and `dashboard.html` reads them back, so anyone with the dashboard link sees the same data.

1. Make a Google Sheet, open Extensions -> Apps Script, and paste in `cloud/arc_telemetry.gs` (set-up steps are at the top of that file).
2. In the app, sign in as Dr. Lee -> Clinician -> Research data -> Cloud archive. Enter the /exec URL and the write key.
3. Live dashboard: https://bysunnyliu.github.io/arc/dashboard.html (it reads the arc archive by default; `?src=<another /exec URL>` points it at a different sheet)

Anyone with the /exec URL can read the rows (no names in them). Only the write key can add rows.

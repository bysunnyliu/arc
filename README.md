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

1. Open `firmware/airhold1116/airhold1116.ino` in the Arduino IDE, upload it to the UNO, then close the Serial Monitor.
2. In the app: Sleeve → Connect sleeve (USB) → pick the port.
3. No board? Sign in as Dr. Lee → Clinician → Research data → Demo & testing → Simulated Arduino.

## Notes

- All times are US Eastern Time (America/New_York). Night is 22:00–06:00 ET.
- Data stays in the browser (localStorage and IndexedDB). There is no server.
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
| `js/device.js` | USB serial link to the sleeve |
| `js/fakeboard.js` | Simulated Arduino |
| `js/anglelog.js` | 5-minute angle log and CSV |
| `js/ui.js` | Shared pieces (icons, knee drawing, sheets) |
| `js/screens.js` | All screens |
| `js/app.js` | Router |
| `serve.py` | Local server without caching |
| `firmware/airhold1116/airhold1116.ino` | Arduino UNO sketch: two MPU-6050 pods (thigh 0x68, calf 0x69), pump, valve and LED |

## Wiring (MPU-6050)

| MPU-6050 | UNO |
|---|---|
| VCC | 5V |
| GND | GND |
| SCL | A5 |
| SDA | A4 |
| AD0 | thigh pod: not connected (0x68) · calf pod: 5V (0x69) |

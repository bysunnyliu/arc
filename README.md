# arc

Web app for the arc knee sleeve: reminders to move, guided sessions, history with sleep, care stages (C1–C3), and a 5-minute angle log for the care team.

Plain HTML, CSS and JavaScript. No build step, no install.

## Run

```
python serve.py
```

Open http://127.0.0.1:5173 in Chrome or Edge.

## Connect the sleeve

1. Open `firmware/airhold1114/airhold1114.ino` in the Arduino IDE, upload it to the UNO, then close the Serial Monitor.
2. In the app: Sleeve → Connect sleeve (USB) → pick the port.
3. No board? Sleeve → Run simulated Arduino.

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
| `js/device.js` | USB serial link to the sleeve |
| `js/fakeboard.js` | Simulated Arduino |
| `js/anglelog.js` | 5-minute angle log and CSV |
| `js/ui.js` | Shared pieces (icons, knee drawing, sheets) |
| `js/screens.js` | All screens |
| `js/app.js` | Router |
| `serve.py` | Local server without caching |
| `firmware/airhold1114/airhold1114.ino` | Arduino UNO sketch: two MPU-6050 pods (thigh 0x68, calf 0x69), pump, valve and LED |

## Wiring (MPU-6050)

| MPU-6050 | UNO |
|---|---|
| VCC | 5V |
| GND | GND |
| SCL | A5 |
| SDA | A4 |
| AD0 | thigh pod: not connected (0x68) · calf pod: 5V (0x69) |

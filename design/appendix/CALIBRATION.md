# arc: sensor calibration notes

How the knee angle is measured, how it is zeroed, how a "move" is decided, and how the timed air cushion is set. Values are the ones in the current firmware: `pebble_mg24.ino` (pebbles) and `controller_crowpanel35_uno_dark_ble.ino` (controller; same movement logic as `controller_crowpanel35_uno_dark.ino`, plus the Bluetooth link to the web app and +20 s manual fills), branch `crowpanel-pebbles`.

## 1. Signal chain

| Stage | Where | What happens |
|---|---|---|
| Accelerometer | each pebble (XIAO MG24 Sense, LSM6DS3TR-C) | read at **50 Hz** (`SAMPLE_MS = 20`) |
| Tilt | pebble | `tilt = atan2(a_along, a_z)` in degrees: the pebble's angle to gravity, along the leg |
| Low-pass filter | pebble | `tilt += 0.05 × (new − tilt)` (`SMOOTH = 0.05`): time constant ≈ 0.39 s, 95 % settled in ≈ 1.2 s |
| Motion | pebble | largest gyro magnitude (deg/s) since the last broadcast |
| Broadcast | pebble → controller | Bluetooth LE advert at **10 Hz**, tilt in centidegrees (0.01° steps, ±180°), role 1 = thigh, 2 = shin |
| Knee angle | controller | `knee = (thigh tilt − shin tilt) − zero` |
| Dropout | controller | a pebble not heard for **2 s** (`PEBBLE_TIMEOUT_MS`) makes the knee angle invalid; no moves are counted and no fill starts |

Knee angle is degrees of bend from the zeroed (straight) position: 0° straight, larger = more bent.

## 2. Pebble set-up (once per pebble)

1. Upload `pebble_mg24.ino` with `PEBBLE_ROLE 1` to the thigh pebble and `2` to the shin pebble.
2. **Axis check:** open the Serial Monitor (115200) and tilt the pebble along the leg. `tilt:` should change by about the same angle. If it barely changes, set `AXIS_ALONG_LEG = 1` (Y instead of X) and upload again.
3. Mount: thigh pebble on the front of the thigh, shin pebble on the front of the shin, both with the same axis pointing along the leg. Strap firmly; a pebble that slides changes the zero.

## 3. Zero (every time the pebbles go on)

- **When:** at boot, or hold the power button for **3 s**, or send `c` over serial.
- **How:** the leg lies straight and still. The controller waits **3 s**, then stores `zero = thigh tilt − shin tilt`. If a pebble is missing it keeps waiting (rechecks every 1 s) and the screen says "setting zero".
- Because both pebbles see the same gravity, only their **difference** matters: a bed that is tilted or a patient lying at an incline does not change the knee angle.

## 4. Movement rule

A move is counted when the knee angle has moved **more than 8°** (`MOVE_THRESHOLD_DEG`) from the angle at the last move and **stays** moved for **2 s** (`MOVE_HOLD_MS`).

- Ignored while the pump runs and for **2 s** after it stops (`SETTLE_MS`), so the cushion lifting the calf is not counted as the person moving.
- The 2 s hold also rejects short spikes (a cough, a bump to the bed).

**Calibrating the threshold** (web app → Clinician → Research data → Movement rule):
1. Pebbles on, leg still, for 10 s. Read "Jitter now (last 10 s)": the spread from lowest to highest angle.
2. Set the change to **at least 1.5 × the jitter**, and above small twitches. 8° is the default.
3. If you change it, change `MOVE_THRESHOLD_DEG` / `MOVE_HOLD_MS` in the sketch too (the web app shows a reminder).

## 5. Air cushion timing (no pressure sensor yet)

| Setting | Value | Meaning |
|---|---|---|
| `INFLATE_MS` | 20 s | total pump time for one full cushion, counted from the last full vent. A fill tops up: it pumps only the time still missing |
| `MAX_PUMP_MS` | 45 s | hard cap on pump time between full vents |
| `DEFLATE_MS` | 15 s | valve open time for a full vent |
| Auto fill | still for 5 s (demo) / 120 min (real) | knee still this long → fill |
| Max hold | 30 s (demo) / 20 min (real) | air out after this, unless filled by hand |

**Why 20 s:** set from wearing tests (Dec 6): with the cushion worn under the calf, 20 s of pumping lifted the calf enough to give the knee a stretch. The first firmware value was 30 s.

**Re-calibrating `INFLATE_MS` on a new cushion or pump:** vent fully, then fill while timing until the cushion lifts the calf to the wanted stretch; use that time. Supervise every fill until a pressure relief valve or pressure sensor is fitted.

## 6. Accuracy check (to do, record here)

Lay the leg (or a hinged test rig) at known angles measured with a goniometer, after zeroing straight. Read the knee angle on the screen after 3 s.

| Goniometer | arc reading | Error |
|---|---|---|
| 0° | | |
| 30° | | |
| 60° | | |
| 90° | | |

**The goniometer check has not been done yet.** Also repeat the still-leg jitter (section 4, step 1) on the current pebbles.

### Done so far

- **Resting jitter (Nov 15–16):** first sleeve (MPU-6050, smoothing 0.2) wandered about ±2–3° with the leg still; the 3° rule counted it as moves. Changed to smoothing 0.05, sensor low-pass 10 Hz, more than 8° held 2 s.
- **UNO sleeve session (Nov 15):** 5 moves (8°, −6°, −42°, −7°, 73°) and 3 presses of "I repositioned them" (14°) recorded by the web app; in the archive as device `uno-test`. The negative readings mean the zero was most likely not taken with the leg straight.
- **Wearing test (Dec 6):** 20 s fill gives a stretch (section 5).

## 7. Known limits

- Tilt comes from gravity: it is correct when the leg bends in a vertical plane. If the leg rolls a lot about its own axis (lying on the side), the angle reads low.
- Fast motion adds acceleration on top of gravity; the 0.05 filter and the 2 s hold keep this from counting as a move, but the angle lags real motion by about 1 s.
- A pebble that slips under its strap changes the zero: re-zero after re-strapping.
- The cushion is timed, not pressure-controlled (section 5).

## 8. What the archive stores

The web app folds every reading (up to 20 a second) into **5-minute rows**: knee average, lowest, highest; thigh and calf tilt averages; moves; cushion state; day / night; care stage. These rows go to the Google Sheet archive and the live dashboard (`cloud/arc_telemetry.gs` on branch `web-app`).

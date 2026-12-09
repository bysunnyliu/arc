/*
   ARC PEBBLE — Seeed Studio XIAO MG24 Sense (Silicon Labs EFR32MG24)

   Reads the on-board 6-axis IMU (LSM6DS3TR-C), works out the pebble's tilt along the leg
   exactly like airhold1116.ino did with the MPU-6050 (atan2(along-leg axis, Z), smoothed),
   and broadcasts it over Bluetooth ~10 times per second. The controller
   (firmware/controller_crowpanel35) listens for both pebbles; no pairing needed.

   >>> Before uploading, set PEBBLE_ROLE: 1 for the THIGH pebble, 2 for the SHIN pebble. <<<

   Arduino IDE
     Boards Manager URL: https://siliconlabs.github.io/arduino/package_arduinosilabs_index.json
     Board: "Seeed Studio XIAO MG24 (Sense)"      Tools > Protocol stack: "BLE (Silabs)"
     Library: Seeed Arduino LSM6DS3
     Serial Monitor: 115200 baud (prints the tilt, handy for checking the axis)
*/

#include <Wire.h>
#include <LSM6DS3.h>

#ifndef ARDUINO_SILABS_STACK_BLE_SILABS
#error "Select 'BLE (Silabs)' in Tools > Protocol stack."
#endif

// ---------------- Settings ----------------
#define PEBBLE_ROLE 1                 // THIGH pebble (this file is the thigh copy of pebble_mg24.ino)
const uint8_t AXIS_ALONG_LEG = 0;     // 0 = X, 1 = Y: the axis that points along the leg (same idea as the UNO sketch)
const float SMOOTH = 0.05;            // same low-pass as airhold1116.ino (about 1 s at 50 Hz)
const unsigned long SAMPLE_MS = 20;   // 50 Hz IMU sampling
const unsigned long ADVERT_MS = 100;  // broadcast update rate (10 Hz)

// Must match controller_crowpanel35.ino
const uint16_t ARC_COMPANY_ID = 0xFFFF;   // Bluetooth SIG "testing" company id

// ---------------- IMU ----------------
LSM6DS3 imu(I2C_MODE, 0x6A);
bool imuOK = false;
float tilt = 0;          // smoothed tilt, degrees
float motionPeak = 0;    // largest gyro magnitude since the last broadcast, deg/s
bool tiltStarted = false;

float readTilt() {
  float ax = imu.readFloatAccelX(), ay = imu.readFloatAccelY(), az = imu.readFloatAccelZ();
  float along = (AXIS_ALONG_LEG == 0) ? ax : ay;
  return atan2f(along, az) * 57.2958f;
}

// ---------------- Bluetooth (Silicon Labs stack) ----------------
static uint8_t advHandle = 0xff;
static volatile bool advReady = false;
uint8_t seq = 0;

// Advertising packet: Flags + Manufacturer data + short name ("arc-T" / "arc-S").
// Manufacturer data payload: 'A' 'R' version role seq tilt_lo tilt_hi motion flags
size_t buildAdvert(uint8_t* p) {
  size_t i = 0;
  p[i++] = 2; p[i++] = 0x01; p[i++] = 0x06;                 // Flags: LE general discoverable, no BR/EDR
  int16_t centi = (int16_t)constrain(lroundf(tilt * 100.0f), -18000, 18000);
  uint8_t motion = (uint8_t)constrain(lroundf(motionPeak), 0, 255);
  p[i++] = 12; p[i++] = 0xFF;                                // Manufacturer specific data, 11 bytes follow
  p[i++] = ARC_COMPANY_ID & 0xFF; p[i++] = ARC_COMPANY_ID >> 8;
  p[i++] = 'A'; p[i++] = 'R'; p[i++] = 1; p[i++] = PEBBLE_ROLE; p[i++] = seq;
  p[i++] = centi & 0xFF; p[i++] = (centi >> 8) & 0xFF;
  p[i++] = motion; p[i++] = imuOK ? 0x01 : 0x00;
  const char* name = PEBBLE_ROLE == 1 ? "arc-T" : "arc-S";
  p[i++] = 6; p[i++] = 0x09;                                 // Complete local name
  for (int k = 0; k < 5; k++) p[i++] = name[k];
  return i;                                                  // 3 + 13 + 7 = 23 bytes (max 31)
}

void sl_bt_on_event(sl_bt_msg_t* evt) {
  switch (SL_BT_MSG_ID(evt->header)) {
    case sl_bt_evt_system_boot_id: {
      // Do not call any stack command before this boot event.
      sl_status_t sc = sl_bt_advertiser_create_set(&advHandle);
      if (sc != SL_STATUS_OK) { Serial.print("create_set failed 0x"); Serial.println(sc, HEX); break; }
      sl_bt_advertiser_set_timing(advHandle, 128, 160, 0, 0);   // 80-100 ms (units of 0.625 ms)
      uint8_t data[31]; size_t n = buildAdvert(data);
      sl_bt_legacy_advertiser_set_data(advHandle, sl_bt_advertiser_advertising_data_packet, n, data);
      sc = sl_bt_legacy_advertiser_start(advHandle, sl_bt_legacy_advertiser_non_connectable);
      if (sc != SL_STATUS_OK) { Serial.print("advertiser_start failed 0x"); Serial.println(sc, HEX); break; }
      advReady = true;
      Serial.println("Bluetooth: broadcasting");
      break;
    }
    default:
      break;
  }
}

// ---------------- Setup / loop ----------------
unsigned long lastSample = 0, lastAdvert = 0, lastPrint = 0;

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LED_BUILTIN_INACTIVE);

  pinMode(PD5, OUTPUT);              // IMU power enable on the XIAO MG24 Sense
  digitalWrite(PD5, HIGH);
  delay(300);
  imuOK = (imu.begin() == 0);
  if (imuOK) { tilt = readTilt(); tiltStarted = true; }

  Serial.print("ARC pebble, role ");
  Serial.println(PEBBLE_ROLE == 1 ? "THIGH" : "SHIN");
  Serial.println(imuOK ? "IMU OK" : "IMU NOT FOUND (check PD5 power / library)");
}

void loop() {
  unsigned long now = millis();

  if (imuOK && now - lastSample >= SAMPLE_MS) {
    lastSample = now;
    float t = readTilt();
    if (!isnan(t)) tilt += SMOOTH * (t - tilt);
    float gx = imu.readFloatGyroX(), gy = imu.readFloatGyroY(), gz = imu.readFloatGyroZ();
    float g = sqrtf(gx * gx + gy * gy + gz * gz);
    if (g > motionPeak) motionPeak = g;
  }

  if (advReady && now - lastAdvert >= ADVERT_MS) {
    lastAdvert = now;
    seq++;
    uint8_t data[31]; size_t n = buildAdvert(data);
    sl_bt_legacy_advertiser_set_data(advHandle, sl_bt_advertiser_advertising_data_packet, n, data);
    motionPeak = 0;
  }

  // LED: slow blink = broadcasting, fast blink = IMU problem
  unsigned long period = imuOK ? 1000 : 200;
  digitalWrite(LED_BUILTIN, (now % period) < 60 ? LED_BUILTIN_ACTIVE : LED_BUILTIN_INACTIVE);

  if (now - lastPrint >= 250) {
    lastPrint = now;
    Serial.print("tilt:"); Serial.print(tilt, 1);
    Serial.print(",motion:"); Serial.println(motionPeak, 0);
  }
}

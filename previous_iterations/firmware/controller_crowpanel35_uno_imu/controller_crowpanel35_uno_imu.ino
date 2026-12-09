/*
   ARC CONTROLLER (wired IMU) — CrowPanel ESP32 3.5" HMI + Arduino UNO switch

   Same as controller_crowpanel35_uno.ino, but the knee angle comes from two WIRED
   MPU-6050 boards (GY-521, like airhold1116.ino) instead of the Bluetooth pebbles.

   Wiring
     I2C socket (IO21_SCL, IO22_SDA, 3V3, GND) -> both IMUs, side by side on the breadboard:
       3V3 -> both VCC   GND -> both GND   IO21 -> both SCL   IO22 -> both SDA
       Thigh IMU AD0 -> nothing (address 0x68)   Shin IMU AD0 -> 3V3 (address 0x69)
     GPIO_D socket (IO25, IO32, 3V3, GND):
       IO25 -> UNO D10 (commands, 9600 baud)   IO32 -> inflate button -> GND
       GND  -> GND rail                        3V3  -> nothing (tape it)
     UNO: firmware/uno_switch, unchanged (D3 pump MOS SIG, D4 valve MOS SIG).
   There is no power button in this version (no pin left): reset re-zeroes, 'c' re-zeroes.

   Arduino IDE
     Board: "ESP32 Wrover Module" (esp32 by Espressif)
     Library: LovyanGFX
     Serial Monitor: 115200 baud
*/

#include <Wire.h>
#define LGFX_USE_V1
#include <LovyanGFX.hpp>

// Declared up here so the Arduino IDE's auto-generated prototypes can see it.
enum AirState { AIR_EMPTY, AIR_PUMP_ON, AIR_PUMP_OFF, AIR_DEFLATING };

#define SCREEN_ROTATION 0    // 0 = portrait, USB-C edge down. Try 2 if the image is upside down.

// ---------------- Pins ----------------
const int PIN_SDA = 22, PIN_SCL = 21;     // I2C socket: IO22 = SDA, IO21 = SCL
const int PIN_UNO_TX = 25;                // GPIO_D: IO25 -> UNO D10
const int PIN_INFLATE_BTN = 32;           // GPIO_D: IO32 -> button -> GND

// ---------------- IMUs (same as airhold1116.ino) ----------------
const uint8_t ROLE_THIGH = 1, ROLE_SHIN = 2;
const uint8_t ADDR_THIGH = 0x68, ADDR_SHIN = 0x69;
const uint8_t AXIS_ALONG_LEG = 0;         // 0 = X, 1 = Y axis runs along the leg
const float SMOOTH = 0.05;                // low-pass on the tilt (about 1 s at 50 Hz)

// ---------------- Behaviour (same values as airhold1116.ino) ----------------
const float MOVE_THRESHOLD_DEG = 8.0;
const unsigned long MOVE_HOLD_MS = 2000;
const unsigned long INFLATE_MS = 30000;      // timed fill (no pressure sensor): calibrate on the real cushion
const unsigned long DEFLATE_MS = 15000;      // vent time (valve open)
const unsigned long MAX_PUMP_MS = 45000;     // hard cap on pump time since the last full vent
const unsigned long SETTLE_MS = 2000;
const unsigned long DEMO_YELLOW = 5000UL, DEMO_RED = 10000UL, DEMO_MAX_HOLD = 30000UL;
const unsigned long REAL_YELLOW = 90UL * 60000UL, REAL_RED = 120UL * 60000UL, REAL_MAX_HOLD = 20UL * 60000UL;
bool demoTiming = true;

// Gauge scale (degrees of knee bend shown on the arc)
const float GAUGE_MIN = -10, GAUGE_MAX = 140;

// ---------------- Display (ILI9488, SPI) ----------------
class LGFX : public lgfx::LGFX_Device {
  lgfx::Panel_ILI9488 _panel;
  lgfx::Bus_SPI _bus;
  lgfx::Light_PWM _light;
 public:
  LGFX() {
    {
      auto cfg = _bus.config();
      cfg.spi_host = HSPI_HOST;
      cfg.spi_mode = 0;
      cfg.freq_write = 27000000;
      cfg.freq_read = 16000000;
      cfg.spi_3wire = false;
      cfg.use_lock = true;
      cfg.dma_channel = SPI_DMA_CH_AUTO;
      cfg.pin_sclk = 14;
      cfg.pin_mosi = 13;
      cfg.pin_miso = -1;
      cfg.pin_dc = 2;
      _bus.config(cfg);
      _panel.setBus(&_bus);
    }
    {
      auto cfg = _panel.config();
      cfg.pin_cs = 15;
      cfg.pin_rst = -1;
      cfg.pin_busy = -1;
      cfg.panel_width = 320;
      cfg.panel_height = 480;
      cfg.offset_x = 0;
      cfg.offset_y = 0;
      cfg.offset_rotation = 0;
      cfg.readable = false;
      cfg.invert = false;
      cfg.rgb_order = false;
      cfg.dlen_16bit = false;
      cfg.bus_shared = false;
      _panel.config(cfg);
    }
    {
      auto cfg = _light.config();
      cfg.pin_bl = 27;
      cfg.invert = false;
      cfg.freq = 44100;
      cfg.pwm_channel = 7;
      _light.config(cfg);
      _panel.setLight(&_light);
    }
    setPanel(&_panel);
  }
};
LGFX tft;
LGFX_Sprite gaugeSpr(&tft), romSpr(&tft), footSpr(&tft), headSpr(&tft);

// Arc palette
uint16_t C_BG, C_INK, C_MUTED, C_GREEN, C_MINT, C_TRACK, C_CARD, C_YELLOW, C_RED, C_BLUE;
uint16_t rgb(uint32_t hex) { return tft.color565((hex >> 16) & 0xFF, (hex >> 8) & 0xFF, hex & 0xFF); }

// ---------------- Knee state (logic from airhold1116.ino) ----------------
float thighTilt = 0, shinTilt = 0, kneeZero = 0, kneeAngle = 0, lastMoveAngle = 0;
bool thighOK = false, shinOK = false, thighStarted = false, shinStarted = false;
bool kneeValid = false, zeroed = false, calibrating = false;
unsigned long calibrateUntil = 0, moveCandidateMs = 0, lastImuRetry = 0;
float romMin = NAN, romMax = NAN;

AirState air = AIR_DEFLATING;
unsigned long airStateStart = 0, lastMoveMs = 0, lastPrint = 0, lastSample = 0;
unsigned long pumpOnSince = 0, pumpMsSinceVent = 0;
bool armed = true, plotterMode = false, manualControlActive = false, fillAfterVent = false;
bool pumpCmd = false, valveCmd = false;   // what the UNO should switch

bool imuFresh(uint8_t role) { return role == ROLE_THIGH ? thighOK : shinOK; }

const char* airName(AirState s) {
  switch (s) {
    case AIR_EMPTY: return "EMPTY";
    case AIR_PUMP_ON: return "PUMP_ON";
    case AIR_PUMP_OFF: return "AIR_HOLD";
    case AIR_DEFLATING: return "DEFLATING";
  }
  return "?";
}
const char* airLabel(AirState s) {
  switch (s) {
    case AIR_EMPTY: return "Empty";
    case AIR_PUMP_ON: return "Filling";
    case AIR_PUMP_OFF: return "Holding";
    case AIR_DEFLATING: return "Letting air out";
  }
  return "?";
}
unsigned long yellowAfter() { return demoTiming ? DEMO_YELLOW : REAL_YELLOW; }
unsigned long redAfter() { return demoTiming ? DEMO_RED : REAL_RED; }
unsigned long maxHold() { return demoTiming ? DEMO_MAX_HOLD : REAL_MAX_HOLD; }

// ---------------- Outputs (through the UNO) ----------------
// One character: '0' all off, '1' pump on, '2' valve on. The UNO turns both off
// if nothing arrives for 3 s, so loop() repeats it every 200 ms.
void sendUno() { Serial2.write(pumpCmd ? '1' : (valveCmd ? '2' : '0')); }

void setPump(bool on) {
  if (on && pumpOnSince == 0) pumpOnSince = millis();
  if (!on && pumpOnSince) { pumpMsSinceVent += millis() - pumpOnSince; pumpOnSince = 0; }
  pumpCmd = on;
  sendUno();
}
// Valve: unpowered = pump -> cushion (holds air), powered = cushion -> exhaust (vent).
void setValveVent(bool vent) {
  valveCmd = vent;
  sendUno();
}

void enterAir(AirState s) {
  switch (s) {
    case AIR_PUMP_ON:   setValveVent(false); setPump(true); armed = false; break;
    case AIR_PUMP_OFF:  setPump(false); setValveVent(false); lastMoveAngle = kneeAngle; break;
    case AIR_DEFLATING: setPump(false); setValveVent(true); break;
    case AIR_EMPTY:     setPump(false); setValveVent(false); manualControlActive = false; break;
  }
  air = s;
  airStateStart = millis();
  if (!plotterMode) { Serial.print(F("Air State -> ")); Serial.println(airName(s)); }
}

// Every fill starts from empty (no pressure sensor): vent first, then pump a fixed time.
void requestFill(bool manual) {
  manualControlActive = manual;
  if (air == AIR_EMPTY && pumpMsSinceVent == 0) { enterAir(AIR_PUMP_ON); return; }
  fillAfterVent = true;
  enterAir(AIR_DEFLATING);
}

// ---------------- IMU helpers (from airhold1116.ino) ----------------
bool imuWrite(uint8_t addr, uint8_t reg, uint8_t val) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.write(val);
  return Wire.endTransmission() == 0;
}

bool imuInit(uint8_t addr) {
  if (!imuWrite(addr, 0x6B, 0x00)) return false;   // wake up
  imuWrite(addr, 0x1A, 0x05);                      // on-chip low-pass ~10 Hz
  imuWrite(addr, 0x1C, 0x00);                      // +-2 g
  return true;
}

float imuTilt(uint8_t addr) {
  Wire.beginTransmission(addr);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return NAN;
  if (Wire.requestFrom(addr, (uint8_t)6) != 6) return NAN;
  int16_t ax = (Wire.read() << 8) | Wire.read();
  int16_t ay = (Wire.read() << 8) | Wire.read();
  int16_t az = (Wire.read() << 8) | Wire.read();
  float along = (AXIS_ALONG_LEG == 0) ? ax : ay;
  return atan2f(along, (float)az) * 57.2958f;
}

// Reads one IMU into its smoothed tilt. A failed read marks it lost; it is retried every 2 s.
void readOne(uint8_t addr, bool& ok, bool& started, float& tilt) {
  if (!ok) return;
  float t = imuTilt(addr);
  if (isnan(t)) { ok = false; started = false; return; }
  if (!started) { tilt = t; started = true; }      // start at a real reading, not 0
  else tilt += SMOOTH * (t - tilt);
}

void readIMUs() {
  if ((!thighOK || !shinOK) && millis() - lastImuRetry >= 2000) {
    lastImuRetry = millis();
    if (!thighOK) thighOK = imuInit(ADDR_THIGH);
    if (!shinOK) shinOK = imuInit(ADDR_SHIN);
  }
  readOne(ADDR_THIGH, thighOK, thighStarted, thighTilt);
  readOne(ADDR_SHIN, shinOK, shinStarted, shinTilt);
  kneeValid = thighOK && shinOK && zeroed;
  if (thighOK && shinOK) kneeAngle = (thighTilt - shinTilt) - kneeZero;
}

void startCalibration() {        // keep the leg straight for 3 s
  calibrating = true;
  calibrateUntil = millis() + 3000;
}

void resetROM() { romMin = romMax = NAN; }

// ---------------- Screen ----------------
float gaugePos(float v) {          // knee value -> arc angle (180 = left end, 360 = right end)
  v = constrain(v, GAUGE_MIN, GAUGE_MAX);
  return 180.0f + (v - GAUGE_MIN) / (GAUGE_MAX - GAUGE_MIN) * 180.0f;
}

void drawHeader() {
  headSpr.fillSprite(C_BG);
  headSpr.setTextColor(C_INK);
  headSpr.setFont(&fonts::FreeSansBold18pt7b);
  headSpr.setTextDatum(middle_left);
  headSpr.drawString("arc", 16, 26);
  const char* names[2] = {"thigh", "shin"};
  for (int i = 0; i < 2; i++) {
    bool ok = imuFresh(i == 0 ? ROLE_THIGH : ROLE_SHIN);
    int x = 196 + i * 64;
    headSpr.fillCircle(x, 26, 6, ok ? C_GREEN : C_TRACK);
    headSpr.setFont(&fonts::FreeSans9pt7b);
    headSpr.setTextColor(ok ? C_INK : C_MUTED);
    headSpr.drawString(names[i], x + 10, 27);
  }
  headSpr.pushSprite(0, 0);
}

void drawGauge() {
  const int cx = 160, cy = 196, r1 = 140, r0 = 112;
  gaugeSpr.fillSprite(C_BG);
  gaugeSpr.fillArc(cx, cy, r0, r1, 180, 360, C_TRACK);
  if (!isnan(romMin) && !isnan(romMax)) {
    float a0 = gaugePos(romMin), a1 = gaugePos(romMax);
    if (a1 - a0 < 1.5f) a1 = a0 + 1.5f;
    gaugeSpr.fillArc(cx, cy, r0, r1, a0, a1, C_MINT);
  }
  gaugeSpr.setFont(&fonts::FreeSans9pt7b);
  gaugeSpr.setTextColor(C_MUTED);
  gaugeSpr.setTextDatum(middle_center);
  for (int v = 0; v <= 120; v += 30) {
    float a = gaugePos(v) * DEG_TO_RAD;
    gaugeSpr.drawLine(cx + cosf(a) * (r1 + 2), cy + sinf(a) * (r1 + 2), cx + cosf(a) * (r1 + 8), cy + sinf(a) * (r1 + 8), C_MUTED);
    char b[8]; snprintf(b, sizeof b, "%d", v);
    gaugeSpr.drawString(b, cx + cosf(a) * (r1 + 20), cy + sinf(a) * (r1 + 18));
  }
  gaugeSpr.setTextDatum(middle_center);
  if (calibrating) {
    gaugeSpr.setTextColor(C_INK);
    gaugeSpr.setFont(&fonts::FreeSansBold12pt7b);
    gaugeSpr.drawString("Keep the leg straight", cx, cy - 46);
    gaugeSpr.setFont(&fonts::FreeSans9pt7b);
    gaugeSpr.setTextColor(C_MUTED);
    gaugeSpr.drawString("setting zero...", cx, cy - 18);
  } else if (kneeValid) {
    float a = gaugePos(kneeAngle);
    gaugeSpr.fillArc(cx, cy, r0 - 6, r1 + 6, a - 1.6f, a + 1.6f, C_INK);
    float ar = a * DEG_TO_RAD;
    gaugeSpr.fillCircle(cx + cosf(ar) * (r0 + r1) / 2, cy + sinf(ar) * (r0 + r1) / 2, 9, C_INK);
    gaugeSpr.fillCircle(cx + cosf(ar) * (r0 + r1) / 2, cy + sinf(ar) * (r0 + r1) / 2, 4, C_BG);
    char b[12]; snprintf(b, sizeof b, "%.0f", kneeAngle);
    gaugeSpr.setTextColor(C_INK);
    gaugeSpr.setFont(&fonts::FreeSansBold24pt7b);
    gaugeSpr.setTextSize(1.6f);
    gaugeSpr.drawString(b, cx, cy - 44);
    gaugeSpr.setTextSize(1);
    gaugeSpr.setFont(&fonts::FreeSans12pt7b);
    gaugeSpr.setTextColor(C_MUTED);
    gaugeSpr.drawString("knee angle (deg)", cx, cy - 4);
  } else {
    gaugeSpr.setTextColor(C_MUTED);
    gaugeSpr.setFont(&fonts::FreeSansBold12pt7b);
    const char* msg = (!thighOK && !shinOK) ? "Both IMUs not found" : (!thighOK ? "Thigh IMU not found" : "Shin IMU not found");
    gaugeSpr.drawString(msg, cx, cy - 40);
    gaugeSpr.setFont(&fonts::FreeSans9pt7b);
    gaugeSpr.drawString("check VCC, GND, SCL, SDA", cx, cy - 14);
  }
  gaugeSpr.pushSprite(0, 52);
}

void drawROM() {
  romSpr.fillSprite(C_BG);
  romSpr.fillRoundRect(12, 4, 296, 78, 14, C_CARD);
  romSpr.setTextDatum(top_left);
  romSpr.setFont(&fonts::FreeSans9pt7b);
  romSpr.setTextColor(C_MUTED);
  romSpr.drawString("RANGE OF MOTION", 28, 14);
  romSpr.setTextColor(C_INK);
  romSpr.setFont(&fonts::FreeSansBold24pt7b);
  char b[24];
  if (!isnan(romMin)) snprintf(b, sizeof b, "%.0f", romMax - romMin); else snprintf(b, sizeof b, "--");
  romSpr.drawString(b, 28, 36);
  romSpr.setTextDatum(top_right);
  romSpr.setFont(&fonts::FreeSans12pt7b);
  if (!isnan(romMin)) {
    snprintf(b, sizeof b, "min %.0f", romMin); romSpr.drawString(b, 292, 18);
    snprintf(b, sizeof b, "max %.0f", romMax); romSpr.drawString(b, 292, 48);
  } else {
    romSpr.setTextColor(C_MUTED); romSpr.drawString("move the knee", 292, 34);
  }
  romSpr.pushSprite(0, 300);
}

void fmtAgo(char* b, size_t n, unsigned long ms) {
  unsigned long s = ms / 1000;
  if (s < 60) snprintf(b, n, "%lus ago", s);
  else if (s < 3600) snprintf(b, n, "%lum ago", s / 60);
  else snprintf(b, n, "%luh %lum ago", s / 3600, (s / 60) % 60);
}

void drawFooter() {
  footSpr.fillSprite(C_BG);
  unsigned long still = millis() - lastMoveMs;
  uint16_t stateCol = air == AIR_DEFLATING ? C_BLUE : (still >= redAfter() ? C_RED : (still >= yellowAfter() ? C_YELLOW : C_GREEN));
  footSpr.fillRoundRect(12, 4, 144, 86, 14, C_CARD);
  footSpr.fillCircle(30, 24, 6, stateCol);
  footSpr.setTextDatum(top_left);
  footSpr.setFont(&fonts::FreeSans9pt7b);
  footSpr.setTextColor(C_MUTED);
  footSpr.drawString("LAST MOVED", 42, 16);
  char b[24]; fmtAgo(b, sizeof b, still);
  footSpr.setTextColor(C_INK);
  footSpr.setFont(&fonts::FreeSansBold12pt7b);
  footSpr.drawString(b, 24, 46);
  footSpr.fillRoundRect(164, 4, 144, 86, 14, C_CARD);
  footSpr.setFont(&fonts::FreeSans9pt7b);
  footSpr.setTextColor(C_MUTED);
  footSpr.drawString("AIR", 176, 16);
  footSpr.setTextColor(C_INK);
  footSpr.setFont(&fonts::FreeSansBold12pt7b);
  footSpr.drawString(airLabel(air), 176, 40);
  footSpr.setFont(&fonts::FreeSans9pt7b);
  footSpr.setTextColor(C_MUTED);
  footSpr.drawString(demoTiming ? "demo timing" : "real timing", 176, 66);
  footSpr.pushSprite(0, 388);
}

// ---------------- Serial (same protocol as airhold1116.ino) ----------------
void printHelp() {
  Serial.println(F("i inflate & hold | d deflate now | b re-arm | p pump test | o valve test"));
  Serial.println(F("c re-zero | r reset range | t demo/real timing | v text/plotter | s status | ? help"));
}

void printPods() {   // same lines as airhold1116.ino, read by the web app
  Serial.print(F("Thigh IMU 0x68: ")); Serial.println(thighOK ? F("OK") : F("NOT FOUND"));
  Serial.print(F("Shin IMU 0x69: "));  Serial.println(shinOK ? F("OK") : F("NOT FOUND"));
}

void handleCommand(char cmd) {
  switch (cmd) {
    case 'i': if (air != AIR_PUMP_ON) requestFill(true); break;
    case 'd': manualControlActive = false; fillAfterVent = false; enterAir(AIR_DEFLATING); break;
    case 'b': armed = true; lastMoveMs = millis(); Serial.println(F("Re-armed. Timer reset.")); break;
    case 'p':
      if (air == AIR_PUMP_ON) break;
      Serial.println(F("Pump test: ON for 1 s"));
      setValveVent(false); setPump(true); delay(1000); enterAir(AIR_PUMP_OFF);
      break;
    case 'o':
      if (air == AIR_PUMP_ON) { Serial.println(F("Busy. Pump is currently ON.")); break; }
      Serial.println(F("Valve click test (ON 2 s)"));
      setPump(false); setValveVent(true); delay(2000); enterAir(AIR_EMPTY);
      break;
    case 'c': startCalibration(); Serial.println(F("Re-zeroing: keep the leg straight for 3 s.")); break;
    case 'r': resetROM(); Serial.println(F("Range of motion reset.")); break;
    case 't':
      demoTiming = !demoTiming; lastMoveMs = millis();
      Serial.println(demoTiming ? F("DEMO timing (seconds)") : F("REAL timing (minutes)"));
      break;
    case 'v': plotterMode = !plotterMode; break;
    case 's':
      Serial.print(F("knee ")); Serial.print(kneeAngle, 1);
      Serial.print(F(" | still s ")); Serial.print((millis() - lastMoveMs) / 1000);
      Serial.print(F(" | air ")); Serial.print(airName(air));
      Serial.print(F(" | armed ")); Serial.print(armed ? F("yes") : F("no"));
      Serial.print(F(" | range ")); Serial.println(isnan(romMin) ? 0.0f : romMax - romMin, 1);
      printPods();
      break;
    case '?': printHelp(); break;
    default: break;
  }
}

// ---------------- Inflate button ----------------
bool lastInf = true;
void readButtons() {
  bool f = digitalRead(PIN_INFLATE_BTN);
  if (lastInf && !f && air != AIR_PUMP_ON) requestFill(true);
  lastInf = f;
}

// ---------------- Setup ----------------
void setup() {
  Serial.begin(115200);
  delay(200);

  tft.init();
  tft.setRotation(SCREEN_ROTATION);
  tft.setBrightness(200);
  C_BG = rgb(0xF6F5F2); C_INK = rgb(0x163F33); C_MUTED = rgb(0x6B7F77); C_GREEN = rgb(0x2FA58A);
  C_MINT = rgb(0x9BE3C3); C_TRACK = rgb(0xDCDDD8); C_CARD = rgb(0xEDEBE6); C_YELLOW = rgb(0xE8A93A);
  C_RED = rgb(0xD7263D); C_BLUE = rgb(0x3466D6);
  for (LGFX_Sprite* s : {&gaugeSpr, &romSpr, &footSpr, &headSpr}) { s->setPsram(true); s->setColorDepth(16); }
  headSpr.createSprite(320, 52);
  gaugeSpr.createSprite(320, 246);
  romSpr.createSprite(320, 86);
  footSpr.createSprite(320, 92);
  tft.fillScreen(C_BG);

  // UNO link: transmit only. RX = -1 (no receive pin, nothing comes back from the UNO).
  Serial2.begin(9600, SERIAL_8N1, -1, PIN_UNO_TX);
  pinMode(PIN_INFLATE_BTN, INPUT_PULLUP);
  sendUno();

  Wire.begin(PIN_SDA, PIN_SCL);
  Wire.setClock(100000);
  Wire.setTimeOut(20);              // ms: a loose wire must not freeze the screen
  thighOK = imuInit(ADDR_THIGH);
  shinOK = imuInit(ADDR_SHIN);

  Serial.println(F("\nBooting ARC controller (CrowPanel 3.5\", wired IMUs, UNO switch)"));
  printPods();

  startCalibration();
  lastMoveMs = millis();
  enterAir(AIR_DEFLATING);
  Serial.println(F("Venting after boot reset (15 s). Keep leg straight."));
  printHelp();
}

// ---------------- Main loop ----------------
bool lastThighOK = false, lastShinOK = false;
unsigned long lastDraw = 0, lastSlowDraw = 0, lastPodsPrint = 0, lastUnoSend = 0;

void loop() {
  unsigned long now = millis();
  while (Serial.available()) handleCommand(Serial.read());
  readButtons();
  if (now - lastUnoSend >= 200) { lastUnoSend = now; sendUno(); }

  if (now - lastSample >= 20) {
    lastSample = now;
    readIMUs();

    // IMU came or went (or every 10 s): tell the web app with the boot lines.
    if (thighOK != lastThighOK || shinOK != lastShinOK || now - lastPodsPrint >= 10000) {
      printPods(); lastThighOK = thighOK; lastShinOK = shinOK; lastPodsPrint = now;
    }

    if (calibrating && now >= calibrateUntil) {
      if (thighOK && shinOK) {
        kneeZero = thighTilt - shinTilt;
        zeroed = true;
        calibrating = false;
        resetROM();
        readIMUs();
        lastMoveAngle = kneeAngle;
        Serial.println(F("Re-zeroed."));
      } else {
        calibrateUntil = now + 1000;      // keep waiting until both IMUs answer
      }
    }

    if (kneeValid && !calibrating) {
      if (isnan(romMin) || kneeAngle < romMin) romMin = kneeAngle;
      if (isnan(romMax) || kneeAngle > romMax) romMax = kneeAngle;

      // 1) Movement detection (same rule as airhold1116.ino)
      bool settling = (air == AIR_PUMP_ON) || (air == AIR_PUMP_OFF && now - airStateStart < SETTLE_MS);
      if (settling) {
        lastMoveAngle = kneeAngle; moveCandidateMs = 0;
      } else if (fabs(kneeAngle - lastMoveAngle) > MOVE_THRESHOLD_DEG) {
        if (moveCandidateMs == 0) moveCandidateMs = now;
        if (now - moveCandidateMs >= MOVE_HOLD_MS) {
          moveCandidateMs = 0; lastMoveAngle = kneeAngle; lastMoveMs = now; armed = true;
          if (!manualControlActive && (air == AIR_PUMP_ON || air == AIR_PUMP_OFF)) enterAir(AIR_DEFLATING);
        }
      } else {
        moveCandidateMs = 0;
      }
    }

    unsigned long still = now - lastMoveMs;

    // 2) Air state machine (vent-then-fill, pump cap)
    switch (air) {
      case AIR_EMPTY:
        if (armed && still >= redAfter() && kneeValid) requestFill(false);
        break;
      case AIR_PUMP_ON: {
        unsigned long pumped = pumpMsSinceVent + (pumpOnSince ? now - pumpOnSince : 0);
        if (now - airStateStart >= INFLATE_MS || pumped >= MAX_PUMP_MS) enterAir(AIR_PUMP_OFF);
        break;
      }
      case AIR_PUMP_OFF:
        if (!manualControlActive && now - airStateStart >= maxHold()) {
          if (!plotterMode) Serial.println(F("Max hold limit. Deflating."));
          enterAir(AIR_DEFLATING);
        }
        break;
      case AIR_DEFLATING:
        if (now - airStateStart >= DEFLATE_MS) {
          pumpMsSinceVent = 0;                 // cushion is empty again
          if (fillAfterVent) { fillAfterVent = false; enterAir(AIR_PUMP_ON); }
          else { lastMoveMs = now; enterAir(AIR_EMPTY); }
        }
        break;
    }
  }

  // 3) Serial output: same lines as airhold1116.ino
  if (now - lastPrint >= (plotterMode ? 50UL : 500UL)) {
    lastPrint = now;
    if (kneeValid && !calibrating) {
      if (plotterMode) {
        Serial.print(F("knee:")); Serial.print(kneeAngle, 1);
        Serial.print(F(",thigh:")); Serial.print(thighTilt, 1);
        Serial.print(F(",shin:")); Serial.print(shinTilt, 1);
        Serial.print(F(",air:")); Serial.print((int)air * 10);
        Serial.print(F(",rom:")); Serial.println(isnan(romMin) ? 0.0f : romMax - romMin, 1);
      } else {
        Serial.print(F("knee ")); Serial.print(kneeAngle, 1);
        Serial.print(F(" deg | still ")); Serial.print((now - lastMoveMs) / 1000);
        Serial.print(F(" s | System Status: ")); Serial.println(airName(air));
      }
    }
  }

  // 4) Screen: gauge 8x per second, the rest twice per second
  if (now - lastDraw >= 125) { lastDraw = now; drawGauge(); }
  if (now - lastSlowDraw >= 500) { lastSlowDraw = now; drawHeader(); drawROM(); drawFooter(); }
}

/*
   ARC CONTROLLER — CrowPanel ESP32 3.5" HMI (ESP32-WROVER-B, Elecrow DIS05035H)

   What it does
   - Listens for the two pebbles (Seeed XIAO MG24 Sense, firmware/pebble_mg24) over
     Bluetooth. Each pebble broadcasts its tilt; knee angle = thigh tilt - shin tilt - zero,
     the same maths as airhold1116.ino (the UNO + MPU-6050 version).
   - Draws the knee angle on the screen as a live gauge, with the range of motion reached
     since the last reset (min, max and max - min).
   - Same movement rule and air states as airhold1116.ino, and the SAME serial lines and
     one-letter commands, so the web app (js/device.js) works with this board over USB.

   Hardware switches (set to 1 only once that part is built and wired, see the v4 wiring PDF):
     HW_UNO_LINK  pump and valve through an Arduino UNO (firmware/uno_switch), inflate button on IO21
     HW_MCP23017  pump, valve and inflate button through the MCP23017 on J6 (old build)
     HW_LED_RING  WS2812B ring on IO25 through the 74AHCT125
   With both at 0 the air states still run (so the screen and web app behave like the
   UNO demo) but nothing is switched: the screen marks them "simulated".

   Arduino IDE
     Board: "ESP32 Wrover Module" (esp32 by Espressif)
     Libraries: LovyanGFX, NimBLE-Arduino, Adafruit NeoPixel, Adafruit MCP23017 Arduino Library
     Serial Monitor: 115200 baud
*/

#include <Wire.h>
#define LGFX_USE_V1
#include <LovyanGFX.hpp>
#include <NimBLEDevice.h>
#include <Adafruit_NeoPixel.h>
#include <Adafruit_MCP23X17.h>

// Declared up here so the Arduino IDE's auto-generated prototypes can see it.
enum AirState { AIR_EMPTY, AIR_PUMP_ON, AIR_PUMP_OFF, AIR_DEFLATING };

// ---------------- Hardware switches ----------------
#define HW_UNO_LINK 1        // 1 = pump/valve through the UNO: IO22 -> UNO D10, inflate button IO21 -> GND
#define HW_MCP23017 0        // 1 = pump/valve/inflate button wired through the MCP23017 (old build)
#define MCP23017_ADDR 0x27   // I2C address: SG-IO-E017 address switches A0-A2 all at 1 = 0x27, all at 0 = 0x20
#define HW_LED_RING 0        // 1 = WS2812B ring wired to IO25 through the 74AHCT125
#define HW_POWER_BTN 1       // IO32 button to GND (input only, safe to leave on)
#define SCREEN_ROTATION 0    // 0 = portrait, USB-C edge down. Try 2 if the image is upside down.

// ---------------- Pins (CrowPanel 3.5" connectors) ----------------
const int PIN_SDA = 22, PIN_SCL = 21;   // J6 I2C: IO22 = SDA, IO21 = SCL (opposite of the ESP32 default!)
const int PIN_LED_DATA = 25;            // J7 GPIO_D: IO25
const int PIN_POWER_BTN = 32;           // J7 GPIO_D: IO32 (RTC GPIO)
#if HW_UNO_LINK && (HW_MCP23017 || HW_LED_RING)
#error "HW_UNO_LINK uses IO21/IO22 (MCP socket) and IO25 (ring pin): set HW_MCP23017 and HW_LED_RING to 0"
#endif
// UNO link: IO22 sends commands, IO25 is the unused receive pin, IO21 reads the inflate button
const int PIN_UNO_TX = 22, PIN_UNO_RX = 25, PIN_INFLATE_BTN = 21;
// MCP23017 pins
const uint8_t MCP_INFLATE_BTN = 0, MCP_PUMP = 1, MCP_VALVE = 2;   // GPA0, GPA1, GPA2

// ---------------- Pebbles (must match pebble_mg24.ino) ----------------
const uint16_t ARC_COMPANY_ID = 0xFFFF;    // Bluetooth SIG "testing" company id
const uint8_t ROLE_THIGH = 1, ROLE_SHIN = 2;
const unsigned long PEBBLE_TIMEOUT_MS = 2000;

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
      cfg.spi_host = HSPI_HOST;          // pins 12-15 are the ESP32's HSPI pins
      cfg.spi_mode = 0;
      cfg.freq_write = 27000000;
      cfg.freq_read = 16000000;
      cfg.spi_3wire = false;
      cfg.use_lock = true;
      cfg.dma_channel = SPI_DMA_CH_AUTO;
      cfg.pin_sclk = 14;
      cfg.pin_mosi = 13;
      cfg.pin_miso = -1;                 // not needed to draw; avoids the v2.0 / v2.2 MISO pin difference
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

// ---------------- Pebble data (written by the Bluetooth task) ----------------
struct Pebble { float tilt; uint8_t motion; uint8_t seq; bool imuOK; unsigned long lastMs; bool everSeen; };
volatile Pebble pebbles[3];                   // index 1 = thigh, 2 = shin
portMUX_TYPE pebbleMux = portMUX_INITIALIZER_UNLOCKED;

bool pebbleFresh(uint8_t role) {
  portENTER_CRITICAL(&pebbleMux);
  bool ok = pebbles[role].everSeen && (millis() - pebbles[role].lastMs < PEBBLE_TIMEOUT_MS) && pebbles[role].imuOK;
  portEXIT_CRITICAL(&pebbleMux);
  return ok;
}
float pebbleTilt(uint8_t role) {
  portENTER_CRITICAL(&pebbleMux);
  float t = pebbles[role].tilt;
  portEXIT_CRITICAL(&pebbleMux);
  return t;
}

// Pebble advert payload (manufacturer data after the 2-byte company id):
//   'A' 'R' version role seq tilt_lo tilt_hi motion flags      (tilt = centidegrees, int16)
class ScanCallbacks : public NimBLEScanCallbacks {
  void onResult(const NimBLEAdvertisedDevice* dev) override {
    if (!dev->haveManufacturerData()) return;
    std::string md = dev->getManufacturerData();
    if (md.size() < 11) return;
    const uint8_t* d = (const uint8_t*)md.data();
    if ((d[0] | (d[1] << 8)) != ARC_COMPANY_ID || d[2] != 'A' || d[3] != 'R' || d[4] != 1) return;
    uint8_t role = d[5];
    if (role != ROLE_THIGH && role != ROLE_SHIN) return;
    int16_t centi = (int16_t)(d[7] | (d[8] << 8));
    portENTER_CRITICAL(&pebbleMux);
    pebbles[role].seq = d[6];
    pebbles[role].tilt = centi / 100.0f;
    pebbles[role].motion = d[9];
    pebbles[role].imuOK = d[10] & 0x01;
    pebbles[role].lastMs = millis();
    pebbles[role].everSeen = true;
    portEXIT_CRITICAL(&pebbleMux);
  }
} scanCallbacks;

// ---------------- Knee state (logic from airhold1116.ino) ----------------
float thighTilt = 0, shinTilt = 0, kneeZero = 0, kneeAngle = 0, lastMoveAngle = 0;
bool kneeValid = false, zeroed = false, calibrating = false;
unsigned long calibrateUntil = 0, moveCandidateMs = 0;
float romMin = NAN, romMax = NAN;

AirState air = AIR_DEFLATING;
unsigned long airStateStart = 0, lastMoveMs = 0, lastPrint = 0, lastSample = 0;
unsigned long pumpOnSince = 0, pumpMsSinceVent = 0;
bool armed = true, plotterMode = false, manualControlActive = false, fillAfterVent = false;
bool airHwOK = false;        // true when the UNO link is on, or the MCP23017 answered
bool pumpCmd = false, valveCmd = false;   // what the UNO should switch
bool screenOn = true;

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

// ---------------- Outputs ----------------
Adafruit_MCP23X17 mcp;
Adafruit_NeoPixel ring(12, PIN_LED_DATA, NEO_GRB + NEO_KHZ800);

// UNO link: one character, '0' all off, '1' pump on, '2' valve on. The UNO turns both off
// if nothing arrives for 3 s, so loop() repeats it every 200 ms.
void sendUno() {
#if HW_UNO_LINK
  Serial2.write(pumpCmd ? '1' : (valveCmd ? '2' : '0'));
#endif
}

void setPump(bool on) {
  if (on && pumpOnSince == 0) pumpOnSince = millis();
  if (!on && pumpOnSince) { pumpMsSinceVent += millis() - pumpOnSince; pumpOnSince = 0; }
  pumpCmd = on;
#if HW_UNO_LINK
  sendUno();
#endif
#if HW_MCP23017
  if (airHwOK) mcp.digitalWrite(MCP_PUMP, on ? HIGH : LOW);
#endif
}
// v4 valve: unpowered = pump -> cushion (holds air), powered = cushion -> exhaust (vent).
void setValveVent(bool vent) {
  valveCmd = vent;
#if HW_UNO_LINK
  sendUno();
#endif
#if HW_MCP23017
  if (airHwOK) mcp.digitalWrite(MCP_VALVE, vent ? HIGH : LOW);
#endif
}
void setRing(uint8_t r, uint8_t g, uint8_t b) {
#if HW_LED_RING
  for (int i = 0; i < 12; i++) ring.setPixelColor(i, ring.Color(r, g, b));
  ring.show();
#endif
}

void enterAir(AirState s) {
  switch (s) {
    case AIR_PUMP_ON:            // valve off (pump -> cushion), pump on
      setValveVent(false);
      setPump(true);
      armed = false;
      break;
    case AIR_PUMP_OFF:           // hold: pump off, valve off keeps the air in
      setPump(false);
      setValveVent(false);
      lastMoveAngle = kneeAngle;
      break;
    case AIR_DEFLATING:          // vent: pump off, valve on (cushion -> exhaust)
      setPump(false);
      setValveVent(true);
      break;
    case AIR_EMPTY:
      setPump(false);
      setValveVent(false);
      manualControlActive = false;
      break;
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

// ---------------- Knee maths ----------------
void readPebbles() {
  bool t = pebbleFresh(ROLE_THIGH), sh = pebbleFresh(ROLE_SHIN);
  if (t) thighTilt = pebbleTilt(ROLE_THIGH);
  if (sh) shinTilt = pebbleTilt(ROLE_SHIN);
  kneeValid = t && sh && zeroed;
  if (t && sh) kneeAngle = (thighTilt - shinTilt) - kneeZero;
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

void drawStatic() {
  tft.fillScreen(C_BG);
}

void drawHeader() {
  headSpr.fillSprite(C_BG);
  headSpr.setTextColor(C_INK);
  headSpr.setFont(&fonts::FreeSansBold18pt7b);
  headSpr.setTextDatum(middle_left);
  headSpr.drawString("arc", 16, 26);
  const char* names[2] = {"thigh", "shin"};
  for (int i = 0; i < 2; i++) {
    uint8_t role = i == 0 ? ROLE_THIGH : ROLE_SHIN;
    bool ok = pebbleFresh(role);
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
  // ticks every 30 deg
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
    bool t = pebbleFresh(ROLE_THIGH), s = pebbleFresh(ROLE_SHIN);
    const char* msg = (!t && !s) ? "Looking for both pebbles" : (!t ? "Looking for the thigh pebble" : "Looking for the shin pebble");
    gaugeSpr.drawString(msg, cx, cy - 40);
    gaugeSpr.setFont(&fonts::FreeSans9pt7b);
    gaugeSpr.drawString("switch them on and keep them close", cx, cy - 14);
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
  // card 1: last moved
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
  // card 2: air
  footSpr.fillRoundRect(164, 4, 144, 86, 14, C_CARD);
  footSpr.setFont(&fonts::FreeSans9pt7b);
  footSpr.setTextColor(C_MUTED);
  footSpr.drawString("AIR", 176, 16);
  footSpr.setTextColor(C_INK);
  footSpr.setFont(&fonts::FreeSansBold12pt7b);
  footSpr.drawString(airLabel(air), 176, 40);
  footSpr.setFont(&fonts::FreeSans9pt7b);
  footSpr.setTextColor(C_MUTED);
  footSpr.drawString(airHwOK ? (demoTiming ? "demo timing" : "real timing") : "simulated", 176, 66);
  footSpr.pushSprite(0, 388);
}

// ---------------- Serial (same protocol as airhold1116.ino) ----------------
void printHelp() {
  Serial.println(F("i inflate & hold | d deflate now | b re-arm | p pump test | o valve test"));
  Serial.println(F("l LED test | c re-zero | r reset range | t demo/real timing | v text/plotter | s status | ? help"));
}

void printPods() {
  Serial.print(F("Thigh IMU (pebble): ")); Serial.println(pebbleFresh(ROLE_THIGH) ? F("OK") : F("NOT FOUND"));
  Serial.print(F("Shin IMU (pebble): "));  Serial.println(pebbleFresh(ROLE_SHIN) ? F("OK") : F("NOT FOUND"));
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
    case 'l': {
      const uint8_t c[5][3] = {{255, 0, 0}, {0, 255, 0}, {0, 0, 255}, {255, 150, 0}, {255, 255, 255}};
      for (int i = 0; i < 5; i++) { setRing(c[i][0] / 4, c[i][1] / 4, c[i][2] / 4); delay(300); }
      setRing(0, 0, 0);
      break;
    }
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

// ---------------- Buttons ----------------
bool lastPwr = true, lastInf = true;
unsigned long pwrDownAt = 0;
void readButtons() {
#if HW_POWER_BTN
  bool p = digitalRead(PIN_POWER_BTN);
  if (lastPwr && !p) pwrDownAt = millis();
  if (!lastPwr && p && pwrDownAt) {
    unsigned long held = millis() - pwrDownAt;
    if (held >= 3000) { startCalibration(); resetROM(); }      // long press: re-zero + reset range
    else if (held > 40) { screenOn = !screenOn; tft.setBrightness(screenOn ? 200 : 0); }  // short press: screen on/off
    pwrDownAt = 0;
  }
  lastPwr = p;
#endif
  if (airHwOK) {
#if HW_UNO_LINK
    bool f = digitalRead(PIN_INFLATE_BTN);
#else
    bool f = mcp.digitalRead(MCP_INFLATE_BTN);
#endif
    if (lastInf && !f && air != AIR_PUMP_ON) requestFill(true);
    lastInf = f;
  }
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
  drawStatic();

#if HW_POWER_BTN
  pinMode(PIN_POWER_BTN, INPUT_PULLUP);
#endif
#if HW_LED_RING
  ring.begin(); ring.setBrightness(40); setRing(0, 0, 60);
#endif
#if HW_UNO_LINK
  Serial2.begin(9600, SERIAL_8N1, PIN_UNO_RX, PIN_UNO_TX);
  pinMode(PIN_INFLATE_BTN, INPUT_PULLUP);
  airHwOK = true;
  sendUno();
#endif
#if HW_MCP23017
  Wire.begin(PIN_SDA, PIN_SCL);
  if (mcp.begin_I2C(MCP23017_ADDR, &Wire)) {
    mcp.pinMode(MCP_PUMP, OUTPUT);  mcp.digitalWrite(MCP_PUMP, LOW);
    mcp.pinMode(MCP_VALVE, OUTPUT); mcp.digitalWrite(MCP_VALVE, LOW);
    mcp.pinMode(MCP_INFLATE_BTN, INPUT_PULLUP);
    airHwOK = true;
  } else {
    Serial.print(F("MCP23017 not found at 0x")); Serial.print(MCP23017_ADDR, HEX);
    Serial.println(F(": pump and valve stay off. Check the wiring and the address switches."));
  }
#endif

  NimBLEDevice::init("arc-controller");
  NimBLEScan* scan = NimBLEDevice::getScan();
  scan->setScanCallbacks(&scanCallbacks, true);   // true = report every advert (live tilt updates)
  scan->setActiveScan(false);                     // pebbles only broadcast, no scan response needed
  scan->setInterval(100);
  scan->setWindow(100);
  scan->setMaxResults(0);                         // don't keep a device list, just the callbacks
  scan->start(0, false);                          // 0 = scan forever

  Serial.println(F("\nBooting ARC controller (CrowPanel 3.5\", pebbles over Bluetooth)"));
  Serial.println(airHwOK ? F("Air hardware: ON") : F("Air hardware: simulated (HW_UNO_LINK and HW_MCP23017 = 0, or MCP not found)"));

  // Wait up to 8 s for both pebbles, drawing the screen meanwhile.
  unsigned long t0 = millis();
  while (millis() - t0 < 8000 && !(pebbleFresh(ROLE_THIGH) && pebbleFresh(ROLE_SHIN))) {
    drawHeader(); drawGauge(); drawROM(); drawFooter(); delay(200);
  }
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
    readPebbles();

    // Pebble came or went: tell the web app the same way the UNO sketch does at boot.
    bool tOK = pebbleFresh(ROLE_THIGH), sOK = pebbleFresh(ROLE_SHIN);
    // Also repeat every 10 s: opening the port from the web app may not reboot the ESP32 like it does the UNO.
    if (tOK != lastThighOK || sOK != lastShinOK || now - lastPodsPrint >= 10000) {
      printPods(); lastThighOK = tOK; lastShinOK = sOK; lastPodsPrint = now;
    }

    // Zero: average-free, the pebbles already smooth their tilt (same 0.05 filter as the UNO sketch).
    if (calibrating && now >= calibrateUntil) {
      if (tOK && sOK) {
        kneeZero = thighTilt - shinTilt;
        zeroed = true;
        calibrating = false;
        resetROM();
        readPebbles();
        lastMoveAngle = kneeAngle;
        Serial.println(F("Re-zeroed."));
      } else {
        calibrateUntil = now + 1000;      // keep waiting until both pebbles are there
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

    // 2) Air state machine (v4: vent-then-fill, pump cap)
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

    // 3) Ring colours (same mapping as the UNO's RGB LED)
    if (air == AIR_DEFLATING) setRing(0, 0, 60);
    else if (still >= redAfter()) setRing(60, 0, 0);
    else if (still >= yellowAfter()) setRing(60, 36, 0);
    else setRing(0, 60, 0);
  }

  // 4) Serial output: same lines as airhold1116.ino (plotter adds rom)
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

  // 5) Screen: gauge 8x per second, the rest twice per second
  if (screenOn && now - lastDraw >= 125) { lastDraw = now; drawGauge(); }
  if (screenOn && now - lastSlowDraw >= 500) { lastSlowDraw = now; drawHeader(); drawROM(); drawFooter(); }
}

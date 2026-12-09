/*
   ARC CONTROLLER — CrowPanel ESP32 3.5" HMI (ESP32-WROVER-B, Elecrow DIS05035H)
   Web-UI screen version (from controller_crowpanel35_uno_pump20, Dec 2026): the screen now looks like
   the web app's Home: a Last moved card (Moved / Due / Overdue colours and meter), a Knee angle card
   with the side view of the knee, and a Calf cushion card. Everything else (pebbles, UNO link, 20 s
   fill, buttons, serial protocol) is the same as controller_crowpanel35_uno_pump20.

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
const unsigned long INFLATE_MS = 20000;      // timed fill: 20 s (was 30 s in controller_crowpanel35_uno.ino)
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
LGFX_Sprite headSpr(&tft), statSpr(&tft), kneeSpr(&tft), cushSpr(&tft);

// Arc palette
uint16_t C_BG, C_WHITE, C_INK, C_INK2, C_INK3, C_MUTED, C_LINE, C_SURF, C_SURFLINE, C_GREEN, C_GREENL,
         C_AMBER, C_ORANGE, C_TRACK, C_GREYDOT;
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
float stretchFrom = NAN;      // knee angle when the cushion started filling (cushion card)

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
      stretchFrom = kneeValid ? kneeAngle : NAN;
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

// ---------------- Screen: same look as the web app's Home (status card, knee card, cushion card) ----------------
// Colours from the web app (css/style.css and ARC.LOOK in js/ui.js). The GFX fonts have no degree sign,
// so '*' in a string is drawn as a small ring.
struct Look { uint32_t bg, line, label, pill, pillText; const char* name; };
const Look LOOK_MOVED   = {0xEEFAF2, 0xCDEFD9, 0x1D7A64, 0x7BE0A6, 0x163F33, "Moved"};
const Look LOOK_DUE     = {0xFFF4E0, 0xFBE3B8, 0x8A5300, 0xFFB547, 0x163F33, "Due"};
const Look LOOK_OVERDUE = {0xFDEDE6, 0xF6CDBC, 0xA33E17, 0xA33E17, 0xFFFFFF, "Overdue"};

const int SCR_W = 320, CARD_X = 10, CARD_W = 300;
const int HEAD_Y = 0, HEAD_H = 58;
const int STAT_Y = 58, STAT_H = 206;
const int KNEE_Y = 264, KNEE_H = 136;
const int CUSH_Y = 400, CUSH_H = 80;

// Like the web app's fmtDur ("1h 47m", "12m"); demo timing counts seconds, so it shows "7s".
void fmtDur(char* b, size_t n, unsigned long ms) {
  unsigned long s = ms / 1000;
  if (demoTiming && s < 60) { snprintf(b, n, "%lus", s); return; }
  unsigned long m = s / 60;
  if (m < 1) snprintf(b, n, "0m");
  else if (m < 60) snprintf(b, n, "%lum", m);
  else if (m % 60) snprintf(b, n, "%luh %02lum", m / 60, m % 60);
  else snprintf(b, n, "%luh", m / 60);
}

// Text with '*' drawn as a degree ring. Datum top_left. Returns the end x.
int drawDegText(LGFX_Sprite& s, const char* str, int x, int y, uint16_t c) {
  char part[40];
  int h = s.fontHeight();
  while (*str) {
    int n = 0;
    while (str[n] && str[n] != '*' && n < 39) n++;
    memcpy(part, str, n); part[n] = 0;
    s.setTextColor(c);
    s.drawString(part, x, y);
    x += s.textWidth(part);
    str += n;
    if (*str == '*') {
      int r = max(2, h / 9);
      s.drawCircle(x + r + 1, y + r + 2, r, c);
      if (r > 3) s.drawCircle(x + r + 1, y + r + 2, r - 1, c);
      x += 2 * r + 4;
      str++;
    }
  }
  return x;
}

// Word wrap into lines of maxW pixels. Datum top_left.
void drawWrapped(LGFX_Sprite& s, const char* text, int x, int y, int maxW, int lineH) {
  char line[100] = "", trial[150], word[50];
  const char* p = text;
  while (*p) {
    int n = 0;
    while (p[n] && p[n] != ' ' && n < 49) n++;
    memcpy(word, p, n); word[n] = 0;
    snprintf(trial, sizeof trial, line[0] ? "%s %s" : "%s%s", line, word);
    if (line[0] && s.textWidth(trial) > maxW) {
      s.drawString(line, x, y); y += lineH;
      strncpy(line, word, sizeof line);
    } else {
      strncpy(line, trial, sizeof line);
    }
    line[sizeof line - 1] = 0;
    p += n;
    while (*p == ' ') p++;
  }
  if (line[0]) s.drawString(line, x, y);
}

// The arc loop logo (ARC.logo in js/ui.js), drawn from its Bezier curves.
const float LOGO_A[6][8] = {{100, 22, 90, 40, 82, 52, 74, 66}, {74, 66, 64, 84, 56, 94, 46, 94}, {46, 94, 29.2, 94, 16, 79.92, 16, 62},
                            {16, 62, 16, 44.08, 29.2, 30, 46, 30}, {46, 30, 56, 30, 64, 40, 74, 58}, {74, 58, 82, 72, 90, 84, 100, 102}};
const float LOGO_B[2][8] = {{62.7, 40.37, 66.32, 44.88, 70, 50.8, 74, 58}, {74, 58, 77.76, 64.58, 81.52, 70.72, 85.49, 77.25}};
void strokeBeziers(LGFX_Sprite& s, const float (*seg)[8], int nseg, float ox, float oy, float k, float r, uint16_t c) {
  for (int i = 0; i < nseg; i++) {
    const float* p = seg[i];
    for (int j = 0; j <= 24; j++) {
      float t = j / 24.0f, u = 1 - t;
      float x = u * u * u * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t * t * t * p[6];
      float y = u * u * u * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t * t * t * p[7];
      s.fillCircle(lroundf(ox + (x - 8) * k), lroundf(oy + (y - 14) * k), lroundf(r), c);
    }
  }
}
void drawLogo(LGFX_Sprite& s, int x, int y, int size, uint16_t ink, uint16_t bg) {
  float k = size / 100.0f;
  strokeBeziers(s, LOGO_A, 6, x, y, k, 7.5f * k, ink);
  strokeBeziers(s, LOGO_B, 2, x, y, k, 12.5f * k, bg);
  strokeBeziers(s, LOGO_B, 2, x, y, k, 7.5f * k, ink);
}

void card(LGFX_Sprite& s, int x, int y, int w, int h, int r, uint16_t fill, uint16_t line) {
  s.fillRoundRect(x, y, w, h, r, line);
  s.fillRoundRect(x + 1, y + 1, w - 2, h - 2, r - 1, fill);
}

void eyebrow(LGFX_Sprite& s, const char* t, int x, int y, uint16_t c) {
  s.setFont(&fonts::FreeSansBold9pt7b);
  s.setTextSize(0.72f);
  s.setTextDatum(middle_left);
  s.setTextColor(c);
  char ch[2] = {0, 0};                       // letter-spaced like the web eyebrow (.12em)
  for (const char* p = t; *p; p++) { ch[0] = *p; s.drawString(ch, x, y); x += s.textWidth(ch) + 2; }
  s.setTextSize(1);
}

void drawStatic() {
  tft.fillScreen(C_BG);
}

// Header: logo + "arc", and a chip like the web's "Alonso's knee" chip with the live dot.
void drawHeader() {
  LGFX_Sprite& s = headSpr;
  s.fillSprite(C_BG);
  drawLogo(s, 16, 14, 32, C_INK, C_BG);
  s.setFont(&fonts::FreeSans18pt7b);
  s.setTextDatum(middle_left);
  s.setTextColor(C_INK);
  s.drawString("arc", 56, 28);
  bool t = pebbleFresh(ROLE_THIGH), sh = pebbleFresh(ROLE_SHIN);
  const char* txt = (t && sh) ? "Knee live" : (t ? "Shin pebble?" : (sh ? "Thigh pebble?" : "No pebbles"));
  s.setFont(&fonts::FreeSans9pt7b);
  int w = s.textWidth(txt) + 40, x = SCR_W - 12 - w;
  card(s, x, 10, w, 36, 18, C_WHITE, C_LINE);
  s.setTextColor(C_INK2);
  s.drawString(txt, x + 14, 29);
  s.fillCircle(x + w - 17, 28, 5, (t && sh) ? C_GREEN : C_GREYDOT);
  s.pushSprite(0, HEAD_Y);
}

// Status card: "LAST MOVED", Moved / Due / Overdue pill, big time, one line, the meter.
void drawStatus() {
  LGFX_Sprite& s = statSpr;
  unsigned long still = millis() - lastMoveMs;
  int st = still >= redAfter() ? 2 : (still >= yellowAfter() ? 1 : 0);
  const Look& L = st == 2 ? LOOK_OVERDUE : (st == 1 ? LOOK_DUE : LOOK_MOVED);
  s.fillSprite(C_BG);
  card(s, CARD_X, 4, CARD_W, STAT_H - 8, 26, rgb(L.bg), rgb(L.line));
  const int px = CARD_X + 20, pr = CARD_X + CARD_W - 20;

  eyebrow(s, "LAST MOVED", px, 30, rgb(L.label));
  s.setFont(&fonts::FreeSansBold9pt7b);
  int pw = s.textWidth(L.name) + 26;
  s.fillRoundRect(pr - pw, 17, pw, 26, 13, rgb(L.pill));
  s.setTextDatum(middle_center);
  s.setTextColor(rgb(L.pillText));
  s.drawString(L.name, pr - pw / 2, 30);

  char b[24];
  fmtDur(b, sizeof b, still);
  s.setTextDatum(top_left);
  s.setTextColor(C_INK);
  s.setFont(&fonts::FreeSans24pt7b);
  s.setTextSize(1.3f);
  s.drawString(b, px - 3, 50);
  s.setTextSize(1);

  char lead[100], d[16];
  if (st == 2) { fmtDur(d, sizeof d, redAfter()); snprintf(lead, sizeof lead, "Still for over %s. Please help the knee move now.", d); }
  else if (st == 1) snprintf(lead, sizeof lead, "Time for a change of position.");
  else snprintf(lead, sizeof lead, "%s", still < (demoTiming ? 3000UL : 120000UL)
                ? "Movement saved just now. The timer has restarted."
                : "Moved recently. arc will let you know when it is time again.");
  s.setFont(&fonts::FreeSans9pt7b);
  s.setTextColor(C_INK2);
  drawWrapped(s, lead, px, 110, pr - px, 20);

  // meter: green until due, amber until overdue, orange after; white knob = now
  float total = redAfter() * 1.25f;
  int mw = pr - px, my = 156;
  int x1 = px + (int)(mw * yellowAfter() / total), x2 = px + (int)(mw * redAfter() / total);
  s.fillRoundRect(px, my, x1 - px - 2, 8, 4, C_GREENL);
  s.fillRoundRect(x1 + 1, my, x2 - x1 - 2, 8, 4, C_AMBER);
  s.fillRoundRect(x2 + 1, my, pr - x2 - 1, 8, 4, C_ORANGE);
  int kx = px + (int)(mw * fminf((float)still / total, 0.98f));
  s.fillCircle(kx, my + 4, 9, C_INK);
  s.fillCircle(kx, my + 4, 6, C_WHITE);
  s.setTextSize(0.85f);
  s.setTextColor(C_INK3);
  s.setTextDatum(top_left);
  s.drawString("Moved", px, 174);
  char due[24];
  fmtDur(d, sizeof d, yellowAfter());
  snprintf(due, sizeof due, "Due %s", d);
  s.setTextDatum(top_center);
  s.drawString(due, x1, 174);
  fmtDur(d, sizeof d, redAfter());
  s.setTextDatum(top_right);
  s.drawString(d, pr, 174);
  s.setTextSize(1);
  s.pushSprite(0, STAT_Y);
}

// Knee drawing (ARC.kneeSvg in js/ui.js): thigh flat, shin bent down by the angle,
// grey track 0-90, the range since the last reset in green. k scales the 300 x 212 web drawing.
void kneeArc(LGFX_Sprite& s, int cx, int cy, float R, float wdt, float a0, float a1, uint16_t c) {
  a0 = constrain(a0, -10.0f, 100.0f);
  a1 = constrain(a1, -10.0f, 100.0f);
  if (a1 <= a0) return;
  int r0 = lroundf(R - wdt / 2), r1 = lroundf(R + wdt / 2);
  for (float a : {a0, a1}) s.fillCircle(lroundf(cx + R * cosf(a * DEG_TO_RAD)), lroundf(cy + R * sinf(a * DEG_TO_RAD)), lroundf(wdt / 2), c);
  if (a0 < 0) { s.fillArc(cx, cy, r0, r1, 360 + a0, 359.9f, c); a0 = 0; }
  s.fillArc(cx, cy, r0, r1, a0, a1, c);
}
void drawKneeSide(LGFX_Sprite& s, int ox, int oy, float k, float angle, bool showRange) {
  int cx = ox + lroundf(90 * k), cy = oy + lroundf(30 * k);
  float R = 165 * k, Ls = 140 * k;
  kneeArc(s, cx, cy, R, 18 * k, 0, 90, C_TRACK);
  if (showRange && !isnan(romMin) && romMax > romMin) kneeArc(s, cx, cy, R, 18 * k, romMin, romMax, C_GREENL);
  float a = constrain(angle, -10.0f, 100.0f) * DEG_TO_RAD;
  s.drawWideLine(ox + 14 * k, cy, cx, cy, 3 * k, C_INK);
  s.drawWideLine(cx, cy, cx + Ls * cosf(a), cy + Ls * sinf(a), 3 * k, C_INK);
  int mx = lroundf(cx + R * cosf(a)), my = lroundf(cy + R * sinf(a));
  s.fillCircle(mx, my, lroundf(13.5f * k), C_INK);
  s.fillCircle(mx, my, lroundf(8.5f * k), C_WHITE);
  s.fillCircle(cx, cy, lroundf(17 * k), C_INK);
  s.fillCircle(cx, cy, lroundf(11 * k), C_WHITE);
  s.fillCircle(cx, cy, lroundf(5.5f * k), C_GREEN);
  s.setFont(&fonts::FreeSans9pt7b);
  s.setTextSize(0.8f);
  s.setTextDatum(top_left);
  drawDegText(s, "0*", ox + lroundf(272 * k), oy + lroundf(20 * k), C_MUTED);
  drawDegText(s, "90*", ox + lroundf(50 * k), oy + lroundf(190 * k), C_MUTED);
  s.setTextSize(1);
}

// Knee card: "KNEE ANGLE", the number, the range, and the side view on the right.
void drawKnee() {
  LGFX_Sprite& s = kneeSpr;
  s.fillSprite(C_BG);
  card(s, CARD_X, 4, CARD_W, KNEE_H - 8, 24, C_SURF, C_SURFLINE);
  const int px = CARD_X + 20;
  eyebrow(s, "KNEE ANGLE", px, 28, C_MUTED);
  s.setTextDatum(top_left);
  if (calibrating || !kneeValid) {
    s.setFont(&fonts::FreeSansBold12pt7b);
    s.setTextColor(C_INK);
    bool t = pebbleFresh(ROLE_THIGH), sh = pebbleFresh(ROLE_SHIN);
    const char* big = calibrating ? "Keep the leg straight" : (!t && !sh ? "Looking for both pebbles" : (!t ? "Looking for the thigh pebble" : "Looking for the shin pebble"));
    const char* small = calibrating ? "Setting zero, about 3 seconds." : "Switch them on and keep them close.";
    drawWrapped(s, big, px, 50, CARD_W - 40, 26);
    s.setFont(&fonts::FreeSans9pt7b);
    s.setTextColor(C_INK2);
    s.drawString(small, px, 104);
  } else {
    char b[16];
    snprintf(b, sizeof b, "%.0f*", kneeAngle);
    s.setFont(&fonts::FreeSansBold24pt7b);
    drawDegText(s, b, px - 2, 48, C_INK);
    s.setFont(&fonts::FreeSans9pt7b);
    s.setTextSize(0.85f);
    char r[32];
    if (!isnan(romMin)) snprintf(r, sizeof r, "Range %.0f* - %.0f*", romMin, romMax);
    else snprintf(r, sizeof r, "Range: move the knee");
    drawDegText(s, r, px, 102, C_INK2);
    s.setTextSize(1);
    drawKneeSide(s, CARD_X + CARD_W - 14 - 150, 14, 0.5f, kneeAngle, true);
  }
  s.pushSprite(0, KNEE_Y);
}

// Cushion card, like the web's "Passive stretch" card: what the cushion is doing and the knee angle.
void drawCushion() {
  LGFX_Sprite& s = cushSpr;
  s.fillSprite(C_BG);
  card(s, CARD_X, 4, CARD_W, CUSH_H - 10, 22, C_SURF, C_SURFLINE);
  const int px = CARD_X + 18;
  s.setTextDatum(top_left);
  s.setFont(&fonts::FreeSansBold9pt7b);
  s.setTextColor(C_INK);
  s.drawString("Calf cushion", px, 16);
  char line[64], d[16];
  unsigned long inState = millis() - airStateStart;
  switch (air) {
    case AIR_PUMP_ON:
      if (!isnan(stretchFrom) && kneeValid) snprintf(line, sizeof line, "Filling - knee %.0f* > %.0f*", stretchFrom, kneeAngle);
      else snprintf(line, sizeof line, "Filling");
      break;
    case AIR_PUMP_OFF:
      fmtDur(d, sizeof d, inState);
      if (!isnan(stretchFrom) && kneeValid) snprintf(line, sizeof line, "Holding %s - knee %.0f* > %.0f*", d, stretchFrom, kneeAngle);
      else snprintf(line, sizeof line, "Holding %s", d);
      break;
    case AIR_DEFLATING:
      snprintf(line, sizeof line, "%s", fillAfterVent ? "Letting air out, then filling" : "Letting air out");
      break;
    default:
      snprintf(line, sizeof line, "Empty. Fills when the knee stays still.");
  }
  s.setFont(&fonts::FreeSans9pt7b);
  s.setTextSize(0.85f);
  drawDegText(s, line, px, 42, C_INK2);
  // right: timing chip (demo / real) or "simulated" when no pump is wired
  const char* chip = airHwOK ? (demoTiming ? "demo" : "real") : "simulated";
  int w = s.textWidth(chip) + 22, x = CARD_X + CARD_W - 16 - w;
  card(s, x, 13, w, 24, 12, C_WHITE, C_LINE);
  s.setTextDatum(middle_center);
  s.setTextColor(C_MUTED);
  s.drawString(chip, x + w / 2, 25);
  s.setTextSize(1);
  s.pushSprite(0, CUSH_Y);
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
  // web app colours (css/style.css)
  C_BG = rgb(0xFFFFFF); C_WHITE = rgb(0xFFFFFF); C_INK = rgb(0x163F33); C_INK2 = rgb(0x3E4F47); C_INK3 = rgb(0x4A5A52);
  C_MUTED = rgb(0x5A6B63); C_LINE = rgb(0xE6E9ED); C_SURF = rgb(0xF4F6F8); C_SURFLINE = rgb(0xE3E7EB);
  C_GREEN = rgb(0x2FA58A); C_GREENL = rgb(0x7BE0A6); C_AMBER = rgb(0xFFB547); C_ORANGE = rgb(0xE5673A);
  C_TRACK = rgb(0xE8EBEF); C_GREYDOT = rgb(0xB8C1CA);
  for (LGFX_Sprite* s : {&headSpr, &statSpr, &kneeSpr, &cushSpr}) { s->setPsram(true); s->setColorDepth(16); }
  headSpr.createSprite(SCR_W, HEAD_H);
  statSpr.createSprite(SCR_W, STAT_H);
  kneeSpr.createSprite(SCR_W, KNEE_H);
  cushSpr.createSprite(SCR_W, CUSH_H);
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
    drawHeader(); drawStatus(); drawKnee(); drawCushion(); delay(200);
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

  // 5) Screen: knee card 8x per second, the rest twice per second
  if (screenOn && now - lastDraw >= 125) { lastDraw = now; drawKnee(); }
  if (screenOn && now - lastSlowDraw >= 500) { lastSlowDraw = now; drawHeader(); drawStatus(); drawCushion(); }
}

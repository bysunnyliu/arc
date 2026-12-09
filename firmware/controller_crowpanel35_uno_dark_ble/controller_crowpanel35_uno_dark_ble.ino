/*
   ARC CONTROLLER, Bluetooth app link (from controller_crowpanel35_uno_dark, Dec 2026)
   Same as controller_crowpanel35_uno_dark, plus: the board is also a Bluetooth LE peripheral
   ("arc-controller", Nordic UART Service). Every line it prints on USB serial is also sent to a
   connected web app over Bluetooth, and one-letter commands written by the app are handled like
   serial commands. So the web app (Connect sleeve (Bluetooth)) records and uploads tests with no
   USB cable. Pebble scanning keeps running at the same time.
   Inflate button: every press pumps up to 20 s more air (hard cap 45 s of pumping since the last
   full vent). Automatic fills still only top up to 20 s.
*/
/*
   ARC CONTROLLER — CrowPanel ESP32 3.5" HMI (ESP32-WROVER-B, Elecrow DIS05035H)
   Dark screen version (from controller_crowpanel35_uno_webui, Dec 2026): dark green screen with a ring
   gauge "since last move", a movement chart with turn flags, knee angle, turns today and a "next turn"
   bar. Everything else (pebbles, UNO link, 20 s fill, buttons, serial protocol) is the same.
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

// ---- Bluetooth link to the web app (Nordic UART Service) ----
#define NUS_SERVICE "6E400001-B5A3-F393-E0A9-E50E24DCCA9E"
#define NUS_RX      "6E400002-B5A3-F393-E0A9-E50E24DCCA9E"   // app -> board: one-letter commands
#define NUS_TX      "6E400003-B5A3-F393-E0A9-E50E24DCCA9E"   // board -> app: the serial lines
NimBLEServer* bleServer = nullptr;
NimBLECharacteristic* bleTx = nullptr;
volatile bool bleSubscribed = false, bleJustSubscribed = false;
volatile uint16_t bleConn = 0xFFFF;
QueueHandle_t bleCmdQ = nullptr;

// Kept inside a struct: a free function here would make the Arduino IDE put its function
// prototypes above the AirState enum.
struct BleLink {
static void send(const uint8_t* d, size_t n) {
  if (!bleTx || !bleSubscribed || bleConn == 0xFFFF) return;
  size_t chunk = 20;                                          // default MTU 23 - 3
  uint16_t mtu = bleServer->getPeerMTU(bleConn);
  if (mtu > 23) chunk = min((size_t)(mtu - 3), (size_t)180);
  for (size_t i = 0; i < n; i += chunk) { bleTx->setValue(d + i, min(chunk, n - i)); bleTx->notify(); }
}
static void setup();
};

// Prints to USB serial and, line by line, to the Bluetooth app.
class OutPrint : public Print {
  char line[160]; size_t len = 0;
  void put(uint8_t c) {
    line[len++] = (char)c;
    if (c == '\n' || len == sizeof(line)) { BleLink::send((const uint8_t*)line, len); len = 0; }
  }
 public:
  size_t write(uint8_t c) override { Serial.write(c); put(c); return 1; }
  size_t write(const uint8_t* b, size_t n) override { Serial.write(b, n); for (size_t i = 0; i < n; i++) put(b[i]); return n; }
} Out;

class BleServerCb : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer* s, NimBLEConnInfo& ci) override { bleConn = ci.getConnHandle(); }
  void onDisconnect(NimBLEServer* s, NimBLEConnInfo& ci, int reason) override { bleConn = 0xFFFF; bleSubscribed = false; }
} bleServerCb;
class BleTxCb : public NimBLECharacteristicCallbacks {
  void onSubscribe(NimBLECharacteristic* c, NimBLEConnInfo& ci, uint16_t sub) override {
    bleSubscribed = sub != 0;
    if (sub) bleJustSubscribed = true;
  }
} bleTxCb;
class BleRxCb : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* c, NimBLEConnInfo& ci) override {
    NimBLEAttValue v = c->getValue();
    for (size_t i = 0; i < v.length(); i++) { char ch = (char)v.data()[i]; xQueueSend(bleCmdQ, &ch, 0); }
  }
} bleRxCb;

void BleLink::setup() {
  bleCmdQ = xQueueCreate(32, sizeof(char));
  bleServer = NimBLEDevice::createServer();
  bleServer->setCallbacks(&bleServerCb);
  bleServer->advertiseOnDisconnect(true);
  NimBLEService* nus = bleServer->createService(NUS_SERVICE);
  bleTx = nus->createCharacteristic(NUS_TX, NIMBLE_PROPERTY::NOTIFY);
  bleTx->setCallbacks(&bleTxCb);
  NimBLECharacteristic* rx = nus->createCharacteristic(NUS_RX, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
  rx->setCallbacks(&bleRxCb);
  nus->start();
  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  NimBLEAdvertisementData ad, sr;
  ad.setFlags(BLE_HS_ADV_F_DISC_GEN | BLE_HS_ADV_F_BREDR_UNSUP);
  ad.addServiceUUID(NimBLEUUID(NUS_SERVICE));
  sr.setName("arc-controller");
  adv->setAdvertisementData(ad);
  adv->setScanResponseData(sr);
  adv->start();
}

// Declared up here so the Arduino IDE's auto-generated prototypes can see it.
enum AirState { AIR_EMPTY, AIR_PUMP_ON, AIR_PUMP_OFF, AIR_DEFLATING };

// ---------------- Hardware switches ----------------
#define HW_UNO_LINK 1        // 1 = pump/valve through the UNO: IO22 -> UNO D10, inflate button IO21 -> GND
#define HW_MCP23017 0        // 1 = pump/valve/inflate button wired through the MCP23017 (old build)
#define MCP23017_ADDR 0x27   // I2C address: SG-IO-E017 address switches A0-A2 all at 1 = 0x27, all at 0 = 0x20
#define HW_LED_RING 0        // 1 = WS2812B ring wired to IO25 through the 74AHCT125
#define HW_POWER_BTN 1       // IO32 button to GND (input only, safe to leave on)
#define SCREEN_ROTATION 2    // 2 = portrait, flipped (USB-C edge up). 0 = USB-C edge down.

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
const unsigned long DEMO_YELLOW = 3000UL, DEMO_RED = 5000UL, DEMO_MAX_HOLD = 30000UL;   // fill after 5 s still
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
LGFX_Sprite topSpr(&tft), moveSpr(&tft), cardsSpr(&tft), footSpr(&tft);

// Arc palette
uint16_t C_BG, C_CARD, C_CARDLINE, C_INK, C_INK2, C_MUTED, C_GREEN, C_MINT, C_AMBER, C_ORANGE, C_TRACK, C_DIM;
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
bool systemOn = true;         // power button: off = screen dark, cushion vented, no auto fill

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
  if (!plotterMode) { Out.print(F("Air State -> ")); Out.println(airName(s)); }
}

unsigned long pumpedSinceVent() { return pumpMsSinceVent + (pumpOnSince ? millis() - pumpOnSince : 0); }

// No vent before a fill: keep the air that is in and only top it up (no pressure sensor, so the
// pump time since the last full vent stands for the amount of air). Already full -> just hold.
// Manual press (button, 'i', web app): pump up to INFLATE_MS more each press, so a press always
// adds air, until MAX_PUMP_MS of pumping since the last full vent (safety cap, no pressure sensor).
unsigned long fillGoalMs = INFLATE_MS;     // stop the pump when pumpedSinceVent() reaches this
void requestFill(bool manual) {
  manualControlActive = manual;
  fillAfterVent = false;
  if (manual) {
    if (pumpMsSinceVent >= MAX_PUMP_MS) {
      Out.println(F("Pump limit reached (45 s since the last full vent). Let the air out first."));
      enterAir(AIR_PUMP_OFF); return;
    }
    fillGoalMs = min(pumpMsSinceVent + INFLATE_MS, MAX_PUMP_MS);
  } else {
    if (pumpMsSinceVent >= INFLATE_MS) { enterAir(AIR_PUMP_OFF); return; }
    fillGoalMs = INFLATE_MS;
  }
  enterAir(AIR_PUMP_ON);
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

// ---------------- Screen: dark arc look (ring gauge, movement, knee, turns, next turn) ----------------
// Layout from the Dec 2026 dark mock-up. The GFX fonts have no degree sign, so '*' in a string is drawn
// as a small ring. There is no clock on the board, so "today" means the last 24 h since power-on, and
// the movement chart's times count back from now.
const int SCR_W = 320;
const int TOP_Y = 0, TOP_H = 250;       // header + ring gauge
const int MOVE_Y = 250, MOVE_H = 106;   // movement over the last 36 bins
const int CARDS_Y = 356, CARDS_H = 84;  // knee angle + turns today
const int FOOT_Y = 440, FOOT_H = 40;    // next turn bar

const uint32_t H_BG = 0x0D1E19, H_CARD = 0x142C25, H_CARDLINE = 0x1E3B33, H_INK = 0xEAF6EF, H_INK2 = 0xB4CCC1,
               H_MUTED = 0x7E9C90, H_GREEN = 0x2FA58A, H_MINT = 0x7BE0A6, H_AMBER = 0xFFB547, H_ORANGE = 0xE5673A,
               H_TRACK = 0x1F3A32, H_DIM = 0x2C4A41;
void initColours() {
  C_BG = rgb(H_BG); C_CARD = rgb(H_CARD); C_CARDLINE = rgb(H_CARDLINE); C_INK = rgb(H_INK); C_INK2 = rgb(H_INK2);
  C_MUTED = rgb(H_MUTED); C_GREEN = rgb(H_GREEN); C_MINT = rgb(H_MINT); C_AMBER = rgb(H_AMBER);
  C_ORANGE = rgb(H_ORANGE); C_TRACK = rgb(H_TRACK); C_DIM = rgb(H_DIM);
}
uint16_t mix(uint32_t a, uint32_t b, float t) {
  t = constrain(t, 0.0f, 1.0f);
  auto ch = [&](int sh) { int x = (a >> sh) & 255, y = (b >> sh) & 255; return (uint8_t)lroundf(x + (y - x) * t); };
  return tft.color565(ch(16), ch(8), ch(0));
}

// ---- Movement history: 36 bins (10 min each = 6 h; 10 s each = 6 min with demo timing) ----
const int NBINS = 36;
const int TURN_GOAL = 8;                 // turns a day (the dots in "Turns today")
float binAct[NBINS];                     // knee movement in each bin, degrees added up
uint8_t binTurns[NBINS];                 // moves counted as a turn in each bin (the amber flags)
long lastBin = -1;
unsigned long binMsUsed = 0, dayStart = 0;
float prevActAngle = NAN;
int turnsToday = 0;
unsigned long binMs() { return demoTiming ? 10000UL : 600000UL; }
void rollBins(unsigned long now) {
  unsigned long bm = binMs();
  if (bm != binMsUsed) {                 // first call, or the timing mode changed: start over
    memset(binAct, 0, sizeof binAct); memset(binTurns, 0, sizeof binTurns);
    binMsUsed = bm; lastBin = now / bm; return;
  }
  long b = now / bm;
  if (b - lastBin > NBINS) lastBin = b - NBINS;
  while (lastBin < b) { lastBin++; binAct[lastBin % NBINS] = 0; binTurns[lastBin % NBINS] = 0; }
}
void noteActivity(unsigned long now) {   // called every sample while the knee angle is valid
  rollBins(now);
  if (!isnan(prevActAngle)) binAct[lastBin % NBINS] += fminf(fabsf(kneeAngle - prevActAngle), 20.0f);
  prevActAngle = kneeAngle;
}
void noteTurn(unsigned long now) {       // called when a move is detected
  rollBins(now);
  if (now - dayStart >= 86400000UL) { dayStart = now; turnsToday = 0; }
  if (binTurns[lastBin % NBINS] < 255) binTurns[lastBin % NBINS]++;
  turnsToday++;
}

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

void card(LGFX_Sprite& s, int x, int y, int w, int h, int r, uint16_t fill, uint16_t line) {
  s.fillRoundRect(x, y, w, h, r, line);
  s.fillRoundRect(x + 1, y + 1, w - 2, h - 2, r - 1, fill);
}

// Letter-spaced small capitals. Datum middle_left. Returns the end x; draw = false only measures.
int eyebrowDo(LGFX_Sprite& s, const char* t, int x, int y, uint16_t c, bool draw) {
  s.setFont(&fonts::FreeSansBold9pt7b);
  s.setTextSize(0.68f);
  s.setTextDatum(middle_left);
  s.setTextColor(c);
  char ch[2] = {0, 0};
  for (const char* p = t; *p; p++) { ch[0] = *p; if (draw) s.drawString(ch, x, y); x += s.textWidth(ch) + 2; }
  s.setTextSize(1);
  return x;
}
int eyebrow(LGFX_Sprite& s, const char* t, int x, int y, uint16_t c) { return eyebrowDo(s, t, x, y, c, true); }

void drawStatic() {
  tft.fillScreen(C_BG);
}

void pebbleIcon(LGFX_Sprite& s, int cx, int cy, bool ok) {
  if (ok) s.fillEllipse(cx, cy, 6, 8, C_MINT);
  else { s.drawEllipse(cx, cy, 6, 8, C_MUTED); s.drawEllipse(cx, cy, 5, 7, C_MUTED); }
}

// 0 = moved, 1 = turn due, 2 = overdue
int stillState(unsigned long still) { return still >= redAfter() ? 2 : (still >= yellowAfter() ? 1 : 0); }

// Header ("arc", pebbles, timing mode) and the ring gauge "since last move".
void drawTop() {
  LGFX_Sprite& s = topSpr;
  s.fillSprite(C_BG);
  s.setFont(&fonts::FreeSansBold18pt7b);
  s.setTextDatum(middle_left);
  s.setTextColor(C_MINT);
  s.drawString("arc", 16, 26);

  bool t = pebbleFresh(ROLE_THIGH), sh = pebbleFresh(ROLE_SHIN);
  const char* mode = airHwOK ? (demoTiming ? "demo" : "real") : "sim";
  s.setFont(&fonts::FreeSans9pt7b);
  s.setTextSize(0.85f);
  s.setTextDatum(middle_right);
  s.setTextColor(C_INK2);
  s.drawString(mode, SCR_W - 14, 24);
  int x = SCR_W - 14 - s.textWidth(mode) - 14;
  s.setTextSize(1);
  pebbleIcon(s, x, 24, sh);         // right: shin pebble
  pebbleIcon(s, x - 18, 24, t);     // left: thigh pebble

  // ring: 270 degrees from bottom left over the top to bottom right; full scale = 1.25 x overdue time
  const int cx = 160, cy = 146, R = 90, W = 12;
  const float A0 = 135, SWEEP = 270;
  unsigned long still = millis() - lastMoveMs;
  float scale = redAfter() * 1.25f;
  auto ang = [&](float ms) { return A0 + SWEEP * constrain(ms / scale, 0.0f, 1.0f); };
  auto px = [&](float a, float r) { return (int)lroundf(cx + r * cosf(a * DEG_TO_RAD)); };
  auto py = [&](float a, float r) { return (int)lroundf(cy + r * sinf(a * DEG_TO_RAD)); };
  s.fillArc(cx, cy, R - W / 2, R + W / 2, A0, A0 + SWEEP, C_TRACK);
  s.fillCircle(px(A0 + SWEEP, R), py(A0 + SWEEP, R), W / 2, C_TRACK);
  bool live = kneeValid && !calibrating;
  float aNow = live ? ang(still) : A0, aDue = ang(yellowAfter()), aEnd = A0 + SWEEP;
  s.fillCircle(px(A0, R), py(A0, R), W / 2, C_GREEN);
  for (float a = A0; a < aNow; a += 3) {
    float a1 = fminf(a + 3.5f, aNow);
    uint16_t c = a < aDue ? mix(H_GREEN, H_MINT, (a - A0) / (aDue - A0)) : mix(H_MINT, H_AMBER, (a - aDue) / ((aEnd - aDue) * 0.5f));
    s.fillArc(cx, cy, R - W / 2, R + W / 2, a, a1, c);
  }
  // ticks outside the ring, with labels at "due" and "overdue"
  for (int i = 0; i <= 10; i++) {
    float a = A0 + SWEEP * i / 10;
    int r0 = R + W / 2 + 4, r1 = R + W / 2 + (i % 2 ? 7 : 10);
    s.drawLine(px(a, r0), py(a, r0), px(a, r1), py(a, r1), C_DIM);
  }
  char d[16];
  s.setFont(&fonts::FreeSans9pt7b);
  s.setTextSize(0.78f);
  s.setTextDatum(middle_center);
  unsigned long marks[2] = {yellowAfter(), redAfter()};
  for (int i = 0; i < 2; i++) {
    float a = ang(marks[i]);
    s.drawLine(px(a, R + W / 2 + 4), py(a, R + W / 2 + 4), px(a, R + W / 2 + 10), py(a, R + W / 2 + 10), i ? C_ORANGE : C_AMBER);
    fmtDur(d, sizeof d, marks[i]);
    s.setTextColor(C_MUTED);
    s.drawString(d, px(a, R + W / 2 + 22), py(a, R + W / 2 + 22));
  }
  s.setTextSize(1);
  if (live) {                                   // knob at "now": amber ring
    int kx = px(aNow, R), ky = py(aNow, R);
    s.fillCircle(kx, ky, 10, C_BG);
    s.fillCircle(kx, ky, 8, C_AMBER);
    s.fillCircle(kx, ky, 4, C_BG);
  }

  // centre text
  const char* eb = "SINCE LAST MOVE";
  int ew = eyebrowDo(s, eb, 0, 0, C_MUTED, false);
  eyebrow(s, eb, cx - ew / 2, cy - 40, C_MUTED);
  s.setTextDatum(middle_center);
  s.setTextColor(C_INK);
  char sub[48];
  uint16_t subC = C_AMBER;
  if (!live) {
    s.setFont(&fonts::FreeSans18pt7b);
    s.drawString("--", cx, cy);
    bool both = pebbleFresh(ROLE_THIGH) && pebbleFresh(ROLE_SHIN);
    snprintf(sub, sizeof sub, "%s", calibrating ? "keep the leg straight" : (both ? "waiting for the knee" : "looking for pebbles"));
    subC = C_MUTED;
  } else {
    fmtDur(d, sizeof d, still);
    s.setFont(&fonts::FreeSans24pt7b);
    s.setTextSize(strlen(d) > 5 ? 0.95f : 1.15f);
    s.drawString(d, cx, cy);
    s.setTextSize(1);
    int st = stillState(still);
    if (st == 0) { fmtDur(d, sizeof d, yellowAfter()); snprintf(sub, sizeof sub, "turn due at %s", d); }
    else if (st == 1) snprintf(sub, sizeof sub, "turn due now");
    else { snprintf(sub, sizeof sub, "overdue: move the knee"); subC = C_ORANGE; }
  }
  s.setFont(&fonts::FreeSans9pt7b);
  s.setTextSize(0.85f);
  s.setTextColor(subC);
  s.drawString(sub, cx, cy + 38);
  s.setTextSize(1);
  s.pushSprite(0, TOP_Y);
}

// Movement card: one bar per bin (knee movement), amber flags where a turn was counted.
void drawMovement() {
  LGFX_Sprite& s = moveSpr;
  unsigned long now = millis();
  rollBins(now);
  s.fillSprite(C_BG);
  card(s, 10, 2, 300, MOVE_H - 6, 18, C_CARD, C_CARDLINE);
  char d[16], title[32];
  fmtDur(d, sizeof d, binMs() * NBINS);
  for (char* p = d; *p; p++) *p = toupper(*p);
  int x = eyebrow(s, "MOVEMENT", 26, 20, C_MUTED);
  s.fillCircle(x + 3, 20, 2, C_MUTED);
  snprintf(title, sizeof title, "LAST %s", d);
  eyebrow(s, title, x + 10, 20, C_MUTED);

  // level from the turns in the last third of the window
  int recent = 0;
  for (int i = 0; i < NBINS / 3; i++) { long k = lastBin - i; if (k >= 0) recent += binTurns[k % NBINS]; }
  const char* lvl = recent == 0 ? "Low" : (recent == 1 ? "Some" : "Good");
  s.setFont(&fonts::FreeSans9pt7b);
  s.setTextSize(0.85f);
  s.setTextDatum(middle_right);
  s.setTextColor(recent == 0 ? C_AMBER : C_MINT);
  s.drawString(lvl, 294, 20);
  s.setTextSize(1);

  const int x0 = 26, x1 = 294, base = 80, hMax = 40;
  float step = (x1 - x0) / (float)NBINS;
  int bw = max(2, (int)(step - 2.5f));
  float top = 30;                                   // degrees: bars never scale below this
  for (int i = 0; i < NBINS; i++) { long k = lastBin - (NBINS - 1) + i; if (k >= 0) top = fmaxf(top, binAct[k % NBINS]); }
  for (int i = 0; i < NBINS; i++) {
    long k = lastBin - (NBINS - 1) + i;
    int bx = x0 + (int)(i * step);
    float act = k >= 0 ? binAct[k % NBINS] : 0;
    int h = (int)lroundf(act / top * hMax);
    if (h < 3) { s.fillRoundRect(bx, base - 3, bw, 3, 1, C_DIM); h = 3; }
    else s.fillRoundRect(bx, base - h, bw, h, 2, mix(H_GREEN, H_MINT, (float)h / hMax));
    if (k >= 0 && binTurns[k % NBINS]) {
      int fx = bx + bw / 2;
      s.drawFastVLine(fx, 31, base - h - 33, C_AMBER);
      s.fillTriangle(fx, 29, fx + 6, 32, fx, 35, C_AMBER);
    }
  }
  // times back from now
  s.setFont(&fonts::FreeSans9pt7b);
  s.setTextSize(0.72f);
  s.setTextColor(C_MUTED);
  for (int i = 0; i < 3; i++) {
    char lab[16];
    fmtDur(d, sizeof d, binMs() * NBINS * (3 - i) / 3);
    snprintf(lab, sizeof lab, "-%s", d);
    s.setTextDatum(i == 0 ? top_left : top_center);
    s.drawString(lab, i == 0 ? x0 : x0 + (x1 - x0) * i / 3, 86);
  }
  s.setTextDatum(top_right);
  s.drawString("now", x1, 86);
  s.setTextSize(1);
  s.pushSprite(0, MOVE_Y);
}

// Knee angle card (left) and turns today card (right).
void drawCards() {
  LGFX_Sprite& s = cardsSpr;
  s.fillSprite(C_BG);
  const int ch = CARDS_H - 6;
  card(s, 10, 2, 146, ch, 18, C_CARD, C_CARDLINE);
  card(s, 164, 2, 146, ch, 18, C_CARD, C_CARDLINE);

  eyebrow(s, "KNEE ANGLE", 24, 18, C_MUTED);
  s.setTextDatum(top_left);
  bool live = kneeValid && !calibrating;
  if (!live) {
    s.setFont(&fonts::FreeSansBold18pt7b);
    s.setTextColor(C_INK);
    s.drawString("--", 24, 32);
    s.setFont(&fonts::FreeSans9pt7b);
    s.setTextSize(0.75f);
    s.setTextColor(C_MUTED);
    s.drawString(calibrating ? "setting zero" : "no pebbles", 70, 44);
    s.setTextSize(1);
  } else {
    char b[16];
    snprintf(b, sizeof b, "%.0f*", kneeAngle);
    s.setFont(&fonts::FreeSansBold18pt7b);
    drawDegText(s, b, 22, 32, C_INK);
    // small side view: thigh flat, shin bent down by the angle, range since reset in mint
    const int kx = 118, ky = 44;
    const float R = 20;
    s.fillArc(kx, ky, R - 1.5f, R + 1.5f, 0, 90, C_TRACK);
    if (!isnan(romMin) && romMax > romMin)
      s.fillArc(kx, ky, R - 1.5f, R + 1.5f, constrain(romMin, 0.0f, 90.0f), constrain(romMax, 0.0f, 90.0f), C_MINT);
    float a = constrain(kneeAngle, -10.0f, 100.0f) * DEG_TO_RAD;
    s.drawWideLine(kx - 34, ky, kx, ky, 2.5f, C_INK);
    s.drawWideLine(kx, ky, kx + 30 * cosf(a), ky + 30 * sinf(a), 2.5f, C_INK);
    s.fillCircle(kx - 34, ky, 3, C_INK);
    s.fillCircle(kx + lroundf(30 * cosf(a)), ky + lroundf(30 * sinf(a)), 3, C_MINT);
    s.fillCircle(kx, ky, 5, C_INK);
    s.fillCircle(kx, ky, 2, C_CARD);
  }

  eyebrow(s, "TURNS TODAY", 178, 18, C_MUTED);
  char n[8], g[8];
  snprintf(n, sizeof n, "%d", turnsToday);
  snprintf(g, sizeof g, "/%d", TURN_GOAL);
  s.setTextDatum(baseline_left);
  s.setFont(&fonts::FreeSansBold18pt7b);
  s.setTextColor(C_INK);
  s.drawString(n, 177, 58);
  int gx = 177 + s.textWidth(n) + 2;
  s.setFont(&fonts::FreeSans12pt7b);
  s.setTextColor(C_MUTED);
  s.drawString(g, gx, 58);
  for (int i = 0; i < TURN_GOAL; i++) {
    int dx = 184 + i * 15, dy = 69;
    if (i < turnsToday) s.fillCircle(dx, dy, 5, C_MINT);
    else if (i == turnsToday) { s.fillCircle(dx, dy, 5, C_AMBER); s.fillCircle(dx, dy, 3, C_CARD); }
    else { s.drawCircle(dx, dy, 5, C_DIM); s.drawCircle(dx, dy, 4, C_DIM); }
  }
  s.pushSprite(0, CARDS_Y);
}

// Bottom bar: next turn countdown (or what the calf cushion is doing) and a progress line.
void drawFooter() {
  LGFX_Sprite& s = footSpr;
  s.fillSprite(C_BG);
  card(s, 10, 2, 300, FOOT_H - 6, 17, C_CARD, C_CARDLINE);
  unsigned long now = millis(), still = now - lastMoveMs;
  char msg[48], d[16];
  uint16_t dot = C_AMBER;
  float frac = (float)still / yellowAfter();
  switch (air) {
    case AIR_PUMP_ON: snprintf(msg, sizeof msg, "Calf cushion filling"); dot = C_MINT; frac = (float)pumpedSinceVent() / fillGoalMs; break;
    case AIR_PUMP_OFF: fmtDur(d, sizeof d, now - airStateStart); snprintf(msg, sizeof msg, "Cushion holding %s", d); dot = C_MINT;
                       frac = (float)(now - airStateStart) / maxHold(); break;
    case AIR_DEFLATING: snprintf(msg, sizeof msg, "Letting air out"); dot = C_MUTED; frac = (float)(now - airStateStart) / DEFLATE_MS; break;
    default: {
      int st = stillState(still);
      if (!(kneeValid && !calibrating)) { snprintf(msg, sizeof msg, "Waiting for the knee"); dot = C_MUTED; frac = 0; }
      else if (st == 0) { fmtDur(d, sizeof d, yellowAfter() - still); snprintf(msg, sizeof msg, "Next turn in %s", d); }
      else if (st == 1) snprintf(msg, sizeof msg, "Turn due now");
      else { snprintf(msg, sizeof msg, "Help the knee move"); dot = C_ORANGE; }
    }
  }
  s.fillCircle(28, 19, 5, dot);
  s.setFont(&fonts::FreeSans9pt7b);
  s.setTextDatum(middle_left);
  s.setTextColor(C_INK);
  s.drawString(msg, 42, 19);
  int lx0 = 42 + s.textWidth(msg) + 14, lx1 = 292;
  if (lx1 - lx0 > 20) {
    s.fillRoundRect(lx0, 18, lx1 - lx0, 3, 1, C_DIM);
    int fw = (int)((lx1 - lx0) * constrain(frac, 0.0f, 1.0f));
    for (int i = 0; i < fw; i += 2) s.fillRect(lx0 + i, 18, min(2, fw - i), 3, mix(H_MINT, H_AMBER, (float)i / (lx1 - lx0)));
  }
  s.pushSprite(0, FOOT_Y);
}

void drawAll() { drawTop(); drawMovement(); drawCards(); drawFooter(); }

// ---------------- Serial (same protocol as airhold1116.ino) ----------------
void printHelp() {
  Out.println(F("i inflate & hold | d deflate now | b re-arm | p pump test | o valve test"));
  Out.println(F("l LED test | c re-zero | r reset range | t demo/real timing | v text/plotter | s status | ? help"));
}

void printPods() {
  Out.print(F("Thigh IMU (pebble): ")); Out.println(pebbleFresh(ROLE_THIGH) ? F("OK") : F("NOT FOUND"));
  Out.print(F("Shin IMU (pebble): "));  Out.println(pebbleFresh(ROLE_SHIN) ? F("OK") : F("NOT FOUND"));
}

void handleCommand(char cmd) {
  switch (cmd) {
    case 'i': if (systemOn && air != AIR_PUMP_ON) requestFill(true); break;
    case 'd': manualControlActive = false; fillAfterVent = false; enterAir(AIR_DEFLATING); break;
    case 'b': armed = true; lastMoveMs = millis(); Out.println(F("Re-armed. Timer reset.")); break;
    case 'p':
      if (air == AIR_PUMP_ON) break;
      Out.println(F("Pump test: ON for 1 s"));
      setValveVent(false); setPump(true); delay(1000); enterAir(AIR_PUMP_OFF);
      break;
    case 'o':
      if (air == AIR_PUMP_ON) { Out.println(F("Busy. Pump is currently ON.")); break; }
      Out.println(F("Valve click test (ON 2 s)"));
      setPump(false); setValveVent(true); delay(2000); enterAir(AIR_EMPTY);
      break;
    case 'l': {
      const uint8_t c[5][3] = {{255, 0, 0}, {0, 255, 0}, {0, 0, 255}, {255, 150, 0}, {255, 255, 255}};
      for (int i = 0; i < 5; i++) { setRing(c[i][0] / 4, c[i][1] / 4, c[i][2] / 4); delay(300); }
      setRing(0, 0, 0);
      break;
    }
    case 'c': startCalibration(); Out.println(F("Re-zeroing: keep the leg straight for 3 s.")); break;
    case 'r': resetROM(); Out.println(F("Range of motion reset.")); break;
    case 't':
      demoTiming = !demoTiming; lastMoveMs = millis();
      Out.println(demoTiming ? F("DEMO timing (seconds)") : F("REAL timing (minutes)"));
      break;
    case 'v': plotterMode = !plotterMode; break;
    case 's':
      Out.print(F("knee ")); Out.print(kneeAngle, 1);
      Out.print(F(" | still s ")); Out.print((millis() - lastMoveMs) / 1000);
      Out.print(F(" | air ")); Out.print(airName(air));
      Out.print(F(" | armed ")); Out.print(armed ? F("yes") : F("no"));
      Out.print(F(" | range ")); Out.println(isnan(romMin) ? 0.0f : romMax - romMin, 1);
      printPods();
      break;
    case '?': printHelp(); break;
    default: break;
  }
}

// ---------------- Buttons ----------------
// Short press of the power button: whole system off (pump off, cushion vented, screen and ring dark,
// no movement tracking or auto fill) or back on (screen on, timer restarted). The ESP32 keeps running
// so it can keep telling the UNO "pump off".
void setSystem(bool on) {
  systemOn = on;
  manualControlActive = false; fillAfterVent = false;
  if (on) {
    screenOn = true; tft.setBrightness(200); drawStatic();
    lastMoveMs = millis(); armed = true; moveCandidateMs = 0; lastMoveAngle = kneeAngle;
    Out.println(F("System ON"));
  } else {
    setPump(false);
    if (air != AIR_EMPTY) enterAir(AIR_DEFLATING);      // let the air out, then the valve closes
    screenOn = false; tft.setBrightness(0); setRing(0, 0, 0);
    Out.println(F("System OFF"));
  }
}
bool lastPwr = true, lastInf = true;
unsigned long pwrDownAt = 0;
void readButtons() {
#if HW_POWER_BTN
  bool p = digitalRead(PIN_POWER_BTN);
  if (lastPwr && !p) pwrDownAt = millis();
  if (!lastPwr && p && pwrDownAt) {
    unsigned long held = millis() - pwrDownAt;
    if (held >= 3000 && systemOn) { startCalibration(); resetROM(); }   // long press: re-zero + reset range
    else if (held > 40) setSystem(!systemOn);                 // short press: whole system on/off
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
    if (systemOn && lastInf && !f && air != AIR_PUMP_ON) requestFill(true);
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
  initColours();
  for (LGFX_Sprite* s : {&topSpr, &moveSpr, &cardsSpr, &footSpr}) { s->setPsram(true); s->setColorDepth(16); }
  topSpr.createSprite(SCR_W, TOP_H);
  moveSpr.createSprite(SCR_W, MOVE_H);
  cardsSpr.createSprite(SCR_W, CARDS_H);
  footSpr.createSprite(SCR_W, FOOT_H);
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
    Out.print(F("MCP23017 not found at 0x")); Out.print(MCP23017_ADDR, HEX);
    Out.println(F(": pump and valve stay off. Check the wiring and the address switches."));
  }
#endif

  NimBLEDevice::init("arc-controller");
  BleLink::setup();          // app link first: the GATT server cannot be set up once scanning has started
  NimBLEScan* scan = NimBLEDevice::getScan();
  scan->setScanCallbacks(&scanCallbacks, true);   // true = report every advert (live tilt updates)
  scan->setActiveScan(false);                     // pebbles only broadcast, no scan response needed
  scan->setInterval(100);
  scan->setWindow(60);                            // leave radio time for the app link
  scan->setMaxResults(0);                         // don't keep a device list, just the callbacks
  scan->start(0, false);                          // 0 = scan forever

  Out.println(F("\nBooting ARC controller (CrowPanel 3.5\", pebbles over Bluetooth)"));
  Out.println(airHwOK ? F("Air hardware: ON") : F("Air hardware: simulated (HW_UNO_LINK and HW_MCP23017 = 0, or MCP not found)"));

  // Wait up to 8 s for both pebbles, drawing the screen meanwhile.
  unsigned long t0 = millis();
  while (millis() - t0 < 8000 && !(pebbleFresh(ROLE_THIGH) && pebbleFresh(ROLE_SHIN))) {
    drawAll(); delay(200);
  }
  printPods();
  startCalibration();
  lastMoveMs = millis();
  enterAir(AIR_DEFLATING);
  Out.println(F("Venting after boot reset (15 s). Keep leg straight."));
  printHelp();
}

// ---------------- Main loop ----------------
bool lastThighOK = false, lastShinOK = false;
unsigned long lastDraw = 0, lastSlowDraw = 0, lastPodsPrint = 0, lastUnoSend = 0;

void loop() {
  unsigned long now = millis();
  while (Serial.available()) handleCommand(Serial.read());
  char bc;
  while (bleCmdQ && xQueueReceive(bleCmdQ, &bc, 0) == pdTRUE) handleCommand(bc);
  if (bleJustSubscribed) {                        // tell a newly connected app the current state
    bleJustSubscribed = false;
    Out.println(F("Bluetooth app connected"));
    Out.println(demoTiming ? F("DEMO timing (seconds)") : F("REAL timing (minutes)"));
    Out.print(F("Air State -> ")); Out.println(airName(air));
    Out.print(F("Thigh IMU (pebble): ")); Out.println(pebbleFresh(ROLE_THIGH) ? F("OK") : F("NOT FOUND"));
    Out.print(F("Shin IMU (pebble): "));  Out.println(pebbleFresh(ROLE_SHIN) ? F("OK") : F("NOT FOUND"));
  }
  // The pebble scan can stop when the app connects or drops; start it again so the pebbles keep coming in.
  static unsigned long lastScanCheck = 0;
  if (now - lastScanCheck >= 1000) {
    lastScanCheck = now;
    NimBLEScan* sc = NimBLEDevice::getScan();
    if (!sc->isScanning()) { sc->start(0, false); Out.println(F("Pebble scan restarted")); }
  }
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
        Out.println(F("Re-zeroed."));
      } else {
        calibrateUntil = now + 1000;      // keep waiting until both pebbles are there
      }
    }

    if (systemOn && kneeValid && !calibrating) {
      noteActivity(now);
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
          noteTurn(now);
          if (!manualControlActive && (air == AIR_PUMP_ON || air == AIR_PUMP_OFF)) enterAir(AIR_DEFLATING);
        }
      } else {
        moveCandidateMs = 0;
      }
    }

    unsigned long still = now - lastMoveMs;

    // 2) Air state machine (top-up fill, no vent first; pump cap)
    switch (air) {
      case AIR_EMPTY:
        if (systemOn && armed && still >= redAfter() && kneeValid) requestFill(false);
        break;
      case AIR_PUMP_ON: {
        unsigned long pumped = pumpedSinceVent();   // top-up: stop once the total reaches one full fill
        if (pumped >= fillGoalMs || pumped >= MAX_PUMP_MS) enterAir(AIR_PUMP_OFF);
        break;
      }
      case AIR_PUMP_OFF:
        if (!manualControlActive && now - airStateStart >= maxHold()) {
          if (!plotterMode) Out.println(F("Max hold limit. Deflating."));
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
    if (!systemOn) setRing(0, 0, 0);
    else if (air == AIR_DEFLATING) setRing(0, 0, 60);
    else if (still >= redAfter()) setRing(60, 0, 0);
    else if (still >= yellowAfter()) setRing(60, 36, 0);
    else setRing(0, 60, 0);
  }

  // 4) Serial output: same lines as airhold1116.ino (plotter adds rom)
  if (now - lastPrint >= (plotterMode ? 50UL : 500UL)) {
    lastPrint = now;
    if (kneeValid && !calibrating) {
      if (plotterMode) {
        Out.print(F("knee:")); Out.print(kneeAngle, 1);
        Out.print(F(",thigh:")); Out.print(thighTilt, 1);
        Out.print(F(",shin:")); Out.print(shinTilt, 1);
        Out.print(F(",air:")); Out.print((int)air * 10);
        Out.print(F(",rom:")); Out.println(isnan(romMin) ? 0.0f : romMax - romMin, 1);
      } else {
        Out.print(F("knee ")); Out.print(kneeAngle, 1);
        Out.print(F(" deg | still ")); Out.print((now - lastMoveMs) / 1000);
        Out.print(F(" s | System Status: ")); Out.println(airName(air));
      }
    }
  }

  // 5) Screen: knee and turns cards 8x per second, the rest twice per second
  if (screenOn && now - lastDraw >= 125) { lastDraw = now; drawCards(); }
  if (screenOn && now - lastSlowDraw >= 500) { lastSlowDraw = now; drawTop(); drawMovement(); drawFooter(); }
}

/* 
   KNEE SLEEVE PROTOTYPE v3.5 (UNO): Enhanced Air Hold Mode, calmer movement detection
   Board: Arduino Uno (or Elegoo UNO R3)
   Serial Monitor: 115200 baud
   
   Behavior: 
   - 'i': Inflates for 30s, then enters AIR_PUMP_OFF (Air Hold) indefinitely.
   - 'd': Interrupts any state and forces deflation immediately.
   - Pump remains ON during inflation and deflation, controlled by valve routing.
*/

#include <Wire.h>

// ---------------- Pins ----------------
const uint8_t PIN_PUMP = 3;         // Pump MOS module SIG (PWM)
const uint8_t PIN_VALVE = 4;        // Valve MOS module SIG
const uint8_t PIN_R = 5, PIN_G = 6, PIN_B = 9; // RGB LED (all PWM)

// ---------------- Hardware options ----------------
const bool COMMON_ANODE = false;    // true if RGB LED's longest leg is wired to 5V
const bool VALVE_NORMALLY_OPEN = true; 
const uint8_t PUMP_DUTY = 255;       // 0-255 fill/flow speed
const uint8_t AXIS_ALONG_LEG = 0;   // 0 = X, 1 = Y axis runs along the leg

// ---------------- Behaviour ----------------
// A movement = knee angle changes by more than MOVE_THRESHOLD_DEG and stays
// changed for MOVE_HOLD_MS. Resting noise was about +/-2-3 deg, so 3 deg
// counted noise as movement. Keep these equal to the web app (js/device.js).
const float MOVE_THRESHOLD_DEG = 8.0;
const unsigned long MOVE_HOLD_MS = 2000;
const unsigned long INFLATE_MS = 30000;    // Pump ON Duration (30 seconds)
const unsigned long DEFLATE_MS = 15000;    // Valve Open Deflate Duration (15 seconds)
const unsigned long SETTLE_MS = 2000;

const unsigned long DEMO_YELLOW = 5000UL;
const unsigned long DEMO_RED = 10000UL;
const unsigned long DEMO_MAX_HOLD = 30000UL;

const unsigned long REAL_YELLOW = 90UL * 60000UL;
const unsigned long REAL_RED = 120UL * 60000UL;
const unsigned long REAL_MAX_HOLD = 20UL * 60000UL;

bool demoTiming = true; 

// ---------------- IMU ----------------
const uint8_t ADDR_THIGH = 0x68;
const uint8_t ADDR_SHIN = 0x69;
bool thighOK = false, shinOK = false;
float thighTilt = 0, shinTilt = 0;
float kneeZero = 0;
float kneeAngle = 0;
float lastMoveAngle = 0;
unsigned long moveCandidateMs = 0;  // when the angle first left the band (0 = inside)
// Low-pass on each tilt, sampled every 20 ms. 0.05 averages over about 1 s
// (was 0.2, about 0.25 s) to calm the +/-2-3 deg jitter at rest.
const float SMOOTH = 0.05;

// ---------------- State (Pump & Valve Flow Control) ----------------
enum AirState { AIR_EMPTY, AIR_PUMP_ON, AIR_PUMP_OFF, AIR_DEFLATING };
AirState air = AIR_DEFLATING;
unsigned long airStateStart = 0;
unsigned long lastMoveMs = 0;
bool armed = true;
bool plotterMode = false;
bool manualControlActive = false; // Tracks if user manually triggered inflation
unsigned long lastPrint = 0, lastSample = 0;

const char* airName(AirState s) {
  switch (s) {
    case AIR_EMPTY:     return "EMPTY";
    case AIR_PUMP_ON:   return "PUMP_ON";
    case AIR_PUMP_OFF:  return "AIR_HOLD"; // Clarified name for feedback
    case AIR_DEFLATING: return "DEFLATING";
  }
  return "?";
}

unsigned long yellowAfter() { return demoTiming ? DEMO_YELLOW : REAL_YELLOW; }
unsigned long redAfter()    { return demoTiming ? DEMO_RED : REAL_RED; }
unsigned long maxHold()     { return demoTiming ? DEMO_MAX_HOLD : REAL_MAX_HOLD; }

// ---------------- Outputs ----------------
void setRGB(uint8_t r, uint8_t g, uint8_t b) {
  if (COMMON_ANODE) {
    r = 255 - r;
    g = 255 - g;
    b = 255 - b;
  }
  analogWrite(PIN_R, r);
  analogWrite(PIN_G, g);
  analogWrite(PIN_B, b);
}

void setPump(bool on) {
  analogWrite(PIN_PUMP, on ? PUMP_DUTY : 0);
}

void setValveHold(bool connectBalloon) {
  bool energize = VALVE_NORMALLY_OPEN ? connectBalloon : !connectBalloon;
  digitalWrite(PIN_VALVE, energize ? HIGH : LOW);
}

void enterAir(AirState s) {
  switch (s) {
    case AIR_PUMP_ON:
      setValveHold(true);   // Seal routing to balloon
      delay(50);
      setPump(true);        // Pump turned ON to inflate
      armed = false;
      break;
      
    case AIR_PUMP_OFF:
      setPump(false);       // [PUMP OFF] Stop the pump during Hold!
      setValveHold(true);   // [VALVE ON/HIGH] Keep valve sealed to lock air inside!
      lastMoveAngle = kneeAngle;
      break;
      
    case AIR_DEFLATING:
      setValveHold(false);  // Open routing to exhaust/deflate path
      delay(50);
      setPump(true);        // Pump remains ON to drive deflation flow
      setRGB(0, 0, 255);    // Visual indicator: BLUE while venting
      break;
      
    case AIR_EMPTY:
      setPump(false);       // Rest state: Pump turned completely OFF
      setValveHold(false);  // Keep valve open
      manualControlActive = false; // Clear manual lock when empty
      break;
  }
  air = s;
  airStateStart = millis();
  if (!plotterMode) {
    Serial.print(F("Air State -> "));
    Serial.println(airName(s));
  }
}

// ---------------- IMU helpers ----------------
bool imuWrite(uint8_t addr, uint8_t reg, uint8_t val) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.write(val);
  return Wire.endTransmission() == 0;
}

bool imuInit(uint8_t addr) {
  if (!imuWrite(addr, 0x6B, 0x00)) return false;
  imuWrite(addr, 0x1A, 0x05);   // on-chip low-pass ~10 Hz (was 0x03, ~44 Hz): less jitter
  imuWrite(addr, 0x1C, 0x00);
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
  return atan2(along, (float)az) * 57.2958;
}

void readIMUs() {
  if (thighOK) {
    float t = imuTilt(ADDR_THIGH);
    if (!isnan(t)) thighTilt += SMOOTH * (t - thighTilt);
  }
  if (shinOK) {
    float t = imuTilt(ADDR_SHIN);
    if (!isnan(t)) shinTilt += SMOOTH * (t - shinTilt);
  }
  kneeAngle = (thighTilt - shinTilt) - kneeZero;
}

void ledTest() {
  const uint8_t c[5][3] = {
    {255, 0, 0},     // Red
    {0, 255, 0},     // Green
    {0, 0, 255},     // Blue
    {255, 150, 0},   // Yellow
    {255, 255, 255}  // White
  };
  for (int i = 0; i < 5; i++) {
    setRGB(c[i][0], c[i][1], c[i][2]);
    delay(300);
  }
  setRGB(0, 0, 0);
}

// ---------------- Setup ----------------
void printHelp() {
  Serial.println(F("i inflate & hold | d deflate now | b re-arm | p pump test | o valve test"));
  Serial.println(F("l LED test | c re-zero | t demo/real timing | v text/plotter | s status | ? help"));
}

void setup() {
  pinMode(PIN_PUMP, OUTPUT);
  pinMode(PIN_VALVE, OUTPUT);
  pinMode(PIN_R, OUTPUT);
  pinMode(PIN_G, OUTPUT);
  pinMode(PIN_B, OUTPUT);
  
  setPump(false);
  setValveHold(false);
  setRGB(0, 0, 255);
  
  Serial.begin(115200);
  Wire.begin();
  Wire.setWireTimeout(3000, true);
  
  thighOK = imuInit(ADDR_THIGH);
  shinOK = imuInit(ADDR_SHIN);
  
  Serial.println(F("\nBooting Knee Sleeve v3.5 [Enhanced Air Hold]"));
  Serial.print(F("Thigh IMU 0x68: ")); Serial.println(thighOK ? F("OK") : F("NOT FOUND"));
  Serial.print(F("Shin IMU 0x69: "));  Serial.println(shinOK ? F("OK") : F("NOT FOUND"));
  
  if (thighOK && shinOK) {
    // Start the smoothed tilts at a real reading (not 0), then settle for 3 s,
    // so the slower SMOOTH still gives an accurate straight-leg zero.
    float t = imuTilt(ADDR_THIGH); if (!isnan(t)) thighTilt = t;
    t = imuTilt(ADDR_SHIN);        if (!isnan(t)) shinTilt = t;
    for (int i = 0; i < 150; i++) {
      readIMUs();
      delay(20);
    }
    kneeZero = thighTilt - shinTilt;
  }
  
  readIMUs();
  lastMoveAngle = kneeAngle;
  lastMoveMs = millis();
  
  enterAir(AIR_DEFLATING);
  Serial.println(F("Venting after boot reset (15 s). Keep leg straight."));
  printHelp();
}

// ---------------- Commands ----------------
void handleSerial() {
  if (!Serial.available()) return;
  char cmd = Serial.read();
  switch (cmd) {
    case 'i': 
      if (air != AIR_PUMP_ON) {
        manualControlActive = true; // Lock into manual control mode
        enterAir(AIR_PUMP_ON);
      }
      break;
    case 'd': 
      manualControlActive = false; // Release lock, force immediate deflate
      enterAir(AIR_DEFLATING);
      break;
    case 'b':
      armed = true;
      lastMoveMs = millis();
      Serial.println(F("Re-armed. Timer reset."));
      break;
    case 'p':
      Serial.println(F("Pump test: Turning ON for 1s then switching to PUMP_OFF"));
      setValveHold(true);
      delay(50);
      setPump(true);
      delay(1000);
      enterAir(AIR_PUMP_OFF);
      break;
    case 'o':
      if (air == AIR_PUMP_ON) {
        Serial.println(F("Busy. Pump is currently ON."));
        break;
      }
      Serial.println(F("Valve click test (ON 2 s)"));
      setPump(false);
      setValveHold(true);
      delay(2000);
      enterAir(AIR_EMPTY);
      break;
    case 'l':
      ledTest();
      break;
    case 'c':
      kneeZero = thighTilt - shinTilt;
      readIMUs();
      lastMoveAngle = kneeAngle;
      Serial.println(F("Re-zeroed."));
      break;
    case 't': 
      demoTiming = !demoTiming;
      lastMoveMs = millis();
      Serial.println(demoTiming ? F("DEMO timing (seconds)") : F("REAL timing (minutes)"));
      break;
    case 'v':
      plotterMode = !plotterMode;
      break;
    case 's':
      Serial.print(F("knee ")); Serial.print(kneeAngle, 1);
      Serial.print(F(" | still s ")); Serial.print((millis() - lastMoveMs) / 1000);
      Serial.print(F(" | air ")); Serial.print(airName(air));
      Serial.print(F(" | armed ")); Serial.println(armed ? F("yes") : F("no"));
      break;
    case '?':
      printHelp();
      break;
    default:
      break;
  }
}

// ---------------- Main loop ----------------
void loop() {
  unsigned long now = millis();
  handleSerial();
  
  if (now - lastSample >= 20) {
    lastSample = now;
    readIMUs();
    
    // 1) Movement detection logic
    bool settling = (air == AIR_PUMP_ON) || (air == AIR_PUMP_OFF && now - airStateStart < SETTLE_MS);
    if (settling) {
      lastMoveAngle = kneeAngle;
      moveCandidateMs = 0;
    } else if (fabs(kneeAngle - lastMoveAngle) > MOVE_THRESHOLD_DEG) {
      // Outside the band: count it only once it has stayed out for MOVE_HOLD_MS
      if (moveCandidateMs == 0) moveCandidateMs = now;
      if (now - moveCandidateMs >= MOVE_HOLD_MS) {
        moveCandidateMs = 0;
        lastMoveAngle = kneeAngle;
        lastMoveMs = now;
        armed = true;

        // Auto-deflate on movement ONLY if it wasn't triggered manually via 'i'
        if (!manualControlActive && (air == AIR_PUMP_ON || air == AIR_PUMP_OFF)) {
          enterAir(AIR_DEFLATING);
        }
      }
    } else {
      moveCandidateMs = 0;  // came back inside the band: just a twitch or noise
    }
    
    unsigned long still = now - lastMoveMs;
    
    // 2) Air state machine based on directional routing logic
    switch (air) {
      case AIR_EMPTY:
        if (armed && still >= redAfter()) {
          enterAir(AIR_PUMP_ON);
        }
        break;
        
      case AIR_PUMP_ON:

if (now - airStateStart >= INFLATE_MS) {
enterAir(AIR_PUMP_OFF); // Automatically transitions into Air Hold!
}
break;
case AIR_PUMP_OFF:
// If triggered by timer (automatic), deflate after max hold.
// If manually triggered ('i'), hold indefinitely until 'd' is pressed.
if (!manualControlActive && (now - airStateStart >= maxHold())) {
if (!plotterMode) Serial.println(F("Max hold limit. Deflating context."));
enterAir(AIR_DEFLATING);
}
break;
case AIR_DEFLATING:
if (now - airStateStart >= DEFLATE_MS) {
lastMoveMs = now;
enterAir(AIR_EMPTY);
}
break;
}


// 3) RGB UI Mapping
if (air == AIR_DEFLATING) {
setRGB(0, 0, 255);
} else if (still >= redAfter()) {
setRGB(255, 0, 0);
} else if (still >= yellowAfter()) {
setRGB(255, 150, 0);
} else {
setRGB(0, 255, 0);
}
}


// 4) Data Outputs
if (now - lastPrint >= (plotterMode ? 50UL : 500UL)) {
lastPrint = now;
if (plotterMode) {
Serial.print(F("knee:"));     Serial.print(kneeAngle, 1);
Serial.print(F(",thigh:"));    Serial.print(thighTilt, 1);
Serial.print(F(",shin:"));     Serial.print(shinTilt, 1);
Serial.print(F(",air:"));      Serial.println((int)air * 10);
} else {
Serial.print(F("knee "));      Serial.print(kneeAngle, 1);
Serial.print(F(" deg | still ")); Serial.print((now - lastMoveMs) / 1000);
Serial.print(F(" s | System Status: ")); Serial.println(airName(air));
}
}
}
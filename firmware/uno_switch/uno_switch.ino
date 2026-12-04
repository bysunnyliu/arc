/*
   ARC UNO SWITCH: the CrowPanel decides, the UNO only switches the pump and the valve.

   Wiring (see "two-board wiring (CrowPanel + UNO).pdf"):
     CrowPanel IO22  -> UNO D10   (commands, 9600 baud)
     CrowPanel GND   -> UNO GND
     UNO D3 -> pump MOS SIG,  UNO D4 -> valve MOS SIG

   The CrowPanel sends one character about 5 times a second:
     '0' all off   '1' pump on   '2' valve on
   No message for 3 s (cable out, CrowPanel off or rebooting) -> both off.
*/
#include <SoftwareSerial.h>

SoftwareSerial link(10, 11);   // receive on D10 (D11 is not used)
const int PUMP = 3, VALVE = 4;
unsigned long lastMsg = 0;

void setup() {
  pinMode(PUMP, OUTPUT);
  pinMode(VALVE, OUTPUT);
  link.begin(9600);
}

void loop() {
  if (link.available()) {
    char c = link.read();
    if (c == '0' || c == '1' || c == '2') {
      digitalWrite(PUMP, c == '1');
      digitalWrite(VALVE, c == '2');
      lastMsg = millis();
    }
  }
  if (millis() - lastMsg > 3000) {
    digitalWrite(PUMP, LOW);
    digitalWrite(VALVE, LOW);
  }
}

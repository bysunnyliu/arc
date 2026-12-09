// arc_cloud.h: the CrowPanel sends its own 5-minute rows to the Google Sheet archive over Wi-Fi
// (the same rows and the same Apps Script as the web app, cloud/arc_telemetry.gs on branch web-app).
//
// - Every knee reading (50 a second) is folded into the current 5-minute row: knee average / lowest /
//   highest, thigh and calf tilt averages, moves, cushion state. Clock: NTP, US Eastern Time.
// - Closed rows wait in a queue (up to 2 days) that is also saved to flash, so a test without Wi-Fi,
//   or a power-off before the upload, loses nothing. Each minute a background task sends the queue
//   and the open row; the sheet updates a row it already has (same time + device).
// - Rows closed before the clock was ever set (no Wi-Fi since boot) get their time once Wi-Fi comes;
//   if the board is switched off before that, those rows can't be placed in time and are dropped.
//
// Settings: arc_secrets.h next to this file (not in git; copy arc_secrets.example.h).
// Included from the main sketch after its globals.

#include <WiFi.h>
#include <WiFiMulti.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <LittleFS.h>
#include <time.h>
#include <sys/time.h>

#if __has_include("arc_secrets.h")
#include "arc_secrets.h"
#endif
#ifndef CLOUD_URL
#define CLOUD_URL ""
#endif
#ifndef CLOUD_KEY
#define CLOUD_KEY ""
#endif
#ifndef CLOUD_DEVICE
#define CLOUD_DEVICE "crowpanel"
#endif
#ifndef WIFI_NETWORKS
#define WIFI_NETWORKS { { "", "" } }
#endif

struct CloudWifi { const char* ssid; const char* pass; };
static const CloudWifi cloudWifi[] = WIFI_NETWORKS;

const uint32_t CLOUD_BLOCK_MS = 300000UL;      // 5 minutes
const int CLOUD_QMAX = 600;                    // closed rows kept while offline (about 2 days)
const int CLOUD_BATCH = 100;                   // rows per upload
const char* CLOUD_QFILE = "/cloudq.bin";
const char* CLOUD_TZ = "EST5EDT,M3.2.0,M11.1.0";   // America/New_York

struct CloudBlock {
  int64_t t;           // block start, epoch ms (0 = clock not known yet)
  uint32_t startMs;    // millis() at block start
  uint32_t n, thN, shN;
  float kSum, kMin, kMax, thSum, shSum;
  uint16_t moves;
  uint8_t air;
  uint8_t pad;
};

bool cloudEnabled = false, cloudWifiOK = false, cloudDirty = false, cloudFsOK = false;
CloudBlock* cloudQ = nullptr;
int cloudQN = 0;
CloudBlock cloudCur;
bool cloudCurOpen = false;
SemaphoreHandle_t cloudMux = nullptr;
volatile uint32_t cloudLastOkMs = 0, cloudSent = 0;
char cloudLastErr[64] = "";
uint32_t cloudLastSave = 0;

int64_t cloudEpochMs() {                       // 0 until NTP has set the clock
  struct timeval tv;
  gettimeofday(&tv, nullptr);
  if (tv.tv_sec < 1700000000) return 0;
  return (int64_t)tv.tv_sec * 1000 + tv.tv_usec / 1000;
}

void cloudOpen(uint32_t nowMs) {
  memset(&cloudCur, 0, sizeof cloudCur);
  cloudCur.kMin = 1e9; cloudCur.kMax = -1e9;
  int64_t e = cloudEpochMs();
  if (e) {                                     // line the row up with the clock's 5-minute marks
    cloudCur.t = (e / CLOUD_BLOCK_MS) * CLOUD_BLOCK_MS;
    cloudCur.startMs = nowMs - (uint32_t)(e - cloudCur.t);
  } else {
    cloudCur.startMs = nowMs;
  }
  cloudCurOpen = true;
}

// place a row in time once the clock is known (only valid in the same boot)
void cloudPlace(CloudBlock& b) {
  if (b.t) return;
  int64_t e = cloudEpochMs();
  if (!e) return;
  int64_t start = e - (int64_t)(millis() - b.startMs);
  b.t = ((start + CLOUD_BLOCK_MS / 2) / CLOUD_BLOCK_MS) * CLOUD_BLOCK_MS;
}

void cloudClose() {                            // caller holds cloudMux
  if (cloudCurOpen && cloudCur.n > 0) {
    cloudPlace(cloudCur);
    if (cloudQN >= CLOUD_QMAX) { memmove(cloudQ, cloudQ + 1, sizeof(CloudBlock) * (CLOUD_QMAX - 1)); cloudQN--; }
    cloudQ[cloudQN++] = cloudCur;
    cloudDirty = true;
  }
  cloudCurOpen = false;
}

// called for every valid knee reading
void cloudSample(uint32_t nowMs, float knee, float thigh, float shin, uint8_t airState) {
  if (!cloudEnabled) return;
  xSemaphoreTake(cloudMux, portMAX_DELAY);
  if (cloudCurOpen && nowMs - cloudCur.startMs >= CLOUD_BLOCK_MS) cloudClose();
  if (!cloudCurOpen) cloudOpen(nowMs);
  CloudBlock& b = cloudCur;
  b.n++; b.kSum += knee;
  if (knee < b.kMin) b.kMin = knee;
  if (knee > b.kMax) b.kMax = knee;
  b.thSum += thigh; b.thN++;
  b.shSum += shin; b.shN++;
  b.air = airState;
  xSemaphoreGive(cloudMux);
}

void cloudNoteMove() {
  if (!cloudEnabled) return;
  xSemaphoreTake(cloudMux, portMAX_DELAY);
  if (cloudCurOpen) cloudCur.moves++;
  xSemaphoreGive(cloudMux);
}

/* ---------- queue in flash ---------- */
void cloudSave() {
  if (!cloudFsOK) return;
  File f = LittleFS.open(CLOUD_QFILE, "w");
  if (!f) return;
  int n = 0;
  for (int i = 0; i < cloudQN; i++) if (cloudQ[i].t) n++;
  f.write((const uint8_t*)&n, sizeof n);
  for (int i = 0; i < cloudQN; i++) if (cloudQ[i].t) f.write((const uint8_t*)&cloudQ[i], sizeof(CloudBlock));
  f.close();
}

void cloudLoad() {
  if (!cloudFsOK || !LittleFS.exists(CLOUD_QFILE)) return;
  File f = LittleFS.open(CLOUD_QFILE, "r");
  int n = 0;
  if (f.read((uint8_t*)&n, sizeof n) == sizeof n && n > 0) {
    n = min(n, CLOUD_QMAX);
    for (int i = 0; i < n; i++) {
      CloudBlock b;
      if (f.read((uint8_t*)&b, sizeof b) != sizeof b) break;
      if (b.t) cloudQ[cloudQN++] = b;         // rows without a time can't be placed after a reboot
    }
  }
  f.close();
}

// called from loop(): closes a row when its 5 minutes are over, saves the queue
void cloudLoop(uint32_t nowMs) {
  if (!cloudEnabled) return;
  static uint32_t lastCheck = 0;
  if (nowMs - lastCheck < 1000) return;
  lastCheck = nowMs;
  xSemaphoreTake(cloudMux, portMAX_DELAY);
  if (cloudCurOpen && nowMs - cloudCur.startMs >= CLOUD_BLOCK_MS) cloudClose();
  if (cloudEpochMs()) for (int i = 0; i < cloudQN; i++) if (!cloudQ[i].t) { cloudPlace(cloudQ[i]); cloudDirty = true; }
  bool save = cloudDirty && nowMs - cloudLastSave > 10000;
  if (save) { cloudSave(); cloudDirty = false; cloudLastSave = nowMs; }
  xSemaphoreGive(cloudMux);
}

/* ---------- upload ---------- */
const char* cloudCushion(uint8_t a) {
  switch (a) { case 0: return "Empty"; case 1: return "Filling"; case 2: return "Holding"; case 3: return "Letting out"; }
  return "";
}

void cloudRowJson(String& s, const CloudBlock& b) {
  time_t sec = (time_t)(b.t / 1000);
  struct tm lt;
  localtime_r(&sec, &lt);
  char et[20];
  strftime(et, sizeof et, "%Y-%m-%d %H:%M", &lt);
  bool night = lt.tm_hour >= 22 || lt.tm_hour < 6;
  char buf[320];
  char th[12] = "\"\"", sh[12] = "\"\"";
  if (b.thN) snprintf(th, sizeof th, "%.1f", b.thSum / b.thN);
  if (b.shN) snprintf(sh, sizeof sh, "%.1f", b.shSum / b.shN);
  snprintf(buf, sizeof buf,
           "{\"t\":%lld,\"time_et\":\"%s\",\"knee_avg\":%.1f,\"knee_min\":%.1f,\"knee_max\":%.1f,"
           "\"thigh_tilt\":%s,\"calf_tilt\":%s,\"moves\":%u,\"cushion\":\"%s\",\"night\":%s,\"stage\":\"\",\"readings\":%u}",
           (long long)b.t, et, b.kSum / b.n, b.kMin, b.kMax, th, sh, b.moves, cloudCushion(b.air),
           night ? "true" : "false", b.n);
  s += buf;
}

bool cloudPost(const String& body, String& err) {
  WiFiClientSecure tls;
  tls.setInsecure();                           // the sheet only receives rows; no secrets come back
  HTTPClient http;
  http.setTimeout(20000);
  http.setFollowRedirects(HTTPC_DISABLE_FOLLOW_REDIRECTS);
  if (!http.begin(tls, CLOUD_URL)) { err = "bad URL"; return false; }
  http.addHeader("Content-Type", "text/plain");
  const char* keep[] = { "Location" };
  http.collectHeaders(keep, 1);
  int code = http.POST(body);
  String loc = http.header("Location");
  String resp = (code == 200) ? http.getString() : "";
  http.end();
  if ((code == 301 || code == 302 || code == 303) && loc.length()) {   // Apps Script answers on a second URL
    if (!http.begin(tls, loc)) { err = "bad redirect"; return false; }
    code = http.GET();
    resp = http.getString();
    http.end();
  }
  if (code != 200) { err = "HTTP " + String(code); return false; }
  if (resp.indexOf("\"ok\":true") < 0) { err = resp.substring(0, 60); return false; }
  return true;
}

// one upload: up to CLOUD_BATCH queued rows plus the open row
bool cloudUploadOnce(bool& more) {
  more = false;
  CloudBlock* batch = (CloudBlock*)malloc(sizeof(CloudBlock) * (CLOUD_BATCH + 1));
  if (!batch) return false;
  int k = 0, taken = 0;
  xSemaphoreTake(cloudMux, portMAX_DELAY);
  while (taken < cloudQN && k < CLOUD_BATCH && cloudQ[taken].t) batch[k++] = cloudQ[taken++];
  more = taken < cloudQN && cloudQ[taken].t;
  bool withCur = false;
  if (cloudCurOpen && cloudCur.n > 0) {
    CloudBlock c = cloudCur;
    cloudPlace(c);
    if (c.t) { batch[k++] = c; withCur = true; }
  }
  xSemaphoreGive(cloudMux);
  if (!k) { free(batch); return true; }

  String body;
  body.reserve(120 + k * 260);
  body += "{\"key\":\""; body += CLOUD_KEY; body += "\",\"device\":\""; body += CLOUD_DEVICE; body += "\",\"rows\":[";
  for (int i = 0; i < k; i++) { if (i) body += ','; cloudRowJson(body, batch[i]); }
  body += "]}";
  free(batch);

  String err;
  bool ok = cloudPost(body, err);
  if (ok) {
    xSemaphoreTake(cloudMux, portMAX_DELAY);
    if (taken) {                               // the sent rows are still at the front of the queue
      memmove(cloudQ, cloudQ + taken, sizeof(CloudBlock) * (cloudQN - taken));
      cloudQN -= taken;
      cloudDirty = true;
    }
    xSemaphoreGive(cloudMux);
    cloudSent += k;
    cloudLastOkMs = millis();
    cloudLastErr[0] = 0;
  } else {
    strlcpy(cloudLastErr, err.c_str(), sizeof cloudLastErr);
  }
  (void)withCur;
  return ok;
}

void cloudTask(void*) {
  WiFiMulti multi;
  for (const CloudWifi& w : cloudWifi) if (w.ssid && w.ssid[0]) multi.addAP(w.ssid, w.pass);
  bool clockStarted = false;
  for (;;) {
    bool more = false;
    if (multi.run(15000) == WL_CONNECTED) {
      cloudWifiOK = true;
      if (!clockStarted) { configTzTime(CLOUD_TZ, "pool.ntp.org", "time.google.com"); clockStarted = true; }
      if (cloudEpochMs()) cloudUploadOnce(more);
      else strlcpy(cloudLastErr, "waiting for the clock", sizeof cloudLastErr);
    } else {
      cloudWifiOK = false;
      strlcpy(cloudLastErr, "no Wi-Fi", sizeof cloudLastErr);
    }
    vTaskDelay(pdMS_TO_TICKS(more ? 3000 : 60000));
  }
}

void cloudSetup() {
  bool haveWifi = false;
  for (const CloudWifi& w : cloudWifi) if (w.ssid && w.ssid[0]) haveWifi = true;
  if (!strlen(CLOUD_URL) || !strlen(CLOUD_KEY) || !haveWifi) {
    Serial.println(F("Cloud archive: off (fill in arc_secrets.h: Wi-Fi, CLOUD_URL, CLOUD_KEY)"));
    return;
  }
  cloudQ = (CloudBlock*)ps_malloc(sizeof(CloudBlock) * CLOUD_QMAX);
  if (!cloudQ) cloudQ = (CloudBlock*)malloc(sizeof(CloudBlock) * CLOUD_QMAX);
  cloudMux = xSemaphoreCreateMutex();
  if (!cloudQ || !cloudMux) { Serial.println(F("Cloud archive: off (no memory)")); return; }
  setenv("TZ", CLOUD_TZ, 1); tzset();
  cloudFsOK = LittleFS.begin(true);
  cloudLoad();
  cloudEnabled = true;
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(true);                         // required while Bluetooth is on
  xTaskCreatePinnedToCore(cloudTask, "cloud", 12288, nullptr, 1, nullptr, 0);
  Serial.print(F("Cloud archive: on, device ")); Serial.print(CLOUD_DEVICE);
  Serial.print(F(", rows waiting ")); Serial.println(cloudQN);
}

void cloudPrintStatus() {
  if (!cloudEnabled) { Serial.println(F("Cloud archive: off (fill in arc_secrets.h)")); return; }
  Serial.print(F("Wi-Fi ")); Serial.print(cloudWifiOK ? WiFi.SSID() : String("not connected"));
  Serial.print(F(" | clock ")); Serial.print(cloudEpochMs() ? F("set") : F("not set"));
  Serial.print(F(" | rows waiting ")); Serial.print(cloudQN);
  Serial.print(F(" | sent ")); Serial.print(cloudSent);
  Serial.print(F(" | last ok "));
  if (cloudLastOkMs) { Serial.print((millis() - cloudLastOkMs) / 1000); Serial.print(F(" s ago")); } else Serial.print(F("never"));
  if (cloudLastErr[0]) { Serial.print(F(" | ")); Serial.print(cloudLastErr); }
  Serial.print(F(" | flash ")); Serial.println(cloudFsOK ? F("ok") : F("not available"));
}

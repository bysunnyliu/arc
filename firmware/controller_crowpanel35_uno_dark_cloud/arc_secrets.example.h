// Copy this file to arc_secrets.h (same folder) and fill it in. arc_secrets.h is not committed.
#pragma once

// Wi-Fi networks the CrowPanel may use (2.4 GHz, WPA2 with a password; eduroam / university
// log-in pages don't work). Add as many as you like; it joins the strongest one in range.
#define WIFI_NETWORKS { \
  { "home-wifi-name", "home-wifi-password" }, \
  { "phone-hotspot-name", "phone-hotspot-password" }, \
}

// Apps Script web app (cloud/arc_telemetry.gs): the /exec URL and the WRITE_KEY script property
#define CLOUD_URL "https://script.google.com/macros/s/.../exec"
#define CLOUD_KEY "the-WRITE_KEY"

// Name of this sleeve in the sheet and on the dashboard
#define CLOUD_DEVICE "crowpanel"

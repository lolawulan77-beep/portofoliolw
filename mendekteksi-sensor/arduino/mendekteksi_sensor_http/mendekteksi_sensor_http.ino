/*
 * Mendekteksi Sensor - ESP8266 ke Firebase RTDB (Versi Simpel via HTTP PUT)
 * -------------------------------------------------------------------------
 * Kelebihan versi ini:
 * - Tidak butuh library Firebase tambahan
 * - Tidak butuh API_KEY atau Authentication Anonymous
 * - Cukup pastikan Rules di Firebase RTDB bernilai ".read": true, ".write": true
 *
 * Wiring Sensor Kelembapan Tanah -> NodeMCU ESP8266:
 * - Merah  (VCC) -> 3V3
 * - Hitam  (GND) -> GND
 * - Kuning (AO)  -> A0
 */

#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>

// ================= ISI NAMA & PASSWORD WIFI ANDA =================
const char* WIFI_SSID = "Wlann";
const char* WIFI_PASSWORD = "wlandarii04";

// URL langsung ke node mendekteksi_sensor di Firebase Anda
const char* FIREBASE_ENDPOINT =
  "https://monitoring-data-db2e8-default-rtdb.asia-southeast1.firebasedatabase.app/";

// Kalibrasi sensor (ubah jika perlu setelah melihat Nilai Raw di Serial Monitor)
const int ADC_KERING = 1023;
const int ADC_BASAH  = 310;
// =================================================================

unsigned long lastSendMillis = 0;
const unsigned long INTERVAL_MS = 2000;

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.println("=== Mendekteksi Sensor (ESP8266) ===");

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Menghubungkan ke WiFi");

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.print("WiFi Terhubung! IP: ");
  Serial.println(WiFi.localIP());
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi terputus, mencoba hubungkan ulang...");
    WiFi.reconnect();
    delay(2000);
    return;
  }

  if (millis() - lastSendMillis < INTERVAL_MS) {
    return;
  }
  lastSendMillis = millis();

  int rawAdc = analogRead(A0);
  int kelembapan = map(rawAdc, ADC_KERING, ADC_BASAH, 0, 100);
  kelembapan = constrain(kelembapan, 0, 100);

  String statusTanah = "Lembap";
  if (kelembapan < 40) {
    statusTanah = "Kering";
  } else if (kelembapan > 70) {
    statusTanah = "Basah";
  }

  String jsonPayload = "{";
  jsonPayload += "\"kelembapan_tanah\":" + String(kelembapan) + ",";
  jsonPayload += "\"nilai_raw\":" + String(rawAdc) + ",";
  jsonPayload += "\"status_tanah\":\"" + statusTanah + "\"";
  jsonPayload += "}";

  WiFiClientSecure client;
  client.setInsecure(); // Mengizinkan HTTPS ke Firebase tanpa sertifikat manual

  HTTPClient http;
  if (http.begin(client, FIREBASE_ENDPOINT)) {
    http.addHeader("Content-Type", "application/json");
    int httpCode = http.PUT(jsonPayload);

    if (httpCode > 0) {
      Serial.printf("HTTP %d | Kelembapan: %d%% | Raw: %d | Status: %s\n",
                    httpCode, kelembapan, rawAdc, statusTanah.c_str());
      if (httpCode == 401 || httpCode == 403) {
        Serial.println("-> Ditolak Firebase! Pastikan tab Rules sudah .read: true & .write: true lalu Publish.");
      }
    } else {
      Serial.printf("Gagal kirim HTTP: %s\n", http.errorToString(httpCode).c_str());
    }
    http.end();
  } else {
    Serial.println("Gagal memulai koneksi HTTPS ke Firebase.");
  }
}

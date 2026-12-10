/*
 * Mendekteksi Sensor - Khusus Sensor Kelembapan Tanah (Tanpa Relay)
 * Mendukung ESP8266 (NodeMCU/Wemos D1) dan ESP32
 *
 * Library yang dibutuhkan (install lewat Arduino Library Manager):
 * - Firebase Arduino Client Library for ESP8266 and ESP32 (oleh Mobizt)
 */

#if defined(ESP32)
  #include <WiFi.h>
  #define SOIL_PIN 34         // Pin ADC ESP32 (GPIO34)
  #define ADC_MAX 4095
#elif defined(ESP8266)
  #include <ESP8266WiFi.h>
  #define SOIL_PIN A0         // Pin Analog ESP8266 (A0)
  #define ADC_MAX 1023
#endif

#include <Firebase_ESP_Client.h>
#include "addons/TokenHelper.h"
#include "addons/RTDBHelper.h"

// ================= KONFIGURASI WIFI & FIREBASE =================
#define WIFI_SSID "Wlann"
#define WIFI_PASSWORD "wlandarii04"

// Ambil dari Firebase Console > Project Settings > Web API Key
#define API_KEY "E1gIjxNdw09d8fs0AtTLBmtUebhR6Lb26KhyS8E3"
// Contoh: "nama-project-default-rtdb.asia-southeast1.firebasedatabase.app" (tanpa https://)
#define DATABASE_URL "monitoring-data-db2e8-default-rtdb.asia-southeast1.firebasedatabase.app"

// Root path di Firebase Realtime Database (harus sama dengan config.js di Web App)
const String ROOT_PATH = "/mendekteksi_sensor";

// Kalibrasi sensor Soil Moisture (sesuaikan dengan sensor Anda)
const int ADC_KERING = ADC_MAX;       // Nilai ADC saat kering
const int ADC_BASAH = ADC_MAX * 0.30; // Nilai ADC saat basah/tercelup air
// ===============================================================

FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;

bool signupOK = false;
unsigned long lastSendMillis = 0;
const unsigned long INTERVAL_MS = 2000;

int bacaKelembapanPersen(int &rawOut) {
  rawOut = analogRead(SOIL_PIN);
  int pct = map(rawOut, ADC_KERING, ADC_BASAH, 0, 100);
  return constrain(pct, 0, 100);
}

void setup() {
  Serial.begin(115200);

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Menghubungkan ke WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    Serial.print(".");
    delay(400);
  }
  Serial.println();
  Serial.print("Terhubung! IP: ");
  Serial.println(WiFi.localIP());

  config.api_key = API_KEY;
  config.database_url = DATABASE_URL;
  config.token_status_callback = tokenStatusCallback;

  if (Firebase.signUp(&config, &auth, "", "")) {
    Serial.println("Firebase signUp berhasil");
    signupOK = true;
  } else {
    Serial.printf("Firebase signUp error: %s\n", config.signer.signupError.message.c_str());
  }

  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);
}

void loop() {
  if (!Firebase.ready() || !signupOK) {
    return;
  }

  if (millis() - lastSendMillis < INTERVAL_MS) {
    return;
  }
  lastSendMillis = millis();

  int rawAdc = 0;
  int kelembapan = bacaKelembapanPersen(rawAdc);

  String statusTanah = "Lembap";
  if (kelembapan < 40) statusTanah = "Kering";
  else if (kelembapan > 70) statusTanah = "Basah";

  FirebaseJson json;
  json.set("kelembapan_tanah", kelembapan);
  json.set("nilai_raw", rawAdc);
  json.set("status_tanah", statusTanah);

  if (Firebase.RTDB.updateNode(&fbdo, ROOT_PATH, &json)) {
    Serial.printf("Terkirim -> Kelembapan: %d%% | Raw: %d | Status: %s\n",
                  kelembapan, rawAdc, statusTanah.c_str());
  } else {
    Serial.printf("Gagal kirim ke Firebase: %s\n", fbdo.errorReason().c_str());
  }
}

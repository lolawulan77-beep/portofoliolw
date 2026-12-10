/*
 * Mendekteksi Sensor - Soil Moisture & Relay Pompa (Firebase RTDB)
 * Mendukung ESP8266 (NodeMCU/Wemos D1) dan ESP32
 *
 * Library yang dibutuhkan (install lewat Arduino Library Manager):
 * - Firebase Arduino Client Library for ESP8266 and ESP32 (oleh Mobizt)
 */

#if defined(ESP32)
  #include <WiFi.h>
  #define SOIL_PIN 34         // Pin ADC ESP32 (GPIO34)
  #define RELAY_PIN 26        // Pin Relay ESP32 (GPIO26)
  #define ADC_MAX 4095
#elif defined(ESP8266)
  #include <ESP8266WiFi.h>
  #define SOIL_PIN A0         // Pin Analog ESP8266 (A0)
  #define RELAY_PIN D1        // Pin Relay ESP8266 (D1 / GPIO5)
  #define ADC_MAX 1023
#endif

#include <Firebase_ESP_Client.h>
#include "addons/TokenHelper.h"
#include "addons/RTDBHelper.h"

// ================= KONFIGURASI WIFI & FIREBASE =================
#define WIFI_SSID "NAMA_WIFI_ANDA"
#define WIFI_PASSWORD "PASSWORD_WIFI_ANDA"

// Ambil dari Firebase Console > Project Settings > Web API Key
#define API_KEY "ISI_WEB_API_KEY_FIREBASE"
// Contoh: "nama-project-default-rtdb.asia-southeast1.firebasedatabase.app" (tanpa https://)
#define DATABASE_URL "ISI_DATABASE_URL_FIREBASE"

// Root path di Firebase Realtime Database (harus sama dengan config.js di Web App)
const String ROOT_PATH = "/mendekteksi_sensor";

// Kalibrasi sensor Soil Moisture (sesuaikan dengan sensor Anda)
// Biasanya saat kering nilai ADC tinggi, saat basah nilai ADC rendah
const int ADC_KERING = ADC_MAX;       // Nilai ADC saat tanah/udara kering
const int ADC_BASAH = ADC_MAX * 0.30; // Nilai ADC saat tercelup air (~30% dari max)

// Sebagian besar modul relay Arduino aktif saat LOW
#define RELAY_ACTIVE_LOW true
// ===============================================================

FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;

bool signupOK = false;
unsigned long lastSendMillis = 0;
const unsigned long INTERVAL_MS = 2500;

// Variabel state kontrol dari Firebase
bool modeOtomatis = true;
int batasKering = 40;
bool statusPompa = false;

void setRelay(bool nyala) {
  statusPompa = nyala;
  if (RELAY_ACTIVE_LOW) {
    digitalWrite(RELAY_PIN, nyala ? LOW : HIGH);
  } else {
    digitalWrite(RELAY_PIN, nyala ? HIGH : LOW);
  }
}

int bacaKelembapanPersen(int &rawOut) {
  rawOut = analogRead(SOIL_PIN);
  int pct = map(rawOut, ADC_KERING, ADC_BASAH, 0, 100);
  return constrain(pct, 0, 100);
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  setRelay(false);

  // Koneksi WiFi
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Menghubungkan ke WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    Serial.print(".");
    delay(400);
  }
  Serial.println();
  Serial.print("Terhubung! IP: ");
  Serial.println(WiFi.localIP());

  // Konfigurasi Firebase
  config.api_key = API_KEY;
  config.database_url = DATABASE_URL;
  config.token_status_callback = tokenStatusCallback;

  // Anonymous sign-in (pastikan Anonymous Auth aktif di Firebase Authentication,
  // ATAU gunakan rules test mode jika memakai legacy secret)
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

  // 1. Baca pengaturan kontrol dari Web App (Firebase -> Arduino)
  if (Firebase.RTDB.getBool(&fbdo, ROOT_PATH + "/mode_otomatis")) {
    modeOtomatis = fbdo.boolData();
  }
  if (Firebase.RTDB.getInt(&fbdo, ROOT_PATH + "/batas_kering")) {
    batasKering = constrain(fbdo.intData(), 10, 80);
  }

  // 2. Baca sensor kelembapan tanah
  int rawAdc = 0;
  int kelembapan = bacaKelembapanPersen(rawAdc);

  String statusTanah = "Lembap";
  if (kelembapan < batasKering) statusTanah = "Kering";
  else if (kelembapan > 70) statusTanah = "Basah";

  // 3. Tentukan status pompa (Otomatis vs Manual dari Web App)
  if (modeOtomatis) {
    if (kelembapan < batasKering) {
      setRelay(true);
    } else if (kelembapan >= batasKering + 10) {
      setRelay(false);
    }
  } else {
    if (Firebase.RTDB.getBool(&fbdo, ROOT_PATH + "/pompa")) {
      setRelay(fbdo.boolData());
    }
  }

  // 4. Kirim data sensor & status pompa ke Firebase (Arduino -> Web App)
  FirebaseJson json;
  json.set("kelembapan_tanah", kelembapan);
  json.set("nilai_raw", rawAdc);
  json.set("status_tanah", statusTanah);
  json.set("batas_kering", batasKering);
  json.set("mode_otomatis", modeOtomatis);
  json.set("pompa", statusPompa);

  if (Firebase.RTDB.updateNode(&fbdo, ROOT_PATH, &json)) {
    Serial.printf("Terkirim -> Kelembapan: %d%% | Raw: %d | Pompa: %s\n",
                  kelembapan, rawAdc, statusPompa ? "ON" : "OFF");
  } else {
    Serial.printf("Gagal kirim ke Firebase: %s\n", fbdo.errorReason().c_str());
  }
}

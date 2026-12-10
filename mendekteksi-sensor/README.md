# Mendekteksi Sensor — Web App IoT (Arduino + Firebase Realtime Database)

Aplikasi web statis siap pakai untuk memantau **sensor kelembapan tanah (Soil Moisture)** dan mengendalikan **relay / pompa air** secara real-time melalui **Firebase Realtime Database**.

## Struktur Folder
- `index.html` — Antarmuka aplikasi web mobile-first **Mendekteksi Sensor**
- `style.css` — Tampilan bergaya aplikasi Android (gauge kelembapan, kontrol relay, grafik)
- `config.js` — Konfigurasi Firebase (`apiKey`, `databaseURL`, `projectId`) & root path database
- `app.js` — Logika koneksi real-time Firebase RTDB, Mode Demo, grafik riwayat, dan kontrol pompa
- `arduino/mendekteksi_sensor_esp.ino` — Kode siap upload untuk ESP8266 / ESP32

---

## 1. Cara Menjalankan Aplikasi Web
1. Buka file `index.html` langsung di browser (Chrome / Edge / Safari), atau host secara gratis di **Firebase Hosting**, **GitHub Pages**, atau **Netlify**.
2. Saat pertama kali dibuka tanpa konfigurasi, aplikasi otomatis berjalan dalam **Mode Demo** agar tampilan & grafik bisa langsung dicoba.
3. Klik ikon **Pengaturan (gerigi)** di pojok kanan atas (atau tombol **Hubungkan**), lalu masukkan:
   - **Database URL** (contoh: `https://project-anda-default-rtdb.asia-southeast1.firebasedatabase.app`)
   - **API Key** & **Project ID**
   - **Root Path Database** (default: `mendekteksi_sensor`)
4. Alternatifnya, Anda bisa langsung mengisi kredensial tersebut di dalam file `config.js`.

---

## 2. Struktur JSON di Firebase Realtime Database
Pastikan kode Arduino Anda menulis ke node yang sama dengan `databaseRootPath` (default `/mendekteksi_sensor`):

```json
{
  "mendekteksi_sensor": {
    "kelembapan_tanah": 48,
    "nilai_raw": 620,
    "status_tanah": "Lembap",
    "pompa": false,
    "mode_otomatis": true,
    "batas_kering": 40
  }
}
```

### Penjelasan Field
- `kelembapan_tanah` *(number, 0-100)*: Persentase kelembapan tanah dari Arduino.
- `nilai_raw` *(number)*: Nilai mentah ADC sensor (0-1023 di ESP8266 atau 0-4095 di ESP32).
- `pompa` *(boolean)*: Status relay/pompa (`true` = menyala, `false` = mati).
- `mode_otomatis` *(boolean)*: Jika `true`, pompa menyala otomatis saat `kelembapan_tanah < batas_kering`. Jika `false`, pompa dikontrol manual lewat tombol di web app.
- `batas_kering` *(number, 10-80)*: Ambang batas kelembapan (%) untuk mode otomatis.

---

## 3. Cara Mengubah Web App Menjadi File `.apk` Android
Karena aplikasi ini berupa **Web App statis (HTML/CSS/JS)**, Anda bisa mengubahnya menjadi APK Android dengan salah satu cara berikut:
1. **Capacitor (Direkomendasikan untuk build lokal)**:
   - Bungkus folder ini sebagai aset web di proyek Capacitor (`npx cap init` -> `npx cap add android` -> build APK di Android Studio).
2. **Android Studio WebView**:
   - Letakkan seluruh file (`index.html`, `style.css`, `config.js`, `app.js`) ke folder `app/src/main/assets/` pada proyek Android WebView dan muat `file:///android_asset/index.html`.
3. **Hosting Online + WebIntoApp / PWABuilder**:
   - Upload folder ini ke **GitHub Pages** atau **Firebase Hosting**, lalu masukkan URL-nya ke **PWABuilder** / **WebIntoApp** untuk menghasilkan file `.apk`.

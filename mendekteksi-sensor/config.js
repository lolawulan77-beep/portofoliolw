/**
 * Konfigurasi Firebase & Mapping Path Database
 * -------------------------------------------------
 * Isi nilai di bawah ini sesuai proyek Firebase Realtime Database Anda,
 * ATAU isi langsung melalui menu Pengaturan (ikon gerigi) di dalam aplikasi web.
 */
window.APP_CONFIG = {
  // Nama aplikasi yang tampil di header
  appName: "Mendekteksi Sensor",

  // Kredensial Firebase (ambil dari Firebase Console > Project Settings > Your Apps)
  firebase: {
    apiKey: "",
    authDomain: "",
    databaseURL: "https://monitoring-data-db2e8-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
  },

  // Root path di Firebase Realtime Database yang dipakai oleh Arduino/ESP
  // Struktur JSON yang dibaca/ditulis:
  // {
  //   "kelembapan_tanah": 62,
  //   "nilai_raw": 512,
  //   "pompa": false,
  //   "mode_otomatis": true,
  //   "batas_kering": 40,
  //   "status_tanah": "Lembap",
  //   "terakhir_update": 1700000000
  // }
  databaseRootPath: "mendekteksi_sensor",

  // Nilai ambang batas visual (persen)
  thresholds: {
    keringMax: 35,   // 0 - 35% : Kering (butuh air)
    lembapMax: 70    // 36 - 70% : Lembap (ideal), >70% : Basah
  }
};

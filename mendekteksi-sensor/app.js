(function () {
  "use strict";

  const STORAGE_KEY = "mendekteksi_sensor_firebase_cfg_v1";
  const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 64; // r = 64 -> ~402.12

  const state = {
    moisture: 0,
    rawAdc: 0,
    threshold: 40,
    history: [],
    isDemoMode: true,
    demoTimer: null,
    dbRef: null,
    connectedRef: null,
    lastLoggedMoisture: null
  };

  // DOM Elements
  const el = {
    appTitle: document.getElementById("appTitle"),
    connectionBadge: document.getElementById("connectionBadge"),
    demoBanner: document.getElementById("demoBanner"),
    bannerSetupBtn: document.getElementById("bannerSetupBtn"),
    openSettingsBtn: document.getElementById("openSettingsBtn"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    settingsModal: document.getElementById("settingsModal"),
    settingsForm: document.getElementById("settingsForm"),
    useDemoBtn: document.getElementById("useDemoBtn"),
    cfgDatabaseURL: document.getElementById("cfgDatabaseURL"),
    cfgApiKey: document.getElementById("cfgApiKey"),
    cfgProjectId: document.getElementById("cfgProjectId"),
    cfgRootPath: document.getElementById("cfgRootPath"),

    soilStatusPill: document.getElementById("soilStatusPill"),
    gaugeProgress: document.getElementById("gaugeProgress"),
    moistureValue: document.getElementById("moistureValue"),
    rawValue: document.getElementById("rawValue"),
    thresholdReadout: document.getElementById("thresholdReadout"),
    lastUpdated: document.getElementById("lastUpdated"),

    historyChart: document.getElementById("historyChart"),
    activityLog: document.getElementById("activityLog"),
    clearLogBtn: document.getElementById("clearLogBtn")
  };

  function getEffectiveConfig() {
    const base = window.APP_CONFIG || {
      appName: "Mendekteksi Sensor",
      firebase: {},
      databaseRootPath: "mendekteksi_sensor",
      thresholds: { keringMax: 35, lembapMax: 70 }
    };

    try {
      const savedRaw = localStorage.getItem(STORAGE_KEY);
      if (savedRaw) {
        const saved = JSON.parse(savedRaw);
        return {
          ...base,
          firebase: {
            ...base.firebase,
            ...(saved.firebase || {})
          },
          databaseRootPath: saved.databaseRootPath || base.databaseRootPath,
          forceDemo: Boolean(saved.forceDemo)
        };
      }
    } catch (err) {
      console.warn("Gagal membaca konfigurasi tersimpan:", err);
    }

    return { ...base, forceDemo: false };
  }

  function formatTime(date = new Date()) {
    return date.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }

  function addLog(message) {
    const li = document.createElement("li");
    li.className = "log-item";

    const msgSpan = document.createElement("span");
    msgSpan.textContent = message;

    const timeSpan = document.createElement("span");
    timeSpan.className = "log-time";
    timeSpan.textContent = formatTime();

    li.appendChild(msgSpan);
    li.appendChild(timeSpan);
    el.activityLog.prepend(li);

    while (el.activityLog.children.length > 25) {
      el.activityLog.removeChild(el.activityLog.lastChild);
    }
  }

  function setConnectionBadge(mode, text) {
    el.connectionBadge.className = "badge";
    if (mode === "online") {
      el.connectionBadge.classList.add("badge-online");
    } else if (mode === "offline") {
      el.connectionBadge.classList.add("badge-offline");
    } else {
      el.connectionBadge.classList.add("badge-demo");
    }
    el.connectionBadge.textContent = text;
  }

  function classifySoil(moisture, threshold) {
    if (moisture < threshold) {
      return { label: "Kering", className: "status-kering", color: "#e11d48" };
    }
    if (moisture <= 70) {
      return { label: "Lembap", className: "status-lembap", color: "#0284c7" };
    }
    return { label: "Basah", className: "status-basah", color: "#0ea5e9" };
  }

  function renderSensorUI() {
    const pct = Math.max(0, Math.min(100, Math.round(state.moisture)));
    const offset = GAUGE_CIRCUMFERENCE - (pct / 100) * GAUGE_CIRCUMFERENCE;
    const soil = classifySoil(pct, state.threshold);

    el.moistureValue.textContent = pct;
    el.rawValue.textContent = state.rawAdc !== null && state.rawAdc !== undefined ? state.rawAdc : "--";
    el.thresholdReadout.textContent = `${state.threshold}%`;
    el.lastUpdated.textContent = formatTime();

    el.gaugeProgress.style.strokeDashoffset = offset;
    el.gaugeProgress.style.stroke = soil.color;

    el.soilStatusPill.textContent = soil.label;
    el.soilStatusPill.className = `status-pill ${soil.className}`;

    drawChart();
  }

  function pushHistory(moisture) {
    state.history.push({
      value: Math.max(0, Math.min(100, Number(moisture) || 0)),
      label: formatTime()
    });
    if (state.history.length > 20) {
      state.history.shift();
    }
  }

  function drawChart() {
    const canvas = el.historyChart;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 320;
    const height = canvas.clientHeight || 155;

    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const padL = 30;
    const padR = 12;
    const padT = 14;
    const padB = 22;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    // Horizontal grid lines (0, 50, 100)
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 1;
    ctx.font = "10px sans-serif";
    ctx.fillStyle = "#5b7a99";

    [0, 50, 100].forEach((val) => {
      const y = padT + plotH - (val / 100) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillText(`${val}%`, 2, y + 3);
    });

    // Threshold dashed line
    const threshY = padT + plotH - (state.threshold / 100) * plotH;
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(padL, threshY);
    ctx.lineTo(width - padR, threshY);
    ctx.stroke();
    ctx.restore();

    if (state.history.length < 2) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "12px sans-serif";
      ctx.fillText("Menunggu data sensor...", padL + 20, padT + plotH / 2);
      return;
    }

    const points = state.history.map((item, idx) => {
      const x = padL + (idx / (state.history.length - 1)) * plotW;
      const y = padT + plotH - (item.value / 100) * plotH;
      return { x, y, value: item.value };
    });

    // Area fill
    const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    grad.addColorStop(0, "rgba(14, 165, 233, 0.28)");
    grad.addColorStop(1, "rgba(14, 165, 233, 0.0)");

    ctx.beginPath();
    ctx.moveTo(points[0].x, padT + plotH);
    points.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(points[points.length - 1].x, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    points.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Last point dot
    const last = points[points.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#0369a1";
    ctx.fill();
  }

  function applyIncomingData(data) {
    if (!data || typeof data !== "object") return;

    const moisture = Number(
      data.kelembapan_tanah ?? data.moisture ?? data.soil_moisture ?? state.moisture
    );
    const rawAdc = data.nilai_raw ?? data.raw ?? data.adc ?? Math.round(1023 - (moisture / 100) * 650);
    const threshold = Number(data.batas_kering ?? data.threshold ?? state.threshold);

    state.moisture = Number.isFinite(moisture) ? Math.max(0, Math.min(100, moisture)) : 0;
    state.rawAdc = rawAdc;
    state.threshold = Number.isFinite(threshold) ? Math.max(10, Math.min(80, threshold)) : 40;

    pushHistory(state.moisture);

    if (
      state.lastLoggedMoisture === null ||
      Math.abs(state.lastLoggedMoisture - state.moisture) >= 5
    ) {
      addLog(`Kelembapan tanah terbaca: ${Math.round(state.moisture)}% (ADC: ${state.rawAdc})`);
      state.lastLoggedMoisture = state.moisture;
    }

    renderSensorUI();
  }

  function stopConnections() {
    if (state.demoTimer) {
      clearInterval(state.demoTimer);
      state.demoTimer = null;
    }
    if (state.dbRef) {
      state.dbRef.off();
      state.dbRef = null;
    }
    if (state.connectedRef) {
      state.connectedRef.off();
      state.connectedRef = null;
    }
  }

  function startDemoMode() {
    stopConnections();
    state.isDemoMode = true;
    state.history = [];
    setConnectionBadge("demo", "Mode Demo");
    el.demoBanner.classList.remove("hidden");

    // Initial simulated state
    state.moisture = 52;
    state.rawAdc = 610;
    state.threshold = 40;
    let demoDirection = -1;
    addLog("Mode Demo dijalankan (simulasi sensor kelembapan)");
    applyIncomingData({
      kelembapan_tanah: state.moisture,
      nilai_raw: state.rawAdc,
      batas_kering: state.threshold
    });

    state.demoTimer = setInterval(() => {
      const step = Math.floor(Math.random() * 5) + 2;
      let nextMoisture = state.moisture + demoDirection * step;
      if (nextMoisture <= 22) {
        nextMoisture = 22;
        demoDirection = 1;
      } else if (nextMoisture >= 85) {
        nextMoisture = 85;
        demoDirection = -1;
      }

      const nextRaw = Math.round(1023 - (nextMoisture / 100) * 680);
      applyIncomingData({
        kelembapan_tanah: nextMoisture,
        nilai_raw: nextRaw,
        batas_kering: state.threshold
      });
    }, 2500);
  }

  function startLiveFirebase(cfg) {
    stopConnections();
    state.isDemoMode = false;
    state.history = [];
    el.demoBanner.classList.add("hidden");
    setConnectionBadge("offline", "Menghubungkan...");

    try {
      if (typeof firebase === "undefined") {
        throw new Error("SDK Firebase gagal dimuat. Pastikan perangkat memiliki koneksi internet.");
      }

      const appName = "mendekteksi-sensor-app";
      const existing = firebase.apps.find((a) => a.name === appName);
      const appPromise = existing ? existing.delete() : Promise.resolve();

      appPromise.then(() => {
        const fbApp = firebase.initializeApp(cfg.firebase, appName);
        const db = fbApp.database();
        const rootPath = (cfg.databaseRootPath || "mendekteksi_sensor").replace(/^\/+|\/+$/g, "");

        state.connectedRef = db.ref(".info/connected");
        state.connectedRef.on("value", (snap) => {
          if (snap.val() === true) {
            setConnectionBadge("online", "Terhubung");
            addLog(`Terhubung ke Firebase RTDB (/${rootPath})`);
          } else {
            setConnectionBadge("offline", "Terputus");
          }
        });

        state.dbRef = db.ref(rootPath);
        state.dbRef.on(
          "value",
          (snapshot) => {
            const val = snapshot.val();
            if (val) {
              applyIncomingData(val);
            } else {
              addLog(`Node /${rootPath} masih kosong di Firebase. Menunggu data dari Arduino...`);
            }
          },
          (err) => {
            setConnectionBadge("offline", "Error Rules");
            addLog(`Error baca Firebase: ${err.message}`);
          }
        );
      });
    } catch (err) {
      setConnectionBadge("offline", "Gagal");
      addLog(`Inisialisasi Firebase gagal: ${err.message}`);
      el.demoBanner.classList.remove("hidden");
    }
  }

  function openSettingsModal() {
    const cfg = getEffectiveConfig();
    el.cfgDatabaseURL.value = cfg.firebase.databaseURL || "";
    el.cfgApiKey.value = cfg.firebase.apiKey || "";
    el.cfgProjectId.value = cfg.firebase.projectId || "";
    el.cfgRootPath.value = cfg.databaseRootPath || "mendekteksi_sensor";
    el.settingsModal.classList.remove("hidden");
  }

  function closeSettingsModal() {
    el.settingsModal.classList.add("hidden");
  }

  function bindEvents() {
    el.openSettingsBtn.addEventListener("click", openSettingsModal);
    el.bannerSetupBtn.addEventListener("click", openSettingsModal);
    el.closeSettingsBtn.addEventListener("click", closeSettingsModal);

    el.settingsModal.addEventListener("click", (e) => {
      if (e.target === el.settingsModal) closeSettingsModal();
    });

    el.settingsForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const databaseURL = el.cfgDatabaseURL.value.trim();
      const apiKey = el.cfgApiKey.value.trim();
      const projectId = el.cfgProjectId.value.trim();
      const rootPath = el.cfgRootPath.value.trim() || "mendekteksi_sensor";

      if (!databaseURL) {
        alert("Database URL wajib diisi untuk terhubung ke Firebase Realtime Database.");
        return;
      }

      const savedPayload = {
        firebase: { databaseURL, apiKey, projectId },
        databaseRootPath: rootPath,
        forceDemo: false
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedPayload));
      closeSettingsModal();
      startLiveFirebase(getEffectiveConfig());
    });

    el.useDemoBtn.addEventListener("click", () => {
      const current = getEffectiveConfig();
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          firebase: current.firebase,
          databaseRootPath: current.databaseRootPath,
          forceDemo: true
        })
      );
      closeSettingsModal();
      startDemoMode();
    });

    el.clearLogBtn.addEventListener("click", () => {
      el.activityLog.innerHTML = "";
    });

    window.addEventListener("resize", drawChart);
  }

  function init() {
    const cfg = getEffectiveConfig();
    if (cfg.appName) {
      el.appTitle.textContent = cfg.appName;
      document.title = `${cfg.appName} - Monitoring IoT`;
    }

    bindEvents();

    if (!cfg.forceDemo && cfg.firebase && cfg.firebase.databaseURL) {
      startLiveFirebase(cfg);
    } else {
      startDemoMode();
    }
  }

  init();
})();

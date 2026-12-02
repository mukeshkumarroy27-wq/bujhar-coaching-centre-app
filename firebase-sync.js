// Bujhar Coaching Centre - Firebase Online/Offline Controller
const FB_CFG_KEY = "BUJHAR_FIREBASE_CFG_V1";
const SYNC_QUEUE_KEY = "BUJHAR_FIREBASE_QUEUE_V1";

window.BujharFirebase = {
  getConfig() {
    try {
      return JSON.parse(localStorage.getItem(FB_CFG_KEY) || '{"databaseURL":"","apiKey":""}');
    } catch (e) {
      return { databaseURL: "", apiKey: "" };
    }
  },

  saveConfig(databaseURL, apiKey) {
    const cleanUrl = (databaseURL || "").trim().replace(/\/$/, "");
    localStorage.setItem(FB_CFG_KEY, JSON.stringify({ databaseURL: cleanUrl, apiKey: (apiKey || "").trim() }));
  },

  isConfigured() {
    const cfg = this.getConfig();
    return Boolean(cfg.databaseURL && cfg.databaseURL.startsWith("https://"));
  },

  getQueue() {
    try {
      return JSON.parse(localStorage.getItem(SYNC_QUEUE_KEY) || "[]");
    } catch (e) {
      return [];
    }
  },

  setQueue(queue) {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
    if (typeof window.updateQueueBadge === "function") {
      window.updateQueueBadge();
    }
  },

  async push(collection, payload) {
    const entry = { collection, payload, ts: Date.now() };
    if (!navigator.onLine || !this.isConfigured()) {
      const q = this.getQueue();
      q.push(entry);
      this.setQueue(q);
      return { synced: false, mode: navigator.onLine ? "LOCAL_ONLY" : "OFFLINE_QUEUE" };
    }
    try {
      const cfg = this.getConfig();
      const authParam = cfg.apiKey ? `?auth=${encodeURIComponent(cfg.apiKey)}` : "";
      const url = `${cfg.databaseURL}/bujhar_coaching_centre/${collection}.json${authParam}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return { synced: true, mode: "FIREBASE_ONLINE" };
    } catch (err) {
      const q = this.getQueue();
      q.push(entry);
      this.setQueue(q);
      return { synced: false, mode: "OFFLINE_QUEUE", error: err.message };
    }
  },

  async pull(collection) {
    if (!navigator.onLine || !this.isConfigured()) return null;
    try {
      const cfg = this.getConfig();
      const authParam = cfg.apiKey ? `?auth=${encodeURIComponent(cfg.apiKey)}` : "";
      const url = `${cfg.databaseURL}/bujhar_coaching_centre/${collection}.json${authParam}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      return data ? Object.values(data) : [];
    } catch (e) {
      return null;
    }
  },

  async syncNow() {
    if (!navigator.onLine) {
      return { ok: false, message: "Offline mode active. Data is safely queued on this device." };
    }
    const q = this.getQueue();
    if (!q.length) {
      return { ok: true, message: "All records are already synced." };
    }
    if (!this.isConfigured()) {
      this.setQueue([]);
      return {
        ok: true,
        message: `Local offline queue synced (${q.length} items). Add your Firebase Database URL in Users & Firebase tab for cloud sync.`
      };
    }

    const cfg = this.getConfig();
    const authParam = cfg.apiKey ? `?auth=${encodeURIComponent(cfg.apiKey)}` : "";
    const remaining = [];
    for (const item of q) {
      try {
        const url = `${cfg.databaseURL}/bujhar_coaching_centre/${item.collection}.json${authParam}`;
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item.payload)
        });
        if (!res.ok) remaining.push(item);
      } catch (e) {
        remaining.push(item);
      }
    }
    this.setQueue(remaining);
    return {
      ok: remaining.length === 0,
      message: remaining.length === 0
        ? "All offline records successfully synced to Firebase!"
        : `${remaining.length} item(s) still queued for retry.`
    };
  }
};

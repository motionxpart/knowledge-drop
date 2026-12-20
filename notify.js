/* Knowledge Drop — "Get notified" button (Firebase Cloud Messaging, web push). */
(function () {
  "use strict";

  const FB = self.KD_FIREBASE;
  const btn = document.getElementById("notifyBtn");
  const KEY = "kd_push_token";
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;

  const store = {
    get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
    set: (v) => { try { localStorage.setItem(KEY, v); } catch {} },
    del: () => { try { localStorage.removeItem(KEY); } catch {} }
  };

  // ── Small toast message ──────────────────────────────
  let toastTimer;
  function toast(msg, ms = 6000) {
    let t = document.getElementById("kdToast");
    if (!t) { t = document.createElement("div"); t.id = "kdToast"; t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  }

  function setState(on) {
    btn.hidden = false;
    btn.classList.toggle("on", on);
    btn.innerHTML = on ? "🔔 Notifications on" : "🔔 Get notified";
    btn.setAttribute("aria-pressed", on);
    btn.title = on ? "Tap to turn notifications off" : "Get a notification for new sessions and 15 minutes before each one";
  }

  // Not available: opened as a file, no service workers, or Firebase didn't load.
  const supported = location.protocol === "https:" || location.hostname === "localhost";
  if (!btn || !FB || !supported || !("serviceWorker" in navigator) || typeof firebase === "undefined") return;

  // iPhone/iPad: push only works from the Home Screen app.
  if (isIOS && !standalone) {
    setState(false);
    btn.onclick = () => { document.getElementById("iosHelp").hidden = false; };
    return;
  }
  if (!("Notification" in window) || !("PushManager" in window)) return;

  firebase.initializeApp(FB);
  const messaging = firebase.messaging();
  const db = firebase.firestore();
  const subs = db.collection("subscribers");

  const swReady = navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready);

  async function getToken() {
    const reg = await swReady;
    return messaging.getToken({ vapidKey: FB.vapidKey, serviceWorkerRegistration: reg });
  }

  async function save(token) {
    let tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
    // tz lets notifications show session times in this person's own time zone
    await subs.doc(token).set({ token, platform: "web", tz, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    store.set(token);
  }

  async function enable() {
    btn.disabled = true;
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        toast("Notifications are blocked for this site. Allow them in your browser's site settings, then tap the bell again.");
        return;
      }
      const token = await getToken();
      if (!token) throw new Error("no-token");
      await save(token);
      setState(true);
      toast("You're in! 💧 You'll get a notification for new sessions, cancellations, and 15 minutes before each session.");
    } catch (e) {
      console.warn("Knowledge Drop: couldn't turn on notifications", e);
      toast(navigator.brave
        ? "Brave blocks this by default. Turn on Settings → Privacy and security → “Use Google services for push messaging”, restart Brave, then tap the bell again."
        : "Couldn't turn on notifications. Check your connection and try again.");
    } finally { btn.disabled = false; }
  }

  async function disable() {
    btn.disabled = true;
    const token = store.get();
    try {
      if (token) await subs.doc(token).delete();
      await messaging.deleteToken().catch(() => {});
    } catch (e) { console.warn(e); }
    store.del();
    setState(false);
    btn.disabled = false;
    toast("Notifications are off. Tap the bell anytime to turn them back on.");
  }

  btn.onclick = () => (btn.classList.contains("on") ? disable() : enable());

  // Already subscribed: show it, and quietly refresh the device token.
  const saved = store.get();
  if (saved && Notification.permission === "granted") {
    setState(true);
    getToken().then(async (t) => {
      if (t && t !== saved) { await save(t); await subs.doc(saved).delete().catch(() => {}); }
    }).catch(() => {});
  } else {
    if (saved) store.del();
    setState(false);
  }

  // Page open and focused: show the notification ourselves.
  messaging.onMessage(async (payload) => {
    const d = payload.data || {};
    const reg = await swReady;
    reg.showNotification(d.title || "Knowledge Drop", {
      body: d.body || "", icon: "icons/icon-192.png", tag: d.tag || undefined, data: { url: d.url || "./" }
    });
  });
})();

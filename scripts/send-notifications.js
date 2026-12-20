/* Knowledge Drop — notification sender (runs in GitHub Actions).
 *
 * Every run it:
 *   1. announces sessions that are new since the last run      (💧 New Knowledge Drop)
 *   2. announces sessions that were switched to "cancelled"    (❌ Session cancelled)
 *   3. sends a reminder ~15 minutes before each session and
 *      before every Weekly Drop-In                             (🔴 Starting in 15 minutes)
 *
 * Each notification is recorded in Firestore ("sent" collection), so nothing is
 * ever sent twice. On the very first run, existing sessions are only recorded,
 * not announced. Needs the FIREBASE_SERVICE_ACCOUNT secret.
 */
"use strict";
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const crypto = require("crypto");
const admin = require("firebase-admin");

const ROOT = path.resolve(__dirname, "..");
const SITE_URL = "https://motionxpart.github.io/knowledge-drop/";
const REMIND_WINDOW_MIN = 16;      // remind when a session starts within this many minutes
const DEFAULT_TZ = "Asia/Dhaka";

// ── Load the site's own data files ───────────────────────
function loadSite() {
  const sandbox = { window: {} };
  sandbox.self = sandbox.window;
  vm.createContext(sandbox);
  for (const f of ["config.js", "data/sessions.js"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), sandbox, { filename: f });
  }
  return { cfg: sandbox.window.KD_CONFIG || {}, raw: sandbox.window.KD_SAMPLE_SESSIONS || [] };
}

const hash = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 12);
const padTime = (t) => (/^\d:\d\d$/.test(t) ? "0" + t : t);

function sessionsFrom(raw, offset) {
  return raw.map((r) => {
    const date = String(r.date || "").trim();
    const time = padTime(String(r.time || "00:00").trim());
    const start = new Date(`${date}T${time}:00${offset}`);
    if (isNaN(start)) return null;
    const duration = parseInt(r.duration, 10) || 60;
    return {
      id: hash(`${date}|${time}|${r.topic || ""}`),
      anchor: `s-${date}-${time.replace(":", "")}`,
      start, end: new Date(start.getTime() + duration * 60000),
      topic: r.topic || "Untitled session",
      host: r.host || "",
      cancelled: String(r.status || "").toLowerCase().startsWith("cancel")
    };
  }).filter(Boolean);
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
function weeklyOccurrences(list, offset, now) {
  const out = [];
  for (const w of list || []) {
    const want = DAYS.indexOf(String(w.day || "").toLowerCase());
    if (want < 0) continue;
    const time = padTime(String(w.time || "00:00"));
    const skip = new Set(w.skip || []);
    let d = new Date(`${w.startDate || now.toISOString().slice(0, 10)}T12:00:00Z`);
    while (d.getUTCDay() !== want) d = new Date(d.getTime() + 864e5);
    for (let i = 0; i < 60; i++) {
      const key = d.toISOString().slice(0, 10);
      const start = new Date(`${key}T${time}:00${offset}`);
      if (start > now && start - now < 8 * 864e5 && !skip.has(key)) {
        out.push({ id: `weekly-${hash(w.title || "")}-${key}`, anchor: "weekly", start, title: w.title || "Weekly meeting" });
      }
      d = new Date(d.getTime() + 7 * 864e5);
    }
  }
  return out;
}

// ── Firebase ─────────────────────────────────────────────
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
const sent = db.collection("sent");

/** Claim a notification id. Returns false if it was already sent. */
async function claim(id, info) {
  try { await sent.doc(id).create({ ...info, at: admin.firestore.FieldValue.serverTimestamp() }); return true; }
  catch (e) { if (e.code === 6 || /already exists/i.test(e.message)) return false; throw e; }
}

const fmt = (tz, opts) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...opts });
const timeText = (d, tz) =>
  new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true }).format(d);
const whenText = (d, tz) => `${fmt(tz, { weekday: "short", day: "numeric", month: "short" }).format(d)}, ${timeText(d, tz)}`;

let subscribersCache = null;
async function subscribersByTz() {
  if (subscribersCache) return subscribersCache;
  const snap = await db.collection("subscribers").get();
  const groups = {};
  snap.forEach((doc) => {
    const d = doc.data();
    let tz = d.tz || DEFAULT_TZ;
    try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { tz = DEFAULT_TZ; }
    (groups[tz] ||= []).push(doc.id);
  });
  return (subscribersCache = groups);
}

const DEAD = new Set(["messaging/registration-token-not-registered", "messaging/invalid-registration-token", "messaging/invalid-argument"]);

/** build(tz) -> { title, body, url, tag, ttl } */
async function sendToAll(build) {
  const groups = await subscribersByTz();
  let ok = 0, failed = 0;
  for (const [tz, tokens] of Object.entries(groups)) {
    const m = build(tz);
    for (let i = 0; i < tokens.length; i += 500) {
      const batch = tokens.slice(i, i + 500);
      const res = await admin.messaging().sendEachForMulticast({
        tokens: batch,
        data: { title: m.title, body: m.body, url: m.url, tag: m.tag },
        android: { priority: "high", ttl: m.ttl * 1000, notification: { title: m.title, body: m.body, tag: m.tag } },
        webpush: { headers: { Urgency: "high", TTL: String(m.ttl) } }
      });
      ok += res.successCount;
      res.responses.forEach((r, j) => {
        if (r.success) return;
        failed++;
        if (DEAD.has(r.error && r.error.code)) {
          db.collection("subscribers").doc(batch[j]).delete().catch(() => {});
          tokens.splice(tokens.indexOf(batch[j]), 1);   // don't try this device again in this run
        }
      });
    }
  }
  console.log(`  → delivered to ${ok} device(s)${failed ? `, ${failed} failed` : ""}`);
}

// ── Main ─────────────────────────────────────────────────
(async () => {
  const now = new Date();
  const { cfg, raw } = loadSite();
  const offset = cfg.sourceTimezoneOffset || "+06:00";
  const where = cfg.venueChannel ? ` in ${cfg.venueChannel}${cfg.venueServer ? " (" + cfg.venueServer + ")" : ""}` : "";
  const sessions = sessionsFrom(raw, offset);

  // Manual test from the Actions tab
  const test = (process.env.TEST_MESSAGE || "").trim();
  if (test) {
    console.log("Sending test notification:", test);
    await sendToAll(() => ({ title: "💧 Knowledge Drop", body: test, url: SITE_URL, tag: "test", ttl: 3600 }));
    return;
  }

  // First run: remember what already exists, announce nothing.
  const meta = db.collection("meta").doc("state");
  if (!(await meta.get()).exists) {
    console.log("First run: recording existing sessions without announcing them.");
    for (const s of sessions) {
      await claim(`new_${s.id}`, { topic: s.topic, init: true });
      if (s.cancelled) await claim(`cancel_${s.id}`, { topic: s.topic, init: true });
    }
    await meta.set({ initializedAt: admin.firestore.FieldValue.serverTimestamp() });
  }

  // 1 + 2. New and cancelled sessions (only ones that haven't ended)
  for (const s of sessions.filter((x) => x.end > now)) {
    const url = `${SITE_URL}#${s.anchor}`;
    if (!s.cancelled && (await claim(`new_${s.id}`, { topic: s.topic }))) {
      console.log("New session:", s.topic);
      await sendToAll((tz) => ({
        title: "💧 New Knowledge Drop",
        body: `${s.topic}${s.host ? " with " + s.host : ""} · ${whenText(s.start, tz)}${where}`,
        url, tag: `new-${s.id}`, ttl: 86400
      }));
    }
    if (s.cancelled) {
      const wasAnnounced = (await sent.doc(`new_${s.id}`).get()).exists;
      if (await claim(`cancel_${s.id}`, { topic: s.topic })) {
        if (wasAnnounced) {
          console.log("Cancelled:", s.topic);
          await sendToAll((tz) => ({
            title: "❌ Session cancelled",
            body: `${s.topic} (${whenText(s.start, tz)}) won't take place.`,
            url, tag: `cancel-${s.id}`, ttl: 86400
          }));
        }
        await claim(`new_${s.id}`, { topic: s.topic, cancelledBeforeAnnounce: !wasAnnounced });
      }
    }
  }

  // 3. Reminders ~15 minutes before
  const soon = (start) => start > now && start - now <= REMIND_WINDOW_MIN * 60000;
  const minsLeft = (start) => Math.max(1, Math.round((start - now) / 60000));

  for (const s of sessions.filter((x) => !x.cancelled && soon(x.start))) {
    if (await claim(`remind_${s.id}`, { topic: s.topic })) {
      console.log("Reminder:", s.topic);
      const m = minsLeft(s.start);
      await sendToAll((tz) => ({
        title: `🔴 Starting in ${m} minute${m === 1 ? "" : "s"}`,
        body: `${s.topic}${s.host ? " with " + s.host : ""} at ${timeText(s.start, tz)}${where}. Tap to see details.`,
        url: `${SITE_URL}#${s.anchor}`, tag: `remind-${s.id}`, ttl: 900
      }));
    }
  }

  for (const o of weeklyOccurrences(cfg.weeklyMeetings, offset, now).filter((x) => soon(x.start))) {
    if (await claim(`remind_${o.id}`, { topic: o.title })) {
      console.log("Weekly reminder:", o.title);
      const m = minsLeft(o.start);
      await sendToAll((tz) => ({
        title: `🔴 ${o.title} in ${m} minute${m === 1 ? "" : "s"}`,
        body: `Casual chat, problem-solving and knowledge sharing at ${timeText(o.start, tz)}${where}. Come hang out!`,
        url: `${SITE_URL}#weekly`, tag: `remind-${o.id}`, ttl: 900
      }));
    }
  }

  console.log("Done.");
})().catch((e) => { console.error(e); process.exit(1); });

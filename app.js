/* Knowledge Drop — app logic. No build step, no frameworks. */
(function () {
  "use strict";

  const CFG = window.KD_CONFIG || {};
  const OFFSET = CFG.sourceTimezoneOffset || "+06:00";
  const $ = (sel) => document.querySelector(sel);

  const state = {
    sessions: [],
    weekly: [],                 // fixed weekly meetings, each with .occurrences
    weeklyByDay: {},            // localKey -> [occurrence]
    refs: [],                   // objects behind the .ics buttons
    tab: "upcoming",
    selectedDay: null,          // "YYYY-MM-DD" in the viewer's local time
    viewMonth: new Date(),      // month shown on the calendar
    countdownTimer: null
  };

  // ── Helpers ──────────────────────────────────────────
  const VENUE = [CFG.venueChannel, CFG.venueServer].filter(Boolean).join(" · ");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "").trim()) ? String(u).trim() : "");
  // Photos: a full https link, or a file in this site's images/ folder
  const safePhoto = (u) => { const v = String(u || "").trim(); return /^images\/[\w\-./]+$/.test(v) && !v.includes("..") ? v : safeUrl(v); };

  const pad = (n) => String(n).padStart(2, "0");
  const localKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const initials = (name) =>
    String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  const fmt = (opts) => new Intl.DateTimeFormat(undefined, opts);
  const fmtTime = fmt({ hour: "numeric", minute: "2-digit" });
  const fmtLong = fmt({ weekday: "long", day: "numeric", month: "long" });
  const fmtMonthYear = fmt({ month: "long", year: "numeric" });
  const fmtMonShort = fmt({ month: "short" });
  const fmtWdShort = fmt({ weekday: "short" });

  function tzName() {
    try {
      const parts = new Intl.DateTimeFormat(undefined, { timeZoneName: "short" }).formatToParts(new Date());
      const tz = parts.find((p) => p.type === "timeZoneName");
      return tz ? tz.value : "your local time";
    } catch { return "your local time"; }
  }

  // ── Data loading ─────────────────────────────────────
  function parseCSV(text) {
    const rows = [];
    let row = [], field = "", inQ = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQ) {
        if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (c === '"') inQ = false;
        else field += c;
      } else if (c === '"') inQ = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field); rows.push(row); row = []; field = "";
      } else field += c;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    const head = (rows.shift() || []).map((h) => h.trim().toLowerCase());
    return rows
      .filter((r) => r.some((v) => v.trim()))
      .map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || "").trim()])));
  }

  function normalize(raw) {
    const date = String(raw.date || "").trim();
    let time = String(raw.time || "00:00").trim();
    if (/^\d:\d\d$/.test(time)) time = "0" + time;
    const start = new Date(`${date}T${time}:00${OFFSET}`);
    if (isNaN(start)) return null;
    const duration = parseInt(raw.duration, 10) || 60;
    return {
      key: `${date}-${time.replace(":", "")}`,
      start,
      end: new Date(start.getTime() + duration * 60000),
      duration,
      host: raw.host || "TBA",
      photo: safePhoto(raw.photo),
      tagline: raw.tagline || "",
      topic: raw.topic || "Untitled session",
      details: raw.details || "",
      link: safeUrl(raw.link) || safeUrl(CFG.discordLink),
      cancelled: String(raw.status || "").toLowerCase().startsWith("cancel")
    };
  }

  async function loadSessions() {
    let raw = window.KD_SAMPLE_SESSIONS || [];
    if (CFG.sheetCsvUrl) {
      try {
        const res = await fetch(CFG.sheetCsvUrl, { cache: "no-store" });
        if (!res.ok) throw new Error(res.status);
        raw = parseCSV(await res.text());
      } catch (e) {
        console.warn("Knowledge Drop: couldn't load the Google Sheet, showing sample data.", e);
      }
    }
    return raw.map(normalize).filter(Boolean).sort((a, b) => a.start - b.start);
  }

  // ── Weekly meetings ──────────────────────────────────
  const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

  function buildWeekly() {
    const list = CFG.weeklyMeetings || [];
    return list.map((w) => {
      const want = DAYS.indexOf(String(w.day || "").toLowerCase());
      if (want < 0) return null;
      let time = String(w.time || "00:00");
      if (/^\d:\d\d$/.test(time)) time = "0" + time;
      const duration = parseInt(w.duration, 10) || 60;
      const skip = new Set(w.skip || []);
      // first matching weekday on or after startDate (calendar date in source time zone)
      let d = new Date(`${w.startDate || localKey(new Date())}T12:00:00Z`);
      if (isNaN(d)) d = new Date();
      while (d.getUTCDay() !== want) d = new Date(d.getTime() + 864e5);
      const occurrences = [];
      for (let i = 0; i < 60; i++) {
        const key = d.toISOString().slice(0, 10);
        if (!skip.has(key)) {
          const start = new Date(`${key}T${time}:00${OFFSET}`);
          occurrences.push({ start, end: new Date(start.getTime() + duration * 60000) });
        }
        d = new Date(d.getTime() + 7 * 864e5);
      }
      const meeting = {
        weekly: true,
        topic: w.title || "Weekly meeting",
        host: w.host || "Community",
        tagline: w.tagline || "",
        details: w.details || "",
        link: safeUrl(w.link) || safeUrl(CFG.discordLink),
        photo: "",
        duration,
        occurrences
      };
      occurrences.forEach((o) => (o.meeting = meeting));
      return meeting;
    }).filter(Boolean);
  }

  function indexWeekly() {
    const map = {};
    state.weekly.forEach((m) => m.occurrences.forEach((o) => { (map[localKey(o.start)] ||= []).push(o); }));
    state.weeklyByDay = map;
  }

  const nextOccurrence = (m) => m.occurrences.find((o) => o.end > Date.now());

  // ── Calendar links ───────────────────────────────────
  const icsStamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

  function googleCalUrl(s) {
    const p = new URLSearchParams({
      action: "TEMPLATE",
      text: `${s.topic} — ${CFG.siteName || "Knowledge Drop"}`,
      dates: `${icsStamp(s.start)}/${icsStamp(s.end)}`,
      details: `Hosted by ${s.host}${s.tagline ? " (" + s.tagline + ")" : ""}\n\n${s.details}${s.link ? "\n\nJoin: " + s.link : ""}`
    });
    if (s.weekly) p.set("recur", "RRULE:FREQ=WEEKLY");
    return `https://calendar.google.com/calendar/render?${p}`;
  }

  function downloadIcs(s) {
    const clean = (t) => String(t).replace(/[\\,;]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Knowledge Drop//EN", "BEGIN:VEVENT",
      `UID:${icsStamp(s.start)}-${initials(s.host)}@knowledge-drop`,
      `DTSTAMP:${icsStamp(new Date())}`,
      `DTSTART:${icsStamp(s.start)}`, `DTEND:${icsStamp(s.end)}`,
      s.weekly ? "RRULE:FREQ=WEEKLY" : "",
      `SUMMARY:${clean(s.topic)}`,
      `DESCRIPTION:${clean("Hosted by " + s.host + "\n\n" + s.details)}`,
      s.link ? `URL:${s.link}` : "",
      "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:Starting soon", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"
    ].filter(Boolean).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = s.topic.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase() + ".ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ── Rendering ────────────────────────────────────────
  function avatar(s, cls = "") {
    if (s.weekly) return `<div class="avatar ${cls}"><img src="icons/icon.svg" alt=""></div>`;
    const inner = s.photo
      ? `<img src="${esc(s.photo)}" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode('${esc(initials(s.host))}'))">`
      : esc(initials(s.host));
    return `<div class="avatar ${cls}">${inner}</div>`;
  }

  function renderNext() {
    const box = $("#nextDrop");
    clearInterval(state.countdownTimer);
    const now = Date.now();
    // Earliest upcoming item: a session, or the next Weekly Drop-In
    const candidates = state.sessions.filter((s) => !s.cancelled && s.end > now);
    state.weekly.forEach((m) => {
      const o = nextOccurrence(m);
      if (o) candidates.push({ ...m, start: o.start, end: o.end, host: m.host, weekly: true });
    });
    candidates.sort((a, b) => a.start - b.start);
    const next = candidates[0];
    if (!next) {
      box.innerHTML = `<div class="card empty-state"><h3>No sessions scheduled yet</h3><p>The next drop will show up here as soon as it's announced.</p></div>`;
      return;
    }
    box.innerHTML = `
      <div class="next-card">
        ${avatar(next, "avatar-lg")}
        <div>
          <div class="next-label"><span class="pulse"></span>${next.weekly ? "Next drop · weekly" : "Next drop"}</div>
          <h2 class="next-topic">${esc(next.topic)}</h2>
          <div class="next-meta">${next.weekly ? esc(next.tagline || "Open to everyone") : `with <strong>${esc(next.host)}</strong>`} · ${esc(fmtLong.format(next.start))}, ${esc(fmtTime.format(next.start))}${VENUE ? ` · 📍 ${esc(VENUE)}` : ""}</div>
        </div>
        <div class="countdown" id="countdown"></div>
      </div>`;
    const cd = $("#countdown");
    const tick = () => {
      const diff = next.start - Date.now();
      if (diff <= 0) {
        if (next.end > Date.now()) {
          cd.innerHTML = next.link
            ? `<a class="btn" href="${esc(next.link)}" target="_blank" rel="noopener">● Live now — join</a>`
            : `<span class="live-now grad-text">● Live now</span>`;
        } else { render(); }
        return;
      }
      const d = Math.floor(diff / 864e5), h = Math.floor(diff / 36e5) % 24,
            m = Math.floor(diff / 6e4) % 60, sec = Math.floor(diff / 1e3) % 60;
      const unit = (n, l) => `<div class="cd-unit"><div class="cd-num">${pad(n)}</div><div class="cd-lbl">${l}</div></div>`;
      cd.innerHTML = unit(d, "days") + unit(h, "hrs") + unit(m, "min") + unit(sec, "sec");
    };
    tick();
    state.countdownTimer = setInterval(tick, 1000);
  }

  function renderCalendar() {
    const vm = state.viewMonth;
    const y = vm.getFullYear(), m = vm.getMonth();
    $("#monthLabel").textContent = fmtMonthYear.format(new Date(y, m, 1));

    // Weekday headers, Monday first
    const wd = [];
    for (let i = 0; i < 7; i++) wd.push(fmt({ weekday: "narrow" }).format(new Date(2024, 0, 1 + i)));
    $("#weekdays").innerHTML = wd.map((w) => `<div>${esc(w)}</div>`).join("");

    const byDay = {};
    state.sessions.forEach((s) => { (byDay[localKey(s.start)] ||= []).push(s); });

    const first = new Date(y, m, 1);
    const lead = (first.getDay() + 6) % 7;
    const days = new Date(y, m + 1, 0).getDate();
    const todayKey = localKey(new Date());

    let html = "";
    for (let i = 0; i < lead; i++) html += `<div class="cal-day empty"></div>`;
    for (let d = 1; d <= days; d++) {
      const key = `${y}-${pad(m + 1)}-${pad(d)}`;
      const list = byDay[key] || [];
      const weekly = state.weeklyByDay[key] || [];
      const cls = ["cal-day",
        key === todayKey && "today",
        list.length && "has-session",
        weekly.length && "weekly",
        key === state.selectedDay && "selected"].filter(Boolean).join(" ");
      const dots = list.slice(0, 3).map((s) => `<i class="dot${s.cancelled ? " dot-cancel" : ""}"></i>`).join("");
      let label = list.length ? `${list.length} session${list.length > 1 ? "s" : ""}` : "no sessions";
      if (weekly.length) label += `, ${weekly.map((o) => o.meeting.topic).join(", ")}`;
      html += `<button class="${cls}" data-day="${key}" aria-label="${d}, ${label}">${d}<span class="dots">${dots}</span></button>`;
    }
    $("#calGrid").innerHTML = html;
  }

  function sessionCard(s) {
    const now = Date.now();
    const live = !s.cancelled && s.start <= now && s.end > now;
    const badge = s.cancelled ? `<span class="badge badge-cancel">Cancelled</span>`
      : live ? `<span class="badge badge-live">Live</span>` : "";
    const longDetails = s.details.length > 140;
    const upcoming = s.end > now && !s.cancelled;
    return `
      <article class="session card${s.cancelled ? " cancelled" : ""}" id="s-${esc(s.key)}">
        <div class="date-badge">
          <div class="db-month">${esc(fmtMonShort.format(s.start))}</div>
          <div class="db-day">${s.start.getDate()}</div>
          <div class="db-wd">${esc(fmtWdShort.format(s.start))}</div>
        </div>
        <div>
          <div class="s-host">
            ${avatar(s)}
            <div>
              <div class="s-host-name">${esc(s.host)}</div>
              ${s.tagline ? `<div class="s-host-tag">${esc(s.tagline)}</div>` : ""}
            </div>
          </div>
          <h3 class="s-topic">${esc(s.topic)}${badge}</h3>
          ${s.details ? `<p class="s-details${longDetails ? " clamp" : ""}">${esc(s.details)}</p>` : ""}
          ${longDetails ? `<button class="more-btn">Read more</button>` : ""}
          <div class="s-foot">
            <div class="s-time">
              <span>🕒 <strong>${esc(fmtTime.format(s.start))}</strong> – ${esc(fmtTime.format(s.end))}</span>
              <span>⏱ ${s.duration} min</span>
              ${VENUE ? `<span>📍 ${esc(VENUE)}</span>` : ""}
            </div>
            ${upcoming ? `<div class="s-actions">
              ${s.link ? `<a class="btn btn-sm" href="${esc(s.link)}" target="_blank" rel="noopener">Join</a>` : ""}
              <a class="btn btn-ghost btn-sm" href="${esc(googleCalUrl(s))}" target="_blank" rel="noopener">+ Google Calendar</a>
              <button class="btn btn-ghost btn-sm" data-ics="${state.refs.push(s) - 1}">.ics</button>
            </div>` : ""}
          </div>
        </div>
      </article>`;
  }

  function weeklyCard(occ, pinned) {
    const m = occ.meeting;
    const ev = { ...m, start: occ.start, end: occ.end };
    const everyDay = fmt({ weekday: "long" }).format(occ.start);
    const live = occ.start <= Date.now() && occ.end > Date.now();
    return `
      <article class="session card weekly-card"${pinned ? ' id="weekly"' : ""}>
        <div class="date-badge weekly-badge">
          <div class="db-month">Every</div>
          <div class="db-day">${esc(fmtWdShort.format(occ.start))}</div>
          <div class="db-wd">${esc(fmtTime.format(occ.start))}</div>
        </div>
        <div>
          <div class="weekly-tag"><span class="pulse"></span>Fixed weekly meeting${live ? ` <span class="badge badge-live">Live</span>` : ""}</div>
          <h3 class="s-topic">${esc(m.topic)}</h3>
          <div class="s-host-tag weekly-when">Every ${esc(everyDay)} · ${esc(fmtTime.format(occ.start))} – ${esc(fmtTime.format(occ.end))}${m.tagline ? " · " + esc(m.tagline) : ""}</div>
          ${m.details ? `<p class="s-details">${esc(m.details)}</p>` : ""}
          <div class="s-foot">
            <div class="s-time">
              <span>${pinned ? "Next:" : "📅"} <strong>${esc(fmtLong.format(occ.start))}</strong></span>
              <span>⏱ ${m.duration} min</span>
              ${VENUE ? `<span>📍 ${esc(VENUE)}</span>` : ""}
            </div>
            <div class="s-actions">
              ${m.link ? `<a class="btn btn-sm" href="${esc(m.link)}" target="_blank" rel="noopener">Join</a>` : ""}
              <a class="btn btn-ghost btn-sm" href="${esc(googleCalUrl(ev))}" target="_blank" rel="noopener">+ Google Calendar</a>
              <button class="btn btn-ghost btn-sm" data-ics="${state.refs.push(ev) - 1}">.ics</button>
            </div>
          </div>
        </div>
      </article>`;
  }

  function renderList() {
    const now = Date.now();
    state.refs = [];
    let list = state.sessions.filter((s) => (state.tab === "upcoming" ? s.end > now : s.end <= now));
    if (state.tab === "past") list = list.reverse();
    if (state.selectedDay) list = state.sessions.filter((s) => localKey(s.start) === state.selectedDay);

    // Weekly meetings: pinned on the Upcoming tab, or shown for a selected day
    let weeklyHtml = "";
    if (state.selectedDay) {
      weeklyHtml = (state.weeklyByDay[state.selectedDay] || []).map((o) => weeklyCard(o, false)).join("");
    } else if (state.tab === "upcoming") {
      weeklyHtml = state.weekly.map((m) => { const o = nextOccurrence(m); return o ? weeklyCard(o, true) : ""; }).join("");
    }

    const chip = $("#dayFilter");
    if (state.selectedDay) {
      const [y, m, d] = state.selectedDay.split("-").map(Number);
      chip.textContent = `${fmtLong.format(new Date(y, m - 1, d))}  ✕`;
      chip.hidden = false;
    } else chip.hidden = true;

    if (!list.length) {
      $("#sessionList").innerHTML = weeklyHtml || `<div class="card empty-state"><h3>Nothing here yet</h3><p>${
        state.selectedDay ? "No sessions on this day." : state.tab === "upcoming" ? "New sessions will appear here when they're announced." : "Past sessions will show up here."
      }</p></div>`;
      return;
    }

    let html = weeklyHtml, lastMonth = "";
    list.forEach((s) => {
      const mk = fmtMonthYear.format(s.start);
      if (!state.selectedDay && mk !== lastMonth) { html += `<div class="month-divider">${esc(mk)}</div>`; lastMonth = mk; }
      html += sessionCard(s);
    });
    $("#sessionList").innerHTML = html;
  }

  function render() { renderNext(); renderCalendar(); renderList(); }

  // ── Events ───────────────────────────────────────────
  function bind() {
    $("#prevMonth").onclick = () => { state.viewMonth = new Date(state.viewMonth.getFullYear(), state.viewMonth.getMonth() - 1, 1); renderCalendar(); };
    $("#nextMonth").onclick = () => { state.viewMonth = new Date(state.viewMonth.getFullYear(), state.viewMonth.getMonth() + 1, 1); renderCalendar(); };

    $("#calGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-day]");
      if (!btn) return;
      state.selectedDay = state.selectedDay === btn.dataset.day ? null : btn.dataset.day;
      renderCalendar(); renderList();
      if (state.selectedDay && window.innerWidth < 900) $("#sessionList").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    $("#dayFilter").onclick = () => { state.selectedDay = null; renderCalendar(); renderList(); };

    document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
      state.tab = t.dataset.tab; state.selectedDay = null;
      document.querySelectorAll(".tab").forEach((x) => {
        x.classList.toggle("active", x === t); x.setAttribute("aria-selected", x === t);
      });
      renderCalendar(); renderList();
    }));

    $("#sessionList").addEventListener("click", (e) => {
      const more = e.target.closest(".more-btn");
      if (more) {
        const p = more.previousElementSibling;
        p.classList.toggle("clamp");
        more.textContent = p.classList.contains("clamp") ? "Read more" : "Show less";
      }
      const ics = e.target.closest("[data-ics]");
      if (ics) downloadIcs(state.refs[+ics.dataset.ics]);
    });
  }

  // ── Install as app ───────────────────────────────────
  function setupInstall() {
    const btn = $("#installBtn");
    let deferred = null;
    const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if (standalone) return;

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault(); deferred = e; btn.hidden = false;
    });
    btn.onclick = async () => {
      if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; btn.hidden = true; }
      else $("#iosHelp").hidden = false;
    };
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIOS) btn.hidden = false;
    $("#iosClose").onclick = () => ($("#iosHelp").hidden = true);

    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }

  // ── Start ────────────────────────────────────────────
  async function init() {
    if (CFG.siteName) document.title = `${CFG.siteName} — Session Schedule`;
    $("#tzLabel").textContent = tzName();
    if (CFG.discordLink && safeUrl(CFG.discordLink)) {
      $("#discordLink").href = safeUrl(CFG.discordLink);
      $("#discordLine").hidden = false;
    }
    bind();
    setupInstall();
    state.weekly = buildWeekly();
    indexWeekly();
    const legend = document.querySelector(".weekly-sample");
    if (legend) legend.parentElement.hidden = !state.weekly.length;
    state.sessions = await loadSessions();

    // Open the calendar on the month of the next session
    const next = state.sessions.find((s) => s.end > Date.now());
    if (next) state.viewMonth = new Date(next.start.getFullYear(), next.start.getMonth(), 1);
    render();

    // Opened from a notification link (…#s-2026-12-27-2000): jump to that session.
    const focusHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (!id) return;
      if (state.sessions.some((s) => "s-" + s.key === id && s.end <= Date.now())) {
        document.querySelector('.tab[data-tab="past"]').click();
      }
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("flash");
        setTimeout(() => el.classList.remove("flash"), 2400);
      }
    };
    focusHash();
    window.addEventListener("hashchange", focusHash);
  }

  init();
})();

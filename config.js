// ─────────────────────────────────────────────
//  Knowledge Drop — site settings
//  Edit these values, save, and refresh the page.
// ─────────────────────────────────────────────
window.KD_CONFIG = {
  siteName: "Knowledge Drop",
  tagline: "Every session, a new drop of knowledge.",

  // The time zone you enter session times in (the Google Sheet / sessions.js).
  // Visitors always see times converted to THEIR own local time.
  sourceTimezoneOffset: "+06:00",

  // Paste your Google Sheet "Publish to web → CSV" link here.
  // Leave it empty ("") to use the sample sessions in data/sessions.js.
  sheetCsvUrl: "",

  // ── Where sessions happen ──
  // Shown on every session card, the Weekly Drop-In and in reminder notifications.
  venueChannel: "Productivity General",
  venueServer: "Dropouts Discord",
  // Link to the channel (or a Discord invite). Used for every "Join" button and
  // the footer, unless a session has its own link. Leave "" to hide Join buttons.
  discordLink: "",

  // ── Fixed weekly meetings ──
  // Shown as a pinned card, and highlighted (bold + glow) on the calendar.
  //   day        weekday name, e.g. "Wednesday"
  //   time       "HH:MM" 24-hour, in sourceTimezoneOffset
  //   startDate  first week it runs ("YYYY-MM-DD")
  //   skip       dates with no meeting, e.g. ["2027-01-06"]
  // PAUSED (Dec 2026): the Weekly Drop-In is on hold until members pick a new day
  // at the 2 Jan 2027 planning meeting. To turn it back on, delete the line
  // "weeklyMeetings: []" and remove the "// " in front of the block under it.
  weeklyMeetings: []
  // weeklyMeetings: [
  //   {
  //     title: "Weekly Drop-In",
  //     day: "Wednesday",
  //     time: "22:00",
  //     duration: 60,
  //     startDate: "2026-12-23",
  //     host: "The whole community",
  //     tagline: "Open to everyone · no sign-up needed",
  //     details: "Our fixed weekly hangout: casual conversation, help with problems you're stuck on, and knowledge sharing. Drop in for five minutes or stay the whole hour.",
  //     link: "",
  //     skip: []
  //   }
  // ]
};

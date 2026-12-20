// ─────────────────────────────────────────────
//  KNOWLEDGE DROP — SESSION SCHEDULE
//  Add one block per session inside the [ ] below.
//  Times are in the sourceTimezoneOffset set in config.js (Dhaka, +06:00).
//
//  Fields:
//    date      "YYYY-MM-DD"
//    time      "HH:MM" (24-hour)
//    duration  minutes
//    host      name of the person running the session
//    photo     image URL (leave "" to show their initials)
//    tagline   one line about the host
//    topic     session title
//    details   what the session covers
//    link      where to join (leave "" to use the Discord link from config.js)
//    status    "scheduled" or "cancelled"
//
//  Example (copy, paste inside the brackets, and edit):
//  {
//    date: "2027-01-09", time: "21:00", duration: 60,
//    host: "Host Name", photo: "",
//    tagline: "What they do",
//    topic: "Session title",
//    details: "What the session covers.",
//    link: "", status: "scheduled"
//  },
//
//  The Weekly Drop-In is set in config.js, not here.
// ─────────────────────────────────────────────
window.KD_SAMPLE_SESSIONS = [
  {
    date: "2026-12-21", time: "00:59", duration: 15,
    host: "Hridoy", photo: "",
    tagline: "Community and Networking Manager",
    topic: "Test session (notification check)",
    details: "Temporary test to check new-session alerts and 15-minute reminders. Will be removed shortly.",
    link: "", status: "scheduled"
  }
];

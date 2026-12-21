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
    date: "2027-01-02", time: "22:00", duration: 45,
    host: "Mohammad Hridoy", photo: "images/hosts/mohammad-hridoy.jpg",
    tagline: "Video Editor and Motion Graphics Designer",
    topic: "Planning meeting: upcoming sessions & the Weekly Drop-In",
    details: "Help shape what comes next. We'll go over the plan for upcoming sessions and decide together which day of the week works best for the Weekly Drop-In. Bring your ideas: every member's input counts.",
    link: "", status: "scheduled"
  }
];

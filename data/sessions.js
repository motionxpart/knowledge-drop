// ─────────────────────────────────────────────
//  SAMPLE SESSIONS (placeholder people and topics)
//  Used only while sheetCsvUrl in config.js is empty.
//  Times are in the sourceTimezoneOffset set in config.js.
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
//    link      where to join (Discord event / stage link), optional
//    status    "scheduled" or "cancelled"
// ─────────────────────────────────────────────
window.KD_SAMPLE_SESSIONS = [
  {
    date: "2026-12-14", time: "20:00", duration: 60,
    host: "Nadia Karim", photo: "",
    tagline: "Habit coach · 3 years of daily journaling",
    topic: "Small habits that actually stick",
    details: "Why most habit plans fail in week two, and a simple tracking method you can start tonight. Bring one habit you keep dropping.",
    link: "", status: "scheduled"
  },
  {
    date: "2026-12-23", time: "21:00", duration: 60,
    host: "Arif Hasan", photo: "",
    tagline: "Notion systems builder",
    topic: "Building a second brain in Notion",
    details: "A live walkthrough of a simple Notion setup for notes, projects and goals. We'll build it from a blank page so you can copy every step.",
    link: "", status: "scheduled"
  },
  {
    date: "2026-12-27", time: "20:00", duration: 45,
    host: "Sara Islam", photo: "",
    tagline: "Freelance designer · time-blocking fan",
    topic: "Time-blocking for freelancers",
    details: "How to plan a week when clients keep changing deadlines. Covers buffer blocks, a weekly review, and saying no without losing work.",
    link: "", status: "scheduled"
  },
  {
    date: "2026-12-30", time: "19:30", duration: 90,
    host: "Community Panel", photo: "",
    tagline: "Open mic · everyone welcome",
    topic: "2027 goal-setting night",
    details: "Share one goal for the new year, get feedback from the group, and leave with a 90-day plan. Mics optional — chat is fine too.",
    link: "", status: "scheduled"
  },
  {
    date: "2027-01-03", time: "21:00", duration: 60,
    host: "Tanvir Ahmed", photo: "",
    tagline: "Software engineer · deep work advocate",
    topic: "Deep work in a distracted world",
    details: "Practical ways to protect 2–3 focused hours a day: phone setups, notification rules, and a focus routine you can test this week.",
    link: "", status: "cancelled"
  },
  {
    date: "2027-01-10", time: "20:00", duration: 60,
    host: "Mitu Chowdhury", photo: "",
    tagline: "Content creator · 50k on YouTube",
    topic: "Batching content without burning out",
    details: "How to film a month of content in two days, plan topics in advance, and keep it fun. Includes a free planning template.",
    link: "", status: "scheduled"
  }
];

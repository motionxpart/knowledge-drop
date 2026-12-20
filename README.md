# Knowledge Drop

Session schedule website for the community: calendar, session cards (host photo, name, tagline, topic, details, date and time), a "Next drop" countdown, and Add to Calendar buttons. It's installable as an app (PWA).

## Preview it on your Mac

Double-click **`Start Preview.command`**. It starts a local server and opens http://localhost:8080 in your browser.

- The page **refreshes by itself** whenever you save a file in this folder.
- Double-clicking it again while it's running just reopens the browser tab.
- Close the Terminal window to stop it.

(`serve.py` is the preview server. It's only for your Mac, so don't upload it or `Start Preview.command` to GitHub.)

## Files

| File | What it's for |
|---|---|
| `index.html` | Page structure |
| `styles.css` | Look and colors (brand colors at the top: `--red`, `--purple`) |
| `app.js` | Calendar, cards, countdown, install logic |
| `config.js` | Site name, tagline, time zone, Google Sheet link |
| `data/sessions.js` | Sample sessions, used until a Google Sheet is connected |
| `manifest.webmanifest`, `sw.js`, `icons/` | Make it installable as an app |
| `sheet-template.csv` | Column layout for the Google Sheet |

## Adding sessions

**For now:** edit `data/sessions.js`. Each session is one block with `date`, `time`, `duration`, `host`, `photo`, `tagline`, `topic`, `details`, `link`, `status`.

Times are entered in Dhaka time (`+06:00`, set in `config.js`). Visitors anywhere see them converted to their own local time.

Set `status: "cancelled"` to keep a session visible but crossed out.

**Later (Google Sheet):** import `sheet-template.csv` into Google Sheets, then choose File → Share → Publish to web → CSV, and paste that link into `sheetCsvUrl` in `config.js`. After that, adding a row to the Sheet updates the site.

## Notifications

Members tap **🔔 Get notified** on the site. A GitHub automation (`.github/workflows/notifications.yml` → `scripts/send-notifications.js`) then sends:

- 💧 **New session**: when a session is added to `data/sessions.js`
- ❌ **Cancelled**: when a session's `status` becomes `"cancelled"`
- 🔴 **Reminder**: about 15 minutes before each session and each Weekly Drop-In (checked every 5 minutes; GitHub can run a few minutes late)

Times in notifications are shown in each member's own time zone. Nothing is sent twice.

- **Send a test:** GitHub → Actions → Notifications → Run workflow → type a message.
- **Private key:** lives only in GitHub → Settings → Secrets → `FIREBASE_SERVICE_ACCOUNT`. Never put it in this folder.
- **Firebase project:** `knowledge-drop-f0829` (Google account mohammadhridoy.info@gmail.com). Security rules are in `firestore.rules`.
- GitHub pauses timed automations after 60 days with no changes to the repo; adding a session restarts them.

## After you change files

Bump `VERSION` in `sw.js` (e.g. `kd-v1` → `kd-v2`) so installed copies pick up the update.

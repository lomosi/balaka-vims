# Balaka VIMS - Vaccination Information Management System

A mobile-first offline data-collection app + database for the Balaka District
poultry (Newcastle Disease) vaccination programme, built from
`TRIAL-BALAKA_DATA_5.xlsx`. It replaces the "Weekly Entries" spreadsheet tab
with a phone-based register, and the Individual / Cluster / EPA / Balaka
District / Weekly Summary / Monthly Summary tabs with a live dashboard for
the District Office.

**Who does what:** Community Vaccinators (CVs) collect the data and report
it to their Assistant Veterinary Officer (AVO) or AHSA. The **AVO/AHSA is
who logs into the app** and enters each CV's weekly numbers on their behalf
- they pick "which CV is this report for" (EPA → Cluster → Name) each time
they fill in a report, since one officer submits for many CVs.

The roster already loaded into the database: **177 vaccinators** across
**6 EPAs** (Rivirivi, Phalula, Utale, Ulongwe, Bazale, Mpilisi) and their
Clusters/Sections, extracted directly from your spreadsheet. AVOs and AHSAs
are not a fixed list - they log in with their name, role, and a shared PIN
(see "Security" below).

## What's included

```
balaka-vims/
├── server.js              # Express app: serves the API + the PWA
├── db/
│   ├── schema.sql          # SQLite schema
│   ├── seed.js              # Loads roster.json into the DB (run once)
│   ├── roster.json          # Your 177 CVs, extracted from the xlsx
│   └── index.js
├── routes/
│   ├── auth.js               # CV PIN login + supervisor login (JWT)
│   ├── roster.js             # EPA/Cluster/Vaccinator picker endpoints
│   ├── entries.js            # Offline sync endpoint (idempotent upsert)
│   └── summary.js            # Individual/Cluster/EPA/District/Weekly/Monthly
└── public/                  # The installable offline-first PWA
    ├── index.html
    ├── manifest.json
    ├── service-worker.js      # Caches the app shell for offline use
    ├── css/style.css
    └── js/
        ├── idb.js              # IndexedDB - the on-device entry queue
        ├── api.js               # Server API client
        ├── sync.js               # Pushes queued entries when back online
        └── app.js                 # Views: CV login/entry, supervisor dashboard
```

## How it maps to your spreadsheet

| Spreadsheet tab | System equivalent |
|---|---|
| Weekly Entries (yellow cells) | AVO/AHSA logs in on their phone, picks the CV they're reporting for, and fills a weekly form; saved to the phone even with no signal |
| Individual | `GET /api/summary/individual` - dashboard tab "By Vaccinator" |
| Cluster | `GET /api/summary/cluster` - dashboard tab "By Cluster" |
| EPA | `GET /api/summary/epa` - dashboard tab "By EPA" |
| Balaka District | `GET /api/summary/district` - dashboard tab "District" |
| Weekly Summary | `GET /api/summary/weekly` - dashboard tab "Weekly" |
| Monthly Summary | `GET /api/summary/monthly` - dashboard tab "Monthly" |

Every summary is computed live with SQL `SUM`/`GROUP BY` over the raw
`weekly_entries` table, the same way your spreadsheet's formulas rolled up
from Weekly Entries - so there's nothing to keep in sync by hand.

## Running it locally

Requires Node.js 18+.

```bash
cd balaka-vims
npm install
npm run seed      # loads the 177-vaccinator roster + a default supervisor login
npm start
```

Open **http://localhost:3000** on your computer, or on a phone on the same
WiFi network using your computer's local IP (e.g. `http://192.168.1.20:3000`).

**Default logins** (change these before real use - see "Security" below):
- Every AVO/AHSA: shared PIN **1234** (they also type their own name and pick AVO or AHSA)
- District Office: username **admin**, password **balaka2026**

> **If you already ran `npm run seed` before this update**: no need to
> re-seed - the app now auto-migrates your existing database to add the
> two new columns it needs (`officer_name`, `officer_role`) the next time
> the server starts. Your 177-vaccinator roster is untouched.

> I could not run `npm install` inside this sandbox (no internet access
> here), so the dependency install and a live test run are the one thing
> I haven't been able to verify myself. Every file has been syntax-checked
> with `node --check`, and the SQL/logic has been reviewed carefully, but
> please run the steps above and tell me if anything errors - I'll fix it
> immediately.

## Installing the app on an AVO/AHSA's phone

Once the server is running and reachable from their phone:
1. Open the site URL in Chrome on the Android phone.
2. Tap the browser menu → **"Add to Home screen" / "Install app"**.
3. It now behaves like a native app icon, opens full-screen, and the weekly
   entry form keeps working with **no signal** - entries are queued on the
   device and pushed to the server automatically the next time it has data
   or WiFi.

## Deploying so the district office and CVs can reach it from anywhere

The simplest option is one host running the whole app (frontend + API +
database in one Node process):

1. **Render.com / Railway / Fly.io** (all have free tiers):
   - Push this folder to a GitHub repo.
   - Create a new Web Service pointing at it, build command `npm install`,
     start command `npm start`.
   - **Important**: SQLite is a file on disk. Most free tiers wipe the disk
     on redeploy. Attach a small persistent volume/disk (Render and Railway
     both offer one) and set `DB_PATH` to a file on that volume, e.g.
     `/data/balaka.db`.
   - After the first deploy, run `npm run seed` once (Render/Railway both
     let you run a one-off shell command) to load the roster.
2. Once deployed you'll have one URL (e.g. `https://balaka-vims.onrender.com`)
   - CVs install it from that URL, supervisors log into the same URL.

## Security - please do before real rollout

This trial build is functional but intentionally simple:
- **Change the default PIN and supervisor password.** Right now every
  AVO/AHSA shares PIN `1234` (set your own with the `OFFICER_PIN` environment
  variable) - fine for a pilot, not for real deployment. Since anyone who
  knows the PIN can submit data under any name they type, a follow-up worth
  adding is a proper per-officer login if this grows past a pilot.
- **Set `JWT_SECRET`** to a long random value via environment variable
  before deploying publicly (`routes/auth.js` falls back to a dev default).
- **HTTPS**: all the hosts above provide this automatically - make sure
  it's the URL you actually distribute to CVs, since PINs travel in the
  login request.

## Extending it

- **Add a new month's weeks**: nothing to do - the app always offers the
  current and recent Mondays; there's no fixed row limit like the
  spreadsheet's "add rows below 4250."
- **Add/remove a Community Vaccinator**: insert into the `vaccinators` table
  (or build a small admin screen - the API has no endpoint for this yet by
  design, to avoid the mobile app itself being able to edit the roster).
- **Charts tab**: the dashboard currently shows tables; `chart.js` (CDN) or
  a small canvas chart could be added to the "By Cluster" tab to mirror the
  spreadsheet's chart sheet - happy to add this if useful.

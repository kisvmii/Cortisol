# Cortisol app

This version is designed to run as a static website through Live Server,
XAMPP, GitHub Pages, Netlify, Vercel, or any other regular web host.

You do not need Node to run the login and dashboard experience. The app uses
browser storage (`localStorage`) for account and data persistence in this
static build, so it works well for demos and shared classroom environments.

## Run it locally

Open the folder in VS Code and start Live Server, or use XAMPP / Apache and
open the site from the `public` folder.

Example:

```
http://localhost:5500/public/index.html
```

or, with XAMPP:

```
http://localhost/Cortisol%20Application/cortisol/public/index.html
```

## Notes

- This build is intended for static hosting and does not require `node server.js`.
- If you later want multi-user persistence across devices, you would move the
  data to a real backend/database.

## Important: data is in-memory only

There is no database file. Every account and every check-in/workout/goal
lives in a plain JS object in the server process. That means:

- **Restarting the server clears everything.** Fine for a demo — not fine
  if you need data to survive a deploy or a crash.
- **No file locking, no concurrency limits.** A room full of people signing
  up and typing in data at the same time just works — there's no shared
  database file to serialize writes against.
- If you outgrow this and need data to persist, swap `db.js` for a real
  database later — nothing else in the app talks to storage directly, it
  all goes through `db.js`.

## What changed from the original (localStorage-only) version

| Before | Now |
|---|---|
| Accounts stored in `localStorage['cortisol_users']`, readable/editable from devtools on the user's own machine | Accounts stored server-side in memory; browser never sees the password hash |
| Passwords hashed client-side with unsalted-per-request SHA-256 | Passwords hashed server-side with `scrypt` (salted, slow-by-design) |
| "Session" was just an email string in `localStorage`/`sessionStorage`, trivially forgeable | Session is a random 256-bit token, stored server-side (hashed) with an expiry, delivered via an `HttpOnly` cookie so page JS can't read or forge it |
| Check-ins/workouts/goals/reminders/paired-device data lived only in one browser | All of it now lives on the server, keyed by account — log in from any device/browser and it's there for the life of the server process |

## Kept simple on purpose

This is a prototype, so a few things were deliberately left out rather than
built:

- **No login lockout / rate limiting.** One less thing to trip over when a
  room full of people are typing fast during a demo.
- **No email delivery**, so "forgot password" still just asks for the email
  and lets you set a new password on the spot.
- **No HTTPS termination** — put this behind a reverse proxy (Caddy, nginx,
  or a platform like Fly.io/Render) if you need it, then set
  `NODE_ENV=production` so the session cookie gets the `Secure` flag.

None of that matters for showing this to an audience; all of it would matter
before this holds real accounts.

## API summary

All `/api/data/*` and `/api/account*` routes require a valid session cookie
(set automatically by `/api/auth/login` or `/api/auth/signup`).

- `POST /api/auth/signup` `{name, email, password}`
- `POST /api/auth/login` `{email, password, remember}`
- `POST /api/auth/logout`
- `GET  /api/auth/me`
- `POST /api/auth/forgot-password` `{email, newPassword}`
- `PATCH /api/account/name` `{name}`
- `POST /api/account/password` `{currentPassword, newPassword}`
- `DELETE /api/account`
- `GET  /api/data` — bulk fetch: checkins, workouts, goals, reminder, device
- `POST /api/data/checkins` `{id?, ts?, value, note?, tags?}` (upsert)
- `DELETE /api/data/checkins/:id`
- `POST /api/data/checkins/clear`
- `POST /api/data/workouts` `{id?, category, minutes, note?, ts?, source?}` (upsert)
- `DELETE /api/data/workouts/:id`
- `POST /api/data/workouts/clear`
- `POST /api/data/goals` `{checkinTarget, trainingTarget, mindfulTarget}`
- `POST /api/data/reminders` `{enabled, time}`
- `POST /api/data/device` `{info}`
- `DELETE /api/data/device`

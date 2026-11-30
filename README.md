# RoomMe

Student housing platform for Metro Manila: find a room near your school, apply, pay, request maintenance, and chat with landlords and roommates in real time.

## What's new in this version

**Real-time chat (Socket.io)**
- Messages appear instantly, with no refresh needed
- Typing indicator and real online/offline status
- In-app notifications (applications, payments, maintenance) pop up live with a toast and the bell badge

**Maps + distance to school (Leaflet + OpenStreetMap, no API key)**
- Every listing has a map pin. Landlords search their address or drop/drag the pin when creating a listing
- Pick your school (Mapúa, UST, DLSU, UP, Ateneo, FEU, PUP and more) to see the distance on every listing
- Sort by "Closest to School" and switch to a map view of all listings
- Listing pages show the property, the school, and the walking route and time
- Guests see an approximate area only. The exact pin shows after logging in

**Email (Resend)**
- OTP codes for sign-up and password reset, sent as branded emails
- Email notifications for application, payment and maintenance updates, plus new messages while you're offline (max one email per chat every 30 minutes)
- Users can turn email notifications off in their profile
- OTP codes lock after 5 wrong attempts

## Run it locally

Requires **Node.js 22.5+** (uses the built-in `node:sqlite`).

```bash
npm install          # installs backend dependencies too
cp backend/.env.example backend/.env   # optional, see below
npm start            # http://localhost:3000
```

Demo logins (password `password123` unless noted):

| Role | Email |
|---|---|
| Student | maria.santos@university.edu |
| Landlord | angela.cruz@email.com |
| Admin | admin@roomme.com (password `admin123` locally only. In production it's random and printed once in the server log, or set `ADMIN_PASSWORD`) |

## Deploy (free): Vercel + Render + Turso

| Part | Service | What runs there |
|---|---|---|
| Website | Vercel | `index.html`, `css/`, `js/` only (built by `scripts/build-frontend.js`) |
| API + live chat | Render | `backend/` (Express + Socket.io) |
| Database | Turso | SQLite in the cloud, so data survives restarts |

**1. Turso (database)**
1. Sign up at turso.tech and create a database (pick a region in Asia, e.g. Singapore, near Render's Singapore region).
2. Copy its **URL** (`libsql://…`) and create a **token**. You'll paste both into Render.

**2. Render (backend)**
1. Sign up at render.com with GitHub, then **New → Blueprint** and choose this repo. It reads `render.yaml`.
2. Fill in the values it asks for:
   - `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`: from step 1
   - `CORS_ORIGINS` and `APP_URL`: your Vercel URL (you can enter a guess like `https://roomme.vercel.app` and fix it after step 3)
   - `RESEND_API_KEY`: optional, leave blank for now
3. Deploy, then open `https://<your-service>.onrender.com/api/health`. It should show `{"ok":true}`.

**3. Vercel (website)**
1. **Add New → Project** and import this repo. `vercel.json` already sets the build.
2. Under **Environment Variables**, add `ROOMME_API_URL` = your Render URL (e.g. `https://roomme-api.onrender.com`, no trailing slash).
   Optional: add `CARTO_BASEMAP_KEY` (free from carto.com/basemaps/apikey) for the cleaner CARTO map style. Without it, maps use OpenStreetMap tiles.
3. Deploy. If the Vercel URL differs from what you put in Render, update `CORS_ORIGINS` and `APP_URL` in Render (it redeploys by itself).

Notes:
- Render's free plan sleeps after 15 minutes without traffic. The first visit after that takes about a minute while it wakes up.
- Chat attachments and maintenance photos are still saved on Render's disk, which is wiped on restarts. Moving them to Cloudinary is the next fix.
- After changing `ROOMME_API_URL`, redeploy on Vercel. The value is baked in at build time.

## Configuration (`backend/.env`)

Everything is optional. Without an email provider, OTP codes show on screen and emails print to the server console.

| Variable | What it does |
|---|---|
| `RESEND_API_KEY` | Turns on real emails. Free tier: 100/day, 3,000/month. Get one at resend.com |
| `EMAIL_FROM` | Sender. Keep `onboarding@resend.dev` until you verify a domain. That test sender only delivers to your own Resend account email |
| `SHOW_DEMO_OTP` | `true` keeps on-screen OTP codes even with Resend set (useful for a public demo before you verify a domain) |
| `APP_URL` | Your deployed URL, used for links in emails |
| `JWT_SECRET` | Required in production (Render generates one for you) |
| `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` | Use Turso instead of a local SQLite file |
| `CORS_ORIGINS` | Comma-separated websites allowed to call the API (your Vercel URL) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Creates your real admin account on startup |
| `DEMO_LOGINS` | `false` hides the one-click demo buttons on the login page |
| `SEED_DEMO_DATA` | `false` starts with an empty database (no sample rooms or users) |
| `GEOCODER_USER_AGENT` | Identifies the app to OpenStreetMap's geocoder (put your email in it) |

## Free services used

| Feature | Service | Limits |
|---|---|---|
| Map tiles | OpenStreetMap tiles, or CARTO Voyager with a free key (`CARTO_BASEMAP_KEY`) | OSM: light use only, attribution shown. CARTO: free up to 5M tiles/month |
| Address lookup | Nominatim (OpenStreetMap) | Max 1 request/second. The backend queues requests and saves results so each address is looked up once |
| Walking routes | routing.openstreetmap.de (FOSSGIS OSRM) | Fair use. Falls back to an estimate if it's unavailable |
| Real-time | Socket.io (self-hosted library) | None |
| Email | Resend | 100/day, 3,000/month on the free plan |

## Tech

Vanilla JS single-page frontend · Express · SQLite (`node:sqlite`) / Turso (`libsql`) · Socket.io · Leaflet · Resend

## Credits

Originally built as a group project with my groupmates ([original repo](https://github.com/IBANNN/RoomMe)). This version adds the real-time, maps and email features above and is maintained by Myrielle Alexcis Jerusalem.

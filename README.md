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
| Admin | admin@roomme.com (password `admin123`) |

## Configuration (`backend/.env`)

Everything is optional. Without an email provider, OTP codes show on screen and emails print to the server console.

| Variable | What it does |
|---|---|
| `RESEND_API_KEY` | Turns on real emails. Free tier: 100/day, 3,000/month. Get one at resend.com |
| `EMAIL_FROM` | Sender. Keep `onboarding@resend.dev` until you verify a domain. That test sender only delivers to your own Resend account email |
| `SHOW_DEMO_OTP` | `true` keeps on-screen OTP codes even with Resend set (useful for a public demo before you verify a domain) |
| `APP_URL` | Your deployed URL, used for links in emails |
| `JWT_SECRET` | Set a long random value in production |
| `GEOCODER_USER_AGENT` | Identifies the app to OpenStreetMap's geocoder (put your email in it) |

## Free services used

| Feature | Service | Limits |
|---|---|---|
| Map tiles | CARTO dark basemap on OpenStreetMap data | Free for light/non-commercial use, attribution required (already shown on the map) |
| Address lookup | Nominatim (OpenStreetMap) | Max 1 request/second. The backend queues requests and saves results so each address is looked up once |
| Walking routes | routing.openstreetmap.de (FOSSGIS OSRM) | Fair use. Falls back to an estimate if it's unavailable |
| Real-time | Socket.io (self-hosted library) | None |
| Email | Resend | 100/day, 3,000/month on the free plan |

## Tech

Vanilla JS single-page frontend · Express · SQLite (`node:sqlite`) · Socket.io · Leaflet · Resend

## Credits

Originally built as a group project with my groupmates ([original repo](https://github.com/IBANNN/RoomMe)). This version adds the real-time, maps and email features above and is maintained by Myrielle Alexcis Jerusalem.

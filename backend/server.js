require('dotenv').config();
if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV === 'production') {
    console.error('❌ JWT_SECRET must be set in production. Add it to your environment variables.');
    process.exit(1);
  }
  process.env.JWT_SECRET = 'roomme_dev_only_secret';
}
const express = require('express');

// Express 4 doesn't catch errors thrown inside async route handlers: one bad request would
// crash the whole server. Send those errors to the error handler at the bottom instead.
{
  const Layer = require('express/lib/router/layer');
  const original = Layer.prototype.handle_request;
  Layer.prototype.handle_request = function (req, res, next) {
    const fn = this.handle;
    if (fn.length > 3) return original.call(this, req, res, next); // error handlers
    try {
      const out = fn(req, res, next);
      if (out && typeof out.catch === 'function') out.catch(next);
    } catch (err) { next(err); }
  };
}
const cors = require('cors');
const path = require('path');
const http = require('http');
const realtime = require('./realtime');
const geo = require('./services/geo');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ─────────────────────────────────────────────────────────────
// Which websites may call this API. CORS_ORIGINS is a comma-separated list,
// e.g. "https://roomme.vercel.app,http://localhost:3000". Unset = allow all (local dev).
const allowedOrigins = (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
const corsOrigin = allowedOrigins.length ? allowedOrigins : '*';
app.use(cors({ origin: corsOrigin }));
app.set('trust proxy', 1); // Render sits behind a proxy; needed for per-visitor rate limits

app.use(express.json({ limit: '10mb' }));

// Slow down password guessing and email spam on the sign-in endpoints.
// Counted per person (network + email), so one busy campus Wi-Fi, where everyone
// shares an IP, doesn't lock out every student. A looser per-network cap stops floods.
const rateLimit = require('express-rate-limit');
const tooMany = { error: 'Too many attempts. Please wait 15 minutes and try again.' };
const perPerson = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: tooMany,
  keyGenerator: req => `${req.ip}|${String((req.body && req.body.email) || '').trim().toLowerCase()}`,
});
const perNetwork = rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false, message: tooMany });
['/api/auth/login', '/api/auth/register', '/api/auth/resend-otp', '/api/auth/forgot-password', '/api/auth/reset-password', '/api/auth/verify-email']
  .forEach(p => app.use(p, perNetwork, perPerson));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve uploaded files
const uploadsPath = process.env.UPLOADS_PATH || path.join(__dirname, '..', 'uploads');
app.use('/uploads', express.static(uploadsPath));

// Serve the website from this server only in local development, and only the website's own files.
// In production Vercel serves the site. Serving the whole project folder here exposed the
// backend code and the database file (backend/roomme-replica.db) to anyone.
const isProd = process.env.NODE_ENV === 'production';
const siteRoot = path.join(__dirname, '..');
if (!isProd) {
  ['css', 'js', 'img'].forEach(dir => app.use('/' + dir, express.static(path.join(siteRoot, dir))));
  ['index.html', 'manifest.webmanifest', 'sw.js', 'favicon.svg', 'apple-touch-icon.png', 'og.png']
    .forEach(file => app.get('/' + file, (req, res) => res.sendFile(path.join(siteRoot, file))));
}

// Health check (Render uses it; also handy for uptime pings)
// `email` says which email service is active ('brevo', 'resend', 'smtp' or null), never any keys
app.get('/api/health', (req, res) => res.json({
  ok: true,
  email: require('./services/email').provider(),
  emailFrom: (process.env.EMAIL_FROM || '').replace(/^[^<]*<?\s*[^@]*@/, '…@').replace(/>$/, ''),
}));

// Public settings the website needs before anyone logs in
app.get('/api/config', (req, res) => res.json({
  serviceFee: require('./services/fee').amount(),
  serviceFeePayTo: require('./services/fee').payTo(),
  demoLogins: process.env.DEMO_LOGINS !== 'false', // one-click student/landlord demo buttons
  turnstileSiteKey: process.env.TURNSTILE_SECRET_KEY ? (process.env.TURNSTILE_SITE_KEY || '') : '', // bot check (Cloudflare)
}));

// ─── API Routes ────────────────────────────────────────────────────────────
app.use('/api/auth',          require('./routes/auth'));
app.use('/api/users',         require('./routes/users'));
app.use('/api/properties',    require('./routes/properties'));
app.use('/api/applications',  require('./routes/applications'));
app.use('/api/payments',      require('./routes/payments'));
app.use('/api/maintenance',   require('./routes/maintenance'));
app.use('/api/messages',      require('./routes/messages'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/favorites',     require('./routes/favorites'));
app.use('/api/geo',           require('./routes/geo'));
app.use('/api/reports',       require('./routes/reports'));

// ─── Catch-all: serve index.html for SPA routing ───────────────────────────
// (local development only; in production anything that isn't an API route is a 404)
app.get('*', (req, res) => {
  if (isProd || req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(siteRoot, 'index.html'));
});

// ─── Error Handler ─────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

// HTTP server shared by Express and Socket.io (real-time chat + notifications)
const server = http.createServer(app);
realtime.init(server, corsOrigin);

server.listen(PORT, () => {
  console.log(`🚀 RoomMe server running at http://localhost:${PORT}`);
  geo.backfillCoordinates();
  try { require('./services/fee').mergeOldMoveInBills(); } catch (e) { console.error('Move-in bill merge failed:', e.message); }
});

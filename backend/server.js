require('dotenv').config();
process.env.JWT_SECRET = process.env.JWT_SECRET || 'roomme_fallback_secret_key_12345';
const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const realtime = require('./realtime');
const geo = require('./services/geo');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ─────────────────────────────────────────────────────────────
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve uploaded files
const uploadsPath = process.env.UPLOADS_PATH || path.join(__dirname, '..', 'uploads');
app.use('/uploads', express.static(uploadsPath));

// Serve frontend static files from project root
app.use(express.static(path.join(__dirname, '..')));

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

// ─── Catch-all: serve index.html for SPA routing ───────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'index.html'));
});

// ─── Error Handler ─────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

// HTTP server shared by Express and Socket.io (real-time chat + notifications)
const server = http.createServer(app);
realtime.init(server, '*');

server.listen(PORT, () => {
  console.log(`🚀 RoomMe server running at http://localhost:${PORT}`);
  geo.backfillCoordinates();
});

const router = require('express').Router();
const requireAuth = require('../middleware/auth');
const geo = require('../services/geo');

// GET /api/geo/universities — campus list with coordinates
router.get('/universities', (req, res) => {
  res.json(geo.UNIVERSITIES);
});

// GET /api/geo/search?q=... — address lookup for the "drop a pin" form (landlords).
// Proxied through the backend so we respect Nominatim's rate limit and cache results.
router.get('/search', requireAuth, async (req, res) => {
  try {
    res.json(await geo.search(req.query.q, 5));
  } catch (e) {
    res.status(502).json({ error: 'Address lookup is unavailable right now. You can still drop the pin manually.' });
  }
});

module.exports = router;

const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const { v4: uuid } = require('uuid');
const db = require('../database');
const requireAuth = require('../middleware/auth');
const { optionalAuth } = require('../middleware/auth');
const geo = require('../services/geo');
const storage = require('../services/storage');
const { notifyAdmins, createNotification } = require('../services/notify');

// Accept a pin only if it's a real coordinate inside the Philippines' rough bounding box
function validCoords(lat, lng) {
  lat = Number(lat); lng = Number(lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < 4 || lat > 22 || lng < 116 || lng > 127) return null;
  return { lat, lng };
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

function parseProperty(p) {
  if (!p) return null;
  return {
    ...p,
    amenities: JSON.parse(p.amenities || '[]'),
    rules: JSON.parse(p.rules || '[]'),
    photos: JSON.parse(p.photos || '[]'),
    verified: !!p.verified,
    available: !!p.available,
    hiddenByAdmin: !!p.hiddenByAdmin,
    listed: p.listed !== 0,
    deleted: !!p.deleted,
    leaseTerms: require('../services/contract').leaseTermsOf(p),
    nearestUniversity: (() => {
      const n = geo.nearestUniversity(p.lat, p.lng);
      return n ? { id: n.id, name: n.short, km: Math.round(n.km * 100) / 100 } : null;
    })()
  };
}

// Rooms whose exact address this user may see: ones they've been accepted into
const TENANT_STATUSES = ['Accepted', 'Approved', 'Moving Out'];
function tenantPropertyIds(user) {
  if (!user || user.role !== 'tenant') return new Set();
  return new Set(db.prepare(`SELECT propertyId FROM applications WHERE tenantId = ? AND status IN (${TENANT_STATUSES.map(() => '?').join(',')})`)
    .all(user.id, ...TENANT_STATUSES).map(r => r.propertyId));
}

// What a given viewer may see of a listing:
//  • the land title/certificate only to its owner and admins
//  • the exact address and pin only to the owner, admins, and tenants accepted into the room.
//    Everyone else gets what the landlord chose to show (publicAddress, e.g. the condo tower),
//    or just the area, and a pin rounded to about 100 m (about 500 m for guests).
function forViewer(p, user, tenantOf = tenantPropertyIds(user)) {
  if (!p) return p;
  const isOwner = user && (user.role === 'admin' || user.id === p.landlordId);
  const out = { ...p, hasCertificate: !!p.certificate };
  if (!isOwner) { delete out.certificate; delete out.hiddenReason; }
  if (!isOwner && !tenantOf.has(p.id)) {
    out.address = (p.publicAddress && p.publicAddress.trim()) || p.location;
    out.addressHidden = true;
    const step = user ? 1000 : 200;
    if (out.lat != null) { out.lat = Math.round(out.lat * step) / step; out.lng = Math.round(out.lng * step) / step; }
  }
  return out;
}

// Keep it short and stop landlords pasting a unit number by accident
function cleanPublicAddress(v) {
  if (v === undefined || v === null) return undefined;
  return String(v).replace(/\s+/g, ' ').trim().slice(0, 120);
}

// Lease terms arrive as [6,12], "6,12" or '["6","12"]' (forms); keep only 6 and 12
function parseTerms(v) {
  if (v === undefined || v === null || v === '') return [6, 12];
  let list = v;
  if (typeof v === 'string') { try { list = JSON.parse(v); } catch (e) { list = v.split(','); } }
  if (!Array.isArray(list)) list = [list];
  const terms = [...new Set(list.map(Number))].filter(n => n === 6 || n === 12).sort((a, b) => a - b);
  return terms.length ? terms : null;
}

// Listings RoomMe took down (hidden by an admin, or the landlord is suspended)
// are only visible to admins and the landlord themselves
function bannedUserIds() {
  return new Set(db.prepare('SELECT id FROM users WHERE banned = 1').all().map(r => r.id));
}
function takenDown(p, banned) {
  return !!p.hiddenByAdmin || banned.has(p.landlordId);
}
function canSeeTakenDown(user, p) {
  return !!user && (user.role === 'admin' || user.id === p.landlordId);
}

// GET /api/properties
router.get('/', optionalAuth, (req, res) => {
  const banned = bannedUserIds();
  const { location, type, minPrice, maxPrice, gender, search } = req.query;
  let query = 'SELECT * FROM properties WHERE 1=1';
  const params = [];
  if (location) { query += ' AND location LIKE ?'; params.push(`%${location}%`); }
  if (type)     { query += ' AND type = ?'; params.push(type); }
  if (gender && gender !== 'Any') { query += ' AND (genderPreference = ? OR genderPreference = "Any")'; params.push(gender); }
  if (minPrice) { query += ' AND price >= ?'; params.push(Number(minPrice)); }
  if (maxPrice) { query += ' AND price <= ?'; params.push(Number(maxPrice)); }
  if (search)   { query += ' AND (title LIKE ? OR description LIKE ? OR location LIKE ?)'; params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
  query += ' ORDER BY rating DESC';
  const rows = db.prepare(query).all(...params)
    .filter(p => !p.deleted || (req.user && req.user.role === 'admin'))
    // Hidden listings are only visible to their owner and admins
    .filter(p => p.listed !== 0 || (req.user && (req.user.role === 'admin' || req.user.id === p.landlordId)))
    .filter(p => !takenDown(p, banned) || canSeeTakenDown(req.user, p))
    .map(parseProperty);
  const tenantOf = tenantPropertyIds(req.user);
  res.json(rows.map(p => forViewer(p, req.user, tenantOf)));
});

// GET /api/properties/:id
router.get('/:id', optionalAuth, (req, res) => {
  const p = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Property not found' });
  if (takenDown(p, bannedUserIds()) && !canSeeTakenDown(req.user, p)) return res.status(404).json({ error: 'Property not found' });
  const landlord = db.prepare('SELECT id, fullName, avatar, photo, verificationBadge, role FROM users WHERE id = ?').get(p.landlordId);
  res.json({ ...forViewer(parseProperty(p), req.user), landlord });
});

// POST /api/properties — Landlord creates listing
router.post('/', requireAuth, upload.fields([{ name: 'photos', maxCount: 5 }, { name: 'certificate', maxCount: 1 }]), async (req, res) => {
  if (req.user.role !== 'landlord' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only landlords can create listings' });
  }
  const { title, address, location, price, capacity, availableSlots, type, description, amenities, rules, genderPreference } = req.body;
  if (!title || !address || !price || !type) return res.status(400).json({ error: 'Missing required fields' });
  if (!(Number(price) > 0) || !(Number(capacity) >= 1)) return res.status(400).json({ error: 'Enter a price and a capacity of at least 1' });
  const pin = validCoords(req.body.lat, req.body.lng);
  const leaseTerms = parseTerms(req.body.leaseTerms);
  if (!leaseTerms) return res.status(400).json({ error: 'Offer at least one lease term: 6 months or 1 year' });
  let uploadedPhotos;
  try { uploadedPhotos = await storage.saveAll(req.files.photos, 'rooms'); }
  catch (e) { return res.status(502).json({ error: "Your photos couldn't be uploaded. Try again." }); }
  // The land title / permit stays private in the database (only the owner and admins see it)
  const certificateFile = req.files.certificate ? req.files.certificate[0] : null;
  const certificateUrl = certificateFile ? `data:${certificateFile.mimetype};base64,${certificateFile.buffer.toString('base64')}` : null;

  const id = 'p_' + uuid().replace(/-/g, '').slice(0, 12);
  db.prepare(`
    INSERT INTO properties (id, title, address, location, price, capacity, availableSlots, type,
      description, amenities, rules, photos, landlordId, rating, reviews, verified,
      genderPreference, distanceFromUni, available, certificate, lat, lng, createdAt)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0,0,0,?,?,1,?,?,?,?)
  `).run(id, title, address, location, Number(price), Number(capacity), Math.max(0, Math.min(Number(availableSlots) || 0, Number(capacity))), type,
    description, JSON.stringify(amenities ? (Array.isArray(amenities) ? amenities : amenities.split(',').map(a=>a.trim())) : []),
    JSON.stringify(rules ? (Array.isArray(rules) ? rules : rules.split(',').map(r=>r.trim())) : []),
    JSON.stringify(uploadedPhotos), req.user.id,
    genderPreference || 'Any', null, certificateUrl, pin ? pin.lat : null, pin ? pin.lng : null,
    new Date().toISOString().split('T')[0]);
  db.prepare('UPDATE properties SET leaseTerms = ?, publicAddress = ? WHERE id = ?').run(JSON.stringify(leaseTerms), cleanPublicAddress(req.body.publicAddress) || null, id);
  // No pin dropped? Look the address up in the background.
  if (!pin) geo.geocodeProperty(id, address);
  notifyAdmins({ type: 'verification', icon: '🏠', iconBg: 'rgba(245,158,11,0.1)',
    title: 'New Listing to Review', message: `${req.user.fullName} listed "${title}".`, link: '/admin/verification', email: false });
  res.status(201).json({ success: true, id });
});

// PUT /api/properties/:id — Landlord or Admin updates listing
router.put('/:id', requireAuth, (req, res) => {
  const p = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Not found' });
  if (req.user.role !== 'admin' && p.landlordId !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
  const { title, address, location, price, capacity, type, description, genderPreference } = req.body;
  // Only admins can mark a listing verified (landlords used to be able to verify themselves)
  const verified = req.user.role === 'admin' ? req.body.verified : undefined;
  if (req.body.leaseTerms !== undefined) {
    const terms = parseTerms(req.body.leaseTerms);
    if (!terms) return res.status(400).json({ error: 'Offer at least one lease term: 6 months or 1 year' });
    db.prepare('UPDATE properties SET leaseTerms = ? WHERE id = ?').run(JSON.stringify(terms), req.params.id);
  }
  const publicAddress = cleanPublicAddress(req.body.publicAddress);
  if (publicAddress !== undefined) db.prepare('UPDATE properties SET publicAddress = ? WHERE id = ?').run(publicAddress || null, req.params.id);
  if (typeof req.body.listed === 'boolean') db.prepare('UPDATE properties SET listed = ? WHERE id = ?').run(req.body.listed ? 1 : 0, req.params.id);
  const num = v => (v === undefined || v === null || v === '' ? null : Number(v));
  const cap = num(capacity) ?? p.capacity;
  let availableSlots = num(req.body.availableSlots);
  if (availableSlots !== null) availableSlots = Math.max(0, Math.min(availableSlots, cap));
  if (num(price) !== null && !(num(price) > 0)) return res.status(400).json({ error: 'Price must be more than 0' });
  db.prepare(`UPDATE properties SET title=COALESCE(?,title), address=COALESCE(?,address),
    location=COALESCE(?,location), price=COALESCE(?,price), capacity=COALESCE(?,capacity),
    availableSlots=COALESCE(?,availableSlots), type=COALESCE(?,type),
    description=COALESCE(?,description), genderPreference=COALESCE(?,genderPreference),
    verified=COALESCE(?,verified), available=CASE WHEN COALESCE(?,availableSlots)>0 THEN 1 ELSE 0 END WHERE id=?`)
    .run(title||null, address||null, location||null, num(price), num(capacity), availableSlots, type||null, description||null, genderPreference||null, verified!==undefined?Number(!!verified):null, availableSlots, req.params.id);
  const pin = validCoords(req.body.lat, req.body.lng);
  if (pin) db.prepare('UPDATE properties SET lat = ?, lng = ? WHERE id = ?').run(pin.lat, pin.lng, req.params.id);
  else if (address && address !== p.address) geo.geocodeProperty(req.params.id, address);
  res.json(parseProperty(db.prepare('SELECT * FROM properties WHERE id=?').get(req.params.id)));
});

// DELETE /api/properties/:id — Admin or landlord
router.delete('/:id', requireAuth, (req, res) => {
  const p = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Not found' });
  if (req.user.role !== 'admin' && p.landlordId !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
  const tenants = db.prepare("SELECT COUNT(*) AS n FROM applications WHERE propertyId = ? AND status IN ('Accepted','Approved','Moving Out')").get(p.id).n;
  if (tenants) return res.status(409).json({ error: `${tenants} tenant${tenants > 1 ? 's live' : ' lives'} here. End their tenancy first, or hide the listing instead.` });
  // Keep the record (past payments and requests point to it), but take it off RoomMe
  db.prepare('UPDATE properties SET deleted = 1, listed = 0 WHERE id = ?').run(p.id);
  const now = new Date().toISOString();
  const pending = db.prepare("SELECT * FROM applications WHERE propertyId = ? AND status = 'Pending'").all(p.id);
  db.prepare("UPDATE applications SET status = 'Rejected', updatedAt = ? WHERE propertyId = ? AND status = 'Pending'").run(now, p.id);
  pending.forEach(a => createNotification({ userId: a.tenantId, type: 'application', icon: '❌', iconBg: 'rgba(200,67,58,0.1)',
    title: 'Listing removed', message: `"${p.title}" was taken down by the landlord, so your application was closed.`, link: '/applications' }));
  db.prepare('DELETE FROM favorites WHERE propertyId = ?').run(p.id);
  res.json({ success: true });
});

// PUT /api/properties/:id/moderation { hidden, reason } — Admin hides or restores a listing.
// Separate from the landlord's own "Hide from search", so a landlord can't undo it.
router.put('/:id/moderation', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  const p = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!p || p.deleted) return res.status(404).json({ error: 'Not found' });
  const hidden = !!req.body.hidden;
  const reason = String(req.body.reason || '').trim().slice(0, 500);
  if (hidden && !reason) return res.status(400).json({ error: 'Write a short reason. The landlord will see it.' });
  db.prepare('UPDATE properties SET hiddenByAdmin = ?, hiddenReason = ? WHERE id = ?').run(hidden ? 1 : 0, hidden ? reason : null, p.id);
  if (hidden) {
    // Close pending applications so students aren't left waiting on a room that's gone
    const now = new Date().toISOString();
    const pending = db.prepare("SELECT * FROM applications WHERE propertyId = ? AND status = 'Pending'").all(p.id);
    db.prepare("UPDATE applications SET status = 'Rejected', updatedAt = ? WHERE propertyId = ? AND status = 'Pending'").run(now, p.id);
    pending.forEach(a => createNotification({ userId: a.tenantId, type: 'application', icon: '❌', iconBg: 'rgba(200,67,58,0.1)',
      title: 'Listing removed', message: `"${p.title}" was taken down, so your application was closed.`, link: '/applications' }));
    require('./reports').resolveFor('listing', p.id, req.user.id, 'Listing hidden');
  }
  createNotification({ userId: p.landlordId, type: 'system', icon: hidden ? '🚫' : '✅', iconBg: 'rgba(200,67,58,0.1)',
    title: hidden ? 'RoomMe hid one of your listings' : 'Your listing is back on RoomMe',
    message: hidden ? `"${p.title}" was hidden: ${reason}` : `"${p.title}" can be found by students again.`, link: '/property/' + p.id });
  res.json(parseProperty(db.prepare('SELECT * FROM properties WHERE id = ?').get(p.id)));
});

// POST /api/properties/:id/photos — Upload additional photos
router.post('/:id/photos', requireAuth, upload.array('photos', 5), async (req, res) => {
  const p = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!p || (req.user.role !== 'admin' && p.landlordId !== req.user.id)) return res.status(403).json({ error: 'Forbidden' });
  const existing = JSON.parse(p.photos || '[]');
  let newPhotos;
  try { newPhotos = await storage.saveAll(req.files, 'rooms'); }
  catch (e) { return res.status(502).json({ error: "Your photos couldn't be uploaded. Try again." }); }
  const all = [...existing, ...newPhotos];
  db.prepare('UPDATE properties SET photos = ? WHERE id = ?').run(JSON.stringify(all), req.params.id);
  res.json({ photos: all });
});

module.exports = router;

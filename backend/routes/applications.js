const router = require('express').Router();
const { v4: uuid } = require('uuid');
const db = require('../database');
const requireAuth = require('../middleware/auth');
const { createNotification } = require('../services/notify');
const T = require('../services/tenancy');

// GET /api/applications
router.get('/', requireAuth, (req, res) => {
  let apps;
  if (req.user.role === 'tenant') {
    apps = db.prepare('SELECT * FROM applications WHERE tenantId = ? ORDER BY submittedAt DESC').all(req.user.id);
  } else if (req.user.role === 'landlord') {
    apps = db.prepare(`
      SELECT a.* FROM applications a
      JOIN properties p ON a.propertyId = p.id
      WHERE p.landlordId = ? ORDER BY a.submittedAt DESC`).all(req.user.id);
  } else {
    apps = db.prepare('SELECT * FROM applications ORDER BY submittedAt DESC').all();
  }

  const enriched = apps.map(a => {
    const tenant = db.prepare('SELECT id, fullName, avatar, photo, university, yearLevel, verificationBadge FROM users WHERE id = ?').get(a.tenantId);
    const property = db.prepare('SELECT id, title, address, type, price FROM properties WHERE id = ?').get(a.propertyId);
    return { ...a, tenant, property };
  });
  res.json(enriched);
});

// POST /api/applications — student applies for a room
router.post('/', requireAuth, (req, res) => {
  if (req.user.role !== 'tenant') return res.status(403).json({ error: 'Only students can apply for rooms' });
  const { propertyId, message } = req.body;
  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(propertyId);
  if (!property || property.deleted) return res.status(404).json({ error: 'This room is no longer listed' });
  const owner = db.prepare('SELECT banned FROM users WHERE id = ?').get(property.landlordId);
  if (property.hiddenByAdmin || (owner && owner.banned)) return res.status(404).json({ error: 'This room is no longer listed' });
  if (property.listed === 0) return res.status(409).json({ error: "The landlord isn't taking applications for this room right now" });
  if (property.availableSlots <= 0) return res.status(409).json({ error: 'This room is full right now' });

  // A rejected, withdrawn or finished application doesn't stop a new one
  const open = db.prepare(`SELECT status FROM applications WHERE tenantId = ? AND propertyId = ? AND status IN ('Pending','Approved','Moving Out')`).get(req.user.id, propertyId);
  if (open) {
    return res.status(409).json({ error: open.status === 'Pending' ? 'You already applied for this room' : 'You already rent this room' });
  }

  const id = 'app_' + uuid();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO applications (id, tenantId, propertyId, landlordId, status, message, submittedAt, updatedAt) VALUES (?,?,?,?,?,?,?,?)').run(
    id, req.user.id, propertyId, property.landlordId, 'Pending', (message || '').toString().slice(0, 1000), now, now);

  createNotification({ userId: property.landlordId, type: 'application', icon: '📋', iconBg: 'rgba(99,102,241,0.1)',
    title: 'New application', message: `${req.user.fullName} applied for "${property.title}".`, link: '/applications' });

  res.status(201).json({ success: true, id });
});

function loadForActor(req, res) {
  const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id);
  if (!app) { res.status(404).json({ error: 'Not found' }); return null; }
  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(app.propertyId);
  const isTenant = app.tenantId === req.user.id;
  const isLandlord = property && property.landlordId === req.user.id;
  const isAdmin = req.user.role === 'admin';
  if (!isTenant && !isLandlord && !isAdmin) { res.status(403).json({ error: 'Forbidden' }); return null; }
  return { app, property, isTenant, isLandlord, isAdmin };
}

// PUT /api/applications/:id — landlord accepts or rejects a pending application
router.put('/:id', requireAuth, (req, res) => {
  const ctx = loadForActor(req, res); if (!ctx) return;
  const { app, property, isLandlord, isAdmin } = ctx;
  if (!isLandlord && !isAdmin) return res.status(403).json({ error: 'Only the landlord can decide on applications' });

  const { status } = req.body;
  if (!['Approved', 'Rejected'].includes(status)) return res.status(400).json({ error: 'Status must be Approved or Rejected' });
  if (app.status !== 'Pending') return res.status(409).json({ error: `This application was already ${app.status.toLowerCase()}` });
  if (status === 'Approved' && property.availableSlots <= 0) return res.status(409).json({ error: 'No open slots left in this room' });
  const now = new Date().toISOString();

  if (status === 'Approved') {
    // Move-in is a week out by default; the deposit and advance are due then
    const due = new Date(); due.setDate(due.getDate() + 7);
    const dueStr = due.toISOString().slice(0, 10);
    db.prepare('UPDATE applications SET status = ?, updatedAt = ?, moveInDate = ? WHERE id = ?').run(status, now, dueStr, app.id);
    db.prepare('UPDATE properties SET availableSlots = MAX(0, availableSlots - 1) WHERE id = ?').run(app.propertyId);
    db.prepare('UPDATE properties SET available = CASE WHEN availableSlots > 0 THEN 1 ELSE 0 END WHERE id = ?').run(app.propertyId);

    const insert = db.prepare('INSERT INTO payments (id, tenantId, landlordId, propertyId, amount, month, dueDate, status, createdAt) VALUES (?,?,?,?,?,?,?,?,?)');
    insert.run('pay_' + uuid(), app.tenantId, property.landlordId, app.propertyId, property.price, '1st Month Advance', dueStr, 'Pending', now);
    insert.run('pay_' + uuid(), app.tenantId, property.landlordId, app.propertyId, property.price, 'Security Deposit (Pt 1)', dueStr, 'Pending', now);
    insert.run('pay_' + uuid(), app.tenantId, property.landlordId, app.propertyId, property.price, 'Security Deposit (Pt 2)', dueStr, 'Pending', now);
  } else {
    db.prepare('UPDATE applications SET status = ?, updatedAt = ? WHERE id = ?').run(status, now, app.id);
  }

  createNotification({ userId: app.tenantId, type: 'application', icon: status === 'Approved' ? '✅' : '❌',
    iconBg: status === 'Approved' ? 'rgba(31,92,75,0.1)' : 'rgba(200,67,58,0.1)',
    title: status === 'Approved' ? 'Application approved' : 'Application not accepted',
    message: status === 'Approved'
      ? `You're in for "${property.title}". Your deposit and advance are due before move-in.`
      : `Your application for "${property.title}" wasn't accepted. You can apply again later or try other rooms.`,
    link: '/applications' });

  res.json({ success: true });
});

// DELETE /api/applications/:id — student withdraws a pending application (kept as history)
router.delete('/:id', requireAuth, (req, res) => {
  const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id);
  if (!app || app.tenantId !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
  if (app.status !== 'Pending') return res.status(409).json({ error: 'Only pending applications can be withdrawn. To leave a room you rent, give move-out notice.' });
  db.prepare("UPDATE applications SET status = 'Withdrawn', updatedAt = ? WHERE id = ?").run(new Date().toISOString(), app.id);
  res.json({ success: true });
});

// POST /api/applications/:id/move-out { date } — tenant or landlord gives notice
router.post('/:id/move-out', requireAuth, (req, res) => {
  const ctx = loadForActor(req, res); if (!ctx) return;
  const { app, property, isTenant } = ctx;
  if (app.status !== 'Approved') return res.status(409).json({ error: app.status === 'Moving Out' ? 'Move-out notice was already given' : 'This tenancy isn\'t active' });
  const date = T.isoDate(req.body.date);
  if (!date) return res.status(400).json({ error: 'Pick a move-out date' });
  if (date < T.today()) return res.status(400).json({ error: 'The move-out date can\'t be in the past' });
  if (app.moveInDate && date < app.moveInDate) return res.status(400).json({ error: 'The move-out date is before the move-in date' });

  db.prepare("UPDATE applications SET status = 'Moving Out', moveOutDate = ?, noticeBy = ?, updatedAt = ? WHERE id = ?")
    .run(date, req.user.id, new Date().toISOString(), app.id);
  T.cancelRentAfter(app, date);

  const nice = new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  createNotification({
    userId: isTenant ? property.landlordId : app.tenantId, type: 'application', icon: '📦', iconBg: 'rgba(243,167,18,0.15)',
    title: 'Move-out notice',
    message: isTenant
      ? `${req.user.fullName} is moving out of "${property.title}" on ${nice}.`
      : `Your landlord set ${nice} as your move-out date for "${property.title}".`,
    link: '/applications',
  });
  res.json({ success: true });
});

// POST /api/applications/:id/cancel-move-out — whoever gave notice can take it back
router.post('/:id/cancel-move-out', requireAuth, (req, res) => {
  const ctx = loadForActor(req, res); if (!ctx) return;
  const { app, property, isTenant, isAdmin } = ctx;
  if (app.status !== 'Moving Out') return res.status(409).json({ error: 'There is no move-out notice to cancel' });
  if (app.noticeBy !== req.user.id && !isAdmin) return res.status(403).json({ error: 'Only the person who gave notice can cancel it. Message them instead.' });
  db.prepare("UPDATE applications SET status = 'Approved', moveOutDate = NULL, noticeBy = NULL, updatedAt = ? WHERE id = ?")
    .run(new Date().toISOString(), app.id);
  // Bring back rent that was cancelled because of the notice
  db.prepare(`UPDATE payments SET status = 'Pending' WHERE tenantId = ? AND propertyId = ? AND status = 'Cancelled' AND month LIKE 'Rent for %'`)
    .run(app.tenantId, app.propertyId);
  createNotification({
    userId: isTenant ? property.landlordId : app.tenantId, type: 'application', icon: '↩️', iconBg: 'rgba(31,92,75,0.1)',
    title: 'Move-out cancelled', message: `The move-out notice for "${property.title}" was cancelled. The tenancy continues.`, link: '/applications',
  });
  res.json({ success: true });
});

// POST /api/applications/:id/end — landlord confirms the tenant has moved out
router.post('/:id/end', requireAuth, (req, res) => {
  const ctx = loadForActor(req, res); if (!ctx) return;
  const { app, property, isLandlord, isAdmin } = ctx;
  if (!isLandlord && !isAdmin) return res.status(403).json({ error: 'Your landlord confirms when you\'ve moved out' });
  if (!T.ACTIVE.includes(app.status)) return res.status(409).json({ error: 'This tenancy has already ended' });

  const lastDay = app.moveOutDate || T.today();
  const now = new Date().toISOString();
  db.prepare("UPDATE applications SET status = 'Ended', moveOutDate = ?, endedAt = ?, updatedAt = ? WHERE id = ?").run(lastDay, now, now, app.id);
  // Free the slot again (never above capacity)
  db.prepare('UPDATE properties SET availableSlots = MIN(capacity, availableSlots + 1), available = 1 WHERE id = ?').run(app.propertyId);
  T.cancelRentAfter(app, lastDay);

  createNotification({
    userId: app.tenantId, type: 'application', icon: '🏁', iconBg: 'rgba(31,92,75,0.1)',
    title: 'Move-out confirmed',
    message: `Your stay at "${property.title}" has ended. Talk to your landlord about getting your deposit back.`,
    link: '/applications',
  });
  res.json({ success: true });
});

module.exports = router;

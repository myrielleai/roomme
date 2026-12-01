const router = require('express').Router();
const { v4: uuid } = require('uuid');
const db = require('../database');
const requireAuth = require('../middleware/auth');
const { createNotification } = require('../services/notify');
const T = require('../services/tenancy');
const C = require('../services/contract');
const Fee = require('../services/fee');

const addDays = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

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
    const tenant = db.prepare('SELECT id, fullName, avatar, photo, university, yearLevel, verificationBadge, phoneVerified FROM users WHERE id = ?').get(a.tenantId);
    if (tenant) tenant.phoneVerified = !!tenant.phoneVerified;
    const property = db.prepare('SELECT id, title, address, publicAddress, location, type, price FROM properties WHERE id = ?').get(a.propertyId);
    // Students only get the exact address once they're accepted into the room
    if (property && req.user.role === 'tenant' && !['Accepted', 'Approved', 'Moving Out'].includes(a.status)) {
      property.address = (property.publicAddress && property.publicAddress.trim()) || property.location;
    }
    if (property) { delete property.publicAddress; delete property.location; }
    const c = db.prepare('SELECT id, status, terms, tenantSignedAt FROM contracts WHERE applicationId = ?').get(a.id);
    const contract = c ? { id: c.id, status: c.status, endDate: JSON.parse(c.terms).endDate, tenantSignedAt: c.tenantSignedAt } : null;
    return { ...a, tenant, property, contract };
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

  // One room at a time: no new applications while renting (or signed for) another room
  const home = T.currentHome(req.user.id);
  if (home && home.propertyId !== propertyId) {
    return res.status(409).json({ error: `You already have a room ("${home.title}"). You can apply for another once you give move-out notice.` });
  }
  // A rejected, withdrawn or finished application doesn't stop a new one
  const open = db.prepare(`SELECT status FROM applications WHERE tenantId = ? AND propertyId = ? AND status IN ('Pending','Accepted','Approved','Moving Out')`).get(req.user.id, propertyId);
  if (open) {
    return res.status(409).json({ error: open.status === 'Pending' ? 'You already applied for this room'
      : open.status === 'Accepted' ? 'The landlord already sent you a contract for this room' : 'You already rent this room' });
  }
  // How long they want to stay, and when they'd like to move in
  const terms = C.leaseTermsOf(property);
  const leaseMonths = Number(req.body.leaseMonths) || terms[0];
  if (!terms.includes(leaseMonths)) return res.status(400).json({ error: `This room is offered for ${terms.map(t => t === 12 ? '1 year' : t + ' months').join(' or ')}` });
  const desiredMoveIn = T.isoDate(req.body.desiredMoveIn) || null;
  if (desiredMoveIn && (desiredMoveIn < T.today() || desiredMoveIn > addDays(180))) {
    return res.status(400).json({ error: 'Pick a move-in date within the next 6 months' });
  }

  const id = 'app_' + uuid();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO applications (id, tenantId, propertyId, landlordId, status, message, submittedAt, updatedAt, leaseMonths, desiredMoveIn) VALUES (?,?,?,?,?,?,?,?,?,?)').run(
    id, req.user.id, propertyId, property.landlordId, 'Pending', (message || '').toString().slice(0, 1000), now, now, leaseMonths, desiredMoveIn);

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

// PUT /api/applications/:id — landlord accepts (sending a signed contract) or declines.
// Accepting: { status: 'Accepted', moveInDate, leaseMonths, extraTerms, signature }
router.put('/:id', requireAuth, (req, res) => {
  const ctx = loadForActor(req, res); if (!ctx) return;
  const { app, property, isLandlord, isAdmin } = ctx;
  if (!isLandlord && !isAdmin) return res.status(403).json({ error: 'Only the landlord can decide on applications' });

  let { status } = req.body;
  if (status === 'Approved') status = 'Accepted'; // older clients
  if (!['Accepted', 'Rejected'].includes(status)) return res.status(400).json({ error: 'Status must be Accepted or Rejected' });
  if (app.status !== 'Pending') return res.status(409).json({ error: `This application was already ${app.status.toLowerCase()}` });
  const now = new Date().toISOString();

  if (status === 'Rejected') {
    db.prepare('UPDATE applications SET status = ?, updatedAt = ? WHERE id = ?').run('Rejected', now, app.id);
    createNotification({ userId: app.tenantId, type: 'application', icon: '❌', iconBg: 'rgba(200,67,58,0.1)',
      title: 'Application not accepted',
      message: `Your application for "${property.title}" wasn't accepted. You can apply again later or try other rooms.`, link: '/applications' });
    return res.json({ success: true });
  }

  if (property.availableSlots <= 0) return res.status(409).json({ error: 'No open slots left in this room' });
  const moveInDate = T.isoDate(req.body.moveInDate);
  if (!moveInDate) return res.status(400).json({ error: 'Pick a move-in date' });
  if (moveInDate < T.today()) return res.status(400).json({ error: "The move-in date can't be in the past" });
  if (moveInDate > addDays(180)) return res.status(400).json({ error: 'Pick a move-in date within the next 6 months' });
  const leaseMonths = Number(req.body.leaseMonths) || app.leaseMonths || C.leaseTermsOf(property)[0];
  if (!C.TERMS.includes(leaseMonths)) return res.status(400).json({ error: 'The lease must be 6 months or 1 year' });
  const landlord = db.prepare('SELECT * FROM users WHERE id = ?').get(property.landlordId);
  const tenant = db.prepare('SELECT * FROM users WHERE id = ?').get(app.tenantId);
  if (!tenant || tenant.deactivated || tenant.banned) return res.status(409).json({ error: "This student's account isn't active anymore" });
  if (!isAdmin && !C.sameName(req.body.signature, landlord.fullName)) {
    return res.status(400).json({ error: `Sign by typing your full name exactly as it appears on your profile: ${landlord.fullName}` });
  }

  const terms = C.build({ property, landlord, tenant, moveInDate, leaseMonths, extraTerms: req.body.extraTerms });
  C.create(app, terms, String(req.body.signature || landlord.fullName).trim());
  db.prepare('UPDATE applications SET status = ?, updatedAt = ?, moveInDate = ?, leaseMonths = ? WHERE id = ?')
    .run('Accepted', now, moveInDate, leaseMonths, app.id);
  // Hold the slot while the student reads and signs
  db.prepare('UPDATE properties SET availableSlots = MAX(0, availableSlots - 1) WHERE id = ?').run(app.propertyId);
  db.prepare('UPDATE properties SET available = CASE WHEN availableSlots > 0 THEN 1 ELSE 0 END WHERE id = ?').run(app.propertyId);

  createNotification({ userId: app.tenantId, type: 'application', icon: '📝', iconBg: 'rgba(31,92,75,0.1)',
    title: 'You got the room! Sign your contract',
    message: `${landlord.fullName} accepted you for "${property.title}". Read and sign the contract to confirm your move-in.`,
    link: '/contract/' + app.id });
  res.json({ success: true });
});

// GET /api/applications/:id/contract — the two people on it (and admins)
router.get('/:id/contract', requireAuth, (req, res) => {
  const ctx = loadForActor(req, res); if (!ctx) return;
  const contract = C.forApplication(ctx.app.id);
  if (!contract) return res.status(404).json({ error: 'There is no contract for this application yet' });
  res.json({ ...contract, application: { id: ctx.app.id, status: ctx.app.status } });
});

// POST /api/applications/:id/contract/sign { signature, agree } — the student signs
router.post('/:id/contract/sign', requireAuth, (req, res) => {
  const ctx = loadForActor(req, res); if (!ctx) return;
  const { app, property, isTenant } = ctx;
  if (!isTenant) return res.status(403).json({ error: 'Only the student signs here' });
  const contract = C.forApplication(app.id);
  if (!contract || app.status !== 'Accepted' || contract.status !== 'sent') return res.status(409).json({ error: 'This contract is not waiting for your signature' });
  const home = T.currentHome(req.user.id, app.id);
  if (home) return res.status(409).json({ error: `You already have a room ("${home.title}"). Decline this contract, or give move-out notice first.` });
  if (req.body.agree !== true) return res.status(400).json({ error: 'Tick the box to confirm you agree to the contract' });
  if (!C.sameName(req.body.signature, req.user.fullName)) {
    return res.status(400).json({ error: `Sign by typing your full name exactly as it appears on your profile: ${req.user.fullName}` });
  }
  const now = new Date().toISOString();
  db.prepare("UPDATE contracts SET status = 'signed', tenantSignedName = ?, tenantSignedAt = ? WHERE id = ?")
    .run(String(req.body.signature).trim(), now, contract.id);
  db.prepare('UPDATE applications SET updatedAt = ? WHERE id = ?').run(now, app.id);

  // The room is confirmed once RoomMe's service fee is paid (or right away if there's no fee)
  if (!Fee.amount()) {
    Fee.confirmTenancy(app, property, contract.terms);
    return res.json({ success: true, confirmed: true });
  }
  const feeId = Fee.createFor(app, property);
  createNotification({ userId: property.landlordId, type: 'application', icon: '✍️', iconBg: 'rgba(31,92,75,0.1)',
    title: 'Contract signed', message: `${req.user.fullName} signed the contract for "${property.title}". We'll confirm the tenancy once their RoomMe fee is in.`, link: '/contract/' + app.id });
  res.json({ success: true, confirmed: false, feePaymentId: feeId, fee: Fee.amount() });
});

// POST /api/applications/:id/contract/decline — the student says no to the contract
router.post('/:id/contract/decline', requireAuth, (req, res) => {
  const ctx = loadForActor(req, res); if (!ctx) return;
  const { app, property, isTenant } = ctx;
  if (!isTenant) return res.status(403).json({ error: 'Only the student can decline' });
  if (app.status !== 'Accepted') return res.status(409).json({ error: 'This contract is not waiting for your answer' });
  if (db.prepare("SELECT id FROM contracts WHERE applicationId = ? AND status = 'signed'").get(app.id)) {
    return res.status(409).json({ error: 'You already signed this contract. Message the landlord or RoomMe support to cancel.' });
  }
  const now = new Date().toISOString();
  db.prepare("UPDATE contracts SET status = 'void' WHERE applicationId = ?").run(app.id);
  db.prepare("UPDATE applications SET status = 'Withdrawn', updatedAt = ? WHERE id = ?").run(now, app.id);
  T.freeSlot(app.propertyId);
  createNotification({ userId: property.landlordId, type: 'application', icon: '↩️', iconBg: 'rgba(200,67,58,0.1)',
    title: 'Contract declined', message: `${req.user.fullName} decided not to take "${property.title}". The slot is open again.`, link: '/applications' });
  res.json({ success: true });
});

// POST /api/applications/:id/withdraw-offer — the landlord takes back an unsigned contract
router.post('/:id/withdraw-offer', requireAuth, (req, res) => {
  const ctx = loadForActor(req, res); if (!ctx) return;
  const { app, property, isLandlord, isAdmin } = ctx;
  if (!isLandlord && !isAdmin) return res.status(403).json({ error: 'Only the landlord can take back an offer' });
  if (app.status !== 'Accepted') return res.status(409).json({ error: 'Only an unsigned contract can be taken back' });
  const signed = db.prepare("SELECT id FROM contracts WHERE applicationId = ? AND status = 'signed'").get(app.id);
  if (signed) return res.status(409).json({ error: 'The student already signed this contract. Contact RoomMe support if something is wrong.' });
  const now = new Date().toISOString();
  db.prepare("UPDATE contracts SET status = 'void' WHERE applicationId = ?").run(app.id);
  db.prepare("UPDATE applications SET status = 'Rejected', updatedAt = ? WHERE id = ?").run(now, app.id);
  T.freeSlot(app.propertyId);
  createNotification({ userId: app.tenantId, type: 'application', icon: '❌', iconBg: 'rgba(200,67,58,0.1)',
    title: 'Offer withdrawn', message: `The landlord withdrew the contract for "${property.title}" before you signed it.`, link: '/applications' });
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
  T.freeSlot(app.propertyId);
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

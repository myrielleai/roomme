const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const { v4: uuid } = require('uuid');
const db = require('../database');
const requireAuth = require('../middleware/auth');
const { createNotification, notifyAdmins } = require('../services/notify');
const { hasActiveTenancy } = require('../services/tenancy');

const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

function sanitizeUser(u) {
  const { passwordHash, otp, otpExpiry, ...safe } = u;
  if (safe.lifestyle) safe.lifestyle = JSON.parse(safe.lifestyle || '{}');
  safe.verified = !!safe.verified;
  safe.emailVerified = !!safe.emailVerified;
  safe.verificationBadge = !!safe.verificationBadge;
  safe.idVerified = !!safe.idVerified;
  safe.emailNotifications = safe.emailNotifications !== 0;
  safe.banned = !!safe.banned;
  return safe;
}

// GET /api/users/me
router.get('/me', requireAuth, (req, res) => {
  res.json(sanitizeUser(req.user));
});

// PUT /api/users/me
router.put('/me', requireAuth, (req, res) => {
  const { fullName, phone, university, yearLevel } = req.body;
  const lifestyle = null; // roommate preferences were removed
  // Changing the login email needs a re-verification flow that doesn't exist yet
  if (req.body.email && req.body.email.trim().toLowerCase() !== String(req.user.email).toLowerCase()) {
    return res.status(400).json({ error: "Email can't be changed yet. Contact support if you need to." });
  }
  const email = null;
  if (typeof req.body.payoutInfo === 'string' && req.user.role === 'landlord') {
    db.prepare('UPDATE users SET payoutInfo = ? WHERE id = ?').run(req.body.payoutInfo.trim().slice(0, 300), req.user.id);
  }
  const avatar = fullName ? fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : req.user.avatar;
  db.prepare(`UPDATE users SET fullName=COALESCE(?,fullName), email=COALESCE(?,email), phone=COALESCE(?,phone),
    university=COALESCE(?,university), yearLevel=COALESCE(?,yearLevel), lifestyle=COALESCE(?,lifestyle), avatar=? WHERE id=?`)
    .run(fullName || null, email || null, phone || null, university || null, yearLevel || null,
      lifestyle ? JSON.stringify(lifestyle) : null, avatar, req.user.id);
  if (typeof req.body.emailNotifications === 'boolean') {
    db.prepare('UPDATE users SET emailNotifications = ? WHERE id = ?').run(req.body.emailNotifications ? 1 : 0, req.user.id);
  }
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json(sanitizeUser(updated));
});

// POST /api/users/me/photo
router.post('/me/photo', requireAuth, upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const url = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  db.prepare('UPDATE users SET photo = ? WHERE id = ?').run(url, req.user.id);
  res.json({ success: true, photo: url });
});

// POST /api/users/me/documents
router.post('/me/documents', requireAuth, upload.single('document'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const { type } = req.body;
  const url = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  const docId = 'doc_' + uuid();
  db.prepare('INSERT INTO documents VALUES (?,?,?,?,?,?)').run(docId, req.user.id, type || 'general', url, req.file.originalname, new Date().toISOString());
  // Notify admin
  notifyAdmins({ type: 'verification', icon: '📄', iconBg: 'rgba(245,158,11,0.1)',
      title: 'Document Submitted',
      message: `${req.user.fullName} submitted ${type || 'a document'} for verification.`, link: '/dashboard', email: false });
  res.json({ success: true, url, type });
});

// GET /api/users/:id/documents — Admin only
router.get('/:id/documents', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  const docs = db.prepare('SELECT * FROM documents WHERE userId = ?').all(req.params.id);
  res.json(docs);
});

// Fields anyone logged in may see about another person
function publicProfile(u) {
  const s = sanitizeUser(u);
  const pub = {
    id: s.id, fullName: s.fullName, avatar: s.avatar, photo: s.photo, role: s.role,
    university: s.university, yearLevel: s.yearLevel, verificationBadge: s.verificationBadge,
    verified: s.verified, createdAt: s.createdAt,
  };
  if (s.role === 'landlord') pub.payoutInfo = s.payoutInfo || ''; // how tenants pay this landlord
  return pub;
}

// GET /api/users — admins get full records; everyone else gets public profiles only
router.get('/', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM users').all().filter(u => (!u.deactivated && !u.banned) || req.user.role === 'admin' || u.id === req.user.id);
  res.json(req.user.role === 'admin' ? rows.map(sanitizeUser) : rows.map(u => u.id === req.user.id ? sanitizeUser(u) : publicProfile(u)));
});

// PUT /api/users/:id/verify — Admin only
router.put('/:id/verify', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  db.prepare('UPDATE users SET verified=1, verificationBadge=1, emailVerified=1 WHERE id=?').run(req.params.id);
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.params.id);
  // Notify user
  createNotification({ userId: req.params.id, type: 'verification', icon: '✅', iconBg: 'rgba(0,212,170,0.1)',
      title: 'Account Verified!',
      message: 'Your account has been verified by admin. All features are now unlocked.', link: '/dashboard' });
  res.json(sanitizeUser(user));
});

// Remove a person from RoomMe. Payments, messages and listings they were part of stay
// (other people need that history), but their personal details are wiped.
function deactivate(userId) {
  const now = new Date().toISOString();
  db.prepare(`UPDATE users SET fullName = 'Deleted user', email = ?, phone = NULL, photo = NULL, avatar = '–',
    university = NULL, yearLevel = NULL, lifestyle = '{}', payoutInfo = NULL, passwordHash = ?, otp = NULL,
    otpExpiry = NULL, deactivated = 1 WHERE id = ?`)
    .run(`deleted-${userId}@deleted.roomme`, 'x' + require('crypto').randomBytes(16).toString('hex'), userId);
  db.prepare('DELETE FROM documents WHERE userId = ?').run(userId);
  db.prepare('DELETE FROM favorites WHERE userId = ?').run(userId);
  db.prepare('DELETE FROM notifications WHERE userId = ?').run(userId);
  db.prepare("UPDATE applications SET status = 'Withdrawn', updatedAt = ? WHERE tenantId = ? AND status = 'Pending'").run(now, userId);
  db.prepare("UPDATE applications SET status = 'Rejected', updatedAt = ? WHERE landlordId = ? AND status = 'Pending'").run(now, userId);
  db.prepare('UPDATE properties SET listed = 0, deleted = 1 WHERE landlordId = ?').run(userId);
}

// DELETE /api/users/me { password } — delete your own account
router.delete('/me', requireAuth, (req, res) => {
  const bcrypt = require('bcryptjs');
  if (!req.body || !req.body.password || !bcrypt.compareSync(req.body.password, req.user.passwordHash)) {
    return res.status(400).json({ error: 'Enter your current password to delete your account' });
  }
  if (req.user.role === 'admin') return res.status(400).json({ error: 'Admin accounts can\'t be deleted here' });
  if (hasActiveTenancy(req.user.id)) {
    return res.status(409).json({ error: req.user.role === 'landlord'
      ? 'You still have tenants. End their tenancies before deleting your account.'
      : 'You still rent a room. Give move-out notice and wait for your landlord to confirm first.' });
  }
  deactivate(req.user.id);
  res.json({ success: true });
});

// DELETE /api/users/:id — Admin removes an account (same rules as deleting your own)
router.delete('/:id', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!u || u.deactivated) return res.status(404).json({ error: 'Not found' });
  if (u.role === 'admin') return res.status(400).json({ error: 'Admins can\'t be removed here' });
  if (hasActiveTenancy(u.id)) return res.status(409).json({ error: 'This person is in an active tenancy. End it first.' });
  deactivate(u.id);
  res.json({ success: true });
});

// PUT /api/users/:id/ban { banned, reason } — Admin suspends or restores an account.
// Suspended people can't sign in, message anyone or apply, and their listings are hidden.
// Nothing is deleted, so it can be undone.
router.put('/:id/ban', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!u || u.deactivated) return res.status(404).json({ error: 'Not found' });
  if (u.role === 'admin') return res.status(400).json({ error: "Admins can't be suspended" });
  const banned = !!req.body.banned;
  const reason = String(req.body.reason || '').trim().slice(0, 500);
  if (banned && !reason) return res.status(400).json({ error: 'Write a short reason for the record' });
  db.prepare('UPDATE users SET banned = ?, bannedReason = ? WHERE id = ?').run(banned ? 1 : 0, banned ? reason : null, u.id);
  if (banned) {
    require('../realtime').disconnectUser(u.id);
    require('./reports').resolveFor('user', u.id, req.user.id, 'Account suspended');
    // Tell them by email (they can't sign in to read notifications)
    require('../services/email').sendNotificationEmail(u.email, {
      title: 'Your RoomMe account has been suspended',
      message: `Reason: ${reason}. If you think this is a mistake, reply to this email.`, link: '/',
    }).catch(err => console.error('Suspension email failed:', err.message));
  } else {
    createNotification({ userId: u.id, type: 'system', icon: '✅', title: 'Your account is active again',
      message: 'You can use RoomMe as usual.', link: '/dashboard' });
  }
  res.json(sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)));
});

// PUT /api/users/:id/change-password
router.put('/:id/change-password', requireAuth, (req, res) => {
  if (req.user.id !== req.params.id) return res.status(403).json({ error: 'Forbidden' });
  const { currentPassword, newPassword } = req.body;
  const bcrypt = require('bcryptjs');
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.params.id);
  if (!currentPassword || !bcrypt.compareSync(currentPassword, user.passwordHash)) {
    return res.status(400).json({ error: 'Current password is incorrect' });
  }
  if (!newPassword || newPassword.length < 8) return res.status(400).json({ error: 'Use at least 8 characters' });
  db.prepare('UPDATE users SET passwordHash=? WHERE id=?').run(bcrypt.hashSync(newPassword, 10), req.params.id);
  res.json({ success: true });
});



module.exports = router;

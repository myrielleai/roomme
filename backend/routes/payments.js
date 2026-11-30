const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const { v4: uuid } = require('uuid');
const db = require('../database');
const requireAuth = require('../middleware/auth');
const { createNotification, notifyAdmins } = require('../services/notify');
const { ensureMonthlyRent } = require('../services/tenancy');
const Fee = require('../services/fee');

const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

// GET /api/payments
router.get('/', requireAuth, (req, res) => {
  ensureMonthlyRent();
  let payments;
  if (req.user.role === 'tenant') {
    payments = db.prepare('SELECT * FROM payments WHERE tenantId = ? ORDER BY createdAt DESC').all(req.user.id);
  } else if (req.user.role === 'landlord') {
    payments = db.prepare('SELECT * FROM payments WHERE landlordId = ? ORDER BY createdAt DESC').all(req.user.id);
  } else {
    payments = db.prepare('SELECT * FROM payments ORDER BY createdAt DESC').all();
  }

  // Deduplicate on the backend to permanently suppress ghost duplicate records
  const statusRank = { 'Paid': 3, 'Pending Verification': 2, 'Overdue': 1, 'Pending': 0, 'Rejected': -1, 'Cancelled': -2 };
  const seen = new Map();
  payments.forEach(p => {
    const key = `${p.tenantId}|${p.propertyId}|${p.month}`;
    const existing = seen.get(key);
    if (!existing || (statusRank[p.status] ?? 0) > (statusRank[existing.status] ?? 0)) {
      seen.set(key, p);
    }
  });
  payments = Array.from(seen.values());
  // Unpaid and past its due date = overdue (worked out on read, so it's never stale)
  const todayStr = new Date().toISOString().slice(0, 10);
  payments = payments.map(p => (p.status === 'Pending' && p.dueDate && p.dueDate < todayStr) ? { ...p, status: 'Overdue' } : p);
  const enriched = payments.map(p => {
    const tenant = db.prepare('SELECT id, fullName, avatar, photo FROM users WHERE id = ?').get(p.tenantId);
    const property = db.prepare('SELECT id, title FROM properties WHERE id = ?').get(p.propertyId);
    return { ...p, tenant, property };
  });
  res.json(enriched);
});

// POST /api/payments — Tenant submits payment with proof
router.post('/', requireAuth, upload.single('proof'), (req, res) => {
  if (req.user.role !== 'tenant') return res.status(403).json({ error: 'Only tenants can submit payments' });
  const { propertyId, amount, month, dueDate, method, receiptNo } = req.body;
  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(propertyId);
  if (!property) return res.status(404).json({ error: 'Property not found' });
  const renting = db.prepare("SELECT id FROM applications WHERE tenantId = ? AND propertyId = ? AND status = 'Approved'").get(req.user.id, propertyId);
  if (!renting) return res.status(403).json({ error: 'You can only pay for a room you rent' });
  if (!(Number(amount) > 0)) return res.status(400).json({ error: 'Enter an amount' });
  if (!month) return res.status(400).json({ error: 'Say which month this payment is for' });

  const proofUrl = req.file ? `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}` : null;
  const id = 'pay_' + uuid();
  const now = new Date().toISOString();

  db.prepare(`INSERT INTO payments VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    id, req.user.id, propertyId, property.landlordId,
    Number(amount), month, dueDate || null, null,
    'Pending Verification', method, receiptNo || null, proofUrl, now);

  // Notify landlord and admin
  const notifMsg = `${req.user.fullName} submitted payment of ₱${Number(amount).toLocaleString()} for ${month}.`;
  createNotification({ userId: property.landlordId, type: 'payment', icon: '💳', iconBg: 'rgba(99,102,241,0.1)',
    title: 'Payment submitted', message: notifMsg, link: '/payments' });

  res.status(201).json({ success: true, id, proofUrl });
});

// PUT /api/payments/:id/submit — Tenant updates existing payment with proof (no duplicate created)
router.put('/:id/submit', requireAuth, upload.single('proof'), (req, res) => {
  if (req.user.role !== 'tenant') return res.status(403).json({ error: 'Only tenants can submit payments' });
  const pay = db.prepare('SELECT * FROM payments WHERE id = ?').get(req.params.id);
  if (!pay) return res.status(404).json({ error: 'Not found' });
  if (pay.tenantId !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
  if (pay.status === 'Paid') return res.status(409).json({ error: 'This payment is already marked paid' });
  if (pay.status === 'Cancelled') return res.status(409).json({ error: 'This payment was cancelled when the tenancy ended' });
  if (!req.file && !pay.proofUrl) return res.status(400).json({ error: 'Attach a screenshot or receipt' });

  const proofUrl = req.file ? `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}` : pay.proofUrl;
  const method = req.body.method || pay.method;
  const now = new Date().toISOString();

  db.prepare('UPDATE payments SET status = ?, proofUrl = ?, method = ? WHERE id = ?')
    .run('Pending Verification', proofUrl, method, req.params.id);

  if (Fee.isFee(pay)) {
    Fee.notifyFeeSubmitted(req.user.fullName, pay);
    return res.json({ success: true, proofUrl });
  }
  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(pay.propertyId);
  const notifMsg = `${req.user.fullName} submitted proof for ₱${pay.amount.toLocaleString()} (${pay.month}).`;
  createNotification({ userId: pay.landlordId, type: 'payment', icon: '💳', iconBg: 'rgba(99,102,241,0.1)',
    title: 'Payment submitted', message: notifMsg, link: '/payments' });

  res.json({ success: true, proofUrl });
});

// PUT /api/payments/:id/approve — Admin or Landlord
function canReview(user, pay) {
  return user.role === 'admin' || (user.role === 'landlord' && pay.landlordId === user.id);
}

router.put('/:id/approve', requireAuth, (req, res) => {
  const pay = db.prepare('SELECT * FROM payments WHERE id = ?').get(req.params.id);
  if (!pay) return res.status(404).json({ error: 'Not found' });
  if (!canReview(req.user, pay)) return res.status(403).json({ error: Fee.isFee(pay) ? 'Only RoomMe confirms service fees' : 'Only this room\'s landlord can confirm this payment' });
  if (pay.status === 'Paid') return res.json({ success: true });

  const now = new Date().toISOString();
  db.prepare('UPDATE payments SET status = ?, paidDate = ?, receiptNo = COALESCE(receiptNo, ?) WHERE id = ?')
    .run('Paid', now.split('T')[0], 'RCV-' + Date.now(), req.params.id);

  if (Fee.isFee(pay)) { Fee.onFeePaid(pay); return res.json({ success: true }); }
  createNotification({ userId: pay.tenantId, type: 'payment', icon: '✅', iconBg: 'rgba(0,212,170,0.1)',
      title: 'Payment Approved!',
      message: `Your payment of ₱${pay.amount.toLocaleString()} for ${pay.month} has been approved.`, link: '/payments' });

  res.json({ success: true });
});

// PUT /api/payments/:id/reject — Admin or Landlord
router.put('/:id/reject', requireAuth, (req, res) => {
  const pay = db.prepare('SELECT * FROM payments WHERE id = ?').get(req.params.id);
  if (!pay) return res.status(404).json({ error: 'Not found' });
  if (!canReview(req.user, pay)) return res.status(403).json({ error: 'Only this room\'s landlord can review this payment' });
  if (pay.status === 'Paid') return res.status(409).json({ error: 'This payment is already confirmed' });

  db.prepare('UPDATE payments SET status = ? WHERE id = ?').run('Rejected', req.params.id);

  createNotification({ userId: pay.tenantId, type: 'payment', icon: '❌', iconBg: 'rgba(255,107,107,0.1)',
      title: 'Payment Rejected',
      message: `Your payment for ${pay.month} was rejected. Please re-submit with a clear receipt.`, link: '/payments' });

  res.json({ success: true });
});

module.exports = router;

// Reports: anyone signed in can report a listing or a person; admins review them.
const router = require('express').Router();
const { v4: uuid } = require('uuid');
const db = require('../database');
const requireAuth = require('../middleware/auth');
const { notifyAdmins } = require('../services/notify');

const REASONS = {
  listing: ['Looks like a scam', 'Asked me to pay outside RoomMe', "Room doesn't match the photos or details",
    'Already taken but still listed', 'Offensive or inappropriate', 'Something else'],
  user: ['Scam or asked for money', 'Asked me to pay outside RoomMe', 'Harassment or threats',
    'Fake profile', 'Spam', 'Something else'],
};
const DAILY_LIMIT = 10;

function target(type, id) {
  if (type === 'listing') {
    const p = db.prepare('SELECT id, title, landlordId, hiddenByAdmin, hiddenReason, deleted FROM properties WHERE id = ?').get(id);
    return p && !p.deleted ? p : null;
  }
  if (type === 'user') {
    const u = db.prepare('SELECT id, fullName, email, role, banned, bannedReason, deactivated FROM users WHERE id = ?').get(id);
    return u && !u.deactivated ? u : null;
  }
  return null;
}

// Close every open report about something once an admin has acted on it
function resolveFor(targetType, targetId, adminId, action) {
  db.prepare(`UPDATE reports SET status = 'resolved', action = ?, resolvedAt = ?, resolvedBy = ?
    WHERE targetType = ? AND targetId = ? AND status = 'open'`)
    .run(action, new Date().toISOString(), adminId, targetType, targetId);
}

// GET /api/reports/reasons — the choices shown in the report form
router.get('/reasons', (req, res) => res.json(REASONS));

// POST /api/reports { targetType, targetId, reason, details }
router.post('/', requireAuth, (req, res) => {
  const { targetType, targetId } = req.body;
  const reason = String(req.body.reason || '');
  const details = String(req.body.details || '').trim().slice(0, 1000);
  if (!REASONS[targetType]) return res.status(400).json({ error: 'Choose what you are reporting' });
  if (!REASONS[targetType].includes(reason)) return res.status(400).json({ error: 'Choose a reason' });
  if (reason === 'Something else' && details.length < 5) return res.status(400).json({ error: 'Tell us a bit about what happened' });
  const t = target(targetType, targetId);
  if (!t) return res.status(404).json({ error: 'Not found' });
  if (targetType === 'user' && (t.id === req.user.id || t.role === 'admin')) return res.status(400).json({ error: "You can't report this account" });
  if (targetType === 'listing' && t.landlordId === req.user.id) return res.status(400).json({ error: "You can't report your own listing" });

  const already = db.prepare("SELECT id FROM reports WHERE reporterId = ? AND targetType = ? AND targetId = ? AND status = 'open'")
    .get(req.user.id, targetType, targetId);
  if (already) return res.status(409).json({ error: "You've already reported this. We're looking into it." });
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const recent = db.prepare('SELECT COUNT(*) AS n FROM reports WHERE reporterId = ? AND createdAt > ?').get(req.user.id, since).n;
  if (recent >= DAILY_LIMIT) return res.status(429).json({ error: "You've sent a lot of reports today. Please try again tomorrow." });

  const id = 'rep_' + uuid();
  db.prepare('INSERT INTO reports (id, reporterId, targetType, targetId, reason, details, status, createdAt) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, req.user.id, targetType, targetId, reason, details || null, 'open', new Date().toISOString());
  const name = targetType === 'listing' ? `the listing "${t.title}"` : t.fullName;
  notifyAdmins({ type: 'report', icon: '🚩', iconBg: 'rgba(200,67,58,0.1)', title: 'New report',
    message: `${req.user.fullName} reported ${name}: ${reason}.`, link: '/admin/reports' });
  res.status(201).json({ success: true, id });
});

// GET /api/reports?status=open|closed — Admin
router.get('/', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  const closed = req.query.status === 'closed';
  const rows = db.prepare(`SELECT * FROM reports WHERE status ${closed ? "!= 'open'" : "= 'open'"} ORDER BY createdAt DESC LIMIT 200`).all();
  // How many open reports each target has, so repeat offenders stand out
  const counts = {};
  db.prepare("SELECT targetType, targetId, COUNT(*) AS n FROM reports WHERE status = 'open' GROUP BY targetType, targetId").all()
    .forEach(r => { counts[r.targetType + ':' + r.targetId] = r.n; });
  const out = rows.map(r => {
    const reporter = db.prepare('SELECT id, fullName, email, role FROM users WHERE id = ?').get(r.reporterId);
    const t = r.targetType === 'listing'
      ? db.prepare('SELECT id, title, landlordId, hiddenByAdmin, hiddenReason, deleted FROM properties WHERE id = ?').get(r.targetId)
      : db.prepare('SELECT id, fullName, email, role, banned, bannedReason, deactivated FROM users WHERE id = ?').get(r.targetId);
    let owner = null;
    if (r.targetType === 'listing' && t) owner = db.prepare('SELECT id, fullName, email, banned FROM users WHERE id = ?').get(t.landlordId);
    return { ...r, reporter, target: t || null, owner, openCount: counts[r.targetType + ':' + r.targetId] || 0 };
  });
  res.json(out);
});

// GET /api/reports/count — Admin: open reports, for the sidebar badge
router.get('/count', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  res.json({ open: db.prepare("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'").get().n });
});

// PUT /api/reports/:id { status: 'resolved' | 'dismissed', action } — Admin
router.put('/:id', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  const status = req.body.status;
  if (!['resolved', 'dismissed', 'open'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const r = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  const action = String(req.body.action || (status === 'dismissed' ? 'No action needed' : 'Handled')).slice(0, 200);
  db.prepare('UPDATE reports SET status = ?, action = ?, resolvedAt = ?, resolvedBy = ? WHERE id = ?')
    .run(status, status === 'open' ? null : action, status === 'open' ? null : new Date().toISOString(), status === 'open' ? null : req.user.id, r.id);
  res.json({ success: true });
});

module.exports = router;
module.exports.resolveFor = resolveFor;
module.exports.REASONS = REASONS;

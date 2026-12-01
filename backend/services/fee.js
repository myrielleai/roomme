// RoomMe's one-time service fee. Students pay it after signing their contract;
// the room is confirmed (and the landlord's move-in bills created) once an admin
// confirms the fee. RoomMe never handles rent or deposits.
const { v4: uuid } = require('uuid');
const db = require('../database');
const { createNotification, notifyAdmins } = require('./notify');

const FEE_LABEL = 'RoomMe service fee';
const FEE_PAYEE = 'roomme'; // stands in for a landlord id on fee bills, so only admins can confirm them
const MOVE_IN_LABEL = 'Move-in payment (1 month advance + 2 months deposit)';

function amount() {
  const n = Number(process.env.SERVICE_FEE ?? 199);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}
function payTo() {
  return (process.env.SERVICE_FEE_PAY_TO || '').trim();
}
function isFee(payment) { return payment && payment.landlordId === FEE_PAYEE && payment.month === FEE_LABEL; }

// The fee bill for a signed contract (due within 3 days, or by move-in if sooner)
function createFor(app, property) {
  const due = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const dueDate = app.moveInDate && app.moveInDate < due ? app.moveInDate : due;
  const id = 'pay_' + uuid();
  db.prepare('INSERT INTO payments (id, tenantId, landlordId, propertyId, amount, month, dueDate, status, createdAt) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, app.tenantId, FEE_PAYEE, property.id, amount(), FEE_LABEL, dueDate, 'Pending', new Date().toISOString());
  return id;
}

// Signed and paid: the tenancy starts, and the landlord's move-in bills go out
function confirmTenancy(app, property, terms) {
  const now = new Date().toISOString();
  db.prepare("UPDATE applications SET status = 'Approved', updatedAt = ? WHERE id = ?").run(now, app.id);
  const insert = db.prepare('INSERT INTO payments (id, tenantId, landlordId, propertyId, amount, month, dueDate, status, createdAt) VALUES (?,?,?,?,?,?,?,?,?)');
  // One move-in bill: 1 month advance + 2 months deposit, due on move-in day.
  // Monthly rent bills start the month after (see ensureMonthlyRent in services/tenancy.js).
  insert.run('pay_' + uuid(), app.tenantId, property.landlordId, app.propertyId, terms.advance + terms.deposit, MOVE_IN_LABEL, terms.startDate, 'Pending', now);
  // They have a room now: withdraw their other open applications and unsigned offers
  const others = db.prepare(`SELECT a.id, a.status, a.propertyId, a.landlordId, p.title FROM applications a JOIN properties p ON p.id = a.propertyId
    WHERE a.tenantId = ? AND a.id != ? AND a.status IN ('Pending','Accepted')`).all(app.tenantId, app.id);
  const who = db.prepare('SELECT fullName FROM users WHERE id = ?').get(app.tenantId);
  for (const o of others) {
    db.prepare("UPDATE applications SET status = 'Withdrawn', updatedAt = ? WHERE id = ?").run(now, o.id);
    if (o.status === 'Accepted') {
      db.prepare("UPDATE contracts SET status = 'void' WHERE applicationId = ?").run(o.id);
      require('./tenancy').freeSlot(o.propertyId); // the offer was holding a slot
    }
    createNotification({ userId: o.landlordId, type: 'application', icon: '↩️', iconBg: 'rgba(200,67,58,0.1)',
      title: 'Application withdrawn', message: `${who ? who.fullName : 'A student'} took another room, so their application for "${o.title}" was withdrawn.`, link: '/applications' });
  }
  const tenant = db.prepare('SELECT fullName FROM users WHERE id = ?').get(app.tenantId);
  createNotification({ userId: property.landlordId, type: 'application', icon: '✅', iconBg: 'rgba(31,92,75,0.1)',
    title: 'New tenant confirmed', message: `${tenant ? tenant.fullName : 'Your tenant'} signed the contract for "${property.title}". Move-in is set.`, link: '/contract/' + app.id });
  createNotification({ userId: app.tenantId, type: 'application', icon: '🏠', iconBg: 'rgba(31,92,75,0.1)',
    title: 'Your room is confirmed', message: `"${property.title}" is yours. Your move-in payment to the landlord is now on your Home page.`, link: '/' });
}

// Called when an admin confirms a fee receipt
function onFeePaid(payment) {
  const app = db.prepare(`SELECT a.* FROM applications a JOIN contracts c ON c.applicationId = a.id
    WHERE a.tenantId = ? AND a.propertyId = ? AND a.status = 'Accepted' AND c.status = 'signed'`).get(payment.tenantId, payment.propertyId);
  if (!app) return;
  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(app.propertyId);
  const contract = db.prepare('SELECT terms FROM contracts WHERE applicationId = ?').get(app.id);
  confirmTenancy(app, property, JSON.parse(contract.terms));
}

function notifyFeeSubmitted(tenantName, payment) {
  notifyAdmins({ type: 'payment', icon: '💳', iconBg: 'rgba(99,102,241,0.1)', title: 'Service fee to confirm',
    message: `${tenantName} sent the ₱${payment.amount} service fee. Check the receipt and confirm.`, link: '/payments' });
}

// Older tenancies got three move-in bills (advance, deposit pt 1, deposit pt 2).
// Combine each set into one move-in bill, but only when all three are in the same state
// (all paid, or all still unpaid), so nobody's half-paid history gets mixed up.
const OLD_MOVE_IN = ['1st Month Advance', 'Security Deposit (Pt 1)', 'Security Deposit (Pt 2)'];
function mergeOldMoveInBills() {
  const rows = db.prepare(`SELECT * FROM payments WHERE month IN (?,?,?) ORDER BY createdAt`).all(...OLD_MOVE_IN);
  const groups = new Map();
  for (const r of rows) {
    const k = r.tenantId + '|' + r.propertyId;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  let merged = 0;
  for (const set of groups.values()) {
    if (set.length !== 3 || new Set(set.map(r => r.month)).size !== 3) continue;
    const status = set[0].status;
    if (!set.every(r => r.status === status) || !['Paid', 'Pending', 'Rejected', 'Cancelled'].includes(status)) continue;
    const keep = set.find(r => r.month === OLD_MOVE_IN[0]);
    const total = set.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    db.prepare('UPDATE payments SET amount = ?, month = ? WHERE id = ?').run(total, MOVE_IN_LABEL, keep.id);
    for (const r of set) if (r.id !== keep.id) db.prepare('DELETE FROM payments WHERE id = ?').run(r.id);
    merged++;
  }
  if (merged) console.log(`💳 Combined ${merged} older move-in bill set(s) into one payment each`);
  return merged;
}

module.exports = { mergeOldMoveInBills, MOVE_IN_LABEL, FEE_LABEL, FEE_PAYEE, amount, payTo, isFee, createFor, confirmTenancy, onFeePaid, notifyFeeSubmitted };

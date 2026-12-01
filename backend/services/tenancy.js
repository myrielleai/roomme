// Tenancy rules in one place.
//
// An application's status is also the tenancy's status:
//   Pending ──► Accepted (contract sent, waiting for the student to sign)
//                   ├──► Approved (signed: renting) ──► Moving Out (notice given) ──► Ended (moved out)
//                   ├──► Withdrawn (student declined the contract)
//                   └──► Rejected  (landlord took the offer back)
//      │            ▲                        │
//      │            └──── notice cancelled ──┘
//      ├──► Rejected   (landlord said no; the student may apply again)
//      └──► Withdrawn  (student cancelled; may apply again)
const { v4: uuid } = require('uuid');
const db = require('../database');

const ACTIVE = ['Approved', 'Moving Out'];        // living there now
const OPEN = ['Pending', 'Accepted', ...ACTIVE];  // blocks a second application for the same room

const today = () => new Date().toISOString().slice(0, 10);
const isoDate = s => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T00:00:00Z'))) ? s : null;

function monthLabel(d) {
  return 'Rent for ' + d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// Due date for month offset n after move-in, keeping the move-in day (capped at 28 so it exists every month)
function dueFor(moveIn, n) {
  const start = new Date(moveIn + 'T00:00:00Z');
  const day = Math.min(start.getUTCDate(), 28);
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + n, day));
}

// Make sure every active tenancy has its monthly rent bills, up to a week ahead.
// The 1st month is covered by the advance paid on approval, so rent starts in month 2.
function ensureMonthlyRent() {
  const horizon = new Date(Date.now() + 7 * 86400000);
  const tenancies = db.prepare(`SELECT a.*, p.price FROM applications a JOIN properties p ON p.id = a.propertyId
    WHERE a.status IN ('Approved','Moving Out') AND a.moveInDate IS NOT NULL`).all();
  const exists = db.prepare('SELECT id FROM payments WHERE tenantId = ? AND propertyId = ? AND month = ?');
  const insert = db.prepare(`INSERT INTO payments (id, tenantId, propertyId, landlordId, amount, month, dueDate, status, createdAt)
    VALUES (?,?,?,?,?,?,?,'Pending',?)`);
  let created = 0;
  for (const t of tenancies) {
    for (let n = 1; n < 60; n++) {
      const due = dueFor(t.moveInDate, n);
      if (due > horizon) break;
      const dueStr = due.toISOString().slice(0, 10);
      if (t.moveOutDate && dueStr >= t.moveOutDate) break; // no rent after moving out
      const label = monthLabel(due);
      if (exists.get(t.tenantId, t.propertyId, label)) continue;
      insert.run('pay_' + uuid(), t.tenantId, t.propertyId, t.landlordId, t.price, label, dueStr, new Date().toISOString());
      created++;
    }
  }
  return created;
}

// When someone moves out, unpaid rent for after their last day no longer applies
function cancelRentAfter(app, lastDay) {
  db.prepare(`UPDATE payments SET status = 'Cancelled'
    WHERE tenantId = ? AND propertyId = ? AND status IN ('Pending','Rejected') AND month LIKE 'Rent for %' AND dueDate >= ?`)
    .run(app.tenantId, app.propertyId, lastDay);
}

// Anyone with an active tenancy (as tenant, or as landlord of an occupied room)
function hasActiveTenancy(userId) {
  return !!db.prepare(`SELECT a.id FROM applications a
    WHERE a.status IN ('Accepted','Approved','Moving Out') AND (a.tenantId = ? OR a.landlordId = ?) LIMIT 1`).get(userId, userId);
}

// The room a student already has: renting it now, or signed a contract for it (waiting on the fee).
// A student who gave move-out notice ('Moving Out') may line up their next place, so that doesn't count.
function currentHome(tenantId, exceptAppId) {
  return db.prepare(`SELECT a.*, p.title FROM applications a JOIN properties p ON p.id = a.propertyId
    WHERE a.tenantId = ? AND a.id != ? AND (a.status = 'Approved'
      OR (a.status = 'Accepted' AND EXISTS (SELECT 1 FROM contracts c WHERE c.applicationId = a.id AND c.status = 'signed')))
    LIMIT 1`).get(tenantId, exceptAppId || '');
}

// Give a reserved or occupied slot back to the listing (never above capacity)
function freeSlot(propertyId) {
  db.prepare('UPDATE properties SET availableSlots = MIN(capacity, availableSlots + 1), available = 1 WHERE id = ?').run(propertyId);
}

module.exports = { currentHome, freeSlot, ACTIVE, OPEN, today, isoDate, ensureMonthlyRent, cancelRentAfter, hasActiveTenancy };

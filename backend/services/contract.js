// Rental contracts. When a landlord accepts an application, RoomMe writes the contract
// from the listing and both profiles and saves a snapshot, so later edits to the listing
// or profiles never change what was signed. The landlord signs when accepting; the
// student signs to confirm, which turns the offer into a tenancy.
const { v4: uuid } = require('uuid');
const db = require('../database');

const TERMS = [6, 12];

function isoDate(d) { return d.toISOString().slice(0, 10); }

// Last day of the lease: the day before the same date N months later
function endDateFor(start, months) {
  const s = new Date(start + 'T00:00:00Z');
  const e = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + months, s.getUTCDate()));
  // e.g. Jan 31 + 1 month lands in March; step back to the end of the intended month
  if (e.getUTCDate() !== s.getUTCDate()) e.setUTCDate(0);
  e.setUTCDate(e.getUTCDate() - 1);
  return isoDate(e);
}

function leaseTermsOf(property) {
  try {
    const t = JSON.parse(property.leaseTerms || '[6,12]').map(Number).filter(n => TERMS.includes(n));
    return t.length ? t : TERMS;
  } catch (e) { return TERMS; }
}

// People sign by typing their full name, the way it appears on their profile
function sameName(a, b) {
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return norm(a).length > 1 && norm(a) === norm(b);
}

function build({ property, landlord, tenant, moveInDate, leaseMonths, extraTerms }) {
  const rent = Number(property.price);
  let rules = [];
  try { rules = JSON.parse(property.rules || '[]').filter(Boolean); } catch (e) {}
  return {
    version: 1,
    landlord: { id: landlord.id, name: landlord.fullName, email: landlord.email, phone: landlord.phone || '', phoneVerified: !!landlord.phoneVerified },
    tenant: { id: tenant.id, name: tenant.fullName, email: tenant.email, phone: tenant.phone || '', phoneVerified: !!tenant.phoneVerified, school: tenant.university || '' },
    property: { id: property.id, title: property.title, address: property.address, type: property.type },
    startDate: moveInDate,
    endDate: endDateFor(moveInDate, leaseMonths),
    leaseMonths,
    rent,
    dueDay: Math.min(new Date(moveInDate + 'T00:00:00Z').getUTCDate(), 28),
    advance: rent,
    deposit: rent * 2,
    moveInTotal: rent * 3,
    noticeDays: 30,
    payoutInfo: landlord.payoutInfo || '',
    rules,
    extraTerms: String(extraTerms || '').trim().slice(0, 2000),
  };
}

function create(app, terms, landlordSignature) {
  const id = 'ct_' + uuid();
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO contracts (id, applicationId, terms, status, landlordSignedName, landlordSignedAt, createdAt)
    VALUES (?,?,?,?,?,?,?)`).run(id, app.id, JSON.stringify(terms), 'sent', landlordSignature, now, now);
  return id;
}

function forApplication(appId) {
  const c = db.prepare('SELECT * FROM contracts WHERE applicationId = ?').get(appId);
  if (!c) return null;
  return { ...c, terms: JSON.parse(c.terms) };
}

module.exports = { TERMS, endDateFor, leaseTermsOf, sameName, build, create, forApplication };

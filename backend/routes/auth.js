const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuid } = require('uuid');
const db = require('../database');
const crypto = require('crypto');
const { sendOtpEmail, provider } = require('../services/email');
const { notifyAdmins } = require('../services/notify');
const SMS = require('../services/sms');
const { requireHuman } = require('../services/turnstile');

const CODE_MINUTES = 15;
const RESEND_WAIT_SECONDS = 60;
// Seconds until a new code may be sent (codes are stamped with their expiry)
function resendWait(user) {
  if (!user.otpExpiry) return 0;
  const sentAt = new Date(user.otpExpiry).getTime() - CODE_MINUTES * 60000;
  return Math.max(0, Math.ceil((sentAt + RESEND_WAIT_SECONDS * 1000 - Date.now()) / 1000));
}

// Lock a code after 5 wrong guesses so a 6-digit OTP can't be brute-forced.
const otpFails = new Map();
function otpLocked(email) { return (otpFails.get(email) || 0) >= 5; }
function otpFailed(email) { otpFails.set(email, (otpFails.get(email) || 0) + 1); }
function otpReset(email) { otpFails.delete(email); }

const newOtp = () => crypto.randomInt(100000, 1000000).toString();

// Show the OTP on screen only when no email provider is configured (local/demo use),
// or when SHOW_DEMO_OTP=true is set explicitly. Never when email is working.
function demoOtpAllowed() {
  if (process.env.SHOW_DEMO_OTP === 'true') return true;
  if (process.env.SHOW_DEMO_OTP === 'false') return false;
  return !provider();
}

// Sends the code and builds the JSON response. Returns { status, body }.
async function deliverOtp(email, otp, purpose, okMessage) {
  try {
    const sent = await sendOtpEmail(email, otp, purpose);
    if (sent) return { status: 200, body: { success: true, message: okMessage, email } };
  } catch (err) {
    console.error('OTP email failed:', err.message);
    if (!demoOtpAllowed()) {
      return { status: 502, body: { error: "We couldn't send the email. Please try again in a moment." } };
    }
  }
  if (demoOtpAllowed()) {
    console.log(`\n📧 Demo OTP (${purpose}) for ${email}: ${otp}\n`);
    return { status: 200, body: { success: true, message: 'Email is not set up, so here is your demo code.', email, otp } };
  }
  return { status: 503, body: { error: 'Email is not configured on this server.' } };
}

// POST /api/auth/register
router.post('/register', requireHuman, async (req, res) => {
  let { fullName, email, password, role, phone, university, yearLevel } = req.body;
  if (!fullName || !email || !password || !role) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  if (!['tenant', 'landlord'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
  if (String(password).length < 8) return res.status(400).json({ error: 'Use a password with at least 8 characters' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) return res.status(400).json({ error: 'Enter a valid email address' });
  if (String(fullName).trim().split(/\s+/).length < 2) return res.status(400).json({ error: 'Enter your first and last name' });
  if (role === 'tenant' && !university) return res.status(400).json({ error: 'Choose your school' });
  let cleanPhone = null;
  if (phone && String(phone).trim()) {
    cleanPhone = SMS.normalizePH(phone);
    if (!cleanPhone) return res.status(400).json({ error: 'Enter a PH mobile number, like 0917 123 4567' });
  }
  email = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id, emailVerified FROM users WHERE email = ?').get(email);
  if (existing && existing.emailVerified) return res.status(409).json({ error: 'This email already has an account. Log in instead.' });
  // An unverified sign-up (e.g. the code email failed) can simply register again
  if (existing) {
    const full = db.prepare('SELECT otpExpiry FROM users WHERE id = ?').get(existing.id);
    const wait = resendWait(full);
    if (wait) return res.status(429).json({ error: `We just sent a code to this email. Wait ${wait} seconds and try again.`, wait });
    db.prepare('DELETE FROM users WHERE id = ?').run(existing.id);
  }

  const otp = newOtp();
  otpReset(email);
  const otpExpiry = new Date(Date.now() + CODE_MINUTES * 60 * 1000).toISOString();
  fullName = String(fullName).trim().replace(/\s+/g, ' ');
  const id = 'u_' + uuid().replace(/-/g, '').slice(0, 12);
  const avatar = fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  const passwordHash = bcrypt.hashSync(password, 10);
  const lifestyle = role === 'tenant'
    ? JSON.stringify({ sleepSchedule: 'Flexible', cleanliness: 'Moderate', studyHabits: 'Room Studier', noiseTolerance: 'Moderate', genderPreference: 'Any' })
    : '{}';

  db.prepare(`
    INSERT INTO users (id, fullName, email, phone, passwordHash, role, avatar, photo, university, yearLevel, lifestyle, verified, emailVerified, verificationBadge, idVerified, otp, otpExpiry, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, ?, ?)
  `).run(id, fullName, email, cleanPhone, passwordHash, role, avatar, null, university || null, yearLevel || null, lifestyle, otp, otpExpiry, new Date().toISOString().split('T')[0]);

  const out = await deliverOtp(email, otp, 'verify', 'We emailed you a 6-digit code');
  res.status(out.status).json(out.body);
});

// POST /api/auth/verify-email
router.post('/verify-email', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const otp = String(req.body.otp || '').replace(/\D/g, '');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return res.status(404).json({ error: 'We couldn\'t find that sign-up. Please sign up again.' });
  if (user.emailVerified) return res.status(400).json({ error: 'This email is already verified. Log in instead.', alreadyVerified: true });
  if (otpLocked(email)) return res.status(429).json({ error: 'Too many wrong codes. Send yourself a new one.' });
  if (!user.otp || user.otp !== String(otp)) { otpFailed(email); return res.status(400).json({ error: 'That code is wrong. Check the latest email from RoomMe.' }); }
  otpReset(email);
  if (new Date(user.otpExpiry) < new Date()) return res.status(400).json({ error: 'That code expired. Tap "Send a new code".' });

  db.prepare('UPDATE users SET emailVerified = 1, otp = NULL, otpExpiry = NULL WHERE id = ?').run(user.id);

  // Notify admin of new user
  notifyAdmins({ type: 'system', icon: '👤', iconBg: 'rgba(99,102,241,0.1)',
      title: 'New User Registered',
      message: `${user.fullName} (${user.role}) just verified their account.`, link: '/dashboard', email: false });

  const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
  const safe = sanitizeUser(user);
  safe.emailVerified = true;

  res.json({ success: true, token, user: safe });
});

// POST /api/auth/login
router.post('/login', requireHuman, (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const { password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || user.deactivated) return res.status(401).json({ error: 'Invalid email or password' });
  if (!bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (user.banned) return res.status(403).json({ error: require('../middleware/auth').SUSPENDED, banned: true });
  if (!user.emailVerified) {
    return res.status(403).json({ error: 'Verify your email to finish signing up.', requiresVerification: true, email });
  }
  const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.json({ success: true, token, user: sanitizeUser(user) });
});

// POST /api/auth/resend-otp
router.post('/resend-otp', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return res.status(404).json({ error: 'We couldn\'t find that sign-up. Please sign up again.' });
  if (user.emailVerified) return res.status(400).json({ error: 'This email is already verified. Log in instead.', alreadyVerified: true });
  const wait = resendWait(user);
  if (wait) return res.status(429).json({ error: `Wait ${wait} seconds before asking for another code.`, wait });
  const otp = newOtp();
  otpReset(email);
  const otpExpiry = new Date(Date.now() + CODE_MINUTES * 60 * 1000).toISOString();
  db.prepare('UPDATE users SET otp = ?, otpExpiry = ? WHERE id = ?').run(otp, otpExpiry, user.id);
  const out = await deliverOtp(email, otp, 'verify', 'We sent a new code');
  res.status(out.status).json(out.body);
});

// POST /api/auth/forgot-password
router.post('/forgot-password', requireHuman, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!email) return res.status(400).json({ error: 'Enter your email' });
  const user = db.prepare('SELECT id, otpExpiry FROM users WHERE email = ? AND deactivated IS NOT 1').get(email);
  // Same answer whether or not the account exists, so emails can't be probed.
  // The server log says which one happened (address partly hidden).
  const masked = email.replace(/^(.{2})[^@]*/, '$1***');
  if (!user) {
    console.log(`Password reset: no account for ${masked}, nothing sent`);
    return res.json({ success: true, message: 'If that email has an account, a reset code is on its way.' });
  }
  const wait = resendWait(user);
  if (wait) return res.status(429).json({ error: `Wait ${wait} seconds before asking for another code.`, wait });

  const otp = newOtp();
  otpReset(email);
  const otpExpiry = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  db.prepare('UPDATE users SET otp = ?, otpExpiry = ? WHERE id = ?').run(otp, otpExpiry, user.id);

  const out = await deliverOtp(email, otp, 'reset', 'If that email has an account, a reset code is on its way.');
  console.log(`Password reset: ${out.status === 200 ? 'code emailed' : 'email failed'} for ${masked}`);
  res.status(out.status).json(out.body);
});

// POST /api/auth/reset-password
router.post('/reset-password', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const otp = String(req.body.otp || '').replace(/\D/g, '');
  const { newPassword } = req.body;
  if (!email || !otp || !newPassword) return res.status(400).json({ error: 'Fill in the code and a new password' });
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return res.status(400).json({ error: 'That code is wrong or expired' });
  if (otpLocked(email)) return res.status(429).json({ error: 'Too many wrong codes. Please request a new one.' });
  if (!user.otp || user.otp !== String(otp)) { otpFailed(email); return res.status(400).json({ error: 'That code is wrong. Check the latest email from RoomMe.' }); }
  otpReset(email);
  if (new Date(user.otpExpiry) < new Date()) return res.status(400).json({ error: 'That code expired. Ask for a new one.' });

  if (String(newPassword).length < 8) return res.status(400).json({ error: 'Use a password with at least 8 characters' });
  const passwordHash = bcrypt.hashSync(newPassword, 10);
  // Getting the code proves they own the email, so this also verifies it
  db.prepare('UPDATE users SET passwordHash = ?, otp = NULL, otpExpiry = NULL, emailVerified = 1 WHERE id = ?').run(passwordHash, user.id);

  res.json({ success: true, message: 'Password changed. Log in with your new password.' });
});

function sanitizeUser(u) {
  const { passwordHash, otp, otpExpiry, ...safe } = u;
  if (safe.lifestyle) safe.lifestyle = JSON.parse(safe.lifestyle || '{}');
  safe.verified = !!safe.verified;
  safe.emailVerified = !!safe.emailVerified;
  safe.verificationBadge = !!safe.verificationBadge;
  safe.idVerified = !!safe.idVerified;
  safe.emailNotifications = safe.emailNotifications !== 0;
  return safe;
}

module.exports = router;

// Text messages through Semaphore (https://semaphore.co), the usual SMS gateway in the PH.
// Set SEMAPHORE_API_KEY to send real texts. Without it, phone codes run in demo mode
// (the code is shown on screen), the same way email codes do without an email provider.
const crypto = require('crypto');

const OTP_URL = 'https://api.semaphore.co/api/v4/otp';

function provider() { return process.env.SEMAPHORE_API_KEY ? 'semaphore' : null; }

// Accepts 09171234567, 9171234567, 639171234567, +63 917 123 4567 → "09171234567"
function normalizePH(input) {
  const digits = String(input || '').replace(/\D/g, '');
  let local = null;
  if (/^09\d{9}$/.test(digits)) local = digits;
  else if (/^639\d{9}$/.test(digits)) local = '0' + digits.slice(2);
  else if (/^9\d{9}$/.test(digits)) local = '0' + digits;
  return local;
}

function hash(code) {
  return crypto.createHmac('sha256', process.env.JWT_SECRET || 'roomme').update(String(code)).digest('hex');
}

// Sends a 6-digit code. Returns { code } in demo mode so the screen can show it, otherwise {}.
async function sendCode(phone) {
  if (!provider()) return { code: crypto.randomInt(100000, 1000000).toString(), demo: true };
  const body = new URLSearchParams({
    apikey: process.env.SEMAPHORE_API_KEY,
    number: phone,
    message: 'Your RoomMe code is {otp}. It expires in 10 minutes. Never share it with anyone.',
  });
  if (process.env.SEMAPHORE_SENDER_NAME) body.set('sendername', process.env.SEMAPHORE_SENDER_NAME);
  const res = await fetch(OTP_URL, { method: 'POST', body, signal: AbortSignal.timeout(15000) });
  const data = await res.json().catch(() => null);
  const first = Array.isArray(data) ? data[0] : null;
  if (!res.ok || !first || !first.code) throw new Error('SMS provider error');
  return { code: String(first.code) };
}

module.exports = { provider, normalizePH, hash, sendCode };

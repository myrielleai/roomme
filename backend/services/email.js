// Email service
// Priority: Resend API (RESEND_API_KEY) → SMTP via nodemailer (SMTP_*) → console log.
// Returns true if an email provider accepted the message, false if none is configured.
// Throws if a provider is configured but rejected the message.
const nodemailer = require('nodemailer');

const APP_NAME = 'RoomMe';

function provider() {
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) return 'smtp';
  return null;
}

function appUrl() {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

async function sendEmail({ to, subject, html, text }) {
  const which = provider();
  if (!which) {
    console.log(`\n📧 [email not configured] To: ${to}\n   Subject: ${subject}\n   ${text || ''}\n`);
    return false;
  }

  if (which === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || `${APP_NAME} <onboarding@resend.dev>`,
        to: [to],
        subject,
        html,
        text,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Resend rejected the email (${res.status}): ${body.slice(0, 300)}`);
    }
    return true;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: process.env.EMAIL_FROM || `"${APP_NAME}" <${process.env.SMTP_USER}>`,
    to, subject, html, text,
  });
  return true;
}

// ─── Templates ──────────────────────────────────────────────────────────────
function layout({ heading, bodyHtml, ctaText, ctaUrl, footer }) {
  return `<!doctype html><html><body style="margin:0;background:#f4f6f8;font-family:Inter,Segoe UI,Arial,sans-serif;color:#1f2937">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e5e7eb">
      <tr><td style="background:#00d4aa;padding:18px 28px;color:#ffffff;font-size:20px;font-weight:800;letter-spacing:-0.3px">${APP_NAME}</td></tr>
      <tr><td style="padding:28px">
        <h1 style="margin:0 0 14px;font-size:20px;line-height:1.3">${heading}</h1>
        <div style="font-size:15px;line-height:1.6;color:#374151">${bodyHtml}</div>
        ${ctaUrl ? `<p style="margin:26px 0 4px"><a href="${ctaUrl}" style="display:inline-block;background:#00d4aa;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">${escapeHtml(ctaText || 'Open RoomMe')}</a></p>` : ''}
      </td></tr>
      <tr><td style="padding:16px 28px;border-top:1px solid #f0f0f0;font-size:12px;color:#9ca3af">${footer || `You're receiving this because you have a ${APP_NAME} account.`}</td></tr>
    </table>
  </td></tr></table></body></html>`;
}

const OTP_COPY = {
  verify: { subject: 'Your RoomMe verification code', heading: 'Verify your email', intro: 'Welcome to RoomMe! Enter this code to finish creating your account:' },
  reset:  { subject: 'Your RoomMe password reset code', heading: 'Reset your password', intro: 'Use this code to reset your RoomMe password:' },
};

function sendOtpEmail(to, otp, purpose = 'verify') {
  const c = OTP_COPY[purpose] || OTP_COPY.verify;
  const html = layout({
    heading: c.heading,
    bodyHtml: `<p style="margin:0 0 18px">${c.intro}</p>
      <div style="font-size:34px;font-weight:800;letter-spacing:10px;background:#f0fdfa;border:1px dashed #00d4aa;border-radius:12px;padding:16px;text-align:center;color:#0f766e">${escapeHtml(otp)}</div>
      <p style="margin:18px 0 0;font-size:13px;color:#6b7280">This code expires in 15 minutes. If you didn't request it, you can ignore this email.</p>`,
    footer: 'Never share this code with anyone. RoomMe staff will never ask for it.',
  });
  return sendEmail({ to, subject: c.subject, html, text: `${c.intro} ${otp} (expires in 15 minutes)` });
}

function sendNotificationEmail(to, { title, message, link }) {
  const url = appUrl() + '/#' + (link || '/dashboard');
  const html = layout({
    heading: escapeHtml(title),
    bodyHtml: `<p style="margin:0">${escapeHtml(message)}</p>`,
    ctaText: 'View in RoomMe',
    ctaUrl: url,
    footer: 'You can turn off email notifications in your RoomMe profile settings.',
  });
  return sendEmail({ to, subject: `${title} — RoomMe`, html, text: `${title}\n\n${message}\n\n${url}` });
}

module.exports = { sendEmail, sendOtpEmail, sendNotificationEmail, provider };

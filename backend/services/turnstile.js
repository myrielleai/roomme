// Cloudflare Turnstile: a free, mostly invisible "are you human?" check.
// Guards sign-up, login and password reset against bots and password guessing.
//
// Turn on by setting both keys from the Cloudflare dashboard (Turnstile > Add widget):
//   TURNSTILE_SITE_KEY    public, shown to the browser
//   TURNSTILE_SECRET_KEY  private, only on this server
// With no secret key set (e.g. on your laptop), the check is skipped.
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const enabled = () => !!process.env.TURNSTILE_SECRET_KEY;

async function verify(token, ip) {
  if (!enabled()) return true;
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: token });
  if (ip) body.set('remoteip', ip);
  try {
    const res = await fetch(VERIFY_URL, { method: 'POST', body, signal: AbortSignal.timeout(8000) });
    const data = await res.json();
    return !!data.success;
  } catch (e) {
    // Cloudflare unreachable: let people in rather than lock everyone out
    console.error('Turnstile check failed to run:', e.message);
    return true;
  }
}

// Route guard: reads the token the page sends as `turnstileToken`
function requireHuman(req, res, next) {
  if (!enabled()) return next();
  verify(req.body && req.body.turnstileToken, req.ip).then(ok => {
    if (ok) return next();
    res.status(400).json({ error: "We couldn't confirm you're not a robot. Wait for the check to finish, then try again.", turnstile: true });
  });
}

module.exports = { enabled, verify, requireHuman };

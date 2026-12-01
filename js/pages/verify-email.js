// Email code step of sign-up (also used when an unverified account tries to log in)
const VerifyEmailPage = {
  _email: null,
  _timer: null,

  // Called after sign-up or login: remember who we're verifying, then show the page
  start(email, demoCode, waitSeconds = 60) {
    this._email = email;
    sessionStorage.setItem('pendingEmail', email);
    if (demoCode) sessionStorage.setItem('devOtp', demoCode); else sessionStorage.removeItem('devOtp');
    sessionStorage.setItem('otpResendAt', String(Date.now() + waitSeconds * 1000));
    Router.navigate('/verify-email');
  },

  mask(email) {
    const [name, domain] = String(email).split('@');
    if (!domain) return escapeHtml(email);
    const shown = name.length <= 2 ? name[0] : name.slice(0, 2);
    return escapeHtml(`${shown}${'•'.repeat(Math.max(2, Math.min(6, name.length - shown.length)))}@${domain}`);
  },

  render() {
    if (!this._email) this._email = sessionStorage.getItem('pendingEmail');
    if (!this._email) {
      return `<div class="su-page"><div class="su-card su-narrow">
        <div class="su-head"><h1>Nothing to verify</h1><p>Sign up first, and we'll email you a code.</p></div>
        <button class="btn btn-primary w-full" onclick="Router.navigate('/register')">Sign up</button>
        <p class="su-foot">Already verified? <a href="#/login">Log in</a></p></div></div>`;
    }
    const demo = sessionStorage.getItem('devOtp');
    return `
      <div class="su-page">
        <div class="su-card su-narrow">
          <div class="su-steps" aria-hidden="true"><span class="is-done">1. Your details</span><span class="is-on">2. Email code</span></div>
          <div class="su-head">
            <h1>Check your email</h1>
            <p>We sent a 6-digit code to <strong>${escapeHtml(this._email)}</strong>. It expires in 15 minutes.</p>
          </div>

          ${demo ? `<div class="su-demo">Demo mode (email isn't set up on this server). Your code is <strong>${escapeHtml(demo)}</strong></div>` : ''}

          <form class="su-form" onsubmit="VerifyEmailPage.verifyOtp(event)">
            <label class="form-label" for="otp-input">6-digit code</label>
            <input class="form-input su-code" id="otp-input" inputmode="numeric" autocomplete="one-time-code" maxlength="7"
              placeholder="••••••" required oninput="VerifyEmailPage.onType(this)" />
            <p class="su-error" id="otp-error" role="alert" hidden></p>
            <button type="submit" class="btn btn-primary btn-lg w-full" id="verify-btn">Verify and continue</button>
          </form>

          <div class="su-resend">
            <span>Didn't get it? Check Spam or Promotions.</span>
            <button type="button" class="btn btn-ghost btn-sm" id="otp-resend" onclick="VerifyEmailPage.resendOtp()">Send a new code</button>
          </div>
          <p class="su-foot">Wrong email? <a href="#/register" onclick="sessionStorage.removeItem('pendingEmail')">Change it</a></p>
        </div>
      </div>`;
  },

  afterRender() {
    const input = document.getElementById('otp-input');
    if (input) input.focus();
    this.tick();
  },

  // Countdown on the resend button so people don't spam it
  tick() {
    clearInterval(this._timer);
    const btn = document.getElementById('otp-resend');
    if (!btn) return;
    const update = () => {
      const b = document.getElementById('otp-resend');
      if (!b) return clearInterval(this._timer);
      const left = Math.ceil((Number(sessionStorage.getItem('otpResendAt') || 0) - Date.now()) / 1000);
      b.disabled = left > 0;
      b.textContent = left > 0 ? `Send a new code in ${left}s` : 'Send a new code';
      if (left <= 0) clearInterval(this._timer);
    };
    update();
    this._timer = setInterval(update, 1000);
  },

  onType(input) {
    const digits = input.value.replace(/\D/g, '').slice(0, 6);
    input.value = digits;
    document.getElementById('otp-error').hidden = true;
    input.classList.remove('is-invalid');
    if (digits.length === 6) document.getElementById('verify-btn').click();
  },

  async verifyOtp(e) {
    e.preventDefault();
    const btn = document.getElementById('verify-btn');
    const input = document.getElementById('otp-input');
    const otp = input.value.replace(/\D/g, '');
    const err = document.getElementById('otp-error');
    if (otp.length !== 6) { err.textContent = 'Enter all 6 digits.'; err.hidden = false; return; }
    if (btn.disabled) return;
    btn.disabled = true; btn.textContent = 'Checking…';

    const result = await Auth.completeVerification(this._email, otp);
    if (result.success) {
      ['pendingEmail', 'devOtp', 'otpResendAt', 'signupDraft'].forEach(k => sessionStorage.removeItem(k));
      this._email = null;
      Toast.success('You\'re in', `Welcome to RoomMe, ${result.user.fullName.split(' ')[0]}!`);
      Router.afterLogin(result.user.role === 'landlord' ? '/profile' : '/dashboard');
    } else {
      err.innerHTML = escapeHtml(result.message) + (/already verified/i.test(result.message) ? ' <a href="#/login">Log in</a>' : '');
      err.hidden = false;
      input.classList.add('is-invalid');
      input.value = '';
      input.focus();
      btn.disabled = false; btn.textContent = 'Verify and continue';
    }
  },

  async resendOtp() {
    if (!this._email) return;
    const btn = document.getElementById('otp-resend');
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
    try {
      const data = await API.post('/auth/resend-otp', { email: this._email });
      if (data.otp) sessionStorage.setItem('devOtp', data.otp);
      sessionStorage.setItem('otpResendAt', String(Date.now() + 60000));
      Toast.success('New code sent', `Check ${this._email}. Only the newest code works.`);
      if (data.otp) Router.refresh(); else this.tick();
    } catch (e) {
      if (e.data && e.data.wait) sessionStorage.setItem('otpResendAt', String(Date.now() + e.data.wait * 1000));
      Toast.error("Couldn't send a code", e.message);
      this.tick();
    }
  },
};

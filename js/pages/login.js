// Login Page
const LoginPage = {
  render() {
    return `
      <div class="su-page">
        <div class="su-card su-narrow">
          <div class="su-head">
            <h1>Welcome back</h1>
            <p>Log in to your RoomMe account.</p>
          </div>
          <form class="su-form" onsubmit="LoginPage.handleSubmit(event)">
            <div class="form-group">
              <label class="form-label" for="login-email">Email</label>
              <input type="email" class="form-input" id="login-email" autocomplete="email" placeholder="you@school.edu.ph" required />
            </div>
            <div class="form-group">
              <div style="display:flex;justify-content:space-between;align-items:baseline">
                <label class="form-label" for="login-password">Password</label>
                <button type="button" class="btn btn-ghost btn-sm" style="padding:0" onclick="LoginPage.forgotPassword()">Forgot password?</button>
              </div>
              <input type="password" class="form-input" id="login-password" autocomplete="current-password" required />
            </div>
            <div id="login-human" class="human-check"></div>
            <p class="su-error" id="login-error" role="alert" hidden></p>
            <button type="submit" class="btn btn-primary btn-lg w-full" id="login-btn">Log in</button>
            <div id="demo-logins" hidden>
              <div class="auth-divider">or try a demo account</div>
              <div style="display:flex;gap:10px">
                <button type="button" class="btn btn-secondary w-full" onclick="LoginPage.quickLogin('tenant')">Student demo</button>
                <button type="button" class="btn btn-secondary w-full" onclick="LoginPage.quickLogin('landlord')">Landlord demo</button>
              </div>
            </div>
          </form>
          <p class="su-foot">New to RoomMe? <a href="#/register">Create an account</a></p>
        </div>
      </div>
    `;
  },

  async handleSubmit(e) {
    e.preventDefault();
    const btn = document.getElementById('login-btn');
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    btn.disabled = true;
    btn.textContent = 'Logging in…';

    if (!Human.ready('login-human')) {
      this.loginError("Hold on a second, we're checking you're not a robot.");
      btn.disabled = false; btn.textContent = 'Log in';
      return;
    }
    const result = await Auth.login(email, password, Human.token('login-human'));
    Human.reset('login-human');
    if (result.success) {
      Toast.success('Welcome Back!', `Signed in as ${result.user.fullName}`);
      Router.afterLogin('/dashboard');
    } else if (result.requiresVerification) {
      // Signed up but never entered the email code: send a fresh one and finish here
      let demo = null, wait = 60;
      try { const r = await API.post('/auth/resend-otp', { email: result.email }); demo = r.otp; }
      catch (e) { wait = (e.data && e.data.wait) || 0; }
      Toast.info('One more step', 'Enter the code we emailed you to finish signing up.');
      VerifyEmailPage.start(result.email, demo || sessionStorage.getItem('devOtp'), wait);
    } else {
      Toast.error("Couldn't log in", result.message);
      btn.disabled = false;
      btn.textContent = 'Log in';
    }
  },

  // Forgot password: email a code, then set a new password with it
  forgotPassword() {
    const typed = (document.getElementById('login-email') || {}).value || '';
    Modal.show('Reset your password', `
      <form onsubmit="LoginPage.sendReset(event)" class="su-form" style="gap:14px">
        <p style="color:var(--ink-2)">Enter your account email. We'll send a 6-digit code to reset your password.</p>
        <div class="form-group"><label class="form-label" for="fp-email">Email</label>
          <input class="form-input" id="fp-email" type="email" autocomplete="email" required value="${escapeHtml(typed)}" /></div>
        <div id="fp-human" class="human-check"></div>
        <p class="su-error" id="fp-error" role="alert" hidden></p>
        <button class="btn btn-primary w-full" id="fp-send" type="submit">Send code</button>
      </form>`);
    Human.mount('fp-human');
  },

  async sendReset(e) {
    e.preventDefault();
    const email = document.getElementById('fp-email').value.trim().toLowerCase();
    const btn = document.getElementById('fp-send');
    if (!Human.ready('fp-human')) {
      const box = document.getElementById('fp-error');
      box.textContent = "Hold on a second, we're checking you're not a robot."; box.hidden = false;
      return;
    }
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const r = await API.post('/auth/forgot-password', { email, turnstileToken: Human.token('fp-human') });
      Human.reset('fp-human');
      this.resetStep(email, r.otp);
    } catch (err) {
      const box = document.getElementById('fp-error');
      Human.reset('fp-human');
      box.textContent = err.message; box.hidden = false;
      btn.disabled = false; btn.textContent = 'Send code';
    }
  },

  resetStep(email, demo) {
    Modal.show('Reset your password', `
      <form onsubmit="LoginPage.doReset(event, '${escapeHtml(email)}')" class="su-form" style="gap:14px">
        <p style="color:var(--ink-2)">If <strong>${escapeHtml(email)}</strong> has a RoomMe account, a code is on its way. Check Spam too.</p>
        ${demo ? `<div class="su-demo">Demo mode (email isn't set up). Your code is <strong>${escapeHtml(demo)}</strong></div>` : ''}
        <div class="form-group"><label class="form-label" for="fp-code">6-digit code</label>
          <input class="form-input su-code" id="fp-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required /></div>
        <div class="form-group"><label class="form-label" for="fp-pass">New password</label>
          <input class="form-input" id="fp-pass" type="password" autocomplete="new-password" minlength="8" placeholder="At least 8 characters" required /></div>
        <p class="su-error" id="fp-error" role="alert" hidden></p>
        <button class="btn btn-primary w-full" id="fp-save" type="submit">Change password</button>
      </form>`);
  },

  async doReset(e, email) {
    e.preventDefault();
    const btn = document.getElementById('fp-save');
    const box = document.getElementById('fp-error');
    const newPassword = document.getElementById('fp-pass').value;
    if (newPassword.length < 8) { box.textContent = 'Use at least 8 characters.'; box.hidden = false; return; }
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await API.post('/auth/reset-password', { email, otp: document.getElementById('fp-code').value, newPassword });
      Modal.close();
      Toast.success('Password changed', 'Log in with your new password.');
      const f = document.getElementById('login-email'); if (f) f.value = email;
      const p = document.getElementById('login-password'); if (p) { p.value = ''; p.focus(); }
    } catch (err) {
      box.textContent = err.message; box.hidden = false;
      btn.disabled = false; btn.textContent = 'Change password';
    }
  },

  loginError(msg) {
    const box = document.getElementById('login-error');
    if (box) { box.textContent = msg; box.hidden = !msg; }
  },

  // Show the demo buttons only if this server allows them (DEMO_LOGINS env)
  afterRender() {
    Human.mount('login-human');
    API.get('/config').then(cfg => {
      const box = document.getElementById('demo-logins');
      if (box && cfg && cfg.demoLogins) box.hidden = false;
    }).catch(() => {});
  },

  async quickLogin(role) {
    const demoUsers = {
      tenant:   { email: 'maria.santos@university.edu', password: 'password123' },
      landlord: { email: 'angela.cruz@email.com',       password: 'password123' },
    };
    const creds = demoUsers[role];
    if (!creds) return;
    if (!Human.ready('login-human')) { this.loginError("Hold on a second, we're checking you're not a robot."); return; }
    const result = await Auth.login(creds.email, creds.password, Human.token('login-human'));
    Human.reset('login-human');
    if (result.success) {
      Toast.success('Welcome!', `Signed in as ${result.user.fullName} (${role})`);
      Router.afterLogin('/dashboard');
    } else {
      Toast.error("Couldn't sign in", result.message);
    }
  }
};

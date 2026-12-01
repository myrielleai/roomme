// Sign up: one short form, then a 6-digit code by email (see verify-email.js)
const RegisterPage = {
  selectedRole: 'tenant',

  // Keeps what they typed if they go back to fix their email (never the password)
  saved() {
    try { return JSON.parse(sessionStorage.getItem('signupDraft') || '{}'); } catch (e) { return {}; }
  },

  render() {
    const d = this.saved();
    if (d.role) this.selectedRole = d.role;
    const student = this.selectedRole === 'tenant';
    return `
      <div class="su-page">
        <div class="su-card">
          <div class="su-head">
            <h1>Create your account</h1>
            <p>Free for students and landlords. We'll email you a 6-digit code to confirm it's you.</p>
          </div>

          <div class="su-roles" role="radiogroup" aria-label="I am a">
            ${this.roleBtn('tenant', 'Student', "I'm looking for a room")}
            ${this.roleBtn('landlord', 'Landlord', 'I rent out rooms')}
          </div>

          <form class="su-form" id="su-form" onsubmit="RegisterPage.handleSubmit(event)" oninput="event.target.classList.remove('is-invalid')" onchange="event.target.classList.remove('is-invalid')" novalidate>
            <div class="su-row">
              <div class="form-group">
                <label class="form-label" for="reg-name">Full name</label>
                <input class="form-input" id="reg-name" autocomplete="name" placeholder="Juan Dela Cruz" required value="${escapeHtml(d.fullName || '')}" />
              </div>
              <div class="form-group">
                <label class="form-label" for="reg-phone">Mobile number <span class="su-opt">optional</span></label>
                <input class="form-input" id="reg-phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="0917 123 4567" value="${escapeHtml(d.phone || '')}" />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" for="reg-email">Email</label>
              <input class="form-input" id="reg-email" type="email" autocomplete="email" placeholder="${student ? 'you@school.edu.ph' : 'you@email.com'}" required value="${escapeHtml(d.email || '')}" />
              <small class="su-help">Use an email you can open now. The code goes here.</small>
            </div>

            <div id="su-role-fields">${this.roleFields(d)}</div>

            <div class="su-row">
              <div class="form-group">
                <label class="form-label" for="reg-password">Password</label>
                <div class="su-pw">
                  <input class="form-input" id="reg-password" type="password" autocomplete="new-password" placeholder="At least 8 characters" required minlength="8" oninput="RegisterPage.checkPw()" />
                  <button type="button" class="su-eye" onclick="RegisterPage.togglePw()" aria-label="Show password">Show</button>
                </div>
              </div>
              <div class="form-group">
                <label class="form-label" for="reg-confirm">Type it again</label>
                <input class="form-input" id="reg-confirm" type="password" autocomplete="new-password" required oninput="RegisterPage.checkPw()" />
              </div>
            </div>
            <ul class="su-checks" id="su-checks" aria-live="polite">
              <li data-k="len">8 characters or more</li>
              <li data-k="mix">Has a number or symbol</li>
              <li data-k="same">Both passwords match</li>
            </ul>

            <label class="su-agree">
              <input type="checkbox" id="reg-agree" required />
              <span>I agree to RoomMe's Terms of Service and Privacy Policy, and I'm at least 18 or have my parent's permission.</span>
            </label>

            <div id="su-human" class="human-check"></div>
            <p class="su-error" id="su-error" role="alert" hidden></p>
            <button type="submit" class="btn btn-primary btn-lg w-full" id="su-submit">Create account</button>
          </form>

          <p class="su-foot">Already have an account? <a href="#/login">Log in</a></p>
        </div>
      </div>`;
  },

  roleBtn(role, title, sub) {
    const on = this.selectedRole === role;
    return `<button type="button" role="radio" aria-checked="${on}" class="su-role ${on ? 'is-on' : ''}" onclick="RegisterPage.selectRole('${role}')">
      <strong>${title}</strong><span>${sub}</span></button>`;
  },

  roleFields(d = {}) {
    if (this.selectedRole === 'landlord') {
      return `<div class="su-note">
        <strong>After you sign up:</strong> upload a valid ID and proof you can rent out the place from your profile.
        RoomMe checks them, and students see a verified badge on your listings.
      </div>`;
    }
    // Pre-pick the school they chose on the home page
    const picked = d.university || (() => { const s = Geo.getSchool && Geo.getSchool(); return s ? s.name : ''; })();
    const years = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', 'Graduate'];
    return `<div class="su-row">
      <div class="form-group">
        <label class="form-label" for="reg-university">School</label>
        <select class="form-select" id="reg-university" required>${ProfilePage.schoolOptions(picked)}</select>
        <small class="su-help">Locked once your student ID is verified.</small>
      </div>
      <div class="form-group">
        <label class="form-label" for="reg-year">Year level</label>
        <select class="form-select" id="reg-year">
          <option value="">Select year</option>
          ${years.map(y => `<option ${y === d.yearLevel ? 'selected' : ''}>${y}</option>`).join('')}
        </select>
      </div>
    </div>`;
  },

  afterRender() {
    Human.mount('su-human');
    // School list may still be loading on a first visit
    if (!Geo.universities.length) {
      Geo.load().then(() => {
        const box = document.getElementById('su-role-fields');
        if (box && this.selectedRole === 'tenant') box.innerHTML = this.roleFields(this.saved());
      });
    }
  },

  selectRole(role) {
    this.selectedRole = role;
    document.querySelectorAll('.su-role').forEach(b => {
      const on = b.getAttribute('onclick').includes(`'${role}'`);
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', on);
    });
    document.getElementById('su-role-fields').innerHTML = this.roleFields(this.saved());
    const email = document.getElementById('reg-email');
    if (email) email.placeholder = role === 'tenant' ? 'you@school.edu.ph' : 'you@email.com';
  },

  togglePw() {
    const show = document.getElementById('reg-password').type === 'password';
    ['reg-password', 'reg-confirm'].forEach(id => { document.getElementById(id).type = show ? 'text' : 'password'; });
    const b = document.querySelector('.su-eye');
    b.textContent = show ? 'Hide' : 'Show';
    b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  },

  pwState() {
    const pw = document.getElementById('reg-password').value;
    const confirm = document.getElementById('reg-confirm').value;
    return { len: pw.length >= 8, mix: /[\d\W_]/.test(pw), same: !!pw && pw === confirm };
  },

  checkPw() {
    const st = this.pwState();
    document.querySelectorAll('#su-checks li').forEach(li => li.classList.toggle('is-ok', !!st[li.dataset.k]));
  },

  showError(msg, fieldId) {
    const el = document.getElementById('su-error');
    el.textContent = msg;
    el.hidden = false;
    document.querySelectorAll('.su-form .is-invalid').forEach(x => x.classList.remove('is-invalid'));
    if (fieldId) {
      const f = document.getElementById(fieldId);
      if (f) { f.classList.add('is-invalid'); f.focus(); }
    }
  },

  async handleSubmit(e) {
    e.preventDefault();
    const v = id => (document.getElementById(id) ? document.getElementById(id).value.trim() : '');
    const data = {
      fullName: v('reg-name'),
      email: v('reg-email').toLowerCase(),
      phone: v('reg-phone'),
      password: document.getElementById('reg-password').value,
      role: this.selectedRole,
      university: v('reg-university'),
      yearLevel: v('reg-year'),
    };
    const pw = this.pwState();

    if (data.fullName.split(/\s+/).length < 2) return this.showError('Enter your first and last name.', 'reg-name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return this.showError('Enter a valid email address.', 'reg-email');
    if (data.role === 'tenant' && !data.university) return this.showError('Choose your school.', 'reg-university');
    if (!pw.len) return this.showError('Use a password with at least 8 characters.', 'reg-password');
    if (!pw.same) return this.showError("The two passwords don't match.", 'reg-confirm');
    if (!document.getElementById('reg-agree').checked) return this.showError('Please agree to the terms to continue.', 'reg-agree');
    if (!Human.ready('su-human')) return this.showError("Hold on a second, we're checking you're not a robot.");
    data.turnstileToken = Human.token('su-human');

    const btn = document.getElementById('su-submit');
    btn.disabled = true; btn.textContent = 'Creating your account…';
    document.getElementById('su-error').hidden = true;

    const { password, turnstileToken, ...draft } = data;
    sessionStorage.setItem('signupDraft', JSON.stringify(draft));

    const result = await Auth.register(data);
    Human.reset('su-human');
    if (result.success) {
      VerifyEmailPage.start(result.email, result.otp);
    } else {
      const m = result.message || '';
      this.showError(m, /email/i.test(m) ? 'reg-email' : /mobile|phone/i.test(m) ? 'reg-phone' : /name/i.test(m) ? 'reg-name' : null);
      if (/already has an account/i.test(m)) {
        document.getElementById('su-error').innerHTML = `${escapeHtml(m)} <a href="#/login">Log in</a>`;
      }
      btn.disabled = false; btn.textContent = 'Create account';
    }
  },
};

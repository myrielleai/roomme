// Profile Page
const ProfilePage = {
  YEARS: ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', 'Graduate'],
  docs: null, // what this person already sent for verification

  // The school record (with colors and logo) that matches the saved school name
  schoolOf(user) {
    if (!user.university) return null;
    const name = user.university.toLowerCase();
    return Geo.universities.find(u => u.name.toLowerCase() === name) || null;
  },

  status(user) {
    if (user.verified) return { key: 'verified', label: 'Verified' };
    if (this.docs && this.docs.length) return { key: 'review', label: 'Under review' };
    return { key: 'none', label: 'Not verified' };
  },

  render() {
    const user = Auth.getCurrentUser();
    if (!user) { setTimeout(() => Router.requireLogin(), 0); return ''; }
    const isStudent = user.role === 'tenant';
    const school = this.schoolOf(user);
    const st = this.status(user);
    const roleLabel = isStudent ? 'Student' : user.role === 'landlord' ? 'Landlord' : 'Admin';
    const since = user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : '';
    const logo = school && SchoolTheme.logos[school.id];

    return `
      <div class="profile-page pf">
        <section class="pf-head">
          <button class="pf-avatar" type="button" onclick="document.getElementById('pf-photo-input').click()" aria-label="Change profile photo"
            style="${user.photo ? `background-image:url('${escapeHtml(API.fileUrl(user.photo))}')` : ''}">
            <span class="pf-initials">${user.photo ? '' : escapeHtml(user.avatar || '')}</span>
            <span class="pf-cam" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span>
          </button>
          <input type="file" id="pf-photo-input" accept="image/jpeg,image/png,image/webp" hidden onchange="ProfilePage.uploadPhoto(this)" />
          <div class="pf-id">
            <h1 class="pf-name">${escapeHtml(user.fullName)}</h1>
            <div class="pf-meta">
              <span class="pf-status is-${st.key}" id="pf-status">${st.key === 'verified' ? Geo.vdot : ''}${st.label}</span>
              <span>${roleLabel}</span>
              ${isStudent && user.university ? `<span class="pf-school">${logo ? `<img src="${logo}" alt="" />` : ''}${escapeHtml(school ? school.short : user.university)}</span>` : ''}
              ${isStudent && user.yearLevel ? `<span>${escapeHtml(user.yearLevel)}</span>` : ''}
              ${since ? `<span class="pf-since">Joined ${since}</span>` : ''}
            </div>
          </div>
        </section>

        <section class="pf-card">
          <div class="pf-card-head"><h2>Your details</h2><p>Landlords see your name${isStudent ? ', school and year' : ''} when you message or apply.</p></div>
          <form class="pf-form" onsubmit="ProfilePage.save(event)" novalidate>
            <div class="pf-grid">
              <div class="form-group">
                <label class="form-label" for="prof-name">Full name</label>
                <input type="text" class="form-input" id="prof-name" value="${escapeHtml(user.fullName)}" required maxlength="80" autocomplete="name" />
              </div>
              <div class="form-group">
                <label class="form-label" for="prof-phone">Mobile number</label>
                <input type="tel" class="form-input" id="prof-phone" value="${escapeHtml(Lease.phone(user.phone || ''))}" placeholder="0917 123 4567" autocomplete="tel" />
                <div class="pf-phone-state" id="pf-phone-state">${this.phoneState(user)}</div>
              </div>
              <div class="form-group pf-span">
                <label class="form-label" for="prof-email">Email</label>
                <div class="pf-locked" id="prof-email">${escapeHtml(user.email)} ${this.lockIcon}</div>
                <small class="pf-help">This is how you sign in, so it can't be changed here.</small>
              </div>
              ${isStudent ? `
              <div class="form-group">
                <label class="form-label" for="prof-uni">School</label>
                ${user.verified ? `
                  <div class="pf-locked" id="prof-uni">${escapeHtml(user.university || 'Not set')} ${this.lockIcon}</div>
                  <small class="pf-help">Locked because your account is verified. If you transferred, contact RoomMe support.</small>`
                : `
                  <select class="form-select" id="prof-uni">${this.schoolOptions(user.university)}</select>
                  <small class="pf-help">Choose carefully: your school is locked once your account is verified.</small>`}
              </div>
              <div class="form-group">
                <label class="form-label" for="prof-year">Year level</label>
                <select class="form-select" id="prof-year">
                  <option value="">Select year</option>
                  ${this.YEARS.map(y => `<option ${y === user.yearLevel ? 'selected' : ''}>${y}</option>`).join('')}
                </select>
              </div>` : ''}
              ${user.role === 'landlord' ? `
              <div class="form-group pf-span">
                <label class="form-label" for="prof-payout">How tenants pay you</label>
                <textarea class="form-textarea" id="prof-payout" rows="3" maxlength="300" placeholder="e.g. GCash 0917 000 0000 (Angela C.) or BPI savings 0000-0000-00">${escapeHtml(user.payoutInfo || '')}</textarea>
                <small class="pf-help">Your tenants see this when they pay rent. RoomMe never holds the money.</small>
              </div>` : ''}
            </div>
            <div class="pf-actions"><button type="submit" class="btn btn-primary">Save changes</button></div>
          </form>
        </section>

        ${user.role !== 'admin' ? `
        <section class="pf-card" id="pf-verify">${this.verifyHtml(user)}</section>` : ''}

        <section class="pf-card">
          <div class="pf-card-head"><h2>Notifications</h2></div>
          <div class="pf-row">
            <div>
              <div class="pf-row-title">Email notifications</div>
              <div class="pf-help">Applications, payments, repairs, and messages that arrive while you're offline. In-app notifications always stay on.</div>
            </div>
            <label class="rm-switch"><input type="checkbox" aria-label="Email notifications" ${user.emailNotifications !== false ? 'checked' : ''} onchange="ProfilePage.setEmailNotifications(this)"><span></span></label>
          </div>
        </section>

        <section class="pf-card">
          <div class="pf-card-head"><h2>Password</h2></div>
          <form class="pf-form" onsubmit="ProfilePage.changePassword(event)">
            <input type="text" autocomplete="username" value="${escapeHtml(user.email)}" hidden />
            <div class="pf-grid">
              <div class="form-group">
                <label class="form-label" for="pwd-current">Current password</label>
                <input type="password" class="form-input" id="pwd-current" required autocomplete="current-password" />
              </div>
              <div class="form-group">
                <label class="form-label" for="pwd-new">New password</label>
                <input type="password" class="form-input" id="pwd-new" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters" />
              </div>
            </div>
            <div class="pf-actions"><button type="submit" class="btn btn-secondary">Change password</button></div>
          </form>
        </section>

        ${user.role !== 'admin' ? `
        <section class="pf-card pf-danger">
          <div class="pf-card-head"><h2>Delete account</h2>
            <p>Your name, contact details, photos and documents are erased, and you're signed out. Payments and messages stay in the other person's records as "Deleted user". ${user.role === 'landlord' ? 'Your listings are taken down. ' : ''}You need to have moved out of any room first${user.role === 'landlord' ? ', and have no current tenants' : ''}.</p>
          </div>
          <button class="btn btn-ghost pf-delete" onclick="ProfilePage.deleteAccount()">Delete my account</button>
        </section>` : ''}
      </div>`;
  },

  phoneState(user) {
    if (!window.ROOMME_PHONE_CHECK) return user.phoneVerified ? `<span class="pf-phone-ok">${Geo.vdot}Verified number</span>` : '';
    if (!user.phone) return '<small class="pf-help">Add your number so you can verify it.</small>';
    if (user.phoneVerified) return `<span class="pf-phone-ok">${Geo.vdot}Verified number</span>`;
    return `<span class="pf-phone-no">Not verified</span>
      <button type="button" class="btn btn-ghost btn-sm" onclick="ProfilePage.verifyPhone()">Verify by text</button>`;
  },

  // Text a code to the saved number, then check it
  async verifyPhone() {
    const user = Auth.getCurrentUser();
    const typed = document.getElementById('prof-phone').value.replace(/\D/g, '');
    const saved = String(user.phone || '').replace(/\D/g, '').replace(/^63/, '0');
    if (typed && typed.replace(/^63/, '0') !== saved) { Toast.warning('Save your number first', 'Then verify it.'); return; }
    let res;
    try { res = await API.post('/users/me/phone/send-code', {}); }
    catch (e) { Toast.error("Couldn't send the code", e.message); return; }
    Modal.show('Verify your number', `
      <form onsubmit="event.preventDefault(); ProfilePage.checkPhoneCode()" style="display:flex;flex-direction:column;gap:14px">
        <p style="color:var(--ink-2)">We texted a 6-digit code to <strong>${escapeHtml(res.sentTo)}</strong>. It expires in 10 minutes.</p>
        ${res.demoCode ? `<p class="pf-demo-code">Demo mode (texts aren't set up yet). Your code is <strong>${res.demoCode}</strong></p>` : ''}
        <div class="form-group"><label class="form-label" for="phone-code">Code</label>
          <input class="form-input pf-code" id="phone-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required /></div>
        <button class="btn btn-primary" type="submit" id="phone-code-btn">Verify</button>
        <button class="btn btn-ghost btn-sm" type="button" onclick="Modal.close(); ProfilePage.verifyPhone()">Send a new code</button>
      </form>`);
    setTimeout(() => { const el = document.getElementById('phone-code'); if (el) el.focus(); }, 30);
  },

  async checkPhoneCode() {
    const btn = document.getElementById('phone-code-btn');
    btn.disabled = true; btn.textContent = 'Checking…';
    try {
      await API.post('/users/me/phone/verify', { code: document.getElementById('phone-code').value });
      const user = Auth.getCurrentUser();
      user.phoneVerified = true;
      localStorage.setItem('roomme_user_data', JSON.stringify(user));
      Modal.close();
      document.getElementById('pf-phone-state').innerHTML = this.phoneState(user);
      Toast.success('Number verified', 'Others see a verified badge on your profile.');
    } catch (e) {
      Toast.error('Not verified', e.message);
      btn.disabled = false; btn.textContent = 'Verify';
    }
  },

  lockIcon: '<svg class="pf-lock" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-label="Locked"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',

  // Schools RoomMe knows, plus whatever the person saved before (older sign-ups typed it in)
  schoolOptions(current) {
    const names = Geo.universities.map(u => u.name).sort((a, b) => a.localeCompare(b));
    if (current && !names.includes(current)) names.unshift(current);
    return `<option value="">Select your school</option>
      ${names.map(n => `<option ${n === current ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
      <option value="Other" ${current === 'Other' ? 'selected' : ''}>Other</option>`;
  },

  // ─── Verification ───────────────────────────────────────────────────────
  verifyHtml(user) {
    const isStudent = user.role === 'tenant';
    const st = this.status(user);
    if (st.key === 'verified') return `
      <div class="pf-card-head"><h2>Verification</h2></div>
      <div class="pf-verified">
        <span class="pf-verified-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M6 12.5l4 4L18 8.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
        <div><div class="pf-row-title">Your account is verified</div>
        <div class="pf-help">${isStudent ? 'Landlords see the check next to your name.' : 'Students see the check next to your name and listings.'}</div></div>
      </div>`;
    if (st.key === 'review') {
      const when = new Date(this.docs[0].uploadedAt).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
      return `
      <div class="pf-card-head"><h2>Verification</h2></div>
      <div class="pf-review">
        <div class="pf-row-title">We're checking your documents</div>
        <div class="pf-help">Sent ${when}: ${this.docs.map(d => escapeHtml(d.type)).join(', ')}. This usually takes a day. We'll notify you when it's done.</div>
        <button class="btn btn-ghost btn-sm" onclick="ProfilePage.resubmit()">Send different documents</button>
      </div>`;
    }
    return `
      <div class="pf-card-head"><h2>Get verified</h2>
        <p>${isStudent ? 'Verified students get answered faster, and landlords trust them more.' : 'Students only rent from landlords they trust. Verified landlords get a check on every listing.'}
        Only the RoomMe team sees these files.</p></div>
      <div class="pf-docs">
        ${this.docTile('govid', 'Government ID', "Driver's license, passport, UMID, national ID or similar")}
        ${this.docTile('proof', isStudent ? 'Student ID or COR' : 'Proof you can rent it out', isStudent ? 'Your school ID or certificate of registration for this term' : 'Land title, tax declaration, or the owner\'s authorization')}
      </div>
      <div class="pf-actions"><button class="btn btn-primary" id="pf-docs-send" onclick="ProfilePage.submitDocs()" disabled>Send for review</button></div>`;
  },

  docTile(key, title, hint) {
    return `
      <label class="pf-doc" for="${key}-input" id="${key}-tile">
        <input type="file" id="${key}-input" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onchange="ProfilePage.pickDoc('${key}', this)" />
        <span class="pf-doc-title">${title}</span>
        <span class="pf-help">${hint}</span>
        <span class="pf-doc-file" id="${key}-file">Choose a photo or PDF</span>
      </label>`;
  },

  pickDoc(key, input) {
    const f = input.files && input.files[0];
    const tile = document.getElementById(key + '-tile');
    const label = document.getElementById(key + '-file');
    if (f && f.size > 5 * 1024 * 1024) {
      Toast.error('File too big', 'Use a file under 5 MB.');
      input.value = '';
    }
    const ok = input.files && input.files[0];
    tile.classList.toggle('is-picked', !!ok);
    label.textContent = ok ? '✓ ' + ok.name : 'Choose a photo or PDF';
    const send = document.getElementById('pf-docs-send');
    if (send) send.disabled = !['govid', 'proof'].some(k => { const i = document.getElementById(k + '-input'); return i && i.files && i.files.length; });
  },

  resubmit() {
    this.docs = [];
    document.getElementById('pf-verify').innerHTML = this.verifyHtml(Auth.getCurrentUser());
  },

  async submitDocs() {
    const btn = document.getElementById('pf-docs-send');
    const files = [['govid', 'Government ID'], ['proof', Auth.getCurrentUser().role === 'tenant' ? 'Student ID / COR' : 'Proof of ownership']]
      .map(([k, type]) => ({ type, file: (document.getElementById(k + '-input').files || [])[0] }))
      .filter(x => x.file);
    if (!files.length) return;
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      for (const { type, file } of files) {
        const fd = new FormData();
        fd.append('document', file);
        fd.append('type', type);
        await API.upload('/users/me/documents', fd);
      }
      Toast.success('Sent for review', "We'll notify you when your account is verified.");
      await this.loadDocs();
    } catch (e) {
      Toast.error("Couldn't send", e.message);
      btn.disabled = false; btn.textContent = 'Send for review';
    }
  },

  async loadDocs() {
    try { this.docs = await API.get('/users/me/documents'); } catch (e) { this.docs = []; }
    const user = Auth.getCurrentUser();
    const box = document.getElementById('pf-verify');
    if (box) box.innerHTML = this.verifyHtml(user);
    const pill = document.getElementById('pf-status');
    if (pill) {
      const st = this.status(user);
      pill.className = 'pf-status is-' + st.key;
      pill.innerHTML = (st.key === 'verified' ? Geo.vdot : '') + escapeHtml(st.label);
    }
  },

  afterRender() {
    const user = Auth.getCurrentUser();
    if (user && user.role !== 'admin' && !user.verified) this.loadDocs();
  },

  // ─── Photo ──────────────────────────────────────────────────────────────
  async uploadPhoto(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { Toast.error('Photo too big', 'Use a photo under 5 MB.'); input.value = ''; return; }
    const btn = document.querySelector('.pf-avatar');
    btn.classList.add('is-busy');
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await API.upload('/users/me/photo', fd);
      const user = Auth.getCurrentUser();
      user.photo = res.photo;
      localStorage.setItem('roomme_user_data', JSON.stringify(user));
      btn.style.backgroundImage = `url('${API.fileUrl(res.photo)}')`;
      btn.querySelector('.pf-initials').textContent = '';
      Navbar.render();
      Toast.success('Photo updated', 'Landlords and tenants see it next to your name.');
    } catch (e) {
      Toast.error("Couldn't update your photo", e.message);
    } finally {
      btn.classList.remove('is-busy');
      input.value = '';
    }
  },

  async setEmailNotifications(input) {
    const enabled = input.checked;
    try {
      const updated = await API.put('/users/me', { emailNotifications: enabled });
      const user = Auth.getCurrentUser();
      user.emailNotifications = updated.emailNotifications;
      localStorage.setItem('roomme_user_data', JSON.stringify(user));
      Toast.success('Saved', enabled ? 'Email notifications are on' : 'Email notifications are off');
    } catch (e) {
      input.checked = !enabled;
      Toast.error('Could not save', e.message);
    }
  },

  // Save a profile change on the server, then keep the local copy in sync
  async persist(changes, btn, okTitle, okText) {
    const label = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
    try {
      const updated = await API.put('/users/me', changes);
      Object.assign(Auth.getCurrentUser(), updated);
      localStorage.setItem('roomme_user_data', JSON.stringify(Auth.getCurrentUser()));
      Toast.success(okTitle, okText);
      Navbar.render();
      if (btn) {
        btn.textContent = 'Saved';
        btn.classList.add('is-done');
        setTimeout(() => { btn.textContent = label; btn.classList.remove('is-done'); btn.disabled = false; }, 1400);
      }
      return true;
    } catch (err) {
      Toast.error("Couldn't save", err.message);
      if (btn) { btn.disabled = false; btn.textContent = label; }
      return false;
    }
  },

  save(e) {
    e.preventDefault();
    const user = Auth.getCurrentUser();
    const changes = {
      fullName: document.getElementById('prof-name').value.trim(),
      phone: document.getElementById('prof-phone').value.trim(),
    };
    const uniEl = document.getElementById('prof-uni');
    if (uniEl && uniEl.tagName === 'SELECT') changes.university = uniEl.value;
    const yearEl = document.getElementById('prof-year');
    if (yearEl) changes.yearLevel = yearEl.value;
    const payoutEl = document.getElementById('prof-payout');
    if (payoutEl) changes.payoutInfo = payoutEl.value;
    if (!changes.fullName) { Toast.error('Name needed', 'Enter your full name'); return; }
    if (changes.phone && !/^(\+?63|0)?9\d{9}$/.test(changes.phone.replace(/[\s()-]/g, ''))) { Toast.error('Check your number', 'Enter a PH mobile number, like 0917 123 4567'); return; }
    const schoolChanged = 'university' in changes && changes.university !== (user.university || '');
    this.persist(changes, e.submitter || e.target.querySelector('button[type="submit"]'), 'Profile saved', 'Your details are up to date.')
      .then(ok => {
        if (!ok) return;
        // A new school changes the site's colors and the walking distances
        if (schoolChanged) { Geo.setSchoolId(''); Router.refresh(); }
        else this.refreshHeader();
      });
  },

  refreshHeader() {
    const user = Auth.getCurrentUser();
    const name = document.querySelector('.pf-name');
    if (name) name.textContent = user.fullName;
    const ph = document.getElementById('pf-phone-state');
    if (ph) ph.innerHTML = this.phoneState(user);
    const input = document.getElementById('prof-phone');
    if (input && user.phone) input.value = Lease.phone(user.phone);
  },

  deleteAccount() {
    Modal.show('Delete your account?', `
      <form onsubmit="event.preventDefault(); ProfilePage.confirmDelete()" style="display:flex;flex-direction:column;gap:14px">
        <p style="color:var(--ink-2)">This can't be undone. Enter your password to confirm.</p>
        <div class="form-group"><label class="form-label" for="del-pw">Password</label>
          <input class="form-input" type="password" id="del-pw" required autocomplete="current-password" /></div>
        <button class="btn btn-danger" type="submit" id="del-btn">Delete my account</button>
      </form>`);
  },

  async confirmDelete() {
    const btn = document.getElementById('del-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Deleting…'; }
    try {
      await API._request('DELETE', '/users/me', { password: document.getElementById('del-pw').value });
      Modal.close();
      Auth.logout();
      Toast.success('Account deleted', 'Your personal details have been erased.');
    } catch (e) {
      Toast.error("Account not deleted", e.message);
      if (btn) { btn.disabled = false; btn.textContent = 'Delete my account'; }
    }
  },

  async changePassword(e) {
    e.preventDefault();
    const user = Auth.getCurrentUser();
    const current = document.getElementById('pwd-current').value;
    const newPwd = document.getElementById('pwd-new').value;
    if (newPwd.length < 8) {
      Toast.error('Password too short', 'Use at least 8 characters.');
      return;
    }
    const btn = e.submitter || e.target.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Changing…'; }
    try {
      await API.put(`/users/${user.id}/change-password`, { currentPassword: current, newPassword: newPwd });
      Toast.success('Password changed', 'Use your new password next time you sign in.');
      document.getElementById('pwd-current').value = '';
      document.getElementById('pwd-new').value = '';
    } catch (err) {
      Toast.error("Password not changed", err.message);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Change password'; }
    }
  }
};

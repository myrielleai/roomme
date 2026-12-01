// Admin Dashboard
const AdminDashboard = {
  openReports: 0,
  reportsView: 'open',

  usersFilter: 'all',

  // ─── Shared ─────────────────────────────────────────────────────────────
  // Counts used by the overview, the sidebar badges and the pages
  counts() {
    const people = USERS_DATA.filter(u => u.role !== 'admin' && !u.deactivated);
    const landlordsToCheck = people.filter(u => u.role === 'landlord' && !u.verificationBadge && !u.banned && u.verified);
    const listingsToCheck = PROPERTIES_DATA.filter(p => !p.verified && !p.deleted && !p.hiddenByAdmin);
    const receipts = PAYMENTS_DATA.filter(p => p.status === 'Pending Verification');
    return {
      people, landlordsToCheck, listingsToCheck, receipts,
      students: people.filter(u => u.role === 'tenant'),
      landlords: people.filter(u => u.role === 'landlord'),
      unconfirmed: people.filter(u => !u.verified),
      suspended: people.filter(u => u.banned),
      liveListings: PROPERTIES_DATA.filter(p => !p.deleted && !p.hiddenByAdmin && p.listed !== false),
      toCheck: landlordsToCheck.length + listingsToCheck.length,
    };
  },

  shell(title, sub, body) {
    return `
      <div class="dashboard-layout adm">
        ${Sidebar.render('sidebar', 'admin')}
        <div class="dashboard-main">
          <header class="adm-head">
            <h1>${title}</h1>
            ${sub ? `<p>${sub}</p>` : ''}
          </header>
          ${body}
        </div>
      </div>`;
  },

  date(d) {
    if (!d) return '';
    const dt = new Date(d.length === 10 ? d + 'T00:00:00' : d);
    return isNaN(dt) ? '' : dt.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
  },

  initials(u) {
    return escapeHtml(u.avatar || (u.fullName || '?').split(' ').map(w => w[0]).slice(0, 2).join(''));
  },

  person(u, extra = '') {
    return `<div class="adm-person">
      <span class="adm-avatar ${u.role === 'landlord' ? 'is-landlord' : ''}">${this.initials(u)}</span>
      <div><div class="adm-name">${escapeHtml(u.fullName)}</div><div class="adm-sub">${escapeHtml(u.email || '')}${extra}</div></div>
    </div>`;
  },

  // Account state in plain words
  status(u) {
    if (u.deactivated) return '<span class="adm-tag">Deleted</span>';
    if (u.banned) return `<span class="adm-tag is-bad" title="${escapeHtml(u.bannedReason || '')}">Suspended</span>`;
    if (!u.verified) return '<span class="adm-tag is-wait">Email not confirmed</span>';
    if (u.verificationBadge) return '<span class="adm-tag is-ok">ID checked</span>';
    return '<span class="adm-tag">ID not checked</span>';
  },

  // ─── Router entry ───────────────────────────────────────────────────────
  async render() {
    const user = Auth.getCurrentUser();
    if (!user) return '';
    try { this.openReports = (await API.get('/reports/count')).open; } catch (e) {}
    const hash = location.hash.replace(/^#/, '');
    if (hash === '/admin/reports') return this.renderReports();
    if (hash === '/admin/users') return this.renderUsers();
    if (hash === '/admin/verification') return this.renderVerification();
    return this.renderOverview(user);
  },

  // ─── Overview: what needs you, then the numbers ─────────────────────────
  renderOverview(user) {
    const c = this.counts();
    const paidThrough = PAYMENTS_DATA.filter(p => p.status === 'Paid').reduce((s, p) => s + p.amount, 0);
    const todo = [];
    if (this.openReports) todo.push({ n: this.openReports, label: `Report${this.openReports > 1 ? 's' : ''} to review`, sub: 'Listings and people students flagged', go: '/admin/reports', urgent: true });
    if (c.receipts.length) todo.push({ n: c.receipts.length, label: `Receipt${c.receipts.length > 1 ? 's' : ''} to check`, sub: 'Payments waiting for someone to confirm them', go: '/payments' });
    if (c.landlordsToCheck.length) todo.push({ n: c.landlordsToCheck.length, label: `Landlord${c.landlordsToCheck.length > 1 ? 's' : ''} to check`, sub: 'Look at their ID before they get the Verified mark', go: '/admin/verification' });
    if (c.listingsToCheck.length) todo.push({ n: c.listingsToCheck.length, label: `Listing${c.listingsToCheck.length > 1 ? 's' : ''} to check`, sub: 'Look at the land title or permit, then mark it verified', go: '/admin/verification' });

    const stat = (n, label, go) => `<button class="adm-stat" onclick="Router.navigate('${go}')"><span class="adm-stat-n">${n}</span><span class="adm-stat-l">${label}</span></button>`;
    return this.shell(`Hi, ${escapeHtml((user.fullName || 'Admin').split(' ')[0])}`, 'Here\'s what needs you on RoomMe today.', `
      <section class="adm-block">
        <h2>Needs you</h2>
        ${todo.length ? `<ul class="adm-todo">${todo.map(t => `
          <li class="${t.urgent ? 'is-urgent' : ''}">
            <span class="adm-todo-n">${t.n}</span>
            <div class="adm-todo-main"><strong>${t.label}</strong><span>${t.sub}</span></div>
            <button class="btn btn-primary btn-sm" onclick="Router.navigate('${t.go}')">Open</button>
          </li>`).join('')}</ul>`
          : '<p class="adm-clear">All clear. Nothing waiting on you.</p>'}
      </section>

      <section class="adm-block">
        <h2>RoomMe in numbers</h2>
        <div class="adm-stats">
          ${stat(c.students.length, 'Students', '/admin/users')}
          ${stat(c.landlords.length, 'Landlords', '/admin/users')}
          ${stat(c.liveListings.length, 'Live listings', '/properties')}
          ${stat('₱' + paidThrough.toLocaleString(), 'Paid through RoomMe', '/payments')}
        </div>
        ${c.unconfirmed.length || c.suspended.length ? `<p class="adm-note">
          ${c.unconfirmed.length ? `${c.unconfirmed.length} sign-up${c.unconfirmed.length > 1 ? 's' : ''} never confirmed their email.` : ''}
          ${c.suspended.length ? `${c.suspended.length} account${c.suspended.length > 1 ? 's are' : ' is'} suspended.` : ''}
          <a href="#/admin/users">See people</a></p>` : ''}
      </section>

      <section class="adm-block">
        <h2>Email check</h2>
        <p class="adm-note" style="margin:0 0 12px">Sign-up and password codes go out by email. Send yourself a test to make sure it works.</p>
        <form class="adm-mailtest" onsubmit="AdminDashboard.testEmail(event)">
          <input class="form-input" id="adm-mail-to" type="email" required value="${escapeHtml(user.email || '')}" aria-label="Send the test to" />
          <button class="btn btn-secondary" id="adm-mail-btn" type="submit">Send test email</button>
        </form>
        <p class="adm-mailtest-out" id="adm-mail-out" role="status" hidden></p>
      </section>`);
  },

  async testEmail(e) {
    e.preventDefault();
    const btn = document.getElementById('adm-mail-btn');
    const out = document.getElementById('adm-mail-out');
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const r = await API.post('/users/admin/test-email', { to: document.getElementById('adm-mail-to').value.trim() });
      out.className = 'adm-mailtest-out ' + (r.ok ? 'is-ok' : 'is-bad');
      out.textContent = r.ok ? `✓ ${r.message}` : `Didn't send${r.provider ? ` (${r.provider})` : ''}: ${r.message}`;
    } catch (err) {
      out.className = 'adm-mailtest-out is-bad';
      out.textContent = err.message;
    }
    out.hidden = false;
    btn.disabled = false; btn.textContent = 'Send test email';
  },

  // ─── Verification: landlords' IDs and listings' papers ──────────────────
  renderVerification() {
    const c = this.counts();
    const roomsOf = id => PROPERTIES_DATA.filter(p => p.landlordId === id && !p.deleted).length;
    return this.shell('Verification', 'Checked landlords and listings get the Verified mark students look for.', `
      <section class="adm-block">
        <div class="adm-block-head"><h2>Landlords</h2><span class="adm-count">${c.landlordsToCheck.length}</span></div>
        ${c.landlordsToCheck.length ? `<ul class="adm-list">${c.landlordsToCheck.map(u => {
          const n = roomsOf(u.id);
          return `<li>
            ${this.person(u, ` · ${n} listing${n === 1 ? '' : 's'} · joined ${this.date(u.createdAt)}`)}
            <div class="adm-actions">
              <button class="btn btn-secondary btn-sm" onclick="AdminDashboard.viewDocs('${u.id}', '${escapeHtml(u.fullName).replace(/'/g, '&#39;')}')">See ID</button>
              <button class="btn btn-primary btn-sm" onclick="AdminDashboard.verifyUser('${u.id}')">Mark ID checked</button>
            </div>
          </li>`; }).join('')}</ul>` : '<p class="adm-clear">Every landlord has been checked.</p>'}
      </section>

      <section class="adm-block">
        <div class="adm-block-head"><h2>Listings</h2><span class="adm-count">${c.listingsToCheck.length}</span></div>
        ${c.listingsToCheck.length ? `<ul class="adm-list">${c.listingsToCheck.map(p => {
          const ll = USERS_DATA.find(u => u.id === p.landlordId);
          return `<li>
            <div class="adm-person"><div>
              <a class="adm-name" href="#/property/${p.id}">${escapeHtml(p.title)}</a>
              <div class="adm-sub">${ll ? escapeHtml(ll.fullName) : 'Unknown landlord'} · ${escapeHtml(p.type)} · ₱${Number(p.price).toLocaleString()}/mo</div>
            </div></div>
            <div class="adm-actions">
              ${p.hasCertificate || p.certificate ? `<button class="btn btn-secondary btn-sm" onclick="AdminDashboard.viewCert('${p.id}')">See papers</button>` : '<span class="adm-sub">No papers uploaded</span>'}
              <button class="btn btn-primary btn-sm" onclick="AdminDashboard.approveListing('${p.id}')">Mark verified</button>
              <button class="btn btn-ghost btn-sm" onclick="AdminDashboard.hideListing('${p.id}')">Hide</button>
            </div>
          </li>`; }).join('')}</ul>` : '<p class="adm-clear">Every listing has been checked.</p>'}
      </section>`);
  },

  // ─── People ─────────────────────────────────────────────────────────────
  renderUsers() {
    const c = this.counts();
    const chips = [['all', 'Everyone', c.people.length], ['tenant', 'Students', c.students.length], ['landlord', 'Landlords', c.landlords.length],
      ['unconfirmed', 'Email not confirmed', c.unconfirmed.length], ['suspended', 'Suspended', c.suspended.length]];
    return this.shell('People', 'Everyone with a RoomMe account.', `
      <div class="adm-tools">
        <div class="chips" role="group" aria-label="Show">
          ${chips.map(([k, l, n]) => `<button class="chip" aria-pressed="${this.usersFilter === k}" onclick="AdminDashboard.setUsersFilter('${k}')">${l} <span class="adm-chip-n">${n}</span></button>`).join('')}
        </div>
        <input type="search" class="form-input adm-search" id="admin-user-search" placeholder="Search name or email" aria-label="Search people" oninput="AdminDashboard.filterUsers(this.value)" />
      </div>
      <div class="adm-table-wrap" id="admin-users-table">${this.renderUsersTable(this.filteredUsers(''))}</div>`);
  },

  filteredUsers(query) {
    const q = (query || '').trim().toLowerCase();
    const f = this.usersFilter;
    return USERS_DATA.filter(u => u.role !== 'admin' && !u.deactivated)
      .filter(u => f === 'all' || (f === 'unconfirmed' ? !u.verified : f === 'suspended' ? u.banned : u.role === f))
      .filter(u => !q || (u.fullName || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  },

  setUsersFilter(k) {
    this.usersFilter = k;
    document.querySelectorAll('.adm-tools .chip').forEach((el, i) => el.setAttribute('aria-pressed', String(['all', 'tenant', 'landlord', 'unconfirmed', 'suspended'][i] === k)));
    const q = document.getElementById('admin-user-search');
    this.filterUsers(q ? q.value : '');
  },

  renderUsersTable(users) {
    if (!users.length) return '<p class="adm-clear">No one matches.</p>';
    return `
      <table class="adm-table">
        <thead><tr><th>Person</th><th>Role</th><th>Status</th><th>Joined</th><th><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          ${users.map(u => {
            const name = escapeHtml(u.fullName).replace(/'/g, '&#39;');
            return `<tr>
              <td>${this.person(u)}</td>
              <td>${u.role === 'tenant' ? 'Student' : 'Landlord'}</td>
              <td>${this.status(u)}</td>
              <td class="adm-nowrap">${this.date(u.createdAt)}</td>
              <td><div class="adm-actions">
                <button class="btn btn-ghost btn-sm" onclick="AdminDashboard.viewDocs('${u.id}', '${name}')">See ID</button>
                ${u.banned
                  ? `<button class="btn btn-secondary btn-sm" onclick="AdminDashboard.unbanUser('${u.id}')">Restore</button>`
                  : `<button class="btn btn-ghost btn-sm adm-danger" onclick="AdminDashboard.banUser('${u.id}')">Suspend</button>`}
                <button class="btn btn-ghost btn-sm adm-danger" onclick="AdminDashboard.removeUser('${u.id}')">Delete</button>
              </div></td>
            </tr>`; }).join('')}
        </tbody>
      </table>`;
  },

  filterUsers(query) {
    const el = document.getElementById('admin-users-table');
    if (el) el.innerHTML = this.renderUsersTable(this.filteredUsers(query));
  },

  async verifyUser(userId) {
    try {
      await API.put(`/users/${userId}/verify`);
      Toast.success('ID checked', 'They now show the Verified mark.');
      Router.refresh();
    } catch (e) {
      Toast.error('Verification Failed', e.message);
    }
  },

  async viewDocs(userId, userName) {
    try {
      const docs = await API.get(`/users/${userId}/documents`);
      if (!docs || docs.length === 0) {
        Toast.warning('No ID yet', `${userName} hasn't uploaded an ID.`);
        return;
      }
      
      const docsHtml = docs.map(d => {
        const url = d.fileUrl || '';
        const isBase64Image = url.startsWith('data:image/');
        const isBase64Pdf = url.startsWith('data:application/pdf');
        const isImage = isBase64Image || /\.(jpg|jpeg|png|gif|webp)$/i.test(url);
        const isPdf = isBase64Pdf || /\.pdf$/i.test(url);
        const fullUrl = API.fileUrl(url);
        return `
        <div style="margin-bottom: var(--space-4); border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: var(--space-3);">
          <div style="font-weight: 600; margin-bottom: var(--space-2); color: var(--accent-primary)">${d.type}</div>
          <div style="font-size: var(--font-sm); color: var(--text-secondary); margin-bottom: var(--space-2)">${d.fileName || 'Document'}</div>
          ${isImage ? `<img src="${fullUrl}" alt="${d.type}" style="width:100%;max-height:300px;object-fit:contain;border-radius:var(--radius-md);background:#111;margin-bottom:var(--space-2)" onerror="this.style.display='none';this.nextSibling.style.display='block'"><div style="display:none;padding:var(--space-3);background:rgba(255,107,107,0.1);border-radius:var(--radius-md);color:var(--text-secondary);font-size:var(--font-sm)">⚠️ Cannot preview this image. <a href="${fullUrl}" target="_blank" style="color:var(--accent-primary)">Open in new tab ↗</a></div>` : ''}
          ${isPdf ? `<div style="padding:var(--space-4);background:rgba(0,0,0,0.2);border-radius:var(--radius-md);text-align:center"><div style="font-size:2rem;margin-bottom:var(--space-2)">📄</div><div style="color:var(--text-secondary);font-size:var(--font-sm);margin-bottom:var(--space-3)">PDF Document</div><a href="${fullUrl}" target="_blank" class="btn btn-secondary btn-sm">Open PDF ↗</a></div>` : ''}
          ${!isImage && !isPdf ? `<a href="${fullUrl}" target="_blank" class="btn btn-secondary btn-sm">View Document ↗</a>` : ''}
        </div>
      `}).join('');

      Modal.show(`ID for ${userName}`, `
        <div style="max-height: 400px; overflow-y: auto; padding-right: var(--space-2)">
          ${docsHtml}
        </div>
        <div style="margin-top: var(--space-4); display: flex; gap: var(--space-3);">
          <button class="btn btn-primary w-full" onclick="AdminDashboard.verifyUser('${userId}'); Modal.close()">Mark ID checked</button>
        </div>
      `);
    } catch (e) {
      Toast.error('Error', 'Failed to fetch documents: ' + e.message);
    }
  },

  removeUser(userId) {
    Modal.confirm('Delete this account?', 'Their account is removed from RoomMe. This can\'t be undone. To pause an account instead, suspend it.', async () => {
      try {
        await API.delete(`/users/${userId}`);
        Toast.success('Account deleted', '');
        Router.refresh();
      } catch (e) {
        Toast.error('Removal Failed', e.message);
      }
    });
  },

  viewCert(propId) {
    const p = PROPERTIES_DATA.find(pr => pr.id === propId);
    if (!p || !p.certificate) {
      Toast.error('Error', 'No certificate found for this property.');
      return;
    }
    const isPdf = p.certificate.startsWith('data:application/pdf');
    let certHtml = '';
    
    if (isPdf) {
      certHtml = `
        <div style="padding:var(--space-4);background:rgba(0,0,0,0.2);border-radius:var(--radius-md);text-align:center">
          <div style="font-size:3rem;margin-bottom:var(--space-3)">📄</div>
          <div style="color:var(--text-secondary);font-size:var(--font-sm);margin-bottom:var(--space-4)">PDF Document</div>
          <a href="${p.certificate}" target="_blank" class="btn btn-primary w-full">Open PDF ↗</a>
        </div>
      `;
    } else {
      certHtml = `<img src="${p.certificate}" alt="Property Certificate" style="width:100%;max-height:450px;object-fit:contain;border-radius:var(--radius-lg);background:#111;">`;
    }

    Modal.show(`Papers for ${escapeHtml(p.title)}`, `
      <div style="text-align:center;margin-bottom:var(--space-4)">
        ${certHtml}
      </div>
      <button class="btn btn-primary w-full" onclick="AdminDashboard.approveListing('${propId}'); Modal.close()">Mark verified</button>
    `);
  },

  async approveListing(propId) {
    try {
      await API.put(`/properties/${propId}`, { verified: 1 });
      Toast.success('Listing verified', 'It now shows the Verified mark.');
      Router.refresh();
    } catch (e) {
      Toast.error('Approval Failed', e.message);
    }
  },

  removeListing(propId) {
    Modal.confirm('Remove Listing', 'Are you sure you want to remove this listing?', async () => {
      try {
        await API.delete(`/properties/${propId}`);
        Toast.success('Listing Removed', `Property has been removed`);
        Router.refresh();
      } catch (e) {
        Toast.error('Removal Failed', e.message);
      }
    });
  },

  // ─── Reports ────────────────────────────────────────────────────────────
  async renderReports() {
    let reports = [];
    let failed = '';
    try { reports = await API.get('/reports' + (this.reportsView === 'closed' ? '?status=closed' : '')); }
    catch (e) { failed = e.message; }
    const when = d => new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    return this.shell('Reports', 'Listings and people that students flagged. Hiding or suspending closes every open report about them.', `
          <div class="chips" role="group" aria-label="Show" style="margin-bottom:18px">
            <button class="chip" aria-pressed="${this.reportsView === 'open'}" onclick="AdminDashboard.showReports('open')">Open${this.openReports ? ` (${this.openReports})` : ''}</button>
            <button class="chip" aria-pressed="${this.reportsView === 'closed'}" onclick="AdminDashboard.showReports('closed')">Closed</button>
          </div>
          ${failed ? `<div class="home-empty"><p>${escapeHtml(failed)}</p></div>` : ''}
          ${!failed && !reports.length ? `<div class="home-empty"><h2>${this.reportsView === 'open' ? 'Nothing to review' : 'No closed reports yet'}</h2>
            <p>${this.reportsView === 'open' ? 'New reports show up here, and you get a notification for each one.' : ''}</p></div>` : ''}
          <ul class="report-list">${reports.map(r => this.reportItem(r, when)).join('')}</ul>`);
  },

  reportItem(r, when) {
    const t = r.target;
    const isListing = r.targetType === 'listing';
    const gone = !t || t.deleted || t.deactivated;
    const title = !t ? '(removed)' : isListing ? t.title : t.fullName;
    const state = gone ? 'Removed' : isListing ? (t.hiddenByAdmin ? 'Hidden' : 'Live') : (t.banned ? 'Suspended' : 'Active');
    let actions = '';
    if (r.status === 'open' && !gone) {
      if (isListing) {
        actions += t.hiddenByAdmin ? '' : `<button class="btn btn-primary btn-sm" onclick="AdminDashboard.hideListing('${t.id}')">Hide listing</button>`;
        if (r.owner && !r.owner.banned) actions += `<button class="btn btn-ghost btn-sm" style="color:var(--rose)" onclick="AdminDashboard.banUser('${r.owner.id}')">Suspend landlord</button>`;
      } else if (!t.banned && t.role !== 'admin') {
        actions += `<button class="btn btn-primary btn-sm" onclick="AdminDashboard.banUser('${t.id}')">Suspend account</button>`;
      }
      actions += `<button class="btn btn-ghost btn-sm" onclick="AdminDashboard.closeReport('${r.id}', 'dismissed')">Dismiss</button>`;
      actions += `<button class="btn btn-ghost btn-sm" onclick="AdminDashboard.closeReport('${r.id}', 'resolved')">Mark handled</button>`;
    } else if (r.status !== 'open') {
      actions = `<button class="btn btn-ghost btn-sm" onclick="AdminDashboard.closeReport('${r.id}', 'open')">Reopen</button>`;
    }
    return `
      <li class="report-item">
        <div class="report-item-head">
          <span class="report-kind">${isListing ? 'Listing' : 'Person'}</span>
          ${t && !gone && isListing ? `<a href="#/property/${t.id}" class="report-target">${escapeHtml(title)}</a>` : `<span class="report-target">${escapeHtml(title)}</span>`}
          <span class="report-state is-${state.toLowerCase()}">${state}</span>
          ${r.openCount > 1 ? `<span class="report-count">${r.openCount} open reports</span>` : ''}
        </div>
        ${isListing && r.owner ? `<div class="report-meta">Landlord: ${escapeHtml(r.owner.fullName)} · ${escapeHtml(r.owner.email)}</div>` : ''}
        ${!isListing && t ? `<div class="report-meta">${t.role === 'tenant' ? 'Student' : 'Landlord'} · ${escapeHtml(t.email || '')}</div>` : ''}
        <div class="report-reason-line"><strong>${escapeHtml(r.reason)}</strong>${r.details ? ` — ${escapeHtml(r.details)}` : ''}</div>
        <div class="report-meta">Reported by ${r.reporter ? escapeHtml(r.reporter.fullName) + ' (' + escapeHtml(r.reporter.email) + ')' : 'a deleted user'} · ${when(r.createdAt)}</div>
        ${r.status !== 'open' ? `<div class="report-meta">${r.status === 'dismissed' ? 'Dismissed' : 'Closed'}: ${escapeHtml(r.action || '')} · ${when(r.resolvedAt)}</div>` : ''}
        ${actions ? `<div class="report-actions">${actions}</div>` : ''}
      </li>`;
  },

  showReports(view) {
    this.reportsView = view;
    Router.refresh();
  },

  async closeReport(id, status) {
    try {
      await API.put(`/reports/${id}`, { status });
      Toast.success(status === 'open' ? 'Report reopened' : status === 'dismissed' ? 'Report dismissed' : 'Report closed', '');
      Router.refresh();
    } catch (e) {
      Toast.error("Couldn't update the report", e.message);
    }
  },

  // ─── Hide / suspend ──────────────────────────────────────────────────────
  _reasonModal(title, intro, label, onSubmit, btnLabel) {
    this._onReason = onSubmit;
    Modal.show(title, `
      <form onsubmit="event.preventDefault(); AdminDashboard._submitReason()" style="display:flex;flex-direction:column;gap:14px">
        <p style="color:var(--ink-2)">${intro}</p>
        <div class="form-group"><label class="form-label" for="mod-reason">${label}</label>
          <textarea class="form-textarea" id="mod-reason" rows="3" maxlength="500" required></textarea></div>
        <button class="btn btn-danger" type="submit" id="mod-go">${btnLabel}</button>
      </form>`);
    setTimeout(() => { const el = document.getElementById('mod-reason'); if (el) el.focus(); }, 30);
  },

  async _submitReason() {
    const reason = document.getElementById('mod-reason').value.trim();
    if (!reason) return;
    const btn = document.getElementById('mod-go');
    btn.disabled = true;
    try { await this._onReason(reason); Modal.close(); Router.refresh(); }
    catch (e) { Toast.error("Couldn't do that", e.message); btn.disabled = false; }
  },

  hideListing(id) {
    const p = PROPERTIES_DATA.find(x => x.id === id);
    const title = escapeHtml(p ? p.title : 'This listing');
    this._reasonModal('Hide listing', `"${title}" disappears from search and its page. Pending applications are closed, and the landlord is told why. You can put it back later.`,
      'Reason (the landlord sees this)', async reason => {
        await API.put(`/properties/${id}/moderation`, { hidden: true, reason });
        Toast.success('Listing hidden', 'Open reports about it were closed.');
      }, 'Hide listing');
  },

  async restoreListing(id) {
    try {
      await API.put(`/properties/${id}/moderation`, { hidden: false });
      Toast.success('Listing is back', 'Students can find it again.');
      Router.refresh();
    } catch (e) { Toast.error("Couldn't restore", e.message); }
  },

  banUser(id) {
    const u = USERS_DATA.find(x => x.id === id);
    const name = escapeHtml(u ? u.fullName : 'This person');
    this._reasonModal(`Suspend ${name}`, `${name} is signed out and can't sign in, message anyone or apply. Their listings are hidden. Nothing is deleted, so you can restore the account later. They get an email with your reason.`,
      'Reason (sent to them by email)', async reason => {
        await API.put(`/users/${id}/ban`, { banned: true, reason });
        Toast.success('Account suspended', 'Open reports about them were closed.');
      }, 'Suspend account');
  },

  unbanUser(id) {
    Modal.confirm('Restore this account?', 'They can sign in again and their listings come back.', async () => {
      try {
        await API.put(`/users/${id}/ban`, { banned: false });
        Toast.success('Account restored', '');
        Router.refresh();
      } catch (e) { Toast.error("Couldn't restore", e.message); }
    }, 'Restore account');
  },

  generateReport() {
    Toast.success('Report Generated', 'System report has been generated and is ready for download');
  }
};

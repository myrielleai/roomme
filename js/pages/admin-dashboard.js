// Admin Dashboard
const AdminDashboard = {
  openReports: 0,
  reportsView: 'open',

  async render() {
    const user = Auth.getCurrentUser();
    if (!user) return '';
    try { this.openReports = (await API.get('/reports/count')).open; } catch (e) {}
    if (location.hash.replace(/^#/, '') === '/admin/reports') return this.renderReports();


    const totalUsers = USERS_DATA.length;
    const tenants = USERS_DATA.filter(u => u.role === 'tenant').length;
    const landlords = USERS_DATA.filter(u => u.role === 'landlord').length;
    const totalListings = PROPERTIES_DATA.length;
    const verifiedListings = PROPERTIES_DATA.filter(p => p.verified).length;
    const totalPayments = PAYMENTS_DATA.filter(p => p.status === 'Paid').reduce((s, p) => s + p.amount, 0);
    const unverifiedUsers = USERS_DATA.filter(u => !u.verified && u.role !== 'admin');
    const unverifiedLandlords = USERS_DATA.filter(u => u.role === 'landlord' && !u.verificationBadge);
    const unverifiedListings = PROPERTIES_DATA.filter(p => !p.verified);
    const pendingPayments = PAYMENTS_DATA.filter(p => p.status === 'Pending Verification');

    return `
      <div class="dashboard-layout">
        ${Sidebar.render('sidebar', 'admin')}
        <div class="dashboard-main page-transition">
          <div class="dashboard-page-header">
            <div>
              <h1 class="dashboard-page-title">Admin Dashboard</h1>
              <p class="dashboard-page-subtitle">System overview and management</p>
            </div>
          </div>

          <!-- Stats -->
          <div class="stat-cards">
            <div class="stat-card animate-fade-in-up stagger-1">
              <div class="stat-card-header">
                <div class="stat-card-icon" style="background:rgba(31,92,75,0.1)">👥</div>
                <span class="stat-card-trend up">+${unverifiedUsers.length} unverified</span>
              </div>
              <div class="stat-card-value">${totalUsers}</div>
              <div class="stat-card-label">Total Users</div>
            </div>
            <div class="stat-card animate-fade-in-up stagger-2">
              <div class="stat-card-header">
                <div class="stat-card-icon" style="background:rgba(99,102,241,0.1)">🏠</div>
                <span class="stat-card-trend up">${verifiedListings} verified</span>
              </div>
              <div class="stat-card-value">${totalListings}</div>
              <div class="stat-card-label">Total Listings</div>
            </div>
            <div class="stat-card animate-fade-in-up stagger-3">
              <div class="stat-card-header">
                <div class="stat-card-icon" style="background:rgba(245,158,11,0.1)">💰</div>
                <span class="stat-card-trend up">+15%</span>
              </div>
              <div class="stat-card-value">₱${totalPayments.toLocaleString()}</div>
              <div class="stat-card-label">Total Revenue</div>
            </div>
            <div class="stat-card animate-fade-in-up stagger-4">
              <div class="stat-card-header">
                <div class="stat-card-icon" style="background:rgba(255,107,107,0.1)">🛡️</div>
              </div>
              <div class="stat-card-value">${unverifiedLandlords.length}</div>
              <div class="stat-card-label">Pending Verifications</div>
            </div>
          </div>

          ${this.openReports ? `
            <button class="reports-callout" onclick="Router.navigate('/admin/reports')">
              <span>🚩 ${this.openReports} open report${this.openReports > 1 ? 's' : ''} to review</span>
              <span>Review →</span>
            </button>` : ''}

          <!-- Payment Verification Queue -->
          ${pendingPayments.length > 0 ? `
            <div class="glass-card" style="margin-bottom:var(--space-6);border:1px solid rgba(99,102,241,0.3)">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--space-4)">
                <h3 style="font-size:var(--font-lg);font-weight:700;color:var(--accent-lavender)">🔍 Payment Verification Queue (${pendingPayments.length})</h3>
                <button class="btn btn-ghost btn-sm" onclick="Router.navigate('/payments')">View All</button>
              </div>
              ${pendingPayments.slice(0, 3).map(p => {
                const tenant = USERS_DATA.find(u => u.id === p.tenantId);
                const property = PROPERTIES_DATA.find(pr => pr.id === p.propertyId);
                return `
                  <div style="display:flex;align-items:center;justify-content:space-between;padding:var(--space-3);background:var(--bg-glass);border-radius:var(--radius-md);margin-bottom:var(--space-2)">
                    <div>
                      <div style="font-weight:600;font-size:var(--font-sm)">${tenant ? tenant.fullName : 'Unknown'} — ${p.month}</div>
                      <div style="font-size:var(--font-xs);color:var(--text-muted)">${property ? property.title : 'Property'} • Via ${p.method}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:var(--space-2)">
                      <span style="font-weight:700;color:var(--accent-lavender)">₱${p.amount.toLocaleString()}</span>
                      ${p.proofUrl ? `<button class="btn btn-ghost btn-sm" onclick="PaymentsPage.viewProof('${p.id}')">🖼️</button>` : ''}
                      <button class="btn btn-primary btn-sm" onclick="PaymentsPage.adminApprove('${p.id}')">✓ Approve</button>
                      <button class="btn btn-danger btn-sm" onclick="PaymentsPage.adminReject('${p.id}')">✕</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}

          <!-- New User Review Panel -->
          ${unverifiedUsers.length > 0 ? `
            <div class="glass-card" style="margin-bottom:var(--space-6);border:1px solid rgba(245,158,11,0.3)">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--space-4)">
                <h3 style="font-size:var(--font-lg);font-weight:700;color:var(--accent-amber)">⚠️ New Users Awaiting Review (${unverifiedUsers.length})</h3>
              </div>
              ${unverifiedUsers.slice(0, 4).map(u => `
                <div style="display:flex;align-items:center;justify-content:space-between;padding:var(--space-3);background:var(--bg-glass);border-radius:var(--radius-md);margin-bottom:var(--space-2)">
                  <div style="display:flex;align-items:center;gap:var(--space-3)">
                    <div style="width:36px;height:36px;border-radius:50%;background:var(--gradient-primary);display:flex;align-items:center;justify-content:center;font-weight:700;color:white;font-size:var(--font-xs)">${u.avatar}</div>
                    <div>
                      <div style="font-weight:600;font-size:var(--font-sm)">${u.fullName}</div>
                      <div style="font-size:var(--font-xs);color:var(--text-muted)">${u.email} • ${u.role} • Joined ${u.createdAt}</div>
                    </div>
                  </div>
                  <div style="display:flex;gap:var(--space-2)">
                    <button class="btn btn-primary btn-sm" onclick="AdminDashboard.verifyUser('${u.id}')">✓ Approve</button>
                    <button class="btn btn-ghost btn-sm" onclick="AdminDashboard.viewDocs('${u.id}', '${u.fullName}')">📄 View Docs</button>
                    <button class="btn btn-danger btn-sm" onclick="AdminDashboard.removeUser('${u.id}')">✕ Reject</button>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : ''}

          <div class="dashboard-panels">
            <!-- User Distribution -->
            <div class="dashboard-panel">
              <div class="dashboard-panel-header">
                <h3 class="dashboard-panel-title">User Distribution</h3>
              </div>
              <div class="dashboard-panel-body">
                ${Charts.donutChart([
                  { label: 'Students', value: tenants, color: '#1F5C4B' },
                  { label: 'Landlords', value: landlords, color: '#6366f1' },
                  { label: 'Admins', value: 1, color: '#f59e0b' }
                ])}
              </div>
            </div>

            <!-- Landlord Verification Queue -->
            <div class="dashboard-panel">
              <div class="dashboard-panel-header">
                <h3 class="dashboard-panel-title">Landlord Verifications</h3>
              </div>
              <div class="dashboard-panel-body">
                ${unverifiedLandlords.map(u => `
                  <div class="verification-item">
                    <div class="user-table-avatar" style="background:var(--gradient-lavender)">${u.avatar}</div>
                    <div class="verification-info">
                      <div class="verification-name">${u.fullName}</div>
                      <div class="verification-detail">Landlord • ${u.propertiesOwned?.length || 0} properties</div>
                    </div>
                    <div class="verification-actions">
                      <button class="btn btn-primary btn-sm" onclick="AdminDashboard.verifyUser('${u.id}')">✓ Verify</button>
                      <button class="btn btn-ghost btn-sm" onclick="AdminDashboard.viewDocs('${u.id}', '${u.fullName}')">📄 View Docs</button>
                      <button class="btn btn-ghost btn-sm" onclick="AdminDashboard.removeUser('${u.id}')">✕</button>
                    </div>
                  </div>
                `).join('')}
                ${unverifiedLandlords.length === 0 ? '<div style="padding:2rem;text-align:center;color:var(--text-muted)">Queue is empty ✅</div>' : ''}
              </div>
            </div>
          </div>

          <!-- User Management Table -->
          <div class="dashboard-panel full-width" style="grid-column:1/-1;margin-top:var(--space-6)">
            <div class="dashboard-panel-header">
              <h3 class="dashboard-panel-title">User Management</h3>
              <div style="display:flex;gap:var(--space-3)">
                <input type="text" class="form-input" placeholder="Search users..." style="width:220px" oninput="AdminDashboard.filterUsers(this.value)" id="admin-user-search" />
              </div>
            </div>
            <div class="dashboard-panel-body" style="padding:0" id="admin-users-table">
              ${this.renderUsersTable(USERS_DATA)}
            </div>
          </div>

          <!-- Listing Approvals -->
          <div class="dashboard-panel full-width" style="grid-column:1/-1;margin-top:var(--space-6)">
            <div class="dashboard-panel-header">
              <h3 class="dashboard-panel-title">Unverified Listings</h3>
              <span class="badge badge-amber">${unverifiedListings.length} pending</span>
            </div>
            <div class="dashboard-panel-body" style="padding:0">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Property</th>
                    <th>Landlord</th>
                    <th>Price</th>
                    <th>Type</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${unverifiedListings.map(p => {
                    const landlord = USERS_DATA.find(u => u.id === p.landlordId);
                    return `
                      <tr>
                        <td><span style="color:var(--text-primary);font-weight:500">${p.title}</span></td>
                        <td>${landlord ? landlord.fullName : 'Unknown'}</td>
                        <td>₱${p.price.toLocaleString()}/mo</td>
                        <td><span class="badge badge-secondary">${p.type}</span></td>
                        <td>
                          <div class="user-table-actions">
                            ${p.certificate ? `<button class="btn btn-ghost btn-sm" onclick="AdminDashboard.viewCert('${p.id}')">📜 View Cert</button>` : ''}
                            <button class="btn btn-primary btn-sm" onclick="AdminDashboard.approveListing('${p.id}')">Approve</button>
                            <button class="btn btn-danger btn-sm" onclick="AdminDashboard.removeListing('${p.id}')">Remove</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                  ${unverifiedListings.length === 0 ? '<tr><td colspan="5" style="text-align:center;padding:2rem;color:var(--text-muted)">All listings verified ✅</td></tr>' : ''}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  renderUsersTable(users) {
    return `
      <table class="data-table">
        <thead>
          <tr>
            <th>User</th>
            <th>Role</th>
            <th>Status</th>
            <th>Joined</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${users.filter(u => u.role !== 'admin').map(u => `
            <tr>
              <td>
                <div class="user-table-user">
                  <div class="user-table-avatar" style="background:${u.role === 'tenant' ? 'var(--gradient-primary)' : 'var(--gradient-lavender)'}">${u.avatar || '??'}</div>
                  <div>
                    <div class="user-table-name">${u.fullName}</div>
                    <div class="user-table-email">${u.email}</div>
                  </div>
                </div>
              </td>
              <td><span class="badge ${u.role === 'tenant' ? 'badge-primary' : 'badge-secondary'}">${u.role}</span></td>
              <td>${u.deactivated ? '<span class="badge badge-secondary">Deleted</span>' : u.banned ? '<span class="badge badge-suspended" title="' + escapeHtml(u.bannedReason || '') + '">Suspended</span>' : u.verified ? '<span class="badge badge-verified">Verified</span>' : '<span class="badge badge-amber">Unverified</span>'}</td>
              <td>${u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'N/A'}</td>
              <td>
                <div class="user-table-actions">
                  ${u.deactivated ? '' : u.banned
                    ? `<button class="btn btn-secondary btn-sm" onclick="AdminDashboard.unbanUser('${u.id}')">Restore</button>`
                    : `<button class="btn btn-ghost btn-sm" style="color:var(--rose)" onclick="AdminDashboard.banUser('${u.id}')">Suspend</button>`}
                  ${!u.verified && !u.deactivated ? `<button class="btn btn-primary btn-sm" onclick="AdminDashboard.verifyUser('${u.id}')">Verify</button>` : ''}
                  <button class="btn btn-ghost btn-sm" onclick="AdminDashboard.viewDocs('${u.id}', '${u.fullName}')">📄 View Docs</button>
                  <button class="btn btn-ghost btn-sm" style="color:var(--accent-coral)" onclick="AdminDashboard.removeUser('${u.id}')">Remove</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  },

  filterUsers(query) {
    const filtered = USERS_DATA.filter(u =>
      u.fullName.toLowerCase().includes(query.toLowerCase()) ||
      u.email.toLowerCase().includes(query.toLowerCase()) ||
      u.role.toLowerCase().includes(query.toLowerCase())
    );
    document.getElementById('admin-users-table').innerHTML = this.renderUsersTable(filtered);
  },

  async verifyUser(userId) {
    try {
      await API.put(`/users/${userId}/verify`);
      Toast.success('User Verified', `User has been verified successfully`);
      Router.refresh();
    } catch (e) {
      Toast.error('Verification Failed', e.message);
    }
  },

  async viewDocs(userId, userName) {
    try {
      const docs = await API.get(`/users/${userId}/documents`);
      if (!docs || docs.length === 0) {
        Toast.warning('No Documents', `${userName} has not uploaded any verification documents yet.`);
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

      Modal.show(`Documents for ${userName}`, `
        <div style="max-height: 400px; overflow-y: auto; padding-right: var(--space-2)">
          ${docsHtml}
        </div>
        <div style="margin-top: var(--space-4); display: flex; gap: var(--space-3);">
          <button class="btn btn-primary w-full" onclick="AdminDashboard.verifyUser('${userId}'); Modal.close()">✓ Approve User</button>
        </div>
      `);
    } catch (e) {
      Toast.error('Error', 'Failed to fetch documents: ' + e.message);
    }
  },

  removeUser(userId) {
    Modal.confirm('Remove User', 'Are you sure you want to remove this user? This action cannot be undone.', async () => {
      try {
        await API.delete(`/users/${userId}`);
        Toast.success('User Removed', `User has been removed from the system`);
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

    Modal.show(`Certificate: ${p.title}`, `
      <div style="text-align:center;margin-bottom:var(--space-4)">
        ${certHtml}
      </div>
      <button class="btn btn-primary w-full" onclick="AdminDashboard.approveListing('${propId}'); Modal.close()">✓ Approve Listing</button>
    `);
  },

  async approveListing(propId) {
    try {
      await API.put(`/properties/${propId}`, { verified: 1 });
      Toast.success('Listing Approved', `Property is now verified`);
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
    return `
      <div class="dashboard-layout">
        ${Sidebar.render('sidebar', 'admin')}
        <div class="dashboard-main">
          <div class="dashboard-page-header">
            <div>
              <h1 class="dashboard-page-title">Reports</h1>
              <p class="dashboard-page-subtitle">Listings and people that users flagged. Hiding or suspending closes every open report about them.</p>
            </div>
          </div>
          <div class="chips" role="group" aria-label="Show" style="margin-bottom:18px">
            <button class="chip" aria-pressed="${this.reportsView === 'open'}" onclick="AdminDashboard.showReports('open')">Open${this.openReports ? ` (${this.openReports})` : ''}</button>
            <button class="chip" aria-pressed="${this.reportsView === 'closed'}" onclick="AdminDashboard.showReports('closed')">Closed</button>
          </div>
          ${failed ? `<div class="home-empty"><p>${escapeHtml(failed)}</p></div>` : ''}
          ${!failed && !reports.length ? `<div class="home-empty"><h2>${this.reportsView === 'open' ? 'Nothing to review' : 'No closed reports yet'}</h2>
            <p>${this.reportsView === 'open' ? 'New reports show up here, and you get a notification for each one.' : ''}</p></div>` : ''}
          <ul class="report-list">${reports.map(r => this.reportItem(r, when)).join('')}</ul>
        </div>
      </div>`;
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

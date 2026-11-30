// Applications & tenancies — from applying, to living there, to moving out
const ApplicationsPage = {
  currentFilter: 'Current',

  // How each status reads, and which group it belongs to
  STATUS: {
    'Pending':    { label: 'Waiting for landlord', tone: 'amber',     group: 'Pending' },
    'Accepted':   { label: 'Contract to sign',     tone: 'amber',     group: 'Current' },
    'Approved':   { label: 'Renting',              tone: 'primary',   group: 'Current' },
    'Moving Out': { label: 'Moving out',           tone: 'amber',     group: 'Current' },
    'Ended':      { label: 'Moved out',            tone: 'secondary', group: 'Past' },
    'Rejected':   { label: 'Not accepted',         tone: 'coral',     group: 'Past' },
    'Withdrawn':  { label: 'Withdrawn',            tone: 'secondary', group: 'Past' },
  },

  fmtDate(d) {
    if (!d) return '';
    const iso = d.length === 10 ? d + 'T00:00:00' : d;
    return new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
  },

  render() {
    const user = Auth.getCurrentUser();
    if (!user) return '';
    const isTenant = user.role === 'tenant';
    const apps = (isTenant
      ? APPLICATIONS_DATA.filter(a => a.tenantId === user.id)
      : APPLICATIONS_DATA.filter(a => a.landlordId === user.id))
      .sort((a, b) => new Date(b.updatedAt || b.submittedAt) - new Date(a.updatedAt || a.submittedAt));

    const groupOf = a => (this.STATUS[a.status] || this.STATUS.Pending).group;
    const counts = { Pending: 0, Current: 0, Past: 0 };
    apps.forEach(a => counts[groupOf(a)]++);
    if (!counts[this.currentFilter] && this._autoPicked !== true) {
      this.currentFilter = counts.Current ? 'Current' : counts.Pending ? 'Pending' : 'Past';
      this._autoPicked = true;
    }
    const shown = apps.filter(a => groupOf(a) === this.currentFilter);
    const labels = isTenant
      ? { Pending: 'Applied', Current: 'Your room', Past: 'Past' }
      : { Pending: 'To review', Current: 'Tenants', Past: 'Past' };

    return `
      <div class="applications-page page-transition">
        <div class="dashboard-page-header">
          <div>
            <h1 class="dashboard-page-title">${isTenant ? 'Applications and your room' : 'Applications and tenants'}</h1>
            <p class="dashboard-page-subtitle">${isTenant ? 'Track applications, and give notice when you move out.' : 'Review applicants, and confirm when tenants move out.'}</p>
          </div>
        </div>
        <div class="type-chips" role="group" aria-label="Show" style="margin-bottom:var(--space-6)">
          ${['Pending', 'Current', 'Past'].map(f => `
            <button class="chip" aria-pressed="${this.currentFilter === f}" onclick="ApplicationsPage.filterBy('${f}')">${labels[f]} (${counts[f]})</button>
          `).join('')}
        </div>
        <div id="applications-list" style="display:flex;flex-direction:column;gap:12px">
          ${shown.map(app => this.renderCard(app, user, isTenant)).join('')}
          ${shown.length === 0 ? this.emptyState(isTenant) : ''}
        </div>
      </div>`;
  },

  emptyState(isTenant) {
    const msg = {
      Pending: isTenant ? ['No pending applications', 'Find a room and apply. Landlords usually reply within a few days.'] : ['Nothing to review', 'New applications for your rooms show up here.'],
      Current: isTenant ? ["You're not renting yet", 'Once a landlord accepts you, your room shows up here.'] : ['No tenants right now', 'Accepted applicants show up here once they move in.'],
      Past: ['Nothing here yet', 'Finished, withdrawn and declined applications are kept here.'],
    }[this.currentFilter];
    return `<div class="empty-state"><h3>${msg[0]}</h3><p>${msg[1]}</p>
      ${isTenant && this.currentFilter !== 'Past' ? '<button class="btn btn-primary" style="margin-top:14px" onclick="Router.navigate(\'/properties\')">Find a room</button>' : ''}</div>`;
  },

  renderCard(app, user, isTenant) {
    const property = app.property || PROPERTIES_DATA.find(p => p.id === app.propertyId);
    const other = USERS_DATA.find(u => u.id === (isTenant ? app.landlordId : app.tenantId)) || (isTenant ? null : app.tenant);
    const signed = app.status === 'Accepted' && app.contract && app.contract.status === 'signed';
    const fee = signed ? Lease.feeBill(app.tenantId, app.propertyId) : null;
    const st = signed ? { label: isTenant ? 'Pay service fee' : 'Signed, confirming', tone: 'amber' } : (this.STATUS[app.status] || { label: app.status, tone: 'secondary' });
    const otherName = other ? escapeHtml(other.fullName) : (isTenant ? 'Landlord' : 'Applicant');
    const first = other ? escapeHtml(other.fullName.split(' ')[0]) : '';

    const dates = [];
    if (app.leaseMonths) dates.push(`${Lease.label(app.leaseMonths)} lease`);
    if (app.status === 'Pending') dates.push(`Applied ${this.fmtDate(app.submittedAt)}`);
    if (app.status === 'Pending' && app.desiredMoveIn) dates.push(`Wants to move in ${this.fmtDate(app.desiredMoveIn)}`);
    if (app.status === 'Accepted' && app.moveInDate) dates.push(`Move-in ${this.fmtDate(app.moveInDate)}`);
    if (app.contract && app.contract.endDate && ['Approved', 'Moving Out'].includes(app.status)) dates.push(`Lease ends ${this.fmtDate(app.contract.endDate)}`);
    if (app.moveInDate && ['Approved', 'Moving Out', 'Ended'].includes(app.status)) dates.push(`Move-in ${this.fmtDate(app.moveInDate)}`);
    if (app.moveOutDate && ['Moving Out', 'Ended'].includes(app.status)) dates.push(`Move-out ${this.fmtDate(app.moveOutDate)}`);

    let note = '';
    if (signed) {
      note = isTenant
        ? (fee && fee.status === 'Pending Verification' ? "You signed. We're checking your service fee receipt." : `You signed. Pay the one-time ₱${fee ? fee.amount : Lease.fee()} RoomMe service fee to confirm your room.`)
        : `${first || 'The student'} signed. RoomMe confirms the tenancy once their service fee is in.`;
    } else if (app.status === 'Accepted') {
      note = isTenant
        ? `${otherName} accepted you. Read and sign the contract to confirm. You don't pay anything until you sign.`
        : `Waiting for ${first || 'the student'} to sign the contract. The slot is held for them.`;
    }
    if (app.status === 'Moving Out') {
      const byMe = app.noticeBy === user.id;
      note = byMe
        ? `You gave notice. ${isTenant ? `${first || 'Your landlord'} confirms once you've moved out.` : 'Confirm once they\'ve moved out.'}`
        : `${otherName} gave notice to end the tenancy on ${this.fmtDate(app.moveOutDate)}.`;
    }

    const btn = (cls, label, js) => `<button class="btn ${cls} btn-sm" onclick="${js}">${label}</button>`;
    const actions = [];
    if (app.status === 'Pending' && !isTenant) {
      actions.push(btn('btn-primary', 'Accept', `ApplicationsPage.accept('${app.id}')`));
      actions.push(btn('btn-secondary', 'Decline', `ApplicationsPage.update('${app.id}','Rejected')`));
    }
    if (app.status === 'Pending' && isTenant) actions.push(btn('btn-secondary', 'Withdraw', `ApplicationsPage.withdraw('${app.id}')`));
    if (app.status === 'Accepted' && isTenant && !signed) actions.push(btn('btn-primary', 'Review and sign contract', `Router.navigate('/contract/${app.id}')`));
    if (signed && isTenant && fee && fee.status !== 'Pending Verification') actions.push(btn('btn-primary', `Pay ₱${fee.amount}`, `PaymentsPage.payNow('${fee.id}')`));
    if (signed) actions.push(btn('btn-ghost', 'Contract', `Router.navigate('/contract/${app.id}')`));
    if (app.status === 'Accepted' && !isTenant && !signed) {
      actions.push(btn('btn-secondary', 'View contract', `Router.navigate('/contract/${app.id}')`));
      actions.push(btn('btn-ghost', 'Take back offer', `ApplicationsPage.withdrawOffer('${app.id}')`));
    }
    if (app.contract && app.contract.status === 'signed') actions.push(btn('btn-ghost', 'Contract', `Router.navigate('/contract/${app.id}')`));
    if (app.status === 'Approved') actions.push(btn('btn-secondary', isTenant ? 'Give move-out notice' : 'End tenancy', `ApplicationsPage.moveOut('${app.id}')`));
    if (app.status === 'Moving Out' && app.noticeBy === user.id) actions.push(btn('btn-secondary', 'Cancel notice', `ApplicationsPage.cancelNotice('${app.id}')`));
    if (['Approved', 'Moving Out'].includes(app.status) && !isTenant) actions.push(btn('btn-primary', 'Confirm moved out', `ApplicationsPage.confirmEnd('${app.id}')`));
    if (isTenant && ['Ended', 'Rejected', 'Withdrawn'].includes(app.status)) actions.push(btn('btn-ghost', 'Apply again', `Router.navigate('/property/${app.propertyId}')`));
    if (other && !other.deactivated) actions.push(btn('btn-ghost', `Message ${first}`, `ApplicationsPage.messageUser('${isTenant ? app.landlordId : app.tenantId}')`));

    return `
      <article class="glass-card" data-status="${app.status}" style="display:flex;gap:18px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap">
        <div style="min-width:0;flex:1 1 320px">
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <h3 style="font-size:1.08rem;font-weight:700">${property ? escapeHtml(property.title) : 'Room'}</h3>
            <span class="badge badge-${st.tone}">${st.label}</span>
          </div>
          <p style="color:var(--ink-2);margin-top:4px">${isTenant ? 'Landlord' : 'Student'}: ${other && !other.deactivated ? `<a class="person-link" href="#/user/${other.id}">${otherName}</a>` : otherName}${!isTenant && other && other.university ? `, ${escapeHtml(other.university)}` : ''}</p>
          ${dates.length ? `<p style="color:var(--muted);font-size:0.9rem;margin-top:4px">${dates.join('&ensp;/&ensp;')}</p>` : ''}
          ${note ? `<p style="margin-top:10px;background:var(--mango-soft);color:#5E4300;border-radius:8px;padding:8px 12px;font-size:0.92rem">${note}</p>` : ''}
          ${app.message && app.status === 'Pending' ? `<p style="margin-top:10px;color:var(--ink-2);font-size:0.93rem">“${escapeHtml(app.message.slice(0, 160))}${app.message.length > 160 ? '…' : ''}”</p>` : ''}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          ${actions.join('')}
          ${property ? btn('btn-ghost', 'View room', `Router.navigate('/property/${app.propertyId}')`) : ''}
        </div>
      </article>`;
  },

  filterBy(group) {
    this.currentFilter = group;
    this._autoPicked = true;
    Router.refresh();
  },

  async run(promise, okTitle, okText) {
    try {
      await promise;
      Toast.success(okTitle, okText);
      Router.refresh();
    } catch (e) {
      Toast.error("That didn't work", e.message);
    }
  },

  update(appId, status) {
    if (status === 'Approved' || status === 'Accepted') return this.accept(appId);
    Modal.confirm('Decline this application?', 'The student is told it wasn\'t accepted. They can apply again later.', () =>
      this.run(API.put(`/applications/${appId}`, { status }), 'Application declined', 'The student was notified.'), 'Decline', true);
  },

  // Landlord accepts: confirm the move-in date and term, add any terms, and sign
  accept(appId) {
    const app = APPLICATIONS_DATA.find(a => a.id === appId);
    if (!app) return;
    const user = Auth.getCurrentUser();
    const property = PROPERTIES_DATA.find(p => p.id === app.propertyId) || app.property || {};
    const student = USERS_DATA.find(u => u.id === app.tenantId) || app.tenant || {};
    const terms = property.leaseTerms || Lease.TERMS;
    const term = app.leaseMonths && terms.includes(app.leaseMonths) ? app.leaseMonths : terms[terms.length - 1];
    const moveIn = app.desiredMoveIn && app.desiredMoveIn >= Lease.addDays(0) ? app.desiredMoveIn : Lease.addDays(7);
    const rent = Number(property.price) || 0;
    Modal.show(`Accept ${escapeHtml(student.fullName || 'this student')}`, `
      <form onsubmit="event.preventDefault(); ApplicationsPage.sendContract('${appId}')" class="accept-form">
        <p class="accept-intro">RoomMe writes the contract from your listing. You sign it now, then ${escapeHtml((student.fullName || 'the student').split(' ')[0])} reads and signs it. Nothing is due until they sign.</p>
        <div class="accept-grid">
          <div class="form-group">
            <label class="form-label" for="acc-movein">Move-in date</label>
            <input class="form-input" type="date" id="acc-movein" min="${Lease.addDays(0)}" max="${Lease.addDays(180)}" value="${moveIn}" required />
            ${app.desiredMoveIn ? `<small class="pf-help">They asked for ${this.fmtDate(app.desiredMoveIn)}.</small>` : ''}
          </div>
          <fieldset class="form-group">
            <legend class="form-label">Lease</legend>
            <div class="lease-choices">${terms.map(t => `<label class="lease-choice"><input type="radio" name="acc-lease" value="${t}" ${t === term ? 'checked' : ''} /><span>${Lease.label(t)}</span></label>`).join('')}</div>
            ${app.leaseMonths ? `<small class="pf-help">They asked for ${Lease.label(app.leaseMonths)}.</small>` : ''}
          </fieldset>
        </div>
        <dl class="movein">
          <div><dt>Monthly rent</dt><dd>₱${rent.toLocaleString()}</dd></div>
          <div><dt>Due on move-in (1 month advance + 2 months deposit)</dt><dd>₱${(rent * 3).toLocaleString()}</dd></div>
        </dl>
        <div class="form-group">
          <label class="form-label" for="acc-extra">Extra terms <span class="report-optional">(optional)</span></label>
          <textarea class="form-textarea" id="acc-extra" rows="3" maxlength="2000" placeholder="e.g. Electricity is billed separately from the sub-meter. No cooking inside the room."></textarea>
          <small class="pf-help">Your listing's house rules are already included.</small>
        </div>
        <div class="form-group">
          <label class="form-label" for="acc-sign">Sign by typing your full name</label>
          <input class="form-input sign-input" id="acc-sign" required autocomplete="off" placeholder="${escapeHtml(user.fullName)}" />
        </div>
        <button class="btn btn-primary" type="submit" id="acc-send">Sign and send contract</button>
      </form>`);
  },

  async sendContract(appId) {
    const btn = document.getElementById('acc-send');
    const lease = document.querySelector('input[name="acc-lease"]:checked');
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      await API.put(`/applications/${appId}`, {
        status: 'Accepted',
        moveInDate: document.getElementById('acc-movein').value,
        leaseMonths: lease ? Number(lease.value) : undefined,
        extraTerms: document.getElementById('acc-extra').value,
        signature: document.getElementById('acc-sign').value,
      });
      Modal.close();
      Toast.success('Contract sent', "The student was notified. You'll get a notification when they sign.");
      Router.refresh();
    } catch (e) {
      Toast.error("Contract not sent", e.message);
      btn.disabled = false; btn.textContent = 'Sign and send contract';
    }
  },

  withdrawOffer(appId) {
    Modal.confirm('Take back this offer?', "The contract is cancelled before they sign, the student is told, and the slot opens again.", () =>
      this.run(API.post(`/applications/${appId}/withdraw-offer`, {}), 'Offer taken back', 'The slot is open again.'), 'Take back offer', true);
  },

  withdraw(appId) {
    Modal.confirm('Withdraw application?', 'The landlord will no longer see it. You can apply again later.', () =>
      this.run(API.delete(`/applications/${appId}`), 'Application withdrawn', 'You can apply again any time.'), 'Withdraw', true);
  },

  moveOut(appId) {
    const user = Auth.getCurrentUser();
    const isTenant = user.role === 'tenant';
    const minDate = new Date().toISOString().slice(0, 10);
    const suggested = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const app = APPLICATIONS_DATA.find(a => a.id === appId);
    const leaseEnd = app && app.contract && app.contract.endDate;
    const early = leaseEnd && leaseEnd > suggested;
    Modal.show(isTenant ? 'Give move-out notice' : 'End this tenancy', `
      <form onsubmit="event.preventDefault(); ApplicationsPage.submitMoveOut('${appId}')" style="display:flex;flex-direction:column;gap:16px">
        ${early ? `<p class="lease-warning"><strong>The contract runs until ${this.fmtDate(leaseEnd)}.</strong> Ending earlier breaks the lease. Check the early move-out terms in the <a href="#/contract/${appId}" onclick="Modal.close()">contract</a> and agree on it in Messages first.</p>` : ''}
        <p style="color:var(--ink-2)">${isTenant
          ? 'Pick your last day in the room. Your landlord is notified, and rent after that day is cancelled. Most landlords expect 30 days\' notice.'
          : 'Pick the tenant\'s last day. They\'re notified straight away, and rent after that day is cancelled.'}</p>
        <div class="form-group">
          <label class="form-label" for="moveout-date">Last day</label>
          <input class="form-input" type="date" id="moveout-date" min="${minDate}" value="${suggested}" required />
        </div>
        <button type="submit" class="btn btn-primary" id="moveout-submit">${isTenant ? 'Send notice' : 'Set move-out date'}</button>
      </form>`);
  },

  async submitMoveOut(appId) {
    const date = document.getElementById('moveout-date').value;
    const btn = document.getElementById('moveout-submit');
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
    try {
      await API.post(`/applications/${appId}/move-out`, { date });
      Modal.close();
      Toast.success('Notice sent', `Move-out set for ${this.fmtDate(date)}.`);
      Router.refresh();
    } catch (e) {
      Toast.error('Notice not sent', e.message);
      if (btn) { btn.disabled = false; btn.textContent = 'Try again'; }
    }
  },

  cancelNotice(appId) {
    Modal.confirm('Cancel move-out notice?', 'The tenancy continues as before, and monthly rent resumes.', () =>
      this.run(API.post(`/applications/${appId}/cancel-move-out`, {}), 'Notice cancelled', 'The tenancy continues.'), 'Cancel notice');
  },

  confirmEnd(appId) {
    Modal.confirm('Confirm they have moved out?', 'This ends the tenancy, frees up the slot for new applicants, and cancels any rent after their last day. Settle the deposit with them in Messages.', () =>
      this.run(API.post(`/applications/${appId}/end`, {}), 'Tenancy ended', 'The slot is open for new applicants again.'), 'Confirm moved out');
  },

  async messageUser(userId) {
    try {
      const res = await API.post('/messages/conversations', { otherUserId: userId });
      MessagesPage.activeConversation = res.conversationId;
      Router.navigate('/messages');
    } catch (e) {
      Toast.error('Error', 'Could not start conversation: ' + e.message);
    }
  }
};

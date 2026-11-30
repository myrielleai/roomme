// Home after logging in: only what needs you, with the actions right there.
const Home = {
  peso: n => '₱' + Number(n || 0).toLocaleString(),

  date(d, withYear) {
    if (!d) return '';
    const iso = d.length === 10 ? d + 'T00:00:00' : d;
    return new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) });
  },

  firstName(u) {
    return u && u.fullName ? escapeHtml(u.fullName.split(' ')[0]) : '';
  },

  row({ title, meta, actions = '', tone = '' }) {
    return `<li class="todo ${tone}">
      <div class="todo-main"><div class="todo-title">${title}</div>${meta ? `<div class="todo-meta">${meta}</div>` : ''}</div>
      <div class="todo-actions">${actions}</div>
    </li>`;
  },

  btn(label, js, kind = 'btn-secondary') {
    return `<button class="btn ${kind} btn-sm" onclick="${js}">${label}</button>`;
  },

  // ─── Student ──────────────────────────────────────────────────────────────
  tenant() {
    const user = Auth.getCurrentUser();
    const apps = APPLICATIONS_DATA.filter(a => a.tenantId === user.id);
    const tenancy = apps.find(a => a.status === 'Approved' || a.status === 'Moving Out');
    const pendingApps = apps.filter(a => a.status === 'Pending');
    const offer = apps.find(a => a.status === 'Accepted'); // contract waiting for their signature
    const payments = PAYMENTS_DATA.filter(p => p.tenantId === user.id);
    const unpaid = payments
      .filter(p => ['Overdue', 'Pending', 'Rejected'].includes(p.status))
      .sort((a, b) => (a.status === 'Overdue' ? -1 : 0) - (b.status === 'Overdue' ? -1 : 0) || String(a.dueDate).localeCompare(String(b.dueDate)));
    const waiting = payments.filter(p => p.status === 'Pending Verification');
    const repairs = MAINTENANCE_DATA.filter(m => m.tenantId === user.id && ['Pending', 'In Progress'].includes(m.status));
    const saved = typeof FavoritesPage !== 'undefined' ? (FavoritesPage.getUserFavorites() || []).filter(Boolean).slice(0, 3) : [];

    // To-do list
    const todos = [];
    apps.filter(a => a.status === 'Accepted').forEach(a => {
      const room = PROPERTIES_DATA.find(p => p.id === a.propertyId);
      todos.push(this.row({
        tone: 'is-urgent',
        title: `You got ${room ? escapeHtml(room.title) : 'the room'}! Sign your contract`,
        meta: `${a.leaseMonths ? Lease.label(a.leaseMonths) + ' lease, ' : ''}move-in ${this.date(a.moveInDate, true)}`,
        actions: this.btn('Review and sign', `Router.navigate('/contract/${a.id}')`, 'btn-primary'),
      }));
    });
    unpaid.forEach(p => {
      const overdue = p.status === 'Overdue';
      todos.push(this.row({
        tone: overdue ? 'is-urgent' : '',
        title: `${this.peso(p.amount)} ${escapeHtml(this.payLabel(p.month))}${overdue ? ' is overdue' : p.status === 'Rejected' ? ': receipt not accepted' : ''}`,
        meta: `${overdue ? 'Was due' : 'Due'} ${this.date(p.dueDate, true)}`,
        actions: this.btn(p.status === 'Rejected' ? 'Send a new receipt' : 'Pay', `PaymentsPage.payNow('${p.id}')`, 'btn-primary'),
      }));
    });
    waiting.forEach(p => todos.push(this.row({
      title: `${this.peso(p.amount)} ${escapeHtml(this.payLabel(p.month))}`,
      meta: 'Receipt sent. Waiting for your landlord to confirm.',
    })));
    repairs.forEach(m => todos.push(this.row({
      title: escapeHtml(m.title),
      meta: m.status === 'Pending' ? 'Repair request sent, not started yet' : 'Repair in progress',
      actions: this.btn('Details', `Router.navigate('/maintenance')`, 'btn-ghost'),
    })));

    return `
      <div class="rm-wrap home">
        <header class="home-head">
          <h1>Hi, ${this.firstName(user)}</h1>
          ${!tenancy && !offer ? `<button class="btn btn-primary" onclick="Router.navigate('/properties')">Find a room</button>` : ''}
        </header>

        ${tenancy ? this.yourRoom(tenancy, user, unpaid[0]) : offer ? '' : this.noRoom(pendingApps)}

        ${todos.length ? `
        <section class="home-block">
          <h2>To do</h2>
          <ul class="todo-list">${todos.join('')}</ul>
        </section>` : tenancy ? `<p class="all-clear">Nothing to pay or follow up right now.</p>` : ''}

        ${pendingApps.length && tenancy ? `
        <section class="home-block">
          <div class="home-block-head"><h2>Applications</h2><a href="#/applications">See all</a></div>
          <ul class="todo-list">${pendingApps.map(a => this.row({
            title: escapeHtml((a.property && a.property.title) || 'Room'),
            meta: `Waiting for the landlord since ${this.date(a.submittedAt)}`,
          })).join('')}</ul>
        </section>` : ''}

        ${saved.length ? `
        <section class="home-block">
          <div class="home-block-head"><h2>Saved rooms</h2><a href="#/favorites">See all</a></div>
          <div class="listing-grid">${saved.map(p => PropertiesListPage.renderPropertyCard(p, 0, true)).join('')}</div>
        </section>` : ''}
      </div>`;
  },

  payLabel(month) {
    const m = String(month || '');
    if (m.startsWith('Rent for ')) return 'rent for ' + m.slice(9);
    if (/^\w+ \d{4}$/.test(m)) return 'rent for ' + m;
    return m.toLowerCase().replace('1st month advance', 'advance').replace('security deposit (pt 1)', 'deposit, part 1').replace('security deposit (pt 2)', 'deposit, part 2');
  },

  yourRoom(t, user, nextBill) {
    const p = PROPERTIES_DATA.find(x => x.id === t.propertyId) || t.property || {};
    const landlord = USERS_DATA.find(u => u.id === t.landlordId);
    const photo = p.photos && p.photos[0] ? API.fileUrl(p.photos[0]) : '';
    const moving = t.status === 'Moving Out';
    return `
      <section class="your-room">
        <div class="yr-photo" style="${photo ? `background-image:url('${escapeHtml(photo)}')` : ''}"></div>
        <div class="yr-body">
          <div class="yr-label">Your room</div>
          <h2><a href="#/property/${t.propertyId}">${escapeHtml(p.title || 'Your room')}</a></h2>
          <p class="yr-meta">${landlord ? `Landlord: ${escapeHtml(landlord.fullName)}` : ''}${t.moveInDate ? `&ensp;/&ensp;Moved in ${this.date(t.moveInDate, true)}` : ''}</p>
          ${moving ? `<p class="yr-note">Moving out on ${this.date(t.moveOutDate, true)}. ${t.noticeBy === user.id ? 'Your landlord confirms once you\'ve left.' : 'Your landlord set this date.'}</p>` : ''}
          ${nextBill ? `
            <div class="yr-bill ${nextBill.status === 'Overdue' ? 'is-urgent' : ''}">
              <div><div class="yr-bill-amt">${this.peso(nextBill.amount)}</div>
                <div class="yr-bill-meta">${escapeHtml(this.payLabel(nextBill.month))}, ${nextBill.status === 'Overdue' ? 'overdue since' : 'due'} ${this.date(nextBill.dueDate)}</div></div>
              <button class="btn btn-primary" onclick="PaymentsPage.payNow('${nextBill.id}')">Pay rent</button>
            </div>` : `<p class="yr-paid">You're paid up.</p>`}
          <div class="yr-actions">
            ${this.btn('Report a problem', 'MaintenancePage.showNewRequest()')}
            ${landlord ? this.btn(`Message ${this.firstName(landlord)}`, `ApplicationsPage.messageUser('${t.landlordId}')`) : ''}
            ${moving
              ? (t.noticeBy === user.id ? this.btn('Cancel move-out', `ApplicationsPage.cancelNotice('${t.id}')`, 'btn-ghost') : '')
              : this.btn('Move out…', `ApplicationsPage.moveOut('${t.id}')`, 'btn-ghost')}
          </div>
        </div>
      </section>`;
  },

  noRoom(pendingApps) {
    if (pendingApps.length) {
      return `
        <section class="home-block">
          <div class="home-block-head"><h2>Your applications</h2><a href="#/applications">See all</a></div>
          <ul class="todo-list">${pendingApps.map(a => this.row({
            title: escapeHtml((a.property && a.property.title) || 'Room'),
            meta: `Sent ${this.date(a.submittedAt)}. The landlord usually replies in a few days.`,
            actions: this.btn('View room', `Router.navigate('/property/${a.propertyId}')`, 'btn-ghost'),
          })).join('')}</ul>
        </section>`;
    }
    const school = Geo.getSchool();
    return `
      <section class="home-empty">
        <h2>Let's find you a room${school ? ` near ${escapeHtml(school.short)}` : ''}.</h2>
        <p>Pick your campus and budget, then apply. Your room, rent and repairs will all show up here.</p>
        <button class="btn btn-primary btn-lg" onclick="Router.navigate('/properties')">Browse rooms</button>
      </section>`;
  },

  // ─── Landlord ─────────────────────────────────────────────────────────────
  landlord() {
    const user = Auth.getCurrentUser();
    const myRooms = PROPERTIES_DATA.filter(p => p.landlordId === user.id);
    const myIds = new Set(myRooms.map(p => p.id));
    const apps = APPLICATIONS_DATA.filter(a => a.landlordId === user.id || myIds.has(a.propertyId));
    const tenantName = id => { const u = USERS_DATA.find(x => x.id === id); return u ? escapeHtml(u.fullName) : 'A tenant'; };
    const roomTitle = id => { const r = PROPERTIES_DATA.find(x => x.id === id); return r ? escapeHtml(r.title) : 'your room'; };
    const payments = PAYMENTS_DATA.filter(p => p.landlordId === user.id);
    const repairs = MAINTENANCE_DATA.filter(m => myIds.has(m.propertyId) && ['Pending', 'In Progress'].includes(m.status));

    const items = [];
    apps.filter(a => a.status === 'Pending').forEach(a => items.push(this.row({
      title: `${tenantName(a.tenantId)} applied for ${roomTitle(a.propertyId)}`,
      meta: a.message ? `“${escapeHtml(a.message.slice(0, 90))}${a.message.length > 90 ? '…' : ''}”` : `Applied ${this.date(a.submittedAt)}`,
      actions: this.btn('Accept', `ApplicationsPage.accept('${a.id}')`, 'btn-primary') + this.btn('Decline', `ApplicationsPage.update('${a.id}','Rejected')`, 'btn-ghost'),
    })));
    payments.filter(p => p.status === 'Pending Verification').forEach(p => items.push(this.row({
      title: `${tenantName(p.tenantId)} sent ${this.peso(p.amount)} for ${escapeHtml(this.payLabel(p.month))}`,
      meta: `${roomTitle(p.propertyId)}${p.method ? `, by ${escapeHtml(p.method)}` : ''}`,
      actions: (p.proofUrl ? this.btn('See receipt', `PaymentsPage.viewProof('${p.id}')`, 'btn-ghost') : '')
        + this.btn('Confirm', `PaymentsPage.adminApprove('${p.id}')`, 'btn-primary') + this.btn('Reject', `PaymentsPage.adminReject('${p.id}')`, 'btn-ghost'),
    })));
    apps.filter(a => a.status === 'Moving Out').forEach(a => items.push(this.row({
      title: `${tenantName(a.tenantId)} moves out of ${roomTitle(a.propertyId)} on ${this.date(a.moveOutDate, true)}`,
      meta: 'Confirm once they\'ve left to open the slot again. Settle the deposit in Messages.',
      actions: this.btn('Confirm moved out', `ApplicationsPage.confirmEnd('${a.id}')`),
    })));
    repairs.forEach(m => items.push(this.row({
      title: `${escapeHtml(m.title)} at ${roomTitle(m.propertyId)}`,
      meta: `${m.status === 'Pending' ? 'New request' : 'In progress'} from ${tenantName(m.tenantId)}`,
      actions: m.status === 'Pending'
        ? this.btn('Start repair', `MaintenancePage.updateStatus('${m.id}','In Progress')`)
        : this.btn('Mark fixed', `MaintenancePage.updateStatus('${m.id}','Completed')`),
    })));
    payments.filter(p => p.status === 'Overdue').forEach(p => items.push(this.row({
      tone: 'is-urgent',
      title: `${tenantName(p.tenantId)}'s ${escapeHtml(this.payLabel(p.month))} is overdue`,
      meta: `${this.peso(p.amount)}, due ${this.date(p.dueDate, true)}`,
      actions: this.btn('Message', `ApplicationsPage.messageUser('${p.tenantId}')`, 'btn-ghost'),
    })));

    // Real money this month
    const ym = new Date().toISOString().slice(0, 7);
    const collected = payments.filter(p => p.status === 'Paid' && String(p.paidDate || '').startsWith(ym)).reduce((s, p) => s + Number(p.amount), 0);
    const stillDue = payments.filter(p => ['Pending', 'Overdue', 'Pending Verification'].includes(p.status) && String(p.dueDate || '').slice(0, 7) <= ym).reduce((s, p) => s + Number(p.amount), 0);

    return `
      <div class="rm-wrap home">
        <header class="home-head">
          <h1>Hi, ${this.firstName(user)}</h1>
          <button class="btn btn-primary" onclick="LandlordDashboard.showAddPropertyModal()">Add a listing</button>
        </header>

        <section class="home-block">
          <h2>${items.length ? `Needs your attention <span class="count">${items.length}</span>` : 'Needs your attention'}</h2>
          ${items.length ? `<ul class="todo-list">${items.join('')}</ul>` : `<p class="all-clear">You're all caught up. New applications, receipts and repair requests will show up here.</p>`}
        </section>

        <section class="home-money">
          <div><div class="hm-amt">${this.peso(collected)}</div><div class="hm-label">collected this month</div></div>
          <div><div class="hm-amt">${this.peso(stillDue)}</div><div class="hm-label">still due, including receipts to check</div></div>
          <a href="#/payments">All payments</a>
        </section>

        <section class="home-block">
          <div class="home-block-head"><h2>Your rooms</h2><a href="#/properties">Manage listings</a></div>
          ${myRooms.length ? `<ul class="room-rows">${myRooms.map(r => {
            const taken = Math.max(0, r.capacity - r.availableSlots);
            return `<li><a href="#/property/${r.id}">
              <span class="rr-title">${escapeHtml(r.title)}</span>
              <span class="rr-occ">${taken} of ${r.capacity} taken</span>
              <span class="rr-state ${r.hiddenByAdmin || r.listed === false ? 'is-hidden' : r.availableSlots === 0 ? 'is-full' : ''}">${r.hiddenByAdmin ? 'Hidden by RoomMe' : r.listed === false ? 'Hidden' : r.availableSlots === 0 ? 'Full' : `${r.availableSlots} open`}</span>
              <span class="rr-price">${this.peso(r.price)}<small>/mo</small></span>
            </a></li>`;
          }).join('')}</ul>` : `<div class="home-empty"><h2>List your first room.</h2><p>Add photos, a price and a pin on the map. Students near your campus will see how far you are.</p></div>`}
        </section>
      </div>`;
  },
};

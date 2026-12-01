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
    apps.filter(a => a.status === 'Accepted' && !(a.contract && a.contract.status === 'signed')).forEach(a => {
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
      meta: p.landlordId === 'roomme' ? 'Receipt sent. RoomMe is checking it.' : 'Receipt sent. Waiting for your landlord to confirm.',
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
    if (m === 'RoomMe service fee') return m;
    if (m.startsWith('Rent for ')) return 'rent for ' + m.slice(9);
    if (/^\w+ \d{4}$/.test(m)) return 'rent for ' + m;
    if (m.startsWith('Move-in payment')) return 'move-in payment (advance + deposit)';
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
  // The landlord board lives in js/pages/landlord-board.js
  landlord() {
    return LandlordBoard.render();
  },
};

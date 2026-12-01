// Landlord board: what a landlord sees right after logging in.
// Applications and repairs first, then money, then every listing with its controls.
const LandlordBoard = {
  appTab: 'new',       // new | offered | signed
  repTab: 'open',      // open | done
  listFilter: 'all',   // all | open | full | hidden
  listSearch: '',

  peso: n => '₱' + Number(n || 0).toLocaleString(),

  ago(d) {
    if (!d) return '';
    const mins = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
    if (mins < 60) return mins <= 1 ? 'just now' : `${mins} min ago`;
    const h = Math.round(mins / 60);
    if (h < 24) return `${h} hr${h > 1 ? 's' : ''} ago`;
    const days = Math.round(h / 24);
    if (days < 30) return `${days} day${days > 1 ? 's' : ''} ago`;
    return Home.date(d, true);
  },

  // Everything the board needs, computed once per render
  data() {
    const user = Auth.getCurrentUser();
    const rooms = PROPERTIES_DATA.filter(p => p.landlordId === user.id && !p.deleted);
    const ids = new Set(rooms.map(p => p.id));
    const apps = APPLICATIONS_DATA.filter(a => a.landlordId === user.id || ids.has(a.propertyId));
    const repairs = MAINTENANCE_DATA.filter(m => ids.has(m.propertyId));
    const payments = PAYMENTS_DATA.filter(p => p.landlordId === user.id);
    const signed = a => a.contract && a.contract.status === 'signed';
    return {
      user, rooms, apps, repairs, payments,
      newApps: apps.filter(a => a.status === 'Pending'),
      offered: apps.filter(a => a.status === 'Accepted' && !signed(a)),
      signedApps: apps.filter(a => a.status === 'Accepted' && signed(a)),
      openRepairs: repairs.filter(m => ['Pending', 'In Progress'].includes(m.status))
        .sort((a, b) => this.prio(b) - this.prio(a) || String(a.createdAt).localeCompare(String(b.createdAt))),
      doneRepairs: repairs.filter(m => m.status === 'Completed')
        .sort((a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt))).slice(0, 8),
    };
  },

  prio(m) { return { High: 3, Medium: 2, Low: 1 }[m.priority] || 2; },

  person(id) { return USERS_DATA.find(u => u.id === id) || null; },
  roomOf(id) { return PROPERTIES_DATA.find(r => r.id === id) || null; },

  render() {
    const d = this.data();
    const { user, rooms, payments } = d;
    const totalSlots = rooms.reduce((s, r) => s + Number(r.capacity || 0), 0);
    const taken = rooms.reduce((s, r) => s + Math.max(0, r.capacity - r.availableSlots), 0);
    const occ = totalSlots ? Math.round((taken / totalSlots) * 100) : 0;
    const ym = LandlordPayments.ym();
    const collected = payments.filter(p => p.status === 'Paid' && String(p.paidDate || '').startsWith(ym)).reduce((s, p) => s + Number(p.amount), 0);
    const stillDue = payments.filter(p => ['Pending', 'Overdue', 'Pending Verification'].includes(p.status) && String(p.dueDate || '').slice(0, 7) <= ym).reduce((s, p) => s + Number(p.amount), 0);
    const urgent = d.openRepairs.filter(m => m.priority === 'High' && m.status === 'Pending').length;
    const today = new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' });
    const others = this.otherItems(d);

    return `
      <div class="rm-wrap home lb">
        <header class="home-head lb-head">
          <div>
            <h1>Hi, ${Home.firstName(user)}</h1>
            <p class="lb-sub">${today}. ${this.summary(d)}</p>
          </div>
          <button class="btn btn-primary" onclick="LandlordDashboard.showAddPropertyModal()">Add a listing</button>
        </header>

        <div class="lb-stats">
          ${this.stat('New applications', d.newApps.length, d.newApps.length ? 'Waiting for your answer' : 'None waiting', 'lb-apps', d.newApps.length ? 'is-hot' : '')}
          ${this.stat('Open repairs', d.openRepairs.length, urgent ? `${urgent} urgent, not started` : d.openRepairs.length ? 'In your queue' : 'Nothing broken', 'lb-repairs', urgent ? 'is-urgent' : '')}
          <button class="lb-stat" onclick="LandlordBoard.jump('lb-listings')">
            <span class="lb-stat-label">Occupancy</span>
            <span class="lb-stat-num">${occ}%</span>
            <span class="lb-bar"><span style="width:${occ}%"></span></span>
            <span class="lb-stat-meta">${taken} of ${totalSlots} slots taken</span>
          </button>
          <a class="lb-stat" href="#/payments">
            <span class="lb-stat-label">Collected in ${new Date().toLocaleDateString('en-PH', { month: 'long' })}</span>
            <span class="lb-stat-num">${this.peso(collected)}</span>
            <span class="lb-stat-meta">${stillDue ? `${this.peso(stillDue)} still due` : 'Nothing else due'}</span>
          </a>
        </div>

        <div class="lb-grid">
          <section class="lb-panel" id="lb-apps">${this.appsPanel(d)}</section>
          <section class="lb-panel" id="lb-repairs">${this.repairsPanel(d)}</section>
        </div>

        ${others.length ? `
        <section class="home-block">
          <h2>Also needs you <span class="count">${others.length}</span></h2>
          <ul class="todo-list">${others.join('')}</ul>
        </section>` : ''}

        <section class="home-block lb-listings" id="lb-listings">${this.listingsPanel(d)}</section>
      </div>`;
  },

  summary(d) {
    const parts = [];
    if (d.newApps.length) parts.push(`${d.newApps.length} new application${d.newApps.length > 1 ? 's' : ''}`);
    if (d.openRepairs.length) parts.push(`${d.openRepairs.length} open repair${d.openRepairs.length > 1 ? 's' : ''}`);
    return parts.length ? `You have ${parts.join(' and ')}.` : "You're all caught up.";
  },

  stat(label, num, meta, target, tone) {
    return `<button class="lb-stat ${tone}" onclick="LandlordBoard.jump('${target}')">
      <span class="lb-stat-label">${label}</span>
      <span class="lb-stat-num">${num}</span>
      <span class="lb-stat-meta">${meta}</span>
    </button>`;
  },

  jump(id) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  tabs(group, current, list) {
    return `<div class="lb-tabs" role="tablist">${list.map(([key, label, n]) => `
      <button role="tab" aria-selected="${key === current}" class="lb-tab ${key === current ? 'is-on' : ''}"
        onclick="LandlordBoard.setTab('${group}','${key}')">${label}${n ? ` <span>${n}</span>` : ''}</button>`).join('')}</div>`;
  },

  setTab(group, key) {
    this[group] = key;
    const d = this.data();
    const map = { appTab: ['lb-apps', 'appsPanel'], repTab: ['lb-repairs', 'repairsPanel'], listFilter: ['lb-listings', 'listingsPanel'] };
    const [id, fn] = map[group];
    const el = document.getElementById(id);
    if (el) el.innerHTML = this[fn](d);
  },

  // ─── Applications ─────────────────────────────────────────────────────────
  appsPanel(d) {
    const lists = { new: d.newApps, offered: d.offered, signed: d.signedApps };
    const list = lists[this.appTab] || [];
    const empty = {
      new: 'No new applications. When a student applies, they show up here right away.',
      offered: 'No contracts waiting for a student to sign.',
      signed: 'No signed contracts waiting on the RoomMe fee.',
    }[this.appTab];
    return `
      <div class="lb-panel-head">
        <h2>Applications</h2>
        <a href="#/applications">See all</a>
      </div>
      ${this.tabs('appTab', this.appTab, [['new', 'New', d.newApps.length], ['offered', 'Contract sent', d.offered.length], ['signed', 'Signed', d.signedApps.length]])}
      ${list.length ? `<ul class="lb-list">${list.map(a => this.appCard(a)).join('')}</ul>` : `<p class="lb-empty">${empty}</p>`}`;
  },

  appCard(a) {
    const t = a.tenant || this.person(a.tenantId) || {};
    const room = this.roomOf(a.propertyId) || a.property || {};
    const photo = t.photo ? API.fileUrl(t.photo) : '';
    const initials = (t.fullName || '?').split(' ').map(w => w[0]).slice(0, 2).join('');
    const school = t.university ? Geo.universities.find(s => s.name.toLowerCase() === t.university.toLowerCase()) : null;
    const logo = school && SchoolTheme.logos[school.id];
    const first = escapeHtml((t.fullName || 'them').split(' ')[0]);
    const badges = [
      t.verificationBadge ? `<span class="lb-chip is-ok">${Geo.vdot}ID verified</span>` : '<span class="lb-chip">ID not verified</span>',
      t.phoneVerified ? `<span class="lb-chip is-ok">${Geo.vdot}Number</span>` : '',
    ].join('');
    const facts = [
      a.leaseMonths ? Lease.label(a.leaseMonths) : '',
      a.status === 'Pending' && a.desiredMoveIn ? `wants to move in ${Home.date(a.desiredMoveIn, true)}` : '',
      a.status === 'Accepted' && a.moveInDate ? `move-in ${Home.date(a.moveInDate, true)}` : '',
    ].filter(Boolean).join(' · ');

    let actions = '';
    let note = '';
    if (a.status === 'Pending') {
      actions = Home.btn('Accept', `ApplicationsPage.accept('${a.id}')`, 'btn-primary')
        + Home.btn('Decline', `ApplicationsPage.update('${a.id}','Rejected')`, 'btn-ghost')
        + Home.btn(`Message ${first}`, `ApplicationsPage.messageUser('${a.tenantId}')`, 'btn-ghost');
    } else if (a.contract && a.contract.status === 'signed') {
      note = `Signed ${a.contract.tenantSignedAt ? this.ago(a.contract.tenantSignedAt) : ''}. RoomMe confirms the room once their service fee is in.`;
      actions = Home.btn('Contract', `Router.navigate('/contract/${a.id}')`, 'btn-secondary');
    } else {
      note = `Contract sent ${this.ago(a.updatedAt)}. Waiting for ${first} to sign.`;
      actions = Home.btn('Contract', `Router.navigate('/contract/${a.id}')`, 'btn-secondary')
        + Home.btn(`Message ${first}`, `ApplicationsPage.messageUser('${a.tenantId}')`, 'btn-ghost');
    }

    return `<li class="lb-item">
      <a class="lb-avatar" href="#/user/${a.tenantId}" style="${photo ? `background-image:url('${escapeHtml(photo)}')` : ''}" aria-label="${escapeHtml(t.fullName || 'Student')}'s profile">${photo ? '' : escapeHtml(initials)}</a>
      <div class="lb-item-main">
        <div class="lb-item-top">
          <a class="lb-name" href="#/user/${a.tenantId}">${escapeHtml(t.fullName || 'Student')}</a>
          <span class="lb-when">${this.ago(a.submittedAt)}</span>
        </div>
        <div class="lb-school">${logo ? `<img src="${logo}" alt="" />` : ''}${escapeHtml(school ? school.short : t.university || 'School not set')}${t.yearLevel ? `, ${escapeHtml(t.yearLevel)}` : ''}</div>
        <div class="lb-chips">${badges}</div>
        <div class="lb-for">For <a href="#/property/${a.propertyId}">${escapeHtml(room.title || 'your room')}</a>${facts ? ` · ${facts}` : ''}</div>
        ${a.message && a.status === 'Pending' ? `<p class="lb-msg">“${escapeHtml(a.message.slice(0, 160))}${a.message.length > 160 ? '…' : ''}”</p>` : ''}
        ${note ? `<p class="lb-note">${note}</p>` : ''}
        <div class="lb-actions">${actions}</div>
      </div>
    </li>`;
  },

  // ─── Repairs ──────────────────────────────────────────────────────────────
  repairsPanel(d) {
    const list = this.repTab === 'done' ? d.doneRepairs : d.openRepairs;
    return `
      <div class="lb-panel-head">
        <h2>Repairs</h2>
        <a href="#/maintenance">See all</a>
      </div>
      ${this.tabs('repTab', this.repTab, [['open', 'Open', d.openRepairs.length], ['done', 'Fixed recently', 0]])}
      ${list.length ? `<ul class="lb-list">${list.map(m => this.repairCard(m)).join('')}</ul>`
        : `<p class="lb-empty">${this.repTab === 'done' ? 'Nothing fixed yet.' : 'No open repairs. Tenants report problems from their Home page, and they land here.'}</p>`}`;
  },

  repairCard(m) {
    const room = this.roomOf(m.propertyId) || {};
    const tenant = this.person(m.tenantId);
    const first = tenant ? escapeHtml(tenant.fullName.split(' ')[0]) : 'tenant';
    const photos = (m.photos || []).length;
    const state = m.status === 'Pending' ? 'Not started' : m.status === 'In Progress' ? 'In progress' : 'Fixed';
    let actions = '';
    if (m.status === 'Pending') actions += Home.btn('Start repair', `MaintenancePage.updateStatus('${m.id}','In Progress')`, 'btn-primary');
    if (m.status === 'In Progress') actions += Home.btn('Mark fixed', `MaintenancePage.updateStatus('${m.id}','Completed')`, 'btn-primary');
    if (photos) actions += Home.btn(`Photos (${photos})`, `MaintenancePage.viewPhotos('${m.id}')`, 'btn-ghost');
    actions += Home.btn('History', `MaintenancePage.showTimeline('${m.id}')`, 'btn-ghost');
    if (tenant && m.status !== 'Completed') actions += Home.btn(`Message ${first}`, `ApplicationsPage.messageUser('${m.tenantId}')`, 'btn-ghost');

    return `<li class="lb-item">
      <span class="lb-prio is-${String(m.priority || 'Medium').toLowerCase()}" title="${escapeHtml(m.priority || 'Medium')} priority">${escapeHtml((m.priority || 'Medium')[0])}</span>
      <div class="lb-item-main">
        <div class="lb-item-top">
          <span class="lb-name">${escapeHtml(m.title)}</span>
          <span class="lb-when">${this.ago(m.status === 'Completed' ? (m.updatedAt || m.createdAt) : m.createdAt)}</span>
        </div>
        <div class="lb-for">${escapeHtml(room.title || 'Room')}${tenant ? ` · from <a href="#/user/${m.tenantId}">${escapeHtml(tenant.fullName)}</a>` : ''}</div>
        <div class="lb-chips">
          <span class="lb-chip lb-state-${m.status.replace(' ', '-').toLowerCase()}">${state}</span>
          ${m.category ? `<span class="lb-chip">${escapeHtml(m.category)}</span>` : ''}
          <span class="lb-chip">${escapeHtml(m.priority || 'Medium')} priority</span>
        </div>
        ${m.description ? `<p class="lb-msg">${escapeHtml(m.description.slice(0, 160))}${m.description.length > 160 ? '…' : ''}</p>` : ''}
        <div class="lb-actions">${actions}</div>
      </div>
    </li>`;
  },

  // Receipts to check, move-outs and overdue rent
  otherItems(d) {
    const name = id => { const u = this.person(id); return u ? escapeHtml(u.fullName) : 'A tenant'; };
    const title = id => { const r = this.roomOf(id); return r ? escapeHtml(r.title) : 'your room'; };
    const items = [];
    d.payments.filter(p => p.status === 'Pending Verification').forEach(p => items.push(Home.row({
      title: `${name(p.tenantId)} sent ${this.peso(p.amount)} for ${escapeHtml(Home.payLabel(p.month))}`,
      meta: `${title(p.propertyId)}${p.method ? `, by ${escapeHtml(p.method)}` : ''}`,
      actions: (p.proofUrl ? Home.btn('See receipt', `PaymentsPage.viewProof('${p.id}')`, 'btn-ghost') : '')
        + Home.btn('Confirm', `PaymentsPage.adminApprove('${p.id}')`, 'btn-primary') + Home.btn('Reject', `PaymentsPage.adminReject('${p.id}')`, 'btn-ghost'),
    })));
    d.apps.filter(a => a.status === 'Moving Out').forEach(a => items.push(Home.row({
      title: `${name(a.tenantId)} moves out of ${title(a.propertyId)} on ${Home.date(a.moveOutDate, true)}`,
      meta: 'Confirm once they\'ve left to open the slot again. Settle the deposit in Messages.',
      actions: Home.btn('Confirm moved out', `ApplicationsPage.confirmEnd('${a.id}')`),
    })));
    d.payments.filter(p => p.status === 'Overdue').forEach(p => items.push(Home.row({
      tone: 'is-urgent',
      title: `${name(p.tenantId)}'s ${escapeHtml(Home.payLabel(p.month))} is overdue`,
      meta: `${this.peso(p.amount)}, due ${Home.date(p.dueDate, true)}`,
      actions: Home.btn('Message', `ApplicationsPage.messageUser('${p.tenantId}')`, 'btn-ghost'),
    })));
    return items;
  },

  // ─── Listings ─────────────────────────────────────────────────────────────
  stateOf(r) {
    if (r.hiddenByAdmin) return 'removed';
    if (r.listed === false) return 'hidden';
    if (r.availableSlots <= 0) return 'full';
    return 'open';
  },

  listingsPanel(d) {
    const counts = { all: d.rooms.length, open: 0, full: 0, hidden: 0 };
    d.rooms.forEach(r => { const s = this.stateOf(r); counts[s === 'removed' ? 'hidden' : s]++; });
    const q = this.listSearch.trim().toLowerCase();
    const shown = d.rooms.filter(r => {
      if (q && !`${r.title} ${r.location || ''} ${r.address || ''}`.toLowerCase().includes(q)) return false;
      if (this.listFilter === 'all') return true;
      const s = this.stateOf(r);
      return this.listFilter === 'hidden' ? (s === 'hidden' || s === 'removed') : s === this.listFilter;
    });
    return `
      <div class="lb-panel-head">
        <h2>Your listings <span class="count">${d.rooms.length}</span></h2>
        <button class="btn btn-secondary btn-sm" onclick="LandlordDashboard.showAddPropertyModal()">Add a listing</button>
      </div>
      ${d.rooms.length ? this.tabs('listFilter', this.listFilter, [['all', 'All', 0], ['open', 'Has space', counts.open], ['full', 'Full', counts.full], ['hidden', 'Hidden', counts.hidden]]) : ''}
      ${!d.rooms.length
        ? `<div class="home-empty"><h2>List your first room.</h2><p>Add photos, a price and a pin on the map. Students near your campus will see how far you are.</p>
           <button class="btn btn-primary" onclick="LandlordDashboard.showAddPropertyModal()">Add a listing</button></div>`
        : shown.length ? `<div class="lb-rooms">${shown.map(r => this.listingCard(r, d)).join('')}</div>`
        : `<p class="lb-empty">No listings here.</p>`}`;
  },

  listingCard(r, d) {
    const state = this.stateOf(r);
    const label = { open: `${r.availableSlots} open`, full: 'Full', hidden: 'Hidden from search', removed: 'Hidden by RoomMe' }[state];
    const photo = r.photos && r.photos[0] ? API.fileUrl(r.photos[0]) : '';
    const taken = Math.max(0, r.capacity - r.availableSlots);
    const pct = r.capacity ? Math.round((taken / r.capacity) * 100) : 0;
    const tenants = d.apps.filter(a => a.propertyId === r.id && ['Approved', 'Moving Out', 'Accepted'].includes(a.status));
    const applying = d.newApps.filter(a => a.propertyId === r.id).length;
    const fixing = d.openRepairs.filter(m => m.propertyId === r.id).length;
    const terms = (r.leaseTerms || [6, 12]).map(Lease.label).join(', ');
    const money = LandlordPayments.totals(d.payments.filter(p => p.propertyId === r.id));

    return `<article class="lb-room is-${state}">
      <a class="lb-room-photo" href="#/property/${r.id}" style="${photo ? `background-image:url('${escapeHtml(photo)}')` : ''}">
        <span class="lb-room-tag is-${state}">${label}</span>
      </a>
      <div class="lb-room-body">
        <div class="lb-room-top">
          <h3><a href="#/property/${r.id}">${escapeHtml(r.title)}</a></h3>
          <span class="lb-room-price">${this.peso(r.price)}<small>/mo</small></span>
        </div>
        <p class="lb-room-where">${escapeHtml(r.location || r.address || '')}${r.nearestUniversity ? ` · ${escapeHtml(r.nearestUniversity.name)}` : ''}</p>
        <div class="lb-occ">
          <span class="lb-bar"><span style="width:${pct}%"></span></span>
          <span>${taken} of ${r.capacity} taken</span>
        </div>
        <ul class="lb-room-facts">
          <li class="${applying ? 'is-hot' : ''}"><button onclick="LandlordBoard.setTab('appTab','new'); LandlordBoard.jump('lb-apps')">${applying} applying</button></li>
          <li class="${fixing ? 'is-warn' : ''}"><button onclick="LandlordBoard.setTab('repTab','open'); LandlordBoard.jump('lb-repairs')">${fixing} repair${fixing === 1 ? '' : 's'}</button></li>
          <li>${terms}</li>
        </ul>
        <button class="lb-money" onclick="LandlordPayments.openFor('${r.id}')">
          <span><strong>${this.peso(money.collected)}</strong> collected this month</span>
          ${money.overdueN ? `<span class="is-bad">${this.peso(money.overdue)} overdue</span>` : money.due ? `<span>${this.peso(money.due)} still due</span>` : `<span class="is-ok">Nothing due</span>`}
          ${money.checkN ? `<span class="is-hot">${money.checkN} receipt${money.checkN > 1 ? 's' : ''} to check</span>` : ''}
        </button>
        ${tenants.length ? `<div class="lb-tenants"><span>Tenants:</span> ${tenants.map(a => {
          const t = a.tenant || this.person(a.tenantId) || {};
          return `<a href="#/user/${a.tenantId}">${escapeHtml(t.fullName || 'Tenant')}</a>${a.status === 'Moving Out' ? ' <em>(moving out)</em>' : a.status === 'Accepted' ? ' <em>(contract)</em>' : ''}`;
        }).join(', ')}</div>` : ''}
        ${state === 'removed' ? `<p class="lb-note is-warn">${escapeHtml(r.hiddenReason || 'RoomMe hid this listing.')} Message support if you think it's a mistake.</p>` : ''}
        <div class="lb-actions">
          ${Home.btn('Edit', `PropertyDetailPage.editListing('${r.id}')`, 'btn-secondary')}
          ${state !== 'removed' ? Home.btn(r.listed === false ? 'Show in search' : 'Hide', `PropertyDetailPage.setListed('${r.id}', ${r.listed === false})`, 'btn-ghost') : ''}
          ${Home.btn('Payments', `LandlordPayments.openFor('${r.id}')`, 'btn-ghost')}
          ${Home.btn('Delete', `LandlordBoard.remove('${r.id}')`, 'btn-ghost lb-danger')}
        </div>
      </div>
    </article>`;
  },

  // The Listings page for landlords: only their own rooms, with the controls and money for each
  page() {
    const d = this.data();
    const t = LandlordPayments.totals(d.payments);
    const open = d.rooms.reduce((s, r) => s + (this.stateOf(r) === 'open' ? r.availableSlots : 0), 0);
    return `
      <div class="rm-wrap home lb lb-wide">
        <header class="home-head lb-head">
          <div>
            <h1>Your listings</h1>
            <p class="lb-sub">${d.rooms.length} listing${d.rooms.length === 1 ? '' : 's'} · ${open} open slot${open === 1 ? '' : 's'} · ${this.peso(t.collected)} collected this month</p>
          </div>
          <button class="btn btn-primary" onclick="LandlordDashboard.showAddPropertyModal()">Add a listing</button>
        </header>
        ${d.rooms.length > 3 ? `<input class="form-input lb-search" type="search" placeholder="Search your listings" aria-label="Search your listings"
          value="${escapeHtml(this.listSearch)}" oninput="LandlordBoard.listSearch=this.value; LandlordBoard.setTab('listFilter', LandlordBoard.listFilter)" />` : ''}
        <section class="home-block lb-listings lb-listings-page" id="lb-listings">${this.listingsPanel(d)}</section>
      </div>`;
  },

  // Same as the listing page's delete, but stays on the board
  remove(id) {
    Modal.confirm('Delete this listing?', 'It disappears from RoomMe, and pending applicants are told it was taken down. Past payments and requests stay in your records.', async () => {
      try {
        await API.delete(`/properties/${id}`);
        Toast.success('Listing deleted', 'It no longer appears on RoomMe.');
        Router.refresh();
      } catch (e) {
        Toast.error("Couldn't delete", e.message);
      }
    }, 'Delete listing', true);
  },
};

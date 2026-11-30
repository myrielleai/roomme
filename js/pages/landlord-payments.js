// Payments for landlords: every listing's money in one place, or one listing at a time.
const LandlordPayments = {
  room: 'all',      // 'all' or a property id
  status: 'all',    // all | check | due | overdue | paid
  // This month in the landlord's own time zone (toISOString would be UTC, a day off around midnight in PH)
  ym() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; },

  // Open Payments already narrowed to one listing (used by the board and the Listings page)
  openFor(roomId) {
    this.room = roomId || 'all';
    this.status = 'all';
    if (location.hash === '#/payments') Router.refresh(); else Router.navigate('/payments');
  },

  mine() {
    const user = Auth.getCurrentUser();
    const rooms = PROPERTIES_DATA.filter(p => p.landlordId === user.id);
    const ids = new Set(rooms.map(r => r.id));
    const payments = PAYMENTS_DATA.filter(p => p.landlordId === user.id);
    // Listings that were deleted but still have payment records stay selectable
    payments.forEach(p => {
      if (!ids.has(p.propertyId)) {
        ids.add(p.propertyId);
        rooms.push(p.property && p.property.title ? { id: p.propertyId, title: p.property.title, deleted: true } : { id: p.propertyId, title: 'Deleted listing', deleted: true });
      }
    });
    return { rooms, payments };
  },

  // Money numbers for a set of bills
  totals(list) {
    const ym = this.ym();
    const sum = arr => arr.reduce((s, p) => s + Number(p.amount || 0), 0);
    const overdue = list.filter(p => p.status === 'Overdue');
    const check = list.filter(p => p.status === 'Pending Verification');
    return {
      collected: sum(list.filter(p => p.status === 'Paid' && String(p.paidDate || '').startsWith(ym))),
      due: sum(list.filter(p => ['Pending', 'Overdue', 'Pending Verification', 'Rejected'].includes(p.status) && String(p.dueDate || '').slice(0, 7) <= ym)),
      overdue: sum(overdue), overdueN: overdue.length,
      check: sum(check), checkN: check.length,
      allTime: sum(list.filter(p => p.status === 'Paid')),
    };
  },

  matches(p) {
    switch (this.status) {
      case 'check': return p.status === 'Pending Verification';
      case 'due': return ['Pending', 'Rejected'].includes(p.status);
      case 'overdue': return p.status === 'Overdue';
      case 'paid': return p.status === 'Paid';
      default: return p.status !== 'Cancelled';
    }
  },

  render() {
    const { rooms, payments } = this.mine();
    if (this.room !== 'all' && !rooms.some(r => r.id === this.room)) this.room = 'all';
    const scoped = this.room === 'all' ? payments : payments.filter(p => p.propertyId === this.room);
    const t = this.totals(scoped);
    const month = new Date().toLocaleDateString('en-PH', { month: 'long' });
    const room = rooms.find(r => r.id === this.room);
    const peso = Home.peso;
    const active = rooms.filter(r => !r.deleted);

    return `
      <div class="rm-wrap home lp-pay">
        <header class="home-head lb-head">
          <div>
            <h1>Payments</h1>
            <p class="lb-sub">${room ? `Showing <strong>${escapeHtml(room.title)}</strong> only.` : rooms.length > 1 ? `All ${rooms.length} listings together.` : 'Rent, deposits and receipts from your tenants.'}</p>
          </div>
          <div class="lp-pick">
            <label class="form-label" for="lp-room">Listing</label>
            <select class="form-select" id="lp-room" onchange="LandlordPayments.setRoom(this.value)">
              <option value="all">All listings</option>
              ${rooms.map(r => `<option value="${r.id}" ${r.id === this.room ? 'selected' : ''}>${escapeHtml(r.title)}${r.deleted ? ' (deleted)' : ''}</option>`).join('')}
            </select>
          </div>
        </header>

        <div class="lb-stats">
          <div class="lb-stat is-static"><span class="lb-stat-label">Collected in ${month}</span><span class="lb-stat-num">${peso(t.collected)}</span><span class="lb-stat-meta">${peso(t.allTime)} all time</span></div>
          <div class="lb-stat is-static"><span class="lb-stat-label">Still due this month</span><span class="lb-stat-num">${peso(t.due)}</span><span class="lb-stat-meta">Includes receipts to check</span></div>
          <button class="lb-stat ${t.checkN ? 'is-hot' : ''}" onclick="LandlordPayments.setStatus('check')"><span class="lb-stat-label">Receipts to check</span><span class="lb-stat-num">${t.checkN}</span><span class="lb-stat-meta">${t.checkN ? peso(t.check) + ' waiting for you' : 'None waiting'}</span></button>
          <button class="lb-stat ${t.overdueN ? 'is-urgent' : ''}" onclick="LandlordPayments.setStatus('overdue')"><span class="lb-stat-label">Overdue</span><span class="lb-stat-num">${peso(t.overdue)}</span><span class="lb-stat-meta">${t.overdueN ? `${t.overdueN} bill${t.overdueN > 1 ? 's' : ''} late` : 'Nobody is late'}</span></button>
        </div>

        ${this.room === 'all' && active.length > 1 ? this.byListing(rooms, payments) : ''}

        <section class="home-block" id="lp-records">${this.records(scoped, rooms)}</section>
      </div>`;
  },

  // One row per listing: where the money is coming from
  byListing(rooms, payments) {
    const peso = Home.peso;
    const rows = rooms.map(r => {
      const list = payments.filter(p => p.propertyId === r.id);
      const tenants = APPLICATIONS_DATA.filter(a => a.propertyId === r.id && ['Approved', 'Moving Out'].includes(a.status)).length;
      return { r, t: this.totals(list), tenants, any: list.length };
    }).filter(x => !x.r.deleted || x.any);
    return `
      <section class="home-block">
        <h2>By listing</h2>
        <div class="lp-table-wrap">
          <table class="lp-table">
            <thead><tr><th>Listing</th><th>Tenants</th><th>Collected this month</th><th>Still due</th><th>Overdue</th><th>To check</th><th></th></tr></thead>
            <tbody>${rows.map(({ r, t, tenants }) => `
              <tr>
                <td class="lp-room-cell">${escapeHtml(r.title)}${r.deleted ? ' <em>(deleted)</em>' : ''}</td>
                <td>${tenants}</td>
                <td class="num">${peso(t.collected)}</td>
                <td class="num">${peso(t.due)}</td>
                <td class="num ${t.overdueN ? 'is-bad' : ''}">${t.overdueN ? peso(t.overdue) : '—'}</td>
                <td>${t.checkN ? `<span class="lb-chip is-hot">${t.checkN}</span>` : '—'}</td>
                <td><button class="btn btn-ghost btn-sm" onclick="LandlordPayments.setRoom('${r.id}')">Open</button></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  },

  records(scoped, rooms) {
    const counts = {
      all: scoped.filter(p => p.status !== 'Cancelled').length,
      check: scoped.filter(p => p.status === 'Pending Verification').length,
      due: scoped.filter(p => ['Pending', 'Rejected'].includes(p.status)).length,
      overdue: scoped.filter(p => p.status === 'Overdue').length,
      paid: scoped.filter(p => p.status === 'Paid').length,
    };
    const order = { 'Pending Verification': 0, Overdue: 1, Rejected: 2, Pending: 3, Paid: 4 };
    const list = scoped.filter(p => this.matches(p))
      .sort((a, b) => (this.status === 'all' ? (order[a.status] ?? 5) - (order[b.status] ?? 5) : 0) || String(b.dueDate).localeCompare(String(a.dueDate)));
    const showRoom = this.room === 'all';
    const tabs = [['all', 'All'], ['check', 'To check'], ['due', 'Due'], ['overdue', 'Overdue'], ['paid', 'Paid']];
    return `
      <div class="lb-panel-head">
        <h2>Bills</h2>
        ${list.length ? `<button class="btn btn-secondary btn-sm" onclick="LandlordPayments.download()">Download CSV</button>` : ''}
      </div>
      <div class="lb-tabs">${tabs.map(([k, l]) => `<button class="lb-tab ${this.status === k ? 'is-on' : ''}" onclick="LandlordPayments.setStatus('${k}')">${l}${counts[k] && k !== 'all' && k !== 'paid' ? ` <span>${counts[k]}</span>` : ''}</button>`).join('')}</div>
      ${list.length ? `
      <div class="lp-table-wrap">
        <table class="lp-table">
          <thead><tr><th>Bill</th><th>Tenant</th>${showRoom ? '<th>Listing</th>' : ''}<th>Due</th><th>Amount</th><th>Status</th><th></th></tr></thead>
          <tbody>${list.map(p => this.row(p, rooms, showRoom)).join('')}</tbody>
        </table>
      </div>` : `<p class="lb-empty">${this.status === 'all' ? 'No bills yet. They appear once a tenant\'s room is confirmed.' : 'Nothing here.'}</p>`}`;
  },

  row(p, rooms, showRoom) {
    const tenant = USERS_DATA.find(u => u.id === p.tenantId);
    const room = rooms.find(r => r.id === p.propertyId);
    const label = { 'Pending Verification': 'Receipt to check', Pending: 'Not paid yet', Overdue: 'Overdue', Paid: 'Paid', Rejected: 'Receipt rejected', Cancelled: 'Cancelled' }[p.status] || p.status;
    const tone = { 'Pending Verification': 'is-hot', Overdue: 'is-bad', Paid: 'is-ok', Rejected: 'is-bad' }[p.status] || '';
    let actions = '';
    if (p.status === 'Pending Verification') {
      actions = (p.proofUrl ? Home.btn('Receipt', `PaymentsPage.viewProof('${p.id}')`, 'btn-ghost') : '')
        + Home.btn('Confirm', `PaymentsPage.adminApprove('${p.id}')`, 'btn-primary')
        + Home.btn('Reject', `PaymentsPage.adminReject('${p.id}')`, 'btn-ghost');
    } else if (p.status === 'Paid') {
      actions = (p.receiptNo ? Home.btn('Receipt', `PaymentsPage.viewReceipt('${p.id}')`, 'btn-ghost') : '')
        + (p.proofUrl ? Home.btn('Proof', `PaymentsPage.viewProof('${p.id}')`, 'btn-ghost') : '');
    } else if (['Overdue', 'Pending', 'Rejected'].includes(p.status) && tenant) {
      actions = Home.btn('Remind', `ApplicationsPage.messageUser('${p.tenantId}')`, 'btn-ghost');
    }
    return `<tr class="${p.status === 'Overdue' ? 'is-late' : ''}">
      <td><strong>${escapeHtml(Home.payLabel(p.month).replace(/^./, c => c.toUpperCase()))}</strong>${p.method && p.status !== 'Pending' ? `<div class="lp-sub">via ${escapeHtml(p.method)}</div>` : ''}</td>
      <td>${tenant ? `<a href="#/user/${tenant.id}">${escapeHtml(tenant.fullName)}</a>` : 'Tenant'}</td>
      ${showRoom ? `<td class="lp-room-cell">${room ? `<button class="lp-link" onclick="LandlordPayments.setRoom('${room.id}')">${escapeHtml(room.title)}</button>` : '—'}</td>` : ''}
      <td>${Home.date(p.dueDate, true)}${p.status === 'Paid' && p.paidDate ? `<div class="lp-sub">paid ${Home.date(p.paidDate, true)}</div>` : ''}</td>
      <td class="num"><strong>${Home.peso(p.amount)}</strong></td>
      <td><span class="lb-chip ${tone}">${label}</span></td>
      <td><div class="lp-actions">${actions}</div></td>
    </tr>`;
  },

  setRoom(id) {
    this.room = id;
    this.status = 'all';
    Router.refresh();
  },

  setStatus(s) {
    this.status = s;
    const { rooms, payments } = this.mine();
    const scoped = this.room === 'all' ? payments : payments.filter(p => p.propertyId === this.room);
    const el = document.getElementById('lp-records');
    if (el) { el.innerHTML = this.records(scoped, rooms); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  },

  // Spreadsheet of what's on screen, for taxes or bookkeeping
  download() {
    const { rooms, payments } = this.mine();
    const scoped = (this.room === 'all' ? payments : payments.filter(p => p.propertyId === this.room)).filter(p => this.matches(p));
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Bill', 'Tenant', 'Listing', 'Due date', 'Amount', 'Status', 'Paid on', 'Method', 'Receipt no.'].map(q).join(',')];
    scoped.forEach(p => {
      const t = USERS_DATA.find(u => u.id === p.tenantId);
      const r = rooms.find(x => x.id === p.propertyId);
      lines.push([p.month, t ? t.fullName : '', r ? r.title : '', p.dueDate, p.amount, p.status, p.paidDate || '', p.method || '', p.receiptNo || ''].map(q).join(','));
    });
    const room = rooms.find(r => r.id === this.room);
    const name = `roomme-payments-${room ? room.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30) : 'all'}-${this.ym()}.csv`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};

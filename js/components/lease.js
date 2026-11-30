// Lease terms: listings offer 6 months, 1 year or both
const Lease = {
  TERMS: [6, 12],
  label(m) { return Number(m) === 12 ? '1 year' : `${m} months`; },
  termsLabel(terms) { return (terms && terms.length ? terms : this.TERMS).map(t => this.label(t)).join(' or '); },

  // Checkboxes for a listing form
  checkboxes(prefix, selected = [6, 12]) {
    return `<div class="lease-choices" role="group" aria-label="Lease terms">
      ${this.TERMS.map(t => `<label class="lease-choice"><input type="checkbox" id="${prefix}-${t}" value="${t}" ${selected.includes(t) ? 'checked' : ''} /><span>${this.label(t)}</span></label>`).join('')}
    </div>`;
  },
  readCheckboxes(prefix) {
    return this.TERMS.filter(t => { const el = document.getElementById(`${prefix}-${t}`); return el && el.checked; });
  },

  fmt(d) {
    if (!d) return '';
    return new Date((d.length === 10 ? d + 'T00:00:00' : d)).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' });
  },
  // RoomMe's one-time service fee (students pay it after signing)
  fee() { return (window.APP_CONFIG && typeof APP_CONFIG.serviceFee === 'number') ? APP_CONFIG.serviceFee : 199; },
  feeBill(tenantId, propertyId) {
    return PAYMENTS_DATA.find(p => p.landlordId === 'roomme' && p.tenantId === tenantId && p.propertyId === propertyId && p.status !== 'Cancelled');
  },
  phone(p) {
    const d = String(p || '').replace(/\D/g, '');
    const local = /^639\d{9}$/.test(d) ? '0' + d.slice(2) : d;
    return /^09\d{9}$/.test(local) ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : (p || '');
  },
  addDays(n) { return new Date(Date.now() + n * 86400000).toISOString().slice(0, 10); },
};

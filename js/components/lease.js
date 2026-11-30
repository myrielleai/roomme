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
  addDays(n) { return new Date(Date.now() + n * 86400000).toISOString().slice(0, 10); },
};

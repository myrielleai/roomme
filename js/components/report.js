// Report a listing or a person. Admins review reports at #/admin/reports.
const Report = {
  _reasons: null,

  async reasons() {
    if (!this._reasons) this._reasons = await API.get('/reports/reasons');
    return this._reasons;
  },

  // type: 'listing' | 'user'
  async open(type, id) {
    if (!Auth.getCurrentUser()) { Router.navigate('/login'); return; }
    const person = type === 'user' ? USERS_DATA.find(u => u.id === id) : null;
    const name = person ? person.fullName : '';
    let reasons;
    try { reasons = (await this.reasons())[type]; } catch (e) { Toast.error("Couldn't open the report form", e.message); return; }
    this._target = { type, id };
    const what = type === 'listing' ? 'this listing' : escapeHtml(name || 'this person');
    Modal.show(`Report ${type === 'listing' ? 'listing' : escapeHtml(name || 'user')}`, `
      <form onsubmit="event.preventDefault(); Report.submit()" class="report-form">
        <fieldset>
          <legend>What's wrong with ${what}?</legend>
          ${reasons.map((r, i) => `
            <label class="report-reason">
              <input type="radio" name="report-reason" value="${escapeHtml(r)}" ${i === 0 ? 'required' : ''} />
              <span>${escapeHtml(r)}</span>
            </label>`).join('')}
        </fieldset>
        <div class="form-group">
          <label class="form-label" for="report-details">Anything else we should know? <span class="report-optional">(optional)</span></label>
          <textarea class="form-textarea" id="report-details" rows="3" maxlength="1000" placeholder="What happened, and when"></textarea>
        </div>
        <p class="report-note">Only the RoomMe team sees reports. ${type === 'listing' ? "The landlord won't know who reported." : "They won't know who reported them."}
          If you're in danger, call 911.</p>
        <button class="btn btn-primary" type="submit" id="report-send">Send report</button>
      </form>`);
  },

  async submit() {
    const picked = document.querySelector('input[name="report-reason"]:checked');
    const details = document.getElementById('report-details').value.trim();
    if (!picked) return;
    if (picked.value === 'Something else' && details.length < 5) {
      Toast.warning('Tell us a bit more', 'Describe what happened so we can look into it.');
      document.getElementById('report-details').focus();
      return;
    }
    const btn = document.getElementById('report-send');
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      await API.post('/reports', { targetType: this._target.type, targetId: this._target.id, reason: picked.value, details });
      Modal.close();
      Toast.success('Report sent', "Thanks. We'll review it, usually within a day.");
    } catch (e) {
      Toast.error("Couldn't send the report", e.message);
      btn.disabled = false; btn.textContent = 'Send report';
    }
  },
};

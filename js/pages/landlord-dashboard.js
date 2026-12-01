// Landlord Dashboard
const LandlordDashboard = {
  // Landlord home (see js/pages/home.js)
  render() {
    return Home.landlord();
  },

  async handleApplication(appId, status, tenantId) {
    const card = document.getElementById(`app-card-${appId}`);
    // Immediately animate the card out
    if (card) {
      card.style.transition = 'all 0.3s ease';
      card.style.opacity = '0';
      card.style.maxHeight = card.offsetHeight + 'px';
      setTimeout(() => {
        card.style.maxHeight = '0';
        card.style.padding = '0';
        card.style.margin = '0';
        card.style.overflow = 'hidden';
        setTimeout(() => card.remove(), 300);
      }, 200);
    }

    // Update APPLICATIONS_DATA in memory so statistic counter updates
    const app = APPLICATIONS_DATA.find(a => a.id === appId);
    if (app) app.status = status;

    try {
      // Persist to backend
      await API.put(`/applications/${appId}`, { status });
      Toast.success(`Application ${status}`, `Tenant has been notified by the system.`);

      // Offer to message the tenant
      if (tenantId) {
        setTimeout(() => {
          Modal.confirm(
            status === 'Approved' ? 'Application Approved' : 'Application Rejected',
            `Would you like to message the applicant ${status === 'Approved' ? 'to coordinate move-in details' : 'to explain your decision'}?`,
            () => LandlordDashboard.messageApplicant(tenantId)
          );
        }, 500);
      }
    } catch (e) {
      Toast.error('Update Failed', e.message);
      // Restore card if API failed
      if (card) { card.style.opacity = '1'; card.style.maxHeight = ''; }
    }
  },

  async messageApplicant(tenantId) {
    try {
      const res = await API.post('/messages/conversations', { otherUserId: tenantId });
      Router.navigate('/messages');
      setTimeout(() => {
        if (MessagesPage && MessagesPage.selectConversation) MessagesPage.selectConversation(res.conversationId);
      }, 400);
    } catch (e) {
      Toast.error('Error', 'Could not start conversation: ' + e.message);
    }
  },

  showAddPropertyModal() {
    Modal.show('Add New Listing', `
      <form onsubmit="LandlordDashboard.addProperty(event)" style="display:flex;flex-direction:column;gap:var(--space-4)">
        <div class="form-group">
          <label class="form-label">Property Title</label>
          <input type="text" class="form-input" id="new-prop-title" placeholder="e.g. Modern Studio near Campus" required />
        </div>
        <div class="form-group">
          <label class="form-label">Address</label>
          <div style="display:flex;gap:var(--space-2)">
            <input type="text" class="form-input" id="new-prop-address" placeholder="e.g. 789 Muralla St, Intramuros, Manila" required
              onkeydown="if(event.key==='Enter'){event.preventDefault();LandlordDashboard.findAddress()}" />
            <button type="button" class="btn btn-secondary" style="white-space:nowrap" onclick="LandlordDashboard.findAddress()">📍 Find</button>
          </div>
          <div class="pin-picker-results" id="pin-results"></div>
          <small style="color:var(--text-muted)">Only you, RoomMe, and the student you accept see this exact address.</small>
        </div>
        <div class="form-group">
          <label class="form-label" for="new-prop-public">What students see as the address</label>
          <input type="text" class="form-input" id="new-prop-public" maxlength="120"
            placeholder="e.g. Avida Towers Sola, Tower 2  ·  or  Near Dapitan St, Sampaloc" />
          <small style="color:var(--text-muted)">For a condo, the building or tower is enough. Leave out your unit or house number. If you leave this blank, students only see the city.</small>
        </div>
        <div class="form-group">
          <label class="form-label">Pin on Map <span style="color:var(--text-muted);font-weight:400">— click the map or drag the pin to the exact spot</span></label>
          <div id="pin-map" class="rm-map rm-map-small"></div>
          <div id="pin-status" style="font-size:var(--font-xs);color:var(--text-muted);margin-top:4px">No pin yet. If you skip this, we'll place it from the address automatically.</div>
          <input type="hidden" id="new-prop-lat" /><input type="hidden" id="new-prop-lng" />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-4)">
          <div class="form-group">
            <label class="form-label">Monthly Price (₱)</label>
            <input type="number" class="form-input" id="new-prop-price" placeholder="8500" required />
          </div>
          <div class="form-group">
            <label class="form-label">Room Type</label>
            <select class="form-select" id="new-prop-type">
              <option>Studio</option>
              <option>Single Room</option>
              <option>Shared Room</option>
              <option>Bedspace</option>
              <option>1 Bedroom</option>
              <option>2 Bedroom</option>
              <option>Loft</option>
            </select>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-4)">
          <div class="form-group">
            <label class="form-label">Capacity (persons)</label>
            <input type="number" class="form-input" id="new-prop-capacity" placeholder="1" min="1" required />
          </div>
          <div class="form-group">
            <label class="form-label">Available Slots</label>
            <input type="number" class="form-input" id="new-prop-slots" placeholder="1" min="0" required />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Lease terms you offer</label>
          ${Lease.checkboxes('new-prop-lease')}
          <small style="color:var(--muted)">Students pick one when they apply. It goes into their contract.</small>
        </div>
        <div class="form-group">
          <label class="form-label">Description</label>
          <textarea class="form-textarea" id="new-prop-desc" placeholder="Describe your property..." required></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">Property Photos</label>
          <div class="upload-zone" onclick="document.getElementById('prop-photos').click()" style="cursor:pointer">
            <input type="file" id="prop-photos" accept="image/*" multiple style="display:none" onchange="LandlordDashboard.handlePhotoUpload(this)" />
            📷 Upload property photos<br>
            <span id="prop-photos-preview" style="color:var(--accent-primary);font-size:var(--font-xs);margin-top:4px;display:block"></span>
            <button type="button" class="btn btn-secondary btn-sm" style="margin-top:0.5rem" onclick="event.stopPropagation();document.getElementById('prop-photos').click()">Choose Files</button>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Property Certificate / Title (For Admin Verification)</label>
          <div class="upload-zone" onclick="document.getElementById('prop-cert').click()" style="cursor:pointer;border-color:var(--accent-amber)">
            <input type="file" id="prop-cert" accept="image/*,.pdf" style="display:none" onchange="LandlordDashboard.handleCertUpload(this)" />
            📜 Upload Title or Certificate<br>
            <span id="prop-cert-preview" style="color:var(--accent-amber);font-size:var(--font-xs);margin-top:4px;display:block">Required for "Verified" badge</span>
            <button type="button" class="btn btn-secondary btn-sm" style="margin-top:0.5rem" onclick="event.stopPropagation();document.getElementById('prop-cert').click()">Choose File</button>
          </div>
        </div>
        <button type="submit" class="btn btn-primary w-full">Submit Listing</button>
      </form>
    `);
    setTimeout(() => this.initPinPicker(), 50);
  },

  // ─── Map pin picker for new listings ───────────────────────────────────────
  initPinPicker() {
    const el = document.getElementById('pin-map');
    if (!el || !Geo.available()) { if (el) el.style.display = 'none'; return; }
    if (this.pinMap) { this.pinMap.remove(); this.pinMap = null; }
    this.pinMarker = null;
    this.pinMap = Geo.createMap(el, { zoom: 12 });
    this.pinMap.on('click', e => this.setPin(e.latlng.lat, e.latlng.lng));
  },

  setPin(lat, lng, label) {
    if (!this.pinMap) return;
    if (!this.pinMarker) {
      this.pinMarker = L.marker([lat, lng], { icon: Geo.pin('home'), draggable: true }).addTo(this.pinMap);
      this.pinMarker.on('dragend', () => { const ll = this.pinMarker.getLatLng(); this.setPin(ll.lat, ll.lng); });
    } else {
      this.pinMarker.setLatLng([lat, lng]);
    }
    document.getElementById('new-prop-lat').value = lat.toFixed(6);
    document.getElementById('new-prop-lng').value = lng.toFixed(6);
    const near = Geo.universities.length
      ? Geo.universities.map(u => ({ u, km: Geo.km({ lat, lng }, u) })).sort((a, b) => a.km - b.km)[0]
      : null;
    document.getElementById('pin-status').innerHTML = `✅ Pinned${label ? ' at ' + escapeHtml(label.split(',').slice(0, 3).join(',')) : ''}${near ? ` · ${Geo.format(near.km)} from ${escapeHtml(near.u.short)}` : ''}`;
  },

  async findAddress() {
    const q = document.getElementById('new-prop-address').value.trim();
    const box = document.getElementById('pin-results');
    if (q.length < 4) { Toast.info('Address', 'Type a longer address first'); return; }
    box.innerHTML = '<span style="font-size:var(--font-xs);color:var(--text-muted)">Searching…</span>';
    try {
      const results = await API.get('/geo/search?q=' + encodeURIComponent(q));
      if (!results.length) {
        box.innerHTML = '<span style="font-size:var(--font-xs);color:var(--text-muted)">No match. Try adding the city, or click the map to drop the pin yourself.</span>';
        return;
      }
      this._pinResults = results;
      box.innerHTML = results.map((r, i) => `<button type="button" onclick="LandlordDashboard.pickResult(${i})">📍 ${escapeHtml(r.label)}</button>`).join('');
      if (results.length === 1) this.pickResult(0);
    } catch (e) {
      box.innerHTML = `<span style="font-size:var(--font-xs);color:var(--accent-coral)">${escapeHtml(e.message)}</span>`;
    }
  },

  pickResult(i) {
    const r = this._pinResults && this._pinResults[i];
    if (!r) return;
    this.setPin(r.lat, r.lng, r.label);
    this.pinMap.setView([r.lat, r.lng], 17);
    document.getElementById('pin-results').innerHTML = '';
    if (r.city) this._pinCity = r.city;
  },

  handlePhotoUpload(input) {
    const preview = document.getElementById('prop-photos-preview');
    if (preview && input.files.length > 0) {
      preview.textContent = `✅ ${input.files.length} photo(s) selected`;
    }
  },

  handleCertUpload(input) {
    const preview = document.getElementById('prop-cert-preview');
    if (preview && input.files.length > 0) {
      preview.textContent = `✅ Certificate selected: ${input.files[0].name.substring(0, 20)}`;
    }
  },

  async addProperty(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Submitting...'; }

    const capacity = parseInt(document.getElementById('new-prop-capacity').value) || 1;
    const slots = parseInt(document.getElementById('new-prop-slots').value) || 1;
    const address = document.getElementById('new-prop-address').value;
    
    const fd = new FormData();
    fd.append('title', document.getElementById('new-prop-title').value);
    fd.append('address', address);
    fd.append('publicAddress', document.getElementById('new-prop-public').value.trim());
    fd.append('location', this._pinCity || address.split(',').pop()?.trim() || 'Manila');
    const lat = document.getElementById('new-prop-lat').value;
    const lng = document.getElementById('new-prop-lng').value;
    if (lat && lng) { fd.append('lat', lat); fd.append('lng', lng); }
    fd.append('price', parseInt(document.getElementById('new-prop-price').value));
    fd.append('capacity', capacity);
    fd.append('availableSlots', Math.min(slots, capacity));
    fd.append('type', document.getElementById('new-prop-type').value);
    fd.append('description', document.getElementById('new-prop-desc').value);
    fd.append('amenities', 'WiFi'); // default
    const leaseTerms = Lease.readCheckboxes('new-prop-lease');
    if (!leaseTerms.length) {
      Toast.error('Pick a lease term', 'Offer 6 months, 1 year, or both.');
      if (btn) { btn.disabled = false; btn.textContent = 'Submit Listing'; }
      return;
    }
    fd.append('leaseTerms', leaseTerms.join(','));

    const photoInput = document.getElementById('prop-photos');
    if (photoInput && photoInput.files) {
      for (let i = 0; i < photoInput.files.length; i++) {
        fd.append('photos', photoInput.files[i]);
      }
    }

    const certInput = document.getElementById('prop-cert');
    if (certInput && certInput.files && certInput.files.length > 0) {
      fd.append('certificate', certInput.files[0]);
    }

    try {
      await API.upload('/properties', fd);
      if (this.pinMap) { this.pinMap.remove(); this.pinMap = null; }
      this._pinCity = null;
      Modal.close();
      Toast.success('Listing Created!', 'Your property listing has been submitted for admin review.');
      Router.refresh();
    } catch (err) {
      Toast.error('Submission Failed', err.message);
      if (btn) { btn.disabled = false; btn.textContent = 'Submit Listing'; }
    }
  }
};

// Property Detail Page
const PropertyDetailPage = {
  render(propertyId) {
    const p = PROPERTIES_DATA.find(pr => pr.id === propertyId);
    if (!p) {
      return `<div class="rm-wrap detail"><div class="listing-empty"><h3>This room isn't listed anymore</h3>
        <p>It may have been taken down by the landlord.</p>
        <button class="btn btn-primary" style="margin-top:14px" onclick="Router.navigate('/properties')">Browse rooms</button></div></div>`;
    }

    const landlord = USERS_DATA.find(u => u.id === p.landlordId);
    const user = Auth.getCurrentUser();
    const photoUrls = (p.photos || []).map(url => API.fileUrl(url));
    const myApp = user && user.role === 'tenant' ? APPLICATIONS_DATA.find(a => a.tenantId === user.id && a.propertyId === p.id && ['Pending','Accepted','Approved','Moving Out'].includes(a.status)) : null;
    const hasApplied = !!myApp;
    window.__galleryPhotos = photoUrls;
    window.__galleryPropId = p.id;

    // Nearest other rooms to this one
    const similar = Geo.hasCoords(p)
      ? PROPERTIES_DATA.filter(pr => pr.id !== p.id && Geo.hasCoords(pr) && pr.availableSlots > 0)
          .sort((a, b) => Geo.km(p, a) - Geo.km(p, b)).slice(0, 3)
      : PROPERTIES_DATA.filter(pr => pr.id !== p.id && pr.location === p.location).slice(0, 3);

    const d = Geo.distanceInfo(p);
    const mins = d ? Geo.walkMinutes(d.km) : null;
    const listings = landlord ? PROPERTIES_DATA.filter(pr => pr.landlordId === landlord.id).length : 0;
    const isOwnListing = user && landlord && user.id === landlord.id;

    const gallery = photoUrls.length === 0
      ? `<div class="gallery one"><div class="g g-empty">No photos yet</div></div>`
      : `<div class="gallery ${photoUrls.length === 1 ? 'one' : photoUrls.length === 2 ? 'two' : ''}">
          ${photoUrls.slice(0, 3).map((url, i) => `
            <button class="g ${i === 2 && photoUrls.length > 3 ? 'gallery-more' : ''}" style="background-image:url('${escapeHtml(url)}')"
              onclick="PropertyDetailPage.viewPhoto(${i})" aria-label="View photo ${i + 1} of ${photoUrls.length}">
              ${i === 2 && photoUrls.length > 3 ? `<span>See all ${photoUrls.length} photos</span>` : ''}
            </button>`).join('')}
        </div>`;

    // One room at a time: renting (or signed for) another room means no new applications
    const myHome = user && user.role === 'tenant' ? APPLICATIONS_DATA.find(a => a.tenantId === user.id && a.propertyId !== p.id
      && (a.status === 'Approved' || (a.status === 'Accepted' && a.contract && a.contract.status === 'signed'))) : null;
    const primaryAction = isOwnListing ? '' :
      !user ? `<button class="btn btn-primary" onclick="Router.requireLogin()">Log in to apply</button>` :
      user.role !== 'tenant' ? '' :
      hasApplied ? (myApp.status === 'Pending'
        ? `<div class="applied-note">You've applied. The landlord will reply in Messages.</div>
           <button class="btn btn-secondary" onclick="Router.navigate('/applications')">View your application</button>`
        : myApp.status === 'Accepted'
        ? `<div class="applied-note">You got this room. Sign your contract to confirm.</div>
           <button class="btn btn-primary" onclick="Router.navigate('/contract/${myApp.id}')">Review and sign contract</button>`
        : `<div class="applied-note">${myApp.status === 'Moving Out' ? "You're moving out of this room." : 'You rent this room.'}</div>
           <button class="btn btn-secondary" onclick="Router.navigate('/applications')">Manage your tenancy</button>`) :
      myHome ? `<div class="applied-note">You already have a room. You can apply for another once you give move-out notice.</div>
           <button class="btn btn-secondary" onclick="Router.navigate('/applications')">Manage your tenancy</button>` :
      p.availableSlots === 0 ? `<button class="btn btn-secondary" disabled>No slots open right now</button>` :
      `<button class="btn btn-primary" onclick="PropertyDetailPage.apply('${p.id}')">Apply for this room</button>`;

    return `
      <div class="rm-wrap detail">
        <button class="back-link" onclick="Router.navigate('/properties')">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
          All rooms
        </button>

        <div class="detail-title">
          <h1>${escapeHtml(p.title)}</h1>
          <div class="sub">
            <span>${escapeHtml(user ? p.address : p.location)}</span>
            ${user && p.addressHidden ? '<span style="color:var(--muted)">Exact address shared once the landlord accepts you</span>' : ''}
            ${p.verified ? `<span class="vlabel">${Geo.vdot}Verified listing</span>` : ''}
            ${p.genderPreference !== 'Any' ? `<span class="badge badge-secondary">${escapeHtml(p.genderPreference)} only</span>` : ''}
          </div>
        </div>

        ${gallery}

        <div class="detail-cols">
          <div>
            <dl class="facts">
              <div><dt>Room type</dt><dd>${escapeHtml(p.type)}</dd></div>
              <div><dt>Fits</dt><dd>${p.capacity} ${p.capacity > 1 ? 'people' : 'person'}</dd></div>
              <div><dt>Open slots</dt><dd>${p.availableSlots} of ${p.capacity}</dd></div>
              <div><dt>Lease</dt><dd>${Lease.termsLabel(p.leaseTerms)}</dd></div>
            </dl>

            <section class="d-section" id="location-section">
              <div class="commute-head">
                <div class="commute-big" id="commute-big">
                  ${d ? (mins <= 30 ? `${mins} min walk` : Geo.format(d.km)) : 'Location'}
                  <small>${d ? `to ${escapeHtml(d.school.name || d.school.short)}` : 'This room isn\'t on the map yet.'}</small>
                </div>
                <label class="commute-school">Measure to ${Geo.schoolSelectHtml(`PropertyDetailPage.setSchool('${p.id}', this.value)`)}</label>
              </div>
              ${Geo.hasCoords(p) ? `
                <div id="property-map" class="rm-map"></div>
                <div class="route-stats" id="route-stats"></div>
                ${!user ? '<p style="font-size:0.88rem;color:var(--muted);margin-top:10px">The circle shows the general area. Log in to see the exact spot.</p>' : ''}
              ` : ''}
            </section>

            <section class="d-section">
              <h2>About this room</h2>
              <p>${escapeHtml(p.description)}</p>
            </section>

            ${p.amenities && p.amenities.length ? `
            <section class="d-section">
              <h2>What's included</h2>
              <ul class="amenity-list">
                ${p.amenities.map(a => `<li><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>${escapeHtml(a)}</li>`).join('')}
              </ul>
            </section>` : ''}

            ${p.rules && p.rules.length ? `
            <section class="d-section">
              <h2>House rules</h2>
              <ul class="rules-list">${p.rules.map(r => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
            </section>` : ''}

            ${similar.length ? `
            <section class="d-section">
              <h2>Other rooms nearby</h2>
              <div class="nearby-grid">${similar.map(s => PropertiesListPage.renderPropertyCard(s, 0, !!user)).join('')}</div>
            </section>` : ''}
          </div>

          <aside>
            <div class="book-card">
              <div class="book-price">₱${p.price.toLocaleString()} <small>a month</small></div>
              <div class="book-avail">${p.availableSlots > 0 ? `${p.availableSlots} slot${p.availableSlots > 1 ? 's' : ''} open` : 'Fully occupied'}</div>
              <dl class="movein">
                <div><dt>Security deposit (2 months)</dt><dd>₱${(p.price * 2).toLocaleString()}</dd></div>
                <div><dt>Advance (1 month)</dt><dd>₱${p.price.toLocaleString()}</dd></div>
                <div class="total"><dt>Due on move-in</dt><dd>₱${(p.price * 3).toLocaleString()}</dd></div>
              </dl>
              ${primaryAction}
              ${isOwnListing ? this.ownerPanel(p) : ''}
              ${!isOwnListing && landlord ? `<button class="btn btn-secondary" onclick="PropertyDetailPage.messageLandlord('${landlord.id}')">Message ${escapeHtml(landlord.fullName.split(' ')[0])}</button>` : ''}
              ${landlord ? `
              <div class="host">
                <div class="av" style="${landlord.photo ? `background-image:url('${escapeHtml(API.fileUrl(landlord.photo))}');font-size:0` : ''}">${landlord.photo ? '' : escapeHtml(landlord.avatar)}</div>
                <div>
                  <div class="nm">${user ? `<a href="#/user/${landlord.id}">${escapeHtml(landlord.fullName)}</a>` : escapeHtml(landlord.fullName)}${landlord.verificationBadge ? Geo.checkIcon.replace('Verified listing', 'ID verified') : ''}</div>
                  <div class="meta">Landlord with ${listings} listing${listings === 1 ? '' : 's'}</div>
                </div>
              </div>` : ''}
              ${user && user.role === 'admin' ? this.adminPanel(p, landlord) : ''}
              ${!isOwnListing && (!user || user.role !== 'admin') ? `
                <button class="report-link" onclick="Report.open('listing', '${p.id}')">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V4h11l-1 4h6v8H9l1-4H4"/></svg>
                  Report this listing</button>` : ''}
            </div>
          </aside>
        </div>
      </div>
    `;
  },

  // Moderation tools for admins
  adminPanel(p, landlord) {
    return `
      <div class="admin-tools">
        <div class="admin-tools-label">Admin</div>
        ${p.hiddenByAdmin
          ? `<p class="admin-tools-note">Hidden by RoomMe: ${escapeHtml(p.hiddenReason || '')}</p>
             <button class="btn btn-secondary btn-sm" onclick="AdminDashboard.restoreListing('${p.id}')">Put listing back</button>`
          : `<button class="btn btn-secondary btn-sm" onclick="AdminDashboard.hideListing('${p.id}')">Hide listing</button>`}
        ${landlord && landlord.role !== 'admin' ? (landlord.banned
          ? `<button class="btn btn-secondary btn-sm" onclick="AdminDashboard.unbanUser('${landlord.id}')">Restore landlord's account</button>`
          : `<button class="btn btn-ghost btn-sm" style="color:var(--rose)" onclick="AdminDashboard.banUser('${landlord.id}')">Suspend landlord</button>`) : ''}
      </div>`;
  },

  // Controls a landlord sees on their own listing
  ownerPanel(p) {
    const tenants = APPLICATIONS_DATA.filter(a => a.propertyId === p.id && ['Approved', 'Moving Out'].includes(a.status)).length;
    if (p.hiddenByAdmin) return `
      <div class="applied-note" style="background:#FDEDEA;color:var(--ink)">
        <strong>RoomMe hid this listing.</strong> ${escapeHtml(p.hiddenReason || '')}<br>
        Students can't find or apply for it. Reply to our email or message support if you think this is a mistake.
      </div>
      <button class="btn btn-secondary" onclick="PropertyDetailPage.editListing('${p.id}')">Edit details</button>`;
    return `
      <div class="applied-note" style="background:var(--sand);color:var(--ink-2)">
        ${p.listed === false ? 'Hidden from search. Students can\'t find or apply for it.' : 'Listed. Students can find and apply.'}
        ${tenants ? `<br>${tenants} tenant${tenants > 1 ? 's' : ''} live${tenants > 1 ? '' : 's'} here.` : ''}
      </div>
      <button class="btn btn-primary" onclick="PropertyDetailPage.editListing('${p.id}')">Edit details</button>
      <button class="btn btn-secondary" onclick="PropertyDetailPage.setListed('${p.id}', ${p.listed === false})">${p.listed === false ? 'Show in search' : 'Hide from search'}</button>
      <button class="btn btn-ghost" style="color:var(--rose)" onclick="PropertyDetailPage.deleteListing('${p.id}')">Delete listing</button>`;
  },

  editListing(id) {
    const p = PROPERTIES_DATA.find(x => x.id === id);
    if (!p) return;
    Modal.show('Edit listing', `
      <form onsubmit="event.preventDefault(); PropertyDetailPage.saveListing('${id}')" style="display:flex;flex-direction:column;gap:14px">
        <div class="form-group"><label class="form-label" for="ed-title">Title</label>
          <input class="form-input" id="ed-title" required maxlength="120" value="${escapeHtml(p.title)}" /></div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">
          <div class="form-group"><label class="form-label" for="ed-price">Monthly rent (₱)</label>
            <input class="form-input" id="ed-price" type="number" min="1" required value="${p.price}" /></div>
          <div class="form-group"><label class="form-label" for="ed-cap">Fits</label>
            <input class="form-input" id="ed-cap" type="number" min="1" required value="${p.capacity}" /></div>
          <div class="form-group"><label class="form-label" for="ed-slots">Open slots</label>
            <input class="form-input" id="ed-slots" type="number" min="0" required value="${p.availableSlots}" /></div>
        </div>
        <div class="form-group"><label class="form-label" for="ed-public">What students see as the address</label>
          <input class="form-input" id="ed-public" maxlength="120" value="${escapeHtml(p.publicAddress || '')}" placeholder="e.g. Avida Towers Sola, Tower 2" />
          <small style="color:var(--muted)">The building or tower is enough. Your exact address${p.address ? ` (${escapeHtml(p.address)})` : ''} only goes to the student you accept. Blank shows just the city.</small></div>
        <div class="form-group"><span class="form-label">Lease terms you offer</span>${Lease.checkboxes('ed-lease', p.leaseTerms || [6, 12])}
          <small style="color:var(--muted)">Changes apply to new applications. Signed contracts keep their term.</small></div>
        <div class="form-group"><label class="form-label" for="ed-desc">Description</label>
          <textarea class="form-textarea" id="ed-desc" rows="4" maxlength="2000">${escapeHtml(p.description || '')}</textarea></div>
        <p style="font-size:0.88rem;color:var(--muted)">A new price applies to rent bills created from now on.</p>
        <button class="btn btn-primary" type="submit" id="ed-save">Save changes</button>
      </form>`);
  },

  async saveListing(id) {
    const btn = document.getElementById('ed-save');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
    if (!Lease.readCheckboxes('ed-lease').length) {
      Toast.error('Pick a lease term', 'Offer 6 months, 1 year, or both.');
      if (btn) { btn.disabled = false; btn.textContent = 'Save changes'; }
      return;
    }
    try {
      await API.put(`/properties/${id}`, {
        title: document.getElementById('ed-title').value.trim(),
        price: Number(document.getElementById('ed-price').value),
        capacity: Number(document.getElementById('ed-cap').value),
        availableSlots: Number(document.getElementById('ed-slots').value),
        description: document.getElementById('ed-desc').value.trim(),
        publicAddress: document.getElementById('ed-public').value.trim(),
        leaseTerms: Lease.readCheckboxes('ed-lease'),
      });
      Modal.close();
      Toast.success('Listing updated', 'Students see the new details now.');
      Router.refresh();
    } catch (e) {
      Toast.error("Couldn't save", e.message);
      if (btn) { btn.disabled = false; btn.textContent = 'Save changes'; }
    }
  },

  async setListed(id, listed) {
    try {
      await API.put(`/properties/${id}`, { listed });
      Toast.success(listed ? 'Listing shown' : 'Listing hidden', listed ? 'Students can find and apply again.' : "Current tenants aren't affected.");
      Router.refresh();
    } catch (e) {
      Toast.error("Couldn't update", e.message);
    }
  },

  deleteListing(id) {
    Modal.confirm('Delete this listing?', 'It disappears from RoomMe, and pending applicants are told it was taken down. Past payments and requests stay in your records.', async () => {
      try {
        await API.delete(`/properties/${id}`);
        Toast.success('Listing deleted', 'It no longer appears on RoomMe.');
        Router.navigate('/properties');
      } catch (e) {
        Toast.error("Couldn't delete", e.message);
      }
    }, 'Delete listing', true);
  },

  messageLandlord(landlordId) {
    if (!Auth.getCurrentUser()) { Router.requireLogin(); return; }
    MessagesPage.startConversation(landlordId);
  },

  map: null,

  afterRender(id) {
    if (!Geo.universities.length) {
      Geo.load().then(list => { if (list.length && window.location.hash === '#/property/' + id) Router.refresh(); });
      return;
    }
    this.drawMap(id);
  },

  setSchool(id, schoolId) {
    Geo.setSchoolId(schoolId);
    Router.refresh();
  },

  async drawMap(id) {
    const p = PROPERTIES_DATA.find(pr => pr.id === id);
    const el = document.getElementById('property-map');
    if (!p || !el || !Geo.hasCoords(p) || !Geo.available()) return;
    if (this.map) { this.map.remove(); this.map = null; }
    const map = Geo.createMap(el, { center: [p.lat, p.lng], zoom: 15 });
    if (!map) return;
    this.map = map;
    const loggedIn = !!Auth.getCurrentUser();

    if (loggedIn && p.addressHidden) {
      // Rounded pin: show the area, not the door
      L.circle([p.lat, p.lng], { radius: 150, color: '#D62E17', weight: 2, fillOpacity: 0.12 }).addTo(map)
        .bindPopup(`<strong>${escapeHtml(p.title)}</strong><br>${escapeHtml(p.address)}<br><small>Exact spot shared once you're accepted</small>`);
    } else if (loggedIn) {
      L.marker([p.lat, p.lng], { icon: Geo.pin('home') }).addTo(map).bindPopup(`<strong>${escapeHtml(p.title)}</strong><br>${escapeHtml(p.address)}`);
    } else {
      L.circle([p.lat, p.lng], { radius: 350, color: '#1F5C4B', weight: 1, fillOpacity: 0.15 }).addTo(map);
    }

    const stats = document.getElementById('route-stats');
    const d = Geo.distanceInfo(p);
    const school = d && d.school && d.school.lat != null ? d.school : null;
    if (!school) {
      if (stats) stats.innerHTML = '';
      return;
    }
    L.marker([school.lat, school.lng], { icon: Geo.pin('school') }).addTo(map).bindPopup(`<strong>${escapeHtml(school.name)}</strong>`);
    map.fitBounds([[p.lat, p.lng], [school.lat, school.lng]], { padding: [50, 50], maxZoom: 16 });

    const stat = (value, label) => `<div class="route-stat"><div class="route-stat-value">${value}</div><div class="route-stat-label">${label}</div></div>`;
    if (stats) stats.innerHTML = stat(Geo.format(d.km), `Straight line to ${escapeHtml(school.short)}`) + stat('Checking…', 'Walking route');

    // Real walking route (only for logged-in users, since it reveals the exact spot)
    const route = loggedIn ? await Geo.walkingRoute(p, school) : null;
    if (this.map !== map) return; // user navigated away
    if (route) {
      L.polyline(route.coords, { color: '#1F5C4B', weight: 4, opacity: 0.85, dashArray: '6 8' }).addTo(map);
      const walk = route.minutes >= 60 ? `${Math.floor(route.minutes / 60)} hr ${route.minutes % 60} min` : `${route.minutes} min`;
      const big = document.getElementById('commute-big');
      if (big && route.minutes <= 60) big.firstChild.textContent = `${route.minutes} min walk `;
      stats.innerHTML = stat(Geo.format(d.km), `Straight line to ${escapeHtml(school.short)}`)
        + stat(Geo.format(route.km), 'Walking distance')
        + stat('🚶 ' + walk, 'Walking time');
    } else {
      const est = Geo.walkMinutes(d.km);
      stats.innerHTML = stat(Geo.format(d.km), `Straight line to ${escapeHtml(school.short)}`)
        + (est <= 45 ? stat('About ' + est + ' min', 'Walking time, estimated') : stat('Too far to walk', 'Plan on a jeepney, train or ride'));
    }
  },

  getAmenityIcon(amenity) {
    const icons = {
      'WiFi': '📶', 'Air Conditioning': '❄️', 'Private Bathroom': '🚿', 'Kitchen': '🍳',
      'Laundry': '👕', 'Study Desk': '📚', 'CCTV': '📹', 'Pool': '🏊', 'Gym': '💪',
      'Parking': '🅿️', '24/7 Security': '🔒', 'Elevator': '🛗', 'Balcony': '🌅',
      'Shared Bathroom': '🚿', 'Common Kitchen': '🍳', 'Shared Kitchen': '🍳',
      'Common Area': '🛋️', 'Water Dispenser': '💧', 'Individual Locker': '🔐',
      'Wardrobe': '👔', 'Cleaning Service': '🧹', 'Concierge': '🛎️', 'Washer/Dryer': '👕',
      'Function Room': '🎤', 'Smart Home': '🏠', 'Spa': '💆', 'Garden': '🌿',
      'Study Area': '📖', 'Rooftop Access': '🌆', 'Study Room': '📖',
      'Rooftop Garden': '🌱', 'Solar Power': '☀️', 'Bike Parking': '🚲', 'Study Nook': '📚'
    };
    return icons[amenity] || '✓';
  },

  apply(propertyId) {
    const user = Auth.getCurrentUser();
    if (!user) { Router.requireLogin(); return; }

    const existing = APPLICATIONS_DATA.find(a => a.tenantId === user.id && a.propertyId === propertyId && ['Pending','Accepted','Approved','Moving Out'].includes(a.status));
    if (existing) {
      Toast.warning('Already Applied', 'You have already applied for this property');
      return;
    }

    const p = PROPERTIES_DATA.find(x => x.id === propertyId);
    const terms = (p && p.leaseTerms) || Lease.TERMS;
    Modal.show('Apply for this room', `
      <form onsubmit="PropertyDetailPage.submitApplication(event, '${propertyId}')" class="apply-form">
        <fieldset class="form-group">
          <legend class="form-label">How long do you want to stay?</legend>
          <div class="lease-choices">
            ${terms.map((t, i) => `<label class="lease-choice"><input type="radio" name="apply-lease" value="${t}" ${i === terms.length - 1 ? 'checked' : ''} /><span>${Lease.label(t)}</span></label>`).join('')}
          </div>
          ${terms.length === 1 ? `<small style="color:var(--muted)">This landlord only offers ${Lease.label(terms[0])}.</small>` : ''}
        </fieldset>
        <div class="form-group">
          <label class="form-label" for="apply-movein">When would you like to move in?</label>
          <input class="form-input" type="date" id="apply-movein" min="${Lease.addDays(0)}" max="${Lease.addDays(180)}" value="${Lease.addDays(14)}" required />
          <small style="color:var(--muted)">The landlord confirms the date in your contract.</small>
        </div>
        <div class="form-group">
          <label class="form-label" for="apply-message">Message to the landlord</label>
          <textarea class="form-textarea" id="apply-message" maxlength="1000" placeholder="Introduce yourself: your course, your schedule, and anything they should know." required></textarea>
        </div>
        <p class="apply-note">The landlord sees your name, school and year level. If they accept, you'll get a contract to read and sign before you pay anything.
          After you sign, RoomMe charges a one-time ₱${Lease.fee()} service fee to confirm your room. Applying is free.</p>
        <button type="submit" class="btn btn-primary w-full" id="apply-send">Send application</button>
      </form>
    `);
  },

  async submitApplication(e, propertyId) {
    e.preventDefault();
    const btn = document.getElementById('apply-send');
    const lease = document.querySelector('input[name="apply-lease"]:checked');
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
    try {
      await API.post('/applications', {
        propertyId,
        leaseMonths: lease ? Number(lease.value) : undefined,
        desiredMoveIn: document.getElementById('apply-movein').value,
        message: document.getElementById('apply-message').value.trim(),
      });
      Modal.close();
      Toast.success('Application sent', "The landlord will reply in Messages. If they accept, you'll get a contract to sign.");
      Router.navigate('/applications');
    } catch (err) {
      Toast.error("Application not sent", err.message);
      if (btn) { btn.disabled = false; btn.textContent = 'Send application'; }
    }
  },

  // Gallery helpers — use window.__galleryPhotos to avoid inline string quoting issues
  setMainPhoto(index) {
    const photos = window.__galleryPhotos || [];
    if (!photos[index]) return;
    const main = document.getElementById('gallery-main');
    if (main) {
      main.style.backgroundImage = `url('${photos[index]}')`;
      main.onclick = () => this.viewPhoto(index);
    }
    // Update active thumbnail styling
    photos.forEach((_, i) => {
      const thumb = document.getElementById(`gallery-thumb-${i}`);
      if (thumb) {
        thumb.style.borderColor = i === index ? 'var(--accent-primary)' : 'transparent';
        thumb.style.opacity = i === index ? '1' : '0.6';
      }
    });
  },

  viewPhoto(index) {
    const photos = window.__galleryPhotos || [];
    if (typeof index === 'string') {
      // Legacy call with URL directly (e.g. from old onclick)
      Modal.show('Photo', `<div style="background:#000;border-radius:var(--radius-lg);overflow:hidden;text-align:center;padding:var(--space-2)"><img src="${index}" style="max-width:100%;max-height:75vh;object-fit:contain" /></div>`);
      return;
    }
    const url = photos[index];
    if (!url) return;
    // Multi-photo lightbox with prev/next
    const prevBtn = index > 0 ? `<button onclick="PropertyDetailPage.viewPhoto(${index - 1})" style="position:absolute;left:var(--space-3);top:50%;transform:translateY(-50%);background:rgba(0,0,0,0.5);border:none;color:white;font-size:1.5rem;padding:0.5rem 0.7rem;border-radius:50%;cursor:pointer">&lsaquo;</button>` : '';
    const nextBtn = index < photos.length - 1 ? `<button onclick="PropertyDetailPage.viewPhoto(${index + 1})" style="position:absolute;right:var(--space-3);top:50%;transform:translateY(-50%);background:rgba(0,0,0,0.5);border:none;color:white;font-size:1.5rem;padding:0.5rem 0.7rem;border-radius:50%;cursor:pointer">&rsaquo;</button>` : '';
    Modal.show(`Photo ${index + 1} of ${photos.length}`, `
      <div style="position:relative;background:#000;border-radius:var(--radius-lg);overflow:hidden;text-align:center;padding:var(--space-2)">
        ${prevBtn}
        <img src="${url}" style="max-width:100%;max-height:72vh;object-fit:contain" />
        ${nextBtn}
      </div>
      <div style="display:flex;gap:var(--space-2);margin-top:var(--space-3);flex-wrap:wrap;justify-content:center">
        ${photos.map((p, i) => `<img src="${p}" onclick="PropertyDetailPage.viewPhoto(${i})" style="height:48px;width:64px;object-fit:cover;border-radius:var(--radius-sm);cursor:pointer;opacity:${i === index ? 1 : 0.5};border:2px solid ${i === index ? 'var(--accent-primary)' : 'transparent'}" />`).join('')}
      </div>
    `);
  },

  openAllPhotos() {
    this.viewPhoto(0);
  }
};

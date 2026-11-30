// Property Detail Page
const PropertyDetailPage = {
  render(propertyId) {
    const p = PROPERTIES_DATA.find(pr => pr.id === propertyId);
    if (!p) return '<div class="properties-page"><h2>Property not found</h2></div>';

    const landlord = USERS_DATA.find(u => u.id === p.landlordId);
    const user = Auth.getCurrentUser();
    const similar = PROPERTIES_DATA.filter(pr => pr.id !== p.id && pr.location === p.location).slice(0, 3);
    const photoUrls = (p.photos || []).map(url => url.startsWith('/uploads') ? (window.location.origin + url) : url);
    const hasApplied = user && user.role === 'tenant' && APPLICATIONS_DATA.some(a => a.tenantId === user.id && a.propertyId === p.id);
    // Store photos on window so gallery functions can access them
    window.__galleryPhotos = photoUrls;
    window.__galleryPropId = p.id;

    return `
      <div class="property-detail page-transition">
        <div class="property-detail-back" onclick="Router.navigate('/properties')">
          ← Back to listings
        </div>        <!-- Dynamic Gallery -->
        <div class="property-detail-gallery" id="prop-gallery" style="display:flex; flex-direction:column; gap:var(--space-2)">
          <div class="property-detail-gallery-main" id="gallery-main"
            style="height:400px; width:100%; border-radius:var(--radius-lg); transition: background-image 0.3s ease; ${photoUrls.length > 0 ? `background-image:url('${photoUrls[0]}');background-size:cover;background-position:center;cursor:pointer;` : 'background:var(--bg-glass); display:flex; align-items:center; justify-content:center; font-size:4rem;'}"
            ${photoUrls.length > 0 ? `onclick="PropertyDetailPage.viewPhoto(0)"` : ''}>
            ${photoUrls.length === 0 ? '🏠' : ''}
          </div>
          ${photoUrls.length > 1 ? `
          <div style="display:flex; gap:var(--space-2); overflow-x:auto; padding-bottom:var(--space-1); scroll-snap-type:x mandatory; scrollbar-width:thin;">
            ${photoUrls.map((url, i) => `
              <div style="flex:0 0 120px; height:85px; border-radius:var(--radius-md); background-image:url('${url}'); background-size:cover; background-position:center; cursor:pointer; scroll-snap-align:start; border:2px solid ${i === 0 ? 'var(--accent-primary)' : 'transparent'}; opacity:${i === 0 ? '1' : '0.6'}; transition:all 0.2s ease"
                onclick="PropertyDetailPage.setMainPhoto(${i})" id="gallery-thumb-${i}"></div>
            `).join('')}
          </div>
          ` : ''}
        </div>
        
        <div class="property-detail-content">
          <!-- Main Info -->
          <div class="property-detail-info">
            <div style="display:flex;gap:var(--space-2);margin-bottom:var(--space-3)">
              ${p.verified ? '<span class="badge badge-primary">✓ Verified</span>' : '<span class="badge badge-amber">Unverified</span>'}
              <span class="badge badge-sky">${p.type}</span>
              ${p.genderPreference !== 'Any' ? `<span class="badge badge-secondary">${p.genderPreference} Only</span>` : ''}
              ${hasApplied ? '<span class="badge badge-primary" style="background:rgba(0,212,170,0.9);color:#fff">✓ Applied</span>' : ''}
            </div>
            <h1>${escapeHtml(p.title)}</h1>
            <div class="property-detail-location">📍 ${escapeHtml(user ? p.address : p.location)}</div>

            <div class="property-detail-meta">
              <div class="property-detail-meta-item">
                <div class="property-detail-meta-value">₱${p.price.toLocaleString()}</div>
                <div class="property-detail-meta-label">Monthly Rent</div>
              </div>
              <div class="property-detail-meta-item">
                <div class="property-detail-meta-value">${p.capacity}</div>
                <div class="property-detail-meta-label">Max Capacity</div>
              </div>
              <div class="property-detail-meta-item">
                <div class="property-detail-meta-value">${p.availableSlots}</div>
                <div class="property-detail-meta-label">Available Slots</div>
              </div>
              <div class="property-detail-meta-item">
                <div class="property-detail-meta-value">⭐ ${p.rating}</div>
                <div class="property-detail-meta-label">${p.reviews} Reviews</div>
              </div>
              <div class="property-detail-meta-item">
                <div class="property-detail-meta-value">${(() => { const d = Geo.distanceInfo(p); return d ? Geo.format(d.km) : '—'; })()}</div>
                <div class="property-detail-meta-label">${(() => { const d = Geo.distanceInfo(p); return d ? 'To ' + escapeHtml(d.school.short) : 'From University'; })()}</div>
              </div>
            </div>

            <div class="property-detail-section">
              <h3>Description</h3>
              <p>${escapeHtml(p.description)}</p>
            </div>

            <div class="property-detail-section" id="location-section">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-3);flex-wrap:wrap;margin-bottom:var(--space-3)">
                <h3 style="margin:0">Location & Commute</h3>
                <label class="distance-school-picker">🎓 ${Geo.schoolSelectHtml(`PropertyDetailPage.setSchool('${p.id}', this.value)`)}</label>
              </div>
              ${Geo.hasCoords(p) ? `
                <div id="property-map" class="rm-map"></div>
                <div class="route-stats" id="route-stats"></div>
                ${!user ? '<p style="font-size:var(--font-xs);color:var(--text-muted);margin-top:var(--space-2)">🔒 Approximate area shown. Log in to see the exact location.</p>' : ''}
              ` : `<p style="color:var(--text-muted);font-size:var(--font-sm)">📍 This listing hasn't been placed on the map yet.</p>`}
            </div>

            <div class="property-detail-section">
              <h3>Amenities</h3>
              <div class="amenities-grid">
                ${p.amenities.map(a => `
                  <div class="amenity-item">
                    <span>${this.getAmenityIcon(a)}</span>
                    <span>${a}</span>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="property-detail-section">
              <h3>House Rules</h3>
              <ul style="list-style:none;display:flex;flex-direction:column;gap:var(--space-2)">
                ${p.rules.map(r => `<li style="font-size:var(--font-sm);color:var(--text-secondary)">📌 ${r}</li>`).join('')}
              </ul>
            </div>

            ${similar.length > 0 ? `
              <div class="property-detail-section">
                <h3>Similar Properties Nearby</h3>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:var(--space-4)">
                  ${similar.map(s => `
                    <div style="border-radius:var(--radius-lg);overflow:hidden;cursor:pointer;border:1px solid var(--border-color);background:var(--bg-card)" onclick="Router.navigate('/property/${s.id}')">
                      <div style="height:120px;${s.photos && s.photos[0] ? `background-image:url('${s.photos[0]}');background-size:cover;background-position:center;` : 'background:var(--bg-glass);display:flex;align-items:center;justify-content:center;font-size:2rem'}">
                        ${!s.photos || !s.photos[0] ? '🏠' : ''}
                      </div>
                      <div style="padding:var(--space-3)">
                        <div style="font-size:var(--font-sm);font-weight:600">${s.title}</div>
                        <div style="color:var(--accent-primary);font-weight:700;margin-top:var(--space-1)">₱${s.price.toLocaleString()}/mo</div>
                        <div style="font-size:var(--font-xs);color:var(--text-muted);margin-top:2px">⭐ ${s.rating} • ${s.type}</div>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <!-- Sidebar -->
          <div class="property-detail-sidebar">
            <div class="apply-card">
              <div class="apply-card-price">₱${p.price.toLocaleString()} <span>/month</span></div>
              <div class="apply-card-details">
                <div class="apply-card-detail">
                  <span class="apply-card-detail-label">Room Type</span>
                  <span class="apply-card-detail-value">${p.type}</span>
                </div>
                <div class="apply-card-detail">
                  <span class="apply-card-detail-label">Available Slots</span>
                  <span class="apply-card-detail-value">${p.availableSlots} of ${p.capacity}</span>
                </div>
                <div class="apply-card-detail">
                  <span class="apply-card-detail-label">Distance</span>
                  <span class="apply-card-detail-value">${(() => { const d = Geo.distanceInfo(p); return d ? Geo.format(d.km) + ' to ' + escapeHtml(d.school.short) : '—'; })()}</span>
                </div>
                <div class="apply-card-detail">
                  <span class="apply-card-detail-label">Gender Pref.</span>
                  <span class="apply-card-detail-value">${p.genderPreference}</span>
                </div>
              </div>
              <div class="apply-card-detail" style="border-top:1px solid var(--border-color);padding-top:var(--space-2);margin-top:var(--space-1)">
                  <span class="apply-card-detail-label">Security Deposit (2 months)</span>
                  <span class="apply-card-detail-value">₱${(p.price * 2).toLocaleString()}</span>
                </div>
                <div class="apply-card-detail" style="border-top:1px solid var(--border-color);padding-top:var(--space-2);margin-top:var(--space-1)">
                  <span class="apply-card-detail-label">1 Month Advance</span>
                  <span class="apply-card-detail-value">₱${p.price.toLocaleString()}</span>
                </div>
                <div class="apply-card-detail" style="border-top:1px solid var(--border-color);padding-top:var(--space-2);margin-top:var(--space-1);font-weight:700">
                  <span class="apply-card-detail-label">Total Move-In Cost</span>
                  <span class="apply-card-detail-value" style="color:var(--accent-primary)">₱${(p.price * 4).toLocaleString()}</span>
                </div>
              ${user && user.role === 'tenant' ? (
                hasApplied ? `
                  <div style="display:flex;align-items:center;gap:var(--space-2);padding:var(--space-3);background:rgba(0,212,170,0.08);border:1px solid rgba(0,212,170,0.3);border-radius:var(--radius-md);margin-bottom:var(--space-3)">
                    <span style="font-size:1.2rem">✅</span>
                    <div><div style="font-weight:600;color:var(--accent-primary)">Already Applied</div>
                    <div style="font-size:var(--font-xs);color:var(--text-muted)">Your application is under review</div></div>
                  </div>
                  <button class="btn btn-secondary btn-lg w-full" onclick="Router.navigate('/applications')">View My Application</button>
                ` : `
                  <button class="btn btn-primary btn-lg w-full" onclick="PropertyDetailPage.apply('${p.id}')">Apply for Room</button>
                `
              ) : !user ? `
                <button class="btn btn-primary btn-lg w-full" onclick="Router.navigate('/login')">Log In to Apply</button>
              ` : ''}
              <button class="btn btn-secondary btn-lg w-full" style="margin-top:var(--space-3)" onclick="Router.navigate('/messages')">Message Landlord</button>
            </div>

            ${landlord ? `
              <div class="landlord-card">
                <div class="landlord-avatar">${landlord.avatar}</div>
                <div class="landlord-info">
                  <h4>${landlord.fullName} ${landlord.verificationBadge ? '✓' : ''}</h4>
                  <p>Property Owner • ${PROPERTIES_DATA.filter(pr => pr.landlordId === landlord.id).length} listings</p>
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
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

    if (loggedIn) {
      L.marker([p.lat, p.lng], { icon: Geo.pin('home') }).addTo(map).bindPopup(`<strong>${escapeHtml(p.title)}</strong><br>${escapeHtml(p.address)}`);
    } else {
      L.circle([p.lat, p.lng], { radius: 350, color: '#00d4aa', weight: 1, fillOpacity: 0.15 }).addTo(map);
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
    if (stats) stats.innerHTML = stat(Geo.format(d.km), `Straight line to ${escapeHtml(school.short)}`) + stat('…', 'Walking route');

    // Real walking route (only for logged-in users, since it reveals the exact spot)
    const route = loggedIn ? await Geo.walkingRoute(p, school) : null;
    if (this.map !== map) return; // user navigated away
    if (route) {
      L.polyline(route.coords, { color: '#00d4aa', weight: 4, opacity: 0.85, dashArray: '6 8' }).addTo(map);
      const walk = route.minutes >= 60 ? `${Math.floor(route.minutes / 60)} hr ${route.minutes % 60} min` : `${route.minutes} min`;
      stats.innerHTML = stat(Geo.format(d.km), `Straight line to ${escapeHtml(school.short)}`)
        + stat(Geo.format(route.km), 'Walking distance')
        + stat('🚶 ' + walk, 'Walking time');
    } else {
      stats.innerHTML = stat(Geo.format(d.km), `Straight line to ${escapeHtml(school.short)}`)
        + stat('🚶 ~' + Math.max(1, Math.round(d.km * 1.3 / 5 * 60)) + ' min', 'Est. walking time');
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
    if (!user) { Router.navigate('/login'); return; }

    const existing = APPLICATIONS_DATA.find(a => a.tenantId === user.id && a.propertyId === propertyId);
    if (existing) {
      Toast.warning('Already Applied', 'You have already applied for this property');
      return;
    }

    Modal.show('Apply for this Property', `
      <form onsubmit="PropertyDetailPage.submitApplication(event, '${propertyId}')" style="display:flex;flex-direction:column;gap:var(--space-4)">
        <div class="form-group">
          <label class="form-label">Message to Landlord</label>
          <textarea class="form-textarea" id="apply-message" placeholder="Introduce yourself and explain why you're a good tenant..." required></textarea>
        </div>
        <div style="padding:0.75rem;background:rgba(0,212,170,0.05);border:1px solid rgba(0,212,170,0.1);border-radius:var(--radius-md);font-size:var(--font-sm);color:var(--text-secondary)">
          ℹ️ Your profile information (name, university, year level) will be shared with the landlord.
        </div>
        <button type="submit" class="btn btn-primary w-full">Submit Application</button>
      </form>
    `);
  },

  async submitApplication(e, propertyId) {
    e.preventDefault();
    const user = Auth.getCurrentUser();
    
    try {
      await API.post('/applications', {
        propertyId,
        message: document.getElementById('apply-message').value
      });
      
      Modal.close();
      Toast.success('Application Received', 'Your application has been submitted to the landlord.');
      Router.navigate('/applications');
    } catch (e) {
      Toast.error('Submission Failed', e.message);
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

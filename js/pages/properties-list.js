// Listings page — rooms on the left, map on the right, sorted by walk to campus
const PropertiesListPage = {
  viewMode: 'split', // 'split' (list + map) or 'grid'
  sortBy: null, // null = closest first when a campus is chosen, otherwise newest
  map: null,
  markers: {},
  filters: { search: '', priceMin: 0, priceMax: 50000, type: '', location: '', amenities: [] },

  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-9.2-8.6C1.4 8.6 3 5 6.6 5c2 0 3.4 1.1 4.1 2.3h2.6C14 6.1 15.4 5 17.4 5 21 5 22.6 8.6 21.2 11.4 19 15.6 12 20 12 20z" fill="none" stroke="#1C2620" stroke-width="1.8" stroke-linejoin="round"/></svg>',

  render() {
    const user = Auth.getCurrentUser();
    const isLoggedIn = !!user;
    const isLandlord = user && user.role === 'landlord';
    const properties = this.getFiltered();
    const types = [...new Set(PROPERTIES_DATA.map(p => p.type))].sort();
    const school = Geo.getSchool();

    const heading = isLandlord ? 'Your listings' : school ? `Rooms near ${escapeHtml(school.short)}` : 'Rooms near campus';

    return `
      <div class="rm-wrap listings">
        <div class="listings-head">
          <div>
            <h1>${heading}</h1>
            <p id="result-count">${this.countText(properties.length)}</p>
          </div>
          <div style="display:flex;gap:10px;align-items:center">
            ${isLandlord ? '<button class="btn btn-primary" onclick="LandlordDashboard.showAddPropertyModal()">Add a listing</button>' : ''}
            ${isLoggedIn ? `<div class="view-switch" role="group" aria-label="Layout">
              <button aria-pressed="${this.mode() === 'split'}" onclick="PropertiesListPage.setView('split')">List and map</button>
              <button aria-pressed="${this.viewMode === 'grid'}" onclick="PropertiesListPage.setView('grid')">Grid</button>
            </div>` : ''}
          </div>
        </div>

        ${!isLoggedIn ? `
          <div class="guest-note">
            <span>Log in to see every room and the map, and to message landlords and apply.</span>
            <button class="btn btn-secondary btn-sm" onclick="Router.requireLogin()">Log in</button>
          </div>` : ''}

        <div class="filter-bar">
          <input class="form-input search" type="search" placeholder="Search by name or area" aria-label="Search rooms"
            value="${escapeHtml(this.filters.search)}" oninput="PropertiesListPage.updateFilter('search', this.value)" />
          <label class="budget" title="Maximum monthly rent">
            <span>₱</span>
            <input class="form-input" inputmode="numeric" placeholder="Max budget" aria-label="Maximum monthly rent"
              value="${this.filters.priceMax && this.filters.priceMax < 50000 ? this.filters.priceMax : ''}"
              oninput="PropertiesListPage.updateFilter('priceMax', parseInt(this.value.replace(/[^\\d]/g, '')) || 50000)" />
          </label>
          <div class="school" title="Measure walking time to">${Geo.schoolSelectHtml('PropertiesListPage.setSchool(this.value)')}</div>
          <div class="type-chips" role="group" aria-label="Room type">
            <button class="chip" data-type="" aria-pressed="${this.filters.type === ''}" onclick="PropertiesListPage.setType('')">Any type</button>
            ${types.map(t => `<button class="chip" data-type="${escapeHtml(t)}" aria-pressed="${this.filters.type === t}" onclick="PropertiesListPage.setType(this.dataset.type)">${escapeHtml(t)}</button>`).join('')}
          </div>
          <span class="spacer"></span>
          <select class="form-select sort" id="prop-sort" aria-label="Sort" onchange="PropertiesListPage.sort(this.value)">
            ${[['distance', 'Closest to campus'], ['newest', 'Newest'], ['price-low', 'Lowest price'], ['price-high', 'Highest price'], ['rating', 'Top rated']]
              .map(([v, l]) => `<option value="${v}" ${this.currentSort() === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>

        <div class="listings-body ${this.mode() === 'split' ? 'split' : ''}">
          <div class="listing-grid" id="properties-results-grid">${this.renderCards(properties)}</div>
          ${this.mode() === 'split' ? '<div class="listings-map"><div id="properties-map" class="rm-map"></div></div>' : ''}
        </div>
        <div id="properties-gate">${this.gateHtml(properties.length)}</div>
      </div>
    `;
  },

  GUEST_LIMIT: 6,

  // Guests don't get the map, only the grid
  mode() {
    return Auth.getCurrentUser() ? this.viewMode : 'grid';
  },

  // Shown under the first rooms for guests
  gateHtml(total) {
    if (Auth.getCurrentUser() || total <= this.GUEST_LIMIT) return '';
    return `
      <div class="listing-gate">
        <h2>Log in to see more rooms</h2>
        <p>Log in to see every room near your campus, plus the map, and message landlords.</p>
        <div class="listing-gate-actions">
          <button class="btn btn-primary" onclick="Router.requireLogin()">Log in</button>
          <button class="btn btn-secondary" onclick="Router.navigate('/register')">Create an account</button>
        </div>
      </div>`;
  },

  currentSort() {
    return this.sortBy || (Geo.getSchool() ? 'distance' : 'newest');
  },

  countText(n) {
    return n === 1 ? '1 room' : `${n} rooms`;
  },

  renderCards(properties) {
    if (!properties.length) {
      return `<div class="listing-empty"><h3>No rooms match these filters</h3><p>Raise your budget or pick another room type.</p>
        <button class="btn btn-secondary" style="margin-top:14px" onclick="PropertiesListPage.clearFilters()">Clear filters</button></div>`;
    }
    const isLoggedIn = !!Auth.getCurrentUser();
    const shown = isLoggedIn ? properties : properties.slice(0, this.GUEST_LIMIT);
    return shown.map(p => this.renderPropertyCard(p, 0, isLoggedIn)).join('');
  },

  renderPropertyCard(p, i, isLoggedIn) {
    const user = Auth.getCurrentUser();
    const isFav = typeof FavoritesPage !== 'undefined' && user && FavoritesPage.isFavorite(p.id);
    const isFull = p.availableSlots === 0;
    const photo = p.photos && p.photos[0] ? API.fileUrl(p.photos[0]) : '';
    const myApp = user && user.role === 'tenant' && APPLICATIONS_DATA.find(a => a.tenantId === user.id && a.propertyId === p.id && ['Pending','Accepted','Approved','Moving Out'].includes(a.status));
    const hasApplied = !!myApp;
    const area = isLoggedIn ? p.address : p.location;

    return `
      <article class="room-card" data-id="${p.id}" onclick="Router.navigate('/property/${p.id}')"
        onmouseenter="PropertiesListPage.highlight('${p.id}', true)" onmouseleave="PropertiesListPage.highlight('${p.id}', false)">
        <div class="photo" style="${photo ? `background-image:url('${escapeHtml(photo)}')` : ''}">
          <div class="tags">
            ${isFull ? '<span class="tag full">Full</span>' : ''}
            ${hasApplied ? `<span class="tag">${myApp.status === 'Pending' ? 'Applied' : 'Your room'}</span>` : ''}
          </div>
          <button class="fav ${isFav ? 'on' : ''}" aria-label="${isFav ? 'Remove from saved' : 'Save room'}"
            onclick="event.stopPropagation(); PropertiesListPage.toggleFav(this, '${p.id}')">${this.heart}</button>
        </div>
        <div class="body">
          <div class="row1">
            <div class="title">${escapeHtml(p.title)}${p.verified ? Geo.checkIcon : ''}</div>
            <div class="price">₱${p.price.toLocaleString()}<small>/mo</small></div>
          </div>
          <div class="area">${escapeHtml(area)}</div>
          ${Geo.walkHtml(p)}
        </div>
      </article>`;
  },

  toggleFav(btn, id) {
    if (!Auth.getCurrentUser()) {
      Toast.info('Log in to save rooms', 'Saved rooms stay on your account.');
      Router.requireLogin();
      return;
    }
    FavoritesPage.toggle(id);
    const on = FavoritesPage.isFavorite(id);
    btn.classList.toggle('on', on);
    btn.classList.remove('pop'); void btn.offsetWidth; if (on) btn.classList.add('pop');
    btn.setAttribute('aria-label', on ? 'Remove from saved' : 'Save room');
  },

  // Filters + sorting shared by the first render and live updates
  getFiltered() {
    const user = Auth.getCurrentUser();
    const isLoggedIn = !!user;
    const isLandlord = user && user.role === 'landlord';

    let properties = isLandlord
      ? PROPERTIES_DATA.filter(p => p.landlordId === user.id)
      : PROPERTIES_DATA.filter(p => p.availableSlots > 0 || isLoggedIn);

    if (this.filters.search) {
      const q = this.filters.search.toLowerCase();
      properties = properties.filter(p =>
        p.title.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        (isLoggedIn && p.address && p.address.toLowerCase().includes(q)) ||
        p.type.toLowerCase().includes(q)
      );
    }
    if (this.filters.type) properties = properties.filter(p => p.type === this.filters.type);
    if (this.filters.location) properties = properties.filter(p => p.location === this.filters.location);
    properties = properties.filter(p => p.price >= this.filters.priceMin && p.price <= this.filters.priceMax);

    const dist = p => { const d = Geo.distanceInfo(p); return d ? d.km : Infinity; };
    const sorters = {
      newest: (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      distance: (a, b) => dist(a) - dist(b),
      'price-low': (a, b) => a.price - b.price,
      'price-high': (a, b) => b.price - a.price,
      rating: (a, b) => (b.rating || 0) - (a.rating || 0),
    };
    return [...properties].sort(sorters[this.currentSort()] || sorters.newest);
  },

  updateResults() {
    const properties = this.getFiltered();
    const grid = document.getElementById('properties-results-grid');
    if (!grid) { Router.refresh(); return; }
    grid.innerHTML = this.renderCards(properties);
    const countEl = document.getElementById('result-count');
    if (countEl) countEl.textContent = this.countText(properties.length);
    const gate = document.getElementById('properties-gate');
    if (gate) gate.innerHTML = this.gateHtml(properties.length);
    if (this.mode() === 'split') this.drawMap(properties);
  },

  afterRender() {
    if (!Geo.universities.length) {
      Geo.load().then(list => { if (list.length && window.location.hash === '#/properties') Router.refresh(); });
    }
    if (this.mode() === 'split') this.drawMap(this.getFiltered());
  },

  drawMap(properties) {
    const el = document.getElementById('properties-map');
    if (!el || !Geo.available()) return;
    if (this.map) { this.map.remove(); this.map = null; }
    const map = Geo.createMap(el, { zoom: 12, scrollWheelZoom: true });
    if (!map) return;
    this.map = map;
    this.markers = {};
    const bounds = [];

    properties.filter(p => Geo.hasCoords(p)).forEach(p => {
      const marker = L.marker([p.lat, p.lng], { icon: Geo.pricePin(p.price), riseOnHover: true, title: p.title })
        .addTo(map)
        .on('click', () => Router.navigate('/property/' + p.id))
        .on('mouseover', () => this.highlight(p.id, true, 'map'))
        .on('mouseout', () => this.highlight(p.id, false, 'map'));
      this.markers[p.id] = marker;
      bounds.push([p.lat, p.lng]);
    });

    const school = Geo.getSchool();
    if (school) {
      L.marker([school.lat, school.lng], { icon: Geo.pin('school'), zIndexOffset: 1000 }).addTo(map)
        .bindTooltip(escapeHtml(school.name), { direction: 'top', offset: [0, -30] });
      // Focus on the picked school and the rooms around it (within 3 km, closest 6).
      // Rooms farther away stay on the map; people can drag or zoom out to see them.
      const nearby = properties.filter(p => Geo.hasCoords(p))
        .map(p => ({ p, km: Geo.km(p, school) }))
        .filter(x => x.km <= 3)
        .sort((a, b) => a.km - b.km)
        .slice(0, 6)
        .map(x => [x.p.lat, x.p.lng]);
      if (nearby.length) map.fitBounds([[school.lat, school.lng], ...nearby], { padding: [40, 40], maxZoom: 16 });
      else map.setView([school.lat, school.lng], 15);
      return;
    }
    if (bounds.length) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  },

  // Hovering a card lights its pin, and the other way round
  highlight(id, on, from) {
    const m = this.markers[id];
    if (m && m.getElement()) {
      const pin = m.getElement().querySelector('.rm-price-pin');
      if (pin) pin.classList.toggle('hot', on);
      m.setZIndexOffset(on ? 500 : 0);
    }
    if (from === 'map') {
      const card = document.querySelector(`.room-card[data-id="${CSS.escape(id)}"]`);
      if (card) card.classList.toggle('is-hot', on);
    }
  },

  setView(mode) {
    if (this.map) { this.map.remove(); this.map = null; }
    this.viewMode = mode;
    Router.refresh();
  },

  setType(type) {
    this.filters.type = type;
    document.querySelectorAll('.type-chips .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.type === type)));
    this.updateResults();
  },

  setSchool(id) {
    Geo.setSchoolId(id);
    if (id && this.sortBy === 'newest') this.sortBy = null;
    const sel = document.getElementById('prop-sort');
    if (sel) sel.value = this.currentSort();
    const h1 = document.querySelector('.listings-head h1');
    const school = Geo.getSchool();
    const user = Auth.getCurrentUser();
    if (h1 && !(user && user.role === 'landlord')) h1.textContent = school ? `Rooms near ${school.short}` : 'Rooms near campus';
    this.updateResults();
  },

  updateFilter(key, value) {
    this.filters[key] = value;
    clearTimeout(this._debounce);
    this._debounce = setTimeout(() => this.updateResults(), 200);
  },

  clearFilters() {
    this.filters = { search: '', priceMin: 0, priceMax: 50000, type: '', location: '', amenities: [] };
    this.sortBy = null;
    Router.refresh();
  },

  sort(method) {
    this.sortBy = method;
    this.updateResults();
  }
};

// Geo helpers — maps (Leaflet + OpenStreetMap/CARTO tiles) and distance to school.
// No API keys needed.
const Geo = {
  universities: [],
  _loading: null,

  // Campus list baked in at build time, so the first paint doesn't wait on the server
  useSnapshot() {
    const snap = window.ROOMME_SNAPSHOT;
    if (!this.universities.length && snap && Array.isArray(snap.universities) && snap.universities.length) {
      this.universities = snap.universities;
    }
    return this.universities;
  },

  // Load campus list once from the backend
  load() {
    this.useSnapshot();
    if (this.universities.length) return Promise.resolve(this.universities);
    if (!this._loading) {
      this._loading = fetch(API_BASE + '/geo/universities')
        .then(r => r.json())
        .then(list => { this.universities = Array.isArray(list) ? list : []; return this.universities; })
        .catch(() => []);
    }
    return this._loading;
  },

  // The school distances are measured from. Saved choice → user's own university → none.
  getSchoolId() {
    let saved = null;
    try { saved = localStorage.getItem('roomme_school'); } catch (e) {}
    if (saved && this.universities.some(u => u.id === saved)) return saved;
    const user = typeof Auth !== 'undefined' ? Auth.getCurrentUser() : null;
    if (user && user.university) {
      const name = user.university.toLowerCase();
      const match = this.universities.find(u => u.name.toLowerCase() === name)
        || this.universities.find(u => name.includes(u.short.toLowerCase()) || u.name.toLowerCase().includes(name));
      if (match) return match.id;
    }
    return '';
  },

  setSchoolId(id) {
    try { id ? localStorage.setItem('roomme_school', id) : localStorage.removeItem('roomme_school'); } catch (e) {}
    if (typeof SchoolTheme !== 'undefined') SchoolTheme.apply(this.getSchoolId());
  },

  getSchool() {
    const id = this.getSchoolId();
    return this.universities.find(u => u.id === id) || null;
  },

  hasCoords(p) {
    return p && typeof p.lat === 'number' && typeof p.lng === 'number';
  },

  km(a, b) {
    const R = 6371, rad = d => d * Math.PI / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  },

  format(km) {
    if (km == null || isNaN(km)) return '—';
    return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
  },

  // Distance from a property to the chosen school, or to its nearest school
  distanceInfo(p) {
    if (!this.hasCoords(p)) return null;
    const school = this.getSchool();
    if (school) return { km: this.km(p, school), school };
    if (p.nearestUniversity) {
      const s = this.universities.find(u => u.id === p.nearestUniversity.id);
      return { km: p.nearestUniversity.km, school: s || { short: p.nearestUniversity.name } };
    }
    return null;
  },

  // Rough walking time: real streets are ~30% longer than a straight line, at 5 km/h
  walkMinutes(km) {
    return Math.max(1, Math.round(km * 1.3 / 5 * 60));
  },

  // Verified mark: a white check inside a filled circle
  checkIcon: '<svg class="vcheck" width="17" height="17" viewBox="0 0 24 24" role="img" aria-label="Verified listing"><circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',

  // The same circle check, decorative, for use before a text label ("Verified", "ID verified")
  vdot: '<svg class="vdot" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',

  walkIcon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13" cy="4" r="2"/><path d="M9 20l2-6 3 3v4"/><path d="M8 11l3-3 3 2 3 1"/><path d="M11 8l-1 5"/></svg>',

  // "6 min walk to Mapúa" (or "4.2 km from UST" when it's too far to walk)
  walkHtml(p) {
    const d = this.distanceInfo(p);
    if (!d) return '';
    const name = escapeHtml(d.school.short || d.school.name || 'campus');
    const mins = this.walkMinutes(d.km);
    if (mins <= 30) return `<span class="walk">${this.walkIcon}${mins} min walk</span>`;
    return `<span class="walk walk-far">${this.walkIcon}${this.format(d.km)} away</span>`;
  },

  schoolSelectHtml(onchange) {
    const current = this.getSchoolId();
    return `<select class="form-select" onchange="${onchange}">
      <option value="">Nearest campus</option>
      ${this.universities.map(u => `<option value="${u.id}" ${u.id === current ? 'selected' : ''}>${u.short}</option>`).join('')}
    </select>`;
  },

  // ─── Leaflet ───────────────────────────────────────────────────────────────
  available() {
    return typeof L !== 'undefined';
  },

  createMap(el, { center = [14.5995, 120.9842], zoom = 13, scrollWheelZoom = false } = {}) {
    if (!this.available() || !el) return null;
    if (el._leaflet_id) el._leaflet_id = null; // element re-rendered by the router
    const map = L.map(el, { scrollWheelZoom, zoomControl: true }).setView(center, zoom);
    // CARTO Voyager needs a free key (carto.com/basemaps/apikey). Without one we use
    // OpenStreetMap's own tiles, slightly muted in CSS to fit the design.
    const cartoKey = (window.ROOMME_MAP_KEY || '').trim();
    if (cartoKey) {
      L.tileLayer('https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=' + encodeURIComponent(cartoKey), {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      }).addTo(map);
    } else {
      el.classList.add('rm-map-osm');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
    }
    // Maps rendered inside freshly-inserted HTML need a size recalculation
    setTimeout(() => map.invalidateSize(), 60);
    return map;
  },

  pin(kind, label) {
    const cls = kind === 'school' ? 'rm-pin rm-pin-school' : 'rm-pin';
    const inner = kind === 'school' ? '🎓' : (label || '🏠');
    return L.divIcon({ className: '', html: `<div class="${cls}"><span style="transform:rotate(45deg);display:block">${inner}</span></div>`, iconSize: [36, 36], iconAnchor: [18, 36], popupAnchor: [0, -34] });
  },

  // Small dot for the other campuses on overview maps
  campusDot() {
    return L.divIcon({ className: '', html: '<div class="rm-campus-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] });
  },

  pricePin(price) {
    const label = price >= 1000 ? '₱' + Math.round(price / 1000) + 'k' : '₱' + price;
    return L.divIcon({ className: '', html: `<div class="rm-price-pin">${label}</div>`, iconSize: [56, 28], iconAnchor: [28, 28], popupAnchor: [0, -26] });
  },

  // Walking route from the free FOSSGIS OSRM server; falls back to null on failure.
  async walkingRoute(from, to) {
    try {
      const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) return null;
      const data = await res.json();
      const r = data.routes && data.routes[0];
      if (!r) return null;
      return { km: r.distance / 1000, minutes: Math.round(r.duration / 60), coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]) };
    } catch (e) {
      return null;
    }
  },
};

// Small shared helper: escape user-provided text before putting it in HTML
function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Landing page — the lp-hero is a sentence you fill in:
// "I need a room near [campus] for under [₱10,000] a month."
const LandingPage = {
  school: null,
  budget: 10000,
  _props: null,

  render() {
    if (!this.school) this.school = Geo.getSchoolId() || 'mapua';
    return `
      <div class="landing">
        <section class="rm-wrap lp-hero">
          <div>
            <h1 class="sentence" id="hero-sentence">
              I need a room near
              <label class="slot" title="Choose your campus">
                <select id="hero-school" aria-label="Campus" onchange="LandingPage.setSchool(this.value)">${this.schoolOptions()}</select><span class="caret"></span>
              </label>
              for under
              <label class="slot" title="Your monthly budget">
                <span class="peso">₱</span><input id="hero-budget" inputmode="numeric" aria-label="Monthly budget in pesos"
                  value="${this.budget.toLocaleString()}" oninput="LandingPage.setBudget(this.value)" onblur="this.value = LandingPage.budget.toLocaleString(); LandingPage.fitBudget()" />
              </label>
              <span style="white-space:nowrap">a month.</span>
            </h1>
            <div class="lp-hero-actions">
              <button class="btn btn-primary btn-lg" onclick="LandingPage.search()">Show rooms</button>
              <p class="lp-hero-note">Every listing shows how long the walk to your campus takes.</p>
            </div>
          </div>

          <aside class="nearby" aria-live="polite">
            <div class="nearby-head">
              <h2 id="nearby-title">Closest to campus</h2>
              <a onclick="LandingPage.search()">See all</a>
            </div>
            <div id="nearby-list"><div class="nearby-empty">Loading rooms…</div></div>
          </aside>
        </section>

        <section class="schools">
          <div class="rm-wrap">
            <h2 class="lp-title">Browse by campus</h2>
            <p class="lp-sub">Rooms within a 25-minute walk of each school.</p>
            <div class="school-grid" id="school-grid"></div>
          </div>
        </section>

        <section class="steps">
          <div class="rm-wrap">
            <h2 class="lp-title">How renting works on RoomMe</h2>
            <ol class="steps-list">
              <li>
                <h3>Find a room near class</h3>
                <p>Pick your campus and budget. Rooms are sorted by walking time, with each one on the map.</p>
              </li>
              <li>
                <h3>Talk to the landlord</h3>
                <p>Ask about curfew, deposits or a viewing. Messages arrive the moment they're sent.</p>
              </li>
              <li>
                <h3>Apply and move in</h3>
                <p>Send your application, then keep track of your deposit, advance and monthly rent in one place.</p>
              </li>
            </ol>
          </div>
        </section>

        <section class="landlord-band">
          <div class="rm-wrap">
            <div>
              <h2>Renting out a room near a campus?</h2>
              <p>List it for free. Students see your price, photos and exactly how far you are from their school.</p>
            </div>
            <button class="btn btn-primary btn-lg" onclick="Router.navigate('/register')">List your place</button>
          </div>
        </section>

        <footer class="site-footer">
          <div class="rm-wrap">
            <span>RoomMe helps students in Metro Manila find rooms near campus.</span>
            <span>Made by Myrielle Jerusalem, from a group project. <a href="https://github.com/myrielleai/roomme" target="_blank" rel="noopener">Source on GitHub</a></span>
          </div>
        </footer>
      </div>
    `;
  },

  schoolOptions() {
    if (!Geo.universities.length) return `<option value="${this.school}">campus</option>`;
    return Geo.universities.map(u => `<option value="${u.id}" ${u.id === this.school ? 'selected' : ''}>${escapeHtml(u.short)}</option>`).join('');
  },

  async afterRender() {
    await Geo.load();
    if (!Geo.universities.some(u => u.id === this.school)) this.school = Geo.universities[0] ? Geo.universities[0].id : null;
    const sel = document.getElementById('hero-school');
    if (sel) sel.innerHTML = this.schoolOptions();
    this.fitSelect();
    this.fitBudget();

    if (!this._props) {
      try {
        const live = await API.get('/properties');
        this._props = Array.isArray(live) ? live : [];
      } catch (e) {
        this._props = PROPERTIES_DATA;
      }
    }
    this.renderNearby();
    this.renderSchools();
  },

  // Form fields don't size to their text, so measure the text and size them to it
  textWidth(el, text) {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:inherit;letter-spacing:inherit';
    probe.textContent = text;
    el.parentNode.appendChild(probe);
    const w = probe.getBoundingClientRect().width;
    probe.remove();
    return w;
  },

  fitSelect() {
    const sel = document.getElementById('hero-school');
    if (!sel) return;
    const text = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : '';
    sel.style.width = (this.textWidth(sel, text) + 0.6 * parseFloat(getComputedStyle(sel).fontSize)) + 'px';
  },

  fitBudget() {
    const input = document.getElementById('hero-budget');
    if (input) input.style.width = (this.textWidth(input, input.value || '0') + 4) + 'px';
  },

  setSchool(id) {
    this.school = id;
    this.fitSelect();
    this.renderNearby();
  },

  setBudget(raw) {
    const n = parseInt(String(raw).replace(/[^\d]/g, ''), 10);
    this.budget = Number.isFinite(n) && n > 0 ? Math.min(n, 999999) : 0;
    this.fitBudget();
    clearTimeout(this._t);
    this._t = setTimeout(() => this.renderNearby(), 200);
  },

  matches() {
    const school = Geo.universities.find(u => u.id === this.school);
    if (!school || !this._props) return [];
    return this._props
      .filter(p => Geo.hasCoords(p) && p.availableSlots > 0 && (!this.budget || p.price <= this.budget))
      .map(p => ({ p, km: Geo.km(p, school) }))
      .sort((a, b) => a.km - b.km);
  },

  renderNearby() {
    const list = document.getElementById('nearby-list');
    const title = document.getElementById('nearby-title');
    if (!list) return;
    const school = Geo.universities.find(u => u.id === this.school);
    if (title && school) title.textContent = `Closest to ${school.short}`;
    const rows = this.matches().slice(0, 4);
    if (!rows.length) {
      list.innerHTML = `<div class="nearby-empty">No rooms under ₱${this.budget.toLocaleString()} near ${school ? escapeHtml(school.short) : 'this campus'} yet. Try a higher budget.</div>`;
      return;
    }
    list.innerHTML = rows.map(({ p, km }) => {
      const photo = p.photos && p.photos[0] ? API.fileUrl(p.photos[0]) : '';
      const mins = Geo.walkMinutes(km);
      const walk = mins <= 30
        ? `<span class="walk">${Geo.walkIcon}${mins} min walk</span>`
        : `<span class="walk walk-far">${Geo.walkIcon}${Geo.format(km)} away</span>`;
      return `<a class="nearby-row" href="#/property/${p.id}">
        <span class="ph" style="${photo ? `background-image:url('${escapeHtml(photo)}')` : ''}"></span>
        <span><span class="t">${escapeHtml(p.title)}</span><br>${walk}</span>
        <span class="price">₱${p.price.toLocaleString()}<small>a month</small></span>
      </a>`;
    }).join('');
  },

  renderSchools() {
    const grid = document.getElementById('school-grid');
    if (!grid || !this._props) return;
    const withCounts = Geo.universities.map(u => ({
      u,
      n: this._props.filter(p => Geo.hasCoords(p) && Geo.walkMinutes(Geo.km(p, u)) <= 25).length,
    })).sort((a, b) => b.n - a.n);
    grid.innerHTML = withCounts.map(({ u, n }) => `
      <button class="school-tile" onclick="LandingPage.openSchool('${u.id}')">
        <span class="n">${escapeHtml(u.short)}</span>
        <span class="c">${n ? `${n} room${n > 1 ? 's' : ''}` : 'No rooms yet'}</span>
      </button>`).join('');
  },

  openSchool(id) {
    this.school = id;
    this.search();
  },

  search() {
    Geo.setSchoolId(this.school);
    PropertiesListPage.filters.priceMax = this.budget || 50000;
    PropertiesListPage.sortBy = null;
    Router.navigate('/properties');
  },
};

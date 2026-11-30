// Landing page (marketing). Built from real listing data wherever possible.
// Hero: "I need a room near [campus] for under [₱10,000] a month."
const LandingPage = {
  school: null,
  budget: 10000,
  _props: null,
  map: null,

  render() {
    if (!this.school) this.school = Geo.getSchoolId() || 'mapua';
    return `
      <div class="landing">
        <section class="rm-wrap lp-hero">
          <div class="lp-hero-copy">
            <h1 class="sentence" id="hero-sentence">
              I need a room near
              <label class="slot" title="Choose your campus">
                <select id="hero-school" aria-label="Campus" onchange="LandingPage.setSchool(this.value)">${this.schoolOptions()}</select><span class="caret"></span>
              </label>
              <span class="nowrap">for under
              <label class="slot" title="Your monthly budget">
                <span class="peso">₱</span><input id="hero-budget" inputmode="numeric" aria-label="Monthly budget in pesos"
                  value="${this.budget.toLocaleString()}" oninput="LandingPage.setBudget(this.value)" onblur="this.value = LandingPage.budget.toLocaleString(); LandingPage.fitBudget()" />
              </label></span>
              <span class="nowrap">a month.</span>
            </h1>
            <div class="lp-hero-actions">
              <button class="btn btn-primary btn-xl" onclick="LandingPage.search()">Show rooms</button>
              <a class="text-link" href="#/register">I'm a landlord</a>
            </div>
            <p class="lp-hero-note" id="hero-note">Rooms near Metro Manila campuses, each with the walk to class.</p>
          </div>

          <aside class="nearby" aria-live="polite" aria-busy="true" id="nearby">
            <div class="nearby-head">
              <h2 id="nearby-title">Closest to campus</h2>
              <a href="#/properties" onclick="event.preventDefault(); LandingPage.search()">See all</a>
            </div>
            <div id="nearby-list">${this.skeletonRows(4)}</div>
          </aside>
        </section>

        <section class="lp-walk">
          <div class="rm-wrap lp-walk-grid">
            <div>
              <h2 class="lp-title" id="walk-headline">See the walk before you visit.</h2>
              <p class="lp-sub">Every room is pinned on the map next to your campus, with the walking time worked out for you. Sort by it, filter by budget, then open the room to see the actual route.</p>
              <button class="btn btn-secondary" onclick="LandingPage.search()">Open the map</button>
            </div>
            <div class="lp-walk-map"><div id="landing-map" class="rm-map"></div></div>
          </div>
        </section>

        <section class="lp-features">
          <div class="rm-wrap">
            <h2 class="lp-title">Chat, apply and pay in one place.</h2>
            <div class="feature-grid">
              <article class="feature">
                <div class="feature-shot" aria-hidden="true">
                  <div class="shot-chat">
                    <div class="message-bubble sent">Is there a curfew on weekends?</div>
                    <div class="message-bubble received">None on Fridays and Saturdays. I'll send the gate code once you move in.</div>
                    <div class="typing-indicator"><span></span><span></span><span></span></div>
                  </div>
                </div>
                <h3>Ask the landlord anything</h3>
                <p>Messages arrive the moment they're sent, and you can see when the landlord is typing.</p>
                <small class="feature-cap">Example conversation</small>
              </article>
              <article class="feature">
                <div class="feature-shot" aria-hidden="true" id="shot-movein">${this.moveInShot(6000)}</div>
                <h3>Know the move-in cost up front</h3>
                <p>Two months' deposit and one month in advance, added up for every room before you apply.</p>
                <small class="feature-cap" id="movein-cap">Based on a ₱6,000 room</small>
              </article>
              <article class="feature">
                <div class="feature-shot" aria-hidden="true" id="shot-pay">${this.paymentsShot(6000)}</div>
                <h3>Pay your landlord, keep the receipts</h3>
                <p>Pay by GCash, Maya or bank transfer, upload the receipt, and see each payment confirmed.</p>
                <small class="feature-cap">Example payments</small>
              </article>
            </div>
          </div>
        </section>

        <section class="schools">
          <div class="rm-wrap">
            <h2 class="lp-title" id="schools-title">Rooms near Metro Manila campuses</h2>
            <p class="lp-sub">Counts are rooms within a 25-minute walk of each campus.</p>
            <div class="school-grid" id="school-grid">${'<div class="school-tile is-loading"></div>'.repeat(8)}</div>
          </div>
        </section>

        <section class="steps">
          <div class="rm-wrap">
            <h2 class="lp-title">From search to move-in</h2>
            <ol class="steps-list">
              <li>
                <h3>Find a room near class</h3>
                <p>Pick your campus and budget. Rooms are sorted by how long the walk takes.</p>
              </li>
              <li>
                <h3>Message the landlord</h3>
                <p>Ask about curfew, deposits or a viewing before you commit to anything.</p>
              </li>
              <li>
                <h3>Apply and move in</h3>
                <p>Send your application, then pay your deposit, advance and monthly rent through RoomMe.</p>
              </li>
            </ol>
          </div>
        </section>

        <section class="landlord-band">
          <div class="rm-wrap">
            <div>
              <h2>Have a room near a campus? List it for free.</h2>
              <p>Students see your photos, price and exact walk to their school. Applications, chat and rent receipts stay in one inbox.</p>
            </div>
            <button class="btn btn-secondary btn-lg" onclick="Router.navigate('/register')">List your place</button>
          </div>
        </section>

        <section class="lp-final">
          <div class="rm-wrap">
            <h2 id="final-title">Start with your campus.</h2>
            <button class="btn btn-primary btn-xl" id="final-cta" onclick="LandingPage.search()">Show rooms</button>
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

  skeletonRows(n) {
    return Array.from({ length: n }, () => `<div class="nearby-row is-loading"><span class="ph"></span><span class="nr-main"><span class="sk sk-line"></span><span class="sk sk-short"></span></span><span class="sk sk-price"></span></div>`).join('');
  },

  moveInShot(price) {
    const f = n => '₱' + n.toLocaleString();
    return `<dl class="movein shot-movein">
      <div><dt>Deposit (2 months)</dt><dd>${f(price * 2)}</dd></div>
      <div><dt>Advance (1 month)</dt><dd>${f(price)}</dd></div>
      <div class="total"><dt>Due on move-in</dt><dd>${f(price * 3)}</dd></div>
    </dl>`;
  },

  paymentsShot(price) {
    const f = n => '₱' + n.toLocaleString();
    return `<ul class="shot-pay">
      <li><span>Advance</span><span class="amt">${f(price)}</span><span class="st paid">Paid</span></li>
      <li><span>Deposit, part 1</span><span class="amt">${f(price)}</span><span class="st paid">Paid</span></li>
      <li><span>Deposit, part 2</span><span class="amt">${f(price)}</span><span class="st wait">Checking</span></li>
    </ul>`;
  },

  schoolOptions() {
    if (!Geo.universities.length) return `<option value="${this.school}">your campus</option>`;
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
        this._props = null;
        const list = document.getElementById('nearby-list');
        if (list) list.innerHTML = `<div class="nearby-empty">${escapeHtml(e.message)}<br><button class="btn btn-secondary btn-sm" style="margin-top:10px" onclick="LandingPage.afterRender()">Try again</button></div>`;
        return;
      }
    }
    const box = document.getElementById('nearby');
    if (box) box.setAttribute('aria-busy', 'false');
    this.renderAll();
  },

  renderAll() {
    this.renderNearby();
    this.renderWalk();
    this.renderSchools();
    this.renderCopy();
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
    if (this._props) this.renderAll();
  },

  setBudget(raw) {
    const n = parseInt(String(raw).replace(/[^\d]/g, ''), 10);
    this.budget = Number.isFinite(n) && n > 0 ? Math.min(n, 999999) : 0;
    this.fitBudget();
    clearTimeout(this._t);
    this._t = setTimeout(() => { if (this._props) { this.renderNearby(); this.renderWalk(); this.renderCopy(); } }, 200);
  },

  currentSchool() {
    return Geo.universities.find(u => u.id === this.school) || null;
  },

  matches() {
    const school = this.currentSchool();
    if (!school || !this._props) return [];
    return this._props
      .filter(p => Geo.hasCoords(p) && p.availableSlots > 0 && (!this.budget || p.price <= this.budget))
      .map(p => ({ p, km: Geo.km(p, school) }))
      .sort((a, b) => a.km - b.km);
  },

  walkLabel(km) {
    const mins = Geo.walkMinutes(km);
    return mins <= 30
      ? `<span class="walk">${Geo.walkIcon}${mins} min walk</span>`
      : `<span class="walk walk-far">${Geo.walkIcon}${Geo.format(km)} away</span>`;
  },

  renderNearby() {
    const list = document.getElementById('nearby-list');
    const title = document.getElementById('nearby-title');
    if (!list) return;
    const school = this.currentSchool();
    if (title && school) title.textContent = `Closest to ${school.short}`;
    const rows = this.matches().slice(0, 4);
    if (!rows.length) {
      list.innerHTML = `<div class="nearby-empty">No open rooms under ₱${this.budget.toLocaleString()} near ${school ? escapeHtml(school.short) : 'this campus'} yet. Try raising your budget.</div>`;
      return;
    }
    list.innerHTML = rows.map(({ p, km }) => {
      const photo = p.photos && p.photos[0] ? API.fileUrl(p.photos[0]) : '';
      return `<a class="nearby-row" href="#/property/${p.id}">
        <span class="ph" style="${photo ? `background-image:url('${escapeHtml(photo)}')` : ''}"></span>
        <span class="nr-main"><span class="t">${escapeHtml(p.title)}</span>${this.walkLabel(km)}</span>
        <span class="price">₱${p.price.toLocaleString()}<small>/mo</small></span>
      </a>`;
    }).join('');
    list.classList.remove('swap');
    void list.offsetWidth; // restart the fade so the change is noticeable
    list.classList.add('swap');
  },

  renderWalk() {
    const school = this.currentSchool();
    const head = document.getElementById('walk-headline');
    const best = this.matches()[0];
    if (head && school && best) {
      const mins = Geo.walkMinutes(best.km);
      head.textContent = mins <= 30
        ? `The closest room to ${school.short} is a ${mins}-minute walk.`
        : `The closest room to ${school.short} is ${Geo.format(best.km)} away.`;
    }
    const el = document.getElementById('landing-map');
    if (!el || !Geo.available() || !school) return;
    if (this.map) { this.map.remove(); this.map = null; }
    const map = Geo.createMap(el, { center: [school.lat, school.lng], zoom: 15 });
    if (!map) return;
    this.map = map;
    map.dragging.disable(); map.touchZoom.disable(); map.doubleClickZoom.disable(); map.boxZoom.disable(); map.keyboard.disable();
    const near = this.matches().slice(0, 8);
    const bounds = [[school.lat, school.lng]];
    near.forEach(({ p }) => {
      L.marker([p.lat, p.lng], { icon: Geo.pricePin(p.price), keyboard: false }).addTo(map)
        .on('click', () => Router.navigate('/property/' + p.id));
      bounds.push([p.lat, p.lng]);
    });
    L.marker([school.lat, school.lng], { icon: Geo.pin('school'), zIndexOffset: 1000, keyboard: false }).addTo(map);
    map.fitBounds(bounds.slice(0, 5), { padding: [36, 36], maxZoom: 16 });
  },

  renderSchools() {
    const grid = document.getElementById('school-grid');
    if (!grid || !this._props) return;
    const withCounts = Geo.universities.map(u => ({
      u,
      n: this._props.filter(p => Geo.hasCoords(p) && Geo.walkMinutes(Geo.km(p, u)) <= 25).length,
    })).sort((a, b) => b.n - a.n);
    const title = document.getElementById('schools-title');
    if (title) title.textContent = `Rooms near ${Geo.universities.length} Metro Manila campuses`;
    grid.innerHTML = withCounts.map(({ u, n }) => `
      <button class="school-tile ${u.id === this.school ? 'is-current' : ''}" onclick="LandingPage.openSchool('${u.id}')">
        <span class="n">${escapeHtml(u.short)}</span>
        <span class="c">${n ? `${n} room${n > 1 ? 's' : ''}` : 'None yet'}</span>
      </button>`).join('');
  },

  renderCopy() {
    const school = this.currentSchool();
    const open = (this._props || []).filter(p => p.availableSlots > 0);
    const note = document.getElementById('hero-note');
    if (note && open.length) {
      note.textContent = `${open.length} open room${open.length > 1 ? 's' : ''} near ${Geo.universities.length} Metro Manila campuses, each showing the walk to class.`;
    }
    const cta = document.getElementById('final-cta');
    if (cta && school) cta.textContent = `Show rooms near ${school.short}`;
    const best = this.matches()[0];
    const price = best ? best.p.price : 6000;
    const mi = document.getElementById('shot-movein');
    if (mi) mi.innerHTML = this.moveInShot(price);
    const pay = document.getElementById('shot-pay');
    if (pay) pay.innerHTML = this.paymentsShot(price);
    const cap = document.getElementById('movein-cap');
    if (cap) cap.textContent = best ? `For ${best.p.title}, ₱${price.toLocaleString()} a month` : `Based on a ₱${price.toLocaleString()} room`;
  },

  openSchool(id) {
    this.school = id;
    this.search();
  },

  search() {
    Geo.setSchoolId(this.school);
    PropertiesListPage.filters.priceMax = this.budget || 50000;
    PropertiesListPage.sortBy = null;
    if (this.map) { this.map.remove(); this.map = null; }
    Router.navigate('/properties');
  },
};

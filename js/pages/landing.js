// Landing page (marketing). School first: ask where they study, then show rooms near it.
// Paints instantly from the build-time snapshot (or the last visit's cache), then refreshes live.
const LandingPage = {
  budget: 0,
  _props: null,
  map: null,
  NEAR_MINS: 25,
  BUDGETS: [0, 5000, 10000, 15000],

  render() {
    return `
      <div class="landing">
        <section class="lp-school" id="lp-school" aria-live="polite"></section>
        <div class="rm-wrap lp-rooms-wrap" id="lp-rooms"></div>

        <section class="lp-walk">
          <div class="rm-wrap lp-walk-grid">
            <div>
              <h2 class="lp-title" id="walk-headline">See the walk before you visit</h2>
              <p class="lp-sub">Every room is pinned next to your campus with the walking time worked out. Open a room to see the actual route to the gate.</p>
              <button class="btn btn-secondary" onclick="LandingPage.search()">Open the map</button>
            </div>
            <div class="lp-walk-map"><div id="landing-map" class="rm-map"></div></div>
          </div>
        </section>

        <section class="lp-safe">
          <div class="rm-wrap">
            <h2 class="lp-title">How RoomMe keeps renting safe</h2>
            <p class="lp-sub">Paying a deposit to a stranger is the scary part. These are the rules every rental on RoomMe follows.</p>
            <div class="safe-grid">
              <article class="safe-item">
                <span class="safe-icon" aria-hidden="true">${this.icons.check}</span>
                <h3>Landlords are checked</h3>
                <p>A Verified mark means our team reviewed the landlord's documents for that place. You can see it on the room before you message anyone.</p>
              </article>
              <article class="safe-item">
                <span class="safe-icon" aria-hidden="true">${this.icons.wallet}</span>
                <h3>Pay only to the details in RoomMe</h3>
                <p>Your landlord's GCash, Maya or bank details are shown on your payment page. If someone asks you to pay somewhere else, don't.</p>
              </article>
              <article class="safe-item">
                <span class="safe-icon" aria-hidden="true">${this.icons.receipt}</span>
                <h3>Every payment leaves a receipt</h3>
                <p>Upload your receipt and the landlord confirms it. Deposits, advance and monthly rent stay listed on your account.</p>
              </article>
              <article class="safe-item">
                <span class="safe-icon" aria-hidden="true">${this.icons.chat}</span>
                <h3>Talk before you pay</h3>
                <p>Ask about curfew, visitors or a viewing in chat first. Your phone number and email stay private until you choose to share them.</p>
              </article>
            </div>
          </div>
        </section>

        <section class="lp-features">
          <div class="rm-wrap">
            <h2 class="lp-title">Chat, apply and pay in one place</h2>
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
              </article>
              <article class="feature">
                <div class="feature-shot" aria-hidden="true" id="shot-movein">${this.moveInShot(6000)}</div>
                <h3>Know the move-in cost up front</h3>
                <p>Two months' deposit and one month in advance, added up for every room before you apply.</p>
                <small class="feature-cap" id="movein-cap">Based on a ₱6,000 room</small>
              </article>
              <article class="feature">
                <div class="feature-shot" aria-hidden="true">${this.paymentsShot(6000)}</div>
                <h3>Pay your landlord, keep the receipts</h3>
                <p>Pay by GCash, Maya or bank transfer, upload the receipt, and see each payment confirmed.</p>
              </article>
            </div>
          </div>
        </section>

        <section class="steps">
          <div class="rm-wrap">
            <h2 class="lp-title">From search to move-in</h2>
            <ol class="steps-list">
              <li><h3>Pick your campus</h3><p>Rooms are sorted by how long the walk to class takes.</p></li>
              <li><h3>Message the landlord</h3><p>Ask about curfew, deposits or a viewing before you commit to anything.</p></li>
              <li><h3>Apply and move in</h3><p>Send your application, then pay your deposit, advance and monthly rent through RoomMe.</p></li>
            </ol>
          </div>
        </section>

        <section class="landlord-band">
          <div class="rm-wrap">
            <div>
              <h2>Have a room near a campus?</h2>
              <p>List it for free. Students see your photos, price and the exact walk to their school, and applications, chat and rent receipts stay in one inbox.</p>
            </div>
            <button class="btn btn-secondary btn-lg" onclick="Router.navigate('/register')">List your place</button>
          </div>
        </section>

        <section class="lp-final">
          <div class="rm-wrap">
            <h2 id="final-title">Your room is a short walk away</h2>
            <button class="btn btn-primary btn-xl" id="final-cta" onclick="LandingPage.finalCta()">Find my room</button>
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

  icons: {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l7.5 3v6c0 4.6-3.2 8.4-7.5 10-4.3-1.6-7.5-5.4-7.5-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M16 15h2"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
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

  // ─── Data: snapshot/cache first, live after ────────────────────────────
  cached() {
    const snap = window.ROOMME_SNAPSHOT;
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem('roomme_props_cache') || 'null'); } catch (e) {}
    // Use whichever is newer
    const pick = [snap, cache].filter(x => x && Array.isArray(x.properties)).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    return pick ? pick.properties : null;
  },

  async afterRender() {
    if (!Geo.universities.length) Geo.useSnapshot();
    if (!this._props) this._props = this.cached();
    if (Geo.universities.length && this._props) this.paint();
    else this.paintLoading();

    const [unis, live] = await Promise.all([
      Geo.load(),
      API.get('/properties').catch(e => e),
    ]);
    if (!document.getElementById('lp-school')) return; // navigated away
    if (Array.isArray(live)) {
      this._props = live;
      try { localStorage.setItem('roomme_props_cache', JSON.stringify({ properties: live, at: Date.now() })); } catch (e) {}
    } else if (!this._props) {
      this.paintError(live && live.message);
      return;
    }
    if (unis.length) this.paint();
  },

  school() {
    const id = Geo.getSchoolId();
    return Geo.universities.find(u => u.id === id) || null;
  },

  near(school, budget = this.budget) {
    return (this._props || [])
      .filter(p => Geo.hasCoords(p) && p.availableSlots > 0 && (!budget || p.price <= budget))
      .map(p => ({ p, km: Geo.km(p, school) }))
      .filter(x => Geo.walkMinutes(x.km) <= this.NEAR_MINS)
      .sort((a, b) => a.km - b.km);
  },

  paint() {
    const school = this.school();
    if (school) this.paintSchool(school); else this.paintPicker();
    this.renderWalk(school);
    this.renderCopy(school);
  },

  paintLoading() {
    const el = document.getElementById('lp-school');
    if (el) el.innerHTML = `<div class="rm-wrap"><h1 class="lp-q">Where do you study?</h1>
      <div class="campus-grid" aria-busy="true">${'<span class="campus is-loading"></span>'.repeat(8)}</div></div>`;
  },

  paintError(msg) {
    const el = document.getElementById('lp-school');
    if (el) el.innerHTML = `<div class="rm-wrap"><h1 class="lp-q">Where do you study?</h1>
      <p class="lp-school-note">${escapeHtml(msg || 'Rooms could not be loaded.')}</p>
      <button class="btn btn-secondary" onclick="LandingPage.afterRender()">Try again</button></div>`;
  },

  // State A: no campus yet, so ask
  paintPicker() {
    const el = document.getElementById('lp-school');
    const rooms = document.getElementById('lp-rooms');
    if (rooms) rooms.innerHTML = '';
    if (!el) return;
    const list = Geo.universities
      .map(u => ({ u, n: this.near(u, 0).length }))
      .sort((a, b) => b.n - a.n || a.u.short.localeCompare(b.u.short));
    el.innerHTML = `<div class="rm-wrap">
      <h1 class="lp-q">Where do you study?</h1>
      <p class="lp-school-note">Pick your campus and we'll show rooms you can walk to.</p>
      <div class="campus-grid">
        ${list.map(({ u, n }) => `<button class="campus" onclick="LandingPage.pick('${u.id}')">
          <span class="campus-name">${escapeHtml(u.short)}</span>
          <span class="campus-count">${n ? `${n} room${n > 1 ? 's' : ''} nearby` : 'No rooms yet'}</span>
        </button>`).join('')}
      </div>
      <div class="lp-school-links">
        <a href="#/properties">Browse every room</a>
        <a href="#/register">I'm a landlord</a>
      </div>
    </div>`;
  },

  // State B: show rooms near their campus
  paintSchool(school) {
    const el = document.getElementById('lp-school');
    const rooms = document.getElementById('lp-rooms');
    if (!el || !rooms) return;
    const all = this.near(school, 0);
    const shown = this.near(school);
    const cheapest = all.length ? Math.min(...all.map(x => x.p.price)) : 0;
    el.innerHTML = `<div class="rm-wrap">
      <div class="lp-school-top">
        <span class="lp-school-label">Rooms near</span>
        <button class="change-campus" onclick="LandingPage.changeCampus()">Change campus</button>
      </div>
      <h1 class="lp-campus" title="${escapeHtml(school.name)}">${escapeHtml(school.short)}</h1>
      <p class="lp-school-note">${all.length
        ? `${all.length} open room${all.length > 1 ? 's' : ''} within a ${this.NEAR_MINS}-minute walk, from ₱${cheapest.toLocaleString()} a month.`
        : `No open rooms within a ${this.NEAR_MINS}-minute walk yet.`}</p>
      <div class="chips lp-budget" role="group" aria-label="Monthly budget">
        ${this.BUDGETS.map(b => `<button class="chip" aria-pressed="${this.budget === b}" onclick="LandingPage.setBudget(${b})">${b ? `Under ₱${(b / 1000)}k` : 'Any price'}</button>`).join('')}
      </div>
    </div>`;

    const isLoggedIn = !!Auth.getCurrentUser();
    if (!shown.length) {
      rooms.innerHTML = `<div class="lp-rooms-empty">
        <h2>${all.length ? 'Nothing at that price yet' : `No rooms near ${escapeHtml(school.short)} yet`}</h2>
        <p>${all.length ? 'Try a higher budget, or see rooms a little further out.' : 'See rooms a little further out, or pick another campus.'}</p>
        <button class="btn btn-secondary" onclick="LandingPage.search()">See rooms further out</button>
      </div>`;
      return;
    }
    rooms.innerHTML = `
      <div class="listing-grid lp-room-grid">${shown.slice(0, 6).map(({ p }) => PropertiesListPage.renderPropertyCard(p, 0, isLoggedIn)).join('')}</div>
      <div class="lp-rooms-more">
        <button class="btn btn-primary btn-lg" onclick="LandingPage.search()">See all ${shown.length} room${shown.length > 1 ? 's' : ''} near ${escapeHtml(school.short)}</button>
      </div>`;
  },

  pick(id) {
    Geo.setSchoolId(id);
    this.budget = 0;
    this.paint();
    const el = document.getElementById('lp-school');
    if (el) el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  },

  changeCampus() {
    Geo.setSchoolId('');
    this.paint();
  },

  setBudget(b) {
    this.budget = b;
    const school = this.school();
    if (school) { this.paintSchool(school); this.renderCopy(school); }
  },

  renderWalk(school) {
    const head = document.getElementById('walk-headline');
    const el = document.getElementById('landing-map');
    const target = school || Geo.universities[0];
    if (!el || !target) return;
    const near = this.near(target, 0);
    if (head) {
      head.textContent = school && near[0]
        ? `The closest room to ${school.short} is a ${Geo.walkMinutes(near[0].km)}-minute walk`
        : 'See the walk before you visit';
    }
    if (!Geo.available()) return;
    // Repaints happen when live data replaces the snapshot; skip the map if nothing on it changed
    const key = target.id + '|' + near.slice(0, 8).map(x => x.p.id + x.p.price).join(',');
    if (this.map && this._mapKey === key && el.contains(this.map.getContainer())) return;
    if (this.map) { this.map.stop(); this.map.remove(); this.map = null; }
    this._mapKey = key;
    const map = Geo.createMap(el, { center: [target.lat, target.lng], zoom: 15 });
    if (!map) return;
    this.map = map;
    map.dragging.disable(); map.touchZoom.disable(); map.doubleClickZoom.disable(); map.boxZoom.disable(); map.keyboard.disable(); map.scrollWheelZoom.disable();
    const bounds = [[target.lat, target.lng]];
    near.slice(0, 8).forEach(({ p }, i) => {
      L.marker([p.lat, p.lng], { icon: Geo.pricePin(p.price), keyboard: false }).addTo(map)
        .on('click', () => Router.navigate('/property/' + p.id));
      if (i < 4) bounds.push([p.lat, p.lng]);
    });
    L.marker([target.lat, target.lng], { icon: Geo.pin('school'), zIndexOffset: 1000, keyboard: false }).addTo(map);
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16, animate: false });
  },

  renderCopy(school) {
    const best = school ? this.near(school)[0] : null;
    const price = best ? best.p.price : 6000;
    const mi = document.getElementById('shot-movein');
    if (mi) mi.innerHTML = this.moveInShot(price);
    const cap = document.getElementById('movein-cap');
    if (cap) cap.textContent = best ? `For ${best.p.title}, ₱${price.toLocaleString()} a month` : `Based on a ₱${price.toLocaleString()} room`;
    const cta = document.getElementById('final-cta');
    if (cta) cta.textContent = school ? `See rooms near ${school.short}` : 'Pick your campus';
  },

  finalCta() {
    if (this.school()) return this.search();
    const el = document.getElementById('lp-school');
    if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  },

  search() {
    PropertiesListPage.filters.priceMax = this.budget || 50000;
    PropertiesListPage.sortBy = null;
    if (this.map) { this.map.stop(); this.map.remove(); this.map = null; }
    Router.navigate('/properties');
  },
};

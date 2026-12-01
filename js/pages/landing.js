// Landing page (marketing). School first: ask where they study, then show rooms near it.
// Paints instantly from the build-time snapshot (or the last visit's cache), then refreshes live.
const LandingPage = {
  budget: 0,
  _props: null,
  map: null,
  NEAR_MINS: 25,
  BUDGETS: [0, 5000, 10000, 15000],

  render() {
    const guest = !Auth.getCurrentUser();
    return `
      <div class="landing">
        <section class="lp-school" id="lp-school" aria-live="polite"></section>
        <div class="lp-logos" id="lp-logos"></div>
        <div class="rm-wrap lp-rooms-wrap" id="lp-rooms"></div>

        <section class="lp-walk">
          <div class="rm-wrap lp-walk-grid">
            <div>
              <h2 class="lp-title" id="walk-headline">See the walk before you visit</h2>
              <p class="lp-sub">Every room is pinned next to your campus with the walking time worked out. Open a room to see the actual route to the gate.</p>
              <button class="btn btn-secondary" onclick="LandingPage.search()">Open the map</button>
            </div>
            <div class="lp-walk-side">
              <div class="lp-walk-map"><div id="landing-map" class="rm-map"></div></div>
              <p class="lp-walk-cap" id="walk-cap" aria-live="polite" hidden></p>
            </div>
          </div>
        </section>

        <section class="lp-about">
          <div class="rm-wrap">
            <h2 class="lp-title">What is RoomMe?</h2>
            <p class="lp-about-lead">RoomMe helps college students in Metro Manila find a place to stay near campus.</p>
            <p class="lp-about-sub">Pick your school to see rooms you can walk to, from bedspaces to studios, with the walk to class worked out for each one.</p>
            <div class="lp-about-grid">
              <article class="lp-about-card">
                <span class="lp-about-tag">For students</span>
                <h3>Find a room you can walk to class from</h3>
                <p>Compare rooms by price and distance, see the move-in cost before you apply, and message the landlord before paying anything.</p>
              </article>
              <article class="lp-about-card">
                <span class="lp-about-tag">For landlords</span>
                <h3>Reach students from nearby schools</h3>
                <p>List your rooms for free. Applications, chats, contracts and rent receipts all stay in one place.</p>
              </article>
            </div>
          </div>
        </section>

        <section class="lp-features">
          <div class="rm-wrap">
            <h2 class="lp-title">${guest ? 'Free to join' : 'Chat, apply and pay in one place'}</h2>
            ${guest ? '<p class="lp-sub">One account to find a room, talk to the landlord, apply and pay rent.</p>' : ''}
            ${guest ? `<ul class="lp-perks">
              <li>${this.icons.tick}See every room near your campus</li>
              <li>${this.icons.tick}The full map, with the walk to class</li>
              <li>${this.icons.tick}Save rooms and compare them later</li>
              <li>${this.icons.tick}Message landlords before you visit</li>
            </ul>` : ''}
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
            ${guest ? `<div class="lp-join">
              <button class="btn btn-primary btn-lg" onclick="Router.navigate('/register')">Sign up free</button>
              <span>Takes a minute. Already have an account? <a href="#/login">Log in</a></span>
            </div>` : ''}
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
            <h2 id="final-title">Less commute, more college</h2>
            ${guest ? `<div class="lp-final-actions">
              <button class="btn btn-primary btn-xl" onclick="Router.navigate('/register')">Sign up free</button>
              <button class="btn btn-secondary btn-xl" id="final-cta" onclick="LandingPage.finalCta()">Find my room</button>
            </div>` : `<button class="btn btn-primary btn-xl" id="final-cta" onclick="LandingPage.finalCta()">Find my room</button>`}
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
    tick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l7.5 3v6c0 4.6-3.2 8.4-7.5 10-4.3-1.6-7.5-5.4-7.5-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M16 15h2"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
    caret: '<svg class="school-dd-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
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
    else if (!Geo.universities.length) this.paintError(navigator.onLine ? "Schools couldn't load. Try again." : "You're offline. Connect to the internet to see rooms.");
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
    if (el) el.innerHTML = `<div class="rm-wrap lp-ask"><h1 class="lp-q">Where do you study?</h1>
      <p class="lp-school-note">Pick your school and we'll show rooms you can walk to.</p>
      <div class="school-dd"><button class="school-dd-btn" type="button" disabled aria-busy="true">
        <span class="school-dd-value is-placeholder">Loading schools…</span>${this.icons.caret}
      </button></div></div>`;
  },

  paintError(msg) {
    const el = document.getElementById('lp-school');
    if (el) el.innerHTML = `<div class="rm-wrap lp-ask"><h1 class="lp-q">Where do you study?</h1>
      <p class="lp-school-note">${escapeHtml(msg || 'Rooms could not be loaded.')}</p>
      <button class="btn btn-secondary" onclick="LandingPage.afterRender()">Try again</button></div>`;
  },

  // State A: no campus yet, so ask with a dropdown
  paintPicker({ open = false } = {}) {
    const el = document.getElementById('lp-school');
    const rooms = document.getElementById('lp-rooms');
    if (rooms) rooms.innerHTML = '';
    if (!el) return;
    this._schools = Geo.universities
      .map(u => ({ u, n: this.near(u, 0).length }))
      .sort((a, b) => a.u.short.localeCompare(b.u.short));
    el.innerHTML = `<div class="rm-wrap lp-ask">
      <h1 class="lp-q" id="lp-q">Where do you study?</h1>
      <p class="lp-school-note">Pick your school and we'll show rooms you can walk to.</p>
      <div class="school-dd" id="school-dd">
        <button class="school-dd-btn" id="school-dd-btn" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="school-dd-panel" aria-labelledby="lp-q school-dd-btn">
          <span class="school-dd-value is-placeholder">Choose your school</span>${this.icons.caret}
        </button>
        <div class="school-dd-panel" id="school-dd-panel" hidden>
          <input class="school-dd-search" id="school-dd-search" type="text" autocomplete="off" spellcheck="false"
            placeholder="Type to search" role="combobox" aria-expanded="true" aria-autocomplete="list"
            aria-controls="school-dd-list" aria-label="Search schools" />
          <ul class="school-dd-list" id="school-dd-list" role="listbox" aria-label="Schools"></ul>
          <p class="school-dd-empty" hidden>No school by that name yet. <a href="#/properties">Browse every room</a> instead.</p>
        </div>
      </div>
      <div class="lp-school-links">
        <a href="#/properties">Browse every room</a>
        <a href="#/register">I'm a landlord</a>
      </div>
    </div>`;
    const logos = document.getElementById('lp-logos');
    if (logos) logos.innerHTML = this.logoMarquee();
    this.ddBind();
    if (rooms) rooms.innerHTML = this.peekHtml();
    if (open) this.ddOpen();
  },

  // Scrolling strip of school logos under the question. Tap one to pick it.
  logoMarquee() {
    const schools = Geo.universities.filter(u => SchoolTheme.get(u.id));
    if (!schools.length) return '';
    const items = schools.map(u => `<button class="lp-logo" type="button" title="${escapeHtml(u.name)}" aria-label="Rooms near ${escapeHtml(u.short)}"
        onclick="LandingPage.pick('${u.id}')">${SchoolTheme.block(u.id, escapeHtml(u.short))}</button>`).join('');
    // Two copies side by side so the loop is seamless; the second is hidden from screen readers and keyboards
    return `<p class="lp-logos-label">Find rooms near these campuses</p>
    <div class="lp-marquee" role="group" aria-label="Schools on RoomMe">
      <div class="lp-marquee-track" style="--n:${schools.length}">
        <div class="lp-marquee-set">${items}</div>
        <div class="lp-marquee-set" aria-hidden="true" inert>${items}</div>
      </div>
    </div>`;
  },

  // A taste of the rooms before they pick a school
  peekHtml() {
    const rooms = (this._props || []).filter(p => p.availableSlots > 0 && p.photos && p.photos.length)
      .map(p => ({ p, d: Geo.distanceInfo ? Geo.distanceInfo(p) : null }))
      .sort((a, b) => ((a.d && a.d.km) || 99) - ((b.d && b.d.km) || 99))
      .slice(0, 3).map(x => x.p);
    if (!rooms.length) return '';
    const guest = !Auth.getCurrentUser();
    return `<div class="lp-peek">
      <div class="lp-peek-head">
        <h2>Rooms students are looking at</h2>
        <a href="#/properties">See more</a>
      </div>
      <div class="listing-grid lp-room-grid">${rooms.map(p => PropertiesListPage.renderPropertyCard(p, 0, !guest)).join('')}</div>
      ${guest ? `<div class="lp-peek-gate">
        <p>Sign up free to see every room, the map and the walk to class.</p>
        <button class="btn btn-primary" onclick="Router.navigate('/register')">Sign up free</button>
      </div>` : ''}
    </div>`;
  },

  // ─── School dropdown ───────────────────────────────────────────────────
  _schools: [],
  _ddMatches: [],
  _ddActive: 0,

  ddBind() {
    const btn = document.getElementById('school-dd-btn');
    const search = document.getElementById('school-dd-search');
    const list = document.getElementById('school-dd-list');
    if (!btn) return;
    btn.addEventListener('click', () => (btn.getAttribute('aria-expanded') === 'true' ? this.ddClose() : this.ddOpen()));
    btn.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.ddOpen(); }
    });
    search.addEventListener('input', () => { this._ddActive = 0; this.ddRenderList(); });
    search.addEventListener('keydown', e => {
      const n = this._ddMatches.length;
      if (e.key === 'ArrowDown') { e.preventDefault(); if (n) this.ddSetActive((this._ddActive + 1) % n); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (n) this.ddSetActive((this._ddActive - 1 + n) % n); }
      else if (e.key === 'Home') { e.preventDefault(); if (n) this.ddSetActive(0); }
      else if (e.key === 'End') { e.preventDefault(); if (n) this.ddSetActive(n - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); const m = this._ddMatches[this._ddActive]; if (m) this.pick(m.u.id); }
      else if (e.key === 'Escape') { e.preventDefault(); this.ddClose(true); }
      else if (e.key === 'Tab') { this.ddClose(); }
    });
    // mousedown so the search box doesn't lose focus before the pick lands
    list.addEventListener('mousedown', e => {
      const li = e.target.closest('[role="option"]');
      if (!li) return;
      e.preventDefault();
      this.pick(li.dataset.id);
    });
    list.addEventListener('mousemove', e => {
      const li = e.target.closest('[role="option"]');
      if (li && +li.dataset.i !== this._ddActive) this.ddSetActive(+li.dataset.i, false);
    });
    if (!this._ddOutside) {
      this._ddOutside = e => {
        const dd = document.getElementById('school-dd');
        if (dd && !dd.contains(e.target)) this.ddClose();
      };
      document.addEventListener('mousedown', this._ddOutside);
    }
  },

  ddOpen() {
    const btn = document.getElementById('school-dd-btn');
    const panel = document.getElementById('school-dd-panel');
    const search = document.getElementById('school-dd-search');
    if (!btn || !panel) return;
    btn.setAttribute('aria-expanded', 'true');
    panel.hidden = false;
    search.value = '';
    this._ddActive = 0;
    this.ddRenderList();
    search.focus({ preventScroll: true });
    // Fit the list in the space below; only scroll the page if even a short list won't fit
    const list = document.getElementById('school-dd-list');
    list.style.maxHeight = '';
    const room = innerHeight - list.getBoundingClientRect().top - 24;
    list.style.maxHeight = Math.max(220, Math.min(360, room)) + 'px';
    const r = panel.getBoundingClientRect();
    if (r.bottom > innerHeight) window.scrollBy({ top: r.bottom - innerHeight + 16, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  },

  ddClose(refocus = false) {
    const btn = document.getElementById('school-dd-btn');
    const panel = document.getElementById('school-dd-panel');
    if (!btn || !panel || panel.hidden) return;
    btn.setAttribute('aria-expanded', 'false');
    panel.hidden = true;
    if (refocus) btn.focus();
  },

  ddRenderList() {
    const list = document.getElementById('school-dd-list');
    const search = document.getElementById('school-dd-search');
    const empty = document.querySelector('.school-dd-empty');
    if (!list) return;
    // Accent-free, so "mapua" finds Mapúa
    const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = plain(search.value.trim());
    this._ddMatches = this._schools.filter(({ u }) => !q || plain(u.short).includes(q) || plain(u.name).includes(q));
    list.innerHTML = this._ddMatches.map(({ u, n }, i) => `
      <li role="option" id="sdo-${u.id}" data-id="${u.id}" data-i="${i}" aria-selected="${i === this._ddActive}">
        ${SchoolTheme.badge(u.id)}
        <span class="sdo-text">
          <span class="sdo-short">${escapeHtml(u.short)}</span>
          <span class="sdo-name">${escapeHtml(u.name)}</span>
        </span>
        <span class="sdo-count${n ? '' : ' is-zero'}">${n ? `${n} room${n > 1 ? 's' : ''}` : 'No rooms yet'}</span>
      </li>`).join('');
    list.hidden = !this._ddMatches.length;
    if (empty) empty.hidden = !!this._ddMatches.length;
    this.ddSetActive(Math.min(this._ddActive, Math.max(0, this._ddMatches.length - 1)));
  },

  ddSetActive(i, scroll = true) {
    this._ddActive = i;
    const list = document.getElementById('school-dd-list');
    const search = document.getElementById('school-dd-search');
    if (!list) return;
    list.querySelectorAll('[role="option"]').forEach(li => li.setAttribute('aria-selected', String(+li.dataset.i === i)));
    const m = this._ddMatches[i];
    if (m) {
      search.setAttribute('aria-activedescendant', 'sdo-' + m.u.id);
      if (scroll) document.getElementById('sdo-' + m.u.id).scrollIntoView({ block: 'nearest' });
    } else {
      search.removeAttribute('aria-activedescendant');
    }
  },

  // State B: show rooms near their campus
  paintSchool(school) {
    const el = document.getElementById('lp-school');
    const rooms = document.getElementById('lp-rooms');
    if (!el || !rooms) return;
    const logos = document.getElementById('lp-logos');
    if (logos) logos.innerHTML = '';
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
      ${isLoggedIn || shown.length <= 6 ? `<div class="lp-rooms-more">
        <button class="btn btn-primary btn-lg" onclick="LandingPage.search()">See all ${shown.length} room${shown.length > 1 ? 's' : ''} near ${escapeHtml(school.short)}</button>
      </div>` : `<div class="lp-peek-gate">
        <p>Sign up free to see more rooms near ${escapeHtml(school.short)}, plus the map.</p>
        <button class="btn btn-primary" onclick="Router.navigate('/register')">Sign up free</button>
      </div>`}`;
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
    this.paintPicker({ open: true }); // open the menu (also when a logged-in student's own school filled it in)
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
    if (head) head.textContent = 'See the walk before you visit';
    // Under the map: how close the nearest room is to the school they picked
    const cap = document.getElementById('walk-cap');
    if (cap) {
      if (school && near[0]) {
        const mins = Geo.walkMinutes(near[0].km);
        cap.innerHTML = `<span class="walk">${Geo.walkIcon}${mins} min</span>
          The closest room to ${escapeHtml(school.short)} is a ${mins}-minute walk`;
        cap.hidden = false;
      } else {
        cap.hidden = true;
      }
    }
    if (!Geo.available()) return;
    // Repaints happen when live data replaces the snapshot; skip the map if nothing on it changed
    const key = (school ? school.id : 'all') + '|' + Geo.universities.length + '|' + near.slice(0, 8).map(x => x.p.id + x.p.price).join(',');
    if (this.map && this._mapKey === key && el.contains(this.map.getContainer())) return;
    if (this.map) { this.map.stop(); this.map.remove(); this.map = null; }
    this._mapKey = key;
    const map = Geo.createMap(el, { center: [target.lat, target.lng], zoom: 15 });
    if (!map) return;
    this.map = map;
    // Drag and pinch to explore; the mouse wheel stays off so scrolling the page never gets stuck on the map
    map.boxZoom.disable(); map.scrollWheelZoom.disable();

    // Every campus on RoomMe gets a small pin; tap one to pick it. The picked one gets the big pin.
    const campuses = Geo.universities.filter(u => typeof u.lat === 'number' && typeof u.lng === 'number');
    campuses.forEach(u => {
      if (school && u.id === school.id) return;
      L.marker([u.lat, u.lng], { icon: Geo.campusDot(), keyboard: false, title: u.name })
        .bindTooltip(escapeHtml(u.short || u.name), { direction: 'top', offset: [0, -8], className: 'rm-campus-tip' })
        .on('click', () => this.pick(u.id))
        .addTo(map);
    });

    // No school picked yet: show all the campuses
    if (!school) {
      const all = campuses.map(u => [u.lat, u.lng]);
      if (all.length > 1) map.fitBounds(all, { padding: [30, 30], maxZoom: 15, animate: false });
      return;
    }

    const bounds = [[target.lat, target.lng]];
    near.slice(0, 8).forEach(({ p }, i) => {
      L.marker([p.lat, p.lng], { icon: Geo.pricePin(p.price), keyboard: false }).addTo(map)
        .on('click', () => Router.navigate('/property/' + p.id));
      if (i < 4) bounds.push([p.lat, p.lng]);
    });
    L.marker([target.lat, target.lng], { icon: Geo.pin('school'), zIndexOffset: 1000, keyboard: false })
      .bindTooltip(escapeHtml(target.short || target.name), { permanent: true, direction: 'top', offset: [0, -36], className: 'rm-campus-tip' })
      .addTo(map);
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

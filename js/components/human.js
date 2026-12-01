// Cloudflare Turnstile "are you human?" check on sign-up, login and password reset.
// Only shows up when the server has it turned on (it sends turnstileSiteKey in /api/config).
// Most people never see a puzzle: it checks in the background and passes on its own.
const Human = {
  _siteKey: null,     // null = not asked the server yet, '' = turned off
  _script: null,
  _widgets: {},       // element id -> { id, token }

  async siteKey() {
    if (this._siteKey !== null) return this._siteKey;
    try {
      const cfg = window.APP_CONFIG || await API.get('/config');
      this._siteKey = (cfg && cfg.turnstileSiteKey) || '';
    } catch (e) { this._siteKey = ''; }
    return this._siteKey;
  },

  loadScript() {
    if (window.turnstile) return Promise.resolve();
    if (!this._script) {
      this._script = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.onload = resolve;
        s.onerror = () => { this._script = null; reject(new Error('Turnstile failed to load')); };
        document.head.appendChild(s);
      });
    }
    return this._script;
  },

  // Put the check inside the element with this id (does nothing when turned off)
  async mount(elId) {
    const key = await this.siteKey();
    const el = document.getElementById(elId);
    if (!key || !el) return;
    try { await this.loadScript(); } catch (e) { return; }
    if (!document.getElementById(elId)) return; // left the page meanwhile
    const entry = { id: null, token: '' };
    entry.id = window.turnstile.render(el, {
      sitekey: key,
      theme: 'light',
      size: 'flexible',
      appearance: 'interaction-only', // stays hidden unless Cloudflare needs you to tick a box
      callback: t => { entry.token = t; },
      'expired-callback': () => { entry.token = ''; },
      'error-callback': () => { entry.token = ''; },
    });
    this._widgets[elId] = entry;
  },

  // The token to send with the form ('' when turned off)
  token(elId) {
    const w = this._widgets[elId];
    return w ? w.token : '';
  },

  // True when the form can be sent: check turned off, or passed
  ready(elId) {
    return !this._siteKey || !!this.token(elId);
  },

  // A token works once, so get a fresh one after each try
  reset(elId) {
    const w = this._widgets[elId];
    if (w && window.turnstile) { w.token = ''; try { window.turnstile.reset(w.id); } catch (e) {} }
  },
};

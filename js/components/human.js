// Cloudflare Turnstile "are you human?" check on sign-up, login and password reset.
// Only shows up when the server has it turned on (it sends turnstileSiteKey in /api/config).
// Shows a small Cloudflare box; most people just see it tick to "Success!" on its own.
const Human = {
  _siteKey: null,     // null = not asked the server yet, '' = turned off
  _script: null,
  _widgets: {},       // element id -> { id, token, error }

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
    const entry = { id: null, token: '', error: '' };
    entry.id = window.turnstile.render(el, {
      sitekey: key,
      theme: 'light',
      size: 'flexible',
      appearance: 'always', // a small visible box, so people can see the check pass
      callback: t => { entry.token = t; entry.error = ''; },
      'expired-callback': () => { entry.token = ''; },
      'error-callback': code => { entry.token = ''; entry.error = String(code || 'unknown'); console.warn('Turnstile error', code); },
    });
    this._widgets[elId] = entry;
  },

  // The token to send with the form ('' when turned off)
  token(elId) {
    const w = this._widgets[elId];
    return w ? w.token : '';
  },

  // Resolves when the form can be sent: the check is turned off, or it has passed.
  // Waits up to ~8 seconds for the check to finish (e.g. someone taps Log in right away).
  async ready(elId) {
    const key = await this.siteKey();
    if (!key) return true;
    for (let i = 0; i < 40 && !this.token(elId); i++) {
      const w = this._widgets[elId];
      if (w && w.error) break;
      await new Promise(r => setTimeout(r, 200));
    }
    return !!this.token(elId);
  },

  // What to tell people when the check didn't pass
  problem(elId) {
    const w = this._widgets[elId];
    if (!window.turnstile) return "The robot check couldn't load. Check your connection or turn off ad blockers for this site, then reload.";
    if (w && w.error) return `The robot check failed (code ${w.error}). Reload the page and try again.`;
    return "The robot check is still running. Give it a moment, then try again.";
  },

  // A token works once, so get a fresh one after each try
  reset(elId) {
    const w = this._widgets[elId];
    if (w && window.turnstile) { w.token = ''; try { window.turnstile.reset(w.id); } catch (e) {} }
  },
};

// API Client — wraps all fetch() calls to the backend
window.API_ORIGIN = (window.ROOMME_API_URL || '').replace(/\/$/, '');
window.API_BASE = window.API_ORIGIN + '/api';

const API = {
  // Files saved by the backend (/uploads/...) live on the backend's domain
  fileUrl(url) {
    if (!url || /^(https?:|data:|blob:)/.test(url)) return url;
    return (window.API_ORIGIN || window.location.origin) + url;
  },

  getToken: () => localStorage.getItem('roomme_token'),
  setToken: (t) => localStorage.setItem('roomme_token', t),
  clearToken: () => localStorage.removeItem('roomme_token'),

  _headers(isForm) {
    const h = {};
    const token = this.getToken();
    if (token) h['Authorization'] = 'Bearer ' + token;
    if (!isForm) h['Content-Type'] = 'application/json';
    return h;
  },

  // Any change on the server makes the router's cached data stale
  dirty: true,

  async _request(method, path, body, isForm) {
    if (method !== 'GET') API.dirty = true;
    const opts = { method, headers: this._headers(isForm) };
    if (body) opts.body = isForm ? body : JSON.stringify(body);
    try {
      let res;
      try {
        res = await fetch(API_BASE + path, opts);
      } catch (networkErr) {
        throw new Error("Can't reach the RoomMe server. If it's been idle it takes about a minute to wake up, so try again shortly.");
      }
      const data = await res.json().catch(() => ({ error: `The server sent an unexpected response (${res.status})` }));
      if (!res.ok) {
        // Suspended while signed in: sign out once and explain why
        if (data.banned && API.getToken() && typeof Auth !== 'undefined') {
          API.clearToken();
          setTimeout(() => { Auth.logout(); Toast.error('Account suspended', data.error); }, 0);
        }
        const err = new Error(data.error || 'Request failed');
        err.status = res.status; err.data = data;
        throw err;
      }
      return data;
    } catch (e) {
      console.error(`[API] ${method} ${path} failed:`, e.message);
      throw e;
    }
  },

  get: (path) => API._request('GET', path),
  post: (path, body) => API._request('POST', path, body),
  put: (path, body) => API._request('PUT', path, body),
  delete: (path) => API._request('DELETE', path),
  upload: (path, formData) => API._request('POST', path, formData, true),
  uploadPut: (path, formData) => API._request('PUT', path, formData, true),
};

// Hash-based SPA Router
const Router = {
  routes: {},

  init() {
    window.addEventListener('hashchange', () => this.resolve());
    this.resolve();
  },

  navigate(path) {
    window.location.hash = '#' + path;
  },

  // Pages that need an account. Guests are sent to log in, then brought back.
  PROTECTED: ['/dashboard', '/applications', '/messages', '/payments', '/maintenance', '/favorites',
    '/profile', '/admin/', '/contract/', '/user/'],

  needsLogin(hash) {
    return this.PROTECTED.some(r => r.endsWith('/') ? hash.startsWith(r) : hash === r);
  },

  // Send a guest to log in and remember where to come back to
  requireLogin(next) {
    const back = next || window.location.hash.slice(1) || '/';
    try { if (back !== '/login' && back !== '/register') sessionStorage.setItem('roomme_next', back); } catch (e) {}
    this.navigate('/login');
  },

  // After logging in or signing up: go back to where they were, else the fallback
  afterLogin(fallback = '/dashboard') {
    let next = null;
    try { next = sessionStorage.getItem('roomme_next'); sessionStorage.removeItem('roomme_next'); } catch (e) {}
    this.navigate(next && !['/login', '/register', '/verify-email'].includes(next) ? next : fallback);
  },

  refresh() {
    this.resolve();
  },

  _lastSync: 0,

  // Thin bar at the top while data loads, shown only if loading takes a moment
  loading(on) {
    let bar = document.getElementById('route-progress');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'route-progress';
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', 'Loading');
      document.body.appendChild(bar);
    }
    clearTimeout(this._barTimer);
    if (on) this._barTimer = setTimeout(() => bar.classList.add('on'), 150);
    else { bar.classList.remove('on'); }
  },

  async resolve() {
    const hash = window.location.hash.slice(1) || '/';
    const content = document.getElementById('page-content');
    this.loading(true);
    try { await this._resolve(hash, content); } finally { this.loading(false); }
  },

  async _resolve(hash, content) {
    if (!Auth.isAuthenticated() && this.needsLogin(hash)) {
      this.requireLogin(hash);
      return;
    }

    let html = '';
    let pageObj = null;

    // Sync live data for ALL authenticated users before rendering ANY page
    // Re-download everything only when it might have changed: after you changed
    // something, after 30 seconds, or on first load. Live updates arrive by socket.
    const stale = API.dirty || Date.now() - this._lastSync > 30000;
    if (Auth.isAuthenticated() && stale) {
      try {
        const [liveUsers, liveProperties, livePayments, liveApps, liveMaintenance, liveMessages, liveNotifs] = await Promise.all([
          API.get('/users'),
          API.get('/properties'),
          API.get('/payments'),
          API.get('/applications'),
          API.get('/maintenance'),
          API.get('/messages/conversations'),
          API.get('/notifications')
        ]);
        
        if (Array.isArray(liveUsers)) USERS_DATA = liveUsers;
        if (Array.isArray(liveProperties)) PROPERTIES_DATA = liveProperties;
        if (Array.isArray(livePayments)) {
          // Global Deduplication: if multiple records exist for the same tenant+property+month,
          // keep only the one with the most advanced status.
          const statusRank = { 'Paid': 3, 'Pending Verification': 2, 'Overdue': 1, 'Pending': 0, 'Rejected': -1 };
          const seen = new Map();
          livePayments.forEach(p => {
            const key = `${p.tenantId}|${p.propertyId}|${p.month}`;
            const existing = seen.get(key);
            if (!existing || (statusRank[p.status] ?? 0) > (statusRank[existing.status] ?? 0)) {
              seen.set(key, p);
            }
          });
          PAYMENTS_DATA = Array.from(seen.values());
        }
        if (Array.isArray(liveApps)) APPLICATIONS_DATA = liveApps;
        if (Array.isArray(liveMaintenance)) MAINTENANCE_DATA = liveMaintenance;
        if (Array.isArray(liveMessages)) MESSAGES_DATA = liveMessages;
        if (Array.isArray(liveNotifs)) NOTIFICATIONS_DATA = liveNotifs;
        API.dirty = false;
        this._lastSync = Date.now();
        
      } catch (e) {
        console.error('Failed to sync live data:', e.message);
      }
    } else if (hash === '/properties' || hash.startsWith('/property/')) {
      // Guests browsing listings still get live data (with map coordinates)
      try {
        const liveProperties = await API.get('/properties');
        if (Array.isArray(liveProperties)) PROPERTIES_DATA = liveProperties;
      } catch (e) {}
    }

    if (hash === '/' || hash === '') {
      if (Auth.isAuthenticated()) {
        html = await this.getDashboard();
      } else {
        Navbar.render();
        html = LandingPage.render();
        content.innerHTML = html;
        LandingPage.afterRender();
        return;
      }
    } else if (hash === '/login') {
      html = LoginPage.render();
      pageObj = LoginPage;
    } else if (hash === '/register') {
      html = RegisterPage.render();
      pageObj = RegisterPage;
    } else if (hash === '/verify-email') {
      html = VerifyEmailPage.render();
      pageObj = VerifyEmailPage;
    } else if (hash === '/dashboard') {
      html = await this.getDashboard();
    } else if (hash === '/properties') {
      const me = Auth.getCurrentUser();
      if (me && me.role === 'landlord') {
        html = LandlordBoard.page();
      } else {
        html = PropertiesListPage.render();
        pageObj = PropertiesListPage;
      }
    } else if (hash.startsWith('/property/')) {
      const id = hash.split('/property/')[1];
      html = PropertyDetailPage.render(id);
      content.innerHTML = html;
      Navbar.render();
      if (PropertyDetailPage.afterRender) PropertyDetailPage.afterRender(id);
      window.scrollTo(0, 0);
      return;
    } else if (hash.startsWith('/contract/')) {
      html = await ContractPage.render(hash.split('/contract/')[1]);
    } else if (hash.startsWith('/user/')) {
      html = await UserProfilePage.render(hash.split('/user/')[1]);
    } else if (hash === '/roommates') {
      // Roommate matching was removed; old links land on the dashboard
      this.navigate('/dashboard');
      return;
    } else if (hash === '/maintenance') {
      html = MaintenancePage.render();
    } else if (hash === '/payments') {
      html = PaymentsPage.render();
      const me = Auth.getCurrentUser();
      if (me && me.role === 'admin') {
        try { AdminDashboard.openReports = (await API.get('/reports/count')).open; } catch (e) {}
        html = `<div class="dashboard-layout adm">${Sidebar.render('sidebar', 'admin')}<div class="dashboard-main">${html}</div></div>`;
      }
    } else if (hash === '/messages') {
      html = MessagesPage.render();
      content.innerHTML = html;
      Navbar.render();
      if (MessagesPage.afterRender) MessagesPage.afterRender();
      window.scrollTo(0, 0);
      return;
    } else if (hash === '/profile') {
      html = ProfilePage.render();
      pageObj = ProfilePage;
    } else if (hash === '/applications') {
      html = ApplicationsPage.render();
    } else if (hash === '/favorites') {
      html = FavoritesPage.render();
    } else if (hash === '/admin/users' || hash === '/admin/verification' || hash === '/admin/reports') {
      html = await AdminDashboard.render();
    } else {
      html = `<div class="auth-page"><div class="auth-card" style="text-align:center"><h2>404</h2><p style="color:var(--text-secondary);margin:var(--space-4) 0">Page not found</p><button class="btn btn-primary" onclick="Router.navigate('/')">Go Home</button></div></div>`;
    }

    content.innerHTML = html;
    window.scrollTo(0, 0);

    // Now that async page data is loaded, safely re-render navbar/sidebar if needed
    Navbar.render();

    // Call afterRender if the page or dashboard object has it
    if (pageObj && pageObj.afterRender) pageObj.afterRender();
  },

  async getDashboard() {
    const user = Auth.getCurrentUser();
    if (!user) {
      this.requireLogin('/dashboard');
      return '';
    }
    if (user.role === 'tenant') return StudentDashboard.render();
    if (user.role === 'landlord') return LandlordDashboard.render();
    if (user.role === 'admin') return await AdminDashboard.render();
    return '';
  }
};

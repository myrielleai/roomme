// App Initialization
document.addEventListener('DOMContentLoaded', () => {
  Auth.init();   // Load cached user from localStorage
  Router.init(); // Start routing
  if (Auth.isAuthenticated()) Realtime.connect(); // live chat + notifications
  // campus list for maps & distances, then the school's colors (also covers a logged-in student's own school)
  Geo.load().then(() => SchoolTheme.apply(Geo.getSchoolId()));
  API.get('/config').then(c => { window.APP_CONFIG = c; }).catch(() => {});
});

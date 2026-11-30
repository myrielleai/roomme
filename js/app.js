// App Initialization
document.addEventListener('DOMContentLoaded', () => {
  Auth.init();   // Load cached user from localStorage
  Router.init(); // Start routing
  if (Auth.isAuthenticated()) Realtime.connect(); // live chat + notifications
  Geo.load();      // campus list for maps & distances
});

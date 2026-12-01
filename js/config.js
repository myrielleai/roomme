// Where the backend lives.
// Empty = same server as this page (local dev, or the backend serving the site itself).
// On Vercel this file is rewritten at build time from the ROOMME_API_URL env variable
// (see scripts/build-frontend.js), e.g. 'https://roomme-api.onrender.com'.
window.ROOMME_API_URL = '';

// Optional free CARTO basemap key for the cleaner map style (carto.com/basemaps/apikey).
// Empty = OpenStreetMap tiles. On Vercel this comes from the CARTO_BASEMAP_KEY env variable.
window.ROOMME_MAP_KEY = '';

// Phone number checks by text message (Semaphore). Off for now because every text costs money.
// To turn back on: set this to true here AND PHONE_VERIFICATION=true + SEMAPHORE_API_KEY on the server.
window.ROOMME_PHONE_CHECK = false;

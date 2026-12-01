// Builds the static frontend for Vercel into ./dist
// Only index.html, css/, js/ and the share/icon assets are published (the backend code is never exposed).
//
// Environment variables (set in Vercel → Settings → Environment Variables):
//   ROOMME_API_URL     where the backend is, e.g. https://roomme-api.onrender.com
//   CARTO_BASEMAP_KEY  optional, nicer map tiles
//   SITE_URL           optional, the public site address for share previews
//                      (Vercel's own production URL is used when this is not set)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist');

async function fetchJson(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out);

  for (const item of ['index.html', 'css', 'js', 'img', 'favicon.svg', 'og.png', 'apple-touch-icon.png', 'manifest.webmanifest', 'sw.js']) {
    const from = path.join(root, item);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(out, item), { recursive: true });
  }

  const apiUrl = (process.env.ROOMME_API_URL || '').trim().replace(/\/$/, '');
  if (!apiUrl) {
    console.warn('⚠️  ROOMME_API_URL is not set: the site will call /api on its own domain.');
  } else if (!/^https:\/\//.test(apiUrl)) {
    console.error('❌ ROOMME_API_URL must start with https:// (got "' + apiUrl + '")');
    process.exit(1);
  }
  const mapKey = (process.env.CARTO_BASEMAP_KEY || '').trim();
  fs.writeFileSync(
    path.join(out, 'js', 'config.js'),
    `// Generated at build time\nwindow.ROOMME_API_URL = ${JSON.stringify(apiUrl)};\nwindow.ROOMME_MAP_KEY = ${JSON.stringify(mapKey)};\nwindow.ROOMME_PHONE_CHECK = ${process.env.PHONE_VERIFICATION === 'true'};\n`
  );

  // Snapshot of the public listings, so the homepage paints instantly even while
  // the free Render server is still waking up. The live data replaces it right after.
  let snapNote = 'skipped (no ROOMME_API_URL)';
  if (apiUrl) {
    try {
      // A sleeping free server can take about a minute to answer the first request
      const [properties, universities] = await Promise.all([
        fetchJson(apiUrl + '/api/properties', 90000),
        fetchJson(apiUrl + '/api/geo/universities', 90000),
      ]);
      if (!Array.isArray(properties) || !Array.isArray(universities)) throw new Error('unexpected response');
      const snapshot = { properties, universities, at: Date.now() };
      fs.writeFileSync(
        path.join(out, 'js', 'snapshot.js'),
        `// Generated at build time from ${apiUrl}\nwindow.ROOMME_SNAPSHOT = ${JSON.stringify(snapshot).replace(/</g, '\\u003c')};\n`
      );
      snapNote = `${properties.length} rooms, ${universities.length} campuses`;
    } catch (e) {
      snapNote = `skipped (${e.name === 'AbortError' ? 'server took too long' : e.message}); the site still works, it just loads live`;
    }
  }

  // Share previews need absolute URLs
  const siteUrl = ((process.env.SITE_URL || '').trim()
    || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '')
  ).replace(/\/$/, '');
  const htmlPath = path.join(out, 'index.html');
  let html = fs.readFileSync(htmlPath, 'utf8');
  html = siteUrl
    ? html.split('%SITE_URL%').join(siteUrl)
    : html.replace(/^.*%SITE_URL%.*\n/gm, ''); // without a known address, drop the tags that need one
  fs.writeFileSync(htmlPath, html);

  console.log(`✅ Frontend built into dist/
   API: ${apiUrl || 'same origin'}
   Map: ${mapKey ? 'CARTO' : 'OpenStreetMap'}
   Snapshot: ${snapNote}
   Share previews: ${siteUrl || 'relative only (set SITE_URL for full previews)'}`);
}

main().catch(e => { console.error('❌ Build failed:', e); process.exit(1); });

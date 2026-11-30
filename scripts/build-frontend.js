// Builds the static frontend for Vercel into ./dist
// Only index.html, css/ and js/ are published (the backend code is never exposed).
// ROOMME_API_URL (set in Vercel's Environment Variables) tells the site where the backend is.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);

for (const item of ['index.html', 'css', 'js']) {
  fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });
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
  `// Generated at build time\nwindow.ROOMME_API_URL = ${JSON.stringify(apiUrl)};\nwindow.ROOMME_MAP_KEY = ${JSON.stringify(mapKey)};\n`
);
console.log(`✅ Frontend built into dist/ (API: ${apiUrl || 'same origin'}, map: ${mapKey ? 'CARTO' : 'OpenStreetMap'})`);

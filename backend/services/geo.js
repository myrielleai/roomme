// Geo service — free OpenStreetMap stack, no API keys.
//  • Geocoding: Nominatim (https://nominatim.org). Usage policy: max 1 request/second,
//    a real User-Agent, and cache results. We queue requests and store lat/lng in the DB
//    so each address is looked up once.
//  • Distance: straight-line (haversine) to known universities, computed on the fly.
const db = require('../database');

// Approximate campus coordinates (main gates). Edit or add schools here.
const UNIVERSITIES = [
  { id: 'up-diliman', name: 'University of the Philippines', short: 'UP Diliman', lat: 14.6549, lng: 121.0647 },
  { id: 'up-manila', name: 'University of the Philippines Manila', short: 'UP Manila', lat: 14.5784, lng: 120.9853 },
  { id: 'ateneo', name: 'Ateneo de Manila University', short: 'Ateneo', lat: 14.6397, lng: 121.0781 },
  { id: 'dlsu', name: 'De La Salle University', short: 'DLSU', lat: 14.5645, lng: 120.9932 },
  { id: 'ust', name: 'University of Santo Tomas', short: 'UST', lat: 14.6097, lng: 120.9894 },
  { id: 'feu', name: 'Far Eastern University', short: 'FEU', lat: 14.6037, lng: 120.9866 },
  { id: 'pup', name: 'Polytechnic University of the Philippines', short: 'PUP', lat: 14.5979, lng: 121.0107 },
  { id: 'mapua', name: 'Mapúa University', short: 'Mapúa Intramuros', lat: 14.5906, lng: 120.9776 },
  { id: 'adamson', name: 'Adamson University', short: 'Adamson', lat: 14.5865, lng: 120.9862 },
  { id: 'ue', name: 'University of the East', short: 'UE Manila', lat: 14.6016, lng: 120.9887 },
  { id: 'sanbeda', name: 'San Beda University', short: 'San Beda', lat: 14.5996, lng: 120.9919 },
  { id: 'plm', name: 'Pamantasan ng Lungsod ng Maynila', short: 'PLM', lat: 14.5869, lng: 120.9762 },
  { id: 'lpu', name: 'Lyceum of the Philippines University', short: 'LPU Manila', lat: 14.5915, lng: 120.9771 },
];

// Approximate coordinates for the demo listings so the map works without any lookups.
const SEED_COORDS = {
  p1: [14.6380, 121.0740], p2: [14.6505, 121.0720], p3: [14.6305, 121.0735],
  p4: [14.6085, 120.9915], p5: [14.5665, 120.9935], p6: [14.5508, 121.0510],
  p7: [14.5890, 120.9750], p8: [14.5990, 121.0085], p9: [14.5915, 120.9790],
  p10: [14.5855, 120.9855], p11: [14.5570, 121.0240], p12: [14.6045, 120.9880],
  p_mg_1: [14.6395, 121.0745], p_rl_1: [14.6455, 121.0590],
};

function haversineKm(a, b) {
  const R = 6371, toRad = d => d * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function nearestUniversity(lat, lng) {
  if (lat == null || lng == null) return null;
  let best = null;
  for (const u of UNIVERSITIES) {
    const km = haversineKm({ lat, lng }, u);
    if (!best || km < best.km) best = { ...u, km };
  }
  return best;
}

function formatKm(km) {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

// ─── Nominatim with a 1 req/sec queue + in-memory cache ─────────────────────
const cache = new Map();
let chain = Promise.resolve();
let lastCall = 0;

function throttled(fn) {
  const run = chain.then(async () => {
    const wait = Math.max(0, lastCall + 1100 - Date.now());
    if (wait) await new Promise(r => setTimeout(r, wait));
    lastCall = Date.now();
    return fn();
  });
  chain = run.catch(() => {});
  return run;
}

async function search(query, limit = 5) {
  const q = String(query || '').trim();
  if (q.length < 3) return [];
  const key = q.toLowerCase() + '|' + limit;
  if (cache.has(key)) return cache.get(key);

  const url = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams({
    q, format: 'jsonv2', countrycodes: 'ph', limit: String(limit), addressdetails: '1',
  });
  const results = await throttled(async () => {
    const res = await fetch(url, {
      headers: {
        'User-Agent': process.env.GEOCODER_USER_AGENT || 'RoomMe/1.0 (student housing demo)',
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error('Geocoder error ' + res.status);
    return res.json();
  });
  const mapped = results.map(r => ({
    label: r.display_name,
    lat: Number(r.lat),
    lng: Number(r.lon),
    city: r.address && (r.address.city || r.address.town || r.address.municipality) || null,
  }));
  cache.set(key, mapped);
  return mapped;
}

async function geocode(address) {
  const tries = [address, String(address).split(',').slice(-2).join(',')]; // full, then "city, province"
  for (const t of tries) {
    try {
      const [first] = await search(t, 1);
      if (first) return first;
    } catch (e) {
      console.error('Geocode failed:', e.message);
      return null;
    }
  }
  return null;
}

// Geocode in the background and save — used after a listing is created/edited without a pin.
function geocodeProperty(id, address) {
  geocode(address).then(r => {
    if (r) db.prepare('UPDATE properties SET lat = ?, lng = ? WHERE id = ?').run(r.lat, r.lng, id);
  }).catch(() => {});
}

// On startup: give demo listings their coordinates, then geocode any others missing them.
function backfillCoordinates() {
  const set = db.prepare('UPDATE properties SET lat = ?, lng = ? WHERE id = ? AND lat IS NULL');
  for (const [id, [lat, lng]] of Object.entries(SEED_COORDS)) set.run(lat, lng, id);
  if (process.env.DISABLE_GEOCODING === 'true') return;
  const missing = db.prepare('SELECT id, address FROM properties WHERE lat IS NULL').all();
  missing.forEach(p => geocodeProperty(p.id, p.address));
}

module.exports = { UNIVERSITIES, haversineKm, nearestUniversity, formatKm, search, geocode, geocodeProperty, backfillCoordinates };

// Where uploaded photos and chat files are kept.
//
// With Cloudinary set up (CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name>,
// copied from the Cloudinary dashboard), files go there and we store the link.
// Without it, we fall back to the old behaviour so local development still works:
// images are kept inside the database, chat files on this server's disk.
//
// Private papers (ID documents, land titles, payment receipts) never come here.
// They stay in the database, where only the owner and admins can open them.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { v4: uuid } = require('uuid');

function config() {
  const url = process.env.CLOUDINARY_URL;
  if (url) {
    const m = url.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
    if (m) return { key: m[1], secret: m[2], cloud: m[3] };
  }
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  return cloud && key && secret ? { cloud, key, secret } : null;
}

const enabled = () => !!config();

async function toCloudinary(file, folder) {
  const c = config();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder: `roomme/${folder}`, timestamp };
  const toSign = Object.keys(params).sort().map(k => `${k}=${params[k]}`).join('&');
  const signature = crypto.createHash('sha1').update(toSign + c.secret).digest('hex');
  const form = new FormData();
  form.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname || 'upload');
  form.append('api_key', c.key);
  form.append('timestamp', String(timestamp));
  form.append('folder', params.folder);
  form.append('signature', signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${c.cloud}/auto/upload`, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) throw new Error((data.error && data.error.message) || `Upload failed (${res.status})`);
  return data.secure_url;
}

// Without Cloudinary: images inside the database, other files on disk
function fallback(file, { disk = false } = {}) {
  if (!disk) return `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
  const dir = process.env.UPLOADS_PATH || path.join(__dirname, '..', '..', 'uploads');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const name = uuid() + path.extname(file.originalname || '').slice(0, 10);
  fs.writeFileSync(path.join(dir, name), file.buffer);
  return `/uploads/${name}`;
}

// Save one file and return the link to store. folder: 'rooms', 'repairs', 'chat', 'profiles'
async function save(file, folder, opts) {
  if (!file) return null;
  if (enabled()) return toCloudinary(file, folder);
  return fallback(file, opts);
}

async function saveAll(files, folder, opts) {
  return Promise.all((files || []).map(f => save(f, folder, opts)));
}

module.exports = { save, saveAll, enabled };

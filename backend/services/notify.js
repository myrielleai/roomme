// One place to create a notification: saves it, pushes it live over Socket.io,
// and (optionally) emails the user. Email failures never break the request.
const { v4: uuid } = require('uuid');
const db = require('../database');
const realtime = require('../realtime');
const { sendNotificationEmail } = require('./email');

function createNotification({ userId, type = 'system', icon = '🔔', iconBg = 'rgba(0,212,170,0.1)', title, message = '', link = '/dashboard', email = true }) {
  if (!userId || !title) return null;
  const notif = {
    id: 'n_' + uuid(), userId, type, icon, iconBg, title, message, link,
    read: false, timestamp: new Date().toISOString(),
  };
  db.prepare('INSERT INTO notifications (id,userId,type,icon,iconBg,title,message,link,read,timestamp) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(notif.id, userId, type, icon, iconBg, title, message, link, 0, notif.timestamp);

  realtime.emitToUser(userId, 'notification:new', notif);

  if (email) {
    const user = db.prepare('SELECT email, emailNotifications FROM users WHERE id = ?').get(userId);
    if (user && user.email && user.emailNotifications !== 0) {
      sendNotificationEmail(user.email, { title, message, link })
        .catch(err => console.error('Notification email failed:', err.message));
    }
  }
  return notif;
}

// Admins get system notifications (new users, new listings, ...)
function notifyAdmins(opts) {
  const admins = db.prepare("SELECT id FROM users WHERE role = 'admin'").all();
  admins.forEach(a => createNotification({ ...opts, userId: a.id }));
}

module.exports = { createNotification, notifyAdmins };

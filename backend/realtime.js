// Real-time layer (Socket.io)
// Every logged-in browser tab connects with its JWT and joins a private room
// "user:<id>". Routes call emitToUser() to push messages/notifications live.
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const db = require('./database');

let io = null;
const onlineCounts = new Map(); // userId -> number of open sockets

function isOnline(userId) {
  return (onlineCounts.get(userId) || 0) > 0;
}

function onlineUserIds() {
  return [...onlineCounts.entries()].filter(([, n]) => n > 0).map(([id]) => id);
}

function emitToUser(userId, event, payload) {
  if (io && userId) io.to('user:' + userId).emit(event, payload);
}

// Users this person has a conversation with (they get presence updates)
function contactsOf(userId) {
  return db.prepare(`
    SELECT CASE WHEN user1Id = ? THEN user2Id ELSE user1Id END AS other
    FROM conversations WHERE user1Id = ? OR user2Id = ?
  `).all(userId, userId, userId).map(r => r.other);
}

function broadcastPresence(userId, online) {
  for (const other of contactsOf(userId)) emitToUser(other, 'presence', { userId, online });
}

function init(httpServer, corsOrigin) {
  io = new Server(httpServer, { cors: { origin: corsOrigin } });

  // Authenticate the socket with the same JWT the REST API uses
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error('No token'));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = db.prepare('SELECT id, fullName, deactivated, banned FROM users WHERE id = ?').get(payload.id);
      if (!user || user.deactivated || user.banned) return next(new Error('User not found'));
      socket.user = user;
      next();
    } catch (e) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const uid = socket.user.id;
    socket.join('user:' + uid);
    const before = onlineCounts.get(uid) || 0;
    onlineCounts.set(uid, before + 1);
    if (before === 0) broadcastPresence(uid, true);

    // Tell the new client which of its contacts are online right now
    const contacts = new Set(contactsOf(uid));
    socket.emit('presence:list', onlineUserIds().filter(id => contacts.has(id)));

    // Typing indicator: forward to the other person in the conversation
    socket.on('typing', ({ conversationId, typing } = {}) => {
      if (!conversationId) return;
      const conv = db.prepare('SELECT user1Id, user2Id FROM conversations WHERE id = ?').get(conversationId);
      if (!conv || (conv.user1Id !== uid && conv.user2Id !== uid)) return;
      const other = conv.user1Id === uid ? conv.user2Id : conv.user1Id;
      emitToUser(other, 'typing', { conversationId, userId: uid, typing: !!typing });
    });

    socket.on('disconnect', () => {
      const n = (onlineCounts.get(uid) || 1) - 1;
      if (n <= 0) {
        onlineCounts.delete(uid);
        broadcastPresence(uid, false);
      } else {
        onlineCounts.set(uid, n);
      }
    });
  });

  return io;
}

// Close a person's live connections (used when an admin suspends them)
function disconnectUser(userId) {
  if (io) io.in('user:' + userId).disconnectSockets(true);
}

module.exports = { init, emitToUser, isOnline, disconnectUser };

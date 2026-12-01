const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const { v4: uuid } = require('uuid');
const db = require('../database');
const requireAuth = require('../middleware/auth');
const realtime = require('../realtime');
const { sendNotificationEmail } = require('../services/email');

// Email someone about a new message only if they're offline, at most once per
// conversation every 30 minutes (so a chat doesn't flood their inbox).
const lastMessageEmail = new Map();
function maybeEmailOfflineRecipient(recipientId, sender, conversationId, preview) {
  if (realtime.isOnline(recipientId)) return;
  const key = recipientId + '|' + conversationId;
  const last = lastMessageEmail.get(key) || 0;
  if (Date.now() - last < 30 * 60 * 1000) return;
  const r = db.prepare('SELECT email, emailNotifications FROM users WHERE id = ?').get(recipientId);
  if (!r || !r.email || r.emailNotifications === 0) return;
  lastMessageEmail.set(key, Date.now());
  sendNotificationEmail(r.email, {
    title: `New message from ${sender.fullName}`,
    message: preview.length > 140 ? preview.slice(0, 140) + '…' : preview,
    link: '/messages',
  }).catch(err => console.error('Message email failed:', err.message));
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const fs = require('fs');
    const dir = process.env.UPLOADS_PATH || path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => cb(null, uuid() + path.extname(file.originalname))
});
const upload = multer({ storage });

router.get('/conversations', requireAuth, (req, res) => {
  const convs = db.prepare(`
    SELECT * FROM conversations
    WHERE user1Id = ? OR user2Id = ?
    ORDER BY lastAt DESC
  `).all(req.user.id, req.user.id);

  const enriched = convs.map(c => {
    const messages = db.prepare(`
      SELECT id, senderId, content as text, attachmentUrl, sentAt as timestamp
      FROM messages
      WHERE conversationId = ?
      ORDER BY sentAt ASC
    `).all(c.id);

    // If there are no messages, create a dummy one based on lastMessage
    return { 
      id: c.id, 
      participants: [c.user1Id, c.user2Id],
      messages: messages.length ? messages : [{
        id: 'mock',
        senderId: c.user1Id,
        text: c.lastMessage || 'Conversation started',
        timestamp: c.lastAt
      }]
    };
  });
  
  res.json(enriched);
});

// GET /api/messages/:conversationId
router.get('/:conversationId', requireAuth, (req, res) => {
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.conversationId);
  if (!conv || (conv.user1Id !== req.user.id && conv.user2Id !== req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }
  const messages = db.prepare(`
    SELECT m.*, u.fullName as senderName, u.avatar as senderAvatar, u.photo as senderPhoto
    FROM messages m JOIN users u ON m.senderId = u.id
    WHERE m.conversationId = ? ORDER BY m.sentAt ASC
  `).all(req.params.conversationId);
  res.json(messages);
});

// POST /api/messages/conversations — Start or get existing conversation
// Who may start a new chat with whom (an existing chat can always continue):
//  • admins can message anyone, and anyone can message an admin (support)
//  • students can message landlords who have a room on RoomMe
//  • landlords can message students who applied to or rent one of their rooms
//  • nobody else, so people can't browse or cold-message other students
function canStartChat(me, other) {
  if (me.role === 'admin' || other.role === 'admin') return true;
  if (me.role === 'tenant' && other.role === 'landlord') {
    return !!db.prepare('SELECT 1 FROM properties WHERE landlordId = ? AND COALESCE(deleted,0) = 0 AND COALESCE(hiddenByAdmin,0) = 0 LIMIT 1').get(other.id);
  }
  if (me.role === 'landlord' && other.role === 'tenant') {
    return !!db.prepare('SELECT 1 FROM applications WHERE landlordId = ? AND tenantId = ? LIMIT 1').get(me.id, other.id);
  }
  return false;
}

router.post('/conversations', requireAuth, (req, res) => {
  const { otherUserId } = req.body;
  if (!otherUserId || otherUserId === req.user.id) return res.status(400).json({ error: 'Invalid recipient' });
  const other = db.prepare('SELECT id, role, deactivated, banned FROM users WHERE id = ?').get(otherUserId);
  if (!other || other.deactivated || other.banned) return res.status(404).json({ error: 'User not found' });
  const existing = db.prepare(`
    SELECT * FROM conversations
    WHERE (user1Id = ? AND user2Id = ?) OR (user1Id = ? AND user2Id = ?)
  `).get(req.user.id, otherUserId, otherUserId, req.user.id);

  if (existing) return res.json({ conversationId: existing.id, created: false });
  if (!canStartChat(req.user, other)) {
    return res.status(403).json({ error: req.user.role === 'landlord'
      ? 'You can message students who applied to or rent one of your rooms.'
      : 'You can message a landlord from one of their rooms.' });
  }

  const id = 'conv_' + uuid();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO conversations VALUES (?,?,?,?,?,?)').run(id, req.user.id, otherUserId, null, now, now);
  res.status(201).json({ conversationId: id, created: true });
});

// POST /api/messages/:conversationId — Send a message
router.post('/:conversationId', requireAuth, upload.single('attachment'), (req, res) => {
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.conversationId);
  if (!conv || (conv.user1Id !== req.user.id && conv.user2Id !== req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }
  const content = (req.body.content || '').toString().trim().slice(0, 4000);
  if (!content && !req.file) return res.status(400).json({ error: 'Message is empty' });
  const attachmentUrl = req.file ? `/uploads/${req.file.filename}` : null;
  const id = 'msg_' + uuid();
  const now = new Date().toISOString();

  db.prepare('INSERT INTO messages VALUES (?,?,?,?,?,?,?)').run(
    id, req.params.conversationId, req.user.id, content || null,
    attachmentUrl, attachmentUrl ? 'file' : 'text', now);

  db.prepare('UPDATE conversations SET lastMessage = ?, lastAt = ? WHERE id = ?')
    .run(content || '📎 Attachment', now, req.params.conversationId);

  const message = {
    id, conversationId: req.params.conversationId, senderId: req.user.id,
    text: content || null, attachmentUrl, timestamp: now,
  };
  // Push to both people (the sender's other open tabs stay in sync too)
  const recipientId = conv.user1Id === req.user.id ? conv.user2Id : conv.user1Id;
  realtime.emitToUser(recipientId, 'message:new', message);
  realtime.emitToUser(req.user.id, 'message:new', message);
  maybeEmailOfflineRecipient(recipientId, req.user, req.params.conversationId, content || '📎 Sent you an attachment');

  res.status(201).json({ success: true, id, attachmentUrl, message });
});

module.exports = router;

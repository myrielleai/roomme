// Real-time client (Socket.io) — live chat, typing, online status and notifications.
const Realtime = {
  socket: null,
  online: new Set(),
  typing: new Map(), // conversationId -> timeout handle

  connect() {
    if (typeof io === 'undefined') return;       // socket.io script not loaded
    const token = API.getToken();
    if (!token || (this.socket && this.socket.connected)) return;
    if (this.socket) this.socket.disconnect();

    this.socket = io(window.API_ORIGIN || undefined, { auth: { token }, transports: ['websocket', 'polling'] });
    const s = this.socket;

    s.on('connect_error', (err) => console.warn('[realtime]', err.message));
    // The server cut us off (e.g. the account was suspended): ask the API why.
    // A suspended account gets signed out by API's error handling.
    s.on('disconnect', (reason) => {
      if (reason === 'io server disconnect' && API.getToken()) API.get('/users/me').catch(() => {});
    });

    s.on('presence:list', (ids) => {
      this.online = new Set(ids);
      MessagesPage.refreshPresence && MessagesPage.refreshPresence();
    });
    s.on('presence', ({ userId, online }) => {
      online ? this.online.add(userId) : this.online.delete(userId);
      MessagesPage.refreshPresence && MessagesPage.refreshPresence();
    });

    s.on('message:new', (msg) => this.onMessage(msg));

    s.on('typing', ({ conversationId, typing }) => {
      clearTimeout(this.typing.get(conversationId));
      if (typing) this.typing.set(conversationId, setTimeout(() => this.onTyping(conversationId, false), 4000));
      else this.typing.delete(conversationId);
      this.onTyping(conversationId, typing);
    });

    s.on('notification:new', (n) => {
      API.dirty = true; // e.g. a landlord approved you: refresh data on next page
      if (NOTIFICATIONS_DATA.some(x => x.id === n.id)) return;
      NOTIFICATIONS_DATA.unshift(n);
      Navbar.render();
      Toast.info(`${n.icon || '🔔'} ${n.title}`, n.message || '');
    });
  },

  disconnect() {
    if (this.socket) this.socket.disconnect();
    this.socket = null;
    this.online.clear();
  },

  isOnline(userId) {
    return this.online.has(userId);
  },

  sendTyping(conversationId, typing) {
    if (this.socket && this.socket.connected) this.socket.emit('typing', { conversationId, typing });
  },

  async onMessage(msg) {
    let conv = MESSAGES_DATA.find(c => c.id === msg.conversationId);
    if (!conv) {
      // Brand-new conversation started by someone else — pull the list again
      try {
        const live = await API.get('/messages/conversations');
        if (Array.isArray(live)) MESSAGES_DATA = live;
      } catch (e) {}
      conv = MESSAGES_DATA.find(c => c.id === msg.conversationId);
    } else if (!conv.messages.some(m => m.id === msg.id)) {
      conv.messages = conv.messages.filter(m => m.id !== 'mock');
      conv.messages.push(msg);
    }
    // Move the conversation to the top
    if (conv) MESSAGES_DATA = [conv, ...MESSAGES_DATA.filter(c => c !== conv)];

    const me = Auth.getCurrentUser();
    const fromMe = me && msg.senderId === me.id;
    const onMessagesPage = window.location.hash === '#/messages';

    if (onMessagesPage) {
      MessagesPage.onLiveMessage(msg);
    } else if (!fromMe) {
      const sender = USERS_DATA.find(u => u.id === msg.senderId);
      Toast.info(`💬 ${sender ? sender.fullName : 'New message'}`, msg.text ? msg.text.slice(0, 80) : '📎 Attachment');
    }
    if (!fromMe) this.onTyping(msg.conversationId, false);
  },

  onTyping(conversationId, typing) {
    if (window.location.hash === '#/messages') MessagesPage.showTyping(conversationId, typing);
  },
};

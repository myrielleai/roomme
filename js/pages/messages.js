// Messages Page — real-time chat (Socket.io pushes; HTTP POST sends)
const MessagesPage = {
  activeConversation: null,
  searchQuery: '',
  _typingSent: false,
  _typingTimer: null,
  colors: ['var(--gradient-primary)', 'var(--gradient-lavender)', 'var(--gradient-coral)', 'var(--gradient-sky)'],

  myConversations() {
    const user = Auth.getCurrentUser();
    return MESSAGES_DATA.filter(c => c.participants.includes(user.id));
  },

  otherUser(conv, user) {
    const otherId = conv.participants.find(p => p !== user.id);
    return { id: otherId, user: USERS_DATA.find(u => u.id === otherId) };
  },

  filtered(query) {
    const user = Auth.getCurrentUser();
    const all = this.myConversations();
    if (!query) return all;
    const q = query.toLowerCase();
    return all.filter(c => {
      const { user: other } = this.otherUser(c, user);
      return other && other.fullName.toLowerCase().includes(q);
    });
  },

  avatarHtml(other, idx, size) {
    const style = size ? `width:${size}px;height:${size}px;font-size:var(--font-xs);` : '';
    if (other && other.photo) {
      return `<div class="message-contact-avatar" style="${style}background-image:url('${escapeHtml(other.photo)}');background-size:cover;background-position:center"></div>`;
    }
    return `<div class="message-contact-avatar" style="${style}background:${this.colors[idx % 4]}">${other ? escapeHtml(other.avatar) : '??'}</div>`;
  },

  render() {
    const user = Auth.getCurrentUser();
    if (!user) return '';
    const all = this.myConversations();
    if (!this.activeConversation && all.length > 0) this.activeConversation = all[0].id;
    const activeConv = all.find(c => c.id === this.activeConversation);

    return `
      <div class="messages-page page-transition">
        <div class="messages-sidebar">
          <div class="messages-sidebar-header">
            <h2>Messages</h2>
            <div class="messages-search">
              <span class="messages-search-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span>
              <input type="text" placeholder="Search people" id="msg-search-input" value="${escapeHtml(this.searchQuery)}" oninput="MessagesPage.onSearch(this.value)" />
            </div>
          </div>
          <div style="padding:var(--space-2) var(--space-3)">
            <button class="btn btn-primary btn-sm w-full" onclick="MessagesPage.showNewConversationModal()">New message</button>
          </div>
          <div class="messages-list">${this.renderList(this.filtered(this.searchQuery))}</div>
        </div>
        <div class="messages-chat">${activeConv ? this.renderChat(activeConv, user) : '<div class="empty-state" style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center"><h3>No chat open</h3><p>Pick a conversation, or message a landlord from any room page.</p></div>'}</div>
      </div>`;
  },

  renderList(conversations) {
    const user = Auth.getCurrentUser();
    if (conversations.length === 0) {
      return `<div style="padding:2rem;text-align:center;color:var(--text-muted);font-size:var(--font-sm)">${this.searchQuery ? 'No conversations found' : 'No conversations yet'}</div>`;
    }
    return conversations.map((conv, ci) => {
      const { id: otherId, user: other } = this.otherUser(conv, user);
      const lastMsg = conv.messages[conv.messages.length - 1];
      const preview = lastMsg && lastMsg.text ? lastMsg.text.substring(0, 45) + (lastMsg.text.length > 45 ? '…' : '') : '📎 Attachment';
      const online = Realtime.isOnline(otherId);
      return `<div class="message-contact ${conv.id === this.activeConversation ? 'active' : ''}" data-conv="${conv.id}" onclick="MessagesPage.selectConversation('${conv.id}')">
        <div style="position:relative">${this.avatarHtml(other, ci)}<span class="message-contact-online ${online ? '' : 'offline'}" data-presence="${otherId}"></span></div>
        <div class="message-contact-info">
          <div class="message-contact-name"><span>${other ? escapeHtml(other.fullName) : 'Unknown'}</span><span class="message-contact-time">${Navbar.timeAgo(lastMsg ? lastMsg.timestamp : '')}</span></div>
          <div class="message-contact-preview" data-preview="${conv.id}">${escapeHtml(preview)}</div>
        </div>
      </div>`;
    }).join('');
  },

  renderBubble(msg, user) {
    const url = msg.attachmentUrl ? escapeHtml(API.fileUrl(msg.attachmentUrl)) : '';
    const isImage = url && /\.(png|jpe?g|gif|webp)$/i.test(url);
    const attachment = url
      ? (isImage
        ? `<a href="${url}" target="_blank" rel="noopener"><img src="${url}" style="max-width:200px;max-height:150px;border-radius:var(--radius-sm);margin-bottom:var(--space-2);background:#fff" /></a><br>`
        : `<a href="${url}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">📎 Attachment</a><br>`)
      : '';
    const time = msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    return `<div class="message-bubble ${msg.senderId === user.id ? 'sent' : 'received'}" data-msg="${escapeHtml(msg.id)}">${attachment}${escapeHtml(msg.text || '')}<div class="message-time">${time}</div></div>`;
  },

  renderChat(conv, user) {
    const { id: otherId, user: other } = this.otherUser(conv, user);
    const role = other ? other.role.charAt(0).toUpperCase() + other.role.slice(1) : '';
    const online = Realtime.isOnline(otherId);
    const messages = conv.messages.filter(m => m.id !== 'mock');
    return `
      <div class="messages-chat-header"><div class="messages-chat-header-user">${this.avatarHtml(other, 0, 36)}<div><div style="font-weight:600;font-size:var(--font-sm)">${other && !other.deactivated ? `<a class="person-link" href="#/user/${otherId}">${escapeHtml(other.fullName)}</a>` : other ? escapeHtml(other.fullName) : 'Unknown'}</div><div style="font-size:var(--font-xs);color:${online ? 'var(--accent-primary)' : 'var(--text-muted)'}" id="chat-status" data-user="${otherId}">${role} • ${online ? 'Online' : 'Offline'}</div></div></div>${other && other.role !== 'admin' && user.role !== 'admin' ? `<button class="report-link chat-report" onclick="Report.open('user', '${otherId}')" title="Report ${escapeHtml(other.fullName)}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V4h11l-1 4h6v8H9l1-4H4"/></svg>Report</button>` : ''}</div>
      <div class="messages-chat-body" id="chat-body">
        ${messages.length ? messages.map(m => this.renderBubble(m, user)).join('') : '<div id="chat-empty" style="margin:auto;color:var(--text-muted);font-size:var(--font-sm)">No messages yet. Say hello.</div>'}
      </div>
      <div class="typing-indicator hidden" id="typing-indicator"><span></span><span></span><span></span></div>
      <div class="messages-chat-input">
        <button class="btn btn-ghost btn-icon" onclick="document.getElementById('msg-attach').click()" title="Attach a file" aria-label="Attach a file"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 11-8.6 8.6a5 5 0 0 1-7-7l8.5-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4L15.5 7"/></svg></button>
        <input type="file" id="msg-attach" style="display:none" onchange="MessagesPage.handleAttachment(this)"/>
        <input type="text" placeholder="Type a message..." id="chat-input" maxlength="4000" autocomplete="off"
          onkeydown="if(event.key==='Enter'){event.preventDefault();MessagesPage.sendMessage()}"
          oninput="MessagesPage.onInputTyping()" />
        <button class="btn btn-primary btn-icon" id="chat-send" onclick="MessagesPage.sendMessage()" aria-label="Send"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
      </div>`;
  },

  afterRender() {
    this.scrollToBottom();
    const input = document.getElementById('chat-input');
    if (input) input.focus();
  },

  scrollToBottom() {
    const b = document.getElementById('chat-body');
    if (b) b.scrollTop = b.scrollHeight;
  },

  onSearch(query) {
    this.searchQuery = query;
    const list = document.querySelector('.messages-list');
    if (list) list.innerHTML = this.renderList(this.filtered(query));
  },

  refreshList() {
    const list = document.querySelector('.messages-list');
    if (list) list.innerHTML = this.renderList(this.filtered(this.searchQuery));
  },

  refreshPresence() {
    if (window.location.hash !== '#/messages') return;
    document.querySelectorAll('[data-presence]').forEach(el => {
      el.classList.toggle('offline', !Realtime.isOnline(el.dataset.presence));
    });
    const status = document.getElementById('chat-status');
    if (status) {
      const online = Realtime.isOnline(status.dataset.user);
      status.textContent = status.textContent.replace(/(Online|Offline)$/, online ? 'Online' : 'Offline');
      status.style.color = online ? 'var(--accent-primary)' : 'var(--text-muted)';
    }
  },

  // Called by Realtime when a message arrives (from anyone, including my other tabs)
  onLiveMessage(msg) {
    const user = Auth.getCurrentUser();
    if (msg.conversationId === this.activeConversation) {
      const body = document.getElementById('chat-body');
      if (body && !body.querySelector(`[data-msg="${CSS.escape(msg.id)}"]`)) {
        const empty = document.getElementById('chat-empty');
        if (empty) empty.remove();
        body.insertAdjacentHTML('beforeend', this.renderBubble(msg, user));
        const added = body.lastElementChild;
        if (added) added.classList.add('is-new');
        this.scrollToBottom();
      }
    }
    this.refreshList();
  },

  showTyping(conversationId, typing) {
    if (conversationId !== this.activeConversation) return;
    const el = document.getElementById('typing-indicator');
    if (el) el.classList.toggle('hidden', !typing);
    if (typing) this.scrollToBottom();
  },

  onInputTyping() {
    if (!this.activeConversation) return;
    if (!this._typingSent) {
      Realtime.sendTyping(this.activeConversation, true);
      this._typingSent = true;
    }
    clearTimeout(this._typingTimer);
    this._typingTimer = setTimeout(() => this.stopTyping(), 2000);
  },

  stopTyping() {
    clearTimeout(this._typingTimer);
    if (this._typingSent && this.activeConversation) Realtime.sendTyping(this.activeConversation, false);
    this._typingSent = false;
  },

  // People you can start a chat with: your landlords and saved rooms' landlords (students),
  // your applicants and tenants (landlords). Never a list of everyone on RoomMe.
  contacts(user) {
    const ids = new Map(); // id -> reason
    const add = (id, why) => { if (id && id !== user.id && !ids.has(id)) ids.set(id, why); };
    if (user.role === 'tenant') {
      APPLICATIONS_DATA.filter(a => a.tenantId === user.id).forEach(a => {
        const p = PROPERTIES_DATA.find(x => x.id === a.propertyId);
        add(a.landlordId, p ? `Landlord of ${p.title}` : 'Your landlord');
      });
      const saved = typeof FavoritesPage !== 'undefined' ? (FavoritesPage.getUserFavorites() || []).filter(Boolean) : [];
      saved.forEach(p => add(p.landlordId, `Landlord of ${p.title} (saved)`));
    } else if (user.role === 'landlord') {
      APPLICATIONS_DATA.filter(a => a.landlordId === user.id).forEach(a => {
        const p = PROPERTIES_DATA.find(x => x.id === a.propertyId);
        const live = ['Approved', 'Moving Out'].includes(a.status);
        add(a.tenantId, `${live ? 'Tenant' : 'Applied'}${p ? ` · ${p.title}` : ''}`);
      });
    } else if (user.role === 'admin') {
      USERS_DATA.filter(u => u.role !== 'admin').forEach(u => add(u.id, u.role === 'landlord' ? 'Landlord' : 'Student'));
    }
    return [...ids].map(([id, why]) => ({ u: USERS_DATA.find(x => x.id === id), why }))
      .filter(x => x.u && !x.u.deactivated && !x.u.banned);
  },

  showNewConversationModal() {
    const user = Auth.getCurrentUser();
    const list = this.contacts(user);
    const empty = user.role === 'landlord'
      ? '<p>Students show up here once they apply to one of your rooms.</p>'
      : `<p>To message a landlord, open one of their rooms and tap <strong>Message</strong>.</p>
         <button class="btn btn-primary btn-sm" onclick="Modal.close();Router.navigate('/properties')">Find a room</button>`;
    Modal.show('New message', `
      <div style="display:flex;flex-direction:column;gap:10px">
        ${list.length ? list.map(({ u, why }) => `
          <button type="button" class="msg-contact" onclick="MessagesPage.startConversation('${u.id}')">
            <span class="msg-contact-avatar">${escapeHtml(u.avatar || u.fullName.split(' ').map(w => w[0]).slice(0, 2).join(''))}</span>
            <span class="msg-contact-main"><strong>${escapeHtml(u.fullName)}</strong><span>${escapeHtml(why)}</span></span>
            <span class="msg-contact-go">Message</span>
          </button>`).join('') : `<div class="msg-contact-empty">${empty}</div>`}
      </div>
    `);
  },

  async startConversation(targetUserId) {
    try {
      const res = await API.post('/messages/conversations', { otherUserId: targetUserId });
      this.activeConversation = res.conversationId;
      Modal.close();
      Router.navigate('/messages');
      Router.refresh();
    } catch (e) {
      Toast.error("Can't message them", e.message || 'Try again in a moment.');
    }
  },

  handleAttachment(input) {
    if (input.files && input.files[0]) {
      Toast.info('File Selected', `"${input.files[0].name}" will be sent with your next message`);
    }
  },

  selectConversation(convId) {
    if (convId === this.activeConversation) return;
    this.stopTyping();
    this.activeConversation = convId;
    const user = Auth.getCurrentUser();
    const conv = this.myConversations().find(c => c.id === convId);
    const chat = document.querySelector('.messages-chat');
    if (!conv || !chat) { Router.refresh(); return; }
    chat.innerHTML = this.renderChat(conv, user);
    document.querySelectorAll('.message-contact').forEach(el => el.classList.toggle('active', el.dataset.conv === convId));
    this.afterRender();
  },

  async sendMessage() {
    const input = document.getElementById('chat-input');
    const attachmentInput = document.getElementById('msg-attach');
    const text = input ? input.value.trim() : '';
    const file = attachmentInput && attachmentInput.files[0];
    if ((!text && !file) || !this.activeConversation) return;

    const fd = new FormData();
    if (text) fd.append('content', text);
    if (file) fd.append('attachment', file);

    const sendBtn = document.getElementById('chat-send');
    if (sendBtn) sendBtn.disabled = true;
    input.value = '';
    this.stopTyping();

    try {
      const res = await API.upload(`/messages/${this.activeConversation}`, fd);
      if (attachmentInput) attachmentInput.value = '';
      // The socket usually delivers this first; this covers the case where it's disconnected.
      if (res && res.message) Realtime.onMessage(res.message);
    } catch (e) {
      input.value = text;
      Toast.error('Send Failed', e.message);
    } finally {
      if (sendBtn) sendBtn.disabled = false;
      input.focus();
    }
  }
};

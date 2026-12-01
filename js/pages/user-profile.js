// Someone else's profile: who they are, whether they're verified, and (for landlords) their rooms.
// Contact details stay private; people talk through Messages.
const UserProfilePage = {
  async render(id) {
    const me = Auth.getCurrentUser();
    if (!me) { setTimeout(() => Router.requireLogin(), 0); return ''; }
    let u;
    try { u = await API.get(`/users/${id}/profile`); }
    catch (e) {
      return `<div class="rm-wrap up-page"><div class="home-empty"><h2>Profile not found</h2>
        <p>This account may have been deleted.</p><button class="btn btn-primary" onclick="history.back()">Go back</button></div></div>`;
    }
    const isMe = me.id === u.id;
    const isStudent = u.role === 'tenant';
    const school = isStudent && u.university ? Geo.universities.find(s => s.name.toLowerCase() === u.university.toLowerCase()) : null;
    const logo = school && SchoolTheme.logos[school.id];
    const since = u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : '';
    const photo = u.photo ? API.fileUrl(u.photo) : '';
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

    const facts = isStudent
      ? [u.renting ? 'Renting through RoomMe now' : null, u.staysCompleted ? `${plural(u.staysCompleted, 'past stay')} on RoomMe` : null]
      : [u.tenantsHosted ? `Hosted ${plural(u.tenantsHosted, 'student')} on RoomMe` : 'New landlord on RoomMe', plural((u.listings || []).length, 'room') + ' listed'];

    return `
      <div class="rm-wrap up-page">
        <button class="back-link" onclick="history.back()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
          Back</button>
        <section class="pf-head up-head">
          <div class="pf-avatar up-avatar" style="${photo ? `background-image:url('${escapeHtml(photo)}')` : ''}" aria-hidden="true">
            <span class="pf-initials">${photo ? '' : escapeHtml(u.avatar || '')}</span>
          </div>
          <div class="pf-id">
            <h1 class="pf-name">${escapeHtml(u.fullName)}</h1>
            <div class="pf-meta">
              <span class="pf-status ${u.verified ? 'is-verified' : 'is-none'}">${u.verified ? `${Geo.vdot}Verified` : 'Not verified'}</span>
              <span>${isStudent ? 'Student' : 'Landlord'}</span>
              ${school || u.university ? `<span class="pf-school">${logo ? `<img src="${logo}" alt="" />` : ''}${escapeHtml(school ? school.name : u.university)}</span>` : ''}
              ${isStudent && u.yearLevel ? `<span>${escapeHtml(u.yearLevel)}</span>` : ''}
              ${u.phoneVerified ? `<span class="pf-phone-ok">${Geo.vdot}Verified number</span>` : ''}
              ${since ? `<span class="pf-since">On RoomMe since ${since}</span>` : ''}
            </div>
            ${facts.filter(Boolean).length ? `<ul class="up-facts">${facts.filter(Boolean).map(f => `<li>${f}</li>`).join('')}</ul>` : ''}
            <div class="up-actions">
              ${isMe ? `<button class="btn btn-secondary" onclick="Router.navigate('/profile')">Edit your profile</button>` : `
                <button class="btn btn-primary" onclick="UserProfilePage.message('${u.id}')">Message ${escapeHtml(u.fullName.split(' ')[0])}</button>
                ${me.role !== 'admin' ? `<button class="report-link" onclick="Report.open('user', '${u.id}')">Report</button>` : ''}`}
            </div>
          </div>
        </section>

        ${u.verified ? `<p class="up-note">${isStudent ? 'RoomMe checked this student\'s ID and enrollment.' : 'RoomMe checked this landlord\'s ID and their right to rent out the rooms.'}</p>`
          : `<p class="up-note">${isStudent ? "This student hasn't been verified yet." : "This landlord hasn't been verified yet. Meet them and see the room before you pay anything."}</p>`}

        ${!isStudent ? `
        <section class="up-section">
          <h2>${isMe ? 'Your rooms' : `Rooms by ${escapeHtml(u.fullName.split(' ')[0])}`}</h2>
          ${(u.listings || []).length ? `<div class="up-rooms">${u.listings.map(p => `
            <a class="up-room" href="#/property/${p.id}">
              <span class="up-room-photo" style="${p.photo ? `background-image:url('${escapeHtml(API.fileUrl(p.photo))}')` : ''}"></span>
              <span class="up-room-body">
                <span class="up-room-title">${escapeHtml(p.title)}</span>
                <span class="up-room-meta">${escapeHtml(p.location)} · ${Lease.termsLabel(JSON.parse(p.leaseTerms || '[6,12]'))}</span>
                <span class="up-room-price">₱${Number(p.price).toLocaleString()}<small>/mo</small>
                  <em>${p.availableSlots > 0 ? `${p.availableSlots} open` : 'Full'}</em></span>
              </span>
            </a>`).join('')}</div>` : `<p class="pf-help">No rooms listed right now.</p>`}
        </section>` : ''}
      </div>`;
  },

  async message(userId) {
    try {
      const res = await API.post('/messages/conversations', { otherUserId: userId });
      MessagesPage.activeConversation = res.conversationId;
      Router.navigate('/messages');
    } catch (e) { Toast.error("Couldn't open the chat", e.message); }
  },
};

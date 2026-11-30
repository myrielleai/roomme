// Rental contract: written by RoomMe from the listing when the landlord accepts,
// signed by the landlord first, then by the student. Printable / savable as PDF.
const ContractPage = {
  data: null,

  async render(appId) {
    const user = Auth.getCurrentUser();
    if (!user) { setTimeout(() => Router.navigate('/login'), 0); return ''; }
    let c;
    try { c = await API.get(`/applications/${appId}/contract`); }
    catch (e) {
      return `<div class="rm-wrap contract-page"><div class="home-empty"><h2>Contract not found</h2>
        <p>${escapeHtml(e.message)}</p><button class="btn btn-primary" onclick="Router.navigate('/applications')">Back to applications</button></div></div>`;
    }
    this.data = c;
    const t = c.terms;
    const isTenant = user.id === t.tenant.id;
    const isLandlord = user.id === t.landlord.id;
    const peso = n => '₱' + Number(n).toLocaleString('en-PH');
    const when = iso => iso ? new Date(iso).toLocaleString('en-PH', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)] || 'th');
    const waiting = c.status === 'sent' && c.application.status === 'Accepted';
    const voided = c.status === 'void';
    let n = 0;
    const sec = (title, body) => `<section class="ct-sec"><h2><span>${++n}.</span> ${title}</h2>${body}</section>`;

    const feePending = c.status === 'signed' && c.application.status === 'Accepted';
    const fee = feePending ? Lease.feeBill(t.tenant.id, t.property.id) : null;
    const banner = voided
      ? `<div class="ct-banner is-void">This contract was cancelled before it was signed.</div>`
      : feePending && isTenant
      ? `<div class="ct-banner is-waiting ct-fee no-print"><span>${fee && fee.status === 'Pending Verification'
          ? "You signed. We're checking your service fee receipt, then your room is confirmed."
          : `You signed. Pay the one-time ₱${fee ? fee.amount : Lease.fee()} RoomMe service fee to confirm your room.`}</span>
          ${fee && fee.status !== 'Pending Verification' ? `<button class="btn btn-primary btn-sm" onclick="PaymentsPage.payNow('${fee.id}')">Pay ₱${fee.amount}</button>` : ''}</div>`
      : feePending
      ? `<div class="ct-banner is-waiting">${escapeHtml(t.tenant.name)} signed. RoomMe confirms the tenancy once their service fee is in, then their move-in payment goes to you.</div>`
      : c.status === 'signed'
      ? `<div class="ct-banner is-signed">Signed by both on ${when(c.tenantSignedAt)}.</div>`
      : `<div class="ct-banner is-waiting">${isTenant ? 'Read it through, then sign at the bottom to confirm your room.' : `Waiting for ${escapeHtml(t.tenant.name)} to sign.`}</div>`;

    return `
      <div class="rm-wrap contract-page">
        <div class="ct-tools no-print">
          <button class="back-link" onclick="Router.navigate('/applications')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
            Applications</button>
          <button class="btn btn-secondary btn-sm" onclick="window.print()">Print or save as PDF</button>
        </div>
        ${banner}
        <article class="ct-doc">
          <header class="ct-head">
            <div class="ct-kicker">RoomMe rental contract</div>
            <h1>Room rental agreement</h1>
            <p class="ct-ref">Contract ${escapeHtml(c.id.slice(3, 11).toUpperCase())} · Prepared ${when(c.createdAt)}</p>
          </header>

          ${sec('The parties', `
            <div class="ct-parties">
              <div><div class="ct-role">Landlord</div><strong>${escapeHtml(t.landlord.name)}</strong>
                <div>${escapeHtml(t.landlord.email)}</div>${t.landlord.phone ? `<div>${escapeHtml(Lease.phone(t.landlord.phone))}${t.landlord.phoneVerified ? ' <span class="ct-verified">(verified)</span>' : ''}</div>` : ''}</div>
              <div><div class="ct-role">Tenant</div><strong>${escapeHtml(t.tenant.name)}</strong>
                <div>${escapeHtml(t.tenant.email)}</div>${t.tenant.phone ? `<div>${escapeHtml(Lease.phone(t.tenant.phone))}${t.tenant.phoneVerified ? ' <span class="ct-verified">(verified)</span>' : ''}</div>` : ''}
                ${t.tenant.school ? `<div>Student, ${escapeHtml(t.tenant.school)}</div>` : ''}</div>
            </div>`)}

          ${sec('The room', `<p>${escapeHtml(t.property.title)} (${escapeHtml(t.property.type)}), ${escapeHtml(t.property.address)}. The Tenant rents one slot in this room for their own use.</p>`)}

          ${sec('How long', `
            <dl class="ct-facts">
              <div><dt>Lease</dt><dd>${Lease.label(t.leaseMonths)}</dd></div>
              <div><dt>Move-in</dt><dd>${Lease.fmt(t.startDate)}</dd></div>
              <div><dt>Last day</dt><dd>${Lease.fmt(t.endDate)}</dd></div>
            </dl>
            <p>If the Tenant stays past the last day without a new contract, the lease continues month to month on the same terms until either side gives ${t.noticeDays} days' written notice.</p>`)}

          ${sec('Rent', `
            <p>Rent is <strong>${peso(t.rent)} a month</strong>, due on the <strong>${ord(t.dueDay)}</strong> of each month starting the second month (the advance covers the first).
            The Tenant pays the Landlord directly${t.payoutInfo ? ` using: <em>${escapeHtml(t.payoutInfo.trim().replace(/[.\s]+$/, ''))}</em>` : ' using the payment details on RoomMe'}, and uploads each receipt on RoomMe so both sides have a record.
            The rent stays the same for the whole lease.</p>`)}

          ${sec('Move-in payment', `
            <dl class="movein ct-money">
              <div><dt>Advance (1 month)</dt><dd>${peso(t.advance)}</dd></div>
              <div><dt>Security deposit (2 months)</dt><dd>${peso(t.deposit)}</dd></div>
              <div class="total"><dt>Due on or before ${Lease.fmt(t.startDate)}</dt><dd>${peso(t.moveInTotal)}</dd></div>
            </dl>
            <p>The Landlord hands over the keys once the move-in payment is confirmed.</p>`)}

          ${sec('Security deposit', `<p>The Landlord keeps the deposit during the stay. It is not used as rent unless both sides agree in writing.
            Within 30 days after the Tenant moves out, the Landlord returns it, minus only unpaid rent or bills and the cost of fixing damage beyond normal wear and tear, with a written list of anything deducted.</p>`)}

          ${sec('Ending the lease early', `<p>Either side gives at least ${t.noticeDays} days' written notice, through RoomMe or in writing.
            If the Tenant leaves before the last day, they pay rent until the end of the notice period or until a new tenant moves in, whichever comes first.
            The Landlord may end the lease early only for a serious breach, such as rent unpaid for more than a month or repeated breaking of the house rules after a written warning, and with notice as required by law.</p>`)}

          ${sec('Living there', `
            <ul class="ct-list">
              ${t.rules.map(r => `<li>${escapeHtml(r)}</li>`).join('')}
              <li>The Tenant keeps the room clean and doesn't sublet it or let someone else move in without the Landlord's written consent.</li>
              <li>The Tenant reports repairs on RoomMe. The Landlord fixes problems not caused by the Tenant within a reasonable time.</li>
              <li>The Landlord enters the room only with 24 hours' notice, except in an emergency.</li>
            </ul>`)}

          ${t.extraTerms ? sec('Extra terms from the Landlord', `<p class="ct-extra">${escapeHtml(t.extraTerms)}</p>`) : ''}

          ${sec('Law', `<p>This contract follows the laws of the Philippines, including the Civil Code rules on leases and, where it applies, the Rent Control Act (Republic Act No. 9653).
            If any part can't be enforced, the rest still applies.</p>`)}

          <section class="ct-signs">
            <div class="ct-sign">
              <div class="ct-sig">${escapeHtml(c.landlordSignedName || '')}</div>
              <div class="ct-sig-line">Landlord · ${escapeHtml(t.landlord.name)}</div>
              <div class="ct-sig-when">${c.landlordSignedAt ? 'Signed ' + when(c.landlordSignedAt) : ''}</div>
            </div>
            <div class="ct-sign">
              <div class="ct-sig">${c.tenantSignedName ? escapeHtml(c.tenantSignedName) : ''}</div>
              <div class="ct-sig-line">Tenant · ${escapeHtml(t.tenant.name)}</div>
              <div class="ct-sig-when">${c.tenantSignedAt ? 'Signed ' + when(c.tenantSignedAt) : voided ? 'Not signed' : 'Not signed yet'}</div>
            </div>
          </section>
          <p class="ct-fine">Signed electronically on RoomMe by typing each person's full name. RoomMe provides this template to help both sides agree on terms; it isn't legal advice.</p>
        </article>

        ${waiting && isTenant ? `
        <form class="ct-signbox no-print" onsubmit="event.preventDefault(); ContractPage.sign('${appId}')">
          <h2>Sign your contract</h2>
          <label class="ct-agree"><input type="checkbox" id="ct-agree" required />
            <span>I've read this contract and agree to rent the room on these terms.</span></label>
          <div class="form-group">
            <label class="form-label" for="ct-name">Type your full name to sign</label>
            <input class="form-input sign-input" id="ct-name" required autocomplete="off" placeholder="${escapeHtml(t.tenant.name)}" />
          </div>
          <div class="ct-sign-actions">
            <button class="btn btn-primary" type="submit" id="ct-sign-btn">Sign contract</button>
            <button class="btn btn-ghost" type="button" onclick="ContractPage.decline('${appId}')">I don't want this room</button>
          </div>
          <p class="pf-help">${Lease.fee() ? `After you sign, pay RoomMe's one-time ₱${Lease.fee()} service fee to confirm your room. Then your` : 'After you sign, your'} move-in payment of ${peso(t.moveInTotal)} goes to the landlord, due by ${Lease.fmt(t.startDate)}.</p>
        </form>` : ''}
        ${waiting && isLandlord && c.status === 'sent' ? `
        <div class="ct-signbox no-print">
          <p>You signed and sent this contract. ${escapeHtml(t.tenant.name.split(' ')[0])} was notified and the slot is held for them.</p>
          <div class="ct-sign-actions"><button class="btn btn-ghost" onclick="ApplicationsPage.withdrawOffer('${appId}')">Take back offer</button></div>
        </div>` : ''}
      </div>`;
  },

  async sign(appId) {
    const btn = document.getElementById('ct-sign-btn');
    btn.disabled = true; btn.textContent = 'Signing…';
    try {
      const res = await API.post(`/applications/${appId}/contract/sign`, {
        agree: document.getElementById('ct-agree').checked,
        signature: document.getElementById('ct-name').value,
      });
      if (res.confirmed) Toast.success('Contract signed', 'Your room is confirmed. Your move-in payment is now on your Home page.');
      else Toast.success('Contract signed', `Last step: pay the ₱${res.fee} RoomMe service fee to confirm your room.`);
      Router.refresh();
    } catch (e) {
      Toast.error('Not signed', e.message);
      btn.disabled = false; btn.textContent = 'Sign contract';
    }
  },

  decline(appId) {
    Modal.confirm("Turn down this room?", "The contract is cancelled and the landlord is told. You can still apply for other rooms.", async () => {
      try {
        await API.post(`/applications/${appId}/contract/decline`, {});
        Toast.success('Room declined', 'The landlord was told.');
        Router.navigate('/applications');
      } catch (e) { Toast.error("That didn't work", e.message); }
    }, "Turn down room", true);
  },
};

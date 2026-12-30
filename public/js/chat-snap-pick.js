/**
 * The Snap button beside what you say in a chat (I1343, Austin 2026-12-30: "In chat, a button that picks one of
 * your Snaps"): your album as small pictures, and the one you choose goes into your line as its link, which every
 * chat draws as the Snap's card (js/snap-links.js). Nothing is sent until you send your line. A private Snap asks
 * first: a card shows only a public one, and this puts it on your player page, not on the site's Snaps page.
 *
 * Shared by the game's Social drawer (js/ui/social-drawer.js) and the website's /chat/ (community/chat-app.js).
 */

export const SNAP_PICK_TEXT = Object.freeze({
  button: 'Add a Snap',
  title: 'Your Snaps',
  close: 'Close',
  loading: 'Loading your Snaps\u2026',
  none: 'You have no Snaps yet. A Camera takes them.',
  failed: 'Your Snaps didn\'t load. Try again.',
  private: 'Private',
  ask: 'This Snap is private. Make it public to show it in chat? Anyone can then see it on your player page.',
  yes: 'Make it public',
  no: 'Never mind',
  noRoom: 'There is no room left in your line for a Snap.',
  label: (snap) => `Snap${snap.caption ? `: ${snap.caption}` : ''}${snap.where ? `, ${snap.where}` : ''}${snap.ready ? '' : ', private'}`,
});

/** The button's picture: a small photo. */
export const SNAP_PICK_ICON = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 6.5h3l1.4-2h5.2l1.4 2h3v9.5H3z"/><circle cx="10" cy="10.9" r="2.8"/></svg>';

/** PURE: the album as the window shows it: the site's own pictures, not one the team hid. */
export function snapsToPick(list) {
  return (Array.isArray(list) ? list : []).filter((s) => Number(s?.id) > 0 && !s.hidden && /^\/(?!\/)|^https?:/.test(String(s.small || s.url || ''))).map((s) => ({
    id: Number(s.id),
    small: String(s.small || s.url),
    caption: String(s.caption || '').trim(),
    where: String(s.place || '').trim(),
    page: s.public === true && typeof s.page === 'string' ? s.page : '',
    ready: s.public === true && typeof s.page === 'string' && s.page !== '',
  }));
}

/** PURE: a Snap's page as the link a line carries, on this site only; '' for anything else. */
export function snapLineLink(page, base) {
  if (!/^\/players\/[a-z0-9][a-z0-9.-]*\/snaps\/\d+\/$/.test(String(page || ''))) return '';
  try { return new URL(page, base).href; } catch { return ''; }
}

/** PURE: the line with the link after its words, or null when it does not fit. */
export function withSnap(text, link, max = 1000) {
  const words = String(text || '').trimEnd();
  const line = `${words}${words ? ' ' : ''}${link}`;
  return line.length > max ? null : line;
}

/**
 * Opens the window. album() resolves { snaps }, share(id) makes one public and resolves { snap }, pick(link) gets
 * the chosen Snap's link and says whether it fitted, after() runs when it did and the window is shut (the page
 * behind takes the focus only then). Returns the dialog.
 */
export function openSnapPick({ doc = document, host = doc.body, base = doc.baseURI, album, share, pick, after = () => {} }) {
  const T = SNAP_PICK_TEXT;
  const el = (tag, cls = '', text = '', attrs = {}) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const back = doc.activeElement;
  const box = el('dialog', 'bchat bsnap', '', { 'aria-labelledby': 'bsnap-title', 'data-snap-pick': '' });
  const head = el('header', 'bchat-head');
  const shut = el('button', 'bchat-shut', '\u00d7', { type: 'button', 'aria-label': T.close, title: T.close });
  head.append(el('h2', 'bchat-title', T.title, { id: 'bsnap-title', tabindex: '-1' }), shut);
  const body = el('div', 'bchat-form');
  const said = el('p', 'bchat-note', T.loading, { role: 'status', 'aria-live': 'polite' });
  const grid = el('ul', 'bsnap-grid');
  const asking = el('div', 'bsnap-ask');
  asking.hidden = true;
  body.append(said, asking, grid);
  box.append(head, body);
  let done = false;

  function put(page) {
    const link = snapLineLink(page, base);
    if (!link) return void (said.textContent = T.failed);
    if (pick(link) === false) return void (said.textContent = T.noRoom);
    done = true;
    box.close?.();
  }
  function ask(snap, from) {
    const yes = el('button', 'bchat-btn is-main', T.yes, { type: 'button' });
    const no = el('button', 'bchat-btn', T.no, { type: 'button' });
    const acts = el('div', 'bchat-acts');
    acts.append(no, yes);
    asking.replaceChildren(el('p', '', T.ask), acts);
    asking.hidden = false;
    said.textContent = '';
    no.addEventListener('click', () => { asking.hidden = true; from.focus(); });
    yes.addEventListener('click', async () => {
      yes.disabled = true;
      try {
        const page = (await share(snap.id))?.snap?.page;
        put(page);
      } catch (e) {
        said.textContent = e?.message || T.failed;
        yes.disabled = false;
      }
    });
    asking.scrollIntoView?.({ block: 'nearest' });
    no.focus();
  }

  shut.addEventListener('click', () => box.close());
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  // The game's keys never see what is typed or pressed here.
  box.addEventListener('keydown', (e) => e.stopPropagation());
  box.addEventListener('close', () => {
    box.remove();
    if (done) after();
    else back?.focus?.({ preventScroll: true });
  });
  host.append(box);
  if (box.showModal) box.showModal();
  else box.setAttribute('open', '');
  Promise.resolve().then(album).then((a) => {
    const list = snapsToPick(a?.snaps);
    said.textContent = list.length ? '' : T.none;
    grid.append(...list.map((snap) => {
      const li = el('li');
      const b = el('button', 'bsnap-one', '', { type: 'button', 'aria-label': T.label(snap), title: snap.caption || snap.where || T.button, 'data-snap-pick-id': String(snap.id) });
      b.append(el('img', '', '', { src: snap.small, alt: '', loading: 'lazy', decoding: 'async' }));
      if (!snap.ready) b.append(el('span', 'bsnap-tag', T.private));
      b.addEventListener('click', () => (snap.ready ? put(snap.page) : ask(snap, b)));
      li.append(b);
      return li;
    }));
  }).catch((e) => { said.textContent = e?.message || T.failed; });
  return box;
}

/** Puts the link into a chat box after its words, as if it was typed (its own listeners hear it); false when it does not fit. */
export function putInBox(field, link) {
  const line = withSnap(field.value, link, field.maxLength > 0 ? field.maxLength : 1000);
  if (line === null) return false;
  field.value = line;
  field.dispatchEvent(new (field.ownerDocument.defaultView.Event)('input', { bubbles: true }));
  return true;
}

/** Back to the chat box, after the link. */
export function backToBox(field) {
  field.focus({ preventScroll: true });
  field.setSelectionRange?.(field.value.length, field.value.length);
}

/**
 * I197: Send to… on one of your Snaps in the viewer (features/snaps-feature.js openViewer): the Snap goes to
 * a buddy, or to anyone found by their whole name, as an IM that holds the link to its page. The IM draws
 * such a link as the picture's card already (js/snap-links.js), and keeps it for a buddy who is offline.
 *
 * Ours: Glitch had the photo's page and a short link to paste (GlitchrSavedDialog.as 160-225), no Send.
 *
 * It is an ordinary IM (js/features/player-im-feature.js, the server's im.go): the server keeps every rule
 * for who may IM whom, blocks both ways, the word filter and how many. This only asks, then reads the
 * server's own answer about that one line: your line sent back ("im"), or why it did not go ("im_no").
 *
 * Only a public Snap has a page to send. A private one asks first: make it public (saying where it then
 * shows), or cancel. Nothing here makes a Snap public by itself.
 */

import { refusalText } from './player-im.js?v=e6c4a4ed';

export const SNAP_SEND_TEXT = Object.freeze({
  action: 'Send to…',
  title: 'Send this snap to',
  find: 'Find a player',
  findGo: 'Find',
  findHint: 'Your buddies are here. For anyone else, type their whole name and press Find.',
  noBuddies: 'No buddies yet. Type a player\'s whole name and press Find.',
  noMatch: 'No buddy with that name. Press Find to look for a player.',
  finding: 'Looking…',
  notFound: (name) => `No player named "${name}" was found.`,
  findFailed: 'Could not look up that player right now. Try again in a moment.',
  yourself: 'That is you.',
  offline: 'Offline: waits as an IM',
  player: 'Not on your buddy list',
  send: 'Send',
  sending: 'Sending…',
  sent: 'Sent',
  sendTo: (name) => `Send to ${name}`,
  sentTo: (name) => `Sent to ${name}.`,
  notSent: 'You are offline, so that did not go.',
  noAnswer: 'No answer yet. Look in your IMs before you send it again.',
  someone: 'That player',
  privateTitle: 'This snap is private',
  privateBody: 'Only a public snap can be sent. Make public shows it on your profile, on the website\'s Snaps page for signed-in players, and on other players\' Cameras.',
  makePublic: 'Make public',
  publicFailed: 'That didn\'t work. Try again in a moment.',
  cancel: 'Cancel',
  close: 'Close',
});

/** How long an answer about a sent line is waited for. */
export const SEND_WAIT_MS = 8000;

/** Rows drawn at most (the rest by typing). */
export const SEND_ROWS_MAX = 60;

/**
 * PURE: the buddies the panel lists, from the Buddies tab's own rows (buddies-feature drawerView: online
 * first or A to Z, as you chose there), those whose name holds what was typed.
 */
export function sendRows(rows, typed = '') {
  const q = String(typed || '').trim().toLowerCase();
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => Number(r?.id) > 0 && String(r?.name || '').toLowerCase().includes(q))
    .slice(0, SEND_ROWS_MAX)
    .map((r) => ({ id: Number(r.id), name: String(r.name), face: String(r.face || ''), where: r.online ? String(r.where || '') : SNAP_SEND_TEXT.offline, buddy: true }));
}

/**
 * Sends the link as an IM and waits for the server's word on it: { ok: true } or { ok: false, message }.
 * It looks at two messages only: your own line in that conversation with exactly this text, and a refusal
 * for that player.
 */
export function sendSnapLink(client, { to, name = '', link, buddy = false, waitMs = SEND_WAIT_MS, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const id = Math.floor(Number(to));
  return new Promise((resolve) => {
    if (!client || !(id > 0) || !link || client.state !== 'online') {
      resolve({ ok: false, message: SNAP_SEND_TEXT.notSent });
      return;
    }
    const offs = [];
    let timer = null;
    const done = (out) => {
      clearTimer(timer);
      for (const off of offs) off?.();
      resolve(out);
    };
    offs.push(client.on('msg:im', (msg) => {
      if (Number(msg?.with?.id) === id && Number(msg?.line?.from) === Number(client.me?.id) && msg.line.text === link) done({ ok: true });
    }));
    offs.push(client.on('msg:im_no', (msg) => {
      if (Number(msg?.with) === id) done({ ok: false, message: refusalText(msg.reason, name || SNAP_SEND_TEXT.someone, String(msg.message || ''), { buddy }) });
    }));
    timer = setTimer(() => done({ ok: false, message: SNAP_SEND_TEXT.noAnswer }), waitMs);
    if (!client.send('im_send', { to: id, text: link })) done({ ok: false, message: SNAP_SEND_TEXT.notSent });
  });
}

export const SNAP_SEND_STYLE = `
.snap-viewer-bar { position: relative; }
.snap-viewer-btn[aria-expanded="true"] { background: var(--accent); border-color: var(--accent); color: var(--accent-text); }
.snap-send { position: absolute; left: 50%; bottom: calc(100% + var(--sp-3)); transform: translateX(-50%); z-index: var(--z-raised); box-sizing: border-box; width: min(360px, calc(100vw - 24px)); max-height: min(400px, 56vh); max-height: min(400px, 56dvh); display: flex; flex-direction: column; gap: var(--sp-3); padding: var(--sp-5); border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); color: var(--text); text-align: left; box-shadow: 0 10px 34px color-mix(in srgb, var(--c-black) 55%, transparent); font: var(--fs-md)/var(--lh-normal) var(--font-system); }
.snap-send-head { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); }
.snap-send h3 { margin: 0; font: 700 var(--fs-lg)/var(--lh-snug) var(--font-ui); color: var(--text); }
.snap-send p { margin: 0; }
.snap-send-x { display: inline-grid; place-items: center; width: 32px; height: 32px; margin: -6px -6px -6px 0; border: 0; border-radius: 999px; background: transparent; color: var(--text-subtle); font: 400 var(--fs-2xl)/1 var(--font-system); cursor: pointer; }
.snap-send-find { display: flex; gap: var(--sp-3); margin: 0; }
.snap-send-find input { flex: 1; min-width: 0; min-height: 36px; box-sizing: border-box; padding: 0 var(--sp-4); border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface-bright); color: var(--text); font: 400 var(--fs-lg)/var(--lh-snug) var(--font-system); }
.snap-send-btn { flex: none; min-height: 36px; padding: 0 var(--sp-5); border: 1px solid var(--accent); border-radius: 999px; background: var(--accent); color: var(--accent-text); font: 700 var(--fs-sm)/var(--lh-tight) var(--font-ui); cursor: pointer; }
.snap-send-btn.is-quiet { border-color: var(--border); background: transparent; color: var(--text); }
.snap-send-btn:hover:not(:disabled, [aria-disabled="true"]) { filter: brightness(1.06); }
.snap-send-btn:disabled, .snap-send-btn[aria-disabled="true"] { cursor: default; opacity: 0.6; }
.snap-send-btn.is-sent[aria-disabled="true"] { border-color: transparent; background: transparent; color: var(--status-good); opacity: 1; }
.snap-send-list { list-style: none; margin: 0; padding: 0; overflow-y: auto; overscroll-behavior: contain; min-height: 0; }
.snap-send-row { display: flex; align-items: center; gap: var(--sp-4); padding: var(--sp-2) 0; }
.snap-send-face { position: relative; flex: none; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; overflow: hidden; background: var(--accent-soft); color: var(--accent); font: 700 var(--fs-md)/1 var(--font-ui); }
.snap-send-face img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 20%; background: var(--accent-soft); }
.snap-send-who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.snap-send-who b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.snap-send-who small, .snap-send-hint { color: var(--text-subtle); font-size: var(--fs-sm); overflow-wrap: anywhere; }
.snap-send-said { min-height: 1.3em; font-size: var(--fs-sm); color: var(--text); }
.snap-send-said:empty { min-height: 0; }
.snap-send-ask { display: flex; justify-content: flex-end; gap: var(--sp-3); }
.snap-send :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
`;

/**
 * The panel over the viewer's buttons.
 *
 * @param {object} o
 * @param {(tag: string, attrs?: object, text?: string) => any} o.el the feature's element maker
 * @param {() => any} o.snap the Snap the viewer shows
 * @param {(snap: any) => string} o.linkOf its page's full address ('' while private)
 * @param {() => any[] | null} o.buddies the Buddies tab's rows
 * @param {() => any} o.client the realtime client
 * @param {(name: string) => Promise<any>} o.findPlayer the site's exact lookup by name
 * @param {(id: number) => boolean} [o.blocked]
 * @param {() => Promise<void>} o.makePublic makes the shown Snap public (it throws what the site said)
 * @param {() => void} o.onClose
 */
export function createSendPanel({ el, snap, linkOf, buddies, client, findPlayer, blocked = () => false, makePublic, onClose, send = sendSnapLink }) {
  const T = SNAP_SEND_TEXT;
  const panel = el('div', { class: 'snap-send', role: 'group', 'aria-label': T.title, tabindex: '-1', 'data-snap-send': '' });
  const said = el('p', { class: 'snap-send-said', role: 'status', 'aria-live': 'polite', 'data-snap-send-said': '' });
  const sent = new Set();
  const extra = [];
  let shut = false;

  const head = (words) => {
    const h = el('div', { class: 'snap-send-head' });
    const x = el('button', { type: 'button', class: 'snap-send-x', 'aria-label': T.close, 'data-snap-send-close': '' }, '×');
    x.addEventListener('click', () => onClose());
    h.append(el('h3', {}, words), x);
    return h;
  };

  /** A private Snap: make it public first, or cancel. */
  function ask() {
    const row = el('div', { class: 'snap-send-ask' });
    const no = el('button', { type: 'button', class: 'snap-send-btn is-quiet', 'data-snap-send-cancel': '' }, T.cancel);
    const yes = el('button', { type: 'button', class: 'snap-send-btn', 'data-snap-send-public': '' }, T.makePublic);
    no.addEventListener('click', () => onClose());
    yes.addEventListener('click', async () => {
      yes.disabled = true;
      no.disabled = true;
      said.textContent = '';
      try {
        await makePublic();
        if (!shut) pick();
      } catch (err) {
        yes.disabled = false;
        no.disabled = false;
        said.textContent = err?.message || T.publicFailed;
        yes.focus?.();
      }
    });
    row.append(no, yes);
    panel.replaceChildren(head(T.privateTitle), el('p', {}, T.privateBody), said, row);
    no.focus?.();
  }

  /** Who to send it to. */
  function pick() {
    said.textContent = '';
    const form = el('form', { class: 'snap-send-find' });
    const input = el('input', { type: 'text', placeholder: T.find, 'aria-label': T.find, maxlength: '40', autocomplete: 'off', 'data-snap-send-find': '' });
    const go = el('button', { type: 'submit', class: 'snap-send-btn is-quiet', 'data-snap-send-go': '' }, T.findGo);
    form.append(input, go);
    const hint = el('p', { class: 'snap-send-hint' });
    const list = el('ul', { class: 'snap-send-list' });

    const row = (p) => {
      const li = el('li', { class: 'snap-send-row', 'data-snap-send-to': String(p.id) });
      const face = el('span', { class: 'snap-send-face', 'aria-hidden': 'true' }, [...p.name][0]?.toUpperCase() || '?');
      if (p.face) {
        const img = el('img', { src: p.face, alt: '', loading: 'lazy', decoding: 'async' });
        img.addEventListener('error', () => img.remove());
        face.append(img);
      }
      const who = el('span', { class: 'snap-send-who' });
      const where = el('small', {}, p.where);
      who.append(el('b', {}, p.name), where);
      const b = el('button', { type: 'button', class: 'snap-send-btn', 'data-snap-send-button': String(p.id), 'aria-label': T.sendTo(p.name) }, T.send);
      // aria-disabled, not disabled: the keyboard stays on the button it pressed.
      const rest = (on) => b.setAttribute('aria-disabled', String(on));
      let going = false;
      const markSent = () => {
        rest(true);
        b.classList.add('is-sent');
        b.textContent = T.sent;
        b.setAttribute('aria-label', T.sentTo(p.name));
      };
      if (sent.has(p.id)) markSent();
      b.addEventListener('click', async () => {
        const link = linkOf(snap());
        if (!link || going || sent.has(p.id)) return;
        going = true;
        rest(true);
        b.textContent = T.sending;
        said.textContent = '';
        const out = await send(client(), { to: p.id, name: p.name, link, buddy: p.buddy });
        going = false;
        if (shut) return;
        if (out.ok) {
          sent.add(p.id);
          markSent();
          said.textContent = T.sentTo(p.name);
          return;
        }
        rest(false);
        b.textContent = T.send;
        said.textContent = out.message;
      });
      li.append(face, who, b);
      return li;
    };

    const draw = () => {
      const all = buddies() || [];
      const typed = input.value || '';
      const mine = sendRows(all, typed);
      const found = extra.filter((p) => !mine.some((m) => m.id === p.id) && p.name.toLowerCase().includes(typed.trim().toLowerCase()));
      list.replaceChildren(...[...found, ...mine].map(row));
      hint.textContent = !all.length && !found.length ? T.noBuddies : !mine.length && !found.length ? T.noMatch : T.findHint;
    };
    input.addEventListener('input', () => { said.textContent = ''; draw(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault?.();
      const name = String(input.value || '').replace(/\s+/g, ' ').trim();
      if (!name || go.disabled) return;
      go.disabled = true;
      said.textContent = T.finding;
      let line = '';
      try {
        const p = (await findPlayer(name))?.player;
        const id = Number(p?.id) || 0;
        if (!id) line = T.notFound(name);
        else if (id === Number(client()?.me?.id)) line = T.yourself;
        else if (blocked(id)) line = refusalText('on your ignore list', p.name);
        else if (!extra.some((x) => x.id === id)) extra.unshift({ id, name: String(p.name), face: `/players/${id}/tile`, where: T.player, buddy: false });
      } catch {
        line = T.findFailed;
      }
      go.disabled = false;
      if (shut) return;
      said.textContent = line;
      draw();
    });
    draw();
    panel.replaceChildren(head(T.title), form, hint, list, said);
    // A finger opens the panel to pick from the list: the phone's keyboard waits until the field is touched.
    (globalThis.matchMedia?.('(pointer: coarse)')?.matches ? panel : input).focus?.({ preventScroll: true });
  }

  return {
    el: panel,
    start() { if (linkOf(snap())) pick(); else ask(); },
    stop() { shut = true; panel.remove(); },
  };
}

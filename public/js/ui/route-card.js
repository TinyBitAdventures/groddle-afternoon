/**
 * The card of a route somebody shared (I1371): its streets by the game's own names, then Start route or Save for later.
 * Nothing changes until one of them is pressed. features/map-routes-feature.js opens it from a link in chat
 * (js/chat-game-links.js) or an address with a route in it. It sits beside the link, over the window that holds it,
 * as the "This link goes to" question does (js/chat-links.js openLinkConfirm, whose box it wears).
 *
 * Everything another player wrote (the route's name, their own) is drawn as text, never as HTML.
 */
export const ROUTE_CARD_TEXT = Object.freeze({
  start: 'Start route',
  save: 'Save for later',
  close: 'Close',
  replaces: 'It takes the place of the route you have now.',
  between: (a, b) => (a === b ? a : `${a} to ${b}`),
  /** "A route from Nettie Thimble. 6 stops in Groddle Meadow." */
  about: (by, n, hubs) => `${by === 'You' ? 'Your route' : by ? `A route from ${by}` : 'A shared route'}. ${n} ${n === 1 ? 'stop' : 'stops'}${hubs.length === 1 ? ` in ${hubs[0]}` : hubs.length > 1 ? ` in ${hubs.length} regions` : ''}.`,
});

export const ROUTE_CARD_STYLE = `
.chat-link-confirm.route-card{width:300px;padding:var(--sp-5) var(--sp-6) var(--sp-6);line-height:var(--lh-snug)}
.route-card-head{display:flex;align-items:flex-start;gap:var(--sp-3)}
.route-card-title{flex:1;min-width:0;margin:0;font-size:var(--fs-lg);font-weight:var(--fw-heavy);overflow-wrap:anywhere}
.route-card-x{flex:none;display:grid;place-items:center;width:28px;height:28px;margin:-4px -8px 0 0;padding:0;border:0;border-radius:var(--radius-pill);background:none;color:var(--text-muted);font-size:var(--fs-2xl);line-height:1;cursor:pointer}
.route-card-x:hover{color:var(--text)}
.route-card-x:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
.route-card p{margin:var(--sp-2) 0 0;color:var(--text-muted);overflow-wrap:anywhere}
.route-card ol{margin:var(--sp-4) 0;padding:0 0 0 1.6em;list-style:decimal}
.route-card li{padding:2px 0;overflow-wrap:anywhere}
.route-card li::marker{color:var(--text-muted)}
.route-card li span{color:var(--text-muted)}
.route-card .chat-link-confirm-row{margin-top:var(--sp-5);justify-content:flex-start}
:root.touch-phone .route-card .chat-link-confirm-row button{min-height:44px}
:root.touch-phone .route-card-x{width:44px;height:44px;margin:-10px -14px 0 0}
`;

let open = null;

export function closeRouteCard({ focus = false } = {}) {
  const c = open;
  open = null;
  if (!c) return;
  c.off();
  c.node.remove();
  if (focus) c.back?.focus?.({ preventScroll: true });
}
export const routeCardOpen = () => Boolean(open);

/** Beside the link, inside the window; with no link, in the middle. */
function place(node, link, win) {
  const [vw, vh, w, h] = [win.innerWidth || 0, win.innerHeight || 0, node.offsetWidth || 300, node.offsetHeight || 240];
  const r = link?.getBoundingClientRect?.();
  const fit = (v, size, room) => Math.round(Math.max(8, Math.min(v, room - size - 8)));
  const below = r ? r.bottom + 6 : (vh - h) / 2;
  node.style.left = `${fit(r ? r.left : (vw - w) / 2, w, vw)}px`;
  node.style.top = `${fit(r && below + h > vh - 8 ? r.top - h - 6 : below, h, vh)}px`;
}

/**
 * `stops`: [{ label, hubName }]; `name`: '' for one without words of its own; `replaces`: you have a route now.
 * `onStart` and `onSave` answer true when it worked, which closes the card.
 */
export function openRouteCard({ name = '', by = '', stops, replaces = false, onStart, onSave, link = null, keys = false }, { doc = globalThis.document, win = globalThis } = {}) {
  closeRouteCard();
  if (!stops?.length) return null;
  if (!doc.getElementById('route-card-style')) {
    const style = doc.createElement('style');
    style.id = 'route-card-style';
    style.textContent = ROUTE_CARD_STYLE;
    doc.head.append(style);
  }
  const el = (tag, cls, text = '') => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const button = (cls, text, run) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  };
  const hubs = [...new Set(stops.map((s) => s.hubName).filter(Boolean))];
  const node = el('div', 'chat-link-confirm route-card');
  node.dataset.routeCard = '';
  node.setAttribute('role', 'dialog');
  node.setAttribute('aria-modal', 'false');
  const title = el('h2', 'route-card-title', name || ROUTE_CARD_TEXT.between(stops[0].label, stops.at(-1).label));
  title.id = 'route-card-title';
  node.setAttribute('aria-labelledby', title.id);
  const x = button('route-card-x', '\u00d7', () => closeRouteCard({ focus: keys }));
  x.setAttribute('aria-label', ROUTE_CARD_TEXT.close);
  const head = el('div', 'route-card-head');
  head.append(title, x);
  const list = el('ol');
  for (const s of stops) {
    const li = el('li', '', s.label);
    if (hubs.length > 1 && s.hubName) li.append(' ', el('span', '', s.hubName));
    list.append(li);
  }
  const act = (run) => () => { if (run() !== false) closeRouteCard({ focus: keys }); };
  const start = button('chat-link-confirm-open', ROUTE_CARD_TEXT.start, act(onStart));
  start.dataset.routeCardStart = '';
  const save = button('', ROUTE_CARD_TEXT.save, act(onSave));
  save.dataset.routeCardSave = '';
  const row = el('div', 'chat-link-confirm-row');
  row.append(start, save);
  node.append(head, el('p', '', ROUTE_CARD_TEXT.about(by, stops.length, hubs)), list, ...(replaces ? [el('p', '', ROUTE_CARD_TEXT.replaces)] : []), row);
  (doc.getElementById('game-root') || doc.body).append(node);
  place(node, link, win);
  // Keys in the card stay in it (they never walk the avatar); Escape closes it from anywhere, as a press elsewhere does.
  node.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  const onKey = (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    closeRouteCard({ focus: keys });
  };
  const onDown = (e) => { if (!node.contains(e.target) && e.target !== link) closeRouteCard(); };
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('pointerdown', onDown, true);
  open = {
    node,
    back: link,
    off: () => {
      doc.removeEventListener('keydown', onKey, true);
      doc.removeEventListener('pointerdown', onDown, true);
    },
  };
  if (keys) start.focus({ preventScroll: true });
  return node;
}

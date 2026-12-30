/**
 * Made for you's window (I838, Austin 2026-12-25; ours, a Testers' Lab opt-in): the last Outfit tab of the look
 * builder. One slot a tester: they describe one piece of clothing, versions come back, they look at each on their
 * own Glitch, ask for changes, and keep the one they like, which only they can wear. The rules and the drawings are
 * the site's (groddle-afternoon-site src/MadeForYou.php); js/made-for-you.js draws a piece on a Glitch.
 *
 * Sets an administrator gives a player (Austin 2026-12-25) show beside the slot, for anybody who has one, tester or
 * not: every version may be worn, and changed at will.
 *
 *  - query('madeForYouFlag', on, engine): the Lab's switch. query('madeForYouOn', engine): whether the tab shows.
 * The Testers' Lab's coats (js/lab-coats.js, Austin 2026-12-26) are one more set here, for any tester who has looked at
 * them on their pegs: query('labCoatsOpen', engine), before the Lab opens this tab.
 *
 *  - query('madeForYouPane', box, engine): the tab's contents. query('madeForYouShown', engine): the version on the
 *    builder's Glitch.
 *
 * The site is asked when the game starts, when the tab opens and every LOOK_MS after; a new version says so once.
 * #2074 / #2056 (Austin's pick A, 2026-12-29): a piece the player owns also shows in its own Wardrobe tab (a pair of
 * glasses under Glasses, a shirt under Top), to put on and take off there: query('madeForYouTiles', box, types, engine).
 * Saved outfits (features/clothing-sets-feature.js) keep the piece worn with them and ask for it back with
 * query('madeForYouWear', id, engine); a piece the player no longer owns stays off.
 *
 * QA: canvas data madeForYou (off / none / waiting / ready / kept / declined).
 */
import { MADE_TEXT_MAX, MADE_TEXT_MIN, askMade, bindMade, madeChoice, madeFor, madeId, madeLook, normalizeMade, ownMade, setMadeChoice } from '../made-for-you.js?v=252637e0';
import { LAB_COATS, labCoat } from '../lab-coats.js?v=96930e6d';
import { createMinnAccount } from '../minn-account.js?v=a64983d0';
import { testerLabAllowed } from '../tester-lab.js?v=80a7d6ca';

export const MADE_FOR_YOU_FEATURE_ID = 'made-for-you';
const LOOK_MS = 10 * 60_000;

export const MADE_TEXT = Object.freeze({
  enabledToast: 'Made for you is on. It is a tab in your Look.',
  disabledToast: 'Made for you is off.',
  open: 'Open Made for you',
  title: 'One piece, made only for you',
  lead: 'Describe one thing to wear: a hat, a coat, a dress, a pair of shoes. It gets drawn for you, and nobody else can wear it.',
  slot: 'Your slot',
  empty: 'Empty',
  ask: 'What would you like?',
  example: 'A sea green raincoat with a deep hood, big wooden buttons and a snail on each pocket.',
  hint: 'Say what it is, its colors and any small details. Costumes from films, games or brands can\'t be made.',
  send: 'Send request',
  sending: 'Sending',
  waiting: 'Being made',
  waitingFirst: 'Your request is in. The first version shows up here, and the game tells you when it does.',
  waitingNext: 'Your change is in. The next version shows up here.',
  forgot: 'Forgot something?',
  forgotSend: 'Add it',
  ready: 'Ready to look at',
  readyLead: 'It\'s on your Glitch in the mirror. Try the faces under it to see it move.',
  change: 'What should change?',
  changeExample: 'Longer sleeves, and the buttons in dark red.',
  changeSend: 'Send change',
  left: (n) => (n === 1 ? '1 note left' : `${n} notes left`),
  noneLeft: 'That was the last note for this one. Keep the version you like best.',
  keep: (n) => `Keep version ${n}`,
  keepAsk: 'Keep this one for good? It fills your slot, and it can\'t be changed after.',
  keepYes: 'Yes, keep it',
  keepNo: 'Not yet',
  kept: 'Yours',
  keptLead: 'Made for you, and nobody else has one.',
  wear: 'Wear it',
  off: 'Take it off',
  worn: 'You\'re wearing it. Everybody on your street sees it.',
  cancel: 'Take the request back',
  declined: 'This one can\'t be made. Your slot is empty again, so you can ask for something else.',
  you: 'You',
  lab: 'The Lab',
  version: (n) => `Version ${n}`,
  other: (name) => `Your slot holds a piece for ${name}. Play as ${name} to see it and wear it.`,
  offline: 'This works in the online game.',
  loading: 'Looking in your slot',
  retry: 'Try again',
  gift: 'A set made for you',
  giftLead: 'Every version is yours to wear. Try each one on, and change whenever you like.',
  giftChange: 'Want something changed?',
  giftWaiting: 'Your note is in. Anything new shows up here.',
  giftWorn: 'You\'re wearing this one. Everybody on your street sees it.',
  coats: 'Lab coats',
  coatsFrom: 'From the Testers\' Lab',
  coatsLead: 'These hang by the door for any tester. Try each one on, and change whenever you like.',
  toastGift: (title) => `${title}: a set of clothes was made for you. Open your Look, then Made for you.`,
  toastReady: 'Your piece is ready to look at. Open your Look, then Made for you.',
  tiles: 'Made for you',
  tileWear: (name) => `Wear ${name}`,
  tileOff: (name) => `Take off ${name}`,
  tileWorn: 'Wearing',
});
const T = MADE_TEXT;

const STYLE = `
.mfy { display: grid; gap: var(--space-3); text-align: left; color: var(--text); font: 500 var(--fs-md)/1.4 var(--font-ui); }
.mfy *, .mfy *::before { box-sizing: border-box; }
.mfy :is(h3, p, ol) { margin: 0; }
.mfy h3 { font: var(--fw-heavy) var(--fs-lg)/1.25 var(--font-ui); }
.mfy-muted { color: var(--text-muted); }
.mfy-slot { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; padding: 10px 14px; border: 2px dashed var(--border-strong); border-radius: var(--radius-xl); }
.mfy-slot[data-state="ready"], .mfy-slot[data-state="kept"] { border-style: solid; border-color: var(--accent); }
.mfy-slot small { width: 100%; color: var(--text-muted); font-size: var(--fs-sm); font-weight: 700; }
.mfy-slot b { font-size: var(--fs-lg); font-weight: var(--fw-heavy); overflow-wrap: anywhere; }
.mfy-tag { margin-left: auto; padding: 2px 10px; border-radius: var(--radius-pill); background: var(--accent-soft); font-size: var(--fs-sm); font-weight: 700; }
.mfy label { display: block; margin-bottom: 4px; font-weight: 800; }
.mfy textarea { display: block; width: 100%; min-height: 92px; padding: 10px 12px; resize: vertical; border: 1px solid var(--border-strong); border-radius: var(--radius-lg); background: var(--surface-raised); color: inherit; font: inherit; font-size: var(--fs-lg); }
.mfy textarea.is-short { min-height: 62px; }
.mfy textarea::placeholder { color: var(--text-muted); opacity: 1; }
.mfy :is(textarea, button):focus-visible { outline: 3px solid var(--focus); outline-offset: 1px; }
.mfy-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 8px; }
.mfy-foot.is-row { justify-content: space-between; margin-top: 0; }
.mfy-count { margin-right: auto; color: var(--text-muted); font-size: var(--fs-sm); font-variant-numeric: tabular-nums; }
.mfy button { min-height: 40px; padding: 0 16px; border: 1px solid var(--border-strong); border-radius: var(--radius-pill); background: var(--surface-raised); color: var(--text); font: 800 var(--fs-md)/1.2 var(--font-ui); cursor: pointer; }
.mfy button:hover:not(:disabled) { background: var(--surface-hover); }
.mfy button.is-main { border-color: transparent; background: var(--accent); color: var(--accent-text); }
.mfy button.is-main:hover:not(:disabled) { background: var(--accent-hover); }
.mfy button:disabled { opacity: .55; cursor: default; }
.mfy button.is-plain { padding: 0 4px; border: 0; background: none; color: var(--text-muted); text-decoration: underline; }
.mfy-versions { display: flex; flex-wrap: wrap; gap: 6px; }
.mfy-versions button[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent); }
.mfy-log { display: grid; gap: 8px; padding: 0; list-style: none; }
.mfy-log li { max-width: 88%; padding: 8px 12px; border-radius: var(--radius-lg); background: var(--surface-sunken); overflow-wrap: anywhere; white-space: pre-line; }
.mfy-log li.is-you { justify-self: end; background: var(--accent-soft); }
.mfy-log small { display: block; color: var(--text-muted); font-size: var(--fs-sm); font-weight: 700; }
.mfy-ask { padding: 10px 14px; border-radius: var(--radius-lg); background: var(--surface-parchment); }
.mfy-err { color: var(--text-danger); font-weight: 700; }
#avatar-panel[data-tab="made"] :is(.avatar-actions, .avatar-presets) { display: none; }
.mfy-tiles { margin-top: var(--sp-4); }
.mfy-tiles[hidden] { display: none; }
.mfy-tile-row { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: var(--sp-3); margin-top: var(--sp-2); }
.mfy-tile { position: relative; display: grid; justify-items: center; gap: 2px; min-width: 0; padding: var(--sp-2) var(--sp-2) var(--sp-3); border: 2px solid var(--border-strong); border-radius: var(--radius-lg); background: radial-gradient(ellipse at 50% 72%, var(--surface-moss) 0%, var(--c-lime-85c) 72%, var(--c-lime-76b) 100%); color: var(--text); font: 800 var(--fs-xs)/1.25 var(--font-ui); cursor: pointer; }
.mfy-tile:hover { border-color: var(--status-good); }
.mfy-tile[aria-pressed="true"] { border-color: var(--status-good); box-shadow: 0 0 0 2px color-mix(in srgb, var(--status-good) 28%, transparent); }
.mfy-tile:focus-visible { outline: 3px solid var(--focus); outline-offset: 1px; }
.mfy-tile img { display: block; width: 72px; height: 104px; object-fit: contain; }
.mfy-tile-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mfy-tile-badge { position: absolute; top: 4px; right: 4px; padding: 1px 6px; border-radius: var(--radius-pill); background: var(--status-good); color: var(--text-inverse); font-size: var(--fs-2xs); line-height: 1.4; }
#avatar-panel[data-tab="made"] .avatar-swatches { text-shadow: none; pointer-events: auto; }
`;

let engineRef = null;
let account = null;
let mine = null; // the site's last answer
let nextLook = 0;
let looking = false;
let error = '';
let busy = false;
let shown = 0;
/** The Lab's coats, as an item of the window. */
const COATS = -1;
/** The item open in the window: 0 the slot, COATS, else a gift's id. */
let open = 0;
let asking = false;
let draft = '';
let paneBox = null;

const online = (engine) => engine?.mode === 'multiplayer';
const slotOn = (engine) => madeChoice().on && testerLabAllowed(engine);
/** A tester who has been to the coats, or has one on. */
const coatsOn = (engine) => (madeChoice().coats === true || Boolean(labCoat(madeChoice().worn))) && testerLabAllowed(engine);
/** The tab shows for a tester who turned it on or went to the Lab's coats, and for anybody who was given a set. */
const on = (engine) => slotOn(engine) || coatsOn(engine) || (online(engine) && (globalThis.GRODDLE_MP_BOOT?.madeForYou === true || giftsOf(mine).length > 0));
const playerId = () => madeId(Number(globalThis.GRODDLE_MP_BOOT?.player?.id));
const site = () => { account ??= createMinnAccount({ baseUri: document.baseURI, nonce: globalThis.GRODDLE_MP_BOOT?.nonce || '' }); return account; };

/** PURE: a request's versions, oldest first. */
export const versionsOf = (request) => (request?.lines || []).filter((l) => l.kind === 'piece');

/** PURE: the sets this character was given, newest first. */
export const giftsOf = (answer) => (Array.isArray(answer?.gifts) ? answer.gifts : []);

/** PURE: every version this character may wear on the street: the kept one, and any of a set's. */
export function wearable(answer) {
  const r = answer?.request;
  return [...(r?.here && r.state === 'kept' ? [r.kept] : []), ...giftsOf(answer).flatMap((g) => versionsOf(g).map((l) => l.id))];
}

/**
 * #2056 / #2074: whether this character may put on piece `id` now: a Lab coat for any tester; their own kept piece
 * or a set's version (as wearable() says, once the site has answered; the realtime server and the site's
 * MadeForYou::worn check it again). Anything else stays off. PURE: `shows` the tab is on for them, `answer` the site's.
 */
export function mayWear(id, { shows = false, tester = false, online: live = false, answer = null } = {}) {
  const n = madeId(id);
  if (!n || !shows) return false;
  if (labCoat(n)) return tester;
  return live && (!answer || wearable(answer).includes(n));
}
const owns = (id, engine) => mayWear(id, { shows: on(engine), tester: testerLabAllowed(engine), online: online(engine), answer: mine });

/** The pieces this character owns, to show in the Wardrobe's tabs. */
function ownedPieces(engine) {
  if (!on(engine)) return [];
  return [...new Set([...(coatsOn(engine) ? LAB_COATS.map((c) => c.id) : []), ...(online(engine) ? wearable(mine) : [])])];
}

/** PURE: the clothing slots piece `id` fills once it has come (a shirt, a pair of glasses), else none. */
export const madeTypes = (id, look = madeLook) => (id ? Object.keys(look({ outfit: {} }, id).outfit || {}) : []);

/** PURE: the slot's state for the window: '' while the site has not answered, 'none' with nothing asked for. */
export function slotState(answer) {
  if (!answer) return '';
  return answer.request ? String(answer.request.state) : 'none';
}

function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (typeof v === 'function') node.addEventListener(k, v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  node.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return node;
}

const day = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };

/** The set open in the window, or null while it is the slot. */
const giftOpen = () => giftsOf(mine).find((g) => g.id === open) || null;

/** Opens the slot (0) or a set, on its newest version (the slot's kept one, a set's worn one). */
function openItem(id) {
  open = id;
  asking = false;
  if (id === COATS) { shown = labCoat(madeChoice().worn)?.id || LAB_COATS[0].id; return; }
  const g = giftOpen();
  const r = g || (mine?.request?.here ? mine.request : null);
  const ids = versionsOf(r).map((l) => l.id);
  const { worn } = madeChoice();
  shown = !g && r?.state === 'kept' ? r.kept : g && ids.includes(worn) ? worn : ids.at(-1) || 0;
}

/** What the site says now is what the window shows; a version not seen before goes on the mirror. */
function take(answer, engine, { quiet = false } = {}) {
  mine = answer && typeof answer === 'object' ? answer : null;
  error = '';
  nextLook = Date.now() + LOOK_MS;
  const r = mine?.request?.here ? mine.request : null;
  const { seen, worn } = madeChoice();
  const items = [...(r ? [r] : []), ...giftsOf(mine)].map((it) => ({ it, newest: versionsOf(it).at(-1)?.id || 0 }));
  const newest = items.reduce((a, b) => (b.newest > (a?.newest || 0) ? b : a), null);
  // Somebody at the coats is not moved off them: the new version says so when they next look.
  const atCoats = open === COATS && paneBox?.isConnected && paneBox.dataset.tab === 'made' && paneBox.getClientRects().length > 0;
  if (!atCoats && newest && newest.newest > seen) {
    openItem(newest.it.gift ? newest.it.id : 0);
    shown = newest.newest;
    if (!quiet && newest.it.state !== 'kept') engine.toast?.(newest.it.gift ? T.toastGift(newest.it.title) : T.toastReady, 7000);
    setMadeChoice({ seen: newest.newest });
    engine.save?.();
  } else if (open === COATS) { if (!coatsOn(engine)) openItem(0); } else if (open && !giftOpen()) openItem(0);
  else if (!items.some(({ it }) => versionsOf(it).some((l) => l.id === shown)) || (!open && r?.state === 'kept')) openItem(open);
  // Somebody with a set and no slot of their own starts on the set.
  if (!open && !slotOn(engine)) openItem(giftsOf(mine)[0]?.id || (coatsOn(engine) ? COATS : 0));
  if (worn && !labCoat(worn) && !wearable(mine).includes(worn)) wear(0, engine);
  engine.setData?.('madeForYou', slotState(mine));
  if (shown) askMade(shown).then(() => redraw(engine));
}

async function look(engine, opts) {
  if (looking || !online(engine)) return;
  looking = true;
  try { take(await site().clothingMine(), engine, opts); } catch (err) {
    error = err?.message || '';
    nextLook = Date.now() + LOOK_MS;
  }
  looking = false;
  paint(engine);
}

/** The pane alone again (typing keeps its place), and with a version on the mirror the whole builder. */
function redraw(engine) {
  if (paneBox?.isConnected && paneBox.dataset.tab === 'made') engine.redrawOwnLook?.();
}
function paint(engine) {
  if (paneBox?.isConnected && paneBox.dataset.tab === 'made') pane(paneBox, engine);
}

async function send(engine, job) {
  if (busy) return;
  busy = true;
  error = '';
  paint(engine);
  try {
    const answer = await job();
    draft = '';
    asking = false;
    take(answer, engine, { quiet: true });
  } catch (err) {
    error = err?.message || 'That did not go through. Try again in a moment.';
    // Somebody (another tab, another character) was first: show what is there now.
    if (err?.status === 409) { try { const why = error; take(await site().clothingMine(), engine, { quiet: true }); error = why; } catch { /* the words stay */ } }
  }
  busy = false;
  redraw(engine);
}

function wear(id, engine) {
  setMadeChoice({ worn: id });
  engine.save?.();
}

/** The box to write in, with its count and its button. */
function writer(engine, { label, example, button, min, short = false, note = '', extra = null, go }) {
  const id = 'mfy-text';
  const count = el('span', { class: 'mfy-count' });
  const press = el('button', { type: 'submit', class: 'is-main' }, busy ? T.sending : button);
  const area = el('textarea', { id, class: short ? 'is-short' : null, maxlength: MADE_TEXT_MAX, placeholder: example, 'aria-describedby': 'mfy-count', input: () => { draft = area.value; tell(); } });
  count.id = 'mfy-count';
  area.value = draft;
  const tell = () => {
    const n = area.value.trim().length;
    count.textContent = [n ? `${n} of ${MADE_TEXT_MAX}` : '', note].filter(Boolean).join(' · ');
    press.disabled = busy || n < min;
  };
  tell();
  return el('form', { submit: (e) => { e.preventDefault(); if (!press.disabled) send(engine, () => go(area.value.trim())); } },
    el('label', { for: id }, label), area, el('div', { class: 'mfy-foot' }, count, extra, press));
}

const slotCard = (state, name, tag, label = T.slot) => el('div', { class: 'mfy-slot', 'data-state': state }, el('small', {}, label), el('b', {}, name), tag ? el('span', { class: 'mfy-tag' }, tag) : null);

function log(request) {
  let n = 0;
  return el('ol', { class: 'mfy-log' }, request.lines.map((l) => {
    const you = l.kind === 'ask' || l.kind === 'note';
    if (l.kind === 'piece') n += 1;
    // A set's versions are its buttons: only what was said about one is worth a line.
    if (request.gift && !l.text) return null;
    const what = l.kind === 'piece' ? (request.gift ? l.name : `${T.version(n)}: ${l.name}`) : '';
    return el('li', { class: you ? 'is-you' : null }, el('small', {}, `${you ? T.you : T.lab}, ${day(l.at)}`), [what, l.text].filter(Boolean).join('\n'));
  }));
}

/** A button for each version; a set's go by their names. */
function versions(engine, list, named = false) {
  if (list.length < 2) return null;
  return el('div', { class: 'mfy-versions', role: 'group', 'aria-label': 'Versions' }, list.map((l, i) => el('button', {
    type: 'button', 'aria-pressed': String(l.id === shown), click: () => { shown = l.id; asking = false; askMade(l.id).then(() => redraw(engine)); paint(engine); },
  }, named ? l.name : T.version(i + 1))));
}

/** The slot and each set, when there is more than one thing to open. */
function items(engine) {
  const list = [...(slotOn(engine) ? [[0, T.slot]] : []), ...giftsOf(mine).map((g) => [g.id, g.title]), ...(coatsOn(engine) ? [[COATS, T.coats]] : [])];
  return list.length < 2 ? null : el('div', { class: 'mfy-versions', role: 'group', 'aria-label': 'What was made for you' }, list.map(([id, words]) => el('button', {
    type: 'button', 'aria-pressed': String(id === open), click: () => { openItem(id); draft = ''; if (shown) askMade(shown).then(() => redraw(engine)); redraw(engine); },
  }, words)));
}

function coatsBody(engine) {
  const coat = labCoat(shown) || LAB_COATS[0];
  const worn = madeChoice().worn === coat.id;
  return [
    slotCard('kept', coat.name, null, T.coatsFrom),
    el('p', {}, worn ? T.giftWorn : T.coatsLead),
    el('div', { class: 'mfy-foot is-row' }, versions(engine, LAB_COATS, true), el('button', { type: 'button', class: worn ? null : 'is-main', 'aria-pressed': String(worn), click: () => { wear(worn ? 0 : coat.id, engine); redraw(engine); } }, worn ? T.off : T.wear)),
  ];
}

function giftBody(engine, g) {
  const list = versionsOf(g);
  const at = Math.max(0, list.findIndex((l) => l.id === shown));
  const piece = list[at];
  const worn = Boolean(piece) && madeChoice().worn === piece.id;
  return [
    slotCard('kept', piece?.name || g.title, null, g.title === piece?.name ? T.gift : `${T.gift}: ${g.title}`),
    el('p', {}, worn ? T.giftWorn : g.state === 'waiting' ? T.giftWaiting : T.giftLead),
    el('div', { class: 'mfy-foot is-row' }, versions(engine, list, true), piece ? el('button', { type: 'button', class: worn ? null : 'is-main', 'aria-pressed': String(worn), click: () => { wear(worn ? 0 : piece.id, engine); redraw(engine); } }, worn ? T.off : T.wear) : null),
    g.notesLeft > 0 ? writer(engine, { label: T.giftChange, example: T.changeExample, button: T.changeSend, min: 3, short: true, note: T.left(g.notesLeft), go: (text) => site().clothingChange('note', { text, gift: g.id }) }) : null,
    log(g),
  ];
}

function askForm(engine) {
  return [
    el('h3', {}, T.title),
    el('p', {}, T.lead),
    slotCard('none', T.empty),
    writer(engine, { label: T.ask, example: T.example, button: T.send, min: MADE_TEXT_MIN, go: (text) => site().clothingAsk(text) }),
    el('p', { class: 'mfy-muted' }, T.hint),
  ];
}

function body(engine) {
  if (open === COATS && coatsOn(engine)) return coatsBody(engine);
  if (!online(engine)) return [el('h3', {}, T.title), el('p', {}, T.lead), slotCard('none', T.empty), el('p', { class: 'mfy-muted' }, T.offline)];
  const state = slotState(mine);
  if (!state) return error ? [el('div', { class: 'mfy-foot' }, el('button', { type: 'button', click: () => look(engine, { quiet: true }) }, T.retry))] : [el('p', { class: 'mfy-muted' }, T.loading)];
  const gift = giftOpen();
  if (gift) return giftBody(engine, gift);
  if (!slotOn(engine)) return [el('p', { class: 'mfy-muted' }, T.loading)];
  const r = mine.request;
  if (state === 'none') return askForm(engine);
  if (state === 'declined') {
    const why = r.lines.filter((l) => l.kind === 'answer').at(-1);
    return [el('div', { class: 'mfy-ask' }, el('p', {}, el('b', {}, T.declined)), why ? el('p', {}, why.text) : null), ...askForm(engine)];
  }
  const list = versionsOf(r);
  const at = Math.max(0, list.findIndex((l) => l.id === shown));
  const piece = list[at];
  if (!r.here) return [slotCard(state, piece?.name || T.waiting), el('p', {}, T.other(r.character))];
  if (state === 'kept') {
    const worn = madeChoice().worn === r.kept;
    return [
      slotCard('kept', list.find((l) => l.id === r.kept)?.name || T.kept, T.kept),
      el('p', {}, worn ? T.worn : T.keptLead),
      el('div', { class: 'mfy-foot' }, el('button', { type: 'button', class: worn ? null : 'is-main', 'aria-pressed': String(worn), click: () => { wear(worn ? 0 : r.kept, engine); redraw(engine); } }, worn ? T.off : T.wear)),
      log(r),
    ];
  }
  const waiting = state === 'waiting';
  const keep = piece && !asking ? el('button', { type: 'button', click: () => { asking = true; paint(engine); paneBox?.querySelector('.mfy-ask button')?.focus(); } }, T.keep(at + 1)) : null;
  return [
    slotCard(state, piece?.name || T.waiting, piece ? (waiting ? T.waiting : T.ready) : null),
    el('p', {}, waiting ? (piece ? T.waitingNext : T.waitingFirst) : T.readyLead),
    piece ? el('div', { class: 'mfy-foot is-row' }, versions(engine, list), keep) : null,
    piece && asking ? el('div', { class: 'mfy-ask', role: 'group', 'aria-label': T.keep(at + 1) }, el('p', {}, T.keepAsk), el('div', { class: 'mfy-foot' },
      el('button', { type: 'button', class: 'is-main', disabled: busy, click: () => send(engine, () => site().clothingChange('keep', { piece: piece.id })) }, T.keepYes),
      el('button', { type: 'button', click: () => { asking = false; paint(engine); } }, T.keepNo))) : null,
    r.notesLeft > 0 ? writer(engine, {
      label: waiting ? T.forgot : T.change, example: T.changeExample, button: waiting ? T.forgotSend : T.changeSend, min: 3, short: true, note: T.left(r.notesLeft), go: (text) => site().clothingChange('note', { text }),
      extra: list.length ? null : el('button', { type: 'button', class: 'is-plain', disabled: busy, click: () => send(engine, () => site().clothingChange('cancel')) }, T.cancel),
    }) : el('p', { class: 'mfy-muted' }, T.noneLeft),
    log(r),
  ];
}

function pane(box, engine) {
  const typing = document.activeElement?.id === 'mfy-text' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  paneBox = box;
  box.replaceChildren(el('div', { class: 'mfy', 'data-made-for-you': open === COATS ? 'coats' : giftOpen() ? 'gift' : slotState(mine) || 'loading' }, items(engine), ...body(engine), error ? el('p', { class: 'mfy-err', role: 'alert' }, error) : null));
  if (typing) {
    const area = box.querySelector('#mfy-text');
    area?.focus({ preventScroll: true });
    area?.setSelectionRange(...typing);
  }
}

export const madeForYouFeature = {
  id: MADE_FOR_YOU_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    bindMade({ fetchPiece: (id) => site().clothingMade(id), player: playerId, shows: () => on(engineRef), changed: () => engineRef?.redrawOwnLook?.() });
    if (typeof document === 'undefined' || document.getElementById('made-for-you-css')) return;
    const css = document.createElement('style');
    css.id = 'made-for-you-css';
    css.textContent = STYLE;
    document.head?.append(css);
  },

  onTick(_dt, _now, engine) {
    if (!engine.started || !online(engine) || Date.now() < nextLook || !on(engine) || document.hidden) return;
    nextLook = Date.now() + LOOK_MS;
    look(engine);
  },

  madeForYouOn: (engine) => (on(engine) ? true : null),

  /** #1943: whether a Lab coat or Made-for-you piece is currently worn. */
  madeForYouWorn: () => ownMade() || 0,

  /** #2056: the piece put on (whether or not it has come yet), what a saved outfit is saved with; 0 for none. */
  madeForYouWearing: (engine) => (on(engine || engineRef) ? madeChoice().worn : 0),

  /** #2056: `id` when this character owns it (to draw on a saved outfit's picture), else 0. */
  madeForYouOwned: (id, engine) => (owns(id, engine || engineRef) ? madeId(id) : 0),

  /** #2056: resolves to `id` once it has come and may be drawn on this character, else 0. */
  madeForYouReady(id, engine) {
    if (!owns(id, engine || engineRef)) return Promise.resolve(0);
    return askMade(id).then(() => madeFor(id, playerId()));
  },

  /** #2074 / #2056: a saved outfit's piece goes on (0: comes off); one no longer owned stays off. Returns what is on. */
  madeForYouWear(id, engine) {
    const e = engine || engineRef;
    const n = owns(id, e) ? madeId(id) : 0;
    if (!on(e) || madeChoice().worn === n) return madeChoice().worn;
    wear(n, e);
    if (open === COATS || giftOpen()) shown = n || shown;
    return n;
  },

  /**
   * #2074 / #2056 (Austin's pick A): the Wardrobe tab of `types` (['glasses'], ['shirt', 'dress']) shows the pieces made
   * for this character that fill one of them, beside the game's own clothes; a click puts one on or takes it off.
   */
  madeForYouTiles(box, types, engine) {
    const e = engine || engineRef;
    const ids = ownedPieces(e);
    if (!box || !ids.length || !Array.isArray(types) || !types.length) return false;
    const wrap = el('section', { class: 'mfy-tiles', 'data-made-tiles': types.join(' '), hidden: true, 'aria-label': T.tiles });
    const row = el('div', { class: 'mfy-tile-row' });
    wrap.append(el('div', { class: 'avatar-section-title' }, T.tiles), row);
    box.append(wrap);
    Promise.all(ids.map((id) => askMade(id))).then((rows) => {
      if (!wrap.isConnected) return;
      const worn = madeChoice().worn;
      for (const piece of rows) {
        const id = madeId(piece?.id);
        if (!id || madeFor(id, playerId()) !== id || !owns(id, e) || !madeTypes(id).some((t) => types.includes(t))) continue;
        const name = String(piece.name || labCoat(id)?.name || T.tiles);
        const on_ = id === worn;
        const img = el('img', { alt: '', width: 72, height: 104, draggable: 'false' });
        const btn = el('button', {
          type: 'button', class: 'mfy-tile', 'aria-pressed': String(on_), title: on_ ? T.tileOff(name) : T.tileWear(name), 'aria-label': on_ ? T.tileOff(name) : T.tileWear(name), 'data-made-piece': id,
          click: () => wear(on_ ? 0 : id, e),
        }, img, el('span', { class: 'mfy-tile-name' }, name), on_ ? el('span', { class: 'mfy-tile-badge' }, T.tileWorn) : null);
        row.append(el('div', { 'data-made-tile': id }, btn));
        Promise.resolve(e?.lookPortrait?.(e.playerAppearance?.vector || {}, { w: 72, h: 104 }, 4, id)).then((url) => { if (url && img.isConnected) img.src = url; }).catch(() => {});
      }
      wrap.hidden = !row.childElementCount;
    }).catch(() => {});
    return true;
  },

  /** #2074: a piece of the game's own clothes picked for a slot the worn piece fills takes the piece off, as any other clothing would come off. */
  madeForYouPicked(type, engine) {
    const e = engine || engineRef;
    const worn = on(e) ? madeChoice().worn : 0;
    if (!worn || !madeTypes(worn).includes(type)) return false;
    wear(0, e);
    return true;
  },

  /** #1943: take off any worn Lab coat / Made-for-you piece when clicking Take everything off. */
  madeForYouTakeOff(engine) {
    if (!ownMade()) return false;
    wear(0, engine);
    if (open === COATS || giftOpen()) shown = 0;
    redraw(engine);
    return true;
  },

  madeForYouFlag(next, engine) {
    setMadeChoice({ on: next === true });
    nextLook = 0;
    engine.save?.();
    return madeChoice().on;
  },

  /** The Testers' Lab's pegs were clicked: the tab opens on the coats. */
  labCoatsOpen(engine) {
    if (!testerLabAllowed(engine)) return false;
    if (!madeChoice().coats) { setMadeChoice({ coats: true }); engine.save?.(); }
    openItem(COATS);
    askMade(shown).then(() => redraw(engine));
    return true;
  },

  madeForYouPane(box, engine) {
    pane(box, engine);
    // Opened again, or never answered: ask, without the notice it would give elsewhere.
    if (online(engine) && !looking && Date.now() > nextLook - LOOK_MS + 5000) look(engine, { quiet: true });
    return true;
  },

  /** The version on the builder's Glitch while the tab is open: the one looked at, or what is worn. */
  madeForYouShown() {
    if (open === COATS || giftOpen()) return shown;
    const r = mine?.request;
    if (!r?.here || r.state === 'declined') return 0;
    if (r.state === 'kept') return r.kept;
    return shown || ownMade();
  },

  save() {
    const c = madeChoice();
    return c.on || c.worn || c.seen || c.coats ? c : undefined;
  },

  restore(saved) {
    setMadeChoice(normalizeMade(saved));
    mine = null;
    shown = 0;
    open = 0;
    nextLook = 0;
  },
};

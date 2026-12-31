/**
 * I1328 (Austin 2026-12-30): two players swap homes; the window, the verb on another player's front door, the offers and
 * what this game does once the site has made a swap. js/home-swap.js has the rules and words and says whose this is.
 *
 * - Offer to swap homes joins the verbs of another player's lot, apartment, treehouse or estate (extraVerbs).
 * - The offers are the site's: read as the game starts, when the realtime server says they changed (home_swap), every
 *   few minutes for a server from before it, and when the window opens.
 * - A settled swap: the fee leaves the purse once (the ledger's receipt), your homes are read again, and whoever stands
 *   in a home that changed hands is taken home. A home that was boxed up is packed by homes-feature packLeftRooms, as
 *   after any sale, once the site's list has no such room; that works the same the next time you play.
 * - The site is told the news was seen only after the save that holds it.
 *
 * QA: canvas data homeSwap; ?homeswap=demo solo; window.groddleHomeSwap in the browser tests.
 */
import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { towerThumb } from '../apartment-tower-look.js?v=3f16e591';
import {
  cleanSwaps, demoSwapSite, HOME_SWAP_ID, HOME_SWAP_TEXT as T, homeSwapChoice, homeSwapDemo, homeSwapEnabled, newSwapOp, sameHome, setHomeSwapChoice, swapKind, swapLeft, swapPick, swapThings,
} from '../home-swap.js?v=041beccc';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import { createSocialWindow, swBtn, swEl, swEmpty } from '../ui/social-window.js?v=71429057';

const VERB = 'home_swap_offer';
const LOOK_MS = 1000;
/** Offers are read again this often without word from the server. */
const READ_MS = 5 * 60000;
const HOME_ICON = 'assets/sprites/loading/enter_home_door.webp';

const CSS = `
.hsw-pair { display: grid; grid-template-columns: 1fr auto 1fr; gap: var(--sp-4); align-items: stretch; }
.hsw-home { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: var(--sp-4); align-items: center; padding: var(--sp-4) var(--sp-5); border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); }
.hsw-home small { display: block; color: var(--text-muted); font-size: var(--fs-sm); }
.hsw-home small.hsw-cap { font-weight: var(--fw-heavy); }
.hsw-home strong { display: block; overflow-wrap: anywhere; line-height: var(--lh-snug); }
.hsw-pic { display: grid; place-items: center; width: 76px; height: 56px; }
.hsw-pic > .hp-thumb { position: relative; display: block; width: 76px; height: 56px; overflow: hidden; }
.hsw-pic .hp-thumb > i { position: absolute; left: 50%; bottom: 0; display: block; }
.hsw-pic .hp-thumb img { position: absolute; max-width: none; }
.hsw-pic > img { max-width: 76px; max-height: 56px; object-fit: contain; }
.hsw-arrows { align-self: center; color: var(--text-muted); font-size: var(--fs-xl); line-height: 1; }
.hsw-body .sw-card { margin: 0 var(--sp-4) var(--sp-5); }
.hsw-body .sw-card h3 + p { margin-top: 0; }
.hsw-body fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
.hsw-body legend { padding: 0; margin: 0 0 var(--sp-3); font-size: var(--fs-base); font-weight: var(--fw-heavy); color: var(--text); }
.hsw-body .sw-radios label { flex: 1 1 100%; }
.hsw-body .sw-radios label.is-shut { cursor: default; color: var(--text-muted); }
.hsw-body .sw-radios label > span { flex: 1; min-width: 0; }
.hsw-body .sw-radios small { display: block; margin-top: 2px; font-weight: var(--fw-regular); color: var(--text-muted); }
.hsw-body .sw-radios b { float: right; margin-left: var(--sp-4); }
.hsw-warn { color: var(--text-danger); font-weight: var(--fw-heavy); }
.hsw-body .hsw-how { font-weight: var(--fw-heavy); }
.hsw-go { display: flex; align-items: center; justify-content: flex-end; gap: var(--sp-4); flex-wrap: wrap; margin-top: var(--sp-5); }
.hsw-go > p, .hsw-says { flex: 1 1 14rem; min-width: 0; }
.hsw-go p { color: var(--text-muted); font-size: var(--fs-sm); }
.hsw-go .hsw-how { color: var(--text); font-size: var(--fs-md); }
.hsw-body .sw-card.hsw-foot { position: sticky; bottom: 0; margin-bottom: 0; box-shadow: 0 0 0 var(--sp-3) var(--surface); }
.hsw-foot .hsw-go { margin-top: 0; }
.hsw-body :is(.sw-btn) { height: 36px; }
#home-panel .home-body .home-swaps { display: flex; justify-content: flex-start; align-items: center; gap: var(--sp-5); box-sizing: border-box; width: 100%; margin: 10px 0 0; padding: var(--sp-4) var(--sp-5); border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface-raised); color: var(--text); font: inherit; text-align: left; cursor: pointer; }
#home-panel .home-swaps:hover { background: var(--surface-hover); border-color: var(--border-strong); }
#home-panel .home-swaps small { display: block; color: var(--text-muted); }
#home-panel .home-swaps.has-offers small { color: var(--accent); font-weight: var(--fw-heavy); }
@media (max-width: 560px) {
  .hsw-pair { grid-template-columns: 1fr; gap: var(--sp-2); }
  .hsw-arrows { justify-self: center; transform: rotate(90deg); }
  .hsw-body :is(.sw-btn) { height: 44px; }
}
`;

let swaps = cleanSwaps(null);
let readAt = 0;
let reading = null;
let client = null;
let stopHearing = null;
let lookAt = 0;
/** The newest offer to you that was told, kept in the save so a reload does not tell it again. */
let told = 0;
/** Answers already told and settled on this page, till the site has heard they were seen. */
const handled = new Set();
let win = null;
/** What the window shows: the offers, or the swap being put together ({ at, look, home, mode, error }). */
let draft = null;
let busy = false;
let armed = 0;
let demo = null;
let qaOut = false;

const call = (engine, path, opts) => {
  if (homeSwapDemo(engine)) return (demo ||= demoSwapSite())(path, opts);
  return engine.query?.('homeSwapCall', { path, opts }, engine) || Promise.reject(new Error(T.offline));
};
const post = (engine, path, body) => call(engine, path, { method: 'POST', body });
const wordsOf = (err) => (err?.status === 404 && err?.code !== 'groddle_swap_none' ? T.notYet : err?.message || T.offline);

/** A home with its address and picture, as the signpost to your places has them (quarter-feature placesTheirs). */
const shown = (engine, home) => engine.query?.('placesTheirs', [home], engine)?.[0] || { ...home, label: `${home.lot}` };
const labelOf = (engine, home) => shown(engine, home).label;

function publish(engine) {
  engine.setData?.('homeSwap', homeSwapEnabled(engine) ? `${swaps.offers.filter((o) => !o.out).length}:${swaps.offers.filter((o) => o.out).length}` : 'off');
}

/* —— The site's list —— */

function read(engine) {
  if (reading) return reading;
  readAt = Date.now();
  reading = Promise.resolve()
    .then(() => call(engine, '', {}))
    .then((data) => { take(engine, data); return true; })
    .catch((err) => { console.warn('[home-swap]', err?.message || err); return false; })
    .finally(() => { reading = null; });
  return reading;
}

function take(engine, data) {
  swaps = cleanSwaps(data);
  const fresh = swaps.offers.filter((o) => !o.out && o.id > told);
  if (fresh.length) {
    told = Math.max(...fresh.map((o) => o.id));
    if (!win?.isOpen) for (const o of fresh) engine.toast?.(T.gotOffer(o.with.name), 7000);
    engine.save?.();
  }
  for (const row of swaps.answered) if (!handled.has(row.id)) {
    handled.add(row.id);
    answered(engine, row).catch((err) => {
      console.warn('[home-swap]', err?.message || err);
      handled.delete(row.id); // told again with the next list
    });
  }
  publish(engine);
  engine.homeShortcutsChanged?.();
  draw(engine);
}

async function answered(engine, row) {
  if (row.what === 'settled') await settled(engine, row);
  else engine.toast?.(T[row.what]?.(row.with.name) || T.void(row.with.name), 6000);
  if (homeSwapDemo(engine)) return;
  // engine.swapSaveStore: a test's store, never set by the game.
  if (await savedThrough(engine.swapSaveStore || saveStore) !== true) throw new Error('not saved yet');
  await post(engine, `/${row.id}`, { do: 'seen' });
}

/** The site has made the swap: this page's purse, homes and doors follow. */
async function settled(engine, row) {
  // False: the load applied it already (Ledger::catchUp), or another tab did.
  if (row.op && engine.pc && engine.query?.('ledgerReceipt', row.op, engine) === true) {
    engine.pc.currants = Math.max(0, Math.floor(Number(engine.pc.currants) || 0) - row.fee);
    noteCurrants(engine.pc, -row.fee, 'home', { l: 'Home bought or moved' });
    engine.updateHud?.();
    engine.refreshPack?.();
  }
  if (row.mode === 'keep' && row.gave.kind === row.got.kind) engine.query?.('homeNameMoved', row.gave.kind, row.gave, row.got, engine);
  const here = ['apartmentHere', 'treehouseHere', 'modelHomeHere', 'lotHomeHere'].map((q) => engine.query?.(q, engine)).find(Boolean);
  if (here && sameHome(here, row.gave)) {
    engine.toast?.(T.walkOut, 5000);
    await engine.homeTravel?.('teleport');
  }
  engine.query?.('homeMoved', engine, { kind: row.gave.kind });
  engine.query?.('homeMoved', engine, { kind: row.got.kind });
  engine.query?.('homesSwapped', engine);
  engine.query?.('treehousesSwapped', engine);
  engine.save?.();
  engine.toast?.(T.done(labelOf(engine, row.got), row.mode, row.fee), 9000);
}

/* —— Before a yes —— */

/** The movers have to know a Bottletree apartment's layout: written into the save as a visit to it would (homes-feature homeMoveReady). */
async function layoutsReady(engine, homes) {
  const wrote = homes.map((h) => engine.query?.('homeMoveReady', engine, h) === true).some(Boolean);
  if (wrote) await savedThrough(engine.swapSaveStore || saveStore).catch(() => false);
}

/** Whether what stands in a home can be packed now, tried on a copy as its sale tries it; null or why not. */
function cantPack(engine, home) {
  if (homeSwapDemo(engine) || home.address) return null;
  const q = { apartment: 'homeApartmentGiveBack', treehouse: 'treehouseGiveBack', model: 'homeModelGiveBack', lot: 'homeLotGiveBack' }[home.kind];
  const res = engine.query?.(q, engine, { dryRun: true, room: home.room || 0, street: home.street });
  return res && res.ok === false ? res.msg || T.cantPack : null;
}

const leftBehind = (engine, home, mode) => (mode === 'box' && !home.address ? engine.query?.('homeSaleLeft', engine, { kind: home.kind, room: home.room || 0 }) || [] : []);

/* —— The window —— */

function ensureWindow(engine) {
  if (win) return win;
  ensureStyle();
  win = createSocialWindow({ title: T.title, icon: HOME_ICON, titleId: 'home-swap-title', shadeAttrs: { id: 'home-swap', class: 'sw-shade' }, winAttrs: { 'data-home-swap': '' }, onClose: () => { draft = null; armed = 0; win.say('main', ''); opener?.focus?.({ preventScroll: true }); opener = null; } });
  win.panels.main.body.classList?.add?.('hsw-body');
  return win;
}

let opener = null;
function openWindow(engine) {
  const w = ensureWindow(engine);
  if (!w.isOpen) opener = globalThis.document?.activeElement || null;
  engine.closeVerbMenu?.();
  w.open();
  draw(engine);
}

let styled = false;
function ensureStyle() {
  if (styled || !globalThis.document?.head) return;
  styled = true;
  const style = swEl('style', { id: 'home-swap-css' });
  style.textContent = CSS;
  document.head.append(style);
}

function openOffers(engine) {
  draft = null;
  openWindow(engine);
  read(engine);
  return true;
}

async function openOffer(engine, at) {
  draft = { at, look: null, home: null, mode: '', error: '' };
  const mine = draft;
  openWindow(engine);
  win.say('main', '');
  try {
    const held = engine.query?.('homeRoomsHeld', engine);
    await layoutsReady(engine, (Array.isArray(held) ? held : []).filter((h) => h.kind === 'apartment'));
    mine.look = await post(engine, '/look', at);
  } catch (err) {
    mine.error = wordsOf(err);
  }
  if (draft === mine) draw(engine);
}

const card = (title, ...parts) => {
  const box = swEl('section', { class: 'sw-card' });
  if (title) box.append(swEl('h3', {}, title));
  box.append(...parts.filter(Boolean));
  return box;
};

function homeCard(engine, home, cap) {
  const h = shown(engine, home);
  const box = swEl('div', { class: 'hsw-home' });
  const pic = swEl('span', { class: 'hsw-pic', 'aria-hidden': 'true' });
  if (h.tower) pic.append(towerThumb(h.tower, { w: 68, h: 52, restored: engine.query?.('apartmentTowerRestored', h.tower) === true }));
  else pic.append(swEl('img', { src: h.sprite ? `assets/decos/groddle/${h.sprite}.webp` : HOME_ICON, alt: '' }));
  const words = swEl('div');
  words.append(swEl('small', { class: 'hsw-cap' }, cap), swEl('strong', {}, h.label), swEl('small', {}, swapKind(home)));
  box.append(pic, words);
  return box;
}

function pairOf(engine, gives, gets) {
  const row = swEl('div', { class: 'hsw-pair' });
  row.append(homeCard(engine, gives, T.give), swEl('span', { class: 'hsw-arrows', 'aria-hidden': 'true' }, '\u21c4'), homeCard(engine, gets, T.get));
  return row;
}

function radio(name, { key, value, checked, disabled = false, heading, note = '', right = '', pick }) {
  const label = swEl('label', { class: disabled ? 'is-shut' : false });
  const input = swEl('input', { type: 'radio', name, value, 'data-key': key });
  input.checked = checked;
  input.disabled = disabled;
  input.addEventListener('change', () => { if (input.checked) pick(); });
  const words = swEl('span');
  if (right) words.append(swEl('b', {}, right));
  words.append(document.createTextNode(heading));
  if (note) words.append(swEl('small', {}, note));
  label.append(input, words);
  return label;
}

function group(legend, rows) {
  const set = swEl('fieldset');
  const box = swEl('div', { class: 'sw-radios' });
  box.append(...rows);
  set.append(swEl('legend', {}, legend), box);
  return set;
}

/** What a choice does, the same words on both sides. */
function terms(engine, gives, mode) {
  const left = leftBehind(engine, gives, mode);
  return [
    swEl('p', {}, swapThings(mode, gives)),
    swEl('p', {}, T.follow),
    left.length ? swEl('p', { class: 'hsw-warn' }, left.join(' ')) : null,
  ];
}

const feeText = (n) => `${n.toLocaleString('en-US')} currants`;

function drawOffer(engine) {
  const d = draft;
  if (d.error) return [swEmpty('tag', T.title, d.error)];
  if (!d.look) return [swEmpty('tag', T.looking, '')];
  const { pair, mode } = swapPick(d.look, d);
  if (!pair) return [swEmpty('tag', T.noHome, '')];
  const { look } = d;
  const out = [pairOf(engine, pair.home, look.home)];
  if (look.mine.length > 1) {
    out.push(group(T.which, look.mine.map((p) => {
      const h = shown(engine, p.home);
      const why = p.modes.some((m) => !m.why) ? '' : p.text || p.modes[0]?.text || '';
      return radio('hsw-home', { key: `home:${p.home.street}:${p.home.lot}`, value: h.label, checked: p === pair, disabled: Boolean(why), heading: h.label, note: why || swapKind(p.home), pick: () => { d.home = p.home; draw(engine); } });
    })));
  }
  if (!mode) return [...out, card('', swEl('p', { class: 'hsw-warn' }, pair.text || ''))].map(wrap);
  if (pair.modes.length > 1) {
    out.push(group(T.things, pair.modes.map((m) => radio('hsw-mode', {
      key: `mode:${m.mode}`, value: m.mode, checked: m === mode, disabled: Boolean(m.why), heading: T[m.mode], note: m.why ? m.text : '', right: feeText(m.fee), pick: () => { d.mode = m.mode; draw(engine); },
    }))));
  }
  const same = pair.modes.length > 1 || mode.mode === 'keep';
  out.push(card(pair.modes.length > 1 ? '' : T.thingsHead, same ? null : swEl('p', {}, T.boxOnly), ...terms(engine, pair.home, mode.mode), mode.why ? swEl('p', { class: 'hsw-warn' }, mode.text) : null));
  const go = swEl('div', { class: 'hsw-go' });
  const says = swEl('div', { class: 'hsw-says' });
  // The fee stays in view beside the button, however long the rest is.
  says.append(swEl('p', { class: 'hsw-how' }, [T.fee(mode.fee), look.purse == null ? '' : T.purse(look.purse)].filter(Boolean).join(' ')), swEl('p', {}, T.askHint(look.hours || 72)));
  go.append(says, swBtn(busy ? T.asking : T.ask(look.with.name), { kind: 'primary', disabled: busy || Boolean(mode.why), attrs: { 'data-key': 'ask' }, run: () => ask(engine, look, pair.home, mode) }));
  const foot = card('', go);
  foot.classList?.add?.('hsw-foot');
  out.push(foot);
  return out.map(wrap);
}

const wrap = (node) => (node.classList?.contains?.('sw-card') || node.classList?.contains?.('sw-empty') ? node : card('', node));

function offerCard(engine, o) {
  const go = swEl('div', { class: 'hsw-go' });
  const btn = (label, kind, key, run) => swBtn(label, { kind, disabled: busy, attrs: { 'data-key': `${key}:${o.id}` }, run });
  go.append(swEl('p', {}, armed === o.id ? T.yesHint : T.ends(swapLeft(o.ends, Date.now()))));
  if (o.out) go.append(btn(T.back, 'quiet', 'back', () => answer(engine, o, 'withdraw')));
  else {
    go.append(btn(T.no, 'quiet', 'no', () => answer(engine, o, 'decline')));
    const yes = btn(busy && armed === o.id ? T.swapping : armed === o.id ? T.yesSure : T.yes, 'primary', 'yes', () => {
      if (armed !== o.id) {
        armed = o.id;
        win.say('main', T.yesHint);
        return draw(engine);
      }
      return answer(engine, o, 'accept');
    });
    if (armed === o.id) yes.classList?.add?.('is-armed');
    go.append(yes);
  }
  const p = swaps.pretend;
  if (p && o.out && o.with.id === p.id) go.append(btn(T.pretendNo, 'quiet', 'pno', () => pretend(engine, { do: 'decline', id: o.id })), btn(T.pretendYes, 'primary', 'pyes', () => pretend(engine, { do: 'accept', id: o.id })));
  const box = card(o.out ? T.to(o.with.name) : T.from(o.with.name), pairOf(engine, o.gives, o.gets), swEl('p', { class: 'hsw-how' }, T[o.mode]), ...terms(engine, o.gives, o.mode), swEl('p', { class: 'hsw-how' }, T.fee(o.fee)), go);
  box.setAttribute('data-offer', String(o.id));
  return box;
}

function drawList(engine) {
  const { offers } = swaps;
  const out = [];
  for (const [title, rows] of [[T.incoming, offers.filter((o) => !o.out)], [T.outgoing, offers.filter((o) => o.out)]]) {
    if (rows.length) out.push(swEl('h3', { class: 'sw-sh' }, title), ...rows.map((o) => offerCard(engine, o)));
  }
  if (!offers.length) out.push(swEmpty('tag', T.empty, T.emptyBody));
  if (swaps.pretend) out.push(pretendCard(engine, swaps.pretend));
  return out;
}

/** The development site's second player (src/HomeSwapPretend.php): never told of on the live site. */
function pretendCard(engine, p) {
  const rows = p.homes.map((home) => {
    const row = swEl('div', { class: 'hsw-go' });
    row.append(swEl('p', {}, `${labelOf(engine, home)}, ${swapKind(home)}`),
      swBtn(T.pretendAsk, { disabled: busy, attrs: { 'data-key': `pask:${home.street}:${home.lot}` }, run: () => pretendAsks(engine, home) }),
      swBtn(T.pretendLook, { disabled: busy, attrs: { 'data-key': `plook:${home.street}:${home.lot}` }, run: () => openOffer(engine, { street: home.street, lot: home.lot }) }));
    return row;
  });
  return card(T.pretend(p.name), swEl('p', {}, T.pretendBody), ...rows);
}

/** They ask for the home of yours that goes best with theirs: one of the same rooms first. */
async function pretendAsks(engine, home) {
  await act(engine, async () => {
    const look = await post(engine, '/look', { street: home.street, lot: home.lot });
    const can = look.mine.flatMap((p) => p.modes.filter((m) => !m.why).map((m) => ({ home: p.home, mode: m.mode })));
    const best = can.find((c) => c.mode === 'keep') || can[0];
    if (!best) throw new Error(look.mine[0]?.text || look.mine[0]?.modes[0]?.text || T.noHome);
    return post(engine, '/pretend', { do: 'offer', street: home.street, lot: home.lot, toStreet: best.home.street, toLot: best.home.lot, mode: best.mode });
  });
}

const pretend = (engine, body) => act(engine, () => post(engine, '/pretend', body));

/** One thing asked of the site at a time; its answer is the new list. True when it went through. */
async function act(engine, run, said = '') {
  if (busy) return false;
  busy = true;
  draw(engine);
  let ok = false;
  try {
    const data = await run();
    ok = true;
    armed = 0;
    draft = null;
    busy = false;
    take(engine, data);
    win?.say('main', said, 'good');
  } catch (err) {
    busy = false;
    armed = 0;
    win?.say('main', wordsOf(err), 'bad');
    // What was shown is no longer so: both homes and the offers are looked at again.
    if (err?.code === 'groddle_swap_changed' || err?.code === 'groddle_swap_gone') read(engine);
    if (draft && err?.code === 'groddle_swap_changed') openOffer(engine, draft.at);
  }
  draw(engine);
  return ok;
}

function ask(engine, look, home, mode) {
  const no = mode.mode === 'box' ? cantPack(engine, home) : null;
  if (no) return win.say('main', no, 'bad');
  // One op for one offer: asked again after a lost answer, it is the same offer.
  draft.op ||= newSwapOp();
  const { op } = draft;
  return act(engine, () => post(engine, '', { op, street: home.street, lot: home.lot, toStreet: look.home.street, toLot: look.home.lot, mode: mode.mode, terms: mode.terms }), T.asked(look.with.name));
}

async function answer(engine, o, what) {
  if (what === 'accept') {
    const no = o.mode === 'box' ? cantPack(engine, o.gives) : null;
    if (no) {
      armed = 0;
      win.say('main', no, 'bad');
      return draw(engine);
    }
    await layoutsReady(engine, o.gives.kind === 'apartment' ? [o.gives] : []);
  }
  return act(engine, () => post(engine, `/${o.id}`, { do: what, terms: o.terms }), what === 'withdraw' ? T.withdrawn : what === 'decline' ? T.saidNo : '');
}

function draw(engine) {
  if (!win?.isOpen) return;
  const { body } = win.panels.main;
  const focused = globalThis.document?.activeElement;
  const key = body.contains?.(focused) ? focused?.getAttribute?.('data-key') : '';
  const scroll = body.scrollTop;
  body.replaceChildren(...(draft ? drawOffer(engine) : drawList(engine)));
  body.scrollTop = scroll;
  // Redrawn under the keyboard: the same control has it again, or the window's title when it is gone.
  if (key) ([...body.querySelectorAll('[data-key]')].find((n) => n.getAttribute('data-key') === key && !n.disabled) || win.title).focus?.({ preventScroll: true });
}

/* —— Doors —— */

/** The home behind another player's front door, or null. */
function homeAt(target, engine) {
  if (engine?.mode !== 'multiplayer') return null;
  if (target?.quarterLot) return engine.query?.('homeOfAnother', target.quarterLot, engine) || null;
  if (target?.classId === 'treehouse_door' && target.state?.other && target.state.lot) return { street: `G${String(engine.street?.tsid || '').slice(1)}`, lot: target.state.lot };
  return null;
}

export const homeSwapFeature = {
  id: HOME_SWAP_ID,

  onTick(_dt, now, engine) {
    if (now < lookAt || !engine.started) return;
    lookAt = now + LOOK_MS;
    if (!homeSwapEnabled(engine)) return;
    if (!qaOut) {
      qaOut = true;
      exposeQA('groddleHomeSwap', { offers: () => swaps, open: () => openOffers(engine), offer: (at = {}) => openOffer(engine, at) });
    }
    ensureStyle();
    const c = engine.query?.('realtimeClient') || null;
    if (c && c !== client) {
      stopHearing?.();
      client = c;
      stopHearing = c.on?.('msg:home_swap', () => read(engine)) || null;
      readAt = 0;
    }
    if (!readAt || Date.now() - readAt > READ_MS) read(engine);
  },

  extraVerbs(target, engine) {
    if (!homeSwapEnabled(engine) || !homeAt(target, engine)) return [];
    return [{ id: VERB, label: T.verb, tooltip: T.verbTip, enabled: true, reason: '', durationMs: 0 }];
  },

  runVerbOverride(target, verbId, engine) {
    if (verbId !== VERB) return null;
    const at = homeAt(target, engine);
    if (!at) return null;
    openOffer(engine, at);
    return true;
  },

  /** game.js renderHomePanel: the Home window's line for the offers, or null. */
  homeSwapCard(engine) {
    if (!homeSwapEnabled(engine)) return null;
    const n = swaps.offers.filter((o) => !o.out).length;
    return { label: T.card, sub: T.cardSub(n), count: n };
  },

  homeSwapOpen(engine) {
    return homeSwapEnabled(engine) ? openOffers(engine) : false;
  },

  homeSwapFlag(next, engine) {
    setHomeSwapChoice(next);
    lookAt = 0;
    readAt = 0;
    if (!next) {
      win?.close();
      swaps = cleanSwaps(null);
    }
    publish(engine);
    engine.save?.();
    engine.homeShortcutsChanged?.();
    return homeSwapChoice().on;
  },

  save() {
    return homeSwapChoice().on ? { on: true, ...(told ? { told } : {}) } : undefined;
  },

  restore(saved) {
    setHomeSwapChoice(saved?.on === true);
    told = Number.isInteger(saved?.told) && saved.told > 0 ? saved.told : 0;
  },
};


/**
 * Group halls stage 3 in the world and the windows (lane hallident, Austin 2026-12-08): the group's
 * bank (the vault in the hall room, the group's window), the machine room's shared hopper, the crest
 * (the hall's sign, the Groups window's rows and members, group chats) and the member's ID card.
 * Rules, words and the crest's drawing: js/hall-extras.js. The site keeps and settles everything
 * (src/HallExtras.php); this draws it and asks. The realtime server's hall_extra frame says when a
 * group's bank, hopper or crest changed, so an open window is read again.
 *
 * Behind its own switch, OFF by default (hallExtrasOn: the server's hello, or the hall demo's stage 3
 * states, js/hall-extras-demo.js), and the hall work's (registered through hallGatedFeature).
 *
 * Art: Grok Bot's job 14 (research/art-briefs/hall-identity-2026-12-08, CC0 1.0, tools/hall-art2/build.py):
 * the vault shut and open, the crest's shields and symbols (js/hall-extras.js), the ID card's frame
 * (CARD_ART). The hopper is still Tiny Speck's Barrel Cabinet (a CC0 item icon, data-art-slot hall-hopper).
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { itemName } from '../item-names.js?v=02574403';
import {
  CLOTH_COLOURS, CREST_COLOURS, CREST_SHAPES, CREST_SHAPE_LABELS, CREST_SYMBOLS, DEFAULT_CREST, EXTRAS_TEXT as T, FUEL, FUEL_CELL, FUEL_PER_CELL, HOPPER_ART, HOPPER_WORLD_X, POOL_RULE,
  CLOTH_BOXES, crestHex, crestSvg, crestSymbolLabel, crestSymbolUrl, crestToSend, crestUrls, drawCrest, dyeCloth, extrasOp, hallExtrasOn, hopperCanMake, hopperClasses, hopperRecipes, machineLabel, mayWithdraw,
  normalizeCrest, parseAmount, setHallExtras, cleanWhy,
} from '../hall-extras.js?v=6d1013ae';
import { HALL_DEMO_GROUP, hallDemo, hallDemoClient, hallDemoSite, hallLive } from '../hall-demo.js?v=9a08f29e';
import { hallOwnerOf } from '../group-hall-street.js?v=e3313d1f';
import { hallExtrasDemoSite } from '../hall-extras-demo.js?v=fe671701';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { announceCharacterChanged, characterHeaders, characterOf, isCharacterChanged } from '../character-guard.js?v=510034a7';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, removeItem } from '../inventory.js?v=f2b875a0';
import { keptLeaves } from '../kept-items.js?v=99d9e3d2';
import { RECIPE_CATALOG } from '../making.js?v=22d3c370';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=11bd5173';
import { anchorBottomCentre } from '../sprite-feet.js?v=c11b1587';
import { worldToScreen } from '../street-model.js?v=f049b36b';
import { nearestSurfaceY } from '../walk-surface.js?v=b3938bb1';
import { hallRoomJob as machineRoomJob } from '../group-hall-room.js?v=455924f5';
import { HALL_SHRINE_DAIS_ART } from '../group-hall-shrine.js?v=67b64d35';
import { HALL_TEXT, HALL_VAULT, HALL_VAULT_STYLES, hallSocialJob, hallVaultArt, hallVaultStyle, hallVaultX, hallVaultY } from '../group-hall-social.js?v=e257952f';
import { BANNER_CREST, HALL_FURNITURE_DECOR } from '../group-hall-furniture.js?v=c772d853';
import { setChatAvatarHook } from '../ui/social-drawer.js?v=d99c94cc';
import { markStreetEntity } from '../street-render.js?v=683b8b2a';

export const HALL_EXTRAS_FEATURE_ID = 'hall-extras';

const CLASS_VAULT = 'group_hall_vault';
const CLASS_HOPPER = 'group_hall_hopper';
const CLASS_BOX = 'group_hall_shop_box';
/**
 * The vault (ours, inventions group-hall-bank: Grok Bot's job 14 B, CC0 1.0, tools/hall-art2/build.py): an iron
 * safe, shut, and open with its gold while the bank's window is open. Both states share one canvas (the
 * open door swings out to the right), drawn at its 1x size. The hopper is still Tiny Speck's barrel.
 */
const VAULT_ART = Object.freeze({ slot: 'hall-vault', url: HALL_VAULT.art, open: HALL_VAULT.open, w: HALL_VAULT.w, h: HALL_VAULT.h });

function say(engine, text, ms = 3600) {
  if (!text) return;
  engine?.toast?.(text, ms);
  engine?.pushActivity?.(text);
}

const demoPage = (engine) => Boolean(hallDemo()) && engine?.mode !== 'multiplayer';
const clientOf = (engine) => (demoPage(engine) ? hallDemoClient() : engine?.mode === 'multiplayer' ? engine.query?.('realtimeClient') || null : null);
const online = (engine) => clientOf(engine)?.state === 'online';

/** Stage 3 on here: online the server's hello said so; solo only the demo's stage 3. */
function extrasOn(engine) {
  if (!hallLive(engine)) return false;
  if (!demoPage(engine)) {
    const said = clientOf(engine)?.me?.hallExtras === true;
    if (said !== hallExtrasOn()) setHallExtras(said);
  }
  return hallExtrasOn();
}

/* ------------------------------------------------------------------ */
/* The site                                                            */
/* ------------------------------------------------------------------ */

let site = null;
let demoSite = null;

function createSite() {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  let nonce = /^[0-9a-f]{10}$/.test(String(boot.nonce || '')) ? String(boot.nonce) : '';
  const api = new URL('wp-json/groddle/v1/', document.baseURI).href;
  const nonceUrl = boot.nonceUrl || new URL('wp-admin/admin-ajax.php?action=rest-nonce', document.baseURI).href;
  const character = characterOf(globalThis);
  async function refresh() {
    try {
      const res = await fetchRetry(nonceUrl, { credentials: 'same-origin', cache: 'no-store' });
      const text = String(await res.text()).trim();
      if (res.ok && /^[0-9a-f]{10}$/.test(text)) {
        nonce = text;
        return true;
      }
    } catch { /* the answer below stands */ }
    return false;
  }
  async function call(path, { method = 'GET', body } = {}) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const headers = { ...characterHeaders(character) };
      if (nonce) headers['X-WP-Nonce'] = nonce;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetchRetry(api + path, { method, credentials: 'same-origin', cache: 'no-store', headers, body: body === undefined ? undefined : JSON.stringify(body) });
      } catch {
        throw Object.assign(new Error(T.offline), { status: 0 });
      }
      const fresh = res.headers?.get?.('X-WP-Nonce');
      if (fresh) nonce = fresh;
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.status === 403 && data?.code === 'rest_cookie_invalid_nonce' && attempt === 0 && (await refresh())) continue;
      if (character && isCharacterChanged(res.status, data)) announceCharacterChanged(globalThis, { character, path });
      // A refusal (409) is an answer: { status: 'refused', why, text }.
      if (res.status === 409 && data?.status === 'refused') return data;
      if (!res.ok) throw Object.assign(new Error(typeof data?.message === 'string' ? data.message : T.offline), { status: res.status, code: data?.code || '' });
      return data;
    }
    throw new Error(T.offline);
  }
  const g = (gid) => `groups/${Number(gid)}`;
  return {
    extras: (gid) => call(`${g(gid)}/extras`),
    crests: (ids) => call(`groups/crests?ids=${ids.map(Number).join(',')}`),
    deposit: (gid, body) => call(`${g(gid)}/bank/deposit`, { method: 'POST', body }),
    withdraw: (gid, body) => call(`${g(gid)}/bank/withdraw`, { method: 'POST', body }),
    put: (gid, body) => call(`${g(gid)}/pool/put`, { method: 'POST', body }),
    take: (gid, body) => call(`${g(gid)}/pool/take`, { method: 'POST', body }),
    run: (gid, body) => call(`${g(gid)}/pool/run`, { method: 'POST', body }),
    mode: (gid, mode) => call(`${g(gid)}/pool`, { method: 'PUT', body: { mode } }),
    crest: (gid, crest) => call(`${g(gid)}/crest`, { method: 'PUT', body: crest || { shape: '', symbol: '', field: '', charge: '' } }),
    pays: (gid, uid, to) => call(`halls/${Number(gid)}/boxes/${Number(uid)}/pays`, { method: 'PUT', body: { to } }),
  };
}

function siteOf(engine) {
  if (demoPage(engine)) {
    demoSite ||= hallExtrasDemoSite({ catalog: () => ITEM_CATALOG, recipes: () => RECIPE_CATALOG });
    const base = demoSite;
    // The demo's purse and pack are this page's (the site would read your ledger).
    return {
      ...base,
      deposit: (gid, body) => base.deposit(gid, body, Number(engine.pc?.currants) || 0),
      put: (gid, body) => base.put(gid, body, countItem(engine.inv || {}, body.class)),
      pays: (gid, uid, to) => hallDemoSite().pays(gid, uid, to),
    };
  }
  return (site ||= createSite());
}

/** Bring a move's ledger receipt in once (as group-hall-social-feature's applyReceipt). */
function applyReceipt(engine, out) {
  if (!out || out.status !== 'settled' || out.again) return false;
  if (engine.query?.('ledgerReceipt', String(out.op || ''), engine) === false) return false;
  for (const [cls, n] of Object.entries(out.gave || {})) removeItem(engine.inv, cls, Math.min(Number(n) || 0, countItem(engine.inv, cls)));
  for (const [cls, n] of Object.entries(out.got || {})) {
    ensureItem(cls);
    addItem(engine.inv, cls, Number(n) || 0);
  }
  const c = Number(out.currants) || 0;
  if (c) {
    engine.pc.currants = Math.max(0, (Number(engine.pc.currants) || 0) + c);
    noteCurrants(engine.pc, c, 'group', { l: c < 0 ? 'Put in the bank' : 'Taken from the bank' });
    engine.updateHud?.();
  }
  engine.refreshPack?.();
  engine.save?.();
  return true;
}

/* ------------------------------------------------------------------ */
/* What the site said                                                  */
/* ------------------------------------------------------------------ */

/** gid -> the site's extras view. */
const views = new Map();
/** gid -> crest | null (known), for rows, chats and signs. */
const crests = new Map();
const crestAsked = new Set();
let rerenderGroups = null;

async function loadView(engine, gid) {
  const v = await siteOf(engine).extras(gid);
  views.set(Number(gid), v);
  crests.set(Number(gid), normalizeCrest(v?.crest));
  return v;
}

/** Ask the site for the crests of `ids` not known yet (one call), then `then`. */
/**
 * Callbacks waiting on a crest already asked for (a second sign asking while the first ask is out).
 * A Set (the Groups window freeze): each redraw of the window asked again for the crests still out
 * and queued its redraw once more, so every answer ran a pile of redraws that each queued more.
 */
const crestWaiters = new Set();

/** The Groups window's one redraw for crests and banks arriving: coalesced to one per turn of the loop. */
let groupsRedrawQueued = false;
function redrawGroupsSoon() {
  if (groupsRedrawQueued) return;
  groupsRedrawQueued = true;
  queueMicrotask(() => {
    groupsRedrawQueued = false;
    rerenderGroups?.();
  });
}

/** Banks being fetched for the Groups window, so a redraw while one is out doesn't ask again. */
const viewsLoading = new Map();

function wantCrests(engine, ids, then = null) {
  const wanted = [...new Set(ids.map(Number).filter((id) => id > 0 && !crests.has(id)))];
  const need = wanted.filter((id) => !crestAsked.has(id));
  if (then && wanted.length > need.length) crestWaiters.add(then);
  if (!need.length) return;
  for (const id of need) crestAsked.add(id);
  siteOf(engine).crests(need).then((a) => {
    for (const id of need) crests.set(id, normalizeCrest(a?.crests?.[id] ?? a?.crests?.[String(id)]));
    if (then && wanted.length === need.length) then();
    const waiting = [...crestWaiters];
    crestWaiters.clear();
    for (const w of waiting) w();
  }).catch(() => { for (const id of need) crestAsked.delete(id); });
}

/* ------------------------------------------------------------------ */
/* DOM                                                                 */
/* ------------------------------------------------------------------ */

const CSS = `
/* hallux re-walk: over the People window it opens from (js/ui/social-window.js .sw-shade, z-dialog + 4). */
.hx-win { position: fixed; z-index: calc(var(--z-dialog) + 6); box-sizing: border-box; left: 50%; transform: translateX(-50%); top: calc(max(140px, 17vh) + var(--safe-t, 0px)); width: min(460px, calc(100vw - 24px));
  max-height: calc(100vh - max(140px, 17vh) - var(--safe-t, 0px) - var(--pack-live-height, 112px) - 8px);
  max-height: calc(100dvh - max(140px, 17vh) - var(--safe-t, 0px) - var(--pack-live-height, 112px) - 8px); overflow: auto;
  background: var(--surface-card); color: var(--text); border-radius: var(--radius-2xl); box-shadow: var(--shadow-3); padding: var(--sp-5) var(--sp-6); font: 600 var(--fs-sm) var(--font-ui); }
@media (max-height: 520px) {
  .hx-win { top: calc(max(52px, 8vh) + var(--safe-t, 0px));
    max-height: calc(100vh - max(52px, 8vh) - var(--safe-t, 0px) - var(--pack-live-height, 76px) - 8px);
    max-height: calc(100dvh - max(52px, 8vh) - var(--safe-t, 0px) - var(--pack-live-height, 76px) - 8px);
    padding: var(--sp-3) var(--sp-5); }
  .hx-win h2 { margin-bottom: var(--sp-2); }
  .hx-win .hx-tabs { margin-bottom: var(--sp-2); }
  .hx-win .hx-x { top: var(--sp-2); }
}
.hx-win h2 { margin: 0 0 var(--sp-3); font-size: var(--fs-lg); display: flex; align-items: center; gap: var(--sp-3); }
.hx-win h3 { margin: var(--sp-4) 0 var(--sp-2); font-size: var(--fs-md); }
.hx-win p { margin: 0 0 var(--sp-3); }
.hx-win ul { list-style: none; margin: 0; padding: 0; }
.hx-win li { display: flex; align-items: center; gap: var(--sp-3); padding: var(--sp-1) 0; border-bottom: 1px solid var(--border); }
.hx-win li:last-child { border-bottom: 0; }
.hx-win li img { width: 28px; height: 28px; object-fit: contain; }
.hx-win li .hx-grow { flex: 1; }
.hx-win input, .hx-win select { font: inherit; border: 1px solid var(--border); border-radius: var(--radius-md); padding: var(--sp-1) var(--sp-2); background: var(--surface); color: var(--text); }
.hx-win input[type=number] { width: 7em; }
.hx-win button { border: 1px solid var(--border); background: var(--surface-parchment); color: var(--text); border-radius: var(--radius-md); padding: var(--sp-1) var(--sp-3); font: inherit; cursor: pointer; }
.hx-win button.is-primary { background: var(--accent); color: var(--text-inverse); border-color: transparent; }
.hx-win button[disabled] { opacity: 0.5; cursor: default; }
.hx-win .hx-x { position: absolute; right: var(--sp-4); top: var(--sp-3); border: 0; background: transparent; font-size: var(--fs-xl); }
.hx-win .hx-tabs { display: flex; gap: var(--sp-2); margin: 0 0 var(--sp-4); flex-wrap: wrap; }
.hx-win .hx-tabs button[aria-selected=true] { background: var(--accent); color: var(--text-inverse); border-color: transparent; }
.hx-win .hx-note { color: var(--text-muted); font-weight: 500; }
.hx-win .hx-say { color: var(--danger); }
.hx-win .hx-ok { color: var(--good); }
.hx-win .hx-balance { font-size: var(--fs-xl); font-weight: 800; margin: 0 0 var(--sp-3); }
.hx-win .hx-row { display: flex; gap: var(--sp-2); align-items: center; flex-wrap: wrap; margin: 0 0 var(--sp-2); }
.hx-win .hx-row input[type=text] { flex: 1; min-width: 8em; }
.hx-win .hx-picks { display: flex; gap: var(--sp-1); flex-wrap: wrap; margin: 0 0 var(--sp-3); }
.hx-win .hx-picks button { padding: var(--sp-1); line-height: 0; }
.hx-win .hx-picks button[aria-pressed=true] { outline: 3px solid var(--accent); outline-offset: 1px; }
.hx-win .hx-swatch { display: inline-block; width: 22px; height: 22px; border-radius: var(--radius-sm); }
.hx-win .hx-sym { width: 30px; height: 30px; display: block; object-fit: contain; }
.hx-win span.hx-sym { display: grid; place-items: center; }
.hx-win .hx-preview { display: flex; justify-content: center; margin: 0 0 var(--sp-3); }
.hx-card { position: relative; width: 358px; height: 220px; margin: 0 auto; background: no-repeat 0 0 / 358px 220px; color: var(--c-brown-32); }
@media (max-width: 430px) { .hx-card { zoom: 0.86; } }
.hx-card > * { position: absolute; box-sizing: border-box; }
.hx-card-photo { object-fit: contain; object-position: center bottom; padding: var(--sp-1); }
.hx-card-crest { display: flex; align-items: center; justify-content: center; }
.hx-card-plate { display: flex; align-items: center; justify-content: center; padding: 0 12px; font-weight: 800; font-size: var(--fs-sm); overflow: hidden; }
.hx-card-plate.is-title { font-weight: 600; font-size: var(--fs-2xs); }
.hx-card-plate-txt { display: block; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hx-card-since { display: flex; align-items: center; justify-content: center; text-align: center; font-weight: 500; font-size: var(--fs-xs); line-height: 1.1; opacity: 0.8; }
/* hallux #4: the group's row gains a full-width strip under its name (the window's own buttons, wrapping). */
.sw-row > .hx-strip { grid-column: 2 / -1; display: flex; align-items: center; gap: var(--sp-3); flex-wrap: wrap; margin: 0 0 var(--sp-2); padding: var(--sp-3) var(--sp-5); border-radius: var(--radius-lg); background: var(--surface-raised); border: 1px solid var(--border); font-size: var(--fs-sm); }
.hx-strip .hx-strip-balance { flex: 1 1 auto; min-width: 0; font-weight: 700; color: var(--text); }
.hx-strip .hx-strip-btns { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
.hx-strip .sw-btn { height: 28px; padding: 0 var(--sp-5); font-size: var(--fs-sm); }
.hx-strip ul { list-style: none; margin: 0; padding: 0; width: 100%; color: var(--text-muted); font-weight: 500; }
:root.touch-phone .sw-row > .hx-strip { grid-column: 1 / -1; }
:root[data-ui="classic"] .sw-row > .hx-strip { grid-column: 1 / -1; border-radius: 0; }
.hx-chat-crest { display: inline-flex; align-items: center; justify-content: center; background: transparent; }
.sw-tile.hx-tile { background: transparent; display: inline-flex; align-items: center; justify-content: center; }
`;

function ensureCss() {
  if (typeof document === 'undefined' || document.getElementById('hall-extras-css')) return;
  const style = document.createElement('style');
  style.id = 'hall-extras-css';
  style.textContent = CSS;
  document.head.append(style);
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  if (text) node.textContent = text;
  return node;
}

function btn(label, attrs, run, { primary = false, disabled = false } = {}) {
  const b = el('button', { type: 'button', class: primary ? 'is-primary' : '', ...attrs }, label);
  b.disabled = disabled;
  b.addEventListener('click', (e) => {
    e.preventDefault?.();
    run?.();
  });
  return b;
}

function crestNode(crest, size, title = '') {
  const span = el('span', { class: 'hx-crest-wrap' });
  span.innerHTML = crestSvg(crest, { size, title });
  return span.firstChild ? span : null;
}

const labelOf = (cls) => (cls === FUEL ? T.fuel : itemName(cls));
const plural = (cls, n) => (cls === FUEL || n === 1 ? labelOf(cls) : itemName(cls, n));
/** The card's "Member since" date: the site sends when the member joined as an ISO time (SaveShape::time), ms also read. */
export const sinceText = (at) => {
  const ms = typeof at === 'number' ? at : Date.parse(String(at || ''));
  return Number.isFinite(ms) && ms > 0 ? new Date(ms).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '';
};

/* ------------------------------------------------------------------ */
/* The group's window: bank, hopper, crest, ID card                    */
/* ------------------------------------------------------------------ */

/** { gid, tab, say, tone, draft, busy, node } */
let win = null;

export function openGroupWindow(engine, gid, tab = 'bank') {
  if (typeof document === 'undefined' || !extrasOn(engine)) return false;
  ensureCss();
  win?.node?.remove();
  win = { gid: Number(gid), tab, say: '', tone: '', draft: null, busy: false, node: el('div', { class: 'hx-win', role: 'dialog', 'aria-label': T.bank, 'data-hall-extras': String(gid) }) };
  (document.getElementById('game-root') || document.body).append(win.node);
  win.engine = engine;
  if (!escBound) {
    globalThis.addEventListener?.('keydown', escWin, true);
    escBound = true;
  }
  engine.setData?.('hallExtras', `open:${tab}`);
  drawWin(engine);
  reload(engine);
  return true;
}

/**
 * Austin 2026-12-12: Esc closes the group's window, as it closes the hall's project panel
 * (street-jobs-feature ensurePanel) and a cabinet (js/ui/storage-windows.js frame): from a field in it
 * too (Currants, What for?). A field elsewhere (the chat) keeps its Esc (game.js: it leaves the field),
 * and a window opened over this one (a note, a cabinet, a modal card) takes it first.
 */
let escBound = false;
function escWin(e) {
  if (e.key !== 'Escape' || !win?.node?.isConnected) return;
  const t = e.target;
  if (t?.matches?.('input, textarea, select, [contenteditable="true"]') && !win.node.contains(t)) return;
  const over = [...document.querySelectorAll('.glitch-modal, .hst-win, [role="dialog"][aria-modal="true"]')];
  if (over.some((d) => !win.node.contains(d) && d.getClientRects().length > 0)) return;
  e.preventDefault();
  e.stopPropagation();
  closeWin(win.engine);
}

function closeWin(engine) {
  win?.node?.remove();
  win = null;
  engine?.setData?.('hallExtras', 'closed');
  syncVault(engine);
}

/** The vault stands open while its bank's window is open (job 14 B + job 33 styles). */
let vaultStylePicker = null;
let vaultStylePreview = null;

function closeVaultStylePicker(engine, { restore = true } = {}) {
  if (!vaultStylePicker) return;
  vaultStylePicker.remove();
  vaultStylePicker = null;
  vaultStylePreview = null;
  if (restore) syncVault(engine, { force: true });
}

function vaultArtForNow() {
  const id = vaultStylePreview != null ? vaultStylePreview : (vault?.style || '');
  return hallVaultArt(id);
}

function openVaultStylePicker(engine) {
  if (!vault?.spr || vault.spr.destroyed || typeof document === 'undefined') return false;
  if (!engine.query?.('hallCanDecorate', engine)) {
    say(engine, HALL_TEXT.decorateNot);
    return false;
  }
  // #1550: the picker is an .hx-win, whose sheet only the bank window, the Groups window and a crest chat
  // circle loaded: online, a decorator who had not opened the bank got an unstyled box under the canvas.
  ensureCss();
  closeWin(engine);
  closeVaultStylePicker(engine, { restore: false });
  const saved = vault.style || '';
  let picked = saved;
  vaultStylePreview = picked;

  const box = el('section', { class: 'hx-win hx-vault-style', role: 'dialog', 'aria-label': HALL_TEXT.vaultStyleVerb, 'data-hx-vault-style-picker': '' });
  const closeBtn = btn('×', { class: 'hx-x', 'aria-label': 'Close' }, () => closeVaultStylePicker(engine));
  const title = el('h2', {}, HALL_TEXT.vaultStyleVerb);
  const sub = el('p', { class: 'hx-sub' }, 'Choose a look for your group bank vault. Free for hall decorators.');
  const grid = el('div', { class: 'hx-vault-grid', style: 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:10px 0 14px;' });
  const cards = new Map();
  const mark = () => {
    for (const [id, node] of cards) {
      const active = id === picked;
      node.setAttribute('aria-pressed', String(active));
      node.style.borderColor = active ? 'var(--accent)' : 'var(--border)';
      node.style.background = active ? 'var(--accent-soft)' : 'var(--surface-bright)';
    }
  };
  for (const st of HALL_VAULT_STYLES) {
    const card = el('button', {
      type: 'button',
      class: 'hx-vault-card',
      'data-hx-vault-style': st.id || 'default',
      style: 'display:grid;place-items:center;gap:6px;padding:10px 8px;border:2px solid var(--border);border-radius:10px;background:var(--surface-bright);cursor:pointer;text-align:center;',
    });
    const img = el('img', { src: st.art, alt: '', width: '72', height: '77', style: 'object-fit:contain;pointer-events:none;' });
    const lbl = el('span', { style: 'font-size:12px;font-weight:700;color:var(--text);line-height:1.25;' }, st.label);
    card.append(img, lbl);
    card.addEventListener('click', () => {
      picked = st.id;
      vaultStylePreview = picked;
      syncVault(engine, { force: true });
      mark();
    });
    cards.set(st.id, card);
    grid.append(card);
  }
  mark();
  const acts = el('div', { style: 'display:flex;justify-content:flex-end;gap:8px;' });
  const cancelBtn = btn('Cancel', { class: 'hx-btn' }, () => closeVaultStylePicker(engine));
  const saveBtn = btn('Save style', { class: 'hx-btn hx-primary is-primary', 'data-hx-vault-style-save': '' }, async () => {
    saveBtn.disabled = true;
    const ok = await engine.query?.('hallSaveVaultStyle', picked, engine);
    if (ok) {
      if (vault) vault.style = picked;
      closeVaultStylePicker(engine, { restore: false });
      syncVault(engine, { force: true });
    } else {
      saveBtn.disabled = false;
    }
  });
  acts.append(cancelBtn, saveBtn);
  box.append(closeBtn, title, sub, grid, acts);
  (document.getElementById('game-root') || document.body).append(box);
  vaultStylePicker = box;
  return true;
}

function syncVault(engine, { force = false } = {}) {
  if (!vault?.spr || vault.spr.destroyed) return;
  const open = Boolean(win && win.tab === 'bank' && (!vault.gid || win.gid === vault.gid));
  const art = vaultArtForNow();
  if (!force && vault.open === open && vault.drawnStyle === art.id) return;
  vault.open = open;
  vault.drawnStyle = art.id;
  const spr = vault.spr;
  spr.texture = textureFromUrl(open ? art.open : art.art);
  const size = () => {
    if (spr.destroyed) return;
    spr.width = art.w;
    spr.height = art.h;
  };
  size();
  if (spr.texture?.source && !isLoaded(spr.texture.source)) onLoaded(spr.texture.source, size);
  engine?.setData?.('hallVault', open ? 'open' : 'closed');
  engine?.setData?.('hallVaultStyle', art.id || 'default');
}

async function reload(engine) {
  if (!win) return;
  const gid = win.gid;
  try {
    await loadView(engine, gid);
  } catch (err) {
    if (win?.gid === gid) Object.assign(win, { say: err?.message || T.offline, tone: 'bad' });
  }
  if (win?.gid === gid) drawWin(engine);
  rerenderGroups?.();
}

function drawWin(engine) {
  if (!win) return;
  const v = views.get(win.gid);
  const nodes = [btn('×', { class: 'hx-x', 'aria-label': 'Close', 'data-hx-close': '' }, () => closeWin(engine))];
  const head = el('h2', {}, '');
  const c = crests.get(win.gid);
  const cn = c ? crestNode(c, 34, v?.group?.name || '') : null;
  if (cn) head.append(cn);
  head.append(document.createTextNode(v?.group?.name || '…'));
  nodes.push(head);
  const tabs = el('div', { class: 'hx-tabs', role: 'tablist' });
  for (const [key, label] of [['bank', T.bank], ['hopper', T.hopper], ['crest', T.crest], ['card', T.card]]) {
    const b = btn(label, { role: 'tab', 'aria-selected': String(win.tab === key), 'data-hx-tab': key }, () => {
      win.tab = key;
      win.say = '';
      engine.setData?.('hallExtras', `open:${key}`);
      drawWin(engine);
    });
    tabs.append(b);
  }
  nodes.push(tabs);
  if (win.say) nodes.push(el('p', { class: win.tone === 'bad' ? 'hx-say' : 'hx-ok', 'data-hx-say': '', role: 'status' }, win.say));
  if (!v) nodes.push(el('p', { class: 'hx-note' }, 'Loading…'));
  else if (win.tab === 'bank') nodes.push(...bankNodes(engine, v));
  else if (win.tab === 'hopper') nodes.push(...hopperNodes(engine, v));
  else if (win.tab === 'crest') nodes.push(...crestNodes(engine, v));
  else nodes.push(...cardNodes(engine, v));
  win.node.replaceChildren(...nodes);
  syncVault(engine);
}

function answer(engine, out, okText) {
  if (!win) return;
  if (out?.status === 'refused') Object.assign(win, { say: out.text || T.offline, tone: 'bad' });
  else Object.assign(win, { say: okText, tone: 'ok' });
}

async function act(engine, work, okText) {
  if (!win || win.busy) return;
  win.busy = true;
  drawWin(engine);
  try {
    const out = await work();
    applyReceipt(engine, out);
    if (out?.status === 'settled' && out?.mode === 'cabinet') {
      engine.query?.('hallCabinetChanged', win?.gid, Array.isArray(out.cabinet) ? out.cabinet : null, engine);
    }
    answer(engine, out, typeof okText === 'function' ? okText(out) : okText);
  } catch (err) {
    if (win) Object.assign(win, { say: err?.message || T.offline, tone: 'bad' });
  }
  if (win) win.busy = false;
  await reload(engine);
}

/* The bank */

function bankNodes(engine, v) {
  if (!v.member || !v.bank) return [el('p', { class: 'hx-note' }, T.member)];
  const b = v.bank;
  const gid = win.gid;
  const out = [el('p', { class: 'hx-balance', 'data-hx-balance': String(b.balance) }, T.balance(b.balance))];
  // Put in: your own currants, your action.
  const purse = Number(engine.pc?.currants) || 0;
  const dep = el('input', { type: 'number', min: '1', step: '1', max: String(Math.max(1, purse)), placeholder: 'Currants', 'aria-label': T.depositTitle, 'data-hx-deposit-n': '' });
  const depRow = el('div', { class: 'hx-row' });
  depRow.append(dep, btn(T.deposit, { 'data-hx-deposit': '' }, () => {
    const n = parseAmount(dep.value);
    if (!n) return answer(engine, { status: 'refused', text: 'Put in a whole number of currants.' });
    act(engine, () => siteOf(engine).deposit(gid, { op: extrasOp('hbk'), n }), (o) => `You put ${Number(o?.n || n).toLocaleString('en-US')} currants in.`);
  }, { primary: true, disabled: win.busy }));
  out.push(el('h3', {}, T.depositTitle), el('p', { class: 'hx-note' }, `You have ${purse.toLocaleString('en-US')} currants.`), depRow);
  // Take out: the founder and officers, with a reason every member reads.
  out.push(el('h3', {}, T.withdrawTitle));
  if (b.mayWithdraw || mayWithdraw(v.role)) {
    const n = el('input', { type: 'number', min: '1', step: '1', max: String(Math.max(1, b.balance)), placeholder: 'Currants', 'aria-label': T.withdrawTitle, 'data-hx-withdraw-n': '' });
    const why = el('input', { type: 'text', maxlength: '80', placeholder: T.why, 'aria-label': T.why, 'data-hx-why': '' });
    const row = el('div', { class: 'hx-row' });
    row.append(n, why, btn(T.withdraw, { 'data-hx-withdraw': '' }, () => {
      const k = parseAmount(n.value);
      if (!k) return answer(engine, { status: 'refused', text: 'Take out a whole number of currants.' });
      if (!cleanWhy(why.value)) return answer(engine, { status: 'refused', text: 'Say what the currants are for: every member sees it.' });
      act(engine, () => siteOf(engine).withdraw(gid, { op: extrasOp('hbk'), n: k, why: cleanWhy(why.value) }), (o) => `You took ${Number(o?.n || k).toLocaleString('en-US')} currants out.`);
    }, { disabled: win.busy }));
    out.push(row, el('p', { class: 'hx-note' }, T.whyHint));
  } else out.push(el('p', { class: 'hx-note', 'data-hx-only-leads': '' }, T.onlyLeads));
  out.push(el('h3', {}, T.ledger));
  const ul = el('ul', { 'data-hx-ledger': '' });
  if (!b.log?.length) ul.append(el('li', { class: 'hx-note' }, T.ledgerEmpty));
  for (const l of b.log || []) {
    const li = el('li', { 'data-hx-line': l.kind });
    li.append(el('span', { class: 'hx-grow' }, T.line(l)), el('span', { class: 'hx-note' }, `${Number(l.balance).toLocaleString('en-US')}`));
    li.title = `${new Date(Number(l.at) || Date.now()).toLocaleString('en-US')}. ${T.after(l.balance)}`;
    ul.append(li);
  }
  out.push(ul);
  return out;
}

/* The hopper */

function hopperNodes(engine, v) {
  if (!v.member) return [el('p', { class: 'hx-note' }, T.member)];
  if (!v.pool) return [el('p', { class: 'hx-note' }, T.noHall)];
  const p = v.pool;
  const gid = win.gid;
  const out = [
    el('p', { class: 'hx-note', 'data-hx-hopper-hint': '' }, T.hopperHint),
    el('p', { 'data-hx-rule': '' }, v.rule || POOL_RULE),
  ];
  // Where batches go: the founder and officers choose.
  const modeRow = el('div', { class: 'hx-row' });
  modeRow.append(el('span', {}, `${T.modeLabel}:`));
  if (v.lead) {
    const sel = el('select', { 'data-hx-mode': '', 'aria-label': T.modeLabel });
    for (const [m, label] of [['split', T.modeSplit], ['cabinet', T.modeCabinet]]) {
      const o = el('option', { value: m }, label);
      if (p.mode === m) o.selected = true;
      sel.append(o);
    }
    sel.addEventListener('change', () => act(engine, () => siteOf(engine).mode(gid, sel.value), 'Saved.'));
    modeRow.append(sel);
  } else modeRow.append(el('b', {}, p.mode === 'cabinet' ? T.modeCabinet : T.modeSplit));
  out.push(modeRow);
  // What's in it.
  out.push(el('h3', {}, 'In the hopper'));
  const ul = el('ul', { 'data-hx-hopper': '' });
  if (!p.hopper.length) ul.append(el('li', { class: 'hx-note' }, T.hopperEmpty));
  for (const h of p.hopper) {
    const li = el('li', { 'data-hx-held': h.class });
    li.append(el('img', { src: itemIcon(h.class === FUEL ? FUEL_CELL : h.class), alt: '' }));
    li.append(el('span', { class: 'hx-grow' }, h.class === FUEL ? T.fuelUnits(h.n) : `${h.n} ${plural(h.class, h.n)}`));
    if (h.mine) li.append(el('span', { class: 'hx-note' }, T.mine(h.class === FUEL ? `${h.mine} fuel` : h.mine)));
    const back = h.class === FUEL ? Math.floor(h.mine / FUEL_PER_CELL) : h.mine;
    if (back > 0) {
      const cls = h.class === FUEL ? FUEL_CELL : h.class;
      const n = el('input', { type: 'number', min: '1', max: String(back), step: '1', value: String(back), 'data-hx-take-num': h.class, 'aria-label': `How many ${plural(cls, 2)} to take back` });
      li.append(n, btn(T.takeBack, { 'data-hx-take': h.class }, () => {
        const k = parseAmount(n.value, back);
        if (!k) return answer(engine, { status: 'refused', text: 'Only what you put in, and is still there, can come back to you.' });
        act(engine, () => siteOf(engine).take(gid, { op: extrasOp('hpl'), class: cls, n: k }), `${k} ${plural(cls, k)} back in your pack.`);
      }, { disabled: win.busy }));
    }
    ul.append(li);
  }
  out.push(ul);
  // Put in from your pack.
  const recipes = hopperRecipes(RECIPE_CATALOG);
  const fit = hopperClasses(recipes).filter((c) => Math.min(countItem(engine.inv || {}, c), keptLeaves(c)) > 0);
  out.push(el('h3', {}, 'Put in from your pack'));
  if (!fit.length) out.push(el('p', { class: 'hx-note' }, 'Nothing in your pack goes in the hopper.'));
  const putList = el('ul', { 'data-hx-puts': '' });
  for (const cls of fit) {
    const have = Math.min(countItem(engine.inv, cls), keptLeaves(cls));
    const li = el('li', { 'data-hx-put-row': cls });
    const n = el('input', { type: 'number', min: '1', max: String(have), step: '1', value: String(have), 'aria-label': `How many ${plural(cls, 2)}` });
    li.append(el('img', { src: itemIcon(cls), alt: '' }), el('span', { class: 'hx-grow' }, `${labelOf(cls)} (${have})`), n, btn(T.put, { 'data-hx-put': cls }, () => {
      const k = parseAmount(n.value, have);
      if (!k) return answer(engine, { status: 'refused', text: "You don't have that many." });
      act(engine, () => siteOf(engine).put(gid, { op: extrasOp('hpl'), class: cls, n: k }), `${k} ${plural(cls, k)} in the hopper.`);
    }, { disabled: win.busy }));
    putList.append(li);
  }
  out.push(putList);
  // Run a machine from it.
  out.push(el('h3', {}, 'Make from it'));
  const runs = el('ul', { 'data-hx-recipes': '' });
  for (const r of recipes) {
    const can = hopperCanMake(r, p.hopper);
    const li = el('li', { 'data-hx-recipe': r.key });
    const needs = Object.entries(r.in).map(([c, q]) => `${q} ${plural(c, q)}`).join(', ');
    li.append(el('img', { src: itemIcon(Object.keys(r.out)[0] || r.key), alt: '' }), el('span', { class: 'hx-grow' }, `${machineLabel(r.machine)}: ${r.name} (${needs}, ${Math.max(1, r.fuel)} fuel)`));
    const q = el('input', { type: 'number', min: '1', max: String(Math.max(1, can)), step: '1', value: String(Math.max(1, Math.min(can, 5))), 'aria-label': `How many ${r.name}` });
    li.append(q, btn(T.run, { 'data-hx-run': r.key }, () => {
      const k = parseAmount(q.value, r.limit);
      act(engine, () => siteOf(engine).run(gid, { op: extrasOp('hpl'), machine: r.machine, recipe: r.key, qty: k }), (o) => (o?.mode === 'cabinet' ? `Made ${k}: into the group cabinet.` : `Made ${k}: shared by who filled the hopper, by mail.`));
    }, { disabled: win.busy || can < 1 }));
    runs.append(li);
  }
  out.push(runs);
  // Who filled it, and the batches.
  out.push(el('h3', {}, T.shares));
  const sh = el('ul', { 'data-hx-shares': '' });
  if (!p.shares.length) sh.append(el('li', { class: 'hx-note' }, '—'));
  for (const s of p.shares) sh.append(el('li', {}, `${s.name}: ${s.pct}% (${Number(s.value).toLocaleString('en-US')} currants' worth)`));
  out.push(sh);
  if (p.runs?.length) {
    out.push(el('h3', {}, T.runs));
    const rl = el('ul', { 'data-hx-runs': '' });
    for (const r of p.runs) rl.append(el('li', {}, T.runLine(r)));
    out.push(rl);
  }
  return out;
}

/* The crest */

function crestNodes(engine, v) {
  const gid = win.gid;
  const now = normalizeCrest(v.crest);
  const out = [];
  if (!v.lead) {
    out.push(now ? el('div', { class: 'hx-preview' }) : el('p', { class: 'hx-note' }, T.crestNone));
    if (now) out[0].append(crestNode(now, 120, v.group?.name));
    out.push(el('p', { class: 'hx-note' }, "The group's administrator and officers choose its crest."));
    return out;
  }
  win.draft ||= { ...(now || DEFAULT_CREST) };
  const d = win.draft;
  const redraw = () => drawWin(engine);
  const preview = el('div', { class: 'hx-preview', 'data-hx-preview': '' });
  const pn = crestNode(d, 120, v.group?.name);
  if (pn) preview.append(pn);
  out.push(preview);
  const pick = (title, items, key) => {
    out.push(el('h3', {}, title));
    const row = el('div', { class: 'hx-picks', role: 'group', 'aria-label': title });
    for (const it of items) {
      const b = el('button', { type: 'button', 'aria-pressed': String((d[key] ?? '') === it.value), title: it.label, 'aria-label': it.label, [`data-hx-${key}`]: it.value });
      b.append(it.node());
      b.addEventListener('click', () => {
        d[key] = it.value;
        // One colour for both would hide the symbol: the other one moves.
        // (The banner's cloth may be any colour: the crest's rim stands between them.)
        if (key === 'field' && d.charge === d.field) d.charge = d.field === 'cream' ? 'ink' : 'cream';
        if (key === 'charge' && d.charge === d.field) d.field = d.charge === 'ink' ? 'cream' : 'ink';
        redraw();
      });
      row.append(b);
    }
    out.push(row);
  };
  // Each shield as it would be, in the draft's colours, without a symbol.
  const shapeSvg = (s) => () => {
    const span = el('span');
    span.innerHTML = crestSvg({ ...d, shape: s, symbol: '' }, { size: 36 });
    return span.firstChild || el('span', { class: 'hx-sym' });
  };
  pick(T.shape, CREST_SHAPES.map((s) => ({ value: s, label: CREST_SHAPE_LABELS[s], node: shapeSvg(s) })), 'shape');
  pick(T.symbol, ['', ...CREST_SYMBOLS].map((s) => ({ value: s, label: crestSymbolLabel(s), node: () => (s ? el('img', { class: 'hx-sym', src: crestSymbolUrl(s), alt: '' }) : el('span', { class: 'hx-sym' }, '∅')) })), 'symbol');
  const swatch = (c) => () => {
    const s = el('span', { class: 'hx-swatch' });
    s.style.background = c.hex;
    return s;
  };
  pick(T.field, CREST_COLOURS.map((c) => ({ value: c.key, label: c.label, node: swatch(c) })), 'field');
  pick(T.charge, CREST_COLOURS.map((c) => ({ value: c.key, label: c.label, node: swatch(c) })), 'charge');
  pick(T.cloth, CLOTH_COLOURS.map((c) => ({ value: c.key, label: c.label, node: swatch(c) })), 'cloth');
  const row = el('div', { class: 'hx-row' });
  row.append(
    btn(T.save, { 'data-hx-crest-save': '' }, () => act(engine, async () => {
      const a = await siteOf(engine).crest(gid, crestToSend(d));
      crests.set(gid, normalizeCrest(a?.crest));
      win.draft = null;
      refreshSigns(engine);
      return a;
    }, 'The crest is up.'), { primary: true, disabled: win.busy }),
    btn(T.clear, { 'data-hx-crest-clear': '' }, () => act(engine, async () => {
      const a = await siteOf(engine).crest(gid, null);
      crests.set(gid, null);
      win.draft = null;
      refreshSigns(engine);
      return a;
    }, 'The crest is down.'), { disabled: win.busy || !now }),
  );
  out.push(row);
  return out;
}

/* The ID card */

let portrait = '';

/**
 * The card's frame (job 18 A, the 1.6 : 1 redraw of job 14 C; tools/hall-art2/built.json hall_id_card): 358 x 220
 * at 1x, drawn at that size (a little smaller on a narrow phone);
 * the member's picture in its window under the clip, the crest in its circle, name and title on its two
 * plates, and the day they joined under them. Rects [x, y, w, h] from the card's top-left.
 */
const CARD_ART = Object.freeze({
  url: 'assets/sprites/made/group-hall/hall_id_card@3x.webp',
  w: 358,
  h: 220,
  photo: Object.freeze([37, 44, 97, 120]),
  crest: Object.freeze([202, 27, 64, 64]),
  plates: Object.freeze([Object.freeze([156, 101, 167, 22]), Object.freeze([156, 132, 167, 22])]),
  since: Object.freeze([154, 160, 125, 28]),
});

/** An art URL with its content key (js/data-urls.js groddleDataUrl), as element.style takes it. */
const keyedArt = (url) => (typeof globalThis.groddleDataUrl === 'function' ? globalThis.groddleDataUrl(url) : url);

function cardNodes(engine, v) {
  if (!v.member || !v.card) return [el('p', { class: 'hx-note' }, T.member)];
  const c = v.card;
  const card = el('div', { class: 'hx-card', 'data-hx-card': '', 'data-art-slot': 'hall-id-card', role: 'group', 'aria-label': T.card });
  card.style.backgroundImage = `url("${keyedArt(CARD_ART.url)}")`;
  const at = (node, [x, y, w, h]) => {
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    node.style.width = `${w}px`;
    node.style.height = `${h}px`;
    return node;
  };
  const img = at(el('img', { class: 'hx-card-photo', alt: c.name, 'data-hx-portrait': '' }), CARD_ART.photo);
  if (portrait) img.src = portrait;
  else {
    Promise.resolve(engine.avatarPortrait?.()).then((url) => {
      if (url) {
        portrait = url;
        img.src = url;
      }
    }).catch(() => {});
  }
  const crest = crests.get(win.gid);
  const ring = at(el('span', { class: 'hx-card-crest' }), CARD_ART.crest);
  const cn = crest ? crestNode(crest, 54, v.group?.name) : null;
  if (cn) ring.append(cn);
  const group = v.group?.name || '';
  const nameText = c.name || '';
  const titleText = [c.title, group].filter(Boolean).join(', ');
  const name = at(el('span', { class: 'hx-card-plate', 'data-hx-card-name': '', title: nameText || undefined }), CARD_ART.plates[0]);
  name.append(el('span', { class: 'hx-card-plate-txt' }, nameText));
  const title = at(el('span', { class: 'hx-card-plate is-title', 'data-hx-card-title': '', title: titleText || undefined }), CARD_ART.plates[1]);
  title.append(el('span', { class: 'hx-card-plate-txt' }, titleText));
  const since = at(el('span', { class: 'hx-card-since', 'data-hx-card-since': '' }, sinceText(c.since) ? `${T.cardMember} ${sinceText(c.since)}` : ''), CARD_ART.since);
  card.append(img, ring, name, title, since);
  return [card];
}

/* ------------------------------------------------------------------ */
/* The world: the vault, the hopper, the crest on the sign             */
/* ------------------------------------------------------------------ */

let vault = null;
let hopper = null;
const signs = [];
const symbolImages = new Map();

function demoGroup(engine) {
  return demoPage(engine) ? HALL_DEMO_GROUP.id : 0;
}

/** The group owning hall `job` (the server's rows, your group list, or the demo's group). */
function groupOfJob(engine, job) {
  const d = demoGroup(engine);
  if (d) return d;
  return Number(hallOwnerOf(engine, job)?.group?.id) || 0;
}

function spawnThing(engine, art, x, y, classId, label, subtitle, state) {
  const { PIXI } = engine;
  const spr = new PIXI.Sprite(textureFromUrl(art.url));
  anchorBottomCentre(spr, 'deco');
  const size = () => {
    if (spr.destroyed) return;
    spr.width = art.w;
    spr.height = art.h;
  };
  size();
  if (spr.texture?.source && !isLoaded(spr.texture.source)) onLoaded(spr.texture.source, size);
  spr.x = x;
  spr.y = y;
  spr.zIndex = 5;
  spr.label = art.slot;
  spr._worldHitW = art.w + 20;
  spr._worldHitH = art.h + 20;
  engine.entityLayer.addChild(spr);
  return { spr, target: engine.register?.({ classId, featureId: HALL_EXTRAS_FEATURE_ID, label, subtitle, sprite: spr, state }) || null };
}

function spawnHopper(engine, street) {
  const job = hallSocialJob(machineRoomJob(street?.tsid));
  if (!job || !street?.bounds || !engine.entityLayer) return;
  const p = worldToScreen(street, HOPPER_WORLD_X, -130);
  const y = nearestSurfaceY(engine.platforms, p.x, p.y) ?? p.y;
  const gid = groupOfJob(engine, job);
  hopper = { job, gid, ...spawnThing(engine, HOPPER_ART, p.x, y, CLASS_HOPPER, T.hopper, T.hopperSub, { job }) };
  markStreetEntity(hopper.spr, 'fixture');
}

/** The lot's sign (street-jobs-feature spawnLot): the owning group's crest beside its name. */
function signCrest(engine, { group, job, x, y, w = 0, z = 0, at = 'beside', size = 29 } = {}) {
  // The sign names the group (street-jobs-feature's owner.group is its name): its id comes from the hall's row.
  const gid = Number(group?.id) || groupOfJob(engine, job);
  if (!gid || !engine.PIXI || !engine.entityLayer || typeof document === 'undefined') return false;
  // Beside a name plate (its left), or over a sign board (centred above it).
  const spot = { gid, x: at === 'over' ? x : x - w / 2 - 16, y: at === 'over' ? y : y + 2, z, size, sprite: null };
  signs.push(spot);
  const draw = () => drawSign(engine, spot);
  if (crests.has(gid)) draw();
  else wantCrests(engine, [gid], draw);
  return true;
}

/**
 * The crest drawn on a canvas at 3x (150 x 180, its 100:120 shape), its art (job 14: face, rim and symbol)
 * loaded first; `done(canvas)` once it is drawn. Nothing for no crest. The sign and the hall's banners share it.
 */
function crestCanvas(crest, done) {
  const urls = crestUrls(crest);
  if (!urls || typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  canvas.width = 150;
  canvas.height = 180;
  const want = Object.entries(urls).filter(([, u]) => u);
  const loaded = {};
  const put = () => {
    drawCrest(canvas, crest, loaded);
    done(canvas);
  };
  let left = want.length;
  if (!left) put();
  for (const [key, url] of want) {
    const have = symbolImages.get(url);
    const img = have || new Image();
    const one = () => {
      loaded[key] = img;
      left -= 1;
      if (!left) put();
    };
    if (have?.complete && have.naturalWidth) {
      one();
      continue;
    }
    if (!have) {
      symbolImages.set(url, img);
      img.src = url;
    }
    img.addEventListener('load', one, { once: true });
    img.addEventListener('error', () => {
      if (symbolImages.get(url) === img) symbolImages.delete(url);
      left -= 1;
      if (!left) put();
    }, { once: true });
  }
  return true;
}

function drawSign(engine, spot) {
  spot.sprite?.destroy?.();
  spot.sprite = null;
  const crest = crests.get(spot.gid);
  if (!engine.entityLayer) return;
  crestCanvas(crest, (canvas) => {
    if (spot.sprite) spot.sprite.destroy?.();
    if (!engine.entityLayer || engine.entityLayer.destroyed) return;
    const spr = new engine.PIXI.Sprite(engine.PIXI.Texture.from(canvas));
    spr.label = 'hall-sign-crest';
    spr.height = spot.size;
    spr.width = Math.round((spot.size * 100) / 120);
    spr.anchor?.set?.(0.5, 1);
    spr.x = spot.x;
    spr.y = spot.y;
    spr.zIndex = spot.z;
    engine.entityLayer.addChild(spr);
    spot.sprite = spr;
  });
}

/* ------------------------------------------------------------------ */
/* The crest on the hall's banners (#1129)                             */
/* ------------------------------------------------------------------ */

/** The Hall Banners standing in the room you are in: { gid, box, sprite } (box: the piece's own container). */
const banners = [];

/**
 * #1129: the hall room's Hall Banners wear the group's crest on their cloth (the sign's own drawing,
 * crestCanvas), as a child of each piece's box, so it stands, moves and darkens with it; it never flips
 * (a crest reads one way round). No crest yet: the plain banner.
 */
function bannerCrests(engine, gid, pieces = []) {
  banners.length = 0;
  if (!gid) return 0;
  for (const p of pieces || []) {
    if (p?.item?.classTsid !== BANNER_CREST.classTsid || !p.box || p.box.destroyed) continue;
    banners.push({ gid, box: p.box, sprite: null });
  }
  if (!banners.length) return 0;
  if (crests.has(gid)) refreshBanners(engine);
  else wantCrests(engine, [gid], () => refreshBanners(engine));
  return banners.length;
}

/** The art a cloth is dyed in, by its CLOTH_BOXES name. */
const CLOTH_ART = Object.freeze({
  banner: HALL_FURNITURE_DECOR[BANNER_CREST.classTsid].art.path,
  arch: HALL_SHRINE_DAIS_ART.url,
});
/** I406: '<art>:<colour key>' -> that art with its cloth dyed (a canvas), or a promise of it. */
const dyed = new Map();

function hasOpaquePixels(data) {
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
  return false;
}

function dyeImageToCanvas(source, cloth, name) {
  const w = Number(source?.naturalWidth || source?.width || 0);
  const h = Number(source?.naturalHeight || source?.height || 0);
  if (!(w > 0 && h > 0)) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(source, 0, 0);
  const px = g.getImageData(0, 0, w, h);
  if (!hasOpaquePixels(px.data)) return null;
  dyeCloth(px.data, w, crestHex(cloth), CLOTH_BOXES[name]);
  g.putImageData(px, 0, 0);
  return canvas;
}

function dyedArt(name, cloth, art = null) {
  const key = `${name}:${cloth}`;
  const have = dyed.get(key);
  if (have) return have;
  // The arch is a big picture and a street has one: only the colour in use is kept.
  if (name === 'arch') for (const k of [...dyed.keys()]) if (k.startsWith('arch:')) dyed.delete(k);
  // #2038: prefer the art's already-decoded texture source when available so we never race an
  // unguarded raw Image load or cache a blank canvas when switching fabric colour.
  const loadedRes = art?.texture?.source?.resource;
  if (loadedRes) {
    try {
      const immediate = dyeImageToCanvas(loadedRes, cloth, name);
      if (immediate) {
        dyed.set(key, immediate);
        return immediate;
      }
    } catch { /* fall through to fresh image load */ }
  }
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const fail = () => {
      if (dyed.get(key) === p) dyed.delete(key);
      resolve(null);
    };
    img.addEventListener('load', async () => {
      try {
        if (typeof img.decode === 'function') await img.decode().catch(() => {});
        const canvas = dyeImageToCanvas(img, cloth, name);
        if (!canvas) return fail();
        if (dyed.get(key) === p) dyed.set(key, canvas);
        resolve(canvas);
      } catch {
        fail();
      }
    }, { once: true });
    img.addEventListener('error', fail, { once: true });
    const rawPath = CLOTH_ART[name];
    img.src = typeof globalThis.groddleDataUrl === 'function' ? globalThis.groddleDataUrl(rawPath) : rawPath;
  });
  dyed.set(key, p);
  return p;
}

function makeCanvasTexture(PIXI, canvas, resolution = 1) {
  if (typeof PIXI?.CanvasSource === 'function' && typeof PIXI?.Texture === 'function') {
    const source = new PIXI.CanvasSource({ resource: canvas, resolution, scaleMode: 'linear', autoGarbageCollect: true });
    return new PIXI.Texture({ source });
  }
  return PIXI.Texture.from(canvas);
}

/**
 * I406 (ours): the banner's cloth in the colour the group chose: its own art dyed (dyeCloth), standing where the
 * piece's art stands (as a lamp's lit frame does, homes-feature.js), under the crest. White: the art as it is.
 */
async function drawCloth(engine, spot) {
  const cloth = crests.get(spot.gid)?.cloth || '';
  spot.want = cloth;
  if (spot.dyed) {
    const owned = spot.dyed._ownedClothTex === true;
    spot.dyed.destroy?.(owned ? { texture: true, textureSource: true } : undefined);
    spot.dyed = null;
  }
  const art = spot.box?.art;
  if (art) {
    art.renderable = true;
    if (art.drawnBy === 'hall-banner-cloth') art.drawnBy = '';
  }
  if (!cloth || !art) return;
  const canvas = await dyedArt('banner', cloth, art);
  if (!canvas || spot.want !== cloth || spot.dyed || !spot.box || spot.box.destroyed || art.destroyed || !engine.PIXI) return;
  const { w } = HALL_FURNITURE_DECOR[BANNER_CREST.classTsid].art;
  const res = canvas.width > 0 && w > 0 ? canvas.width / w : 1;
  const owned = typeof engine.PIXI?.CanvasSource === 'function';
  const tex = makeCanvasTexture(engine.PIXI, canvas, res);
  const spr = new engine.PIXI.Sprite(tex);
  spr._ownedClothTex = owned;
  spr.label = 'hall-banner-cloth';
  spr.anchor?.set?.(0.5, 1);
  if (owned) spr.scale.set(art.scale.x, art.scale.y);
  else spr.scale.set((art.scale.x * w) / canvas.width, (art.scale.y * w) / canvas.width);
  spr.x = art.x;
  spr.y = art.y;
  spot.box.addChildAt(spr, spot.box.getChildIndex(art) + 1);
  art.renderable = false;
  art.drawnBy = 'hall-banner-cloth';
  spot.dyed = spr;
}

function drawBanner(engine, spot) {
  spot.sprite?.destroy?.();
  spot.sprite = null;
  drawCloth(engine, spot);
  crestCanvas(crests.get(spot.gid), (canvas) => {
    if (spot.sprite) spot.sprite.destroy?.();
    if (!spot.box || spot.box.destroyed || !engine.PIXI) return;
    const spr = new engine.PIXI.Sprite(engine.PIXI.Texture.from(canvas));
    spr.label = 'hall-banner-crest';
    spr.anchor?.set?.(0.5, 0.5);
    spr.height = BANNER_CREST.h;
    spr.width = Math.round((BANNER_CREST.h * 100) / 120);
    spr.x = BANNER_CREST.cx;
    spr.y = -BANNER_CREST.cy;
    spot.box.addChild(spr);
    spot.sprite = spr;
  });
}

/** #2035: the shrine's arches on the street you are in: { gid, spr, plain, want, tex } (`plain` its art as it is). */
const arches = [];

/**
 * #2035 (ours): the two pennants on a Group Hall's shrine arch in the group's banner cloth, dyed in the arch's own art. White: the art as it is.
 */
async function drawArch(engine, spot) {
  const { spr } = spot;
  const cloth = crests.get(spot.gid)?.cloth || '';
  if (!spr || spr.destroyed || spot.want === cloth) return;
  spot.want = cloth;
  const canvas = cloth ? await dyedArt('arch', cloth, { texture: spot.plain }) : null;
  if (spr.destroyed || spot.want !== cloth || !engine.PIXI) return;
  // Not dyed (its picture did not load): asked again at the next word of the crest.
  if (cloth && !canvas) spot.want = null;
  const old = spot.tex;
  // As big as the art itself, so the sprite's own scale still holds.
  spot.tex = canvas ? makeCanvasTexture(engine.PIXI, canvas, canvas.width / HALL_SHRINE_DAIS_ART.w) : null;
  spr.texture = spot.tex || spot.plain;
  old?.destroy?.(true);
}

/** The arch `spr` of hall `job`'s shrine: true once its group is known (its cloth follows the crest from then on). */
function archCloth(engine, { job, spr } = {}) {
  const gid = groupOfJob(engine, job);
  if (!gid || !spr || spr.destroyed || typeof document === 'undefined') return false;
  const spot = { gid, spr, plain: spr.texture, want: '', tex: null };
  arches.push(spot);
  spr.on?.('destroyed', () => {
    spot.tex?.destroy?.(true);
    spot.tex = null;
  });
  if (crests.has(gid)) drawArch(engine, spot);
  else wantCrests(engine, [gid], () => drawArch(engine, spot));
  return true;
}

function refreshBanners(engine) {
  for (const b of banners) drawBanner(engine, b);
}

function refreshSigns(engine) {
  for (const s of signs) if (!s.sprite || !s.sprite.destroyed) drawSign(engine, s);
  refreshBanners(engine);
  for (const a of arches) drawArch(engine, a);
}

/* ------------------------------------------------------------------ */
/* The realtime server's word                                          */
/* ------------------------------------------------------------------ */

let bound = null;
function bind(engine) {
  const c = clientOf(engine);
  if (!c || bound === c) return;
  bound = c;
  c.on?.('msg:hall_extra', (m) => {
    const gid = Number(m?.group) || 0;
    if (m?.kind === 'crest') {
      crests.delete(gid);
      crestAsked.delete(gid);
      wantCrests(engine, [gid], () => { refreshSigns(engine); rerenderGroups?.(); });
    }
    if (win?.gid === gid) reload(engine);
    else views.delete(gid);
  });
}

/* ------------------------------------------------------------------ */
/* The demo's start                                                    */
/* ------------------------------------------------------------------ */

let demoOpened = false;
function runDemo(engine) {
  const d = hallDemo();
  if (demoOpened || !d?.extras || !engine.player || engine.started === false) return;
  const want = d.extras === 'bank' ? 'room' : d.extras === 'pool' ? 'machine' : 'lot';
  if (want === 'room' && !vault) return;
  if (want === 'machine' && !hopper) return;
  if (want === 'lot' && !signs.length) return;
  demoOpened = true;
  openGroupWindow(engine, HALL_DEMO_GROUP.id, d.extras === 'pool' ? 'hopper' : d.extras === 'crest' ? 'crest' : 'bank');
}

/* ------------------------------------------------------------------ */
/* The feature                                                         */
/* ------------------------------------------------------------------ */

// Group chats' circles show the group's crest (social-drawer chatAvatar).
setChatAvatarHook((t, cls) => {
  const m = /^group:(\d+)$/.exec(String(t?.id || ''));
  if (!m || !hallExtrasOn() || typeof document === 'undefined') return null;
  const crest = crests.get(Number(m[1]));
  if (!crest) return null;
  ensureCss();
  const span = el('span', { class: `social-av ${cls} hx-chat-crest`, 'aria-hidden': 'true', 'data-hx-chat-crest': m[1] });
  span.innerHTML = crestSvg(crest, { size: 26 });
  return span;
});

export const hallExtrasFeature = {
  id: HALL_EXTRAS_FEATURE_ID,

  onStreetEnter(street, engine) {
    // The lot's sign may be drawn before this (street-jobs-feature runs first): signs are cleared on leaving only.
    hopper = null;
    if (!extrasOn(engine)) return;
    spawnHopper(engine, street);
  },

  onStreetClear(engine) {
    closeVaultStylePicker(engine, { restore: false });
    vault = null;
    hopper = null;
    signs.length = 0;
    banners.length = 0;
    arches.length = 0;
  },

  onTick(dtMs, now, engine) {
    if (!hallLive(engine)) return;
    bind(engine);
    if (!extrasOn(engine)) return;
    if (demoPage(engine)) runDemo(engine);
    // Group chats: their crests, asked once.
    const groups = demoPage(engine) ? [HALL_DEMO_GROUP.id] : (engine.query?.('myGroupList', engine) || []).map((g) => g.id);
    if (groups.length) wantCrests(engine, groups);
  },

  verbsFor(target, engine) {
    if (target.classId !== CLASS_VAULT && target.classId !== CLASS_HOPPER) return null;
    const on = online(engine);
    const vaultish = target.classId === CLASS_VAULT;
    const out = [{ id: vaultish ? 'hx_vault_open' : 'hx_hopper_open', label: vaultish ? T.openVault : T.openHopper, enabled: on, reason: on ? '' : T.offline, tooltip: vaultish ? T.vault : T.hopperSub, durationMs: 0, primary: true }];
    if (vaultish && engine.query?.('hallCanDecorate', engine)) {
      out.push({ id: 'hx_vault_style', label: HALL_TEXT.vaultStyleVerb, enabled: on, reason: on ? '' : T.offline, tooltip: 'Pick a style for the group vault', durationMs: 0 });
    }
    return out;
  },

  runVerb(target, verbId, engine) {
    if (target.classId === CLASS_VAULT) {
      if (verbId === 'hx_vault_style') return openVaultStylePicker(engine);
      return openGroupWindow(engine, target.state?.gid || vault?.gid, 'bank');
    }
    if (target.classId === CLASS_HOPPER) {
      const gid = hopper?.gid || groupOfJob(engine, target.state?.job);
      return gid ? openGroupWindow(engine, gid, 'hopper') : false;
    }
    return false;
  },

  /** A shop box's stocker chooses where its takings go (the box's own verbs are group-hall-social-feature's). */
  extraVerbs(target, engine) {
    if (target?.classId !== CLASS_BOX || !extrasOn(engine)) return null;
    const row = engine.query?.('hallShopBox', target.state?.uid);
    const b = row?.box;
    // I447: a box given away takes no currants.
    if (!b?.mine || !b.stocker || b.free) return null;
    const bank = b.pays === 'bank';
    return [{ id: 'hx_pays', label: bank ? T.paysStocker : T.paysBank, enabled: online(engine), tooltip: `${T.pays}: ${bank ? T.paysBank : T.paysStocker}`, durationMs: 0 }];
  },

  /** #1130: null for every other verb. A false here is a final answer (feature-host first()) and hid street-objects' ask. */
  runVerbOverride(target, verbId, engine) {
    if (verbId !== 'hx_pays') return null;
    payTo(engine, target);
    return true;
  },

  /**
   * The hall room (group-hall-social-feature showRoom): the vault. #1134 / #1168: against the back wall
   * (hallVaultX: lane hallfixtures, its default left of the cabinet or where Decorate moved it; hallVaultY: its
   * feet on the cabinet's floor line), drawn with the cabinet behind the furniture and the avatars (HALL_VAULT.z).
   */
  hallRoomShown({ job, group, groundY, width = 1500, decor = null, pieces = [], library = false } = {}, engine) {
    if (!extrasOn(engine) || !engine?.entityLayer) return null;
    const gid = Number(group) || groupOfJob(engine, job);
    // #1129: the group's crest on the room's Hall Banners (I660: and on one standing in the Library).
    bannerCrests(engine, gid, pieces);
    // Lane library408: the Library's reading room keeps no vault.
    if (library) return null;
    const styleId = hallVaultStyle(decor);
    const art = hallVaultArt(styleId);
    const spec = { ...VAULT_ART, url: art.art, open: art.open, w: art.w, h: art.h };
    vault = { job, gid, open: null, style: styleId, drawnStyle: null, ...spawnThing(engine, spec, hallVaultX(width, decor), hallVaultY(groundY), CLASS_VAULT, T.vault, T.vaultSub(views.get(gid)?.group?.name || 'The group'), { job, gid }) };
    vault.spr.zIndex = HALL_VAULT.z;
    syncVault(engine, { force: true });
    return null;
  },

  /** #1333 / #1335 (Job 33): open the Group Hall Vault style picker (also callable from Decorate). */
  openHallVaultStyle(engine) {
    return openVaultStylePicker(engine);
  },

  /** #1333 / #1335 (Job 33): sync the Group Hall Vault sprite when its saved style changes. */
  hallVaultStyleChanged(styleId, engine) {
    if (!vault) return null;
    vault.style = hallVaultStyle({ vaultStyle: styleId });
    syncVault(engine, { force: true });
    return true;
  },

  /** Lane hallfixtures: the vault's sprite in the Hall Room, for Decorate's drag (group-hall-social-feature), or null. */
  hallVaultView() {
    return vault?.spr && !vault.spr.destroyed ? vault.spr : null;
  },

  /**
   * The hall's sign (street-jobs-feature spawnLot) and the shrine dais's medallion: the owning group's
   * crest. True once it is placed (asked for, when the crests are still loading); null while stage 3 is
   * off or the hall's group is not known yet, so the dais asks again.
   */
  hallSignShown(args = {}, engine) {
    return extrasOn(engine) && signCrest(engine, args) ? true : null;
  },

  /** #2035: the shrine's arch is drawn (group-hall-shrine-feature): its pennants in the group's cloth; null as hallSignShown's. */
  hallArchShown(args = {}, engine) {
    return extrasOn(engine) && archCloth(engine, args) ? true : null;
  },

  /** The Groups window's row picture: the group's crest when it has one. */
  groupPic(g, engine) {
    if (!extrasOn(engine) || typeof document === 'undefined') return null;
    const gid = Number(g?.id) || 0;
    if (!crests.has(gid)) {
      wantCrests(engine, [gid], redrawGroupsSoon);
      return null;
    }
    const crest = crests.get(gid);
    if (!crest) return null;
    ensureCss();
    const tile = el('span', { class: 'sw-tile hx-tile', 'aria-hidden': 'true', 'data-hx-group-crest': String(gid) });
    tile.innerHTML = crestSvg(crest, { size: 34 });
    return tile;
  },

  /**
   * Under your group's row in the Groups window: its crest beside the members, the bank's balance and
   * last lines, and the ways into the bank, the hopper, the crest and your ID card.
   */
  groupExtrasSection({ group, rerender } = {}, engine) {
    if (!extrasOn(engine) || typeof document === 'undefined' || !group) return null;
    rerenderGroups = rerender || rerenderGroups;
    ensureCss();
    const gid = Number(group.id);
    const v = views.get(gid);
    if (!v) {
      if (!viewsLoading.has(gid)) {
        viewsLoading.set(gid, loadView(engine, gid).then(redrawGroupsSoon).catch(() => {}).finally(() => viewsLoading.delete(gid)));
      }
      return null;
    }
    const strip = el('div', { class: 'hx-strip', 'data-hx-strip': String(gid) });
    const cn = crests.get(gid) ? crestNode(crests.get(gid), 30, v.group?.name) : null;
    if (cn) strip.append(cn);
    if (v.bank) strip.append(el('b', { class: 'hx-strip-balance', 'data-hx-strip-balance': String(v.bank.balance) }, `${T.bank}: ${T.balance(v.bank.balance)}`));
    // hallux #4: the window's own buttons; the hopper only once the group owns a hall (it stands in the hall).
    const sw = (label, attrs, run) => {
      const b = btn(label, attrs, run);
      b.className = 'sw-btn is-quiet';
      return b;
    };
    const row = el('div', { class: 'hx-strip-btns' });
    row.append(sw(T.bank, { 'data-hx-open-bank': String(gid) }, () => openGroupWindow(engine, gid, 'bank')));
    if (group.hall) row.append(sw(T.hopper, { 'data-hx-open-hopper': String(gid) }, () => openGroupWindow(engine, gid, 'hopper')));
    row.append(
      sw(T.crest, { 'data-hx-open-crest': String(gid) }, () => openGroupWindow(engine, gid, 'crest')),
      sw(T.card, { 'data-hx-open-card': String(gid) }, () => openGroupWindow(engine, gid, 'card')),
    );
    strip.append(row);
    if (v.bank?.log?.length) {
      const ul = el('ul');
      for (const l of v.bank.log.slice(0, 3)) ul.append(el('li', {}, T.line(l)));
      strip.append(ul);
    }
    return strip;
  },
};

async function payTo(engine, target) {
  const row = engine.query?.('hallShopBox', target.state?.uid);
  const b = row?.box;
  if (!b?.mine || !row.group) return;
  const to = b.pays === 'bank' ? 'stocker' : 'bank';
  try {
    const a = await siteOf(engine).pays(row.group, b.uid, to);
    b.pays = a?.pays === 'bank' ? 'bank' : 'stocker';
    say(engine, b.pays === 'bank' ? "This box's takings go to the group's bank." : "This box's takings come to you.");
  } catch (err) {
    say(engine, err?.message || T.offline);
  }
}

/* QA (the demo's screenshots and the two-player check). */
export const hallExtrasQA = Object.freeze({
  open: (engine, gid, tab) => openGroupWindow(engine, gid, tab),
  close: (engine) => closeWin(engine),
  view: (gid) => views.get(Number(gid)) || null,
  crest: (gid) => crests.get(Number(gid)) ?? null,
  state: () => ({ open: Boolean(win), tab: win?.tab || '', say: win?.say || '', vault: Boolean(vault), hopper: Boolean(hopper), signs: signs.map((s) => ({ gid: s.gid, drawn: Boolean(s.sprite) })), banners: banners.map((b) => ({ gid: b.gid, drawn: Boolean(b.sprite && !b.sprite.destroyed), ...(b.dyed && !b.dyed.destroyed ? { cloth: b.want } : {}) })), arches: arches.map((a) => ({ gid: a.gid, cloth: a.tex ? a.want : '' })) }),
});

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
 * Placeholder art, marked so the real art drops in (research/art-briefs/hall-identity-2026-12-08,
 * Grok Bot job 14): the vault is Tiny Speck's Pile of Currants, the hopper Tiny Speck's Barrel
 * Cabinet (both CC0 item icons), each with data-art-slot / art slot names below; the crest's shields
 * are plain outlines and its symbols the Giants' shrine symbols; the ID card is a plain frame.
 */

import {
  CREST_COLOURS, CREST_SHAPES, CREST_SHAPE_LABELS, CREST_SHAPE_PATHS, CREST_SYMBOLS, DEFAULT_CREST, EXTRAS_TEXT as T, FUEL, FUEL_CELL, FUEL_PER_CELL, POOL_RULE,
  crestHex, crestSvg, crestSymbolLabel, crestSymbolUrl, drawCrest, extrasOp, hallExtrasOn, hopperCanMake, hopperClasses, hopperRecipes, machineLabel, mayWithdraw,
  normalizeCrest, parseAmount, setHallExtras, cleanWhy,
} from '../hall-extras.js?v=2f73dc05';
import { HALL_DEMO_GROUP, hallDemo, hallDemoClient, hallDemoSite, hallLive } from '../hall-demo.js?v=c3a70865';
import { hallExtrasDemoSite } from '../hall-extras-demo.js?v=8942b135';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { announceCharacterChanged, characterHeaders, characterOf, isCharacterChanged } from '../character-guard.js?v=510034a7';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, removeItem } from '../inventory.js?v=a765eb41';
import { RECIPE_CATALOG } from '../making.js?v=b8999dcc';
import { textureFromUrl } from '../textures.js?v=ea404052';
import { anchorBottomCentre } from '../sprite-feet.js?v=f24eba07';
import { worldToScreen } from '../street-model.js?v=b305b14d';
import { nearestSurfaceY } from '../walk-surface.js?v=fae97aef';
import { hallRoomJob as machineRoomJob } from '../group-hall-room.js?v=7cee93e6';
import { hallSocialJob } from '../group-hall-social.js?v=d22ae1f1';
import { setChatAvatarHook } from '../ui/social-drawer.js?v=e974d4e5';

export const HALL_EXTRAS_FEATURE_ID = 'hall-extras';

const CLASS_VAULT = 'group_hall_vault';
const CLASS_HOPPER = 'group_hall_hopper';
const CLASS_BOX = 'group_hall_shop_box';
/** Placeholder art (Tiny Speck CC0 item icons) until job 14's vault and hopper. */
const VAULT_ART = Object.freeze({ slot: 'hall-vault', url: 'assets/sprites/icons/pile_of_currants@3x.webp', w: 68, h: 80 });
const HOPPER_ART = Object.freeze({ slot: 'hall-hopper', url: 'assets/sprites/icons/bag_cabinet_barrel@3x.webp', w: 90, h: 105 });
/** Where they stand: the vault a little in from the hall room's door (where you come in), the hopper between the Woodworker and the Metal Machine (room world x). */
const VAULT_IN_FROM_DOOR = 300;
const HOPPER_WORLD_X = 330;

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
function wantCrests(engine, ids, then = null) {
  const need = [...new Set(ids.map(Number).filter((id) => id > 0 && !crests.has(id) && !crestAsked.has(id)))];
  if (!need.length) return;
  for (const id of need) crestAsked.add(id);
  siteOf(engine).crests(need).then((a) => {
    for (const id of need) crests.set(id, normalizeCrest(a?.crests?.[id] ?? a?.crests?.[String(id)]));
    then?.();
  }).catch(() => { for (const id of need) crestAsked.delete(id); });
}

/* ------------------------------------------------------------------ */
/* DOM                                                                 */
/* ------------------------------------------------------------------ */

const CSS = `
.hx-win { position: fixed; z-index: var(--z-dialog); left: 50%; transform: translateX(-50%); top: calc(max(140px, 17vh) + var(--safe-t, 0px)); width: min(460px, calc(100vw - 24px));
  max-height: calc(100vh - max(140px, 17vh) - var(--safe-t, 0px) - var(--pack-live-height, 112px) - 8px); overflow: auto;
  background: var(--surface-card); color: var(--text); border-radius: var(--radius-2xl); box-shadow: var(--shadow-3); padding: var(--sp-5) var(--sp-6); font: 600 var(--fs-sm) var(--font-ui); }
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
.hx-win .hx-sym { width: 26px; height: 30px; display: block; }
.hx-win .hx-preview { display: flex; justify-content: center; margin: 0 0 var(--sp-3); }
.hx-card { display: grid; grid-template-columns: 96px 1fr; gap: var(--sp-4); align-items: center; padding: var(--sp-4); border: 2px dashed var(--border); border-radius: var(--radius-xl); background: var(--surface); }
.hx-card img { width: 96px; height: 110px; object-fit: contain; }
.hx-card dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: var(--sp-1) var(--sp-3); }
.hx-card dt { color: var(--text-muted); font-weight: 500; }
.hx-card dd { margin: 0; font-weight: 700; }
.hx-placeholder { color: var(--text-muted); font-weight: 500; font-size: var(--fs-xs); margin-top: var(--sp-2); }
.hx-strip { display: flex; align-items: center; gap: var(--sp-3); flex-wrap: wrap; padding: var(--sp-2) 0; }
.hx-strip ul { list-style: none; margin: 0; padding: 0; width: 100%; color: var(--text-muted); font-weight: 500; }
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

const labelOf = (cls) => (cls === FUEL ? T.fuel : ITEM_CATALOG[cls]?.label || String(cls || '').replace(/_/g, ' '));
const plural = (cls, n) => (n === 1 ? labelOf(cls) : ITEM_CATALOG[cls]?.namePlural || `${labelOf(cls)}s`);
const sinceText = (ms) => (Number(ms) > 0 ? new Date(Number(ms)).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '');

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
  document.body.append(win.node);
  engine.setData?.('hallExtras', `open:${tab}`);
  drawWin(engine);
  reload(engine);
  return true;
}

function closeWin(engine) {
  win?.node?.remove();
  win = null;
  engine?.setData?.('hallExtras', 'closed');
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
  const out = [el('p', { 'data-hx-rule': '' }, v.rule || POOL_RULE)];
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
      li.append(btn(T.takeBack, { 'data-hx-take': h.class }, () => act(engine, () => siteOf(engine).take(gid, { op: extrasOp('hpl'), class: cls, n: back }), `${back} ${plural(cls, back)} back in your pack.`), { disabled: win.busy }));
    }
    ul.append(li);
  }
  out.push(ul);
  // Put in from your pack.
  const recipes = hopperRecipes(RECIPE_CATALOG);
  const fit = hopperClasses(recipes).filter((c) => countItem(engine.inv || {}, c) > 0);
  out.push(el('h3', {}, 'Put in from your pack'));
  if (!fit.length) out.push(el('p', { class: 'hx-note' }, 'Nothing in your pack goes in the hopper.'));
  const putList = el('ul', { 'data-hx-puts': '' });
  for (const cls of fit) {
    const have = countItem(engine.inv, cls);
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
    out.push(el('p', { class: 'hx-note' }, "The group's founder and officers choose its crest."), el('p', { class: 'hx-placeholder', 'data-art-slot': 'hall-crest' }, T.crestPlaceholder));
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
      const b = el('button', { type: 'button', 'aria-pressed': String(d[key] === it.value), title: it.label, 'aria-label': it.label, [`data-hx-${key}`]: it.value });
      b.append(it.node());
      b.addEventListener('click', () => {
        d[key] = it.value;
        // One colour for both would hide the symbol: the other one moves.
        if (key === 'field' && d.charge === d.field) d.charge = d.field === 'cream' ? 'ink' : 'cream';
        if (key === 'charge' && d.charge === d.field) d.field = d.charge === 'ink' ? 'cream' : 'ink';
        redraw();
      });
      row.append(b);
    }
    out.push(row);
  };
  const shapeSvg = (s) => () => {
    const span = el('span');
    span.innerHTML = `<svg viewBox="0 0 100 120" width="22" height="26" aria-hidden="true"><path d="${CREST_SHAPE_PATHS[s]}" fill="${crestHex(d.field)}" stroke="currentColor" stroke-width="5"/></svg>`;
    return span.firstChild;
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
  const row = el('div', { class: 'hx-row' });
  row.append(
    btn(T.save, { 'data-hx-crest-save': '' }, () => act(engine, async () => {
      const a = await siteOf(engine).crest(gid, d);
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
  out.push(row, el('p', { class: 'hx-placeholder', 'data-art-slot': 'hall-crest' }, T.crestPlaceholder));
  return out;
}

/* The ID card */

let portrait = '';

function cardNodes(engine, v) {
  if (!v.member || !v.card) return [el('p', { class: 'hx-note' }, T.member)];
  const c = v.card;
  const card = el('div', { class: 'hx-card', 'data-hx-card': '', 'data-art-slot': 'hall-id-card' });
  const img = el('img', { alt: c.name, 'data-hx-portrait': '' });
  if (portrait) img.src = portrait;
  else {
    Promise.resolve(engine.avatarPortrait?.()).then((url) => {
      if (url) {
        portrait = url;
        img.src = url;
      }
    }).catch(() => {});
  }
  const dl = el('dl');
  const crest = crests.get(win.gid);
  const groupDd = el('dd');
  const cn = crest ? crestNode(crest, 22, v.group?.name) : null;
  if (cn) groupDd.append(cn, document.createTextNode(' '));
  groupDd.append(document.createTextNode(v.group?.name || ''));
  for (const [k, val] of [['Name', c.name], ['Group', groupDd], ['Title', c.title], [T.cardMember, sinceText(c.since)]]) {
    dl.append(el('dt', {}, k));
    if (typeof val === 'string') dl.append(el('dd', {}, val));
    else dl.append(val);
  }
  card.append(img, dl);
  return [card, el('p', { class: 'hx-placeholder' }, T.cardPlaceholder)];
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
  const row = engine.query?.('groupHallOwner', job);
  if (row?.group?.id) return Number(row.group.id);
  const mine = engine.query?.('myGroupList', engine) || [];
  return Number(mine.find((g) => String(g.hall?.job || '') === String(job))?.id) || 0;
}

function spawnThing(engine, art, x, y, classId, label, subtitle, state) {
  const { PIXI } = engine;
  const spr = new PIXI.Sprite(textureFromUrl(art.url));
  anchorBottomCentre(spr, 'deco');
  spr.width = art.w;
  spr.height = art.h;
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
}

/** The lot's sign (street-jobs-feature spawnLot): the owning group's crest beside its name. */
function signCrest(engine, { group, job, x, y, w = 0, z = 0, at = 'beside', size = 29 } = {}) {
  // The sign names the group (street-jobs-feature's owner.group is its name): its id comes from the hall's row.
  const gid = Number(group?.id) || groupOfJob(engine, job);
  if (!gid || !engine.PIXI || !engine.entityLayer || typeof document === 'undefined') return;
  // Beside a name plate (its left), or over a sign board (centred above it).
  const spot = { gid, x: at === 'over' ? x : x - w / 2 - 16, y: at === 'over' ? y : y + 2, z, size, sprite: null };
  signs.push(spot);
  const draw = () => drawSign(engine, spot);
  if (crests.has(gid)) draw();
  else wantCrests(engine, [gid], draw);
}

function drawSign(engine, spot) {
  spot.sprite?.destroy?.();
  spot.sprite = null;
  const crest = crests.get(spot.gid);
  if (!crest || !engine.entityLayer) return;
  const canvas = document.createElement('canvas');
  canvas.width = 72;
  canvas.height = 86;
  const put = (img) => {
    drawCrest(canvas, crest, img);
    if (spot.sprite) spot.sprite.destroy?.();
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
  };
  const url = crestSymbolUrl(crest.symbol);
  if (!url) return put(null);
  const have = symbolImages.get(url);
  if (have?.complete) return put(have);
  const img = have || new Image();
  if (!have) {
    symbolImages.set(url, img);
    img.src = url;
  }
  img.addEventListener('load', () => put(img), { once: true });
  return undefined;
}

function refreshSigns(engine) {
  for (const s of signs) if (!s.sprite || !s.sprite.destroyed) drawSign(engine, s);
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

  onStreetClear() {
    vault = null;
    hopper = null;
    signs.length = 0;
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
    return [{ id: vaultish ? 'hx_vault_open' : 'hx_hopper_open', label: vaultish ? T.openVault : T.openHopper, enabled: on, reason: on ? '' : T.offline, tooltip: vaultish ? T.vault : T.hopperSub, durationMs: 0, primary: true }];
  },

  runVerb(target, verbId, engine) {
    if (target.classId === CLASS_VAULT) return openGroupWindow(engine, target.state?.gid || vault?.gid, 'bank');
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
    if (!b?.mine || !b.stocker) return null;
    const bank = b.pays === 'bank';
    return [{ id: 'hx_pays', label: bank ? T.paysStocker : T.paysBank, enabled: online(engine), tooltip: `${T.pays}: ${bank ? T.paysBank : T.paysStocker}`, durationMs: 0 }];
  },

  runVerbOverride(target, verbId, engine) {
    if (verbId !== 'hx_pays') return false;
    payTo(engine, target);
    return true;
  },

  /** The hall room (group-hall-social-feature showRoom): the vault, right of the cabinet. */
  hallRoomShown({ job, group, groundY, doorX = 900 } = {}, engine) {
    if (!extrasOn(engine) || !engine?.entityLayer) return null;
    const gid = Number(group) || groupOfJob(engine, job);
    vault = { job, gid, ...spawnThing(engine, VAULT_ART, Math.max(480, doorX - VAULT_IN_FROM_DOOR), groundY, CLASS_VAULT, T.vault, T.vaultSub(views.get(gid)?.group?.name || 'The group'), { job, gid }) };
    return null;
  },

  /** The hall's sign (street-jobs-feature spawnLot): the owning group's crest by its name. */
  hallSignShown(args = {}, engine) {
    if (extrasOn(engine)) signCrest(engine, args);
    return null;
  },

  /** The Groups window's row picture: the group's crest when it has one. */
  groupPic(g, engine) {
    if (!extrasOn(engine) || typeof document === 'undefined') return null;
    const gid = Number(g?.id) || 0;
    if (!crests.has(gid)) {
      wantCrests(engine, [gid], () => rerenderGroups?.());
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
      loadView(engine, gid).then(() => rerenderGroups?.()).catch(() => {});
      return null;
    }
    const strip = el('div', { class: 'hx-strip', 'data-hx-strip': String(gid) });
    const cn = crests.get(gid) ? crestNode(crests.get(gid), 30, v.group?.name) : null;
    if (cn) strip.append(cn);
    if (v.bank) strip.append(el('b', { 'data-hx-strip-balance': String(v.bank.balance) }, `${T.bank}: ${T.balance(v.bank.balance)}`));
    strip.append(
      btn(T.bank, { 'data-hx-open-bank': String(gid) }, () => openGroupWindow(engine, gid, 'bank')),
      btn(T.hopper, { 'data-hx-open-hopper': String(gid) }, () => openGroupWindow(engine, gid, 'hopper')),
      btn(T.crest, { 'data-hx-open-crest': String(gid) }, () => openGroupWindow(engine, gid, 'crest')),
      btn(T.card, { 'data-hx-open-card': String(gid) }, () => openGroupWindow(engine, gid, 'card')),
    );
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
  state: () => ({ open: Boolean(win), tab: win?.tab || '', say: win?.say || '', vault: Boolean(vault), hopper: Boolean(hopper), signs: signs.map((s) => ({ gid: s.gid, drawn: Boolean(s.sprite) })) }),
});

/**
 * Group hall goals, stage 2B (lane hallgoals, 2026-12-08; ours, inventions hall-giants-request and
 * hall-mystery-seed). The rules and words are js/hall-goals.js; the realtime server owns and keeps
 * the progress (groddle-afternoon-server hall_goals.go); the site shows it on the group page
 * (src/HallGoals.php) and counts the requests fulfilled on the hall's charter.
 *
 * - The Giant's Request board stands on the hall street beside the charter wall: Tiny Speck's notice
 *   board, its notes filling up with the request. Read it for the week's ask, how far along it is
 *   and who helped; Help brings things (the ledger takes them; the pack gives them up only once the
 *   server says they were taken) or says which verb counts. Verbs count anywhere: what you do while
 *   the request is open is reported (the game's badge counters, onEvent), a few at a time.
 * - The mystery seed: once the Community Garden is built, a dug plot beside it. Plant the group's
 *   seed there, then Water, Fertilize and Sing to it each stage; four stages and it is ready to
 *   Harvest. Every member who tended it gets a share of the fruit by mail.
 * - Rewards: a hall_goal_reward is applied once (favor with the Giant, mood), remembered in this
 *   feature's save slice, and acknowledged after the save that holds it.
 * - The group card (groups-feature): this week's request and the seed under a hall's group
 *   (groupHallExtras).
 *
 * Off unless the hall work is on and the goals are (js/hall-goals.js hallGoalsOn: the server's word
 * online, &hallgoals=1 or the hall demo solo).
 *
 * QA (solo, the hall demo, a made-up server in this page):
 *   ?autostart=1&questoffer=off&halldemo=garden&hallstart=street&hallreq=new|half|done
 *   &hallseed=none|planted|sprout|sapling|young|ready|harvested, &hallgoalsopen=board|seed opens the panel.
 *   Canvas data: hallGoals (on|off), hallGoalsReq (id total/target done), hallGoalsSeed (stage or none),
 *   hallGoalsAt (board x,y|seed x,y in the street's world px), hallGoalsLast (the last thing done).
 */

import { countItem, removeItem } from '../inventory.js?v=a765eb41';
import { gainMetabolic } from '../metabolics.js?v=48f784bf';
import { textureFromUrl } from '../textures.js?v=0b52501e';
import { floorYAt } from '../group-hall-lot.js?v=bf0ae0dc';
import { itemZ } from '../item-bands.js?v=66a98f62';
import { mountNoteView, closeNoteView } from '../note-view.js?v=e6c257ae';
import { markOff } from '../ui/why-off.js?v=98613a13';
import { saveStore, savedThrough } from '../save-store.js?v=ca8ff928';
import { HALL_STREET_JOBS, hallOwnerOf, hallStreetJob } from '../group-hall-street.js?v=7f9e97a5';
import { HALL_DEMO_GROUP, HALL_DEMO_JOB, hallDemo, hallDemoLevel } from '../hall-demo.js?v=2a7848dd';
import {
  GOAL_PLACES_BY_HAND,
  HALL_GOALS_TEXT,
  REQUEST_ACTS,
  REQUEST_BY_ID,
  SEED_KINDS,
  SEED_PLOT_ART,
  SEED_READY,
  SEED_TENDS,
  SEED_TEND_IDS,
  actIncrement,
  boardArt,
  gameWeek,
  giantName,
  goalPlacesFrom,
  goalsFrom,
  hallGoalsOn,
  inWords,
  pickRequest,
  requestAsk,
  requestTarget,
  seedArt,
  seedShare,
  setHallGoals,
  stageTended,
  tendsLeft,
} from '../hall-goals.js?v=08ea8319';

export const HALL_GOALS_FEATURE_ID = 'hall-goals';
const BOARD_CLASS = 'hall_request_board';
const SEED_CLASS = 'hall_mystery_seed';

/** Act reports: sent at most every few seconds, a held remainder tried again later. */
const FLUSH_MS = 3000;
const BACKOFF_MS = 60000;
const QUEUE_MAX = 200;
const APPLIED_KEEP = 60;

let goals = new Map(); // group id -> js/hall-goals.js goalsFrom
let client = null;
let offs = [];
let synced = new Set(); // groups asked for on this connection
let syncAt = 0;
let pieces = null; // { job, group, board: { root, art, target, x, y }, seed: { root, art, target, x, y } }
let queue = new Map(); // group id -> act increments waiting
let inflight = new Map(); // group id -> n sent
let flushAt = 0;
let gives = new Map(); // op -> { group, cls, n }
let applied = []; // reward ids applied (the save slice)
let applying = new Set();
let last = '';
let demo = null; // QA: the made-up server
let testClient = null;
let engineRef = null;

const mp = (engine) => engine?.mode === 'multiplayer';

function myId(engine) {
  if (demo) return 1;
  return Number(client?.me?.id || globalThis.GRODDLE_MP_BOOT?.player?.id) || 0;
}

function publish(engine) {
  const g = pieces ? goals.get(pieces.group) : null;
  engine?.setData?.('hallGoals', hallGoalsOn() ? 'on' : 'off');
  engine?.setData?.('hallGoalsReq', g?.req ? `${g.req.id} ${g.req.total}/${g.req.target}${g.req.done ? ' done' : ''}` : '');
  engine?.setData?.('hallGoalsSeed', g ? (g.seed ? String(g.seed.stage) : g.canPlant ? 'plot' : 'none') : '');
  engine?.setData?.('hallGoalsAt', pieces ? `${Math.round(pieces.board.x)},${Math.round(pieces.board.y)}|${pieces.seed ? `${Math.round(pieces.seed.x)},${Math.round(pieces.seed.y)}` : ''}` : '');
  engine?.setData?.('hallGoalsLast', last);
}

function tell(engine, line, ms = 3200) {
  engine?.toast?.(line, ms);
  engine?.pushActivity?.(line);
}

// ---------------------------------------------------------------------------
// The server
// ---------------------------------------------------------------------------

/** The realtime client (or the demo's), its handlers on once. */
function attach(engine) {
  const c = demo || testClient || (mp(engine) ? engine.query?.('realtimeClient') : null);
  if (!c || c === client) return client;
  for (const off of offs) off?.();
  client = c;
  synced = new Set();
  offs = [
    c.on('hello', () => {
      synced = new Set();
      inflight = new Map();
      syncAll(engine);
    }),
    c.on('msg:hall_goals', (msg) => heard(engine, msg)),
    c.on('msg:hall_goal_said', (msg) => said(engine, msg)),
    c.on('msg:hall_goal_reward', (msg) => reward(engine, msg)),
  ];
  syncAll(engine);
  return client;
}

/** Your groups with a hall (the site's list), or the demo's. */
function hallGroups(engine) {
  if (demo) return [{ id: HALL_DEMO_GROUP.id, name: HALL_DEMO_GROUP.name, hall: { job: HALL_DEMO_JOB } }];
  const list = engine.query?.('myGroupList', engine);
  return Array.isArray(list) ? list.filter((g) => g?.hall?.job && Number(g.id) > 0) : [];
}

/** Ask the server for each hall group's goals not yet asked on this connection. */
function syncAll(engine) {
  if (!client || client.state !== 'online') return;
  for (const g of hallGroups(engine)) {
    const id = Number(g.id);
    if (synced.has(id)) continue;
    if (client.send('hall_goals_sync', { group: id }) !== false) synced.add(id);
  }
  syncAt = Date.now();
}

function heard(engine, msg) {
  const id = Number(msg?.group) || 0;
  if (!id) return;
  if (msg.on === false) {
    goals.delete(id);
    if (!demo && goals.size === 0) setHallGoals(false);
    redraw(engine);
    return;
  }
  setHallGoals(true);
  const was = goals.get(id);
  const g = goalsFrom(msg);
  goals.set(id, g);
  if (was?.seed && g.seed && g.seed.stage > was.seed.stage) tell(engine, HALL_GOALS_TEXT.grew(g.seed.stage));
  redraw(engine);
}

function said(engine, msg) {
  const what = String(msg?.what || '');
  const group = Number(msg?.group) || 0;
  if (what === 'add') {
    const sent = inflight.get(group) || 0;
    inflight.delete(group);
    const got = msg.ok ? Math.max(0, Number(msg.n) || 0) : 0;
    const back = Math.max(0, sent - got);
    if (back && msg.why !== 'done' && msg.why !== 'not_that' && msg.why !== 'member' && msg.why !== 'hall') {
      queue.set(group, Math.min(QUEUE_MAX, (queue.get(group) || 0) + back));
      flushAt = Date.now() + (msg.why === 'pace' || got < sent ? BACKOFF_MS : FLUSH_MS);
    }
    last = `add:${got}`;
  } else if (what === 'give') {
    const op = String(msg.op || '');
    const g = gives.get(op);
    gives.delete(op);
    if (g && msg.ok) gave(engine, op, g);
    else if (g) tell(engine, String(msg.text || HALL_GOALS_TEXT.members));
    last = `give:${msg.ok ? 'ok' : msg.why || 'no'}`;
  } else if (what === 'plant') {
    tell(engine, msg.ok ? HALL_GOALS_TEXT.planted : String(msg.text || ''));
    last = `plant:${msg.ok ? 'ok' : msg.why}`;
  } else if (what === 'tend') {
    const t = SEED_TENDS[msg.verb];
    tell(engine, msg.ok && t ? HALL_GOALS_TEXT.tended(t.done) : String(msg.text || ''));
    last = `tend:${msg.verb}:${msg.ok ? 'ok' : msg.why}`;
  } else if (what === 'harvest') {
    const kind = SEED_KINDS[msg.kind];
    if (msg.ok && kind) tell(engine, HALL_GOALS_TEXT.harvested(kind.label), 4200);
    else if (!msg.ok) tell(engine, String(msg.text || ''));
    last = `harvest:${msg.ok ? 'ok' : msg.why}`;
  }
  publish(engine);
}

/** A give the ledger took: the things leave the pack now, once (the receipt marks the spend applied). */
function gave(engine, op, g) {
  if (demo) {
    tell(engine, HALL_GOALS_TEXT.gave(g.n, g.one, g.many));
    return;
  }
  if (engine.query?.('ledgerReceipt', op, engine) === false) return; // applied already
  removeItem(engine.inv, g.cls, Math.min(g.n, countItem(engine.inv, g.cls)));
  engine.refreshPack?.();
  engine.playSound?.('ITEM_DROP', { volume: 0.5 });
  engine.save?.();
  tell(engine, HALL_GOALS_TEXT.gave(g.n, g.one, g.many));
}

async function persist(engine) {
  engine.save?.();
  if (demo || !mp(engine)) return true;
  return savedThrough(saveStore);
}

/** A reward: favor with the Giant and mood, applied once; the items come by mail. Acked after the save holding it. */
async function reward(engine, msg) {
  const id = String(msg?.id || '');
  if (!/^hg[rs]-[0-9a-z-]{1,64}$/.test(id) || applying.has(id)) return;
  if (applied.includes(id)) {
    if (await persist(engine)) client?.send('hall_goal_ack', { id });
    return;
  }
  applying.add(id);
  const pc = engine.pc;
  const favor = Math.max(0, Math.floor(Number(msg.favor) || 0));
  const mood = Math.max(0, Math.floor(Number(msg.mood) || 0));
  const giant = String(msg.giant || '');
  if (pc) {
    if (mood) gainMetabolic(pc, 'mood', mood);
    if (favor && giant && typeof pc.addGiantFavor === 'function') pc.addGiantFavor(giant === 'tii' ? 'ti' : giant, favor);
  }
  applied = [...applied, id].slice(-APPLIED_KEEP);
  if (msg.kind === 'seed') {
    const it = Array.isArray(msg.items) ? msg.items[0] : null;
    const kind = Object.values(SEED_KINDS).find((k) => k.fruit === it?.c);
    if (it && kind) tell(engine, HALL_GOALS_TEXT.share(Number(it.n) || 0, kind.one, kind.many), 4200);
  } else {
    tell(engine, `${HALL_GOALS_TEXT.rewardTitle} ${HALL_GOALS_TEXT.rewardBody(giant)} ${HALL_GOALS_TEXT.rewardMail}`, 5200);
  }
  last = `reward:${id}`;
  publish(engine);
  const ok = await persist(engine);
  applying.delete(id);
  if (ok) client?.send('hall_goal_ack', { id });
}

/** onEvent: a counter that counts toward an open act request is queued for its group. */
function counted(engine, counter, amount) {
  for (const [group, g] of goals) {
    if (!g.req || g.req.done || !g.req.def.act) continue;
    const n = actIncrement(g.req.def, counter, amount);
    if (n > 0) {
      queue.set(group, Math.min(QUEUE_MAX, (queue.get(group) || 0) + n));
      if (!flushAt) flushAt = Date.now() + FLUSH_MS;
    }
  }
}

function flush(now) {
  if (!client || client.state !== 'online' || !flushAt || now < flushAt) return;
  flushAt = 0;
  for (const [group, n] of queue) {
    const g = goals.get(group);
    if (!n || !g?.req?.def.act || inflight.has(group)) continue;
    const send = Math.min(n, 100);
    if (client.send('hall_req_add', { group, act: g.req.def.act, n: send }) === false) {
      flushAt = now + BACKOFF_MS;
      continue;
    }
    inflight.set(group, send);
    queue.set(group, n - send);
    if (n - send > 0) flushAt = now + FLUSH_MS;
  }
}

// ---------------------------------------------------------------------------
// The board and the seed on the hall street
// ---------------------------------------------------------------------------

/** Where the board and the seed stand on hall job's street (world px), or null. */
export function goalPlaces(job) {
  return GOAL_PLACES_BY_HAND[job] || goalPlacesFrom(HALL_STREET_JOBS[job]?.layout) || null;
}

function hallGroupOf(engine, job) {
  // The demo's group owns every hall street here (QA looks at each one's board and seed).
  if (demo) return HALL_DEMO_GROUP.id;
  // #1171: the server's row comes only on the lot street; a member's groups list says it after a teleport too.
  return Number(hallOwnerOf(engine, job)?.group?.id) || 0;
}

function clearPieces(engine) {
  if (!pieces) return;
  for (const p of [pieces.board, pieces.seed]) {
    if (!p) continue;
    if (p.target) engine?.unregister?.(p.target);
    if (p.root && !p.root.destroyed) p.root.destroy({ children: true });
  }
  pieces = null;
}

function sprite(engine, art) {
  // The 1x file draws at its own size (an @3x one at its 1x size, js/textures.js); never sized before it loads.
  const s = new engine.PIXI.Sprite(textureFromUrl(art.url));
  s.x = -art.w / 2;
  s.y = -art.h;
  s._artUrl = art.url;
  return s;
}

function setArt(engine, piece, art) {
  if (!piece || piece.art?._artUrl === art.url) return;
  if (piece.art) piece.art.destroy();
  piece.art = sprite(engine, art);
  piece.root.addChildAt(piece.art, 0);
  piece.root._worldHitW = art.w;
  piece.root._worldHitH = art.h;
}

/** The board and the seed for this hall street, drawn from the group's goals (none until the server answers). */
function redraw(engine) {
  engine = engine || engineRef;
  if (!engine) return;
  const job = hallStreetJob(engine.streetTsid);
  const group = job ? hallGroupOf(engine, job) : 0;
  const g = group ? goals.get(group) : null;
  if (!job || !g || !hallGoalsOn() || engine.transientInstance?.()) {
    clearPieces(engine);
    publish(engine);
    return;
  }
  if (!pieces || pieces.job !== job) spawn(engine, job, group);
  if (!pieces) return;
  const req = g.req;
  if (req) {
    setArt(engine, pieces.board, boardArt(req.total, req.target, Boolean(req.done)));
    pieces.board.target.label = HALL_GOALS_TEXT.title(req.giant);
    pieces.board.target.subtitle = req.done ? HALL_GOALS_TEXT.done(req.giant) : `${requestAsk(req.def, req.target)} · ${HALL_GOALS_TEXT.progress(req.total, req.target)}`;
  }
  // The seed: its stage's art, the dug plot to plant in, or nothing without a garden.
  const showSeed = g.seed || g.garden;
  if (showSeed && !pieces.seed) pieces.seed = spawnSeed(engine, job);
  if (!showSeed && pieces.seed) {
    engine.unregister?.(pieces.seed.target);
    pieces.seed.root.destroy({ children: true });
    pieces.seed = null;
  }
  if (pieces.seed) {
    setArt(engine, pieces.seed, g.seed ? seedArt(g.seed.stage, g.seed.kind) : SEED_PLOT_ART);
    const t = pieces.seed.target;
    t.label = g.seed ? HALL_GOALS_TEXT.seed : HALL_GOALS_TEXT.seedPlot;
    t.subtitle = g.seed ? HALL_GOALS_TEXT.seedSub(g.seed.stage) : g.canPlant ? HALL_GOALS_TEXT.seedPlotSub : HALL_GOALS_TEXT.plantedWeek;
  }
  publish(engine);
}

let bounds = {};

function at(engine, p) {
  const b = bounds;
  const dx = -(Number(b.l) || 0);
  const dy = -(Number(b.t) || 0);
  return { x: p.x + dx, y: floorYAt(engine.platforms, p.x + dx, p.y + dy), dx, dy };
}

function spawn(engine, job, group) {
  clearPieces(engine);
  const place = goalPlaces(job);
  if (!engine.PIXI || !engine.entityLayer || !place) return;
  const b = at(engine, place.board);
  const root = new engine.PIXI.Container();
  root.label = 'hall-request-board';
  root.x = b.x;
  root.y = b.y;
  root.zIndex = itemZ('furniture_bookcase');
  engine.entityLayer.addChild(root);
  const board = { root, art: null, x: b.x - b.dx, y: b.y - b.dy };
  board.target = engine.register({ featureId: HALL_GOALS_FEATURE_ID, classId: BOARD_CLASS, label: HALL_GOALS_TEXT.board, subtitle: '', sprite: root, hallGoal: 'board' });
  pieces = { job, group, board, seed: null };
  setArt(engine, board, boardArt(0, 1));
}

function spawnSeed(engine, job) {
  const place = goalPlaces(job);
  const s = at(engine, place.seed);
  const root = new engine.PIXI.Container();
  root.label = 'hall-mystery-seed';
  root.x = s.x;
  root.y = s.y;
  root.zIndex = itemZ('trant_bean');
  engine.entityLayer.addChild(root);
  const seed = { root, art: null, x: s.x - s.dx, y: s.y - s.dy };
  seed.target = engine.register({ featureId: HALL_GOALS_FEATURE_ID, classId: SEED_CLASS, label: HALL_GOALS_TEXT.seed, subtitle: '', sprite: root, hallGoal: 'seed' });
  return seed;
}

// ---------------------------------------------------------------------------
// The board's panel
// ---------------------------------------------------------------------------

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

const STYLE_ID = 'hall-goals-style';
const CSS = `
.note-view .hall-goal-card { width: min(520px, 94vw); }
.note-view .hall-goal-head { display: flex; gap: var(--sp-5); align-items: center; }
.note-view .hall-goal-head img { width: 56px; height: 56px; }
.note-view .hall-goal-bar { height: 14px; border-radius: 7px; background: var(--c-cream-91); overflow: hidden; margin: var(--sp-4) 0 var(--sp-2); }
.note-view .hall-goal-bar span { display: block; height: 100%; background: var(--c-lime-77b); }
.note-view .hall-goal-line { margin: var(--sp-2) 0; color: var(--c-sand-44b); }
.note-view .hall-goal-card h3 { margin: var(--sp-5) 0 var(--sp-2); font-size: var(--fs-base); color: var(--c-gold-63); letter-spacing: 0.04em; text-transform: uppercase; }
.note-view .hall-goal-card ul { margin: 0; padding-left: 1.1rem; }
.note-view .hall-goal-give { display: flex; gap: var(--sp-3); align-items: center; margin-top: var(--sp-4); }
.note-view .hall-goal-give input { width: 6rem; }
`;

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

function card(kicker, title) {
  ensureStyle();
  const c = el('div', { className: 'note-card hall-goal-card' });
  c.appendChild(el('div', { className: 'note-kicker' }, kicker));
  c.appendChild(el('h2', {}, title));
  return c;
}

function bar(c, n, of) {
  const b = el('div', { className: 'hall-goal-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(of), 'aria-valuenow': String(Math.min(n, of)) });
  const fill = el('span');
  fill.style.width = `${Math.round((100 * Math.min(n, of)) / Math.max(1, of))}%`;
  b.appendChild(fill);
  c.appendChild(b);
}

/** The board: the week's ask, its progress, who helped and, for a give request, Help. */
export function openBoard(engine) {
  const g = pieces ? goals.get(pieces.group) : null;
  if (!g?.req || typeof document === 'undefined') return false;
  const r = g.req;
  const c = card(HALL_GOALS_TEXT.board, HALL_GOALS_TEXT.title(r.giant));
  c.dataset.hallGoalBoard = r.id;
  const head = el('div', { className: 'hall-goal-head' });
  head.appendChild(el('img', { src: `assets/sprites/giant-icons/icon_${r.giant}.webp`, alt: giantName(r.giant) }));
  head.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.ask(r.giant, requestAsk(r.def, r.target))));
  c.appendChild(head);
  bar(c, r.total, r.target);
  c.appendChild(el('div', { className: 'hall-goal-line', 'data-hall-goal-progress': '' }, HALL_GOALS_TEXT.progress(r.total, r.target)));
  if (r.done) {
    c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.done(r.giant)));
    c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.doneReward));
  } else {
    if (r.def.act) c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.actHow(requestAsk(r.def, r.target).replace(/ \d+ times?/, '').replace(/ \d+ /, ' '))));
    c.appendChild(el('div', { className: 'hall-goal-line', 'data-hall-goal-reward': '' }, HALL_GOALS_TEXT.reward(r.giant)));
  }
  if (g.week.end) c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.ends(inWords(g.week.end - Date.now()))));
  c.appendChild(el('h3', {}, HALL_GOALS_TEXT.helpers));
  if (r.by.length) {
    const ul = el('ul');
    for (const p of r.by) ul.appendChild(el('li', {}, `${p.name}: ${p.n}`));
    c.appendChild(ul);
  } else c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.nobody));
  c.appendChild(el('div', { className: 'hall-goal-line', 'data-hall-goal-fulfilled': '' }, HALL_GOALS_TEXT.fulfilled(g.fulfilled)));
  if (r.def.give && !r.done) {
    const have = demo ? 99 : countItem(engine.inv, r.def.give.cls);
    const form = el('form', { className: 'hall-goal-give' });
    form.appendChild(el('label', { for: 'hall-goal-n' }, HALL_GOALS_TEXT.giveHow));
    const input = el('input', { id: 'hall-goal-n', type: 'number', min: '1', max: String(Math.max(1, Math.min(have, 500))), value: String(Math.max(1, Math.min(have, r.target - r.total))) });
    form.appendChild(input);
    const b = el('button', { type: 'submit', className: 'is-primary', 'data-hall-goal-give': '' }, HALL_GOALS_TEXT.give(r.def.give.many));
    if (!have) markOff(b, HALL_GOALS_TEXT.giveNone(r.def.give.many));
    form.appendChild(b);
    form.addEventListener('submit', (e) => {
      e.preventDefault?.();
      if (!have) return;
      if (give(engine, Number(input.value))) closeNoteView();
    });
    c.appendChild(form);
  }
  mountNoteView(c, { label: HALL_GOALS_TEXT.title(r.giant) });
  last = `board:${r.id}`;
  publish(engine);
  return true;
}

const newOp = () => {
  const bytes = new Uint8Array(8);
  globalThis.crypto?.getRandomValues?.(bytes);
  if (!bytes.some(Boolean)) for (let i = 0; i < 8; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return `hreq-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
};

/** Bring n of the request's class: the save first (so the ledger sees them), then the server spends them. */
async function give(engine, n) {
  const g = pieces ? goals.get(pieces.group) : null;
  const def = g?.req?.def;
  if (!def?.give || !client) return false;
  const want = Math.max(1, Math.min(500, Math.floor(Number(n) || 0)));
  const have = demo ? 99 : countItem(engine.inv, def.give.cls);
  if (have < want) {
    tell(engine, have ? HALL_GOALS_TEXT.giveNone(def.give.many) : HALL_GOALS_TEXT.giveNone(def.give.many));
    return false;
  }
  const op = newOp();
  gives.set(op, { group: pieces.group, cls: def.give.cls, n: want, one: def.give.one, many: def.give.many });
  await persist(engine);
  if (client.send('hall_req_give', { group: pieces.group, op, class: def.give.cls, n: want }) === false) {
    gives.delete(op);
    return false;
  }
  last = `giving:${want}`;
  publish(engine);
  return true;
}

// ---------------------------------------------------------------------------
// The group card (groups-feature expandFor)
// ---------------------------------------------------------------------------

function cardLines(group) {
  const g = goals.get(Number(group?.id) || 0);
  if (!g || typeof document === 'undefined') return null;
  const box = el('div', { className: 'grp-hall-goals', 'data-group-hall-goals': String(g.group) });
  if (g.req) {
    const r = g.req;
    const line = r.done ? HALL_GOALS_TEXT.done(r.giant) : `${HALL_GOALS_TEXT.ask(r.giant, requestAsk(r.def, r.target))} ${HALL_GOALS_TEXT.progress(r.total, r.target)}.`;
    box.appendChild(el('p', {}, `${HALL_GOALS_TEXT.groupCard}: ${line}`));
  }
  if (g.seed) box.appendChild(el('p', {}, `${HALL_GOALS_TEXT.groupSeed}: ${HALL_GOALS_TEXT.seedSub(g.seed.stage)}.`));
  box.appendChild(el('p', {}, HALL_GOALS_TEXT.fulfilled(g.fulfilled)));
  return [box];
}

// ---------------------------------------------------------------------------
// QA: a made-up server in this page (the hall demo)
// ---------------------------------------------------------------------------

const DEMO_PEOPLE = Object.freeze({ 1: 'You', 2: 'Mabbie Grendel', 3: 'Tinker Pot', 4: 'Ollo Fennel' });

/** A realtime client stand-in for the hall demo: the goals of its group, as &hallreq= and &hallseed= ask. */
export function demoGoalsClient(search = globalThis.location?.search || '', now = Date.now()) {
  let q;
  try {
    q = new URLSearchParams(search);
  } catch {
    q = new URLSearchParams();
  }
  const hall = hallDemo();
  const group = HALL_DEMO_GROUP.id;
  const wk = gameWeek(now);
  const reqState = ['new', 'half', 'done'].includes(q.get('hallreq')) ? q.get('hallreq') : 'half';
  const seedState = ['none', 'planted', 'sprout', 'sapling', 'young', 'ready', 'harvested'].includes(q.get('hallseed')) ? q.get('hallseed') : 'none';
  const pickId = q.get('hallreqid');
  const pick = REQUEST_BY_ID[pickId] ? { def: REQUEST_BY_ID[pickId], giant: REQUEST_BY_ID[pickId].giant } : pickRequest(group, wk.n);
  const target = requestTarget(pick.def, 4);
  const by = new Map();
  if (reqState !== 'new') {
    const total = reqState === 'done' ? target : Math.floor(target / 2);
    by.set(2, Math.ceil(total * 0.5));
    by.set(3, Math.floor(total * 0.3));
    by.set(1, total - by.get(2) - by.get(3));
  }
  const stages = { planted: 0, sprout: 1, sapling: 2, young: 3, ready: 4 };
  const garden = Boolean(hall) && (hallDemoLevel(hall.stage) >= 1 || hall.stage === 'garden' || seedState !== 'none');
  const w = {
    req: { id: pick.def.id, giant: pick.giant, target, done: reqState === 'done' ? now - 3600e3 : 0 },
    fulfilled: reqState === 'done' ? 3 : 2,
    seed: seedState in stages ? { stage: stages[seedState], kind: 'trant_fruit', planted: now - 30 * 3600e3, stageAt: now - 3 * 3600e3, tends: { water: seedState === 'planted' ? [] : [2], fertilize: [], sing: [] }, tenders: new Map([[2, 3], [3, 2], [1, 1]]) } : null,
    seedWeek: seedState === 'harvested' || seedState in stages,
    lastSeed: seedState === 'harvested' ? { kind: 'trant_fruit', harvested: now - 600e3 } : null,
  };
  const handlers = new Map();
  const emit = (evt, msg) => {
    for (const fn of handlers.get(evt) || []) {
      try {
        fn(msg);
      } catch (err) {
        console.warn('hall goals demo', evt, err);
      }
    }
  };
  const later = (evt, msg) => setTimeout(() => emit(evt, msg), 120);
  const total = () => [...by.values()].reduce((a, b) => a + b, 0);
  const people = (m) => [...m].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, name: DEMO_PEOPLE[id] || 'Someone', n }));
  const state = () => ({
    t: 'hall_goals', on: true, group, job: HALL_DEMO_JOB, week: wk, active: 4, fulfilled: w.fulfilled,
    req: { ...w.req, total: total(), mine: by.get(1) || 0, by: people(by) },
    seed: w.seed ? { stage: w.seed.stage, ...(w.seed.stage >= SEED_READY ? { kind: w.seed.kind } : {}), planted: w.seed.planted, stageAt: w.seed.stageAt, growAt: stageTended(w.seed.tends, 2) ? w.seed.stageAt + 20 * 3600e3 : 0, helpers: 2, tends: w.seed.tends, by: people(w.seed.tenders) } : null,
    lastSeed: w.lastSeed, garden, canPlant: garden && !w.seed && !w.seedWeek, plantedWeek: w.seedWeek,
  });
  const say = (what, ok, extra = {}) => later('msg:hall_goal_said', { t: 'hall_goal_said', group, what, ok, ...extra });
  const count = (n) => {
    by.set(1, (by.get(1) || 0) + n);
    if (!w.req.done && total() >= w.req.target) {
      w.req.done = Date.now();
      w.fulfilled += 1;
      const d = REQUEST_BY_ID[w.req.id];
      later('msg:hall_goal_reward', { t: 'hall_goal_reward', id: `hgr-${group}-${wk.n}-1`, group, kind: 'request', giant: w.req.giant, favor: d.favor, mood: d.mood, items: d.items });
    }
  };
  const c = {
    demo: true,
    state: 'online',
    me: { id: 1, name: 'You' },
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, []);
      handlers.get(evt).push(fn);
      return () => handlers.set(evt, (handlers.get(evt) || []).filter((f) => f !== fn));
    },
    send(t, body = {}) {
      if (Number(body.group) && Number(body.group) !== group) return true;
      if (t === 'hall_goals_sync') later('msg:hall_goals', state());
      else if (t === 'hall_req_add') {
        if (w.req.done) say('add', false, { why: 'done', text: 'This week\'s request is already done.' });
        else {
          count(Number(body.n) || 0);
          say('add', true, { n: Number(body.n) || 0, act: body.act });
          later('msg:hall_goals', state());
        }
      } else if (t === 'hall_req_give') {
        if (w.req.done) say('give', false, { why: 'done', op: body.op, text: 'This week\'s request is already done.' });
        else {
          count(Number(body.n) || 0);
          say('give', true, { op: body.op, class: body.class, n: body.n });
          later('msg:hall_goals', state());
        }
      } else if (t === 'hall_seed_plant') {
        if (!garden || w.seed || w.seedWeek) say('plant', false, { why: 'week', text: garden ? HALL_GOALS_TEXT.plantedWeek : HALL_GOALS_TEXT.needGarden });
        else {
          w.seed = { stage: 0, kind: 'trant_fruit', planted: Date.now(), stageAt: Date.now(), tends: { water: [], fertilize: [], sing: [] }, tenders: new Map() };
          w.seedWeek = true;
          say('plant', true);
          later('msg:hall_goals', state());
        }
      } else if (t === 'hall_seed_tend') {
        const s = w.seed;
        if (!s || s.stage >= SEED_READY || !SEED_TENDS[body.verb] || s.tends[body.verb].includes(1)) say('tend', false, { verb: body.verb, why: 'tended', text: SEED_TENDS[body.verb] ? HALL_GOALS_TEXT.tendedAlready(SEED_TENDS[body.verb].done) : '' });
        else {
          s.tends[body.verb].push(1);
          s.tenders.set(1, (s.tenders.get(1) || 0) + 1);
          // The demo's other members have done the rest: a fully tended stage grows at once here.
          if (stageTended(s.tends, 1) && SEED_TEND_IDS.every((v) => s.tends[v].length)) {
            s.stage += 1;
            s.stageAt = Date.now();
            s.tends = { water: [], fertilize: [], sing: [] };
          }
          say('tend', true, { verb: body.verb });
          later('msg:hall_goals', state());
        }
      } else if (t === 'hall_seed_harvest') {
        const s = w.seed;
        if (!s || s.stage < SEED_READY) say('harvest', false, { why: 'not_yet', text: 'It isn\'t ready to harvest yet.' });
        else {
          const fruit = SEED_KINDS[s.kind].fruit;
          for (const [id, n] of s.tenders) if (id === 1) later('msg:hall_goal_reward', { t: 'hall_goal_reward', id: `hgs-${group}-${s.planted}-1`, group, kind: 'seed', items: [{ c: fruit, n: seedShare(n) }], label: SEED_KINDS[s.kind].label });
          w.lastSeed = { kind: s.kind, harvested: Date.now() };
          w.seed = null;
          say('harvest', true, { kind: s.kind });
          later('msg:hall_goals', state());
        }
      }
      return true;
    },
  };
  return c;
}

function demoStart(engine) {
  if (demo || mp(engine) || !hallDemo() || !hallGoalsOn()) return;
  demo = demoGoalsClient();
  attach(engine);
  const open = engine.param?.('hallgoalsopen');
  if (open) setTimeout(() => (open === 'seed' ? openSeedInfo(engine) : openBoard(engine)), 900);
}

/** The seed's card: its stage, what it still needs, who tended it. */
function openSeedInfo(engine) {
  const g = pieces ? goals.get(pieces.group) : null;
  if (!g || typeof document === 'undefined') return false;
  const s = g.seed;
  const c = card(HALL_GOALS_TEXT.groupSeed, s ? HALL_GOALS_TEXT.seed : HALL_GOALS_TEXT.seedPlot);
  c.dataset.hallGoalSeed = s ? String(s.stage) : 'plot';
  if (!s) c.appendChild(el('div', { className: 'hall-goal-line' }, g.canPlant ? HALL_GOALS_TEXT.seedPlotSub : g.garden ? HALL_GOALS_TEXT.plantedWeek : HALL_GOALS_TEXT.needGarden));
  else {
    c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.seedSub(s.stage)));
    bar(c, s.stage, SEED_READY);
    if (s.stage < SEED_READY) {
      const left = tendsLeft(s.tends);
      if (left.length || !stageTended(s.tends, s.helpers)) c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.stageNeeds(left.length ? left : SEED_TEND_IDS.map((v) => SEED_TENDS[v].label), s.helpers)));
      else c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.stageWait(inWords(s.growAt - Date.now()))));
    } else if (SEED_KINDS[s.kind]) c.appendChild(el('div', { className: 'hall-goal-line' }, `${SEED_KINDS[s.kind].label}: ${HALL_GOALS_TEXT.seedSub(s.stage)}.`));
    c.appendChild(el('h3', {}, HALL_GOALS_TEXT.seedHelpers));
    if (s.by.length) {
      const ul = el('ul');
      for (const p of s.by) ul.appendChild(el('li', {}, `${p.name}: ${p.n}`));
      c.appendChild(ul);
    } else c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.nobody));
  }
  mountNoteView(c, { label: HALL_GOALS_TEXT.seed });
  last = `seed:${s ? s.stage : 'plot'}`;
  publish(engine);
  return true;
}

// ---------------------------------------------------------------------------

export const hallGoalsFeature = {
  id: HALL_GOALS_FEATURE_ID,

  onStreetEnter(street, engine) {
    engineRef = engine;
    bounds = street?.bounds || {};
    clearPieces(engine);
    demoStart(engine);
    attach(engine);
    redraw(engine);
  },

  onStreetClear(engine) {
    clearPieces(engine);
    publish(engine);
  },

  onTick(_dt, _now, engine) {
    engineRef = engine;
    const now = Date.now();
    if (!client) attach(engine);
    // The site's group list comes after the connection: ask for groups not yet asked, now and then.
    if (client && now - syncAt > 5000) syncAll(engine);
    flush(now);
    if (!pieces && goals.size && hallStreetJob(engine.streetTsid)) redraw(engine);
  },

  onEvent(counter, amount, engine) {
    if (!hallGoalsOn() || !goals.size) return;
    counted(engine, counter, amount);
  },

  verbsFor(target, engine) {
    if (target?.featureId !== HALL_GOALS_FEATURE_ID || !pieces) return null;
    const g = goals.get(pieces.group);
    if (!g) return null;
    if (target.hallGoal === 'board') {
      const r = g.req;
      const verbs = [{ id: 'hall_goal_read', label: HALL_GOALS_TEXT.read, tooltip: HALL_GOALS_TEXT.board, enabled: true, durationMs: 0 }];
      if (r && !r.done) {
        const have = r.def.give ? (demo ? 99 : countItem(engine?.inv, r.def.give.cls)) : 1;
        verbs.push({ id: 'hall_goal_help', label: HALL_GOALS_TEXT.contribute, tooltip: r.def.give ? HALL_GOALS_TEXT.give(r.def.give.many) : HALL_GOALS_TEXT.actHow(REQUEST_ACTS[r.def.act]?.one || ''), enabled: have > 0, reason: have > 0 ? '' : HALL_GOALS_TEXT.giveNone(r.def.give?.many || ''), durationMs: 0 });
      }
      return verbs;
    }
    if (target.hallGoal === 'seed') {
      const s = g.seed;
      const verbs = [{ id: 'hall_seed_look', label: 'examine', tooltip: HALL_GOALS_TEXT.seed, enabled: true, durationMs: 0 }];
      if (!s) {
        verbs.unshift({ id: 'hall_seed_plant', label: HALL_GOALS_TEXT.plant, tooltip: HALL_GOALS_TEXT.seedPlotSub, enabled: g.canPlant, reason: g.canPlant ? '' : g.garden ? HALL_GOALS_TEXT.plantedWeek : HALL_GOALS_TEXT.needGarden, durationMs: 1500 });
        return verbs;
      }
      if (s.stage >= SEED_READY) {
        verbs.unshift({ id: 'hall_seed_harvest', label: HALL_GOALS_TEXT.harvest, tooltip: HALL_GOALS_TEXT.seedSub(s.stage), enabled: true, durationMs: 2000 });
        return verbs;
      }
      const me = myId(engine);
      for (const v of SEED_TEND_IDS) {
        const did = (s.tends[v] || []).includes(me);
        verbs.unshift({ id: `hall_seed_${v}`, label: SEED_TENDS[v].label, tooltip: SEED_TENDS[v].tip, enabled: !did, reason: did ? HALL_GOALS_TEXT.tendedAlready(SEED_TENDS[v].done) : '', durationMs: 1500 });
      }
      return verbs;
    }
    return null;
  },

  runVerb(target, verbId, engine) {
    if (target?.featureId !== HALL_GOALS_FEATURE_ID || !pieces) return false;
    const group = pieces.group;
    const g = goals.get(group);
    if (verbId === 'hall_goal_read') openBoard(engine);
    else if (verbId === 'hall_goal_help') {
      if (g?.req?.def.give) openBoard(engine);
      else if (g?.req) tell(engine, HALL_GOALS_TEXT.actHow(requestAsk(g.req.def, g.req.target)));
    } else if (verbId === 'hall_seed_look') openSeedInfo(engine);
    else if (verbId === 'hall_seed_plant') client?.send('hall_seed_plant', { group });
    else if (verbId === 'hall_seed_harvest') client?.send('hall_seed_harvest', { group });
    else if (/^hall_seed_(water|fertilize|sing)$/.test(verbId)) client?.send('hall_seed_tend', { group, verb: verbId.slice('hall_seed_'.length) });
    else return false;
    return true;
  },

  /** groups-feature: this week's request and the seed under a hall's group, or null. */
  groupHallExtras({ group } = {}) {
    if (!hallGoalsOn()) return null;
    return cardLines(group);
  },

  save() {
    return applied.length ? { applied: [...applied] } : undefined;
  },

  restore(slice, engine) {
    engineRef = engine;
    applied = Array.isArray(slice?.applied) ? slice.applied.filter((id) => typeof id === 'string' && /^hg[rs]-/.test(id)).slice(-APPLIED_KEEP) : [];
  },

  /** Tests. */
  _setClient(c, engine) {
    client = null;
    testClient = c;
    attach(engine);
  },
  _state() {
    return { goals, pieces: pieces ? { job: pieces.job, group: pieces.group, board: { x: pieces.board.x, y: pieces.board.y }, seed: pieces.seed ? { x: pieces.seed.x, y: pieces.seed.y } : null } : null, queue: new Map(queue), inflight: new Map(inflight), applied: [...applied], last };
  },
  _give(engine, n) {
    return give(engine, n);
  },
  _flush(now = Date.now() + FLUSH_MS * 100) {
    flush(now);
  },
  _reset() {
    for (const off of offs) off?.();
    offs = [];
    goals = new Map();
    client = null;
    synced = new Set();
    syncAt = 0;
    pieces = null;
    queue = new Map();
    inflight = new Map();
    flushAt = 0;
    gives = new Map();
    applied = [];
    applying = new Set();
    last = '';
    demo = null;
    testClient = null;
    setHallGoals(false);
  },
};

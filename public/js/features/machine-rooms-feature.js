/**
 * Community machine rooms (register rows G156, G169, G175, G193), as a feature
 * module (see js/feature-host.js).
 *
 * - Indoors: the Meadow and Besara rooms are archived, so street-ecology.json
 *   keeps them indoors (interior: no fallback piggies, trees, vendor or
 *   shrine, no quoins). The Forest Community Machine Room
 *   (js/forest-machine-room.js, tools/build-forest-machine-room.mjs) has no
 *   location XML, so build-street-ecology.mjs cannot write its row: this
 *   feature answers it through ecologyOverride, the same row the archived
 *   rooms carry.
 * - Machines (G169, js/machine-rooms.js): each room's Fuelmakers,
 *   Blockmakers, Woodworkers and Metal Machines stand on the floor. Anyone
 *   can use or refuel them; nobody can pick them up or take them apart
 *   (machine_base isInCraftingAltar). "Use" opens the Make panel on that
 *   machine (engine.openMakeStation): its recipes, its own tank (saved per
 *   room in the street slot, 50/200 to start), no machine needed in the pack.
 * - Wait and collect (G175): Make in the panel starts a job on the machine
 *   instead of making in your hands. The ingredients go in now, the panel
 *   closes, and the machine works for the source's job time (count * wait_ms
 *   + 2200 ms) whether you stay or leave. When it is done the recipe runs on
 *   the machine (engine.makeStationJob: its tank pays the fuel, the badge
 *   counters count), READY plays, the machine calls you, and the output waits
 *   in it until you Collect it (6 game days at most). While it runs, Use says
 *   "The machine is still running. N remaining." The machine hums (ACTIVE, or
 *   Metal Music) while you are in the room and shows a progress bar.
 * - Art states (G193, js/machine-art.js): each machine plays its own SWF
 *   states from Tiny Speck's sheets: assembled when idle; loadOpen, loadClose
 *   and active through a job; ready (its own blinking light) while your stuff
 *   waits; collectOpen and collectClose when you Collect.
 * - Low fuel (G193): when a job leaves the tank at 10 or less the machine says
 *   "I am low on fuel!" for 10 s, and again every 30 s while you are in the
 *   room and the tank stays that low (machine_base use, lowFuelAlert).
 * - Each finished job rolls the source's "Altar bonus!" drop table once
 *   (onMakingComplete), with the preface on every activity line.
 * - Metal Music (G175): a room's Metal Machine has Turn Music Off / On with
 *   the Making Metal card (metalmaker.js:46-101), its own setting.
 * - Notice Board: furnitureRow hangs one on the right wall of every room,
 *   the Forest's included (it has no archived furniture row).
 *
 * QA (doordemo enters through the door that leads in):
 *   Meadow  ?autostart=1&questoffer=off&doordemo=GCR10K3BPJK1U6F&doorindex=0&doorautoplay=1
 *   Besara  ?autostart=1&questoffer=off&doordemo=GA9G6MA4P6923PH&doorindex=0&doorautoplay=1
 *   Forest  ?autostart=1&questoffer=off&doordemo=GLI23FELDHD1O3C&doorindex=0&doorautoplay=1
 *   &machineroomdemo=fuelmaker|blockmaker|woodworker|metalmaker grants the
 *   machine's skill and one job's ingredients and stands you beside the
 *   first one; &machineroomautoplay=1 uses it and starts one job
 *   (=collect also collects it when it is done); &machineroomjobms=N sets
 *   the job time (QA only); &machineroomroll=0..100 fixes the bonus roll
 *   (randInt(0, 100)); &machineroommusic=1 gives the Making Metal card;
 *   &machineroomseed=<class>:<seconds> puts a job you started earlier on
 *   that class's first machine, N seconds from done (0: done, output waiting).
 *   &machineartstate=<state> (machine-art-feature) shows every machine in one
 *   art state, for screenshots.
 * Canvas data: machineRoom (the room's tsid, or ''), machineRoomMachines,
 *   machineRoomFuel (id=fuel,...), machineRoomJobs (id=seconds left,...),
 *   machineRoomWaiting (ids with output waiting), machineRoomBonus (bonus
 *   rolls paid), machineRoomLast (the last line or verb result), machineRoomArt
 *   (id=state,... as drawn).
 */

import { forestMachineRoomEcology, isForestMachineRoomTsid } from '../forest-machine-room.js?v=61f0117b';
import {
  CALL_PLAYER_LINES,
  MACHINE_HITBOX,
  MACHINE_LABELS,
  ALL_MACHINE_ROOM_TSIDS,
  MACHINE_SKILLS,
  SOLO_USER,
  altarBonusLine,
  altarBonusTable,
  collectLine,
  contentsExpired,
  hasContents,
  jobRunning,
  jobSecondsLeft,
  machineJobMs,
  machineMadeLine,
  machineRoomFurnitureRow,
  machineRoomLayout,
  machineTank,
  refuelCount,
  roomMachineVerbs,
  runningSoundKey,
  secondsToString,
  takeJobIngredients,
  tankFuel,
  waitingClassFor,
  fixedMachineId,
  localMachineId,
  machineRoomPlace,
  machineRoomSlug,
  normalizeFixedMachine,
} from '../machine-rooms.js?v=e66c576d';
import { FUEL_CELL, FUEL_PER_CELL, FRESH_FUEL, refuelMachine, MAX_FUEL } from '../machines.js?v=c4e7255c';
import { setToolRemaining } from '../tools.js?v=ea13537f';
import { isMachineOp, jobFuel, jobLimit } from '../home-machines.js?v=2e4dbfd6';
import { RECIPE_CATALOG } from '../making.js?v=fa88ae54';
import { playMachineOutputOverlay } from '../overlays.js?v=fdf747d6';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { saveStore } from '../save-store.js?v=26cb01ad';
import { answerWaitMs, offlineLine } from '../online-request.js?v=5fa7a635';
import { characterOf } from '../character-guard.js?v=510034a7';
import { DROP_ITEMS, applyDropResult, isEmptyDrop, rollDropTable } from '../drop-tables.js?v=e2bd83de';
import { ITEM_CATALOG, addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { topUpMetabolic } from '../metabolics.js?v=48f784bf';
import { getSkillCatalog } from '../content-catalogs.js?v=f7887cfb';
import { worldToScreen } from '../street-model.js?v=baab7932';
import { nearestSurfaceY } from '../walk-surface.js?v=16fd1968';
import { textureFromUrl } from '../textures.js?v=11bd5173';
import { createSheetLoader } from '../sprite-sheets.js?v=c1e7c6b1';
import {
  LOW_FUEL_BUBBLE_MS,
  LOW_FUEL_LINE,
  LOW_FUEL_REPEAT_MS,
  MACHINE_ART_SHEETS,
  isLowFuel,
  machineFrame,
  machineSheetDef,
  roomMachineState,
} from '../machine-art.js?v=233ae16e';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { standOnFeet } from '../sprite-feet.js?v=d14cf546';
import { hallRoomJob } from '../group-hall-room.js?v=455924f5';
import { markStreetEntity } from '../street-render.js?v=5645d70c';

export const MACHINE_ROOMS_FEATURE_ID = 'machine-rooms';
const MUSIC_CARD = 'metalmaking_music';
/** QA (#1192): the Blockmaker fuel cards machineroomcard may own. */
const QA_FUEL_CARDS = Object.freeze(['blockmaking_save_fuel_1', 'blockmaking_save_fuel_2']);

/** One job's ingredients per machine, for the QA demo (catalog_recipes.js). */
const DEMO_JOBS = Object.freeze({
  fuelmaker: { recipe: 'Fuel Cell', key: 'fuel_cell', id: '192', output: 'fuel_cell', waitMs: 20000, items: { jellisac_clump: 12, peat: 8, white_gas: 2 } },
  blockmaker: { recipe: 'Urth Block', key: 'grade_aa_earth_block', id: '190', output: 'grade_aa_earth_block', waitMs: 15000, items: { earth: 5, loam: 2, heavy_gas: 1 } },
  woodworker: { recipe: 'Board', key: 'board', id: '253', output: 'board', waitMs: 2500, items: { plank: 4 } },
  metalmaker: { recipe: 'Metal Rod', key: 'metal_rod', id: '279', output: 'metal_rod', waitMs: 10000, items: { tin: 1, plain_metal: 1 } },
});

let machines = [];
let roomTsid = '';
let bonusPaid = 0;
let last = '';
let demoDone = false;
let seedDone = false;
let timers = [];
/** Saved: machine id -> { room, classTsid, key, recipeId, name, qty, held, startedAt, readyAt, user }. */
let jobs = {};
/** Saved: machine id -> { room, classTsid, items: { classTsid: n }, at }: output waiting (setContents). */
let contents = {};
/** Saved: Metal Machine ids with their music turned off (music_on is on by default). */
let musicOff = {};
let loops = new Map();
let musicHold = null;
let tickMs = 0;
/** Machine id -> when you last collected from it (the collectOpen / collectClose states). */
let collectedAt = {};
/** Machine id -> when it next says it is low on fuel (lowFuelAlert's 30 s timer). */
let lowFuelNext = {};
let sheetLoader = null;
let artResnapTimer = null;
let artResnapMicrotask = false;

// #1507: multiplayer shared-state for fixed room machines (routed through HomeMachines.php + home_machines.go).
const MP_REQ_BASE = 500_000_000;
let currentEngine = null;
let boundClient = null;
let boundOff = [];
let lastClientState = '';
let siteApi = null;
let mpMachines = new Map();
/** Saved (online): op -> { room, machine, wireId, classTsid, key, recipeId, name, qty, held, readyAt }. */
let mpJobs = {};
let mpReq = MP_REQ_BASE;
let mpSent = new Map();
let mpChecked = new Set();
let mpRefuelMore = null;
let mpLoaded = false;
let mpLoading = '';
let mpRetryAt = 0;

const later = (fn, ms) => timers.push(setTimeout(fn, ms));
const now = () => Date.now();

function mpClient(engine) {
  return engine?.mode === 'multiplayer' ? engine.query?.('realtimeClient') || null : null;
}

function isOnline(engine) {
  return Boolean(mpClient(engine));
}

function myUser(engine) {
  const client = mpClient(engine);
  if (!client) return SOLO_USER;
  return String(Number(client.me?.id) || characterOf() || 0);
}

function jobFor(m, engine = currentEngine) {
  if (isOnline(engine)) return mpMachines.get(m.def.id)?.job || null;
  return jobs[m.def.id] || null;
}

function waitingForMe(m, engine = currentEngine, t = now()) {
  if (isOnline(engine)) {
    const rm = mpMachines.get(m.def.id);
    if (!rm) return false;
    const u = myUser(engine);
    if (rm.waiting.includes(u)) return true;
    return Boolean(rm.job && !jobRunning(rm.job, t) && rm.job.user === u);
  }
  return hasContents(contents[m.def.id]);
}

function musicOnFor(m, engine = currentEngine) {
  if (isOnline(engine)) return mpMachines.get(m.def.id)?.music !== false;
  return !musicOff[m.def.id];
}

function getSite() {
  if (siteApi) return siteApi;
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  let nonce = /^[0-9a-f]{10}$/.test(String(boot.nonce || '')) ? String(boot.nonce) : '';
  const base = (typeof document !== 'undefined' && document.baseURI) || 'http://localhost/';
  const api = new URL('wp-json/groddle/v1/', base).href;
  const nonceUrl = boot.nonceUrl || new URL('wp-admin/admin-ajax.php?action=rest-nonce', base).href;
  async function refresh() {
    try {
      const res = await fetchRetry(nonceUrl, { credentials: 'same-origin', cache: 'no-store' });
      const text = String(await res.text()).trim();
      if (res.ok && /^[0-9a-f]{10}$/.test(text)) {
        nonce = text;
        return true;
      }
    } catch { /* fallback below */ }
    return false;
  }
  async function call(path) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const headers = nonce ? { 'X-WP-Nonce': nonce } : {};
      let res;
      try {
        res = await fetchRetry(api + path, { credentials: 'same-origin', cache: 'no-store', headers });
      } catch {
        throw Object.assign(new Error('You need to be online to do that.'), { status: 0 });
      }
      const fresh = res.headers?.get?.('X-WP-Nonce');
      if (fresh) nonce = fresh;
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.status === 403 && data?.code === 'rest_cookie_invalid_nonce' && attempt === 0 && (await refresh())) continue;
      if (!res.ok) throw Object.assign(new Error(typeof data?.message === 'string' ? data.message : "That didn't work. Try again in a moment."), { status: res.status });
      return data;
    }
    throw new Error("That didn't work. Try again in a moment.");
  }
  siteApi = {
    room: (slug) => call(`machine-rooms/${slug}/machines`),
  };
  return siteApi;
}

function unbindClient() {
  for (const off of boundOff) if (typeof off === 'function') off();
  boundOff = [];
  boundClient = null;
  lastClientState = '';
}

function bindClient(engine) {
  const client = mpClient(engine);
  if (!client) return null;
  if (boundClient === client) return client;
  unbindClient();
  boundClient = client;
  lastClientState = String(client.state || '');
  const offDone = client.on?.('msg:home_machine_done', (msg) => onMpDone(msg));
  const offChanged = client.on?.('msg:home_machine_changed', (msg) => onMpChanged(msg));
  if (typeof offDone === 'function') boundOff.push(offDone);
  if (typeof offChanged === 'function') boundOff.push(offChanged);
  return client;
}

function applyGoods(engine, goods, sign) {
  for (const row of Array.isArray(goods?.items) ? goods.items : []) {
    const cls = String(row?.c || '');
    const n = Math.max(0, Math.floor(Number(row?.n) || 0));
    if (!cls || !n) continue;
    if (sign > 0) {
      ensureItem(cls);
      addItem(engine.inv, cls, n);
    } else removeItem(engine.inv, cls, Math.min(n, countItem(engine.inv, cls)));
  }
}

function goodsCounts(goods) {
  const out = {};
  for (const row of Array.isArray(goods?.items) ? goods.items : []) {
    const cls = String(row?.c || '');
    const n = Math.max(0, Math.floor(Number(row?.n) || 0));
    if (cls && n) out[cls] = (out[cls] || 0) + n;
  }
  return out;
}

function heldOf(r) {
  const out = {};
  for (const row of Array.isArray(r?.gave?.items) ? r.gave.items : []) out[String(row.c)] = Math.max(0, Math.floor(Number(row.n) || 0));
  return out;
}

function applyReceipt(engine, r, sign) {
  if (!r?.op || engine.query?.('ledgerReceipt', String(r.op), engine) === false) return false;
  applyGoods(engine, sign > 0 ? r.got : r.gave, sign);
  engine.refreshPack?.();
  engine.updateHud?.();
  return true;
}

function applyRemoteMachine(engine, rm) {
  if (!rm) return;
  const place = machineRoomPlace(roomTsid);
  if (place && rm.place && rm.place !== place) return;
  const prev = mpMachines.get(rm.id) || null;
  mpMachines.set(rm.id, rm);
  const m = machines.find((row) => row.def.id === rm.id);
  if (m) {
    // #1753: update the tank through setToolRemaining so row.copies stays in step with row.remaining
    // (leaving row.copies stale caused toolRunsLeft() to cap Make at the pre-refuel fuel).
    if (m.tank) setToolRemaining(m.tank, m.def.classTsid, rm.fuel);
    if (isLowFuel(rm.fuel)) {
      if (!lowFuelNext[m.def.id]) lowFuelNext[m.def.id] = now() + LOW_FUEL_REPEAT_MS;
      if (prev && !isLowFuel(prev.fuel) && rm.fuel < prev.fuel) {
        lowFuelNext[m.def.id] = now() + LOW_FUEL_REPEAT_MS;
        engine.say?.(m.target, LOW_FUEL_LINE, LOW_FUEL_BUBBLE_MS);
      }
    } else {
      delete lowFuelNext[m.def.id];
    }
    if (m.target) m.target.subtitle = subtitle(m, now(), engine);
  }
  syncSounds(engine);
  publish(engine);
}

async function loadRoom(engine) {
  const tsid = roomTsid;
  const slug = machineRoomSlug(tsid);
  if (!tsid || !slug || !isOnline(engine) || mpLoading === tsid) return;
  mpLoading = tsid;
  try {
    const answer = await getSite().room(slug);
    if (roomTsid !== tsid) return;
    const offset = now() - (Number(answer?.now) || now());
    const list = Array.isArray(answer?.fixed) ? answer.fixed : [];
    for (const raw of list) {
      const rm = normalizeFixedMachine(raw, offset);
      if (rm) applyRemoteMachine(engine, rm);
    }
    mpLoaded = true;
    mpRetryAt = 0;
    publish(engine);
  } catch (err) {
    if (roomTsid === tsid) {
      last = `load-failed:${err?.status ?? ''}`;
      mpRetryAt = now() + 5000;
      publish(engine);
    }
  } finally {
    if (mpLoading === tsid) mpLoading = '';
  }
}

function sendMpAct(engine, verb, m, extra = {}) {
  const client = bindClient(engine);
  if (!client || client.state !== 'online') {
    say(engine, offlineLine(client), false);
    return false;
  }
  mpReq += 1;
  const req = mpReq;
  const wireId = fixedMachineId(m.def.id);
  mpSent.set(req, { verb, id: m.def.id, wireId, room: roomTsid, classTsid: m.def.classTsid, at: now(), extra });
  const ok = client.send('home_machine', { req, owner: 0, verb, id: wireId, ...extra });
  if (ok === false) {
    mpSent.delete(req);
    say(engine, offlineLine(client), false);
    return false;
  }
  last = `sent:${verb}:${m.def.id}`;
  publish(engine);
  return true;
}

function sendMpRefuel(engine, m, all = false) {
  const go = () => sendMpAct(engine, 'refuel', m, all ? { all: true } : {});
  const f = saveStore?.flush?.();
  if (f?.then) f.then(go, go);
  else go();
}

function onMpDone(msg) {
  const req = Number(msg?.req);
  const ask = mpSent.get(req);
  if (!ask) return;
  mpSent.delete(req);
  const engine = currentEngine;
  if (!engine) return;
  const offset = now() - (Number(msg?.now) || now());
  const rm = normalizeFixedMachine(msg?.machine, offset);
  if (msg?.status !== 'settled') {
    if (msg?.verb === 'refuel') mpRefuelMore = null;
    if (rm) applyRemoteMachine(engine, rm);
    last = `no:${msg?.verb || ask.verb}:${msg?.why || ''}`;
    engine.toast?.(String(msg?.text || "That didn't work. Try again in a moment."), 3000);
    publish(engine);
    return;
  }
  const verb = String(msg?.verb || ask.verb || '');
  if (verb === 'use' && rm) {
    applyReceipt(engine, msg.receipt, -1);
    if (rm.job && isMachineOp(msg.op)) {
      const key = String(ask.extra?.key || '');
      const recipe = RECIPE_CATALOG[key];
      mpJobs[msg.op] = {
        room: ask.room || roomTsid,
        machine: rm.id,
        wireId: rm.wireId,
        classTsid: rm.classTsid,
        key,
        recipeId: String(recipe?.id ?? ''),
        name: rm.job.name || recipe?.name || key,
        qty: rm.job.qty,
        held: heldOf(msg.receipt),
        readyAt: rm.job.readyAt,
      };
      engine.toast?.(`${MACHINE_LABELS[rm.classTsid] || rm.classTsid}: making ${rm.job.name} (x${rm.job.qty}), ${secondsToString(Math.round((rm.job.readyAt - now()) / 1000))} to go.`, 2800);
      const liveM = machines.find((p) => p.def.id === rm.id || p.def.wireId === rm.wireId);
      if (liveM) playMachineOutputOverlay(engine, liveM.sprite || liveM.target?.sprite, rm.classTsid, key || recipe?.id);
    }
    applyRemoteMachine(engine, rm);
    last = `start:${rm.id}:${ask.extra?.key || ''}x${rm.job?.qty || ask.extra?.qty || 1}`;
  } else if (verb === 'refuel' && rm) {
    applyReceipt(engine, msg.receipt, -1);
    applyRemoteMachine(engine, rm);
    const cells = Math.max(1, Number(msg.cells) || 1);
    engine.achievement?.('machines:refueled', 1);
    engine.achievement?.('machines:refueled_for_others', 1);
    const line = `You added ${cells} Fuel Cell${cells === 1 ? '' : 's'}. Fuel: ${rm.fuel}/${MAX_FUEL}.`;
    engine.updateHud?.();
    say(engine, line, true);
    const more = mpRefuelMore;
    mpRefuelMore = null;
    const m = machines.find((row) => row.def.id === rm.id);
    if (more && more.id === rm.id && more.left > 0 && m && rm.fuel <= MAX_FUEL - FUEL_PER_CELL && countItem(engine.inv, FUEL_CELL) > 0) {
      mpRefuelMore = more.left > 1 ? { id: rm.id, left: more.left - 1 } : null;
      sendMpRefuel(engine, m, false);
    }
  } else if (verb === 'collect' && rm) {
    applyReceipt(engine, msg.receipt, 1);
    collectedAt[rm.id] = now();
    applyRemoteMachine(engine, rm);
    const m = machines.find((row) => row.def.id === rm.id);
    if (m) m.near = false;
    engine.playSound?.('COLLECT', { volume: 0.6 });
    const line = collectLine(rm.classTsid, goodsCounts(msg.receipt?.got));
    engine.updateHud?.();
    say(engine, line, true);
  } else if (verb === 'music' && rm) {
    applyRemoteMachine(engine, rm);
    last = `music:${rm.music ? 'on' : 'off'}:${rm.id}`;
  } else if (rm) {
    applyRemoteMachine(engine, rm);
  }
  engine.save?.();
  publish(engine);
}

function onMpChanged(msg) {
  if (!localMachineId(msg?.machine?.id)) return;
  const engine = currentEngine;
  if (!engine || !roomTsid) return;
  const offset = now() - (Number(msg?.now) || now());
  const rm = normalizeFixedMachine(msg.machine, offset);
  if (!rm || rm.place !== machineRoomPlace(roomTsid)) return;
  applyRemoteMachine(engine, rm);
}

function creditMpJobs(engine, t) {
  for (const [op, job] of Object.entries(mpJobs)) {
    if (t < job.readyAt) continue;
    delete mpJobs[op];
    const scratch = machineTank({ condition: { [job.classTsid]: { remaining: MAX_FUEL } } }, job.classTsid);
    const res = engine.makeStationJob?.({ key: job.key, qty: job.qty, hold: { ...(job.held || {}) }, tool: job.classTsid, toolState: scratch }) || { made: 0, xp: 0, msgs: [] };
    const made = res.made > 0 ? res.made : job.qty;
    const line = machineMadeLine(job.name || RECIPE_CATALOG[job.key]?.name || job.key, made, res.xp);
    engine.playSound?.('READY', { volume: 0.55 });
    engine.pushActivity?.(line);
    last = line;
    const m = machines.find((row) => row.def.id === job.machine);
    if (m) {
      callPlayer(engine, m);
      m.near = true;
    } else {
      engine.toast?.(`${MACHINE_LABELS[job.classTsid] || job.classTsid}: ${line}`, 4200);
    }
    for (const msg of res.msgs || []) if (msg && made > 0) engine.pushActivity?.(msg);
    altarBonus(engine, job.classTsid, job.recipeId || String(RECIPE_CATALOG[job.key]?.id ?? ''), made, job.room);
    if (isOnline(engine)) {
      if (m && roomTsid === job.room) sendMpAct(engine, 'check', m);
      else {
        const slug = machineRoomSlug(job.room);
        if (slug) getSite().room(slug).catch(() => {});
      }
    }
    syncSounds(engine);
    engine.updateHud?.();
    publish(engine);
    engine.save?.();
  }
}

function skillName(id) {
  return getSkillCatalog()?.[id]?.name || String(id || '').replace(/_\d+$/, '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

const upgrades = (engine) => engine.pc?.imaginationUpgrades || [];
const hasMusicCard = (engine) => upgrades(engine).includes(MUSIC_CARD);

function publish(engine) {
  const t = now();
  engine.setData?.('machineRoomMachines', String(machines.length));
  engine.setData?.('machineRoomFuel', machines.map((m) => `${m.def.id}=${tankFuel(m.tank, m.def.classTsid)}`).join(','));
  engine.setData?.('machineRoomJobs', machines.filter((m) => jobFor(m, engine)).map((m) => `${m.def.id}=${jobSecondsLeft(jobFor(m, engine), t)}`).join(','));
  engine.setData?.('machineRoomWaiting', machines.filter((m) => waitingForMe(m, engine, t)).map((m) => m.def.id).join(','));
  engine.setData?.('machineRoomBonus', String(bonusPaid));
  engine.setData?.('machineRoomLast', last);
  engine.setData?.('machineRoomArt', machines.map((m) => `${m.def.id}=${m.art || 'icon'}`).join(','));
}

function subtitle(m, t = now(), engine = currentEngine) {
  const job = jobFor(m, engine);
  if (jobRunning(job, t)) {
    const left = secondsToString(jobSecondsLeft(job, t));
    const mine = (job.user || SOLO_USER) === myUser(engine);
    return mine ? `Working · ${left} left` : `In use · ${left} left`;
  }
  if (waitingForMe(m, engine, t)) return 'Done · your stuff is waiting';
  return `Community machine · Fuel ${tankFuel(m.tank, m.def.classTsid)}/${MAX_FUEL}`;
}

/** The room tank for a machine id (live sprite row first, else the street slot). */
function tankFor(engine, id, room, classTsid) {
  const m = machines.find((row) => row.def.id === id);
  if (m) return m.tank;
  const slot = engine.streetSlot?.(MACHINE_ROOMS_FEATURE_ID, room);
  if (!slot) return machineTank(null, classTsid);
  slot.tanks ||= {};
  slot.tanks[id] = machineTank(slot.tanks[id], classTsid);
  return slot.tanks[id];
}

function spawnFx(engine, m) {
  const { PIXI } = engine;
  if (!PIXI?.Graphics || !PIXI?.Container) return;
  const fx = new PIXI.Container();
  // #970: just over its machine, in the machine's own holder.
  fx.zIndex = itemZ(m.def.classTsid, 0.5);
  const bar = new PIXI.Graphics();
  fx.addChild(bar);
  engine.entityLayer.addChild(fx);
  m.fx = { root: fx, bar, drawn: '' };
}

function clearArtResnap() {
  if (artResnapTimer) {
    clearTimeout(artResnapTimer);
    artResnapTimer = null;
  }
  artResnapMicrotask = false;
}

/**
 * R51 (#1493): ask the street minimap for a fresh snapshot once machine SWF sheets replace the
 * placeholder icons, coalesced so multiple machines finishing on entry trigger one resnap.
 */
function queueArtResnap(engine) {
  const allLoaded = machines.length > 0 && machines.every((row) => row.frames);
  if (allLoaded) {
    if (artResnapTimer) {
      clearTimeout(artResnapTimer);
      artResnapTimer = null;
    }
    if (artResnapMicrotask) return;
    artResnapMicrotask = true;
    Promise.resolve().then(() => {
      artResnapMicrotask = false;
      if (!machines.length) return;
      engine.query?.('resnapMiniMap', 'machine-art', engine);
    });
    return;
  }
  if (artResnapTimer || artResnapMicrotask) return;
  artResnapTimer = setTimeout(() => {
    artResnapTimer = null;
    if (!machines.length) return;
    engine.query?.('resnapMiniMap', 'machine-art', engine);
  }, 80);
}

/** Swap the icon for the machine's state sheet once it loads (G193). */
function loadArt(engine, m) {
  const def = machineSheetDef(m.def.classTsid);
  if (!def || !engine.PIXI?.Rectangle) return;
  sheetLoader ||= createSheetLoader(engine.PIXI);
  sheetLoader.load(def).then(() => {
    if (!machines.includes(m) || m.sprite.destroyed) return;
    const frames = sheetLoader.frames(def);
    if (!frames.length) return;
    const s = MACHINE_ART_SHEETS[m.def.classTsid];
    m.frames = frames;
    // The registration x (getAssetInfo) and the idle art's bottom on the floor.
    m.sprite.anchor.set(s.ax / s.fw, s.ay / s.fh);
    const k = machineFrame(m.def.classTsid, 'assembled', 0);
    if (k >= 0 && frames[k]) {
      m.frame = k;
      m.sprite.texture = frames[k];
    } else {
      m.frame = -1;
    }
    queueArtResnap(engine);
  });
}

function spawnMachines(engine, street, layout) {
  const online = isOnline(engine);
  const slot = online ? {} : (engine.streetSlot?.(MACHINE_ROOMS_FEATURE_ID, street.tsid) || {});
  slot.tanks ||= {};
  const { PIXI } = engine;
  for (const def of layout.machines) {
    const tank = online
      ? machineTank({ condition: { [def.classTsid]: { remaining: mpMachines.get(def.id)?.fuel ?? FRESH_FUEL } } }, def.classTsid)
      : (slot.tanks[def.id] = machineTank(slot.tanks[def.id], def.classTsid));
    const p = worldToScreen(street, def.x, -130);
    const y = nearestSurfaceY(engine.platforms, p.x, p.y) ?? p.y;
    const sprite = new PIXI.Sprite(textureFromUrl(`assets/sprites/icons/${def.classTsid}.webp`));
    standOnFeet(sprite);
    sprite.x = p.x;
    sprite.y = y;
    // #970: a machine is a normal item (metalmaker.js 1730 in_background false), drawn over the
    // Notice Board, a background item (bag_notice_board.js 260 in_background true), as in Glitch.
    sprite.zIndex = itemZ(def.classTsid);
    markStreetEntity(sprite, 'machine');
    engine.entityLayer.addChild(sprite);
    const m = { def, sprite, baseY: sprite.y, tank, target: null, near: false, fx: null, frames: null, frame: -1, art: '' };
    m.target = engine.register({
      classId: def.classTsid,
      featureId: MACHINE_ROOMS_FEATURE_ID,
      label: MACHINE_LABELS[def.classTsid] || def.classTsid,
      subtitle: subtitle(m, now(), engine),
      sprite,
      roomMachine: def.id,
    });
    spawnFx(engine, m);
    machines.push(m);
    loadArt(engine, m);
    // A tank left at 10 or less is still on lowFuelAlert's 30 s timer when you come back.
    if (isLowFuel(tankFuel(m.tank, def.classTsid)) && !lowFuelNext[def.id]) lowFuelNext[def.id] = now() + LOW_FUEL_REPEAT_MS;
  }
}

function machineFor(target) {
  return machines.find((m) => m.target === target) || null;
}

function say(engine, msg, ok = true) {
  last = msg;
  engine.toast?.(msg);
  if (ok) engine.pushActivity?.(msg);
  publish(engine);
}

function callPlayer(engine, m) {
  const line = CALL_PLAYER_LINES[Math.floor(Math.random() * CALL_PLAYER_LINES.length)];
  engine.say?.(m.target, line, 3000);
}

/** The hum while a machine of yours runs in this room (onPlayerEnter, onMakingStart, finishMakingKnown :742-744). */
function syncSounds(engine) {
  const t = now();
  const u = myUser(engine);
  const want = new Set();
  for (const m of machines) {
    const job = jobFor(m, engine);
    if (jobRunning(job, t) && (job.user || SOLO_USER) === u) {
      want.add(runningSoundKey(m.def.classTsid, { upgrade: hasMusicCard(engine), musicOn: musicOnFor(m, engine) }));
    }
  }
  for (const [key, loop] of loops) {
    if (!want.has(key)) {
      loop?.stop?.();
      loops.delete(key);
    }
  }
  if (!want.has('METALMAKER') && musicHold) {
    musicHold();
    musicHold = null;
  }
  for (const key of want) {
    if (key === 'METALMAKER' && !musicHold) musicHold = engine.holdStreetMusic?.() || null;
    if (!loops.has(key)) loops.set(key, engine.playSoundLoop?.(key, { volume: key === 'METALMAKER' ? 0.5 : 0.36 }) || null);
  }
}

function stopSounds() {
  for (const loop of loops.values()) loop?.stop?.();
  loops = new Map();
  if (musicHold) {
    musicHold();
    musicHold = null;
  }
}

/**
 * onMakingComplete for a room machine: one roll of the recipe's table, once per finished job. In a
 * group hall's own machine room whose group's shrine has the bonus perk (lane hallshrine, ours:
 * features/group-hall-shrine-feature.js hallShrinePerk), a second roll of the same table.
 */
function altarBonus(engine, classTsid, recipeId, made, room = engine?.streetTsid) {
  const table = made > 0 ? altarBonusTable(classTsid, recipeId) : null;
  if (!table) return;
  const hall = hallRoomJob(room);
  const rolls = hall && engine.query?.('hallShrinePerk', 'bonus', hall) === true ? 2 : 1;
  for (let i = 0; i < rolls; i += 1) altarRoll(engine, table);
}

function altarRoll(engine, table) {
  const forced = engine.param?.('machineroomroll');
  const rng = forced != null && forced !== '' ? () => (Math.max(0, Math.min(100, Number(forced) || 0)) + 0.5) / 101 : Math.random;
  const result = rollDropTable(table, rng);
  if (isEmptyDrop(result)) return;
  for (const it of result.items) {
    const meta = DROP_ITEMS[it.classTsid];
    if (meta && (!ITEM_CATALOG[it.classTsid] || /^Item /.test(ITEM_CATALOG[it.classTsid].desc || ''))) {
      ensureItem(it.classTsid, { label: meta.label, namePlural: meta.plural, desc: meta.desc || undefined, baseCost: meta.baseCost });
    }
  }
  const pc = engine.pc;
  const paid = applyDropResult(result, { inv: engine.inv, pc, addItem });
  bonusPaid += 1;
  const p = engine.player;
  let lift = 0;
  for (const line of paid.lines) {
    const text = altarBonusLine(line);
    engine.pushActivity?.(text);
    last = text;
    if (p) engine.floatText?.(p.x, (p.y || 0) - 130 - lift, line.replace(/^You got /, '+').replace(/!$/, ''), 0xffe39a);
    lift += 18;
  }
  if (paid.lines[0]) engine.toast?.(altarBonusLine(paid.lines[0]), 4200);
}

/**
 * onMakingComplete's Altar bonus for any machine standing in a machine room
 * (isInCraftingAltar, fuelmaker.js 1197-1199): a player's own machine set
 * down there (home-machines-feature) rolls it as the room's machines do.
 */
export function payAltarBonus(engine, classTsid, recipeId, made, room = engine?.streetTsid) {
  altarBonus(engine, classTsid, recipeId, made, room);
  publish(engine);
}

/** finishMakingKnown for a machine job whose time is up (wherever you are). */
function finishJob(engine, id) {
  const job = jobs[id];
  if (!job) return;
  delete jobs[id];
  const tank = tankFor(engine, id, job.room, job.classTsid);
  const hold = { ...(job.held || {}) };
  const res = engine.makeStationJob?.({ key: job.key, qty: job.qty, hold, tool: job.classTsid, toolState: tank }) || { made: 0, xp: 0, msgs: [] };
  const items = {};
  for (const [cls, n] of Object.entries(hold)) if (n > 0) items[cls] = n;
  if (Object.keys(items).length) contents[id] = { room: job.room, classTsid: job.classTsid, items, at: now() };
  const m = machines.find((row) => row.def.id === id);
  if (res.made > 0) {
    engine.playSound?.('READY', { volume: 0.55 });
    const line = machineMadeLine(job.name, res.made, res.xp);
    engine.pushActivity?.(line);
    last = line;
    if (m) {
      callPlayer(engine, m);
      m.near = true;
    } else {
      engine.toast?.(`${MACHINE_LABELS[job.classTsid] || job.classTsid}: ${line}`, 4200);
    }
  } else {
    // onMakingFailed (fuelmaker.js:1408-1411): what was put in stays in the machine to collect.
    if (m) engine.say?.(m.target, 'I couldn\'t find the ingredient I needed. I guess I ran for nothing.', 4000);
    last = res.msgs[0] || 'failed';
  }
  for (const msg of res.msgs) if (msg && res.made > 0) engine.pushActivity?.(msg);
  // use() -> lowFuelAlert (fuelmaker.js:1553-1566, :1228-1233): the bubble only reaches the room.
  if (res.made > 0 && isLowFuel(tankFuel(tank, job.classTsid))) {
    lowFuelNext[id] = now() + LOW_FUEL_REPEAT_MS;
    if (m) engine.say?.(m.target, LOW_FUEL_LINE, LOW_FUEL_BUBBLE_MS);
  }
  altarBonus(engine, job.classTsid, job.recipeId, res.made, job.room);
  if (m) m.target.subtitle = subtitle(m);
  syncSounds(engine);
  engine.updateHud?.();
  publish(engine);
  engine.save?.();
}

function settleJobs(engine) {
  const t = now();
  for (const id of Object.keys(jobs)) if (!jobRunning(jobs[id], t)) finishJob(engine, id);
}

/** The Make panel's Make on a room machine: the ingredients go in and the job starts. */
function startJob(engine, m, { key, recipe, qty, waitMultiplier }) {
  const id = m.def.id;
  const t = now();
  if (isOnline(engine)) {
    const curJob = jobFor(m, engine);
    if (jobRunning(curJob, t)) {
      const left = secondsToString(jobSecondsLeft(curJob, t));
      const mine = (curJob.user || '') === myUser(engine);
      say(engine, mine ? `The machine is still running. ${left} remaining.` : `Someone else is using this. ${left} remaining.`, false);
      return false;
    }
    if (waitingForMe(m, engine, t)) {
      say(engine, 'Collect what is in the machine first.', false);
      return false;
    }
    const n = Math.max(1, Math.floor(Number(qty) || 1));
    if (n > jobLimit(recipe.taskLimit, upgrades(engine))) {
      say(engine, "That's more than it can make at once.", false);
      return false;
    }
    const need = jobFuel(m.def.classTsid, recipe.toolWear, n, upgrades(engine));
    if (tankFuel(m.tank, m.def.classTsid) < Math.max(1, need)) {
      say(engine, `This ${MACHINE_LABELS[m.def.classTsid] || m.def.classTsid} does not have enough fuel remaining.`, false);
      return false;
    }
    const client = mpClient(engine);
    if (!client || client.state !== 'online') {
      say(engine, offlineLine(client), false);
      return false;
    }
    const go = () => sendMpAct(engine, 'use', m, { key, qty: n });
    const f = saveStore?.flush?.();
    if (f?.then) f.then(go, go);
    else go();
    return true;
  }
  if (jobRunning(jobs[id], t)) {
    say(engine, `The machine is still running. ${secondsToString(jobSecondsLeft(jobs[id]))} remaining.`, false);
    return false;
  }
  if (hasContents(contents[id])) {
    say(engine, 'Collect what is in the machine first.', false);
    return false;
  }
  const held = takeJobIngredients(engine.inv, recipe, qty, { count: countItem, remove: removeItem });
  if (!held) {
    say(engine, 'You need more ingredients.', false);
    return false;
  }
  const forced = Number(engine.param?.('machineroomjobms'));
  const ms = forced > 0 ? forced : machineJobMs(recipe.waitMs, qty, waitMultiplier);
  jobs[id] = {
    room: roomTsid,
    classTsid: m.def.classTsid,
    key,
    recipeId: String(recipe.id ?? ''),
    name: recipe.name || key,
    qty,
    held,
    startedAt: t,
    readyAt: t + ms,
    user: SOLO_USER,
  };
  last = `start:${id}:${key}x${qty}`;
  playMachineOutputOverlay(engine, m.sprite || m.target?.sprite, m.def.classTsid, key || recipe?.id);
  engine.toast?.(`${MACHINE_LABELS[m.def.classTsid]}: making ${recipe.name} (x${qty}), ${secondsToString(Math.round(ms / 1000))} to go.`, 2800);
  m.target.subtitle = subtitle(m, t, engine);
  syncSounds(engine);
  engine.refreshPack?.();
  publish(engine);
  engine.save?.();
  return true;
}

function useMachine(engine, m) {
  engine.openMakeStation?.({
    tool: m.def.classTsid,
    toolState: m.tank,
    roomMachine: m.def.id,
    startJob: (job) => startJob(engine, m, job),
  });
  last = `use:${m.def.id}`;
  publish(engine);
}

function collect(engine, m) {
  const id = m.def.id;
  if (isOnline(engine)) {
    if (!waitingForMe(m, engine)) return;
    sendMpAct(engine, 'collect', m);
    return;
  }
  const row = contents[id];
  if (!hasContents(row)) return;
  delete contents[id];
  collectedAt[id] = now();
  for (const [cls, n] of Object.entries(row.items)) addItem(engine.inv, cls, n);
  engine.playSound?.('COLLECT', { volume: 0.6 });
  const line = collectLine(m.def.classTsid, row.items);
  m.target.subtitle = subtitle(m, now(), engine);
  m.near = false;
  engine.updateHud?.();
  say(engine, line, true);
  engine.save?.();
}

function refuel(engine, m, count) {
  if (isOnline(engine)) {
    const n = Math.max(1, Math.floor(Number(count)) || 1);
    const fuel = tankFuel(m.tank, m.def.classTsid);
    const most = Math.min(Math.floor((MAX_FUEL - fuel) / FUEL_PER_CELL), countItem(engine.inv, FUEL_CELL));
    const all = n > 1 && n >= most;
    mpRefuelMore = all || n === 1 ? null : { id: m.def.id, left: n - 1 };
    sendMpRefuel(engine, m, all);
    return;
  }
  const res = refuelMachine(engine.inv, m.tank, m.def.classTsid, { count });
  if (res.ok) {
    if (!isLowFuel(tankFuel(m.tank, m.def.classTsid))) delete lowFuelNext[m.def.id];
    // machine_base refuel handler: refueled, and refueled_for_others away from home (Bowser).
    engine.achievement?.('machines:refueled', 1);
    engine.achievement?.('machines:refueled_for_others', 1);
    m.target.subtitle = subtitle(m, now(), engine);
    engine.updateHud?.();
    engine.save?.();
  }
  say(engine, res.msg, res.ok);
}

function setMusic(engine, m, on) {
  if (isOnline(engine)) {
    sendMpAct(engine, 'music', m, { on: on === true });
    return;
  }
  if (on) delete musicOff[m.def.id];
  else musicOff[m.def.id] = true;
  syncSounds(engine);
  last = `music:${on ? 'on' : 'off'}:${m.def.id}`;
  publish(engine);
  engine.save?.();
}

/** expireOldContents on entering (fuelmaker.js:1146-1158; a machine room is nobody's house). */
function expireContents(room) {
  const t = now();
  for (const [id, row] of Object.entries(contents)) {
    if (row.room === room && contentsExpired(row.at, t)) delete contents[id];
  }
}

function drawFx(m, t, engine = currentEngine) {
  if (!m.fx || m.sprite.destroyed) return;
  const job = jobFor(m, engine);
  const running = jobRunning(job, t);
  const waiting = !running && waitingForMe(m, engine, t);
  // G193: the machine's own state (js/machine-art.js) replaces the old wobble and drawn ready light.
  const { state, since } = roomMachineState({ job, waiting, collectedAt: collectedAt[m.def.id] }, t);
  m.art = m.frames ? state : '';
  if (m.frames) {
    const k = machineFrame(m.def.classTsid, state, t - since);
    if (k >= 0 && k !== m.frame && m.frames[k]) {
      m.frame = k;
      m.sprite.texture = m.frames[k];
    }
  }
  // On the floor in front of the machine, clear of the verb prompt above it.
  const top = m.baseY + 10;
  const { bar } = m.fx;
  const pct = running ? Math.max(0, Math.min(1, (t - job.startedAt) / Math.max(1, job.readyAt - job.startedAt))) : 0;
  const key = running ? `run:${Math.round(pct * 60)}` : 'idle';
  if (key !== m.fx.drawn) {
    m.fx.drawn = key;
    bar.clear();
    if (running) {
      const w = 54;
      bar.roundRect(m.sprite.x - w / 2, top, w, 8, 4).fill({ color: 0x2a2320, alpha: 0.72 });
      bar.roundRect(m.sprite.x - w / 2 + 1.5, top + 1.5, Math.max(2, (w - 3) * pct), 5, 2.5).fill({ color: 0x9ed36a, alpha: 0.98 });
    }
  }
}

function nearMachine(engine, m) {
  const p = engine.player;
  if (!p) return false;
  return Math.abs(p.x - m.sprite.x) <= MACHINE_HITBOX.w / 2 && Math.abs((p.y || 0) - m.baseY) <= MACHINE_HITBOX.h;
}

function tickRoom(engine, t) {
  const online = isOnline(engine);
  const u = myUser(engine);
  for (const m of machines) {
    const job = jobFor(m, engine);
    const sub = subtitle(m, t, engine);
    if (m.target.subtitle !== sub) m.target.subtitle = sub;
    // onPlayerCollision: come near with your stuff waiting and it calls you.
    const near = nearMachine(engine, m);
    if (near && !m.near && waitingForMe(m, engine, t) && !jobRunning(job, t)) callPlayer(engine, m);
    m.near = near;
    // lowFuelAlert repeats every 30 s while the tank stays at 10 or less.
    const next = lowFuelNext[m.def.id];
    if (next && t >= next) {
      if (isLowFuel(tankFuel(m.tank, m.def.classTsid))) {
        engine.say?.(m.target, LOW_FUEL_LINE, LOW_FUEL_BUBBLE_MS);
        lowFuelNext[m.def.id] = t + LOW_FUEL_REPEAT_MS;
      } else delete lowFuelNext[m.def.id];
    }
    // Online: another player's job whose time is up — ask the site once to settle so everyone sees it idle + updated fuel.
    if (online && job && !jobRunning(job, t + 400) && job.user !== u) {
      const ck = `${m.def.id}:${job.readyAt}`;
      if (!mpChecked.has(ck)) {
        mpChecked.add(ck);
        later(() => {
          if (machines.includes(m) && mpMachines.get(m.def.id)?.job) sendMpAct(engine, 'check', m);
        }, 1500 + Math.random() * 1500);
      }
    }
  }
}

/** QA: a job started before you left, N seconds from done (0: done, output waiting). */
function seedJob(engine) {
  const raw = engine.param?.('machineroomseed');
  if (!raw || seedDone) return;
  const [cls, secs] = String(raw).split(':');
  const demo = DEMO_JOBS[cls];
  const m = machines.find((row) => row.def.classTsid === cls);
  if (!demo || !m) return;
  seedDone = true;
  const t = now();
  const left = Math.max(0, Number(secs) || 0) * 1000;
  if (left > 0) {
    jobs[m.def.id] = { room: roomTsid, classTsid: cls, key: demo.key, recipeId: demo.id, name: demo.recipe, qty: 1, held: { ...demo.items }, startedAt: t - 2 * 60 * 1000, readyAt: t + left, user: SOLO_USER };
  } else {
    contents[m.def.id] = { room: roomTsid, classTsid: cls, items: { [demo.output]: 1 }, at: t - 60 * 1000 };
  }
  m.target.subtitle = subtitle(m, t);
  later(() => {
    if (engine.player) {
      engine.player.x = m.sprite.x + 260;
      engine.player.vx = 0;
      engine.snapCamera?.();
    }
  }, 900);
}

function setupDemo(engine) {
  if (engine.param?.('machineroommusic') === '1' && engine.pc) {
    engine.pc.imaginationUpgrades ||= [];
    if (!engine.pc.imaginationUpgrades.includes(MUSIC_CARD)) engine.pc.imaginationUpgrades.push(MUSIC_CARD);
  }
  // QA (#1192): machineroomcard=blockmaking_save_fuel_1|2 owns a Blockmaker fuel card.
  const card = engine.param?.('machineroomcard');
  if (QA_FUEL_CARDS.includes(card) && engine.pc) {
    engine.pc.imaginationUpgrades ||= [];
    if (!engine.pc.imaginationUpgrades.includes(card)) engine.pc.imaginationUpgrades.push(card);
  }
  const cls = engine.param?.('machineroomdemo');
  if (!cls || demoDone || !DEMO_JOBS[cls]) return;
  const m = machines.find((row) => row.def.classTsid === cls);
  if (!m) return;
  demoDone = true;
  const job = DEMO_JOBS[cls];
  // QA (#1192): machineroomfuel=<n> puts n units in the demo machine's tank.
  const fuel = Number(engine.param?.('machineroomfuel'));
  if (m.tank && engine.param?.('machineroomfuel') != null && Number.isFinite(fuel)) {
    setToolRemaining(m.tank, cls, Math.max(0, Math.min(MAX_FUEL, Math.floor(fuel))));
    m.target.subtitle = subtitle(m);
  }
  if (!(engine.learnedSkills || []).includes(MACHINE_SKILLS[cls])) engine.grantSkill?.(MACHINE_SKILLS[cls]);
  if (!jobs[m.def.id] && !hasContents(contents[m.def.id])) {
    // QA (#1192): machineroomqty=<n> stocks the ingredients for n units (default 1).
    const units = Math.max(1, Math.min(10, Math.floor(Number(engine.param?.('machineroomqty')) || 1)));
    for (const [id, n] of Object.entries(job.items)) {
      const short = n * units - countItem(engine.inv, id);
      if (short > 0) addItem(engine.inv, id, short);
    }
  }
  if (engine.pc) topUpMetabolic(engine.pc, 'energy', 50);
  engine.updateHud?.();
  later(() => {
    if (engine.player) {
      engine.player.x = m.sprite.x + 90;
      engine.player.vx = 0;
      engine.snapCamera?.();
    }
    const auto = engine.param?.('machineroomautoplay');
    // 'open' (#1192): the Make window on the demo recipe, Make not pressed.
    if (auto !== '1' && auto !== 'collect' && auto !== 'open') return;
    useMachine(engine, m);
    later(() => {
      const tile = [...document.querySelectorAll('#make-list .make-tile')].find((t) => t.querySelector('.tile-label')?.textContent === job.recipe);
      tile?.click();
      if (auto !== 'open') later(() => document.querySelector('#make-detail [data-make-go]')?.click(), 400);
    }, 600);
    if (auto === 'collect') {
      const poll = () => {
        if (!machines.includes(m)) return;
        if (hasContents(contents[m.def.id]) && !jobs[m.def.id]) later(() => collect(engine, m), 1500);
        else later(poll, 500);
      };
      later(poll, 1500);
    }
  }, 1200);
}

export const machineRoomsFeature = {
  id: MACHINE_ROOMS_FEATURE_ID,

  /**
   * W278 (Austin 2026-12-29): the whole room, brick band over the ceiling included, as players'
   * pictures show it. bldg_int_machine draws that band in its room art's top 70 px, which the
   * camera's usual 1280 x 800 view cut off; the room asks for its height (game.js `streetFitViewH`).
   */
  streetFitViewH(street) {
    if (!machineRoomLayout(street?.tsid) || !street?.bounds) return null;
    return street.bounds.b - street.bounds.t;
  },

  ecologyOverride(street) {
    return isForestMachineRoomTsid(street?.tsid) ? forestMachineRoomEcology() : null;
  },

  /** The Notice Board on the wall (and the Forest room's furniture row). */
  furnitureRow(street, base) {
    if (!street?.bounds) return null;
    return machineRoomFurnitureRow(street.tsid, base, (x, y) => worldToScreen(street, x, y));
  },

  onStreetEnter(street, engine) {
    currentEngine = engine;
    const layout = machineRoomLayout(street?.tsid);
    roomTsid = layout ? street.tsid : '';
    engine.setData?.('machineRoom', roomTsid);
    const online = isOnline(engine);
    if (online) bindClient(engine);
    if (layout && street?.bounds && engine.entityLayer) {
      if (online) {
        mpMachines = new Map();
        mpLoaded = false;
        mpLoading = '';
        mpRetryAt = 0;
        spawnMachines(engine, street, layout);
        loadRoom(engine);
        syncSounds(engine);
      } else {
        expireContents(street.tsid);
        settleJobs(engine);
        spawnMachines(engine, street, layout);
        seedJob(engine);
        setupDemo(engine);
        syncSounds(engine);
      }
    }
    publish(engine);
  },

  onStreetClear() {
    for (const id of timers) clearTimeout(id);
    timers = [];
    clearArtResnap();
    stopSounds();
    machines = [];
    roomTsid = '';
    collectedAt = {};
    mpMachines = new Map();
    mpLoaded = false;
    mpLoading = '';
    mpRetryAt = 0;
    mpRefuelMore = null;
  },

  onTick(dtMs, t, engine) {
    currentEngine = engine;
    tickMs += dtMs;
    if (machines.length) {
      for (const m of machines) if (m.fx && !m.sprite.destroyed) drawFx(m, t, engine);
    }
    if (tickMs < 250) return;
    tickMs = 0;
    const client = isOnline(engine) ? bindClient(engine) : null;
    if (client) {
      const st = String(client.state || '');
      if (st === 'online' && lastClientState !== 'online' && roomTsid) {
        mpLoaded = false;
        mpRetryAt = 0;
        loadRoom(engine);
      }
      lastClientState = st;
      if (roomTsid && !mpLoaded && !mpLoading && mpRetryAt && now() >= mpRetryAt) {
        mpRetryAt = 0;
        loadRoom(engine);
      }
      if (Object.keys(mpJobs).length) creditMpJobs(engine, now());
      const wait = answerWaitMs(client);
      const curNow = now();
      for (const [r, a] of mpSent) {
        if (curNow - a.at > wait) {
          mpSent.delete(r);
          if (a.verb === 'refuel') mpRefuelMore = null;
          engine.toast?.("That didn't work. Try again in a moment.", 2400);
        }
      }
    } else if (Object.keys(jobs).length) {
      settleJobs(engine);
    }
    if (machines.length) {
      tickRoom(engine, t);
      publish(engine);
    }
  },

  verbsFor(target, engine) {
    currentEngine = engine;
    const m = machineFor(target);
    if (!m) return null;
    const online = isOnline(engine);
    const t = now();
    return roomMachineVerbs(m.def.classTsid, m.tank, {
      learned: engine.learnedSkills || [],
      fuelCells: countItem(engine.inv, 'fuel_cell'),
      skillName,
      job: jobFor(m, engine),
      contents: online ? (waitingForMe(m, engine, t) ? { items: { output: 1 } } : null) : (contents[m.def.id] || null),
      now: t,
      user: myUser(engine),
      musicUpgrade: hasMusicCard(engine),
      musicOn: musicOnFor(m, engine),
      making: engine.makingNow?.() === true,
    });
  },

  /** What a room machine's bubble says (js/tend-status.js): the fuel left and what waits in it for you. */
  tendState(target, engine) {
    const m = machineFor(target);
    if (!m) return null;
    const row = isOnline(engine)
      ? { ...mpMachines.get(m.def.id), classTsid: m.def.classTsid }
      : { classTsid: m.def.classTsid, contents: { [SOLO_USER]: contents[m.def.id] } };
    return { fuel: tankFuel(m.tank, m.def.classTsid), waitingClass: waitingClassFor(row, isOnline(engine) ? myUser(engine) : SOLO_USER, RECIPE_CATALOG) };
  },

  runVerb(target, verbId, engine) {
    currentEngine = engine;
    const m = machineFor(target);
    if (!m) return false;
    if (verbId === 'use') useMachine(engine, m);
    else if (verbId === 'collect') collect(engine, m);
    // #557: refuel:<n> from Refuel's How many? (plain refuel is one).
    else if (refuelCount(verbId)) refuel(engine, m, refuelCount(verbId));
    else if (verbId === 'music_off') setMusic(engine, m, false);
    else if (verbId === 'music_on') setMusic(engine, m, true);
    return true;
  },

  save() {
    return {
      version: 1,
      jobs: JSON.parse(JSON.stringify(jobs)),
      contents: JSON.parse(JSON.stringify(contents)),
      ...(Object.keys(musicOff).length ? { musicOff: { ...musicOff } } : {}),
      ...(Object.keys(mpJobs).length ? { mpJobs: JSON.parse(JSON.stringify(mpJobs)) } : {}),
    };
  },

  restore(slice) {
    const rooms = new Set(ALL_MACHINE_ROOM_TSIDS);
    const ok = (row) => row && typeof row === 'object' && rooms.has(row.room);
    jobs = {};
    contents = {};
    musicOff = {};
    mpJobs = {};
    for (const [id, row] of Object.entries(slice?.jobs || {})) {
      if (ok(row) && row.key && Number.isFinite(Number(row.readyAt))) jobs[id] = { ...row, held: { ...(row.held || {}) }, user: row.user || SOLO_USER };
    }
    for (const [id, row] of Object.entries(slice?.contents || {})) {
      if (ok(row) && row.items && typeof row.items === 'object') contents[id] = { ...row, items: { ...row.items } };
    }
    for (const id of Object.keys(slice?.musicOff || {})) musicOff[id] = true;
    for (const [op, row] of Object.entries(slice?.mpJobs || {})) {
      if (isMachineOp(op) && ok(row) && row.key && Number.isFinite(Number(row.readyAt))) {
        mpJobs[op] = { ...row, held: { ...(row.held || {}) } };
      }
    }
  },

  /** QA / tests. */
  _state() {
    return {
      roomTsid,
      bonusPaid,
      last,
      jobs: JSON.parse(JSON.stringify(jobs)),
      contents: JSON.parse(JSON.stringify(contents)),
      musicOff: { ...musicOff },
      mpJobs: JSON.parse(JSON.stringify(mpJobs)),
      mpLoaded,
      loops: [...loops.keys()],
      machines: machines.map((m) => ({ id: m.def.id, classTsid: m.def.classTsid, x: m.sprite.x, fuel: tankFuel(m.tank, m.def.classTsid), subtitle: m.target.subtitle, art: m.art })),
      lowFuelNext: { ...lowFuelNext },
    };
  },
  _reset() {
    jobs = {};
    contents = {};
    musicOff = {};
    mpJobs = {};
    mpMachines = new Map();
    mpSent = new Map();
    mpChecked = new Set();
    mpRefuelMore = null;
    mpLoaded = false;
    mpLoading = '';
    mpRetryAt = 0;
    mpReq = MP_REQ_BASE;
    siteApi = null;
    currentEngine = null;
    unbindClient();
    bonusPaid = 0;
    last = '';
    collectedAt = {};
    lowFuelNext = {};
    demoDone = false;
    seedDone = false;
    clearArtResnap();
    stopSounds();
  },
};

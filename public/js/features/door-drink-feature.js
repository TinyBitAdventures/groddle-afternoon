/**
 * Door Drink (js/door-drink.js) as a feature module (G123, config
 * portal_group).
 *
 *  - Pack verb Pour on a Door Drink: a 2.5 s locking pour, then a
 *    Hyperspacetime Portal Door stands at your feet (nudged off a signpost)
 *    and the bottle loses one of its three uses.
 *  - Doors are saved with the portal group and drawn on whichever street
 *    they stand. Enter (E) opens the door and takes you to the door it is
 *    paired with: your newest door leads to the one before it and back.
 *
 *  - Online (#1053, Austin 2026-12-07: shared again, as Glitch), the doors
 *    are the world's, in one chain the realtime server keeps (groddle-afternoon-
 *    server portals.go): a pour shows its door and takes its pour off the
 *    bottle at once, and asks the server (portal_pour), which uses the pour
 *    through the site's ledger and puts the door in the chain; its word
 *    (portal_poured) settles the bottle, and a refusal or no answer takes the
 *    door away and puts the pour back. Each street's doors come from the server
 *    (portal_doors) and entering one is this page's own teleport to the street
 *    and spot it leads to. Going through tells the server (portal_open), and
 *    everyone else there sees the door swing open and shut (portal_opened,
 *    I1604). The save's own doors from before are cleared on the
 *    first connect (retireSoloDoors). Solo, and a site with no realtime, keep
 *    the doors here as before.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&doordrinkdemo=1 puts
 *     two Door Drinks in the pack (click one, Pour).
 *     &doordrinkautoplay=pour pours one where you stand;
 *     =pair pours here, travels to Sylvan Grove, pours there, then enters
 *     the new door and comes back through it (&doordrinkhold=1 stops before
 *     entering). Canvas: doorDrinkPortals, doorDrinkActive, doorDrinkUses,
 *     doorDrinkLast, doorDrinkPour, doorDrinkHere, doorDrinkAutoplay.
 *     groddleItemAnim() (animitems): a shut door's turning rays, frames and sheets held.
 */

import { ITEM_CATALOG, ensureItem } from '../inventory.js?v=f2b875a0';
import { frameTexture, sourceFromUrl, textureFromUrl } from '../textures.js?v=11bd5173';
import {
  CLOSE_AFTER_MS,
  DOOR_DRINK,
  DOOR_DRINK_COPY,
  DOOR_DRINK_USES,
  OPEN_MS,
  PORTAL_CLASS,
  PORTAL_LABEL,
  PORTAL_SHEET,
  POUR_MS,
  addPortal,
  applyServerUse,
  bumpDropLocation,
  canEnter,
  canPour,
  createPortalGroup,
  doorDrinkMeter,
  normalizePortalGroup,
  portalsOn,
  prunePortals,
  retireSoloDoors,
  sharedDoor,
  useDoorDrink,
} from '../door-drink.js?v=3e487ea2';
import { NO_REALTIME_STATES, answerWaitMs, offlineLine, sharedOffline } from '../online-request.js?v=5fa7a635';
import { standOnFeet } from '../sprite-feet.js?v=d14cf546';
import { attachItemAnim, detachItemAnim, itemAnimState, tickItemAnims } from '../item-anim.js?v=7cde0b43';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { sharedStreet } from '../shared-street.js?v=db8ffbbe';

export const DOOR_DRINK_FEATURE_ID = 'door-drink';
const NARAKA_HUB_ID = '40';
const DEMO_AWAY_STREET = 'GCR10NQRPKJ16H6'; // Sylvan Grove, Groddle Forest

let group = createPortalGroup();
let last = '';
let pouring = null; // { at, fx }
let frames = null;
/** Doors drawn on this street: id -> { target, sprite, mode, modeAt, closeAt, travel } */
const views = new Map();
let demo = null;
let auto = null; // { step, at }
let pruneAt = 0;

/* #1053: the world's doors, online. */
/** The pack's line when the server's ledger gave no answer (groddle-afternoon-server objects_uses.go useTextNoAnswer). */
const NO_ANSWER_LINE = 'Your pack could not be checked just now. Try again in a moment.';
let mpc = null; // the realtime client, once multiplayer
let mpEngine = null;
const shared = { street: '', doors: new Map() }; // the street the server last sent doors for, id 's<n>' -> door
let pending = null; // { tag, id, tsid, x, y, before, at, answered, rolledBack }
let tagSeq = 0;

function cutFrames(PIXI) {
  if (frames) return frames;
  const base = sourceFromUrl(PORTAL_SHEET.url);
  const all = [];
  for (let i = 0; i < 37; i += 1) {
    const c = i % PORTAL_SHEET.cols;
    const r = Math.floor(i / PORTAL_SHEET.cols);
    all.push(frameTexture(base, new PIXI.Rectangle(c * PORTAL_SHEET.cellW, r * PORTAL_SHEET.cellH, PORTAL_SHEET.cellW, PORTAL_SHEET.cellH)));
  }
  frames = all;
  return frames;
}

function publish(engine) {
  if (!engine?.setData) return;
  const listed = mpOn()
    ? [...shared.doors.values()].map((p) => [p.id, { ...p, tsid: shared.street }])
    : Object.entries(group.portals);
  engine.setData('doorDrinkPortals', listed.map(([id, p]) => `${id}@${p.tsid}:${p.x},${p.y}->${p.target ? p.target.tsid : 'none'}`).join(';') || 'none');
  engine.setData('doorDrinkShared', mpOn() ? 'world' : 'own');
  engine.setData('doorDrinkPending', pending && !pending.answered ? (pending.rolledBack ? 'late' : 'asking') : 'none');
  engine.setData('doorDrinkActive', group.active || 'none');
  engine.setData('doorDrinkUses', String(group.bottleUses));
  engine.setData('doorDrinkLast', last || 'none');
  engine.setData('doorDrinkPour', pouring ? 'pouring' : 'idle');
  engine.setData('doorDrinkHere', [...views.keys()].join(',') || 'none');
  // animitems QA: groddleItemAnim() says which shut doors play their rays.
  globalThis.groddleItemAnim = itemAnimState;
}

function say(engine, msg, ok = true, hint = '') {
  if (!msg) return;
  last = msg;
  engine.pushActivity?.(msg);
  if (hint) engine.pushActivity?.(hint);
  engine.toast?.(hint ? `${msg} ${hint}` : msg, hint ? 4400 : ok ? 3200 : 2600);
}

function pourContext(engine) {
  const home = engine.homeContext?.() || {};
  return {
    inHome: Boolean(home.inHome),
    inInstance: Boolean(engine.transientInstance?.() || engine.inScene?.()),
    inHell: String(engine.street?.hubId || '') === NARAKA_HUB_ID,
  };
}

/* ------------------------------------------------------------- doors */

function spawnDoor(engine, id, portal) {
  const { PIXI } = engine;
  if (!PIXI || views.has(id) || !engine.entityLayer) return;
  const f = cutFrames(PIXI);
  const sprite = new PIXI.Sprite(f[PORTAL_SHEET.closed[0]]);
  standOnFeet(sprite);
  sprite.scale.set(PORTAL_SHEET.scale);
  sprite.x = portal.x;
  sprite.y = portal.y;
  sprite.zIndex = 20;
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  engine.entityLayer.addChild(sprite);
  const target = engine.register({
    classId: PORTAL_CLASS,
    featureId: DOOR_DRINK_FEATURE_ID,
    label: PORTAL_LABEL,
    portalId: id,
    sprite,
  });
  const v = { target, sprite, mode: 'closed', modeAt: 0, closeAt: 0, travel: null };
  views.set(id, v);
  // animitems: a shut door's rays turn behind it, as Glitch looped the "closed" label (js/item-anim.js).
  attachItemAnim(PIXI, sprite, 'portal/closed', { playing: () => v.mode === 'closed' });
}

function removeDoor(engine, id) {
  const v = views.get(id);
  if (!v) return;
  views.delete(id);
  engine.unregister?.(v.target);
  detachItemAnim(v.sprite);
  if (v.sprite && !v.sprite.destroyed) v.sprite.destroy();
}

/* ------------------------------------------------------------ online */

/** Whether the doors are the world's on this page: multiplayer with the site's realtime (not 'off'). */
function mpOn() {
  return Boolean(mpc) && !NO_REALTIME_STATES.has(mpc.state);
}

function ensureMp(engine) {
  if (mpc) return mpc;
  if (engine?.mode !== 'multiplayer') return null;
  const c = engine.query?.('realtimeClient');
  if (c) attachMp(engine, c);
  return mpc;
}

function attachMp(engine, c) {
  mpc = c;
  mpEngine = engine;
  c.on?.('msg:portal_doors', (m) => onDoors(mpEngine, m));
  c.on?.('msg:portal_poured', (m) => onPoured(mpEngine, m));
  c.on?.('msg:portal_opened', (m) => onOpened(mpEngine, m));
  // A street joined (or joined again after a reconnect): its doors come next, if it has any.
  // #2287: roster frames also fire when other players join/leave the same street; keep current doors.
  c.on?.('roster', ({ street } = {}) => {
    const next = String(street || '');
    if (next && next === shared.street) return;
    shared.street = next;
    shared.doors.clear();
    if (mpEngine) {
      syncDoors(mpEngine);
      publish(mpEngine);
    }
  });
  c.on?.('state', ({ state } = {}) => {
    if (state === 'online') retireOnline(mpEngine);
    // The answer to a pour goes to the socket that asked: with that socket gone it never comes.
    else {
      shared.street = '';
      if (pending && !pending.answered && !pending.rolledBack) rollBack(mpEngine, '');
    }
  });
  if (c.state === 'online') retireOnline(engine);
}

/** The first connect: the save's own doors from before doors were shared are cleared. */
function retireOnline(engine) {
  if (!engine || !retireSoloDoors(group)) return;
  syncDoors(engine);
  engine.save?.();
  publish(engine);
}

/** A street's doors from the server (a frame for a street this page has left is not this one's). */
function onDoors(engine, m) {
  if (!engine || !m || String(m.street || '') !== engine.streetTsid) return;
  shared.street = engine.streetTsid;
  shared.doors.clear();
  for (const d of Array.isArray(m.doors) ? m.doors : []) {
    const door = sharedDoor(d);
    if (door) shared.doors.set(door.id, door);
  }
  syncDoors(engine);
  publish(engine);
}

/**
 * I1604: somebody went through a door here (items/portal.js openDoor 66-86): it swings open, and shuts
 * 2 s after the last of them. A door you are going through yourself keeps its own opening.
 */
function onOpened(engine, m) {
  if (!engine || !m || String(m.street || '') !== engine.streetTsid) return;
  const v = views.get(`s${Number(m.id)}`);
  if (!v) return;
  const now = Date.now();
  if (v.mode === 'open') v.closeAt = now + CLOSE_AFTER_MS;
  else if (v.mode !== 'opening') setMode(v, 'opening', now);
}

/** The doors on this street: the server's (and a pour still asking), or the save's own. */
function doorsHere(engine) {
  if (!mpOn()) return portalsOn(group, engine.streetTsid);
  const out = shared.street === engine.streetTsid ? [...shared.doors.values()] : [];
  if (pending && !pending.answered && !pending.rolledBack && pending.tsid === engine.streetTsid) out.push(pendingDoor());
  return out;
}

const pendingDoor = () => ({ id: pending.id, x: pending.x, y: pending.y, target: null });

/** A door by its id: the save's, the server's, or the one a pour shows while it asks. */
function doorById(id) {
  if (!mpOn()) return group.portals[id];
  if (pending && pending.id === id && !pending.answered && !pending.rolledBack) return pendingDoor();
  return shared.doors.get(id);
}

/** A refusal, no answer or a lost socket: the door goes and the pour is put back. */
function rollBack(engine, msg) {
  if (!pending || pending.rolledBack) return;
  pending.rolledBack = true;
  group.bottleUses = pending.before;
  if (engine) {
    syncDoors(engine);
    if (msg) say(engine, msg, false);
    engine.refreshPack?.();
    publish(engine);
  }
}

/** The server's word on a pour: the door is the world's and the bottle is settled, or it is undone. */
function onPoured(engine, m) {
  if (!engine || !pending || pending.answered || String(m?.tag || '') !== pending.tag) return;
  const was = pending;
  if (!m.ok) {
    rollBack(engine, String(m.message || ''));
    pending = null;
    last = `refused:${m.why || ''}`;
    publish(engine);
    return;
  }
  was.answered = true;
  pending = null;
  const use = m.use && typeof m.use === 'object' ? m.use : null;
  if (use?.spent) engine.query?.('ledgerReceipt', String(use.op || ''), engine);
  if ((Number(engine.inv?.[DOOR_DRINK]) || 0) >= 1) applyServerUse(group, engine.inv, use, was.before);
  if (was.rolledBack) say(engine, DOOR_DRINK_COPY.poured);
  counted(engine);
  const door = sharedDoor(m.door);
  if (door && was.tsid === engine.streetTsid && shared.street === engine.streetTsid) shared.doors.set(door.id, door);
  last = `poured:${door ? door.id : 'none'}`;
  syncDoors(engine);
  engine.refreshPack?.();
  engine.save?.();
  publish(engine);
}

/** A pour's counters (potion_base onPourComplete, items/item.js notifyVerb). */
function counted(engine) {
  engine.achievement?.(`potions_used:${DOOR_DRINK}`, 1);
  engine.achievement?.(`${DOOR_DRINK}:pour`, 1);
  engine.achievement?.(`VERB:pour:${DOOR_DRINK}`, 1);
}

/**
 * The pour online: the door shows and the bottle loses its pour at once; the server is asked.
 * #1053 (ours, Austin's pattern for shared acts): Glitch opened the door only once the server had
 * made it; here it stands at once, without a way through until the server's word.
 */
function pourShared(engine, spot) {
  const c = mpc;
  if (c.state !== 'online') return say(engine, offlineLine(c), false), null;
  if (!((Number(engine.inv?.[DOOR_DRINK]) || 0) >= 1)) return null;
  tagSeq += 1;
  const tag = `d${tagSeq}`;
  pending = { tag, id: `pending-${tag}`, tsid: engine.streetTsid, x: Math.round(spot.x), y: Math.round(spot.y), before: group.bottleUses, at: Date.now(), answered: false, rolledBack: false };
  group.bottleUses = Math.max(0, group.bottleUses - 1);
  // R31: the street the server knows you on; inside an instance it is not the page's template street.
  c.send('portal_pour', { street: sharedStreet(engine), x: pending.x, y: pending.y, tag });
  say(engine, DOOR_DRINK_COPY.poured);
  syncDoors(engine);
  engine.refreshPack?.();
  publish(engine);
  return pending.id;
}

/** A pour still asking past the server's longest wait: undone (its late answer is still taken). */
function tickPending(engine, now) {
  if (!pending || pending.answered) return;
  if (!pending.rolledBack && now - pending.at >= answerWaitMs(mpc)) rollBack(engine, NO_ANSWER_LINE);
  else if (pending.rolledBack && now - pending.at >= 5 * 60_000) pending = null;
}

function syncDoors(engine) {
  const list = doorsHere(engine);
  const here = new Set(list.map((p) => p.id));
  for (const id of [...views.keys()]) if (!here.has(id)) removeDoor(engine, id);
  for (const p of list) spawnDoor(engine, p.id, p);
}

function frameFor(v, now) {
  const age = now - v.modeAt;
  const pick = (list, ms) => list[Math.min(list.length - 1, Math.floor((age / ms) * list.length))];
  if (v.mode === 'opening') return pick(PORTAL_SHEET.opening, OPEN_MS);
  if (v.mode === 'open') return PORTAL_SHEET.open[Math.floor(age / 66) % PORTAL_SHEET.open.length];
  if (v.mode === 'closing') return pick(PORTAL_SHEET.closing, OPEN_MS);
  return PORTAL_SHEET.closed[0];
}

function setMode(v, mode, now) {
  v.mode = mode;
  v.modeAt = now;
}

function tickDoors(engine, now) {
  if (!frames) return;
  for (const v of views.values()) {
    if (v.mode === 'opening' && now - v.modeAt >= OPEN_MS) {
      setMode(v, 'open', now);
      v.closeAt = now + CLOSE_AFTER_MS;
      if (v.travel) {
        const t = v.travel;
        v.travel = null;
        travel(engine, t);
      }
    } else if (v.mode === 'open' && v.closeAt && now >= v.closeAt) {
      setMode(v, 'closing', now);
    } else if (v.mode === 'closing' && now - v.modeAt >= OPEN_MS) {
      setMode(v, 'closed', now);
    }
    if (v.sprite && !v.sprite.destroyed) v.sprite.texture = frames[frameFor(v, now)];
  }
}

function travel(engine, target) {
  const gate = engine.travelGate?.(target.tsid) || { ok: true };
  if (gate.ok === false) return say(engine, gate.msg, false);
  if (engine.streetExists && !engine.streetExists(target.tsid)) return say(engine, DOOR_DRINK_COPY.noDestination, false);
  // I273: never into a street still under construction for you (players/inc_teleportation.js 219-223
  // refused a teleport there; a door from before the chain skipped such streets can still point at one).
  const building = engine.query?.('streetUnderConstruction', target.tsid, engine);
  if (building) return say(engine, building.road || building.note || DOOR_DRINK_COPY.noDestination, false);
  last = `entered:${target.tsid}`;
  // #674: one sound, the trip's. portal.js doorOpened/openDoor made one move, pc.teleportToLocation
  // (items/portal.js 80, 127), and that played TELEPORT_AWAY, or TELEPORT_AWAY_HUB into another hub
  // (players/player.js 674-678); this played TELEPORT_AWAY a second time before the trip's.
  engine.enter(target.tsid, { spawnX: target.x, spawnY: target.y, teleport: true });
}

/** portal.js openDoor. */
function enterDoor(engine, id) {
  const portal = doorById(id);
  const check = canEnter(portal);
  if (!check.ok) return say(engine, check.msg, false, check.hint), true;
  const v = views.get(id);
  const now = Date.now();
  // I1604: the others here see it open too (before the trip, while the server still has you on this street).
  if (mpOn() && mpc.state === 'online' && /^s\d+$/.test(id)) mpc.send('portal_open', { street: sharedStreet(engine), id: Number(id.slice(1)) });
  if (v && v.mode !== 'open') {
    setMode(v, 'opening', now);
    v.travel = check.target;
  } else {
    travel(engine, check.target);
  }
  return true;
}

/* -------------------------------------------------------------- pour */

function pourFx(engine) {
  const { PIXI } = engine;
  const p = engine.player;
  if (!PIXI || !p || !engine.fxLayer) return null;
  const bottle = new PIXI.Sprite(textureFromUrl(ITEM_CATALOG[DOOR_DRINK]?.icon || `assets/sprites/icons/${DOOR_DRINK}.webp`));
  bottle.anchor.set(0.5);
  bottle.zIndex = 9000;
  engine.fxLayer.addChild(bottle);
  return { bottle, age: 0 };
}

function tickPourFx(fx, engine, dtMs) {
  if (!fx || fx.bottle.destroyed) return;
  fx.age += dtMs;
  const p = engine.player;
  if (p) {
    fx.bottle.x = p.x;
    fx.bottle.y = (p.y || 0) - 135;
  }
  const k = Math.min(1, fx.age / POUR_MS);
  fx.bottle.rotation = 0.9 * Math.min(1, k * 3) + Math.sin(fx.age / 140) * 0.2;
  fx.bottle.alpha = k > 0.88 ? (1 - k) / 0.12 : 1;
}

function stopPourFx() {
  if (pouring?.fx?.bottle && !pouring.fx.bottle.destroyed) pouring.fx.bottle.destroy();
}

function startPour(engine) {
  if (pouring || asking()) return say(engine, 'You are already pouring a potion.', false), true;
  if (!((Number(engine.inv?.[DOOR_DRINK]) || 0) >= 1)) return true;
  const check = canPour(pourContext(engine));
  if (!check.ok) return say(engine, check.msg, false), true;
  if (sharedOffline(ensureMp(engine))) return say(engine, offlineLine(mpc), false), true;
  engine.playSound?.('POTION_GENERIC', { volume: 0.6 });
  pouring = { at: Date.now() + POUR_MS, fx: pourFx(engine), tsid: engine.streetTsid };
  publish(engine);
  return true;
}

/** potion_base onPourComplete -> potion_chris onPour -> groups/portal.js create_portal. */
export function completePour(engine, now = Date.now()) {
  const p = engine.player;
  const check = canPour(pourContext(engine));
  if (!p || !check.ok) return say(engine, check.msg || DOOR_DRINK_COPY.cantPour, false), null;
  const b = engine.street?.bounds || { l: 0, t: 0 };
  const signposts = (engine.street?.signposts || []).map((s) => ({ x: s.x, y: s.y }));
  const spot = bumpDropLocation(p.x + b.l, (p.y || 0) + b.t, signposts);
  ensureMp(engine);
  if (mpOn()) return pourShared(engine, { x: spot.x - b.l, y: spot.y - b.t });
  const used = useDoorDrink(group, engine.inv);
  if (!used.ok) return null;
  // I273: a door on a street still being built stands outside the chain (street-jobs-feature streetLocked).
  const locked = (tsid) => engine.query?.('streetLocked', tsid, engine) === true;
  const id = addPortal(group, { tsid: engine.streetTsid, x: spot.x - b.l, y: spot.y - b.t }, now, { locked });
  // items/item.js notifyVerb on success.
  counted(engine);
  say(engine, DOOR_DRINK_COPY.poured);
  syncDoors(engine);
  engine.refreshPack?.();
  engine.save?.();
  publish(engine);
  return id;
}

function tickPour(engine, now, dtMs) {
  if (!pouring) return;
  tickPourFx(pouring.fx, engine, dtMs);
  if (now < pouring.at) return;
  const same = pouring.tsid === engine.streetTsid;
  stopPourFx();
  pouring = null;
  if (same) completePour(engine, now);
  publish(engine);
}

/* --------------------------------------------------------------- QA */

function demoSetup(engine) {
  if (demo || !engine.param?.('doordrinkdemo')) return;
  demo = { home: engine.streetTsid };
  if ((Number(engine.inv[DOOR_DRINK]) || 0) < 2) engine.inv[DOOR_DRINK] = 2;
  engine.refreshPack?.();
  const mode = engine.param('doordrinkautoplay');
  if (!mode) return;
  // G971: each pour logged once its door stands, the trip once you are away, the entry once it took you home.
  const steps = mode !== 'pair' ? ['pour'] : engine.param('doordrinkhold') ? ['pour', 'travel', 'pour'] : ['pour', 'travel', 'pour', 'enter'];
  auto = { step: mode === 'pair' ? 'pour1' : 'pour', at: Date.now() + 1500, log: autoplayLog(steps), doors: 0 };
}

const doorCount = () => Object.keys(group.portals || {}).length;
/** A pour online still waiting for the server's word (not yet undone). */
const asking = () => Boolean(pending && !pending.answered && !pending.rolledBack);

function autoplay(engine, now) {
  if (!auto || now < auto.at || engine.busy?.({ ignoreHome: true }) && auto.step !== 'wait-away') return;
  const step = auto.step;
  const { log } = auto;
  const set = (s, ms, extra = {}) => {
    auto = { ...auto, ...extra, step: s, at: now + ms };
    engine.setData?.('doorDrinkAutoplay', step);
    engine.setData?.('doorDrinkAutoplaySteps', log.summary());
  };
  // A pour is done once its door stands (startPour and completePour can both refuse).
  const poured = () => log.step('pour', doorCount() === auto.doors + 1);
  if (step === 'pour' || step === 'pour1' || step === 'pour2') {
    const doors = doorCount();
    startPour(engine);
    const next = step === 'pour' ? 'check-done' : step === 'pour1' ? 'check-travel' : engine.param('doordrinkhold') ? 'check-done' : 'check-enter';
    return set(next, POUR_MS + (step === 'pour2' ? 1200 : 900), { doors });
  }
  if (step === 'check-travel' || step === 'check-enter' || step === 'check-done') {
    poured();
    return set(step.slice(6), 0);
  }
  if (step === 'travel') {
    engine.enter(DEMO_AWAY_STREET);
    return set('wait-away', 3500, { waits: 0 });
  }
  if (step === 'wait-away') {
    if (engine.streetTsid !== DEMO_AWAY_STREET && (auto.waits || 0) < 40) return set('wait-away', 500, { waits: (auto.waits || 0) + 1 });
    log.step('travel', engine.streetTsid === DEMO_AWAY_STREET);
    return set('pour2', 800);
  }
  if (step === 'enter') {
    const away = engine.streetTsid;
    if (group.active) enterDoor(engine, group.active);
    return set('check-entered', 4000, { away });
  }
  if (step === 'check-entered') {
    log.step('enter', engine.streetTsid !== auto.away);
    return set('done', 0);
  }
  auto = null;
  engine.setData?.('doorDrinkAutoplay', log.finish('done'));
  engine.setData?.('doorDrinkAutoplaySteps', log.summary());
}

/* ----------------------------------------------------------- feature */

export const doorDrinkFeature = {
  id: DOOR_DRINK_FEATURE_ID,

  init(engine) {
    ensureItem(PORTAL_CLASS, { label: PORTAL_LABEL, sellable: false, donatable: false });
    publish(engine);
  },

  onStreetEnter(street, engine) {
    demoSetup(engine);
    ensureMp(engine);
    if (!mpOn()) prunePortals(group, Date.now());
    syncDoors(engine);
    publish(engine);
  },

  onStreetClear() {
    // The world's entities are destroyed with the street; drop the references.
    views.clear();
    if (pouring) {
      stopPourFx();
      pouring = null;
    }
  },

  onTick(dtMs, now, engine) {
    autoplay(engine, now);
    tickPour(engine, now, dtMs);
    tickDoors(engine, now);
    tickItemAnims(now, { screen: engine.renderer?.screen || null, resolution: engine.resolution || 1 });
    if (now >= pruneAt) {
      pruneAt = now + 500;
      if (ensureMp(engine) && mpOn()) tickPending(engine, now);
      else if (prunePortals(group, now).length) {
        syncDoors(engine);
        engine.save?.();
        publish(engine);
      }
    }
  },

  /** potion_base pour is a locking overlay. */
  physics() {
    return pouring ? { speed: 0, jump: 0 } : null;
  },

  verbsFor(target) {
    if (target?.classId !== PORTAL_CLASS) return null;
    const check = canEnter(doorById(target.portalId));
    const reason = check.ok ? '' : check.hint ? `${check.msg} ${check.hint}` : check.msg;
    return [{ id: 'enter', label: 'Enter', enabled: check.ok, reason, tooltip: DOOR_DRINK_COPY.enterTooltip }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== PORTAL_CLASS || verbId !== 'enter') return false;
    return enterDoor(engine, target.portalId);
  },

  packVerbs(classTsid, engine) {
    if (classTsid !== DOOR_DRINK) return [];
    const check = canPour(pourContext(engine));
    const uses = `${group.bottleUses} of ${DOOR_DRINK_USES} left`;
    return [{
      id: 'pour',
      label: 'Pour',
      enabled: check.ok && !pouring && !asking(),
      reason: check.ok ? (pouring || asking() ? 'You are already pouring a potion.' : '') : check.msg,
      tooltip: `${DOOR_DRINK_COPY.pourTooltip} · ${uses}`,
      primary: true,
    }];
  },

  /**
   * #845: the pack's uses bar for a Door Drink, read from the one count kept here (game.js
   * packCondition). opts.unit: the slot's place among the Door Drinks in pack order.
   */
  packMeter(classTsid, engine, opts = {}) {
    if (classTsid !== DOOR_DRINK) return null;
    return doorDrinkMeter(group, Number(engine?.inv?.[DOOR_DRINK]) || 0, opts?.unit);
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid !== DOOR_DRINK || verbId !== 'pour') return false;
    return startPour(engine);
  },

  /** A pour still asking saves the bottle as it was: the ledger counts that pour, not the save. */
  save() {
    return asking() ? { ...group, bottleUses: pending.before } : group;
  },

  restore(slice) {
    group = normalizePortalGroup(slice || {});
  },

  /** QA / tests. */
  _state() {
    return { group, pouring, views, last, pending, shared, mp: mpOn() };
  },
  _reset() {
    group = createPortalGroup();
    last = '';
    pouring = null;
    views.clear();
    demo = null;
    auto = null;
    pruneAt = 0;
    mpc = null;
    mpEngine = null;
    shared.street = '';
    shared.doors.clear();
    pending = null;
    tagSeq = 0;
  },
  _enterDoor: enterDoor,
  /** QA (the two-player check): the realtime client and the engine the online doors use. */
  _mp() {
    return { client: mpc, engine: mpEngine };
  },
};

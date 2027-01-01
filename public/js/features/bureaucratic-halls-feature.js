/**
 * The Bureaucratic Halls behind the street doors, as a feature module (see
 * js/feature-host.js).
 *
 * Three streets carry the same door (door_asset_bureaucratic_hall_ext) and the
 * same bureaucratic_hall_exterior_1 facade, each leading into hub 69's halls
 * (inc_data_maps_prod.js:18006-18010): Gregarious Grange to the Bureaucratic
 * Hall (LIF101O8CDQ1AMU), Chego Chase to the Andra Bureaucratic Hall
 * (LDOCV86VHCD245F) and Baeli Bray to the Muufo Bureaucratic Hall
 * (LIF2E3LVGK82J7Q). The server treats all three alike: any location whose
 * instance_id starts with "bureaucratic_hall" runs the bureaucrats' greeting,
 * waiting area and Please Wait rules (locations/location.js:810, 1076;
 * players/player.js:1891; items/npc_bureaucrat.js:735), and the Grange and
 * Andra doors share the same arrival point (-857, -153). The halls' own
 * geometry is lost; their art is not: every door opens one hall drawn from
 * Tiny Speck's bldg_int_bhall.swf (game.js drawBureaucraticHall, layout in
 * js/bureaucratic-hall.js), four bureaucrats behind the counter and the
 * hall's glass doors (door_asset_bureaucratic_hall_int) back out to the street.
 *
 * The bureaucrats run the source's whole visit in every hall (js/bureaucratic-hall.js
 * createHallFlow): one greets you, sends you to the waiting area, Please Wait
 * (10 s, and "Just wait!" if you act), then one comes over to help: Talk to
 * lists what npc_bureaucrat.js getItems allows (store 17: the Card-Carrying
 * Qualification, Your Papers, the General Building Permit), passes you on,
 * asks its random question and takes the fee.
 *
 * Legalize It (G718) makes its application in Gregarious Grange's hall, this
 * one, as Glitch did: the quest only instanced The Back Alley
 * (card_carrying_qualification.js onStarted 80-91) and the street's door
 * connects to the real LIF101O8CDQ1AMU. On the way in the hall asks the game
 * for the visit's script (engine.hallVisit, game.js legalizeHallVisit): the
 * recorded session's choices and the quest's steps; leaving tells it
 * (script.onLeave). The quest's old private copy is gone; its id still
 * resolves here (reloadLocation).
 *
 * The waiting room's seven upright chairs are seats (ours, I1373: js/bureaucratic-hall.js HALL_SEATS, the scene's
 * `seats`): features/seats-feature.js puts Sit on them and tells the hall who sits where, as on a street's stools.
 * Sitting down and turning round are part of Please Wait (seatWork); getting up starts it over.
 *
 * Every hall has its Water Cooler (js/water-cooler.js: items/water_cooler.js
 * get_water, 2 energy for a Cup of Water). Drinking the cup (cup_of_water.js
 * drink: 5 mood) puts Being Watched (quests/stale_but_necessary.js) to the
 * player at once, as quests_offer(id, true) did; accepting it starts the
 * quest's room through the quest-instances feature. Where the cooler stands
 * is ours (the halls' geometry is lost): in the desk room by the partition,
 * clear of the glass doors and the desk.
 *
 * Multiplayer (G479, js/halls-mp.js; groddle-afternoon-server halls.go): a
 * street hall is shared by everyone in it (its scene street HALL_<tsid>), and
 * so are its four bureaucrats. The server says which one greets you, helps
 * you or is named next, and keeps the hall's line when all are busy
 * (isBusy 805-837: one bureaucrat serves one player at a time); everyone sees
 * the same bureaucrats walk, stroll and serve. Your visit's conversations stay
 * yours. What they sell is bought from your purse as in solo, a loss the
 * ledger always accepts. Legalize It's application is one of those visits.
 *
 * A reload in a hall (its scene saved, HALL_<tsid>, or the hall's own tsid,
 * which the quest's private copy used) starts on the hall's street in front
 * of its door and walks back in once the street is up (in multiplayer once
 * the realtime client is online, so the hall is the shared one).
 *
 * QA: ?autostart=1&questoffer=off&doordemo=GA5I10NJDL52TKD (Chego Chase),
 *   doordemo=GA91JUQT2G82GUL (Baeli Bray) or doordemo=GLI32G3NUTD100I&doorindex=1
 *   (Gregarious Grange) stands you at the hall door; add &hallautoplay=1 to
 *   walk in (doorautoplay=1 goes through the doors feature, which refuses a
 *   door with no street). &halldemo=<hall tsid> (LIF101O8CDQ1AMU,
 *   LDOCV86VHCD245F, LIF2E3LVGK82J7Q) walks you in from wherever you start.
 *   &hallautoplay=flow then answers every conversation with its first choice,
 *   steps into the waiting area and skips the walks and the wait, through to
 *   the purchase (&hallpick=<words>: the choice that says them, e.g. steward). Canvas: hallScene, hallLast, hallFlow (arrived, greeting,
 *   go_wait, waiting, refused, helped, called, talking, handoff, question,
 *   confirm, done, left), hallStep, hallHelper, hallBuff, hallRefusals, hallClerks.
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { LEGALIZE_CLERKS } from '../legalize-it.js?v=ee37d6c7';
import { qaHandlesAllowed } from '../qa-gate.js?v=49b01be4';
import { CARD_BADGE, STEWARD_FEE } from '../stewards-qualification.js?v=235b4e02';
import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { loseEnergy, loseMood } from '../metabolics.js?v=48f784bf';
import { acceptOffer, ensureQuestOfferState, markOffered, questMoveNote, questStatus } from '../quest-offers.js?v=3ccb03bc';
import { getQuestCatalog } from '../content-catalogs.js?v=f8b6d332';
import { parseQuestConversation } from '../quests.js?v=3171db2a';
import { CUP_CLASS, CUP_OF_WATER, WATER_COOLER, WATER_COOLER_CLASS, drinkCup, getWater, getWaterState } from '../water-cooler.js?v=1cf1b040';
import { BUREAUCRAT_CLASS, HALL, HALL_BARRIERS, HALL_EXIT_DOOR_Y, HALL_LAYOUT, HALL_SEATS, HALL_TEXT, PLEASE_WAIT_BUFF, TALK_VERB, createHallFlow } from '../bureaucratic-hall.js?v=19565587';
import { closeQuestRoomConverse, questRoomConverse } from './quest-instances-feature.js?v=c658e06c';
import { HALL_MP_TEXT, HALL_POSE_MS, clerkAt, clerkRow, poseChanged } from '../halls-mp.js?v=044b5c5a';
import { alsoHereLine } from '../map-also-here.js?v=91dd06c2';
import { standOnFeet } from '../sprite-feet.js?v=71ae6b18';
import { pcLabel } from '../pc-label.js?v=d54da634';

export const HALLS_FEATURE_ID = 'bureaucratic-halls';
export const HALL_ENTER_VERB = 'hall_enter';
export const HALL_LEAVE_VERB = 'hall_leave';
const CUP_QUEST_ID = 'stale_but_necessary';

/** Street door id -> the hall behind it (location XML door connects); x, y = the door on its street JSON. */
export const HALL_DOORS = Object.freeze({
  door_1300484753304: Object.freeze({ street: 'GLI32G3NUTD100I', streetLabel: 'Gregarious Grange', tsid: 'LIF101O8CDQ1AMU', label: 'Bureaucratic Hall', x: 1101, y: 847 }),
  door_1321408650118: Object.freeze({ street: 'GA5I10NJDL52TKD', streetLabel: 'Chego Chase', tsid: 'LDOCV86VHCD245F', label: 'Andra Bureaucratic Hall', x: 939, y: 830 }),
  door_1312484975748: Object.freeze({ street: 'GA91JUQT2G82GUL', streetLabel: 'Baeli Bray', tsid: 'LIF2E3LVGK82J7Q', label: 'Muufo Bureaucratic Hall', x: 1115, y: 821 }),
});

/** The hall's scene street: one for everyone in it (halls.go HALL_<tsid>). */
export function hallSceneTsid(hallTsid) {
  return `HALL_${hallTsid}`;
}

/** The hall a saved place stands in: its scene (HALL_<tsid>) or its own tsid (Legalize It's old private copy). */
export function hallForPlace(tsid) {
  const id = String(tsid || '').replace(/^HALL_/, '');
  return Object.values(HALL_DOORS).find((d) => d.tsid === id) || null;
}

/** Where a reload in a hall starts: the hall's street in front of its door, and the hall to walk back into. null otherwise. */
export function hallReload(saved) {
  const def = hallForPlace(saved?.tsid);
  return def ? { def, at: { tsid: def.street, x: def.x, y: def.y } } : null;
}

/** The hall for a street door target, or null. */
export function hallForDoor(target) {
  if (target?.classId !== 'street_door') return null;
  return HALL_DOORS[target.door?.id] || null;
}

const ROOM = Object.freeze({ width: HALL.width, height: HALL.height, ground: HALL.ground, spawnX: HALL_LAYOUT.arrival.x, spawnY: HALL_LAYOUT.arrival.y });
const EXIT_X = HALL_LAYOUT.exitX;
/** Ours: in the desk room, between the desk (x 254-548) and the partition (x 625). */
export const COOLER_X = 580;
const COOLER_ART = 'assets/sprites/icons/water_cooler@3x.webp';
export const GET_WATER_VERB = WATER_COOLER.verb.id;
export const DRINK_VERB = 'cup_drink';
const EXIT_ART = 'assets/decos/groddle/door_asset_bureaucratic_hall_int.png';
const COUNTER_ART = 'assets/decos/groddle/bureaucratic_hall_counter_1.png';

let hall = null; // { def, returnTo, shared, visit }
let last = '';
/** The hall visit running now (Legalize It's application too): js/bureaucratic-hall.js createHallFlow. */
let flow = null;
let flowTargets = [];
let autoAt = 0;
let demoDone = false;
let demoAt = 0;
let stewardDemoDone = false;
/** The visit's conversation still up (its promise), closed when you leave the hall (G718). */
let openTalk = null;
/** Multiplayer: the realtime client and the hall's bureaucrats as the server sent them. */
let mpHall = null;
/** A reload in a hall: { def, until } (walk back in once its street is up). */
let pendingReload = null;

function publish(engine) {
  engine.setData?.('hallScene', hall ? hall.def.tsid : '');
  engine.setData?.('hallLast', last);
}

/** `kit` = engine.bureaucraticHall(): { layer, clerk(index, x, y, scale), sprite(url) }. */
function spawnHall(engine, kit, shared = null, visit = null) {
  const door = kit.sprite(EXIT_ART);
  standOnFeet(door);
  // #734: the doors stand on the desk room's floor, where it meets the side wall (not the walk line).
  door.position.set(EXIT_X, HALL_EXIT_DOOR_Y);
  door.scale.set(0.5);
  door.zIndex = 30;
  engine.entityLayer.addChild(door);
  engine.register({
    classId: 'bureaucratic_hall_exit',
    featureId: HALLS_FEATURE_ID,
    label: hall.def.streetLabel,
    subtitle: `Back out to ${hall.def.streetLabel}`,
    sprite: door,
  });
  const clerks = LEGALIZE_CLERKS.map((clerk, index) => {
    const x = HALL_LAYOUT.clerkHomes[index];
    const spr = kit.clerk(index, x, HALL_LAYOUT.clerkBackY, 1);
    spr.zIndex = 40;
    engine.entityLayer.addChild(spr);
    return engine.register({
      classId: BUREAUCRAT_CLASS,
      featureId: HALLS_FEATURE_ID,
      label: clerk.name,
      subtitle: hall.def.label,
      sprite: spr,
      state: { clerkIndex: index },
    });
  });
  const counter = kit.sprite(COUNTER_ART);
  counter.anchor.set(0, 1);
  placeCounter(counter);
  counter.zIndex = 44;
  counter.eventMode = 'none';
  engine.entityLayer.addChild(counter);
  startFlow(engine, clerks, { label: hall.def.label, shared, script: visit?.script || null, start: visit?.start || null });
  const cooler = kit.sprite(COOLER_ART);
  standOnFeet(cooler);
  cooler.position.set(COOLER_X, ROOM.ground);
  // getAssetInfo: a 96 x 172 box.
  cooler.width = WATER_COOLER.w;
  cooler.height = WATER_COOLER.h;
  cooler.zIndex = 46;
  engine.entityLayer.addChild(cooler);
  engine.register({
    classId: WATER_COOLER_CLASS,
    featureId: HALLS_FEATURE_ID,
    label: WATER_COOLER.label,
    subtitle: hall.def.label,
    sprite: cooler,
  });
}

/**
 * The counter (bureaucratic_hall_counter_1, its stage size 811 x 103) across
 * the backdrop's counter opening, its left end at the helpers' limit (ours):
 * it runs on past the hall's right edge, as the opening does.
 */
export function placeCounter(counter) {
  counter.position.set(HALL_LAYOUT.counterLeft, HALL.ground + 4);
  counter.width = 811;
  counter.height = 103;
}

const escapeHtml = (text) => String(text ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/** Pose a bureaucrat sprite: the OGA sheets face right, so dir 'left' (npc_bureaucrat.js onCreate) flips them. */
function poseClerk(spr, pose) {
  if (!spr || spr.destroyed) return;
  spr.position.set(Math.round(pose.x), pose.y);
  const sx = Math.abs(spr.scale.x) || 1;
  spr.scale.x = pose.dir === 'left' ? -sx : sx;
  spr.zIndex = pose.behind ? 40 : 48;
  const want = pose.anim;
  if (spr._hallAnim !== want) {
    const sheet = { talk: spr.texturesTalk, walk1: spr.texturesWalk1, walk2: spr.texturesWalk2 }[want] || spr.texturesIdle;
    if (sheet?.length && typeof spr.gotoAndPlay === 'function') {
      spr.textures = sheet;
      spr.animationSpeed = 0.5;
      spr.gotoAndPlay(0);
    }
    spr._hallAnim = want;
  }
}

/** I1373: a seat's target (features/seats-feature.js CLASS_SEAT). */
const SEAT_CLASS = 'home_seat';
const seatWork = (target) => target?.classId === SEAT_CLASS;

/** The host js/bureaucratic-hall.js asks: the engine, the bureaucrats' targets and their sprites. */
function hallHost(engine, targets, { label = 'Bureaucratic Hall', buy = null } = {}) {
  return {
    now: () => Date.now(),
    player: () => ({ x: Number(engine.player?.x) || 0, y: Number(engine.player?.y) || 0 }),
    pcLabel: () => escapeHtml(pcLabel(engine)),
    clerkCount: targets.length,
    clerkLabel: (i) => targets[i]?.label || 'Bureaucrat',
    drawClerk: (i, pose) => poseClerk(targets[i]?.sprite, pose),
    say: (i, text) => targets[i] && engine.say?.(targets[i], text, 5000),
    converse: (i, { text, choices }) => {
      const talk = questRoomConverse(engine, { title: targets[i]?.label || 'Bureaucrat', kicker: label, beats: [{ text, response: '' }], choices, look: 'conversation' });
      openTalk = talk;
      talk.then(() => {
        if (openTalk === talk) openTalk = null;
      });
      return talk;
    },
    prompt: (opts) => engine.prompt?.(opts),
    removePrompt: (uid) => engine.removePrompt?.(uid),
    applyBuff: () => engine.applyBuff?.(PLEASE_WAIT_BUFF),
    removeBuff: () => {
      if (engine.hasBuff?.(PLEASE_WAIT_BUFF)) engine.removeBuff?.(PLEASE_WAIT_BUFF);
    },
    // I1373: a chair's own menu (Sit, Turn around) is part of the wait.
    acting: () => Boolean(engine.acting?.()) && !seatWork(engine.interactionTarget?.()),
    seated: () => Boolean(engine.playerSeat?.()),
    goingToSit: () => {
      const walk = engine.walkingToDo?.();
      return walk?.verbId === 'seat_sit' && seatWork(walk.target);
    },
    standUp: () => {
      if (engine.playerSeat?.()) engine.standPlayer?.('walk');
    },
    learned: () => engine.learnedSkills || [],
    achievements: () => engine.unlockedAchievements || [],
    buy: buy || ((item) => buyItem(engine, item)),
    activity: (text) => engine.pushActivity?.(text),
    setData: (key, value) => engine.setData?.(key, value),
    busyWith: (i, name) => {
      const t = targets[i];
      if (!t) return;
      const sub = name ? HALL_MP_TEXT.serving(name) : label;
      if (t.subtitle !== sub) t.subtitle = sub;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Multiplayer: the shared bureaucrats (js/halls-mp.js, halls.go)      */
/* ------------------------------------------------------------------ */

const isMp = (engine) => engine?.mode === 'multiplayer' && Boolean(engine.query?.('realtimeClient'));

function loseTurn(engine, i) {
  if (!flow?.lost(i)) return;
  engine.prompt?.({ text: HALL_MP_TEXT.lost, choices: [{ label: 'OK', value: 'ok' }], timeout: 10 });
}

function hallSession(engine) {
  if (!isMp(engine)) return null;
  if (mpHall) return mpHall;
  const client = engine.query('realtimeClient');
  const s = { client, street: '', rows: [], asks: new Map(), unsent: [], sent: [], sentAt: [], touchAt: [], place: 0 };
  const here = (street) => Boolean(hall?.shared) && street === s.street;
  client.on('msg:hall_state', (msg) => {
    if (!here(msg.street)) return;
    const t = Date.now();
    s.rows = (Array.isArray(msg.clerks) ? msg.clerks : []).map((row) => clerkRow(row, t));
    // One we hold that the server no longer gives us (it let us go while we were away).
    const me = client.me?.id || 0;
    for (const i of flow?.held || []) if (s.rows[i] && s.rows[i].by !== me) loseTurn(engine, i);
  });
  client.on('msg:hall_pose', (msg) => {
    const row = s.rows[Number(msg.i)];
    if (!hall?.shared || !row) return;
    const x = Number(msg.x);
    row.x = Number.isFinite(x) ? x : row.x;
    row.dir = msg.face === 'right' ? 'right' : 'left';
    row.anim = typeof msg.anim === 'string' ? msg.anim : 'idle';
    delete row.to;
    delete row.speed;
    row.at = Date.now();
  });
  client.on('msg:hall_given', (msg) => {
    const res = s.asks.get(msg.kind);
    if (!res) return;
    s.asks.delete(msg.kind);
    s.place = 0;
    res(Number.isInteger(msg.i) ? msg.i : -1);
  });
  client.on('msg:hall_wait', (msg) => {
    if (!hall?.shared) return;
    const place = Math.max(1, Number(msg.place) || 1);
    flow?.inLine(msg.kind, place);
    if (place !== s.place) engine.toast?.(HALL_MP_TEXT.line(place));
    s.place = place;
    engine.setData?.('hallLine', String(place));
  });
  client.on('msg:hall_lost', (msg) => loseTurn(engine, Number(msg.i)));
  client.on('state', ({ state }) => {
    if (state === 'online') return;
    for (const res of s.asks.values()) res(-1);
    s.asks.clear();
    s.unsent = [];
  });
  // QA (two-player checks): one step of your own visit, as hallAutoStep.
  s.autoStep = () => hallAutoStep(engine);
  mpHall = s;
  globalThis.groddleHallsMp = s;
  return s;
}

/** Asks wait until the realtime client stands in the hall (its join goes first). */
function flushAsks(s) {
  if (!s?.unsent.length || s.client.street !== s.street) return;
  for (const a of s.unsent.splice(0)) {
    if (!s.client.send('hall_ask', a)) {
      s.asks.get(a.kind)?.(-1);
      s.asks.delete(a.kind);
    }
  }
}

/** createHallFlow's `shared`: the server decides the bureaucrats (bureaucratic-hall.js header). */
function sharedAdapter(s, street) {
  const client = s.client;
  s.street = street;
  s.rows = [];
  s.asks.clear();
  s.unsent = [];
  s.sent = [];
  s.sentAt = [];
  s.touchAt = [];
  s.place = 0;
  return {
    get me() {
      return client.me?.id || 0;
    },
    ask(kind, x) {
      return new Promise((resolve) => {
        s.asks.get(kind)?.(-1);
        s.asks.set(kind, resolve);
        s.unsent.push({ kind, x: Math.round(Number(x) || 0) });
        flushAsks(s);
      });
    },
    as: (i, kind) => client.send('hall_as', { i, kind }),
    pose(i, pose) {
      const t = Date.now();
      const p = { x: Math.round(pose.x), dir: pose.dir, anim: pose.anim };
      if (t - (s.sentAt[i] || 0) < HALL_POSE_MS || !poseChanged(s.sent[i], p)) return;
      s.sent[i] = p;
      s.sentAt[i] = t;
      client.send('hall_pose', { i, x: p.x, face: p.dir, anim: p.anim });
    },
    touch(i) {
      const t = Date.now();
      if (t - (s.touchAt[i] || 0) < 1000) return;
      s.touchAt[i] = t;
      client.send('hall_touch', { i });
    },
    done(i, x) {
      s.sent[i] = null;
      client.send('hall_done', { i, x: Math.round(Number(x) || 0) });
    },
    view: (i, now) => clerkAt(s.rows[i], now),
    row: (i) => s.rows[i] || null,
  };
}

/** The purchase (npc_bureaucrat.js 579-593): currants first, then room in the pack; the item comes from the bureaucrat. */
function buyItem(engine, item) {
  const pc = engine.pc;
  if ((pc?.currants || 0) < item.cost) return 'broke';
  const room = engine.query?.('packRoom', item.classTsid, 1, engine);
  if (Number.isFinite(room) && room < 1) return 'room';
  pc.currants -= item.cost;
  noteCurrants(pc, -item.cost, 'papers', { c: item.classTsid, n: 1, p: 'Bureaucratic Hall' });
  addItem(engine.inv, item.classTsid, 1);
  engine.pushActivity?.(`You paid ${item.cost} currants and received ${/^Your /.test(item.label) ? '' : 'a '}${item.label}.`);
  engine.playSound?.('PURCHASE_ITEM', { volume: 0.5 });
  engine.refreshPack?.();
  engine.updateHud?.();
  engine.save?.();
  return 'ok';
}

/** Start the visit for the bureaucrats now in the room (`targets`, in their order). */
export function startFlow(engine, targets, { label, script = null, buy = null, start = null, shared = null } = {}) {
  flow?.end();
  flowTargets = targets;
  flow = createHallFlow(hallHost(engine, targets, { label, buy }), { script, start, shared });
  return flow;
}

/** QA: one step of the visit (conversations take their first choice; walks and the wait are skipped). */
export function hallAutoStep(engine) {
  if (!flow) return '';
  const buttons = typeof document !== 'undefined' ? [...document.querySelectorAll('#qi-dialogue:not([hidden]) [data-qi-choices] button')] : [];
  // QA: &hallpick=<words> answers with the choice that says them when there is one (a document from the list).
  const pick = String(engine.param?.('hallpick') || '').toLowerCase();
  const button = (pick && buttons.find((b) => b.textContent.toLowerCase().includes(pick))) || buttons[0];
  if (button) {
    button.click();
    return 'answer';
  }
  const v = flow.state;
  if (v.waiting && engine.player) {
    engine.player.x = Math.round((HALL_LAYOUT.waitingArea[0] + HALL_LAYOUT.waitingArea[1]) / 2);
    return 'step-in';
  }
  if (flow.clerks.some((c) => c.target != null)) {
    flow.hurryClerks();
    return 'walk';
  }
  if (v.buffOn) {
    flow.hurryWait();
    return 'wait';
  }
  if (v.phase === 'called' && v.helping >= 0) {
    flow.talk(v.helping);
    return 'talk';
  }
  return '';
}

/** The cup in the shared catalog (cup_of_water.js label, description, base_cost, stackmax, tags). */
function ensureCup() {
  ensureItem(CUP_CLASS, {
    label: CUP_OF_WATER.label,
    namePlural: CUP_OF_WATER.namePlural,
    desc: CUP_OF_WATER.desc,
    baseCost: CUP_OF_WATER.baseCost,
    stackMax: CUP_OF_WATER.stackMax,
    tags: [...CUP_OF_WATER.tags],
  });
}

/** How many cups fit (the pack's room, when it has a limit to ask), else null. */
function cupRoom(engine) {
  const room = engine.query?.('packRoom', CUP_CLASS, 1, engine);
  return Number.isFinite(room) ? room : null;
}

function runGetWater(engine) {
  ensureCup();
  const res = getWater(engine.inv, { room: cupRoom(engine), addItem, loseEnergy: (n) => loseEnergy(engine.pc, n) });
  if (!res.ok) {
    engine.toast?.(res.msg);
    return true;
  }
  engine.pushActivity?.(res.msg);
  engine.playSound?.('ITEM_GIVE', { volume: 0.5 });
  engine.refreshPack?.();
  engine.updateHud?.();
  engine.save?.();
  last = 'water';
  publish(engine);
  return true;
}

/**
 * quests_offer('stale_but_necessary', true): offered at once, prereqs skipped
 * (force_now), as the source's emergency card (is_emergency: no way to put it
 * off). Accepting it starts the room (quest-instances, needsStart).
 */
function offerNap(engine, id) {
  const qs = engine.questState;
  const def = getQuestCatalog()[id];
  if (!qs || !def || typeof engine.offerQuestDialogue !== 'function') return false;
  ensureQuestOfferState(qs);
  markOffered(qs, id, Date.now());
  engine.setData?.('questOffer', id);
  engine.playSound?.('QUEST_OFFER', { volume: 0.55 });
  engine.offerQuestDialogue({
    title: def.title,
    kicker: 'Magic Rock',
    beats: parseQuestConversation(def.offer || def.desc),
    acceptLabel: def.acceptLabel || 'Take nap',
    declinable: false,
    note: questMoveNote(def), // #83: the nap takes you into the room
    urgent: true,
    onAccept: () => {
      const result = acceptOffer(qs, id, { inv: engine.inv, pc: engine.pc, addItem, removeItem, countItem, now: Date.now() });
      engine.setData?.('questOfferResult', result.ok ? 'accepted' : result.reason || 'failed');
      if (result.ok) engine.pushActivity?.(`New quest: ${def.title}`);
      engine.refreshPack?.();
      engine.save?.();
      // questInstanceLocation takes you from where you drank. The nap starts from a street (the
      // hall is a scene, and the quest-instances feature waits for one), so step out of the hall
      // first; you wake outside its door.
      if (result.ok && hall) leaveHall(engine);
    },
  });
  return true;
}

function runDrink(engine) {
  const status = engine.questState ? questStatus(engine.questState, CUP_QUEST_ID) : 'done';
  const res = drinkCup(engine.inv, { removeItem, countItem, loseMood: (n) => loseMood(engine.pc, n), questStatus: status });
  if (!res.ok) return true;
  engine.pushActivity?.(res.msg);
  engine.playSound?.('ITEM_DRINK', { volume: 0.6 });
  engine.refreshPack?.();
  engine.updateHud?.();
  engine.save?.();
  last = res.offer ? 'drink:offer' : 'drink';
  if (res.offer) offerNap(engine, res.offer);
  publish(engine);
  return true;
}

/** Walk through a hall door: the hall scene, remembering the street door to come back to. */
export function enterHall(engine, def, door = null) {
  if (!def || typeof engine.bureaucraticHall !== 'function') return false;
  if (engine.transientInstance?.()) {
    engine.toast?.('This place has its own way out. The door will have to wait.');
    return false;
  }
  const scene = hallSceneTsid(def.tsid);
  const gate = engine.travelGate?.(scene, { via: 'door' });
  if (gate && gate.ok === false) {
    engine.toast?.(gate.msg || 'You cannot go through right now.');
    last = 'gate';
    publish(engine);
    return false;
  }
  const returnTo = {
    tsid: engine.streetTsid,
    x: Math.round(Number(door?.x ?? engine.player?.x) || 0),
    y: Math.round(Number(door?.y ?? engine.player?.y) || 0),
  };
  const kit = engine.bureaucraticHall();
  const { layer } = kit;
  const session = hallSession(engine);
  const shared = session && session.client.state === 'online' ? sharedAdapter(session, hallSceneTsid(def.tsid)) : null;
  // The camera keeps the pack's allowance below the floor: carry the floor's grey on down.
  engine.playSound?.('DOOR_OPEN', { volume: 0.6 });
  engine.enterScene({
    tsid: scene,
    label: def.label,
    hubName: def.streetLabel,
    width: ROOM.width,
    height: ROOM.height,
    background: layer,
    platforms: layer.platformsScreen,
    barriers: HALL_BARRIERS.map((b) => ({ ...b })),
    seats: HALL_SEATS,
    walls: [],
    groundY: ROOM.ground,
    spawn: { x: ROOM.spawnX, y: ROOM.spawnY },
    returnTo,
    ownLight: true,
    // I1098 (Austin 2026-12-30): the hall's own muzak, looped (ambient-music.json bureaucratic_hall).
    musicFile: 'BUREAUCRATIC_HALL_MUZAK',
    // #1176: the hall holds nobody (a quest's own hold is homeTripBlock's); /home and teleports leave it.
    leaveFree: true,
  });
  // A quest's application made here (Legalize It in the Grange's hall): its script, or null.
  const visit = engine.hallVisit?.(def.tsid) || null;
  hall = { def, returnTo, shared: Boolean(shared), visit };
  spawnHall(engine, kit, shared, visit);
  last = `enter:${def.tsid}`;
  publish(engine);
  return true;
}

/** Out of the hall any way: the visit ends, and a quest's application hears it (location.js 810-819). */
function endVisit() {
  const visit = hall?.visit;
  hall = null;
  flow?.end();
  flow = null;
  visit?.script?.onLeave?.();
}

/** The glass doors: back to the street door you came in by. */
export async function leaveHall(engine) {
  if (!hall) return false;
  const back = hall.returnTo;
  const tsid = back.tsid || hall.def.street;
  last = `leave:${hall.def.tsid}`;
  endVisit();
  engine.playSound?.('DOOR_OPEN', { volume: 0.6 });
  await engine.enter(tsid, { spawnX: back.x, spawnY: back.y, quiet: true, bypassFeatureGates: true });
  publish(engine);
  return true;
}

/** &halldemo=<hall tsid>: walk into that hall from the street you start on. */
function runHallDemo(engine) {
  const def = Object.values(HALL_DOORS).find((d) => d.tsid === engine.param?.('halldemo'));
  demoDone = true;
  if (def) enterHall(engine, def, { x: engine.player?.x, y: engine.player?.y });
}

/** Walk into the hall by its tsid, from in front of its street door (a reload, Legalize It's return). */
export function enterHallByTsid(engine, tsid) {
  const def = hallForPlace(tsid);
  return def ? enterHall(engine, def, { x: def.x, y: def.y }) : false;
}

/** The reload's way back in: once its street is up and nothing is busy (multiplayer: online, or given up waiting). */
function runReload(engine, now) {
  const p = pendingReload;
  if (engine.streetTsid !== p.def.street || now > p.until) {
    pendingReload = null;
    return;
  }
  if (engine.busy?.() || now < p.at) return;
  const client = engine.mode === 'multiplayer' ? engine.query?.('realtimeClient') : null;
  if (client && client.state !== 'online' && now < p.until - 2000) return;
  pendingReload = null;
  enterHall(engine, p.def, { x: p.def.x, y: p.def.y });
  last = `reload:${p.def.tsid}`;
  publish(engine);
}

function runDemo(engine, now) {
  const target = (engine.interactables || []).find((t) => hallForDoor(t)?.street === engine.streetTsid);
  // The door registers once its art has loaded: look again shortly.
  demoAt = target ? 0 : now + 1000;
  if (!target) return;
  demoDone = true;
  enterHall(engine, hallForDoor(target), target.door);
}

export const bureaucraticHallsFeature = {
  id: HALLS_FEATURE_ID,

  /** I343 (ours): the arrival card's "Also here:" line for a street (js/map-also-here.js), or null; a place still being built is left out. */
  alsoHere(tsid, engine) {
    return alsoHereLine(tsid, { halls: Object.values(HALL_DOORS), closed: (to) => Boolean(engine?.query?.('streetUnderConstruction', to, engine)) }) || null;
  },

  onStreetEnter(street, engine) {
    // The reload's first street: the hall's, then walk in; any other (a failed load), forget it.
    if (pendingReload && !pendingReload.at) {
      if (engine.streetTsid === pendingReload.def.street) pendingReload.at = Date.now() + 600;
      else pendingReload = null;
    }
    // QA (a developer's machine only, never online off one): &stewarddemo=1 makes you someone the Steward's
    // form is offered to (the Card-Carrying Qualification badge, Nudgery I and II, the fee in currants).
    if (!stewardDemoDone && engine.param?.('stewarddemo') === '1' && qaHandlesAllowed()) {
      stewardDemoDone = true;
      for (const id of ['nudgery_1', 'nudgery_2']) if (!engine.learnedSkills?.includes(id)) engine.grantSkill?.(id);
      engine.grantAchievement?.(CARD_BADGE);
      if (engine.pc && engine.pc.currants < STEWARD_FEE) engine.pc.currants = STEWARD_FEE + 50;
      engine.updateHud?.();
    }
    if (!demoDone && engine.param?.('halldemo')) demoAt = Date.now() + 1800;
    else if (!demoDone && ['1', 'flow'].includes(engine.param?.('hallautoplay'))) demoAt = Date.now() + 1800;
    publish(engine);
  },

  onTick(dtMs, now, engine) {
    if (pendingReload?.at) runReload(engine, now);
    if (demoAt && now >= demoAt && !engine.busy?.()) {
      if (engine.param?.('halldemo')) {
        demoAt = 0;
        runHallDemo(engine);
      } else runDemo(engine, now);
    }
    if (!flow) return;
    if (hall?.shared) flushAsks(mpHall);
    flow.tick(dtMs);
    if (engine.param?.('hallautoplay') === 'flow' && now >= autoAt) {
      autoAt = now + 250;
      hallAutoStep(engine);
    }
  },

  /** A verb, a pack use or a badge counter: Please Wait allows none of them (player.js 1886-1904). */
  onEvent(counter) {
    if (flow?.state.buffOn && typeof counter === 'string' && !counter.startsWith('npc_bureaucrat:') && !counter.startsWith(`${SEAT_CLASS}:`)) flow.noteAction(counter);
  },

  onStreetClear() {
    // Leaving the scene any way (the glass doors, the Map, a teleport) leaves the hall (location.js 810-819).
    endVisit();
    flowTargets = [];
    // G718: a bureaucrat's line left open does not follow you out onto the street.
    if (openTalk) {
      openTalk = null;
      closeQuestRoomConverse();
    }
  },

  /** A reload saved in a hall: start on the hall's street at its door, then walk back in (onTick runReload). */
  reloadLocation(saved) {
    const back = hallReload(saved);
    if (!back) return null;
    pendingReload = { def: back.def, at: 0, until: Date.now() + 30000 };
    return { ...back.at };
  },

  /** Into a hall by its tsid (Legalize It's resume, game.js startLegalizeIt). */
  hallEnter(tsid, engine) {
    return enterHallByTsid(engine, tsid) || null;
  },

  /** QA for Legalize It's autoplay: one step of the visit. */
  hallAutoStep(engine) {
    return hallAutoStep(engine) || null;
  },

  /** The hall doors (doors-feature draws them; their connect has no street): Enter opens the hall. */
  verbOverride(target) {
    const def = hallForDoor(target);
    if (!def) return null;
    return [{ id: HALL_ENTER_VERB, label: 'Enter', sort: 10, enabled: true, reason: '', energy: 0, durationMs: 0, tooltip: def.label }];
  },

  runVerbOverride(target, verbId, engine) {
    if (verbId !== HALL_ENTER_VERB) return null;
    enterHall(engine, hallForDoor(target), target.door);
    return true;
  },

  verbsFor(target, engine) {
    if (target?.classId === BUREAUCRAT_CLASS) {
      const i = flowTargets.indexOf(target);
      const st = flow && i >= 0 ? flow.talkState(i) : { enabled: false, reason: HALL_TEXT.approach };
      return [{ id: TALK_VERB, label: 'Talk to', sort: 50, enabled: st.enabled, reason: st.reason, energy: 0, durationMs: 0, tooltip: HALL_TEXT.talkTooltip }];
    }
    if (target?.classId === WATER_COOLER_CLASS) {
      const st = getWaterState({ room: engine ? cupRoom(engine) : null });
      return [{ id: GET_WATER_VERB, label: WATER_COOLER.verb.label, sort: 50, enabled: st.enabled, reason: st.reason, energy: WATER_COOLER.energy, durationMs: 0, tooltip: WATER_COOLER.verb.tooltip }];
    }
    if (target?.classId !== 'bureaucratic_hall_exit') return null;
    return [{ id: HALL_LEAVE_VERB, label: 'Leave', sort: 10, enabled: true, reason: '', energy: 0, durationMs: 0, tooltip: target.subtitle || 'Leave the hall' }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId === BUREAUCRAT_CLASS && verbId === TALK_VERB) {
      const i = flowTargets.indexOf(target);
      if (flow && i >= 0 && flow.talkState(i).enabled) {
        // I1373: sat down again after the call: on your feet to talk.
        if (engine.playerSeat?.()) engine.standPlayer?.('walk');
        flow.talk(i);
      }
      else engine.toast?.(HALL_TEXT.approach);
      return true;
    }
    if (target?.classId === WATER_COOLER_CLASS && verbId === GET_WATER_VERB) return runGetWater(engine);
    if (target?.classId !== 'bureaucratic_hall_exit' || verbId !== HALL_LEAVE_VERB) return false;
    leaveHall(engine);
    return true;
  },

  /** cup_of_water.js drink (the cup's default verb, keys_in_pack n). */
  packVerbs(classTsid, engine) {
    if (classTsid !== CUP_CLASS || !(countItem(engine?.inv || {}, CUP_CLASS) > 0)) return null;
    return [{ id: DRINK_VERB, label: CUP_OF_WATER.verb.label, enabled: true, reason: '', tooltip: CUP_OF_WATER.verb.tooltip, primary: true }];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid !== CUP_CLASS || verbId !== DRINK_VERB) return false;
    return runDrink(engine);
  },

  init() {
    // A cup kept in a save shows its own name and description in the pack.
    ensureCup();
  },

  /** realtime-feature sharedStreet: a shared street hall is one street for everyone in it (halls.go). */
  realtimeStreet(engine) {
    return hall?.shared && engine.inScene?.() ? hallSceneTsid(hall.def.tsid) : null;
  },

  /** Tests. */
  _state() {
    return { hall: hall ? { tsid: hall.def.tsid, returnTo: { ...hall.returnTo } } : null, last, flow };
  },
  _reset() {
    flow?.end();
    flow = null;
    flowTargets = [];
    openTalk = null;
    autoAt = 0;
    hall = null;
    pendingReload = null;
    last = '';
    demoDone = false;
    demoAt = 0;
    stewardDemoDone = false;
  },
};

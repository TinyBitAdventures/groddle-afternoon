/**
 * Released animals on the Quarter's lot blocks, the same for everyone online (idea I378 from report
 * #1043; rules, sources and what is ours in js/quarter-pets-mp.js; the realtime server keeps them,
 * groddle-afternoon-server home_pets.go).
 *
 * - Your side: at every connect your page sends the server all of your animals on each lot block
 *   your save has (and clears a block it told before that has none now); on a block it sends your
 *   set again whenever one arrives, leaves or is named (checked each second, by ids, spots and
 *   names). Your own animals stay drawn by the animal-husbandry feature from your save.
 * - Everyone else's: on a lot block, the server's list of every owner's animals there is drawn here,
 *   each on its own walk (js/yard-wander.js, the walk its owner's page draws), as ordinary npc_piggy /
 *   npc_chicken / npc_butterfly targets carrying `quarterPet`. Their menu has the visitor's verbs only
 *   (pet, nibble, massage, milk, squeeze, talk to); the game's own verb runs on this page's copy, which
 *   keeps your uses today (this feature's slice), and pays you. Each tells the block (pets_act), so the
 *   others see the Piggy nibble or the Chicken peck; the walk stands still for it there too.
 *
 * Multiplayer only (engine.mode and the realtime client): solo never runs any of it.
 *
 * QA: canvas data petsShared (owner:id:class@x for each animal of someone else drawn here),
 * petsSent (block=count of mine the server has), petsLast; window.groddlePets { state(), put() } in
 * multiplayer on a local host.
 */

import { getGameDayKey } from '../game-day.js?v=016ec791';
import { animalStatusLabel } from '../animals.js?v=78573c8d';
import { namedAnimalLabel } from '../animal-husbandry.js?v=6e8ade81';
import { standOnFeet } from '../sprite-feet.js?v=e340fe85';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { nearestSurfaceY } from '../walk-surface.js?v=a5f17b4c';
import { followYardPath, holdYardWalk } from '../yard-wander.js?v=b0ba3337';
import { showsChickenIdle, yardChickenPose } from '../chicken-idle-art.js?v=3d91b5dc';
import { chickenStillPose } from '../chicken-idles.js?v=cdf5ab9c';
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import {
  PETS_MP_ID,
  PETS_TEXT,
  ackSent,
  connectPuts,
  copyKey,
  copyState,
  keptCopies,
  otherOwners,
  ownPetRows,
  petBlockOf,
  petRowsKey,
  relayedVerb,
  visitorMay,
} from '../quarter-pets-mp.js?v=8caa3161';

const HUSBANDRY_ID = 'animal-husbandry';
const OWN_CHECK_MS = 1000;
/** A put the server has not answered in this long is sent again (a dropped frame, a socket that went). */
const PUT_RETRY_MS = 5000;

let online = null; // { client, off: [] }
let sent = {}; // { block: key } of my sets the server holds
let copies = {}; // { "owner:id": animal state } my uses today on others' animals
let putting = new Map(); // block -> { rows, at } sent and not yet answered
let latest = new Map(); // block -> the server's last list
let drawn = new Map(); // "owner:id" -> { owner, ownerName, row, sprite, target, walk, drive }
let entered = '';
let checkAt = 0;
let lastAction = '';

function multiplayer(engine) {
  return engine?.mode === 'multiplayer';
}

function today() {
  return getGameDayKey();
}

function myId() {
  return Number(online?.client?.me?.id) || 0;
}

function hereBlock(engine) {
  return petBlockOf(engine?.streetTsid || engine?.street?.tsid || '');
}

/** My animals on a block, from my save (the husbandry feature's slot for that street, either tsid prefix). */
function ownRowsOn(engine, block) {
  const tsids = new Set([block, `L${block.slice(1)}`]);
  const here = engine.streetTsid || '';
  if (here && petBlockOf(here) === block) tsids.add(here);
  const visited = typeof engine.visitedStreets === 'function' ? engine.visitedStreets() : [];
  // #1258: a street kept under another tsid that is this block (round 2's one Treehouse street is the 1100 block).
  for (const t of visited) if (petBlockOf(t) === block) tsids.add(t);
  let rows = [];
  for (const tsid of tsids) {
    if (tsid !== here && !visited.includes(tsid)) continue;
    rows = rows.concat(ownPetRows(engine.streetSlot?.(HUSBANDRY_ID, tsid)));
  }
  return rows;
}

/** Every lot block my save has animals on. */
function ownBlocks(engine) {
  const out = new Map();
  const visited = typeof engine.visitedStreets === 'function' ? engine.visitedStreets() : [];
  for (const tsid of visited) {
    const block = petBlockOf(tsid);
    if (!block || out.has(block)) continue;
    const rows = ownRowsOn(engine, block);
    if (rows.length) out.set(block, rows);
  }
  return out;
}

function put(street, rows) {
  if (!online || online.client.send?.('pets_put', { street, rows }) === false) return false;
  putting.set(street, { rows, at: Date.now() });
  lastAction = `put:${street}:${rows.length}`;
  return true;
}

/** A connect: every block I have animals on, and any I told before (none there now: cleared). */
function putAll(engine) {
  for (const p of connectPuts(ownBlocks(engine), sent)) put(p.street, p.rows);
}

/** On a block: my set again when it changed (an animal arrived, left or was named). */
function checkOwn(engine) {
  const block = hereBlock(engine);
  if (!block || !online) return;
  const rows = ownRowsOn(engine, block);
  const key = petRowsKey(rows);
  const pending = putting.get(block);
  const waiting = pending && Date.now() - pending.at < PUT_RETRY_MS;
  if (waiting ? petRowsKey(pending.rows) === key : (sent[block] || '') === key) return;
  put(block, rows);
}

function ensureOnline(engine) {
  if (online || !multiplayer(engine)) return online;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  const off = [];
  const listen = (kind, fn) => {
    const stop = client.on?.(kind, fn);
    if (typeof stop === 'function') off.push(stop);
  };
  online = { client, off };
  listen('hello', () => {
    putting = new Map();
    putAll(engine);
  });
  listen('msg:pets_put_ok', (msg) => {
    const street = String(msg?.street || '');
    const rows = putting.get(street)?.rows;
    if (!rows) return;
    putting.delete(street);
    // The server holds what I sent (n of them); else it is sent again at the next check or connect.
    if (Number(msg.n) === rows.length) sent = ackSent(sent, street, rows);
    lastAction = `put_ok:${street}:${Number(msg.n) || 0}`;
    engine.save?.();
    publish(engine);
  });
  listen('msg:pets', (msg) => {
    const street = petBlockOf(msg?.street);
    if (!street) return;
    latest.set(street, msg);
    if (entered && entered === street) drawBlock(engine, msg);
  });
  listen('msg:pets_acted', (msg) => {
    const e = drawn.get(copyKey(Number(msg?.owner), String(msg?.id || '')));
    if (!e || !entered) return;
    playAct(e, String(msg.verb || ''));
    publish(engine);
  });
  if (client.me) putAll(engine);
  return online;
}

// —— Drawing others' animals ——————————————————————————————————————————————

function surfaceAt(engine, x, refY) {
  return nearestSurfaceY(engine.platforms, x, refY ?? engine.player?.y ?? engine.groundY) ?? engine.player?.y ?? engine.groundY;
}

function animalSprite(engine, classId) {
  const { PIXI } = engine;
  const t = engine.textures || {};
  const frames = classId === 'npc_piggy'
    ? (t.piggyWalk?.frames || []).slice(0, 8)
    : classId === 'npc_chicken' ? (t.chickenWalk?.frames || []).slice(0, 6) : (t.butterfly?.frames || []).slice(0, 14);
  const spr = new PIXI.AnimatedSprite(frames.length ? frames : [PIXI.Texture.EMPTY]);
  const scale = classId === 'npc_piggy' ? 0.97 : 0.7;
  if (classId === 'npc_butterfly') spr.anchor.set(0.5, 0.5);
  else standOnFeet(spr);
  spr.baseScale = scale;
  spr.scale.set(scale);
  spr.animationSpeed = classId === 'npc_butterfly' ? 0.25 : 0.13;
  spr.zIndex = itemZ(classId, classId === 'npc_butterfly' ? 5 : 2);
  spr.play();
  const playOnce = (key, slice, walkKey, walkSlice, speed) => (durationMs = 0) => {
    const actionFrames = (t[key]?.frames || []).slice(...slice);
    if (!actionFrames.length || spr.destroyed) return;
    spr.textures = actionFrames;
    spr.loop = false;
    spr.animationSpeed = durationMs > 0 ? Math.min(0.3, Math.max(0.025, actionFrames.length / (60 * (durationMs / 1000)))) : 0.18;
    spr.gotoAndPlay(0);
    spr.onComplete = () => {
      if (spr.destroyed) return;
      spr.loop = true;
      spr.textures = (t[walkKey]?.frames || []).slice(...walkSlice);
      spr.animationSpeed = speed;
      spr.gotoAndPlay(0);
      spr.onComplete = null;
    };
  };
  if (classId === 'npc_piggy') {
    spr.playPet = playOnce('piggyNibble', [0, 10], 'piggyWalk', [0, 8], 0.13);
    spr.playNibble = spr.playPet;
  } else if (classId === 'npc_chicken') {
    spr.playSqueeze = playOnce('chickenPeck', [0, 6], 'chickenWalk', [0, 6], 0.12);
  }
  return spr;
}

function subtitleOf(e) {
  const status = animalStatusLabel(e.row.classId, e.target?.state || {});
  return [status, e.ownerName ? `${e.ownerName}'s` : ''].filter(Boolean).join(' · ');
}

function drawOne(engine, owner, row) {
  const key = copyKey(owner.id, row.id);
  const state = copyState(copies, key, row.classId, row.name, today());
  copies[key] = state;
  const sprite = animalSprite(engine, row.classId);
  const ground = surfaceAt(engine, row.x);
  sprite.x = row.x;
  sprite.y = row.classId === 'npc_butterfly' ? ground - 90 : ground;
  engine.entityLayer.addChild(sprite);
  const e = { key, owner: owner.id, ownerName: owner.name, row, sprite, target: null, drive: { holdUntil: 0 } };
  e.walk = { id: row.id, classId: row.classId, homeX: row.homeX, stick: null, worldW: engine.worldW, wall: null };
  e.target = engine.register({
    classId: row.classId,
    label: namedAnimalLabel(row.classId, state),
    subtitle: '',
    sprite,
    airborne: row.classId === 'npc_butterfly',
    state,
    quarterPet: { owner: owner.id, id: row.id, name: owner.name },
  });
  e.target.subtitle = subtitleOf(e);
  drawn.set(key, e);
}

function undrawOne(engine, e) {
  drawn.delete(e.key);
  if (e.target) engine.unregister?.(e.target);
  if (e.sprite && !e.sprite.destroyed) e.sprite.destroy();
}

function clearDrawn(engine) {
  for (const e of [...drawn.values()]) undrawOne(engine, e);
  drawn = new Map();
}

/** The block's list: new animals drawn, gone ones taken off, a moved spot or a new name drawn again. */
function drawBlock(engine, msg) {
  const want = new Map();
  for (const owner of otherOwners(msg, myId())) {
    for (const row of owner.rows) want.set(copyKey(owner.id, row.id), { owner, row });
  }
  for (const e of [...drawn.values()]) {
    const w = want.get(e.key);
    if (!w || w.row.classId !== e.row.classId || w.row.homeX !== e.row.homeX || w.row.name !== e.row.name) undrawOne(engine, e);
  }
  for (const [key, w] of want) {
    if (!drawn.has(key)) drawOne(engine, w.owner, w.row);
    else drawn.get(key).ownerName = w.owner.name;
  }
  lastAction = `drawn:${drawn.size}`;
  publish(engine);
}

/** Someone else's pet, nibble, massage, milk or squeeze on an animal drawn here: it plays and stands. */
function playAct(e, verb) {
  const spr = e.sprite;
  if (!spr || spr.destroyed) return;
  if (verb === 'pet' || verb === 'nibble') spr.playPet?.(1200);
  else if (verb === 'squeeze') spr.playSqueeze?.(900);
  holdYardWalk(e.drive, e.row.classId);
  lastAction = `acted:${e.key}:${verb}`;
}

function stepDrawn(engine, dtMs) {
  const nowMs = Date.now();
  for (const e of drawn.values()) {
    const spr = e.sprite;
    if (!spr || spr.destroyed) continue;
    const chicken = e.row.classId === 'npc_chicken';
    const acting = Boolean(engine.actingOn?.(e.target));
    const oneShot = !spr.loop && !(chicken && showsChickenIdle(spr, engine.textures));
    const still = chicken ? chickenStillPose({ waitedOn: acting, incubating: false }) : null;
    e.walk.worldW = engine.worldW;
    const at = followYardPath(spr, e.drive, {
      animal: e.walk,
      nowMs,
      dtMs,
      held: acting || oneShot || still != null,
      groundAt: (x, y) => surfaceAt(engine, x, e.row.classId === 'npc_butterfly' ? undefined : y),
    });
    if (chicken) {
      if (!oneShot) yardChickenPose(engine.PIXI, engine.textures, spr, at, still);
    } else if (e.row.classId !== 'npc_butterfly' && spr.loop) {
      if (at.moving && !spr.playing) spr.play?.();
      else if (!at.moving && spr.playing) spr.gotoAndStop?.(0);
    }
  }
}

function publish(engine) {
  engine.setData?.('petsShared', [...drawn.values()].map((e) => `${e.owner}:${e.row.id}:${e.row.classId}@${Math.round(e.sprite?.x ?? e.row.x)}`).join(','));
  engine.setData?.('petsSent', Object.entries(sent).map(([b, k]) => `${b}=${k ? k.split('|').length : 0}`).join(','));
  engine.setData?.('petsLast', lastAction);
}

function exposeQa(engine) {
  exposeQA('groddlePets', {
    state: () => ({
      block: hereBlock(engine),
      me: myId(),
      sent: { ...sent },
      putting: Object.fromEntries([...putting].map(([b, p]) => [b, p.rows.length])),
      drawn: [...drawn.values()].map((e) => ({ owner: e.owner, id: e.row.id, classId: e.row.classId, homeX: e.row.homeX, name: e.row.name, x: Math.round(e.sprite?.x ?? 0), label: e.target?.label, uses: { ...(e.target?.state || {}) } })),
      last: lastAction,
    }),
    put: () => putAll(engine),
    /** Someone else's animal drawn here ("<owner>:<id>"): no verb, its menu ids; a verb, run it as a click would. */
    act(key, verbId) {
      const e = drawn.get(String(key));
      if (!e?.target) return false;
      const verbs = engine.targetVerbs?.(e.target) || [];
      if (!verbId) return verbs.map((v) => `${v.id}${v.enabled === false ? '!' : ''}`);
      const row = verbs.find((v) => v.id === verbId);
      if (!row || row.enabled === false) return row?.reason || 'no such verb';
      const began = engine.beginVerb?.(e.target, row) !== false;
      lastAction = `qa:${key}:${verbId}:${began ? (engine.actingOn?.(e.target) ? 'acting' : 'began') : 'refused'}`;
      publish(engine);
      return began;
    },
    /** Stand beside it (the verb's walk-over is the game's; this saves a long walk in a QA run). */
    standNear(key) {
      const e = drawn.get(String(key));
      const p = engine.player;
      if (!p || !e?.sprite) return false;
      p.x = e.sprite.x - 40;
      p.vx = 0;
      return true;
    },
  });
}

export const quarterPetsMpFeature = {
  id: PETS_MP_ID,

  init(engine) {
    if (!multiplayer(engine)) return;
    exposeQa(engine);
    ensureOnline(engine);
  },

  onStreetEnter(street, engine) {
    if (!multiplayer(engine)) return;
    ensureOnline(engine);
    clearDrawn(engine);
    entered = hereBlock(engine);
    checkAt = 0;
    const msg = entered ? latest.get(entered) : null;
    if (msg) drawBlock(engine, msg);
    publish(engine);
  },

  onStreetClear(engine) {
    if (!drawn.size && !entered) return;
    clearDrawn(engine);
    entered = '';
    publish(engine);
  },

  onTick(dtMs, now, engine) {
    if (!multiplayer(engine)) return;
    if (!ensureOnline(engine)) return;
    if (drawn.size) stepDrawn(engine, dtMs);
    const wall = Date.now();
    if (entered && wall >= checkAt) {
      checkAt = wall + OWN_CHECK_MS;
      checkOwn(engine);
      if (drawn.size) publish(engine);
    }
  },

  /** Someone else's animal: the visitor's verbs only (the owner's are left off). */
  decorateVerbs(target, verbs) {
    if (!target?.quarterPet) return null;
    return verbs.filter((row) => visitorMay(target.classId, row?.id));
  },

  /** A visitor's verb runs on this page's copy (null: the game's own verb); it tells the block. */
  runVerbOverride(target, verbId, engine) {
    if (!target?.quarterPet) return null;
    if (!visitorMay(target.classId, verbId)) {
      engine?.toast?.(PETS_TEXT.notYours(target.quarterPet.name), 2400);
      return true;
    }
    const verb = relayedVerb(target.classId, verbId);
    if (verb) online?.client?.send?.('pets_act', { owner: target.quarterPet.owner, id: target.quarterPet.id, verb });
    lastAction = `verb:${target.quarterPet.owner}:${target.quarterPet.id}:${verbId}`;
    publish(engine);
    return null;
  },

  save() {
    const kept = keptCopies(copies, today());
    const out = {};
    if (Object.keys(sent).length) out.sent = { ...sent };
    if (Object.keys(kept).length) out.copies = kept;
    return Object.keys(out).length ? out : undefined;
  },

  restore(slice, engine) {
    if (!multiplayer(engine)) return;
    sent = slice?.sent && typeof slice.sent === 'object' ? Object.fromEntries(Object.entries(slice.sent).filter(([b, k]) => petBlockOf(b) && typeof k === 'string')) : {};
    copies = slice?.copies && typeof slice.copies === 'object' ? { ...slice.copies } : {};
  },
};

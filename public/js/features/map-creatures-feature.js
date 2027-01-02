/**
 * A map maker's creatures in the game (js/map-creatures.js): their own animals and moving things on a
 * builder street, and the map's field guide (js/map-field-guide.js).
 *
 * - On entering a street that carries `creatures`, builds them into the street view among its decos;
 *   those with a name can be clicked, and answer: a hello, or a verb the maker wrote. They play a clip
 *   and say a line. No verb gives or takes anything of the player's, and nothing is saved.
 * - A creature with a routine (js/map-routines.js) also remembers this visit: verbs that want something
 *   first, a thing to carry to someone else (js/map-hands.js), what happens later, moods, noticing you, and
 *   hiding from anyone who runs about. The memory is one map's at a time, gone with the page.
 * - What a routine does with real things (items, energy, iMG, quests, recipes) goes through the game's own systems
 *   (features/map-real-feature.js), and a verb with `secs` is the game's own timed verb: its bar, its cancel.
 * - A map with quests, badges or recipes of its own (js/map-real.js) has a journal (js/map-journal.js) on the
 *   banner, a view of the game's own quest log and badges with the field guide as a page of it, and is
 *   remembered in this browser (js/map-memory.js).
 * - `glow` pieces (a lamp's light) are drawn over the Dametime wash and come up as it darkens; on a
 *   street with its own light they are always lit.
 * - Zone streets only (GZ tsids) and solo only, as zone-effects-feature.js.
 *
 * Canvas data: mapCreatures (all,ready,shown), mapGuide (met/all), mapCreatureLast (id:verb), mapHands
 * (the thing you hold), mapFriends, mapHearts (all of them).
 */
import { SCREEN_SELECTOR, WINDOW_SELECTOR } from '../window-stack.js?v=d4d0aa12';
import { SWOOP_REACH, swoopAim } from '../map-swoop.js?v=6d79f4f5';
import { tossPath } from '../map-gadgets.js?v=970376ff';
import { mapOutfit, wearOutfit, wornOutfit } from '../map-wardrobe.js?v=0d0c1385';
import { clipReach, createMapCreatures, creatureVerbs, creatureAnswer, HELLO_VERB } from '../map-creatures.js?v=ac21a92d';
import { groundSeat, groundSitBlock } from '../sit-lie.js?v=e9b3bca8';
import { createFieldGuide, GUIDE_COPY, heartsOf } from '../map-field-guide.js?v=882a5eec';
import { mapGuide, mapStory } from '../community-map.js?v=d452f4a4';
import { forgetVisit, keepVisit, openVisit, remembers } from '../map-memory.js?v=7ad2381f';
import { wayFrom } from '../map-real.js?v=e1c1561a';
import { createMapBook } from '../map-journal.js?v=461f38ba';
import { layItems, offerMapQuest, openMapShop, openStation, pay, peck, pinMapQuest, realRows, setQuestDone, teach } from './map-real-feature.js?v=7b1ab9aa';
import { ROUTINE_COPY } from '../map-routines.js?v=10922ab7';
import { pictureOf, showHands, thingSprite } from '../map-hands.js?v=26d1f1ed';
import { isZoneTsid } from '../zone-streets.js?v=b40010d5';
import { isSolo, resolveGameMode } from '../game-mode.js?v=3c344dd8';

export const MAP_CREATURES_FEATURE_ID = 'map-creatures';
export const MAP_CREATURE_CLASS = 'map_creature';
/** A thing lying on the floor (js/map-routines.js), and its one verb. */
export const MAP_THING_CLASS = 'map_thing';
export const PICK_UP = 'map_thing_pickup';

/** The night wash's strength (js/game-day.js: 0.3 at midnight) at which lamps are first seen, and full. */
const LAMPS_FROM = 0.06;
const LAMPS_FULL = 0.24;

let live = null;
let lights = null;
let tsid = '';
let ownLight = false;
let targets = new Map();
/** Those that only notice: no name and no verbs, so nothing to point at. */
let markers = [];
let guide = null;
/** This visit's memory (js/map-routines.js, opened by js/map-memory.js). */
let visit = null;
/** Its journal, on a map that has one (js/map-journal.js). */
let book = null;
let leaving = false;
/** What lies on this street: thing record → { view, target }. */
let lying = new Map();
/** What you hold, as drawn: { thing, view }. */
let held = null;
/** Your last spot on a floor, and how fast you are going. */
const feet = { x: 0, y: 0, px: 0, py: 0, speed: 0, side: 1 };
let lastData = 0;
let last = '';

/** PURE: how much of the lamps shows (0..1) for the night wash's strength. */
export function lampShare(wash, own = false) {
  if (own) return 1;
  return Math.max(0, Math.min(1, ((Number(wash) || 0) - LAMPS_FROM) / (LAMPS_FULL - LAMPS_FROM)));
}

function drop(engine) {
  getOff();
  if (backs) for (let i = backs.length - 1; i >= 0; i -= 1) if (backs[i].long) backs.splice(i, 1);
  backs = null;
  for (const { target } of lying.values()) engine?.unregister?.(target);
  for (const { view } of lying.values()) view.destroy();
  lying = new Map();
  held?.view.destroy();
  held = null;
  live?.destroy();
  live = null;
  targets = new Map();
  markers = [];
  if (lights && !lights.destroyed) lights.destroy({ children: true });
  lights = null;
}

const washOf = (world) => world?.children?.find((c) => c.label === 'dametime-atmosphere') || null;

/** A container just over the night wash, under the speech bubbles. */
function lightsLayer(engine, PIXI) {
  const world = engine.entityLayer?.parent;
  const wash = washOf(world);
  if (!world || !wash) return null;
  const c = new PIXI.Container();
  c.label = 'map-lights';
  c.eventMode = 'none';
  world.addChildAt(c, world.getChildIndex(wash) + 1);
  return c;
}

/** One frame of a creature as a small canvas for the guide (its standing pose), or null. */
const portrait = (c) => pictureOf(c.frames?.[c.n.clips.idle.from], 80);

const keyOf = (c) => `${tsid}/${c.n.id}`;
const sayFor = (line) => Math.max(2800, Math.min(9000, 1400 + line.length * 60));

/** You became friends: the guide counts it. */
function befriend(engine, key, name) {
  guide?.friend(key);
  engine.toast?.(ROUTINE_COPY.friends(name), 4500);
  engine.playSound?.('RAINBOW_GOODJOB', { volume: 0.7 });
}

/** What lies on this street's floor and what is in your hands, drawn to match the visit. */
function showThings(engine) {
  const PIXI = engine.PIXI || globalThis.PIXI;
  const layer = engine.entityLayer;
  if (!visit || !PIXI || !layer) return;
  const here = visit.on(tsid);
  for (const [g, { view, target }] of lying) {
    if (here.includes(g)) continue;
    engine.unregister?.(target);
    view.destroy();
    lying.delete(g);
  }
  for (const g of here) {
    if (lying.has(g)) continue;
    const view = thingSprite(PIXI, g.thing);
    Object.assign(view.sprite, { x: g.x, y: g.y, zIndex: 34 });
    layer.addChild(view.sprite);
    lying.set(g, { view, target: engine.register({ classId: MAP_THING_CLASS, featureId: MAP_CREATURES_FEATURE_ID, label: g.thing.name, subtitle: ROUTINE_COPY.lying, sprite: view.sprite, thing: g }) });
  }
  if (held?.thing !== visit.hands) {
    held?.view.destroy();
    held = null;
    if (visit.hands) {
      const view = thingSprite(PIXI, visit.hands, { max: 44 });
      view.sprite.zIndex = 60;
      view.sprite.eventMode = 'none';
      layer.addChild(view.sprite);
      held = { thing: visit.hands, view, named: false };
    }
    nameHands(engine);
  }
}

/** The banner's line, drawn again once its picture has landed. */
function nameHands(engine) {
  const picture = held ? pictureOf(held.view.frame(), 44) : null;
  if (held) held.named = Boolean(picture) || !held.thing.pic;
  showHands(globalThis.document, held?.thing || null, {
    picture,
    onPutDown: () => {
      const was = visit.putDown({ tsid, x: feet.x, y: feet.y });
      if (was) engine.toast?.(ROUTINE_COPY.down(was.name), 3000);
      engine.playSound?.('ITEM_DROP');
      showThings(engine);
      publish(engine);
    },
  });
}

/** Off by a post's road (a verb's `goes`, or `near`'s): the first of its arms that is open, or why there is none. */
function takeWay(engine, id) {
  const { arm, why } = wayFrom(engine.street, id, visit.all);
  if (!arm) { engine.toast?.(why, 3000); return; }
  keepVisit(Date.now(), true);
  engine.travel?.(arm.tsid, { label: arm.label, arrive: arm.arrive, via: 'door' });
}

/** A long body goes where its mood has it (js/map-long.js); as a street opens it is there already. Its head flies in the clips it walks in. */
function longMood(c, m) {
  const first = !c.settled;
  c.settled = true;
  c.long.skin(m?.skin || '', first);
  c.long.mind.go(m?.way || '', first);
  c.flying = null;
}

/** What long bodies are doing: the flags at the end of a way, and the clips of one that is on it. */
function longBodies() {
  let changed = false;
  for (const c of live.creatures) {
    if (!c.long) continue;
    const sets = c.long.mind.arrived();
    if (sets?.length) { visit.came(keyOf(c), sets); changed = true; }
    const flying = c.long.mind.moving;
    if (flying === c.flying) continue;
    c.flying = flying;
    c.back = flying ? [] : c.long.floors().map((f, i) => ({ id: `${c.n.id}:back${i}`, ...f, pcPerm: -1, itemPerm: 0, gadget: true, long: c.n.id }));
    backs = null;
    c.mind.mood(flying ? { ...(c.mood || {}), idle: c.mood?.walk || (c.n.clips.walk ? 'walk' : c.mood?.idle) } : c.mood);
  }
  return changed;
}

/** The list of lines the backs you can walk on were last put in (a street that is drawn again makes a new one). */
let backs = null;
function joinBacks(engine) {
  const lines = engine.platforms;
  if (!Array.isArray(lines) || lines === backs) return;
  backs = lines;
  for (let i = lines.length - 1; i >= 0; i -= 1) if (lines[i].long) lines.splice(i, 1);
  for (const c of live.creatures) if (c.long && c.back?.length && c.here) lines.push(...c.back);
}

/** Who you ride: { c, line (the floor its back is), hop (still getting up), off (since when you are not on it) }. */
let ride = null;

function getOff() {
  if (!ride) return;
  const i = ride.lines ? ride.lines.indexOf(ride.line) : -1;
  if (i >= 0) ride.lines.splice(i, 1);
  ride = null;
}

/** Up you get. */
function getOn(engine, c) {
  const p = engine.player;
  const s = c.long?.seat();
  if (!p || !s) return;
  getOff();
  ride = { c, x: s.x, y: s.y, from: { x: p.x, y: p.y }, k: 0, off: 0, line: { id: `${c.n.id}:back`, x1: s.x - s.w / 2, y1: s.y, x2: s.x + s.w / 2, y2: s.y, pcPerm: -1, itemPerm: 0, gadget: true }, lines: null };
}

/** Getting up on it: the avatar is this feature's until it stands there (as js/features/map-gadgets-feature.js tosses). */
const climber = {
  input() {},
  physics(dt, engine) {
    const p = engine.player;
    if (!ride || ride.k >= 1 || !p) return;
    const s = ride.c.long.seat();
    const path = tossPath(ride.from, s);
    ride.k = Math.min(1, ride.k + dt / 60 / path.secs);
    Object.assign(p, path.at(ride.k), { vx: 0, vy: 0, onGround: ride.k >= 1 });
  },
};

/** The back you stand on goes on under you, and you with it. */
function carry(engine, before) {
  if (!ride) return;
  const { c, line } = ride;
  const p = engine.player;
  const s = c.long.seat();
  if (!s || !p || c.sprite.destroyed) { getOff(); return; }
  Object.assign(line, { x1: s.x - s.w / 2, x2: s.x + s.w / 2, y1: s.y, y2: s.y });
  if (ride.k < 1) return;
  if (engine.platforms !== ride.lines || !ride.lines.includes(line)) { ride.lines = engine.platforms; ride.lines.push(line); }
  if (before) {
    p.x += s.x - ride.x;
    p.y = s.y;
    ride.off = 0;
  } else ride.off += 1;
  Object.assign(ride, { x: s.x, y: s.y });
  // Home again, or you got down.
  if (ride.off > 90 || (!c.long.mind.moving && c.long.mind.left < 1)) getOff();
}

/** Everyone's mood, and whether they hide, as the visit has them now. */
function setMoods(engine) {
  // What nobody can talk to has its moods too: a wheel that turns while the truck moves.
  for (const c of live.creatures) {
    if (c.n.name || !c.n.moods) continue;
    const m = visit.mood(c.n, keyOf(c));
    if (c.mood !== m) { c.mood = m; c.mind.mood(m); if (c.long) longMood(c, m); }
  }
  for (const [target, c] of targets) {
    const { n } = c;
    if (n.moods) {
      const m = visit.mood(n, keyOf(c));
      if (c.mood !== m) {
        c.mood = m;
        c.mind.mood(m);
        if (c.long) longMood(c, m);
      }
    }
    if (n.moods || n.hearts) {
      const about = c.mood?.about || n.about;
      const line = n.hearts ? `${heartsOf(visit.hearts(keyOf(c)), n.hearts.max)}${about ? ` ${about}` : ''}` : about;
      if (target.subtitle !== line) target.subtitle = line;
    }
    if (c.comes) target.absent = !c.here;
    if (n.shy) {
      const hides = visit.hiding(keyOf(c));
      c.mind.hide(hides, n.shy.hide);
      // Not there to be found while it is out of sight.
      target.absent = (hides && !n.shy.hide) || !c.here;
    }
    if (c.routine) engine.refreshVerbMenu?.(target);
  }
}

/** Who is there now, of those that come and go (`when`, `gone`): the named and the unnamed, and the lights. */
function comeAndGo(atOnce = false) {
  const now = Date.now();
  for (const c of live.creatures) {
    if (!c.comes) continue;
    // One that is `gone` finishes what it was doing first.
    const on = visit.all(keyOf(c), c.n.when) && !(visit.away(c.n, keyOf(c), now) && now >= (c.lingers || 0));
    if (atOnce || on !== c.here) live.here(c, on, atOnce);
  }
}

/**
 * Down with it (a verb's `pose`): the game's own sit on the ground, or a nap there (features/seats-feature.js has the
 * furniture's). You get up as from any seat: walk or jump.
 */
function takePose(engine, pose, face = 1) {
  const p = engine.player;
  if (!p || groundSitBlock({ ...(engine.seatBody?.() || {}), acting: false, moving: false })) return;
  const from = engine.playerSeat?.();
  const at = groundSeat({ x: from ? from.standX : p.x, y: from ? from.standY : p.y, facing: face });
  engine.seatPlayer?.(pose === 'nap' ? { ...at, pose: 'nap_bed' } : at);
}

/** Quests a creature offers open with its own picture on the card. */
function offer(engine, c, id) {
  offerMapQuest(id, { by: c.n.name, picture: pictureOf(c.frames?.[c.n.clips.idle.from], 160) });
  book?.flash();
}

/** The journal on the banner, once a page: what it does is the real thing (features/map-real-feature.js). */
function openBook(engine) {
  const plan = mapStory()?.plan;
  if (book || !plan?.keeps || typeof document === 'undefined') return;
  const banner = document.getElementById('draft-banner');
  if (!banner) return;
  book = createMapBook(document, {
    name: plan.journal.name,
    has: { quests: plan.quests.size > 0, badges: plan.badges.size > 0, makings: plan.items.size > 0 || plan.recipes.size > 0 },
    read: () => realRows() || { quests: [], badges: [], makings: [] },
    guide,
    act: {
      pin: pinMapQuest,
      offer: (id) => offerMapQuest(id),
      make: (at) => openStation(at),
      log: () => document.getElementById('quest-btn')?.click(),
      over() {
        forgetVisit();
        globalThis.location?.reload();
      },
    },
  });
  book.mount(banner);
  setQuestDone((q) => {
    if (q.done.wear && mapOutfit(q.done.wear) && wornOutfit()?.id !== q.done.wear) { wearOutfit(q.done.wear); showWorn(); }
    book?.flash();
  });
  if (!leaving) {
    leaving = true;
    globalThis.addEventListener?.('pagehide', () => keepVisit(Date.now(), true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) keepVisit(Date.now(), true); });
  }
}

/** Something a creature does by itself, now or later: its clip, its line, its sound. */
function act(engine, c, target, { clip, says, sound, face = 0, played = false }) {
  // A timed verb's clip has played already, while its bar ran.
  const secs = played ? 0 : c.mind.play(clip, { face });
  if (sound) engine.playSound?.(sound);
  if (!says) return;
  const ms = sayFor(says);
  engine.say?.(target, says, ms);
  c.mind.hold(Math.max(0, ms / 1000 - secs));
}

/** Which side of it you are on: 1 to its right. */
const sideOf = (engine, c) => (Math.sign((engine.player?.x ?? 0) - c.sprite.x) || 1);
const verbIndex = (id) => Number(/^creature_(\d+)$/.exec(String(id))?.[1] ?? -1);
function tooTired(engine, line) {
  engine.toast?.(line, 2600);
  engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
}

/** Until when somebody is diving at you, and since when you have been on this street. */
let diving = 0;
let arrived = 0;
/** What came of the last swoops, for the page's own data (tests). */
const pecks = { hit: 0, foiled: 0, missed: 0, them: 0 };

/** A swoop has reached whom it was meant for (js/map-swoop.js): a peck, a bounce, or thin air. */
function land(engine, c, d) {
  const s = c.n.swoop;
  const target = [...targets].find(([, k]) => k === c)?.[0] || null;
  if (d.them) {
    pecks.them += 1;
    d.them.mind.play(s.hit, { face: Math.sign(c.sprite.x - d.them.sprite.x) || 1 });
    return;
  }
  if (reading()) return; // a card came up while it was on its way down
  const p = engine.player;
  if (Math.abs(p.x - c.sprite.x) > SWOOP_REACH.x || Math.abs(p.y - LAND_AT - c.sprite.y) > SWOOP_REACH.y) {
    pecks.missed += 1;
    engine.floatText?.(p.x, p.y - 130, 'Missed!', 0xfff4d6);
    return;
  }
  const foiled = s.foiled && visit.all(keyOf(c), s.foiled.when);
  const lines = foiled ? s.foiled.says : s.says;
  const sound = foiled ? s.foiled.sound : s.sound;
  pecks[foiled ? 'foiled' : 'hit'] += 1;
  if (sound) engine.playSound?.(sound);
  if (lines.length) { if (target) engine.say?.(target, lines[(c.pecked = (c.pecked || 0) + 1) % lines.length], 2200); else engine.floatText?.(p.x, p.y - 130, lines[0], 0xfff4d6); }
  if (foiled) { knock(engine, c); return; }
  visit.pecked(c.n, keyOf(c));
  peck(engine, s, { base: `${c.n.name || 'Something'} swooped at you`, from: c.sprite });
}

/** What it bounced off has taken a knock, and one too many breaks it: off it comes, until it is mended and put on again. */
function knock(engine, c) {
  const was = wornOutfit()?.name || '';
  const k = visit.knocked(c.n, keyOf(c));
  if (!k) return;
  if (!k.broke) { showWorn(k.left); return; }
  const { says, sound } = c.n.swoop.foiled.breaks;
  wearOutfit('');
  showWorn();
  engine.playSound?.(sound || 'TOOL_BREAKS');
  engine.floatText?.(engine.player.x, engine.player.y - 150, 'Broken!', 0xffc9a8);
  engine.toast?.(says.length ? says[Math.floor(Math.random() * says.length)] : `Your ${was} has broken. It needs mending.`, 5200);
  comeAndGo();
  setMoods(engine);
}

/** How far over your feet a beak comes in. */
const LAND_AT = 72;

/** A card, a screen or a window is up: nothing swoops at a player who is reading. */
const reading = () => typeof document !== 'undefined' && [...document.querySelectorAll?.(`${SCREEN_SELECTOR}, ${WINDOW_SELECTOR}`) || []].some((el) => !el.hidden && el.getClientRects().length > 0);

/** Who swoops now, and at whom. */
function swoops(now, engine) {
  if (live.stats().calm) return;
  const p = engine.player;
  let covered = null; // looked up once a frame, and only when one is due
  const busy = now - arrived < 3500 || Boolean(engine.interactionTarget?.() || engine.questDialogueOpen?.() || engine.walkingUpTo?.());
  const seated = Boolean(engine.playerSeat?.());
  for (const c of live.creatures) {
    const s = c.n.swoop;
    if (!s || !c.here || !c.ready || c.sprite.destroyed) continue;
    if (c.dive) {
      if (c.mind.struck()) land(engine, c, c.dive);
      if (c.mind.mode !== 'dive') c.dive = null;
      continue;
    }
    const rest = () => (s.every[0] + Math.random() * (s.every[1] - s.every[0])) * 1000;
    c.next ??= now + rest() * Math.random();
    if (now < c.next) continue;
    const key = keyOf(c);
    const them = s.at ? live.creatures.find((o) => o.n.id === s.at && o.here && o.ready) : null;
    const who = visit.all(key, s.when) && !visit.hiding(key) ? swoopAim(s, { you: { dx: p.x - c.sprite.x, seated, busy: busy || (covered ??= reading()) }, them: Boolean(them), soon: now < diving, toss: Math.random() }) : '';
    if (!who) { c.next = now + 600; continue; }
    const aim = who === 'you'
      ? () => ({ x: c.n.x + engine.player.x - c.anchor.x, dy: engine.player.y - LAND_AT - c.anchor.y })
      : () => ({ x: c.n.x + them.sprite.x - c.anchor.x, dy: them.sprite.y - them.n.h * 0.75 - c.anchor.y });
    c.next = now + rest();
    if (!c.mind.dive(aim, { clip: s.clip, speed: s.speed })) continue;
    c.dive = { them: who === 'them' ? them : null };
    if (who === 'you') diving = now + 2200;
  }
}

/** One moment of the routines: what has come due, who notices you, who hides. */
function routines(dtMs, now, engine) {
  const p = engine.player;
  if (!visit || !p) return;
  const dt = Math.max(0.001, dtMs / 1000);
  const v = Math.hypot(p.x - feet.px, p.y - feet.py) / dt;
  feet.speed += (Math.min(v, 2000) - feet.speed) * Math.min(1, dt * 12);
  if (Math.abs(p.x - feet.px) > 0.5) feet.side = Math.sign(p.x - feet.px);
  Object.assign(feet, { px: p.x, py: p.y });
  if (p.onGround !== false) Object.assign(feet, { x: p.x, y: p.y });
  let changed = longBodies();
  for (const d of visit.due(now)) {
    changed = true;
    const at = d.tsid === tsid ? [...targets].find(([, c]) => keyOf(c) === d.key) : null;
    if (at && at[1].here && !visit.hiding(d.key)) act(engine, at[1], at[0], d);
    if (d.friend) befriend(engine, d.key, d.name);
    if (d.drops) layItems(engine, d.tsid, d.drops);
  }
  const busyWith = engine.interactionTarget?.();
  const upTo = engine.walkingUpTo?.();
  let goes = '';
  for (const [target, c] of targets) {
    if (!c.routine || c.sprite.destroyed) continue;
    const x = c.sprite.x + (c.lc?.x || 0);
    const y = c.sprite.y + (c.lc?.y || 0);
    const key = keyOf(c);
    if (c.n.layer === 'middleground') {
      // One that climbs leaves things at the lowest place it goes, where you can reach them.
      const low = c.n.move?.kind === 'path' ? c.n.move.points.reduce((a, b) => (b[1] > a[1] ? b : a)) : null;
      if (low) visit.stood(key, c.anchor.x + low[0] - c.n.x, c.anchor.y + low[1] - c.n.y);
      else visit.stood(key, x, c.n.move?.kind === 'float' ? y - c.mind.out.dy : y);
    }
    if ((!c.n.near && !c.n.shy) || !c.here) continue;
    // Walking up to a shy one because you chose something to do with it does not frighten it, nor does coming to a stop there.
    if (upTo === target) c.gentle = now + 1200;
    const seen = visit.sense(c.n, key, { dx: p.x - x, dy: p.y - y, speed: feet.speed, dt, now, calm: busyWith === target || now < (c.gentle || 0) });
    if (!seen) continue;
    changed = true;
    act(engine, c, target, { ...seen, face: c.n.move ? Math.sign(p.x - x) : 0 });
    if (seen.friend) befriend(engine, key, c.n.name);
    if (seen.goes) goes = seen.goes;
  }
  // A marker nobody can talk to (no name, no verbs) still notices you: "you have been here".
  for (const c of markers) {
    if (!c.here || c.sprite.destroyed) continue;
    const seen = visit.sense(c.n, keyOf(c), { dx: p.x - c.sprite.x - (c.lc?.x || 0), dy: p.y - c.sprite.y - (c.lc?.y || 0), speed: feet.speed, dt, now });
    if (seen) changed = true;
    if (seen?.goes) goes = seen.goes;
  }
  swoops(now, engine);
  if (goes) takeWay(engine, goes);
  comeAndGo();
  setMoods(engine);
  if (changed) { showThings(engine); publish(engine); }
  keepVisit();
  if (held && !held.view.sprite.destroyed) {
    // At hand height, on the side they last went: over the head is where bubbles go.
    held.view.sprite.x = p.x + feet.side * 26;
    held.view.sprite.y = p.y - 22;
    if (!held.named && held.view.frame()) nameHands(engine);
  }
}

function meet(engine, c) {
  if (!c.n.guide || !guide) return;
  visit.meet(keyOf(c));
  const r = guide.meet(keyOf(c), portrait(c));
  if (!r.fresh) return;
  if (r.done) {
    engine.playSound?.('QUEST_COMPLETE');
    engine.toast?.(GUIDE_COPY.all(r.title), 7000);
  } else if (r.street) {
    engine.playSound?.('RAINBOW_GOODJOB', { volume: 0.7 });
    engine.toast?.(GUIDE_COPY.street(r.street), 4500);
  } else {
    // The count itself is on the banner's button, which flashes (js/map-field-guide.js).
    engine.playSound?.('CLICK_SUCCESS');
  }
}

/** What you borrowed, on the visit's banner, with the way to take it off wherever you are. `left`: how many knocks it can still take. */
function showWorn(left = 0) {
  const doc = globalThis.document;
  const banner = doc?.getElementById?.('draft-banner');
  let b = doc?.getElementById?.('map-worn');
  const on = wornOutfit();
  if (!banner || !on) { b?.remove(); return; }
  if (!b) {
    b = doc.createElement('button');
    b.id = 'map-worn';
    b.type = 'button';
    b.style.cssText = 'font:inherit;color:inherit;background:none;border:1px solid #ffe7a0;border-radius:999px;padding:2px 10px;cursor:pointer';
    b.addEventListener('click', () => { wearOutfit(''); showWorn(); b.blur(); });
    banner.append(b);
  }
  b.textContent = left ? `Take off ${on.name} (${left} knock${left === 1 ? '' : 's'} left)` : `Take off ${on.name}`;
}

function publish(engine) {
  const s = live?.stats();
  engine.setData?.('mapCreatures', s ? `${s.creatures},${s.ready},${s.shown}` : '');
  engine.setData?.('mapGuide', guide ? `${guide.met}/${guide.all}` : '');
  engine.setData?.('mapCreatureLast', last);
  engine.setData?.('mapWorn', wornOutfit()?.id || '');
  engine.setData?.('mapLong', live ? live.creatures.filter((c) => c.long).map((c) => `${c.n.id}:${c.long.mind.way}:${c.long.mind.moving ? 'goes' : 'lies'}${ride?.c === c ? ':ridden' : ''}`).join(' ') : '');
  engine.setData?.('mapHands', visit?.hands?.id || '');
  engine.setData?.('mapPecks', Object.values(pecks).join(','));
  engine.setData?.('mapFriends', visit ? String(visit.friends) : '');
  engine.setData?.('mapHearts', visit ? String(visit.warm.reduce((n, [, h]) => n + h, 0)) : '');
}

export const mapCreaturesFeature = {
  id: MAP_CREATURES_FEATURE_ID,

  onStreetEnter(street, engine) {
    drop(engine);
    arrived = Date.now();
    diving = 0;
    // A visit goes on through a street where nobody lives: what you hold is still in your hands.
    if (!(street?.creatures?.length || visit || mapStory()?.plan.keeps) || !isZoneTsid(street.tsid) || !isSolo(resolveGameMode())) return;
    const view = engine.streetView;
    const PIXI = engine.PIXI || globalThis.PIXI;
    if (!view || !PIXI) return;
    tsid = street.tsid;
    visit = openVisit();
    ownLight = Boolean(street.ownLight);
    lights = street.creatures?.some((c) => c?.glow) ? lightsLayer(engine, PIXI) : null;
    live = createMapCreatures(street, PIXI, view, { available: engine.decoAvailable || null, lights });
    for (const c of live.creatures) {
      c.comes = Boolean(c.n.when || c.n.verbs.some((v) => v.gone));
      if (!creatureVerbs(c.n).length || c.n.glow) {
        if (c.n.near) markers.push(c);
        continue;
      }
      // The hover rim needs the pointer to reach into the creature's own layer.
      if (c.lc) c.lc.interactiveChildren = true;
      const target = engine.register({ classId: MAP_CREATURE_CLASS, featureId: MAP_CREATURES_FEATURE_ID, label: c.n.name, subtitle: c.n.about, sprite: c.sprite, creature: c, turn: 0, ...(c.n.click ? { firstVerb: true } : {}), ...(c.n.guide && !c.long && c.n.move?.kind !== 'float' ? { beside: true } : {}) });
      targets.set(target, c);
      visit.know(keyOf(c), c.n);
      c.routine = Boolean(c.n.when || c.n.near || c.n.shy || c.n.moods || c.n.friend || c.n.hearts || c.n.verbs.some((v) => Object.keys(v).some((k) => !['label', 'clip', 'says', 'wear', 'tip', 'sound'].includes(k))));
    }
    const p = engine.player;
    if (p) Object.assign(feet, { x: p.x, y: p.y, px: p.x, py: p.y, speed: 0 });
    comeAndGo(true);
    showThings(engine);
    setMoods(engine);
    const who = mapGuide();
    if (!guide && who) {
      guide = createFieldGuide(document, who.groups, { title: who.title });
      // On a map with a journal it is a page of that.
      if (!mapStory()?.plan.keeps) guide?.mount(document.getElementById('draft-banner'));
      if (remembers()) guide?.restore(visit.met, visit.pals);
    }
    for (const [key, n] of visit.warm) guide?.hearts(key, n);
    openBook(engine);
    publish(engine);
  },

  onStreetClear(engine) {
    drop(engine);
  },

  ownsAvatarMove() {
    return ride && ride.k < 1 ? climber : null;
  },

  onTick(dtMs, now, engine) {
    if (!live) return;
    routines(dtMs, now, engine);
    const world = engine.entityLayer?.parent;
    const wash = lights ? washOf(world) : null;
    // Someone whose menu is open waits for you, facing you.
    const at = engine.interactionTarget?.();
    const c = at ? targets.get(at) : null;
    if (c) c.mind.hold(0.5, c.n.move ? Math.sign((engine.player?.x ?? c.sprite.x) - c.sprite.x) : 0);
    const p = engine.player;
    const on = Boolean(ride && ride.k >= 1 && p?.onGround && Math.abs(p.y - ride.line.y1) < 3 && p.x >= ride.line.x1 - 6 && p.x <= ride.line.x2 + 6);
    live.update(dtMs, engine.camera, lampShare(wash?.visible ? wash.alpha : 0, ownLight));
    carry(engine, on);
    joinBacks(engine);
    if (now - lastData > 500) {
      lastData = now;
      // Someone met on an earlier visit is a paw print in the guide until they are seen again.
      if (guide && remembers()) for (const d of targets.values()) if (guide.faceless(keyOf(d)) && d.ready) guide.picture(keyOf(d), portrait(d));
      book?.refresh();
      publish(engine);
    }
  },

  verbsFor(target) {
    if (target?.classId === MAP_THING_CLASS) return lying.has(target.thing) ? [{ id: PICK_UP, label: ROUTINE_COPY.pickUp, enabled: true, reason: '' }] : [];
    const c = targets.get(target);
    return c ? creatureVerbs(c.n, wornOutfit()?.id, visit?.rows(c.n, keyOf(c))) : null;
  },

  runVerb(target, verbId, engine) {
    const at = { tsid, x: feet.x, y: feet.y };
    if (target?.classId === MAP_THING_CLASS) {
      const got = visit?.pickUp(target.thing, at);
      if (got) {
        engine.playSound?.('ITEM_PICKUP');
        engine.toast?.(got.left ? ROUTINE_COPY.swapped(got.took.name, got.left.name) : ROUTINE_COPY.holding(got.took.name), 3000);
      }
      showThings(engine);
      setMoods(engine);
      publish(engine);
      return true;
    }
    const c = targets.get(target);
    if (!c || !visit) return true;
    const key = keyOf(c);
    const face = c.n.move ? Math.sign((engine.player?.x ?? c.sprite.x) - c.sprite.x) : 0;
    if (verbId === HELLO_VERB.id) {
      const answer = creatureAnswer(c.n, verbId, target.turn, c.mood);
      target.turn += 1;
      const { friend } = visit.greet(c.n, key);
      act(engine, c, target, { ...answer, face });
      // One a click acts on says hello only when there is nothing to do: what it is short of is said with it.
      const short = c.n.click ? visit.rows(c.n, key).find((r) => !r.enabled && r.reason) : null;
      if (short) engine.toast?.(short.reason, 3200);
      meet(engine, c);
      if (friend) befriend(engine, key, c.n.name);
    } else {
      const i = verbIndex(verbId);
      const wear = c.n.verbs[i]?.wear;
      if (wear && !mapOutfit(wear)) { engine.toast?.('That one is out being mended.', 3000); return true; }
      const off = Boolean(wear) && wornOutfit()?.id === wear;
      const verb = c.n.verbs[i];
      const did = visit.choose(c.n, key, i, at, Date.now());
      if (!did) return true;
      if (did.tired) { tooTired(engine, ROUTINE_COPY.tired); return true; }
      // One of the map's outfits (js/map-wardrobe.js): on, or off again when it is the one worn.
      if (did.wear) {
        wearOutfit(did.wear);
        showWorn();
        if (off) return true;
      }
      act(engine, c, target, { ...did, ...(did.heart?.says ? { says: did.heart.says } : {}), face, played: Boolean(verb?.secs && did.ok) });
      if (did.ok && verb?.gone) c.lingers = Date.now() + Math.min(1500, (c.n.clips[did.clip] ? c.n.clips[did.clip].count / c.n.clips[did.clip].fps : 0.3) * 1000);
      if (did.ok) pay(engine, did, { base: `${c.n.name}: ${verb.label}`, from: c.sprite });
      // Awake again, you sit up; one with no bar sits you down now.
      if (did.pose && did.pose !== 'ride' && did.ok && (did.pose === 'nap' || !verb?.secs)) takePose(engine, 'sit', -sideOf(engine, c));
      if (did.pose === 'ride' && did.ok) getOn(engine, c);
      if (did.heart) {
        engine.floatText?.(c.sprite.x + (c.lc?.x || 0), c.sprite.y + (c.lc?.y || 0) - c.n.h - 12, '♥', 0xff8fb3);
        guide?.hearts(key, did.heart.n);
      }
      if (did.teaches) teach(did.teaches);
      if (did.gains && !did.sound) engine.playSound?.('ITEM_PICKUP');
      if (did.gave) {
        if (!did.sound) engine.playSound?.('ITEM_PICKUP');
        engine.toast?.(did.left ? ROUTINE_COPY.swapped(did.gave.name, did.left.name) : ROUTINE_COPY.holding(did.gave.name), 3000);
      } else if ((did.took || did.spent) && !did.sound) engine.playSound?.('ITEM_GIVE');
      showThings(engine);
      meet(engine, c);
      if (did.friend) befriend(engine, key, c.n.name);
      if (did.offers) offer(engine, c, did.offers);
      else if (did.goes) takeWay(engine, did.goes);
      else if (did.make) openStation(did.make);
      else if (did.shop) openMapShop(did.shop);
      else if (did.open === 'map') engine.openMap?.();
      else if (did.open === 'quests') document.getElementById('quest-btn')?.click();
      else if (did.open) book?.open();
    }
    comeAndGo();
    setMoods(engine);
    last = `${c.n.id}:${verbId}`;
    publish(engine);
    return true;
  },

  /** Too tired is said before the bar starts, as an animal's is (game.js beginVerbAction). */
  verbRefusedNow(target, verbId) {
    const c = targets.get(target);
    return (c && visit?.tooTired(c.n, verbIndex(verbId))) || null;
  },

  /** How far in front of it what a verb plays gets: you stand where it lands (game.js stepBeside). */
  verbReach(target, verbId) {
    const c = targets.get(target);
    return c?.n.move ? clipReach(c.n, c.n.verbs[verbIndex(verbId)]?.clip) : null;
  },

  /** A timed verb: its clip goes on for as long as the bar does; called off, it stops. */
  verbStarted(target, verb, engine) {
    const c = targets.get(target);
    const v = c?.n.verbs[verbIndex(verb?.id)];
    if (!v?.secs) return null;
    const face = c.n.move ? Math.sign((engine.player?.x ?? c.sprite.x) - c.sprite.x) : 0;
    if (v.clip) c.mind.play(v.clip, { face, secs: v.secs }); else c.mind.hold(v.secs, face);
    if (v.pose) takePose(engine, v.pose, -sideOf(engine, c));
    return null;
  },
  verbCancelled(target, verbId, engine) {
    const c = targets.get(target);
    c?.mind.stop();
    if (c?.n.verbs[verbIndex(verbId)]?.pose) engine?.standPlayer?.('walk');
    return null;
  },

  /** QA / tests. */
  _state() {
    return { live, lights, targets, guide, last, visit, lying, held, feet, book };
  },
};

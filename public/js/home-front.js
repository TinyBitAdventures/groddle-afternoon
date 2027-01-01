/**
 * The front of a home, alive (ideas I766 and I417, both ours; Austin 2026-12-24): its chimney smokes while the player
 * who owns it is signed in (js/chimney-smoke.js), and its windows glow at night while a lamp is on inside
 * (js/house-windows.js). Houses on home streets and on the lots of quarter streets, Towers (smoke only) and treehouses; and
 * the chimney on the roof over a house's rooms (smoke only).
 *
 * Who is signed in: you, always, so your own homes smoke for you wherever you see them, solo play too. Anyone else only
 * by the realtime server's word (`home_smoke`, groddle-afternoon-server homes_smoke.go), which says the same of a player
 * with Appear offline on, or one with a block between you, as of one who is not there. So nothing here ever works it
 * out from a player seen on the street, a buddy list or a name: no word, no smoke. A lot nobody holds has none.
 *
 * Whether a lamp is on: your own rooms as they are now (setOwnLamps), another player's by the site's one true or false.
 *
 * `who` is whose home a front is: { own: true }, { owner: id } for the home street being visited, { street, lot } on a
 * block; `lamp` true, false or a function. A Tower's fronts name nobody: they are the home street's shown now
 * (setHomeStreetOwner).
 *
 * Cheap: one clock for every front (tickHomeFronts, from the homes feature's onTick); a front off screen, or any while
 * the tab is hidden, is left as it is; a chimney has a handful of sprites, used over and over. Less motion and Lite
 * graphics hold a small still wisp. Nothing here can be clicked, and it is drawn with the house: behind Glitchen,
 * signs, number plates and buttons.
 */

import { CHIMNEYS, chimneySmoke, pictureName, WISP } from './chimney-smoke.js?v=6c2d53f1';
import { furnitureAnimAllowed } from './furniture-anim-core.js?v=940ad4a7';
import { daylightState } from './game-day.js?v=fbd5cf0d';
import { composeHouse } from './home-house.js?v=e884a5db';
import { homeNightLevel } from './home-night.js?v=3b95c056';
import { groundLight, windowLight } from './house-windows.js?v=d997dde9';
import { nightTintOn } from './night-tint.js?v=f9f7e5f2';

/** How often (ms) a front looks again at whether it is on screen, whose it is and whether its lamp is on. */
export const LOOK_MS = 250;
/** How long (ms) windows take to light or go dark. */
const LAMP_FADE_MS = 700;

/** Every front drawn now. */
const fronts = new Set();
/** Whose home street is shown now: 0 is yours, else the owner's id; null on any other street. */
let streetOwner = null;
/** Your own rooms' lamps: { house(), tree(room) }. */
let ownLamps = { house: () => false, tree: () => false };
/** The server's last word: { street, on } or { street, lots: Set }. */
let word = null;
let heard = null;
let night = { at: -Infinity, level: 0, dark: false };

export function setOwnLamps(fns) {
  ownLamps = { ...ownLamps, ...fns };
}
export const ownTreehouseLamp = (room = 0) => Boolean(ownLamps.tree(room));

/** homes-feature, as it builds a home street: whose it is (0 yours, an owner's id, null none) and, a visit's, its lamp. */
export function setHomeStreetOwner(owner) {
  streetOwner = owner == null ? null : Math.max(0, Math.floor(Number(owner) || 0));
}

const body = (street) => String(street || '').slice(1);

/** The server's word on who is signed in where you stand (its last one; it says it again on every street you join). */
export function hearSmoke(msg) {
  const street = String(msg?.street || '');
  if (!street) return;
  word = Array.isArray(msg.lots)
    ? { street, lots: new Set(msg.lots.map(Number).filter((n) => Number.isInteger(n) && n > 0)) }
    : { street, on: msg.on === true };
}

/** Does this front's chimney smoke? */
export function smokes(who) {
  if (!who) return streetOwner === 0 || (streetOwner > 0 && smokes({ owner: streetOwner }));
  if (who.own) return true;
  if (who.owner > 0) return word?.on === true && word.street === `HOME_${who.owner}`;
  if (who.lot > 0) return Boolean(word?.lots?.has(who.lot)) && body(word.street) === body(who.street);
  return false;
}

/** Is a lamp on in this front's home? */
export function lampLit(who) {
  if (!who) return false;
  if (typeof who.lamp === 'function') return Boolean(who.lamp());
  if (who.own && who.lamp === undefined) return Boolean(ownLamps.house());
  return who.lamp === true;
}

/** The chimneys' openings of drawn pieces ([{ name, op }]), in the ops' px. */
function mouthsOf(pieces) {
  return pieces.flatMap(({ name, op }) => {
    const aw = op.artW > 0 ? op.artW : op.w;
    const ah = op.artH > 0 ? op.artH : op.h;
    const sx = op.scaleX * (op.w / aw);
    const sy = op.scaleY * (op.h / ah);
    return (CHIMNEYS[name] || []).map(([x, y, wide]) => ({
      x: op.x + (x - op.anchorX * aw) * sx,
      y: op.y + (y - op.anchorY * ah) * sy,
      wide: wide * Math.abs(sx),
    }));
  });
}

function layerOf(PIXI, label) {
  const c = new PIXI.Container();
  c.label = label;
  c.eventMode = 'none';
  c.interactiveChildren = false;
  c.noRim = true;
  c.visible = false;
  return c;
}

/** Where in its wisp a chimney is: its own, and the same when the street is drawn again (a block's owners refreshed). */
function seedOf(who, pieces) {
  const { x, y } = pieces[0]?.op || { x: 0, y: 0 };
  return ((((who?.lot || who?.owner || 0) * 7.31 + x * 1.7 + y * 0.9) % 60) + 60) % 60;
}

function addFront(PIXI, { box, pieces, who, glassOver = null, with: art = null, mouths = mouthsOf(pieces) }) {
  const lights = who === null ? [] : pieces.map(({ name, op, over }) => ({ over, ...(windowLight(PIXI, name, op) || {}) })).filter((l) => l.glass);
  if (!mouths.length && !lights.length) return null;
  const f = {
    box, who, art, seed: seedOf(who, pieces), seen: -Infinity, onScreen: false, dir: 1,
    smoke: null, smokeLayer: null, on: null, from: Infinity, until: Infinity, still: false, puffs: 0,
    glows: [], lamp: null, level: 0, last: null,
  };
  if (lights.length) {
    for (const l of lights) {
      l.glass.visible = l.halos.visible = false;
      f.glows.push(l.glass, l.halos);
      // Right over its own picture: what the house draws in front of a window stays in front of its light.
      if (l.over?.parent === box) box.addChildAt(l.glass, box.children.indexOf(l.over) + 1);
      else (glassOver || box).addChild(l.glass);
    }
    for (const l of lights) box.addChild(l.halos);
    const ground = groundLight(PIXI, lights.flatMap((l) => l.boxes));
    if (ground) {
      ground.visible = false;
      f.glows.push(ground);
      box.addChild(ground);
    }
  }
  if (mouths.length) {
    f.smokeLayer = layerOf(PIXI, 'chimney-smoke');
    box.addChild(f.smokeLayer);
    f.smoke = chimneySmoke(PIXI, f.smokeLayer, mouths);
  }
  fronts.add(f);
  return f;
}

/**
 * A house container (homes-feature houseContainer): its chimney and windows. `house` is { chassis, config, facingRight }.
 */
export function dressHouse(PIXI, box, house, who) {
  if (!PIXI || !box || !house) return null;
  const ops = composeHouse(house.chassis, house.config, house.facingRight, { flames: true });
  // houseContainer adds one sprite a piece, in order, before anything else of its own.
  const sprites = box.children.filter((c) => c.houseLayer && !['flame-lit', 'plaque', 'staff', 'architect'].includes(c.houseLayer));
  const pieces = ops.map((op, i) => ({ name: pictureName(op.url || op.file), op, over: sprites.length === ops.length ? sprites[i] : null }));
  return addFront(PIXI, { box, pieces, who });
}

/**
 * A Tower's sprites (home-tower-feature chassisContainer, its composeTower `ops`): its chimneys.
 * #1941: when `place.host` (entityLayer) is given, smoke mounts in a sibling container tracked via `with: box`
 * so rising puffs never expand the Tower's target container bounds or bounce its Enter prompt.
 */
export function dressTower(PIXI, box, ops, place = null) {
  if (!PIXI || !box) return null;
  const pieces = ops.map((op) => ({ name: pictureName(op.file), op }));
  if (place?.host && PIXI.Container) {
    const smokeBox = new PIXI.Container();
    smokeBox.label = 'home-front';
    smokeBox.eventMode = 'none';
    smokeBox.noRim = true;
    smokeBox.x = Number(place.x) || 0;
    smokeBox.y = Number(place.y) || 0;
    smokeBox.zIndex = Number(place.zIndex) || 0;
    const f = addFront(PIXI, { box: smokeBox, pieces, who: null, with: box });
    if (!f) {
      smokeBox.destroy();
      return null;
    }
    place.host.addChild(smokeBox);
    return f;
  }
  return addFront(PIXI, { box, pieces, who: null });
}

/**
 * A house drawn as one street picture, its foot's middle at `spr` (a lot's own house, a treehouse): `name` its deco,
 * w x h its size. The smoke and light stand beside it, just over it, and go when it does.
 */
export function dressDeco(PIXI, spr, { name, w, h, mirror = false }, who) {
  if (!PIXI?.Container || !spr?.parent) return null;
  const box = new PIXI.Container();
  box.label = 'home-front';
  box.eventMode = 'none';
  box.noRim = true;
  box.x = spr.x;
  box.y = spr.y;
  box.zIndex = (Number(spr.zIndex) || 0) + 0.001;
  const op = { x: 0, y: 0, anchorX: 0.5, anchorY: 1, w, h, scaleX: mirror ? -1 : 1, scaleY: 1 };
  const f = addFront(PIXI, { box, pieces: [{ name: pictureName(name), op }], who, with: spr });
  if (!f) {
    box.destroy();
    return null;
  }
  spr.parent.addChild(box);
  return f;
}

/**
 * A roof top's piece over a house's rooms (homes-feature drawRoomShell; `row` as js/home-wallpaper.js gives it, `spr` its
 * picture): its chimney, if it has one. The smoke is `room`'s own child, beside the pieces: they are what the room's
 * dark is cut to, and smoke is outdoors.
 */
export function dressRoofTop(PIXI, room, spr, row, who) {
  if (!PIXI?.Container || !room || !spr || !CHIMNEYS[row?.piece]) return null;
  const box = new PIXI.Container();
  box.label = 'home-front';
  box.eventMode = 'none';
  box.noRim = true;
  const op = { x: row.x, y: row.y, anchorX: 0, anchorY: 0, w: row.w, h: row.h, scaleX: 1, scaleY: 1 };
  const f = addFront(PIXI, { box, pieces: [{ name: row.piece, op }], who, with: spr });
  room.addChild(box);
  return f;
}

/**
 * A chimney painted in a place's own picture (a snow home's, js/snow-homes.js snowChimney): smoke from its opening at (x, y) of
 * `host`, `wide` across, until the host lets it go.
 */
export function dressChimney(PIXI, host, { x, y, wide, z = 0 }, who) {
  if (!PIXI?.Container || !host) return null;
  const box = new PIXI.Container();
  Object.assign(box, { label: 'home-front', eventMode: 'none', noRim: true, x, y, zIndex: z });
  // Where it is, for the look whether it is on the screen (onScreen): the smoke itself comes and goes.
  const mark = new PIXI.Graphics();
  mark.rect(-wide / 2, -2, wide, 4).fill({ color: 0xffffff, alpha: 0.001 });
  box.addChild(mark);
  host.addChild(box);
  return addFront(PIXI, { box, pieces: [], who, with: box, mouths: [{ x: 0, y: 0, wide }] });
}

function drop(f) {
  fronts.delete(f);
  // A front beside its picture is its own to clear; one inside a house went with it.
  if (f.art && !f.box.destroyed) {
    f.box.parent?.removeChild(f.box);
    f.box.destroy({ children: true });
  }
}

const gone = (f) => f.box.destroyed || (f.art ? f.art.destroyed || !f.art.parent : false);

/** On the canvas, with room for what rises from it? */
function onScreen(f, screen) {
  for (let c = f.art || f.box; c; c = c.parent) if (c.visible === false) return false;
  if (!screen) return true;
  const b = (f.art || f.box).getBounds?.();
  if (!b) return true;
  const up = (WISP.rise + 60) * Math.abs(f.box.worldTransform?.d || 1);
  return b.maxX > -up && b.minX < screen.width + up && b.maxY > 0 && b.minY < screen.height + up;
}

function look(f, now, screen) {
  f.seen = now;
  f.onScreen = onScreen(f, screen);
  // The air goes the same way over every roof, a house turned round or not.
  f.dir = (f.box.worldTransform?.a || 1) < 0 ? -1 : 1;
  if (f.smoke) {
    const on = smokes(f.who);
    const t = now / 1000 + f.seed;
    if (f.on === null) {
      // Already smoking as you come into the street, if it is known by then.
      f.from = on ? -Infinity : Infinity;
      f.until = Infinity;
    } else if (on && !f.on) {
      f.from = t;
      f.until = Infinity;
    } else if (!on && f.on) f.until = t;
    f.on = on;
  }
  if (f.glows.length) {
    const lamp = night.level > 0 && lampLit(f.who);
    if (f.lamp === null) f.level = lamp ? 1 : 0;
    f.lamp = lamp;
  }
}

function drawSmoke(f, now, still) {
  if (still) {
    const key = f.on ? (night.dark ? 'night' : 'day') : 'none';
    if (f.still === key) return;
    f.still = key;
    if (f.on) f.puffs = f.smoke.still({ night: night.dark, dir: f.dir });
    else {
      f.smoke.hide();
      f.puffs = 0;
    }
    f.smokeLayer.visible = f.puffs > 0;
    return;
  }
  f.still = false;
  const t = now / 1000 + f.seed;
  // Out, and the last of it has drifted off.
  if (!f.on && !(t - f.until < WISP.life + 1)) {
    if (f.puffs) f.smoke.hide();
    f.puffs = 0;
    f.smokeLayer.visible = false;
    return;
  }
  f.puffs = f.smoke.draw(t, { from: f.from, until: f.until, night: night.dark, dir: f.dir });
  f.smokeLayer.visible = f.puffs > 0;
}

function drawLight(f, now) {
  const dt = f.last == null ? 0 : Math.max(0, now - f.last);
  f.last = now;
  const to = f.lamp ? 1 : 0;
  if (f.level !== to) f.level = to > f.level ? Math.min(to, f.level + dt / LAMP_FADE_MS) : Math.max(to, f.level - dt / LAMP_FADE_MS);
  const a = f.level * night.level;
  for (const g of f.glows) {
    g.visible = a > 0.01;
    g.alpha = a;
  }
}

/** Listen for the server's word, once the game is online. */
function listen(engine) {
  const client = engine?.query?.('realtimeClient');
  if (!client?.on || client === heard) return;
  heard = client;
  client.on('msg:home_smoke', hearSmoke);
}

/** Every front on the shared clock `now` (ms; the homes feature's tick). */
export function tickHomeFronts(now, engine, { hidden = Boolean(globalThis.document?.hidden) } = {}) {
  listen(engine);
  if (!fronts.size) return;
  // Until the first look at the hour, then once a second.
  if (now - night.at >= 1000 || now < night.at) {
    // The hour the sky shows (its QA pins with it). With the night tint off (Settings) nothing is dark, so nothing glows.
    const hour = engine?.skyOrbSky?.()?.hour ?? daylightState().hour;
    const level = nightTintOn() ? homeNightLevel(hour) : 0;
    night = { at: now, level, dark: level > 0.5 };
  }
  const still = !furnitureAnimAllowed();
  const screen = engine?.renderer?.screen || null;
  for (const f of [...fronts]) {
    if (gone(f)) {
      drop(f);
      continue;
    }
    if (hidden) continue;
    if (now - f.seen >= LOOK_MS || now < f.seen) look(f, now, screen);
    if (!f.onScreen) continue;
    if (f.smoke) drawSmoke(f, now, still);
    if (f.glows.length) drawLight(f, now);
  }
}

/** QA: every front drawn now. */
export function homeFrontsState() {
  return {
    streetOwner,
    word: word && { street: word.street, ...(word.lots ? { lots: [...word.lots] } : { on: word.on }) },
    night: night.level,
    fronts: [...fronts].filter((f) => !gone(f)).map((f) => ({
      who: f.who && { ...f.who, lamp: undefined }, chimneys: Boolean(f.smoke), smoke: f.on === true, puffs: f.puffs, onScreen: f.onScreen, windows: f.glows.length > 0, lamp: f.lamp === true, light: Math.round(f.level * 100) / 100,
    })),
  };
}

export function resetHomeFrontsForTests() {
  fronts.clear();
  streetOwner = null;
  word = null;
  heard = null;
  night = { at: -Infinity, level: 0, dark: false };
  ownLamps = { house: () => false, tree: () => false };
}

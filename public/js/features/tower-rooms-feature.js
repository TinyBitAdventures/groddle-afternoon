/**
 * The rebuilt Jethimadh Tower Base rooms as a feature module (see
 * js/feature-host.js): Room 15 and the Ventilation Room (js/tower-rooms.js),
 * Rooms 4, 8 and 16 (js/tower-challenge-rooms.js), and the Mid tower's Stairs
 * and Mezzanine (js/tower-mid-rooms.js; their Greeterbot and teleporters are
 * features/mid-tower-feature.js). The rooms themselves are
 * ordinary street JSON written by tools/build-tower-rooms.mjs, so doors,
 * platforms, walls, ladders and the TowerSpot boxes
 * (features/home-tower-feature.js) need nothing here. This file adds what a
 * street JSON cannot carry:
 * - an interior ecology (nothing archived: no animals, fruit, Musicblocks or
 *   planned quoins); a room whose footage shows its quoins hands them in
 *   (quoinSpots: Room 16's ring of currant quoins round the pod);
 * - the door plaques' painted text ("Way Out", "Tower St South"), drawn from
 *   the decos' signText the way the source's firebog_sign_blank sign_txt was;
 * - each room's key (Room 15 Purple-Orange Circle, Room 8 Teal-Red Hexagon,
 *   Room 16 Red-Green Triangle): one per game day when none is in the pack,
 *   by walking onto it (the rule of Corridor One's key_drop box, location.js);
 * - Room 4's garden (4 spinach plots, empty ones replanted once a game day)
 *   and its six drinks, and Room 16's Spinach: floor items you pick up, each
 *   back once a game day;
 * - a room's `art` rows (Room 4's wardrobia felt meadow, G72: its art lives
 *   in assets/sprites/tower-rooms/, outside the street deco set), drawn
 *   behind the avatar in row order, with any painted signText.
 *
 * QA (rooms are reached through their real corridor doors, see doors-feature):
 *   ?autostart=1&questoffer=off&doordemo=GTJ10K7P3812R8F&doorindex=0&doorkey=4&doorautoplay=1
 *       C4E's locked door into Room 15
 *   ?autostart=1&questoffer=off&doordemo=GTJ110817812KO4&doorindex=2&doorautoplay=1
 *       C6W's door into the top of the Ventilation Room
 *   ?autostart=1&questoffer=off&doordemo=GIF1Q3IQM7122SP&doorindex=0&doorkey=1&doorautoplay=1
 *       C2's locked door into Room 4
 *   ?autostart=1&questoffer=off&doordemo=GTJ10K7P3812R8F&doorindex=2&doorkey=3&doorautoplay=1
 *       C4W's locked door into Room 8 (its way out leads on to C4E)
 *   ?autostart=1&questoffer=off&doordemo=GTJ110817812KO4&doorindex=3&doorkey=6&doorautoplay=1
 *       C6W's locked door into Room 16
 *   &towerroomspinach=1  eat a Spinach (High Jumper, 7 s) on arrival in a rebuilt room;
 *                        =hold keeps it up while you are in one
 * Canvas data: towerRoom, towerRoomArt, towerRoomSigns, towerRoomKey, towerRoomKeyDay,
 * towerRoomItems, towerRoomGarden, towerRoomLast.
 */

import { packPickupRefused, packPickupRoom, packPickupVerb } from '../pickup-room.js?v=d72989e8';
import { addItem, countItem } from '../inventory.js?v=f2b875a0';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { DOOR_TEXT, doorKeyClass, insideBottomRect } from '../doors.js?v=c68aff30';
import { textureFromUrl } from '../textures.js?v=11bd5173';
import { ROOM_15_TSID, TOWER_ROOM_HUB } from '../tower-rooms.js?v=e636bd28';
import { GLITCH_RUN } from '../races/measured.js?v=f3cf137f';
import { anyTowerRoomByTsid as baseRoomByTsid } from '../tower-challenge-rooms.js?v=ed190f2e';
import { midTowerRoomByTsid } from '../tower-mid-rooms.js?v=739c78c8';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';

const anyTowerRoomByTsid = (tsid) => baseRoomByTsid(tsid) || midTowerRoomByTsid(tsid);

export const TOWER_ROOMS_FEATURE_ID = 'tower-rooms';
const KEY_CHECK_MS = 250;
const ITEM_CLASS = 'tower_room_item';

const fresh = () => ({ v: 2, keyDays: {}, taken: {}, gardenDays: {} });
let state = fresh();
let views = [];
let keyView = null;
let itemRows = [];
let lastKeyCheck = 0;

const today = () => getGameDayKey();
const strMap = (m) => Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).filter(([, v]) => typeof v === 'string'));

function clear() {
  for (const v of views) {
    if (v.parent) v.parent.removeChild(v);
    if (!v.destroyed) v.destroy();
  }
  views = [];
  keyView = null;
  itemRows = [];
}

function keyBox(street) {
  return (street?.boxes || []).find((b) => Number(b.key) > 0) || null;
}

function keyDue(engine, tsid, box) {
  return Boolean(box) && state.keyDays[tsid] !== today() && countItem(engine.inv, doorKeyClass(box.key)) < 1;
}

/** Plaque text, centred on its sign (decos are bottom-centre, world space). */
function drawSigns(engine, street) {
  const { PIXI } = engine;
  const mg = (street.layers || []).find((l) => l.id === 'middleground');
  let n = 0;
  for (const d of mg?.decos || []) {
    if (!d.signText) continue;
    const t = new PIXI.Text({ text: d.signText, style: {
      fontFamily: WORLD_FONT_FAMILY,
      fontSize: d.signText.length > 10 ? 15 : 19,
      fontWeight: '700',
      fill: 0xf3e2b8,
      stroke: { color: 0x2b1a0e, width: 3 },
      align: 'center',
    } });
    t.resolution = 3;
    t.anchor.set(0.5, 0.5);
    t.x = d.x - street.bounds.l;
    t.y = d.y - street.bounds.t - d.h / 2 + 4;
    t.zIndex = 1;
    t.eventMode = 'none';
    engine.entityLayer.addChild(t);
    views.push(t);
    n += 1;
  }
  return n;
}

/** Sign text in the plaques' style, centred at (x, y) in street-screen space. */
function signLabel(engine, text, x, y, z, fill = 0xf3e2b8, stroke = 0x2b1a0e) {
  const t = new engine.PIXI.Text({ text, style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: text.length > 10 ? 15 : 19,
    fontWeight: '700',
    fill,
    stroke: { color: stroke, width: 3 },
    align: 'center',
  } });
  t.resolution = 3;
  t.anchor.set(0.5, 0.5);
  t.x = x;
  t.y = y;
  t.zIndex = z;
  t.eventMode = 'none';
  engine.entityLayer.addChild(t);
  views.push(t);
  return t;
}

/**
 * A room's `art` rows (world space, bottom-centre anchors, negative z so they
 * stay behind doors, items and the avatar): a sprite from `src`, or a `fill`
 * rectangle; a sign's words in `signFill` / `signStroke` (Room 4's stitched
 * white on blue by default). Returns the number drawn.
 */
function drawArt(engine, room, street) {
  const { PIXI } = engine;
  const { l, t } = street.bounds;
  let n = 0;
  for (const a of room.art || []) {
    if (a.fill != null) {
      const g = new PIXI.Graphics();
      g.rect(a.x1 - l, a.y1 - t, a.x2 - a.x1, a.y2 - a.y1).fill(a.fill);
      g.zIndex = a.z;
      g.eventMode = 'none';
      engine.entityLayer.addChild(g);
      views.push(g);
      n += 1;
      continue;
    }
    const s = new PIXI.Sprite(textureFromUrl(a.src));
    anchorBottomCentre(s, 'deco');
    s.x = a.x - l;
    s.y = a.y - t;
    s.width = a.w;
    s.height = a.h;
    if (a.flip) s.scale.x = -Math.abs(s.scale.x);
    if (a.r) s.angle = a.r;
    s.zIndex = a.z;
    s.eventMode = 'none';
    engine.entityLayer.addChild(s);
    views.push(s);
    n += 1;
    if (a.signText) signLabel(engine, a.signText, s.x - (a.flip ? -1 : 1) * a.w * 0.08, s.y - a.h / 2, a.z + 0.5, a.signFill ?? 0xffffff, a.signStroke ?? 0x3b5fa8);
  }
  return n;
}

function drawKey(engine, box) {
  const { PIXI } = engine;
  const s = new PIXI.Sprite(textureFromUrl(`assets/sprites/icons/${doorKeyClass(box.key)}.webp`));
  standOnFeet(s);
  s.x = box.x;
  s.y = box.y - 32; // the box bottom sits 30 px under the shelf top
  s.zIndex = 4;
  s.eventMode = 'none';
  engine.entityLayer.addChild(s);
  views.push(s);
  return s;
}

function checkKey(engine, now) {
  if (!keyView || now - lastKeyCheck < KEY_CHECK_MS || !engine.player) return;
  lastKeyCheck = now;
  const box = keyBox(engine.street);
  if (!box) return;
  keyView.y = box.y - 32 - Math.abs(Math.sin(now / 420)) * 6;
  if (!insideBottomRect(box, engine.player.x, engine.player.y)) return;
  const tsid = engine.streetTsid;
  if (!keyDue(engine, tsid, box)) return;
  state.keyDays[tsid] = today();
  addItem(engine.inv, doorKeyClass(box.key), 1);
  engine.pushActivity(DOOR_TEXT.foundKey);
  engine.floatText(engine.player.x, engine.player.y - 90, DOOR_TEXT.foundKey, 0xffe08a);
  engine.playSound?.('ITEM_PICKUP', { volume: 0.5 });
  engine.refreshPack();
  engine.save();
  engine.setData('towerRoomKey', 'taken');
  engine.setData('towerRoomKeyDay', state.keyDays[tsid]);
  engine.setData('towerRoomLast', `key:${doorKeyClass(box.key)}`);
  keyView.visible = false;
}

/* ------------------------------------------------------------------ */
/* Floor items (Room 4's drinks, Room 16's Spinach)                     */
/* ------------------------------------------------------------------ */

const takenKey = (tsid, item) => `${tsid}:${item.id}`;
/**
 * R64: how many of an item are still down today. state.taken holds the day it was all taken, or
 * "<day>|<n>" when only n fit in the pack (takeable_pickup 84-93: the rest stays down).
 */
function leftToday(item, mark, day) {
  if (mark === day) return 0;
  const [d, n] = String(mark || '').split('|');
  return d === day && Number(n) > 0 ? Math.max(0, item.count - Number(n)) : item.count;
}
const itemsWaiting = () => itemRows.filter((r) => !r.picked).length;

function drawItem(engine, street, item, count = item.count) {
  const { PIXI } = engine;
  const box = new PIXI.Container();
  const spr = new PIXI.Sprite(textureFromUrl(`assets/sprites/icons/${item.cls}.webp`));
  standOnFeet(spr);
  spr.scale.set(0.8);
  box.addChild(spr);
  box.x = item.x - street.bounds.l;
  box.y = item.y - street.bounds.t;
  box.zIndex = 28;
  engine.entityLayer.addChild(box);
  views.push(box);
  const target = engine.register({
    classId: ITEM_CLASS,
    featureId: TOWER_ROOMS_FEATURE_ID,
    label: count > 1 ? `${item.label} ×${count}` : item.label,
    sprite: box,
    towerItem: item.id,
  });
  const row = { item, count, target, sprite: box, picked: false };
  itemRows.push(row);
  return row;
}

function pickUp(engine, row) {
  if (!row || row.picked) return false;
  const { item } = row;
  const want = { cls: item.cls, count: row.count };
  if (packPickupRefused(engine, want)) return false;
  const n = Math.min(row.count, packPickupRoom(engine, want));
  const key = takenKey(engine.streetTsid, item);
  addItem(engine.inv, item.cls, n);
  engine.playSound?.('ITEM_PICKUP', { volume: 0.5 });
  engine.pushActivity(`You picked up ${n > 1 ? `${n} ` : ''}${item.label}.`);
  if (n < row.count) {
    row.count -= n;
    state.taken[key] = `${today()}|${item.count - row.count}`;
    row.target.label = row.count > 1 ? `${item.label} ×${row.count}` : item.label;
    engine.refreshPack();
    engine.setData('towerRoomLast', `item:${item.cls}:${n}`);
    engine.save();
    return true;
  }
  row.picked = true;
  state.taken[key] = today();
  engine.unregister(row.target);
  row.sprite.visible = false;
  engine.refreshPack();
  engine.setData('towerRoomItems', itemsWaiting());
  engine.setData('towerRoomLast', `item:${item.cls}`);
  engine.save();
  return true;
}

/* ------------------------------------------------------------------ */
/* Room 4's garden                                                      */
/* ------------------------------------------------------------------ */

/** Replant every empty plot (clean or dirty, no seed) with the room's crop, ready to harvest. */
export function restockGarden(garden, seed, now = Date.now()) {
  let n = 0;
  for (const plot of Object.values(garden?.plots || {})) {
    if (plot.seed || !['clean', 'dirty'].includes(plot.state)) continue;
    plot.state = 'crop';
    plot.seed = seed;
    plot.wet = false;
    plot.wetAt = null;
    plot.stageStartedAt = now;
    plot.growthMs = 0;
    n += 1;
  }
  return n;
}

function spawnGarden(engine, room, street) {
  const g = room.garden;
  if (!g || typeof engine.spawnGarden !== 'function') return null;
  const entity = engine.spawnGarden({ x: g.x - street.bounds.l, y: g.y - street.bounds.t + 2, cols: g.cols, rows: g.rows, label: 'Spinach' });
  const garden = entity?.state?.garden;
  if (!garden) return null;
  if (state.gardenDays[room.tsid] !== today()) {
    state.gardenDays[room.tsid] = today();
    if (restockGarden(garden, g.seed)) engine.refreshGarden?.(entity);
    engine.save();
  }
  const crops = Object.values(garden.plots || {}).filter((p) => p.state === 'crop').length;
  engine.setData('towerRoomGarden', `${crops}/${Object.keys(garden.plots || {}).length}`);
  return entity;
}

export const towerRoomsFeature = {
  id: TOWER_ROOMS_FEATURE_ID,

  save() {
    return { v: 2, keyDays: { ...state.keyDays }, taken: { ...state.taken }, gardenDays: { ...state.gardenDays } };
  },

  restore(slice) {
    state = fresh();
    if (!slice || typeof slice !== 'object') return;
    state.keyDays = strMap(slice.keyDays);
    state.taken = strMap(slice.taken);
    state.gardenDays = strMap(slice.gardenDays);
    // v1 saves held Room 15's key day only.
    if (typeof slice.keyDay === 'string' && slice.keyDay && !state.keyDays[ROOM_15_TSID]) state.keyDays[ROOM_15_TSID] = slice.keyDay;
  },

  /**
   * The rooms are indoors like the corridors (street-ecology.js INTERIOR_HUBS,
   * hub 77): nothing archived, so no animals, apples, Musicblocks, quoins or
   * seasonal street decor; their keys, spinach and drinks come from here.
   */
  ecologyOverride(street) {
    const room = anyTowerRoomByTsid(street?.tsid);
    if (!room) return null;
    return { label: room.label, sourceTsid: room.sourceTsid, counts: {}, interior: true, quoins: 0 };
  },

  /**
   * G363: the challenge rooms (4, 8 and 16) are instances of one (CHALLENGE_ROOM_INSTANCE, G945),
   * and getLoadingInfo sends an instance no hub_name (location.js 3311): the loading card says
   * "Entering Room 8" and the location bar "Room 8", no "Jethimadh Tower: Base" (a player's 2012
   * footage, OT-ogX7zIEo 1:42 and 7:42, as Room 23 at 20:08). The hub id stays for the map and music.
   */
  labelFor(tsid) {
    const room = anyTowerRoomByTsid(tsid);
    return room?.instance ? { street: room.label, hub: '', hubId: TOWER_ROOM_HUB.hubId } : null;
  },

  /**
   * I826: Room 15 is at its real size, its leaps cut for Glitch's 335 px/s run and the 142 px jump everybody had by then
   * (config_base.js physics normal). Everybody has both in it: a player with no High Jumper too.
   */
  physics(engine) {
    return engine?.streetTsid === ROOM_15_TSID ? { speed: GLITCH_RUN } : null;
  },

  classicJumpPlace(engine) {
    return engine?.streetTsid === ROOM_15_TSID ? true : null;
  },

  /** game.js enterStreet: a room's own quoins (Room 16's ring round the pod, Room 15's by the roof), screen space; null elsewhere. */
  quoinSpots(street) {
    const room = baseRoomByTsid(street?.tsid);
    if (!room?.quoins?.length) return null;
    return room.quoins.map((q) => ({ x: q.x - room.bounds.l, y: q.y - room.bounds.t, type: q.type, quoinClass: q.quoinClass, exactY: true }));
  },

  prepareStreet(street) {
    if (anyTowerRoomByTsid(street?.tsid)?.instance) street.hubName = '';
  },

  /** #570: a tower room prints its plaques' words itself (drawSigns), so the street view leaves them. */
  printsSignWords(street) {
    return anyTowerRoomByTsid(street?.tsid) ? true : null;
  },

  onStreetEnter(street, engine) {
    clear();
    const room = anyTowerRoomByTsid(street?.tsid);
    engine.setData('towerRoom', room ? room.tsid : '');
    if (!room) return;
    engine.setData('towerRoomArt', drawArt(engine, room, street));
    engine.setData('towerRoomSigns', drawSigns(engine, street));
    const box = keyBox(street);
    if (box) {
      const due = keyDue(engine, room.tsid, box);
      if (due) keyView = drawKey(engine, box);
      engine.setData('towerRoomKey', due ? 'waiting' : 'taken');
    } else {
      engine.setData('towerRoomKey', '');
    }
    const day = today();
    for (const item of room.items || []) {
      const left = leftToday(item, state.taken[takenKey(room.tsid, item)], day);
      if (left > 0) drawItem(engine, street, item, left);
    }
    engine.setData('towerRoomItems', itemsWaiting());
    if (!room.garden) engine.setData('towerRoomGarden', '');
    spawnGarden(engine, room, street);
    if (['1', 'hold'].includes(engine.param('towerroomspinach'))) engine.applyBuff('high_jumper');
  },

  onStreetClear() {
    clear();
  },

  verbsFor(target, engine) {
    if (target?.classId !== ITEM_CLASS) return null;
    const row = itemRows.find((r) => r.target === target);
    return [packPickupVerb(engine, row?.item.cls || '', { id: 'pickup', label: 'Pick up', sort: 55, tooltip: 'Put it in your pack', enabled: true, reason: '', durationMs: 0 })];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== ITEM_CLASS) return false;
    if (verbId === 'pickup') pickUp(engine, itemRows.find((r) => r.target === target));
    return true;
  },

  onTick(_dtMs, now, engine) {
    if (keyView) checkKey(engine, now);
    if (engine.param('towerroomspinach') === 'hold' && anyTowerRoomByTsid(engine.streetTsid) && !engine.hasBuff('high_jumper')) engine.applyBuff('high_jumper');
  },

  /** QA / tests. */
  _state() {
    return { state, items: itemRows.map((r) => ({ id: r.item.id, picked: r.picked })) };
  },
};

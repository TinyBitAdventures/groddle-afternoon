/**
 * Street doors as a feature module (see js/feature-host.js).
 *
 * Rules live in js/doors.js; data comes from build-street-navigation.mjs
 * (`street.doors`, `street.boxes`). This file binds them to the world:
 * - Draws each visible door at its source rect with its recovered deco
 *   (assets/decos/groddle, CoU _png-2x), or a plain drawn door when the art
 *   was never recovered. A locked door's keyhole names its key (door-lock-art.js;
 *   no key icon floats over it since 2026-11-01), its subtitle says which key;
 *   a house for sale shows its For Sale sign (door-sign-art.js), no other house does;
 *   numbered doors a small plate. Hidden doors (client DoorView) are not drawn.
 * - Enter: the source door-move checks (destination, level, key). A failed
 *   check is spoken by the door, like the client's talking-door bubble.
 *   Locked doors use up one matching Door Key each time (inc_locked_doors.js).
 *   Arrival is the door's own connect x/y in the target street; a random-
 *   destination door (`destinations`: the tower basements' locked doors and
 *   the Underground Puzzles exits, report #959) picks one of them as Glitch
 *   did and lands on our stand-in for its lost Teleport Marker
 *   (js/doors.js TELEPORT_MARKERS). Before that trip the street it picked is
 *   told (engine.query 'doorTrip'), so the puzzles feature knows a level run
 *   began there. Another feature can send the player through a door with
 *   engine.query('doorEnter', target, engine) (the colour levels' Exit).
 * - Every move asks the host travelGate first (Hell, Pooped) and stays shut
 *   inside transient instances and feature scenes, which keep their exits.
 * - Corridor One's key_drop box gives one Yellow-Purple Triangle Key per game
 *   day when none is in the pack ("You found a door key!").
 *
 * QA: ?autostart=1&doordemo=<street tsid> places the avatar at that street's
 * first visible door (&doorindex=N for another); &doorkey=N puts Door Key N
 * in the pack; &doorautoplay=1 enters it. Canvas data: doorCount,
 * doorLocked, doorDemo, doorLast, doorFrom, doorArrived, doorArrivedX,
 * doorKeyDrop.
 */

import { KEY_RING_TEXT, ringDoorLine } from '../key-ring.js?v=9c97994b';
import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { loadDecoManifest } from '../street-render.js?v=5645d70c';
import {
  DOOR_KEYS,
  DOOR_KEY_BASE_COST,
  DOOR_KEY_STACK,
  DOOR_TEXT,
  KEY_DROP,
  checkDoorEntry,
  doorDestination,
  doorKeyClass,
  doorSubtitle,
  doorTooltip,
  doorVerbLabel,
  keyDropDue,
  normalizeDoorState,
  visibleDoors,
} from '../doors.js?v=c68aff30';
import { DOOR_Z, buildDoorSprite } from '../door-view.js?v=89c3e4cd';
import { anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';

export const DOORS_FEATURE_ID = 'doors';
const NO_EXIT = 'This place has its own way out. The door will have to wait.';
const UNLOCK_MS = 700;

let state = normalizeDoorState();
let views = []; // { door, sprite, extras: [], target }
let viewsSig = '';
let generation = 0;
let pending = null; // { at, door, dest, target }
let demo = { stage: 'idle', at: 0 };
let lastBoxCheck = 0;

function doorsSignature(doors) {
  return doors.map((d) => `${d.id || ''}:${doorTooltip(d)}:${d.destinations?.length || 0}`).join('|');
}

const hasKeyIn = (engine) => (classTsid) => countItem(engine.inv, classTsid) > 0;

function publish(engine) {
  const doors = visibleDoors(engine.street);
  engine.setData('doorCount', doors.length);
  engine.setData('doorLocked', doors.filter((d) => d.is_locked).length);
}

/* ------------------------------------------------------------------ */
/* Views                                                               */
/* ------------------------------------------------------------------ */

function addExtra(engine, view, child) {
  child.zIndex = DOOR_Z + 1;
  child.eventMode = 'none';
  engine.entityLayer.addChild(child);
  view.extras.push(child);
}

function buildView(engine, door, available) {
  const { PIXI } = engine;
  // R51: drawn as the street's snapshots draw it (js/door-view.js buildDoorSprite).
  const { sprite, art } = buildDoorSprite(PIXI, door, available);
  sprite._worldHitW = Math.max(40, door.w || 60);
  sprite._worldHitH = Math.max(60, door.h || 110);
  engine.entityLayer.addChild(sprite);
  const view = { door, sprite, extras: [], target: null, art };

  // Austin 2026-11-01: no key icon floats over a locked door any more (a remake addition; the
  // keyhole art above names the key, DoorView.as 243-244). Its subtitle still says which key.
  if (door.house_number) {
    const plate = new PIXI.Text({ text: String(door.house_number), style: {
      fontFamily: WORLD_FONT_FAMILY,
      fontSize: 13,
      fontWeight: '700',
      fill: 0xfff6dc,
      stroke: { color: 0x3a2a18, width: 3 },
    } });
    anchorBottomCentre(plate, 'text');
    plate.x = door.x;
    plate.y = door.y - (door.h || 110) - 4;
    addExtra(engine, view, plate);
  }

  // A held instance's exit door belongs to the instance (a quest room registers its own Exit).
  if (door.instance_exit && engine.instanceHold) {
    views.push(view);
    return view;
  }
  view.target = engine.register({
    classId: 'street_door',
    featureId: DOORS_FEATURE_ID,
    label: doorTooltip(door),
    subtitle: doorSubtitle(door, { hasKey: hasKeyIn(engine) }) || 'A door',
    sprite,
    door,
  });
  views.push(view);
  return view;
}

function clearViews(engine) {
  for (const view of views) {
    if (view.target) engine.unregister(view.target);
    else if (view.sprite) {
      if (view.sprite.parent) view.sprite.parent.removeChild(view.sprite);
      if (!view.sprite.destroyed) view.sprite.destroy({ children: true });
    }
    for (const child of view.extras) {
      if (child.parent) child.parent.removeChild(child);
      if (!child.destroyed) child.destroy();
    }
  }
  views = [];
  viewsSig = '';
}

async function rebuildViews(street, engine) {
  const mine = ++generation;
  clearViews(engine);
  const doors = visibleDoors(street);
  const sig = doorsSignature(doors);
  publish(engine);
  if (!doors.length) {
    viewsSig = sig;
    return;
  }
  const available = await loadDecoManifest();
  if (mine !== generation || engine.street !== street) return;
  for (const door of doors) buildView(engine, door, available);
  viewsSig = sig;
  engine.setData('doorArt', views.map((v) => v.art).join(','));
}

/* ------------------------------------------------------------------ */
/* Entering                                                            */
/* ------------------------------------------------------------------ */

function refuse(engine, target, code, msg) {
  engine.setData('doorLast', code);
  engine.say(target, msg, 3200);
  engine.toast(msg);
  return false;
}

let entering = false;

function enterDoor(engine, target) {
  const door = target?.door;
  if (!door || pending || entering) return false;
  const dest = doorDestination(door, { last: state.lastRandom });
  // Same-street doors only move the avatar, so they keep working inside a
  // feature instance (Mazza'la Gala's five rooms in a party space).
  const sameStreet = dest?.street && dest.street === engine.streetTsid;
  if ((engine.transientInstance() && !sameStreet) || engine.homeContext?.().inHome) return refuse(engine, target, 'instance', NO_EXIT);
  const check = checkDoorEntry(door, {
    level: Number(engine.pc?.level) || 1,
    hasKey: hasKeyIn(engine),
    destination: dest,
  });
  if (!check.ok) return refuse(engine, target, check.code, check.msg);
  const gate = engine.travelGate(dest.street, { via: 'door' });
  if (gate && gate.ok === false) return refuse(engine, target, 'gate', gate.msg || 'You cannot go through right now.');
  if (check.consumeKey) {
    removeItem(engine.inv, check.consumeKey, 1);
    state.keysUsed += 1;
    engine.refreshPack();
    engine.save();
  }
  // Chat #15: stand a seated player up before stepping through a door (especially same-street doors).
  engine.standPlayer?.('travel');
  engine.setData('doorLast', check.consumeKey ? 'unlocked' : 'open');
  // The client plays the door art's unlock() and waits a second before a locked move.
  pending = { at: Date.now() + (check.consumeKey ? UNLOCK_MS : 120), door, dest, target, key: check.consumeKey || '' };
  const sprite = target.sprite;
  if (sprite && !sprite.destroyed) sprite.tint = 0xfff2c8;
  return true;
}

async function finishEnter(engine) {
  const { door, dest, key, target } = pending;
  pending = null;
  entering = true;
  const from = engine.streetTsid;
  const arrive = dest.arrive;
  if (dest.random) {
    // main.js doStartDoorMove 1157: pc.last_random_destination, kept for the next random door.
    state.lastRandom = dest.street;
    engine.query?.('doorTrip', dest.street, engine);
  }
  let entered = true;
  try {
    if (dest.street === engine.streetTsid) {
      engine.standPlayer?.('travel');
      if (arrive && engine.player) {
        engine.player.x = arrive.x;
        engine.player.y = arrive.y;
        engine.player.vx = 0;
        engine.player.vy = 0;
        engine.snapCamera();
      }
    } else {
      entered = await engine.enter(dest.street, arrive ? { spawnX: arrive.x, spawnY: arrive.y } : {});
    }
  } finally {
    entering = false;
    // The warm light enterDoor put on the door goes once the move is over: a door to this same street (a house's stairs)
    // still stands here, and so does one whose street never loaded. A street left behind took its doors with it.
    const sprite = target?.sprite;
    if (sprite && !sprite.destroyed) sprite.tint = 0xffffff;
  }
  if (entered === false) {
    // R46: the street never loaded (the trip said so): you are still at the door, and a key it
    // took comes back, so the next try opens it again.
    if (key) {
      addItem(engine.inv, key, 1);
      state.keysUsed = Math.max(0, state.keysUsed - 1);
      engine.refreshPack();
      engine.save();
    }
    engine.setData('doorLast', 'failed');
    return null;
  }
  state.entered += 1;
  engine.setData('doorFrom', from);
  engine.setData('doorArrived', engine.streetTsid);
  engine.setData('doorArrivedX', Math.round(engine.player?.x || 0));
  engine.save();
  return door;
}

/* ------------------------------------------------------------------ */
/* Corridor One key drop                                               */
/* ------------------------------------------------------------------ */

function checkKeyDrop(engine, now) {
  if (now - lastBoxCheck < 250 || !engine.player) return;
  lastBoxCheck = now;
  const street = engine.street;
  const day = getGameDayKey(now);
  const due = keyDropDue(state, {
    street: street?.tsid,
    boxes: street?.boxes,
    x: engine.player.x,
    y: engine.player.y,
    day,
    hasKey: countItem(engine.inv, doorKeyClass(KEY_DROP.key)) > 0,
  });
  if (!due) return;
  state.keyDropDay = day;
  addItem(engine.inv, doorKeyClass(KEY_DROP.key), 1);
  engine.pushActivity(DOOR_TEXT.foundKey);
  engine.floatText(engine.player.x, engine.player.y - 90, DOOR_TEXT.foundKey, 0xffe08a);
  engine.setData('doorKeyDrop', day);
  engine.refreshPack();
  engine.save();
}

/* ------------------------------------------------------------------ */
/* QA                                                                  */
/* ------------------------------------------------------------------ */

function demoStreet(engine) {
  const raw = engine.param('doordemo');
  if (!raw) return null;
  return raw === '1' ? 'GDOHDJ84BST2UI2' : raw;
}

function demoDoor(engine) {
  const doors = visibleDoors(engine.street);
  const at = Math.max(0, Math.min(doors.length - 1, Number(engine.param('doorindex')) || 0));
  return doors[at] || null;
}

function demoStep(engine, now) {
  const tsid = demoStreet(engine);
  if (!tsid || now < demo.at || demo.stage === 'done' || demo.stage === 'away') return;
  if (demo.stage === 'idle') {
    const key = Number(engine.param('doorkey'));
    if (DOOR_KEYS[key] && countItem(engine.inv, doorKeyClass(key)) < 1) {
      addItem(engine.inv, doorKeyClass(key), 1);
      engine.refreshPack();
    }
    if (!engine.streetExists(tsid)) {
      demo = { stage: 'done', at: 0 };
      engine.setData('doorDemo', 'unknown-street');
      return;
    }
    demo = { stage: 'away', at: 0 };
    engine.setData('doorDemo', 'travelling');
    engine.enter(tsid);
    return;
  }
  if (demo.stage === 'place') {
    const door = demoDoor(engine);
    if (!door) {
      demo = { stage: 'done', at: 0 };
      engine.setData('doorDemo', 'no-door');
      return;
    }
    engine.player.x = door.x;
    engine.player.y = door.y;
    engine.player.vx = 0;
    engine.player.vy = 0;
    engine.snapCamera();
    engine.setData('doorDemo', 'placed');
    demo = engine.param('doorautoplay') === '1' ? { stage: 'enter', at: now + 1500 } : { stage: 'done', at: 0 };
    return;
  }
  if (demo.stage === 'enter') {
    if (engine.busy()) return;
    const door = demoDoor(engine);
    const view = views.find((v) => v.door === door);
    demo = { stage: 'check', at: now + 4000, from: engine.streetTsid };
    engine.setData('doorDemo', 'entering');
    if (view?.target) enterDoor(engine, view.target);
    return;
  }
  if (demo.stage === 'check') {
    // G971: 'entered' only once the door took you somewhere (a locked or missing door refuses).
    if (engine.busy() && now < demo.at + 6000) return;
    const log = autoplayLog(['enter']);
    log.step('enter', engine.streetTsid !== demo.from);
    demo = { stage: 'done', at: 0 };
    engine.setData('doorDemo', log.finish('entered'));
  }
}

/* ------------------------------------------------------------------ */
/* Feature                                                             */
/* ------------------------------------------------------------------ */

export const doorsFeature = {
  id: DOORS_FEATURE_ID,

  init(engine) {
    for (const [id, key] of Object.entries(DOOR_KEYS)) {
      ensureItem(doorKeyClass(id), {
        label: key.label,
        desc: key.desc,
        baseCost: DOOR_KEY_BASE_COST,
        stackMax: DOOR_KEY_STACK,
        tags: ['key', 'no_rube'],
      });
    }
    if (demoStreet(engine)) engine.setData('doorDemo', 'idle');
  },

  save() {
    return state;
  },

  restore(slice) {
    state = normalizeDoorState(slice || {});
  },

  async onStreetEnter(street, engine) {
    pending = null;
    if (demo.stage === 'away' && street.tsid === engine.streetTsid && demoStreet(engine)) {
      const wanted = demoStreet(engine);
      if (engine.streetExists(wanted) && (street.tsid === wanted || street.tsid.slice(1) === wanted.slice(1))) {
        demo = { stage: 'place', at: Date.now() + 400 };
      }
    }
    await rebuildViews(street, engine);
  },

  /** Rebuild door views/targets when street.doors changes after onStreetEnter (e.g. cold-loaded puzzle data, #1325). */
  refreshDoors(street, engine) {
    if (!street || !engine || engine.street !== street) return null;
    const doors = visibleDoors(street);
    const sig = doorsSignature(doors);
    if (views.length === doors.length && viewsSig === sig) return false;
    rebuildViews(street, engine);
    return true;
  },

  onStreetClear(engine) {
    generation += 1;
    clearViews(engine);
  },

  onTick(_dtMs, now, engine) {
    if (!engine.started) return;
    if (pending && now >= pending.at) {
      finishEnter(engine);
      return;
    }
    demoStep(engine, now);
    if (engine.street?.tsid === KEY_DROP.street) checkKeyDrop(engine, now);
  },

  verbsFor(target, engine) {
    const door = target?.door;
    if (!door) return [];
    // The Key Ring (js/key-ring.js, a Lab opt-in): a locked door says how many of its key hang there, and opens it.
    const ringed = Boolean(door.key_id) && engine.query?.('keyRingOn', engine) === true;
    const held = ringed && hasKeyIn(engine)(doorKeyClass(door.key_id));
    target.subtitle = (ringed && ringDoorLine(door, engine.inv, engine.query('packRing', engine))) || doorSubtitle(door, { hasKey: hasKeyIn(engine) }) || 'A door';
    return [{
      id: 'enter',
      label: held ? KEY_RING_TEXT.unlock : doorVerbLabel(door),
      enabled: !pending,
      durationMs: 0,
      tooltip: doorTooltip(door),
    }, ...(ringed ? [{ id: 'key_ring', label: KEY_RING_TEXT.openRing, enabled: true, durationMs: 0, tooltip: KEY_RING_TEXT.tabs.door }] : [])];
  },

  runVerb(target, verbId, engine) {
    if (verbId === 'key_ring') return engine.query?.('keyRingOpen', 'door', engine) === true;
    if (verbId !== 'enter') return false;
    enterDoor(engine, target);
    return true;
  },

  /** Through one of this street's doors for another feature (the colour levels' Exit, #959). */
  doorEnter(target, engine) {
    if (!target?.door || target.featureId !== DOORS_FEATURE_ID) return null;
    return enterDoor(engine, target);
  },
};

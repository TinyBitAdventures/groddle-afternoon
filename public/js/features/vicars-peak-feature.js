/**
 * Vicar's Peak (register row G93; street data in js/vicars-peak.js, built by
 * tools/build-vicars-peak.mjs).
 *
 * - Ecology (6 Piggies, 4 Chickens, between the card and the live page): the beta loading card's "Home to: 11 Piggies, 7 Chickens, and
 *   1 Metal Rock for mining" (video WZqTdcjhPII t0520). The archive has no
 *   location file for the street, so the row comes from here, with the
 *   rendering caps lifted to the card's own counts.
 * - Street spawners (#1319, I488): restores both confirmed Glitch spawners on
 *   Vicar's Peak — a stack of 3 Bananas on Tier 2 (x -53, y -575) and an
 *   Ix-style Braised Meat on Tier 5 far left (x -648, y -1280), respawning
 *   after VICARS_PEAK_SPAWN_COOLDOWN_MS (10 minutes).
 * - QA data while on the street: vicarsPeakTier (the ledge tier the feet
 *   stand on, t0 ground .. t6 the door ledge, '' while climbing or in the
 *   air), vicarsPeakTop (the highest tier reached this visit), and
 *   vicarsPeakSpawns (id:here|gone per spawner spot).
 *
 * QA: ?autostart=1&questoffer=off&streetdemo=GCR1516SFHM122V&streetx=1300&streety=1535
 *   (the ground by the bottom door), or doordemo=GCR12NU45AM12BB&doorkey=1&doorautoplay=1
 *   (through Thornfad Layers' locked door).
 */

import { addItem, ITEM_CATALOG } from '../inventory.js?v=f2b875a0';
import { itemName } from '../item-names.js?v=02574403';
import { packPickupRefused, packPickupVerb } from '../pickup-room.js?v=d72989e8';
import { standOnFeet } from '../sprite-feet.js?v=c11b1587';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=11bd5173';
import { FALLBACK_MAX, worldArtFor } from '../world-art.js?v=a1b0f089';
import {
  TIERS,
  VICARS_PEAK_BOUNDS,
  VICARS_PEAK_SPAWNS,
  isVicarsPeakTsid,
  normalizeVicarsPeakSpawns,
  takeVicarsPeakSpawn,
  vicarsPeakEcology,
  vicarsPeakSpawnPoint,
  vicarsPeakSpawnPresent,
} from '../vicars-peak.js?v=81830d8f';
import { flyOrFloat } from '../gather-flight.js?v=60cb22c8';

export const VICARS_PEAK_FEATURE_ID = 'vicars-peak';
export const VICARS_PEAK_SPAWN_CLASS = 'vicars_peak_spawn';
const DATA_MS = 250;
const RESPAWN_CHECK_MS = 1000;
const PICKUP_TIP = 'Put it in your pack';

const LABELS = Object.freeze({
  banana: 'Banana',
  ixstyle_braised_meat: 'Ix-style Braised Meat',
});

let active = false;
let top = -1;
let lastData = 0;
let lastRespawnCheck = 0;
let spawnState = normalizeVicarsPeakSpawns();
/** spot id -> registered target on the street. */
const shown = new Map();

const labelOf = (cls, count = 1) => {
  if (count > 1) return itemName(cls, count);
  return ITEM_CATALOG[cls]?.label || LABELS[cls] || itemName(cls, 1);
};

function dress(sprite, cls, count) {
  const icon = ITEM_CATALOG[cls]?.icon || `assets/sprites/icons/${cls}.webp`;
  const art = worldArtFor(cls, count, icon);
  const tex = textureFromUrl(art?.url || icon);
  sprite.texture = tex;
  const size = () => {
    if (sprite.destroyed || sprite.texture !== tex) return;
    standOnFeet(sprite);
    if (art) sprite.scale.set(1);
    else {
      const w = Math.max(1, tex.orig?.width || tex.width || FALLBACK_MAX);
      const h = Math.max(1, tex.orig?.height || tex.height || FALLBACK_MAX);
      sprite.scale.set(Math.min(1, FALLBACK_MAX / Math.max(w, h)));
    }
  };
  size();
  if (!isLoaded(tex)) onLoaded(tex, size);
}

function spawnSpot(engine, spot) {
  if (shown.has(spot.id) || !engine?.PIXI || !engine?.entityLayer) return;
  const point = vicarsPeakSpawnPoint(spot);
  if (!point) return;
  const sprite = new engine.PIXI.Sprite();
  dress(sprite, spot.classTsid, spot.count);
  sprite.x = point.x;
  sprite.y = point.y;
  sprite.zIndex = 21;
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  engine.entityLayer.addChild(sprite);
  const name = labelOf(spot.classTsid, spot.count);
  const target = engine.register({
    classId: VICARS_PEAK_SPAWN_CLASS,
    featureId: VICARS_PEAK_FEATURE_ID,
    label: spot.count > 1 ? `${spot.count} ${name}` : name,
    subtitle: PICKUP_TIP,
    sprite,
    vicarsPeakSpawn: spot.id,
    spawnClass: spot.classTsid,
    spawnCount: spot.count,
    spawnPoint: point,
  });
  shown.set(spot.id, target);
}

function removeSpot(engine, id) {
  const target = shown.get(id);
  shown.delete(id);
  if (target) engine.unregister?.(target);
}

function syncSpawns(engine, now = Date.now()) {
  if (!active) return;
  for (const spot of VICARS_PEAK_SPAWNS) {
    if (vicarsPeakSpawnPresent(spawnState, spot.id, now)) {
      spawnSpot(engine, spot);
    }
  }
}

function pickUp(engine, target) {
  const id = target.vicarsPeakSpawn;
  const cls = target.spawnClass;
  const count = Math.max(1, Number(target.spawnCount) || 1);
  if (packPickupRefused(engine, { cls, count })) return;
  const now = Date.now();
  const out = takeVicarsPeakSpawn(spawnState, id, now);
  if (!out.ok) {
    removeSpot(engine, id);
    publish(engine, true);
    return;
  }
  spawnState = out.state;
  addItem(engine.inv, out.classTsid, out.count);
  const label = labelOf(out.classTsid, out.count);
  const { x, y } = target.spawnPoint;
  engine.playSound?.('ITEM_PICKUP', { volume: 0.65, jitter: 0.04 });
  engine.pushActivity?.(out.count > 1 ? `You picked up ${out.count} ${label}.` : `You picked up an ${label}.`);
  removeSpot(engine, id);
  engine.refreshPack?.();
  flyOrFloat(engine, [[out.classTsid, out.count]], { x, y }, () => engine.floatText?.(x, y - 55, `+${out.count} ${label}`, 0x7dcea0));
  engine.save?.();
  publish(engine, true);
}

function tierAt(engine) {
  const p = engine.player;
  if (!p) return -1;
  const wy = p.y + VICARS_PEAK_BOUNDS.t;
  const wx = p.x + VICARS_PEAK_BOUNDS.l;
  return TIERS.findIndex((t) => Math.abs(wy - t.y) <= 14 && t.segs.some(([a, b]) => wx >= a - 4 && wx <= b + 4));
}

function publish(engine, force = false) {
  const now = Date.now();
  if (!force && now - lastData < DATA_MS) return;
  lastData = now;
  if (!active) {
    engine.setData('vicarsPeakTier', '');
    engine.setData('vicarsPeakTop', '');
    engine.setData('vicarsPeakSpawns', '');
    return;
  }
  const i = tierAt(engine);
  if (i > top) top = i;
  engine.setData('vicarsPeakTier', i >= 0 ? TIERS[i].id : '');
  engine.setData('vicarsPeakTop', top >= 0 ? TIERS[top].id : '');
  engine.setData('vicarsPeakSpawns', VICARS_PEAK_SPAWNS.map((s) => `${s.id}:${shown.has(s.id) ? 'here' : 'gone'}`).join(','));
}

export const vicarsPeakFeature = {
  id: VICARS_PEAK_FEATURE_ID,

  save() {
    return spawnState;
  },

  restore(slice) {
    spawnState = normalizeVicarsPeakSpawns(slice || {});
  },

  ecologyOverride(street) {
    return isVicarsPeakTsid(street?.tsid) ? vicarsPeakEcology() : null;
  },

  onStreetEnter(street, engine) {
    active = isVicarsPeakTsid(street?.tsid) && !engine.transientInstance?.() && !engine.homeContext?.().inHome;
    top = -1;
    shown.clear();
    lastRespawnCheck = Date.now();
    if (active) syncSpawns(engine, lastRespawnCheck);
    publish(engine, true);
  },

  onStreetClear(engine) {
    active = false;
    shown.clear();
    publish(engine, true);
  },

  onTick(_dtMs, now, engine) {
    if (!active) return;
    if (now - lastRespawnCheck >= RESPAWN_CHECK_MS) {
      lastRespawnCheck = now;
      const before = shown.size;
      syncSpawns(engine, now);
      if (shown.size !== before) publish(engine, true);
    }
    publish(engine);
  },

  verbsFor(target, engine) {
    if (target?.classId !== VICARS_PEAK_SPAWN_CLASS) return null;
    return [
      packPickupVerb(engine, { cls: target.spawnClass, count: target.spawnCount }, {
        id: 'pickup',
        label: 'pick up',
        tooltip: PICKUP_TIP,
        enabled: true,
      }),
    ];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== VICARS_PEAK_SPAWN_CLASS) return false;
    if (verbId === 'pickup') pickUp(engine, target);
    return true;
  },
};

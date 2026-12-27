/**
 * Pure subject analysis for the seven Camera / Snap quests (#1351, idea I498).
 * Zero DOM or Pixi dependencies: inspects the camera frame, player avatar,
 * street interactables, extra feature entities, home context, death state,
 * and pack inventory at shutter capture to emit quest/achievement events.
 *
 * Events emitted:
 *   snap:self                      - Say Cheese (avatar in frame, or whole-home snap in own home)
 *   snap:home_interior             - Where the Heart Is (own house/tower/apartment/treehouse/model home interior, not visiting)
 *   snap_hub:aranna|cauda|uralia   - Snappy Explorer (public street in hub 101 / 120 / 51)
 *   snap:animal_qrazy              - Animal Q-razy (exact 2 chickens, 3 piggies, 2 butterflies in frame)
 *   snap:omg_bacon                 - OMG, Bacon! (1+ piggy, 1+ piglet, 1+ hogtied piggy in one frame;
 *                                    carries in pack count while avatar is in frame per R64, and so
 *                                    does one shown in a Storage Display Box in frame)
 *   snap_subject:npc_fox|npc_sloth|npc_yoga_frog - Weird n' Wild (visible entity in frame)
 *   snap:dead_naraka               - Dead Head (dead in Naraka hub 40 with avatar in frame)
 */

import { ROOM_KINDS } from './home-kinds.js?v=e545624e';

/** Own-home places that count as a home interior for Where the Heart Is: the house, its Tower and every kind with rooms. */
export const HOME_INTERIOR_PLACES = Object.freeze(['house', 'tower', ...ROOM_KINDS]);

/** Snappy Explorer hub IDs -> event slug. */
export const SNAP_EXPLORER_HUBS = Object.freeze({
  101: 'aranna',
  120: 'cauda',
  51: 'uralia',
});

const SNAP_EXPLORER_NAMES = Object.freeze({
  aranna: 'aranna',
  cauda: 'cauda',
  uralia: 'uralia',
});

/** Naraka hub ID (Dead Head). */
export const NARAKA_HUB_ID = '40';

/** Hog-tied piggy item classes (R64: cannot be dropped, so carrying in pack counts when avatar is in frame). */
const HOGTIED_CLASSES = new Set(['hogtied_piggy', 'hogtied_piggy_explorer']);

/** Default avatar box dimensions (world px, anchored bottom-centre at feet). */
const PLAYER_DEFAULT_W = 60;
const PLAYER_DEFAULT_H = 110;
const ENTITY_DEFAULT_SIZE = 64;

/**
 * Checks whether an entity's world box overlaps the camera frame `{ x, y, w, h }`.
 * Accepts `{ x, y, w, h }` or `{ left, top, right, bottom }` for `rect`.
 */
export function inSnapFrame(rect, cam) {
  if (!rect || !cam) return false;
  const cx = Number(cam.x);
  const cy = Number(cam.y);
  const cw = Number(cam.w);
  const ch = Number(cam.h);
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !(cw > 0) || !(ch > 0)) return false;

  const left = Number.isFinite(rect.left) ? Number(rect.left) : Number(rect.x);
  const top = Number.isFinite(rect.top) ? Number(rect.top) : Number(rect.y);
  if (!Number.isFinite(left) || !Number.isFinite(top)) return false;

  const w = Number.isFinite(rect.w)
    ? Math.max(0, Number(rect.w))
    : (Number.isFinite(rect.right) ? Math.max(0, Number(rect.right) - left) : 0);
  const h = Number.isFinite(rect.h)
    ? Math.max(0, Number(rect.h))
    : (Number.isFinite(rect.bottom) ? Math.max(0, Number(rect.bottom) - top) : 0);

  const right = left + w;
  const bottom = top + h;
  if (w === 0 && h === 0) {
    return left >= cx && left <= cx + cw && top >= cy && top <= cy + ch;
  }
  return right > cx && left < cx + cw && bottom > cy && top < cy + ch;
}

/** World bounding box for the player avatar (bottom-centre anchored at feet). */
function playerBox(player) {
  if (!player || player.destroyed === true || player.visible === false || player.alpha === 0) return null;
  const x = Number(player.x);
  const y = Number(player.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const w = Math.abs(Number(player._worldHitW) || Number(player.width) || PLAYER_DEFAULT_W);
  const h = Math.abs(Number(player._worldHitH) || Number(player.height) || PLAYER_DEFAULT_H);
  return { x: x - w / 2, y: y - h, w, h };
}

/** Whether an entity and its sprite are alive and visible in the world. */
function isEntityVisible(entity) {
  if (!entity || entity.destroyed === true || entity.visible === false) return false;
  const spr = entity.sprite;
  if (spr) {
    if (spr.destroyed === true || spr.visible === false || spr.alpha === 0) return false;
    if (spr.parent && (spr.parent.destroyed === true || spr.parent.visible === false || spr.parent.alpha === 0)) return false;
  }
  return true;
}

/** World bounding box for a world interactable or extra feature entity. */
function entityBox(entity) {
  const spr = entity.sprite;
  const x = Number.isFinite(spr?.x) ? Number(spr.x) : Number(entity.x);
  const y = Number.isFinite(spr?.y) ? Number(spr.y) : Number(entity.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  const w = Math.abs(Number(spr?._worldHitW) || Number(spr?.width) || Number(entity.w) || ENTITY_DEFAULT_SIZE);
  const h = Math.abs(Number(spr?._worldHitH) || Number(spr?.height) || Number(entity.h) || ENTITY_DEFAULT_SIZE);
  const axRaw = spr?.anchor && Number.isFinite(spr.anchor.x) ? Number(spr.anchor.x) : 0.5;
  const ay = spr?.anchor && Number.isFinite(spr.anchor.y) ? Number(spr.anchor.y) : 1;
  const scaleX = Number(spr?.scale?.x);
  const ax = Number.isFinite(scaleX) && scaleX < 0 ? 1 - axRaw : axRaw;
  return { x: x - w * ax, y: y - h * ay, w, h };
}

/** The target home-storage-feature registers for a piece of storage (its CLASS_STORAGE). */
const STORAGE_TARGET = 'home_storage';

/**
 * Call 9 (Austin 2026-12-18, "Also count one shown in a Storage Display Box"): how many Hog-Tied
 * Piggies a Storage Display Box target shows (its state.display { classTsid, count }), else 0. Glitch
 * let one sit in a box: hogtied_piggy.js carries no no_bag tag, and released() 220-226 frees it from
 * a bag_furniture_sdb. Only a storage target's display counts, never another target's state.
 */
function displayedHogtied(entity) {
  if (String(entity?.classId || '') !== STORAGE_TARGET) return 0;
  const shown = entity.state?.display;
  if (!shown || !HOGTIED_CLASSES.has(String(shown.classTsid || ''))) return 0;
  return Math.max(0, Math.floor(Number(shown.count) || 0));
}

/** Classify a street entity into its subject key, or '' if irrelevant. */
function subjectClassOf(entity) {
  const cls = String(entity?.classId || '').trim();
  if (!cls) return '';
  if (cls === 'dropped_item') {
    const drop = String(entity?.state?.classTsid || entity?.state?.classId || '').trim();
    if (drop === 'piglet') return 'piglet';
    if (HOGTIED_CLASSES.has(drop)) return 'hogtied_piggy';
    return '';
  }
  if (HOGTIED_CLASSES.has(cls)) return 'hogtied_piggy';
  return cls;
}

/** Resolve Aranna / Cauda / Uralia slug for a street, or null. */
function explorerHubOf(street) {
  if (!street) return null;
  const id = String(street.hubId ?? '').trim();
  if (id && SNAP_EXPLORER_HUBS[id]) return SNAP_EXPLORER_HUBS[id];
  const name = String(street.hubName ?? '').trim().toLowerCase();
  return name && SNAP_EXPLORER_NAMES[name] ? SNAP_EXPLORER_NAMES[name] : null;
}

/** Whether `street` is in Naraka (hub 40). */
function isNarakaStreet(street) {
  if (!street) return false;
  if (String(street.hubId ?? '').trim() === NARAKA_HUB_ID) return true;
  return String(street.hubName ?? '').trim().toLowerCase() === 'naraka';
}

/** Count carried hog-tied piggies in an inventory map. */
function carriedHogtiedCount(inv) {
  if (!inv || typeof inv !== 'object') return 0;
  let total = 0;
  for (const cls of HOGTIED_CLASSES) {
    const n = Math.floor(Number(inv[cls]) || 0);
    if (n > 0) total += n;
  }
  return total;
}

/**
 * Analyze what is inside a captured Snap and return the matching quest events.
 *
 * @param {object} [input]
 * @param {{ x: number, y: number, w: number, h: number } | null} [input.cam]
 * @param {object | null} [input.player]
 * @param {object[]} [input.interactables]
 * @param {object[]} [input.extraEntities]
 * @param {{ hubId?: string|number, hubName?: string } | null} [input.street]
 * @param {{ inHome?: boolean, owned?: boolean, place?: string } | null} [input.home]
 * @param {boolean} [input.visiting]
 * @param {boolean} [input.transient]
 * @param {boolean} [input.dead]
 * @param {Record<string, number> | null} [input.inv]
 * @param {boolean} [input.whole]
 * @returns {{ self: boolean, homeInterior: boolean, hub: string | null, deadInNaraka: boolean, counts: Record<string, number>, events: string[] }}
 */
export function analyzeSnapSubjects({
  cam = null,
  player = null,
  interactables = [],
  extraEntities = [],
  street = null,
  home = null,
  visiting = false,
  transient = false,
  dead = false,
  inv = null,
  whole = false,
} = {}) {
  const counts = {
    npc_chicken: 0,
    npc_piggy: 0,
    npc_butterfly: 0,
    piglet: 0,
    hogtied_piggy: 0,
    npc_fox: 0,
    npc_sloth: 0,
    npc_yoga_frog: 0,
  };
  const events = [];

  const ownHome = Boolean(home?.inHome && home?.owned && !visiting);
  const playerInFrame = inSnapFrame(playerBox(player), cam);
  const self = playerInFrame || Boolean(whole && ownHome);
  if (self) events.push('snap:self');

  const homeInterior = Boolean(ownHome && HOME_INTERIOR_PLACES.includes(home?.place));
  if (homeInterior) events.push('snap:home_interior');

  const hub = !home?.inHome && !transient ? explorerHubOf(street) : null;
  if (hub === 'aranna') events.push('snap_hub:aranna');
  else if (hub === 'cauda') events.push('snap_hub:cauda');
  else if (hub === 'uralia') events.push('snap_hub:uralia');

  if (cam) {
    const seenSprites = new Set();
    const list = [...(Array.isArray(interactables) ? interactables : []), ...(Array.isArray(extraEntities) ? extraEntities : [])];
    for (const entity of list) {
      if (!isEntityVisible(entity)) continue;
      if (entity.sprite) {
        if (seenSprites.has(entity.sprite)) continue;
        seenSprites.add(entity.sprite);
      }
      const boxed = displayedHogtied(entity);
      const key = boxed > 0 ? 'hogtied_piggy' : subjectClassOf(entity);
      if (!key || !Object.hasOwn(counts, key)) continue;
      if (!inSnapFrame(entityBox(entity), cam)) continue;
      counts[key] += boxed > 0 ? boxed : 1;
    }
  }

  // R64: hog-tied piggies cannot be dropped onto the street, so carrying one while in frame counts.
  // The carry rule is ours: omg_bacon.js's requirements were empty and Glitch's server never looked
  // at the photo. The quest step and the greyed Drop's tip say so (build-quests.mjs omg_bacon,
  // animal-husbandry.js HERDKEEPING.useRelease). A Storage Display Box in frame showing one counts
  // too, with or without the avatar (displayedHogtied above, call 9).
  if (playerInFrame) {
    const carried = carriedHogtiedCount(inv);
    if (carried > 0) counts.hogtied_piggy += carried;
  }

  if (counts.npc_chicken === 2 && counts.npc_piggy === 3 && counts.npc_butterfly === 2) {
    events.push('snap:animal_qrazy');
  }

  if (counts.npc_piggy >= 1 && counts.piglet >= 1 && counts.hogtied_piggy >= 1) {
    events.push('snap:omg_bacon');
  }

  if (counts.npc_fox >= 1) events.push('snap_subject:npc_fox');
  if (counts.npc_sloth >= 1) events.push('snap_subject:npc_sloth');
  if (counts.npc_yoga_frog >= 1) events.push('snap_subject:npc_yoga_frog');

  const deadInNaraka = Boolean(dead === true && isNarakaStreet(street) && playerInFrame);
  if (deadInNaraka) events.push('snap:dead_naraka');

  return {
    self,
    homeInterior,
    hub,
    deadInNaraka,
    counts,
    events,
  };
}

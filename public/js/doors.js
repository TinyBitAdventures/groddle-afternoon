/**
 * Street doors: pure rules (no DOM/Pixi). Data comes from
 * build-street-navigation.mjs (`street.doors`, screen space, bottom-centre).
 *
 * Sources (glitch-GameServerJS, CC0):
 * - main.js doStartDoorMove 1133-1185: a door with `destinations` picks one at random (choose_one,
 *   up to 10 tries to miss pc.last_random_destination) before its `connect` is ever read, and
 *   arrives at the target's Teleport Marker (geo_get_teleport_point); any other door arrives at
 *   its own connect x/y (not the matching return door); no connect -> "This door is not working!".
 *   locations/location.js 2414-2422 labels a `destinations` door "An Unknown Destination".
 *   The five tower basements' locked doors (keys 1-5) lead to the seven Underground Puzzles
 *   streets, and Purplysa's, Fernucopia's and Amberlyza's exits back to the five basements
 *   (report #959).
 * - locations/inc_locked_doors.js: a door is locked when requires_level or
 *   key_id is set; level first, then the key; entering consumes one key
 *   (apiConsume(1)) every time, and the door stays locked.
 * - players/inc_items.js has_key: key_id N opens door_key_N.
 * - items/door_key_1..12.js labels; keys 1-6 drop from Dust Traps
 *   (catalog_drop_tables.js), key 1 also from Corridor One's key_drop box
 *   once per game day (locations/location.js). Keys 7-10 and 12 did have a source GSJS does not
 *   show: like keys 1-6 they lay on streets, each street's `spawner` item (items/spawner.js 22-32,
 *   its settings lost) bringing one back (Level 3 West for 7, Sinig Safes and three more for 8,
 *   four streets for 9, Kanji Sink and Pannaa Marrim for 10, Bangala Bristles for 12: the fan
 *   wiki's key table). They lie there again (js/door-key-spawns.js, #157). Dust Traps also drop
 *   7-10 and 12 by our own design (js/resource-nodes.js dust_trap_rare_keys, G531). Key 11 lies
 *   in Mazza'la Gala (js/party-spaces.js), whose own door it opens.
 * - client DoorView / LocationRenderer: hidden connects are not drawn; the
 *   hover tip is the destination label plus "Owned by <owner_label>".
 */

export const DOOR_TEXT = Object.freeze({
  broken: 'This door is not working!',
  needKey: 'You need the correct key to unlock this door.',
  needLevel: (level) => `You must be level ${level} or higher to pass through this door.`,
  foundKey: 'You found a door key!',
  /** locations/location.js 2420: the label a `destinations` door shows. */
  unknown: 'An Unknown Destination',
});

/** items/door_key_N.js name_single and description. */
export const DOOR_KEYS = Object.freeze({
  1: { label: 'Yellow-Purple Triangle Key', desc: "As purple as it is yellow, this tri-pointed key has never met a door it didn't like." },
  2: { label: 'Green-White Circle Key', desc: 'Green and white and shaped like your melon, this little key will take you to the other side. Well, the other side of a door, anyway.' },
  3: { label: 'Orange-Blue Square Key', desc: "Does this orange and blue square key smell funny to you? This probably won't affect its door-opening abilities. Though you might want to wash your hands later." },
  4: { label: 'Teal-Red Hexagon Key', desc: 'Hexagonally shaped keys have more fun. Especially the teal and red ones, which seem to glide into keyholes with more eagerness than one would expect from an average key.' },
  5: { label: 'Red-Green Triangle Key', desc: "There's nothing a red-green triangle key loves more than a good door-opening. Nothing." },
  6: { label: 'Purple-Orange Circle Key', desc: 'Purple, orange and circular, this key has everything you could want in a key. Especially since it actually opens doors.' },
  7: { label: 'Yellow-Teal Square Key', desc: 'Yellow, teal and square are good qualities in a key with door-opening aspirations.' },
  8: { label: 'Blue-White Hexagon Key', desc: "It's been said that hexagonal keys have more fun. Usually this is the case, except when said key is blue and white. These are serious keys for serious door openings." },
  9: { label: 'Teal-White Triangle Key', desc: "Some say teal and white keys are nothing but trouble. They've never tried one of the triangular variety." },
  10: { label: 'Blue-Yellow Circle Key', desc: "POW! Right in the keyhole! That's what this blue and yellow circular key would say if it could speak. Which it can't." },
  11: { label: 'Purple-Red Square Key', desc: "Purple, red and square, this key is a door's best friend. A friend with benefits. Door-opening benefits." },
  12: { label: 'Green-Orange Hexagon Key', desc: "This key's greenness and orangeosity is matched only by its hexagonaliciousness." },
});
export const DOOR_KEY_BASE_COST = 50;
export const DOOR_KEY_STACK = 10;

/** Corridor One (hub 77) and its key_drop box: one Yellow-Purple key a day. */
export const KEY_DROP = Object.freeze({ street: 'GIF1QBNPP7123J0', box: 'key_drop', key: 1 });

export function doorKeyClass(keyId) {
  return `door_key_${Number(keyId)}`;
}

/**
 * The door keys a pack holds (has_key, players/inc_items.js: key_id N opens door_key_N), as key
 * ids. The street graph's routes take a locked door only with its key in here (js/street-graph.js
 * roadsFor, Austin 2026-11-25).
 * @param {Record<string, number>|null} inv
 * @returns {number[]}
 */
export function doorKeysHeld(inv) {
  if (!inv || typeof inv !== 'object') return [];
  return Object.keys(DOOR_KEYS).map(Number).filter((id) => (Number(inv[doorKeyClass(id)]) || 0) > 0);
}

/** Doors the client draws: hidden connects are invisible and inert. */
export function visibleDoors(street) {
  return (street?.doors || []).filter((door) => door && !door.hidden);
}

/**
 * Where a `destinations` door lands: the target's Teleport Marker (inc_geo.js geo_get_teleport_point,
 * used by main.js doStartDoorMove 1158). Every one of these streets lists one (L*.xml objref "Teleport
 * Marker"), but objrefs carry no x/y, so each spot is ours, screen space like a door's arrive:
 * - the five tower basements: where the lobby's stairs door sets you down (that door's connect,
 *   e.g. Gregarious Towers door 1 -> 1695, 512), beside the basement's stairs back up;
 * - the seven Underground Puzzles streets: the level's start (assets/content/puzzle-triggers.json
 *   `start`, where the Map card sets you down), at the left end, the far side from each exit door.
 */
export const TELEPORT_MARKERS = Object.freeze({
  GA9EBPF8M2031HB: Object.freeze({ x: 1691, y: 496 }), // Hauki Seeks Manor Basement
  GDONEDVHC4030KF: Object.freeze({ x: 1695, y: 512 }), // Gregarious Towers Basement
  GHV6HOCAH203RMF: Object.freeze({ x: 1699, y: 501 }), // Hakusan Heaps Towers Basement
  GHVEI9NVJ203LRO: Object.freeze({ x: 1679, y: 496 }), // Egret Taun Towers Basement
  GIF84CCRN203N7P: Object.freeze({ x: 1711, y: 510 }), // Sabudana Drama Towers Basement
  GHVCKEPHO403BN5: Object.freeze({ x: 100, y: 829 }), // Orangian
  GHVOD0F3T403694: Object.freeze({ x: 140, y: 388 }), // Griinolyza
  GHVP6H0KT403N8A: Object.freeze({ x: 120, y: 712 }), // Piryan
  GHVP7QOKT403F5Q: Object.freeze({ x: 150, y: 421 }), // Purplysa
  GHVP8TCLT40336S: Object.freeze({ x: 60, y: 434 }), // Blooian
  GHVQMS17V813FN7: Object.freeze({ x: 150, y: 835 }), // Fernucopia
  GHVDKQ2O6S23LVJ: Object.freeze({ x: 120, y: 414 }), // Amberlyza
});

/** main.js doStartDoorMove 1150-1153: how many picks it takes to miss the last random destination. */
export const RANDOM_DOOR_TRIES = 10;

/**
 * Where a door leads, among imported streets. A `destinations` door picks one of its imported
 * streets at random, as Glitch did before it ever looked at the door's connect (report #959), and
 * avoids `last` (pc.last_random_destination) when another pick is left in its ten tries.
 * @param {object} door
 * @param {{ rng?: () => number, last?: string }} [opts]
 * @returns {{ street: string, label: string, arrive: {x:number,y:number}|null, random?: boolean }|null}
 */
export function doorDestination(door, { rng = Math.random, last = '' } = {}) {
  const list = door?.destinations;
  if (Array.isArray(list) && list.length) {
    const options = list.filter((d) => d?.street);
    if (!options.length) return null;
    const one = () => options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
    let pick = one();
    for (let tries = 1; pick.street === last && tries < RANDOM_DOOR_TRIES; tries += 1) pick = one();
    const marker = TELEPORT_MARKERS[pick.street];
    return { street: pick.street, label: DOOR_TEXT.unknown, arrive: marker ? { x: marker.x, y: marker.y } : null, random: true };
  }
  if (door?.connect?.street) {
    return { street: door.connect.street, label: door.connect.label || door.connect.street, arrive: door.connect.arrive || null };
  }
  return null;
}

/** Hover / verb tooltip: the destination label, plus the owner like the client tip. */
export function doorTooltip(door) {
  const label = door?.destinations?.length ? DOOR_TEXT.unknown : door?.connect?.label || 'A door';
  const owner = door?.owner_label;
  return owner && !label.includes(owner) ? `${label} · Owned by ${owner}` : label;
}

/**
 * #1134: verb label for a street door. A door leading out of a room (a Community Machine Room's
 * interior arch or an explicit exit/wayout door) reads "Exit", not "Enter" (which sat beside
 * "Go to the hall room" while leading outside to the hall street).
 */
export function doorVerbLabel(door) {
  if (!door) return 'Enter';
  if (door.sprite === 'door_asset_community_machine_room' || /_(exit|wayout)$/.test(String(door.id || ''))) return 'Exit';
  return 'Enter';
}

/** A short status line for the verb menu subtitle. */
export function doorSubtitle(door, { hasKey = () => false } = {}) {
  const bits = [];
  if (door?.house_number) bits.push(`No. ${door.house_number}`);
  if (door?.requires_level) bits.push(`Level ${door.requires_level}+`);
  if (door?.key_id) {
    const key = DOOR_KEYS[door.key_id];
    bits.push(`${hasKey(doorKeyClass(door.key_id)) ? 'Unlock with' : 'Locked: needs'} a ${key?.label || 'door key'}`);
  }
  return bits.join(' · ');
}

/**
 * The source door-move checks, in order: a destination, the level gate,
 * then the key.
 * @param {object} door
 * @param {{ level?: number, hasKey?: (classTsid: string) => boolean, destination?: object|null }} ctx
 * @returns {{ ok: true, consumeKey: string|null } | { ok: false, code: string, msg: string }}
 */
export function checkDoorEntry(door, { level = 1, hasKey = () => false, destination = null } = {}) {
  if (!door || door.hidden || !destination) return { ok: false, code: 'not_working', msg: DOOR_TEXT.broken };
  if (door.requires_level && door.requires_level > level) {
    return { ok: false, code: 'level', msg: DOOR_TEXT.needLevel(door.requires_level) };
  }
  if (door.key_id) {
    const keyClass = doorKeyClass(door.key_id);
    if (!hasKey(keyClass)) return { ok: false, code: 'key', msg: DOOR_TEXT.needKey };
    return { ok: true, consumeKey: keyClass };
  }
  return { ok: true, consumeKey: null };
}

/** Whether feet (x, y) are inside a bottom-centre rect { x, y, w, h } with slack. */
export function insideBottomRect(rect, x, y, pad = 0) {
  if (!rect) return false;
  const half = Math.max(1, Number(rect.w) || 50) / 2 + pad;
  return x >= rect.x - half && x <= rect.x + half && y >= rect.y - (Number(rect.h) || 0) - pad && y <= rect.y + pad;
}

/** The visible door the avatar stands in front of, nearest centre first. */
export function doorAt(doors, x, y, pad = 24) {
  let best = null;
  for (const door of doors || []) {
    if (door.hidden || !insideBottomRect(door, x, y, pad)) continue;
    const d = Math.abs(door.x - x);
    if (!best || d < best.d) best = { door, d };
  }
  return best?.door || null;
}

/**
 * Corridor One's key_drop collision (location.js): one door_key_1 per game
 * day, only when none is in the pack.
 * @param {{ keyDropDay?: string }} state
 * @param {{ street: string, boxes?: object[], x: number, y: number, day: string, hasKey: boolean }} ctx
 */
export function keyDropDue(state, { street, boxes = [], x, y, day, hasKey }) {
  if (street !== KEY_DROP.street || hasKey || state?.keyDropDay === day) return false;
  const box = boxes.find((b) => b.id === KEY_DROP.box);
  return Boolean(box && insideBottomRect(box, x, y));
}

export function normalizeDoorState(raw = {}) {
  return {
    keyDropDay: typeof raw?.keyDropDay === 'string' ? raw.keyDropDay : '',
    entered: Number.isFinite(raw?.entered) ? Math.max(0, Math.floor(raw.entered)) : 0,
    keysUsed: Number.isFinite(raw?.keysUsed) ? Math.max(0, Math.floor(raw.keysUsed)) : 0,
    // pc.last_random_destination (main.js doStartDoorMove 1157).
    lastRandom: typeof raw?.lastRandom === 'string' ? raw.lastRandom : '',
  };
}

/** A plain drawn stand-in for a door deco with no recovered art: tone from the name. */
export function drawnDoorStyle(sprite = '') {
  const name = String(sprite).toLowerCase();
  if (name.includes('cave') || name.includes('hole')) return { kind: 'arch', fill: 0x2a2018, frame: 0x5b4a38 };
  const tones = [
    ['yellow', 0xd9b440], ['green', 0x6f9a52], ['maroon', 0x7a2f34], ['tan', 0xc2a06e],
    ['gray', 0x8a8d90], ['red', 0xa8483c], ['blue', 0x4f74a0],
  ];
  const tone = tones.find(([k]) => name.includes(k));
  return { kind: 'door', fill: tone ? tone[1] : 0x8a5a32, frame: 0x4a3220 };
}

/**
 * The Garden Gnome's rules (G435, items/npc_garden_gnome.js). No DOM: the feature draws it.
 *
 * - Place: in your own home only (pols_is_pol and pols_is_owner, 102-144): the home street, the
 *   house and a Tower floor. The source's other case, 300 px from the door of your house on a public
 *   street (houses_get_entrances), is your apartment door in its hallway: js/door-gnome.js (I704).
 *   Ours: an estate's rooms too (I1397), each estate a place of its own, 'model:1'.
 * - Teach: three phrases at most (343-414), each up to 150 characters (520-576), chat-filtered when
 *   said (talk_onRun 611-619). Flip faces it the other way (221-265). Pick up puts it back (292-319).
 * - A bump: one player's first in 60 s turns it towards them and hops; a later one has a 25% chance
 *   of a blink (idle0_onMsg 452-484). After a hop it says a random phrase if it knows any, for
 *   1.5 s + 30 ms a character, looks 1.5 s, settles 1.2 s (431-444, 503-518, 595-619).
 * - Frames: npc_garden_gnome.swf's own labels at 24 fps (js/garden-gnome-art.js, tools/gnome-art):
 *   each state shows its label (gnomeCell); hopLoop and talk repeat, the others play once and
 *   hold. hop_onExit (427-429) broadcasts hopEnd as the hop gives way to talk or idle0, so the
 *   landing plays out once before the next label (gnomeVisual).
 * - Someone else's gnome (online, on a visit): it stood in the location for everyone, anyone who
 *   bumped it made it hop and say its owner's phrases (onPlayerCollision 744-748 is any player's;
 *   talk_onRun's bubble goes to the whole location), and Teach, Flip and Pick up were hidden from
 *   anyone but its owner (354-364, 232-243, 303-312: state null). The site sends an owner's gnomes
 *   with a visit (src/Neighbours.php gnomeRows); here a visitor sees each one where it stands and
 *   it hops and talks for the visitor who bumps it. Ours: each player's game runs its own copy,
 *   so only the one who bumped it sees that hop.
 */

import { housePlace, isHousePlace } from './home-floors.js?v=3fa7059f';
import { placeName, readPlaceName } from './home-rooms.js?v=6bb87bd6';

export const GNOME_CLASS = 'npc_garden_gnome';
export const GNOME_MAX_PHRASES = 3;
export const GNOME_PHRASE_MAX = 150;
export const GNOME_HIT_BOX = Object.freeze({ w: 400, h: 150 }); // onCreate 555 apiSetHitBox
export const GNOME_TIMES = Object.freeze({
  bumpMemoryMs: 60000, // idle0_onMsg: time() - colliders <= 60
  blinkChance: 0.25,
  blinkMs: 1000,
  hopStartMs: 100,
  hopLoopMs: 800,
  lookMs: 1500,
  settleMs: 1200,
  resetDirectionMs: 20000,
  boomMs: 5000,
  bubblePadMs: 250,
});

export const GNOME_TEXT = Object.freeze({
  placeTip: 'Place it here',
  placeOnly: 'The Gnome can only be placed in your house, yard or on your home street.',
  useInstead: 'Use Place to set the Gnome down.',
  teachTip: 'Teach me a new phrase',
  flipTip: 'Flip me to face the other direction',
  pickupTip: 'Put it in your pack',
  bagFull: 'Your bag is full!',
  full: "I can't learn any more phrases. Pick one for me to forget!",
  some: 'Teach me a new phrase or pick one for me to forget!',
  none: 'Want to teach me a new phrase?',
  teachOk: 'OK',
  teachWitty: 'I have a witty phrase.',
  nevermind: 'Nevermind!',
  forgot: 'Ok, forgot that one.',
  theirs: (name) => `That belongs to ${name}.`, // ours: a visitor's click on a gnome with no verbs for them
  inputTitle: 'Teach Me',
  inputLabel: 'A witty phrase:',
  boom: (phrase) => `BOOM! Now I know how to say: "${phrase}"`,
});

const clean = (v) => String(v ?? '').slice(0, GNOME_PHRASE_MAX);

/** Saved phrases, cleaned: strings with something in them, three at most. */
export function cleanPhrases(list) {
  return (Array.isArray(list) ? list : []).map(clean).filter((p) => p.trim()).slice(0, GNOME_MAX_PHRASES);
}

/** What a gnome keeps wherever it is, in the pack or set down. */
export function normalizeGnome(seed = {}) {
  return { facingLeft: seed?.facingLeft !== false, phrases: cleanPhrases(seed?.phrases) };
}

/** A gnome set down: where, plus what it keeps. */
export function normalizePlaced(seed = {}) {
  return {
    ...normalizeGnome(seed),
    id: String(seed?.id || '').slice(0, 40),
    place: String(seed?.place || '').slice(0, 40),
    x: Math.round(Number(seed?.x) || 0),
    y: Math.round(Number(seed?.y) || 0),
    // #1074: the piece of furniture it stands on (a stack's `on`), so it moves with the piece.
    ...(Number.isInteger(seed?.on) ? { on: seed.on } : {}),
  };
}

export function normalizeGnomeSlice(seed = {}) {
  const placed = (Array.isArray(seed?.placed) ? seed.placed : []).map(normalizePlaced).filter((g) => g.id && g.place);
  const packed = (Array.isArray(seed?.packed) ? seed.packed : []).map(normalizeGnome);
  return { placed, packed };
}

/** An estate's rooms as a gnome's place (I1397): 'model:1'. */
export const isEstatePlace = (place) => readPlaceName(place)?.kind === 'model';

/**
 * The place in your own home you stand in, or null: a home street, a house floor, a Tower floor; with `estates`
 * (the gnome's own, I1397: the Giant Icons share this rule and stay out) an estate's rooms.
 */
export function gnomePlaceFor(scene, { inHome = false, visiting = false, estates = false } = {}) {
  if (!inHome || visiting || !scene) return null;
  if (scene.room === 'street') return 'street';
  if (scene.room !== 'interior') return null;
  if (scene.tower != null) return `tower:${scene.tower}`;
  if (scene.model === true) return (estates && placeName('model', scene.modelRoom)) || null;
  if (Number(scene.houseFloor) > 0) return `house:${scene.houseFloor}`;
  // #1064: the house's ground floor only when the scene says so (homes-feature place 'house'): the apartment, the treehouse, any later home is not it.
  return scene.place === 'house' ? 'house' : null;
}

/**
 * G640: a home room's world x moved by `dx` (the home street grew to the left, or the back yard
 * did and pushed the house along): the gnomes set down there move with it, so each keeps its place
 * beside the house, as dropped stacks and the Craftybot do (homes-feature shiftShownRoom and its
 * homeRoomShifted query). In the source the house stands at x 0 and an expansion only moves the
 * street's left edge (locations/inc_homes.js homes_yard_rebuild 2309-2335: new_dims.l = 0 - the
 * yard's size), so nothing set down ever moved against the house. `room`: 'street', or 'interior'
 * for the house's ground floor (place 'house'); upper floors and Tower floors start at x 0 and
 * never move. The stored shape stays a world x (the site's Neighbours::gnomeRows reads it as it
 * is). Returns the gnomes moved.
 */
export function shiftGnomes(placed, room, dx) {
  const place = room === 'street' ? 'street' : room === 'interior' ? 'house' : null;
  const by = Number(dx);
  if (!place || !Number.isFinite(by) || !by || !Array.isArray(placed)) return [];
  const moved = [];
  for (const g of placed) {
    if (g?.place !== place) continue;
    g.x = Math.round((Number(g.x) || 0) + by);
    moved.push(g);
  }
  return moved;
}

/** The most of an owner's gnomes one visit shows (the site's Neighbours::GNOMES_MAX). */
export const GNOME_VISIT_MAX = 24;

/**
 * The place a visitor stands in, as a gnome's `place` names it, or null: the home street, any floor
 * of the house (R5, G1313: "house", "house:1", "house:2"), a Tower floor (js/neighbours-mp.js
 * readVisitScene's { room, floor }), an estate ('model:1', I1397).
 */
export function visitGnomePlace(scene) {
  if (!scene) return null;
  if (scene.room === 'street') return 'street';
  if (scene.room === 'interior') return housePlace(scene.floor);
  if (scene.room === 'tower' && Number.isInteger(scene.floor) && scene.floor >= 0 && scene.floor <= 9) return `tower:${scene.floor}`;
  if (scene.room === 'model') return placeName('model', scene.floor) || null;
  return null;
}

/** The site's list of an owner's gnomes (Neighbours::gnomeRows), checked: only places a visitor can reach. */
export function normalizeVisitGnomes(list) {
  return (Array.isArray(list) ? list : [])
    .slice(0, GNOME_VISIT_MAX * 4)
    .filter((g) => g && typeof g === 'object' && Number.isFinite(Number(g.x)) && Number.isFinite(Number(g.y)))
    .map(normalizePlaced)
    .filter((g) => /^[A-Za-z0-9_-]{1,40}$/.test(g.id) && (/^(street|tower:\d)$/.test(g.place) || isHousePlace(g.place) || isEstatePlace(g.place)))
    .slice(0, GNOME_VISIT_MAX);
}

/**
 * What stands here to draw: your own gnomes in your own home ({ key: the place, own: true }), or,
 * online on a visit, the owner's in the room you stand in ({ key: visit:<owner>:<place>, own:
 * false, name: whose }); null anywhere else. ownPlace: gnomePlaceFor's answer; placed: your own;
 * scene: readVisitScene's answer; visit: { owner, name, gnomes } of the home you visit.
 */
export function gnomesHere({ ownPlace = null, placed = [], multiplayer = false, scene = null, visit = null } = {}) {
  if (ownPlace) return { key: ownPlace, own: true, name: '', list: placed.filter((g) => g.place === ownPlace) };
  const there = multiplayer ? visitGnomePlace(scene) : null;
  if (!there || !visit || visit.owner !== scene.owner) return null;
  const list = (Array.isArray(visit.gnomes) ? visit.gnomes : []).filter((g) => g.place === there);
  return { key: `visit:${visit.owner}:${there}`, own: false, name: String(visit.name || 'someone'), list };
}

/** The Place verb's state: conditions 113-140. */
export function placeState(place) {
  return place ? { enabled: true, reason: '' } : { enabled: false, reason: GNOME_TEXT.placeOnly };
}

/** The Teach menu (teach handler 362-411): its line and choices. */
export function teachMenu(phrases = []) {
  const forget = phrases.map((p, i) => ({
    value: `forget-${i}`,
    label: `Forget "${p.length > 20 ? `${p.slice(0, 20)}...` : p}"`,
  }));
  const nevermind = { value: 'nevermind', label: GNOME_TEXT.nevermind };
  if (phrases.length >= GNOME_MAX_PHRASES) return { text: GNOME_TEXT.full, choices: [...forget, nevermind] };
  if (phrases.length) return { text: GNOME_TEXT.some, choices: [{ value: 'teach', label: GNOME_TEXT.teachWitty }, ...forget, nevermind] };
  return { text: GNOME_TEXT.none, choices: [{ value: 'teach', label: GNOME_TEXT.teachOk }, nevermind] };
}

/** onInputBoxResponse 568-576. Returns the phrase learned, or null. */
export function learnPhrase(gnome, value) {
  const phrase = clean(value);
  if (!phrase.trim() || gnome.phrases.length >= GNOME_MAX_PHRASES) return null;
  gnome.phrases.push(phrase);
  return phrase;
}

/** onConversation's forget. */
export function forgetPhrase(gnome, index) {
  if (!Number.isInteger(index) || index < 0 || index >= gnome.phrases.length) return false;
  gnome.phrases.splice(index, 1);
  return true;
}

/** How long a phrase is said (talk_onRun 614: 30 ms a character + 1.5 s). */
export const phraseMs = (phrase) => 1500 + String(phrase).length * 30;

/** The way it looks with `dir`: the art faces left as drawn, and the source calls that 'right' (461: "the asset is backwards"). */
export const gnomeScaleX = (dir) => (dir === 'left' ? -1 : 1);

/** A gnome's moment-to-moment state (not saved): idle0, idleBlink, hopStart, hopLoop, talk, look, lookSettle. */
export function createGnomeRuntime(gnome) {
  return {
    state: 'idle0',
    until: 0,
    dir: gnome.facingLeft ? 'left' : 'right',
    hopDir: gnome.facingLeft ? 'left' : 'right',
    hopAt: 0,
    resetAt: 0,
    colliders: {},
    inside: false,
  };
}

/** onResetDirection 590-593: back to its own way, by a hop (only from idle0: hop_onEnter 416-425). */
export function resetDirection(gnome, rt, now) {
  rt.hopDir = gnome.facingLeft ? 'left' : 'right';
  rt.resetAt = 0;
  return startHop(rt, now);
}

function startHop(rt, now) {
  if (rt.state !== 'idle0') return false;
  rt.state = 'hopStart';
  rt.until = now + GNOME_TIMES.hopStartMs;
  return true;
}

/**
 * player_collision (idle0_onMsg 452-484, idleBlink_onMsg 492-501). Returns 'hop', 'blink' or null.
 * `playerKey` is whoever bumped it, `playerX` where.
 */
export function bumpGnome(gnome, rt, { playerKey = 'me', playerX = 0, x = 0, now = 0, rng = Math.random } = {}) {
  if (rt.state === 'idleBlink') {
    rt.state = 'idle0';
    rt.until = 0;
  }
  if (rt.state !== 'idle0') return null;
  const last = rt.colliders[playerKey];
  if (last != null && now - last <= GNOME_TIMES.bumpMemoryMs) {
    if (rng() < GNOME_TIMES.blinkChance) {
      rt.state = 'idleBlink';
      rt.until = now + GNOME_TIMES.blinkMs;
      return 'blink';
    }
    return null;
  }
  rt.colliders[playerKey] = now;
  // "*sigh* intentionally swapped because the asset is backwards" (461-466).
  rt.hopDir = playerX < x ? 'right' : 'left';
  const own = gnome.facingLeft ? 'left' : 'right';
  if (rt.hopDir !== own) rt.resetAt = now + GNOME_TIMES.resetDirectionMs;
  startHop(rt, now);
  return 'hop';
}

/** Advances the states. Returns { say: phrase } the moment it starts talking, else null. */
export function tickGnome(gnome, rt, now, rng = Math.random) {
  if (rt.resetAt && now >= rt.resetAt) resetDirection(gnome, rt, now);
  if (!rt.until || now < rt.until) return null;
  switch (rt.state) {
    case 'idleBlink':
      rt.state = 'idle0';
      rt.until = 0;
      return null;
    case 'hopStart':
      rt.dir = rt.hopDir;
      rt.state = 'hopLoop';
      rt.until = now + GNOME_TIMES.hopLoopMs;
      return null;
    case 'hopLoop': {
      if (!gnome.phrases.length) {
        rt.state = 'idle0';
        rt.until = 0;
        return null;
      }
      const phrase = gnome.phrases[Math.min(gnome.phrases.length - 1, Math.floor(rng() * gnome.phrases.length))];
      rt.state = 'talk';
      rt.until = now + phraseMs(phrase);
      return { say: phrase, ms: phraseMs(phrase) + GNOME_TIMES.bubblePadMs };
    }
    case 'talk':
      rt.state = 'look';
      rt.until = now + GNOME_TIMES.lookMs;
      return null;
    case 'look':
      rt.state = 'lookSettle';
      rt.until = now + GNOME_TIMES.settleMs;
      return null;
    case 'lookSettle':
      rt.state = 'idle0';
      rt.until = 0;
      return null;
    default:
      rt.until = 0;
      return null;
  }
}

/** The SWF frame (0-based) a label shows `elapsedMs` after it began: looping labels repeat, the rest hold their last frame. */
export function gnomeFrameIndex(art, label, elapsedMs) {
  const [first, count] = art.labels[label] || art.labels.idle0;
  const step = Math.max(0, Math.floor((Math.max(0, elapsedMs) * art.fps) / 1000));
  return first + (art.loops.includes(label) ? step % count : Math.min(count - 1, step));
}

/** The sheet cell for that frame (the sheet holds each different drawing once). */
export const gnomeCell = (art, label, elapsedMs) => art.frames[gnomeFrameIndex(art, label, elapsedMs)];

/**
 * What the gnome shows: { label, state, at }. It follows the runtime state, except that when a
 * hop's loop ends hopEnd plays through once first (hop_onExit 427-429), then the state it gave way to.
 */
export function gnomeVisual(vis, state, now, art) {
  if (!vis) return { label: state, state, at: now };
  if (vis.label === 'hopEnd') {
    if (now - vis.at < (art.labels.hopEnd[1] * 1000) / art.fps) {
      vis.state = state;
      return vis;
    }
    return { label: state, state, at: now };
  }
  if (state === vis.state) return vis;
  if (vis.state === 'hopLoop') return { label: 'hopEnd', state, at: now };
  return { label: state, state, at: now };
}

/** Whether a player at (px, py) stands in its 400 x 150 hit box. */
export function inGnomeBox(g, px, py) {
  return Math.abs(px - g.x) <= GNOME_HIT_BOX.w / 2 && Math.abs(py - g.y) <= GNOME_HIT_BOX.h;
}

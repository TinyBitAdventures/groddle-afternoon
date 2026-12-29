/**
 * The one rule for which street others share with you online (pure; sharedStreet below,
 * shared-quoins-feature and rook-attack-feature build on it).
 *
 * A street is shared unless it is a place of your own: a feature's held instance or scene
 * (engine.transientInstance), a home, or a place Glitch kept to one player (G945, audit M21
 * and M22: instance_me with a max of 1, js/private-streets.js, generated from the location
 * data). On those, others never appear, and quoins and objects stay local.
 */

import { readRoomStreet } from './home-rooms.js?v=6bb87bd6';
import { isPrivateStreet } from './private-streets.js?v=e0a38930';

// #1784 / #1160: local home scene keys (RH_HOME_EXT, RH_HOME_INT, ...) are never public streets;
// leaving a home clears inHome before the destination street loads, so publicStreet must ignore them.
const HOME_SCENE_RE = /^RH_HOME_[0-9A-Z_]{1,24}$/;

/** The public street others can share with you now, or '' in a private place. */
export function publicStreet(engine) {
  if (!engine?.player || !engine.streetTsid) return '';
  if (engine.transientInstance?.()) return '';
  if (engine.homeContext?.().inHome) return '';
  if (HOME_SCENE_RE.test(String(engine.streetTsid))) return '';
  if (isPrivateStreet(engine.streetTsid)) return '';
  return String(engine.streetTsid);
}

/**
 * The street the realtime server knows you on (root R31, 2026-12-07): a shared instance's own id
 * when a feature holds one (realtimeStreet: a Party Space or the birthday room's PARTY_<id>, a
 * race's RACE_<match>, a home's HOME_<id>, a hall, a train), else the public street, else ''. Every
 * online message that names where you are sends this, never engine.streetTsid: inside an instance
 * the page's street is the template the instance was laid out from, which the server refuses.
 * An id the server can't know is never named (joinableStreet, #1160): '' instead.
 */
export function sharedStreet(engine) {
  if (!engine?.player || !engine.streetTsid) return '';
  const own = engine.query?.('realtimeStreet', engine);
  const street = own ? String(own) : publicStreet(engine);
  return joinableStreet(street, engine) ? street : '';
}

/*
 * #1160 (root R78): the ids the realtime server can know (groddle-afternoon-server streetgate.go
 * moduleInstance, and tools/build-realtime-street-ids.mjs, which lists every id a join carries):
 * a home scene key, a home (homes.go HOME_/HOUSE_/TOWER_, and APT_/TREE_/MODEL_ by js/home-rooms.js), an instance the server mints
 * (PARTY_, PARTY_EV_, RACE_, CROWNS_, MAYHEM_, TRAIN_), a hall's club room and a Bureaucratic Hall's scene.
 */
const HOME_RE = /^(?:HOME|HOUSE)_[1-9][0-9]{0,18}$|^(?:HOUSE|TOWER)_[1-9][0-9]{0,18}_[0-9]$/;
const SERVER_INSTANCE_RE = /^(?:PARTY_EV|PARTY|RACE|CROWNS|MAYHEM|TRAIN|LAB)_[0-9A-Z]{1,24}$/;
// Lane library408: the Library's reading room (HALLLIB_<job>) too.
const HALL_CLUB_RE = /^HALL(?:CLUB|LIB)_[0-9]{1,12}$/;
const HALL_SCENE_RE = /^HALL_[GL][0-9A-Z]{6,24}$/;

/**
 * #1160 (root R78): may a join name this street? Only a street of the game's street index
 * (engine.streetExists), a home scene, a home, or an instance the server mints or gates itself.
 * A one-player instance's own id (PARADISE_<course>, SUMMERS_DAY_BONUS, INSTANCE_GREEDY_STREET_SPIRIT,
 * INSTANCE_ROOK_MUSEUM ...) is none of these: the server refuses it as unknown, and its refusal sent
 * the player off after the trip home had landed (Hechey Track). So such an id never goes out, whatever
 * order an instance's own flags clear in. The index streets the server refuses (an instance's
 * template, a quest room) still go: the gate's refusal is what takes a player back from one.
 * An engine with no street index (a test's) knows every street.
 */
export function joinableStreet(street, engine) {
  const s = String(street || '');
  if (!s) return false;
  if (HOME_SCENE_RE.test(s) || HOME_RE.test(s) || readRoomStreet(s) || SERVER_INSTANCE_RE.test(s) || HALL_CLUB_RE.test(s) || HALL_SCENE_RE.test(s)) return true;
  if (typeof engine?.streetExists !== 'function') return true;
  return Boolean(engine.streetExists(s));
}

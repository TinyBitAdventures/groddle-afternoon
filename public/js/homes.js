/**
 * Player home ownership and travel.
 *
 * Sources:
 * - GameServerJS/players/inc_houses.js
 * - GameServerJS/locations/inc_pols.js
 * - GameServerJS/items/homestreet_ticket.js
 * - GameServerJS/items/homestreet_ticket_dispenser.js
 *
 * G208: homes follow the 2012 game. houses_go_to_new_house
 * (players/inc_houses.js 807-914) made the house and home street on demand,
 * for free: no currants and no Your Papers (those belonged to the older
 * real-estate sale, pols_buyHouse in locations/inc_pols.js 45-49, not to the
 * 2012 home streets). New players picked the street's
 * style with the Magic Rock's free Home Street Ticket
 * (locations/newxp_training2.js 714-746); js/home-ticket.js is that ticket.
 * The remake's old 1,000-currant deed is retired; saves that bought one keep
 * their home (`owned` is read as before).
 */

import { normalizeHouse } from './home-house.js?v=8d831cfc';
import { HUB_DEFAULT_MUSIC } from './ambient-music.js?v=51b27b38';

export const HOME_STREET_TSID = 'RH_HOME_EXT';
export const HOME_INTERIOR_TSID = 'RH_HOME_INT';
/** Your apartment (js/apartment.js): a room of your home, as the house is (features/homes-feature.js apartmentScene). */
export const HOME_APARTMENT_TSID = 'RH_HOME_APT';

// The three home styles; no blurbs (Austin, desk STYLECOPY): the Selection Machine had none
// (homestreet_ticket_dispenser.js description is empty), only "Pick <Style> Style".
// musicFile: each style's home street music_file key (music_map: HOME_STREET_GRODDLE_WHISTLE
// 1344474851-Snappy_w_and_wo_whistle_Loop.mp3, HOME_STREET_FIREBOGS 1344474398-Firebogs_Home_
// Street_Final_1.1.mp3, HOME_STREET_URALIA 1341949924-Musical_Party_Space_Uralia_1.3_plus_3db.mp3),
// looped as a street's music_file is (location.js 481-482); ambient-music.json streetMusic maps them.
export const HOME_STYLES = Object.freeze({
  meadow: Object.freeze({
    id: 'meadow',
    label: 'Meadow',
    accent: '#74b957',
    musicFile: 'HOME_STREET_GRODDLE_WHISTLE',
  }),
  firebog: Object.freeze({
    id: 'firebog',
    label: 'Firebog',
    accent: '#d06d55',
    musicFile: 'HOME_STREET_FIREBOGS',
  }),
  uralia: Object.freeze({
    id: 'uralia',
    label: 'Uralia',
    accent: '#8667b5',
    musicFile: 'HOME_STREET_URALIA',
  }),
});

/**
 * #474: the music of a home (its street, its house and its Tower floors alike, so the door and the
 * elevator never restart it). Every arrival there names it, so whatever played before (an
 * instance's, a quest room's, the last street's) never carries in.
 *
 * #661: it follows the street style you have now (js/home-styles.js streetStyleFor), not the look
 * the home was bought in: Change Style re-cloned the street from the new template, its music_file
 * with it (inc_homes.js 2861-2885), and the street played geometry.music_file (location.js 481-482).
 * The Firebog, Uralia and Meadow templates have their home street music; every other style plays
 * the hub default a POL hub got (HUB_DEFAULT_MUSIC, the Forest library). A purchase look id
 * ('meadow', 'firebog', 'uralia') still names its own music.
 */
export function homeMusicFile(streetStyle) {
  const key = String(streetStyle || '');
  if (HOME_STYLES[key]) return HOME_STYLES[key].musicFile;
  if (key.startsWith('firebog_')) return HOME_STYLES.firebog.musicFile;
  if (key.startsWith('uralia_')) return HOME_STYLES.uralia.musicFile;
  if (key.startsWith('meadow')) return HOME_STYLES.meadow.musicFile;
  return key ? HUB_DEFAULT_MUSIC : HOME_STYLES.meadow.musicFile;
}

function finiteInt(value, fallback = 0) {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) ? Math.max(0, number) : fallback;
}

function cleanTsid(value) {
  return String(value || '').trim().replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, 80);
}

function cleanText(value, fallback = '') {
  const text = String(value || '').trim().slice(0, 120);
  return text || fallback;
}

function normalizeReturn(seed = {}) {
  const tsid = cleanTsid(seed?.tsid);
  if (!tsid || tsid === HOME_STREET_TSID || tsid === HOME_INTERIOR_TSID) return null;
  return {
    tsid,
    label: cleanText(seed?.label, tsid),
    hubName: cleanText(seed?.hubName),
    x: Number.isFinite(Number(seed?.x)) ? Number(seed.x) : null,
    y: Number.isFinite(Number(seed?.y)) ? Number(seed.y) : null,
  };
}

/**
 * G796: `house` is the furniture_chassis on the home street ({ chassis, config, facingRight },
 * js/home-house.js). A save from before it has none and takes the original its style's door-deco
 * house moves to (HOUSE_FROM_HOME_STYLE: Meadow the Groddle Cottage, Firebog the Firebog House,
 * Uralia the Tiny Hominid House); `style` stays, for the home's music and its first street and
 * yard looks.
 */
export function normalizeHomeState(seed = {}) {
  const style = HOME_STYLES[seed?.style] ? seed.style : 'meadow';
  const owned = seed?.owned === true;
  return {
    owned,
    style,
    house: normalizeHouse(seed?.house, style),
    purchasedAt: owned ? finiteInt(seed?.purchasedAt) : 0,
    visits: owned ? finiteInt(seed?.visits) : 0,
    inHome: owned && seed?.inHome === true,
    room: seed?.room === 'interior' ? 'interior' : 'street',
    returnLocation: normalizeReturn(seed?.returnLocation),
  };
}

export function createHomeState(seed = {}) {
  return normalizeHomeState(seed);
}

/**
 * houses_go_to_new_house (players/inc_houses.js 807-914): the home street and
 * house are imagined, free, in the chosen style. `purchasedAt` keeps its old
 * save name: it is when the home was made.
 */
export function imagineHome(state, style = 'meadow', now = Date.now()) {
  const home = normalizeHomeState(state);
  if (home.owned) return { ok: false, reason: 'already_owned' };
  if (!HOME_STYLES[style]) return { ok: false, reason: 'unknown_style' };
  Object.assign(state, {
    owned: true,
    style,
    house: normalizeHouse(null, style),
    purchasedAt: finiteInt(now),
    visits: 0,
    inHome: false,
    room: 'street',
    returnLocation: null,
  });
  return { ok: true, style, styleLabel: HOME_STYLES[style].label };
}

export function beginHomeVisit(state, location = {}) {
  const home = normalizeHomeState(state);
  if (!home.owned) return { ok: false, reason: 'not_owned' };
  if (home.inHome) return { ok: false, reason: 'already_home' };
  const returnLocation = normalizeReturn(location);
  Object.assign(state, home, {
    inHome: true,
    room: 'street',
    visits: home.visits + 1,
    returnLocation: returnLocation || home.returnLocation,
  });
  return {
    ok: true,
    tsid: HOME_STREET_TSID,
    label: 'Your Home Street',
    hubName: 'Homes',
    style: home.style,
    returnLocation: state.returnLocation,
  };
}

export function enterHomeInterior(state) {
  const home = normalizeHomeState(state);
  if (!home.owned) return { ok: false, reason: 'not_owned' };
  if (!home.inHome) return { ok: false, reason: 'not_home' };
  if (home.room === 'interior') return { ok: false, reason: 'already_inside' };
  Object.assign(state, home, { room: 'interior' });
  return { ok: true, tsid: HOME_INTERIOR_TSID, label: 'Your House', hubName: 'Homes' };
}

export function leaveHomeInterior(state) {
  const home = normalizeHomeState(state);
  if (!home.owned || !home.inHome) return { ok: false, reason: 'not_home' };
  if (home.room !== 'interior') return { ok: false, reason: 'already_outside' };
  Object.assign(state, home, { room: 'street' });
  return { ok: true, tsid: HOME_STREET_TSID, label: 'Your Home Street', hubName: 'Homes' };
}

export function endHomeVisit(state) {
  const home = normalizeHomeState(state);
  if (!home.inHome) return { ok: false, reason: 'not_home' };
  const returnLocation = home.returnLocation;
  Object.assign(state, home, {
    inHome: false,
    room: 'street',
    returnLocation: null,
  });
  return { ok: true, returnLocation };
}


/** G796: change the house (the Customize window): it is normalized and kept; answers it. */
export function setHomeHouse(state, house) {
  const home = normalizeHomeState(state);
  if (!home.owned) return { ok: false, reason: 'not_owned' };
  state.house = normalizeHouse(house, home.style);
  return { ok: true, house: state.house };
}

/** Ticket 67: your home street or your house (any floor of it), or your apartment (js/apartment.js). */
export function isHomePlaceTsid(tsid) {
  return tsid === HOME_STREET_TSID || tsid === HOME_INTERIOR_TSID || tsid === HOME_APARTMENT_TSID;
}

/**
 * Ticket 67: whether your stay at home goes on after a street trip lands on `arrived`. Your own
 * home is a stay. A world street ends it, unless it is an instance (a quest street, a race)
 * whose way back (`wayBack`) is your home: Glitch kept your own house as an instance's way back
 * and sent you back into it at the end (players/inc_instances.js instances_enter 81-86,
 * instances_left 168-176).
 */
export function homeStayAfterArrival(state, { arrived, wayBack } = {}) {
  if (state?.owned !== true) return false;
  if (isHomePlaceTsid(arrived)) return true;
  return state.inHome === true && isHomePlaceTsid(wayBack);
}

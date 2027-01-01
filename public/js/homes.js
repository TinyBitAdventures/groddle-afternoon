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

import { cleanRoomNo, homeRoomOfKey } from './home-rooms.js?v=6bb87bd6';
import { HOME_KINDS, homeKindRow } from './home-kinds.js?v=c82a73fb';
import { isLotHouse, normalizeHouse } from './home-house.js?v=836c4cca';
import { isBlockOnlyHouse, isLotHouseSprite } from './lot-houses.js?v=27435189';
import { blockOf, lotHouseOf } from './quarter.js?v=8c1ffb3d';
import { HUB_DEFAULT_MUSIC } from './ambient-music.js?v=e3e11f77';

export const HOME_STREET_TSID = 'RH_HOME_EXT';
export const HOME_INTERIOR_TSID = HOME_KINDS.house.scene;
/** Your apartment (js/apartment.js): a room of your home, as the house is (features/homes-feature.js apartmentScene). */
export const HOME_APARTMENT_TSID = HOME_KINDS.apartment.scene;
/**
 * Your treehouse (js/treehouse.js, solo QA only for now, Austin 2026-12-05): the small home, a place of its own
 * entered by its door on a Groddle Forest street, as the apartment is by its hall's (features/homes-feature.js
 * treehouseScene). Never a way back: a trip home from it leaves by its door's street (game.js teleportHome).
 */
export const HOME_TREEHOUSE_TSID = HOME_KINDS.treehouse.scene;

/** The kind of home with rooms whose scene `tsid` is: 'apartment', 'treehouse', or 'model' at any of its numbers (RH_HOME_MODEL_1); '' for none. */
function homeSceneKind(tsid) {
  const at = homeRoomOfKey(tsid);
  // An apartment's or treehouse's scene has no number whichever room is shown: a numbered one is the save's key, not a place to stand.
  return at && (tsid === HOME_KINDS[at.kind].scene || HOME_KINDS[at.kind].firstRoom > 0) ? at.kind : '';
}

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
  if (!tsid || tsid === HOME_STREET_TSID || tsid === HOME_INTERIOR_TSID || !['', 'apartment'].includes(homeSceneKind(tsid))) return null;
  const row = {
    tsid,
    label: cleanText(seed?.label, tsid),
    hubName: cleanText(seed?.hubName),
    x: Number.isFinite(Number(seed?.x)) ? Number(seed.x) : null,
    y: Number.isFinite(Number(seed?.y)) ? Number(seed.y) : null,
  };
  if (tsid !== HOME_APARTMENT_TSID) return row;
  // #865: a trip home from your apartment leads back into it (apartmentReturn); without the
  // apartment it names, or the hall at its door, it leads nowhere and is dropped.
  const apartment = normalizeApartmentSpot(seed?.apartment);
  const hall = seed?.hall && cleanTsid(seed.hall.tsid) !== HOME_APARTMENT_TSID ? normalizeReturn(seed.hall) : null;
  return apartment && hall ? { ...row, apartment, hall } : null;
}

/** Where an apartment is ({ street, lot, label, hall }, as js/apartment.js normalizeApartmentAt keeps it), or null. */
function normalizeApartmentSpot(row) {
  if (!row || typeof row !== 'object') return null;
  const street = typeof row.street === 'string' && /^[A-Z0-9]{1,24}$/.test(row.street) ? row.street : '';
  const lot = Math.floor(Number(row.lot));
  if (!street || !Number.isInteger(lot) || lot <= 0 || lot > 99999) return null;
  const room = cleanRoomNo(row.room);
  return { street, lot, label: cleanText(row.label, String(lot)), hall: cleanText(row.hall), ...(room ? { room } : {}) };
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
    // Austin 2026-12-04/05: your Quarter lot's own house when it is your house style (picked in Customize
    // your house; shown on your home street and on the lot alike); `house` keeps your last Glitch style for
    // when it isn't (or the lot is sold). A v0.93.0 save's row (no `picked`) is dropped.
    lotHouse: owned ? keptLotHouse(seed?.lotHouse) : null,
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


/**
 * Your Quarter lot's house as the home keeps it ({ street, lot, sprite }), checked: the sprite must be
 * the one that lot stands as (quarter.js lotHouseOf), else null. quarter-feature keeps it in step with
 * your lot and your pick (engine.setHomeLotHouse); the site checks a visitor's against its own claims.
 */
export function normalizeLotHouse(row) {
  if (!row || typeof row !== 'object') return null;
  if (row.lab === true && isLotHouseSprite(row.sprite) && !isBlockOnlyHouse(row.sprite)) {
    return { lab: true, sprite: row.sprite };
  }
  const street = typeof row.street === 'string' ? row.street : '';
  const lot = Math.floor(Number(row.lot));
  const sprite = Number.isInteger(lot) ? lotHouseOf(street, lot) : '';
  return sprite && sprite === row.sprite ? { street: blockOf(street).tsid, lot, sprite } : null;
}

/**
 * The home's lotHouse as a save keeps it: a checked row marked `picked` (written since v0.94.0, when the
 * player's own pick in Customize your house decides it), else null. v0.93.0 wrote the row whenever the lot
 * had its old plain look (#807, gone since 2026-12-05), so a row without the mark shows nothing: that
 * player's house style is their Glitch one, on the home street and the lot alike.
 */
export function keptLotHouse(row) {
  const next = row?.picked === true ? normalizeLotHouse(row) : null;
  return next ? { ...next, picked: true } : null;
}

/** Austin 2026-12-04/05: your Quarter lot's own house as your house style (a lotHouse row), or your Glitch style (null). */
export function setHomeLotHouse(state, row) {
  const home = normalizeHomeState(state);
  if (!home.owned) return { ok: false, reason: 'not_owned' };
  const checked = normalizeLotHouse(row);
  if (row && !checked) return { ok: false, reason: 'unknown_lot' };
  // Kept marked as picked (keptLotHouse), so a v0.93.0 save's row is told apart.
  const next = checked ? { ...checked, picked: true } : null;
  const changed = JSON.stringify(next) !== JSON.stringify(home.lotHouse);
  state.lotHouse = next;
  return { ok: true, lotHouse: next, changed };
}

/**
 * PURE (Austin 2026-12-11): a house the Customize window may try on your home ({ ok, house } normalized,
 * or { ok: false, reason }), without keeping it. The window's tries are shown only to you (game.js
 * tryHomeHouse) until you save or close it; then setHomeHouse keeps the last one, once.
 */
export function homeHouseTry(state, house) {
  const home = normalizeHomeState(state);
  if (!home.owned) return { ok: false, reason: 'not_owned' };
  // A lot's house is shown from the lot (setHomeLotHouse), never kept as the home's own house.
  if (isLotHouse(house)) return { ok: false, reason: 'lot_house' };
  return { ok: true, house: normalizeHouse(house, home.style) };
}

/** G796: change the house (the Customize window): it is normalized and kept; answers it. */
export function setHomeHouse(state, house) {
  const tried = homeHouseTry(state, house);
  if (!tried.ok) return tried;
  state.house = tried.house;
  return { ok: true, house: state.house };
}

/**
 * #865, root R34 (Austin 2026-12-01): the one answer to "which of my places am I in", read by the
 * Home window, the Map's home card, the Home button's tip, the slash commands and the travel
 * refusals. 'street' (your home street), 'house' (inside your house), 'tower' (a floor of your
 * Tower), 'apartment' (your apartment), or null (out in the world, a Quarter lot included: a lot is
 * your house's place on a real street, and its door takes you home). Your apartment is a place of
 * its own, a travel home, not your home: your home is the house on its street. 'treehouse' (your
 * treehouse, js/treehouse.js) is one too, and 'model' (a model home of yours, whichever).
 * `tsid` the street you are on, `towerFloor` true on a Tower floor.
 */
export function homePlaceOf(state, { tsid = '', towerFloor = false } = {}) {
  if (state?.owned !== true || state.inHome !== true) return null;
  if (tsid === HOME_STREET_TSID) return 'street';
  if (tsid === HOME_INTERIOR_TSID) return towerFloor ? 'tower' : 'house';
  return homeSceneKind(tsid) || null;
}

/** True in your home proper (its street, the house, a Tower floor): not your apartment. */
export function atHomeProper(place) {
  return place === 'street' || place === 'house' || place === 'tower';
}

/** The Map card's title in a further home of yours: "You are in your model home"; '' anywhere else. PURE. */
export const inRoomTitle = (place) => (homeKindRow(place)?.rooms ? `You are in your ${homeKindRow(place).noun}` : '');

/** #865: the words for each place (the Home window, the Map card, the Home button, refusals). */
export const HOME_PLACE_TEXT = Object.freeze({
  street: 'You are on your home street.',
  house: 'You are inside your house.',
  tower: 'You are in your Tower.',
  apartment: 'You are in your apartment.',
  here: 'You are here',
  /** Austin 2026-12-02: the window as X then H's places picker out in the world, with a house and an apartment. */
  yourPlaces: 'Your places',
  /** I1380 (Austin 2026-12-31): the trip of /house as a button on the house's own row, away from home. */
  goInside: 'Go inside',
  goInsideTip: 'Go straight inside your house',
  /** Map travel and signposts, by where you are. */
  leaveHome: 'Use the signpost by your house, or Back to Ur in the Imagination menu, to leave home.',
  leaveApartment: 'Use the door to leave your apartment, or teleport home.',
  noApartment: "You don't have an apartment!",
  /** Your treehouse (js/treehouse.js): a place of its own, left by its door or a trip home. */
  treehouse: 'You are in your treehouse.',
  leaveTreehouse: 'Use the door to leave your treehouse, or teleport home.',
  /** Ours (own-a-model-home): a model home of yours, left the same way. */
  model: 'You are in your estate.',
  leaveModel: 'Use the door to leave your estate, or teleport home.',
  /** #2071: an extra Quarter lot house of yours (room 1..99), left by its door or a trip home. */
  lot: 'You are in your house.',
  leaveLot: 'Use the door to leave your house, or teleport home.',
  /** Lane treehome1206 (three homes): the Home window in and about your treehouse. */
  yourTreehouse: 'Your treehouse',
  leaveTreehouseVerb: 'Leave treehouse',
  leaveTreehouseTip: 'Out by its door, onto its porch on Doon Way Treehouses',
});

/**
 * #865 (Austin 2026-12-01): home from your apartment, as Glitch went /home from any place that was
 * not your own home and kept it as the way back (players/inc_houses.js houses_record_leave
 * 1092-1097; /leave came back to it). The stay goes on (`inHome`), now at home in `room`, and its
 * way back is the apartment (`at`: { street, lot, label, hall }, you at x, y), which keeps the hall
 * at its door (the apartment's own way back) for when you go back in.
 */
export function homeFromApartment(state, { room = 'street', at = null, x = null, y = null } = {}) {
  const home = normalizeHomeState(state);
  if (!home.owned) return { ok: false, reason: 'not_owned' };
  if (!home.inHome) return { ok: false, reason: 'not_home' };
  const apartment = normalizeApartmentSpot(at);
  if (!apartment || !home.returnLocation) return { ok: false, reason: 'not_apartment' };
  const back = normalizeReturn({ tsid: HOME_APARTMENT_TSID, label: apartment.label, hubName: apartment.hall, x, y, apartment, hall: home.returnLocation });
  if (!back) return { ok: false, reason: 'not_apartment' };
  Object.assign(state, home, {
    room: room === 'interior' ? 'interior' : 'street',
    visits: home.visits + 1,
    returnLocation: back,
  });
  return {
    ok: true,
    tsid: state.room === 'interior' ? HOME_INTERIOR_TSID : HOME_STREET_TSID,
    label: state.room === 'interior' ? 'Your House' : 'Your Home Street',
    hubName: 'Homes',
    apartment,
  };
}

/**
 * #865: the way back into your apartment (homeFromApartment's), or null when home's way back is a
 * street: { apartment, x, y, hall }. backIntoApartment takes it.
 */
export function apartmentReturn(state) {
  const back = normalizeReturn(state?.returnLocation);
  return back?.apartment ? { apartment: back.apartment, x: back.x, y: back.y, hall: back.hall } : null;
}

/** #865: back into your apartment: the stay goes on there, its way back the hall at its door again. */
export function backIntoApartment(state) {
  const home = normalizeHomeState(state);
  const back = apartmentReturn(home);
  if (!home.owned || !home.inHome || !back) return { ok: false, reason: 'no_apartment' };
  Object.assign(state, home, { room: 'interior', returnLocation: back.hall });
  return { ok: true, tsid: HOME_APARTMENT_TSID, ...back };
}

/** Ticket 67: your home street or your house (any floor of it), your apartment (js/apartment.js), your treehouse (js/treehouse.js) or a model home of yours. */
export function isHomePlaceTsid(tsid) {
  return tsid === HOME_STREET_TSID || tsid === HOME_INTERIOR_TSID || homeSceneKind(tsid) !== '';
}

/**
 * #1141 (R73): the loading view a feature's way into one of your home places (engine.enter) runs, or null
 * for none. A trip from away (a world street, an instance, a scene: Le Voyage Violet, Game of Crowns, a
 * race, a puzzle, a quest room, Hog Haul, a visit) is a location move, and Glitch drew every one with its
 * loading view (instances_exit for the voyage: catalog_buffs.js 2027-2031), so it gets the home card as
 * a street trip back home does (game.js arriveInHome): `{ pol }`. A move between your own places (a
 * house floor's Door, the Tower elevator) stays a cut, as does a caller that draws its own
 * (`useTransition: false`). `here` is the place you are leaving (game.js currentStreetTsid). PURE.
 */
export function homeEnterTransition(tsid, { here = '', pol = null, useTransition } = {}) {
  if (pol) return { pol };
  if (useTransition === false || !isHomePlaceTsid(tsid) || isHomePlaceTsid(here)) return null;
  return { pol: { type: tsid === HOME_STREET_TSID ? 'exterior' : 'interior' } };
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

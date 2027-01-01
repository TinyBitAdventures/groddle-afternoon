/**
 * Visiting real players' homes and house keys in multiplayer (register
 * G328): the pure rules and the copy. The feature is
 * js/features/neighbours-mp-feature.js; the site's routes are
 * groddle-afternoon-site src/Neighbours.php (groddle/v1/homes, keys) and the
 * realtime server's module is groddle-afternoon-server homes.go.
 *
 * Sources: GameServerJS players/inc_houses.js (houses_visit 961-1035 and
 * admin_houses_visit 933-959, the knock 119-165 and 446-495),
 * locations/inc_pols.js pols_canEnter 278-532, players/inc_visiting.js,
 * players/inc_acl_keys.js and locations/inc_acl_keys.js, the client's
 * InteractionMenuController.as 622-628 ("Visit Home Street") and the keyring
 * (port/ACLDialog.as, view/ui/acl/*.as).
 *
 * Slice 2 (below): the owner's Butler for visitors (items/bag_butler.js
 * leave_package / leave_message; the site's src/ButlerParcels.php, the
 * server's homes_help.go), tending the owner's gardens (items/garden_new.js
 * tend; src/HomeTending.php: the home street's are public, the back yard's
 * need a key, G777), and the counters the
 * neighbour quests and the hosting badges read. Ticket 112: the gift the
 * owner leaves with the Butler for visitors and who came (bag_butler.js
 * giveGift, onPlayerEnter; the site's src/ButlerGifts.php keeps both).
 *
 * Solo never loads any of this: solo's neighbours are js/neighbours.js.
 */

import { normalizeButlerRounds } from './butler-rounds.js?v=cf36217e';
import { SEED_CATALOG, applyFertilizer, sowPlot, wetPlot } from './garden.js?v=61c570c5';
import { normalizeParcelBox, stackCopy } from './butler.js?v=ec3aad02';
import { normalizeVisitGnomes } from './garden-gnome.js?v=5215a55e';
import { normalizeVisitIcons } from './giant-icons.js?v=c5e2513c';
import { GIFT_WRAPPED } from './gifts.js?v=b0463387';
import { DROP_TEXT, homePlaceOf } from './drops-mp.js?v=00aec2c5';
import { housePlace, isHousePlace } from './home-floors.js?v=773c73a4';
import { placeName, readPlaceName, readRoomStreet, readRoomVisit, readRoomYard, roomStreet, roomVisitScene } from './home-rooms.js?v=6bb87bd6';
import { HOME_KINDS, HOME_KIND_NAMES, ROOM_KINDS, placeOf } from './home-kinds.js?v=c82a73fb';
import { blockOf, lotHouseOf } from './quarter.js?v=a8fb8153';
import { isLotHouseSprite } from './lot-houses.js?v=7cf712c4';
import { cleanCopyTag } from './tools.js?v=4c56dd02';
import { cleanHome, homeKind, homeNoun, keyPlace } from './home-keys.js?v=54e7d3af';

export { keyPlace };

/** The realtime server's street for a player's home street (homes.go). */
export const HOME_STREET_PREFIX = 'HOME_';
/** The realtime server's street for a player's house. */
export const HOUSE_STREET_PREFIX = HOME_KINDS.house.realtime;
/**
 * MPVISIT: a floor of a home's Tower, TOWER_<id>_<floor>. The source's Tower
 * is a public home location (locations/tower.js:2-22): anyone the owner has
 * not blocked may enter (inc_pols.js:452-458) and ride its elevator to every
 * floor (tower.js:584-620). The remake's floors are rooms of their own.
 */
export const TOWER_STREET_PREFIX = 'TOWER_';
/** The realtime server's street for a player's treehouse room (homes.go TREE_<id>, 2026-12-06). */
export const TREEHOUSE_STREET_PREFIX = HOME_KINDS.treehouse.realtime;
/** A visit scene in someone's treehouse: MPH_<id>_TREE. */
export const TREEHOUSE_SCENE_SUFFIX = HOME_KINDS.treehouse.visit;
/** The scene tsid a visitor stands in on someone's home street or in their house. */
export const VISIT_SCENE_PREFIX = 'MPH_';

/** InteractionMenuController.as 622-628. */
export const VISIT_VERB = Object.freeze({
  id: 'visit_home_street',
  label: 'Visit Home Street',
  tooltip: "Go to the outside of this person's house.",
});

export const KEY_VERB = Object.freeze({ id: 'house_keys', label: 'Keys', tooltip: 'Manage your keyring' });

export const NEIGHBOURS_TEXT = Object.freeze({
  // R31 (#522): the site would not give a fresh visit pass, or the server kept refusing it (ours).
  passLost: "Their home street can't be reached right now. Try visiting again.",
  // G795: the Workbench while the floor's shared project is still on its way from the site (ours).
  // I1253: the home's name at the top, where there is no Butler to ask.
  ownerMenu: (name) => `${possessive(name)} menu`,
  benchNotReady: 'The Workbench is getting ready. Try again in a moment.',
  // port/ACLDialog.as 105, 123, 157, 168, 179, 256, 313.
  keyringTitle: 'Manage your keyring',
  keysFromFriends: 'Keys from friends',
  yourHouse: 'Your house',
  giveSubtitle: 'Give keys to your friends',
  receivedSubtitle: "View keys you've received",
  sendKey: 'Send them a key',
  done: 'Done',
  backToKeyring: 'Back to your keyring',
  // view/ui/acl/ACLYourHouseUI.as 41, 48; ACLKeysGivenUI.as 54, 90; ACLCreateKeyUI.as 62, 81-82, 103.
  wantToLet: 'Want to let your friends come and go as they please?',
  giveOut: 'Give out a key',
  givenHeader: "Keys you've given out",
  givenEmpty: 'Keys that you give out will show up here',
  chooseFriend: "Choose a friend you'd like to give a key to:",
  roommate: 'Roommate alert! Your friend will have access to everything in your house, including your crops and cabinet.',
  // Apartment keys (Austin 2026-11-30): the client has one roommate line (ACLCreateKeyUI.as 81-82), so for an
  // apartment key its "house" says "apartment". The place choice and its labels are ours (one keyring, two places).
  roommateApartment: 'Roommate alert! Your friend will have access to everything in your apartment, including your crops and cabinet.',
  roommateTreehouse: 'Roommate alert! Your friend will have access to everything in your treehouse, including your crops and cabinet.',
  roommateModel: 'Roommate alert! Your friend will have access to everything in your estate, including your crops and cabinet.',
  roommateLot: 'Roommate alert! Your friend will have access to everything in your Quarter lot, including your crops and cabinet.',
  keyPlaceLabel: 'Which key?',
  success: 'Success!',
  // ACLKeyGivenElementUI.as 34, 48-49, 64-65; ACLKeyReceivedElementUI.as 40, 69, 78.
  revoke: 'Revoke key',
  yes: 'Yes',
  no: 'No',
  // `where`: which of your homes (home-keys.js yourHome), as you may have several.
  revokeConfirm: (name, place = 'house', where = `your ${homeNoun(place)}`) => `Are you sure you want to revoke ${possessive(name)} access to ${where}? If they're currently in your ${homeNoun(place)}, they'll be kicked out.`,
  visit: 'Visit',
  alreadyHere: 'You are already here!',
  // Ours: no friends to give a key to, nothing received.
  noFriends: 'Add some friends first (Menu, Buddies), then you can give them a key.',
  receivedEmpty: 'Keys your friends give you will show up here.',
  noHouse: "You can't give out keys because you don't have a house!",
  // inc_houses.js:142-150 houses_auth_request's prompt.
  knocking: (name) => `${name} is knocking on your door and would like to enter your house...`,
  letIn: 'Ok, let them in.',
  dontAnswer: "Nope, don't answer the door",
  // inc_houses.js:475-488, houses_familiar_knock (start, knock).
  knockVerb: 'Knock on the door',
  knockSent: "Ok! We'll let you know if they answer the door",
  // inc_pols.js:466; inc_houses.js:89; inc_acl_keys.js:57.
  entered: (name) => `${name} just entered your house.`,
  // An empty name: one the owner hides (Austin 2026-12-01), never shown to a visitor.
  letYouIn: (name) => `${name || 'The owner'} has let you into their house.`,
  /** G1018: the site would not show the house (the server's homes.go homeTextLocked, the remake's line). */
  houseLocked: 'That house is locked.',
  /** Ours (place doors, 2026-12-13): an apartment's own locked line (homes.go homeTextLockedApt). */
  aptLocked: 'That apartment is locked.',
  veryWell: 'Very well',
  keyGiven: (name, place = 'house') => `${name} sent you a key to their ${homeNoun(place)}! (Keys can be found at your Magic Rock.)`,
  /** Ours: let in at a treehouse door (the realtime server's words come first). */
  letYouInTree: (name) => `${name || 'The owner'} has let you into their treehouse.`,
  treeLocked: 'That treehouse is locked.',
  /** Ours (own-a-model-home): the same two at a model home's door. */
  letYouInModel: (name) => `${name || 'The owner'} has let you into their estate.`,
  modelLocked: 'That estate is locked.',
  lotLocked: 'That Quarter lot is locked.',
  // Ours: the source sent the keyring's update alone.
  keyTaken: (name, place = 'house') => `${name} took back the key to their ${homeNoun(place)}.`,
  /** inc_houses.js 452-457: a blocked visitor at the door. */
  blocking: (name) => `${name || 'The owner'} is blocking you.`,
  // Ours, plain words: the door, the way back, being walked out.
  enterVerb: 'Go inside',
  outsideVerb: 'Go outside',
  goBackVerb: 'Go back',
  noAnswer: (name) => `${name || 'The owner'} didn't answer the door.`,
  // inc_houses.js:462.
  asked: (name) => `You've already asked ${name || 'the owner'} if you can enter - be patient!`,
  outRevoked: (name, place = 'house') => `Your key to ${possessive(name)} ${homeNoun(place)} was taken back, so you are outside again.`,
  // Ours: the owner gave the apartment, treehouse or model home up (inc_pols.js 178-191 walked everyone out to the door).
  outGone: (name, noun = 'apartment') => `${name || 'The owner'} gave up their ${noun}, so you are outside again.`,
  // Ours (place doors): the owner locked the place you were in.
  outLocked: (name, place = 'house') => `${name || 'The owner'} locked their ${homeNoun(place)}, so you are outside again.`,
  outOwnerLeft: (name) => `${name || 'The owner'} went offline, so you are outside again.`,
  belongs: (name) => `That belongs to ${name || 'the owner'}.`,
  visited: (name) => `You visited ${homeStreetName(name)}.`,
  cantFromHere: "You can't go visiting from here.",
  offline: 'You are offline, so you cannot visit anyone right now.',
  failed: "That didn't work. Try again in a moment.",
  // yard1205: a garden verb on this bed is still waiting on the site's answer.
  tendBusy: 'Hang on, your last bit of gardening there is still going in.',
});

/**
 * G777 (#354, #364): a garden on the outdoor home street is public, as in Glitch (the exterior
 * is_public, players/inc_houses.js 847; include/garden.js isPublic 1244-1247; main.js
 * doGardenAction 6513-6518 asks no key of a public garden): any visitor plants, waters, Guanos,
 * clears and picks it. The back yard's (the house) need a key.
 */
export function mayTendYard(yard, key, aptKey = false) {
  // The apartment balcony's and Bog cellar's gardens: the apartment's key alone (mayTendBalcony; keys are per place).
  // R99 / #1851: 'balcony:1', 'bog_cellar:1' and 'tree:1' are a second apartment's and treehouse's. `key` and `aptKey` are of the home
  // the visit is at (visitKeyPlaces), as each has keys of its own (I772).
  // Lane treeyard: the treehouse yard's (yard "tree"): the treehouse's key, as its own door and cabinets; a model home's ("model:1") the same.
  const room = readRoomYard(yard);
  if (room) return (room.kind === 'apartment' ? aptKey : key) === true;
  return yard === 'street' || (yard === 'back' && key === true);
}

/**
 * Who may tend the gardens on an apartment's balcony (home-cultivation.js BALCONY_BED). Glitch's: the
 * owner or a key-holder (garden_new.js tend; main.js doGardenAction 6513-6518 asks the place's key,
 * acl_keys_player_has_key, of a garden that is not public). Keys are per place (apartment keys,
 * 2026-11-30): the apartment's key tends it (mayOpenApartment, the site's HomeTending yard "balcony"),
 * the house's does not, and a visitor let in by a knock only looks ("That belongs to <name>.").
 * `viewer` and `owner` are player ids; `aptKey` the visit's apartment key (Neighbours::visit aptKey);
 * `letIn` (a knock answered at the apartment's door) opens no garden.
 */
export function mayTendBalcony(viewer, owner, { aptKey = false, letIn = false } = {}) {
  void letIn;
  return mayOpenApartment({ me: viewer, owner, aptKey });
}

/** include/garden.js 1045: pushEvent(plot, 0.0167 h, 'unlock'): the planter's minute on a ripe public crop. */
export const HOME_PLANTER_HOLD_MS = 60_000;

/** GardenView.as 484 (js/shared-gardens.js LOCK_LINE). */
export const HOME_PLANTER_HOLD_LINE = 'Another player planted those seeds, give them time to snag them up!';

/**
 * Whether a public home-street plot's ripe crop is still its planter's for `me` (include/garden.js
 * 1042-1046, 1229-1231; GardenView.as 481-486): a minute from when it ripened. That is the plot's
 * ripeAt, set once when the crop ripens (garden.js tickPlot, crop_time in the source), not the
 * stage clock a watering or its drying restarts (#550). A crop with no ripeAt (ripened before it
 * was kept) is not held, as the realtime server's gardens.go reads a zero ripe time. A plot with
 * no planter is the owner's own planting. The site refuses the same (src/HomeTending.php held).
 */
export function homePlotHeld(plot, me, owner, now = Date.now()) {
  if (plot?.state !== 'crop') return false;
  // #2010 (Austin 2026-12-28 Option A): the home-street owner is exempt from the 60 s planter hold
  // on their own street's gardens; other visitors still wait for the planter's minute.
  if (Number(me) > 0 && Number(me) === Number(owner)) return false;
  const ripe = Number(plot.ripeAt) || 0;
  if (ripe <= 0) return false;
  const planter = Number(plot.planter) > 0 ? Number(plot.planter) : Number(owner) || 0;
  return planter !== Number(me) && now - ripe < HOME_PLANTER_HOLD_MS;
}

/** StringUtil.nameApostrophe: Ada's, James'. */
export function possessive(name) {
  const n = String(name || 'Someone');
  return /s$/i.test(n) ? `${n}'` : `${n}'s`;
}

/** The loading card's and street name's "<Name>'s Home Street". */
export function homeStreetName(name) {
  return `${possessive(name)} Home Street`;
}

export function houseName(name) {
  return `${possessive(name)} House`;
}

/**
 * A visited Tower's title. Unnamed, "<Name>'s Tower" (GSJS players/inc_towers.js:22
 * tower_set_label(label + "'s Tower")); a Tower its owner named keeps that name after
 * the possessive. Never the owner's own "Your Tower" (#422).
 */
export function visitedTowerName(name, tower) {
  const own = String(tower?.name || '').trim();
  return `${possessive(name)} ${own || 'Tower'}`;
}

function positiveId(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

function towerFloorOf(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 9 ? n : 0;
}

/** config_base.js home_limits MAX_FLOORS: a house's upper floors are 1 and 2 (homes.go houseFloorsMax). */
const HOUSE_UPPER_FLOORS = 2;

/** A floor of the house: 0 the ground floor, 1 and 2 the upper ones (anything else the ground floor). */
function houseFloorOf(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= HOUSE_UPPER_FLOORS ? n : 0;
}

/** A kind of home with room numbers (js/home-kinds.js): apartment, treehouse, model. */
const isRoomKind = (room) => ROOM_KINDS.includes(room);

/**
 * The realtime server's street for a home: HOME_<id>, HOUSE_<id> (the house's ground floor),
 * HOUSE_<id>_<floor> (an upper floor, G1249), or TOWER_<id>_<floor>. Every floor of the house is the
 * house (R5, G1313; js/home-floors.js): homes.go opens each to whoever may enter the house.
 */
export function homeStreetFor(ownerId, room = 'street', floor = 0) {
  const id = positiveId(ownerId);
  if (!id) return '';
  if (room === 'tower') return `${TOWER_STREET_PREFIX}${id}_${towerFloorOf(floor)}`;
  // The owner's apartment (js/apartment.js): APT_<id>, a place of the house's (homes.go apartmentOwner); their treehouse
  // (js/treehouse.js): TREE_<id>, opened by a house key or a knock at its door (homes.go); a model home: MODEL_<id>_<n>.
  // R99: `floor` is which of their apartments (APT_<id>_<n>, js/home-rooms.js; the first has none), as of their treehouses.
  if (isRoomKind(room)) return roomStreet(id, room, floor);
  if ((room ?? 'street') === 'street') return `${HOME_STREET_PREFIX}${id}`;
  // A room no home has is no street, never the owner's home street.
  if (room !== 'interior') return '';
  const f = houseFloorOf(floor);
  return f ? `${HOUSE_STREET_PREFIX}${id}_${f}` : `${HOUSE_STREET_PREFIX}${id}`;
}

/** G1249 (#669): the realtime server's street for an upper floor of the owner's house, HOUSE_<id>_<floor>, or ''. */
export function houseFloorStreet(ownerId, floor) {
  return houseFloorOf(floor) && Number(floor) === houseFloorOf(floor) ? homeStreetFor(ownerId, 'interior', floor) : '';
}

/**
 * { owner, room, floor } a realtime home street names, or null: the one parser of the home street, the house and the
 * Tower, drops-mp.js homePlaceOf. An apartment, a treehouse or a model home is js/home-rooms.js readRoomStreet's.
 */
export function readHomeStreet(street) {
  return homePlaceOf(street);
}

/**
 * { owner, room, floor } for any realtime home street, including apartments (APT_*),
 * treehouses (TREE_*), model homes (MODEL_*), and extra Quarter lots (LOT_*), or null.
 */
export function readAnyHomeStreet(street) {
  const home = homePlaceOf(street);
  if (home) return home;
  const r = readRoomStreet(street);
  return r ? { owner: r.owner, room: r.kind, floor: r.room } : null;
}

/** True when street is a Group Hall club room (HALLCLUB_<job>) or library (HALLLIB_<job>). */
export function isHallClubOrLibStreet(street) {
  return /^HALL(?:CLUB|LIB)_[0-9]{1,8}$/.test(String(street || ''));
}

/**
 * G668: whether a summons may bring someone to the home you stand in (inc_teleportation.js
 * 799-806): '' yes, 'them' "You can't summon them here.", 'here' "You can't summon people
 * here.", null when you are in no home. `street` is sharedHomeStreet's answer. The owner
 * summons anyone into their own home street, house, Tower floor, apartment, treehouse, model
 * home, or extra Quarter lot; a visitor on someone's home street or Tower floor (public,
 * inc_pols.js 448-458) may too, and the realtime server refuses a target that owner blocks
 * (summon.go homePlace / homes.canSummonRoom); from inside someone else's house too, and the
 * friend lands at that house's front door outside (summon.go doorOf, inc_teleportation.js
 * 663-665). Every floor of the house is the house (R5, G1313): the owner summons into any of them.
 */
export function summonHomePlace({ street = '', me = 0, inHome = false, visiting = false } = {}) {
  const home = readAnyHomeStreet(street);
  if (home) return '';
  if (isHallClubOrLibStreet(street)) return '';
  return inHome || visiting ? 'here' : null;
}

/**
 * The visit scene's tsid (engine.enterScene): MPH_<id> on the street, MPH_<id>_IN on the house's
 * ground floor, MPH_<id>_IN<n> on an upper floor (R5, G1313), MPH_<id>_T<n> on a Tower floor, and
 * MPH_<id>_APT, _TREE or _MODEL with the room's number in a further home; '' for a room no home has.
 */
export function visitSceneTsid(ownerId, room = 'street', floor = 0) {
  const id = positiveId(ownerId);
  if (!id) return '';
  if (room === 'tower') return `${VISIT_SCENE_PREFIX}${id}_T${towerFloorOf(floor)}`;
  if (isRoomKind(room)) return roomVisitScene(id, room, floor);
  if ((room ?? 'street') === 'street') return `${VISIT_SCENE_PREFIX}${id}`;
  if (room !== 'interior') return '';
  const f = houseFloorOf(floor);
  return `${VISIT_SCENE_PREFIX}${id}_IN${f || ''}`;
}

/** { owner, room, floor } a visit scene tsid names (floor 0 on the street and the house's ground floor), or null. */
export function readVisitScene(tsid) {
  // R99: `floor` of an apartment, a treehouse or a model home is which of the owner's it is (0 the first).
  const own = readRoomVisit(tsid);
  if (own) return { owner: own.owner, room: own.kind, floor: own.room };
  const m = /^MPH_([1-9]\d{0,17})(_IN[12]?|_T\d)?$/.exec(String(tsid || ''));
  if (!m) return null;
  if (m[2]?.startsWith('_T')) return { owner: Number(m[1]), room: 'tower', floor: Number(m[2].slice(2)) };
  if (m[2]) return { owner: Number(m[1]), room: 'interior', floor: Number(m[2].slice(3)) || 0 };
  return { owner: Number(m[1]), room: 'street', floor: 0 };
}

/**
 * Report #821: a reload during a visit (the saved place a visit scene, readVisitScene) asks for the
 * visit again from the street it was entered from, as Glitch logged you out
 * (players/inc_houses.js 6-30 houses_logout): a home street and a Tower are public (inc_houses.js
 * 847 is_public; locations/tower.js 11), so you are back where you stood; a house is private, so you
 * stand at its front door outside (pols_get_entrance_outside), on the owner's home street. A house
 * reached through a Quarter lot or an apartment door (`through`) has that lot or the building's hall
 * as its outside: the street the visit came from, so nothing is asked again.
 * Returns { owner, room, floor, at, door } for visitHome, or null (stay on the way back).
 */
export function visitReloadPlan(scene, { x = null, through = '' } = {}) {
  if (!scene?.owner) return null;
  const at = Number.isFinite(Number(x)) && x !== null ? Math.round(Number(x)) : null;
  if (scene.room === 'interior') return through ? null : { owner: scene.owner, room: 'street', floor: 0, at: null, door: true };
  // An apartment's outside is its hall, a treehouse's or a model home's its block: the street the visit came from, nothing asked again.
  if (scene.room === 'tower') return { owner: scene.owner, room: 'tower', floor: Number(scene.floor) || 0, at, door: false };
  if ((scene.room ?? 'street') !== 'street') return null;
  return { owner: scene.owner, room: 'street', floor: 0, at, door: false };
}

/**
 * The street others share with the player now (realtime-feature's
 * realtimeStreet query): someone's home they visit, or their own home when
 * they are there. A Tower floor is TOWER_<id>_<floor> for its owner and its
 * visitors alike (MPVISIT), and so is an upper house floor, HOUSE_<id>_<floor> (G1249; R5, G1313).
 * `place`: the one of your further homes you are in, by its name ('model:1'); `apartment` and `treehouse`
 * with `roomNo` say the same of those two.
 */
export function sharedHomeStreet({ visit = null, me = 0, inHome = false, away = false, room = 'street', towerFloor = false, ownTowerFloor = null, houseFloor = 0, apartment = false, treehouse = false, roomNo = 0, place = '' } = {}) {
  if (visit?.owner) return homeStreetFor(visit.owner, visit.room, visit.floor);
  // #1116: `away`, in a room entered from your home (its way back): no part of the home.
  if (!inHome || away || !positiveId(me)) return '';
  const at = place ? readPlaceName(place) : null;
  if (place) return at ? homeStreetFor(me, at.kind, at.room) : '';
  // Your own apartment (js/apartment.js): APT_<id>, shared with those you let in.
  if (apartment) return homeStreetFor(me, 'apartment', roomNo);
  // Your own treehouse (js/treehouse.js): TREE_<id>, shared with those you let in and its key-holders.
  if (treehouse) return homeStreetFor(me, 'treehouse', roomNo);
  if (Number.isInteger(ownTowerFloor) && ownTowerFloor >= 0) return homeStreetFor(me, 'tower', ownTowerFloor);
  // G1249: an upper house floor is a street of its own, shared as the ground floor is (R5, G1313).
  if (Number(houseFloor) > 0) return houseFloorStreet(me, Number(houseFloor));
  if (towerFloor) return '';
  return homeStreetFor(me, room === 'interior' ? 'interior' : 'street');
}

/** R31 (#522): a visit pass is renewed this long before it runs out (half its life when that is shorter). */
export const VISIT_PASS_EARLY_MS = 5 * 60 * 1000;
/**
 * #934 (R31): a let-in proof (homes.go homeInLife, ten minutes) is asked for again this long before it
 * runs out. The realtime server hands a fresh one with every pass it takes while you are still let in
 * (home_pass_ok "inside"), so the pass held is sent again: no read of the site.
 */
export const INSIDE_PROOF_EARLY_MS = 2 * 60 * 1000;
/** The least time between two asks to the site for a fresh pass. */
export const VISIT_PASS_RETRY_MS = 15 * 1000;
/** Asks in a row the server never took before the visit gives up (VISIT_TEXT passLost). */
export const VISIT_PASS_TRIES = 3;
/** The site's PASS_TTL (src/Neighbours.php), when an answer does not say. */
export const VISIT_PASS_TTL = 1800;

/** The pass's life in seconds from the site's expiresIn: PASS_TTL when missing, an hour at most (homes.go homePassLife). */
export function visitPassTtl(expiresIn) {
  const n = Math.floor(Number(expiresIn));
  return n > 0 ? Math.min(3600, n) : VISIT_PASS_TTL;
}

/** A site refusal of the visit itself (blocked, no house, the tutorial): the visit cannot go on. */
export function visitRefused(err) {
  return /^groddle_home_/.test(String(err?.code || ''));
}

/**
 * R31 (#522): keeps a visitor's pass to the home they visit good for the realtime server. The
 * site signs a pass for PASS_TTL (30 minutes) and the server keeps it only for the socket it came
 * on (homes.go disconnected), so after a reconnect, or a walk out of the house past its expiry,
 * the server refused the rejoin (homes.go gate: home_private) and the old pass sent again ("homes":
 * expired), and kept the visitor on their last street: every yard verb was then "You need to be
 * on their home street to do that." Ours (Glitch had no pass: pols_canEnter read the owner's
 * location directly): a fresh pass is fetched from the same site route as the visit (fetchView,
 * groddle/v1/homes/<id>) before the old one runs out, and whenever the server refuses one.
 *
 * fetchView(owner) -> normalized view; onView(owner, view) sends its pass; onGone(owner, err) for
 * a site refusal of the visit; onLost(owner) once after VISIT_PASS_TRIES asks the server never took.
 */
/**
 * G1018: the realtime server's let-in proofs (homes.go insideProof: home_let_in, home_open,
 * home_inside, home_pass_ok "inside" and "insideApt"), by owner and place, which the game hands the
 * site (?in=) so it sends the house and back yard (a house proof) or the apartment (an apartment
 * proof, js/apartment.js) to someone the owner let in there. One store for every feature that reads a
 * home (neighbours-mp, yard-verbs-mp, home-machines, home-street-mp). A proof says when it runs
 * out; a stale one is dropped.
 */
const insideProofs = new Map();
/** The two places a let-in proof names (homes.go placeHouse, placeApartment; the site's Neighbours::PLACE_*). */
export const INSIDE_HOUSE = 'house';
export const INSIDE_APARTMENT = 'apartment';
/** The owner's treehouse (js/treehouse.js; homes.go placeTreehouse, 2026-12-06): a knock at its door lets you in there only. */
export const INSIDE_TREEHOUSE = 'treehouse';
// R99: and a second apartment's, treehouse's or a model home's own name (apartment:1); the house where none is named, '' for no home.
const insidePlace = (place) => keyPlace(place);
const proofKeys = (id) => [...insideProofs.keys()].filter((k) => k.startsWith(`${id}:`));

/** Keeps a let-in proof for owner (anything not shaped like one is ignored). */
export function rememberInside(owner, proof, now = Date.now()) {
  const id = positiveId(owner);
  const token = typeof proof === 'string' ? proof : '';
  if (!id || token.length > 1024 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return false;
  let exp = 0;
  let at = INSIDE_HOUSE;
  try {
    const body = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(body + '='.repeat((4 - (body.length % 4)) % 4)));
    exp = Number(claims?.exp) || 0;
    // The place it lets you into (homes.go insideProof "at"): the house's, the apartment's or the treehouse's. None: the house's.
    // One this game does not know is dropped: it opens nothing here, least of all the house.
    at = insidePlace(claims?.at);
  } catch { /* not a proof */ }
  if (!at || exp * 1000 <= now) return false;
  insideProofs.set(`${id}:${at}`, { token, until: exp * 1000 });
  return true;
}

/**
 * The let-in proof held for owner now, or ''. A proof that ran out is kept (never used) until a fresh
 * one replaces it or forgetInside, so the visit pass keeper still knows to ask for a new one (#934).
 */
export function insideProof(owner, now = Date.now(), place = INSIDE_HOUSE) {
  const id = positiveId(owner);
  const p = id ? insideProofs.get(`${id}:${insidePlace(place)}`) : null;
  return p && p.until > now ? p.token : '';
}

/**
 * #934 (R31): when the soonest of owner's let-in proofs runs out (ms), or 0 with none held. One that
 * already ran out still counts: it is the one the keeper must replace.
 */
export function insideProofUntil(owner) {
  const id = positiveId(owner);
  if (!id) return 0;
  const untils = proofKeys(id).map((k) => insideProofs.get(k)?.until || 0).filter((u) => u > 0);
  return untils.length ? Math.min(...untils) : 0;
}

/** Forgets owner's let-in proof for `place` (or every place when `place` is empty, e.g. owner went offline). */
export function forgetInside(owner, place = '') {
  const id = positiveId(owner);
  if (!id) return;
  if (place) {
    const p = insidePlace(place);
    if (p) insideProofs.delete(`${id}:${p}`);
    return;
  }
  for (const k of proofKeys(id)) insideProofs.delete(k);
}

/** The mark of a visit answer that says you may be in that kind of home: insideApartment, insideTreehouse, insideModel. */
const insideFlag = (kind) => `inside${kind[0].toUpperCase()}${kind.slice(1)}`;

/**
 * #934 (R31): whether a fresh read of a home (normalizeHomeView) lost a place the shown one had: the house
 * (`inside`) or the further home it is at (`insideApartment`, ..). Only being walked out (home_out) takes those away; a read
 * without a live let-in proof must not.
 */
export function lostInside(shown, read) {
  return ['inside', ...ROOM_KINDS.map(insideFlag)].some((k) => shown?.[k] === true && read?.[k] !== true);
}

/** `in=<proof>` for a site query, joined with `sep` ('?' or '&'), or ''; `place` the proof's place (#1258: the treehouse's, the apartment's). */
export function insideQuery(owner, sep = '?', now = Date.now(), place = INSIDE_HOUSE) {
  const token = insideProof(owner, now, place);
  return token ? `${sep}in=${encodeURIComponent(token)}` : '';
}

export function createVisitPassKeeper({ fetchView, onView, onResend = () => false, onGone = () => {}, onLost = () => {}, now = () => Date.now() } = {}) {
  let owner = 0;
  // #934: the let-in proof the pass was last sent again for (its end), the sends for it, and when.
  let proofFor = 0;
  let proofTries = 0;
  let proofAt = -Infinity;
  let at = 0;
  let ttlMs = 0;
  let triedAt = -Infinity;
  let tries = 0;
  let busy = false;
  let lost = false;
  let gen = 0;

  const renewAt = () => at + Math.max(ttlMs / 2, ttlMs - VISIT_PASS_EARLY_MS);
  const fresh = () => owner > 0 && ttlMs > 0 && now() < renewAt();

  async function renew() {
    if (!owner || busy || lost || now() - triedAt < VISIT_PASS_RETRY_MS) return false;
    const id = owner;
    const g = gen;
    if (tries >= VISIT_PASS_TRIES) {
      lost = true;
      onLost(id);
      return false;
    }
    busy = true;
    triedAt = now();
    tries += 1;
    try {
      const view = await fetchView(id);
      if (g !== gen || !view?.pass) return false;
      at = now();
      ttlMs = visitPassTtl(view.passTtl) * 1000;
      onView(id, view);
      return true;
    } catch (err) {
      if (g === gen && visitRefused(err)) {
        owner = 0;
        gen += 1;
        onGone(id, err);
      }
      return false;
    } finally {
      busy = false;
    }
  }

  /**
   * #934 (R31): a let-in proof about to run out (or run out) gets a fresh one while the visitor is
   * still let in: the pass sent again (onResend; the server answers home_pass_ok "inside"), else a new
   * pass from the site, whose sending does the same. Each proof is asked for at most VISIT_PASS_TRIES
   * times, VISIT_PASS_RETRY_MS apart: a server that no longer lets you in sends none, and nothing is asked
   * after that.
   */
  function askProof() {
    const until = insideProofUntil(owner);
    if (!until || now() < until - INSIDE_PROOF_EARLY_MS) return;
    if (until !== proofFor) {
      proofFor = until;
      proofTries = 0;
      proofAt = -Infinity;
    }
    if (proofTries >= VISIT_PASS_TRIES || now() - proofAt < VISIT_PASS_RETRY_MS) return;
    proofTries += 1;
    proofAt = now();
    if (!onResend(owner)) renew();
  }

  return {
    /** A visit begins with the pass in its view. */
    start(id, view) {
      owner = positiveId(id) || 0;
      at = now();
      ttlMs = view?.pass ? visitPassTtl(view.passTtl) * 1000 : 0;
      triedAt = -Infinity;
      tries = 0;
      lost = false;
      gen += 1;
    },
    /** The visit is over: nothing more is asked. */
    stop() {
      owner = 0;
      gen += 1;
    },
    get owner() { return owner; },
    /** The pass is good for a while yet (sending it again will do). */
    get fresh() { return fresh(); },
    get lost() { return lost; },
    renew,
    /** Every frame of a visit: renew before the pass runs out, and the let-in proof before it does (#934). */
    tick() {
      if (!owner) return;
      if (ttlMs > 0 && !fresh()) renew();
      else askProof();
    },
    /** The server took a pass (home_pass_ok). */
    accepted() {
      tries = 0;
    },
    /**
     * The server refused: "home_private" (no live pass for the street asked) is answered with the
     * same pass while it is fresh, else a new one; "homes" (the pass itself refused) with a new one.
     */
    refused(code) {
      if (!owner) return 'none';
      if (code === 'home_private' && fresh() && tries === 0) return 'resend';
      renew();
      return 'renew';
    },
  };
}

/** The owner's house from a visit answer ({ chassis, config, facingRight }), or null when the site sent none. */
function visitHouse(house) {
  if (!house || typeof house !== 'object' || typeof house.chassis !== 'string' || !/^[a-z]{1,24}$/.test(house.chassis)) return null;
  const config = {};
  if (house.config && typeof house.config === 'object' && !Array.isArray(house.config)) {
    for (const [part, choice] of Object.entries(house.config).slice(0, 16)) if (/^[a-z]{1,24}$/.test(part) && Number.isInteger(choice)) config[part] = choice;
  }
  return { chassis: house.chassis, config, facingRight: house.facingRight === true };
}

/**
 * Austin 2026-12-04/05: the owner's Quarter lot's house when it is their picked house style (Customize your
 * house; { street, lot, sprite }: src/Quarter.php lotHouse, from the site's own claims and its home_house), or null.
 * The sprite must be the one that lot stands as (quarter.js lotHouseOf): no other house is drawn.
 * #1026: while the owner hides their name on the lot's sign, a visitor gets the sprite alone ({ sprite }, no
 * street or number: Quarter::lotHouse), drawn when it is a house some lot stands as (lot-houses.js).
 */
export function visitLotHouse(row) {
  if (row && typeof row === 'object' && !('street' in row) && !('lot' in row)) {
    return isLotHouseSprite(row.sprite) ? { sprite: row.sprite } : null;
  }
  const street = typeof row?.street === 'string' ? row.street : '';
  const lot = Number(row?.lot);
  const sprite = Number.isInteger(lot) ? lotHouseOf(street, lot) : '';
  return sprite && sprite === row?.sprite ? { street: blockOf(street).tsid, lot, sprite } : null;
}

/** The owner's treehouse or model home lot in a visit answer ({ street, lot, style }), checked, or null. PURE. */
function visitHomeLot(row) {
  const lot = Number(row?.lot);
  const street = typeof row?.street === 'string' && /^G[A-Z0-9]{8,23}$/.test(row.street) ? row.street : '';
  return street && Number.isInteger(lot) && lot > 0 ? { street, lot, style: typeof row.style === 'string' ? row.style.slice(0, 8) : '' } : null;
}

/**
 * The site's visit answer, checked: null unless it names an owner with a home. An owner who hides their
 * name at the door the visit came by (Neighbours::home `via`, Austin 2026-12-01) comes with none: `hidden`.
 */
/**
 * R99: the site's visit answer as one place's door shows it: of a second apartment or treehouse (`place`
 * 'apartment:1') its room is what the visit's apartment (treehouse) is, and whether you may be inside it; a model
 * home's (`model:1`) is the visit's `model`. The rooms of the others leave this copy either way. PURE.
 */
export function homeAnswerAt(answer, place = '') {
  if (!answer || typeof answer !== 'object') return answer;
  const all = answer.homes && typeof answer.homes === 'object' && !Array.isArray(answer.homes) ? answer.homes : {};
  const homes = { ...all };
  for (const kind of ROOM_KINDS) delete homes[HOME_KINDS[kind].savedRooms];
  const at = readPlaceName(place);
  if (!at?.room) return { ...answer, homes };
  const rooms = all[HOME_KINDS[at.kind].savedRooms];
  const row = (Array.isArray(answer.rooms) ? answer.rooms : []).find((r) => r?.at === placeName(at.kind, at.room)) || null;
  const room = row && rooms && typeof rooms === 'object' ? rooms[at.room] : null;
  delete homes[at.kind];
  if (room && typeof room === 'object') homes[at.kind] = room;
  return { ...answer, homes, [at.kind]: row, [insideFlag(at.kind)]: Boolean(row) };
}

export function normalizeHomeView(raw, place = '') {
  const answer = homeAnswerAt(raw, place);
  const owner = positiveId(answer?.owner?.id);
  const hidden = answer?.owner?.hidden === true;
  const name = hidden ? '' : String(answer?.owner?.name || '').trim().slice(0, 40);
  if (!owner || (!name && !hidden) || answer?.home?.owned !== true) return null;
  const style = ['meadow', 'firebog', 'uralia'].includes(answer.home.style) ? answer.home.style : 'meadow';
  return {
    // The Staff plaque (js/staff-plaque.js): the site marks an administrator owner, a hidden name or not.
    owner: { ...(hidden ? { id: owner, name, hidden } : { id: owner, name }), ...(answer.owner.staff === true ? { staff: true } : {}) },
    // #682 (G796): the owner's house as their save holds it (Neighbours::homeHouse), checked for shape
    // here and normalized against the art by visitorHomeState; without it a visitor saw the house the
    // owner's region style moved to. Glitch drew the owner's own chassis config (inc_homes.js 2478-2501).
    home: { owned: true, style, house: visitHouse(answer.home.house), lotHouse: visitLotHouse(answer.home.lotHouse) },
    homes: answer.homes && typeof answer.homes === 'object' && !Array.isArray(answer.homes) ? answer.homes : {},
    // I772: a key opens one home: `key` is one to the place the visit is at when that is a treehouse or a model home, else to the
    // house, and `aptKey` one to its apartment (Neighbours::visit keys; a site from before says key and aptKey).
    ...keysHere(answer, readPlaceName(place)),
    // G1018: whether this answer shows the house and back yard (Neighbours::forVisitor): the owner, a
    // key-holder, or someone let in. A site from before it sends no `inside` and shows everything.
    inside: answer.inside !== false,
    // G1018: the back yard's rocks, nodes and Patches take verbs for this viewer (a site that knows G1018
    // and lets them in): yard-verbs-mp-feature draws them to use, and the scene leaves out its stills.
    backYardLive: answer.inside === true,
    // The owner's apartment (js/apartment.js): shown only to its owner or one let in at its door (Neighbours::forVisitor).
    insideApartment: answer.insideApartment === true,
    // The owner's treehouse (js/treehouse.js, 2026-12-06): its room (homes.treehouse) and where it stands, shown
    // only to its owner, a key-holder of the house or one let in at its door (Neighbours::forVisitor).
    insideTreehouse: answer.insideTreehouse === true,
    treehouse: visitHomeLot(answer.treehouse),
    // The model home the visit is at (place 'model:1'): its room (homes.model) and where it stands.
    insideModel: answer.insideModel === true,
    model: visitHomeLot(answer.model),
    // #2071: an extra Quarter lot house the visit is at (place 'lot:1'): its room (homes.lot) and where it stands.
    insideLot: answer.insideLot === true,
    lot: visitHomeLot(answer.lot),
    // Which of the owner's further homes this answer was read for ('model:1'), '' for none.
    at: placeName(readPlaceName(place)?.kind, readPlaceName(place)?.room),
    // Place doors (ours, 2026-12-13): each place's door setting (PlaceAccess), 'knock' where none came.
    access: normalizePlaceAccess({ access: answer.access })?.access || Object.fromEntries(PLACE_ACCESS_PLACES.map((p) => [p, 'knock'])),
    pass: typeof answer.pass?.token === 'string' && answer.pass.token ? answer.pass.token : '',
    // R31 (#522): how long the site said the pass is good for (Neighbours::PASS_TTL), in seconds.
    passTtl: typeof answer.pass?.token === 'string' && answer.pass.token ? visitPassTtl(answer.pass.expiresIn) : 0,
    random: answer.random === true,
    // The owner's Garden Gnomes where they stand (Neighbours::gnomeRows; features/garden-gnome-feature.js draws them).
    gnomes: normalizeVisitGnomes(answer.gnomes),
    // #697: the owner's placed Giant Icons where they stand (Neighbours::iconRows; features/giant-icons-feature.js draws them).
    icons: normalizeVisitIcons(answer.icons),
    // G1190: what the owner keeps in their own save in the house and on the Tower floors (Neighbours::stackRows).
    stacks: normalizeOwnerStacks(answer.stacks),
    // Slice 2: the owner's Butler as it looks (Neighbours::butlerView), or null; `info` is its owner's leave info line (141 characters, bag_butler.js 3419).
    // #1373: packagesFull / messagesFull reflect ButlerParcels::room() so full verbs grey out on arrival.
    butler: answer.butler?.owned === true ? {
      owned: true,
      name: String(answer.butler.name || '').slice(0, 19),
      parts: answer.butler.parts && typeof answer.butler.parts === 'object' ? answer.butler.parts : {},
      post: Number.isFinite(Number(answer.butler.post)) && answer.butler.post !== null ? Math.round(Number(answer.butler.post)) : null,
      info: typeof answer.butler.info === 'string' ? answer.butler.info.slice(0, 141) : '',
      ...(answer.butler.packagesFull === true ? { packagesFull: true } : {}),
      ...(answer.butler.messagesFull === true ? { messagesFull: true } : {}),
    } : null,
  };
}

/**
 * G1190: the owner's own stacks a visitor sees in their house (with its back yard) and on their
 * Tower floors (the site's Neighbours::stackRows, read from the owner's save). In Glitch the house
 * and Tower were locations like the street, so what lay there was in sight of anyone inside
 * (takeable.js 157-213); a stack the owner set on furniture there was locked to the owner,
 * house_lock (takeable.js 33-36, 179-198), and Pick up said "You are not allowed to pick this up."
 * (takeable.js:34). What the owner's save keeps there is what they set down in Decoration Mode
 * and what they dropped before G1190 (a plain drop there is everyone's now, drops-mp-feature):
 * both are shown, locked to the owner, and so is what they set down on their home street (2026-12-30). Ours: the second were not locked in the original (left on
 * the floor they were anyone's), but they live in the owner's save, which no visitor's pickup moves.
 */
export const OWNER_STACK_PREFIX = 'home-own-';
export const OWNER_STACK_TEXT = Object.freeze({
  locked: 'You are not allowed to pick this up.', // takeable.js:34
  giftBox: 'Only the person who set it down can pick it up.', // ours (#1073, Austin 2026-12-07)
});

/**
 * Why a visitor's Pick up is greyed on a stack the owner keeps in their house: a wrapped Gift Box says whose it is
 * (#1073, Austin 2026-12-07: only the person who set it down picks it up), anything else takeable.js's line.
 */
export function ownerStackLock(classTsid) {
  return classTsid === GIFT_WRAPPED ? OWNER_STACK_TEXT.giftBox : OWNER_STACK_TEXT.locked;
}

/** The site's rows, checked: [{ id, place: 'street' | 'house' | 'house:<1|2>' | 'tower:<n>', c, n, x, y, on?, t? }] (t: a Book's key). */
export function normalizeOwnerStacks(rows) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const r of rows) {
    const id = String(r?.id ?? '');
    const c = String(r?.c ?? '');
    const n = Math.floor(Number(r?.n));
    const x = Number(r?.x);
    const y = Number(r?.y);
    const place = String(r?.place ?? '');
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || !/^[a-z0-9_]{1,64}$/.test(c) || !(n >= 1 && n <= 9999) || !Number.isFinite(x) || !Number.isFinite(y) || !(place === 'street' || /^tower:[0-9]$/.test(place) || isHousePlace(place))) continue;
    // A Book's key (Austin 2026-12-12: the site's Neighbours::stackRows sends it, as a Book travels), so a
    // visitor sees its cover and reads it (features/hall-books-feature.js reads its words from the site).
    const t = n === 1 && c === 'book' && r?.t != null ? cleanCopyTag(c, r.t) : null;
    const rot = Number.isInteger(r?.rot) && r.rot >= -90 && r.rot <= 90 && r.rot !== 0 ? r.rot : 0;
    const flip = r?.flip === true;
    const band = r?.band === 'bookshelf' || r?.band === 'chair' || r?.band === 'front' ? r.band : '';
    out.push({
      id,
      place,
      c,
      n,
      x: Math.round(x),
      y: Math.round(y),
      ...(Number.isInteger(r?.on) && r.on > 0 ? { on: r.on } : {}),
      ...(rot ? { rot } : {}),
      ...(flip ? { flip: true } : {}),
      ...(band ? { band } : {}),
      ...(r?.float === true ? { float: true } : {}),
      ...(t != null ? { t } : {}),
    });
    // The site's STACKS_MAX (1000) for each of 14 places: the home street, the house's 3 floors and the Tower's 10.
    if (out.length >= 14000) break;
  }
  return out;
}

/** Whether a dropped stack drawn here is one of the owner's own a visitor only sees. */
export function isOwnerStackId(id) {
  return String(id || '').startsWith(OWNER_STACK_PREFIX);
}

/**
 * The owner's stacks for one room of a visit, as game.js draws a dropped stack (spawnDroppedItemStack):
 * room 'interior' (floor 0: x from the house's left end, drawn from roomX; an upper floor, R5: its
 * own x) or 'tower' (floor: the floor's own x).
 */
export function ownerStacksFor(view, room, { floor = 0, roomX = 0, tsid = '' } = {}) {
  const upper = room === 'interior' ? houseFloorOf(floor) : 0;
  const place = room === 'interior' ? housePlace(upper) : room === 'tower' ? `tower:${towerFloorOf(floor)}` : room === 'street' ? 'street' : '';
  if (!place) return [];
  const owner = positiveId(view?.owner?.id);
  const name = String(view?.owner?.name || 'Someone');
  const dx = room === 'interior' && !upper ? Math.round(Number(roomX) || 0) : 0;
  return (Array.isArray(view?.stacks) ? view.stacks : []).filter((r) => r.place === place).map((r) => ({
    id: `${OWNER_STACK_PREFIX}${owner}-${r.id}`,
    streetTsid: String(tsid || ''),
    classTsid: r.c,
    count: r.n,
    x: r.x + dx,
    y: r.y,
    // R57: on a piece of the owner's (a shelf, a table) it keeps its height there; every other stack
    // settles onto the floor under it (game.js restingStackY).
    ...(r.on != null ? { on: r.on } : {}),
    ...(Number.isInteger(r.rot) && r.rot !== 0 ? { rot: r.rot } : {}),
    ...(r.flip === true ? { flip: true } : {}),
    ...(r.band ? { band: r.band } : {}),
    ...(r.float === true ? { float: true } : {}),
    ...(r.t != null ? { t: r.t, tags: [r.t] } : {}),
    droppedAt: 0,
    ownerLocked: true,
    subtitle: `${DROP_TEXT.by(name)} · ${r.n} in this pile`,
  }));
}

/**
 * The keyring answer, checked. `exact` (I772): the site lists each key by its home (`homeKeys`) and your homes with
 * their addresses (`homes`), so `given`, `received` and `homes` name each home; from a site before that a key is
 * its kind's.
 */
export function normalizeKeys(answer) {
  const rows = (list) => (Array.isArray(list) ? list : [])
    .map((r) => ({ id: positiveId(r?.id), name: String(r?.name || '').slice(0, 40), at: typeof r?.at === 'string' ? r.at : '', ...cleanHome(r) }))
    .filter((r) => r.id && r.name && r.place);
  const exact = Boolean(answer?.homeKeys && typeof answer.homeKeys === 'object' && Array.isArray(answer.homes));
  const from = exact ? answer.homeKeys : answer;
  return {
    exact,
    homes: exact ? answer.homes.filter((h) => h && typeof h === 'object' && (h.place === 'house' || readPlaceName(h.place))).map(cleanHome) : [],
    given: rows(from?.given),
    received: rows(from?.received),
    houseLimit: positiveId(answer?.houseLimit) || 100,
    playerLimit: positiveId(answer?.playerLimit) || 100,
    hasHouse: answer?.hasHouse === true,
    // Apartment keys: the keyring offers the apartment's only to one who holds an apartment.
    hasApartment: answer?.hasApartment === true,
  };
}

/** What a key's place is called where the site or server knows kinds only: the house's key opened every treehouse, and none a model home (''). */
const OLD_KEY_PLACE = Object.freeze({ house: 'house', apartment: 'apartment', treehouse: 'house' });
const oldKeyPlace = (place) => OLD_KEY_PLACE[homeKind(place)] || '';

/** Whether the keyring says I hold a key to that home of owner's ('house', 'apartment:1'). */
export function holdsKeyFrom(keys, ownerId, place = 'house') {
  const want = keys?.exact ? keyPlace(place) : oldKeyPlace(place);
  return Boolean(want && keys?.received?.some((r) => r.id === positiveId(ownerId) && keyPlace(r.place) === want));
}

/** The rooms of a visit that are the house's to open: its street, its floors, the Tower. */
const HOUSE_ROOMS = Object.freeze(['', 'street', 'interior', 'tower', 'apartment']);

/** The homes whose keys a visit's `key` and `aptKey` are: a treehouse's (a model home's) at one, else the house's, '' where there is no such home; its apartment's. */
export function visitKeyPlaces(visit) {
  const { roomNo = 0 } = visit || {};
  const room = visit?.room ?? '';
  return { key: HOUSE_ROOMS.includes(room) ? 'house' : placeName(room, roomNo), aptKey: placeName('apartment', room === 'apartment' ? roomNo : 0) };
}

/** `key` and `aptKey` for the place `at` ({ kind, room } or null) out of an answer: its `keys` (home by home, I772), else its own two. */
function keysHere(answer, at) {
  if (!Array.isArray(answer?.keys)) return { key: answer?.key === true, aptKey: answer?.aptKey === true };
  const want = visitKeyPlaces({ room: at?.kind, roomNo: at?.room });
  return { key: answer.keys.includes(want.key), aptKey: answer.keys.includes(want.aptKey) };
}

/** What the realtime server's home_pass_ok says of the keys to where `visit` is: { key, aptKey }. */
export const passKeys = (msg, visit) => keysHere(msg, { kind: visit?.room, room: visit?.roomNo });

/** A key given to me or taken back (msg:home_key): which of the visit's two flags it is ('key', 'aptKey'), '' for another home's. */
export function visitKeyFlag(msg, visit) {
  const want = visitKeyPlaces(visit);
  // A server from before each home had keys names the kind only.
  const place = typeof msg?.place === 'string' ? msg.place : '';
  const at = msg?.at ?? 'house';
  if (!place) return at === 'apartment' ? 'aptKey' : ['house', 'treehouse'].includes(at) ? 'key' : '';
  return Object.keys(want).find((k) => want[k] === place) || '';
}

/** Glitch's roommate warning under a give, by the kind of home. */
export const roommateText = (place) => ({ house: NEIGHBOURS_TEXT.roommate, apartment: NEIGHBOURS_TEXT.roommateApartment, treehouse: NEIGHBOURS_TEXT.roommateTreehouse, model: NEIGHBOURS_TEXT.roommateModel, lot: NEIGHBOURS_TEXT.roommateLot }[homeKind(place)] || '');

/** The keys I gave to one home, newest first. */
export function keysGivenTo(keys, place = 'house') {
  const want = keyPlace(place);
  return want ? (keys?.given || []).filter((r) => keyPlace(r.place) === want) : [];
}

/**
 * Apartment keys (Austin 2026-11-30): THE check for "may this player tend or open this owner's
 * apartment", for anything in the apartment that Glitch kept to the owner and key-holders (its cabinets,
 * bag_cabinet_crap_2_3.js isOwner 88-96; its balcony's gardens, main.js doGardenAction 6513-6518:
 * acl_keys_player_has_key of the place). The owner, or a holder of the apartment's key; with `letIn`
 * (a knock answered at its door) also one let in, for what a let-in visitor may do there (walk in and
 * look). Tending and cabinets pass no `letIn`: in Glitch only a key opened them ("Nacho garden!"), as
 * the site's HomeTending (yard "balcony") and LedgerBoxes check. PURE.
 * `me` and `owner` are player ids; `aptKey` the visit's (Neighbours::visit aptKey, home_pass_ok aptKey).
 */
export function mayOpenApartment({ me = 0, owner = 0, aptKey = false, letIn = false } = {}) {
  const o = positiveId(owner);
  if (!o) return false;
  return positiveId(me) === o || aptKey === true || letIn === true;
}

/**
 * The owner's gardens a waiting tend act is on (src/HomeTending.php yard): the back yard, the apartment balcony,
 * the treehouse's yard (yard "tree", lane treeyard: homes.treehouse.yard), a model home's ("model:1"), or the home
 * street. Null for a yard this game does not know.
 */
export function tendGardensFor(st, yard) {
  if (yard === 'back') return st?.backCult || null;
  // R99 / #1851: each apartment's (balcony or Bog cellar) and treehouse's own ('balcony:1', 'bog_cellar:1'), whichever is shown (homes-feature homeRoomParts).
  const own = readRoomYard(yard);
  if (own) {
    if (typeof st?.roomParts === 'function') return st.roomParts(own.kind, own.room)?.[own.yard === 'bog_cellar' ? 'bog' : 'cult'] || null;
    return own.room ? null : { tree: st?.treeCult, bog_cellar: st?.bogCult, balcony: st?.aptCult }[own.yard] || null;
  }
  return yard === 'street' ? st?.cult || null : null;
}

/**
 * StringUtil.formatTime for the keyring lines (ACLKeyGivenElementUI.as 49,
 * ACLKeyReceivedElementUI.as 69): under 12 hours "not long", else the time
 * in days or hours.
 */
export function keyAge(at, now = Date.now()) {
  const t = Date.parse(String(at || ''));
  const secs = Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / 1000)) : 0;
  if (secs < 43200) return 'not long';
  const days = Math.floor(secs / 86400);
  if (days >= 1) return `${days} day${days === 1 ? '' : 's'}`;
  const hours = Math.floor(secs / 3600);
  return `${hours} hour${hours === 1 ? '' : 's'}`;
}

export const givenLine = (at, now) => `Given a key ${keyAge(at, now)} ago`;
export const receivedLine = (at, now) => `Gave you a key ${keyAge(at, now)} ago`;

/** Buddies you could give a key to: not already holding one to that place. */
export function keyCandidates(buddies = [], keys = null, place = 'house') {
  const held = new Set(keysGivenTo(keys, place).map((r) => r.id));
  return (Array.isArray(buddies) ? buddies : []).filter((b) => positiveId(b?.id) && !held.has(Number(b.id)));
}

/**
 * The visit's door: with a key (or once let in) "Go inside", else "Knock on
 * the door" (the source's walk into the door asked the same,
 * houses_familiar_knock 'start').
 */
export function doorVerbs({ key = false, letIn = false, open = false, ownerName = '' } = {}) {
  // Place doors (ours): an open door (the site shows its inside to anyone) is walked through like a key-holder's.
  if (key || letIn || open) return [{ id: 'enter', label: NEIGHBOURS_TEXT.enterVerb, tooltip: `Into ${houseName(ownerName)}`, enabled: true, reason: '' }];
  return [{ id: 'knock', label: NEIGHBOURS_TEXT.knockVerb, tooltip: `See if ${ownerName || 'they'} will let you in`, enabled: true, reason: '' }];
}

/** The home_out reason, as the visitor reads it. */
/**
 * Austin 2026-12-01: the realtime server's refusal at the door of an owner who hides their name
 * (homes.go knock: its texts name the owner, inc_houses.js 434-462), in the same words without it.
 */
export function hiddenRefusalText(why, text = '') {
  if (why === 'offline') return 'The owner of this location is currently offline'; // inc_houses.js:434
  if (why === 'away') return 'The owner of this location is not at home right now'; // inc_houses.js:441
  if (why === 'asked') return NEIGHBOURS_TEXT.asked('');
  if (why === 'blocked') return NEIGHBOURS_TEXT.blocking('');
  return String(text || NEIGHBOURS_TEXT.failed);
}

export function outText(why, ownerName, place = 'house') {
  // A house is never given up: with no home named, it is the apartment.
  if (why === 'gone') return NEIGHBOURS_TEXT.outGone(ownerName, place === 'house' ? undefined : homeNoun(place));
  if (why === 'locked') return NEIGHBOURS_TEXT.outLocked(ownerName, place);
  return why === 'revoked' ? NEIGHBOURS_TEXT.outRevoked(ownerName, place) : NEIGHBOURS_TEXT.outOwnerLeft(ownerName);
}

// ---------------------------------------------------------------------------
// Slice 2: the owner's Butler for visitors, key-holders tending, the badges
// ---------------------------------------------------------------------------

/**
 * The owner's Butler as a visitor meets it (items/bag_butler.js; the words
 * are include/butler_strings.js 8, 29, 49, 140-172; the choices are
 * leave_package's conversation, bag_butler.js 1114). The site
 * (groddle-afternoon-site src/ButlerParcels.php) and the realtime server
 * (homes_help.go) take what a visitor leaves.
 */
export const VISITOR_BUTLER_CLASS = 'mp_butler';

export const VISITOR_BUTLER_VERBS = Object.freeze({
  talk: Object.freeze({ id: 'mp_butler_talk', label: 'talk to', tooltip: 'Say hello' }),
  // bag_butler.js leave_package 991-1004, leave_message 1146-1158.
  leavePackage: Object.freeze({ id: 'mp_butler_leave_package', label: 'leave package', tooltip: 'Leave a gift for the owner' }),
  leaveMessage: Object.freeze({ id: 'mp_butler_leave_message', label: 'leave message', tooltip: 'Leave a message for the owner' }),
  // bag_butler.js verbs.info 1580-1638 (a visitor's verb): "tell me about...", tooltip "Learn about <owner>".
  info: Object.freeze({ id: 'mp_butler_info', label: 'tell me about...', tooltip: 'Learn about the owner' }),
  // I1253. In verbs.info's answer the owner's name was a link to their card, which had Add to contacts
  // (bag_butler.js 1612, PlayerInfoDialog.as); here it is a row of his menu, in the player menu's words.
  addBuddy: Object.freeze({ id: 'mp_butler_add_buddy' }),
});

export const VISITOR_BUTLER_TEXT = Object.freeze({
  strangerGreeting: (pc, owner) => `Hello, ${pc}. This is ${possessive(owner)} house.`,
  friendGreeting: (pc) => `Welcome, ${pc}.`,
  visitorOwnerHome: ' Please click on me if you need anything.',
  packageGiveSingle: (item, owner) => `Do you want to give this ${item} to ${owner}?`,
  packageGivePlural: (item, owner) => `Do you want to give these ${item} to ${owner}?`,
  yes: 'Of course!',
  keep: "No, I'm keeping it!",
  packageNo: "Oh, you're not leaving a package? Ok.",
  messageNo: "Oh, you're not leaving a message? Ok.",
  packageSuccess: (owner) => `Ok. What would you like me to tell ${owner}?`,
  packageConfirm: (owner) => `I will make sure ${owner} gets this!`,
  messageResponse: 'What is your message?',
  messageSuccess: (owner) => `Thanks! I will let ${owner} know.`,
  packageFail: "Sorry, I can't carry any more packages.",
  messageFail: "Sorry, I can't remember any more messages.",
  packageTypeFail: "Sorry, I'm not equipped to carry that.",
  interactFail: 'The Butler is talking to somebody else right now.',
  thanks: 'Thanks.',
  ok: 'Oh, ok.',
  // Ours: the picker, the box, nothing to give.
  pickTitle: 'Leave a package',
  pickHint: 'Choose something from your pack for the Butler to keep for them.',
  nothingToGive: "You don't have anything the Butler can carry.",
  howMany: 'How many?',
  leave: 'Leave it',
  cancel: 'Cancel',
  send: 'Leave message',
  skip: 'Send without note',
  // Ours: the owner hears at once (the source's Butler IMed an owner away from home).
  // giveGift's line (bag_butler.js accept_gift 1682-1683, butler_strings giftItem).
  giftItem: (item, owner) => `Here is your ${item} from ${owner}. I hope you enjoy it!`,
  // Ours: the save's gift from before waits until the site can take it in (ticket 112).
  giftWaiting: "I'm still holding your last gift for visitors. Ask me again in a little while.",
  parcelArrived: (name, item, message) => (item && message ? `${name} left you a package and a message with your Butler.` : item ? `${name} left you a package with your Butler.` : `${name} left you a message with your Butler.`),
});

/** bag_butler.js:3762 input_max_chars. */
export const BUTLER_MESSAGE_MAX = 431;

/** The site's ids for a real visitor's parcel (homes_help.go: butler- and 16 hex). */
export function isSiteParcel(id) {
  return /^butler-[0-9a-f]{16}$/.test(String(id || ''));
}

/** The site's parcel list (groddle/v1/butler), checked. */
export function normalizeParcels(answer) {
  const out = [];
  for (const p of Array.isArray(answer?.parcels) ? answer.parcels : []) {
    const id = String(p?.id || '');
    const from = positiveId(p?.from?.id);
    if (!isSiteParcel(id) || !from) continue;
    const c = String(p?.item?.c || '');
    const n = Math.floor(Number(p?.item?.n) || 0);
    // G974: a stack carries its copy's own wear and words (ButlerParcels::itemOf r, t).
    let item = /^[a-z0-9_]{1,64}$/.test(c) && n > 0 ? { c, n: Math.min(9999, n), ...stackCopy(p.item, n) } : null;
    // G332: a wrapped Gift Box carries what is inside (ButlerParcels::itemOf).
    if (item && c === 'bag_gift_box_wrapped' && p?.item?.box != null) {
      const box = normalizeParcelBox(p.item.box);
      item = box ? { c, n: 1, box } : null;
      if (!item) continue;
    }
    const text = String(p?.text || '').slice(0, BUTLER_MESSAGE_MAX);
    if (!item && !text) continue;
    out.push({ id, from: { id: from, name: String(p?.from?.name || 'Someone').slice(0, 40) }, item, text, at: Math.max(0, Math.floor(Number(p?.at) || 0)) });
  }
  return out;
}

/**
 * The parcels the Butler does not hold yet, added to its state (js/butler.js
 * shape: packages keyed by the site's id, a package's message `<id>:m` with
 * withPackage, a lone message the site's id), as onLeavePackage +
 * takeMessage would have put them. Returns how many came in.
 */
export function mergeParcels(state, parcels) {
  if (!state || !Array.isArray(state.packages) || !Array.isArray(state.messages)) return 0;
  const held = new Set([...state.packages.map((p) => p.id), ...state.messages.map((m) => m.id)]);
  let added = 0;
  for (const p of parcels) {
    if (held.has(p.id) || held.has(`${p.id}:m`)) continue;
    const from = `p${p.from.id}`;
    if (p.item) state.packages.push({ id: p.id, from, fromName: p.from.name, classTsid: p.item.c, count: p.item.n, ...stackCopy(p.item, p.item.n), ...(p.item.box ? { box: p.item.box } : {}), time: p.at });
    if (p.text) state.messages.push({ id: p.item ? `${p.id}:m` : p.id, from, fromName: p.from.name, text: p.text, time: p.at, withPackage: p.item ? p.id : null });
    added += 1;
  }
  return added;
}

// —— Ticket 112: the owner's gift for visitors and the visit log, kept by the site ——

/** A give's id (the site's ButlerGifts::giftId): bgift- and 16 hex. */
export function butlerGiftOp(rand = Math.random) {
  let hex = '';
  for (let i = 0; i < 16; i++) hex += Math.floor(rand() * 16).toString(16);
  return `bgift-${hex}`;
}

/** The realtime server's id for a visit (homes_help.go visited: bvisit- and 16 hex), the gift's credit. */
export function isButlerVisitOp(id) {
  return /^bvisit-[0-9a-f]{16}$/.test(String(id || ''));
}

/** A stack from the site, with its copy's own wear and words (G974: ButlerGifts::stack r, t). */
function siteStack(value) {
  const c = String(value?.c || '');
  const n = Math.floor(Number(value?.n) || 0);
  return /^[a-z0-9_]{1,64}$/.test(c) && n > 0 ? { c, n: Math.min(9999, n), ...stackCopy(value, n) } : null;
}

/** groddle/v1/butler/stock, checked: { gift: { c, n, r?, t? } | null, legacy, visits: [{ id, name, at }] }. */
export function normalizeButlerStock(answer) {
  const visits = [];
  for (const v of Array.isArray(answer?.visits) ? answer.visits : []) {
    const id = positiveId(v?.id);
    const at = Math.floor(Number(v?.at) || 0);
    if (id && at > 0) visits.push({ id, name: String(v?.name || 'Someone').slice(0, 40), at });
  }
  return { gift: siteStack(answer?.gift), legacy: answer?.legacy === true, visits: visits.slice(0, 200) };
}

/** The site's answer to a give (POST groddle/v1/butler/stock), checked; null when it is no answer. */
export function normalizeGiftAnswer(answer) {
  const status = String(answer?.status || '');
  if (status === 'refused') return { ok: false, why: String(answer?.why || ''), text: String(answer?.text || '') };
  if (status !== 'given' && status !== 'done') return null;
  const op = String(answer?.op || '');
  if (!/^bgift-[0-9a-f]{16}$/.test(op)) return null;
  return { ok: true, op, gave: siteStack(answer?.gave), got: siteStack(answer?.got), gift: siteStack(answer?.gift) };
}

/**
 * The site's stock and visits into the owner's Butler (js/butler.js shape):
 * the gift it holds is the site's (the save keeps a copy to show), unless
 * `keepGift` (a gift from before the stock lived on the site, not taken in
 * yet); each visit is a timestamp under `p<id>` with the visitor's name,
 * as onPlayerEnter kept them, each once. Returns how many visits came in.
 */
export function applyButlerStock(state, stock, { keepGift = false } = {}) {
  if (!state || !stock) return 0;
  if (!keepGift) state.gift = stock.gift ? { classTsid: stock.gift.c, count: stock.gift.n, ...stackCopy(stock.gift, stock.gift.n) } : null;
  if (!state.visitors || typeof state.visitors !== 'object') state.visitors = {};
  if (!state.visitorNames || typeof state.visitorNames !== 'object') state.visitorNames = {};
  let added = 0;
  for (const v of [...stock.visits].reverse()) {
    const key = `p${v.id}`;
    const list = state.visitors[key] || (state.visitors[key] = []);
    if (!list.includes(v.at)) {
      list.push(v.at);
      list.sort((a, b) => a - b);
      if (list.length > 50) list.splice(0, list.length - 50);
      added += 1;
    }
    state.visitorNames[key] = v.name;
  }
  return added;
}

/**
 * The tending a key-holder did on their copy of the owner's gardens, from
 * one plot's state before and after a garden verb (js/garden.js: water sets
 * a dry plot wet, plant clean to seeds, clear dirty to clean, harvest crop to dirty).
 * Growth and drying (tickGarden) are not acts.
 */
export function tendAct(before, after) {
  if (!before || !after) return null;
  // G403: Guano's own mark, as seeds going to shoots is otherwise only growth (js/garden.js fertilizePlot).
  // The act is 'guano': the site's table keeps an act in eight letters (minn.json groddle_home_tending).
  if (after.guanoAt && after.guanoAt !== before.guanoAt) return { act: 'guano', seed: '' };
  if (before.state === 'clean' && after.state === 'seeds' && after.seed) return { act: 'plant', seed: String(after.seed) };
  if (before.state === 'dirty' && after.state === 'clean') return { act: 'clear', seed: '' };
  if (before.state === 'crop' && after.state === 'dirty') return { act: 'harvest', seed: '' };
  // G537: any dry plot takes water, an empty or picked one too (js/garden.js plotNeedsWater); #1093:
  // a wet one again once it has lost an hour (GardenView.as 540-543), so its watering starts over.
  if (after.wet && (!before.wet || (after.wetAt && after.wetAt !== before.wetAt))) return { act: 'water', seed: '' };
  return null;
}

/** A garden's plots as plain data (to compare after a verb). */
export function plotsSnapshot(garden) {
  const out = {};
  for (const [key, plot] of Object.entries(garden?.plots || {})) {
    out[key] = { state: plot?.state || 'clean', seed: plot?.seed || null, wet: plot?.wet === true, ...(plot?.wet === true && Number.isFinite(plot?.wetAt) ? { wetAt: plot.wetAt } : {}), ...(plot?.guanoAt ? { guanoAt: plot.guanoAt } : {}) };
  }
  return out;
}

/**
 * A key-holder's act on the owner's own garden (the owner's game, when it
 * hears of one): the garden grown to the act's time by the game's own
 * tickGarden, then the act's change, as the site recorded it
 * (src/HomeTending.php applyAct).
 */
export function applyTendAct(garden, act, tick = null) {
  const plot = garden?.plots?.[act?.plot];
  if (!plot) return false;
  const at = Number(act.at) || Date.now();
  if (typeof tick === 'function') tick(garden, at);
  if (act.act === 'water') {
    wetPlot(plot, at);
    return true;
  }
  if (act.act === 'guano') {
    const seed = SEED_CATALOG[plot.seed];
    if (!seed) return false;
    applyFertilizer(plot, seed, at);
    plot.guanoAt = at;
    return true;
  }
  if (!['plant', 'clear', 'harvest'].includes(act.act)) return false;
  // include/garden.js 553: picking ends the fertilizer with the crop.
  if (act.act !== 'clear' && (plot.fertilized || plot.guanoAt)) {
    plot.fertilized = false;
    plot.guanoAt = null;
  }
  if (act.act === 'plant') {
    // The key-holder's seed goes in on today's garden clock, as the owner's own would (sowPlot).
    sowPlot(plot, String(act.seed || '') || null, at, 1);
    // G777: a public plot keeps its planter for the minute after it ripens (include/garden.js 384).
    const planter = positiveId(act.from?.id);
    if (act.yard === 'street' && planter) plot.planter = planter;
    return true;
  }
  // include/garden.js 551: the pick ends the planter's claim.
  delete plot.planter;
  delete plot.ripeAt;
  plot.state = act.act === 'clear' ? 'clean' : 'dirty';
  plot.seed = null;
  plot.stageStartedAt = at;
  plot.growthMs = 0;
  return true;
}

/** A tended garden's yard (HomeTending.php, `y` in the realtime server's home_tended); none named is the street. Null: a yard this game does not know. */
function tendYard(a) {
  const yard = String(a?.yard ?? a?.y ?? 'street');
  return yard === 'street' || yard === 'back' || readRoomYard(yard) ? yard : null;
}

/**
 * The site's waiting acts (groddle/v1/homes/tending), checked. An act in a yard this game does not know is left
 * out, never put on the street's garden of the same number: its id is not named as applied, so it waits on the site.
 */
export function normalizeTendActs(list, from = null) {
  return (Array.isArray(list) ? list : []).map((a) => ({
    id: String(a?.id || ''),
    // The realtime server's home_tended names who tended once for all its acts (homes_help.go).
    from: { id: positiveId(a?.from?.id ?? from?.id), name: String(a?.from?.name || from?.name || 'Someone').slice(0, 40) },
    // The apartment's gardens too ("balcony", a Bog apartment's "bog_cellar": apartment keys), and the
    // treehouse yard's ("tree": its own keys, as the treehouse's door).
    yard: tendYard(a),
    garden: String(a?.garden || a?.g || ''),
    plot: String(a?.plot || a?.p || ''),
    act: String(a?.act || a?.a || ''),
    seed: String(a?.seed || a?.s || ''),
    at: Math.floor(Number(a?.at) || 0),
  })).filter((a) => a.yard && a.garden && /^\d{1,2}-\d{1,2}$/.test(a.plot) && ['water', 'plant', 'clear', 'harvest', 'guano'].includes(a.act));
}

/** What the owner reads when a friend tended their gardens (ours). */
export function tendedText(name, acts) {
  const kinds = new Set(acts.map((a) => a.act));
  const what = kinds.has('water') && kinds.size === 1 ? 'watered your garden'
    : kinds.has('plant') && kinds.size === 1 ? 'planted seeds in your garden'
      : kinds.has('harvest') && kinds.size === 1 ? 'harvested your garden'
        : kinds.has('clear') && kinds.size === 1 ? 'cleared a plot in your garden'
          : kinds.has('guano') && kinds.size === 1 ? 'fertilized your garden'
            : 'tended your garden';
  return `${name} ${what}.`;
}

/**
 * The quest and badge counters a visitor's help earns. The source declares
 * them but never counts three of them (quests/good_neighbor.js
 * neighbors_resources_tended, quests/neighbor_gifts.js give_bag_butler,
 * quests/water_neighbor_garden.js water_garden_for_others): reimagined, they
 * count what the quest text says. herb_seeds_planted_for_others is the
 * source's own (include/garden.js:394-396: each herb seed planted in a
 * garden that is not yours).
 */
export const NEIGHBOUR_COUNTERS = Object.freeze({
  tended: 'neighbors_resources_tended',
  gifts: 'give_bag_butler',
  watered: 'water_garden_for_others',
  herbs: 'herb_seeds_planted_for_others',
});

/**
 * The counters one site-confirmed tend call earns: every plot tended
 * (neighbors_resources_tended, reimagined: "Tend 11 Resources"), each
 * garden watered once a visit (water_garden_for_others, reimagined: "Water 5
 * gardens that aren't yours"), each herb seed planted (the source's).
 * `wateredThisVisit` is a Set of '<yard>:<garden>' the visit already counted.
 */
export function tendCounters(acts, { herbGardens = new Set(), wateredThisVisit = new Set() } = {}) {
  const out = [];
  for (const a of acts) {
    out.push([NEIGHBOUR_COUNTERS.tended, 1]);
    const bed = `${a.yard}:${a.garden}`;
    if (a.act === 'water' && !wateredThisVisit.has(bed)) {
      wateredThisVisit.add(bed);
      out.push([NEIGHBOUR_COUNTERS.watered, 1]);
    }
    if (a.act === 'plant' && herbGardens.has(bed) && /^herb_seed_/.test(a.seed)) out.push([NEIGHBOUR_COUNTERS.herbs, 1]);
  }
  return out;
}

/**
 * give_bag_butler, reimagined ("Leave 5 gifts of at least one item to the
 * butlers of 5 different neighbors"): a package counts once per owner.
 * Returns the new list of owners gifted and whether this one counted.
 */
export function noteGift(gifted, ownerId) {
  const id = positiveId(ownerId);
  const list = Array.isArray(gifted) ? gifted.filter((x) => positiveId(x)).slice(-64) : [];
  if (!id || list.includes(id)) return { gifted: list, counted: false };
  return { gifted: [...list, id].slice(-64), counted: true };
}

/**
 * Report 128: the quest whose gift counter noteGift feeds, and the owners that count for it now. A
 * neighbour counts once from when the quest starts, so only the owners it has counted stay on the
 * list: they are the newest `counted` (each one counted adds one). `counted` is the held quest's
 * progress, null when it is not held. A save whose list predates the quest (it kept owners for
 * life, so a neighbour given to before accepting never counted) comes right the same way.
 */
export const GIFT_QUEST = 'neighbor_gifts';

export function giftedThisQuest(gifted, counted) {
  const list = Array.isArray(gifted) ? gifted.filter((x) => positiveId(x)) : [];
  const n = Math.max(0, Math.floor(Number(counted) || 0));
  return n ? list.slice(-n) : [];
}

/** locations/home.js:59-64: the badge counters a hosted party earns the owner. */
export function hostedCounters(msg) {
  const out = [];
  if (msg?.three) out.push('hosted_party:three');
  if (msg?.seventeen) out.push('hosted_party:seventeen');
  return out;
}

/**
 * The slice the feature keeps in the save (tending applied, owners gifted, the neighbour counters).
 * tended: the ids of the site's waiting acts this save has applied (takeFreshTendActs). It holds
 * only ids the site still lists, so it is never longer than the site lets wait (HomeTending.php
 * WAITING_MAX 200, plus one call's 8); TENDED_KEEP is a bound above that, never a window that lets
 * an applied act fall off while it still waits.
 */
export const TENDED_KEEP = 256;

/**
 * The site's waiting acts (oldest first, every act still waiting) against the ids the save has
 * applied: the acts not yet applied, and the applied list to keep once they are. An applied act
 * stays on the site until the stored save names it (HomeTending.php waiting), so every id the site
 * no longer lists is gone for good and drops off; every id it still lists stays, so no act is ever
 * applied twice. (Before, the list kept the newest 64 of up to 200 waiting: past 64 the oldest
 * acts were applied again, and a replayed plant turned a ripe crop back into seeds.)
 * Call with the site's answers in the order they were asked (the feature asks one at a time).
 */
export function takeFreshTendActs(acts, tended) {
  const done = new Set(Array.isArray(tended) ? tended : []);
  const fresh = [];
  const ids = [];
  const seen = new Set();
  for (const a of Array.isArray(acts) ? acts : []) {
    const id = String(a?.id || '');
    if (!/^tend-[0-9a-f]{16}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (!done.has(id)) fresh.push(a);
  }
  return { fresh, tended: ids };
}

/**
 * G1227 (#644): the loading card's memory of each home visited, per owner and room, as the original
 * kept it per location (location.js getLoadingInfo 3157-3159 pols_visited, players/inc_stats.js
 * street_history: each home street, house and Tower its own location). Kept for the homes most
 * lately visited.
 */
export const HOME_VISITS_KEEP = 120;

/** A visit memory's key: '<owner>:street', '<owner>:interior' or '<owner>:tower:<floor>', or '' for none. */
export function homeVisitKey(owner, room, floor = 0) {
  const o = positiveId(owner);
  if (!o) return '';
  if (room === 'street' || room === 'interior') return `${o}:${room}`;
  return room === 'tower' ? `${o}:tower:${towerFloorOf(floor)}` : '';
}

function normalizeHomeVisits(raw) {
  const rows = [];
  for (const [key, v] of Object.entries(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {})) {
    if (!/^[1-9][0-9]{0,17}:(?:street|interior|tower:[0-9])$/.test(key)) continue;
    const visits = Math.min(1e6, Math.max(0, Math.floor(Number(v?.visits) || 0)));
    const lastAt = Math.max(0, Math.floor(Number(v?.lastAt) || 0));
    if (visits > 0) rows.push([key, { visits, lastAt }]);
  }
  rows.sort((a, b) => b[1].lastAt - a[1].lastAt);
  return Object.fromEntries(rows.slice(0, HOME_VISITS_KEEP));
}

/**
 * The loading card's visit line for one home room (js/exploration.js streetLoadingVisit's shape:
 * firstVisit, visitCount so far, lastVisitMins), read before this entry, which it then counts in
 * `slice.visits` (changed in place).
 */
export function homeVisitSeen(slice, key, now = Date.now()) {
  if (!slice || !key) return null;
  const visits = slice.visits && typeof slice.visits === 'object' ? slice.visits : (slice.visits = {});
  const was = visits[key] || { visits: 0, lastAt: 0 };
  const seen = {
    firstVisit: was.visits === 0,
    visitCount: was.visits,
    lastVisitMins: was.lastAt ? Math.max(0, Math.round((now - was.lastAt) / 60000)) : 0,
  };
  visits[key] = { visits: was.visits + 1, lastAt: now };
  slice.visits = normalizeHomeVisits(visits);
  return seen;
}

export function normalizeNeighboursSlice(slice) {
  const s = slice && typeof slice === 'object' ? slice : {};
  const counts = {};
  for (const name of Object.values(NEIGHBOUR_COUNTERS)) {
    const n = Math.floor(Number(s.counts?.[name]) || 0);
    if (n > 0) counts[name] = Math.min(1e6, n);
  }
  return {
    tended: (Array.isArray(s.tended) ? s.tended : []).filter((id) => /^tend-[0-9a-f]{16}$/.test(String(id))).slice(-TENDED_KEEP),
    gifted: (Array.isArray(s.gifted) ? s.gifted : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(-64),
    /** The neighbour quests' counters so far (the quests themselves are offered once multiplayer quests are). */
    counts,
    /** G1227: each home room visited, for its loading card (homeVisitSeen). */
    visits: normalizeHomeVisits(s.visits),
    /** I861: the Butlers given to and found full during this run of The Good Neighbor (js/butler-rounds.js). */
    butlers: normalizeButlerRounds(s.butlers),
  };
}

// ---------------------------------------------------------------------------
// Place doors (ours, Austin 2026-12-13: "With all of the extra livable spaces, it would be nice if each
// one could be uniquely managed, whether locked or open"). Each of your places (the house, the apartment,
// the treehouse, each model home) has its own door setting, kept by the site (groddle-afternoon-site src/PlaceAccess.php)
// and held to by the realtime server (homes.go accessOf): open (anyone you don't block comes in), knock
// (the default, as every place was: key holders come in, others knock and you choose) or locked (key
// holders only). Set from the Your places window, on each place's card (game.js renderHomePanel).
// ---------------------------------------------------------------------------

/** The settings, in the order the cards show them. */
export const PLACE_ACCESS_STATES = Object.freeze(['open', 'knock', 'locked']);

/** The first home of each kind, which has a door setting by the kind's own name, in the Your places window's order; a further one's is by its number. */
export const PLACE_ACCESS_PLACES = Object.freeze(HOME_KIND_NAMES.filter((kind) => placeOf(kind)));

export const PLACE_ACCESS_TEXT = Object.freeze({
  heading: 'Who can come in',
  group: (place) => `Who can come into your ${place}`,
  open: 'Open',
  knock: 'Knock',
  locked: 'Locked',
  openTip: (place) => `Open: anyone you don't block can come into your ${place}, even while you're away.`,
  knockTip: (place) => `Knock: key holders come into your ${place}. Others knock and you choose.`,
  lockedTip: (place) => `Locked: only key holders can come into your ${place}.`,
  busy: 'Setting your door...',
});

/**
 * PURE: the site's answer ({ access, places }) kept clean: every place's setting ('knock' for anything
 * else) and which places you hold. Null for no answer.
 */
export function normalizePlaceAccess(answer) {
  if (!answer || typeof answer !== 'object') return null;
  const access = {};
  const places = {};
  for (const place of PLACE_ACCESS_PLACES) {
    const v = answer.access?.[place];
    access[place] = PLACE_ACCESS_STATES.includes(v) ? v : 'knock';
    places[place] = answer.places?.[place] === true;
  }
  // R99: each of your other apartments and treehouses, and every model home, has a door of its own (apartment:1).
  for (const place of Object.keys(answer.places && typeof answer.places === 'object' ? answer.places : {})) {
    if (!readPlaceName(place)?.room || answer.places[place] !== true) continue;
    const v = answer.access?.[place];
    access[place] = PLACE_ACCESS_STATES.includes(v) ? v : 'knock';
    places[place] = true;
  }
  return { access, places };
}

/**
 * PURE: the door control for one place's card in the Your places window, or null for a card that has
 * none (a group hall, a place you don't hold, no answer from the site yet): { place, label, options:
 * [{ value, label, tip, on }] }.
 */
export function placeDoorControl(place, state) {
  if (!state || !place || !homeKind(place) || state.places?.[place] !== true) return null;
  const noun = homeNoun(place);
  const now = PLACE_ACCESS_STATES.includes(state.access?.[place]) ? state.access[place] : 'knock';
  return {
    place,
    label: PLACE_ACCESS_TEXT.group(noun),
    options: PLACE_ACCESS_STATES.map((value) => ({ value, label: PLACE_ACCESS_TEXT[value], tip: PLACE_ACCESS_TEXT[`${value}Tip`](noun), on: value === now })),
  };
}

/** PURE: the locked line a visitor reads at a place's door (homes.go homeLockedText); '' for no home. */
export function placeLockedText(place) {
  return { house: NEIGHBOURS_TEXT.houseLocked, apartment: NEIGHBOURS_TEXT.aptLocked, treehouse: NEIGHBOURS_TEXT.treeLocked, model: NEIGHBOURS_TEXT.modelLocked, lot: NEIGHBOURS_TEXT.lotLocked }[homeKind(place)] || '';
}

const escapeAttr = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * PURE: the door control's markup for one place's card (game.js renderHomePanel puts it in the place's row), or
 * '' with none: a radio group of three buttons, the setting in force pressed.
 */
export function placeDoorMarkup(place, state) {
  const c = placeDoorControl(place, state);
  if (!c) return '';
  const opts = c.options.map((o) => `<button type="button" class="home-door-opt${o.on ? ' is-on' : ''}" role="radio" aria-checked="${o.on}" data-door-value="${o.value}" title="${escapeAttr(o.tip)}">${escapeAttr(o.label)}</button>`).join('');
  return `<div class="home-place-door" role="radiogroup" aria-label="${escapeAttr(c.label)}" data-place-door="${c.place}"><span class="home-door-head" aria-hidden="true">${PLACE_ACCESS_TEXT.heading}</span>${opts}</div>`;
}

/**
 * Machines set down on a home street (lane MACHINES, Austin 2026-11-01:
 * "Let owners set an assembled machine down on their street, as the
 * original did."). The pure rules and the copy; the feature is
 * js/features/home-machines-feature.js. In multiplayer the machine lives on
 * the site (groddle-afternoon-site src/HomeMachines.php, its data
 * data/home-machines.json written by tools/build-home-machines.mjs) and the
 * realtime server carries the acts (groddle-afternoon-server
 * home_machines.go); in solo it lives in the feature's slice of the save.
 *
 * What the original did (glitch-GameServerJS, CC0; the four machines share
 * machine_base, fuelmaker.js lines below):
 *
 * - A machine only ever stood in a location: every verb of an assembled
 *   machine is ok_states ["in_location"] and keys_in_pack is empty
 *   (fuelmaker.js 46-660, 1647-1657); the Machine Stand is dropped and the
 *   parts put on it there ("As with all good foundations, once assembled it
 *   cannot be moved.", machine_stand.js:7). The stand could go anywhere but
 *   an instance, never within 200 px of another stand or machine, nor within
 *   70 px of either end of the street (machine_stand.js canDrop 770-788). So
 *   a home street, the house, the Tower and every public street could carry
 *   one. Here: the owner's home street, their house and their Tower's floors,
 *   never a public street (Austin, 2026-11-01: "Machines may stand on the
 *   home street, in the house and in the Tower"); the remake's machines stay
 *   pack tools as well (js/machines.js). In a room the "ends of the street"
 *   are the room's inner walls (home-decor interiorBounds: the house's side
 *   walls 76 px inside each end segment, a Tower floor's elevator side and
 *   far wall), and the 200 px spacing counts only machines in that room
 *   (findCloseStack looks through pc.location.items, player.js 1152-1186:
 *   one location). The house is every floor of it (G1249, #669, Austin
 *   2026-11-24: "as Glitch"): Glitch's house was one location, floors
 *   stacked in it (locations/inc_homes.js homes_add_floor_at 189-219), so a
 *   machine stood on any floor. The ground floor is "house" (HOUSE_<id>, the
 *   room visitors share); an upper floor is "house:1" / "house:2"
 *   (HOUSE_<id>_<floor> on the realtime server; whoever may enter the house
 *   reaches it, R5, G1313),
 *   with the house's walls and x from its own left end.
 *   I1277 (Austin 2026-12-30): the owner's other homes too, as canDrop let any location of theirs: a tower
 *   apartment ("apartment", "apartment:1"), a treehouse ("treehouse") and an extra Quarter house with its
 *   back yard ("lot:1"), js/home-rooms.js placeName. Their room's floor only: not a balcony, a treehouse's
 *   yard or its store, for a machine remembers its x and no floor. So not a Bottletree apartment either,
 *   whose rooms are on several levels, nor an Alakol estate, nor any roof.
 * - Anyone standing there could use it, refuel it and collect what they made
 *   (verbs.use 633-684, refuel 442-558, collect 560-631: no owner check);
 *   only the owner or a key-holder could take it apart (disassemble 322,
 *   fully_disassemble 76, pick up 372: "Only the owner or a keyholder of this
 *   location can disassemble this ..."), with Engineering (59, 316), never
 *   while it ran (canUse 1011-1021), and with a warning when other players'
 *   things were still in it (verifyDisassemble 1568-1581: they are
 *   destroyed). Here "Pick up" puts an assembled one back in the pack whole,
 *   its tank with it, as the remake's machines are pack tools; and
 *   (#781, Austin 2026-11-28: "as Glitch did") it comes apart where it
 *   stands, as Glitch's did (APART below): Disassemble loosens one part,
 *   Pick up takes that part to the pack, and when the last one is off the
 *   assembled Machine Stand stands there, to be taken down (Disassemble) and
 *   picked up on its own; Fully disassemble (Master Exploder) takes every
 *   part off at once.
 * - One job at a time: while it runs nobody else can use it ("Someone else
 *   is using this. N remaining.", use 655-660); the ingredients go in when
 *   the job starts (inc_making.js 306-308), the job takes count * wait_ms +
 *   2200 ms (machine-rooms.js machineJobMs), the tank pays the fuel when it
 *   is done (inc_making.js 760-777, Better/Betterer Blockmaker 20/40% less on
 *   the whole job) and what it made waits in the machine for whoever made it
 *   (setContents 1533-1544, getContentsForPlayer 1160-1172): yours never
 *   expires in your own home, anyone else's after 6 game days
 *   (expireOldContents 1146-1158). You collect yours (collect 560-631);
 *   while yours waits, use is hidden (use 664-668).
 * - A finished job by someone who is not the owner adds 7 to the owner's
 *   Magic Rock pool (inc_making.js:836, cultivation_add_img_rewards(this,
 *   7.0); locations/inc_cultivation.js 168-178: only on a home's public
 *   half, never for the owner). The source credits the street the maker
 *   stands on when the job finishes (this.location); here it is the
 *   machine's place, wherever the maker went (bug 8964's intent). So only a
 *   machine on the home street pays: the house is not public (:170
 *   is_public), and a Tower's own rewards were never collected (the Magic
 *   Rock reads home.exterior's alone, players/inc_houses.js 1706-1709).
 * - Fuel: 200 at most, a fresh machine 50 (onCreate max_fuel / 4), +50 a
 *   Fuel Cell and refused with less than 50 room (refuel 457-470).
 *
 * The Community Machine Rooms (lane machines, report #152; Austin 2026-11-08:
 * "Allow machines in the community machine rooms only."): besides the home,
 * a player may set their own machine down in the Meadow, Besara and Forest
 * rooms (config_prod.js:1332 machine_rooms), nowhere else. There the same
 * canDrop holds (machine_stand.js 771-794): 200 px from any machine, the
 * room's own included (findCloseStack(is_machine, 200) looks through every
 * item in the location), and 70 px from the room's ends (geo.l / geo.r, the
 * rooms' -700..700). A room is no POL, so:
 * - anyone uses, refuels and collects (as everywhere: no owner check), and
 *   what each player made waits for them alone (contents per player);
 * - everyone's output goes after 6 game days, the owner's too
 *   (expireOldContents 1146-1158: only a POL's owner keeps theirs);
 * - a finished job rolls the room's Altar bonus (machine_base
 *   isInCraftingAltar is true for any machine whose container is a machine
 *   room, fuelmaker.js 1197-1199, 861-866), for whoever made it;
 * - nobody's Magic Rock pool is paid (no home: inc_cultivation.js:170);
 * - only its owner picks it up (ours: in the source isInCraftingAltar hides
 *   disassemble and fully_disassemble in a machine room, fuelmaker.js 64 and
 *   310, so a machine set down there could never be taken back by anyone;
 *   the lane's brief keeps the owner's Pick up);
 * - it stays where it was put when its owner is offline or never comes back,
 *   as a placed machine did in the original.
 * Each row's place names its room ("mr:meadow", "mr:besara", "mr:forest").
 */

import { packPickupRow } from './pickup-room.js?v=d72989e8';
import { itemName as nameOfItem } from './item-names.js?v=02574403';
import {
  COLLECT_TOOLTIPS,
  DAYS_TO_STORE_CONTENTS,
  GAME_DAY_MS,
  MACHINE_EXTRA_WAIT_MS,
  MACHINE_LABELS,
  MACHINE_SKILLS,
  contentsExpired,
  jobRunning,
  jobSecondsLeft,
  machineTank,
  normalizeWaitingClass,
  roomMachineVerbs,
  secondsToString,
  tankFuel,
} from './machine-rooms.js?v=08bf33af';
import { ASSEMBLY_SKILL, FUEL_PER_CELL, MACHINE_ASSEMBLIES, MACHINE_PART_ITEMS, MACHINE_PART_SOUNDS, MACHINE_STAND, MAX_FUEL, isMachine, FRESH_FUEL } from './machines.js?v=ad21af71';
import { hasMasterExploder, machinePartInstallMs, hasMasterAssembler } from './imagination-effects.js?v=97efb054';
import { INTERIOR, interiorBounds } from './home-decor.js?v=9f15b655';
import { machineRoomLayout } from './machine-rooms.js?v=08bf33af';
import { housePlace, isHousePlace } from './home-floors.js?v=28871298';
import { readPlaceName } from './home-rooms.js?v=6bb87bd6';
import { BACK_YARD_OPENING, createBackYardState, homeStreetLayout } from './home-cultivation.js?v=cfa5b080';

export const HOME_MACHINES_ID = 'home-machines';

/** The home street's tsid in a save (homes-feature HOME_STREET_TSID). */
export const HOME_MACHINES_STREET = 'RH_HOME_EXT';
/** The house and Tower floors' tsid in a save (homes-feature HOME_INTERIOR_TSID). */
export const HOME_MACHINES_INTERIOR = 'RH_HOME_INT';

/**
 * Where in a home a machine stands: the home street, a floor of the house
 * ("house", "house:1", "house:2") or a Tower floor ("tower:<0..8>",
 * config_base.js towers MAX_FLOORS). The realtime server names it from the
 * street the actor stands on (HOME_<id>, HOUSE_<id>, HOUSE_<id>_<floor>,
 * TOWER_<id>_<floor>), or another home of the owner's (MACHINE_HOMES; APT_, TREE_, LOT_).
 */
export const PLACE_STREET = 'street';
export const PLACE_HOUSE = 'house';
const PLACE_RE = /^(street|house|house:[12]|tower:[0-8]|mr:(meadow|besara|forest))$/;
/**
 * I1277: the owner's other homes a machine stands in, by kind (home-kinds.js). `x0` the room's left end and
 * `groundY` its floor in the home's own world (apartment.js APARTMENT, treehouse.js TREEHOUSE); `span` where the
 * floor is level, in room x: a tower apartment's between its walls; a treehouse's deck past the round door's porch
 * and ramp (back.rampEnd). `hatch` a treehouse's way down to its store (treehouse-store.js hatchX), kept clear. An
 * extra Quarter house has the house's rooms and yard, so its span is roomSpan's. tests/home-machines-homes-i1277.
 */
export const MACHINE_HOMES = Object.freeze({
  apartment: Object.freeze({ x0: 600, groundY: 642, span: Object.freeze({ lo: 76, hi: 974 }) }),
  treehouse: Object.freeze({ x0: 100, groundY: 620, span: Object.freeze({ lo: 250, hi: 1124 }), hatch: 926 }),
  lot: Object.freeze({}),
});
/** The other home a place names ({ kind, room }), or null: the street, the house, the Tower, a machine room, an estate. */
export function machineHomeOf(p) {
  const at = readPlaceName(p);
  return at && Object.hasOwn(MACHINE_HOMES, at.kind) ? at : null;
}
/** A ground floor with its own back yard: the house's, or an extra Quarter house's. */
export const placeHasYard = (p) => p === PLACE_HOUSE || machineHomeOf(p)?.kind === 'lot';
export const isPlace = (p) => PLACE_RE.test(String(p || '')) || machineHomeOf(p) !== null;

/** The three Community Machine Rooms (config_prod.js:1332 machine_rooms, as built: G prefix) and their places. */
export const MACHINE_ROOM_PLACES = Object.freeze({
  GCR101Q98A12EHH: 'mr:meadow',
  GA9MU59GB792T80: 'mr:besara',
  GIF16EM56A12FSB: 'mr:forest',
});
/** The place a machine room street names (G or L prefix), or ''. */
export const roomPlaceOf = (tsid) => MACHINE_ROOM_PLACES[String(tsid || '').replace(/^L/, 'G')] || '';
export const isRoomPlace = (p) => /^mr:(meadow|besara|forest)$/.test(String(p || ''));
/** The room street a place stands for, or ''. */
export const roomTsidOf = (place) => Object.keys(MACHINE_ROOM_PLACES).find((t) => MACHINE_ROOM_PLACES[t] === place) || '';
/** "mr:meadow" -> "meadow" (the site's route names a room so). */
export const roomName = (place) => (isRoomPlace(place) ? String(place).slice(3) : '');
/** The rooms' ends: one template, bldg_int_machine.swf, bounds -700..700 (Meadow and Besara's street JSON, forest-machine-room.js). */
export const MACHINE_ROOM_BOUNDS = Object.freeze({ l: -700, r: 700 });
/** Where a machine may stand in a room, in room world x: its ends. */
export const roomMachineSpan = () => ({ lo: MACHINE_ROOM_BOUNDS.l, hi: MACHINE_ROOM_BOUNDS.r });
/** The room's own machines' x (machine-rooms.js MACHINE_ROOM_LAYOUTS): canDrop keeps 200 px from them too. */
export const roomFixedXs = (place) => (machineRoomLayout(roomTsidOf(place))?.machines || []).map((m) => m.x);
/** isInCraftingAltar (fuelmaker.js 1197-1199): a machine in a machine room rolls the Altar bonus. */
export const placeIsAltar = (p) => isRoomPlace(p);
/** G1249: the house's floor `floor` (0 the ground floor, 1 and 2 the upper ones), and whether a place is one (R5, js/home-floors.js). */
export { housePlace, isHousePlace };
export const towerPlace = (floor) => `tower:${Math.max(0, Math.min(8, Math.floor(Number(floor) || 0)))}`;
/** Only the home street is a home's public half that pays the pool (inc_cultivation.js:170, inc_houses.js 1706-1709). */
export const placePays = (p) => (p || PLACE_STREET) === PLACE_STREET;
/** The walk line a machine stands on: the street's, or a room's floor (home-decor INTERIOR.floorY). */
export const ROOM_GROUND_Y = INTERIOR.floorY;

/**
 * #774 (Austin 2026-11-28: "allow machines in the back yard, as Glitch"): the back yard is part of the
 * house's location. Glitch's house was a house-right location whose left edge is minus the yard's width
 * (locations/inc_homes.js homes_rebuild_rooms 521-526: new_dims.l = 0 - home_get_yard_size()), and the
 * stand's only edge rule is 70 px from each end of the location (machine_stand.js canDrop 786), so a
 * machine went down anywhere in the yard but within 70 px of its far end. Here a machine in the yard is
 * a ground-floor ("house") machine at a negative room x, standing on the yard's ground.
 */
/** The back yard's ground: the house's frame bottom, 43 + 17 px under the floor (homes-feature BACK_YARD_GROUND_Y). */
export const YARD_GROUND_Y = INTERIOR.floorY + 43 + 17;
/**
 * Ours: the yard's end at the way into the house, room x -75, the edge of the opening a cultivation
 * keeps clear of too (home-cultivation BACK_YARD_OPENING, 150 px about the house's left end). Glitch's
 * ground floor ran straight on into the yard; a machine there keeps the indoor rule, 70 px from this end
 * (as from an inner wall), so the ramp, the way in and the yard's Magic Rock (-29) stay clear.
 */
export const YARD_WAY_IN = -BACK_YARD_OPENING / 2;
/**
 * Ours: half a machine's width on the ground, for keeping clear of what stands in the back yard (the
 * widest art, the Blockmaker's, is 79 px left of its registration: machine-art-sheets.js). Glitch's
 * canDrop never looked at cultivations, and a cultivation kept clear only of things with a placement
 * width (ContiguousPlatformLineSet.as 125), which a machine has not.
 */
export const MACHINE_HALF = 80;

/** Where a machine of `place` stands at room x `rx`: a back yard machine on the yard's ground, else the room's floor. */
export const machineGroundY = (place, rx) => (placeHasYard(place) && Number(rx) < 0 ? YARD_GROUND_Y : MACHINE_HOMES[machineHomeOf(place)?.kind]?.groundY ?? INTERIOR.floorY);

/**
 * A room's span for placing, in room x (0 at the room's left end): the inner
 * walls of the house (decor wallSegments) or of a Tower floor. #774: the
 * house's ground floor with its back yard (`backYard`, the yard's cultivation
 * state or its { yardLeft }) runs from the yard's far end; `parts` are the
 * stretches a machine stands in, each with its own two ends: the yard (its
 * far end to the way in) and the room (its inner walls). I1277: an extra Quarter house as the house; an
 * apartment and a treehouse are as big as their art (MACHINE_HOMES).
 */
export function roomSpan(place, decor = null, backYard = null) {
  const own = MACHINE_HOMES[machineHomeOf(place)?.kind]?.span;
  if (own) return { ...own };
  if (String(place).startsWith('tower:')) {
    const b = interiorBounds({ layout: 'tower' });
    return { lo: b.left, hi: b.right };
  }
  const b = interiorBounds({ wallSegments: decor?.wallSegments });
  if (placeHasYard(place) && backYard) {
    const lo = -homeStreetLayout(createBackYardState(backYard)).width;
    return { lo, hi: b.right, parts: [{ lo, hi: YARD_WAY_IN }, { lo: b.left, hi: b.right }] };
  }
  return { lo: b.left, hi: b.right };
}

/** The stretches of a span ({ lo, hi } each): its parts, or the whole span. */
export function spanParts(span) {
  if (!span || !Number.isFinite(span.lo) || !Number.isFinite(span.hi)) return null;
  return Array.isArray(span.parts) && span.parts.length ? span.parts : [{ lo: span.lo, hi: span.hi }];
}

/** #774: what a machine at rx would stand on of `blocks` ({ x1, x2, label } in the same x), or null. */
export function machineOverlap(rx, blocks = []) {
  const x = Number(rx);
  return (blocks || []).find((b) => x - MACHINE_HALF < b.x2 && x + MACHINE_HALF > b.x1) || null;
}

/** inc_making.js:836 cultivation_add_img_rewards(this, 7.0). */
export const HOME_MACHINE_POOL = 7;
/** machine_stand.js canDrop: findCloseStack('machine_stand' | is_machine, 200). */
export const MACHINE_SPACING = 200;
/** machine_stand.js canDrop: pc.x <= geo.l+70 || pc.x >= geo.r-70. */
export const MACHINE_EDGE = 70;
/** Ours: machines one home street keeps (the site keeps at most this many). */
export const HOME_MACHINES_MAX = 8;
/** inc_making.js 368-375: Better / Betterer Blockmaker (the whole job's fuel). */
export const SAVE_FUEL = Object.freeze({ blockmaking_save_fuel_2: 0.4, blockmaking_save_fuel_1: 0.2 });
/** inc_making.js get_task_limit_multiplier 1759-1806: Mad Machinist I / II. */
export const TASK_LIMIT_CARDS = Object.freeze({ recipe_task_limit_machines_2: 2, recipe_task_limit_machines_1: 1.5 });

export { DAYS_TO_STORE_CONTENTS, GAME_DAY_MS, MACHINE_EXTRA_WAIT_MS, MAX_FUEL, FUEL_PER_CELL };

export const HOME_MACHINE_TEXT = Object.freeze({
  placeVerb: 'Place',
  placeTip: 'Set it down here, for anyone here to use',
  // I1277: they name where, for "only in your own home" was said to somebody standing in one.
  placeHome: 'You can only set a machine down on your home street, in your house, its back yard or your Tower, in a treehouse, tower apartment or extra Quarter house of yours, or in a Community Machine Room.', // ours
  placeEstate: 'Machines can\'t stand in an Alakol estate. Try your home street, your house or your Tower.', // ours
  placeBog: 'Machines can\'t stand in a Bottletree apartment. Its rooms are on different levels.', // ours
  placeInside: (label) => `Stand further into the room to set your ${label} down.`, // ours
  placeUp: (label) => `Go back to the main floor first: the ${label} goes there.`, // ours
  placeHere: (label) => `This ${label} cannot be placed here.`, // machine_stand.js canDrop
  // #781 (reopened): the pack stand's Place (machine_stand.js place 507-650; its tooltip, get_tooltip 519-522).
  standPlaceTip: 'Place on the ground for assembly.',
  // Ours: a stand only goes down where its Assemble and Pick up work, your own home (no POL in a machine room).
  standHome: 'You can only set a Machine Stand down at home: on your home street, in your house, its back yard or your Tower, or in a treehouse, tower apartment or extra Quarter house of yours.',
  // #730 (G1333, Austin 2026-11-26): ours. Glitch said only placeHere for this too, and the 200 px is
  // measured from where you stand, which Decoration Mode hides (homes-feature setAvatarHidden).
  placeNear: 'Stand further from the other machines to set this one down.',
  // #774: ours, the words a cultivation gets for the same ground (home-cultivation placementCheck).
  placeRoof: (label) => `Come down from the roof first: the ${label} goes on the floor.`,
  placeWayIn: 'Keep the way into your house clear.',
  placeClear: (label) => `Keep it clear of your ${label}.`,
  placeMany: 'You have a lot of machines out already.', // ours
  placed: (label) => `You put your ${label} down here.`, // ours
  pickupVerb: 'Pick up',
  pickupTip: 'Put it back in your pack',
  pickupDenied: (label) => `Only the owner or a keyholder of this location can pick up this ${label}.`, // fuelmaker.js:322 (disassemble)
  engineering: 'You need to know Engineering to do this.', // fuelmaker.js:316
  stillRunning: 'The machine is still in use.', // fuelmaker.js:327
  someoneElse: 'Someone else is using this.', // fuelmaker.js:329
  collectFirst: 'Collect what is in the machine first.', // ours (use is hidden while yours waits, 664-668)
  othersInside: 'Are you sure you want to pick this up? The machine contains items belonging to other players that will be destroyed.', // fuelmaker.js:1573
  pickedUp: (label) => `You picked up the ${label}.`, // ours
  cameBack: 'The machines from that home, and what was in them, are back with you.', // ours (I1277)
  // #781: machine_base disassemble / fully_disassemble / pick up on a placed machine (fuelmaker.js 46-420)
  // and machine_part_base disassemble / pick up on the Machine Stand left standing (machine_stand.js 114-505).
  disassembleVerb: 'Disassemble', // fuelmaker.js:297 "disassemble"
  disassembleTip: 'Uninstall the next part. Takes 15 energy', // fuelmaker.js:306
  fullVerb: 'Fully disassemble', // fuelmaker.js:47 "fully disassemble"
  fullTip: 'Fully disassemble the machine', // fuelmaker.js:56
  partVerb: 'Pick up', // fuelmaker.js:352 "pick up"
  partTip: 'Pick up the last part. Takes 5 energy', // fuelmaker.js:360
  partPicked: (label) => `You picked up ${/^[AEIOU]/i.test(label) ? 'an' : 'a'} ${label}`, // fuelmaker.js:934 (the part's name with its article)
  standDisassembleTip: 'Uninstall the Machine Stand. Takes 15 energy', // machine_stand.js:434
  standPickupTip: 'Put it in your pack', // machine_stand.js:124
  energy: "You don't have enough energy to do that!", // fuelmaker.js:75, :332
  othersInsideApart: 'Are you sure you want to disassemble this? The machine contains items belonging to other players that will be destroyed.', // fuelmaker.js:1573
  // Parts back on where it stands (BUILD below): machine_stand.js add_chassis 31-111, assemble_* 136-400 and
  // assemble 652-740; machine_base place 107-200 and install 202-294 (fuelmaker.js).
  addVerb: 'Add component', // machine_stand.js:32 "add component"
  addTip: 'Add the next piece of this machine. Takes 20 energy', // machine_stand.js:40
  addNone: "You don't have any parts that can go here!", // machine_stand.js:84
  placePartVerb: 'Place', // fuelmaker.js:108 "place"
  placePartTip: 'Place the next part of this machine', // fuelmaker.js:116
  noNextPart: "You don't have the next part.", // fuelmaker.js:138
  noNextPartPick: "You don't have the next part for this machine!", // fuelmaker.js:171
  notNeeded: 'There are no nearby machines currently in need of this part.', // machine_stand.js:584 (the part's own place)
  // R64: machine_part_base canDrop (blockmaker_chassis.js 437-456) hid Drop while a machine within 200 px takes the
  // part next (getCloseMachine, 483-505); here Drop is greyed with this line saying why.
  partDrop: (label) => `This part goes on the ${label} beside you.`,
  installVerb: 'Install', // fuelmaker.js:203 "install"
  installTip: (cost) => `Install the current machine part. Costs ${cost} energy`, // fuelmaker.js:211
  standAssembleVerb: 'Assemble', // machine_stand.js:653 "assemble"
  standAssembleTip: 'Assemble into a Machine Stand. Requires 20 energy', // machine_stand.js:661
  standAssembleEnergy: "You don't have enough energy!", // machine_stand.js:675
  assembleAs: (label) => `Assemble a ${label}`, // machine_stand.js:137, :145 (and the three others)
  standNotUp: 'The Machine Stand must be assembled', // machine_stand.js:166
  ingredients: 'You need more ingredients.',
  offline: 'You need to be online to do that.',
  failed: 'That didn\'t work. Try again in a moment.',
  noRecipe: 'This machine doesn\'t make that.',
  tooMany: 'That\'s more than it can make at once.',
  noFuel: (label) => `This ${label} does not have enough fuel remaining.`, // inc_making.js:100
  madeAtYours: (name, label) => `${name} made something at your ${label}.`, // ours
  yours: 'Yours',
  ownerOf: (name) => `${name}'s`,
});

const finite = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const whole = (v) => Math.max(0, Math.floor(finite(v)));

/** The four machines (machine_base). */
export const isHomeMachineClass = (classTsid) => isMachine(classTsid);

/**
 * #781 (reopened): what may be set down from the pack where a machine stands: the four machines, and
 * the folded Machine Stand (machine_stand.js place 507-650, ok_states in_pack, is_default: "Place on
 * the ground for assembly.", takeable_drop after canDrop 770-794; Assemble then stands it up, 652-740).
 */
export const isPlaceableClass = (classTsid) => isHomeMachineClass(classTsid) || classTsid === MACHINE_STAND;

export const machineLabel = (classTsid) => (classTsid === MACHINE_STAND ? 'Machine Stand' : MACHINE_LABELS[classTsid] || nameOfItem(classTsid));

/** How far over a room's floor is no jump but the roof (its walk line is some 636 px up). */
const ROOF_DY = 500;
/** How far under a room's floor is another floor of the home (a treehouse's store, its yard), not a dip in this one. */
const UNDER_DY = 40;

/**
 * Where on the street a machine may go (machine_stand.js canDrop): rx is
 * from the house, the street runs from -houseX to width - houseX.
 * machines: the placed ones ({ rx }) in the same place. In a room `span`
 * ({ lo, hi } in room x, roomSpan) stands for the street's ends.
 *
 * G1303 (#669): the 200 px is measured from the player, as Glitch measured
 * it: canDrop asks pc.findCloseStack (machine_stand.js 775-783), which takes
 * the distance from this.x / this.y, the player, to every stand and machine
 * in the location (player.js 1152-1186, Euclidean). The stand itself went
 * where the drop said (takeable.js 164-170 drop_x / drop_y), so a stand
 * dragged in Decoration Mode could land nearer another machine than the
 * player stood. `from` is the player: { rx, dy } in the same x as rx, and
 * how far above or below the walk line they stand. Without it the player
 * stands where the machine goes (a Place at your feet). The edge check is
 * on where the machine goes (ours: Glitch tested pc.x and let the drop land
 * anywhere on the floor's plat line, HandOfDecorator.as checkXIsInBounds).
 * #730: too near says so (placeNear, ours); the edge and a bad x keep placeHere. I1277: `place` for an apartment
 * or a treehouse, where past the edge is its balcony or its porch, and under the floor its store or its yard.
 */
export function placeCheck({ machines = [], rx, layout, span, classTsid, fixed = [], from = null, blocks = [], place = '' } = {}) {
  const label = machineLabel(classTsid);
  if (!isPlaceableClass(classTsid)) return { ok: false, why: 'class', msg: 'That is not a machine.' };
  if (machines.length >= HOME_MACHINES_MAX) return { ok: false, why: 'many', msg: HOME_MACHINE_TEXT.placeMany };
  const x = Math.round(finite(rx, NaN));
  if (!Number.isFinite(x)) return { ok: false, why: 'here', msg: HOME_MACHINE_TEXT.placeHere(label) };
  const parts = spanParts(span);
  // On the roof, a storey over the room's floor: it was set down on the floor under you, unseen, and the storey counted as room between machines.
  if (parts && Number(from?.dy) <= -ROOF_DY) return { ok: false, why: 'roof', msg: HOME_MACHINE_TEXT.placeRoof(label) };
  const artHome = Boolean(MACHINE_HOMES[machineHomeOf(place)?.kind]?.span);
  if (artHome && Number(from?.dy) > UNDER_DY) return { ok: false, why: 'under', msg: HOME_MACHINE_TEXT.placeUp(label) };
  if (parts) {
    if (x <= span.lo + MACHINE_EDGE || x >= span.hi - MACHINE_EDGE) return { ok: false, why: 'edge', msg: artHome ? HOME_MACHINE_TEXT.placeInside(label) : HOME_MACHINE_TEXT.placeHere(label) };
    // #774: between the yard and the room, the way in (each stretch keeps 70 px from its ends).
    if (!parts.some((p) => x > p.lo + MACHINE_EDGE && x < p.hi - MACHINE_EDGE)) return { ok: false, why: 'door', msg: HOME_MACHINE_TEXT.placeWayIn };
  } else if (layout && Number.isFinite(layout.houseX) && Number.isFinite(layout.width)) {
    const wx = layout.houseX + x;
    if (wx <= MACHINE_EDGE || wx >= layout.width - MACHINE_EDGE) return { ok: false, why: 'edge', msg: HOME_MACHINE_TEXT.placeHere(label) };
  }
  // #774: nothing set down on a cultivation in the back yard (ours: see MACHINE_HALF).
  const under = machineOverlap(x, blocks);
  if (under) return { ok: false, why: 'overlap', msg: HOME_MACHINE_TEXT.placeClear(under.label) };
  const px = Number.isFinite(Number(from?.rx)) ? Number(from.rx) : x;
  const dy = Number.isFinite(Number(from?.dy)) ? Number(from.dy) : 0;
  const near = (mx) => Math.hypot(finite(mx) - px, dy) < MACHINE_SPACING;
  if (machines.some((m) => near(m.rx)) || fixed.some(near)) return { ok: false, why: 'near', msg: HOME_MACHINE_TEXT.placeNear };
  return { ok: true, rx: x };
}

/**
 * #730 (G1333, Austin 2026-11-27: "slide them as Glitch: drag to move, no 200 px rule on a move"):
 * where the owner may slide a placed machine. Glitch let a pickupable stack (a machine: keys_in_location
 * "p": "pickup") be dragged along the floor wherever you could decorate (LocationInputHandler.as
 * _locMouseDownHandler 431-435, HandOfDecorator.as locDragStartHandler 551-557, startWithItemFromLocation
 * 1259), and can_decorate was the owner's house and Tower (WorldModel.as 59; location.js 2699-2706): so a
 * floor of the house or of the Tower (I1277: or of another home of yours), never the home street nor a machine room.
 */
export const slidePlace = (p) => isHousePlace(p) || machineHomeOf(p) !== null || /^tower:[0-8]$/.test(String(p || ''));

/**
 * #730: where a slide ends. The move was itemstackModify (HandOfDecorator.as dropFromLocationOnTargetPlatform
 * 1445, 1600-1607, only checkXIsInBounds; main.js doModifyItem 4852-4867, no canDrop): so no 200 px and no
 * 70 px edge, the machine kept on its floor between the room's inner walls (`span`, roomSpan).
 */
export function moveCheck({ rx, span, place, blocks = [] } = {}) {
  const parts = spanParts(span);
  if (!slidePlace(place) || !parts) return { ok: false, why: 'place' };
  const x = Math.round(finite(rx, NaN));
  if (!Number.isFinite(x)) return { ok: false, why: 'here' };
  // #774: on the ground floor the yard and the room are two stretches: the nearest one takes it.
  let to = null;
  for (const p of parts) {
    const c = Math.max(p.lo, Math.min(p.hi, x));
    if (to === null || Math.abs(c - x) < Math.abs(to - x)) to = c;
  }
  // #774: not let go on a cultivation in the back yard (ours).
  const under = machineOverlap(to, blocks);
  if (under) return { ok: false, why: 'overlap', msg: HOME_MACHINE_TEXT.placeClear(under.label) };
  return { ok: true, rx: to };
}

/** Fuel a job burns (inc_making.js 760-777): the recipe's per-unit fuel times the count, less the Blockmaker cards' share. */
export function jobFuel(classTsid, perUnit, qty, upgrades = []) {
  let uses = whole(perUnit) * Math.max(1, whole(qty));
  if (classTsid === 'blockmaker') {
    const set = new Set(upgrades || []);
    for (const [card, share] of Object.entries(SAVE_FUEL)) {
      if (set.has(card)) {
        uses -= Math.round(uses * share);
        break;
      }
    }
  }
  return uses;
}

/** MakingDetailsUI.as:254: the Make button's tip while the machine's tank is short. */
export const MAKE_FUEL_TIP = 'You need more fuel to make this';

/**
 * #675: a machine recipe's fuel on the Make panel. Glitch sent the fuel as an ingredient row, less the
 * Blockmaker cards (inc_making.js 1598-1619), and the details said "Uses: N energy / M units of fuel"
 * for the chosen count, in the warning colour when the tank held less (MakingDetailsUI.as 262-269,
 * 317-334), with Make off and its tip (250-256). `toolState` is the machine's tank (a placed machine's
 * or a room machine's), or null away from one. Null when the recipe burns no fuel.
 * { need, tank, short, text, max(cap) }: max is the most of a batch the tank pays for, up to cap.
 */
export function makeFuelView({ classTsid, perUnit, qty = 1, upgrades = [], toolState = null }) {
  if (!(whole(perUnit) > 0)) return null;
  const need = jobFuel(classTsid, perUnit, qty, upgrades);
  const tank = toolState ? tankFuel(toolState, classTsid) : null;
  const short = tank != null && tank < need;
  const units = `${need} ${need === 1 ? 'unit' : 'units'} of fuel`;
  return {
    need,
    tank,
    short,
    text: tank == null ? `Uses ${units}.` : `Uses ${units}. The tank has ${tank}.`,
    max(cap) {
      if (tank == null) return cap;
      let n = Math.max(0, Math.floor(cap));
      while (n > 0 && jobFuel(classTsid, perUnit, n, upgrades) > tank) n--;
      return n;
    },
  };
}

/** The most one job makes (main.js:795-799 with the Mad Machinist cards). */
export function jobLimit(taskLimit, upgrades = []) {
  const base = whole(taskLimit) || 1;
  const set = new Set(upgrades || []);
  for (const [card, m] of Object.entries(TASK_LIMIT_CARDS)) if (set.has(card)) return Math.round(base * m);
  return base;
}

/* ------------------------------------------------------------------ */
/* A machine as everyone sees it                                        */
/* ------------------------------------------------------------------ */

/**
 * A machine's shared state, as the site sends it (and as solo keeps it):
 * { id, classTsid, place, rx, fuel, music, job: { user, name, qty, startedAt,
 * readyAt } | null, waiting: [user ids with output in it] } (place: where
 * in the home, PLACE_STREET when the row names none). `offset` turns
 * the site's clock into this page's (local - site).
 */
export function normalizeMachine(raw, offset = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '');
  const classTsid = String(raw.class ?? raw.classTsid ?? '');
  if (!/^hm-[0-9a-f]{16}$/.test(id) || !(isHomeMachineClass(classTsid) || classTsid === MACHINE_STAND)) return null;
  // One that stands where this game knows no place is drawn nowhere, never on the street.
  if (raw.place != null && raw.place !== '' && !isPlace(raw.place)) return null;
  const job = raw.job && typeof raw.job === 'object' && Number.isFinite(Number(raw.job.ready ?? raw.job.readyAt))
    ? {
      user: String(raw.job.user ?? ''),
      name: String(raw.job.name || ''),
      qty: Math.max(1, whole(raw.job.qty)),
      startedAt: finite(raw.job.at ?? raw.job.startedAt) + offset,
      readyAt: finite(raw.job.ready ?? raw.job.readyAt) + offset,
    }
    : null;
  const waitingClass = normalizeWaitingClass(raw.waitingClass);
  return {
    id,
    classTsid,
    // Whose it is: the site names it in a machine room, where machines of many players stand (solo: '').
    owner: raw.owner == null ? '' : String(raw.owner),
    ownerName: String(raw.ownerName || ''),
    place: isPlace(raw.place) ? String(raw.place) : PLACE_STREET,
    rx: Math.round(finite(raw.rx)),
    fuel: Math.max(0, Math.min(MAX_FUEL, whole(raw.fuel))),
    music: raw.music !== false,
    job,
    waiting: Array.isArray(raw.waiting) ? raw.waiting.map((u) => String(u)) : [],
    // I1658: the class of what waits for each of them (never how many).
    ...(Object.keys(waitingClass).length ? { waitingClass } : {}),
    // #781: how far it is built (current_step_id: 4 assembled, 3 and 2 a part or two off; the
    // stand 1 standing, 0 folded) and whether its top part sits loose (placing_part_step).
    step: apartStep(classTsid, raw.step),
    loose: classTsid !== MACHINE_STAND && (raw.loose === true || raw.loose === 1),
    // Who assembled the stand it stands on (the item's `assembler`, BUILD below), or ''.
    assembler: raw.assembler == null ? '' : String(raw.assembler),
    // Who began taking it apart while it had fuel (onDisassemble's `disassembler`, apartAct), or ''.
    disassembler: raw.disassembler == null ? '' : String(raw.disassembler),
  };
}

/** The tank in js/tools.js's shape (machine-rooms machineTank), for the Make panel and the verbs. */
export const tankOf = (m) => machineTank({ condition: { [m.classTsid]: { remaining: m.fuel } } }, m.classTsid);

/**
 * The verbs a placed machine offers `me`: use / collect / refuel (and Metal
 * Music) as a room machine's (machine-rooms roomMachineVerbs), plus Pick up
 * and the taking-apart verbs for the owner or a key-holder (apartVerbs).
 * ctx: { me, mayTake, learned, fuelCells, skillName, now, musicUpgrade, making (#247: a hand tool's job runs),
 *        upgrades, energy, busy (#781), packFull (R64: (classTsid) => the pick up's room refusal or '',
 *        js/pickup-room.js packPickupFull) }
 */
export function placedMachineVerbs(m, ctx = {}) {
  const me = String(ctx.me ?? 'you');
  const now = Number.isFinite(ctx.now) ? ctx.now : Date.now();
  // #781: a machine part way apart, or the stand left standing, has only the taking-apart verbs.
  // #781 (reopened): the folded stand's Assemble first, Glitch's default verb there (machine_stand.js
  // assemble 652-740 is_default; pick up 114-134 is not), as the menu puts a default verb first.
  if (!isAssembled(m)) {
    if (!ctx.mayTake) return [];
    const apart = apartVerbs(m, { ...ctx, me, now });
    const build = buildVerbs(m, { ...ctx, me, now });
    return isStandRow(m) && apartStep(MACHINE_STAND, m.step) === 0 ? [...build, ...apart] : [...apart, ...build];
  }
  const job = m.job ? { ...m.job, user: m.job.user } : null;
  const mine = m.waiting.includes(me);
  const verbs = roomMachineVerbs(m.classTsid, tankOf(m), {
    learned: ctx.learned,
    fuelCells: ctx.fuelCells,
    skillName: ctx.skillName,
    job,
    contents: mine ? { items: { output: 1 } } : null,
    now,
    user: me,
    musicUpgrade: ctx.musicUpgrade,
    musicOn: m.music,
    making: ctx.making === true,
  });
  if (ctx.mayTake) verbs.push(pickupVerb(m, { ...ctx, me, now, mine }));
  if (ctx.mayTake) verbs.push(...apartVerbs(m, { ...ctx, me, now, mine }));
  return verbs;
}

/* ------------------------------------------------------------------ */
/* #781: taken apart where it stands, as Glitch did                      */
/* ------------------------------------------------------------------ */

/**
 * Austin 2026-11-28 ("Placed machines get Glitch's Disassemble, and Fully disassemble when you have the
 * perk, where they stand", then "as Glitch did"). The source, machine_base (fuelmaker.js; blockmaker,
 * metalmaker and woodworker.js alike) and machine_part_base (machine_stand.js):
 * - disassemble (296-349): 15 energy, an uninstalling overlay of 2000 ms (1000 with
 *   engineering_reduce_time, onDisassemble 1305-1355), then the top part sits loose on the machine
 *   (onDisassemblePart 814-841: placing_part_step 2, state <part>1Hold, its sound). Taking the engine-end
 *   part off ends `is_assembled`; what was in the machine is gone (delete this.contents, 1306).
 * - pick up (351-420): only while a part sits loose; 5 energy; the part goes to the pack
 *   (onUninstallPart 894-933: createItemFromSource, "You picked up a ..."), and the machine is a step
 *   less built (state <part>2Hold). The last one off (step 2) leaves the Machine Stand standing,
 *   assembled, where the machine was (replaceWith('machine_stand'), stand.is_assembled, stand2Hold), and
 *   counts machines_disassembled for the machine (achievements_increment, 914-916).
 * - fully_disassemble (46-105): an assembled machine only, with Master Exploder; 15 energy; an overlay of
 *   6600 ms (onFullyDisassemble 1357-1401) through which every part comes off and goes to the pack
 *   (checkAutoDisassemble 1039-1053), down to the standing stand.
 * - The standing stand (machine_stand.js): disassemble (425-505: 15 energy, 2000 ms, onDisassembleStand
 *   916-921: folded, state start, STAND1) and only then pick up (114-134, canPickup 836-848: "It is
 *   assembled." while it stands; 5 energy, onPickup 929-932).
 * Each in the source's order of conditions: none in a machine room (isInCraftingAltar, 64 and 310: a
 * machine there is never taken apart), none while your own output waits in it (61-63, 313-315),
 * Engineering (59, 316), not while it runs (canUse 67-73, 324-330), the energy (75, 332, 377, 448). Only
 * the owner or a key-holder of the home (322, 373, 444): a visitor gets none of them here (Glitch showed
 * them disabled). Putting parts back on where it stands: BUILD below.
 */
export const APART_ENERGY = 15; // fuelmaker.js:75, :332; machine_stand.js:448
export const PART_PICKUP_ENERGY = 5; // fuelmaker.js:377; machine_stand.js canPickup 845
export const FULL_APART_MS = 6600; // fuelmaker.js onFullyDisassemble 1380
export const STAND_APART_MS = 2000; // machine_stand.js:493

/** current_step_id within its range: a machine 2..4 (4 assembled), the stand 0..1 (1 standing). */
export function apartStep(classTsid, step) {
  const n = Math.floor(Number(step));
  if (classTsid === MACHINE_STAND) return n === 0 ? 0 : 1;
  return Number.isFinite(n) && n >= 2 && n <= 4 ? n : 4;
}

export const isStandRow = (m) => m?.classTsid === MACHINE_STAND;
/** A machine whole and working: every part on, none loose (is_assembled). */
export const isAssembled = (m) => Boolean(m) && isHomeMachineClass(m.classTsid) && apartStep(m.classTsid, m.step) === 4 && !m.loose;

/** The part that comes off next (or sits loose): the one current_step_id installed last (getPreviousPartClass). */
export function partOff(m) {
  const parts = MACHINE_ASSEMBLIES[m?.classTsid]?.parts;
  return parts ? parts[apartStep(m.classTsid, m.step) - 2] : null;
}

/** I1277: what stands there of one part way built or taken apart, or of a Machine Stand: { class: n } (partOff's order; the site's partsOn). */
export function partsOn(m) {
  const on = { [MACHINE_STAND]: 1 };
  const parts = MACHINE_ASSEMBLIES[m?.classTsid]?.parts || [];
  for (const p of parts.slice(0, Math.max(0, apartStep(m?.classTsid, m?.step) - 1))) on[p] = (on[p] || 0) + 1;
  return on;
}

/** That part's coming-off sound (onDisassemblePart's announce_sound_to_all), or ''. */
export function partOffSound(m) {
  const at = apartStep(m?.classTsid, m?.step) - 2;
  return MACHINE_PART_SOUNDS[m?.classTsid]?.[at]?.[2] || '';
}

/**
 * The still a placed row shows when it is not whole (machine-art-sheets MACHINE_APART_SHEETS: a machine's
 * part loose at step 4, step 3, loose at 3, step 2, loose at 2; the stand standing, folded), or -1.
 */
export function apartFrame(m) {
  if (!m || isAssembled(m)) return -1;
  const step = apartStep(m.classTsid, m.step);
  if (isStandRow(m)) return step === 1 ? 0 : 1;
  if (!isHomeMachineClass(m.classTsid)) return -1;
  return (4 - step) * 2 + (m.loose ? 0 : -1);
}

export function apartLabel(m) {
  return isStandRow(m) ? 'Machine Stand' : machineLabel(m?.classTsid);
}

const verbRow = (id, label, tooltip, reason, durationMs, sort) => ({ id, label, sort, tooltip, enabled: !reason, reason, durationMs });

/** R64: the folded stand's Pick up brings it back (the room check's class); '' for anything else. */
export const standPickupClass = (m) => (isStandRow(m) ? apartAct(m, 'pickup').part || '' : '');
const partFull = (m, ctx) => ctx.packFull?.(standPickupClass(m)) || '';

/**
 * The taking-apart verbs a placed row offers the owner or a key-holder (see APART above).
 * ctx: { me, now, mine, learned, upgrades, energy, busy }: busy, another act of yours on it under way.
 */
export function apartVerbs(m, ctx = {}) {
  if (isRoomPlace(m.place)) return [];
  const learned = Array.isArray(ctx.learned) ? ctx.learned : [];
  const energy = Number(ctx.energy) || 0;
  const reasonFor = (cost) => {
    if (!learned.includes(ASSEMBLY_SKILL)) return HOME_MACHINE_TEXT.engineering;
    if (ctx.busy) return HOME_MACHINE_TEXT.stillRunning;
    if (jobRunning(m.job, ctx.now)) return m.job.user === String(ctx.me) ? HOME_MACHINE_TEXT.stillRunning : HOME_MACHINE_TEXT.someoneElse;
    return energy <= cost ? HOME_MACHINE_TEXT.energy : '';
  };
  if (isStandRow(m)) {
    if (apartStep(m.classTsid, m.step) === 1) return [verbRow('machine_disassemble', HOME_MACHINE_TEXT.disassembleVerb, HOME_MACHINE_TEXT.standDisassembleTip, reasonFor(APART_ENERGY), STAND_APART_MS, 53)];
    // The folded stand's pick up is takeable's (machine_stand.js 114-134): a full pack refuses it.
    return [packPickupRow(partFull(m, ctx), verbRow('machine_part_pickup', HOME_MACHINE_TEXT.partVerb, HOME_MACHINE_TEXT.standPickupTip, reasonFor(PART_PICKUP_ENERGY), 0, 50))];
  }
  if (!isHomeMachineClass(m.classTsid)) return [];
  // R64: no room check here, as Glitch: a loose part's pick up (machine_base verbs.pickup, fuelmaker.js
  // 351-440) asked no isBagFull and gave the part by createItemFromSource (onUninstallPart 894-934).
  if (m.loose) return [verbRow('machine_part_pickup', HOME_MACHINE_TEXT.partVerb, HOME_MACHINE_TEXT.partTip, reasonFor(PART_PICKUP_ENERGY), 0, 53)];
  if (ctx.mine) return [];
  const upgrades = Array.isArray(ctx.upgrades) ? ctx.upgrades : [];
  const out = [verbRow('machine_disassemble', HOME_MACHINE_TEXT.disassembleVerb, HOME_MACHINE_TEXT.disassembleTip, reasonFor(APART_ENERGY), machinePartInstallMs(upgrades), 52)];
  if (isAssembled(m) && hasMasterExploder(upgrades)) out.push(verbRow('machine_disassemble_full', HOME_MACHINE_TEXT.fullVerb, HOME_MACHINE_TEXT.fullTip, reasonFor(APART_ENERGY), FULL_APART_MS, 50));
  return out;
}

/**
 * One taking-apart act on a row, as the source does it (the site's HomeMachines::apart the same):
 * verb 'disassemble' | 'disassemble_full' | 'pickup'. Returns { ok, row (the row after, or null when the
 * folded stand is picked up), items ({ class: n } to the pack), energy, sound, done (the machine class
 * when its last part came off: machines_disassembled), part } or { ok: false, why }.
 */
export function apartAct(m, verb, { actor = 'you' } = {}) {
  const who = String(actor ?? '');
  const row = { ...m, step: apartStep(m.classTsid, m.step), assembler: m.assembler ? String(m.assembler) : '', disassembler: m.disassembler ? String(m.disassembler) : '', contents: { ...(m.contents || {}) } };
  const step = row.step;
  const toStand = () => ({ ...row, classTsid: MACHINE_STAND, step: 1, loose: false, fuel: 0, job: null, contents: {}, waiting: [], assembler: '', disassembler: '' });
  if (isStandRow(row)) {
    // folded: machine_stand.js 496-501 onDisassembled, Machine Shop Pit Stop's end (Austin 2026-11-29: as Glitch).
    if (verb === 'disassemble' && step === 1) return { ok: true, row: { ...row, step: 0, assembler: '' }, items: {}, energy: APART_ENERGY, sound: 'STAND1', done: '', folded: true };
    if (verb === 'pickup' && step === 0) return { ok: true, row: null, items: { [MACHINE_STAND]: 1 }, energy: PART_PICKUP_ENERGY, sound: '', done: '', part: MACHINE_STAND };
    return { ok: false, why: 'state' };
  }
  if (!isHomeMachineClass(row.classTsid)) return { ok: false, why: 'state' };
  if (verb === 'disassemble' && !row.loose) {
    // onDisassemble 1347-1352: a machine with fuel in it (isWorking) makes you its disassembler; one
    // without keeps yours, drops anyone else's. Only a disassembler's last part off counts.
    const disassembler = row.fuel >= 1 ? who : row.disassembler === who ? who : '';
    return { ok: true, row: { ...row, loose: true, job: null, contents: {}, waiting: [], disassembler }, items: {}, energy: APART_ENERGY, sound: partOffSound(row), done: '' };
  }
  if (verb === 'pickup' && row.loose) {
    const part = partOff(row);
    const next = step <= 2 ? toStand() : { ...row, step: step - 1, loose: false };
    // onUninstallPart 910-912: machines_disassembled for the disassembler, if there is one (a part
    // placed on a stand and picked up again was never disassembled).
    const done = step <= 2 && row.disassembler ? row.classTsid : '';
    return { ok: true, row: next, items: { [part]: 1 }, energy: PART_PICKUP_ENERGY, sound: '', done, counts: Boolean(done) && row.disassembler === who, part };
  }
  if (verb === 'disassemble_full' && isAssembled(row)) {
    const items = {};
    for (const p of MACHINE_ASSEMBLIES[row.classTsid].parts) items[p] = (items[p] || 0) + 1;
    // onFullyDisassemble 1362: you are its disassembler.
    return { ok: true, row: toStand(), items, energy: APART_ENERGY, sound: partOffSound(row), done: row.classTsid, counts: true };
  }
  return { ok: false, why: 'state' };
}

/** A part's (or the stand's) name. */
export const partLabel = (cls) => (cls === MACHINE_STAND ? 'Machine Stand' : MACHINE_PART_ITEMS[cls]?.label || nameOfItem(cls));

/* ------------------------------------------------------------------ */
/* Parts back on where it stands, as Glitch did (lane partsback)        */
/* ------------------------------------------------------------------ */

/**
 * Austin 2026-11-28: "players can put parts back onto a placed machine stand in place". The source:
 * - The standing stand (machine_stand.js): add component (add_chassis 31-111: is_assembled, Engineering,
 *   more than 20 energy; any part whose machine_step_id is 2, "You don't have any parts that can go
 *   here!"). The part's place (508-650) puts it on the stand, and the stand becomes that part's machine
 *   (applyPart 811-834: replaceWith the machine, onApplyPart): a new item, so its tank starts at a
 *   quarter (machine_base onCreate 1295-1299), the part sitting on it, not yet installed (onApplyPart
 *   727-751: placing_part_step 1, <part>1, then <part>1Hold). Nothing is spent until it is installed.
 * - With Master Assembler, assemble a <machine> (136-400): the card, all three parts in the pack (else
 *   hidden), "The Machine Stand must be assembled" on a folded one; the three go and the machine builds
 *   itself (autoAssemble 760-768), no energy, its assembler you.
 * - A machine part way built (machine_base, fuelmaker.js): place (107-200: not assembled, no part
 *   loose, Engineering, "You don't have the next part."; only getNextPartClass fits, 695-709), the part
 *   lands loose as above; install (202-294: a part loose, Engineering, getEnergyCost 20 / 10 / 15 for
 *   step 2 / 3 / 4 (687-693), a 2000 ms installing overlay, 1000 with Speedy Assembler; onApplyPartStep
 *   754-805 fixes it on, and at step 4 the machine is assembled, onAssembled 1268-1282). A part loosened
 *   by Disassemble sits the same way (placing_part_step 2) and Install puts it back.
 * - The folded stand: assemble (652-740: Engineering, more than 20 energy, "You don't have enough
 *   energy!", a 5000 ms assembling overlay, STAND1), which stands it up again.
 * - A part that does not go on next is refused with its own words (place 584: "There are no nearby
 *   machines currently in need of this part."), whether it is this machine's out of order or another's.
 * Machines assembled (machines_assembled, Curious George and the Pit Stop's first half): onAssembled
 * counts for the stand's assembler only (1279-1282), who is whoever assembled the stand (assemble's
 * handler 735) or used Master Assembler, and stops being so when someone else places or installs a part
 * (183-186, 270-273). The stand a take-apart leaves standing has no assembler (onUninstallPart 906-913
 * makes a new one), so a machine rebuilt on it counts for nobody; one assembled on a stand you stood up
 * yourself counts. The Pit Stop's run kept its assembled half the same way (engineering_assemble_machine.js
 * 65-75: machine_data comes from assembling a stand).
 * Here, as for taking apart, only the owner or a key-holder of the home (ours: Glitch let anyone place
 * and install; a visitor's part would have become the owner's), never in a machine room.
 */
export const ADD_ENERGY = 20; // machine_stand.js:60 (a check: add component spends nothing itself)
export const STAND_ASSEMBLE_ENERGY = 20; // machine_stand.js:675, :695
export const STAND_ASSEMBLE_MS = 5000; // machine_stand.js:712 (the assembling overlay)
/** getEnergyCost by the step being installed (fuelmaker.js 687-693; blockmaker, metalmaker, woodworker alike). */
export const INSTALL_ENERGY = Object.freeze({ 2: 20, 3: 10, 4: 15 });

/** The machine a first part (machine_step_id 2) makes of a stand, or ''. */
export function machineForFirstPart(cls) {
  for (const [machine, def] of Object.entries(MACHINE_ASSEMBLIES)) if (def.parts[0] === cls) return machine;
  return '';
}

/** The part that goes on next (getNextPartClass): a machine at step 2 or 3 with none loose, else null. */
export function nextPart(m) {
  if (!m || isStandRow(m) || m.loose || !isHomeMachineClass(m.classTsid)) return null;
  const step = apartStep(m.classTsid, m.step);
  return step < 4 ? MACHINE_ASSEMBLIES[m.classTsid].parts[step - 1] : null;
}

const isPart = (cls) => Object.values(MACHINE_ASSEMBLIES).some((d) => d.parts.includes(cls));

/** Why `cls` may not go on `m` now: '' it fits; 'order' a part out of turn; 'fit' not a part for it. */
export function partWhy(m, cls) {
  if (isStandRow(m)) {
    if (apartStep(MACHINE_STAND, m.step) !== 1) return 'state';
    return machineForFirstPart(cls) ? '' : isPart(cls) ? 'order' : 'fit';
  }
  if (!isHomeMachineClass(m?.classTsid) || m.loose || apartStep(m.classTsid, m.step) === 4) return 'state';
  if (cls === nextPart(m)) return '';
  return MACHINE_ASSEMBLIES[m.classTsid].parts.includes(cls) ? 'order' : 'fit';
}

/** machine_part_base getCloseMachine: pc.findCloseStack(..., 200) (blockmaker_chassis.js 489, 496). */
export const PART_DROP_RADIUS = 200;

/**
 * R64, machine_part_base canDrop (blockmaker_chassis.js 437-456): with Engineering I, a part a machine
 * within 200 px takes next (an assembled stand for a first part, getCloseMachine 483-505) is not dropped,
 * it goes onto the machine (Place, Add component). `near`: the machines drawn here, [{ m, x, y }] in world
 * px; `at`: { x, y, learned }. The machine it would go on, or null. A part no machine takes (the Machine
 * Stand) has its own rule (its Place, home-machines-feature packOwnDrop).
 */
export function partDropMachine(cls, near, { x = 0, y = 0, learned = [] } = {}) {
  if (cls === MACHINE_STAND || !isPart(cls) || !(Array.isArray(learned) && learned.includes(ASSEMBLY_SKILL))) return null;
  for (const e of Array.isArray(near) ? near : []) {
    if (!e?.m || Math.hypot((Number(e.x) || 0) - x, (Number(e.y) || 0) - y) > PART_DROP_RADIUS) continue;
    if (!partWhy(e.m, cls)) return e.m;
  }
  return null;
}

/**
 * The pack stacks Add component or Place offers (valid_items: add_chassis 66-93, place 145-177), as the
 * picker's rows: { classTsid, label, have }. `count(cls)` counts the pack.
 */
export function buildChoices(m, count = () => 0) {
  const want = isStandRow(m)
    ? Object.values(MACHINE_ASSEMBLIES).map((d) => d.parts[0])
    : [nextPart(m)].filter(Boolean);
  return want.filter((cls) => count(cls) > 0).map((cls) => ({ classTsid: cls, label: partLabel(cls), have: count(cls) }));
}

/**
 * The parts-back verbs a placed row offers the owner or a key-holder (see BUILD above). ctx: { learned,
 * upgrades, energy, busy, count (the pack) }. Verb ids: machine_add_component and machine_place_part (the
 * picker's add_component:<part>, place_part:<part>), machine_install, machine_stand_assemble,
 * machine_assemble:<machine>.
 */
export function buildVerbs(m, ctx = {}) {
  if (!m || isRoomPlace(m.place)) return [];
  const learned = Array.isArray(ctx.learned) ? ctx.learned : [];
  const upgrades = Array.isArray(ctx.upgrades) ? ctx.upgrades : [];
  const count = typeof ctx.count === 'function' ? ctx.count : () => 0;
  const energy = Number(ctx.energy) || 0;
  const skill = learned.includes(ASSEMBLY_SKILL) ? '' : HOME_MACHINE_TEXT.engineering;
  const busy = ctx.busy ? HOME_MACHINE_TEXT.stillRunning : '';
  const out = [];
  if (isStandRow(m)) {
    const standing = apartStep(MACHINE_STAND, m.step) === 1;
    if (standing) {
      const why = skill || busy || (energy <= ADD_ENERGY ? HOME_MACHINE_TEXT.energy : '');
      out.push({ ...verbRow('machine_add_component', HOME_MACHINE_TEXT.addVerb, HOME_MACHINE_TEXT.addTip, why, 0, 50), picker: 'add_component', emptyMsg: HOME_MACHINE_TEXT.addNone });
    } else {
      const why = skill || busy || (energy <= STAND_ASSEMBLE_ENERGY ? HOME_MACHINE_TEXT.standAssembleEnergy : '');
      out.push(verbRow('machine_stand_assemble', HOME_MACHINE_TEXT.standAssembleVerb, HOME_MACHINE_TEXT.standAssembleTip, why, STAND_ASSEMBLE_MS, 55));
    }
    // assemble_* (136-400): only with the card and all three parts in the pack.
    if (hasMasterAssembler(upgrades)) {
      for (const [machine, def] of Object.entries(MACHINE_ASSEMBLIES)) {
        if (!def.parts.every((p) => count(p) > 0)) continue;
        const label = machineLabel(machine);
        out.push(verbRow(`machine_assemble:${machine}`, HOME_MACHINE_TEXT.assembleAs(label), HOME_MACHINE_TEXT.assembleAs(label), busy || (standing ? '' : HOME_MACHINE_TEXT.standNotUp), 0, 50));
      }
    }
    return out;
  }
  if (!isHomeMachineClass(m.classTsid) || isAssembled(m)) return out;
  const step = apartStep(m.classTsid, m.step);
  if (m.loose) {
    const cost = INSTALL_ENERGY[step];
    out.push(verbRow('machine_install', HOME_MACHINE_TEXT.installVerb, HOME_MACHINE_TEXT.installTip(cost), skill || busy || (energy <= cost ? HOME_MACHINE_TEXT.energy : ''), machinePartInstallMs(upgrades), 51));
    return out;
  }
  const next = nextPart(m);
  out.push({ ...verbRow('machine_place_part', HOME_MACHINE_TEXT.placePartVerb, HOME_MACHINE_TEXT.placePartTip, skill || busy || (count(next) > 0 ? '' : HOME_MACHINE_TEXT.noNextPart), 0, 50), picker: 'place_part', emptyMsg: HOME_MACHINE_TEXT.noNextPartPick });
  return out;
}

/**
 * One parts-back act on a row, as the source does it (the site's HomeMachines::buildStep the same):
 * verb 'stand_assemble' | 'add' (cls: the part) | 'install' | 'assemble_full' (cls: the machine); opts
 * { actor }. Returns { ok, row (after), spend ({ class: n } out of the pack), energy, sound, done (the
 * machine class when this act assembled it), counts (done, and the actor the stand's assembler) } or
 * { ok: false, why, text }.
 */
export function buildAct(m, verb, cls = '', { actor = 'you' } = {}) {
  const who = String(actor ?? '');
  const row = { ...m, step: apartStep(m.classTsid, m.step), assembler: m.assembler ? String(m.assembler) : '', contents: { ...(m.contents || {}) } };
  const no = (why) => ({ ok: false, why, text: why === 'order' || why === 'fit' ? HOME_MACHINE_TEXT.notNeeded : HOME_MACHINE_TEXT.failed });
  const keep = (a) => (a && a === who ? a : ''); // someone else's place or install drops the assembler (183-186, 270-273)
  if (verb === 'stand_assemble') {
    if (!isStandRow(row) || row.step !== 0) return no('state');
    return { ok: true, row: { ...row, step: 1, assembler: who }, spend: {}, energy: STAND_ASSEMBLE_ENERGY, sound: 'STAND1', done: '', counts: false };
  }
  if (verb === 'assemble_full') {
    const def = MACHINE_ASSEMBLIES[cls];
    if (!def || !isStandRow(row) || row.step !== 1) return no('state');
    const spend = {};
    for (const p of def.parts) spend[p] = (spend[p] || 0) + 1;
    const built = { ...row, classTsid: cls, step: 4, loose: false, fuel: FRESH_FUEL, job: null, contents: {}, waiting: [], assembler: who, disassembler: '' };
    return { ok: true, row: built, spend, energy: 0, sound: MACHINE_PART_SOUNDS[cls]?.[2]?.[1] || '', done: cls, counts: true };
  }
  if (verb === 'add') {
    const why = partWhy(row, cls);
    if (why) return no(why);
    if (isStandRow(row)) {
      const machine = machineForFirstPart(cls);
      // applyPart copies the stand's assembler to the machine (829-831).
      const next = { ...row, classTsid: machine, step: 2, loose: true, fuel: FRESH_FUEL, job: null, contents: {}, waiting: [], disassembler: '' };
      return { ok: true, row: next, spend: { [cls]: 1 }, energy: 0, sound: MACHINE_PART_SOUNDS[machine]?.[0]?.[0] || '', done: '', counts: false };
    }
    const at = row.step; // the part goes on as step at + 1
    return { ok: true, row: { ...row, step: at + 1, loose: true, assembler: keep(row.assembler) }, spend: { [cls]: 1 }, energy: 0, sound: MACHINE_PART_SOUNDS[row.classTsid]?.[at - 1]?.[0] || '', done: '', counts: false };
  }
  if (verb === 'install') {
    if (isStandRow(row) || !isHomeMachineClass(row.classTsid) || !row.loose) return no('state');
    const assembler = keep(row.assembler);
    const done = row.step === 4 ? row.classTsid : '';
    return {
      ok: true,
      row: { ...row, loose: false, assembler },
      spend: {},
      energy: INSTALL_ENERGY[row.step],
      sound: MACHINE_PART_SOUNDS[row.classTsid]?.[row.step - 2]?.[1] || '',
      done,
      counts: Boolean(done) && Boolean(assembler),
    };
  }
  return no('state');
}

function pickupVerb(m, ctx) {
  const label = machineLabel(m.classTsid);
  const learned = Array.isArray(ctx.learned) ? ctx.learned : [];
  const running = jobRunning(m.job, ctx.now);
  let reason = '';
  if (!learned.includes(ASSEMBLY_SKILL)) reason = HOME_MACHINE_TEXT.engineering;
  else if (running) reason = m.job.user === ctx.me ? HOME_MACHINE_TEXT.stillRunning : HOME_MACHINE_TEXT.someoneElse;
  else if (ctx.mine) reason = HOME_MACHINE_TEXT.collectFirst;
  return packPickupRow(ctx.packFull?.(m.classTsid) || '', { id: 'machine_pickup', label: HOME_MACHINE_TEXT.pickupVerb, sort: 53, tooltip: HOME_MACHINE_TEXT.pickupTip, enabled: !reason, reason, durationMs: 0 });
}

/** The subtitle under a placed machine. */
export function machineSubtitle(m, { me = 'you', now = Date.now(), ownerName = '' } = {}) {
  // #781: a stand left standing, or a machine part way apart.
  if (isStandRow(m)) return apartStep(m.classTsid, m.step) === 1 ? 'Assembled' : 'Folded';
  if (!isAssembled(m)) return m.loose ? 'A part is loose' : 'Part way apart';
  if (jobRunning(m.job, now)) {
    const left = secondsToString(jobSecondsLeft(m.job, now));
    return m.job.user === String(me) ? `Working · ${left} left` : `In use · ${left} left`;
  }
  if (m.waiting.includes(String(me))) return 'Done · your stuff is waiting';
  return `${ownerName ? `${ownerName}'s machine` : 'Your machine'} · Fuel ${m.fuel}/${MAX_FUEL}`;
}

/** Whether there is anyone else's output in it (the pick up warning). */
export const othersInside = (m, me) => m.waiting.some((u) => u !== String(me));

/* ------------------------------------------------------------------ */
/* Solo: the same rules on the slice                                    */
/* ------------------------------------------------------------------ */

/** A solo machine row: the shared state plus what the site keeps (held, contents). */
export function soloRow(raw) {
  // Kept in the save alone: one whose place is not known stands on the home street, never lost.
  const m = normalizeMachine(raw && typeof raw === 'object' ? { ...raw, place: isPlace(raw.place) ? raw.place : PLACE_STREET } : raw);
  if (!m) return null;
  const contents = {};
  for (const [user, c] of Object.entries(raw.contents || {})) {
    const items = {};
    for (const [cls, n] of Object.entries(c?.items || {})) if (whole(n) > 0) items[cls] = whole(n);
    if (Object.keys(items).length) contents[user] = { items, at: finite(c.at) };
  }
  const job = m.job && raw.job ? { ...m.job, key: String(raw.job.key || ''), recipeId: String(raw.job.recipeId || ''), held: { ...(raw.job.held || {}) }, need: whole(raw.job.need) } : null;
  return { ...m, job, contents, waiting: Object.keys(contents) };
}

/** The job is done (finishMakingKnown): the tank pays, the output waits for its maker. */
export function settleSolo(row, outputs, now = Date.now()) {
  if (!row.job || jobRunning(row.job, now)) return false;
  const job = row.job;
  row.fuel = Math.max(0, row.fuel - whole(job.need));
  const had = row.contents[job.user]?.items || {};
  const items = { ...had };
  for (const [cls, n] of Object.entries(outputs || {})) if (whole(n) > 0) items[cls] = (items[cls] || 0) + whole(n);
  if (Object.keys(items).length) row.contents[job.user] = { items, at: job.readyAt };
  row.job = null;
  row.waiting = Object.keys(row.contents);
  return true;
}

/** expireOldContents: anyone's but the owner's, older than 6 game days (owner null: a machine room, no POL, where the owner's goes too). */
export function expireSolo(row, owner = 'you', now = Date.now()) {
  for (const [user, c] of Object.entries(row.contents)) {
    if (user !== owner && contentsExpired(c.at, now)) delete row.contents[user];
  }
  row.waiting = Object.keys(row.contents);
}

/** The recipe's outputs for a job of qty (making_execute_recipe outputs * count). */
export function jobOutputs(recipe, qty) {
  const out = {};
  for (const o of recipe?.outputs || []) out[o.classTsid] = (out[o.classTsid] || 0) + whole(o.qty) * Math.max(1, whole(qty));
  return out;
}

export { COLLECT_TOOLTIPS, MACHINE_SKILLS, jobRunning, jobSecondsLeft, secondsToString };

/* ------------------------------------------------------------------ */
/* What the owner's (or a key-holder's) game applies once               */
/* ------------------------------------------------------------------ */

const OP_RE = /^hm-[0-9a-f]{16}$/;
export const isMachineOp = (op) => OP_RE.test(String(op || ''));
export const TAKEN_KEEP = 24;

/** The slice: placed ids this save has taken out of the pack, taken ops it has put back, my jobs (for the iMG when they finish). */
export function normalizeSlice(raw) {
  const ids = (list) => (Array.isArray(list) ? list.filter(isMachineOp) : []);
  const jobs = {};
  for (const [op, j] of Object.entries(raw?.jobs || {})) {
    if (isMachineOp(op) && j && typeof j === 'object' && typeof j.key === 'string' && Number.isFinite(Number(j.readyAt))) {
      jobs[op] = { key: j.key, qty: Math.max(1, whole(j.qty)), classTsid: String(j.classTsid || ''), readyAt: finite(j.readyAt), held: { ...(j.held || {}) }, owner: whole(j.owner), machine: String(j.machine || ''), ...(isPlace(j.place) ? { place: String(j.place) } : {}) };
    }
  }
  const machines = Array.isArray(raw?.machines) ? raw.machines.map(soloRow).filter(Boolean) : [];
  return { placed: ids(raw?.placed), taken: ids(raw?.taken).slice(-TAKEN_KEEP), jobs, machines };
}

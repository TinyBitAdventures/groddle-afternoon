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
  roomMachineVerbs,
  secondsToString,
  tankFuel,
} from './machine-rooms.js?v=df4ab767';
import { ASSEMBLY_SKILL, FUEL_PER_CELL, MACHINE_ASSEMBLIES, MACHINE_PART_ITEMS, MACHINE_PART_SOUNDS, MACHINE_STAND, MAX_FUEL, isMachine } from './machines.js?v=93a736f2';
import { hasMasterExploder, machinePartInstallMs } from './imagination-effects.js?v=70169933';
import { INTERIOR, interiorBounds } from './home-decor.js?v=38da0b82';
import { machineRoomLayout } from './machine-rooms.js?v=df4ab767';
import { housePlace, isHousePlace } from './home-floors.js?v=701cdd47';
import { BACK_YARD_OPENING, createBackYardState, homeStreetLayout } from './home-cultivation.js?v=e90ea8c7';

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
 * TOWER_<id>_<floor>).
 */
export const PLACE_STREET = 'street';
export const PLACE_HOUSE = 'house';
const PLACE_RE = /^(street|house|house:[12]|tower:[0-8]|mr:(meadow|besara|forest))$/;
export const isPlace = (p) => PLACE_RE.test(String(p || ''));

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
export const machineGroundY = (place, rx) => (place === PLACE_HOUSE && Number(rx) < 0 ? YARD_GROUND_Y : INTERIOR.floorY);

/**
 * A room's span for placing, in room x (0 at the room's left end): the inner
 * walls of the house (decor wallSegments) or of a Tower floor. #774: the
 * house's ground floor with its back yard (`backYard`, the yard's cultivation
 * state or its { yardLeft }) runs from the yard's far end; `parts` are the
 * stretches a machine stands in, each with its own two ends: the yard (its
 * far end to the way in) and the room (its inner walls).
 */
export function roomSpan(place, decor = null, backYard = null) {
  if (String(place).startsWith('tower:')) {
    const b = interiorBounds({ layout: 'tower' });
    return { lo: b.left, hi: b.right };
  }
  const b = interiorBounds({ wallSegments: decor?.wallSegments });
  if (place === PLACE_HOUSE && backYard) {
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
  placeHome: 'You can only set a machine down in your own home (on your home street, in your house or in your Tower) or in a Community Machine Room.', // ours
  placeHere: (label) => `This ${label} cannot be placed here.`, // machine_stand.js canDrop
  // #730 (G1333, Austin 2026-11-26): ours. Glitch said only placeHere for this too, and the 200 px is
  // measured from where you stand, which Decoration Mode hides (homes-feature setAvatarHidden).
  placeNear: 'Stand further from the other machines to set this one down.',
  // #774: ours, the words a cultivation gets for the same ground (home-cultivation placementCheck).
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

export const machineLabel = (classTsid) => MACHINE_LABELS[classTsid] || String(classTsid || '').replace(/_/g, ' ');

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
 * #730: too near says so (placeNear, ours); the edge and a bad x keep placeHere.
 */
export function placeCheck({ machines = [], rx, layout, span, classTsid, fixed = [], from = null, blocks = [] } = {}) {
  const label = machineLabel(classTsid);
  if (!isHomeMachineClass(classTsid)) return { ok: false, why: 'class', msg: 'That is not a machine.' };
  if (machines.length >= HOME_MACHINES_MAX) return { ok: false, why: 'many', msg: HOME_MACHINE_TEXT.placeMany };
  const x = Math.round(finite(rx, NaN));
  if (!Number.isFinite(x)) return { ok: false, why: 'here', msg: HOME_MACHINE_TEXT.placeHere(label) };
  const parts = spanParts(span);
  if (parts) {
    if (x <= span.lo + MACHINE_EDGE || x >= span.hi - MACHINE_EDGE) return { ok: false, why: 'edge', msg: HOME_MACHINE_TEXT.placeHere(label) };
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
 * floor of the house or of the Tower, never the home street nor a machine room.
 */
export const slidePlace = (p) => isHousePlace(p) || /^tower:[0-8]$/.test(String(p || ''));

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
  const job = raw.job && typeof raw.job === 'object' && Number.isFinite(Number(raw.job.ready ?? raw.job.readyAt))
    ? {
      user: String(raw.job.user ?? ''),
      name: String(raw.job.name || ''),
      qty: Math.max(1, whole(raw.job.qty)),
      startedAt: finite(raw.job.at ?? raw.job.startedAt) + offset,
      readyAt: finite(raw.job.ready ?? raw.job.readyAt) + offset,
    }
    : null;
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
    // #781: how far it is built (current_step_id: 4 assembled, 3 and 2 a part or two off; the
    // stand 1 standing, 0 folded) and whether its top part sits loose (placing_part_step).
    step: apartStep(classTsid, raw.step),
    loose: classTsid !== MACHINE_STAND && (raw.loose === true || raw.loose === 1),
  };
}

/** The tank in js/tools.js's shape (machine-rooms machineTank), for the Make panel and the verbs. */
export const tankOf = (m) => machineTank({ condition: { [m.classTsid]: { remaining: m.fuel } } }, m.classTsid);

/**
 * The verbs a placed machine offers `me`: use / collect / refuel (and Metal
 * Music) as a room machine's (machine-rooms roomMachineVerbs), plus Pick up
 * and the taking-apart verbs for the owner or a key-holder (apartVerbs).
 * ctx: { me, mayTake, learned, fuelCells, skillName, now, musicUpgrade, making (#247: a hand tool's job runs),
 *        upgrades, energy, busy (#781) }
 */
export function placedMachineVerbs(m, ctx = {}) {
  const me = String(ctx.me ?? 'you');
  const now = Number.isFinite(ctx.now) ? ctx.now : Date.now();
  // #781: a machine part way apart, or the stand left standing, has only the taking-apart verbs.
  if (!isAssembled(m)) return ctx.mayTake ? apartVerbs(m, { ...ctx, me, now }) : [];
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
 * them disabled). Not here: putting parts back on where it stands (place, add component, assemble_*):
 * a part picked up is assembled again from the pack, as the remake assembles machines.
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
    return [verbRow('machine_part_pickup', HOME_MACHINE_TEXT.partVerb, HOME_MACHINE_TEXT.standPickupTip, reasonFor(PART_PICKUP_ENERGY), 0, 50)];
  }
  if (!isHomeMachineClass(m.classTsid)) return [];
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
export function apartAct(m, verb) {
  const row = { ...m, step: apartStep(m.classTsid, m.step), contents: { ...(m.contents || {}) } };
  const step = row.step;
  const toStand = () => ({ ...row, classTsid: MACHINE_STAND, step: 1, loose: false, fuel: 0, job: null, contents: {}, waiting: [] });
  if (isStandRow(row)) {
    if (verb === 'disassemble' && step === 1) return { ok: true, row: { ...row, step: 0 }, items: {}, energy: APART_ENERGY, sound: 'STAND1', done: '' };
    if (verb === 'pickup' && step === 0) return { ok: true, row: null, items: { [MACHINE_STAND]: 1 }, energy: PART_PICKUP_ENERGY, sound: '', done: '', part: MACHINE_STAND };
    return { ok: false, why: 'state' };
  }
  if (!isHomeMachineClass(row.classTsid)) return { ok: false, why: 'state' };
  if (verb === 'disassemble' && !row.loose) {
    return { ok: true, row: { ...row, loose: true, job: null, contents: {}, waiting: [] }, items: {}, energy: APART_ENERGY, sound: partOffSound(row), done: '' };
  }
  if (verb === 'pickup' && row.loose) {
    const part = partOff(row);
    const next = step <= 2 ? toStand() : { ...row, step: step - 1, loose: false };
    return { ok: true, row: next, items: { [part]: 1 }, energy: PART_PICKUP_ENERGY, sound: '', done: step <= 2 ? row.classTsid : '', part };
  }
  if (verb === 'disassemble_full' && isAssembled(row)) {
    const items = {};
    for (const p of MACHINE_ASSEMBLIES[row.classTsid].parts) items[p] = (items[p] || 0) + 1;
    return { ok: true, row: toStand(), items, energy: APART_ENERGY, sound: partOffSound(row), done: row.classTsid };
  }
  return { ok: false, why: 'state' };
}

/** A part's (or the stand's) name. */
export const partLabel = (cls) => (cls === MACHINE_STAND ? 'Machine Stand' : MACHINE_PART_ITEMS[cls]?.label || String(cls || '').replace(/_/g, ' '));

function pickupVerb(m, ctx) {
  const label = machineLabel(m.classTsid);
  const learned = Array.isArray(ctx.learned) ? ctx.learned : [];
  const running = jobRunning(m.job, ctx.now);
  let reason = '';
  if (!learned.includes(ASSEMBLY_SKILL)) reason = HOME_MACHINE_TEXT.engineering;
  else if (running) reason = m.job.user === ctx.me ? HOME_MACHINE_TEXT.stillRunning : HOME_MACHINE_TEXT.someoneElse;
  else if (ctx.mine) reason = HOME_MACHINE_TEXT.collectFirst;
  return { id: 'machine_pickup', label: HOME_MACHINE_TEXT.pickupVerb, sort: 53, tooltip: HOME_MACHINE_TEXT.pickupTip, enabled: !reason, reason, durationMs: 0 };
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
  const m = normalizeMachine(raw);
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

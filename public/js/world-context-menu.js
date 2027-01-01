/**
 * RIGHTCLICK (Austin 2026-11-03, right-click audit item 1; decision 1: a right-click on the world
 * may open the verb menu, because a menu is not an act): what a right-click on the world does.
 * game.js runs the answer (openVerbMenu, the signpost's arms menu).
 *
 * - A thing in the world (a tree, an animal, an NPC, a shrine, an item on the ground, another
 *   player): the same verb menu a left click opens, anchored to the thing with its tail, under
 *   the same guards (a menu already open, the Map, a screen effect, Camera Mode, Decorate and
 *   Cultivate) and the same reach rule (behind a floor: the client's line, never a walk).
 * - A one-click thing, where a left click acts at once (the mailbox's Check Mail, a scene
 *   signpost's arm, which runs its verb, and Glitch's one-click items, G661: GLITCH_ONE_CLICK):
 *   the full menu instead. Glitch's Shift+click rule:
 *   control/TSFrontController.as tryAOneClickActionOnALIS 3703-3790 ran an item's oneclick_verb
 *   on a click and opened the menu on Shift+click.
 * - An arm of an ordinary signpost, where a left click travels: the post's arms as a menu (the
 *   client's location chooser for a post of several arms, view/geo/SignpostView.as 382-418), the
 *   arm clicked focused; picking one travels as a click on it would.
 * - Nothing there (the sky, the ground): nothing opens (the browser's menu is stopped,
 *   js/ui/context-guard.js).
 *
 * A right-click never walks, never runs a verb and never cancels the one running (with a verb
 * running nothing opens, as for a left click: openVerbMenu returns). The press that closed a menu
 * does nothing else (game.js verbMenuClosedByPointerAt). Player report 23's rule stands for acting:
 * only the main button acts on the world.
 */

/** One-click things: a left click runs this verb at once; a right-click opens their full menu. */
export const ONE_CLICK_VERBS = Object.freeze({ npc_mailbox: 'view_inbox' });

/**
 * G661: Glitch's one-click items. 24 item classes carried an `itemDef.oneclick_verb` (GSJS items/*.js,
 * e.g. magic_rock.js 1429, note_pole.js 479, wall_switch.js 190), and the client ran it on a click
 * instead of opening the verb menu: control/TSFrontController.as tryAOneClickActionOnALIS 3703-3760
 * (outside decorating, 3736; when the item has a oneclick_verb and you are there or it works from anywhere, 3737)
 * asked for the stack's verbs, then sent that verb if it was enabled (3745-3753: one that wants a
 * target item opened the menu at it, 3748), and otherwise opened the full menu (3755-3758,
 * StateModel.as 30 open_menu_when_one_click_is_disabled = true). LocationInputHandler.as 347 runs it for
 * a click; the keyboard's interaction went the same way (TSFrontController.as 3686). Ours: a click or a
 * tap acts (game.js pointerdown); Enter keeps opening the menu, the keyboard's one way to the other verbs
 * (Shift+F10 and the Menu key are Enter), as do a right-click and a long press.
 *
 * The ones the game has, by item class: the verb as our menu names it, and Glitch's verb id.
 * visitorsOnly: note_pole.js 494 hides read_oneclick from the owner at home (their menu has read and more).
 * clickable_broadcaster: the street toys of Lotha Harte and Icicle Dangles (G679, features/street-toys-feature.js).
 */
export const GLITCH_ONE_CLICK = Object.freeze({
  bag_furniture_cabinet: Object.freeze({ verb: 'cabinet_open', glitch: 'open' }),
  bag_furniture_smallcabinet: Object.freeze({ verb: 'cabinet_open', glitch: 'open' }),
  bag_furniture_wallcabinet: Object.freeze({ verb: 'cabinet_open', glitch: 'open' }),
  clickable_broadcaster: Object.freeze({ verb: 'click_broadcast', glitch: 'click_broadcast' }),
  esquibeth_button: Object.freeze({ verb: 'press', glitch: 'press' }),
  letter_block: Object.freeze({ verb: 'spin', glitch: 'spin' }),
  magic_rock: Object.freeze({ verb: 'talk_to', glitch: 'talk_to' }),
  note_pole: Object.freeze({ verb: 'pole_read', glitch: 'read_oneclick', visitorsOnly: true }),
  npc_spinning_wheel: Object.freeze({ verb: 'spin', glitch: 'spin' }),
  pile_of_currants: Object.freeze({ verb: 'pile_collect', glitch: 'collect' }),
  wall_button: Object.freeze({ verb: 'press', glitch: 'press' }),
  wall_switch: Object.freeze({ verb: 'press', glitch: 'press' }),
});

/** Remake's own one-click items (kept separate from GLITCH_ONE_CLICK so G661 parity stays exact). */
export const OWN_ONE_CLICK = Object.freeze({
  bag_furniture_refrigerator: Object.freeze({ verb: 'cabinet_open' }),
  // An estate's built-in closet, and the same doors in the model homes (js/estate-closet.js).
  bag_cabinet_estate: Object.freeze({ verb: 'cabinet_open' }),
  model_home_closet: Object.freeze({ verb: 'closet_look' }),
  // #1544: Glitch's tower elevator was a signpost with quarter_info; a click opened the floor chooser at once
  // (GSJS locations/tower.js tower_build_elevator; TSFrontController.as 3586-3592, LocationSelectorDialog); Enter too (ENTER_ONE_CLICK).
  tower_elevator: Object.freeze({ verb: 'ride' }),
  // #1716: built-in apartment switches (Fen & Bog) and placed Light Switches flip on a single click outside
  // Decorate mode; right-click / long-press / Enter still opens the verb menu.
  apartment_switch: Object.freeze({ verb: 'apartment_light_toggle' }),
  home_light_switch: Object.freeze({ verb: 'home_switch_flip' }),
  // #1729: the placed switch's target names its item (state.itemClass, which oneClickItem reads first).
  furniture_light_switch: Object.freeze({ verb: 'home_switch_flip' }),
  // Austin 2026-12-26: the Testers' Lab's coats "simply" open the Made for you tab.
  tester_lab_coats: Object.freeze({ verb: 'open' }),
});

/**
 * #385: Glitch's doors. A click on a location door went straight through, never a menu:
 * control/TSFrontController.as startInteractionWith 3600-3607 (a DoorView: startLocationMove with
 * MoveModel.DOOR_MOVE), reached by a click once the walk there ends (engine/AvatarController.as 164-197)
 * and by the keyboard's interaction (465-479). Here that is the
 * location doors features/doors-feature.js draws (`street_door`: shop and tower doors, the subway
 * stations' stairs): a click, a tap or Enter runs their Enter; a door that refuses (locked, a level,
 * a closed instance) still says why. A right-click and a long press open the one-line menu.
 *
 * #987: a Paradise course's way out (`paradise_exit`, game.js spawnParadiseExit), the template's
 * instance_exit door or signpost (main.js 1070-1080, 1172-1180), goes the same way: a click or Enter
 * leaves, a shut one opens the menu that says why.
 */
export const GLITCH_ONE_CLICK_DOORS = Object.freeze({ street_door: 'enter', paradise_exit: 'leave' });

/**
 * I1349 (Austin 2026-12-31): the Door between the floors of a house, yours (js/home-floors.js DOOR_CLASS)
 * and one you visit (features/neighbours-mp-feature.js), goes the way of a street's door, as the client's
 * DoorView did: a click, a tap or Enter takes it. Change style stays in Decorate and on the right-click or
 * long press menu. One still being built has no way through yet, so its menu opens.
 */
export const HOUSE_ONE_CLICK_DOORS = Object.freeze({ furniture_door: 'door_go', mp_home_floor_door: 'floor_go' });

/**
 * Austin 2027-01-01 (mr granberry: some doors open at a click, others ask): the ways in and out of somebody else's home
 * and of a Group Hall, when going through is all there is to do there. Your own door keeps its menu (Enter, Customize, who
 * may come in), which a phone could not reach by a right-click. So does a door you would knock at, as a stray click would
 * call its owner, and a house in a Quarter that only leads to its owner's home street.
 */
export const WAY_IN_DOORS = Object.freeze({
  mp_home_door: Object.freeze(['enter']),
  mp_home_front_door: Object.freeze(['go_outside']),
  mp_home_apartment_door: Object.freeze(['go_back']),
  quarter_lot: Object.freeze(['quarter_apt_in', 'quarter_lot_in', 'quarter_model_in']),
  treehouse_door: Object.freeze(['treehouse_inside']),
  group_hall_room_exit: Object.freeze(['hall_room_leave']),
  group_hall_lot_door: Object.freeze(['hall_room_lot']),
  group_hall_machine_door: Object.freeze(['hall_room_machine']),
  group_hall_library_exit: Object.freeze(['hall_library_leave']),
  hall_library_annex_door: Object.freeze(['hall_library_enter']),
});
/** A Group Hall on its street: a click on the building goes in. Its signpost and Enter keep the menu of every way in. */
const HALL_BUILDING = 'group_hall_lot_marker';

/** PURE: the one way through such a door, of the menu's `verbs` (a list, or a function that gives it); null: its menu. */
function wayIn(thing, verbs) {
  const cls = String(thing?.classId || '');
  const hall = cls === HALL_BUILDING && Boolean(thing.state?.building) && !thing.state.signpost;
  const ids = Object.prototype.hasOwnProperty.call(WAY_IN_DOORS, cls) ? WAY_IN_DOORS[cls] : hall ? ['enter'] : null;
  if (!ids) return null;
  const list = (typeof verbs === 'function' ? verbs() : verbs) || [];
  const verb = list.find((v) => ids.includes(v?.id) && v.enabled !== false);
  return verb && (hall || list.length === 1) ? verb : null;
}

/** PURE: the verb a click on a door runs ('' for a thing that is not a door). */
function doorVerbId(thing) {
  const cls = String(thing?.classId || '');
  for (const list of [GLITCH_ONE_CLICK_DOORS, HOUSE_ONE_CLICK_DOORS]) if (Object.prototype.hasOwnProperty.call(list, cls)) return list[cls];
  return '';
}

/**
 * #1544: one-click things Enter and E run as a door's (game.js openMenuOrDoor), not only a click: the
 * Tower's elevator, whose floors open at once. Glitch's keyboard interaction went the click's way to a
 * signpost with quarter_info (TSFrontController.as startInteractionWith 3586-3592: the
 * LocationSelectorDialog), and the elevator was one (GSJS locations/tower.js tower_build_elevator).
 * Its verb is its OWN_ONE_CLICK one. The Testers' Lab's coats (ours) go the same way.
 */
export const ENTER_ONE_CLICK = Object.freeze(['tower_elevator', 'tester_lab_coats']);

/** PURE (#385): is `thing` a Glitch door, which a click goes through, or a thing Enter runs as one (#1544)? */
export function isOneClickDoor(thing) {
  const cls = String(thing?.classId || '');
  return Boolean(doorVerbId(thing)) || ENTER_ONE_CLICK.includes(cls) || Object.prototype.hasOwnProperty.call(WAY_IN_DOORS, cls);
}

/**
 * G661: the other 12 of the 24, and why none is in GLITCH_ONE_CLICK. newxp_chain already pulls on a
 * click (its own hit area, features/newxp-feature.js), so it never had a menu to skip.
 */
export const GLITCH_ONE_CLICK_ABSENT = Object.freeze({
  bag_sdb: 'not in the game',
  esquibeth_note_1: 'not a thing in the game (the notes are set into the glyph, quest-rooms/esquibeth.js)',
  esquibeth_note_2: 'not a thing in the game',
  esquibeth_note_3: 'not a thing in the game',
  esquibeth_note_4: 'not a thing in the game',
  esquibeth_note_5: 'not a thing in the game',
  gol_sign: 'not in the game',
  home_sign: 'not in the game (the Magic Rock replaced it, features/homes-feature.js 1252)',
  mountain_lantern: 'not in the game',
  newxp_chain: 'already pulls on a click (features/newxp-feature.js)',
  newxp_door: 'not in the game',
  switch_simple: 'not in the game',
});

/**
 * Things whose classId is not the item's own, and the item each is: the home street's pole and pile
 * (features/home-street-mp-feature.js), the Greedy Street story button (game.js, "a wall_button item"),
 * the Clubhouse's ENTER button (quest-rooms/clubhouse.js, items/wall_button.js). Home storage says its
 * item in state.itemClass (a cabinet's, never a Storage Display Box's: those lost their one-click verb,
 * TSFrontController.as 3760).
 */
export const ONE_CLICK_ITEM_OF = Object.freeze({
  mp_note_pole: 'note_pole',
  mp_currant_pile: 'pile_of_currants',
  greedy_story_button: 'wall_button',
  clubhouse_wall_button: 'wall_button',
});

/**
 * A community map's own people and things (js/map-creatures.js `click`): their target is marked `firstVerb`, and a
 * click runs the first of its verbs that can be done now. Which one that is changes with what you carry and what
 * you have done, so it is never one id; with none to do the menu opens and says why.
 */
const firstVerb = (verbs) => (verbs || []).find((v) => v?.id && v.enabled !== false && !v.picker) || null;

/** PURE: the Glitch item a thing is, for the one-click list. */
export function oneClickItem(thing) {
  const cls = String(thing?.classId || '');
  return String(thing?.state?.itemClass || ONE_CLICK_ITEM_OF[cls] || cls);
}

/** PURE: the verb a left click on `thing` runs at once, or '' (the menu opens). */
export function oneClickVerbId(thing) {
  if (!thing) return '';
  const cls = String(thing.classId || '');
  if (Object.prototype.hasOwnProperty.call(ONE_CLICK_VERBS, cls)) return ONE_CLICK_VERBS[cls];
  if (doorVerbId(thing)) return doorVerbId(thing);
  const item = oneClickItem(thing);
  if (Object.prototype.hasOwnProperty.call(GLITCH_ONE_CLICK, item)) return GLITCH_ONE_CLICK[item].verb;
  return Object.prototype.hasOwnProperty.call(OWN_ONE_CLICK, item) ? OWN_ONE_CLICK[item].verb : '';
}

/** PURE: does a left click on `thing` act at once (no menu)? */
export function isOneClick(thing) {
  return Boolean(oneClickVerbId(thing));
}

/**
 * PURE (G661, #385 doors): what a left click on a Glitch one-click thing does, given the menu's verbs for it now:
 * { kind: 'run', verb } when its verb is there and enabled (and needs no pick from the pack: a verb
 * that asks for one opens the menu, as the client opened it at the target item); else { kind: 'menu' }
 * (open_menu_when_one_click_is_disabled); null for a thing that is not one (the menu as ever).
 * `verbs`: the list, or a function that gives it (asked only for a thing on the list).
 */
export function oneClickChoice(thing, verbs = []) {
  if (thing?.firstVerb === true) {
    const verb = firstVerb(typeof verbs === 'function' ? verbs() : verbs);
    return verb ? { kind: 'run', verb } : { kind: 'menu' };
  }
  const way = wayIn(thing, verbs);
  if (way) return { kind: 'run', verb: way };
  const item = oneClickItem(thing);
  const door = doorVerbId(thing) ? { verb: doorVerbId(thing) } : null;
  const entry = door
    || (Object.prototype.hasOwnProperty.call(GLITCH_ONE_CLICK, item) ? GLITCH_ONE_CLICK[item] : null)
    || (Object.prototype.hasOwnProperty.call(OWN_ONE_CLICK, item) ? OWN_ONE_CLICK[item] : null);
  if (!entry) return null;
  if (entry.visitorsOnly && thing?.state?.owner) return { kind: 'menu' };
  const list = typeof verbs === 'function' ? verbs() : verbs;
  // A door with a second way through (a row marked `through`: the hall machine room's arch, which
  // leads out and into the hall's room) asks which, with its menu.
  if (door && (list || []).some((v) => v?.through && v.enabled !== false)) return { kind: 'menu' };
  const verb = (list || []).find((v) => v?.id === entry.verb);
  if (!verb || verb.enabled === false || verb.picker || verb.id === 'feed') return { kind: 'menu' };
  return { kind: 'run', verb };
}

/**
 * PURE: what a right-click on the world does.
 * @param {{ blocked?: string, board?: { scene?: boolean }|null, thing?: object|null, outOfReach?: boolean }} o
 *   blocked: why nothing may open now ('' when it may: game.js checks the guards);
 *   board: the signpost arm under the pointer; thing: the thing under it (pickInteractableAt);
 *   outOfReach: the thing is behind a floor and no walk-over reaches it.
 * @returns {{ kind: 'none'|'arms'|'scene-arm'|'menu'|'out-of-reach', why?: string }}
 */
export function worldContextAction({ blocked = '', board = null, thing = null, outOfReach = false } = {}) {
  if (blocked) return { kind: 'none', why: blocked };
  if (board) return { kind: board.scene ? 'scene-arm' : 'arms' };
  if (!thing) return { kind: 'none', why: 'nothing' };
  if (outOfReach && !/^pc_/.test(String(thing.classId || ''))) return { kind: 'out-of-reach' };
  return { kind: 'menu' };
}

/**
 * PURE: a post's arms as menu rows, top first (their numbers): each row takes its road.
 * `boards`: [{ board }]; `inGame(board)`: the road leads to a street in the game; `label(board)`;
 * `tip(board)`: the row's tip, when not "Take this road to <label>" (a quarter's blocks, G1186);
 * `count(board)`: words on the row's right, or '' (an apartment tower's lift: "8 for sale").
 * `notInGame`: the reason a road that leads nowhere in the game shows.
 * @returns {{ id: string, label: string, tip: string, disabled: boolean, reason: string }[]}
 */
export function signpostArmRows(boards, { inGame = () => true, label = (b) => b?.label?.text || '', tip = null, count = null, notInGame = '' } = {}) {
  const ordered = [...(boards || [])].sort((a, b) => (Number(a.board?.key) || 99) - (Number(b.board?.key) || 99) || (a.board?.index || 0) - (b.board?.index || 0));
  return ordered.map(({ board }, i) => {
    const ok = inGame(board);
    const name = label(board) || 'This road';
    const right = count ? String(count(board) || '') : '';
    return { id: String(i), label: name, tip: (tip && tip(board)) || `Take this road to ${name}${right ? ` (${right})` : ''}`, disabled: !ok, reason: ok ? '' : notInGame, board, ...(right ? { count: right } : {}) };
  });
}

/**
 * Visiting real players' homes in multiplayer, and house keys (register
 * G328). In the original you could walk onto anyone's home street (the
 * player menu's Visit Home Street, the keyring's Visit, a Visiting Stone's
 * random visit), see their house and yard as they kept them, and stand
 * there with them; their house let in a key-holder, or anyone the owner let
 * in after a knock. The rules and copy are js/neighbours-mp.js; the sources
 * are named there.
 *
 * - What a home looks like is the owner's save, read by the site
 *   (groddle-afternoon-site src/Neighbours.php, groddle/v1/homes/<id>), never
 *   anything a visitor sends. The homes feature builds the scene from it
 *   (homes-feature visitorHomeScene: the street's look and house, the yard's
 *   cultivations, the house's furniture and back yard), display only, with
 *   the visitor's own home put back untouched.
 * - Presence: the visitor and the owner share the realtime server's HOME_<id>
 *   (the street) or HOUSE_<id> (the house) through realtime-feature's
 *   realtimeStreet query; homes.go lets nobody but the owner onto either
 *   without the pass the site signed, and into the house only with a key or
 *   after the owner let them in.
 * - The door: Go inside with a key, else Knock on the door (the owner, at
 *   home, gets the source's prompt: Ok, let them in / Nope, don't answer the
 *   door, 20 seconds). A key-holder coming in is told to the owner.
 * - Keys: Menu, House Keys, and the Magic Rock's Keys on your home street
 *   ("Keys can be found at your Magic Rock."): the keyring (Keys from
 *   friends with Visit; Your house: give a buddy a key, revoke one). A key
 *   given or taken back reaches the holder at once through the realtime
 *   server, which walks a holder whose key was taken out of the house.
 * - Visiting Stones in multiplayer (street-furniture-feature asks
 *   neighboursMpApi): Visit goes to a random opted-in real player, Get
 *   visitors and Stop random visitors are the site's opt-in
 *   (visiting_can_opt_in: level 4, a home, 3 cultivated items, a Butler).
 *   Solo's authored neighbours (js/neighbours.js) are solo only.
 *
 * Multiplayer only (engine.mode and engine.query('realtimeClient')): in solo
 * nothing here runs and no hook answers.
 *
 * Slice 2 (register G328):
 * - The owner's Butler stands at its post on their home street for visitors
 *   (drawn from the owner's save: name, parts, post), greets them and takes
 *   a package (a stack from the pack, with or without a message) or a
 *   message (bag_butler.js leave_package / leave_message). The realtime
 *   server (homes_help.go butler_leave) asks the site
 *   (src/ButlerParcels.php), which takes the package out of the visitor's
 *   ledger at once and keeps the parcel for the owner. The owner's game
 *   adds waiting parcels to its own Butler on load (and at once when told,
 *   butler_parcel); the Butler hands them over as it does a neighbour's
 *   (butler-feature handOver), the site moving a package into the owner's
 *   ledger first (butlerApi.setParcelHook).
 * - Ticket 112: the gift the owner leaves with the Butler for visitors is
 *   kept by the site (src/ButlerGifts.php), not the save, so a visitor gets
 *   one while the owner is away: the realtime server (homes_help.go) asks
 *   the site when a visitor comes onto the home street, which notes the
 *   visit and credits the visitor one of the gift, once per visitor per
 *   class (bag_butler.js giveGift); the visitor is told (butler_gift) and
 *   the owner, online, too (butler_visit). The owner's game reads the stock
 *   and the visits into its Butler (applyButlerStock) for the give verb and
 *   "who visited?", gives through the site (butlerApi.setGiftHook), and
 *   brings a gift its save held from before into the site's stock once
 *   (butler/stock/adopt).
 * - Visitors tend the owner's gardens: the home street's are public (G777,
 *   #354, #364: include/garden.js isPublic 1244-1247, main.js doGardenAction
 *   6513-6518), the back yard's need a key (garden_new.js tend: the owner or
 *   a key-holder). A garden verb asks the site first (yard1205: askTend):
 *   it runs on copies of the plots, pack and stats with the page's draws,
 *   and each water, plant, clear, harvest or Guano it would do goes to the
 *   site (src/HomeTending.php), which checks it against the owner's stored
 *   gardens and keeps it; only on its yes does the verb run here with those
 *   draws, pay and count (a missed roll changes no plot and runs here alone,
 *   as in solo; a refused plot shows as the site holds it). The owner's game applies the waiting acts to its
 *   own gardens (on load, and at once through home_tend_tell), and the
 *   others on that street see it too. A back yard garden without a key
 *   still says "That belongs to <name>." On the home street the planter
 *   has the first minute on the ripe crop (include/garden.js 1042-1046,
 *   GardenView.as 481-486; homePlotHeld), the owner's own planting too.
 * - Counted from these acts: neighbors_resources_tended, water_garden_for_others,
 *   give_bag_butler (reimagined: GSJS never counts them),
 *   herb_seeds_planted_for_others (include/garden.js:394-396), and the
 *   owner's hosted_party (crowded_house, house_party: locations/home.js:55-66,
 *   told by the server).
 *
 * A visited street's Patches, trees, animals, rocks and resource nodes and
 * their visitor verbs are features/yard-verbs-mp-feature.js; the Magic
 * Rock's daily iMG from visitors is features/home-pool-mp-feature.js.
 *
 * The Tower (MPVISIT): the owner's Tower stands on their street as they
 * built it (homes-feature visitorHomeScene, from the site's copy of their
 * Tower and its floors). The source's Tower is a public home location: anyone
 * the owner has not blocked may Enter it (locations/tower.js:2-22,
 * inc_pols.js:452-458) and ride the elevator to every floor (its signposts
 * lead back into the Tower with no check, tower.js:584-620). Its furniture
 * stays the owner's: furniture_base's pickup, flip, upgrade and style are
 * the owner's alone (furniture_tower_chassis.js:64-339), so a visitor looks.
 * Each floor is TOWER_<id>_<floor> on the realtime server, the owner's too,
 * so the owner and visitors on a floor see each other.
 * G795: once the owner starts a floor at the Workbench, a visitor may ride to
 * the floor under construction and help build it: its Workbench's construct
 * (items/tower_expander.js offerJobs; items/include/jobs.js has no owner
 * check) opens the floor's shared project (features/home-street-mp-feature.js
 * towerFloorVisit, the realtime server's kind "tower"). Starting a floor and
 * the Tower's other verbs stay the owner's. On that floor a visitor keeps to
 * the planks, as the owner does (tower_build_expansion, clampToExpansion).
 *
 * QA: canvas data neighboursVisit (owner:room), neighboursKeys (given/received
 * counts), neighboursLast, neighboursButler (the visitor Butler: name@x),
 * neighboursParcels (merged into my Butler), neighboursButlerStock (ticket
 * 112: my Butler's gift on the site, class:count, and the visits it noted),
 * neighboursButlerGifts (gifts a Butler gave me this session), neighboursTended (acts applied
 * to my gardens / acts the site took from me); window.groddleNeighbours in
 * multiplayer.
 */

import { playerStillUrl } from '../buddy-list.js?v=cf1b1f9d';
import { cleanRoomNo, homeRoomNo, homeRoomOfKey, placeName, readPlaceName, readRoomYard } from '../home-rooms.js?v=6bb87bd6';
import { homeKindRow, isRoomOf } from '../home-kinds.js?v=c82a73fb';
import { itemName } from '../item-names.js?v=02574403';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { runStreetTransition } from '../screen-fx.js?v=16dd8154';
import { waitForSceneTextures } from '../start-backdrop.js?v=e69844d6';
import { isFailed, isLoaded, whenLoaded } from '../textures.js?v=11bd5173';
import { STREET_INDEX } from '../street-loader.js?v=59ab0eb2';
import { ITEM_CATALOG, addItem, countItem, listPackItemSlots, removeItem } from '../inventory.js?v=f2b875a0';
import { withoutOpened } from '../guests-may-take.js?v=9249f7a2';
import { keptCopies, keptLeaves, keptWhy } from '../kept-items.js?v=99d9e3d2';
import { copyPicks, filterUnkeptPicks, leavingWire, markLeaving, pickKey, receiveWire, takeCopies } from '../copy-picks.js?v=1bbd017b';
import { TOOL_CONDITION_CATALOG } from '../tools.js?v=b7d8e78e';
import { cultivationDef, homeStreetLayout } from '../home-cultivation.js?v=e4f865dc';
import { clearPlot, fertilizePlot, getPlot, harvestPlot, listPlantableSeeds, plantPlot, tickGarden, waterPlot } from '../garden.js?v=e14b05cc';
import { BUTLER_RIG_SCALE, ButlerPainter, butlerRigNow, loadButlerRig } from '../butler-rig.js?v=6ba5033b';
import { BUTLER, BUTLER_INFO, butlerInfoText, butlerPostRx, normalizeButlerParts } from '../butler.js?v=ec3aad02';
import { butlerApi } from './butler-feature.js?v=dfcced16';
import { BUTLER_FEAT, BUTLER_ROUNDS_TEXT, addGiven, butlerRoundRows, butlerRoundsFor, noteButler } from '../butler-rounds.js?v=cf36217e';
import { ButlerTick } from '../butler-tick.js?v=f60379f2';
import { standsOnTowerRoof, towerRoofSpot } from './home-tower-feature.js?v=2fae14d4';
import { ROOF_FALL, ROOF_HATCH_TEXT, offUpperRoof, onInteriorRoof, roofHatchExit, towerRoofEntryFloor, houseHatchLeadsInside } from '../roof-hatch.js?v=dfce2f9c';
import { homesFeature, visitorHomeScene, visitorHomeState, HOME_DOOR_PICTURE, climbDownHouseHatch, climbOntoHouseRoof, roofFallSpot } from './homes-feature.js?v=2ee66be3';
import { FALL_ARRIVE_ABOVE, FALL_CHAIN_MAX_MS, FALL_MAX_MS, chainFallCheck, cutFloorLines, fallCheck, fallCut, fallDone, holeUnder, landingX } from '../home-floor-holes.js?v=8091c12f';
import { createHomeLink, HOME_LINK_VIA } from '../home-link.js?v=daeadf23';
import { visitRadio } from '../vine-radio.js?v=73986513';
import { HOUSE_RADIO_CLASS, visitHouseRadio } from '../house-radio.js?v=38b3635f';
import { homeMusicFile } from '../homes.js?v=4984e897';
import { APARTMENT_ROOM_TEXT, APARTMENT_TSID, isBogApartmentHere, setBogApartment } from '../apartment.js?v=4cc77e7a';
import { isBogApartmentStreet } from '../bog-apartments.js?v=1f5b2a60';
import { TREEHOUSE_TEXT, TREEHOUSE_TSID, treehouseLotName } from '../treehouse.js?v=45817143';
import { treehouseStoreStep, treehouseStoreVerbs } from '../treehouse-store.js?v=f6203f08';
import { registerTreehouseStore } from '../treehouse-store-view.js?v=624114f2';
import { MODEL_SCENE_TEXT, loadModelHome, modelHomeFile, takeModelStairs } from '../model-home-scene.js?v=cf50dce6';
import { modelLayoutOf } from '../quarter.js?v=ad7593a3';
import { LOCATION_NAME_EVENT } from '../location-name.js?v=6c24fd9d';
import { HIDDEN_OWNER } from '../quarter-lot-look.js?v=d3f1cff3';
import { streetStyleFor } from '../home-styles.js?v=b142872e';
import { visitGardenPlots, visitSceneKey } from '../home-live.js?v=40923b85';
import {
  INSIDE_HOUSE,
  BUTLER_MESSAGE_MAX,
  KEY_VERB,
  NEIGHBOURS_TEXT as T,
  NEIGHBOUR_COUNTERS,
  VISITOR_BUTLER_CLASS,
  VISITOR_BUTLER_TEXT as BT,
  VISITOR_BUTLER_VERBS as BV,
  VISIT_VERB,
  applyButlerStock,
  applyTendAct,
  butlerGiftOp,
  createVisitPassKeeper,
  doorVerbs,
  givenLine,
  holdsKeyFrom,
  passKeys,
  roommateText,
  visitKeyFlag,
  visitKeyPlaces,
  keysGivenTo,
  mayOpenApartment,
  tendGardensFor,
  HOME_PLANTER_HOLD_LINE,
  homePlotHeld,
  homeStreetFor,
  homeStreetName,
  hostedCounters,
  houseName,
  isButlerVisitOp,
  isSiteParcel,
  keyCandidates,
  mayTendBalcony,
  mayTendYard,
  mergeParcels,
  normalizeHomeView,
  normalizeKeys,
  normalizeNeighboursSlice,
  homeVisitKey,
  homeVisitSeen,
  normalizeParcels,
  normalizeButlerStock,
  normalizeGiftAnswer,
  normalizeTendActs,
  GIFT_QUEST,
  isOwnerStackId,
  ownerStackLock,
  ownerStacksFor,
  giftedThisQuest,
  noteGift,
  outText,
  hiddenRefusalText,
  plotsSnapshot,
  possessive,
  readVisitScene,
  visitReloadPlan,
  receivedLine,
  sharedHomeStreet,
  summonHomePlace,
  tendAct,
  tendCounters,
  tendedText,
  TENDED_KEEP,
  takeFreshTendActs,
  visitedTowerName,
  visitSceneTsid,
  forgetInside,
  insideProof,
  lostInside,
  rememberInside,
  normalizePlaceAccess,
  placeLockedText,
} from '../neighbours-mp.js?v=d745bceb';
import { homeKind, homeShown, keyHomes, receivedWords, yourHome } from '../home-keys.js?v=bee72e54';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { butlerCarries, registerButlerDrop } from '../butler-drop.js?v=0a9daaf8';
import { takeDragged } from '../drag-stack.js?v=b537d097';
import { worldPoint } from './world-drop-feature.js?v=ff3ad646';
import { clampToExpansion, elevatorStops, floorJobFor, TOWER_JOBS } from '../home-tower.js?v=435573f9';
import { countStart } from '../ui/count-chooser.js?v=aa3089ab';
import { createItemPicker } from '../ui/item-picker.js?v=a142da40';
import { markOff } from '../ui/why-off.js?v=98613a13';
import { characterOf } from '../character-guard.js?v=510034a7';
import { keptLine } from '../kept-with-you.js?v=62cbfd95';
import { copyIcon } from '../books.js?v=fba540f4';

export const NEIGHBOURS_MP_FEATURE_ID = 'neighbours-mp';
const OWN_VERBS = new Set([VISIT_VERB.id, KEY_VERB.id, 'neighbour_noop']);
const BUTLER_VERB_IDS = new Set(Object.values(BV).map((v) => v.id));
/** I1669: the longest a friend's loading card stays up to have its Features: line read. */
const CARD_LIST_MS = 1000;
const CLASS_DOOR = 'mp_home_door';
const CLASS_GATE = 'mp_home_gate';
const CLASS_FRONT = 'mp_home_front_door';
const CLASS_TOWER = 'mp_home_tower';
const CLASS_LIFT = 'mp_home_tower_elevator';

/**
 * PURE: a visitor's Elevator verbs, one ride per stop (home-tower.js elevatorStops), the floor they stand on off.
 * #1105: the top floor first and the ground floor last, as the owner's Elevator panel lists them (home-tower-feature
 * renderElevator) and as Glitch's elevator stacked its Lobby under the floors (LocationSelectorDialog.as 474:
 * exit_bt.y below the button grid). Number keys follow floor numbers (1 = ground floor at the bottom, up to 9).
 */
export function liftVerbs(stops = [], floor = 0) {
  return [...stops].reverse().map((row) => ({
    id: `ride:${row.index}`,
    label: `ride to ${row.label}`,
    tooltip: 'Go to another floor',
    enabled: row.index !== floor,
    reason: row.index === floor ? 'You are here.' : '',
    key: row.index < 9 ? String(row.index + 1) : '',
  }));
}
const CLASS_TOWER_EXIT = 'mp_home_tower_exit';
/** #1009: the top floor's roof hatch (home-tower-feature drawTowerHatch): out onto the Tower's top. */
const CLASS_TOWER_HATCH = 'mp_home_tower_hatch';
/** #1008: the top floor's roof hatch of a flat-roofed house (homes-feature visitorHomeScene): out onto its roof. */
const CLASS_HOUSE_HATCH = 'mp_home_house_hatch';
/** The door out of someone's apartment, back to its hall (js/apartment.js). */
const CLASS_APT_EXIT = 'mp_home_apartment_door';
/** The door out of someone's treehouse, back onto its porch (js/treehouse.js). */
const CLASS_TREE_EXIT = 'mp_home_treehouse_door';
/** #1060: the treehouse yard's Back Gate (homes-feature treehouseGateSprite): back onto the porch, as its door. */
const CLASS_TREE_GATE = 'mp_home_treehouse_gate';
/** A model home's front door, back out to its street (js/model-home-scene.js), and the stairs between its floors. */
const CLASS_MODEL_EXIT = 'mp_home_model_door';
const CLASS_MODEL_GATE = 'mp_home_model_gate';
const CLASS_MODEL_STAIRS = 'mp_home_model_stairs';
/** #2071: an extra Quarter lot house's front door, back out to its Quarter block. */
const CLASS_LOT_EXIT = 'mp_home_lot_door';
/** R5 (G1313): a Door between the visited house's floors (furniture_door.js: no verb asks who you are). */
const CLASS_STAIRS = 'mp_home_floor_door';
/** G795: the Workbench on the floor under construction (tower_expander). */
const CLASS_BENCH = 'mp_home_tower_bench';
/** gifts-feature's wrapped Gift Box (js/gifts.js GIFT_WRAPPED). */
const GIFT_WRAPPED_CLASS = 'bag_gift_box_wrapped';

const STYLE = `
.keys-shade { position: fixed; inset: 0; z-index: var(--z-screen); display: grid; place-items: center; padding: var(--sp-8); background: color-mix(in srgb, var(--c-sage-23) 45%, transparent); }
.keys-shade[hidden] { display: none; }
.keys-panel { width: min(30rem, 100%); max-height: calc(100vh - 2rem); max-height: calc(100dvh - 2rem); overflow: auto; overscroll-behavior: contain; border-radius: var(--radius-2xl); padding: var(--sp-8) var(--sp-9) var(--sp-9);
  background: var(--surface-card); color: var(--c-sand-28); box-shadow: var(--shadow-3); font: var(--fs-base)/var(--lh-loose) var(--font-system); }
.keys-panel h2 { margin: 0 0 var(--sp-1); font-size: var(--fs-xl); }
.keys-panel .keys-sub { margin: 0 0 var(--sp-5); opacity: 0.8; }
.keys-panel h3 { margin: var(--sp-7) 0 var(--sp-3); font-size: var(--fs-lg); color: var(--c-lime-49); }
.keys-panel p { margin: var(--sp-3) 0; }
.keys-panel .keys-close { float: right; border: 0; padding: 0.2rem 0.55rem; color: var(--c-sand-28); background: transparent; font-size: var(--fs-2xl); line-height: var(--lh-none); cursor: pointer; }
.keys-panel .keys-tabs { display: flex; gap: var(--sp-3); margin: 0.2rem 0 var(--sp-3); }
.keys-panel .keys-tabs button { font: inherit; font-weight: 700; border: 0; border-radius: var(--radius-pill); padding: 0.3rem 0.8rem; cursor: pointer; color: var(--text-heading); background: var(--surface-parchment); }
.keys-panel .keys-tabs button[aria-pressed="true"] { color: var(--text-inverse); background: var(--c-lime-60); }
.keys-panel ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-3); }
.keys-panel li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem var(--sp-5); padding: 0.45rem var(--sp-5); border-radius: var(--radius-md); background: var(--surface-parchment); }
.keys-panel li .key-what { flex: 1 1 12rem; }
.keys-panel li .key-what small { display: block; opacity: 0.8; }
.keys-panel button.key-act { font: inherit; font-weight: 700; border: 0; border-radius: var(--radius-md); padding: 0.3rem var(--sp-5); cursor: pointer; color: var(--text-moss); background: var(--surface-moss); box-shadow: inset 0 0 0 2px var(--c-lime-85); }
.keys-panel button.key-act:is(:disabled, [aria-disabled="true"]) { opacity: 0.55; cursor: default; }
.keys-panel .keys-none { opacity: 0.75; font-style: italic; }
.keys-panel .keys-place { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-3); margin: var(--sp-3) 0; }
.keys-panel .keys-place button { font: inherit; font-weight: 700; border: 0; border-radius: var(--radius-pill); padding: 0.25rem 0.75rem; cursor: pointer; color: var(--text-heading); background: var(--surface-parchment); }
.keys-panel .keys-place button[aria-pressed="true"] { color: var(--text-inverse); background: var(--c-lime-60); }
.keys-panel .keys-roommate { padding: 0.45rem var(--sp-5); border-radius: var(--radius-md); background: var(--status-warn-soft); }
.keys-panel .keys-note { min-height: 1.4em; margin-top: var(--sp-5); font-weight: 600; color: var(--c-lime-49); }
.keys-panel .keys-note[data-tone="bad"] { color: var(--text-danger); }
.keys-panel textarea { box-sizing: border-box; width: 100%; min-height: 5.5rem; margin: var(--sp-3) 0; padding: 0.45rem 0.55rem; border-radius: var(--radius-md); border: 2px solid var(--c-sand-86); font: inherit; resize: vertical; background: var(--surface-bright); color: var(--c-sand-28); }
/* Report 227: the buttons stay in view at the foot of a long pick list (the panel scrolls, they do not). */
.keys-panel .butler-actions { display: flex; flex-wrap: wrap; gap: var(--sp-4); justify-content: flex-end; align-items: center;
  position: sticky; bottom: calc(-1 * var(--sp-9)); z-index: var(--z-raised);
  margin: var(--sp-3) calc(-1 * var(--sp-9)) calc(-1 * var(--sp-9)); padding: var(--sp-5) var(--sp-9) var(--sp-9);
  background: var(--surface-card); box-shadow: 0 -6px 6px -6px color-mix(in srgb, var(--c-sand-28) 30%, transparent); }
`;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/** The model home words a visit needs that the scene has none for (ours). */
const MODEL_VISIT_TEXT = Object.freeze({
  label: (name) => `${name ? possessive(name) : "Someone's"} estate`,
  into: (name) => `Into ${name ? possessive(name) : 'their'} estate`,
});

/**
 * PURE: the plots of garden `id` in yard `yard` as `view` keeps them, or null: visitGardenPlots, for a view read at one of
 * the owner's further homes. There the room stands where the first of its kind would (neighbours-mp.js homeAnswerAt), so
 * a second apartment's 'balcony:1' is view.homes.apartment and the first one's 'balcony' is in no part of it. Reading them
 * by the number alone found nothing, so a visitor's watering there was lost from their view (as #1899 was at the first).
 */
export function gardenPlotsAt(view, yard, id) {
  const at = readPlaceName(view?.at);
  const own = at ? readRoomYard(yard) : null;
  if (!own || own.kind !== at.kind) return visitGardenPlots(view, yard, id);
  if (own.room !== at.room) return null;
  // A kind with no first home has no bare yard name: home-live.js reads the one the view is at.
  return visitGardenPlots(view, homeKindRow(own.kind).firstRoom === 0 ? own.yard : yard, id);
}

/** Place doors: the places in the publish line's order. */
const PLACE_KEYS = ['house', 'apartment', 'treehouse'];

function createSession(engine, client) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  /** The home being visited: { owner, name, view, room, returnTo, key, letIn, targets, gardens }. */
  let visit = null;
  let keys = null;
  let visitors = null;
  /** Place doors (ours): my places' door settings from the site (normalizePlaceAccess), or null before it answers. */
  let access = null;
  let accessBusy = false;
  let busy = false;
  let knocking = 0;
  /** Visit scenes being shown now (show(): the visit is set before its scene is entered). */
  let showing = 0;
  let needRejoin = false;
  let last = '';
  let tab = 'received';
  /** Apartment keys: the place the "Your house" tab gives keys to, 'house' or 'apartment' (shown only with an apartment). */
  let keyPlaceTab = 'house';
  let choosing = false;
  let note = '';
  let noteTone = 'good';
  /** Knocks at my door now: visitor id -> prompt uid. */
  const knocks = new Map();
  /** Slice 2: the slice saved with the game (tending applied, owners gifted). */
  const slice = normalizeNeighboursSlice(savedSlice);
  /** The held gift quest's count (report 128), null when it is not held. */
  const giftsCounted = () => {
    const quest = engine.questState?.active?.[GIFT_QUEST];
    return quest ? Number(quest.progress?.[NEIGHBOUR_COUNTERS.gifts]) || 0 : null;
  };
  slice.gifted = giftedThisQuest(slice.gifted, giftsCounted());
  /** The owner's Butler on a visited street: { box, sprite, painter, source, target, t, greeted, busy }. */
  let vb = null;
  /** Acts on the owner's gardens waiting to go to the site; the site's answers counted. */
  let tendQueue = [];
  let tendTimer = 0;
  let tendSent = 0;
  let tendApplied = 0;
  let parcelsMerged = 0;
  let lastGardenScan = 0;
  let liveLast = '';
  let liveRebuilds = 0;
  // #1303: upper-floor fall-through rug state while visiting someone's house.
  let holeScene = null;
  let holePrevX = null;
  let holeFall = null;
  let holeGraceId = null;
  let holeLast = '';

  // #1021: the account's own id while the socket has none (a window waiting on Play here), as
  // home-street-mp-feature's: your home is still yours, its street still named.
  const me = () => Number(client.me?.id) || characterOf() || 0;

  function publish() {
    engine.setData?.('neighboursVisit', visit ? `${visit.owner}:${visit.room}${visit.room === 'tower' || (visit.room === 'interior' && visit.floor) ? `:${visit.floor}` : ''}` : '');
    engine.setData?.('neighboursKeys', keys ? `${keys.given.length}/${keys.received.length}` : '');
    engine.setData?.('neighboursKeyPlace', keyHomes(keys).length > 1 ? homeShown(keys, keyPlaceTab) : '');
    engine.setData?.('neighboursAptKey', visit ? String(visit.aptKey === true) : '');
    engine.setData?.('neighboursLast', last);
    engine.setData?.('neighboursAllow', visitors ? String(visitors.allow === true) : '');
    engine.setData?.('placeAccess', access ? [...PLACE_KEYS, ...Object.keys(access.places).filter((p) => p.includes(':'))].map((p) => `${p}:${access.places[p] ? access.access[p] : '-'}`).join(' ') : '');
    engine.setData?.('neighboursButler', vb?.target ? `${vb.name}@${Math.round(vb.box.x)}` : '');
    // PORCH: the owner's Mailbox on their street (where they moved it, else the house's sign corner).
    engine.setData?.('neighboursMailbox', visit?.room === 'street' && Number.isFinite(visit.mailboxX) ? String(Math.round(visit.mailboxX)) : '');
    engine.setData?.('neighboursParcels', String(parcelsMerged));
    engine.setData?.('neighboursTended', `${tendApplied}/${tendSent}`);
    engine.setData?.('neighboursHoles', visit?.room === 'interior' && visit.floor > 0 && Array.isArray(visit.holes) ? visit.holes.map((h) => `${h.upgradeId}:${h.x1}-${h.x2}`).join(',') : '');
    engine.setData?.('neighboursFallLast', holeLast);
  }

  function notice(text, ms = 3600) {
    if (!text) return;
    last = text;
    engine.toast?.(text, ms);
    engine.pushActivity?.(text);
    publish();
  }

  // —— The site ——
  async function loadKeys() {
    try {
      keys = normalizeKeys(await account.houseKeys());
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
    }
    if (visit) {
      // I772: a key opens one home, so the keys to where this visit is.
      const at = visitKeyPlaces(visit);
      visit.key = visit.key || holdsKeyFrom(keys, visit.owner, at.key);
      visit.aptKey = visit.aptKey || holdsKeyFrom(keys, visit.owner, at.aptKey);
    }
    render();
    publish();
    return keys;
  }

  /** Place doors: my places' settings, read again from the site. */
  async function loadAccess() {
    try {
      access = normalizePlaceAccess(await account.placeAccess());
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
    }
    publish();
    return access;
  }

  /**
   * Place doors: one place's setting changed at the site, then told to the realtime server (the site's
   * proof), which walks out whoever it no longer lets in. True once the site took it.
   */
  async function setAccess(place, value) {
    if (accessBusy) return false;
    accessBusy = true;
    try {
      const answer = await account.setPlaceAccess(place, value);
      access = normalizePlaceAccess(answer) || access;
      if (typeof answer?.told === 'string' && answer.told) client.send('home_access_tell', { token: answer.told });
      if (answer?.text) notice(String(answer.text), 3200);
      return true;
    } catch (err) {
      notice(err?.message || T.failed, 3600);
      return false;
    } finally {
      accessBusy = false;
      publish();
    }
  }

  async function loadVisitors() {
    try {
      visitors = await account.visitors();
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
    }
    publish();
    return visitors;
  }

  function sendPass() {
    if (visit?.view?.pass && client.state === 'online') client.send('home_pass', { token: visit.view.pass });
  }

  // R31 (#522): a fresh pass from the site before this one runs out, and whenever the server refuses one.
  const passes = createVisitPassKeeper({
    // Austin 2026-12-01: asked again by the door the visit came through (`via`), so a hidden name stays out.
    fetchView: async (owner) => normalizeHomeView(await account.home(owner, visitProof(owner), visit?.owner === owner ? visit.via : ''), visitPlaceName(owner)),
    onView: (owner, view) => {
      if (visit?.owner !== owner) return;
      visit.view.pass = view.pass;
      visit.view.passTtl = view.passTtl;
      sendPass();
    },
    // #934: the pass held, sent again, brings a fresh let-in proof while I am still let in (home_pass_ok "inside").
    onResend: (owner) => {
      if (visit?.owner !== owner || !visit.view?.pass || client.state !== 'online') return false;
      sendPass();
      return true;
    },
    onGone: (owner, err) => {
      if (visit?.owner !== owner) return;
      notice(err?.message || T.passLost, 3600);
      goBack();
    },
    onLost: (owner) => {
      if (visit?.owner === owner) notice(T.passLost, 4200);
    },
  });

  /** The server refused the street (home_private) or the pass (homes): the pass again, or a fresh one, then the street. */
  function rejoin(code) {
    if (!visit) return;
    if (code === 'home_private') needRejoin = true;
    if (passes.owner !== visit.owner) passes.start(visit.owner, visit.view);
    if (passes.refused(code) === 'resend') sendPass();
  }

  // —— Visiting ——
  function visitBlock() {
    // The dead stay in Naraka (inc_houses.js houses_teleport_to 1039), whichever way the visit began (R73).
    if (engine.query?.('isDead', engine) === true) return 'You are dead.';
    if (engine.hasBuff?.('dont_get_caught') === true) return 'You cannot visit a home while carrying contraband.';
    if (engine.transientInstance?.() && !readVisitScene(engine.streetTsid)) return T.cantFromHere;
    if (client.state !== 'online') return T.offline;
    return '';
  }

  /** The let-in proof a read of owner's home goes with: the apartment's while visiting their apartment, else the house's. */
  /** The apartment, treehouse or model home of owner's I am in by its place name (R99: 'apartment:1' a second one), else ''. */
  function visitPlaceName(owner) {
    return visit?.owner === owner && homeKindRow(visit.room)?.rooms ? placeName(visit.room, visit.roomNo) : '';
  }

  function visitProof(owner) {
    return insideProof(owner, Date.now(), visitPlaceName(owner) || INSIDE_HOUSE);
  }

  /** Where Go back returns to: the street you left (your home's own way back, from your home). */
  function returnPoint() {
    if (visit?.returnTo) return visit.returnTo;
    const home = engine.homeContext?.() || {};
    if (home.inHome) return home.returnLocation?.tsid ? { tsid: home.returnLocation.tsid, x: home.returnLocation.x, y: home.returnLocation.y } : null;
    return { tsid: engine.streetTsid, x: Math.round(engine.player?.x || 0), y: Math.round(engine.player?.y || 0) };
  }

  /**
   * houses_visit (or visiting_visit_random with ownerId 0): the site checks, then the owner's street.
   * G668: a summons there (`summoned`) lands in its room (`room`, `floor`) beside the summoner (`at`),
   * or (`door`) at the house's front door outside, where walking out of it leaves you (goOutside).
   */
  async function visitHome(ownerId, { random = false, name = '', room = 'street', floor = 0, at = null, summoned = false, follow = false, resume = false, door = false, through = '', tower = null, via = '', fromLot = null, link = false } = {}) {
    const block = visitBlock();
    if (block) {
      notice(block, 2600);
      return false;
    }
    if (busy) return false;
    if (!random && Number(ownerId) === me()) {
      engine.homeTravel?.(room === 'interior' ? 'teleport-inside' : 'teleport', through ? { door: through } : {});
      return true;
    }
    // #770 review: no visiting someone else's home during the tutorial (newxp homeTripGate with
    // visit; houses_visit 1027-1032 refused it), whichever way the visit began.
    const held = engine.query?.('homeTripGate', engine, { visit: true });
    if (held && held.ok === false) {
      notice(held.msg || T.cantFromHere, 2600);
      return false;
    }
    // #1408 (R73): confirm before leaving a street where your Chickens are incubating eggs.
    if (!resume && engine.confirmIncubationLeave && !(await engine.confirmIncubationLeave(visitSceneTsid(Number(ownerId) || 0, room, floor)))) return false;
    busy = true;
    const roomPlace = homeKindRow(room)?.rooms ? placeName(room, floor) : '';
    // I1669: what grows on their street, asked for now so the card can say it.
    if (!random && room === 'street') Promise.resolve(engine.query?.('homeYardAhead', ownerId, engine)).catch(() => {});
    // I1426: a link's visit is asked for as one from a profile, and is any other after that.
    const fetchVia = link ? HOME_LINK_VIA : roomPlace || via;
    let view;
    try {
      view = normalizeHomeView(
        random
          ? await account.visitRandom()
          : await account.home(ownerId, insideProof(ownerId, Date.now(), roomPlace || INSIDE_HOUSE), fetchVia),
        roomPlace,
      );
    } catch (err) {
      notice(err?.message || T.failed, 3600);
      return false;
    } finally {
      busy = false;
    }
    if (!view) {
      notice(T.failed, 3000);
      return false;
    }
    const returnTo = returnPoint();
    // Austin 2026-12-01: through a Quarter lot whose owner hides their name, the site sends none: the visit never names them.
    const hidden = view.owner.hidden === true;
    const cleanFromLot = via === 'lot' && fromLot?.street && Number(fromLot?.lot) > 0 ? { street: String(fromLot.street), lot: Number(fromLot.lot) } : null;
    visit = { owner: view.owner.id, name: hidden ? HIDDEN_OWNER.name : view.owner.name || name, hideName: hidden, via: link ? '' : String(fetchVia || ''), fromLot: cleanFromLot, view, room: 'street', roomNo: roomPlace ? cleanRoomNo(floor) : 0, returnTo, through: String(through || ''), key: view.key || holdsKeyFrom(keys, view.owner.id, roomPlace || INSIDE_HOUSE), aptKey: view.aptKey === true, letIn: false, targets: {}, gardens: new Set(), beds: new Map(), watered: new Set(), butler: answerButler(view) };
    passes.start(visit.owner, view);
    sendPass();
    // #821: `resume`, a reload during a visit asked for it again (visitReloadPlan): placed as a summons is.
    if (summoned || follow || resume) {
      if (roomPlace) {
        const insideOk = room === 'apartment' ? view.insideApartment
          : room === 'treehouse' ? view.insideTreehouse
            : room === 'model' ? view.insideModel
              : room === 'lot' ? view.insideLot : false;
        if (!insideOk) {
          endVisit();
          notice(room === 'treehouse' ? T.treeLocked : T.locked, 3200);
          return false;
        }
        await show(room, { floor: cleanRoomNo(floor), at, through });
        if (summoned) engine.achievement?.('teleportation_others:summonee', 1);
        return true;
      }
      // A Tower that is not built is no floor to land on: the home street then.
      const tower = room === 'tower' && visitorHomeState(view).tower;
      if (door) await show('street', { arrive: 'door', through });
      // G1018: the house only when the site shows it (the summons' proof, home_inside); else its door.
      else if (room === 'interior' && !view.inside) {
        if (follow) {
          endVisit();
          return false;
        }
        await show('street', { arrive: 'door', through });
      }
      else await show(room === 'tower' && !tower ? 'street' : room, { floor, at, through });
      // inc_teleportation.js:676 achievements_increment('teleportation_others', 'summonee').
      if (summoned) engine.achievement?.('teleportation_others:summonee', 1);
      return true;
    }
    // Find Sellers (Austin 2026-11-29): a seller's Tower floor, public as Glitch's Tower was
    // (locations/tower.js is_public): the same visit (the site's houses_visit checks, the pass the
    // realtime server's gate reads, blocks), landing on that floor by the elevator; with no such floor
    // standing now, the home street.
    const tw = Number.isInteger(tower) && tower >= 0 ? visitorHomeState(view).tower : null;
    const here = visit;
    if (tw?.built && tower < (Number(tw.floors) || 0)) await show('tower', { floor: tower, via: tower > 0 ? 'elevator' : '' });
    else await show('street', { through });
    if (visit !== here) return false;
    if (view.random) engine.achievement?.(`visit_random:${view.owner.id}`, 1);
    notice(T.visited(visit.name), 3200);
    return true;
  }

  /** The visit scene for a room, through the loading card. */
  async function show(room, { arrive = '', floor = 0, via = '', at = null, doorX = null, through = '', roofAt = null, fall = null, roofFall = 0 } = {}) {
    if (!visit) return;
    showing += 1;
    try {
      await showScene(room, { arrive, floor, via, at, doorX, through, roofAt, fall, roofFall });
    } finally {
      showing -= 1;
    }
  }

  async function showScene(room, { arrive, floor, via, at, atY = null, doorX = null, quiet = false, through = '', roofAt = null, fall = null, roofFall = 0 }) {
    const aptLotMatch = String(through || visit.through || '').match(/^(\d{2,4})\b/);
    // A model home's rooms are its street's file (js/model-home-scene.js), fetched before it is built: its address says which.
    const layout = room === 'model' ? visitLayout() : '';
    if (room === 'model' && !modelHomeFile(layout)) {
      const here = visit;
      const came = await loadModelHome(layout).catch(() => null);
      if (visit !== here) return;
      if (!came) {
        notice(MODEL_SCENE_TEXT.visitGone, 3600);
        if (readVisitScene(engine.streetTsid)) goBack();
        else endVisit();
        return;
      }
    }
    const model = room === 'model' ? { layout, modelRoom: visit.roomNo, modelStreet: modelStreetOf() } : room === 'lot' ? { lotRoom: visit.roomNo } : {};
    const built = visitorHomeScene(engine, visit.view, room, {
      returnLabel: wayOutOf(visit.returnTo).label,
      floor,
      via,
      doorX,
      ...(room === 'apartment' && visit.returnTo?.tsid ? { apartmentStreet: visit.returnTo.tsid, ...(aptLotMatch ? { lot: Number(aptLotMatch[1]) } : {}) } : {}),
      ...model,
    });
    const tower = room === 'tower' ? visitorHomeState(visit.view).tower : null;
    const stop = tower ? elevatorStops(tower).find((row) => row.index === built.floor) : null;
    const label = room === 'interior' ? houseName(visit.name) : room === 'tower' ? visitedTowerName(visit.name, tower) : room === 'apartment' ? (through || visit.through || APARTMENT_ROOM_TEXT.visitLabel(visit.name)) : room === 'treehouse' ? TREEHOUSE_TEXT.visitTip(visit.hideName ? 'Someone' : visit.name) : room === 'model' ? (through || visit.through || MODEL_VISIT_TEXT.label(sayName(visit))) : room === 'lot' ? (through || visit.through || houseName(visit.name)) : homeStreetName(visit.name);
    let x = arrive === 'door' && room === 'street' ? built.doorX + 70 : built.spawnX;
    // #523: Glitch's Tower exit is the chassis x,y (inc_homes.js 3097-3112 tower_set_exit).
    if (arrive === 'tower' && room === 'street' && Number.isFinite(visit.towerX)) x = visit.towerX;
    // G668 / #1321: summoned, beside the summoner (inc_teleportation.js:660, x + 20), respecting negative worldLeft (e.g. Treehouse yard).
    const minX = (Number(built.background?.worldLeft) < 0 ? Number(built.background.worldLeft) : 0) + 40;
    if (at != null && Number.isFinite(Number(at))) x = Math.max(minX, Math.min(built.width - 40, Math.round(Number(at))));
    // #1008 / #1009: out of a roof hatch, standing on the roof from the scene's first frame.
    const onRoof = typeof roofAt === 'function' ? roofAt(built) : null;
    if (onRoof) x = onRoof.x;
    // R99: which of the owner's apartments, treehouses or model homes this is, as a Tower's floor is.
    const sceneFloor = homeKindRow(room)?.rooms ? visit.roomNo || 0 : built.floor;
    const scene = {
      tsid: visitSceneTsid(visit.owner, room, sceneFloor),
      label,
      hubName: stop ? stop.label : 'Homes',
      width: built.width,
      height: built.height,
      background: built.background,
      platforms: built.platforms,
      // Lane treeyard: a treehouse's steps down to its yard (the built scene's climb walls), else none.
      walls: Array.isArray(built.walls) ? built.walls : [],
      spawn: { x, y: onRoof ? onRoof.y : (Number.isFinite(built.spawnYFor?.(x)) ? built.spawnYFor(x) : built.groundY) },
      returnTo: visit.returnTo,
      // #474: the visited home's own music, as at your own. #661: its street style now (the owner's
      // Change Style rebuilds this scene in place, G944), not the look it was bought in.
      musicFile: homeMusicFile(streetStyleFor(visitorHomeState(visit.view).streetStyle, visitorHomeState(visit.view).style)),
      // G1245: the owner's Vine Radio, out on their street: its music plays here instead (street only).
      homeRadio: room === 'street' ? visitRadio(visitorHomeState(visit.view).cult, { owner: visit.name, ownerId: visit.owner }) : null,
      // #782 / #995 / #1923: the owner's House Radio on every floor of the house, the Tower, apartment, treehouse, estate, or extra Quarter lot.
      houseRadio: room === 'interior' || room === 'tower' || room === 'apartment' || room === 'treehouse' || room === 'model' || room === 'lot' ? visitHouseRadio(visitorHomeState(visit.view), { owner: visit.name, ownerId: visit.owner, room }) : null,
      // G944: rebuilt in place for the owner's change: the windows open here stay.
      keepWindows: quiet,
    };
    // A model home has floors over each other: built again round you, you stay on yours.
    if (room === 'model' && atY != null) scene.spawn.y = built.spawnYFor(x, atY);
    const from = { label: engine.street?.label || '', hub: engine.street?.hubName || '' };
    // G1227 (#644): this home's own room remembers its last visit (a rebuild in place is no visit).
    const seen = quiet ? null : homeVisitSeen(slice, homeVisitKey(visit.owner, room, sceneFloor));
    if (seen) engine.save?.();
    const setup = () => {
      if (!visit) return;
      visit.room = room;
      // R5 (G1313): a floor of the house too (0 the ground floor), as a Tower floor.
      visit.floor = room === 'street' ? 0 : Number(sceneFloor) || 0;
      visit.construction = room === 'tower' && built.construction === true;
      // #1303: upper-floor fall-through holes and the scene whose walk line they cut.
      visit.scene = scene;
      visit.groundY = built.groundY;
      visit.holes = room === 'interior' && visit.floor > 0 && Array.isArray(built.holes) ? built.holes : [];
      engine.enterScene(scene);
      // #1303: coming in from a floor hole above, drop in through the ceiling at the same room x.
      if (fall && engine.player) {
        engine.player.y = built.groundY - FALL_ARRIVE_ABOVE;
        engine.player.vy = Math.max(0, Number(fall.vy) || 0);
        engine.player.onGround = false;
      }
      if (roofFall && engine.player) Object.assign(engine.player, { vy: roofFall, onGround: false });
      holeScene = scene;
      holePrevX = null;
      holeFall = null;
      holeGraceId = null;
      dropButler();
      const spots = built.populate(engine);
      // G1190: the house's left end as drawn here, which the owner's stacks indoors are kept against.
      visit.roomX = room === 'interior' || room === 'lot' ? Number(spots?.roomX) || 0 : 0;
      if (fall && engine.player && room === 'interior' && visit.floor > 0 && visit.holes.length) {
        const depth = Math.max(1, Math.floor(Number(fall.depth) || 1));
        const rx = engine.player.x - visit.roomX;
        const nextHole = chainFallCheck({
          floor: visit.floor,
          editing: false,
          busy: Boolean(engine.acting?.()),
          x: rx,
          holes: visit.holes,
          chainDepth: depth,
        });
        if (nextHole) startVisitHoleFall({ floor: visit.floor, hole: nextHole, x: rx, at: null, depth, chained: true });
      }
      engine.redrawDroppedStacks?.();
      registerTargets(room, spots);
      // Report on the Snap Frames here (features/snap-frame-feature.js), in every room of the visit.
      engine.query?.('snapFrameVisit', { owner: visit.owner, name: visit.name, room, floor: visit.floor, spots }, engine);
      // HOMES3 (features/home-street-mp-feature.js): the signpost, Note Poles, furniture for sale and restorations here.
      if (room === 'street' || room === 'interior') engine.query?.('homeStreetVisit', { owner: visit.owner, name: visit.name, room, floor: visit.floor, key: visit.key, via: visit.via || '', fromLot: visit.fromLot || null, view: visit.view, built, spots }, engine);
      // Find Sellers (Austin 2026-11-29): a Tower floor's Storage Display Boxes sell to every visitor.
      else if (room === 'tower') engine.query?.('homeStorageVisit', { owner: visit.owner, name: visit.name, room, floor: visit.floor, construction: visit.construction, key: visit.key, spots }, engine);
      // Apartment keys: the apartment's cabinets open to its key-holders (features/home-storage-feature.js).
      else if (room === 'apartment') engine.query?.('homeStorageVisit', { owner: visit.owner, name: visit.name, room, floor: 0, roomNo: visit.roomNo || 0, key: visit.aptKey === true, spots }, engine);
      // A treehouse's cabinets open to its own key-holders (home_boxes.go TREE_<id>).
      else if (room === 'treehouse') engine.query?.('homeStorageVisit', { owner: visit.owner, name: visit.name, room, floor: 0, roomNo: visit.roomNo || 0, key: visit.key === true, spots }, engine);
      // A model home's, to a holder of the key to that very one (home_boxes.go MODEL_<id>_<n>).
      else if (room === 'model') engine.query?.('homeStorageVisit', { owner: visit.owner, name: visit.name, room, floor: 0, roomNo: visit.roomNo, place: placeName('model', visit.roomNo), key: visit.key === true, spots }, engine);
      // #2071: an extra Quarter lot house's cabinets open to its own key-holders (home_boxes.go LOT_<id>_<n>).
      else if (room === 'lot') engine.query?.('homeStorageVisit', { owner: visit.owner, name: visit.name, room, floor: 0, roomNo: visit.roomNo, place: placeName('lot', visit.roomNo), key: visit.key === true, spots }, engine);
      // I422 (locations/tower.js is_home): a built Tower floor's furniture for sale shows its price tags and Buy verb to visitors.
      if (room === 'tower') engine.query?.('homeStreetVisit', { owner: visit.owner, name: visit.name, room, floor: visit.floor, construction: visit.construction, key: visit.key, view: visit.view, built, spots }, engine);
      // G1245: the owner's Vine Radio (features/vine-radio-feature.js draws it, its notes and label; null when none stands here).
      // #782: and the House Radio standing on this floor (its furniture box), if it stands here.
      const standing = () => (spots?.pieces || []).find((p) => p.item?.classTsid === HOUSE_RADIO_CLASS) || null;
      const housePiece = room === 'interior' || room === 'tower' || room === 'apartment' || room === 'treehouse' || room === 'model' || room === 'lot' ? standing() : null;
      engine.query?.('homeRadioVisit', { owner: visit.owner, name: visit.name, room, radio: room === 'street' ? spots?.radio || null : null, housePiece: housePiece ? { box: housePiece.box, x: housePiece.box.x + (Number(spots?.roomX) || 0), y: housePiece.box.y } : null, quiet: quiet === true }, engine);
      if (room === 'street') {
        spawnVisitorButler(built.groundY);
        // location.js:160-168: another player's home street (not their house), one label per street.
        engine.achievement?.(`player_streets_visited:${visitSceneTsid(visit.owner, 'street')}`, 1);
      }
      publish();
    };
    const fx = document.getElementById('screen-transition');
    if (!fx || quiet) setup();
    else {
      const polType = room === 'street' ? 'exterior' : room === 'tower' ? 'tower' : 'interior';
      const customName = room === 'tower' ? String(tower?.name || '').trim() : '';
      // I1669: Features: on a home street's card, as on your own: whoever's it is, whatever name they show.
      let holds = null;
      const asked = room === 'street' ? engine.query?.('homeYardAhead', visit.owner, engine) : null;
      const early = asked ? () => Promise.resolve(asked).then((features) => (holds = features ? { features } : null)) : undefined;
      await runStreetTransition(fx, {
        fromLabel: from.label,
        fromHub: from.hub,
        toLabel: label,
        toHub: 'Homes',
        // `through`: a Quarter lot's front or an apartment door the visit came by (features/quarter-feature.js).
        pol: Object.assign(cardDoor(room, through), { type: polType, ownerName: visit.name, ...(customName ? { customName } : {}), ...(seen ? { visit: seen } : {}), ...cardPeople(room) }),
        // The same list at both ends, or none: a slow answer leaves the card as it was.
        ...(early ? { early, details: () => holds, listHoldMs: CARD_LIST_MS } : {}),
        onMid: async () => {
          setup();
          if (scene?.background) {
            await waitForSceneTextures({
              roots: () => [scene.background],
              isSettled: (s) => isLoaded(s) || isFailed(s),
              whenSettled: whenLoaded,
              capMs: 4000,
            });
          }
        },
      });
    }
  }

  /** The street of the model home visited, and its layout: its address's (js/quarter.js), never its saved row's word. */
  const modelStreetOf = () => visit?.view?.model?.street || visit?.returnTo?.tsid || '';
  const visitLayout = () => modelLayoutOf(modelStreetOf()) || visit?.layout || '';

  /**
   * I1220: who lives there, for the loading card (LoadingLocationPOLView setAvatar, setNeighbors): the owner's figure from
   * their profile, and on a home street the friends on their signpost, who stand on its arms for every visitor.
   * Neither where the owner hides their name. The card draws each when it has come and never waits.
   */
  function cardPeople(room) {
    if (visit.hideName || !(visit.owner > 0)) return {};
    const { owner } = visit;
    return { ownerImg: playerStillUrl(owner), ...(room === 'street' ? { neighbours: () => engine.query?.('homeNeighbourFaces', owner, engine) } : {}) };
  }

  /** What the loading card says of the door gone through: its address, the kind of home, and no owner where they hide their name. */
  function cardDoor(room, through) {
    const tree = room === 'treehouse' ? visit.view.treehouse : null;
    const door = through || (tree?.lot ? treehouseLotName(tree.lot, tree.street) : '');
    return { ...(door ? { door } : {}), ...(homeKindRow(room)?.rooms ? { place: room } : {}), ...(visit.hideName ? { hidden: true } : {}) };
  }

  function registerTargets(room, spots) {
    const t = {};
    if (room === 'street') {
      t.door = engine.register({ classId: CLASS_DOOR, featureId: NEIGHBOURS_MP_FEATURE_ID, label: houseName(visit.name), subtitle: `The indoor half of ${possessive(visit.name)} home`, sprite: spots.door, chooserIcon: HOME_DOOR_PICTURE, state: { owner: visit.owner } });
      // GATESIGN2: the signpost's top arm, Back to Ur; its tip the street the visitor came from.
      const way = wayOutOf(visit.returnTo);
      t.gate = engine.register({ classId: CLASS_GATE, featureId: NEIGHBOURS_MP_FEATURE_ID, label: 'Back to Ur', subtitle: `${way.label}${way.hubName && way.hubName !== way.label ? `, ${way.hubName}` : ''}`, sprite: spots.gate, state: { owner: visit.owner } });
      // FRIENDPOST: the arm itself takes you back (game.js takeSceneArm runs go_back); hovering it says where.
      for (const b of spots.gate?.signBoards || []) b.tip = way.label ? `Back to ${way.label}` : '';
      // MPVISIT: the owner's built Tower: Enter (furniture_tower_chassis enter; the owner's customize and flip are left off).
      visit.towerX = spots.tower?.box?.x;
      visit.mailboxX = spots.mailbox?.x;
      // #1702: any mailbox in Ur (including on another player's home street) opens your own inbox for checking and receiving packages.
      if (spots.mailbox) {
        const unread = Number(engine.mailUnread?.()) || 0;
        t.mailbox = engine.register({
          classId: 'npc_mailbox',
          featureId: NEIGHBOURS_MP_FEATURE_ID,
          label: 'Mailbox',
          subtitle: unread ? `${unread} unread message${unread === 1 ? '' : 's'}` : 'Check your mail',
          sprite: spots.mailbox,
          state: { owner: visit.owner },
        });
      }
      if (spots.tower?.built) {
        const tw = visitorHomeState(visit.view).tower;
        t.tower = engine.register({ classId: CLASS_TOWER, featureId: NEIGHBOURS_MP_FEATURE_ID, label: visitedTowerName(visit.name, tw), subtitle: `${tw.floors} floors`, sprite: spots.tower.box, state: { owner: visit.owner } });
      }
    } else if (room === 'tower') {
      const tw = visitorHomeState(visit.view).tower;
      const here = elevatorStops(tw).find((row) => row.index === visit.floor);
      t.lift = engine.register({ classId: CLASS_LIFT, featureId: NEIGHBOURS_MP_FEATURE_ID, label: 'Elevator', subtitle: `${here?.label || 'Ground Floor'} · ${towerStops(tw).length} stops`, sprite: spots.elevator, state: { owner: visit.owner } });
      if (spots.hatch) t.hatch = engine.register({ classId: CLASS_TOWER_HATCH, featureId: NEIGHBOURS_MP_FEATURE_ID, label: ROOF_HATCH_TEXT.label, subtitle: ROOF_HATCH_TEXT.tower, sprite: spots.hatch, state: { owner: visit.owner } });
      if (spots.exit) t.exit = engine.register({ classId: CLASS_TOWER_EXIT, featureId: NEIGHBOURS_MP_FEATURE_ID, label: 'Exit', subtitle: `Back to ${homeStreetName(visit.name)}`, sprite: spots.exit, state: { owner: visit.owner } });
      // G795: the floor going up has its Workbench, and anyone here may help build it.
      if (spots.workbench) t.bench = engine.register({ classId: CLASS_BENCH, featureId: NEIGHBOURS_MP_FEATURE_ID, label: 'Workbench', subtitle: `Construct ${TOWER_JOBS[floorJobFor(tw.floors)]?.title || 'a new floor'}`, sprite: spots.workbench, state: { owner: visit.owner } });
    } else if (room === 'treehouse') {
      // The owner's treehouse (js/treehouse.js): its door back onto the porch the visit came from.
      if (spots.exit) t.exit = engine.register({ classId: CLASS_TREE_EXIT, featureId: NEIGHBOURS_MP_FEATURE_ID, label: TREEHOUSE_TEXT.doorLabel, subtitle: TREEHOUSE_TEXT.leaveTip(labelOf(visit.returnTo)), sprite: spots.exit, state: { owner: visit.owner } });
      if (spots.gate) t.gate = engine.register({ classId: CLASS_TREE_GATE, featureId: NEIGHBOURS_MP_FEATURE_ID, label: TREEHOUSE_TEXT.gateLabel, subtitle: TREEHOUSE_TEXT.leaveTip(labelOf(visit.returnTo)), sprite: spots.gate, state: { owner: visit.owner } });
      // I883: the hatch and the ladder down to the store under the deck (theirs to look at, the owner's to take from).
      Object.assign(t, registerTreehouseStore(engine, NEIGHBOURS_MP_FEATURE_ID, spots.store, { owner: visit.owner }));
    } else if (room === 'model') {
      // The owner's model home (js/model-home-scene.js): its front door back out to its street, and the stairs in it.
      if (spots.exit) t.exit = engine.register({ classId: CLASS_MODEL_EXIT, featureId: NEIGHBOURS_MP_FEATURE_ID, label: MODEL_SCENE_TEXT.doorLabel, subtitle: MODEL_SCENE_TEXT.leaveTip(labelOf(visit.returnTo)), sprite: spots.exit, state: { owner: visit.owner } });
      if (spots.gate) t.gate = engine.register({ classId: CLASS_MODEL_GATE, featureId: NEIGHBOURS_MP_FEATURE_ID, label: MODEL_SCENE_TEXT.gateLabel, subtitle: MODEL_SCENE_TEXT.leaveTip(labelOf(visit.returnTo)), sprite: spots.gate, state: { owner: visit.owner } });
      t.stairs = (spots.stairs || []).map(({ stair, sprite, words }) => engine.register({ classId: CLASS_MODEL_STAIRS, featureId: NEIGHBOURS_MP_FEATURE_ID, label: stair.label, subtitle: words.tip, sprite, state: { owner: visit.owner, stairs: stair.id, verb: words.verb } }));
    } else if (room === 'lot') {
      // #2071: The owner's extra Quarter lot house: its front door back out to its Quarter block.
      if (spots.exit) t.exit = engine.register({ classId: CLASS_LOT_EXIT, featureId: NEIGHBOURS_MP_FEATURE_ID, label: 'Front Door', subtitle: `Back out to ${labelOf(visit.returnTo)}`, sprite: spots.exit, state: { owner: visit.owner } });
    } else if (room === 'apartment') {
      // The owner's apartment (js/apartment.js): its door back to the hall the visit came from.
      if (spots.exit) t.exit = engine.register({ classId: CLASS_APT_EXIT, featureId: NEIGHBOURS_MP_FEATURE_ID, label: APARTMENT_ROOM_TEXT.doorLabel, subtitle: APARTMENT_ROOM_TEXT.leaveTip(labelOf(visit.returnTo)), sprite: spots.exit, state: { owner: visit.owner } });
    } else {
      // Only the ground floor has the front door (homes_get_floor_config); every floor its Doors between floors (R5).
      if (spots.door) t.front = engine.register({ classId: CLASS_FRONT, featureId: NEIGHBOURS_MP_FEATURE_ID, label: 'Front Door', subtitle: `Back to ${homeStreetName(visit.name)}`, sprite: spots.door, state: { owner: visit.owner } });
      if (spots.hatch) t.hatch = engine.register({ classId: CLASS_HOUSE_HATCH, featureId: NEIGHBOURS_MP_FEATURE_ID, label: ROOF_HATCH_TEXT.label, subtitle: ROOF_HATCH_TEXT.house, sprite: spots.hatch, state: { owner: visit.owner } });
      t.stairs = (spots.doors || []).map((d) => engine.register({ classId: CLASS_STAIRS, featureId: NEIGHBOURS_MP_FEATURE_ID, label: 'Door', subtitle: d.label, sprite: d.sprite, state: { owner: visit.owner, dest: d.dest } }));
    }
    visit.targets = t;
    visit.gardens = new Set(spots.gardens || []);
    visit.beds = mapBeds(room, spots.gardens || []);
  }

  // G944 (M4): the owner changed their home while I am there.

  let homeReading = false;
  let homeAgain = false;
  /** #934: the owner whose home is read again once a fresh let-in proof comes (refreshHome kept the house), and whether to build it again. */
  let insideOwed = 0;
  let owedRebuild = false;

  /**
   * home_refresh "home" (features/home-live-feature.js, homes_street.go): the owner's home is read
   * again from the site. A different look (furniture, decor, cultivations, styles, the Tower)
   * builds the room I stand in again where I stand, with no loading card (Glitch sent the whole
   * location the new geometry: inc_homes.js apiGeometryUpdated); the same look with other crops
   * updates the gardens in place. `rebuild`: build it again whatever changed (the yard named
   * something new or gone, features/yard-verbs-mp-feature.js).
   */
  async function refreshHome({ rebuild = false } = {}) {
    if (!visit) return false;
    if (homeReading) {
      homeAgain = true;
      return true;
    }
    homeReading = true;
    const owner = visit.owner;
    try {
      // My own garden acts not yet sent go first, so the site's copy has them.
      lastGardenScan = 0;
      scanGardens(Date.now());
      const view = normalizeHomeView(await account.home(owner, visitProof(owner), visit?.via || ''), visitPlaceName(owner));
      if (!view || visit?.owner !== owner || !readVisitScene(engine.streetTsid)) return false;
      // #934 (R31): a read without the house I was shown (no live let-in proof went with it) never swaps a
      // furnished house for a bare one: only home_out takes the inside away. With the proof run out, the
      // pass goes again for a fresh one and the read is made again when it comes.
      if (lostInside(visit.view, view)) {
        if (!visitProof(owner)) {
          insideOwed = owner;
          owedRebuild = owedRebuild || rebuild;
          sendPass();
        }
        liveLast = 'kept';
        publish();
        return false;
      }
      const same = !rebuild && visitSceneKey(view) === visitSceneKey(visit.view);
      visit.view = view;
      visit.key = visit.key || view.key === true;
      visit.butler = answerButler(view);
      if (vb && visit.butler) {
        vb.full = visit.butler.packagesFull ? BT.packageFail : '';
        vb.messagesFull = visit.butler.messagesFull ? BT.messageFail : '';
        noteRound(visit.butler.packagesFull ? 'full' : 'room');
      }
      // G1190: the owner's own stacks as the site read them now.
      engine.redrawDroppedStacks?.();
      if (same) applyGardens(view);
      else await rebuildRoom();
      liveLast = same ? 'gardens' : 'rebuilt';
      publish();
      return true;
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
      return false;
    } finally {
      homeReading = false;
      if (homeAgain) {
        homeAgain = false;
        refreshHome();
      }
    }
  }

  /** The room I stand in, built again from visit.view where I stand. */
  async function rebuildRoom() {
    if (!visit || showing) return false;
    showing += 1;
    try {
      await showScene(visit.room, { arrive: '', floor: visit.floor || 0, via: '', at: Math.round(engine.player?.x || 0), atY: Math.round(engine.player?.y || 0), quiet: true });
    } finally {
      showing -= 1;
    }
    liveRebuilds += 1;
    return true;
  }

  /** Each garden drawn here takes its plots from the site's view (as revertPlot does for one). */
  function applyGardens(view) {
    for (const [e, bed] of visit.beds) {
      const plots = gardenPlotsAt(view, bed.yard, bed.id);
      const garden = e.state?.garden;
      if (!plots || !garden?.plots) continue;
      for (const [key, plot] of Object.entries(plots)) {
        if (garden.plots[key] && plot && typeof plot === 'object') takePlot(garden.plots[key], plot);
      }
      bed.snap = plotsSnapshot(garden);
      engine.refreshGarden?.(e);
    }
  }

  // —— Slice 2: the owner's gardens on a visit ——

  /** A plot shown here becomes the plot as the site holds it: a mark the site's has not goes too. */
  function takePlot(plot, held) {
    for (const mark of ['planter', 'ripeAt', 'pace', 'wetPace', 'fertilized', 'guanoAt']) if (!(mark in held)) delete plot[mark];
    Object.assign(plot, JSON.parse(JSON.stringify(held)));
  }

  /**
   * #1899: the site's answer to one act, written into the visit's kept view, which every redraw of a room
   * is drawn from (back from the Tower, another floor): on a yes the act, at the site's time; on a refusal
   * the plot the site holds (a site from before #1899 sends only the plot's key, and nothing is known).
   */
  function keepTended(act, answer) {
    const plot = gardenPlotsAt(visit?.view, act.yard, act.garden)?.[act.plot];
    if (!plot || typeof plot !== 'object') return;
    if (answer?.ok) {
      // A view read since the act has it already: Guano is the one act that does more a second time.
      if (act.act !== 'guano' || !answer.at || plot.guanoAt !== answer.at) applyTendAct({ plots: { [act.plot]: plot } }, { from: { id: me() }, ...act, at: answer.at }, tickGarden);
    } else if (answer?.plot && typeof answer.plot === 'object') takePlot(plot, answer.plot);
    else return;
    // The home being read right now may be from before this act: read once more.
    if (homeReading) homeAgain = true;
  }

  /** Each garden bed drawn on the visit, with the owner's cultivation it is (by where it stands). */
  function mapBeds(room, entities) {
    const v = visitorHomeState(visit.view);
    // The apartment balcony's beds (homes.apartment.balcony): yard 'balcony', tended with the apartment's
    // key (mayTendBalcony; the site's HomeTending yard "balcony"). Its rx is the world x (drawn from x 0).
    // Lane treeyard: the treehouse yard's (homes.treehouse.yard): yard 'tree', the house's key, rx the world x.
    const bogApt = room === 'apartment' && (isBogApartmentHere() || isBogApartmentStreet(visit.view?.apartment?.street || visit.returnTo?.tsid));
    // R99 / #1851: a second apartment's or treehouse's names its room ('balcony:1', 'bog_cellar:1');
    // Bog apartments' cellar beds live in bogCellar, not balcony.
    const nth = visit.roomNo ? `:${visit.roomNo}` : '';
    // A model home's: yard 'model:1', an extra Quarter lot's: yard 'lot:1', its own key.
    const yard = room === 'apartment' ? `${bogApt ? 'bog_cellar' : 'balcony'}${nth}` : room === 'treehouse' ? `tree${nth}` : room === 'model' ? placeName('model', visit.roomNo) : room === 'lot' ? placeName('lot', visit.roomNo) : room === 'interior' ? 'back' : 'street';
    const st = room === 'apartment' ? (bogApt ? v.bogCellar : v.aptBalcony) : room === 'treehouse' ? v.treeYard : room === 'model' ? v.modelYard || { items: [] } : room === 'lot' ? v.lotYard || { items: [] } : yard === 'back' ? v.backCult : v.cult;
    const houseX = homeKindRow(room)?.rooms && room !== 'lot' ? 0 : homeStreetLayout(st).houseX;
    const beds = new Map();
    for (const e of entities) {
      const item = (st.items || []).find((it) => cultivationDef(it.protoClass)?.kind === 'garden' && !it.depleted && Math.abs(houseX + it.rx - (e.sprite?.x ?? NaN)) < 2);
      if (!item || !e.state?.garden) continue;
      const herb = cultivationDef(item.protoClass)?.gardenType === 'herb';
      beds.set(e, { yard, id: String(item.id), herb, snap: plotsSnapshot(e.state.garden) });
    }
    return beds;
  }

  function bedOf(target) {
    if (!visit) return null;
    const e = target?.classId === 'garden_plot' ? target.state?.gardenEntity : target;
    return visit.beds.get(e) ? e : null;
  }

  /** A neighbour counter: the quests' event (quest-offers routes it to an accepted quest) and the slice's tally. */
  function count(counter, n = 1) {
    slice.counts[counter] = (slice.counts[counter] || 0) + n;
    engine.achievement?.(counter, n);
  }

  /** A visitor's garden verbs changed their copy: what changed goes to the site (G777: the home street's beds need no key). */
  function scanGardens(now) {
    if (!visit?.beds.size || now - lastGardenScan < 300) return;
    lastGardenScan = now;
    for (const [e, bed] of visit.beds) {
      if (!mayTendYard(bed.yard, visit.key, visit.aptKey === true)) continue;
      const after = plotsSnapshot(e.state?.garden);
      for (const key of Object.keys(after)) {
        const a = tendAct(bed.snap[key], after[key]);
        if (!a) continue;
        tendQueue.push({ yard: bed.yard, garden: bed.id, plot: key, act: a.act, seed: a.seed, entity: e });
        // include/garden.js 384: my planting on the public street is mine for its minute (the site keeps the same).
        if (a.act === 'plant' && bed.yard === 'street' && me()) e.state.garden.plots[key].planter = me();
      }
      bed.snap = after;
    }
    if (tendQueue.length && !tendTimer) tendTimer = setTimeout(flushTend, 500);
  }

  async function flushTend() {
    tendTimer = 0;
    if (!visit || !tendQueue.length) return;
    const owner = visit.owner;
    const here = visit;
    const batch = tendQueue.splice(0, 8);
    let answer;
    try {
      answer = await account.tend(owner, batch.map(({ entity, ...a }) => a));
    } catch (err) {
      notice(err?.message || T.failed, 3600);
      for (const a of batch) revertPlot(a, null);
      if (tendQueue.length) tendTimer = setTimeout(flushTend, 500);
      return;
    }
    const done = [];
    (answer?.acts || []).forEach((r, i) => {
      const a = batch[i];
      if (!a) return;
      if (visit === here) keepTended(a, r);
      if (r?.ok) done.push(a);
      else revertPlot(a, r?.plot || null, r?.text);
    });
    tendSent += done.length;
    if (done.length && visit?.owner === owner) {
      const herbGardens = new Set([...visit.beds.values()].filter((b) => b.herb).map((b) => `${b.yard}:${b.id}`));
      for (const [counter, n] of tendCounters(done, { herbGardens, wateredThisVisit: visit.watered })) count(counter, n);
      engine.save?.();
    }
    if (typeof answer?.tell === 'string' && answer.tell) client.send('home_tend_tell', { token: answer.tell });
    publish();
    if (tendQueue.length) tendTimer = setTimeout(flushTend, 500);
  }

  /** The site said no: the copy shows the plot as the site holds it. */
  function revertPlot(a, plot, text = '') {
    const garden = a.entity?.state?.garden;
    if (garden?.plots?.[a.plot] && plot && typeof plot === 'object') takePlot(garden.plots[a.plot], plot);
    const bed = visit?.beds.get(a.entity);
    if (bed && garden) bed.snap = plotsSnapshot(garden);
    if (a.entity) engine.refreshGarden?.(a.entity);
    if (text) notice(text, 3200);
  }

  // —— yard1205: a visitor's garden verb asks the site first, and pays and counts only on its yes ——

  /** The go-ahead for a garden verb while it runs here: { target, verbId, rolls } (sharedVerbGrant). */
  let tendGrant = null;
  /** The beds with an ask out ("yard:garden"). */
  const tendAsks = new Set();

  /** A deep copy for a trial run (undefined when it cannot be copied). */
  function trialCopy(v) {
    try {
      return v == null ? v : JSON.parse(JSON.stringify(v));
    } catch {
      return undefined;
    }
  }

  /**
   * The verb run first on copies of the garden, pack, stats and tools, as content.js garden_plot (and
   * water_all on the bed) runs it, with the page's own draws: a step per plot it reached, in order,
   * { key, draws, act (tendAct) | null, failed (a missed roll that still costs) }. Null when no copy.
   */
  function tendTrial(target, verbId, garden) {
    const t = { garden: trialCopy(garden), inv: trialCopy(engine.inv), pc: trialCopy(engine.pc), toolState: trialCopy(engine.toolState) };
    if (Object.values(t).some((v) => v === undefined) || !t.garden?.plots || !t.pc) return null;
    let draws = [];
    const opts = {
      inv: t.inv,
      now: Date.now(),
      toolState: t.toolState,
      learned: engine.learnedSkills || [],
      upgrades: engine.pc?.imaginationUpgrades || [],
      rng: () => {
        const r = Math.random();
        draws.push(r);
        return r;
      },
    };
    const before = plotsSnapshot(t.garden);
    const steps = [];
    const step = (key, run) => {
      draws = [];
      const r = run();
      steps.push({ key, draws, act: r?.ok ? tendAct(before[key], plotsSnapshot(t.garden)[key]) : null, failed: r?.reason === 'failed' });
      return r;
    };
    if (verbId === 'water_all') {
      // js/garden.js waterAllPlots: waterPlot on each plot in order, stopping when energy or the can gives out.
      for (const key of Object.keys(t.garden.plots)) {
        const r = step(key, () => waterPlot(t.garden, key, t.pc, opts));
        if (r?.reason === 'energy' || r?.reason === 'tool' || r?.reason === 'broken_tool') break;
      }
      return steps;
    }
    const key = target.state?.plotKey;
    const [base, chosen] = String(verbId).split(':');
    if (!key || !t.garden.plots[key]) return null;
    if (base === 'plant') {
      // content.js garden_plot: the seed chosen (plant:<seed>) or the first that fits.
      const seedId = chosen || listPlantableSeeds(t.inv, t.garden.gardenType || 'default')[0]?.seedId;
      step(key, () => plantPlot(t.garden, key, t.inv, t.pc, seedId, { ...opts, seedId, exactSeed: Boolean(chosen) }));
    } else if (verbId === 'water') step(key, () => waterPlot(t.garden, key, t.pc, opts));
    else if (verbId === 'harvest') step(key, () => harvestPlot(t.garden, key, t.inv, t.pc, opts));
    else if (verbId === 'clear') step(key, () => clearPlot(t.garden, key, t.pc, opts));
    else if (verbId === 'fertilize') step(key, () => fertilizePlot(t.garden, key, t.inv, opts));
    else return null;
    return steps;
  }

  /**
   * A garden verb on the visited owner's bed (the street's, the back yard's with the house key, the
   * balcony's with the apartment's): run first on copies; if it changes no plot (my own side refuses,
   * a missed roll) it runs here alone with those draws, as in solo. Otherwise each plot's act goes to
   * the site (src/HomeTending.php) and nothing is paid: on its yes the verb runs with the same draws,
   * on the plots the site kept, and pays and counts; a plot it refuses shows as the site holds it.
   * True when asked, null to let the verb run (tendGrant set for this one run).
   */
  function askTend(target, verbId) {
    if (!visit || engine.mode !== 'multiplayer') return null;
    if (tendGrant && tendGrant.target === target && tendGrant.verbId === verbId) return null;
    const base = String(verbId).split(':')[0];
    if (target?.classId === 'garden_plot' ? !['plant', 'water', 'harvest', 'clear', 'fertilize'].includes(base) || (base !== verbId && base !== 'plant') : verbId !== 'water_all') return null;
    const e = bedOf(target);
    const bed = e && visit.beds.get(e);
    const garden = e?.state?.garden;
    if (!bed || !garden?.plots || !mayTendYard(bed.yard, visit.key, visit.aptKey === true)) return null;
    const steps = tendTrial(target, verbId, garden);
    if (!steps) return null;
    const acts = steps.filter((s) => s.act).map((s) => ({ yard: bed.yard, garden: bed.id, plot: s.key, act: s.act.act, seed: s.act.seed }));
    if (!acts.length) {
      const grant = { target, verbId, rolls: steps.flatMap((s) => s.draws) };
      tendGrant = grant;
      queueMicrotask(() => {
        if (tendGrant === grant) tendGrant = null;
      });
      return null;
    }
    const bk = `${bed.yard}:${bed.id}`;
    if (tendAsks.has(bk)) {
      notice(T.tendBusy, 1600);
      engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
      return true;
    }
    tendAsks.add(bk);
    sendTend({ e, bed, target, verbId, steps, acts }).finally(() => tendAsks.delete(bk));
    return true;
  }

  async function sendTend(ask) {
    const here = visit;
    const owner = visit.owner;
    const results = [];
    let failed = null;
    try {
      for (let i = 0; i < ask.acts.length; i += 8) {
        const answer = await account.tend(owner, ask.acts.slice(i, i + 8));
        ask.acts.slice(i, i + 8).forEach((_, j) => results.push(answer?.acts?.[j] || { ok: false }));
        if (typeof answer?.tell === 'string' && answer.tell) client.send('home_tend_tell', { token: answer.tell });
      }
    } catch (err) {
      failed = err;
    }
    landTend(ask, here, results, failed);
  }

  /** The site's answer: the verb runs here on the plots it said yes to (and on missed rolls), then pays and counts. */
  function landTend({ e, bed, target, verbId, steps, acts }, here, results, failed) {
    if (!visit || visit !== here) return;
    acts.forEach((a, i) => keepTended(a, results[i]));
    // Walked on before the answer: nothing lands here (the site keeps what it said yes to). #1899: a bed
    // drawn again meanwhile shows it.
    if (visit.beds.get(e) !== bed) {
      applyGardens(visit.view);
      return;
    }
    const garden = e.state.garden;
    const okKeys = new Set();
    let refusal = '';
    acts.forEach((a, i) => {
      const r = results[i];
      if (r?.ok) okKeys.add(a.plot);
      else {
        if (r?.plot && typeof r.plot === 'object' && garden.plots[a.plot]) takePlot(garden.plots[a.plot], r.plot);
        refusal ||= r?.text || '';
      }
    });
    if (failed) refusal = failed?.message || T.failed;
    const run = steps.filter((s) => (s.act ? okKeys.has(s.key) : s.failed));
    const before = plotsSnapshot(garden);
    if (run.length) {
      const all = garden.plots;
      tendGrant = { target, verbId, rolls: run.flatMap((s) => s.draws) };
      try {
        // Water All walks only the plots it may water here (js/garden.js waterAllPlots: each plot in order).
        if (verbId === 'water_all') garden.plots = Object.fromEntries(run.map((s) => [s.key, all[s.key]]));
        engine.executeVerb?.(target, verbId, { animated: true });
      } finally {
        garden.plots = all;
        tendGrant = null;
      }
    }
    const after = plotsSnapshot(garden);
    // Counted for what landed: the site's yes, and the verb here changed the plot the same way.
    const done = acts.filter((a) => okKeys.has(a.plot) && tendAct(before[a.plot], after[a.plot])?.act === a.act);
    for (const a of done) {
      // include/garden.js 384: my planting on the public street is mine for its minute (the site keeps the same).
      if (a.act === 'plant' && a.yard === 'street' && me()) garden.plots[a.plot].planter = me();
    }
    bed.snap = plotsSnapshot(garden);
    engine.refreshGarden?.(e);
    tendSent += done.length;
    if (done.length) {
      const herbGardens = new Set([...visit.beds.values()].filter((b) => b.herb).map((b) => `${b.yard}:${b.id}`));
      for (const [counter, n] of tendCounters(done, { herbGardens, wateredThisVisit: visit.watered })) count(counter, n);
      engine.save?.();
    }
    if (refusal || okKeys.size < acts.length) {
      notice(refusal || T.failed, 3200);
      engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
    }
    publish();
  }

  /** game.js runVerb: the draws for the garden verb the site said yes to. */
  function tendGrantFor(target, verbId) {
    return tendGrant && tendGrant.target === target && tendGrant.verbId === verbId ? { rolls: tendGrant.rolls, garden: true } : null;
  }

  /** Another visitor's acts (home_tended) on the copy this visit shows. */
  function applyToCopy(acts) {
    if (!visit) return;
    for (const act of acts) {
      keepTended(act, { ok: true, at: act.at });
      for (const [e, bed] of visit.beds) {
        if (bed.yard !== act.yard || bed.id !== act.garden) continue;
        if (applyTendAct(e.state.garden, act, tickGarden)) {
          bed.snap = plotsSnapshot(e.state.garden);
          engine.refreshGarden?.(e);
        }
      }
    }
  }

  /**
   * My own gardens: what key-holders did while I was away (or just now). One ask at a time, and one
   * more after it when another was wanted meanwhile, so the site's answers are read in order
   * (takeFreshTendActs drops an id once an answer no longer lists it).
   */
  let tendLoading = null;
  let tendAgain = false;
  function loadTending() {
    if (tendLoading) {
      tendAgain = true;
      return tendLoading;
    }
    tendLoading = (async () => {
      let n = 0;
      do {
        tendAgain = false;
        n += await loadTendingOnce();
      } while (tendAgain);
      return n;
    })().finally(() => {
      tendLoading = null;
    });
    return tendLoading;
  }

  async function loadTendingOnce() {
    if (!homesFeature._state) return 0;
    let acts;
    try {
      acts = normalizeTendActs((await account.tending())?.acts);
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
      return 0;
    }
    const st = homesFeature._state();
    const take = takeFreshTendActs(acts, slice.tended);
    const fresh = take.fresh;
    const changed = new Set();
    for (const a of fresh) {
      const garden = tendGardensFor(st, a.yard)?.gardens?.[a.garden];
      if (garden && applyTendAct(garden, a, tickGarden)) changed.add(garden);
    }
    // Every act still waiting is applied now: the save names each once, until the site lets it go.
    slice.tended = take.tended.slice(-TENDED_KEEP);
    if (!fresh.length) return 0;
    tendApplied += fresh.length;
    for (const t of engine.interactables || []) {
      if (t.classId === 'garden_new' && changed.has(t.state?.garden)) engine.refreshGarden?.(t);
    }
    const byName = new Map();
    for (const a of fresh) byName.set(a.from.name, [...(byName.get(a.from.name) || []), a]);
    for (const [who, list] of byName) notice(tendedText(who, list), 3600);
    engine.save?.();
    publish();
    return fresh.length;
  }

  // —— Slice 2: the owner's Butler, met as a visitor ——

  function answerButler(view) {
    const b = view?.butler;
    // info: the owner's leave info line (bag_butler.js this.info), when the site sends it; butlerInfoText filters it.
    return b?.owned === true ? {
      name: String(b.name || '').slice(0, 19) || 'Butler',
      parts: normalizeButlerParts(b.parts),
      post: Number.isFinite(Number(b.post)) && b.post !== null ? Number(b.post) : null,
      info: typeof b.info === 'string' ? b.info.slice(0, BUTLER.INFO_MAX) : '',
      packagesFull: b.packagesFull === true,
      messagesFull: b.messagesFull === true,
    } : null;
  }

  // I861: which Butlers this run of The Good Neighbor has had a package from you, and which were full when you met them.
  /** The run whose given list the site was last asked for, and when. */
  let roundsAsked = { run: 0, at: 0 };
  let roundsOff = false;

  /** Today's run of the Feat that counts Butlers ({ run, start, offset }), or null. A list from another run goes. */
  function butlerRun() {
    const today = engine.query?.('sharedFeatRun', engine) || null;
    const run = today?.feat === BUTLER_FEAT && today.end > Date.now() ? today : null;
    if (today && slice.butlers.rows.length && slice.butlers.run !== run?.run) slice.butlers = butlerRoundsFor(null, run?.run || 0);
    return run;
  }

  function setRounds(next) {
    if (next === slice.butlers) return;
    slice.butlers = next;
    tickOf();
    engine.query?.('sharedFeatRedraw', engine);
    engine.save?.();
  }

  /** What this visit's Butler showed: 'given', 'full' or 'room'. */
  function noteRound(state) {
    const run = visit && butlerRun();
    if (run) setRounds(noteButler(butlerRoundsFor(slice.butlers, run.run), { id: visit.owner, name: visit.hideName ? '' : visit.name, at: Date.now(), state }));
  }

  /** The site's list of what was given, once a run and again after five minutes (another device's packages). */
  async function askGiven() {
    const run = butlerRun();
    if (!run || roundsOff || typeof account.butlerGiven !== 'function') return;
    if (roundsAsked.run === run.run && Date.now() - roundsAsked.at < 300_000) return;
    roundsAsked = { run: run.run, at: Date.now() };
    try {
      const answer = await account.butlerGiven(run.start + run.offset);
      if (butlerRun()?.run === run.run) setRounds(addGiven(butlerRoundsFor(slice.butlers, run.run), answer));
    } catch (err) {
      if (err?.status === 404) roundsOff = true; // a site from before this
    }
  }

  /** The tick over the Butler you have given to, and the same words in its hover line. */
  function tickOf() {
    if (!vb || !visit || vb.box.destroyed) return;
    const run = butlerRun();
    const given = Boolean(run && slice.butlers.rows.some((r) => r.id === visit.owner && r.state === 'given'));
    if (given && !vb.tick) vb.box.addChild((vb.tick = new ButlerTick(engine.PIXI, BUTLER_ROUNDS_TEXT.given)).view);
    else if (!given && vb.tick) {
      vb.tick.view.destroy({ children: true });
      vb.tick = null;
    }
    if (vb.target) vb.target.subtitle = `${possessive(visit.name)} Butler${given ? `, ${BUTLER_ROUNDS_TEXT.tick}` : ''}`;
    engine.setData?.('neighboursButlerTick', String(given));
  }

  function butlerRounds() {
    if (!butlerRun()) return null;
    void askGiven();
    return butlerRoundRows(slice.butlers, { someone: HIDDEN_OWNER.name });
  }

  function spawnVisitorButler(groundY) {
    const b = visit?.butler;
    if (!b || !engine.PIXI || !engine.entityLayer) return;
    const { PIXI } = engine;
    const layout = homeStreetLayout(visitorHomeState(visit.view).cult);
    // bag_butler.js target_loc: its post, else 660 right of the house, where the owner sees it stand (butlerPostRx).
    const x = Math.max(200, Math.min(layout.width - 200, layout.houseX + butlerPostRx(b.post)));
    const box = new PIXI.Container();
    box.zIndex = itemZ('bag_butler', 4);
    box.x = x;
    box.y = (Number(groundY) || engine.groundY || 0) + 2;
    engine.entityLayer.addChild(box);
    const me2 = {
      box,
      sprite: null,
      painter: null,
      source: null,
      target: null,
      t: 0,
      greeted: false,
      busy: false,
      full: b.packagesFull ? BT.packageFail : '',
      messagesFull: b.messagesFull ? BT.messageFail : '',
      name: b.name,
    };
    vb = me2;
    const paint = (rig) => {
      if (vb !== me2 || box.destroyed || !rig) return;
      me2.painter = new ButlerPainter(rig, b.parts, BUTLER_RIG_SCALE);
      me2.source = new PIXI.CanvasSource({ resource: me2.painter.canvas, resolution: BUTLER_RIG_SCALE, scaleMode: 'linear', autoGarbageCollect: true });
      me2.sprite = new PIXI.Sprite(new PIXI.Texture({ source: me2.source }));
      const a = me2.painter.anchor();
      me2.sprite.anchor.set(a.x, a.y);
      box.addChild(me2.sprite);
      me2.painter.draw('idle0', 0);
      me2.source.update();
    };
    const rig = butlerRigNow();
    if (rig) paint(rig);
    else loadButlerRig().then(paint).catch(() => {});
    // A hit box from the start (the rig paints a moment later), the Butler's own size: the painter's
    // canvas spans every clip, wider than the door it stands beside.
    const hit = new PIXI.Graphics();
    hit.rect(-28, -120, 56, 120).fill({ color: 0xffffff, alpha: 0.001 });
    box.addChild(hit);
    box._worldHitW = 56;
    box._worldHitH = 120;
    me2.target = engine.register({ classId: VISITOR_BUTLER_CLASS, featureId: NEIGHBOURS_MP_FEATURE_ID, label: b.name, subtitle: `${possessive(visit.name)} Butler`, sprite: box, state: { owner: visit.owner } });
    noteRound(b.packagesFull ? 'full' : 'room');
    tickOf();
    void askGiven();
  }

  function butlerSay(text, ms = 4200) {
    if (!text) return;
    last = text;
    engine.setData?.('neighboursButlerSaid', text);
    if (vb?.target) engine.say?.(vb.target, text, ms);
    engine.pushActivity?.(`${vb?.name || 'Butler'}: ${text}`);
    publish();
  }

  function greeting() {
    const me3 = client.me?.name || engine.pc?.name || 'friend';
    // greetPlayer: a friend of the owner hears friendGreeting (a key-holder is one), anyone else strangerGreeting.
    return (visit?.key ? BT.friendGreeting(me3) : BT.strangerGreeting(me3, visit?.name || '')) + BT.visitorOwnerHome;
  }

  /**
   * Report 116: the owner's Butler goes with its street. clearWorldEntities only takes sprites
   * off the stage, so a Butler kept here went on ticking on the next street and greeted from a
   * visit that had ended (greeting read visit.key with no visit), which stopped the game loop.
   */
  function dropButler() {
    const b = vb;
    vb = null;
    if (!b) return;
    if (b.box && !b.box.destroyed) b.box.destroy({ children: true, texture: true, textureSource: true });
    b.painter = null;
    b.target = null;
    publish();
  }

  function tickButler(dtMs) {
    if (!vb || vb.box.destroyed || !visit) return;
    vb.t += (dtMs * 30) / 1000;
    if (vb.painter) {
      const frames = vb.painter.frames('idle0') || 1;
      if (vb.painter.draw('idle0', Math.floor(vb.t) % frames)) vb.source.update();
    }
    const p = engine.player;
    if (!p) return;
    // The art faces left: turn to the visitor.
    if (vb.sprite) vb.sprite.scale.x = p.x > vb.box.x ? -1 : 1;
    // After the arrival line (greetPlayer runs once the visitor is on the street), within 550 px (far_dist).
    if (!vb.greeted && vb.t > 45 && Math.abs(p.x - vb.box.x) <= 550) {
      vb.greeted = true;
      butlerSay(greeting(), 5000);
    }
  }

  // The picker and the message box (the source's choices list and input box), in the keyring's look.
  const bshade = el('div', { id: 'butler-shade', class: 'keys-shade', hidden: true, 'data-butler-shade': '' });
  const bpanel = el('div', { class: 'keys-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'butler-title', 'data-butler-panel': '' });
  bshade.append(bpanel);
  document.body.append(bshade);
  bshade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeBox();
  });
  let boxCancel = null;

  function closeBox(cancelled = true) {
    if (bshade.hidden) return;
    bshade.hidden = true;
    engine.setData?.('butlerBox', 'closed');
    const c = boxCancel;
    boxCancel = null;
    if (vb) vb.busy = false;
    if (cancelled && c) c();
  }

  function openBox(title, build, onCancel) {
    bpanel.replaceChildren();
    const x = el('button', { type: 'button', class: 'keys-close', 'aria-label': 'Close' }, '×');
    x.addEventListener('click', () => closeBox());
    bpanel.append(x, el('h2', { id: 'butler-title' }, title));
    // `build` may answer where the keyboard starts: an element, or true when it sees to it itself (the item picker).
    const start = build(bpanel);
    boxCancel = onCancel || null;
    bshade.hidden = false;
    engine.setData?.('butlerBox', 'open');
    if (start !== true) (start || bpanel.querySelector('textarea, input, button.key-act'))?.focus();
  }

  /** onLeaveMessage / packageSuccess: the message box; done(text) with '' for none. */
  function messageBox(label, done, { optional = false } = {}) {
    openBox(label, (panel) => {
      const area = el('textarea', { maxlength: String(BUTLER_MESSAGE_MAX), 'data-butler-text': '', 'aria-label': label });
      const ok = el('button', { type: 'button', class: 'key-act', 'data-butler-send': '' }, BT.send);
      const actions = el('div', { class: 'butler-actions' });
      ok.addEventListener('click', () => {
        const text = area.value.trim().slice(0, BUTLER_MESSAGE_MAX);
        if (!text && !optional) return;
        closeBox(false);
        done(text);
      });
      if (optional) {
        const skip = el('button', { type: 'button', class: 'key-act', 'data-butler-skip': '' }, BT.skip);
        skip.addEventListener('click', () => { closeBox(false); done(''); });
        actions.append(skip);
      }
      actions.append(ok);
      panel.append(area, actions);
    }, () => {
      if (optional) {
        // #1373 Option A: Escape or X on the optional package note box cancels leaving the package.
        leaving = null;
        if (vb) vb.busy = false;
        butlerSay(BT.packageNo);
        return;
      }
      butlerSay(BT.messageNo);
    });
  }

  /**
   * tell me about... (bag_butler.js verbs.info 1580-1638): "This is <owner>'s home street.", then
   * "<owner> says: <info>" when the owner left any, and a Thanks! button. The Butler talks meanwhile.
   */
  function tellAbout() {
    if (!visit?.butler || vb?.busy) return;
    const out = butlerInfoText(visit.name, visit.butler.info);
    vb.busy = true;
    last = out.text;
    engine.setData?.('neighboursButlerInfo', out.text);
    openBox(visit.butler.name || 'Butler', (panel) => {
      const head = el('p', { class: 'keys-sub', 'data-butler-info-head': '' });
      head.append(el('strong', {}, out.head));
      panel.append(head);
      if (out.says) panel.append(el('p', { class: 'keys-sub', 'data-butler-info-says': '' }, out.says));
      const actions = el('div', { class: 'butler-actions' });
      const ok = el('button', { type: 'button', class: 'key-act', 'data-butler-info-ok': '' }, BUTLER_INFO.thanks);
      ok.addEventListener('click', () => closeBox(false));
      actions.append(ok);
      panel.append(actions);
    });
    publish();
  }

  function itemLabel(cls, n) {
    return itemName(cls, n);
  }

  /** leave_package valid_items: what can be given (not a trophy, furniture, a bag or no_trade). */
  function giftableStacks() {
    const seen = new Map();
    for (const slot of listPackItemSlots(engine.inv) || []) {
      const cls = slot.classTsid;
      // G972: the one rule for the menu and a drag onto the Butler (js/butler-drop.js butlerCarries).
      if (!cls || cls === GIFT_WRAPPED_CLASS || !butlerCarries(cls)) continue;
      const free = TOOL_CONDITION_CATALOG[cls] ? (keptCopies(cls)?.length ?? keptLeaves(cls)) : keptLeaves(cls);
      if (!seen.has(cls)) seen.set(cls, Math.min(countItem(engine.inv, cls), free));
    }
    // R18 (G974): a class whose copies differ is one choice per copy (js/copy-picks.js), its note in the label.
    const out = [];
    for (const [c, n] of seen) {
      if (n <= 0) continue;
      const picks = engine.toolState ? filterUnkeptPicks(engine.toolState, c, copyPicks(engine.toolState, c), keptCopies(c)) : null;
      if (!picks) out.push({ c, n });
      else for (const p of picks) out.push({ c, n: p.count, pick: { copy: p.copy, copies: p.copies, r: p.r, t: p.t }, note: p.note, title: p.title });
    }
    // G332, bag_butler.js:1013 and 1059: a wrapped Gift Box goes though it is no_trade; each box is its own choice.
    for (const b of engine.query?.('giftBoxList', engine) || []) {
      if (countItem(engine.inv, GIFT_WRAPPED_CLASS) < 1 || keptWhy(GIFT_WRAPPED_CLASS)) break;
      out.push({ c: GIFT_WRAPPED_CLASS, n: 1, box: b });
    }
    return out;
  }

  /**
   * The count chooser's top: what is held, no more than the class's stackmax (main.js 5420-5425,
   * leave_package's limit_target_count_to_stackmax).
   */
  function leaveMax(st) {
    const cap = Number(ITEM_CATALOG[st.c]?.stackMax);
    return Math.max(1, Number.isFinite(cap) && cap > 0 ? Math.min(st.n, cap) : st.n);
  }

  /**
   * The Butler's leave package (its menu), or G972 a stack dragged onto it (`drop`: { cls, count }):
   * the same flow, the dragged class chosen. A single one goes straight to the Butler's question; a
   * stack opens the count chooser at the dragged count (LocationInputHandler.as 600-631 opened the
   * verb with the stack, requires_target_item_count).
   */
  function leavePackage(drop = null) {
    if (!visit?.butler || vb?.busy) return;
    if (vb?.full) return butlerSay(vb.full);
    const all = giftableStacks();
    const ofClass = drop ? all.filter((st) => st.c === drop.cls) : all;
    // A copy dragged (js/butler-drop.js passes its place among the class's copies) is that copy's choice.
    const dragged = drop && Number.isInteger(drop.copy) ? ofClass.filter((st) => st.pick?.copies.includes(drop.copy)) : [];
    const stacks = dragged.length ? dragged : ofClass;
    if (!stacks.length) return butlerSay(drop && all.length ? BT.packageTypeFail : BT.nothingToGive);
    if (drop && stacks.length === 1 && leaveMax(stacks[0]) === 1) {
      engine.setData?.('butlerLeaveFrom', 'drop');
      return confirmPackage(stacks[0].c, 1, stacks[0].box || null, stacks[0].pick || null, drop.ds || null);
    }
    engine.setData?.('butlerLeaveFrom', drop ? 'drop' : 'menu');
    vb.busy = true;
    // I1396: the shared item picker (js/ui/item-picker.js), as Give, the Auction House and your own Butler have: a
    // search and How many right under the pick. Each wrapped box and each copy of its own is a tile of its own.
    const items = stacks.map((st) => ({
      key: st.box ? `${st.c}:${st.box.id}` : pickKey(st.c, st.pick),
      st,
      label: itemLabel(st.c, 1),
      count: st.n,
      // #1646: a Book shows its own cover (I428), as the pack does.
      icon: copyIcon(st.c, st.pick?.t) || ITEM_CATALOG[st.c]?.icon,
      max: leaveMax(st),
      ...(st.box ? { title: boxLabel(st.box), note: st.box.from?.name ? `from ${st.box.from.name}` : '' } : { title: st.title, note: st.note }),
      attrs: { 'data-butler-stack': st.c, 'data-butler-gift-box': st.box ? st.box.id : null, 'data-butler-copy': st.pick ? st.pick.copy : null },
    }));
    let pick = items[0];
    // A dropped stack keeps the count dragged; else the shared start (js/ui/count-chooser.js COUNT_STARTS).
    let count = drop ? Math.min(pick.max, Math.max(1, Math.floor(Number(drop.count) || 1))) : countStart('butlerGive', pick.max);
    openBox(BT.pickTitle, (panel) => {
      panel.append(el('p', { class: 'keys-sub' }, BT.pickHint));
      const leave = () => {
        const { st } = pick;
        const n = Math.max(1, Math.min(leaveMax(st), Math.floor(Number(count) || 1)));
        closeBox(false);
        // #515: the stack dragged here gives the package (when it is still the class chosen).
        confirmPackage(st.c, n, st.box || null, st.pick || null, drop?.ds?.cls === st.c && !st.box ? drop.ds : null);
      };
      const picker = createItemPicker(document, {
        hook: 'butler',
        label: 'Your pack',
        countLabel: () => BT.howMany,
        countVerb: 'Leave',
        countHooks: { num: 'data-butler-count' },
        onPick: (it) => {
          pick = it;
          count = countStart('butlerGive', it.max);
          picker.update({ selected: it.key, count });
        },
        onCount: (n) => { count = n; },
        onConfirm: leave,
      });
      picker.update({ items, selected: pick.key, count });
      const actions = el('div', { class: 'butler-actions' });
      const ok = el('button', { type: 'button', class: 'key-act', 'data-butler-leave': '' }, BT.leave);
      ok.addEventListener('click', leave);
      actions.append(ok);
      panel.append(picker.el, actions);
      // A dragged thing is picked already, so the keyboard starts at its count; from the menu, in the search.
      return picker.open({ search: !drop }) || ok;
    }, () => butlerSay(BT.packageNo));
  }

  /** leave_package's conversation (bag_butler.js 1100-1114), then the message (onLeavePackage 3830-3840). */
  /** A wrapped box in the pick list: whose it was and what is inside (the owner finds out when it is unwrapped). */
  function boxLabel(box) {
    return box.from?.name ? `${itemLabel(GIFT_WRAPPED_CLASS, 1)} from ${box.from.name}` : itemLabel(GIFT_WRAPPED_CLASS, 1);
  }

  /**
   * The copies chosen for the package under way (R18), or the stack dragged onto the Butler (#515,
   * `ds`, js/drag-stack.js): they leave when the Butler says it took it.
   */
  let leaving = null;

  function confirmPackage(c, n, box = null, chosen = null, ds = null) {
    if (!visit) return;
    vb && (vb.busy = true);
    const { owner, name } = visit;
    const words = itemLabel(c, n);
    const text = n > 1 ? BT.packageGivePlural(`${n} ${words}`, name) : BT.packageGiveSingle(words, name);
    butlerSay(text);
    const go = (yes) => {
      // #411: the prompt can be answered after the visit ended (or on another neighbour's
      // street); the Butler went with the visit, so the package stays in the pack.
      if (visit?.owner !== owner) {
        if (vb) vb.busy = false;
        return undefined;
      }
      if (!yes) {
        if (vb) vb.busy = false;
        return butlerSay(BT.packageNo);
      }
      // 2026-12-12: a Book goes in a package once the site keeps its words (js/kept-with-you.js BOOK_WAIT).
      if (keptLine(c)) {
        if (vb) vb.busy = false;
        return butlerSay(keptLine(c));
      }
      butlerSay(BT.packageSuccess(name));
      // G974: the copy goes with its own wear and words (a named Cubimal arrives named).
      const item = box ? { c, n: 1, box: box.items, ref: box.id } : { c, n, ...leavingWire(engine.toolState, c, chosen, n) };
      leaving = chosen || ds ? { owner, c, pick: chosen, ds } : null;
      messageBox(BT.packageSuccess(name), (msg) => send({ item, text: msg, owner }), { optional: true });
    };
    if (!engine.prompt) return go(true);
    engine.prompt({ text, choices: [{ label: BT.yes, value: true }, { label: BT.keep, value: false }], onChoice: (v) => go(v === true) });
    return undefined;
  }

  function leaveMessage() {
    if (!visit?.butler || vb?.busy) return;
    if (vb?.messagesFull) return butlerSay(vb.messagesFull);
    vb.busy = true;
    butlerSay(BT.messageResponse);
    messageBox(BT.messageResponse, (text) => send({ text }));
  }

  function send({ item = null, text = '', owner = visit?.owner }) {
    if (!visit || visit.owner !== owner) {
      leaving = null;
      if (vb) vb.busy = false;
      return;
    }
    // #1373: hold vb.busy until msg:butler_left settles/refuses so closeBox(false) does not open a double-send window.
    if (vb) vb.busy = true;
    if (!client.send('butler_leave', { owner: visit.owner, item, text })) {
      leaving = null;
      if (vb) vb.busy = false;
      notice(T.offline, 3000);
    }
  }

  // G972: a pack stack dragged onto the owner's Butler leaves it as a package (js/butler-drop.js), by
  // the mouse or the touch lift; the avatar walks into reach first, as the menu's leave package does.
  const gameCanvas = () => document.querySelector?.('#game-root > canvas') || null;

  function canLeave(cls) {
    if (cls === GIFT_WRAPPED_CLASS) return giftableStacks().some((st) => st.c === cls);
    return butlerCarries(cls) && countItem(engine.inv, cls) > 0;
  }

  function dropPackage(drop) {
    if (!visit?.butler || !vb?.target || vb.busy) return;
    const verb = { ...BV.leavePackage, enabled: true, reason: '' };
    if (!engine.requestVerb) return leavePackage(drop);
    engine.requestVerb(vb.target, verb, { run: () => leavePackage(drop) });
  }

  registerButlerDrop({
    engine,
    scope: gameCanvas,
    butlerAt(x, y) {
      if (!visit?.butler || !vb?.target) return null;
      const canvas = gameCanvas();
      const p = canvas && worldPoint(engine, canvas, x, y);
      if (!p || engine.interactableAt?.(p.x, p.y)?.classId !== VISITOR_BUTLER_CLASS) return null;
      return { target: vb.target, mine: visit.owner === me(), busy: vb.busy, full: vb.full || '' };
    },
    takes: canLeave,
    leave: dropPackage,
  });

  // —— Slice 2: my own Butler, holding what real visitors left ——

  async function loadParcels() {
    const st = butlerApi.mpState?.(engine);
    if (!st?.owned) return 0;
    let parcels;
    try {
      parcels = normalizeParcels(await account.butlerParcels());
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
      return 0;
    }
    const added = mergeParcels(st, parcels);
    if (added) {
      parcelsMerged += added;
      engine.save?.();
      butlerApi.parcelsArrived?.(engine);
    }
    publish();
    return added;
  }

  butlerApi.setParcelHook?.({
    owns: isSiteParcel,
    /**
     * giveStack: the site moves a package into my ledger first; its credit (the receipt) when the pack
     * may get it, else false. #1086: the Butler takes the receipt when it hands the stack over, in the
     * same turn as the pack changes: a receipt taken here was written before the stack came in.
     */
    async take(eng, id) {
      try {
        const a = await account.takeParcel(id);
        if (!a?.item || !a.credit) return false;
        return String(a.credit);
      } catch (err) {
        notice(err?.message || T.failed, 3600);
        return false;
      }
    },
  });


  // —— Ticket 112: my Butler's gift for visitors and who came, kept by the site ——
  let stockReady = null;
  /** A gift my save held from before that the site could not take in yet (adopt refused: budget). */
  let legacyWaiting = false;
  let stockLast = '';
  let giftsGot = 0;

  function publishStock(st) {
    const g = st?.gift;
    stockLast = `${g ? `${g.classTsid}:${g.count}` : ''}/${Object.keys(st?.visitors || {}).length}`;
    engine.setData?.('neighboursButlerStock', stockLast);
  }

  async function loadStockNow() {
    const st = butlerApi.mpState?.(engine);
    if (!st?.owned) return 0;
    let stock;
    try {
      stock = normalizeButlerStock(await account.butlerStock());
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
      return 0;
    }
    legacyWaiting = false;
    if (stock.legacy && st.gift) {
      // The gift a save's Butler held before the site kept it: taken in once, so nothing is lost.
      let a = null;
      try {
        a = await account.butlerAdopt();
      } catch (err) {
        a = err?.data || null;
      }
      if (a?.status === 'adopted' || a?.status === 'done') {
        stock = normalizeButlerStock({ ...stock, gift: a.gift, legacy: false });
      } else if (a?.why === 'type') {
        // Not something the ledger carries: back to the pack, as the source's old gift came back.
        addItem(engine.inv, st.gift.classTsid, st.gift.count);
        engine.refreshPack?.();
        stock = normalizeButlerStock({ ...stock, gift: null, legacy: false });
      } else {
        legacyWaiting = true;
      }
    }
    const added = applyButlerStock(st, stock, { keepGift: legacyWaiting });
    engine.save?.();
    butlerApi.stockArrived?.(engine);
    publishStock(st);
    return added;
  }

  function loadStock() {
    stockReady = loadStockNow().finally(() => { stockReady = null; });
    return stockReady;
  }

  butlerApi.setGiftHook?.({
    /** #1381: refresh the owner's live visitor gift stock from ButlerGifts.php. */
    refresh() {
      return stockReady || loadStock();
    },
    /** onLeaveVisitorGift through the site: the stack leaves my ledger into the Butler's stock (once per give). */
    async give(eng, { c, n, keep, r = null, t = null }) {
      if (stockReady) await stockReady.catch(() => {});
      // Ours: a gift from before that the site could not take in yet stays until it can, so nothing is lost.
      if (legacyWaiting) return { ok: false, text: BT.giftWaiting };
      let a;
      try {
        a = normalizeGiftAnswer(await account.butlerGive({ op: butlerGiftOp(), c, n, keep, r, t }));
      } catch (err) {
        a = normalizeGiftAnswer(err?.data);
        if (!a) return { ok: false, text: err?.message || T.failed };
      }
      if (!a) return { ok: false, text: T.failed };
      if (!a.ok) return { ok: false, text: a.text };
      publishStock({ gift: a.gift ? { classTsid: a.gift.c, count: a.gift.n } : null, visitors: butlerApi.mpState?.(eng)?.visitors });
      // #1086: the receipt (a.op) is taken by the Butler as the pack changes (butler-feature giveThroughSite).
      return { ok: true, op: a.op, got: a.got, gift: a.gift };
    },
  });

  /**
   * GATESIGN: where the visit's way out leads (goBack: the spot you came from, else the arrival
   * street), with its name and hub, for the Back to Ur arm's tip and the Imagination menu's
   * Back to world (ImgMenuBackToWorld.as: label + ", " + hub).
   */
  function wayOutOf(spot) {
    const tsid = spot?.tsid || STREET_INDEX.default;
    const s = STREET_INDEX.streets || {};
    const t = String(tsid);
    const row = s[t] || s[t.replace(/^G/, 'L')] || s[t.replace(/^L/, 'G')];
    return { tsid, label: labelOf({ tsid }), hubName: row?.hubName || '' };
  }

  /** The public name of a street tsid (buddies-feature's streetLabel). */
  function labelOf(spot) {
    if (!spot?.tsid) return 'the world';
    const feature = engine.query?.('labelFor', spot.tsid, engine);
    if (feature?.street) return feature.street;
    const s = STREET_INDEX.streets || {};
    const t = String(spot.tsid);
    return (s[t] || s[t.replace(/^G/, 'L')] || s[t.replace(/^L/, 'G')])?.label || 'the world';
  }

  /** The visit is over, wherever you stand. */
  /**
   * I1253: with no Butler to ask, the home's own name at the top opens its owner's player menu (Add to Friends in
   * it). Null where the name does not say whose home it is (the owner hides theirs), and for someone you block.
   */
  function namedOwner() {
    if (!visit || visit.butler || visit.hideName || !(visit.owner > 0) || visit.owner === me() || !engine.openPlayerMenu) return null;
    if (!readVisitScene(engine.streetTsid) || engine.query?.('realtimeHidden', visit.owner)) return null;
    return { id: visit.owner, name: String(visit.name || '') };
  }

  /** The name's own tip and key (Open the Map, M) while it stands for an owner; null when it does not. */
  let mapTip = null;
  let tipAt = 0;

  function tipOwner() {
    const name = document.getElementById?.('street-name');
    const own = namedOwner();
    if (!name?.dataset || (own ? name.dataset.tip === T.ownerMenu(own.name) : !mapTip)) return;
    mapTip ||= { tip: name.dataset.tip || '', key: name.dataset.key || '' };
    name.dataset.tip = own ? T.ownerMenu(own.name) : mapTip.tip;
    if (own) delete name.dataset.key;
    else {
      name.dataset.key = mapTip.key;
      mapTip = null;
    }
  }

  document.addEventListener?.(LOCATION_NAME_EVENT, (e) => {
    const own = namedOwner();
    if (!own) return;
    const { name, from } = e.detail || {};
    const keys2 = from?.type === 'keydown';
    if (engine.openPlayerMenu({ ...own, at: keys2 ? null : { x: from?.clientX || 0, y: from?.clientY || 0 }, keys: keys2, anchor: name, opener: name })) e.preventDefault();
  });

  function endVisit() {
    visit = null;
    setBogApartment(false);
    knocking = 0;
    dropButler();
    publish();
  }

  /**
   * The visit ends: back where it came from, or (#854, a fall off an apartment's balcony) to `to`
   * ({ tsid, x, y }). True once there.
   */
  async function goBack(to = null) {
    const back = to?.tsid ? to : visit?.returnTo;
    endVisit();
    if (back?.tsid) {
      const opts = { spawnX: back.x, spawnY: back.y, quiet: true, bypassFeatureGates: true };
      if (to?.useTransition === false) opts.useTransition = false;
      return engine.enter(back.tsid, opts);
    }
    return engine.enter(STREET_INDEX.default, { bypassFeatureGates: true });
  }

  /**
   * G1018: the house and back yard come from the site only to those it lets in (Neighbours::forVisitor):
   * the street's answer has none for a visitor, so at the door the site is asked again, with the
   * realtime server's let-in proof (rememberInside) for one let in, and in they go once it shows them.
   */
  let opening = false;
  async function goInside() {
    if (!visit || visit.room !== 'street' || opening) return;
    knocking = 0;
    if (!visit.view.inside) {
      const owner = visit.owner;
      opening = true;
      let view = null;
      try {
        view = normalizeHomeView(await account.home(owner, insideProof(owner), visit?.via || ''));
      } catch (err) {
        console.warn('[neighbours]', err?.message || err);
      } finally {
        opening = false;
      }
      if (!visit || visit.owner !== owner || visit.room !== 'street') return;
      if (!view?.inside) {
        notice(T.houseLocked, 3200);
        return;
      }
      visit.view = { ...view, pass: view.pass || visit.view.pass, passTtl: view.pass ? view.passTtl : visit.view.passTtl };
      visit.key = visit.key || view.key === true;
      sendPass();
    }
    show('interior');
  }

  function goOutside() {
    if (!visit || visit.room !== 'interior') return;
    show('street', { arrive: 'door' });
  }

  /** Asks waiting for the realtime server's answer to a pass (home_pass_ok): { owner, done }. */
  let passAsks = [];
  /** No answer by then is no let-in: the door is knocked at. */
  const LET_IN_WAIT_MS = 2500;

  /**
   * Whether a let-in the site shows me a home of theirs by still stands. Its proof is good for ten minutes (homes.go
   * homeInLife), but the let-in ends sooner: the owner locks that door, goes out, gives the home up. Only the realtime server
   * knows, and its answer to the pass has a fresh proof for each let-in that stands. So a home shown by nothing but an
   * old proof is never drawn before that; a key needs no asking, nor an open door I hold no proof for.
   */
  async function stillLetIn(view, { owner, roomNo }, kind) {
    const place = placeName(kind, roomNo);
    if (!insideProof(owner, Date.now(), place) || holdsKeyFrom(keys, owner, place) || (kind === 'apartment' ? view.aptKey : view.key) === true) return true;
    forgetInside(owner);
    if (!view.pass || client.state !== 'online') return false;
    busy = true;
    try {
      await new Promise((resolve) => {
        const ask = { owner, done: resolve };
        passAsks.push(ask);
        setTimeout(resolve, LET_IN_WAIT_MS);
        client.send('home_pass', { token: view.pass });
      });
    } finally {
      passAsks = passAsks.filter((a) => a.owner !== owner);
      busy = false;
    }
    return Boolean(insideProof(owner, Date.now(), place));
  }

  // —— An apartment's door (js/apartment.js, features/quarter-feature.js) ——
  /** A knock at an apartment door waiting for its owner: { owner, name, through, returnTo }, or null. */
  let aptKnock = null;

  /**
   * At someone's apartment door in its hall: in with a key (or let in already), else a knock the owner
   * answers, the house's rules (inc_houses.js 434-489, inc_pols.js pols_canEnter 461-532; the realtime
   * server keeps them, homes.go apartmentOwner). In, the owner's apartment as the site shows it, its
   * door back to this hall where you stand.
   */
  async function visitApartment(ownerId, { name = '', through = '', via = 'apartment', lot = 0, roomNo = 0 } = {}) {
    // R99: which of the owner's apartments this door is (the block's row says).
    const place = placeName('apartment', roomNo);
    if (via === 'apartment') via = place;
    const block = visitBlock();
    if (block) {
      notice(block, 2600);
      return false;
    }
    let owner = Number(ownerId) || 0;
    if (busy || !owner || owner === me()) return false;
    const held = engine.query?.('homeTripGate', engine, { visit: true });
    if (held && held.ok === false) {
      notice(held.msg || T.cantFromHere, 2600);
      return false;
    }
    // #1408 (R73): confirm before leaving a street where your Chickens are incubating eggs.
    if (engine.confirmIncubationLeave && !(await engine.confirmIncubationLeave(visitSceneTsid(owner, 'apartment', roomNo)))) return false;
    busy = true;
    let view;
    try {
      view = normalizeHomeView(await account.home(owner, insideProof(owner, Date.now(), place), via), place);
    } catch (err) {
      // inc_houses.js 452-457: at the door a blocked visitor hears who is blocking them (the site's visit
      // refusal, "You are blocked by that player.", is admin_houses_visit's, for a visit from afar).
      notice(err?.code === 'groddle_home_blocked' ? T.blocking(name) : err?.message || T.failed, 3600);
      return false;
    } finally {
      busy = false;
    }
    if (!view) {
      notice(T.failed, 3000);
      return false;
    }
    const returnTo = { tsid: engine.streetTsid, x: Math.round(engine.player?.x || 0), y: Math.round(engine.player?.y || 0) };
    // Austin 2026-12-01: an owner who hides their name on the door comes from the site with none: never named by it, nor inside.
    const hideName = view.owner.hidden === true;
    owner = view.owner.id; // a hidden door is asked for by its stand-in; the knock is at its owner's
    const spot = { owner, name: hideName ? HIDDEN_OWNER.name : view.owner.name || name, hideName, via: String(via || ''), through: String(through || ''), returnTo, roomNo: cleanRoomNo(roomNo), lot: Number(lot) || 0 };
    // In with the apartment's key ("Go inside": apartment keys, 2026-11-30) or let in at this door already
    // (the apartment's own proof); a house key is the house's, so it is no way in here.
    if (view.insideApartment && await stillLetIn(view, spot, 'apartment')) return enterApartmentVisit(view, spot);
    // No key: knock (the site's pass first, so the server knows whose door this is).
    if (knocking === owner) {
      notice(T.asked(sayName(spot)), 3000);
      return false;
    }
    aptKnock = spot;
    modelKnock = null;
    if (view.pass && client.state === 'online') client.send('home_pass', { token: view.pass });
    // The server reads the door from where you stand (this hall: homes.go knockPlace) and finds the owner
    // only inside the apartment (inApartment); a yes opens the apartment only.
    // R99: `lot` the door knocked at, as the owner may hold several here.
    if (client.send('home_knock', { owner, ...(Number(lot) > 0 ? { lot: Number(lot) } : {}) })) knocking = owner;
    return true;
  }

  async function enterApartmentVisit(view, { name, through, returnTo, hideName = false, via = '', roomNo = 0, lot = 0 }) {
    aptKnock = null;
    knocking = 0;
    visit = { owner: view.owner.id, name: hideName ? name : view.owner.name || name, hideName: hideName === true, via, view, room: 'apartment', roomNo, lot, returnTo, through: String(through || ''), key: view.key || holdsKeyFrom(keys, view.owner.id), aptKey: view.aptKey === true, letIn: false, targets: {}, gardens: new Set(), beds: new Map(), watered: new Set(), butler: answerButler(view) };
    passes.start(visit.owner, view);
    sendPass();
    engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
    await show('apartment', { through });
    return true;
  }

  /** Let in after a knock at an apartment door (home_open, home_let_in): the home read again with the proof, then in. */
  async function openApartmentKnock(owner) {
    const k = aptKnock;
    if (!k || k.owner !== owner) return false;
    knocking = 0;
    let view = null;
    try {
      view = normalizeHomeView(await account.home(owner, insideProof(owner, Date.now(), placeName('apartment', k.roomNo)), k.via || ''), placeName('apartment', k.roomNo));
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
    }
    if (aptKnock !== k) return true;
    // Walked away from the door's hall meanwhile: the knock is over.
    if (engine.streetTsid !== k.returnTo.tsid) {
      aptKnock = null;
      return true;
    }
    if (!view?.insideApartment) {
      aptKnock = null;
      notice(placeLockedText('apartment'), 3200);
      return true;
    }
    await enterApartmentVisit(view, k);
    return true;
  }

  // —— A treehouse's door (js/treehouse.js, features/treehouse-feature.js; 2026-12-06) ——
  /** A knock at a treehouse door waiting for its owner: { owner, name, through, returnTo }, or null. */
  let treeKnock = null;

  /**
   * At someone's treehouse door on Doon Way Treehouses: in with a key to their house (the treehouse reuses the
   * house's keys) or let in at this door already, else a knock the owner answers from inside it (the
   * realtime server: homes.go, TREE_<id>). In, the owner's treehouse as the site shows it, its door back onto
   * this porch.
   */
  async function visitTreehouse(ownerId, { name = '', through = '', lot = 0, roomNo = 0 } = {}) {
    const place = placeName('treehouse', roomNo);
    const block = visitBlock();
    if (block) {
      notice(block, 2600);
      return false;
    }
    let owner = Number(ownerId) || 0;
    if (busy || !owner || owner === me()) return false;
    const held = engine.query?.('homeTripGate', engine, { visit: true });
    if (held && held.ok === false) {
      notice(held.msg || T.cantFromHere, 2600);
      return false;
    }
    // #1408 (R73): confirm before leaving a street where your Chickens are incubating eggs.
    if (engine.confirmIncubationLeave && !(await engine.confirmIncubationLeave(visitSceneTsid(owner, 'treehouse', roomNo)))) return false;
    busy = true;
    let view;
    try {
      view = normalizeHomeView(await account.home(owner, insideProof(owner, Date.now(), place), place), place);
    } catch (err) {
      notice(err?.code === 'groddle_home_blocked' ? T.blocking(name) : err?.message || T.failed, 3600);
      return false;
    } finally {
      busy = false;
    }
    if (!view) {
      notice(T.failed, 3000);
      return false;
    }
    const returnTo = { tsid: engine.streetTsid, x: Math.round(engine.player?.x || 0), y: Math.round(engine.player?.y || 0) };
    const hideName = view.owner.hidden === true;
    owner = view.owner.id; // as at an apartment's door
    const spot = { owner, name: hideName ? HIDDEN_OWNER.name : view.owner.name || name, hideName, via: place, through: String(through || ''), returnTo, roomNo: cleanRoomNo(roomNo), lot: Number(lot) || 0 };
    if (view.insideTreehouse && await stillLetIn(view, spot, 'treehouse')) return enterTreehouseVisit(view, spot);
    if (knocking === owner) {
      notice(T.asked(sayName(spot)), 3000);
      return false;
    }
    treeKnock = spot;
    modelKnock = null;
    if (view.pass && client.state === 'online') client.send('home_pass', { token: view.pass });
    // The server reads the door from where you stand (a treehouse block where the owner holds a lot) and
    // finds the owner only inside their treehouse; a yes opens the treehouse only.
    // R99: `lot` the door knocked at, as the owner may hold several here.
    if (client.send('home_knock', { owner, ...(Number(lot) > 0 ? { lot: Number(lot) } : {}) })) knocking = owner;
    return true;
  }

  async function enterTreehouseVisit(view, { name, through, returnTo, hideName = false, roomNo = 0, lot = 0 }) {
    treeKnock = null;
    knocking = 0;
    visit = { owner: view.owner.id, name: hideName ? name : view.owner.name || name, hideName: hideName === true, via: placeName('treehouse', roomNo), view, room: 'treehouse', roomNo, lot, returnTo, through: String(through || ''), key: view.key || holdsKeyFrom(keys, view.owner.id, placeName('treehouse', roomNo)), aptKey: view.aptKey === true, letIn: false, targets: {}, gardens: new Set(), beds: new Map(), watered: new Set(), butler: answerButler(view) };
    passes.start(visit.owner, view);
    sendPass();
    engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
    await show('treehouse', { through });
    return true;
  }

  /** Let in after a knock at a treehouse door (home_open, home_let_in): the home read again with the proof, then in. */
  async function openTreehouseKnock(owner) {
    const k = treeKnock;
    if (!k || k.owner !== owner) return false;
    knocking = 0;
    let view = null;
    try {
      view = normalizeHomeView(await account.home(owner, insideProof(owner, Date.now(), placeName('treehouse', k.roomNo)), placeName('treehouse', k.roomNo)), placeName('treehouse', k.roomNo));
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
    }
    if (treeKnock !== k) return true;
    if (engine.streetTsid !== k.returnTo.tsid) {
      treeKnock = null;
      return true;
    }
    if (!view?.insideTreehouse) {
      treeKnock = null;
      notice(T.treeLocked, 3200);
      return true;
    }
    await enterTreehouseVisit(view, k);
    return true;
  }

  // —— A model home's front door (own-a-model-home, ours; features/quarter-feature.js) ——
  /** A knock at a model home's door waiting for its owner: { owner, name, through, returnTo, roomNo, layout }, or null. */
  let modelKnock = null;
  /** Whether a door message is about that knock: its owner's, and (when it names a place) that very home's. */
  const forModelKnock = (msg, owner) => Boolean(modelKnock && owner === modelKnock.owner && (msg.at == null || msg.at === '' || msg.at === placeName('model', modelKnock.roomNo)));
  let lotKnock = null;
  const forLotKnock = (msg, owner) => Boolean(lotKnock && owner === lotKnock.owner && (msg.at == null || msg.at === '' || msg.at === placeName('lot', lotKnock.roomNo)));
  const forAptKnock = (msg, owner) => Boolean(aptKnock && owner === aptKnock.owner && (msg.at == null || msg.at === '' || msg.at === placeName('apartment', aptKnock.roomNo)));
  const forTreeKnock = (msg, owner) => Boolean(treeKnock && owner === treeKnock.owner && (msg.at == null || msg.at === '' || msg.at === placeName('treehouse', treeKnock.roomNo)));

  /** #2071: At someone's extra Quarter lot door (roomNo >= 1): in with its key / open / let-in, else knock. */
  async function visitLotHome(ownerId, { name = '', through = '', lot = 0, roomNo = 0 } = {}) {
    const block = visitBlock();
    if (block) {
      notice(block, 2600);
      return false;
    }
    let owner = Number(ownerId) || 0;
    const place = placeName('lot', roomNo);
    if (busy || !owner || owner === me() || !place) return false;
    const held = engine.query?.('homeTripGate', engine, { visit: true });
    if (held && held.ok === false) {
      notice(held.msg || T.cantFromHere, 2600);
      return false;
    }
    if (engine.confirmIncubationLeave && !(await engine.confirmIncubationLeave(visitSceneTsid(owner, 'lot', roomNo)))) return false;
    busy = true;
    let view;
    try {
      view = normalizeHomeView(await account.home(owner, insideProof(owner, Date.now(), place), place), place);
    } catch (err) {
      notice(err?.code === 'groddle_home_blocked' ? T.blocking(name) : err?.message || T.failed, 3600);
      return false;
    } finally {
      busy = false;
    }
    if (!view) {
      notice(T.failed, 3000);
      return false;
    }
    const returnTo = { tsid: engine.streetTsid, x: Math.round(engine.player?.x || 0), y: Math.round(engine.player?.y || 0) };
    const hideName = view.owner.hidden === true;
    owner = view.owner.id;
    const spot = { owner, name: hideName ? HIDDEN_OWNER.name : view.owner.name || name, hideName, via: place, through: String(through || ''), returnTo, roomNo: cleanRoomNo(roomNo), lot: Number(lot) || 0 };
    if (view.insideLot && await stillLetIn(view, spot, 'lot')) return enterLotVisit(view, spot);
    if (knocking === owner && lotKnock?.roomNo === spot.roomNo) {
      notice(T.asked(sayName(spot)), 3000);
      return false;
    }
    lotKnock = spot;
    modelKnock = null;
    aptKnock = null;
    treeKnock = null;
    if (view.pass && client.state === 'online') client.send('home_pass', { token: view.pass });
    if (client.send('home_knock', { owner, ...(Number(lot) > 0 ? { lot: Number(lot) } : {}) })) knocking = owner;
    return true;
  }

  async function enterLotVisit(view, { name, through, returnTo, hideName = false, roomNo, lot = 0 }) {
    lotKnock = null;
    knocking = 0;
    const place = placeName('lot', roomNo);
    visit = { owner: view.owner.id, name: hideName ? name : view.owner.name || name, hideName: hideName === true, via: place, view, room: 'lot', roomNo, lot, returnTo, through: String(through || ''), key: view.key || holdsKeyFrom(keys, view.owner.id, place), aptKey: view.aptKey === true, letIn: false, targets: {}, gardens: new Set(), beds: new Map(), watered: new Set(), butler: answerButler(view) };
    passes.start(visit.owner, view);
    sendPass();
    engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
    await show('lot', { through });
    return true;
  }

  async function openLotKnock(owner) {
    const k = lotKnock;
    if (!k || k.owner !== owner) return false;
    knocking = 0;
    const place = placeName('lot', k.roomNo);
    let view = null;
    try {
      view = normalizeHomeView(await account.home(owner, insideProof(owner, Date.now(), place), place), place);
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
    }
    if (lotKnock !== k) return true;
    if (engine.streetTsid !== k.returnTo.tsid) {
      lotKnock = null;
      return true;
    }
    if (!view?.insideLot) {
      lotKnock = null;
      notice(T.lotLocked, 3200);
      return true;
    }
    await enterLotVisit(view, k);
    return true;
  }

  /**
   * At someone's model home's door, home `roomNo` of theirs: in with the key to that home, let in at this door already or
   * its door open to all, else a knock its owner answers from inside it (homes.go, MODEL_<id>_<n>). In, that home as the
   * site shows it, its door back out to this street. A home with no number is nobody's: refused.
   */
  async function visitModelHome(ownerId, { name = '', through = '', lot = 0, roomNo = 0, layout = '' } = {}) {
    const block = visitBlock();
    if (block) {
      notice(block, 2600);
      return false;
    }
    let owner = Number(ownerId) || 0;
    const place = placeName('model', roomNo);
    if (busy || !owner || owner === me() || !place) return false;
    const held = engine.query?.('homeTripGate', engine, { visit: true });
    if (held && held.ok === false) {
      notice(held.msg || T.cantFromHere, 2600);
      return false;
    }
    // #1408 (R73): confirm before leaving a street where your Chickens are incubating eggs.
    if (engine.confirmIncubationLeave && !(await engine.confirmIncubationLeave(visitSceneTsid(owner, 'model', roomNo)))) return false;
    busy = true;
    let view;
    try {
      view = normalizeHomeView(await account.home(owner, insideProof(owner, Date.now(), place), place), place);
    } catch (err) {
      notice(err?.code === 'groddle_home_blocked' ? T.blocking(name) : err?.message || T.failed, 3600);
      return false;
    } finally {
      busy = false;
    }
    if (!view) {
      notice(T.failed, 3000);
      return false;
    }
    const returnTo = { tsid: engine.streetTsid, x: Math.round(engine.player?.x || 0), y: Math.round(engine.player?.y || 0) };
    const hideName = view.owner.hidden === true;
    owner = view.owner.id; // as at an apartment's door
    const spot = { owner, name: hideName ? HIDDEN_OWNER.name : view.owner.name || name, hideName, via: place, through: String(through || ''), returnTo, roomNo: cleanRoomNo(roomNo), layout: String(layout || ''), lot: Number(lot) || 0 };
    if (view.insideModel && await stillLetIn(view, spot, 'model')) return enterModelVisit(view, spot);
    if (knocking === owner && modelKnock?.roomNo === spot.roomNo) {
      notice(T.asked(sayName(spot)), 3000);
      return false;
    }
    modelKnock = spot;
    aptKnock = null;
    treeKnock = null;
    if (view.pass && client.state === 'online') client.send('home_pass', { token: view.pass });
    // The server reads the door from where you stand (a street of model homes where the owner holds this lot) and finds
    // the owner only inside that home; a yes opens that home only.
    if (client.send('home_knock', { owner, ...(Number(lot) > 0 ? { lot: Number(lot) } : {}) })) knocking = owner;
    return true;
  }

  async function enterModelVisit(view, { name, through, returnTo, hideName = false, roomNo, layout = '', lot = 0 }) {
    modelKnock = null;
    knocking = 0;
    const place = placeName('model', roomNo);
    visit = { owner: view.owner.id, name: hideName ? name : view.owner.name || name, hideName: hideName === true, via: place, view, room: 'model', roomNo, layout, lot, returnTo, through: String(through || ''), key: view.key || holdsKeyFrom(keys, view.owner.id, place), aptKey: view.aptKey === true, letIn: false, targets: {}, gardens: new Set(), beds: new Map(), watered: new Set(), butler: answerButler(view) };
    passes.start(visit.owner, view);
    sendPass();
    engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
    await show('model', { through });
    return true;
  }

  /**
   * The realtime server has the door of the home I went into shut to me, though the site showed it: a let-in that ended
   * as I came in. The proof goes, I am back outside, and the door I clicked is knocked at (once: with no proof left the
   * site decides as for anybody).
   */
  async function shutOut() {
    const { owner, name, through, lot, roomNo, layout, room } = visit;
    const place = placeName(room, roomNo);
    const wasLetIn = Boolean(insideProof(owner, Date.now(), place));
    forgetInside(owner, place);
    if (!wasLetIn) notice(placeLockedText(place), 3200);
    await goBack();
    const again = { apartment: visitApartment, treehouse: visitTreehouse, model: visitModelHome, lot: visitLotHome }[room];
    if (wasLetIn && again) await again(owner, { name, through, lot, roomNo, layout });
  }

  /** Let in after a knock at a model home's door (home_open, home_let_in): that home read again with the proof, then in. */
  async function openModelKnock(owner) {
    const k = modelKnock;
    if (!k || k.owner !== owner) return false;
    knocking = 0;
    const place = placeName('model', k.roomNo);
    let view = null;
    try {
      view = normalizeHomeView(await account.home(owner, insideProof(owner, Date.now(), place), place), place);
    } catch (err) {
      console.warn('[neighbours]', err?.message || err);
    }
    if (modelKnock !== k) return true;
    if (engine.streetTsid !== k.returnTo.tsid) {
      modelKnock = null;
      return true;
    }
    if (!view?.insideModel) {
      modelKnock = null;
      notice(T.modelLocked, 3200);
      return true;
    }
    await enterModelVisit(view, k);
    return true;
  }

  /**
   * R5 (G1313): through a Door between the house's floors, standing at the Door it leads to (the
   * owner's goToHouseFloor). The realtime server lets in whoever it let into the house (homes.go gate).
   */
  function goFloor(dest) {
    if (!visit || visit.room !== 'interior' || !dest || !Number.isInteger(dest.floor) || dest.floor === visit.floor) return;
    engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
    show('interior', { floor: dest.floor, doorX: dest.x, via: 'door' });
  }

  /** MPVISIT: the floors a visitor may ride to; G795: the floor under construction too (its Workbench takes help). */
  function towerStops(tw) {
    return elevatorStops(tw);
  }

  function enterTower() {
    if (!visit || visit.room !== 'street') return;
    const tw = visitorHomeState(visit.view).tower;
    if (!tw.built) return;
    // #1063: from the Tower's top, its top finished floor under the hatch; from the street, the ground floor.
    if (standsOnTowerRoof(engine)) show('tower', { floor: towerRoofEntryFloor(tw), via: 'roof' });
    else show('tower', { floor: 0 });
  }

  function rideTo(floor) {
    if (!visit || visit.room !== 'tower') return;
    const stops = towerStops(visitorHomeState(visit.view).tower);
    if (!stops.some((row) => row.index === floor) || floor === visit.floor) return;
    show('tower', { floor, via: 'elevator' });
  }

  /** G795: the Workbench's construct: the floor's shared project (features/home-street-mp-feature.js). */
  function helpBuild(target) {
    if (!visit || visit.room !== 'tower' || !visit.construction) return;
    const opened = engine.query?.('towerFloorVisit', { owner: visit.owner, name: visit.name, target }, engine);
    if (!opened) notice(T.benchNotReady, 3200);
  }

  /** G795: tower_build_expansion, the floor under construction is walkable only from 130 to 290 (the owner's keepOnPlanks). */
  function keepOnPlanks() {
    if (!visit?.construction || visit.room !== 'tower' || readVisitScene(engine.streetTsid)?.owner !== visit.owner) return;
    const p = engine.player;
    if (!p || !Number.isFinite(p.x)) return;
    const x = clampToExpansion(p.x);
    if (x === p.x) return;
    if ((x > p.x && p.vx < 0) || (x < p.x && p.vx > 0)) p.vx = 0;
    p.x = x;
  }

  /**
   * #1303: walking onto a fall-through rug (Shortcut to Urth / Manhole, js/home-floor-holes.js) on an
   * upper floor of a visited house cuts the walk line under you and drops you onto the floor below at
   * the same room x, matching the owner's stepHoleFall in homes-feature.js.
   */
  function startVisitHoleFall({ floor, hole, x, at, depth = 0, chained = false }) {
    const p = engine.player;
    const room = visit?.scene?.background?.room;
    const lines = visit?.scene?.background?.platformsScreen;
    if (!p || !lines || !visit) return;
    const x0 = Number(visit.roomX) || 0;
    const cut = fallCut({ x1: x0 + hole.x1, x2: x0 + hole.x2 }, p.x);
    holeFall = {
      from: floor,
      to: floor - 1,
      // The room's inner walls as keepInsideWalls keeps them (every floor is as wide as the others).
      walls: { left: (room?.innerLeft ?? 0) + 12, right: (room?.innerRight ?? visit.scene.width) - 12 },
      x: null,
      at,
      depth,
      chained,
      lines: lines.slice(),
      entering: false,
    };
    lines.splice(0, lines.length, ...cutFloorLines(lines, cut.x1, cut.x2));
    p.onGround = false;
    holeLast = `falling:${floor}@${Math.round(x)}`;
    publish();
  }

  function stepVisitHoleFall(now) {
    const p = engine.player;
    if (!visit || visit.room !== 'interior' || !visit.scene || !p || readVisitScene(engine.streetTsid)?.owner !== visit.owner) {
      holeScene = null;
      holePrevX = null;
      holeFall = null;
      holeGraceId = null;
      return;
    }
    if (holeScene !== visit.scene) {
      holeScene = visit.scene;
      holePrevX = null;
      holeFall = null;
      holeGraceId = null;
    }
    const groundY = Number.isFinite(visit.groundY) ? visit.groundY : 620;
    if (holeFall) {
      if (holeFall.entering) return;
      if (holeFall.at == null) holeFall.at = now;
      if (!fallDone({ feetY: p.y, floorY: groundY, elapsedMs: now - holeFall.at, maxMs: holeFall.chained ? FALL_CHAIN_MAX_MS : FALL_MAX_MS })) return;
      holeFall.entering = true;
      const fall = holeFall;
      fall.x = landingX(p.x - (Number(visit.roomX) || 0), fall.walls);
      const vy = Math.max(0, Number(p.vy) || 0);
      const depth = (fall.depth || 0) + 1;
      holeLast = `fell:${fall.from}->${fall.to}@${fall.x}`;
      publish();
      const restore = () => {
        if (holeFall !== fall) return;
        holeLast = `failed:${fall.from}`;
        const lines = visit?.scene?.background?.platformsScreen;
        if (lines && fall.lines) lines.splice(0, lines.length, ...fall.lines);
        holeFall = null;
        publish();
      };
      show('interior', { floor: fall.to, doorX: fall.x, via: 'hole', fall: { vy, depth } }).then(() => {
        if (visit?.scene === holeScene && holeFall === fall) restore();
      }, restore);
      return;
    }
    const floor = Number(visit.floor) || 0;
    const x0 = Number(visit.roomX) || 0;
    const x = p.x - x0;
    const prevX = holePrevX;
    holePrevX = x;
    if (!(floor > 0) || showing > 0) return;
    const holes = visit.holes || [];
    const under = holeUnder(holes, x);
    if (prevX == null) {
      holeGraceId = under ? under.id : null;
    } else if (holeGraceId != null && (!under || under.id !== holeGraceId)) {
      holeGraceId = null;
    }
    const hole = fallCheck({
      floor,
      editing: false,
      busy: Boolean(engine.acting?.()),
      // #772: on the floor itself, not on a table or a bed standing over the hole.
      onGround: p.onGround === true && Math.abs(p.y - groundY) <= 2,
      prevX,
      x,
      vx: p.vx,
      holes,
      ignoreId: holeGraceId,
    });
    if (!hole) return;
    startVisitHoleFall({ floor, hole, x, at: now, depth: 0, chained: false });
  }

  /** I745: a fall off the roof on its way down to the yard (one trip at a time). */
  let roofFalling = false;

  /** I745: off the left end of a visited taller house's roof, into its back yard, as at your own (homes-feature stepRoofFall). */
  function stepVisitRoofFall() {
    const p = engine.player;
    if (roofFalling || showing > 0 || !visit || visit.room !== 'interior' || !(visit.floor > 0) || !p || readVisitScene(engine.streetTsid)?.owner !== visit.owner) return;
    const room = visit.scene?.background?.room;
    if (!offUpperRoof(room, p.x, p.y)) return;
    roofFalling = true;
    show('interior', { floor: 0, via: 'roof', roofAt: (built) => roofFallSpot(built.background.houseX), roofFall: ROOF_FALL.vy }).catch(() => {}).then(() => {
      roofFalling = false;
      // The way down did not come: back on the roof.
      if (visit?.floor > 0 && engine.player && offUpperRoof(visit.scene?.background?.room, engine.player.x, engine.player.y)) Object.assign(engine.player, { x: ROOF_FALL.edge + 30, y: room.roofY, vx: 0, vy: 0, onGround: true });
    });
  }

  function leaveTower() {
    if (!visit || visit.room !== 'tower') return;
    show('street', { arrive: 'tower' });
  }

  /**
   * #1008 / #1009: through the roof hatch of the visited house or Tower, onto its roof on the owner's street,
   * placed there before the street is drawn (showScene roofAt): the house's roof lines are the street's
   * (built.platforms); the Tower's top line is drawn with the Tower, so it is worked out from its foot.
   */
  function roofOut(kind) {
    if (!visit || visit.room !== (kind === 'tower' ? 'tower' : 'interior')) return;
    engine.playSound?.('DOOR_OPEN', { volume: 0.35 });
    const roofAt = kind === 'tower'
      ? (built) => towerRoofSpot(visitorHomeState(visit.view).tower, { x: built.towerX, groundY: built.groundY })
      : (built) => roofHatchExit(built.platforms, 0.5);
    show('street', { arrive: kind === 'tower' ? 'tower' : 'door', roofAt });
  }

  function knock() {
    if (!visit) return;
    // Place doors (ours): an open house's inside came with the visit; in, as with a key.
    if (visit.key || visit.letIn || (visit.view?.inside === true && visit.view?.access?.house === 'open')) return goInside();
    if (knocking === visit.owner) {
      notice(T.asked(sayName(visit)), 3000);
      return;
    }
    if (client.send('home_knock', { owner: visit.owner })) knocking = visit.owner;
  }

  // —— The keyring (port/ACLDialog.as) ——
  const style = el('style', { id: 'keys-css' });
  style.textContent = STYLE;
  document.head.append(style);
  const shade = el('div', { id: 'keys-shade', class: 'keys-shade', hidden: true, 'data-keys-shade': '' });
  const panel = el('div', { class: 'keys-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'keys-title', 'data-keys-panel': '' });
  shade.append(panel);
  document.body.append(shade);
  shade.addEventListener('pointerdown', (e) => { if (e.target === shade) closeKeys(); });
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeKeys();
  });
  const menu = document.getElementById?.('more-list');
  if (menu) {
    const btn = el('button', { id: 'keys-btn', type: 'button', class: 'chrome-btn', title: T.keyringTitle }, 'House Keys');
    btn.addEventListener('click', () => openKeys());
    const before = document.getElementById?.('signout-btn');
    if (before && before.parentElement === menu) menu.insertBefore(btn, before);
    else menu.append(btn);
  }

  function openKeys(which = null) {
    // The Key Ring takes this window's place while it is on (features/key-ring-feature.js, a Lab opt-in).
    if (engine.query?.('keyRingOpen', which || 'house', engine) === true) return;
    if (which) tab = which;
    choosing = false;
    note = '';
    shade.hidden = false;
    engine.setData?.('keysPanel', 'open');
    render();
    loadKeys();
  }

  function closeKeys() {
    shade.hidden = true;
    engine.setData?.('keysPanel', 'closed');
  }

  function say(text, tone = 'good') {
    note = text;
    noteTone = tone;
    render();
  }

  function row(entry, line, buttons) {
    const li = el('li', { 'data-key': String(entry.id) });
    const what = el('span', { class: 'key-what' });
    what.append(document.createTextNode(entry.name), el('small', {}, line));
    li.append(what);
    for (const b of buttons) {
      const button = el('button', { type: 'button', class: 'key-act', [`data-key-${b.kind}`]: String(entry.id), title: b.title || '' }, b.label);
      // #904 (R60): an off key action with a reason says it on a tap (Visit where you already are).
      if (!busy && b.disabled === true && b.title) markOff(button, b.title);
      else button.disabled = busy || b.disabled === true;
      button.addEventListener('click', b.run);
      li.append(button);
    }
    return li;
  }

  function render() {
    publish();
    if (shade.hidden) return;
    panel.replaceChildren();
    const x = el('button', { type: 'button', class: 'keys-close', 'aria-label': 'Close' }, '×');
    x.addEventListener('click', closeKeys);
    panel.append(x, el('h2', { id: 'keys-title' }, T.keyringTitle), el('p', { class: 'keys-sub' }, tab === 'house' ? T.giveSubtitle : T.receivedSubtitle));
    const tabs = el('div', { class: 'keys-tabs', role: 'group' });
    for (const [id, label] of [['received', T.keysFromFriends], ['house', T.yourHouse]]) {
      const b = el('button', { type: 'button', 'data-keys-tab': id, 'aria-pressed': String(tab === id) }, label);
      b.addEventListener('click', () => { tab = id; choosing = false; note = ''; render(); });
      tabs.append(b);
    }
    panel.append(tabs);
    if (!keys) panel.append(el('p', {}, 'Loading…'));
    else if (tab === 'received') {
      if (!keys.received.length) panel.append(el('p', { class: 'keys-none' }, T.receivedEmpty));
      else {
        const ul = el('ul', { 'data-keys-received': '' });
        for (const k of keys.received) {
          // An apartment's or treehouse's key opens its own door (no Visit from here: the keyring visits a home street).
          // #1797: which home, by its address.
          if (homeKind(k.place) !== 'house') {
            ul.append(row(k, `${receivedWords(k)} ${receivedLine(k.at)}`, []));
            continue;
          }
          const here = visit?.owner === k.id;
          ul.append(row(k, receivedLine(k.at), [{ kind: 'visit', label: T.visit, disabled: here, title: here ? T.alreadyHere : '', run: () => { closeKeys(); visitHome(k.id, { name: k.name }); } }]));
        }
        panel.append(ul);
      }
    } else {
      // Which home's key (I772, Austin 2026-12-24), each by its address (#1797), shown only to one with more than
      // one home (ours: Glitch's keyring gave the one location's keys).
      const homes = keyHomes(keys, engine.query?.('homeNames', engine)); // I893: by your own names
      const shown = homeShown(keys, keyPlaceTab);
      if (homes.length > 1) {
        const pick = el('div', { class: 'keys-place', role: 'group', 'aria-label': T.keyPlaceLabel, 'data-keys-place': shown });
        for (const { place: id, label } of homes) {
          const b = el('button', { type: 'button', 'data-keys-place-pick': id, 'aria-pressed': String(shown === id) }, label);
          b.addEventListener('click', () => { keyPlaceTab = id; choosing = false; note = ''; render(); });
          pick.append(b);
        }
        panel.append(pick);
      }
      renderPlaceKeys(homes.length ? shown : '');
    }
    panel.append(el('p', { class: 'keys-note', role: 'status', 'aria-live': 'polite', 'data-tone': noteTone }, note));
  }

  /** The "Your house" tab for one place: Give out a key, the keys given, or the friends to choose from. */
  function renderPlaceKeys(place) {
    if (!place) {
      panel.append(el('p', { class: 'keys-none' }, T.noHouse));
    } else if (choosing) {
      panel.append(el('p', {}, T.chooseFriend));
      const friends = keyCandidates(globalThis.groddleBuddies?.list?.buddies || [], keys, place);
      if (!friends.length) panel.append(el('p', { class: 'keys-none' }, T.noFriends));
      else {
        const ul = el('ul', { 'data-keys-friends': '' });
        for (const f of friends) ul.append(row(f, '', [{ kind: 'give', label: T.sendKey, run: () => give(f, place) }]));
        panel.append(ul);
      }
      panel.append(el('p', { class: 'keys-roommate' }, roommateText(place)));
      const back = el('button', { type: 'button', class: 'key-act', 'data-keys-back': '' }, T.backToKeyring);
      back.addEventListener('click', () => { choosing = false; render(); });
      panel.append(back);
    } else {
      panel.append(el('p', {}, T.wantToLet));
      const give = el('button', { type: 'button', class: 'key-act', 'data-keys-giveout': '' }, T.giveOut);
      give.disabled = busy;
      give.addEventListener('click', () => { choosing = true; note = ''; render(); });
      panel.append(give, el('h3', {}, T.givenHeader));
      const given = keysGivenTo(keys, place);
      if (!given.length) panel.append(el('p', { class: 'keys-none' }, T.givenEmpty));
      else {
        const ul = el('ul', { 'data-keys-given': '' });
        for (const k of given) ul.append(row(k, givenLine(k.at), [{ kind: 'revoke', label: T.revoke, run: () => confirmRevoke(k) }]));
        panel.append(ul);
      }
    }
  }

  async function act(run, ok) {
    if (busy) return false;
    busy = true;
    render();
    try {
      const answer = await run();
      keys = normalizeKeys(answer);
      if (typeof answer?.told === 'string' && answer.told) client.send('home_key_tell', { token: answer.told });
      ok?.(answer);
      return true;
    } catch (err) {
      say(err?.message || T.failed, 'bad');
      engine.toast?.(err?.message || T.failed, 3600);
      return false;
    } finally {
      busy = false;
      render();
    }
  }

  function give(friend, place = 'house') {
    const where = yourHome(keys, place);
    return act(() => account.giveKey(friend.id, place), () => {
      choosing = false;
      say(`${T.success} ${friend.name} has a key to ${where}.`);
      engine.pushActivity?.(`You gave ${friend.name} a key to ${where}.`);
    });
  }

  function confirmRevoke(k) {
    const where = yourHome(keys, k.place);
    const yes = () => act(() => account.revokeKey(k.id, k.place), () => {
      say(`You took back ${k.name}'s key.`);
      engine.pushActivity?.(`You took back ${k.name}'s key to ${where}.`);
    });
    if (!engine.prompt) return yes();
    engine.prompt({ modal: true, text: T.revokeConfirm(k.name, k.place, where), choices: [{ label: T.yes, value: true }, { label: T.no, value: false }], onChoice: (v) => { if (v === true) yes(); } });
    return true;
  }

  // —— Messages ——
  client.on('hello', () => {
    // A new socket: the server forgot the pass (it goes with a socket that dropped).
    sendPass();
  });
  // G944 (M4): the owner changed their home (yard-verbs-mp-feature reads the yard on "home" and "yard").
  client.on('msg:home_refresh', (msg) => {
    if (msg.what === 'home' && visit && Number(msg.owner) === visit.owner) refreshHome();
  });
  client.on('msg:home_pass_ok', (msg) => {
    if (msg.inside) rememberInside(msg.owner, msg.inside);
    // The apartment's own let-in proof (homes.go: a let-in at its door), and the treehouse's.
    if (msg.insideApt) rememberInside(msg.owner, msg.insideApt);
    if (msg.insideTree) rememberInside(msg.owner, msg.insideTree);
    // R99: and one for each other apartment or treehouse let into (its own name is in the proof).
    const more = Object.values(msg.insideRooms && typeof msg.insideRooms === 'object' ? msg.insideRooms : {});
    for (const proof of more) rememberInside(msg.owner, proof);
    for (const a of passAsks) if (a.owner === Number(msg.owner)) a.done();
    if (!visit || Number(msg.owner) !== visit.owner) return;
    passes.accepted();
    // #934: the read refreshHome held back goes again with the fresh proof.
    if (insideOwed === visit.owner && (msg.inside || msg.insideApt || msg.insideTree || more.length)) {
      const again = owedRebuild;
      insideOwed = 0;
      owedRebuild = false;
      refreshHome({ rebuild: again });
    }
    const held = passKeys(msg, visit); // I772: the keys to where this visit is
    visit.key = visit.key || held.key;
    visit.aptKey = visit.aptKey || held.aptKey;
    if (needRejoin && client.wanted && engine.player) {
      needRejoin = false;
      client.join({ street: client.wanted, x: engine.player.x, y: engine.player.y, dir: engine.player.facing === 'left' ? -1 : 1, anim: engine.player.glitchState || 'stand', look: { v: 1, vector: engine.playerAppearance?.vector || {} } });
    }
  });
  client.on('error', ({ code, message }) => {
    if (!visit) return;
    if (code === 'home_private' || code === 'homes') {
      // R31 (#522): an expired pass sent again was refused ("homes") and ignored, so the server kept
      // the visitor on their last street while the game showed this one.
      rejoin(code);
    } else if (code === 'home_blocked') {
      notice(message, 3600);
      goBack();
    } else if (code === 'home_locked' && visit.room === 'interior') {
      goOutside();
    } else if (code === 'home_locked' && homeKindRow(visit.room)?.rooms) {
      shutOut();
    }
  });
  client.on('msg:home_knock_sent', (msg) => {
    engine.playSound?.('POL_GATE_KNOCKED', { volume: 0.6 });
    notice(String(msg.text || T.knockSent), 3600);
  });
  client.on('msg:home_refused', (msg) => {
    // Austin 2026-12-01: at the door of an owner who hides their name, the refusal never names them (#2321: include lotKnock).
    const hidden = [visit, aptKnock, treeKnock, modelKnock, lotKnock].some((v) => v?.hideName && Number(msg.owner) === v.owner);
    if (visit && Number(msg.owner) === visit.owner) knocking = 0;
    if (modelKnock && Number(msg.owner) === modelKnock.owner) {
      knocking = 0;
      modelKnock = null;
    }
    if (lotKnock && Number(msg.owner) === lotKnock.owner) {
      knocking = 0;
      lotKnock = null;
    }
    if (aptKnock && Number(msg.owner) === aptKnock.owner) {
      knocking = 0;
      aptKnock = null;
    }
    if (treeKnock && Number(msg.owner) === treeKnock.owner) {
      knocking = 0;
      treeKnock = null;
    }
    notice(hidden ? hiddenRefusalText(msg.why, msg.text) : String(msg.text || T.failed), 3600);
  });
  // G668 / G1018: summoned into the house: the site's proof for that arrival (before summon_go).
  client.on('msg:home_inside', (msg) => {
    rememberInside(msg.owner, msg.inside);
  });
  client.on('msg:home_open', (msg) => {
    if (msg.inside) rememberInside(msg.owner, msg.inside);
    // A model home's or extra Quarter lot's door knock: that home's own.
    if (forModelKnock(msg, Number(msg.owner))) {
      openModelKnock(modelKnock.owner);
      return;
    }
    if (forLotKnock(msg, Number(msg.owner))) {
      openLotKnock(lotKnock.owner);
      return;
    }
    // An apartment door's knock: the door is open, so in (js/apartment.js).
    if (forAptKnock(msg, Number(msg.owner))) {
      openApartmentKnock(aptKnock.owner);
      return;
    }
    // A treehouse door's knock likewise.
    if (forTreeKnock(msg, Number(msg.owner))) {
      openTreehouseKnock(treeKnock.owner);
      return;
    }
    if (!visit || Number(msg.owner) !== visit.owner) return;
    if (msg.why === 'let_in') visit.letIn = true;
    goInside();
  });
  client.on('msg:home_let_in', (msg) => {
    const owner = Number(msg.owner?.id) || 0;
    if (msg.inside) rememberInside(owner, msg.inside);
    if (forModelKnock(msg, owner)) {
      const text = modelKnock.hideName ? T.letYouInModel('') : String(msg.text || T.letYouInModel(modelKnock.name));
      last = text;
      engine.pushActivity?.(text);
      if (engine.prompt) engine.prompt({ text, choices: [{ label: T.veryWell, value: 'ok' }], timeout: 20, onChoice: () => openModelKnock(owner) });
      else openModelKnock(owner);
      publish();
      return;
    }
    if (forLotKnock(msg, owner)) {
      const text = lotKnock.hideName ? T.letYouIn('') : String(msg.text || T.letYouIn(lotKnock.name));
      last = text;
      engine.pushActivity?.(text);
      if (engine.prompt) engine.prompt({ text, choices: [{ label: T.veryWell, value: 'ok' }], timeout: 20, onChoice: () => openLotKnock(owner) });
      else openLotKnock(owner);
      publish();
      return;
    }
    if (forAptKnock(msg, owner)) {
      // house_set_auth 77-96: "<owner> has let you into their house." with Very well, then the door.
      const text = aptKnock.hideName ? T.letYouIn('') : String(msg.text || T.letYouIn(aptKnock.name));
      last = text;
      engine.pushActivity?.(text);
      if (engine.prompt) engine.prompt({ text, choices: [{ label: T.veryWell, value: 'ok' }], timeout: 20, onChoice: () => openApartmentKnock(owner) });
      else openApartmentKnock(owner);
      publish();
      return;
    }
    if (forTreeKnock(msg, owner)) {
      const text = treeKnock.hideName ? T.letYouInTree('') : String(msg.text || T.letYouInTree(treeKnock.name));
      last = text;
      engine.pushActivity?.(text);
      if (engine.prompt) engine.prompt({ text, choices: [{ label: T.veryWell, value: 'ok' }], timeout: 20, onChoice: () => openTreehouseKnock(owner) });
      else openTreehouseKnock(owner);
      publish();
      return;
    }
    if (!visit || owner !== visit.owner) return;
    visit.letIn = true;
    knocking = 0;
    last = visit.hideName ? T.letYouIn('') : String(msg.text || T.letYouIn(visit.name));
    engine.pushActivity?.(last);
    // house_set_auth 77-96: the prompt, "Very well"; walking in is the door's.
    if (engine.prompt) engine.prompt({ text: last, choices: [{ label: T.veryWell, value: 'ok' }], timeout: 20, onChoice: () => goInside() });
    else goInside();
    publish();
  });
  client.on('msg:home_answered', (msg) => {
    if (forModelKnock(msg, Number(msg.owner)) && !msg.allow) {
      knocking = 0;
      notice(T.noAnswer(sayName(modelKnock)), 3200);
      modelKnock = null;
      return;
    }
    if (forLotKnock(msg, Number(msg.owner)) && !msg.allow) {
      knocking = 0;
      notice(T.noAnswer(sayName(lotKnock)), 3200);
      lotKnock = null;
      return;
    }
    if (forAptKnock(msg, Number(msg.owner)) && !msg.allow) {
      knocking = 0;
      notice(T.noAnswer(sayName(aptKnock)), 3200);
      aptKnock = null;
      return;
    }
    if (forTreeKnock(msg, Number(msg.owner)) && !msg.allow) {
      knocking = 0;
      notice(T.noAnswer(sayName(treeKnock)), 3200);
      treeKnock = null;
      return;
    }
    if (!visit || Number(msg.owner) !== visit.owner || msg.allow) return;
    knocking = 0;
    notice(T.noAnswer(sayName(visit)), 3200);
  });
  client.on('msg:home_out', (msg) => {
    // Part 1 isolation fix: forget only the specific place's let-in proof unless the owner went offline.
    forgetInside(msg.owner, msg.why === 'owner_left' ? '' : String(msg.at || ''));
    if (!visit || Number(msg.owner) !== visit.owner) return;
    const at = readPlaceName(msg.at);
    // R99: out of another of their apartments, treehouses, model homes, or extra Quarter lots than the one I am in: nothing here changes.
    if (at && visit.room === at.kind && at.room !== (visit.roomNo || 0)) return;
    // A model home or extra Quarter lot is no part of any other home of theirs.
    if ((at?.kind === 'model') !== (visit.room === 'model')) return;
    if ((at?.kind === 'lot') !== (visit.room === 'lot')) return;
    const place = at?.kind || 'house';
    // Part 1 isolation fix: a house-only eviction/revoke must never kick a visitor out of an independent apartment or treehouse.
    if (place === 'house' && msg.why !== 'owner_left' && (visit.room === 'apartment' || visit.room === 'treehouse')) return;
    visit.letIn = false;
    // Out of the model home or extra Quarter lot (its key taken back, locked, sold): it leaves this copy, back out to its street.
    if (place === 'model' || place === 'lot') {
      const homes = { ...(visit.view.homes || {}) };
      delete homes[place];
      visit.view = { ...visit.view, homes, [place === 'model' ? 'insideModel' : 'insideLot']: false };
      visit.key = false;
      notice(outText(msg.why, sayName(visit), msg.at), 4200);
      goBack();
      return;
    }
    // Out of the treehouse (the owner left, or gave it up): the treehouse leaves this copy, back onto its porch.
    if (place === 'treehouse') {
      const homes = { ...(visit.view.homes || {}) };
      delete homes.treehouse;
      visit.view = { ...visit.view, homes, insideTreehouse: false };
      if (msg.why === 'revoked') visit.key = false;
      notice(outText(msg.why, sayName(visit), place), 4200);
      if (visit.room === 'treehouse') goBack();
      return;
    }
    // Out of the apartment (its key taken back, or the apartment given up): the apartment leaves this copy.
    if (place === 'apartment') {
      visit.aptKey = false;
      const homes = { ...(visit.view.homes || {}) };
      delete homes.apartment;
      visit.view = { ...visit.view, homes, insideApartment: false };
      notice(outText(msg.why, sayName(visit), place), 4200);
      if (visit.room === 'apartment') goBack();
      return;
    }
    // G1018: no longer let in (or the key taken back): the house and back yard leave this copy of the
    // home (the site would not send them now), and the door asks the site again.
    if (!visit.key || msg.why === 'revoked') {
      const homes = { ...(visit.view.homes || {}) };
      delete homes.decor;
      delete homes.floors;
      delete homes.backYard;
      delete homes.yardStyle;
      delete homes.apartment;
      delete homes.treehouse;
      visit.view = { ...visit.view, homes, inside: false, insideApartment: false, insideTreehouse: false, backYardLive: false };
    }
    if (msg.why === 'revoked') visit.key = false;
    notice(outText(msg.why, sayName(visit), place), 4200);
    if (visit.room === 'interior') goOutside();
    // Out of an apartment: back to its hall (js/apartment.js); out of a treehouse onto its porch (a house key taken back).
    else if (visit.room === 'apartment' || (visit.room === 'treehouse' && msg.why === 'revoked')) goBack();
  });
  client.on('msg:home_key', (msg) => {
    const from = { id: Number(msg.from?.id) || 0, name: String(msg.from?.name || 'Someone') };
    // I772: the home it opens; `at` alone (its kind) from a server before each home had keys.
    const place = String(msg.place || msg.at || 'house');
    const flag = visitKeyFlag(msg, visit);
    if (msg.on) {
      last = String(msg.text || T.keyGiven(from.name, place));
      engine.pushActivity?.(last);
      engine.prompt?.({ text: last, choices: [{ label: 'OK', value: 'ok' }] });
      if (flag && visit?.owner === from.id) visit[flag] = true;
    } else {
      // #1939: silent key revocation like original Glitch (inc_acl_keys.js:83-91); only eviction from inside (msg:home_out) notifies.
      if (flag && visit?.owner === from.id) visit[flag] = false;
    }
    loadKeys();
  });
  // Slice 2: the Butler's answer to me as a visitor; parcels and tending for me as the owner.
  client.on('msg:butler_left', (msg) => {
    if (vb) vb.busy = false;
    if (!visit || Number(msg.owner) !== visit.owner) {
      leaving = null;
      return;
    }
    const item = msg.item && typeof msg.item === 'object' ? { c: String(msg.item.c || ''), n: Math.max(0, Math.floor(Number(msg.item.n) || 0)) } : null;
    if (msg.status !== 'settled') {
      leaving = null;
      // G972 / #1373: a Butler that said it is full disables the verb and refuses a drag in red from then on this visit (bag_butler.js 1032-1036).
      if (vb && msg.why === 'full') {
        if (msg.text === BT.messageFail) vb.messagesFull = BT.messageFail;
        else if (msg.item) {
          vb.full = String(msg.text || BT.packageFail);
          noteRound('full');
        }
        else vb.messagesFull = String(msg.text || BT.messageFail);
      }
      butlerSay(String(msg.text || BT.packageFail));
      return;
    }
    if (item?.c) {
      // Once per parcel (LedgerSpend's way: the trade slice remembers the op).
      const receipt = engine.query?.('ledgerReceipt', String(msg.op || ''), engine);
      const box = Array.isArray(msg.item.box) ? msg.item.box : null;
      if (receipt !== false && box) {
        // G332: the wrapped box leaves with what is inside (the site took the box and the stacks from the ledger).
        if (engine.query?.('giftBoxOut', String(msg.item.ref || ''), box, engine) !== true && countItem(engine.inv, item.c) > 0) removeItem(engine.inv, item.c, 1);
      } else if (receipt !== false && countItem(engine.inv, item.c) > 0) {
        // The copies chosen are the ones that go (js/copy-picks.js).
        const ours = leaving?.c === item.c && leaving.owner === visit.owner;
        if (ours && leaving.pick && engine.toolState && markLeaving(engine, item.c, leaving.pick, item.n)) takeCopies(engine.toolState, item.c, leaving.pick, item.n);
        else if (ours && leaving.ds) takeDragged(engine, leaving.ds, item.n);
        removeItem(engine.inv, item.c, Math.min(item.n, countItem(engine.inv, item.c)));
      }
      leaving = null;
      engine.refreshPack?.();
      // Report 128: each neighbour counts once from when the quest starts.
      const held = giftsCounted();
      const gift = noteGift(giftedThisQuest(slice.gifted, held), visit.owner);
      slice.gifted = held === null ? [] : gift.gifted;
      if (held !== null && gift.counted && receipt !== false) count(NEIGHBOUR_COUNTERS.gifts, 1);
      // G172: bag_butler.js:3802-3805, +2 to The Good Neighbor for the first package left with this
      // Butler. The shared Feat (feats-mp.js MP_ACTS visiting_stones) counts each neighbour's
      // HOME_<id> once a run, so every run of the Feat can count it again.
      if (receipt !== false) engine.featsIncrement?.('visiting_stones', 2, { act: 'package', street: homeStreetFor(visit.owner) });
      noteRound('given');
      butlerSay(BT.packageConfirm(visit.name));
    } else {
      butlerSay(BT.messageSuccess(visit.name));
    }
    engine.save?.();
  });
  // Ticket 112: the owner's Butler gave me (a visitor) one of their gift; once per credit.
  client.on('msg:butler_gift', (msg) => {
    const op = String(msg.op || '');
    const c = String(msg.item?.c || '');
    const n = Math.max(0, Math.min(9999, Math.floor(Number(msg.item?.n) || 0)));
    if (!isButlerVisitOp(op) || !/^[a-z0-9_]{1,64}$/.test(c) || !n) return;
    if (engine.query?.('ledgerReceipt', op, engine) === false) return;
    addItem(engine.inv, c, n);
    receiveWire(engine.toolState, c, msg.item, n); // G974: the owner's own copy, its wear and words
    engine.refreshPack?.();
    engine.save?.();
    giftsGot += n;
    engine.setData?.('neighboursButlerGifts', String(giftsGot));
    const owner = Number(msg.owner) || 0;
    const here = () => Boolean(vb && !vb.box.destroyed && visit?.owner === owner && visit.room === 'street');
    engine.floatText?.(engine.player?.x ?? 0, (engine.player?.y ?? engine.groundY ?? 0) - 90, `+${itemLabel(c, n)}`, 0xf2c879);
    if (visit?.owner !== owner) {
      engine.pushActivity?.(`+${itemLabel(c, n)}`);
      return;
    }
    const text = BT.giftItem(itemLabel(c, 1), visit.name);
    // greetPlayer gave the gift with the greeting: the line comes after it, from the Butler when it stands here.
    const started = Date.now();
    let waited = false;
    const sayIt = () => {
      if (here() && !vb.greeted && Date.now() - started < 4000) {
        waited = true;
        setTimeout(sayIt, 400);
      } else if (here()) setTimeout(() => (here() ? butlerSay(text, 5000) : notice(text, 4200)), waited ? 5200 : 1200);
      else notice(text, 4200);
    };
    sayIt();
  });
  // Ticket 112: someone came onto my home street; the Butler's stock and visit list are current.
  client.on('msg:butler_visit', () => {
    loadStock();
  });
  client.on('msg:butler_parcel', (msg) => {
    notice(BT.parcelArrived(String(msg.from?.name || 'Someone'), msg.item === true, msg.message === true), 4200);
    loadParcels();
  });
  client.on('msg:home_tended', (msg) => {
    const owner = Number(msg.owner) || 0;
    if (owner === me()) loadTending();
    else if (visit?.owner === owner) applyToCopy(normalizeTendActs(msg.acts, msg.from));
  });
  client.on('msg:home_hosted', (msg) => {
    for (const counter of hostedCounters(msg)) engine.achievement?.(counter, 1);
  });

  // The owner's side: knocks and key-holders at my door.
  client.on('msg:home_knocked', (msg) => {
    const id = Number(msg.id) || 0;
    if (!id) return;
    // Someone you block: the server refuses their knock (homes.go blocked); if one comes, it goes unanswered.
    if (engine.query?.('realtimeHidden', id)) {
      client.send('home_answer', { id, allow: false });
      return;
    }
    engine.playSound?.('POL_GATE_KNOCKED', { volume: 0.7 });
    const text = String(msg.text || T.knocking(String(msg.name || 'Someone')));
    last = text;
    publish();
    const uid = engine.prompt?.({
      text,
      choices: [{ label: T.letIn, value: 'allow' }, { label: T.dontAnswer, value: 'dismiss' }],
      timeout: 20,
      timeoutValue: 'dismiss',
      iconButtons: true,
      onChoice: (v) => {
        knocks.delete(id);
        client.send('home_answer', { id, allow: v === 'allow' });
      },
      onTimeout: () => knocks.delete(id),
    });
    knocks.set(id, uid || '');
  });
  client.on('msg:home_knock_over', (msg) => {
    const id = Number(msg.id) || 0;
    const uid = knocks.get(id);
    knocks.delete(id);
    if (uid) engine.removePrompt?.(uid);
  });
  client.on('msg:home_entered', (msg) => {
    const text = String(msg.text || T.entered(String(msg.name || 'Someone')));
    last = text;
    publish();
    engine.prompt?.({ text, choices: [{ label: 'OK', value: 'ok' }], timeout: 20 });
  });

  loadKeys();
  loadVisitors();
  loadAccess();
  loadParcels();
  loadStock();
  loadTending();

  return {
    butlerRounds,
    client,
    get visit() { return visit; },
    /** G944: the visited home read again (rebuild: built again whatever changed). */
    refreshHome,
    /** QA: what the last owner's change did here ('gardens' | 'rebuilt') and how many rebuilds. */
    live: () => ({ last: liveLast, rebuilds: liveRebuilds }),
    /** G367: the owner's Butler says a line to the street you visit (butler_said): its name, or '' when not drawn here. */
    butlerSays(owner, text) {
      if (!vb?.target || vb.box.destroyed || visit?.owner !== Number(owner) || visit.room !== 'street' || !text) return '';
      butlerSay(String(text), 5000);
      return vb.name || 'Butler';
    },
    get keys() { return keys; },
    get visitors() { return visitors; },
    visitHome,
    visitApartment,
    /**
     * Apartment keys: may I tend or open owner's apartment (neighbours-mp.js mayOpenApartment): mine, or
     * the visit's apartment key; `letIn` also counts a knock answered at its door.
     */
    mayOpenApartment(owner, { letIn = false } = {}) {
      const o = Number(owner) || 0;
      const here = visit?.owner === o ? visit : null;
      return mayOpenApartment({ me: me(), owner: o, aptKey: here?.aptKey === true || holdsKeyFrom(keys, o, visitKeyPlaces(here || {}).aptKey), letIn: letIn && (here?.letIn === true || here?.view?.insideApartment === true) });
    },
    /** An apartment door's verbs for a visitor (neighbours-mp.js doorVerbs: Go inside with the apartment's key, else Knock on the door). */
    apartmentDoorVerbs(owner, name, roomNo = 0, keyed = false) {
      return doorVerbs({ key: keyed || holdsKeyFrom(keys, Number(owner) || 0, placeName('apartment', roomNo)), ownerName: name }).map((v) => ({ ...v, tooltip: v.id === 'enter' ? APARTMENT_ROOM_TEXT.visitTip(name) : v.tooltip }));
    },
    /** A treehouse door's verbs for a visitor: Go inside with its key, else Knock (features/treehouse-feature.js). */
    treehouseDoorVerbs(owner, name, roomNo = 0, keyed = false) {
      return doorVerbs({ key: keyed || holdsKeyFrom(keys, Number(owner) || 0, placeName('treehouse', roomNo)), ownerName: name }).map((v) => ({
        ...v,
        id: v.id === 'enter' ? 'treehouse_inside' : 'treehouse_knock',
        tooltip: v.id === 'enter' ? TREEHOUSE_TEXT.visitTip(name || 'Someone') : v.tooltip,
        primary: true,
        durationMs: 0,
        energy: 0,
      }));
    },
    visitTreehouse,
    visitModelHome,
    visitLotHome,
    /** The layout of the model home visited now (js/quarter.js modelLayoutOf), '' for none. */
    visitLayout: () => (visit?.room === 'model' ? visitLayout() : ''),
    /** A model home's door for a visitor: Go inside with the key to that home, else Knock (features/quarter-feature.js). */
    modelHomeDoorVerbs(owner, name, roomNo, keyed = false) {
      if (!isRoomOf('model', roomNo)) return null;
      return doorVerbs({ key: keyed || holdsKeyFrom(keys, Number(owner) || 0, placeName('model', roomNo)), ownerName: name }).map((v) => ({ ...v, tooltip: v.id === 'enter' ? MODEL_VISIT_TEXT.into(name) : v.tooltip }));
    },
    /** #2071: An extra Quarter lot's door for a visitor: Go inside with its key, else Knock. */
    lotHomeDoorVerbs(owner, name, roomNo, keyed = false) {
      if (!isRoomOf('lot', roomNo)) return null;
      return doorVerbs({ key: keyed || holdsKeyFrom(keys, Number(owner) || 0, placeName('lot', roomNo)), ownerName: name }).map((v) => ({ ...v, tooltip: v.id === 'enter' ? `Into ${name ? `${name}'s` : 'their'} house` : v.tooltip }));
    },
    /** On a visit to someone's treehouse: the visit's lot ({ street, lot }), for a fall off its back ledge. */
    treehouseVisited: () => (visit?.room === 'treehouse' && readVisitScene(engine.streetTsid) ? visit.view?.treehouse || { street: visit.returnTo?.tsid, lot: 0 } : null),
    goBack,
    /** #854: the hall the apartment visited now was entered from (its tsid), else null. */
    apartmentHall: () => (visit?.room === 'apartment' && readVisitScene(engine.streetTsid) ? visit.returnTo?.tsid || null : null),
    goInside,
    goOutside,
    knock,
    openKeys,
    closeKeys,
    keysDesk: () => ({
      keys,
      access,
      busy: busy || accessBusy,
      visiting: visit?.owner || 0,
      alreadyHere: T.alreadyHere,
      loadKeys,
      loadAccess,
      setAccess,
      candidates: (place) => keyCandidates(globalThis.groddleBuddies?.list?.buddies || [], keys, place),
      given: (place) => keysGivenTo(keys, place),
      give,
      takeBack: confirmRevoke,
      visit: (k) => visitHome(k.id, { name: k.name }),
    }),
    loadKeys,
    loadVisitors,
    /** Place doors: my places' settings ({ access, places }) or null; loadAccess reads them again; setAccess(place, value). */
    get access() { return access; },
    get accessBusy() { return accessBusy; },
    loadAccess,
    setAccess,
    /** QA: the Home panel's travel (engine.homeTravel: teleport, teleport-inside, inside, outside, return). */
    home: (action) => engine.homeTravel?.(action),
    async optIn() {
      try {
        // The stone says the source's line (STONE_TEXT optedIn / optedOut); the site's text is the same.
        visitors = await account.optInVisitors();
        return true;
      } catch (err) {
        notice(err?.message || T.failed, 3600);
        return false;
      } finally {
        publish();
      }
    },
    async optOut() {
      try {
        // The stone says the source's line (STONE_TEXT optedIn / optedOut); the site's text is the same.
        visitors = await account.optOutVisitors();
        return true;
      } catch (err) {
        notice(err?.message || T.failed, 3600);
        return false;
      } finally {
        publish();
      }
    },
    /** GATESIGN: the Imagination menu's Back to world on a visit (ImgMenuBackToWorld.as /leave), or null. */
    wayOut() {
      if (!visit || !readVisitScene(engine.streetTsid)) return null;
      return { ...wayOutOf(visit.returnTo), go: () => goBack() };
    },
    /** G668 (summonHomePlace): whether a summons may bring someone to the home you stand in, or null. */
    summonPlace() {
      const home = engine.homeContext?.() || {};
      return summonHomePlace({ street: this.street() || String(engine.streetTsid || ''), me: me(), inHome: home.inHome === true, visiting: Boolean(visit && readVisitScene(engine.streetTsid)) });
    },
    /**
     * G668 (summon-mp-feature): summoned to a home street, house or Tower floor, or (`door`) to the
     * front door of someone's house; true once the visit is under way.
     */
    summoned({ owner, room = 'street', floor = 0, at = null, door = false } = {}) {
      if (!(Number(owner) > 0) || busy) return false;
      // A refusal on the way (the site's houses_visit: blocked, the tutorial, no house) says why itself.
      visitHome(Number(owner), { room, floor, at, summoned: true, door: door === true });
      return true;
    },
    /** Follow a leader into a home street, house, Tower, apartment, treehouse, model home, or Quarter lot. */
    followed({ owner, room = 'street', floor = 0, at = null } = {}) {
      if (!(Number(owner) > 0) || busy) return false;
      return visitHome(Number(owner), { room, floor, at, follow: true });
    },
    /** The street others share with you (realtimeStreet). */
    street() {
      const home = engine.homeContext?.() || {};
      // #465: a visit left by the Home button or /home (renderHomeScene runs no onStreetEnter, so
      // left() never heard) is over once its scene is gone and none is on its way; it kept you off
      // your own home street, so the server refused your yard's machines.
      if (visit && !showing && !readVisitScene(engine.streetTsid)) {
        visit = null;
        knocking = 0;
        dropButler();
        publish();
      }
      if (visit && readVisitScene(engine.streetTsid)?.owner !== visit.owner) return '';
      const scene = homesFeature._state?.().scene;
      // An upper house floor (G153, home-floors.js) is a room of its own, a street of its own (G1249: its
      // machines are the server's word), shared with the house's visitors (R5, G1313) as a Tower floor (MPVISIT).
      const houseFloor = Number(scene?.houseFloor) > 0 ? Number(scene.houseFloor) : 0;
      const ownTowerFloor = Number.isInteger(scene?.tower) ? scene.tower : null;
      // Your apartment (js/apartment.js): APT_<id>, shared with those you let in.
      const apartment = scene?.apartment === true && engine.streetTsid === APARTMENT_TSID;
      // Your treehouse (js/treehouse.js): TREE_<id>, shared with those you let in.
      const treehouse = scene?.treehouse === true && engine.streetTsid === TREEHOUSE_TSID;
      // Your model home (js/model-home-scene.js) or extra Quarter lot (#2071): MODEL_<id>_<n> or LOT_<id>_<n>.
      const roomAt = (scene?.model === true || scene?.lot === true) ? homeRoomOfKey(engine.streetTsid) : null;
      const place = scene?.model === true && roomAt?.kind === 'model' && roomAt.room === scene.modelRoom
        ? placeName('model', roomAt.room)
        : scene?.lot === true && roomAt?.kind === 'lot' && roomAt.room === scene.lotRoom
          ? placeName('lot', roomAt.room)
          : '';
      // #1116: a room entered from your home (Le Voyage Violet, a Ticket to Paradise) keeps the stay at
      // home for the way back, but you are not in your home while there.
      const away = home.inHome === true && engine.transientInstance?.() === true;
      return sharedHomeStreet({ visit, me: me(), inHome: home.inHome === true, away, room: home.room, houseFloor, ownTowerFloor, apartment, treehouse, roomNo: apartment ? homeRoomNo('apartment') : treehouse ? homeRoomNo('treehouse') : 0, place });
    },
    /** The scene went away (an ordinary street, a reload): the visit is over. */
    left() {
      if (visit && !readVisitScene(engine.streetTsid)) {
        visit = null;
        knocking = 0;
        holeScene = null;
        holePrevX = null;
        holeFall = null;
        holeGraceId = null;
        publish();
      }
      if (!visit) dropButler();
    },
    /** The street's entities are going (feature host onStreetClear): its Butler with them. */
    streetClear() {
      dropButler();
    },
    verbsFor(target) {
      if (!visit) return [];
      if (target.classId === VISITOR_BUTLER_CLASS) return this.butlerVerbs();
      if (target.classId === CLASS_DOOR) return doorVerbs({ key: visit.key, letIn: visit.letIn, open: visit.view?.access?.house === 'open' && visit.view?.inside === true, ownerName: sayName(visit) });
      if (target.classId === 'npc_mailbox' && target.featureId === NEIGHBOURS_MP_FEATURE_ID) {
        return [{ id: 'view_inbox', label: 'Check Mail', tooltip: 'Check your mail', enabled: true, reason: '', primary: true }];
      }
      if (target.classId === CLASS_GATE) return [{ id: 'go_back', label: T.goBackVerb, tooltip: `Back to ${labelOf(visit.returnTo)}`, enabled: true, reason: '' }];
      if (target.classId === CLASS_FRONT) return [{ id: 'go_outside', label: T.outsideVerb, tooltip: `Back to ${homeStreetName(visit.name)}`, enabled: true, reason: '' }];
      // R5 (G1313): furniture_door.js's way between floors, the owner's own Door verb (homes-feature doorVerbs).
      if (target.classId === CLASS_STAIRS) {
        const dest = target.state?.dest;
        return dest ? [{ id: 'floor_go', label: dest.dir === 'up' ? 'Go up' : 'Go down', tooltip: target.subtitle || '', enabled: true, reason: '', primary: true }] : [];
      }
      if (target.classId === CLASS_TOWER) return [{ id: 'enter_tower', label: 'enter', tooltip: `Go inside ${target.label}`, enabled: true, reason: '' }];
      if (target.classId === CLASS_APT_EXIT) return [{ id: 'go_back', label: APARTMENT_ROOM_TEXT.leaveVerb, tooltip: target.subtitle || '', enabled: true, reason: '', primary: true }];
      if (target.classId === CLASS_TREE_EXIT || target.classId === CLASS_TREE_GATE) return [{ id: 'go_back', label: TREEHOUSE_TEXT.leaveVerb, tooltip: target.subtitle || '', enabled: true, reason: '', primary: true }];
      const storeVerbs = treehouseStoreVerbs(target);
      if (storeVerbs) return storeVerbs;
      if (target.classId === CLASS_MODEL_EXIT || target.classId === CLASS_MODEL_GATE) return [{ id: 'go_back', label: MODEL_SCENE_TEXT.leaveVerb, tooltip: target.subtitle || '', enabled: true, reason: '', primary: true }];
      if (target.classId === CLASS_LOT_EXIT) return [{ id: 'go_back', label: 'Leave house', tooltip: target.subtitle || '', enabled: true, reason: '', primary: true }];
      if (target.classId === CLASS_MODEL_STAIRS) return [{ id: 'model_stairs', label: target.state?.verb || MODEL_SCENE_TEXT.goUp, tooltip: target.subtitle || '', enabled: true, reason: '', primary: true }];
      if (target.classId === CLASS_TOWER_HATCH) return [{ id: 'tower_roof', label: ROOF_HATCH_TEXT.verb, tooltip: ROOF_HATCH_TEXT.tower, enabled: true, reason: '', primary: true }];
      if (target.classId === CLASS_HOUSE_HATCH) {
        if (onInteriorRoof(engine?.platforms, engine?.player?.y)) {
          return [{ id: 'house_roof_in', label: ROOF_HATCH_TEXT.backVerb, tooltip: ROOF_HATCH_TEXT.backHouse, enabled: true, reason: '', primary: true }];
        }
        return [{ id: 'house_roof', label: ROOF_HATCH_TEXT.verb, tooltip: ROOF_HATCH_TEXT.house, enabled: true, reason: '', primary: true }];
      }
      if (target.classId === CLASS_TOWER_EXIT) return [{ id: 'leave_tower', label: 'leave tower', tooltip: `Back to ${homeStreetName(visit.name)}`, enabled: true, reason: '' }];
      // G795: tower_expander construct, "Construct a new floor" (anyone; the owner alone starts one).
      if (target.classId === CLASS_BENCH) return [{ id: 'construct', label: 'construct', tooltip: 'Construct a new floor', enabled: true, reason: '', primary: true }];
      if (target.classId === CLASS_LIFT) return liftVerbs(towerStops(visitorHomeState(visit.view).tower), visit.floor);
      return [];
    },
    runVerb(target, verbId) {
      if (BUTLER_VERB_IDS.has(verbId)) return this.runButler(verbId);
      if (String(verbId).startsWith('ride:')) rideTo(Number(String(verbId).slice(5)));
      else if (verbId === 'enter_tower') enterTower();
      else if (verbId === 'leave_tower') leaveTower();
      else if (verbId === 'tower_roof') roofOut('tower');
      // #1081, I745: a house's hatch climbs onto its own roof, in this room; else onto its roof on the street.
      else if (verbId === 'house_roof_in') climbDownHouseHatch(engine, Number(target.sprite?.x), engine?.groundY ?? 620);
      else if (verbId === 'house_roof') {
        // A flat lot house's hatch keeps its street roof (as on live).
        const vh = visitorHomeState(visit?.view);
        const inside = houseHatchLeadsInside(vh.house);
        if (!(inside && climbOntoHouseRoof(engine, Number(target.sprite?.x)))) roofOut('house');
      }
      else if (verbId === 'construct' && target.classId === CLASS_BENCH) helpBuild(target);
      else if (verbId === 'view_inbox' && target.classId === 'npc_mailbox' && target.featureId === NEIGHBOURS_MP_FEATURE_ID) {
        engine.openMailbox?.({ atMailbox: true });
      }
      else if (verbId === 'enter') goInside();
      else if (verbId === 'knock') knock();
      else if (verbId === 'go_back') goBack();
      else if (verbId === 'go_outside') goOutside();
      else if (verbId === 'model_stairs' && target.classId === CLASS_MODEL_STAIRS) takeModelStairs(engine, visitLayout(), target.state?.stairs);
      else if (treehouseStoreStep(target, verbId)) {
        if (engine.player) Object.assign(engine.player, treehouseStoreStep(target, verbId), { vx: 0, vy: 0, onGround: true });
      } else if (verbId === 'floor_go' && target.classId === CLASS_STAIRS) goFloor(target.state?.dest);
      else return false;
      return true;
    },
    askTend,
    tendGrantFor,
    ownsGarden: (target) => Boolean(bedOf(target) || visit?.gardens?.has(target)),
    inApartment: () => visit?.room === 'apartment',
    ownerId: () => visit?.owner ?? null,
    letIn: () => visit?.letIn === true,
    aptKey: () => visit?.aptKey === true,
    me: () => me(),
    mayTend: () => visit?.key === true,
    /** G777: a garden bed on the visited home street (public), not the back yard's. */
    publicBed: (target) => {
      const e = bedOf(target);
      return Boolean(e && visit?.beds.get(e)?.yard === 'street');
    },
    /**
     * G777: the planter's minute on a ripe public crop (include/garden.js 1042-1046, GardenView.as
     * 481-486): on a visit, a home-street plot held for someone else; at home, a plot on my own
     * street a visitor planted. The feed line, or null.
     */
    heldLine(target, now = Date.now()) {
      if (target?.classId !== 'garden_plot') return null;
      const plot = getPlot(target.state?.garden, target.state?.plotKey);
      if (visit) return this.publicBed(target) && homePlotHeld(plot, me(), visit.owner, now) ? HOME_PLANTER_HOLD_LINE : null;
      const mine = Object.values(homesFeature._state?.()?.cult?.gardens || {});
      return mine.includes(target.state?.garden) && homePlotHeld(plot, me(), me(), now) ? HOME_PLANTER_HOLD_LINE : null;
    },
    ownerName: () => sayName(visit),
    /** R31 (#522): the server has the visitor off this home's street: the pass again (or a fresh one), then the street. */
    rejoinVisit(owner) {
      if (!visit || Number(owner) !== visit.owner) return false;
      rejoin('home_private');
      return true;
    },
    /** I1426: a visit can be asked for now. */
    canVisit: () => !busy && client.state === 'online',
    /**
     * #821: the visit a reload left (resumeVisit, from reloadLocation), asked for once the realtime
     * server is up, from the street the boot put you on. Refused (blocked, the tutorial, offline
     * too long), you stay on that street, the one the visit came from. Done or given up: true.
     */
    tryResume(plan) {
      if (!plan || Date.now() > plan.until) return true;
      if (!engine.started || busy) return false;
      plan.from ||= engine.streetTsid;
      if (engine.streetTsid !== plan.from) return true;
      if (client.state !== 'online') return false;
      last = `resume:${plan.owner}:${plan.room}${plan.door ? ':door' : ''}`;
      visitHome(plan.owner, { room: plan.room, floor: plan.floor, at: plan.at, door: plan.door, through: plan.through, via: plan.via || '', resume: true })
        .then((ok) => { last = `resume:${ok ? 'ok' : 'refused'}`; publish(); });
      return true;
    },
    tick(dtMs, now) {
      if (visit) {
        if (passes.owner !== visit.owner) passes.start(visit.owner, visit.view);
        passes.tick();
      } else if (passes.owner) passes.stop();
      tickButler(dtMs);
      if ((tipAt += dtMs) > 400) {
        tipAt = 0;
        tipOwner();
      }
      scanGardens(now);
      keepOnPlanks();
      stepVisitHoleFall(now);
      stepVisitRoofFall();
    },
    butlerVerbs() {
      if (!vb || !visit) return [];
      const busy = vb.busy ? BT.interactFail : '';
      const pkgReason = busy || vb.full || '';
      const msgReason = busy || vb.messagesFull || '';
      const friend = visit.hideName ? null : engine.query?.('buddyAddVerb', { id: visit.owner, name: visit.name });
      return [
        { ...BV.talk, enabled: true, reason: '' },
        { ...BV.leavePackage, enabled: !pkgReason, reason: pkgReason },
        { ...BV.leaveMessage, enabled: !msgReason, reason: msgReason },
        { ...BV.info, tooltip: BUTLER_INFO.visitorVerb.tooltip(visit?.name || 'the owner'), enabled: !busy, reason: busy },
        // I1253: gone once they are a buddy, and never for an owner who hides their name or one you block.
        ...(friend ? [{ ...friend, ...BV.addBuddy }] : []),
      ];
    },
    runButler(verbId) {
      if (verbId === BV.talk.id) butlerSay(greeting());
      else if (verbId === BV.leavePackage.id) leavePackage();
      else if (verbId === BV.leaveMessage.id) leaveMessage();
      else if (verbId === BV.info.id) tellAbout();
      else if (verbId === BV.addBuddy.id && visit && !visit.hideName) engine.query?.('buddyAdd', { id: visit.owner, name: visit.name });
      else return false;
      return true;
    },
    loadParcels,
    loadStock,
    /** QA, ticket 112: my Butler's gift on the site and the visits noted (class:count/visitors). */
    get stock() { return stockLast; },
    loadTending,
    /** QA: stand beside the visited Butler ('butler'), your own ('ownbutler'), the first garden bed ('garden') or a Door between floors ('stairs'), then E opens its menu. */
    standNear(what = 'butler') {
      const p = engine.player;
      let x = null;
      if (what === 'butler' && vb) x = vb.box.x - 60;
      else if (what === 'ownbutler') x = butlerApi.hiSpot?.(engine)?.x - 60;
      else if (what === 'garden') {
        const e = visit ? [...visit.beds.keys()][0] : (engine.interactables || []).find((t) => t.classId === 'garden_new');
        x = e?.sprite?.x;
      } else if (['tower', 'lift', 'exit'].includes(what) && visit?.targets?.[what]) x = visit.targets[what].sprite?.x;
      else if (what === 'stairs') x = visit?.targets?.stairs?.[0]?.sprite?.x;
      if (!p || !Number.isFinite(x)) return false;
      p.x = x;
      p.vx = 0;
      return true;
    },
    /** QA: how many of a class the pack holds. */
    count: (c) => countItem(engine.inv, String(c)),
    /** QA: the visit's garden beds and their plots as the copy shows them. */
    beds: () => (visit ? [...visit.beds.values()].map((b) => ({ yard: b.yard, id: b.id, herb: b.herb, plots: b.snap })) : []),
    get slice() { return slice; },
    get butler() { return vb; },
  };
}

let session = null;
let guard = false;
/** The slice restored before the session starts (the session keeps it from then on). */
let savedSlice = null;
/** #821: the visit the save kept ({ owner, room, floor, returnTo, through }), for a reload during it. */
let savedVisit = null;
/** #821: the visit a reload asks for again (visitReloadPlan + until, through), or null. */
let resumeVisit = null;
/** I1426: the home street an address asks for (#home=<player id>). */
const homeLink = createHomeLink();

/** The owner's name for a sentence: '' (said as "the owner") when the visit came through a door that hides it (Austin 2026-12-01). */
function sayName(v) {
  return v?.hideName ? '' : String(v?.name || '');
}

/** A saved spot { tsid, x, y }, or null. */
function cleanSpot(spot) {
  if (!spot || typeof spot.tsid !== 'string' || !spot.tsid) return null;
  return { tsid: spot.tsid, x: Number.isFinite(Number(spot.x)) ? Math.round(Number(spot.x)) : null, y: Number.isFinite(Number(spot.y)) ? Math.round(Number(spot.y)) : null };
}

/** #821: the visit going on now, as the save keeps it. */
function visitRecord(v) {
  if (!(Number(v?.owner) > 0)) return null;
  return { owner: Number(v.owner), room: String(v.room || 'street'), floor: Number(v.floor) || 0, returnTo: cleanSpot(v.returnTo), through: String(v.through || '').slice(0, 80), ...(v.via === 'lot' || v.via === 'apartment' ? { via: v.via } : {}) };
}

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  session = createSession(engine, client);
  globalThis.groddleNeighbours = session;
  return session;
}

/** The base menu of a target, through every other feature's override. */
function baseVerbs(engine, target) {
  guard = true;
  try {
    return engine.targetVerbs?.(target) || [];
  } finally {
    guard = false;
  }
}

/**
 * For street-furniture-feature's Visiting Stones in multiplayer (one-way
 * import, no cycle): a random real player's home and the site's opt-in.
 */
export const neighboursMpApi = {
  /** Multiplayer with the session up: the stones use real players. */
  active: (engine) => engine?.mode === 'multiplayer' && Boolean(ensure(engine)),
  visitRandom: (engine) => ensure(engine)?.visitHome(0, { random: true }) ?? Promise.resolve(false),
  optIn: (engine) => ensure(engine)?.optIn() ?? Promise.resolve(false),
  optOut: (engine) => ensure(engine)?.optOut() ?? Promise.resolve(false),
  /** The site's opt-in (pc.home_allow_visits), or null before it has answered. */
  allowVisits: () => (session?.visitors ? session.visitors.allow === true : null),
  /** visiting_can_opt_in's cultivation check (inc_visiting.js:17-25): items cultivated on the home street. */
  cultivations: () => homesFeature._state?.().cult?.items?.length || 0,
};

export const neighboursMpFeature = {
  id: NEIGHBOURS_MP_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    const s = ensure(engine);
    // I1426: a link to a player's home street goes before the visit a reload would go back to.
    const linked = homeLink.tick({
      ready: Boolean(s) && s.canVisit(),
      go: (id) => Promise.resolve(engine.afterStreetCard?.()).catch(() => {}).then(() => s.visitHome(id, { link: true })),
    });
    if (linked) resumeVisit = null;
    if (resumeVisit && s && s.tryResume(resumeVisit)) resumeVisit = null;
    s?.tick(dtMs, now);
  },

  /**
   * Slice 2: the acts of key-holders my save has applied, and the owners I have left a package with.
   * #821: and the visit going on (its way back and the lot or apartment it came through).
   */
  save() {
    const s = session?.slice || (savedSlice ? normalizeNeighboursSlice(savedSlice) : null);
    const visit = session ? visitRecord(session.visit) : savedVisit;
    if (!visit && (!s || (!s.tended.length && !s.gifted.length && !Object.keys(s.counts).length && !Object.keys(s.visits || {}).length))) return undefined;
    const out = s ? { tended: s.tended, gifted: s.gifted, counts: s.counts, visits: s.visits || {} } : {};
    if (visit) out.visit = visit;
    return out;
  },

  restore(slice, engine) {
    savedSlice = engine?.mode === 'multiplayer' ? normalizeNeighboursSlice(slice) : null;
    savedVisit = engine?.mode === 'multiplayer' ? visitRecord(slice?.visit) : null;
  },

  /**
   * #821: a reload during a visit (the saved place MPH_<owner>[_IN<n>|_T<n>]): the street the visit
   * came from, and the visit asked for again from there (visitReloadPlan): the site and the realtime
   * server check it as any visit; refused, you stay where the visit came from.
   */
  reloadLocation(saved, engine) {
    const scene = readVisitScene(saved?.tsid);
    if (!scene || engine?.mode !== 'multiplayer') return null;
    const kept = savedVisit?.owner === scene.owner ? savedVisit : null;
    const back = cleanSpot(kept?.returnTo) || cleanSpot(saved.back);
    const plan = visitReloadPlan(scene, { x: saved.x, through: kept?.through || '' });
    resumeVisit = plan ? { ...plan, through: kept?.through || '', via: kept?.via || '', from: '', until: Date.now() + 90_000 } : null;
    return back;
  },

  /**
   * #1116 (purple-journey-feature): the visit to someone's home you stand in now, for an instance
   * entered from it ({ owner, room, floor, through, via, wayBack }: wayBack the street the visit came
   * from), or null anywhere else.
   */
  /** Place doors (ours): my places' door settings for the Your places window ({ access, places }), or null. */
  placeAccess(engine) {
    return ensure(engine)?.access || null;
  },

  /** Place doors: read them again (a promise of the settings, or null). */
  placeAccessLoad(engine) {
    return ensure(engine)?.loadAccess() ?? Promise.resolve(null);
  },

  /** Place doors: set one place's door (a promise of true once the site took it). */
  setPlaceAccess(place, value, engine) {
    return ensure(engine)?.setAccess(place, value) ?? Promise.resolve(false);
  },

  /**
   * The Key Ring's House keys tab (features/key-ring-feature.js): this keyring's keys and door settings,
   * worked by the same calls as its own window, or null in solo.
   */
  houseKeysDesk(engine) {
    const s = ensure(engine);
    return s ? s.keysDesk() : null;
  },

  homeVisitHere(engine) {
    const v = session?.visit;
    if (!v || engine?.mode !== 'multiplayer') return null;
    const scene = readVisitScene(engine.streetTsid);
    if (!scene || scene.owner !== v.owner) return null;
    // roomX (#1258): the house's left end as drawn here, where the back yard's wall stands (yard-verbs-mp-feature).
    return { owner: v.owner, name: v.name, hidden: v.hideName === true, room: scene.room, floor: scene.floor, through: String(v.through || ''), via: String(v.via || ''), wayBack: cleanSpot(v.returnTo), roomX: Number(v.roomX) || 0, ...(scene.room === 'model' ? { layout: session.visitLayout() } : {}) };
  },

  /**
   * #1116: back from an instance entered on a visit (homeVisitHere's, with `x` where you stood), on
   * the visit's way back: the home asked for again, its outside (instances_left 168-176 and
   * pols_get_entrance_outside, as a reload's: visitReloadPlan). true once asked, false when its
   * outside is the way back itself (an apartment, a treehouse, a house through a lot), null solo.
   */
  homeVisitAgain(spot, engine) {
    if (engine?.mode !== 'multiplayer' || !(Number(spot?.owner) > 0)) return null;
    const through = String(spot.through || '');
    const plan = visitReloadPlan({ owner: Number(spot.owner), room: String(spot.room || 'street'), floor: Number(spot.floor) || 0 }, { x: spot.x ?? null, through });
    if (!plan) return false;
    resumeVisit = { ...plan, through, via: String(spot.via || ''), from: '', until: Date.now() + 90_000 };
    return true;
  },

  /** QA / tests (#821): the visit a reload is asking for again, or null. */
  _resumeVisit: () => (resumeVisit ? { ...resumeVisit } : null),

  onStreetEnter() {
    session?.left();
  },

  onStreetClear() {
    session?.streetClear();
  },

  /** realtime-feature: the street shared on someone's home (or yours), HOME_<id> or HOUSE_<id>. */
  realtimeStreet(engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.street() || null;
  },

  /**
   * G668 (teleportation-feature summonCtx): in a home, '' when a summons may come here, 'them' or
   * 'here' when not; null out of every home.
   */
  summonHomePlace(engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.summonPlace();
  },

  /** G668 (summon-mp-feature summon_go): summoned to someone's home ({ owner, room, floor, at, door }); true once under way. */
  neighboursSummoned(opts, engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.summoned(opts) || null;
  },

  /** follow-mp-feature: follow a leader into a home street, house, Tower, apartment, treehouse, model home, or Quarter lot. */
  neighboursFollowed(opts, engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.followed(opts);
  },

  /** R31 (#522, features/yard-verbs-mp-feature.js): a yard verb was refused as "away": back onto owner's home street. */
  neighboursRejoin(owner, engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.rejoinVisit(owner) || null;
  },

  /** G367 (features/butler-im-feature.js): the visited owner's Butler says a line; its name, or null. */
  visitorButlerSay(owner, text, engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.butlerSays(owner, text) || null;
  },

  /** G329 (features/quests-mp-feature.js): the other player's home you stand on, and whether you hold their key. */
  neighboursVisiting(engine) {
    if (!session?.visit || engine?.mode !== 'multiplayer') return null;
    return { owner: session.visit.owner, key: session.mayTend() };
  },

  /**
   * garden-gnome-feature: the Garden Gnomes of the home you stand in on a visit (the site's list,
   * js/garden-gnome.js normalizeVisitGnomes) and whose they are, or null anywhere else.
   */
  homeVisitGnomes(engine) {
    const v = session?.visit;
    if (!v || engine?.mode !== 'multiplayer' || readVisitScene(engine.streetTsid)?.owner !== v.owner) return null;
    return { owner: v.owner, name: v.name, gnomes: Array.isArray(v.view?.gnomes) ? v.view.gnomes : [] };
  },

  /**
   * #697, giant-icons-feature: the Giant Icons the owner of the home you stand in placed (the site's
   * list, js/giant-icons.js normalizeVisitIcons) and whose they are, or null anywhere else.
   */
  homeVisitIcons(engine) {
    const v = session?.visit;
    if (!v || engine?.mode !== 'multiplayer' || readVisitScene(engine.streetTsid)?.owner !== v.owner) return null;
    return { owner: v.owner, name: v.name, icons: Array.isArray(v.view?.icons) ? v.view.icons : [] };
  },

  /**
   * G1190, game.js refreshDroppedWorldItems: on a visit to someone's home street, house or Tower floor, the stacks
   * the owner keeps there in their own save, drawn to look at (js/neighbours-mp.js ownerStacksFor).
   */
  sharedDroppedStacks(tsid, engine) {
    const v = session?.visit;
    if (!v || engine?.mode !== 'multiplayer' || String(tsid || '') !== String(engine.streetTsid || '')) return null;
    const seen = readVisitScene(tsid);
    if (!seen || seen.owner !== v.owner || !['street', 'interior', 'tower'].includes(seen.room)) return null;
    const out = ownerStacksFor(v.view, seen.room, { floor: seen.floor, roomX: v.roomX, tsid });
    // I1613: a thing just opened to guests shows once, as the one they may take.
    const shown = withoutOpened(out, engine.query?.('openedStacks', tsid, engine));
    return shown.length ? shown : null;
  },

  /**
   * G1190 (takeable.js 33-36): the owner's own stack on a visit is locked to its owner: Pick up is greyed with the
   * source's line; #1073: a wrapped Gift Box's line says only the person who set it down picks it up.
   */
  decorateVerbs(target, verbs) {
    if (target?.classId !== 'dropped_item' || !isOwnerStackId(target.state?.id) || !Array.isArray(verbs)) return null;
    const reason = ownerStackLock(target.state?.classTsid);
    return verbs.map((v) => (String(v?.id || '').split(':')[0] === 'pickup' ? { ...v, enabled: false, reason } : v));
  },

  /** G1190: and no other way (a drag to the pack) takes it either. */
  groundPickupRefused(target) {
    return target?.classId === 'dropped_item' && isOwnerStackId(target.state?.id || target.worldItemId) ? ownerStackLock(target.state?.classTsid) : null;
  },

  /** G944 (yard-verbs-mp-feature): the yard I visit names something new or gone; true once the room is being built again. */
  homeVisitRebuild(engine) {
    if (!session?.visit || engine?.mode !== 'multiplayer' || !readVisitScene(engine.streetTsid)) return null;
    session.refreshHome({ rebuild: true });
    return true;
  },

  /** GATESIGN: game.js homeWayOut, the Imagination menu's Back to world while you visit a home. */
  homeVisitWayOut(engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.wayOut() || null;
  },

  /** buddies-feature's Visit button. */
  canVisitHomes(engine) {
    return session && engine?.mode === 'multiplayer' ? true : null;
  },

  /** features/quarter-feature.js: at someone's apartment door (js/apartment.js): in, or a knock; true once asked. */
  visitApartment(id, name, engine, { door = '', via = 'apartment', lot = 0, roomNo = 0 } = {}) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    session.visitApartment(id, { name: String(name || ''), through: String(door || ''), via: String(via || ''), lot, roomNo });
    return true;
  },

  /** #854 (features/balcony-jump-feature.js): on a visit to someone's apartment, the hall it was entered from (its tower's way out, for a fall off the balcony). */
  apartmentHallHere(engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.apartmentHall();
  },

  /** #854: the visit ends with a fall off the balcony's ledge (or a treehouse's), landing at `to` ({ tsid, x, y }); resolves true once there. */
  apartmentVisitLeave(to, engine) {
    if (!session || engine?.mode !== 'multiplayer' || (!session.apartmentHall() && !session.treehouseVisited())) return null;
    return session.goBack(to);
  },

  /** features/treehouse-feature.js: at someone's treehouse door ({ owner: { id, name }, lot, inside }): in, or a knock; true once asked. */
  visitTreehouse(arg, engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    const o = arg?.owner || {};
    session.visitTreehouse(o.id, { name: String(o.name || ''), through: '', lot: arg?.lot, roomNo: arg?.roomNo });
    return true;
  },

  /** features/treehouse-feature.js: a visitor's verbs at someone's treehouse door ({ id, name }), or null outside multiplayer. */
  treehouseDoorVerbs(owner, engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.treehouseDoorVerbs(owner?.id, String(owner?.name || ''), cleanRoomNo(owner?.room), owner?.key === true);
  },

  /** features/balcony-jump-feature.js: on a visit inside someone's treehouse, its lot ({ street, lot }), else null. */
  treehouseVisitHere(engine) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.treehouseVisited();
  },

  /** features/quarter-feature.js: a visitor's verbs at someone's apartment door, or null outside multiplayer. */
  /**
   * Apartment keys (Austin 2026-11-30): THE check for "may this player tend or open this owner's
   * apartment" (the owner, a holder of its key; with { letIn: true } also one let in at its door). Solo
   * there are no visits, so the apartment in front of you is your own: true.
   */
  mayOpenApartment(owner, engine, opts = {}) {
    if (!session || engine?.mode !== 'multiplayer') return true;
    return session.mayOpenApartment(owner, opts);
  },

  apartmentDoorVerbs(id, name, engine, roomNo = 0, keyed = false) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.apartmentDoorVerbs(id, String(name || ''), cleanRoomNo(roomNo), keyed === true);
  },

  /** features/quarter-feature.js: at someone's model home's door (home `roomNo` of theirs): in, or a knock; true once asked. */
  visitModelHome(id, name, engine, { door = '', lot = 0, roomNo = 0, layout = '' } = {}) {
    if (!session || engine?.mode !== 'multiplayer' || !isRoomOf('model', roomNo)) return null;
    session.visitModelHome(id, { name: String(name || ''), through: String(door || ''), lot, roomNo, layout });
    return true;
  },

  /** features/quarter-feature.js: a visitor's verbs at that door, or null outside multiplayer. */
  modelHomeDoorVerbs(id, name, engine, roomNo = 0, keyed = false) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.modelHomeDoorVerbs(id, String(name || ''), cleanRoomNo(roomNo), keyed === true);
  },

  /** #2071: features/quarter-feature.js: at someone's extra Quarter lot's door (roomNo >= 1): in, or a knock. */
  visitLotHome(id, name, engine, { door = '', lot = 0, roomNo = 0 } = {}) {
    if (!session || engine?.mode !== 'multiplayer' || !isRoomOf('lot', roomNo)) return null;
    session.visitLotHome(id, { name: String(name || ''), through: String(door || ''), lot, roomNo });
    return true;
  },

  /** #2071: features/quarter-feature.js: a visitor's verbs at an extra Quarter lot door. */
  lotHomeDoorVerbs(id, name, engine, roomNo = 0, keyed = false) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    return session.lotHomeDoorVerbs(id, String(name || ''), cleanRoomNo(roomNo), keyed === true);
  },

  /** features/solo-feats-feature.js (I861): the Butlers given to and found full during today's Feat, for its card; null on any other Feat. */
  butlerRounds(engine) {
    return session && engine?.mode === 'multiplayer' ? session.butlerRounds() : null;
  },

  visitHome(id, name, engine, { door = '', tower = null, via = '', fromLot = null } = {}) {
    if (!session || engine?.mode !== 'multiplayer') return null;
    session.visitHome(id, { name: String(name || ''), through: String(door || ''), tower: Number.isInteger(tower) ? tower : null, via: String(via || ''), fromLot });
    return true;
  },

  verbsFor(target) {
    return session ? session.verbsFor(target) : [];
  },

  runVerb(target, verbId) {
    return session ? session.runVerb(target, verbId) : false;
  },

  /**
   * Another player's Glitch: Visit Home Street (InteractionMenuController.as
   * 622-628); your home street's Magic Rock: Keys (inc_acl_keys.js:57 "Keys
   * can be found at your Magic Rock."); the owner's gardens on a visited
   * street: theirs, not yours to tend.
   */
  verbOverride(target, engine) {
    if (guard || !session || engine?.mode !== 'multiplayer' || !target) return null;
    if (target.classId === 'pc_remote' && target.playerId) {
      const base = baseVerbs(engine, target).filter((v) => !OWN_VERBS.has(v.id));
      return [...base, { ...VISIT_VERB, enabled: true, reason: '' }];
    }
    if (target.classId === 'magic_rock' && engine.homeContext?.().inHome) {
      const base = baseVerbs(engine, target).filter((v) => !OWN_VERBS.has(v.id));
      return [...base, { ...KEY_VERB, enabled: true, reason: '' }];
    }
    if (session.ownsGarden(target)) {
      // garden_new.js tend conditions: the owner or a key-holder; G777: a home-street garden is public
      // (include/garden.js isPublic, main.js doGardenAction). The copy's own verbs run, and the site keeps the change.
      // The apartment's balcony: mayTendBalcony (the owner or the apartment's key; a let-in visitor only looks).
      if (session.inApartment()) {
        if (mayTendBalcony(session.me(), session.ownerId(), { aptKey: session.aptKey(), letIn: session.letIn() })) return null;
      } else if (session.mayTend() || session.publicBed(target)) return null;
      return [{ id: 'neighbour_noop', label: 'Tend', tooltip: 'Do some gardening', enabled: false, reason: T.belongs(session.ownerName()) }];
    }
    return null;
  },

  /** game.js runVerb: a visited home's garden verb the site said yes to runs with the trial's draws. */
  sharedVerbGrant(target, verbId) {
    return session?.tendGrantFor(target, verbId) || null;
  },

  /** game.js beginVerbAction: G777, a public home-street crop in its planter's minute. */
  verbRefusedNow(target, verbId, engine) {
    if (verbId !== 'harvest' || !session || engine?.mode !== 'multiplayer') return null;
    return session.heldLine(target) || null;
  },

  runVerbOverride(target, verbId) {
    // yard1205: a garden verb on a visited home's bed asks the site first.
    const tend = session?.askTend(target, verbId);
    if (tend != null) return tend;
    if (!session || !OWN_VERBS.has(verbId)) return null;

    if (verbId === VISIT_VERB.id && target?.playerId) {
      session.visitHome(target.playerId, { name: target.label || target.name || '' });
      return true;
    }
    if (verbId === KEY_VERB.id) {
      session.openKeys('house');
      return true;
    }
    return true;
  },
};

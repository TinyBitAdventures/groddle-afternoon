/**
 * Visitors' verbs on another player's home street in multiplayer (registers
 * G328 and G201). The rules, the pool amounts and their sources are in
 * js/yard-verbs-mp.js.
 *
 * - On a visit (neighbours-mp-feature's MPH_<owner> street scene) this
 *   feature draws the owner's Patches, the trees grown in them and the
 *   animals on their street, from the site's view of the owner's stored save
 *   (groddle-afternoon-site src/HomeYard.php, GET homes/<owner>/yard), and
 *   gives them the source's verbs: a Patch's dig and tend run here on a copy
 *   of the owner's plot (js/patches.js, as the patches feature runs them),
 *   and so do a Seedling's pet and planting a bean of your own (HOMES2: the
 *   planting asks the site first, which takes the bean from your ledger);
 *   trees and animals are ordinary trant / wood_tree / npc_* targets, so the
 *   game's own pet, water, harvest, nibble, massage, milk and squeeze run on
 *   a copy carrying the visitor's own uses today. What only an owner may do
 *   (set free, remove, poison, trantsform, name, capture) is left off.
 * - Each of those verbs asks first (yard1205; Glitch ran them on the server,
 *   which refused before anything was paid: include/trants.js 28
 *   performPetting `if (this.pettings) return false;`, 117 performWatering,
 *   patch.js verbs.tend / dig, patch_seedling.js onPetted): the visitor's own
 *   side refuses locally first (energy, a can or a hoe, today's uses, the
 *   tree's own word on the copy), the page draws the verb's success roll, a
 *   missed roll runs here alone, and anything else goes to the realtime
 *   server (home_yard), which checks the visitor is on HOME_<owner> and asks
 *   the site; the site checks the act against the owner's stored things and
 *   the visitor's daily limits, keeps it for the owner, adds the source's
 *   amount to the owner's Magic Rock pool (HomePool) and writes the items it
 *   can count as a ledger receipt for the visitor. Only on its yes does the
 *   game's own verb run on the copy, with that roll, and pay the visitor
 *   (energy, mood, iMG, items, tool wear, quest and achievement counters).
 *   A refusal pays nothing and puts the copy back as the site has it; one as
 *   "away" puts the visitor back on the street (neighboursRejoin) unsaid.
 *   (R31, #522 ran the verb first and took back what it paid on a refusal,
 *   but its counters stayed: a refused Pet counted trees_petted every time.)
 * - The owner's game applies the acts to its own home (the patches and
 *   husbandry slots of RH_HOME_EXT): at once when the server tells it
 *   (home_yard_acted), else on load and on coming home (GET homes/yard), and
 *   lists what it applied in this feature's slice, which the site reads to
 *   drop them. The owner reads a line for each ("Bo petted your Piggy.").
 *
 * - Rocks and resource nodes (MPVISIT, rules in js/yard-stock-mp.js): the
 *   owner's cultivated rocks are drawn as minable rocks and their Peat Bogs,
 *   Dirt Piles, Mortar Barnacles and Jellisacs as resource nodes, from the
 *   site's view of them now (chunks, stock). A swing or a harvest asks the
 *   server first (home_yard, after the swing has played, as shared street
 *   objects do); the site rolls the chunks, takes the stock, wears the
 *   cultivation, fills the owner's Magic Rock and credits the yield to the
 *   visitor's ledger; on its go-ahead the game's own verb runs with the
 *   site's chunks (sharedVerbGrant). The visitor's own side (pick, Mining I,
 *   energy, tools, daily limits) refuses locally first. Everyone at that
 *   home sees the rock or node change; the owner's game takes the chunks off
 *   its rock, the use off its node and the wear off its cultivation.
 *
 * - The owner's placed Magic Sticks, Meat Collectors, Butterfly Milkers and
 *   Piggy Feeders (rules and sources in js/yard-fixtures-mp.js) stand where
 *   the owner set them, on the home street and (Austin 2026-11-28) in the
 *   house and its back yard, to look at, from the site's view ("sticks",
 *   "machines"). A stick's Pick up is disabled with the source's line; a
 *   machine has no verb for a visitor, as in the source for anyone without
 *   the owner's key.
 *
 * - G1018 (M28; Austin 2026-11-25): the back yard, for those allowed into the
 *   house (the owner, a key-holder, a visitor let in): in the house's visit
 *   scene (MPH_<owner>_IN) the back yard's rocks, nodes and Patches are drawn
 *   from the site's view of them (GET homes/<owner>/yard?place=yard, with the
 *   realtime server's let-in proof), real state and all (a Dirt Pile's digs
 *   left, a Peat Bog's, each Patch's stage), and take the same verbs through
 *   the same server and site route, named "b:…" on the wire
 *   (BACK_YARD_PREFIX): anyone inside digs a Dirt Pile with a working shovel
 *   (dirt_pile.js verbs.dig 102-115), harvests a Peat Bog (peat_1.js 140-160),
 *   scrapes a barnacle with a working scraper (mortar_barnacle.js), scoops a
 *   Jellisac, mines a rock, digs, tends and plants a Patch. Wine of the Dead's
 *   pour stays the owner's (dirt_pile.js 67). The owner's game applies those
 *   acts to its back yard (RH_HOME_INT and the homes feature's backCult), so
 *   one pile's digs are one count for everyone.
 *
 * - #1258 (Austin 2026-12-13: visitors see a player's animals wherever the
 *   owner keeps them): in the back yard (the house's ground floor herd, kept
 *   to the yard by the house's wall, G1225), in the treehouse and its yard
 *   (MPH_<owner>_TREE) and in the apartment with its balcony
 *   (MPH_<owner>_APT), whoever stands there sees the owner's animals from the
 *   site's view of that place (GET homes/<owner>/yard?place=yard|treehouse|
 *   apartment, with the let-in proof), each on the walk the owner's page
 *   draws (js/yard-wander.js: its id, spot, stick and wall, on the place's
 *   floors as the owner's page finds them), and has the home street's
 *   visitor verbs on them, named "b:a3", "t:a3" or "p:a3" on the wire. The
 *   owner's game applies them to that place's herd.
 *
 * - #1820 (Austin 2026-12-24: any visitor allowed inside a treehouse may tend
 *   its trees, by the home street's rules): the Patches of a treehouse's yard
 *   are drawn there from the site's view (its `trees`) as the street's are, and
 *   their trees take the same pet, water and harvest, a Seedling its pet, named
 *   "t:patch:0" on the wire. Digging, tending and planting a Patch there stay
 *   the owner's. The owner's game applies the acts to that treehouse's Patches.
 * - W148 (Austin 2026-12-25): an apartment's trees the same ("p:patch:0"), on a
 *   tower's balcony, each on its own bed's ground, or in a Bottletree apartment's root cellar.
 *
 * Multiplayer only (engine.mode and the realtime client): solo never runs any
 * of it.
 *
 * QA: window.groddleYard in multiplayer: state(), act(what, verb) with what
 * 'plot:<key>' | 'tree:<key>' | 'animal:<id>', standNear(what), refresh();
 * act('rock:rock:0', 'mine') / act('node:node:peat_1:0', 'harvest');
 * canvas data yardVisit (owner:patches:trees:animals:rocks:nodes), yardStock
 * (rock:0=43,node:peat_1:0=3: the copies), yardFixtures (the owner's sticks
 * and yard machines drawn: magic_pig_stick@812,meat_collector@1500), yardLast,
 * yardApplied (acts applied to my home), yardSent (acts the site took).
 */

import { placeKey, placeName, readPlaceName } from '../home-rooms.js?v=6bb87bd6';
import { homeKindRow } from '../home-kinds.js?v=c82a73fb';
import { itemGain } from '../item-names.js?v=02574403';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { performPlotVerb, plotArtPath, plotLabel, plotStatusLabel, plotVerbs } from '../patches.js?v=3d9c6a59';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { trantStatusLabel } from '../trants.js?v=b9577da7';
import { quoteWoodTreeHarvest, woodTreeStatusLabel } from '../woodcutting.js?v=443c3d19';
import { animalStatusLabel } from '../animals.js?v=ff50a89d';
import { namedAnimalLabel } from '../animal-husbandry.js?v=5b1b40c5';
import { frameTexture, onLoaded, sourceFromUrl, textureFromUrl } from '../textures.js?v=11bd5173';
import { BOG_CELLAR_BED, balconySpotDepth, balconySpotY, createBackYardState, createModelYardState, createTreeYardState, cultivationDef, homeStreetLayout, isBalcony, isBogCellar, isModelYard, modelSpotY, normalizeCultivationState } from '../home-cultivation.js?v=cfa5b080';
import { INSIDE_HOUSE, NEIGHBOUR_COUNTERS, insideQuery, readVisitScene } from '../neighbours-mp.js?v=f4321834';
import { savedThrough, saveStore } from '../save-store.js?v=26cb01ad';
import { BACK_YARD_GROUND_Y, STREET_GROUND_Y, homesFeature, wearHomeCultivation, yardRowShifts } from './homes-feature.js?v=9d98b838';
import { holdYardAnimal } from './animal-husbandry-feature.js?v=bde1823f';
import { patchesFeature, treeFrameUrl } from './patches-feature.js?v=92f134a0';
import { greyWaitingVerbs } from '../street-objects.js?v=966bc792';
import {
  BACK_YARD_STREET,
  LOCAL_ANIMAL_VERBS,
  placePrefix,
  placeStreet,
  YARD_STREET,
  YARD_TEXT as T,
  YARD_VERBS_MP_ID,
  allowedVerbs,
  animalActs,
  animalUses,
  applyYardAct,
  barePlaceAnswer,
  keepApplied,
  normalizeYardActs,
  gameDayStart,
  growIfReady,
  isRoomPlace,
  isTreehousePlace,
  normalizeYardView,
  placePlotVerbs,
  treeActs,
  treeSnapshot,
  turnVisitorTreeDay,
  visitorAnimalState,
  visitorTreeState,
} from '../yard-verbs-mp.js?v=cf28b32d';
import { yardFixtureRows, yardFixtureVerbs, yardFixturesKey } from '../yard-fixtures-mp.js?v=779efe3d';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { depthZ } from '../item-bands.js?v=ef8603a4';
import { YARD_WALL_DX, YARD_WALL_GAP, followYardPath, holdYardWalk, resolveAnimalBounds, stickForClass } from '../yard-wander.js?v=fc17972d';
import { showsChickenIdle, yardChickenPose } from '../chicken-idle-art.js?v=fbf13503';
import { chickenStillPose } from '../chicken-idles.js?v=cdf5ab9c';
import { countItem, removeItem } from '../inventory.js?v=f2b875a0';
import { ROCK_CATALOG, rockStatusLabel, tickMineRock } from '../mining.js?v=daa5a734';
import { getResourceNodeDef, regrowDelayMs } from '../resource-nodes.js?v=78de46a7';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { rockReady, treeReady } from '../street-objects.js?v=966bc792';
import { quoteTrantCare } from '../trant-care.js?v=e249ad23';
import { quoteAnimalKinship } from '../animal-kinship.js?v=0058a517';
import { singToVerbState } from '../animal-flattery.js?v=00eec4db';
import { piggyNibbleRefusal } from '../animal-mood.js?v=c8cc8797';
import { resourceNodesFeature } from './resource-nodes-feature.js?v=99e2ef26';
import {
  ROCK_RESPAWN_MS,
  STOCK_NODE_VERBS,
  STOCK_TEXT,
  applyStockAct,
  normalizeStockView,
  visitorNode,
  visitorRock,
} from '../yard-stock-mp.js?v=a25d6725';
import { homeYardFeatures } from '../exploration.js?v=22f7a4f4';
import { treehouseYard } from '../treehouse.js?v=fa707e58';
import { standOnFeet } from '../sprite-feet.js?v=d14cf546';
import { animalFloorY, nearestSurfaceY } from '../walk-surface.js?v=16fd1968';
import { answerWaitMs, offlineLine } from '../online-request.js?v=5fa7a635';
import { askHome } from '../home-route.js?v=c847a705';
import { flyOrFloat } from '../gather-flight.js?v=60cb22c8';

export { YARD_VERBS_MP_ID };

const CLASS_PLOT = 'mp_yard_plot';
const WOOD_SHEET = Object.freeze({ url: 'assets/sprites/wood_tree_maturity_6_variant_2_x6_1_png_1354833445.webp', fw: 88, fh: 138, count: 6 });
const SCAN_MS = 300;
const OWN_FETCH_MS = 30000;
const ASK_MS = 8000;
/** I1669: how long the answer a loading card asked for serves the yard it opens on. */
const AHEAD_MS = 15000;
/** R3: after the owner applies pushed acts, the site is asked to drop them this long later (one ask a batch). */
const DROP_AFTER_MS = 3000;
const STOCK_TEXT_BUSY = 'Someone is already on it. Try again in a moment.';

/** The site's routes for this feature (the cookie with its REST nonce, refreshed once when stale). */
function createSite() {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  let nonce = /^[0-9a-f]{10}$/.test(String(boot.nonce || '')) ? String(boot.nonce) : '';
  const api = new URL('wp-json/groddle/v1/', document.baseURI).href;
  const nonceUrl = boot.nonceUrl || new URL('wp-admin/admin-ajax.php?action=rest-nonce', document.baseURI).href;
  async function refresh() {
    try {
      const res = await fetchRetry(nonceUrl, { credentials: 'same-origin', cache: 'no-store' });
      const text = String(await res.text()).trim();
      if (res.ok && /^[0-9a-f]{10}$/.test(text)) {
        nonce = text;
        return true;
      }
    } catch { /* the answer below stands */ }
    return false;
  }
  async function call(path) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const headers = nonce ? { 'X-WP-Nonce': nonce } : {};
      let res;
      try {
        res = await fetchRetry(api + path, { credentials: 'same-origin', cache: 'no-store', headers });
      } catch {
        throw Object.assign(new Error(T.offline), { status: 0 });
      }
      const fresh = res.headers?.get?.('X-WP-Nonce');
      if (fresh) nonce = fresh;
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.status === 403 && data?.code === 'rest_cookie_invalid_nonce' && attempt === 0 && (await refresh())) continue;
      if (!res.ok) throw Object.assign(new Error(typeof data?.message === 'string' ? data.message : T.failed), { status: res.status });
      return data;
    }
    throw new Error(T.failed);
  }
  return {
    // G1018: place 'yard' is the back yard, shown to those let in with the realtime server's proof (?in=).
    // #1258: 'treehouse' and 'apartment' are those places' animals, with the same proof.
    yard: (owner, place = 'street') => askHome(owner, (id) => call(`homes/${id}/yard${place !== 'street' ? `?place=${place}${insideQuery(id, '&', Date.now(), place === 'yard' ? INSIDE_HOUSE : place)}` : ''}`)),
    waiting: () => call('homes/yard'),
  };
}

let session = null;
let savedApplied = [];

/**
 * The place a visit scene shows of the owner's (readVisitScene), or '' for none this feature draws: the
 * home street, the house's ground floor (its back yard: an upper floor has none, homes_get_floor_config),
 * and #1258 the treehouse and the apartment, each by its number (R99), and a model home, by its own (own-a-model-home).
 */
export function visitPlace(scene) {
  if (!scene) return '';
  if (scene.room === 'street') return 'street';
  if (scene.room === 'interior') return scene.floor > 0 ? '' : 'yard';
  return homeKindRow(scene.room)?.rooms ? placeName(scene.room, scene.floor) : '';
}

function createSession(engine, client) {
  const site = createSite();
  const me = () => Number(client.me?.id) || 0;
  /** The visit drawn now: { owner, name, tsid, view, plots: Map, trees: Map, animals: Map }. */
  let visit = null;
  let loading = '';
  let req = 0;
  const sent = new Map(); // req -> { owner, kind, id, verb, stock | plant | yard | plot }
  let sentOk = 0;
  let applied = keepApplied(savedApplied, []);
  let appliedCount = 0;
  let last = '';
  let lastLine = '';
  let scanAt = 0;
  let ownAt = 0;
  let ownBusy = false;
  let wasHome = false;
  /** G1018: a back yard the site would not show (not let in): not asked again before this. */
  const refusedUntil = new Map();

  /** Where this visit's yard stands: the home street's ground, or the back yard's. */
  const groundY = () => visit?.groundY ?? STREET_GROUND_Y;
  /**
   * #1258: away from the home street an animal stands on the place's floors as the owner's page finds
   * them (animal-husbandry-feature surfaceAt: the nearest floor under it, from where it stands or you do).
   */
  const surfaceAt = (x, refY, opts) => {
    const y = refY ?? engine.player?.y ?? groundY();
    return nearestSurfaceY(engine.platforms, x, y, opts) ?? y;
  };
  /**
   * The ground a Patch at x lies on: the yard's own floor in a treehouse (#1820), under a hanging one's deck; in an
   * apartment (W148) its root cellar's floor, or its balcony bed's own line; in a model home its spot's own.
   */
  const patchY = (x) => {
    if (isTreehousePlace(visit?.place)) return treehouseYard().floorY;
    if (!isRoomPlace(visit?.place)) return groundY();
    if (isModelPlace(visit.place)) return modelSpotY(yardState(visit.view), { rx: x }) ?? groundY();
    return isBogCellar(visit.view.cult) ? BOG_CELLAR_BED.groundY : balconySpotY(x);
  };
  /** W148: a balcony's front bed draws over the one behind it (homes-feature itemDepth). */
  const patchZ = (z, x) => (isBalcony(visit?.view?.cult) ? depthZ(z, balconySpotDepth(x)) : z);
  /** An id as the server and site name it ("b:…" in the back yard). */
  const wireId = (id) => `${visit?.prefix || ''}${id}`;

  function publish() {
    const v = visit;
    engine.setData?.('yardVisit', v ? `${v.owner}:${v.plots.size}:${v.trees.size}:${v.animals.size}:${v.rocks.size}:${v.nodes.size}` : '');
    engine.setData?.('yardStock', v ? stockView() : '');
    engine.setData?.('yardFixtures', v ? v.fixturesKey : '');
    engine.setData?.('yardLast', last);
    engine.setData?.('yardApplied', String(appliedCount));
    engine.setData?.('yardSent', String(sentOk));
  }

  function notice(text, ms = 3200) {
    if (text) engine.toast?.(text, ms);
  }

  // —— Drawing the owner's yard on a visit ——

  function clearVisit() {
    if (!visit) return;
    for (const map of [visit.plots, visit.trees, visit.animals, visit.rocks]) {
      for (const e of map.values()) {
        if (e.target) engine.unregister?.(e.target);
        if (e.sprite && !e.sprite.destroyed) e.sprite.destroy();
      }
    }
    clearFixtures();
    visit = null;
  }

  /** The owner's placed things a visitor only looks at (js/yard-fixtures-mp.js), as the owner's game draws its own. */
  function clearFixtures() {
    for (const e of visit?.fixtures || []) {
      if (e.target) engine.unregister?.(e.target);
      if (e.sprite && !e.sprite.destroyed) e.sprite.destroy();
    }
    if (visit) {
      visit.fixtures = [];
      visit.fixturesKey = '';
    }
  }

  function drawFixtures(view) {
    if (!visit) return;
    clearFixtures();
    const rows = yardFixtureRows(view);
    for (const row of rows) {
      const sprite = new engine.PIXI.Sprite(textureFromUrl(row.art));
      standOnFeet(sprite);
      sprite.scale.set(row.scale);
      sprite.zIndex = itemZ(row.classTsid, { background: 7, normal: 3 });
      sprite.x = row.x;
      // In the house a machine may stand in the back yard or on the room's floor: on the line under it, as the owner's game draws it.
      sprite.y = visit.place === 'yard' ? (nearestSurfaceY(engine.platforms, row.x, groundY()) ?? groundY()) + 2 : groundY();
      sprite._worldHitW = row.hitW;
      sprite._worldHitH = row.hitH;
      engine.entityLayer.addChild(sprite);
      const target = engine.register({
        classId: row.classTsid,
        featureId: YARD_VERBS_MP_ID,
        label: row.label,
        subtitle: T.notYours(visit.name),
        sprite,
        yardFixture: row,
        // No verb for a visitor (InteractionMenu.as: no choices, a growl).
        emptyMenuGrowl: T.notYours(visit.name),
      });
      visit.fixtures.push({ row, sprite, target });
    }
    visit.fixturesKey = yardFixturesKey(rows);
  }

  /** A model home, whose spots are its layout's: its address's word (features/neighbours-mp-feature.js), as the scene's. */
  const isModelPlace = (place) => readPlaceName(place)?.kind === 'model';

  /** The visited yard as the owner's game has it (normalized: settled off the signpost and fixtures). */
  function yardState(view) {
    if (isTreehousePlace(view.place)) return createTreeYardState(view.cult || {});
    if (isModelPlace(view.place)) {
      if (!isModelYard(view.yard)) view.yard = createModelYardState(view.cult || {}, { layout: engine.query?.('homeVisitHere', engine)?.layout || view.cult?.layout, room: readPlaceName(view.place).room });
      return view.yard;
    }
    // W148: an apartment's by its own word (`yard`): its balcony or its root cellar.
    return view.place === 'yard' ? createBackYardState(view.cult || {}) : normalizeCultivationState(view.cult || {});
  }

  function houseX(view) {
    // A treehouse yard's things, and an apartment's/model home's, stand at their own world x; an extra Quarter lot has a house back yard.
    if (isRoomPlace(view.place) && !String(view.place).startsWith('lot:')) return 0;
    return homeStreetLayout(yardState(view)).houseX;
  }

  function soilSprite(plot) {
    const { PIXI } = engine;
    const spr = new PIXI.Sprite(textureFromUrl(plotArtPath(plot)));
    spr.anchor.set(0.5, plot.stage === 'dead' ? 1 : plot.stage === 'seedling' ? 0.86 : 0.8);
    spr.zIndex = plot.stage === 'dead' ? 16 : 15;
    spr._worldHitW = 130;
    spr._worldHitH = plot.stage === 'seedling' ? 70 : 56;
    return spr;
  }

  function treeSprite(classId, maturity, direction) {
    const { PIXI } = engine;
    const isWood = classId === 'wood_tree';
    const spr = new PIXI.Sprite(PIXI.Texture.EMPTY);
    standOnFeet(spr);
    spr.zIndex = 16;
    spr._woodDirection = direction;
    const fit = (tex) => {
      if (spr.destroyed || !tex) return;
      spr.texture = tex;
      const s = Math.min(1, (isWood ? 190 : 210) / Math.max(1, tex.height || 210));
      spr.scale.set(direction * s, s);
    };
    if (isWood) {
      const source = sourceFromUrl(WOOD_SHEET.url);
      const m = Math.max(1, Math.min(6, Number(maturity) || 1));
      onLoaded(source, () => fit(frameTexture(source, new PIXI.Rectangle((m - 1) * WOOD_SHEET.fw, 0, WOOD_SHEET.fw, WOOD_SHEET.fh))));
    } else {
      const tex = textureFromUrl(treeFrameUrl(classId, maturity));
      onLoaded(tex.source, () => fit(tex));
    }
    return spr;
  }

  function animalSprite(classId) {
    const { PIXI } = engine;
    const t = engine.textures || {};
    const frames = classId === 'npc_piggy'
      ? (t.piggyWalk?.frames || []).slice(0, 8)
      : classId === 'npc_chicken' ? (t.chickenWalk?.frames || []).slice(0, 6) : (t.butterfly?.frames || []).slice(0, 14);
    const spr = new PIXI.AnimatedSprite(frames.length ? frames : [PIXI.Texture.EMPTY]);
    const scale = classId === 'npc_piggy' ? 0.97 : 0.7;
    // On its feet, turning about its own middle (js/sprite-feet.js; a Butterfly hangs from its centre).
    if (classId === 'npc_butterfly') spr.anchor.set(0.5, 0.5);
    else standOnFeet(spr);
    spr.baseScale = scale;
    spr.scale.set(scale);
    spr.animationSpeed = classId === 'npc_butterfly' ? 0.25 : 0.13;
    spr.zIndex = itemZ(classId, classId === 'npc_butterfly' ? 5 : 2);
    spr.play();
    const playOnce = (key, slice, walkKey, walkSlice, speed) => (durationMs = 0) => {
      const actionFrames = (t[key]?.frames || []).slice(...slice);
      if (!actionFrames.length || spr.destroyed) return;
      spr.textures = actionFrames;
      spr.loop = false;
      spr.animationSpeed = durationMs > 0 ? Math.min(0.3, Math.max(0.025, actionFrames.length / (60 * (durationMs / 1000)))) : 0.18;
      spr.gotoAndPlay(0);
      spr.onComplete = () => {
        if (spr.destroyed) return;
        spr.loop = true;
        spr.textures = (t[walkKey]?.frames || []).slice(...walkSlice);
        spr.animationSpeed = speed;
        spr.gotoAndPlay(0);
        spr.onComplete = null;
      };
    };
    if (classId === 'npc_piggy') {
      spr.playPet = playOnce('piggyNibble', [0, 10], 'piggyWalk', [0, 8], 0.13);
      spr.playNibble = spr.playPet;
    } else if (classId === 'npc_chicken') {
      spr.playSqueeze = playOnce('chickenPeck', [0, 6], 'chickenWalk', [0, 6], 0.12);
    }
    return spr;
  }

  function treeSubtitle(classId, state) {
    return classId === 'wood_tree' ? woodTreeStatusLabel(state) : trantStatusLabel(state);
  }

  function drawPatch(p, x, i) {
    const plot = JSON.parse(JSON.stringify(p.plot));
    // Report #200: a Seedling the owner's game grows by now is drawn as its tree.
    growIfReady(plot, Date.now());
    if (plot.stage === 'tree' && plot.tree?.state) {
      const classId = plot.tree.classId;
      const state = visitorTreeState(plot, p.key, visit.view.mine, Date.now(), visit.view.at);
      if (!state) return;
      const sprite = treeSprite(classId, state.maturity, i % 2 ? -1 : 1);
      sprite.x = x;
      sprite.y = patchY(x) + 2;
      sprite.zIndex = patchZ(sprite.zIndex, x);
      engine.entityLayer.addChild(sprite);
      const target = engine.register({ classId, label: plotLabel(plot), subtitle: treeSubtitle(classId, state), sprite, state, yardVisit: { kind: 'tree', id: p.key } });
      // `day`: the game day the copy's marks are on (another visitor's act lands on it, turnTreeDay moves it on).
      visit.trees.set(p.key, { key: p.key, x, i, classId, plot, state, sprite, target, snap: treeSnapshot(state), day: gameDayStart() });
      return;
    }
    const sprite = soilSprite(plot);
    sprite.x = x;
    sprite.y = patchY(x) + 2;
    sprite.zIndex = patchZ(sprite.zIndex, x);
    engine.entityLayer.addChild(sprite);
    const target = engine.register({ classId: CLASS_PLOT, featureId: YARD_VERBS_MP_ID, label: plotLabel(plot), subtitle: plotStatusLabel(plot, Date.now()), sprite, yardVisit: { kind: 'plot', id: p.key } });
    visit.plots.set(p.key, { key: p.key, x, i, plot, sprite, target });
  }

  /**
   * Report #200: a Patch drawn again from `plot` (a Seedling that grew, a tree
   * the site says is gone): the old sprite and target leave, and it is drawn
   * as on arrival, a tree with its own art and verbs or a Patch.
   */
  function redrawPatch(e, plot) {
    if (!visit) return;
    if (e.target) engine.unregister?.(e.target);
    if (e.sprite && !e.sprite.destroyed) e.sprite.destroy();
    visit.plots.delete(e.key);
    visit.trees.delete(e.key);
    drawPatch({ key: e.key, plot }, e.x, e.i);
    publish();
  }

  /** A tree copy whose marks are on an earlier game day than today: today's (turnVisitorTreeDay). */
  function turnTreeDay(tr) {
    if (!turnVisitorTreeDay(tr.classId, tr.state, tr.day)) return;
    tr.day = gameDayStart();
    tr.snap = treeSnapshot(tr.state);
    tr.target.subtitle = treeSubtitle(tr.classId, tr.state);
  }

  /** The drawn entry's kind no longer matches the plot (a plot that is a tree now, or the other way). */
  function kindChanged(e, plot) {
    const tree = plot?.stage === 'tree' && Boolean(plot.tree?.state);
    return visit.trees.has(e.key) ? !tree || plot.tree.classId !== e.classId : tree;
  }

  function drawAnimal(row) {
    const state = visitorAnimalState(row, visit.view.mine);
    const sprite = animalSprite(row.classId);
    const stick = stickForClass(visit.view.sticks, row.classId);
    const resolved = resolveAnimalBounds(row, { bounds: visit.bounds, worldLeft: engine.worldLeft, stick });
    let x = row.x;
    if (resolved.yardSide && resolved.wall != null && x >= resolved.wall) {
      x = Math.round(resolved.wall - YARD_WALL_GAP);
    }
    sprite.x = x;
    const refY = resolved.spawnRefY ?? (Number.isFinite(Number(row.homeY)) ? Number(row.homeY) : undefined);
    const ground = visit.place === 'street' ? groundY() : surfaceAt(x, refY);
    sprite.y = row.classId === 'npc_butterfly' ? ground - 90 : ground;
    engine.entityLayer.addChild(sprite);
    const target = engine.register({
      classId: row.classId,
      label: namedAnimalLabel(row.classId, state),
      subtitle: animalStatusLabel(row.classId, state),
      sprite,
      airborne: row.classId === 'npc_butterfly',
      state,
      yardVisit: { kind: 'animal', id: row.id },
    });
    // Ticket 99 / #1321: its own walk, the one the owner's game draws (js/yard-wander.js: its id, spot, stick, worldLeft and wall).
    const walk = {
      id: row.id,
      classId: row.classId,
      homeX: row.homeX ?? row.x,
      stick,
      worldLeft: resolved.worldLeft,
      worldW: engine.worldW,
      wall: resolved.wall,
    };
    const homeY = Number.isFinite(Number(row.homeY)) ? Number(row.homeY) : ground;
    visit.animals.set(row.id, { id: row.id, classId: row.classId, homeY, state, sprite, target, walk, drive: { holdUntil: 0 }, snap: animalUses(row.classId, state) });
  }

  function draw(view, tsid, name) {
    clearVisit();
    const place = placePrefix(view.place) ? view.place : 'street';
    const back = place === 'yard' || String(place).startsWith('lot:');
    // G1225 / #1321: in split home scenes (house back yard, treehouse yard, apartment balcony), animals keep to their side of the wall.
    const queriedBounds = engine.query?.('homeAnimalBounds', engine) ?? null;
    const roomX = back ? Number(engine.query?.('homeVisitHere', engine)?.roomX) || 0 : 0;
    const fallbackWall = engine.query?.('homeAnimalWall', engine) ?? (roomX > 0 ? roomX + YARD_WALL_DX : null);
    const bounds = queriedBounds || (fallbackWall != null ? { left: Number(engine.worldLeft) || 0, wall: fallbackWall, yardFloorY: back ? BACK_YARD_GROUND_Y : null } : null);
    visit = { owner: view.owner, name, tsid, view, place, prefix: placePrefix(place) || '', groundY: back ? BACK_YARD_GROUND_Y : STREET_GROUND_Y, wall: bounds?.wall ?? null, bounds, idsKey: yardIdsKey(view), plots: new Map(), trees: new Map(), animals: new Map(), rocks: new Map(), nodes: new Map(), fixtures: [], fixturesKey: '' };
    const hx = houseX(view);
    // #883: each row where the owner's game stands it (a stored rx its yard rules settle elsewhere).
    const shifts = yardRowShifts(view.cult?.items, yardState(view));
    const at = (id, rx) => hx + rx + (shifts.get(id) || 0);
    view.patches.forEach((p, i) => drawPatch(p, at(p.key, p.rx), i));
    for (const row of view.animals) drawAnimal(row);
    drawFixtures(view);
    for (const row of view.stock.rocks) drawRock(row, at(row.id, row.rx));
    spawnNodes(view, at);
    publish();
  }

  // —— MPVISIT: the owner's rocks and resource nodes on a visit ——

  /** A minable rock, drawn as game.js spawnMineRock draws one (its own target: no street rock slot). */
  function drawRock(row, x) {
    const { PIXI } = engine;
    const def = ROCK_CATALOG[row.classId];
    if (!def) return;
    const rock = visitorRock(row);
    const root = new PIXI.Container();
    root.x = x;
    root.y = patchY(x);
    root.zIndex = itemZ(def.classTsid, 9.5);
    root.eventMode = 'static';
    root.cursor = 'pointer';
    root.hitArea = new PIXI.Rectangle(-48, -90, 96, 92);
    root._mineHitW = 96;
    root._mineHitH = 90;
    const frames = engine.textures?.[def.textureKey]?.frames || [];
    const base = textureFromUrl(`${def.worldSheet}?v=exact-rock-cells-1`);
    const spr = new PIXI.Sprite(frames[0] || base);
    standOnFeet(spr);
    spr.scale.set(0.85);
    spr.eventMode = 'none';
    root.addChild(spr);
    Object.assign(root, { rockSprite: spr, rockFrames: frames, rockFrameW: def.frameWidth, rockFrameH: def.frameHeight, rockBaseTex: base });
    engine.entityLayer.addChild(root);
    const target = engine.register({ classId: def.classTsid, label: def.label, subtitle: rockStatusLabel(rock), sprite: root, state: { rock }, yardVisit: { kind: 'rock', id: row.id } });
    engine.refreshRock?.(target);
    visit.rocks.set(row.id, { id: row.id, classId: def.classTsid, rock, sprite: root, target });
  }

  /**
   * The owner's nodes through the resource-nodes feature, as homes-feature
   * spawns them on the owner's own street, with a slot of their own (the
   * site's stock, the visitor's own daily counts) that never reaches the
   * visitor's save.
   */
  function spawnNodes(view, at) {
    const rows = view.stock.nodes;
    if (!rows.length) return;
    const slot = { nodes: {} };
    const dayKey = getGameDayKey();
    const population = { resourceNodeClasses: [] };
    const points = {};
    for (const row of rows) {
      const cls = row.key.split(':')[0];
      slot.nodes[row.key] = visitorNode(row, view.mine, dayKey);
      population.resourceNodeClasses.push(row.classTsid);
      const nx = at(`node:${row.key}`, row.rx);
      (points[`resource:${cls}`] ||= []).push({ x: nx, y: patchY(nx) + row.dy });
      visit.nodes.set(row.id, { id: row.id, key: row.key, cls, target: null, node: null, refresh: null, ready: null });
    }
    const shim = Object.create(engine, {
      population: { value: population },
      placement: { value: (key) => points[key] || [] },
      streetSlot: { value: (id, tsid) => (id === 'resource-nodes' && tsid == null ? slot : engine.streetSlot?.(id, tsid)) },
    });
    resourceNodesFeature.onStreetEnter({ tsid: visit.tsid }, shim);
  }

  /** The node entities the resource feature drew (it may draw after its art loads): marked as this visit's. */
  function bindNodes() {
    if (!visit?.nodes.size) return;
    for (const row of resourceNodesFeature.streetResourceNodes(engine) || []) {
      const e = visit.nodes.get(`node:${row.key}`);
      if (!e || !row.target || e.target === row.target) continue;
      Object.assign(e, { target: row.target, node: row.node, refresh: row.refresh, ready: row.ready });
      row.target.yardVisit = { kind: 'node', id: e.id };
    }
  }

  /** QA: the copies (rock:0=43, node:peat_1:0=3). */
  function stockView() {
    const out = [];
    for (const r of visit.rocks.values()) out.push(`${r.id}=${r.rock.depleted ? 0 : r.rock.chunksRemaining}`);
    for (const n of visit.nodes.values()) if (n.node) out.push(`${n.id}=${n.node.units}`);
    return out.join(',');
  }

  /** A copy follows the site's word: a rock's chunks left, a node's uses left (a mined-out rock reforms). */
  function setLeft(kind, id, left, at = Date.now()) {
    if (!visit || !Number.isInteger(left)) return;
    if (kind === 'rock') {
      const r = visit.rocks.get(id);
      if (!r) return;
      r.rock.chunksRemaining = left;
      if (left <= 0) {
        if (!r.rock.depleted) r.rock.respawnAt = at + ROCK_RESPAWN_MS;
        r.rock.depleted = true;
      } else {
        r.rock.depleted = false;
        r.rock.respawnAt = 0;
      }
      engine.refreshRock?.(r.target);
      return;
    }
    const n = visit.nodes.get(id);
    if (!n?.node) return;
    n.node.units = left;
    const def = getResourceNodeDef(n.node.classTsid);
    if (def?.regrow && left < def.stock.max) n.node.regrowAt = at + regrowDelayMs(def);
    n.refresh?.();
  }

  // —— A visitor's swing or harvest asks first ——

  let grant = null;

  function askStock(target, verbId) {
    const v = target?.yardVisit;
    if (!visit || !v) return null;
    if (grant && grant.target === target && grant.verbId === verbId) return null;
    const base = String(verbId || '').split(':')[0];
    if (base === 'talk_to') return null;
    let verb;
    if (v.kind === 'rock') {
      if (base !== 'mine') return notMine();
      // The visitor's own side refuses locally, as in solo (a pick, Mining I, energy; a mined-out rock,
      // unless this swing started at a crew's rock while it had chunks: G947, home-crew-mp-feature).
      if ((target.state?.rock?.depleted && !engine.query?.('homeCrewSwinging', target)) || !rockReady(target.state?.rock, { inv: engine.inv, pc: engine.pc, learned: engine.learnedSkills || [], toolState: engine.toolState })) return null;
      verb = 'mine';
    } else {
      const e = visit.nodes.get(v.id);
      if (!e || base !== STOCK_NODE_VERBS[e.cls]) return notMine();
      if (!e.ready?.(verbId)) return null;
      verb = base;
    }
    if (client.state !== 'online') {
      notice(offlineLine(client));
      return true;
    }
    for (const a of sent.values()) {
      if (a.stock && a.id === v.id) {
        notice(STOCK_TEXT_BUSY, 1600);
        return true;
      }
    }
    req += 1;
    // #1958: ready jellisac scoops (0 ms with Amazing Scooper) land optimistically like street harvests
    // instead of stalling 300-1000 ms on the PHP HomeYard round-trip; rolled back cleanly if refused.
    const optimistic = v.kind === 'node' && verb === 'scoop';
    let gained = 0;
    if (optimistic) {
      const before = countItem(engine.inv, 'jellisac_clump');
      grant = { target, verbId };
      try {
        engine.executeVerb?.(target, verbId, { animated: true });
      } finally {
        grant = null;
      }
      gained = Math.max(0, countItem(engine.inv, 'jellisac_clump') - before);
    }
    sent.set(req, { owner: visit.owner, kind: v.kind, id: v.id, verb, stock: true, target, verbId, optimistic, gained, at: Date.now() });
    client.send('home_yard', { req, owner: visit.owner, kind: v.kind, id: wireId(v.id), verb });
    last = `sent:${v.kind}:${v.id}:${verb}`;
    publish();
    return true;
  }

  function notMine() {
    notice(T.notYours(visit.name), 2400);
    return true;
  }

  /** The site said yes: the game's own verb runs on the copy with the site's chunks, then the copy takes the site's word. */
  function runGranted(ask, msg) {
    const act = msg.act || {};
    const took = Math.max(0, Math.floor(Number(act.took) || 0));
    const t = ask.target;
    if (ask.kind === 'rock' && t?.state?.rock) {
      // The state the site decided from: never a refusal here for a rock the copy thought mined out.
      if (t.state.rock.depleted || t.state.rock.chunksRemaining <= 0) Object.assign(t.state.rock, { depleted: false, respawnAt: 0, chunksRemaining: Math.max(1, took) });
    } else if (ask.kind === 'node') {
      const n = visit?.nodes.get(ask.id)?.node;
      const def = getResourceNodeDef(n?.classTsid);
      if (n && def) n.units = Math.max(Number(n.units) || 0, def.stock.harvestableAt);
    }
    // G947 (M3): a home crew's help (the server's home_crew.go, which the site took and credited with
    // the act): the swing's own chunks are the take less the bonus (help-mine-feature adds the bonus
    // and names the helpers from grant.help); a dig's bonus items and Loam are help-mine-feature's
    // and resource-nodes-feature's, as on a public street.
    const help = msg.help && typeof msg.help === 'object' ? msg.help : null;
    const own = Math.max(0, took - (ask.kind === 'rock' ? Math.max(0, Math.floor(Number(act.help) || 0)) : 0));
    grant = { target: t, verbId: ask.verbId, chunks: ask.kind === 'rock' && own > 0 ? own : undefined, help };
    try {
      engine.executeVerb?.(t, ask.verbId, { animated: true });
    } finally {
      grant = null;
    }
    setLeft(ask.kind, ask.id, act.left, Number(act.at) || Date.now());
  }

  /** The site's answer for a yard, normalized: the street's, or another place's (the back yard's, #1258 the treehouse's or the apartment's) with bare ids. */
  function yardView(answer, place) {
    const bare = place !== 'street' ? barePlaceAnswer(answer) : answer;
    const view = bare ? normalizeYardView(bare) : null;
    if (!view) return null;
    view.stock = normalizeStockView(bare);
    view.place = place;
    // When the site read it: its marks are that game day's (visitorTreeState).
    view.at = Date.now();
    return view;
  }

  /** I1669: the owner's street asked for while its loading card is up: { owner, at, answer }, used once by loadVisit. */
  let ahead = null;

  function askAhead(owner) {
    if (ahead?.owner !== owner || Date.now() - ahead.at > AHEAD_MS) {
      ahead = { owner, at: Date.now(), answer: site.yard(owner, 'street') };
      // Nobody may be waiting when it fails: loadVisit asks again for itself.
      ahead.answer.catch(() => {});
    }
    return ahead.answer;
  }

  /** What the card says is there ([] for a bare street), or null when the site did not say. */
  async function streetHolds(owner) {
    const view = yardView(await askAhead(owner), 'street');
    if (!view) return null;
    return homeYardFeatures({
      animals: view.animals,
      rocks: view.stock.rocks,
      nodes: view.stock.nodes,
      patches: view.patches.map(({ plot: saved }) => {
        const plot = JSON.parse(JSON.stringify(saved));
        growIfReady(plot, Date.now());
        return { kind: plot.kind, tree: plot.stage === 'tree' ? plot.tree?.classId || '' : '' };
      }),
      gardens: normalizeCultivationState(view.cult).items.filter((i) => !i.depleted).map((i) => cultivationDef(i.protoClass)).filter((d) => d?.kind === 'garden'),
    });
  }

  /** The site's answer for a visit: the one the card asked for, when it came a moment ago, else a new one. */
  async function visitAnswer(owner, place) {
    const asked = place === 'street' && ahead?.owner === owner && Date.now() - ahead.at <= AHEAD_MS ? ahead.answer : null;
    if (asked) ahead = null;
    return (asked && (await asked.catch(() => null))) || site.yard(owner, place);
  }

  async function loadVisit(tsid) {
    const scene = readVisitScene(tsid);
    const place = visitPlace(scene);
    if (!place || loading === tsid) return;
    if ((refusedUntil.get(tsid) || 0) > Date.now()) return;
    loading = tsid;
    try {
      const view = yardView(await visitAnswer(scene.owner, place), place);
      if (view && engine.streetTsid === tsid) draw(view, tsid, view.name || 'someone');
    } catch (err) {
      // G1018: not let in (or no back yard to show): asked again in a while, not every tick.
      if (place !== 'street') refusedUntil.set(tsid, Date.now() + OWN_FETCH_MS);
      console.warn('[yard]', err?.message || err);
    } finally {
      loading = '';
    }
  }

  /** The site's word on the yard: every copy as the site has it now. */
  async function refreshVisit() {
    if (!visit) return;
    const tsid = visit.tsid;
    // G944: what my own verbs changed goes to the site before the site's copy replaces mine.
    scan();
    // W147: an animal is saying goodbye: the site's view has it no more, and the copy lets it finish.
    const wait = (visit.goodbyeUntil || 0) - Date.now();
    if (wait > 0) {
      clearTimeout(goodbyeTimer);
      goodbyeTimer = setTimeout(() => refreshVisit(), wait + 100);
      return;
    }
    try {
      const view = yardView(await site.yard(visit.owner, visit.place), visit.place);
      if (!view || !visit || visit.tsid !== tsid) return;
      // G944 (M1, M4): the owner added or took away a rock, node, Patch or animal since: the visit's
      // scene is built again (neighbours-mp-feature), which draws this yard afresh.
      if (yardIdsKey(view) !== visit.idsKey) {
        if (engine.query?.('homeVisitRebuild', engine)) return;
      }
      visit.view = view;
      for (const row of view.stock.rocks) {
        const r = visit.rocks.get(row.id);
        if (!r) continue;
        Object.assign(r.rock, visitorRock(row));
        engine.refreshRock?.(r.target);
      }
      for (const row of view.stock.nodes) {
        const n = visit.nodes.get(row.id);
        if (!n?.node) continue;
        Object.assign(n.node, visitorNode(row, view.mine, getGameDayKey()));
        n.refresh?.();
      }
      for (const p of view.patches) {
        const plot = JSON.parse(JSON.stringify(p.plot));
        growIfReady(plot, Date.now());
        // Report #200: a Patch that is a tree now (or no longer one) is drawn again, as on arrival.
        const drawn = visit.plots.get(p.key) || visit.trees.get(p.key);
        if (drawn && kindChanged(drawn, plot)) {
          redrawPatch(drawn, plot);
          continue;
        }
        const e = visit.plots.get(p.key);
        if (e) {
          Object.assign(e.plot, plot);
          redrawPlot(e);
        }
        const tr = visit.trees.get(p.key);
        const fresh = tr ? visitorTreeState(plot, p.key, view.mine, Date.now(), view.at) : null;
        if (tr && fresh) {
          Object.assign(tr.state, fresh);
          tr.snap = treeSnapshot(tr.state);
          tr.day = gameDayStart();
          tr.target.subtitle = treeSubtitle(tr.classId, tr.state);
        }
      }
      for (const row of view.animals) {
        const a = visit.animals.get(row.id);
        if (!a) continue;
        const fresh = visitorAnimalState(row, view.mine);
        if (!fresh.userName) delete a.state.userName;
        Object.assign(a.state, fresh);
        // A stick placed or taken up since: the walk follows (ticket 99).
        a.walk.homeX = row.homeX ?? row.x;
        a.walk.stick = stickForClass(view.sticks, row.classId);
        a.snap = animalUses(a.classId, a.state);
        a.target.label = namedAnimalLabel(a.classId, a.state);
        a.target.subtitle = animalStatusLabel(a.classId, a.state);
        engine.refreshVerbMenu?.(a.target);
      }
      // A stick or a machine set down or taken up since stands, or is gone, here too.
      if (yardFixturesKey(yardFixtureRows(view)) !== visit.fixturesKey) {
        drawFixtures(view);
        publish();
      }
    } catch (err) {
      console.warn('[yard]', err?.message || err);
    }
  }

  /**
   * W147: a visited animal at the end of its life: how it leaves this copy when its puff is done
   * (animal-husbandry-feature ascendNow, sharedCreatureGone). Null when it is not one of the visit's.
   */
  let goodbyeTimer = null;
  function animalLeaves(target, ms) {
    const v = visit;
    const a = [...(v?.animals.values() || [])].find((row) => row.target === target);
    if (!a) return null;
    v.goodbyeUntil = Date.now() + ms + 300;
    return () => {
      if (visit !== v || v.animals.get(a.id) !== a) return;
      v.animals.delete(a.id);
      v.view.animals = v.view.animals.filter((row) => row.id !== a.id);
      v.idsKey = yardIdsKey(v.view);
      engine.unregister?.(a.target);
      if (a.sprite && !a.sprite.destroyed) a.sprite.visible = false;
      publish();
    };
  }

  /** The things a site's view names (drawn from one, another key: something new or gone). */
  function yardIdsKey(view) {
    const ids = (rows, f) => rows.map(f).map(String).sort().join(',');
    return [ids(view.stock.rocks, (r) => r.id), ids(view.stock.nodes, (r) => r.id), ids(view.patches, (p) => p.key), ids(view.animals, (a) => a.id)].join('|');
  }

  function redrawPlot(e) {
    if (e.sprite && !e.sprite.destroyed) e.sprite.texture = textureFromUrl(plotArtPath(e.plot));
    e.target.label = plotLabel(e.plot);
    e.target.subtitle = plotStatusLabel(e.plot, Date.now());
  }

  // —— Sending acts ——

  function send(kind, id, verb) {
    if (!visit) return;
    if (client.state !== 'online') {
      notice(offlineLine(client));
      refreshVisit();
      return;
    }
    req += 1;
    sent.set(req, { owner: visit.owner, kind, id, verb });
    client.send('home_yard', { req, owner: visit.owner, kind, id: wireId(id), verb });
    last = `sent:${kind}:${id}:${verb}`;
    publish();
  }

  /**
   * A tree's or animal's copy changed by something other than a verb the site said yes to: what
   * changed goes to the server. The verbs themselves ask first (askYard) and mark their copy as sent.
   */
  function scan() {
    if (!visit) return;
    for (const tr of visit.trees.values()) {
      const now = treeSnapshot(tr.state);
      for (const verb of treeActs(tr.snap, now)) send('tree', tr.key, verb);
      tr.snap = now;
    }
    for (const a of visit.animals.values()) {
      const now = animalUses(a.classId, a.state);
      for (const verb of animalActs(a.snap, now)) send('animal', a.id, verb);
      a.snap = now;
    }
  }

  // —— A visitor's tree, animal and Patch verbs ask first ——

  /** The verb the site said yes to, running now on its copy ({ target, verbId, roll }). */
  let yardGrant = null;

  /** A verb's first draw, its success roll (js/buffs.js buffedRandom: Max Luck draws 0). */
  function drawRoll() {
    return engine.activeBuffIds?.().includes('max_luck') ? 0 : Math.random();
  }

  /**
   * The visitor's own side of a tree's or animal's verb, as the game's verb checks it (js/trant-care.js
   * quoteTrantCare, js/trants.js canHarvestTrant through street-objects treeReady, js/woodcutting.js
   * quoteWoodTreeHarvest, js/animal-kinship.js quoteAnimalKinship, a Piggy not in the mood): { ok, rate },
   * rate the success roll's percent (100: none to miss).
   */
  function yardVerbQuote(target, base) {
    const s = target.state;
    const classId = target.classId;
    const ctx = { pc: engine.pc, inv: engine.inv, tools: engine.toolState, learned: engine.learnedSkills || [], upgrades: engine.pc?.imaginationUpgrades || [] };
    if (target.yardVisit.kind === 'tree') {
      if (base === 'pet' || base === 'water') {
        const q = quoteTrantCare(s, classId, base, ctx);
        return { ok: q.ok === true, rate: Number(q.profile?.successRate ?? 100) };
      }
      if (base !== 'harvest') return { ok: false };
      // A trant's fruit is the site's call (it may know of more than the copy shows); my harvests today are mine.
      const ok = classId === 'wood_tree' ? quoteWoodTreeHarvest(s, engine.inv, engine.pc, engine.toolState).ok === true : treeReady(s, classId, 'harvest', ctx);
      return { ok, rate: 100 };
    }
    if (classId === 'npc_butterfly' && base === 'sing_to') {
      const achievements = engine.unlockedAchievements || engine.badgesUnlocked || engine.achieveState?.unlocked || engine.achieveState?.earned || [];
      const gate = singToVerbState(s, { achievements, energy: engine.pc?.energy, dayKey: getGameDayKey() });
      return { ok: gate?.enabled === true, rate: 100 };
    }
    const q = quoteAnimalKinship(s, classId, base, ctx);
    if (q.ok !== true || (classId === 'npc_piggy' && base === 'nibble' && piggyNibbleRefusal(s))) return { ok: false };
    return { ok: true, rate: Number(q.profile?.successRate ?? 100) };
  }

  /** An ask for this thing is still waiting on the site. */
  function asking(kind, id) {
    for (const a of sent.values()) if ((a.yard || a.plot || a.stock || a.plant) && a.kind === kind && a.id === id) return true;
    return false;
  }

  function askingTarget(target) {
    const v = target?.yardVisit;
    return Boolean(visit && v && asking(v.kind, v.id));
  }

  function refusedNow(target, verbId) {
    const v = target?.yardVisit;
    if (!visit || !v) return null;
    const base = String(verbId || '').split(':')[0];
    if (String(verbId || '').startsWith('questverb_')) return null;
    if (v.kind === 'animal' && (LOCAL_ANIMAL_VERBS[target.classId] || []).includes(base)) return null;
    if ((v.kind === 'tree' || v.kind === 'animal') && !allowedVerbs(v.kind, target.classId).includes(base)) return null;
    if (v.kind === 'rock' && base !== 'mine') return null;
    if (asking(v.kind, v.id)) return STOCK_TEXT_BUSY;
    return null;
  }

  /**
   * game.js executeVerb, after the verb's swing played: a tree's or animal's verb on a visit asks the
   * site first (true: asked, or refused for now), null when the game's own verb runs now (a talk, a
   * refusal of my own side, a missed success roll, or the site's yes landing).
   */
  function askYard(target, verbId) {
    const v = target?.yardVisit;
    if (!visit || !v || (v.kind !== 'tree' && v.kind !== 'animal')) return null;
    if (yardGrant && yardGrant.target === target && yardGrant.verbId === verbId) return null;
    const e = v.kind === 'tree' ? visit.trees.get(v.id) : visit.animals.get(v.id);
    if (!e || e.target !== target) return null;
    if (v.kind === 'tree') turnTreeDay(e);
    const base = String(verbId || '').split(':')[0];
    const quote = yardVerbQuote(target, base);
    if (!quote.ok) return null;
    const roll = drawRoll();
    if (quote.rate < 100 && roll * 100 >= quote.rate) {
      // A missed roll is the visitor's alone (finishSkillPackage: no cost, nothing on the thing): it runs here.
      const miss = { target, verbId, roll };
      yardGrant = miss;
      queueMicrotask(() => {
        if (yardGrant === miss) yardGrant = null;
      });
      return null;
    }
    if (client.state !== 'online') {
      notice(offlineLine(client));
      return true;
    }
    if (asking(v.kind, v.id)) {
      notice(STOCK_TEXT_BUSY, 1600);
      return true;
    }
    req += 1;
    sent.set(req, { owner: visit.owner, kind: v.kind, id: v.id, verb: base, yard: true, target, verbId, roll, at: Date.now() });
    client.send('home_yard', { req, owner: visit.owner, kind: v.kind, id: wireId(v.id), verb: base });
    last = `sent:${v.kind}:${v.id}:${base}`;
    engine.refreshVerbMenu?.(target);
    publish();
    return true;
  }

  /** The site said yes: the game's own verb runs on the copy, with the roll drawn before asking, and pays. */
  function runYardGranted(ask, msg) {
    if (!visit || Number(msg.owner) !== visit.owner) return;
    const e = ask.kind === 'tree' ? visit.trees.get(ask.id) : visit.animals.get(ask.id);
    if (!e || e.target !== ask.target) return;
    const took = Math.max(0, Math.floor(Number(msg.act?.took) || 0));
    // The fruit the site picked from: never a refusal here for a copy that showed less.
    if (ask.kind === 'tree' && ask.verb === 'harvest' && e.classId !== 'wood_tree' && took > 0) e.state.fruitCount = Math.max(Number(e.state.fruitCount) || 0, took);
    yardGrant = { target: e.target, verbId: ask.verbId, roll: ask.roll, ascend: msg.act?.what === 'ascend' };
    try {
      engine.executeVerb?.(e.target, ask.verbId, { animated: true });
    } finally {
      yardGrant = null;
    }
    // The site has it already: the copy's marks and uses are not sent again.
    e.snap = ask.kind === 'tree' ? treeSnapshot(e.state) : animalUses(e.classId, e.state);
  }

  // —— A Patch's verbs on a visit (js/patches.js, as features/patches-feature.js runs them) ——

  function plotCtx() {
    return {
      inv: engine.inv,
      pc: engine.pc,
      skills: engine.learnedSkills,
      upgrades: engine.pc?.imaginationUpgrades || [],
      buffs: engine.activeBuffIds?.() || [],
      toolState: engine.toolState,
      // patch.js canPlant: any bean grows on a home street ("everything is ok in new POLs").
      hubId: 'home',
      now: Date.now(),
      owner: false,
    };
  }

  function plotOf(target) {
    if (!visit || target?.yardVisit?.kind !== 'plot') return null;
    return visit.plots.get(target.yardVisit.id) || null;
  }

  function verbsFor(target) {
    if (visit && target?.yardFixture) return yardFixtureVerbs(target.yardFixture);
    const e = plotOf(target);
    if (!e) return [];
    const ok = placePlotVerbs(visit.place);
    return plotVerbs(e.plot, plotCtx())
      .filter((v) => ok.includes(v.id.split(':')[0]))
      .map((v) => ({ id: v.id, label: v.label, enabled: v.enabled, tooltip: v.tooltip, reason: v.reason, energy: v.energy || 0, durationMs: v.enabled ? v.durationMs || 0 : 0 }));
  }

  /** A deep copy for a trial run (null when it cannot be copied). */
  function trialCopy(v) {
    try {
      return v == null ? v : JSON.parse(JSON.stringify(v));
    } catch {
      return undefined;
    }
  }

  /**
   * A Patch's tend, dig or Seedling pet asks the site first (yard1205). It runs first on copies of the
   * Patch, pack and stats with the page's draws: a refusal of my own side or a missed tend roll
   * (patch.js 727-733) runs here alone with those draws; anything else is asked, and on the site's
   * yes runs with the same draws and pays.
   */
  function runVerb(target, verbId) {
    const e = plotOf(target);
    if (!e) return false;
    if (!placePlotVerbs(visit.place).includes(String(verbId).split(':')[0])) return notMine();
    if (String(verbId).startsWith('plant:')) return askPlant(e, verbId);
    const draws = [];
    const trial = { plot: trialCopy(e.plot), inv: trialCopy(engine.inv), pc: trialCopy(engine.pc), toolState: trialCopy(engine.toolState) };
    const copied = Object.values(trial).every((v) => v !== undefined);
    const probe = copied ? performPlotVerb(trial.plot, verbId, { ...plotCtx(), ...trial, rng: () => { const r = drawRoll(); draws.push(r); return r; } }) : { ok: true };
    if (!probe.ok) return landPlot(e, verbId, draws);
    if (client.state !== 'online') {
      notice(offlineLine(client));
      return true;
    }
    if (asking('plot', e.key)) {
      notice(STOCK_TEXT_BUSY, 1600);
      return true;
    }
    req += 1;
    sent.set(req, { owner: visit.owner, kind: 'plot', id: e.key, verb: verbId, plot: true, verbId, draws, at: Date.now() });
    client.send('home_yard', { req, owner: visit.owner, kind: 'plot', id: wireId(e.key), verb: verbId });
    last = `sent:plot:${e.key}:${verbId}`;
    publish();
    return true;
  }

  /** A Patch verb runs on the copy with the draws it was decided on (the site's yes, or my own refusal). */
  function landPlot(e, verbId, draws = []) {
    let i = 0;
    const result = performPlotVerb(e.plot, verbId, { ...plotCtx(), rng: () => (i < draws.length ? draws[i++] : drawRoll()) });
    const x = e.sprite?.x ?? 0;
    const y = e.sprite?.y ?? patchY(e.x);
    if (!result.ok) {
      notice(result.msg, 2400);
      return true;
    }
    if (result.toolUse?.broke) notice(result.toolUse.msg, 3600);
    engine.pushActivity?.(result.activity);
    const p = engine.player;
    if (p && result.costs?.energy) engine.floatText?.(p.x, p.y - 70, `-${result.costs.energy} energy`, 0xff8888);
    if (p && result.costs?.mood) engine.floatText?.(p.x + 20, p.y - 90, `+${result.costs.mood} mood`, 0xffe066);
    if (p && result.costs?.xp) engine.floatText?.(p.x - 20, p.y - 90, `+${result.costs.xp} iMG`, 0xb388ff);
    for (const row of result.counters || []) engine.achievement?.(row.counter, row.amount);
    if (verbId !== 'pet') engine.playSound?.(verbId === 'dig' ? 'SHOVEL' : 'HOE', { volume: 0.6, jitter: 0.05 });
    engine.refreshPack?.();
    flyOrFloat(engine, (result.outputs || []).map((out) => [out.classTsid, out.qty]), { x, y }, (id, n, k) => engine.floatText?.(x, y - 60 - k * 18, itemGain(id, n), 0xfff4d6));
    // Report #200: the third pet past its least time grew the Seedling (performPlotVerb growTree): the tree is drawn, with its verbs.
    if (e.plot.stage === 'tree') redrawPatch(e, e.plot);
    else redrawPlot(e);
    engine.save?.();
    return true;
  }

  /**
   * HOMES2: planting your bean in their Patch asks the site first (the bean
   * leaves your ledger there, once); on its yes the copy becomes your
   * Seedling (js/patches.js plant, on a scratch pack: the bean leaves your
   * own pack through the receipt).
   */
  function askPlant(e, verbId) {
    const bean = String(verbId).slice(6);
    if (countItem(engine.inv, bean) < 1) return true;
    if (client.state !== 'online') {
      notice(offlineLine(client));
      return true;
    }
    for (const a of sent.values()) if (a.plant) return true;
    req += 1;
    const ask = { owner: visit.owner, kind: 'plot', id: e.key, verb: 'plant', plant: bean, verbId, at: Date.now() };
    sent.set(req, ask);
    const n = req;
    const wire = wireId(e.key);
    const go = () => {
      if (sent.get(n) !== ask) return;
      client.send('home_yard', { req: n, owner: ask.owner, kind: 'plot', id: wire, verb: 'plant', what: bean });
    };
    // The ledger counts what the last save held: write it first, then ask.
    const f = saveStore?.flush?.();
    if (f?.then) f.then(go, go);
    else go();
    last = `sent:plot:${e.key}:plant`;
    publish();
    return true;
  }

  /** A settled move of the site's (a planting's bean), once (the trade slice's applied list). */
  function applySpend(r) {
    if (!r?.op || engine.query?.('ledgerReceipt', String(r.op), engine) === false) return false;
    for (const row of Array.isArray(r.gave?.items) ? r.gave.items : []) {
      const c = String(row?.c || '');
      const n = Math.max(0, Math.floor(Number(row?.n) || 0));
      if (c && n) removeItem(engine.inv, c, Math.min(n, countItem(engine.inv, c)));
    }
    engine.refreshPack?.();
    return true;
  }

  function planted(ask, msg) {
    applySpend(msg.receipt);
    const e = visit?.plots.get(ask.id);
    if (!e) return;
    const result = performPlotVerb(e.plot, ask.verbId, { ...plotCtx(), inv: { [ask.plant]: 1 } });
    if (!result.ok) return;
    engine.pushActivity?.(result.activity);
    for (const row of result.counters || []) engine.achievement?.(row.counter, row.amount);
    engine.playSound?.('HOE', { volume: 0.6, jitter: 0.05 });
    redrawPlot(e);
    engine.save?.();
  }

  // —— The server's answers ——

  function countNeighborTend(ask) {
    if (!ask || !(ask.yard || ask.plot || ask.plant || ask.stock)) return;
    const owner = Number(ask.owner) || 0;
    if (!owner || owner === me()) return;
    engine.achievement?.(NEIGHBOUR_COUNTERS.tended, 1);
  }

  client.on('msg:home_yard_done', (msg) => {
    const ask = sent.get(Number(msg.req));
    sent.delete(Number(msg.req));
    if (ask?.plant) {
      if (msg.status === 'settled') {
        sentOk += 1;
        last = `ok:plot:${ask.id}:plant`;
        planted(ask, msg);
        countNeighborTend(ask);
      } else {
        last = `no:plot:${ask.id}:plant:${msg.why || ''}`;
        notice(msg.text || T.failed);
        engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
        refreshVisit();
      }
      publish();
      return;
    }
    if (ask?.stock && visit && Number(msg.owner) === visit.owner && engine.streetTsid === visit.tsid) {
      if (msg.status === 'settled') {
        sentOk += 1;
        last = `ok:${ask.kind}:${ask.id}:${ask.verb}:${Number(msg.added) || 0}:${Number(msg.act?.took) || 0}`;
        if (ask.optimistic) {
          setLeft(ask.kind, ask.id, msg.act?.left, Number(msg.act?.at) || Date.now());
        } else {
          runGranted(ask, msg);
        }
        countNeighborTend(ask);
        if (Number(msg.added) > 0 && ask.target?.sprite) engine.floatText?.(ask.target.sprite.x, ask.target.sprite.y - 130, T.pool(Number(msg.added)), 0xb388ff);
      } else {
        last = `no:${ask.kind}:${ask.id}:${ask.verb}:${msg.why || ''}`;
        if (ask.optimistic && ask.gained > 0) {
          removeItem(engine.inv, 'jellisac_clump', ask.gained);
          engine.refreshPack?.();
          engine.save?.();
        }
        notice(msg.text || T.failed);
        engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
        refreshVisit();
      }
      publish();
      return;
    }
    if (msg.status === 'settled') {
      sentOk += 1;
      last = `ok:${ask?.kind}:${ask?.id}:${ask?.verb}:${Number(msg.added) || 0}`;
      // yard1205: the verb asked first runs now, and pays; the site's word on the copy follows.
      if (ask?.yard) {
        runYardGranted(ask, msg);
        countNeighborTend(ask);
      } else if (ask?.plot && visit && Number(msg.owner) === visit.owner) {
        const pe = visit.plots.get(ask.id);
        if (pe) landPlot(pe, ask.verbId, ask.draws);
        countNeighborTend(ask);
      }
      const e = visit && ask ? (visit.plots.get(ask.id) || visit.trees.get(ask.id) || visit.animals.get(ask.id)) : null;
      if (e?.sprite && !e.sprite.destroyed && Number(msg.added) > 0) engine.floatText?.(e.sprite.x, e.sprite.y - 120, T.pool(Number(msg.added)), 0xb388ff);
    } else {
      last = `no:${ask?.kind}:${ask?.id}:${ask?.verb}:${msg.why || ''}`;
      // The verb never ran, so nothing was paid. "away": the server has the visitor off this street (a
      // pass run out): back on it, no line, as the act can be done again in a moment; any other refusal
      // says why, with the source's refusal sound.
      if (msg.why === 'away' && engine.query?.('neighboursRejoin', Number(msg.owner) || ask?.owner, engine)) engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
      else {
        notice(msg.text || T.failed);
        if (ask?.yard || ask?.plot) engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
      }
      refreshVisit();
    }
    if (ask?.target) engine.refreshVerbMenu?.(ask.target);
    publish();
  });

  client.on('msg:home_yard_acted', (msg) => {
    const act = normalizeYardActs([{ ...msg.act, from: msg.from }])[0];
    if (!act) return;
    if (Number(msg.owner) === me()) {
      applyOwn([act]);
      return;
    }
    // Someone else's act on the yard I am visiting: my copy follows (G1018: the back yard's on the back yard's).
    if (!visit || Number(msg.owner) !== visit.owner || (act.place || 'street') !== visit.place) return;
    if (act.kind === 'rock' || act.kind === 'node') {
      if (Number(msg.from?.id) !== me()) setLeft(act.kind, act.target, act.left, act.at);
      publish();
      return;
    }
    const plots = {};
    for (const [k, e] of visit.plots) plots[k] = e.plot;
    // The copy's marks are on its own game day (tr.day): an act on it today keeps mine (resetAt 0 wiped them).
    for (const [k, tr] of visit.trees) plots[k] = { stage: 'tree', tree: { classId: tr.classId, state: tr.state, resetAt: tr.day } };
    const rows = [...visit.animals.values()].map((a) => ({ id: a.id, classId: a.classId, state: a.state }));
    // Another visitor's harvest is not mine: only their fruit leaves my copy.
    const changed = applyYardAct({ plots, animals: rows }, act);
    if (!changed) return;
    const pe = visit.plots.get(act.target);
    if (pe) {
      // Report #200: their third pet (or the tree they tended) grew it here too.
      growIfReady(pe.plot, Date.now());
      if (pe.plot.stage === 'tree') redrawPatch(pe, pe.plot);
      else redrawPlot(pe);
    }
    const tr = visit.trees.get(act.target);
    if (tr) {
      tr.day = Math.max(tr.day, Number(plots[act.target]?.tree?.resetAt) || 0);
      tr.snap = treeSnapshot(tr.state);
      tr.target.subtitle = treeSubtitle(tr.classId, tr.state);
    }
    const a = visit.animals.get(act.target);
    // W147: someone's last squeeze or milking of it: it says goodbye here too.
    if (a && changed.ascended) {
      engine.query?.('animalSaysGoodbye', a.target, engine);
      return;
    }
    if (a) a.target.subtitle = animalStatusLabel(a.classId, a.state);
    // G944 (M41): someone else is at this animal: it stands still here too.
    if (a && Number(msg.from?.id) !== me()) holdYardWalk(a.drive, a.classId);
  });

  // G944 (M1, M4): the owner changed their yard (or their home: the yard is read with it); my copy reads the site again.
  client.on('msg:home_refresh', (msg) => {
    if (!visit || Number(msg.owner) !== visit.owner) return;
    if (msg.what === 'yard' || msg.what === 'home') refreshVisit();
  });

  // —— My own home: what visitors did ——

  /**
   * My home's slots the acts land on: the home street's, or (G1018) the back yard's (RH_HOME_INT: its
   * Patches, and #1258 the house's herd), or (#1258) the treehouse's or the apartment's (#1820, W148: with
   * their Patches).
   */
  function ownSlots(place = 'street') {
    const tsid = placeStreet(place);
    const patches = engine.streetSlot?.('patches', tsid) || {};
    if (!patches.plots || typeof patches.plots !== 'object') patches.plots = {};
    const husbandry = engine.streetSlot?.('animal-husbandry', tsid) || {};
    return { plots: patches.plots, animals: Array.isArray(husbandry.animals) ? husbandry.animals : [] };
  }

  function stockEntry(kind, id) {
    if (kind === 'rock') return visit?.rocks.get(id) || null;
    if (kind === 'node') return visit?.nodes.get(id) || null;
    return null;
  }

  /** I am at home on my street (place 'yard': in my house, with its back yard; #1258 'treehouse', 'apartment': there). */
  function onMyStreet(place = 'street') {
    const home = engine.homeContext?.() || {};
    return Boolean(home.inHome) && placeKey(engine.streetTsid) === placeKey(placeStreet(place));
  }

  /** Applies acts to my home once each, tells me, and saves the ids the site drops. */
  function applyOwn(acts) {
    const fresh = acts.filter((a) => !applied.includes(a.id));
    if (!fresh.length) return 0;
    for (const act of fresh) {
      // G1018: an act in my back yard lands on its own slots (RH_HOME_INT) and cultivations.
      // #1258: one on an animal in my treehouse or apartment on that place's herd; #1820, W148: on a
      // tree in either on that place's Patches.
      const place = act.place || 'street';
      const here = onMyStreet(place);
      if (act.kind === 'rock' || act.kind === 'node') {
        applyOwnStock(act, here);
        continue;
      }
      const changed = applyYardAct(ownSlots(place), act);
      appliedCount += 1;
      last = `applied:${act.kind}:${act.target}:${act.verb}`;
      if (!changed) continue;
      const line = changed.ascended ? T.ascended(act.from.name, act.verb, changed.what, changed.row.state?.userName || '')
        : changed.planted ? T.planted(act.from.name, changed.planted) : T.acted(act.from.name, act.verb, changed.what);
      lastLine = line;
      engine.pushActivity?.(line);
      if (!here) continue;
      notice(line, 3600);
      if (changed.grew) {
        // Report #200: a visitor tended the tree my petted Seedling grew into before my tick grew it here.
        patchesFeature.rebuildPlot?.(engine, act.target);
      } else if (changed.kind === 'plot') {
        const e = patchesFeature.entityByKey?.(act.target);
        if (e?.sprite && !e.sprite.destroyed && e.plot === changed.plot) {
          e.sprite.texture = textureFromUrl(plotArtPath(e.plot));
          if (e.target) {
            e.target.label = plotLabel(e.plot);
            e.target.subtitle = plotStatusLabel(e.plot, Date.now());
          }
        }
      } else if (changed.kind === 'animal') {
        const t = (engine.interactables || []).find((it) => it.husbandryAnimal === act.target);
        if (t && changed.ascended) {
          engine.query?.('animalSaysGoodbye', t, engine);
          continue;
        }
        if (t) t.subtitle = animalStatusLabel(changed.row.classId, changed.row.state);
        // G944 (M41): the visitor is at it: my page holds its walk too.
        holdYardAnimal(act.target);
      }
    }
    applied = keepApplied(applied, fresh.map((a) => a.id));
    engine.save?.();
    saveStore?.flush?.().catch?.(() => {});
    dropLanded();
    publish();
    return fresh.length;
  }

  /**
   * R3: the site drops an applied act only when GET homes/yard finds it in the stored save, and that
   * GET ran only on load and on coming home. Acts pushed while I play (home_yard_acted) stayed in the
   * table, and past YARD_APPLIED_KEEP of them in one session the oldest fell off the save's list while
   * still waiting there: the next load applied them again. Once the save holding them has landed, ask
   * once (the answer's acts are already applied: nothing runs twice).
   */
  let dropTimer = null;
  function dropLanded() {
    if (dropTimer) return;
    dropTimer = setTimeout(async () => {
      try {
        if (await savedThrough(saveStore)) await loadOwn();
      } catch { /* the next act or load asks again */ } finally {
        dropTimer = null;
      }
    }, DROP_AFTER_MS);
    dropTimer?.unref?.();
  }

  function ownCultFor(place = 'street') {
    const hs = homesFeature._state?.();
    if (!hs) return null;
    if (place === 'street') return hs.cult;
    if (place === 'yard') return hs.backCult;
    const [kind, roomStr] = String(place).split(':', 2);
    const room = roomStr ? Number(roomStr) || 0 : 0;
    const parts = hs.roomParts?.(kind, room);
    if (kind === 'apartment') return parts?.bog || parts?.cult || null;
    return parts?.cult || null;
  }

  /** MPVISIT & #1851: a visitor's swing or harvest in my home: off my rock or node, and one use off its cultivation. */
  function applyOwnStock(act, here) {
    const place = act.place || (act.back === true ? 'yard' : 'street');
    const tsid = placeStreet(place);
    const cult = ownCultFor(place);
    const world = engine.streetWorld?.(tsid);
    const nodesSlot = engine.streetSlot?.('resource-nodes', tsid) || {};
    if (!nodesSlot.nodes || typeof nodesSlot.nodes !== 'object') nodesSlot.nodes = {};
    appliedCount += 1;
    last = `applied:${act.kind}:${act.target}:${act.verb}`;
    if (!cult || !world) return;
    const changed = applyStockAct({ rocks: world.rocks, nodes: nodesSlot.nodes, items: cult.items }, act);
    if (!changed) return;
    // G778 (#360): a home rock wears once when a swing mines it out (include/mining.js 388-389), as the
    // owner's own (homes-feature wearFromEvent); nodes wear from their harvests (wearFromNodes).
    if (changed.kind === 'rock' && changed.minedOut && changed.wearItem != null) {
      const wearYard = place === 'yard' ? 'back' : place;
      wearHomeCultivation(engine, changed.wearItem, 1, wearYard);
    }

    const line = STOCK_TEXT.acted(act.from.name, act.verb, changed.what);
    lastLine = line;
    engine.pushActivity?.(line);
    if (!here) return;
    notice(line, 3600);
    if (changed.kind === 'rock') {
      const t = (engine.interactables || []).find((it) => it.state?.rock === changed.rock);
      if (t) engine.refreshRock?.(t);
    } else {
      const row = (resourceNodesFeature.streetResourceNodes(engine) || []).find((r) => r.node === changed.node);
      row?.refresh?.();
    }
  }

  async function loadOwn() {
    if (ownBusy) return;
    ownBusy = true;
    ownAt = Date.now();
    try {
      applyOwn(normalizeYardActs((await site.waiting())?.acts));
    } catch (err) {
      console.warn('[yard]', err?.message || err);
    } finally {
      ownBusy = false;
    }
  }

  // —— Ticking ——

  /** Mined-out rocks reform on the copy; an ask with no answer is dropped. */
  function tickStock() {
    const wall = Date.now();
    for (const [r, a] of sent) {
      // R26 / R3: never less than the server's own worst case (hello's wait): the site can take ~16 s,
      // and an act it settles after the page gave up spent the day's use and paid nothing.
      if ((a.stock || a.plant || a.yard || a.plot) && wall - a.at > Math.max(ASK_MS, answerWaitMs(client))) {
        sent.delete(r);
        if (a.target) engine.refreshVerbMenu?.(a.target);
        notice(T.failed, 2400);
      }
    }
    if (!visit) return;
    // A copy's trant marks and my day harvests open again at the game day's turn, as the site's view would read them.
    for (const tr of visit.trees.values()) turnTreeDay(tr);
    // Report #200: a petted Seedling grows when its least time is up, as on the owner's own street (tickPlot).
    for (const e of [...visit.plots.values()]) if (growIfReady(e.plot, wall)) redrawPatch(e, e.plot);
    for (const r of visit.rocks.values()) {
      if (tickMineRock(r.rock, wall)) engine.refreshRock?.(r.target);
      else if (r.rock.depleted) r.target.subtitle = rockStatusLabel(r.rock);
    }
    publish();
  }

  function stepAnimals(dtMs) {
    if (!visit) return;
    const nowMs = Date.now();
    for (const a of visit.animals.values()) {
      const spr = a.sprite;
      if (!spr || spr.destroyed) continue;
      // The visitor at this one (its menu, a verb, its pet or squeeze playing) holds it alone. A
      // Chicken's idle state also plays once, and is no hold (js/chicken-idle-art.js).
      const chicken = a.classId === 'npc_chicken';
      const piggy = a.classId === 'npc_piggy';
      const acting = Boolean(engine.actingOn?.(a.target));
      const piggyIdle = piggy && Boolean(spr._piggyPathIdle);
      const oneShot = !spr.loop && !(chicken && showsChickenIdle(spr, engine.textures)) && !piggyIdle;
      // The one Chicken rule (R5, js/chicken-idles.js chickenStillPose): looks at the visitor, sits on an egg.
      const still = chicken ? chickenStillPose({ waitedOn: acting, incubating: Boolean(a.target?.state?.incubatingEgg) }) : null;
      const held = acting || oneShot || still != null;
      a.walk.worldW = engine.worldW;
      const at = followYardPath(spr, a.drive, {
        animal: a.walk,
        nowMs,
        dtMs,
        held,
        // #1258 / #1321: away from the street, the place's floors as the owner's page finds them, capped for walking animals.
        groundAt: visit.place === 'street'
          ? () => groundY()
          : (x, y) => (a.classId === 'npc_butterfly'
            ? surfaceAt(x, Number.isFinite(a.homeY) ? a.homeY : y)
            : animalFloorY(engine.platforms, x, y) ?? y),
      });
      if (chicken) {
        // The owner's page draws the same walk, so both see the same idle state at the same frame.
        if (!oneShot) yardChickenPose(engine.PIXI, engine.textures, spr, at, still);
      } else if (piggy) {
        // #1354: visitors see yard Piggies sniff and look at the screen in sync with the owner.
        const pose = at.moving ? 'walk' : (held ? 'stand' : (at.idle || 'stand'));
        if (oneShot || !engine.query?.('piggyPathPose', a.target, pose, engine)) {
          if (spr.loop) {
            if (at.moving && !spr.playing) spr.play?.();
            else if (!at.moving && spr.playing) spr.gotoAndStop?.(0);
          }
        }
      } else if (a.classId !== 'npc_butterfly' && spr.loop) {
        if (at.moving && !spr.playing) spr.play?.();
        else if (!at.moving && spr.playing) spr.gotoAndStop?.(0);
      }
    }
  }

  return {
    get visit() { return visit; },
    askStock,
    askingTarget,
    refusedNow,
    animalLeaves,
    grantFor(target, verbId) {
      // yard1205: a tree's or animal's verb the site said yes to (or my own missed roll): its roll, and
      // `yard` (a Wood Tree's care counts on the copy as it lands, game.js woodCareShared).
      if (yardGrant && yardGrant.target === target && yardGrant.verbId === verbId) return { roll: yardGrant.roll, yard: true, ...(yardGrant.ascend ? { ascend: true } : {}) };
      return grant && grant.target === target && grant.verbId === verbId ? { chunks: grant.chunks, help: grant.help || undefined } : null;
    },
    get applied() { return applied; },
    /**
     * #930: a visitor's open jar caught one of the hive's Fireflies (features/resource-nodes-feature.js
     * fireflyReachedJar): told to the site as each one goes in, which keeps the hive's count and the
     * jar's pay (the whistle itself is the visitor's own, firefly_jar.js verbs.open: no owner check).
     */
    nodeTaken(target, verb) {
      const v = target?.yardVisit;
      if (!visit || v?.kind !== 'node' || !visit.nodes.has(v.id)) return false;
      send('node', v.id, verb);
      return true;
    },
    verbsFor,
    runVerb,
    askYard,
    streetHolds,
    tick(dtMs, now) {
      const tsid = engine.streetTsid;
      const scene = readVisitScene(tsid);
      if (visit && visit.tsid !== tsid) clearVisit();
      if (!visit && visitPlace(scene)) loadVisit(tsid);
      stepAnimals(dtMs);
      if (now - scanAt >= SCAN_MS) {
        scanAt = now;
        scan();
        bindNodes();
        tickStock();
      }
      const home = Boolean(engine.homeContext?.()?.inHome);
      if ((home && !wasHome) || (!ownAt && engine.started)) loadOwn();
      else if (home && now - ownAt > OWN_FETCH_MS * 4) loadOwn();
      wasHome = home;
    },
    cleared() {
      // G944: the scene was cleared (left, or rebuilt in place for the owner's change): the next tick draws it again.
      clearVisit();
    },
    /** QA: run a verb on something drawn here ('plot:<key>', 'tree:<key>', 'animal:<id>'); no verb: the menu ids. */
    act(what, verbId) {
      const [kind, ...rest] = String(what).split(':');
      const id = rest.join(':');
      const e = stockEntry(kind, id) || (kind === 'plot' ? visit?.plots.get(id) : kind === 'tree' ? visit?.trees.get(id) : visit?.animals.get(id));
      if (!e?.target) return false;
      const verbs = engine.targetVerbs?.(e.target) || verbsFor(e.target);
      if (!verbId) return verbs.map((v) => `${v.id}${v.enabled === false ? '!' : ''}`);
      const row = verbs.find((v) => v.id === verbId);
      if (!row || row.enabled === false) return row?.reason || 'no such verb';
      return engine.beginVerb?.(e.target, row) !== false;
    },
    standNear(what) {
      const [kind, ...rest] = String(what).split(':');
      const id = rest.join(':');
      const e = stockEntry(kind, id) || (kind === 'plot' ? visit?.plots.get(id) : kind === 'tree' ? visit?.trees.get(id) : visit?.animals.get(id));
      const spr = e?.sprite || e?.target?.sprite;
      const p = engine.player;
      if (!p || !spr) return false;
      p.x = spr.x - 40;
      p.vx = 0;
      return true;
    },
    refresh: () => refreshVisit(),
    /** QA: send an act as the game would after a verb (the site and server decide). */
    qaSend: (kind, id, verb) => send(kind, id, verb),
    loadOwn: () => loadOwn(),
    state() {
      return {
        visit: visit ? { owner: visit.owner, place: visit.place, wall: visit.wall, plots: [...visit.plots.keys()], trees: [...visit.trees.keys()], animals: [...visit.animals.keys()] } : null,
        trees: visit ? Object.fromEntries([...visit.trees].map(([k, t]) => [k, treeSnapshot(t.state)])) : {},
        plots: visit ? Object.fromEntries([...visit.plots].map(([k, e]) => [k, e.plot.stage])) : {},
        animals: visit ? Object.fromEntries([...visit.animals].map(([k, a]) => [k, animalUses(a.classId, a.state)])) : {},
        // Ticket 99: where each animal is drawn now (the owner's page draws the same walk: canvas extraWalks).
        walks: visit ? Object.fromEntries([...visit.animals].map(([k, a]) => [k, { x: Math.round(a.sprite.x), y: Math.round(a.sprite.y), stick: Boolean(a.walk.stick) }])) : {},
        stock: visit ? stockView() : '',
        // The owner's placed sticks and yard machines drawn here: where each stands and the menu a visitor gets on it.
        fixtures: visit ? visit.fixtures.map((e) => ({ id: e.row.id, classTsid: e.row.classTsid, x: Math.round(e.sprite.x), y: Math.round(e.sprite.y), label: e.target.label, verbs: yardFixtureVerbs(e.row).map((v) => `${v.id}${v.enabled === false ? '!' : ''}`) })) : [],
        applied: applied.length,
        appliedCount,
        sentOk,
        last,
        lastLine,
      };
    },
  };
}

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  session = createSession(engine, client);
  // G738: a QA lever that moves the player and sends acts (js/qa-gate.js): online on a local host only.
  exposeQA('groddleYard', session);
  return session;
}

function visitTarget(target) {
  return target?.yardVisit && session?.visit ? target.yardVisit : null;
}

export const yardVerbsMpFeature = {
  id: YARD_VERBS_MP_ID,

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    ensure(engine)?.tick(dtMs, now);
  },

  onStreetClear() {
    session?.cleared();
  },

  verbsFor(target) {
    return session ? session.verbsFor(target) : [];
  },

  runVerb(target, verbId) {
    return session ? session.runVerb(target, verbId) : false;
  },

  /** A visited tree's or animal's menu: only what a visitor may do, greyed while waiting on the site (#2055). */
  decorateVerbs(target, verbs) {
    const v = visitTarget(target);
    if (!v) return null;
    if (v.kind === 'plot') {
      return session?.askingTarget?.(target) ? greyWaitingVerbs(verbs, () => true) : null;
    }
    let out;
    if (v.kind === 'rock') out = verbs.filter((row) => ['mine', 'talk_to'].includes(String(row.id || '').split(':')[0]));
    else if (v.kind === 'node') out = verbs;
    else {
      const ok = new Set(allowedVerbs(v.kind, target.classId));
      out = verbs.filter((row) => String(row.id || '').startsWith('questverb_') || ok.has(String(row.id || '').split(':')[0]));
    }
    if (session?.askingTarget?.(target)) {
      const waited = greyWaitingVerbs(out, (row) => {
        const base = String(row.id || '').split(':')[0];
        if (String(row.id || '').startsWith('questverb_')) return false;
        if (v.kind === 'rock') return base === 'mine';
        if (v.kind === 'animal' && (LOCAL_ANIMAL_VERBS[target.classId] || []).includes(base)) return false;
        return v.kind === 'node' || allowedVerbs(v.kind, target.classId).includes(base);
      });
      if (waited) return waited;
    }
    return out;
  },

  /** #2055: refuse a second bar on a visited tree/animal/plot/rock while an ask is waiting on the site. */
  verbRefusedNow(target, verbId) {
    return session ? session.refusedNow(target, verbId) : null;
  },

  /** Anything else on a visited tree or animal is its owner's. */
  runVerbOverride(target, verbId, engine) {
    const v = visitTarget(target);
    if (!v || v.kind === 'plot') return null;
    // #1452: quest verbs (e.g. Give a cubimal to) pass through to questVerbsFeature.
    if (String(verbId).startsWith('questverb_')) return null;
    // MPVISIT: a swing or a harvest asks the site first (null: the local rules answer, a talk_to or a refusal).
    if (v.kind === 'rock' || v.kind === 'node') return session.askStock(target, verbId);
    const base = String(verbId).split(':')[0];
    // #1449: local animal verbs (e.g. butter_up on a Chicken) run locally without a site round-trip.
    if (v.kind === 'animal' && (LOCAL_ANIMAL_VERBS[target.classId] || []).includes(base)) return null;
    if (allowedVerbs(v.kind, target.classId).includes(base)) {
      // yard1205: pet, water, harvest, nibble, massage, milk, squeeze and sing_to ask the site first.
      return session.askYard(target, verbId);
    }
    engine?.toast?.(T.notYours(session.visit.name), 2400);
    return true;
  },

  /** I1669: what stands on a player's home street, for the loading card on the way there (features/neighbours-mp-feature.js). */
  homeYardAhead(owner) {
    return session && Number(owner) > 0 ? session.streetHolds(Number(owner)) : null;
  },

  /** #930: a Firefly at a visited hive went into the visitor's jar (resource-nodes-feature). */
  yardNodeTaken(target, verb) {
    return session && visitTarget(target) ? session.nodeTaken(target, verb) : null;
  },

  /** W147: animal-husbandry-feature: how a visited animal leaves this copy, `ms` from now (null: not one). */
  visitAnimalLeaves(target, ms) {
    return visitTarget(target)?.kind === 'animal' ? session.animalLeaves(target, ms) : null;
  },

  /** game.js runVerb / resource-nodes verbContext: the site's chunks for the swing it just allowed. */
  sharedVerbGrant(target, verbId) {
    return session ? session.grantFor(target, verbId) : null;
  },

  save() {
    const list = session ? session.applied : savedApplied;
    return list.length ? { applied: list } : undefined;
  },

  restore(slice, engine) {
    savedApplied = engine?.mode === 'multiplayer' && Array.isArray(slice?.applied) ? slice.applied.filter((id) => typeof id === 'string') : [];
  },
};

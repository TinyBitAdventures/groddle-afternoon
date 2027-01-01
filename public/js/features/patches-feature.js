/**
 * Patches, Seedlings and trees grown from Seasoned Beans, as a feature module
 * (see js/feature-host.js). Rules live in js/patches.js.
 *
 * World: one shared-planner group per soil class from the ecology catalog's
 * `soil` map (build-street-ecology.mjs: 185 Patches, 8 Dark Patches and 5
 * dead trants on indexed streets). Each plot persists in
 * engine.streetSlot('patches').plots keyed `<classTsid>:<index>`.
 *
 * A plot is drawn as weedy / tended / dug soil, a Seedling, a dead tree, or a
 * grown tree. Grown trees register as ordinary `trant_*` / `wood_tree`
 * targets (no featureId), so the existing pet / water / harvest / talk verbs,
 * Watering Can and Hatchet animations, super harvests and badges all apply.
 * This feature keeps their state in the plot, grows them on the source
 * maturity cycles, refreshes them at the new day, and turns a Wood Tree
 * harvested down to maturity 0 back into a Patch.
 *
 * Art: recovered CC0 OGA patch/patch_dark clean, dirty, dug and seedling
 * states, the six dead trant rasters, and the Hoe (10x3, 86x58) and Shovel
 * (14x4, 65x82, 53 frames) tool animation sheets under assets/sprites/soil/, and
 * the High-Class Hoe's own (10x3, 89x55) when that is the hoe the tend uses.
 *
 * QA: ?autostart=1&fresh=1&patchdemo=1 puts a weedy Patch beside the player
 * with a Hoe, Shovel, Watering Can and Seasoned Beans in the pack.
 *   patchdemo=clean|seedling|dark|dead|tree picks the starting stage
 *   &patchgrowms=<ms> shortens the demo seedling's five-minute minimum
 *   &patchautoplay=1 tends, plants a Bean Tree Bean, pets it three times and
 *   waits for the tree (patchgrowms defaults to 3000 for autoplay)
 *   &patchreset=1 rebuilds the demo plot; with patchdemo=tree,
 *   &patchtree=trant_fruit|wood_tree|... and &patchmaturity=<n> pick the grown tree.
 * Canvas data: patchCount, patchStages, patchPositions, patchDemo, patchLastVerb,
 * patchTrees, patchToolAnimation.
 *
 * Adopted plots (tree-death-feature.js): a street tree that dies leaves its
 * dead tree (or, for a Wood Tree, a Patch) here as an extra plot keyed
 * `tree:<street tree index>`, with its spot in slot.adopted. From then on it
 * is an ordinary plot: clear, tend, plant, pet, grow. `adoptPlot` and
 * `killTree` are the hooks; trees grown here die through `killPlotTree`.
 *
 * Shared street Patches (G564, multiplayer, dark until a release turns it on):
 * on a street the realtime server shares, the plots come from
 * features/shared-patches-feature.js (engine.query('sharedPatchPlots')), never
 * from the save. The server grows them (no tickPlot here), its changes come
 * back through `sharedPlotsChanged`, and a soil verb asks the server first
 * (runSharedVerb runs it here on the server's go-ahead, with the page's own
 * draws). Targets carry `sharedPatch` (the plot key). Solo, homes and any
 * street the server doesn't share keep the save's own plots, as before.
 */

import { itemName as nameOfItem } from '../item-names.js?v=02574403';
import { ensureItem } from '../inventory.js?v=f2b875a0';
import { isItemFloor, platformYAt } from '../street-model.js?v=f049b36b';
import { SOIL_FOOTPRINT, SOIL_STEADY_FLOOR, getStreetEcologyCatalog, streetEcologyAliases } from '../street-ecology.js?v=70b96171';
import { trantStatusLabel } from '../trants.js?v=b9577da7';
import { loadTrantLook, trantLook } from '../trant-looks.js?v=0e71257e';
import { standOnFeet } from '../sprite-feet.js?v=c11b1587';
import { woodTreeStatusLabel } from '../woodcutting.js?v=a7a80c02';
import {
  GROWN_TREE_LABELS,
  SEASONED_BEANS,
  SOIL_ITEM_DEFS,
  canPlantBean,
  createPlot,
  killPlotTree,
  normalizePlot,
  performPlotVerb,
  plotArtPath,
  plotLabel,
  plotStatusLabel,
  plotVerbGains,
  plotVerbs,
  resetPlotDay,
  resolveTendPackage,
  resetPlotDayIfStale,
  soilSpawnClasses,
  soilSpritePaths,
  tickPlot,
} from '../patches.js?v=f28c55c6';
import { frameTexture, keepRetrying, loadKeptTexture, onArrives, textureFromUrl } from '../textures.js?v=11bd5173';
import { HOE_TOOLS, firstWorkingTool } from '../tools.js?v=b7d8e78e';
import { effectTokens } from '../notify.js?v=ad1a1b27';
import { slugsFromEffects } from '../speech-slugs.js?v=2fb98575';
import { plotSignature, replayRng } from '../shared-patches.js?v=9fde2f0f';
import { topUpMetabolic } from '../metabolics.js?v=48f784bf';
import { depthZ } from '../item-bands.js?v=ef8603a4';
import { flyOrFloat, plotFlies } from '../gather-flight.js?v=f5e753a5';

export const PATCHES_FEATURE_ID = 'patches';
export const SOIL_GROUP_PREFIX = 'soil:';

const TICK_MS = 500;
const WOOD_SHEET = Object.freeze({
  url: 'assets/sprites/wood_tree_maturity_6_variant_2_x6_1_png_1354833445.webp',
  fw: 88,
  fh: 138,
  count: 6,
});
const TOOL_SHEETS = Object.freeze({
  hoe: Object.freeze({ url: 'assets/sprites/soil/hoe-tool.webp', fw: 86, fh: 58, cols: 10, count: 30 }),
  // high_class_hoe.swf tool_animation (OGA high_class_hoe__x1_tool_animation, CC0): 890x165, 10x3.
  high_class_hoe: Object.freeze({ url: 'assets/sprites/soil/high-class-hoe-tool.webp', fw: 89, fh: 55, cols: 10, count: 30 }),
  shovel: Object.freeze({ url: 'assets/sprites/soil/shovel-tool.webp', fw: 65, fh: 82, cols: 14, count: 53 }),
  hatchet: Object.freeze({ url: 'assets/sprites/tools/hatchet-tool.webp', fw: 110, fh: 64, cols: 8, count: 38 }), // 38 of 40 cells hold art (G276, as game.js 0ca900a7)
});
const VERB_TOOL = Object.freeze({ tend: 'hoe', dig: 'shovel', clear: 'hatchet' });
const PLACEMENT_CLEARANCE = Object.freeze({ patch: 150, patch_dark: 150, patch_seedling: 150 });
const DEAD_CLEARANCE = 140;
const Z = Object.freeze({ soil: 15, tree: 16 });
/** Patch rasters carry a soft shadow under the mound; sink it into the ground line. */
const SOIL_ANCHOR_Y = 0.8;
const SEEDLING_ANCHOR_Y = 0.86;

// ---------------------------------------------------------------------------
// Pure helpers (tested in tests/patches-feature.test.js)
// ---------------------------------------------------------------------------

/** Soil counts for a street from the ecology catalog's top-level `soil` map. */
export function soilCountsForStreet(tsid, catalog = getStreetEcologyCatalog()) {
  for (const alias of streetEcologyAliases(tsid)) {
    if (catalog?.soil?.[alias]) return catalog.soil[alias];
  }
  return {};
}

/** opts.cap: false for a home yard's own Patches (soilSpawnClasses, #552). */
export function soilPlacementGroups(counts, opts = {}) {
  const tally = new Map();
  for (const classTsid of soilSpawnClasses(counts, opts)) tally.set(classTsid, (tally.get(classTsid) || 0) + 1);
  // G852: each plot on a level floor its footprint wide, never off a ledge end (street-ecology.js SOIL_STEADY_FLOOR).
  return [...tally.entries()].map(([classTsid, count]) => ({
    key: `${SOIL_GROUP_PREFIX}${classTsid}`,
    count,
    clearance: PLACEMENT_CLEARANCE[classTsid] || DEAD_CLEARANCE,
    footprint: SOIL_FOOTPRINT,
    steady: SOIL_STEADY_FLOOR,
  }));
}

export function soilSpawnPlan(counts, placement, opts = {}) {
  const plan = [];
  for (const group of soilPlacementGroups(counts, opts)) {
    const classTsid = group.key.slice(SOIL_GROUP_PREFIX.length);
    const points = (typeof placement === 'function' ? placement(group.key) : []) || [];
    points.slice(0, group.count).forEach((point, index) => {
      if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return;
      // A spot at one of several depths (the apartment balcony's, item-bands.js depthZ) keeps it.
      // #1078 (R57): a plot moved off the front art carries where it stood (`was`): one planted there stays there.
      plan.push({ key: `${classTsid}:${index}`, classTsid, x: point.x, y: point.y, ...(point.depth ? { depth: point.depth } : {}), ...(point.was ? { was: { x: point.was.x, y: point.was.y } } : {}) });
    });
  }
  return plan;
}

/**
 * Plots a dead street tree left behind (slot.adopted: key -> { x, y }).
 * `treeSpot(i)`, when given, is street tree i's planned spot this visit
 * (engine.placement('trees')[i]): a `tree:<i>` plot stands where its tree
 * stands, so it moves with the street's layout (lane PERCH moved trees off
 * branch stubs; a save from before keeps its plot but not the old perch), and
 * the saved spot is brought up to date. Spots are saved as the tree death
 * saves them: the tree's x, its feet (spot y + 2) less 4.
 */
export function adoptedPlan(slot, treeSpot = null) {
  const plan = [];
  for (const [key, spot] of Object.entries(slot?.adopted || {})) {
    const plot = normalizePlot(slot.plots?.[key]);
    if (!plot || !Number.isFinite(spot?.x) || !Number.isFinite(spot?.y)) continue;
    const at = followTreeSpot(key, spot, treeSpot);
    if (at !== spot) slot.adopted[key] = at;
    plan.push({ key, classTsid: plot.classTsid, x: at.x, y: at.y, adopted: true });
  }
  return plan;
}

/**
 * Where a `tree:<i>` plot stands: under street tree i's planned spot this visit
 * (`treeSpot(i)`, engine.placement('trees')[i]: its x, its feet (spot y + 2)
 * less 4, as tree death and the server's adopt place it), else `at` as given.
 * The save's own plots (adoptedPlan) and the server's shared ones (streetItems)
 * both follow it, so when the layout moves a tree (lane trees1202 moved 94 off
 * ledges, Austin 2026-12-02) its dead tree's Patch and whatever grows there
 * move with it. Returns `at` itself when nothing moved.
 */
export function followTreeSpot(key, at, treeSpot = null) {
  const m = /^tree:(\d+)$/.exec(String(key));
  const tree = m && typeof treeSpot === 'function' ? treeSpot(Number(m[1])) : null;
  if (!Number.isFinite(tree?.x) || !Number.isFinite(tree?.y)) return at;
  const x = Math.round(tree.x);
  const y = Math.round(tree.y - 2);
  return at && at.x === x && at.y === y ? at : { x, y };
}

/** #1078 (R57): the stages a player put there: a Seedling, a grown tree, or the dead tree it left. */
export const PLANTED_STAGES = Object.freeze(['seedling', 'tree', 'dead']);
const planted = (plot) => PLANTED_STAGES.includes(plot?.stage);

/**
 * #1078 (R57: never move what players own): the plan with a planted plot at its saved spot. A plot
 * moved off the front art carries where it stood (`was`, street-ecology.js reseatHiddenNodes); the
 * first time a save's street is laid out since (slot.soilFront unset), a plot planted there keeps
 * that spot in slot.kept, for as long as something grows in it (a cleared or withered plot moves).
 * Only unplanted plots move. A plot planted after the move is planted at the new spot.
 */
export function keepPlantedSpots(slot, plan) {
  if (!slot || typeof slot !== 'object') return plan;
  if (slot.soilFront !== 1) {
    for (const item of plan) {
      if (!item.was || !planted(normalizePlot(slot.plots?.[item.key]))) continue;
      slot.kept ||= {};
      slot.kept[item.key] = { x: item.was.x, y: item.was.y };
    }
    slot.soilFront = 1;
  }
  if (!slot.kept) return plan;
  const out = plan.map((item) => {
    const at = slot.kept[item.key];
    if (!at) return item;
    if (!planted(normalizePlot(slot.plots?.[item.key]))) {
      delete slot.kept[item.key];
      return item;
    }
    return { ...item, x: at.x, y: at.y };
  });
  if (!Object.keys(slot.kept).length) delete slot.kept;
  return out;
}

/** Reuse saved plots (whatever stage they reached) or create fresh ones. */
export function prepareStreetPlots(slot, plan, { tsid = '', hubId = null, now = Date.now() } = {}) {
  if (!slot.plots || typeof slot.plots !== 'object' || Array.isArray(slot.plots)) slot.plots = {};
  const out = [];
  for (const item of plan) {
    let plot = normalizePlot(slot.plots[item.key]);
    if (!plot) plot = createPlot(item.classTsid, { now, hubId, seed: `${tsid}:${item.key}` });
    slot.plots[item.key] = plot;
    out.push({ ...item, plot });
  }
  return out;
}

/** A grown tree's still holding all its fruit (#735: its own maturity's, js/trant-looks.js), for a tree drawn without its state. */
export function treeFrameUrl(classId, maturity) {
  return trantLook(classId, maturity).url;
}

/** Reports #545, #735: a grown tree's look, holding the fruit it holds (js/trant-looks.js, as street trees). */
function treeLook(tree) {
  return trantLook(tree.classId, tree.state.maturity, tree.state);
}

/** The demo pack: tools plus a spread of Seasoned Beans (one that will not grow here). */
export function patchDemoKit(variant = '1') {
  const items = { hoe: 1, shovel: 1, watering_can: 1, bean_bean: 3, bean_fruit: 1, bean_wood: 1, bean_spice: 1 };
  if (variant === 'dark') items.bean_egg = 2;
  if (variant === 'dead') items.hatchet = 1;
  return items;
}

export function demoPlotClass(variant) {
  if (variant === 'dark') return 'patch_dark';
  if (variant === 'dead') return 'trant_bean_dead';
  return 'patch';
}

function surfaceNear(platforms, x, refY) {
  let best = null;
  for (const platform of Array.isArray(platforms) ? platforms : []) {
    if (!isItemFloor(platform)) continue;
    const y = platformYAt(platform, x, 0);
    if (y == null || y < refY - 90 || y > refY + 260) continue;
    if (best == null || Math.abs(y - refY) < Math.abs(best - refY)) best = y;
  }
  return best ?? refY;
}

// ---------------------------------------------------------------------------
// Runtime state
// ---------------------------------------------------------------------------

let entities = [];
// G270: this street's plots from onStreetEnter, before their views (and targets) exist.
let plannedItems = [];
let generation = 0;
let lastTickAt = 0;
let lastVerb = '';
let demoUsed = false;
let demoEntity = null;
let autoplayTimers = [];
let toolFx = null;
/** When the last Dametime midnight passed (saved), so unloaded streets catch up. */
let lastNewDayAt = 0;
/** G564: this street's planned soil plots (no plots), so a shared/saved swap can lay them out again. */
let lastPlan = [];
let lastSoilCounts = null;
/** G564: a street's first views are still loading; a shared swap asked meanwhile waits for them. */
let spawning = false;
let resyncWanted = false;
const effects = [];
const baseTextures = new Map();
const frameTextures = new Map();

/**
 * The soil, Seedling and dead-trant stills, the Wood Tree sheet and the tool animations, once each.
 * R77 (#1284): a failed load is not kept for the session (a Patch drawn on nothing all day, its menu
 * still working): it answers null this time, the source asks again by itself (loadKeptTexture), and the
 * next ask asks again. A plot drawn without its art is drawn again when the art lands (drawWhenArtLands).
 */
function loadBase(PIXI, url) {
  if (baseTextures.has(url)) return baseTextures.get(url);
  const promise = loadKeptTexture(url).then((tex) => {
    if (!tex && baseTextures.get(url) === promise) baseTextures.delete(url);
    return tex;
  });
  baseTextures.set(url, promise);
  return promise;
}

/** The file a plot's art comes from (null for a trant look drawn from its pieces). */
function plotArtUrl(plot) {
  if (plot.stage === 'tree') return plot.tree.classId === 'wood_tree' ? WOOD_SHEET.url : treeLook(plot.tree).url || null;
  return plotArtPath(plot);
}

/**
 * R77 (#1284): `redraw` runs once the art of a plot drawn without it lands (the source's own retry, or
 * any other ask that filled it in place). A trant still loaded by js/trant-looks.js keeps retrying too.
 * Always after the caller has finished drawing (art that landed meanwhile would run it at once).
 */
function drawWhenArtLands(plot, redraw) {
  const url = plotArtUrl(plot);
  if (!url) return;
  const tex = textureFromUrl(url);
  keepRetrying(tex);
  onArrives(tex, () => Promise.resolve().then(redraw));
}

function sheetFrame(PIXI, base, sheet, index) {
  const key = `${sheet.url}#${index}`;
  if (!frameTextures.has(key)) {
    const cols = sheet.cols || sheet.count;
    const x = (index % cols) * sheet.fw;
    const y = Math.floor(index / cols) * sheet.fh;
    frameTextures.set(key, frameTexture(base, new PIXI.Rectangle(x, y, sheet.fw, sheet.fh)));
  }
  return frameTextures.get(key);
}

async function texturesForPlot(engine, plot) {
  const { PIXI } = engine;
  if (plot.stage === 'tree') {
    const tree = plot.tree;
    if (tree.classId === 'wood_tree') {
      const tex = await loadBase(PIXI, WOOD_SHEET.url);
      if (!tex) return null;
      const m = Math.max(1, Math.min(6, tree.state.maturity || 1));
      return sheetFrame(PIXI, tex.source, WOOD_SHEET, m - 1);
    }
    return loadTrantLook(treeLook(tree));
  }
  return loadBase(PIXI, plotArtPath(plot));
}

function hubIdOf(engine) {
  const street = engine.street || {};
  return street.hubId ?? street.hub_id ?? null;
}

function ctxFor(engine, entity) {
  return {
    inv: engine.inv,
    pc: engine.pc,
    skills: engine.learnedSkills,
    upgrades: engine.pc?.imaginationUpgrades || [],
    buffs: engine.activeBuffIds(),
    toolState: engine.toolState,
    hubId: hubIdOf(engine),
    now: Date.now(),
    owner: true,
    entity,
  };
}

function publish(engine) {
  const stages = entities.map((e) => `${e.key}=${e.plot.stage}`).join(',');
  engine.setData('patchCount', entities.length);
  engine.setData('patchStages', stages);
  engine.setData('patchTrees', entities.filter((e) => e.plot.stage === 'tree').map((e) => `${e.plot.tree.classId}:${e.plot.tree.state.maturity}`).join(','));
  engine.setData('patchLastVerb', lastVerb);
  engine.setData('patchPositions', entities.map((e) => `${Math.round(e.x)},${Math.round(e.y)}`).join(' '));
  if (demoEntity) {
    const p = demoEntity.plot;
    const detail = p.stage === 'seedling'
      ? `${p.seedling.trantClass}:${p.seedling.petted}`
      : p.stage === 'tree'
        ? `${p.tree.classId}:${p.tree.state.maturity}`
        : p.kind;
    engine.setData('patchDemo', `${p.stage}:${detail}`);
  }
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

/** The class a plot's target carries: the grown tree, a seedling, the dead trant, or the soil. */
function plotClassId(plot) {
  if (plot.stage === 'tree') return plot.tree.classId;
  if (plot.stage === 'seedling') return 'patch_seedling';
  return plot.stage === 'dead' ? plot.deadClass : plot.kind;
}

/**
 * G270: { classId } rows for the plots planned on this street (or adopted
 * since) that have no target yet. Pure.
 */
export function pendingPlotRows(planned = [], live = []) {
  const shown = new Set(live.filter((e) => e?.target).map((e) => e.key));
  const rows = [];
  const seen = new Set();
  for (const item of [...planned, ...live]) {
    if (!item?.plot || seen.has(item.key)) continue;
    seen.add(item.key);
    if (!shown.has(item.key)) rows.push({ classId: plotClassId(item.plot) });
  }
  return rows;
}

function dropView(engine, entity) {
  if (entity.target) engine.unregister(entity.target);
  entity.target = null;
  entity.sprite = null;
}

function treeScale(tex, isWood) {
  return Math.min(1, (isWood ? 190 : 210) / Math.max(1, tex?.height || 210));
}

function treeSubtitle(tree) {
  return tree.classId === 'wood_tree' ? woodTreeStatusLabel(tree.state) : trantStatusLabel(tree.state);
}

/**
 * A plot's art on its spot as the Patch draws it: a grown tree on its foot (scaled, facing
 * `direction`), else the soil, Seedling or dead trant on the soil line. Adds the sprite to the
 * entity layer and returns it with the tree's scale (`s`). `depth`: a spot at one of several depths
 * (the apartment balcony's beds): soil, Seedling and tree draw over what stands behind and under what
 * stands in front (item-bands.js depthZ).
 */
function plotSprite(engine, plot, { x, y, direction = 1, depth = null }, tex) {
  const { PIXI } = engine;
  const sprite = new PIXI.Sprite(tex || PIXI.Texture.EMPTY);
  sprite.x = x;
  sprite.y = y + 2;
  sprite.roundPixels = true;
  let s = 1;
  if (plot.stage === 'tree') {
    const isWood = plot.tree.classId === 'wood_tree';
    // G583, R12: the trunk's foot on the soil line (js/sprite-feet.js), as street trees.
    standOnFeet(sprite);
    s = treeScale(tex, isWood);
    sprite._woodDirection = direction;
    sprite.scale.set(direction * s, s);
    sprite.zIndex = depthZ(Z.tree, depth);
  } else {
    const dead = plot.stage === 'dead';
    sprite.anchor.set(0.5, dead ? 1 : plot.stage === 'seedling' ? SEEDLING_ANCHOR_Y : SOIL_ANCHOR_Y);
    sprite.zIndex = depthZ(dead ? Z.tree : Z.soil, depth);
    if (!dead) {
      sprite._worldHitW = 130;
      sprite._worldHitH = plot.stage === 'seedling' ? 70 : 56;
    }
    if (plot.stage === 'seedling') {
      s = 1 + Math.min(3, plot.seedling?.petted || 0) * 0.07;
      sprite.scale.set(s);
    }
  }
  engine.entityLayer.addChild(sprite);
  return { sprite, s };
}

/**
 * R5: a Patch as this feature draws it, from `plot` (a fresh one when the owner's plot is not
 * known), with no target: display only, for the Patches of another player's back yard
 * (homes-feature drawVisitorYard). The art fills in once it loads.
 */
export function plotStill(engine, { x, y, plot = null, classTsid = 'patch', direction = 1, depth = null } = {}) {
  const shown = plot || createPlot(classTsid, { now: Date.now() });
  const { sprite } = plotSprite(engine, shown, { x, y, direction, depth }, null);
  const fill = (late) => texturesForPlot(engine, shown).then((tex) => {
    if (sprite.destroyed) return;
    // R77 (#1284): art that failed fills the still when it lands.
    if (!tex) {
      if (!late) drawWhenArtLands(shown, () => fill(true));
      return;
    }
    sprite.texture = tex;
    if (shown.stage === 'tree') {
      const s = treeScale(tex, shown.tree.classId === 'wood_tree');
      sprite.scale.set(direction * s, s);
    }
  }, () => {});
  fill(false);
  return sprite;
}

async function buildView(engine, entity, myGeneration, { grow = false } = {}) {
  entity.sig = plotSignature(entity.plot);
  const tex = await texturesForPlot(engine, entity.plot);
  if (myGeneration !== generation || !entities.includes(entity)) return;
  dropView(engine, entity);
  const plot = entity.plot;
  const { sprite, s } = plotSprite(engine, plot, { x: entity.x, y: entity.y, direction: entity.direction, depth: entity.depth }, tex);
  // R77 (#1284): drawn without its art (its hit box still live): drawn again when the art lands,
  // unless the plot has been drawn again since.
  if (!tex) {
    drawWhenArtLands(plot, () => {
      if (myGeneration !== generation || !entities.includes(entity) || entity.sprite !== sprite) return;
      buildView(engine, entity, myGeneration);
    });
  }
  if (plot.stage === 'tree') {
    const isWood = plot.tree.classId === 'wood_tree';
    entity.sprite = sprite;
    entity.shownMaturity = plot.tree.state.maturity;
    entity.shownFruit = isWood ? '' : treeLook(plot.tree).key;
    entity.target = engine.register({
      classId: plot.tree.classId,
      label: GROWN_TREE_LABELS[plot.tree.classId],
      subtitle: treeSubtitle(plot.tree),
      sprite,
      state: plot.tree.state,
      grownFromBean: true,
      // #1104: the plot the tree stands on (game.js passes it with a harvest; its home Patch wears).
      plotKey: entity.key,
      ...(entity.shared ? { sharedPatch: entity.key } : {}),
    });
    if (grow) growFx(engine, sprite, s);
    return;
  }
  if (plot.stage === 'seedling') sprite.playPet = () => wiggle(engine, sprite, s);
  entity.sprite = sprite;
  entity.target = engine.register({
    classId: plotClassId(plot),
    featureId: PATCHES_FEATURE_ID,
    label: plotLabel(plot),
    subtitle: plotStatusLabel(plot, Date.now()),
    sprite,
    patchKey: entity.key,
    ...(entity.shared ? { sharedPatch: entity.key } : {}),
  });
}

function refreshTreeView(engine, entity) {
  const plot = entity.plot;
  if (plot.stage !== 'tree' || !entity.sprite || entity.sprite.destroyed) return;
  const tree = plot.tree;
  if (entity.target) entity.target.subtitle = treeSubtitle(tree);
  // Reports #545, #735: a trant also redraws when the fruit it shows changes (every count).
  const art = tree.classId === 'wood_tree' ? '' : treeLook(tree).key;
  if ((entity.shownMaturity === tree.state.maturity && (entity.shownFruit ?? '') === art) || tree.state.maturity <= 0) return;
  const grew = entity.shownMaturity !== tree.state.maturity;
  entity.shownMaturity = tree.state.maturity;
  entity.shownFruit = art;
  const myGeneration = generation;
  const sprite = entity.sprite;
  texturesForPlot(engine, plot).then((tex) => {
    if (!tex) {
      // R77 (#1284): the new look failed: the tree is drawn again when it lands.
      drawWhenArtLands(plot, () => {
        if (myGeneration !== generation || !entities.includes(entity) || entity.sprite !== sprite) return;
        if (entity.plot.stage === 'tree') buildView(engine, entity, myGeneration);
      });
      return;
    }
    if (myGeneration !== generation || !entity.sprite || entity.sprite.destroyed) return;
    entity.sprite.texture = tex;
    const s = treeScale(tex, tree.classId === 'wood_tree');
    entity.sprite.scale.set(entity.direction * s, s);
    if (grew) growFx(engine, entity.sprite, s);
  });
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

function addEffect(update, display = null) {
  effects.push({ t: 0, update, display });
}

/** #2180: tear down any in-flight particle graphics (leaves, soil clods) still in fxLayer on street clear. */
function clearEffects() {
  for (const fx of effects) {
    const d = fx.display;
    if (!d) continue;
    d.parent?.removeChild(d);
    if (!d.destroyed) d.destroy();
  }
  effects.length = 0;
}

function tickEffects(dtMs) {
  for (let i = effects.length - 1; i >= 0; i -= 1) {
    const fx = effects[i];
    fx.t += dtMs;
    if (fx.update(fx.t) === false) effects.splice(i, 1);
  }
}

function wiggle(engine, sprite, base) {
  addEffect((t) => {
    if (sprite.destroyed) return false;
    const k = Math.min(1, t / 650);
    const damp = 1 - k;
    sprite.rotation = Math.sin(t / 45) * 0.12 * damp;
    sprite.scale.set(base * (1 + Math.sin(k * Math.PI) * 0.08), base * (1 + Math.sin(k * Math.PI) * 0.14));
    if (k >= 1) {
      sprite.rotation = 0;
      sprite.scale.set(base);
      return false;
    }
    return true;
  });
}

/** A short sprout-up tween plus leafy sparkles when a tree appears or grows. */
function growFx(engine, sprite, scale) {
  const dir = Math.sign(sprite.scale.x) || 1;
  addEffect((t) => {
    if (sprite.destroyed) return false;
    const k = Math.min(1, t / 700);
    const e = 1 - (1 - k) ** 3;
    const over = Math.sin(k * Math.PI) * 0.06;
    sprite.scale.set(dir * scale * (0.82 + 0.18 * e + over * 0.5), scale * (0.6 + 0.4 * e + over));
    return k < 1;
  });
  const { PIXI } = engine;
  for (let i = 0; i < 14; i += 1) {
    const leaf = new PIXI.Graphics();
    const green = [0x7fbf4d, 0x9bd66f, 0x5fa83a, 0xc7e98f][i % 4];
    leaf.ellipse(0, 0, 5, 2.6).fill({ color: green, alpha: 0.95 });
    const angle = -Math.PI / 2 + (i / 13 - 0.5) * 2.4;
    const speed = 1.6 + (i % 5) * 0.35;
    leaf.x = sprite.x;
    leaf.y = sprite.y - 30;
    leaf.zIndex = 9000;
    engine.fxLayer.addChild(leaf);
    addEffect((t) => {
      if (leaf.destroyed) return false;
      const k = t / 900;
      leaf.x = sprite.x + Math.cos(angle) * speed * t * 0.06;
      leaf.y = sprite.y - 30 + Math.sin(angle) * speed * t * 0.06 + k * k * 40;
      leaf.rotation = t / 120 + i;
      leaf.alpha = Math.max(0, 1 - k);
      if (k >= 1) {
        leaf.parent?.removeChild(leaf);
        leaf.destroy();
        return false;
      }
      return true;
    }, leaf);
  }
}

/** Grey-brown dust where a tree has just died (no source overlay for die()). */
function deathPuff(engine, x, y) {
  soilPuff(engine, x, y - 40, 0x6b6253);
  soilPuff(engine, x + 18, y - 90, 0x857a66);
}

/** Puff of soil when tending or digging finishes. */
function soilPuff(engine, x, y, color = 0x7a5532) {
  const { PIXI } = engine;
  for (let i = 0; i < 10; i += 1) {
    const clod = new PIXI.Graphics();
    clod.circle(0, 0, 2 + (i % 3)).fill({ color: i % 3 ? color : 0x5b3d22, alpha: 0.9 });
    clod.zIndex = 9000;
    engine.fxLayer.addChild(clod);
    const vx = (i - 4.5) * 0.45;
    const vy = -2.2 - (i % 4) * 0.5;
    addEffect((t) => {
      if (clod.destroyed) return false;
      const s = t / 16;
      clod.x = x + vx * s;
      clod.y = y - 8 + vy * s + 0.09 * s * s;
      clod.alpha = Math.max(0, 1 - t / 650);
      if (t >= 650) {
        clod.parent?.removeChild(clod);
        clod.destroy();
        return false;
      }
      return true;
    }, clod);
  }
}

function stopToolFx() {
  if (!toolFx) return;
  toolFx.sprite.parent?.removeChild(toolFx.sprite);
  if (!toolFx.sprite.destroyed) toolFx.sprite.destroy();
  toolFx = null;
}

/** The sheet for the tool the verb will use: patch.js:398-402 tends with a High-Class Hoe first. */
function toolSheetKey(engine, verb) {
  const key = VERB_TOOL[verb];
  if (key !== 'hoe') return key;
  const pkg = resolveTendPackage(engine.learnedSkills || [], engine.pc?.imaginationUpgrades || [], { aggressiveOff: engine.pc?.aggressiveOff === true });
  const { tool } = firstWorkingTool(engine.toolState, engine.inv, HOE_TOOLS, pkg.tool_wear * pkg.wearMultiplier);
  return tool === 'high_class_hoe' ? 'high_class_hoe' : 'hoe';
}

/** The source tool_animation sheet beside the avatar while a timed verb runs. */
async function startToolFx(engine, entity, verb) {
  const sheetKey = toolSheetKey(engine, verb);
  const sheet = TOOL_SHEETS[sheetKey];
  if (!sheet) return;
  stopToolFx();
  const gen = generation;
  const { PIXI } = engine;
  const tex = await loadBase(PIXI, sheet.url);
  if (gen !== generation || !tex || !engine.player || !entity.sprite || entity.sprite.destroyed) return;
  stopToolFx();
  const frames = Array.from({ length: sheet.count }, (_, i) => sheetFrame(PIXI, tex.source, sheet, i));
  const tool = new PIXI.AnimatedSprite(frames);
  const left = entity.sprite.x < engine.player.x;
  tool.anchor.set(0.5);
  tool.x = engine.player.x + (left ? -34 : 34);
  tool.y = engine.player.y - (verb === 'dig' ? 44 : 30);
  tool.scale.set(left ? -1 : 1, 1);
  tool.animationSpeed = verb === 'dig' ? 0.45 : 0.3;
  tool.loop = true;
  tool.zIndex = 100000;
  tool.eventMode = 'none';
  engine.fxLayer.addChild(tool);
  tool.play();
  toolFx = { sprite: tool, entity, startedAt: Date.now() };
  engine.setData('patchToolAnimation', `${sheetKey}:playing`);
}

// ---------------------------------------------------------------------------
// Verbs
// ---------------------------------------------------------------------------

/**
 * GSJS sendResponse talkback in a target-following bubble (engine.say). The
 * bubble follows the plot's current sprite but names the speaker explicitly,
 * so a Seedling's last words stay the Seedling's when it becomes a tree.
 */
function talk(engine, entity, text, speaker, slugs = null) {
  if (!entity.sprite || entity.sprite.destroyed || typeof engine.say !== 'function') return;
  if (!entity.voice) {
    entity.voice = {
      label: '',
      get sprite() {
        return entity.sprite;
      },
    };
  }
  entity.voice.label = speaker;
  engine.say(entity.voice, text, 4500, slugs ? { slugs } : null);
}

/**
 * The slugs a finished plot verb answers with: patch.js 594-599 (dig), 720-723
 * (tend), patch_seedling.js 213-245 (pet), trant_*_dead.js 190-205 (clear),
 * the package's energy, mood and iMG plus a drop's currants. Planting
 * (patch.js 757) and a failed tend (446, 727) answer with none.
 */
export function plotVerbSlugs(result) {
  if (!result?.ok || !['tend', 'dig', 'pet', 'clear'].includes(result.verbId)) return null;
  const c = result.costs || {};
  return slugsFromEffects({ energy: -(Number(c.energy) || 0), mood: c.mood, xp: c.xp, currants: c.currants });
}

function itemName(classTsid, qty) {
  const def = SOIL_ITEM_DEFS[classTsid];
  if (!def) return nameOfItem(classTsid, qty);
  return qty === 1 ? def.label : def.namePlural;
}

function itemLabel(classTsid, qty) {
  return `${qty} ${itemName(classTsid, qty)}`;
}

/**
 * #1056: a finished plot verb's Activity line with what it gave and took ("You cleared a Dead
 * Fruit Tree. Only a Patch remains. -20 energy, +25 Planks."), as Glitch's buildVerbMessage
 * wrote it. Plain text when the verb changed nothing (planting); the floats are performVerb's.
 */
export function plotVerbLogEntry(result, labelOf = null) {
  const gains = plotVerbGains(result);
  if (!gains) return { text: result?.activity || '', tokens: [] };
  const tokens = effectTokens({ ...gains, items: {} });
  for (const [classTsid, n] of Object.entries(gains.items)) {
    const unit = SOIL_ITEM_DEFS[classTsid] ? itemName(classTsid, n) : labelOf?.(classTsid) || itemName(classTsid, n);
    tokens.push({ n, unit });
  }
  return { text: result.activity || '', tokens };
}

/** The verb's line in the log: a gain line (log only, performVerb floats the amounts) or a plain notice. */
export function logPlotVerb(engine, result) {
  const { text, tokens } = plotVerbLogEntry(result, engine.itemLabelOf);
  if (tokens.length && typeof engine.notify?.gain === 'function') engine.notify.gain(text, { tokens });
  else engine.pushActivity(text);
}

function performVerb(engine, entity, verbId, over = null) {
  stopToolFx();
  const ctx = over ? { ...ctxFor(engine, entity), ...over } : ctxFor(engine, entity);
  const before = entity.plot.stage;
  const result = performPlotVerb(entity.plot, verbId, ctx);
  lastVerb = `${verbId}:${result.ok ? 'ok' : result.reason || 'failed'}`;
  const sprite = entity.sprite;
  const x = sprite?.x ?? entity.x;
  const y = sprite?.y ?? entity.y;
  if (!result.ok) {
    if (result.response) talk(engine, entity, result.response, plotLabel(entity.plot));
    engine.toast(result.msg, 2400);
    if (result.sound) engine.playSound?.(result.sound, { volume: 0.45 });
    publish(engine);
    return result;
  }
  if (result.verbId === 'plant' && entity === demoEntity) {
    const growMs = Number(engine.param('patchgrowms')) || (engine.param('patchautoplay') === '1' ? 3000 : 0);
    if (growMs > 0 && entity.plot.seedling) entity.plot.seedling.minAt = ctx.now + growMs;
  }
  if (result.toolUse?.broke) engine.toast(result.toolUse.msg, 3600);
  logPlotVerb(engine, result);
  let lift = 0;
  const gains = (result.outputs || []).map((out) => [out.classTsid, out.qty]);
  const floatOut = (id, n, i) => engine.floatText(x, y - 60 - i * 18, `+${itemLabel(id, n)}`, 0xfff4d6);
  if (!plotFlies(result.verbId)) {
    gains.forEach(([id, n], i) => floatOut(id, n, i));
    lift = gains.length * 18;
  }
  // The answer's slugs show these; the floats stand in only when nothing will answer.
  const slugs = result.response ? plotVerbSlugs(result) : null;
  if (!slugs) {
    if (result.costs?.currants) engine.floatText(x, y - 60 - lift, `+${result.costs.currants} currants`, 0xffe066);
    if (result.costs?.energy) engine.floatText(engine.player.x, engine.player.y - 70, `-${result.costs.energy} energy`, 0xff8888);
    if (result.costs?.mood) engine.floatText(engine.player.x + 20, engine.player.y - 90, `+${result.costs.mood} mood`, 0xffe066);
    if (result.costs?.xp) engine.floatText(engine.player.x - 20, engine.player.y - 90, `+${result.costs.xp} iMG`, 0xb388ff);
  }
  // #1104: the plot rides along, so a home Patch's dig wears that Patch (homes-feature patchUseWear).
  for (const row of result.counters || []) engine.achievement(row.counter, row.amount, { plotKey: entity.key });
  if (result.verbId === 'tend' || result.verbId === 'dig') soilPuff(engine, x, y);
  engine.playSound?.({ pet: 'PET_TRANT', water: 'WATERING_CAN', dig: 'SHOVEL', tend: 'HOE', plant: 'GARDEN_PLANT' }[result.verbId] || 'ITEM_PICKUP', { volume: 0.6, jitter: 0.05 });
  engine.refreshPack();
  // W573: what a dig or a cleared tree gives flies to the pack (js/gather-flight.js).
  if (plotFlies(result.verbId)) flyOrFloat(engine, gains, sprite, floatOut);
  const rebuild = before !== entity.plot.stage || result.verbId === 'pet';
  const myGeneration = generation;
  // GSJS: the seedling answers a planting or petting; the patch answers the rest.
  const speaker = result.verbId === 'pet' || result.verbId === 'plant' ? 'Seedling' : plotLabel(entity.plot);
  const after = () => {
    if (result.response) talk(engine, entity, result.response, speaker, slugs);
  };
  if (rebuild) {
    buildView(engine, entity, myGeneration, { grow: entity.plot.stage === 'tree' }).then(() => {
      if (result.verbId === 'pet' && entity.sprite?.playPet) entity.sprite.playPet();
      after();
    });
  } else {
    after();
  }
  publish(engine);
  engine.save();
  return result;
}

const PACK_PLANT_RADIUS = 220;

/** Nearest Patch/Dark Patch in reach that this bean may grow in (any stage). */
function nearestPatchFor(engine, beanClass) {
  const player = engine.player;
  if (!player) return null;
  let best = null;
  for (const entity of entities) {
    const plot = entity.plot;
    if (!['dirty', 'clean', 'dug'].includes(plot.stage)) continue;
    if (!canPlantBean(beanClass, plot.kind, hubIdOf(engine))) continue;
    const d = Math.hypot(entity.x - player.x, (entity.y - player.y) * 0.5);
    if (d > PACK_PLANT_RADIUS) continue;
    const rank = (plot.stage === 'clean' ? 0 : 1) * 1e6 + d;
    if (!best || rank < best.rank) best = { entity, rank };
  }
  return best?.entity || null;
}

// ---------------------------------------------------------------------------
// Street lifecycle
// ---------------------------------------------------------------------------

function demoVariant(engine) {
  const raw = engine.param('patchdemo');
  if (!raw) return null;
  return ['clean', 'seedling', 'dark', 'dead', 'tree'].includes(raw) ? raw : '1';
}

function setupDemo(engine, slot, planned) {
  if (demoUsed) return planned;
  const variant = demoVariant(engine);
  if (!variant) return planned;
  demoUsed = true;
  for (const [classTsid, qty] of Object.entries(patchDemoKit(variant))) {
    engine.inv[classTsid] = Math.max(qty, engine.inv[classTsid] || 0);
  }
  topUpMetabolic(engine.pc, 'energy', 80);
  const key = `demo:${variant}`;
  const now = Date.now();
  if (engine.param('patchreset') === '1' || !normalizePlot(slot.plots?.[key])) {
    const plot = createPlot(demoPlotClass(variant), { now, hubId: hubIdOf(engine), seed: key });
    if (variant === 'clean') {
      plot.stage = 'clean';
      plot.dueAt = now + 90000;
    }
    if (variant === 'seedling' || variant === 'tree') {
      plot.stage = 'seedling';
      plot.seedling = {
        trantClass: 'trant_bean', beanClass: 'bean_bean', plantedAt: now, minAt: now, maxAt: now + 4 * 3600000,
        upgradeGrowLevel: 0, petted: variant === 'tree' ? 3 : 0, petters: 0, growLevel: 0, thirdPetAt: variant === 'tree' ? now : 0,
      };
      // &patchmaturity=1-10 (1-6 for wood) starts the QA tree grown, so Harvest is available.
      const maturity = Math.floor(Number(engine.param('patchmaturity')));
      if (variant === 'tree' && maturity >= 1) plot.seedling.growLevel = Math.min(10, maturity);
      const species = engine.param('patchtree');
      if (variant === 'tree' && GROWN_TREE_LABELS[species]) plot.seedling.trantClass = species;
    }
    slot.plots ||= {};
    slot.plots[key] = plot;
  }
  const player = engine.player;
  const side = player.x > engine.worldW - 260 ? -1 : 1;
  const x = player.x + side * 160;
  engine.refreshPack();
  return [...planned, { key, classTsid: demoPlotClass(variant), x, y: surfaceNear(engine.platforms, x, player.y), demo: true }];
}

function scheduleAutoplay(engine) {
  if (!demoEntity || engine.param('patchautoplay') !== '1') return;
  for (const t of autoplayTimers) clearTimeout(t);
  autoplayTimers = [];
  const steps = [];
  const stage = demoEntity.plot.stage;
  if (stage === 'dead') steps.push('clear');
  if (stage === 'dirty' || stage === 'dead') steps.push('tend');
  if (stage !== 'seedling' && stage !== 'tree') steps.push(demoEntity.plot.kind === 'patch_dark' ? 'plant:bean_egg' : 'plant:bean_bean');
  if (stage !== 'tree') steps.push('pet', 'pet', 'pet');
  let at = 1200;
  for (const verb of steps) {
    const myGeneration = generation;
    autoplayTimers.push(setTimeout(() => {
      if (myGeneration !== generation || !entities.includes(demoEntity)) return;
      performVerb(engine, demoEntity, verb);
    }, at));
    at += verb === 'pet' ? 900 : 1500;
  }
}

async function spawnStreet(engine, items, myGeneration) {
  const { PIXI } = engine;
  await Promise.all(soilSpritePaths().map((path) => loadBase(PIXI, path)));
  if (myGeneration !== generation) return;
  // A street tree that died while this street loaded (adoptPlot) is already building.
  const adoptedMeanwhile = entities.filter((e) => e.adopted && !items.some((item) => item.key === e.key));
  const spawned = items.map((item, index) => ({
    ...item,
    direction: index % 2 ? -1 : 1,
    sprite: null,
    target: null,
  }));
  // Report #321 (Ritzrock Rise): a plot adopted meanwhile whose key the plan already has is
  // replaced by the planned one; its view goes too, or its sprite and target stay on the street
  // as a second Patch that answers "Nothing to do here".
  for (const old of entities) if (!adoptedMeanwhile.includes(old)) dropView(engine, old);
  entities = [...spawned, ...adoptedMeanwhile];
  demoEntity = entities.find((e) => e.demo) || null;
  spawning = false;
  const views = spawned.map((entity) => buildView(engine, entity, myGeneration));
  if (resyncWanted) {
    resyncWanted = false;
    resyncPlots(engine);
  }
  await Promise.all(views);
  if (myGeneration !== generation) return;
  publish(engine);
  scheduleAutoplay(engine);
}

function ensureSoilItems() {
  for (const [classTsid, def] of Object.entries(SOIL_ITEM_DEFS)) {
    ensureItem(classTsid, def);
  }
}

/**
 * G564: the shared plots for this street (features/shared-patches-feature.js), or null when the
 * plots are the save's own (solo, a home's Patches, a street the server doesn't share, no live
 * realtime). handle: { plot(key, classTsid), extras() } (extras: the tree:<i> plots, with spots).
 */
function sharedHandle(engine) {
  if (lastSoilCounts || engine?.mode !== 'multiplayer') return null;
  return engine.query?.('sharedPatchPlots', engine.streetTsid, engine) || null;
}

/** This street's plots with their positions: the shared ones, or the save's own (with the demo and catch-up). */
function streetItems(engine) {
  const shared = sharedHandle(engine);
  const treeSpot = (index) => engine.placement?.('trees')?.[index];
  if (shared) {
    // #1078 (R57): a plot planted before it moved off the front art stands where the server keeps it.
    const items = lastPlan.map((item) => ({ ...item, ...(shared.spot?.(item.key) || {}), plot: shared.plot(item.key, item.classTsid), shared: true }));
    for (const extra of shared.extras() || []) {
      // A dead street tree's plot stands where its tree stands on this page (followTreeSpot).
      if (!items.some((item) => item.key === extra.key)) items.push({ ...extra, ...followTreeSpot(extra.key, extra, treeSpot), adopted: true, shared: true });
    }
    return items.filter((item) => item.plot);
  }
  const slot = engine.streetSlot(PATCHES_FEATURE_ID);
  const now = Date.now();
  let planned = [...keepPlantedSpots(slot, lastPlan), ...adoptedPlan(slot, treeSpot)];
  planned = setupDemo(engine, slot, planned);
  const items = prepareStreetPlots(slot, planned, { tsid: engine.streetTsid, hubId: hubIdOf(engine), now });
  // Catch up on time spent away (seedlings, regrowth, tree maturity).
  for (const item of items) {
    resetPlotDayIfStale(item.plot, lastNewDayAt, Math.random, now);
    tickPlot(item.plot, now);
  }
  return items;
}

/**
 * G564: lay this street's plots out again from wherever they come from now (the server's
 * snapshot or change, or the save's own after a fall back), redrawing only what changed.
 */
function resyncPlots(engine) {
  if (!engine?.entityLayer) return;
  if (spawning) {
    resyncWanted = true;
    return;
  }
  const items = streetItems(engine);
  plannedItems = items;
  const myGeneration = generation;
  const keep = new Set(items.map((item) => item.key));
  for (const old of entities.filter((e) => !keep.has(e.key) && !e.demo)) dropView(engine, old);
  entities = entities.filter((e) => keep.has(e.key) || e.demo);
  let dirty = false;
  items.forEach((item, index) => {
    let entity = entities.find((e) => e.key === item.key);
    if (!entity) {
      entity = { ...item, direction: index % 2 ? -1 : 1, sprite: null, target: null };
      entities.push(entity);
      buildView(engine, entity, myGeneration);
      dirty = true;
      return;
    }
    const was = String(entity.sig || '').split('|')[0];
    const swapped = entity.plot !== item.plot || entity.shared !== Boolean(item.shared);
    entity.plot = item.plot;
    entity.shared = Boolean(item.shared);
    if (Number.isFinite(item.x)) entity.x = item.x;
    if (Number.isFinite(item.y)) entity.y = item.y;
    if (swapped || plotSignature(entity.plot) !== entity.sig) {
      const grew = was === 'seedling' && entity.plot.stage === 'tree';
      if (!swapped && grew) engine.pushActivity?.(`A Seedling grew into a ${GROWN_TREE_LABELS[entity.plot.tree.classId]}!`);
      if (!swapped && was === 'seedling' && entity.plot.stage === 'dirty') engine.pushActivity?.('A Seedling went too long without petting and withered back into a Patch.');
      // G564 lane 3: a shared Patch tree the server says died (poison) dies here too, with the puff.
      const died = !swapped && was === 'tree' && entity.plot.stage !== 'tree';
      const at = died && entity.sprite && !entity.sprite.destroyed ? { x: entity.sprite.x, y: entity.sprite.y } : null;
      buildView(engine, entity, myGeneration, { grow: grew && !swapped }).then(() => {
        if (at && myGeneration === generation) deathPuff(engine, at.x, at.y);
      });
      dirty = true;
    } else if (entity.plot.stage === 'tree') {
      refreshTreeView(engine, entity);
    } else if (entity.target) {
      entity.target.subtitle = plotStatusLabel(entity.plot, Date.now());
    }
  });
  if (dirty) publish(engine);
}

// ---------------------------------------------------------------------------
// Feature
// ---------------------------------------------------------------------------

export const patchesFeature = {
  id: PATCHES_FEATURE_ID,

  init(engine) {
    ensureSoilItems();
    publish(engine);
  },

  placementGroups(population, street) {
    return soilPlacementGroups(soilCountsForStreet(street?.tsid));
  },

  /** #478: the loading card's Home to: before the street is built: the plots its data names. */
  homeToTargets(street) {
    // A home yard's Patches are all drawn, past the street caps (#552).
    if (street?.soilCounts) return soilSpawnClasses(street.soilCounts, { cap: false }).map((classId) => ({ classId }));
    return soilSpawnClasses(soilCountsForStreet(street?.tsid)).map((classId) => ({ classId }));
  },

  onStreetEnter(street, engine) {
    generation += 1;
    const myGeneration = generation;
    // Home streets pass their cultivated Patches (js/features/homes-feature.js).
    lastSoilCounts = street?.soilCounts || null;
    const counts = lastSoilCounts || soilCountsForStreet(street?.tsid || engine.streetTsid);
    // A home yard's Patches each get a plot, however many the player placed (#552); the yard's
    // item limit is the brake, as the price was in Glitch (locations/inc_cultivation.js 22-56).
    lastPlan = soilSpawnPlan(counts, (key) => engine.placement(key), { cap: !lastSoilCounts });
    const items = streetItems(engine);
    plannedItems = items;
    if (!items.length) {
      entities = [];
      demoEntity = null;
      publish(engine);
      return;
    }
    spawning = true;
    resyncWanted = false;
    spawnStreet(engine, items, myGeneration);
  },

  onStreetClear() {
    generation += 1;
    for (const t of autoplayTimers) clearTimeout(t);
    autoplayTimers = [];
    stopToolFx();
    clearEffects();
    entities = [];
    plannedItems = [];
    lastPlan = [];
    lastSoilCounts = null;
    spawning = false;
    resyncWanted = false;
    demoEntity = null;
  },

  /**
   * G270: the plots whose art is still loading, as { classId } rows, so the
   * loading card counts them (location.js getLoadingInfo counts every patch,
   * patch_dark and trant in this.items, drawn or not). game.js adds these to
   * its interactables for loadingCardDetails.
   */
  pendingTargets() {
    return pendingPlotRows(plannedItems, entities);
  },

  onTick(dtMs, now, engine) {
    if (!entities.length && !effects.length && !toolFx) return;
    tickEffects(dtMs);
    if (toolFx && !engine.busy()) stopToolFx();
    for (const entity of entities) {
      const sprite = entity.sprite;
      const fx = sprite?._trantHarvestFx;
      // game.js pulses only its own `trees` list; mirror it for grown trees.
      if (fx && !sprite.destroyed) {
        const dt = dtMs / (1000 / 60);
        fx.phase += 0.13 * dt;
        fx.remaining -= dt;
        const pulse = 1 + Math.sin(fx.phase) * 0.035;
        sprite.scale.x = fx.baseScaleX * pulse;
        sprite.scale.y = fx.baseScaleY * (1 + Math.cos(fx.phase * 0.85) * 0.025);
        sprite.rotation = fx.baseRotation + Math.sin(fx.phase * 0.62) * 0.012;
        if (fx.remaining <= 0) {
          sprite.scale.set(fx.baseScaleX, fx.baseScaleY);
          sprite.rotation = fx.baseRotation;
          delete sprite._trantHarvestFx;
        }
      }
    }
    if (now - lastTickAt < TICK_MS) return;
    lastTickAt = now;
    let dirty = false;
    for (const entity of entities) {
      // G564: the server grows a shared plot; its changes come through sharedPlotsChanged.
      if (entity.shared) {
        if (entity.plot.stage === 'tree') refreshTreeView(engine, entity);
        else if (entity.target) entity.target.subtitle = plotStatusLabel(entity.plot, now);
        continue;
      }
      const before = entity.plot.stage;
      const { changed, events } = tickPlot(entity.plot, now);
      if (before !== entity.plot.stage) {
        dirty = true;
        const grew = events.includes('grew');
        if (grew) engine.pushActivity(`A Seedling grew into a ${GROWN_TREE_LABELS[entity.plot.tree.classId]}!`);
        if (events.includes('withered')) engine.pushActivity('A Seedling went too long without petting and withered back into a Patch.');
        buildView(engine, entity, generation, { grow: grew });
      } else if (entity.plot.stage === 'tree') {
        refreshTreeView(engine, entity);
      } else if (entity.target) {
        entity.target.subtitle = plotStatusLabel(entity.plot, now);
      }
      if (changed && events.includes('matured') && entity.plot.stage === 'tree') dirty = true;
    }
    if (dirty) {
      publish(engine);
      engine.save();
    }
  },

  onNewDay(now, engine) {
    // Trees on other streets catch up from lastNewDayAt when next entered.
    lastNewDayAt = now;
    for (const entity of entities) {
      if (entity.shared) continue;
      if (resetPlotDay(entity.plot, Math.random, now)) refreshTreeView(engine, entity);
    }
  },

  /** Tend bubbles (js/tend-status.js): a seedling's petted count (patch_seedling.js onStatus warns at 2). */
  tendState(target) {
    const entity = entities.find((row) => row.target === target);
    return entity?.plot?.stage === 'seedling' ? { petted: Number(entity.plot.seedling?.petted) || 0 } : null;
  },

  verbsFor(target, engine) {
    const entity = entities.find((row) => row.target === target);
    if (!entity) return [];
    const ctx = ctxFor(engine, entity);
    return plotVerbs(entity.plot, ctx).map((verb) => {
      const row = {
        id: verb.id,
        label: verb.label,
        enabled: verb.enabled,
        tooltip: verb.tooltip,
        reason: verb.reason,
        energy: verb.energy || 0,
      };
      // #980: a plain durationMs; the tool animation starts in verbStarted, when the verb itself begins
      // (a getter here started it whenever the rows were copied).
      row.durationMs = verb.enabled ? verb.durationMs || 0 : 0;
      return row;
    });
  },

  runVerb(target, verbId, engine) {
    const entity = entities.find((row) => row.target === target);
    if (!entity) return true;
    performVerb(engine, entity, verbId);
    return true;
  },

  /** game.js beginVerbAction: a timed Tend, Dig or Clear began; the source tool animation plays beside the avatar. */
  verbStarted(target, verb, engine) {
    const entity = entities.find((row) => row.target === target);
    const base = String(verb?.id || '').split(':')[0];
    if (entity && verb?.durationMs > 0 && VERB_TOOL[base]) startToolFx(engine, entity, base);
    return undefined;
  },

  /**
   * bean_base `plant` from the pack: "Only works next to clean patch." Uses
   * the nearest suitable patch within reach (GSJS config.verb_radius stand-in).
   */
  packVerbs(classTsid, engine) {
    if (!SEASONED_BEANS[classTsid]) return [];
    const near = nearestPatchFor(engine, classTsid);
    const reason = !near
      ? 'Find a suitable patch to plant it in!'
      : near.plot.stage === 'dirty'
        ? 'That patch needs tending.'
        : near.plot.stage === 'dug'
          ? 'That patch has been dug. Your poor bean would get lost in there!'
          : near.plot.stage !== 'clean'
            ? 'That patch already has something growing.'
            : '';
    return [{ id: 'plant', label: 'Plant', enabled: !reason, reason, tooltip: 'Only works next to clean patch.', primary: !reason }];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (verbId !== 'plant' || !SEASONED_BEANS[classTsid]) return false;
    const near = nearestPatchFor(engine, classTsid);
    if (!near || near.plot.stage !== 'clean') {
      engine.toast('Find a suitable patch to plant it in!', 2400);
      return true;
    }
    // G564: a shared Patch asks the server first, as its verb menu's Plant does.
    if (near.shared && near.target && engine.query?.('sharedPatchVerb', near.target, `plant:${classTsid}`, engine) === true) return true;
    performVerb(engine, near, `plant:${classTsid}`);
    return true;
  },

  save() {
    return { version: 1, lastNewDayAt };
  },

  restore(slice) {
    const at = Number(slice?.lastNewDayAt);
    lastNewDayAt = Number.isFinite(at) && at > 0 ? at : 0;
  },

  /**
   * A dead street tree's plot (tree-death-feature): `soilClass` is a dead
   * trant class or `patch`. Saved under `key` with its spot; shown at once
   * when the street is loaded.
   */
  adoptPlot(engine, { key, soilClass, x, y }) {
    const now = Date.now();
    // G564: on a shared street the server makes the dead tree's plot for everyone; the page holds
    // the shared copy (filled when the server's change lands), never a save copy.
    const shared = sharedHandle(engine)?.adopt?.(key, soilClass, x, y) || null;
    let plot = shared;
    if (!plot) {
      const slot = engine.streetSlot(PATCHES_FEATURE_ID);
      slot.plots ||= {};
      slot.adopted ||= {};
      plot = createPlot(soilClass, { now, hubId: hubIdOf(engine), seed: `${engine.streetTsid}:${key}` });
      slot.plots[key] = plot;
      slot.adopted[key] = { x: Math.round(x), y: Math.round(y) };
    }
    const old = entities.find((e) => e.key === key);
    if (old) {
      dropView(engine, old);
      entities = entities.filter((e) => e !== old);
    }
    const entity = { key, classTsid: plot.classTsid, x, y, plot, adopted: true, shared: Boolean(shared), direction: entities.length % 2 ? -1 : 1, sprite: null, target: null };
    entities.push(entity);
    buildView(engine, entity, generation, {}).then(() => {
      if (entity.sprite && !entity.sprite.destroyed) deathPuff(engine, entity.sprite.x, entity.sprite.y);
      publish(engine);
    });
    publish(engine);
    return entity;
  },

  /** A grown tree registered by this feature (target.grownFromBean) dies. */
  killTree(engine, target) {
    const entity = entities.find((row) => row.target === target);
    if (!entity) return null;
    const out = killPlotTree(entity.plot, Date.now());
    if (!out) return null;
    const x = entity.sprite?.x ?? entity.x;
    const y = entity.sprite?.y ?? entity.y;
    buildView(engine, entity, generation, {}).then(() => {
      deathPuff(engine, x, y);
      publish(engine);
    });
    publish(engine);
    engine.save();
    return { ...out, x, y, key: entity.key };
  },

  /** G564 (shared-patches-feature): the shared plots changed or fell back to the save's: redraw. */
  sharedPlotsChanged(engine) {
    resyncPlots(engine);
  },

  /** G564: a shared soil verb's quote here (the page's own tool, energy and stage checks), or null. */
  quoteSharedVerb(engine, key, verbId) {
    const entity = entities.find((e) => e.key === key && e.shared);
    if (!entity) return null;
    const quotes = plotVerbs(entity.plot, ctxFor(engine, entity));
    const base = String(verbId).split(':')[0];
    return quotes.find((row) => row.id === verbId) || (base === 'plant' ? quotes.find((row) => row.id === 'plant') : null) || null;
  },

  /** G564: run a shared soil verb here on the server's go-ahead, with the page's own draws. */
  runSharedVerb(engine, key, verbId, { rolls = [], owner } = {}) {
    const entity = entities.find((e) => e.key === key);
    if (!entity) return null;
    const over = { rng: replayRng(rolls) };
    if (owner !== undefined) over.owner = owner;
    return performVerb(engine, entity, verbId, over);
  },

  /** Report #200: a plot a visitor's act grew into a tree (js/yard-verbs-mp.js applyYardAct) is drawn again, as the tick draws one. */
  rebuildPlot(engine, key) {
    const entity = entities.find((e) => e.key === key);
    if (!entity) return false;
    const grew = entity.plot.stage === 'tree';
    if (grew) engine.pushActivity?.(`A Seedling grew into a ${GROWN_TREE_LABELS[entity.plot.tree.classId]}!`);
    buildView(engine, entity, generation, { grow: grew });
    return true;
  },

  /** QA: the plot entity for a key on the loaded street. */
  entityByKey(key) {
    return entities.find((e) => e.key === key) || null;
  },

  /** QA autoplay: run one plot verb by key (tree-death-feature's patch cycle route). */
  runPlotVerb(engine, key, verbId) {
    const entity = entities.find((e) => e.key === key);
    return entity ? performVerb(engine, entity, verbId) : null;
  },

  /** QA / tests. */
  _state() {
    return { entities: entities.length, demo: demoEntity?.plot?.stage || null, lastVerb, planned: plannedItems.map((e) => ({ key: e.key, x: e.x, y: e.y, depth: e.depth || null })) };
  },
};

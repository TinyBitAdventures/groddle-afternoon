/**
 * Inside a model home a player owns (own-a-model-home, 2026-12-26; ours: Glitch's model homes were never lived in).
 *
 * The picture is the model home's own street with the furniture taken out (public/assets/home-interiors/<layout>.json,
 * tools/model-home/interior.mjs), drawn by the street renderer (game.js engine.buildStreetScene): its walk lines, railings,
 * roof undersides, sliding sea and trees, and the pieces that stand in front of you. What is yours in it (furniture, gardens,
 * stacks, animals) is a home's, by js/features/homes-feature.js. Room px are the street's px: x0 and y0 are 0.
 *
 * - The file is fetched once a page and handed to js/model-home-rooms.js (keepModelHome), so it is asked for before the trip in
 *   (loadModelHome), and a page reloaded inside waits for it (game.js renderHomeScene, homeSceneReady).
 * - Which layout a home has is its address's to say (js/quarter.js modelLayoutOf); its saved row names it too.
 * - Every model home is told apart by its number: nothing here keeps "the home shown now".
 * - modelHomeScene is the owner's, visitorModelHomeScene a guest's (features/neighbours-mp-feature.js), over the same parts.
 */
import { cleanRoomNo, homeRoomKey } from './home-rooms.js?v=6bb87bd6';
import { isRoomOf } from './home-kinds.js?v=c82a73fb';
import { cleanModelLayout, keepModelHome, modelHomeOf, modelRoomAt } from './model-home-rooms.js?v=417b734e';
import { dressChimney } from './home-front.js?v=f1f6b198';
import { buildDoorSprite } from './door-view.js?v=f43e2928';
import { loadDecoManifest, oneArmSignpost } from './street-render.js?v=648e0b23';
import { fetchRetry } from './load-retry.js?v=477aa7a7';
import { snowHouseId } from './lot-houses.js?v=27435189';
import { SNOW_LAYOUT, hasSnowHatch, snowChimney, withSnowHome } from './snow-homes.js?v=6335b8ee';
import { SNOW_HATCH_TEXT, drawLoftHatch, snowHatchVerb } from './snow-hatch.js?v=fb8236b5';
import { withRoofBeds } from './roof-beds.js?v=001fd706';
import { wallsScreen } from './street-model.js?v=f049b36b';
import { blockLabel, blockOf, modelHouseOf, modelLayoutOf, pickedHouse, quarterOfStreet } from './quarter.js?v=8c1ffb3d';

export const MODEL_HOME_DIR = 'assets/home-interiors/';
export const MODEL_DOOR_CLASS = 'model_home_door';
export const MODEL_STAIRS_CLASS = 'model_home_stairs';
export const MODEL_HATCH_CLASS = 'model_home_roof_hatch';
/** The gate at the far end of a snow home's yard (Austin 2026-12-31: "On the back, can we have an exit fence?"), as the treehouse yard's. */
export const MODEL_GATE_CLASS = 'model_home_gate';
/** What of its post you point at, and how high over its foot the prompt stands (homes-feature.js WAY_OUT_HIT, SIGN_PROMPT_LIFT). */
const GATE_HIT = Object.freeze({ w: 140, h: 210, prompt: 207 });
/** You are set down this far inside the front door. */
const ARRIVE_IN = 70;

/** Ours: a home of a kind Glitch never let anyone into. */
export const MODEL_SCENE_TEXT = Object.freeze({
  fallbackLabel: 'Your estate',
  doorLabel: 'Front Door',
  gateLabel: 'Back Gate',
  leaveVerb: 'Leave',
  leaveTip: (street) => `Out to ${street || 'the street'}`,
  upTo: (room) => `Up to ${room}`,
  downTo: (room) => `Down to ${room}`,
  goUp: 'Go up',
  goDown: 'Go down',
  yard: 'the yard',
  notLoaded: 'Your home could not be reached. Check your connection and try again.',
  visitGone: 'That home could not be reached. Check your connection and try again.',
  packRefused: 'Something in this home can\'t be packed right now, so nothing was sold. Please report this.',
  notHere: 'Step outside first.',
  decorateNote: 'Put furniture on any floor. The walls, floors and ceilings are this home\'s own.',
  leftovers: (noun) => `What you had in the ${noun} you no longer own is packed: your furniture is in your Furniture tab, the rest in a Moving Box in your house.`,
});

/** A model street's name ("Alakol Estates, 1100 block"), or ''. PURE. */
function streetName(street) {
  const b = modelLayoutOf(street) ? blockOf(street) : null;
  return b ? blockLabel(quarterOfStreet(street)?.name, b.x, b.y) : '';
}

/** Where you are in a model home of yours, as the save keeps it: { street, lot, room, layout, label, hall (its street's name), house? (a snow home's, which its rooms go by), x?, y? (where you stood) }, or null. PURE. */
export function normalizeModelAt(row) {
  if (!row || typeof row !== 'object') return null;
  const street = typeof row.street === 'string' && /^[A-Z0-9]{1,24}$/.test(row.street) ? row.street : '';
  const lot = Math.floor(Number(row.lot));
  const room = cleanRoomNo(row.room);
  if (!street || !Number.isInteger(lot) || lot <= 0 || lot > 99999 || !isRoomOf('model', room)) return null;
  const layout = modelLayoutOf(street) || cleanModelLayout(row.layout);
  if (!layout) return null;
  // eslint-disable-next-line no-control-regex
  const clean = (s) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f]/g, '').slice(0, 80) : '');
  const house = snowHouseId(modelHouseOf(street, lot, pickedHouse(street, row.house)));
  const spot = [row.x, row.y].every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 20000);
  return {
    street,
    lot,
    room,
    layout,
    label: clean(row.label) || `${lot}`,
    hall: clean(row.hall) || streetName(street),
    ...(house ? { house } : {}),
    ...(spot ? { x: Math.round(row.x), y: Math.round(row.y) } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* The file                                                           */
/* ------------------------------------------------------------------ */

const files = new Map();
const asked = new Map();
let decos = new Set();

/** The file of a layout already here, or null. */
export const modelHomeFile = (layout) => files.get(cleanModelLayout(layout)) || null;

/** PURE: whether a fetched file is a home that can be stood in. */
export function isModelHomeFile(file, layout) {
  return Boolean(file) && file.home?.layout === layout && Array.isArray(file.platforms) && file.platforms.length > 0 && Array.isArray(file.layers) && Boolean(file.bounds);
}

/** The layout's file (its rooms known from then on), or null when it can't be had: then it is asked for again next time. */
export function loadModelHome(layout, { fetchImpl = fetchRetry } = {}) {
  const name = cleanModelLayout(layout);
  if (!name) return Promise.resolve(null);
  if (files.has(name)) return Promise.resolve(files.get(name));
  if (!asked.has(name)) {
    asked.set(name, (async () => {
      const [res, manifest] = await Promise.all([fetchImpl(`${MODEL_HOME_DIR}${name}.json`), loadDecoManifest()]);
      const file = res.ok ? await res.json() : null;
      if (!isModelHomeFile(file, name) || !keepModelHome(name, file)) throw new Error(`HTTP ${res.status}`);
      decos = manifest;
      files.set(name, file);
      return file;
    })().catch((err) => {
      console.warn('[homes] model home', name, err?.message || err);
      return null;
    }).finally(() => asked.delete(name)));
  }
  return asked.get(name);
}

/** The art of a home is in the renderer's list of decos (loadDecoManifest), which loadModelHome waited for. */
export const modelHomeDecos = () => decos;

/* ------------------------------------------------------------------ */
/* The picture                                                        */
/* ------------------------------------------------------------------ */

/** PURE: the file as home `room`'s street: its own tsid (RH_HOME_MODEL_1), so nothing drawn or kept by street is shared by two. */
export const modelHomeStreet = (file, room) => ({ ...file, tsid: homeRoomKey('model', room) || file.tsid });

/** PURE: the railings and cliffs in the scene's px, as a home scene's `barriers` (the scene's own bounds start at 0, 0). */
export function modelHomeBarriers(file) {
  const { l, t } = file.bounds;
  return (file.barriers || []).map((b) => ({ ...b, x: b.x - l, y: b.y - t }));
}

/** PURE: the rooms the lamps light at night (js/home-night.js): they stand open to their yard, so they keep the world's night (js/model-home.js modelHomeNight). */
export function modelNightInside(home) {
  const rooms = home?.night?.rooms || [];
  if (!rooms.length) return null;
  const side = (i, pick) => pick(...rooms.flatMap((p) => p.filter((_, k) => k % 2 === i)));
  return {
    hallway: true,
    area: { l: side(0, Math.min), t: side(1, Math.min), r: side(0, Math.max), b: side(1, Math.max) },
    bounds: { l: 0, r: home.size[0], t: 0, b: home.size[1] },
    polys: rooms,
    airy: true,
  };
}

/** PURE: where Glitchmas snow falls in it: { rects: [[x, y, w, h]] }, never under a roof. */
export const modelHomeSnowRects = (home) => (Array.isArray(home?.openAir) ? { rects: home.openAir.map(([x1, y1, x2, y2]) => [x1, y1, x2 - x1, y2 - y1]) } : null);

/** PURE: the whole home as one picture (js/home-shot.js): every room, the roof and the yard. */
export const modelShotFrame = (home) => (home ? { x: 0, y: 0, w: home.size[0], h: home.size[1] } : null);

/** PURE: whether (x, y) has open sky over it, in a home with those `rects`. */
export const underOpenAir = ({ rects = [] } = {}, x, y) => rects.some(([l, t, w, h]) => x >= l && x <= l + w && y >= t && y <= t + h);

/** The home drawn: the street renderer's view, with what a home scene's background says of itself. `house`: a snow home's (js/snow-homes.js); `beds`: what covers its roof beds (js/roof-beds.js). */
export function modelHomeBackground(engine, file, room, house = '', beds = null) {
  const street = withSnowHome(modelHomeStreet(withRoofBeds(file, beds), room), house);
  const view = engine.buildStreetScene(street, { available: decos });
  view.walls = wallsScreen(street); // its ladders
  view.barriers = modelHomeBarriers(street);
  view.houseX = 0;
  view.houseY = 0;
  view.modelHome = file.home.layout;
  // Out of doors as its show home's street is: the clock's sky and light, the rooms inside lit by their lamps.
  view.homePlace = 'street';
  view.skyGradient = file.gradient?.top && file.gradient?.bottom ? { top: file.gradient.top, bottom: file.gradient.bottom } : null;
  view.nightInside = modelNightInside(file.home);
  view.snowOutdoors = modelHomeSnowRects(file.home);
  return view;
}

/* ------------------------------------------------------------------ */
/* Doors and stairs                                                   */
/* ------------------------------------------------------------------ */

/** PURE: what a stair says: { verb, tip }: up or down, and to which room. */
export function stairWords(home, stair) {
  const up = stair.toY < stair.y;
  const to = modelRoomAt(modelHomeOf(home.layout), stair.toX, stair.toY)?.label;
  const where = to ? `the ${to}` : MODEL_SCENE_TEXT.yard;
  return { up, verb: up ? MODEL_SCENE_TEXT.goUp : MODEL_SCENE_TEXT.goDown, tip: up ? MODEL_SCENE_TEXT.upTo(where) : MODEL_SCENE_TEXT.downTo(where) };
}

/** The front door and the stairs, in the entity layer as a street's doors are: [{ door, stair (null: the front door), sprite }]. */
export function drawModelDoors(engine, file, house = '') {
  const { home } = withSnowHome(file, house);
  return home.doors.map((door) => {
    const { sprite } = buildDoorSprite(engine.PIXI, door, decos);
    sprite._worldHitW = Math.max(40, door.w || 60);
    sprite._worldHitH = Math.max(60, door.h || 110);
    sprite.label = `model-home-${door.id}`;
    engine.entityLayer.addChild(sprite);
    return { door, stair: home.stairs.find((s) => s.id === door.id) || null, sprite };
  });
}

/** The Back Gate's post at the far end of a snow home's yard (its fence is in the picture), its one arm to the left; null in a home with none. */
function drawModelGate(engine, { gate }) {
  if (!gate) return null;
  const post = oneArmSignpost(engine.PIXI, MODEL_SCENE_TEXT.gateLabel, { left: true });
  for (const board of post.signBoards || []) board.tip = MODEL_SCENE_TEXT.gateLabel;
  Object.assign(post, { x: gate.x, y: gate.y + 2, zIndex: 20, label: 'model-home-gate', _worldHitW: GATE_HIT.w, _worldHitH: GATE_HIT.h, _promptLift: GATE_HIT.prompt });
  engine.entityLayer.addChild(post);
  return post;
}

/** A snow home's own chimney smokes over its roof as the one on the street does (`who`: js/home-front.js smokes). */
function smokeOver(engine, layout, house, who) {
  const at = layout === SNOW_LAYOUT ? snowChimney(house) : null;
  if (at) dressChimney(engine.PIXI, engine.entityLayer, at, who);
}

/** PURE: a stair by its id. */
export const modelStair = (layout, id) => modelHomeFile(layout)?.home.stairs.find((s) => s.id === id) || null;

/** Up or down a stair: you stand at its other end. True when done. */
export function takeModelStairs(engine, layout, id) {
  const stair = modelStair(layout, id);
  const p = engine.player;
  if (!stair || !p) return false;
  Object.assign(p, { x: stair.toX, y: stair.toY, vx: 0, vy: 0, onGround: true });
  engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
  engine.snapCamera?.();
  engine.setData?.('homeModelStairs', `${stair.id}>${stair.to}`);
  return true;
}

/* ------------------------------------------------------------------ */
/* Where you stand                                                    */
/* ------------------------------------------------------------------ */

/** PURE: just inside the front door. */
export function modelArrival(home) {
  return { x: home.entry.x - ARRIVE_IN, y: home.entry.y };
}

/** PURE: (x, y) on the home's own ground: x inside it, y the floor your feet are on or over; the lowest floor there with no y, or none under it. */
export function modelStand(file, lines, x, y = null) {
  const at = Math.max(40, Math.min(file.home.size[0] - 40, Math.round(x)));
  const floors = lines.filter((p) => p.pc_perm !== 1 && p.x2 > p.x1 && at >= p.x1 && at <= p.x2)
    .map((p) => p.y1 + ((p.y2 - p.y1) * (at - p.x1)) / (p.x2 - p.x1))
    .sort((a, b) => a - b);
  const under = Number.isFinite(y) ? floors.find((f) => f >= y - 12) : null;
  return { x: at, y: under ?? floors.at(-1) ?? file.home.entry.y };
}

/* ------------------------------------------------------------------ */
/* The owner's scene                                                  */
/* ------------------------------------------------------------------ */

/**
 * Your model home (homes-feature homeScene). `deps`: { at, decor, cult, featureId, homeX, setScene, addFurnitureLayers,
 * renderFurniture, spawnCultivations, afterEnter }. The file must be here (loadModelHome).
 */
export function modelHomeScene(engine, deps) {
  const { at, decor, cult, featureId, homeX, setScene, addFurnitureLayers, renderFurniture, spawnCultivations, afterEnter } = deps;
  const file = modelHomeFile(at.layout);
  if (!file) throw new Error(`model home ${at.layout} is not here yet`);
  const { home } = file;
  const background = modelHomeBackground(engine, file, at.room, at.house, decor?.roofBeds);
  const lines = [...background.platformsScreen];
  const start = modelArrival(home);
  /** Where to stand: a spot asked for, else (a reload inside) where you last were, else the front door. */
  const spot = (opts = {}) => {
    if (opts.arrive === 'exact' && Number.isFinite(opts.spawnX)) return modelStand(file, lines, opts.spawnX, Number.isFinite(opts.spawnY) ? opts.spawnY : engine.player?.y);
    if (homeX(engine) != null) {
      const y = Number(engine.param?.('homey'));
      return modelStand(file, lines, homeX(engine), engine.param?.('homey') != null && Number.isFinite(y) ? y : home.entry.y);
    }
    if (Number.isFinite(at.x) && Number.isFinite(at.y)) return modelStand(file, lines, at.x, at.y);
    return start;
  };
  return {
    tsid: homeRoomKey('model', at.room),
    label: at.label || MODEL_SCENE_TEXT.fallbackLabel,
    hubName: at.hall || '',
    width: home.size[0],
    groundY: home.entry.y,
    background,
    modelHome: true,
    spawnFor: (opts) => spot(opts).x,
    spawnYFor: (x, opts) => spot(opts).y,
    spawnTargets() {
      const scene = {
        room: 'interior',
        model: true,
        modelRoom: at.room,
        layout: at.layout,
        background,
        furnitureLayer: null,
        furnitureFrontLayer: null,
        ghost: null,
        markers: null,
      };
      setScene(scene);
      let front = null;
      for (const { door, stair, sprite } of drawModelDoors(engine, file, at.house)) {
        const words = stair ? stairWords(home, stair) : null;
        const target = engine.register({
          classId: stair ? MODEL_STAIRS_CLASS : MODEL_DOOR_CLASS,
          featureId,
          label: stair ? stair.label : MODEL_SCENE_TEXT.doorLabel,
          subtitle: stair ? words.tip : MODEL_SCENE_TEXT.leaveTip(at.hall),
          sprite,
          state: { room: 'model', ...(stair ? { stairs: door.id } : {}) },
        });
        // A click on a stair or the door goes through it, as a street's doors do (js/world-context-menu.js firstVerb).
        target.firstVerb = true;
        if (!stair) front = target;
      }
      const gate = drawModelGate(engine, home);
      if (gate) engine.register({ classId: MODEL_GATE_CLASS, featureId, label: MODEL_SCENE_TEXT.gateLabel, subtitle: MODEL_SCENE_TEXT.leaveTip(at.hall), sprite: gate, state: { room: 'model' } });
      smokeOver(engine, at.layout, at.house, { own: true });
      if (hasSnowHatch(at.house)) engine.register({ classId: MODEL_HATCH_CLASS, featureId, label: SNOW_HATCH_TEXT.label, subtitle: SNOW_HATCH_TEXT.out, sprite: drawLoftHatch(engine), state: { room: 'model' } }).firstVerb = true;
      return { door: front };
    },
    enter() {
      const layers = addFurnitureLayers(engine, 0, 0);
      deps.scene().furnitureLayer = layers.back;
      deps.scene().furnitureFrontLayer = layers.front;
      renderFurniture(engine);
      spawnCultivations(engine, cult);
      afterEnter(engine);
      engine.setData?.('homeModel', `${at.room}:${at.layout}:${at.street}:${at.lot}`);
      engine.setData?.('homeModelYard', cult.items.map((r) => `${r.protoClass.replace('proto_', '')}@${r.rx}`).join(','));
      engine.setData?.('homeModelPieces', String(decor.placed.length));
    },
  };
}

/** PURE: the front door or a stair of a model home of yours: Enter goes through it as through a street's door. */
export const isModelHomeDoor = (target) => [MODEL_DOOR_CLASS, MODEL_GATE_CLASS, MODEL_STAIRS_CLASS, MODEL_HATCH_CLASS].includes(target?.classId);

/** The verbs of its door and stairs, or null for any other target. PURE. */
export function modelHomeVerbs(target, layout) {
  if (target?.classId === MODEL_DOOR_CLASS || target?.classId === MODEL_GATE_CLASS) {
    return [{ id: 'model_leave', label: MODEL_SCENE_TEXT.leaveVerb, tooltip: target.subtitle || '', enabled: true, reason: '', primary: true, durationMs: 0 }];
  }
  if (target?.classId === MODEL_HATCH_CLASS) return [snowHatchVerb('model_roof')];
  if (target?.classId === MODEL_STAIRS_CLASS) {
    const file = modelHomeFile(layout);
    const stair = modelStair(layout, target.state?.stairs);
    if (!file || !stair) return [];
    const words = stairWords(file.home, stair);
    return [{ id: 'model_stairs', label: words.verb, tooltip: words.tip, enabled: true, reason: '', primary: true, durationMs: 0 }];
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* A guest's scene                                                    */
/* ------------------------------------------------------------------ */

/**
 * The owner's model home as they keep it, for a guest (homes-feature visitorHomeScene, which hands over the owner's decor and
 * yard already read; the file must be here, loadModelHome). `room` its number, `house` which of the winter houses a snow home is, `at` its address ({ label, hall }). `parts`:
 * { decor, cult, plots, livePatches, renderOrder, setBandSlots, addFurnitureLayers, furnitureHolder, furnitureView, drawYard }.
 * Answers what engine.enterScene takes, as an apartment's or a treehouse's, and populate(engine), which draws what stands there:
 * { exit (the front door's sprite), gate (the yard's, or null), stairs [{ stair, sprite, words }], gardens, pieces, roomX }.
 */
export function visitorModelHomeScene(engine, { layout, room, house = '', parts, drawn = null }) {
  const file = modelHomeFile(layout);
  if (!file) return null;
  const { home } = file;
  const background = modelHomeBackground(engine, file, room, house, parts.decor?.roofBeds);
  const lines = [...background.platformsScreen];
  const start = modelArrival(home);
  const furniture = parts.renderOrder(parts.decor).map((item) => ({ ...item }));
  return {
    width: home.size[0],
    height: background.worldH,
    groundY: home.entry.y,
    background,
    platforms: background.platformsScreen,
    barriers: background.barriers,
    walls: background.walls,
    spawnX: start.x,
    spawnYFor: (sx, y = null) => (sx === start.x ? start.y : modelStand(file, lines, sx, y).y),
    floor: 0,
    modelHome: true,
    layout,
    pen: home.pen,
    populate(eng) {
      const layers = parts.addFurnitureLayers(eng, 0, 0);
      parts.setBandSlots(layers, furniture);
      const pieces = [];
      furniture.forEach((item, i) => {
        const box = parts.furnitureView(eng.PIXI, item);
        box.zIndex = i;
        parts.furnitureHolder(layers, item).addChild(box);
        pieces.push({ item, box });
      });
      const doors = drawModelDoors(eng, file, house);
      smokeOver(eng, layout, house, parts.smoke || {});
      const gardens = parts.drawYard(eng, parts.cult, home.entry.y, 0, { drawn, plots: parts.plots, livePatches: parts.livePatches });
      return {
        exit: doors.find((d) => !d.stair)?.sprite || null,
        gate: drawModelGate(eng, home),
        hatch: hasSnowHatch(house) ? drawLoftHatch(eng) : null,
        stairs: doors.filter((d) => d.stair).map(({ stair, sprite }) => ({ stair, sprite, words: stairWords(home, stair) })),
        gardens,
        pieces,
        roomX: 0,
      };
    },
  };
}

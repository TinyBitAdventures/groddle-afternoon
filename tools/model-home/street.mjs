/**
 * The Large Alakol Model Home's street JSON (I441), from the measured layout in layout.json.
 *
 * Measure: the saved whole-street pictures (GoodnightGroddleArchive FullStreetTemplates/Alakol/Large
 * Alakol Model Home .png and seven more like it, reference only) are 4500 x 1400, and the house pieces
 * of source/homes_alakol land on them at their own size to under a pixel, so a picture pixel is a world
 * pixel. A whole-street Snap draws each far layer stretched to the street (LocationRenderer.as
 * getSnapshot 692-703), and players' Snaps taken from a moving camera give those layers' real widths:
 * 4230 (0.94) and 4050 (0.9). layout.json keeps every deco in picture px: { n sprite, g layer, x centre,
 * b bottom, w, h, r degrees, flip }.
 *
 * Floors: where feet and dropped things stand in 21 players' Snaps (reference only), FLOORS below.
 * PURE: no files, no clock.
 */
import { MODEL_HOME_HUB, MODEL_HOME_LABEL, MODEL_HOME_SOURCE_TSID, MODEL_HOME_TSID, WAY_LABEL, WAY_TSID } from '../../public/js/model-home.js?v=008ba9cc';

export const BOUNDS = Object.freeze({ l: -2250, r: 2250, t: -1400, b: 0 });
const W = BOUNDS.r - BOUNDS.l;
const H = BOUNDS.b - BOUNDS.t;
/** Picture px to world. */
const wx = (px) => Math.round(px + BOUNDS.l);
const wy = (py) => Math.round(py + BOUNDS.t);

/** Each floor's walk line in picture px, left to right. */
export const FLOORS = Object.freeze({
  // The yard: in the pen (feet at 1288), up past the trees (1262, 1247), down to the garden's path (a row of
  // eggs, 1296 to 1313) and along the front of the house to the cliff (a bean tree, 1345).
  yard: [[0, 1288], [665, 1288], [1065, 1262], [1633, 1247], [1950, 1278], [2118, 1296], [2276, 1310], [2700, 1314], [3390, 1314], [3900, 1330], [4233, 1345], [4500, 1345]],
  // The living room and its balcony: feet at 912 on every one.
  main: [[1866, 912], [4500, 912]],
  // The roof garden (feet at 446, 447, 448) and the top floor behind it (424 at the pillar, about 406 inside).
  top: [[1968, 446], [3105, 446], [3230, 424], [3500, 407], [4330, 407]],
  // The balcony's side rail: people stood all along it (898, 857, 836).
  rail: [[1856, 900], [1938, 857], [1977, 836], [2150, 745]],
});

/** Things that stop you, in picture px: the foot of the balcony's rail (jump and you are on
 * it) and the cliff inside the top floor. */
const WALLS = Object.freeze([
  { id: 'wall_model_home_balcony', x: 1874, y: 896, h: 16 },
  { id: 'wall_model_home_top_cliff', x: 4326, y: 104, h: 303 },
]);

const STAIRS = 'The stairs';
/**
 * The doors, picture px (x centre, y bottom): the glass front doors in the cliff and the two flights of
 * stairs. `to` is the door you come out of. Which leads where follows the arrows on them: down from the
 * top floor to the living room, down from the living room to the yard.
 */
export const DOORS = Object.freeze({
  front: { id: 'door_model_home_front', sprite: 'door_asset_main_entrance', floor: 'main' },
  topDown: { id: 'door_model_home_top_down', sprite: 'door_asset_alakol_stairs_down_1', floor: 'top', to: 'mainUp' },
  mainUp: { id: 'door_model_home_main_up', sprite: 'door_asset_alakol_stairs_up_1', floor: 'main', to: 'topDown' },
  mainDown: { id: 'door_model_home_main_down', sprite: 'door_asset_alakol_stairs_down_1', floor: 'main', to: 'yardUp' },
  yardUp: { id: 'door_model_home_yard_up', sprite: 'door_asset_alakol_stairs_up_1', floor: 'yard', to: 'mainDown' },
});

/** The y of floor `name` at picture x. */
export function floorAt(name, x) {
  const p = FLOORS[name];
  const i = Math.max(0, Math.min(p.length - 2, p.findIndex((q, k) => k < p.length - 1 && x <= p[k + 1][0])));
  const [[x1, y1], [x2, y2]] = [p[i], p[i + 1]];
  return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
}

/** The layers, back to front; `w` is the layer's own width (see the top). Filters read off the pictures. */
export const LAYERS = Object.freeze([
  { g: 'L2', id: 'T_model_home_sea', name: 'bg_2', z: -2, w: 4050, filters: { brightness: 28, contrast: -37, saturation: -30 } },
  { g: 'L1', id: 'T_model_home_trees', name: 'bg_1', z: -1, w: 4230, filters: { brightness: 18, contrast: -45, saturation: -39 } },
  { g: 'mg', id: 'middleground', name: 'middleground', z: 0, w: W, filters: { brightness: 24, contrast: -24, saturation: -20 } },
  { g: 'mp', id: 'middleplus', name: 'middleplus', z: 1, w: W, filters: { brightness: 24, contrast: -24, saturation: -20 } },
]);

function layerOf(def, decos) {
  const k = def.w / W;
  const middle = def.g === 'mg';
  return {
    id: def.id,
    name: def.name,
    z: def.z,
    w: def.w,
    h: H,
    decos: decos.filter((d) => d.g === def.g).map((d, i) => ({
      sprite: d.n,
      // The middleground is placed in the world, every other layer from its own left top corner.
      x: middle ? wx(d.x) : Math.round(d.x * k),
      y: middle ? wy(d.b) : Math.round(d.b),
      w: Math.round(d.w * k),
      h: Math.round(d.h),
      z: i + 1,
      r: Math.round((d.r || 0) * 10) / 10,
      ...(d.flip ? { flip: true } : {}),
    })),
    filters: { ...def.filters },
  };
}

/**
 * @param {{ decos: object[], doors: Record<string, { x:number, b:number, w:number, h:number }> }} layout layout.json
 * @param {{ wayOut?: { x:number, y:number, arrive:{x:number,y:number} } | null }} ctx where the front doors let you out
 */
export function modelHomeStreet(layout, { wayOut = null } = {}) {
  const platforms = Object.entries(FLOORS).flatMap(([name, pts]) => pts.slice(1).map(([x2, y2], i) => ({
    id: `plat_model_home_${name}_${i + 1}`, x1: wx(pts[i][0]), y1: wy(pts[i][1]), x2: wx(x2), y2: wy(y2), pc_perm: -1, item_perm: -1,
  })));
  const spot = (key) => {
    const x = Math.round(layout.doors[key].x);
    return { x, y: Math.round(floorAt(DOORS[key].floor, x)) };
  };
  const doors = Object.entries(DOORS).map(([key, d]) => {
    const box = layout.doors[key];
    const at = d.to ? spot(d.to) : null;
    return {
      id: d.id,
      x: Math.round(box.x),
      y: Math.round(box.b),
      w: Math.round(box.w),
      h: Math.round(box.h),
      sprite: d.sprite,
      key_id: 0,
      requires_level: 0,
      is_locked: false,
      hidden: false,
      connect: d.to
        ? { tsid: MODEL_HOME_SOURCE_TSID, label: STAIRS, street: MODEL_HOME_TSID, x: wx(at.x), y: wy(at.y), hub_id: MODEL_HOME_HUB.hubId, arrive: at }
        : { tsid: `L${WAY_TSID.slice(1)}`, label: WAY_LABEL, street: WAY_TSID, ...(wayOut || {}), hub_id: MODEL_HOME_HUB.hubId },
    };
  });
  const barriers = WALLS.map((w) => ({ id: w.id, x: wx(w.x), y: wy(w.y), h: w.h, pc_perm: null }));
  const layers = LAYERS.map((def) => layerOf(def, layout.decos));
  return {
    source: `reconstruction: ${MODEL_HOME_LABEL} (${MODEL_HOME_SOURCE_TSID}, not in tinyspeck/glitch-locations); layout measured on the archived whole-street pictures (reference only); CC0 decos of source/homes_alakol and Alakol's streets`,
    reconstructed: true,
    tsid: MODEL_HOME_TSID,
    label: MODEL_HOME_LABEL,
    ...MODEL_HOME_HUB,
    swf_file: 'homes_alakol.swf,groddle1.swf,alakol1.swf',
    bounds: { ...BOUNDS },
    platforms,
    layers,
    signposts: [],
    doors,
    barriers,
    stats: { platformCount: platforms.length, layerCount: layers.length, decoCount: layers.reduce((n, l) => n + l.decos.length, 0), signpostCount: 0, doorCount: doors.length, ladderCount: 0, barrierCount: barriers.length },
    // Read off the pictures' open sky; Alakol's other streets have the same two colours.
    gradient: { top: '9DBCCC', bottom: '4D4D4D' },
    ladders: [],
    why: {
      street: 'inc_data_maps_prod.js:16577 (hub 76 Alakol) and locations/location.js:2840 (a model home, shown as a location though no map draws it); its location file was never published.',
      bounds: 'The whole-street pictures are 4500 x 1400 and hold the house pieces at their own size, so one picture px is one world px. Where 0,0 stood is unknown.',
      floors: 'Where feet and dropped things stand in players\' Snaps of the place (feet at 1288 in the pen, 912 in the living room and on the balcony, 446 in the roof garden, about 406 on the top floor).',
      stairs: 'The four stairs doors carry Tiny Speck\'s own up and down arrows; each leads to the one it must meet.',
      wayOut: 'The glass front doors in the cliff, to Torpan Cleft (ours). Navran Dissent\'s file lists this street (LCR8F1FLBI12F2H.xml geometry sources), so that was the way once, but its road is shut until a street project opens it; Torpan Cleft has the subway and is open to everyone.',
      guessed: 'Where x 0 stood; that the front doors were the way out; the exact slopes between the spots feet were seen at; the walls at the balcony rail and the cliff; the ground under the grass where the pictures\' own pieces could not be told apart. Empty of plots, trees, animals and quoins on purpose (Austin, I441).',
    },
  };
}

export function modelHomeIndexEntry(street) {
  return { label: street.label, file: `assets/streets/${street.tsid}.json`, hubId: street.hubId, hubName: street.hubName, platforms: street.platforms.length, decos: street.stats.decoCount, reconstructed: true };
}

/** The arm Torpan Cleft's east signpost gains (it had two; Glitch's posts carry up to five). */
export const WAY_POST = 'signpost_1';
export function wayArm(street) {
  const x = Math.round(street.doors[0].x);
  return { tsid: MODEL_HOME_SOURCE_TSID, label: MODEL_HOME_LABEL, hub_id: MODEL_HOME_HUB.hubId, arrive: { x, y: Math.round(floorAt('main', x)) } };
}

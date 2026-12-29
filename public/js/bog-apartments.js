/**
 * Firebog Bottletree Apartments (Austin 2026-12-15 #1324 / #1328, expanded 2026-12-21 to the three other
 * Firebog hubs): hollow Bottletree apartment buildings built from Tiny Speck's sole surviving Shimla Mirch
 * apartment template, SM Apartment 01 (GCR18H2DTFS17FB, CC0):
 * - Froughtful Villa Apartments (GQF0100000001) on Froughtful Fen (Shimla Mirch, hub 63)
 * - Amerran Villa Apartments    (GQF0200000001) on Amerran Huddles (Chakra Phool, hub 72)
 * - Oulanka Villa Apartments    (GQF0300000001) on Oulanka End (Jethimadh, hub 71)
 * - Coci Villa Apartments       (GQF0400000001) on Coci Muttah (Kalavana, hub 99)
 *
 * What Glitch had (GameServerJS groups/quarter.js, inc_data_pols_prod.js, CC0):
 * - Shimla Mirch's Bottletree apartments were single-street multi-pod quarters (`quarter_style = 'single'`),
 *   entered through a door on a giant Bottletree's wooden balcony out on the parent street.
 * - Each apartment door inside used Tiny Speck's `door_asset_bottletree_apartment` (148 x 175, CC0) with its
 *   tree-ring oval number plaque (`plate`, digit_0..digit_9, digit_y = 20) and stitched "For Sale" slip (`sign`).
 * - The archived template GCR18H2DTFS17FB ("SM Apartment 01") stays untouched in hub 70 (NO_WAY_IN); this module
 *   instantiates each live building (noMap: true) from it and wires its entrance door onto the parent street's
 *   Bottletree balcony.
 *
 * PURE (no Pixi, no DOM); tools/build-rebuilt-rooms.mjs writes each building's street JSON and updates its parent.
 */

import { isBogQuarterStreet } from './bog-quarters.js?v=00000000';

export const FROUGHTFUL_VILLA_TSID = 'GQF0100000001';
export const FROUGHTFUL_VILLA_TEMPLATE_TSID = 'GCR18H2DTFS17FB';
export const FROUGHTFUL_FEN_TSID = 'GTJ103U2KJK1BLG';
export const FROUGHTFUL_FEN_DOOR_ID = 'door_froughtful_villa';
export const FROUGHTFUL_FEN_SIGN_ID = 'sign_froughtful_villa';
export const FROUGHTFUL_VILLA_EXIT_DOOR_ID = 'door_1300743182545';

export const AMERRAN_VILLA_TSID = 'GQF0200000001';
export const AMERRAN_HUDDLES_TSID = 'GTJ11HQLJUV1R15';
export const OULANKA_VILLA_TSID = 'GQF0300000001';
export const OULANKA_END_TSID = 'GIF10O20NQU1B2P';
export const COCI_VILLA_TSID = 'GQF0400000001';
export const COCI_MUTTAH_TSID = 'GA9QOQAL96A2L2K';

/** Tiny Speck's Bottletree apartment door (source/firebog/door_asset_bottletree_apartment.swf, CC0). */
export const BOTTLETREE_APARTMENT_DOOR = Object.freeze({
  sprite: 'door_asset_bottletree_apartment',
  w: 148,
  h: 175,
});

/** Entrance door on Froughtful Fen's left giant Bottletree balcony (plat_1300906158277: -1841..-1714 at y -441). */
export const FROUGHTFUL_FEN_ENTRY = Object.freeze({
  door: Object.freeze({
    id: FROUGHTFUL_FEN_DOOR_ID,
    sprite: 'door_asset_bottletree_centered',
    x: -1778,
    y: -441,
    w: 158,
    h: 187,
  }),
  sign: Object.freeze({
    id: FROUGHTFUL_FEN_SIGN_ID,
    sprite: 'sign_apartment_shimla',
    x: -1940,
    y: -492,
    w: 132,
    h: 72,
    z: 205,
  }),
});

/** Arrival point inside a Bog Villa building (in front of the middle-center exit door on the blue rug). */
export const FROUGHTFUL_VILLA_ARRIVE = Object.freeze({ x: 998, y: 886 });

/**
 * Ten Bottletree apartments across the three walkable pod tiers of GCR18H2DTFS17FB (bounds 0..2000 x 0..1400):
 * - Bottom-left pod (101) centered over its green rug, bottom-right pod (102-104) under its lanterns.
 * - Middle-left pod (201) centered over its blue rug (reachable via the wood_steps_1 stairs).
 * - Top great pod (301-305) spaced 250 px apart across the flat floor under the 9-lantern chandelier.
 * Each row's `y` is the door foot resting on the back-wall floor seam; `ground` is the walkable floor in front.
 */
export const FROUGHTFUL_VILLA_SPOTS = Object.freeze([
  Object.freeze({ lot: 101, x: 272, y: 1312, ground: 1317 }),
  Object.freeze({ lot: 102, x: 1245, y: 1326, ground: 1342 }),
  Object.freeze({ lot: 103, x: 1445, y: 1331, ground: 1348 }),
  Object.freeze({ lot: 104, x: 1645, y: 1336, ground: 1353 }),
  Object.freeze({ lot: 201, x: 268, y: 642, ground: 651 }),
  Object.freeze({ lot: 301, x: 565, y: 352, ground: 371 }),
  Object.freeze({ lot: 302, x: 815, y: 352, ground: 370 }),
  Object.freeze({ lot: 303, x: 1065, y: 352, ground: 369 }),
  Object.freeze({ lot: 304, x: 1315, y: 352, ground: 368 }),
  Object.freeze({ lot: 305, x: 1565, y: 352, ground: 366 }),
]);

/** How strongly the hollow trunk around a themed building's rooms is washed in its hub's colour (%). */
const TRUNK_TINT = 55;

/**
 * All four Firebog Bottletree apartment buildings (one per Firebog hub).
 * Each building sits behind a Bottletree balcony door on its parent street and uses the archived
 * SM Apartment 01 template with a subtle hub-matched palette tint on the three non-Shimla hubs.
 */
export const BOG_APARTMENT_BUILDINGS = Object.freeze([
  Object.freeze({
    id: 'FV',
    tsid: FROUGHTFUL_VILLA_TSID,
    name: 'Froughtful Villa Apartments',
    tower: 'froughtful',
    parent: FROUGHTFUL_FEN_TSID,
    parentLabel: 'Froughtful Fen',
    hubId: '63',
    hubName: 'Shimla Mirch',
    had: 'Froughtful Villa Apartments was a hollow Bottletree apartment building off Froughtful Fen in Shimla Mirch',
    entry: FROUGHTFUL_FEN_ENTRY,
    arrive: FROUGHTFUL_VILLA_ARRIVE,
    spots: FROUGHTFUL_VILLA_SPOTS,
    theme: null,
  }),
  Object.freeze({
    id: 'AV',
    tsid: AMERRAN_VILLA_TSID,
    name: 'Amerran Villa Apartments',
    tower: 'amerran',
    parent: AMERRAN_HUDDLES_TSID,
    parentLabel: 'Amerran Huddles',
    hubId: '72',
    hubName: 'Chakra Phool',
    had: 'Amerran Villa Apartments is a hollow Bottletree apartment building off Amerran Huddles in Chakra Phool',
    // Right-hand Bottletree balcony (bottletree_body3 at 2015,-568 + walkway_2 at 1998,-641, plat 1862..2113 at -677).
    entry: Object.freeze({
      door: Object.freeze({
        id: 'door_amerran_villa',
        sprite: 'door_asset_bottletree_centered',
        x: 1995,
        y: -677,
        w: 158,
        h: 187,
      }),
      sign: Object.freeze({
        id: 'sign_amerran_villa',
        sprite: 'sign_apartment_shimla',
        x: 1805,
        y: -726,
        w: 132,
        h: 72,
        z: 250,
      }),
    }),
    arrive: FROUGHTFUL_VILLA_ARRIVE,
    spots: FROUGHTFUL_VILLA_SPOTS,
    // Deep twilight Chakra Phool mood inside the hollow Bottletree.
    theme: Object.freeze({
      gradient: Object.freeze({ top: '120B18', bottom: '1D1418' }),
      filter: Object.freeze({ brightness: -4, tintColor: 0x5b3f86, tintAmount: 24 }),
    }),
  }),
  Object.freeze({
    id: 'OV',
    tsid: OULANKA_VILLA_TSID,
    name: 'Oulanka Villa Apartments',
    tower: 'oulanka',
    parent: OULANKA_END_TSID,
    parentLabel: 'Oulanka End',
    hubId: '71',
    hubName: 'Jethimadh',
    had: 'Oulanka Villa Apartments is a hollow Bottletree apartment building off Oulanka End in Jethimadh',
    // Center Bottletree balcony (bottletree_body2 at -138,-53 + walkway_2 at -139,-121, plat -268..-45 at -162..-172).
    entry: Object.freeze({
      door: Object.freeze({
        id: 'door_oulanka_villa',
        sprite: 'door_asset_bottletree_centered',
        x: -140,
        y: -164,
        w: 158,
        h: 187,
      }),
      sign: Object.freeze({
        id: 'sign_oulanka_villa',
        sprite: 'sign_apartment_shimla',
        // Over the door, whole on the trunk: beside it the board hung off the trunk's edge.
        x: -140,
        y: -357,
        w: 132,
        h: 72,
        z: 75,
      }),
    }),
    arrive: FROUGHTFUL_VILLA_ARRIVE,
    spots: FROUGHTFUL_VILLA_SPOTS,
    // Warm golden-olive Jethimadh daylight mood inside the hollow Bottletree.
    theme: Object.freeze({
      gradient: Object.freeze({ top: '282610', bottom: '322E14' }),
      filter: Object.freeze({ brightness: 6, tintColor: 0x9fa628, tintAmount: 24 }),
    }),
  }),
  Object.freeze({
    id: 'CV',
    tsid: COCI_VILLA_TSID,
    name: 'Coci Villa Apartments',
    tower: 'coci',
    parent: COCI_MUTTAH_TSID,
    parentLabel: 'Coci Muttah',
    hubId: '99',
    hubName: 'Kalavana',
    had: 'Coci Villa Apartments is a hollow Bottletree apartment building off Coci Muttah in Kalavana',
    // Center-right Bottletree balcony (bottletree_body2 at 753,-252 + walkway_2 at 745,-521, ladder at 684, plat 748..885 at -556..-572).
    entry: Object.freeze({
      door: Object.freeze({
        id: 'door_coci_villa',
        sprite: 'door_asset_bottletree_centered',
        x: 805,
        y: -563,
        w: 158,
        h: 187,
      }),
      sign: Object.freeze({
        id: 'sign_coci_villa',
        sprite: 'sign_apartment_shimla',
        // Over the door: beside it the board hung off the trunk with a knob of bark across it.
        x: 790,
        y: -756,
        w: 132,
        h: 72,
        z: 95,
      }),
    }),
    arrive: FROUGHTFUL_VILLA_ARRIVE,
    spots: FROUGHTFUL_VILLA_SPOTS,
    // Warm ochre-amber dusk Kalavana mood inside the hollow Bottletree.
    theme: Object.freeze({
      gradient: Object.freeze({ top: '2B1A12', bottom: '3A2215' }),
      filter: Object.freeze({ brightness: 6, tintColor: 0xd0702a, tintAmount: 24 }),
    }),
  }),
]);

const BOG_BY_TAIL = new Map(BOG_APARTMENT_BUILDINGS.map((b) => [b.tsid.slice(1), b]));

/** The apartment board's own face, as shares of its art (the frame's middle, clear of the shadow under it), and the room for words on it. */
const BOARD_FACE = Object.freeze({ x: 0.51, y: 0.44, w: 0.62, h: 0.56 });

/** The words on the board by a building's door on street `tsid` (ours: the art's face is bare): { text, x, y, w, h } about its middle, in street coordinates, or null. */
export function bogBoardWords(tsid) {
  const s = String(tsid || '');
  const b = s.length > 1 ? BOG_APARTMENT_BUILDINGS.find((x) => x.parent.slice(1) === s.slice(1)) : null;
  if (!b) return null;
  const { x, y, w, h } = b.entry.sign;
  return {
    text: b.name.replace(/ Apartments$/, '').replace(' ', '\n'),
    x: Math.round(x + (BOARD_FACE.x - 0.5) * w),
    y: Math.round(y - h + BOARD_FACE.y * h),
    w: Math.round(BOARD_FACE.w * w),
    h: Math.round(BOARD_FACE.h * h),
  };
}

/** Look up a Bog Apartment building config by its street TSID (either G/L prefix), or null. */
export function bogApartmentBuildingFor(tsid) {
  const s = String(tsid || '');
  return s.length > 1 ? BOG_BY_TAIL.get(s.slice(1)) || null : null;
}

/** #1674: the steps sit in front of the room backgrounds and the lobby baskets (z 8, 9), behind the door band. */
const BOG_STEPS_Z = 12;

/**
 * #1674 (The Catface; Austin 2026-12-21, Explainer dec-21-morning-calls call 3): steps up to pod 201. The
 * template is SM Apartment 01 as Tiny Speck left it, where pod 201 is reached only by a full-height jump onto
 * the lobby basket (its top 135 px over the lobby floor; a plain jump peaks at about 136) and a leap over the
 * chute down to 101. The villa players remember had Tiny Speck's Firebog log-slice steps there; that template
 * (sm_apartment_02..04) is lost. Ours: Tiny Speck's own `wood_steps_1` (CC0, used on Amerran Huddles and
 * Paijanne Feign), set over the top of the chute.
 *
 * 2026-12-22 (the same player's follow-up): you walk the whole way up now, with no hop. Two of the piece at Tiny Speck's own
 * size, the upper one's log ends tucked behind the pod's trunk wall and the lower one clear of the column, so
 * four treads climb from the lobby floor to pod 201's. One unbroken line runs up them (each tread as Paijanne
 * Feign lays it, a short slope between two), its top end on the pod's own floor, so there is no drop to the
 * chute and nothing to jump. The template's lip wall there (wall_1297896859095, 53 px) stays out. The line is
 * pc_perm -1: from below you still jump up through it, and the basket stands behind the steps.
 */
export const VILLA_STEPS = Object.freeze((() => {
  const w = 262;
  const h = 118;
  const top = { x: 469, y: 824 };
  const low = { x: 643, y: 910 };
  const line = [
    ['r4', 504, 720], // pod 201's floor ends here
    ['t4', top.x + 51, top.y - 64],
    ['r3', top.x + 95, top.y - 52],
    ['t2', top.x + 124, low.y - 101],
    ['r2', low.x + 4, low.y - 98],
    ['t1', low.x + 36, low.y - 68],
    ['r1', low.x + 95, low.y - 52],
    ['', low.x + 132, 904], // the lobby floor (924 to 894 over 559 to 880)
  ];
  const deco = (id, at, z) => Object.freeze({ sprite: 'wood_steps_1', x: at.x, y: at.y, w, h, z, r: 0, id });
  return {
    removeWalls: Object.freeze(['wall_1297896859095']),
    decos: Object.freeze([deco('villa_steps_201_top', top, BOG_STEPS_Z - 1), deco('villa_steps_201', low, BOG_STEPS_Z)]),
    platforms: Object.freeze(line.slice(0, -1).map(([id, x1, y1], i) =>
      Object.freeze({ id: `plat_villa_steps_${id}`, x1, y1, x2: line[i + 1][1], y2: line[i + 1][2], pc_perm: -1, item_perm: -1 }))),
  };
})());

/** True where the doors lead to Bottletree rooms (either G/L prefix): a Bog Apartment building, or a street of Bottletree homes (js/bog-quarters.js). */
export function isBogApartmentStreet(tsid) {
  return bogApartmentBuildingFor(tsid) !== null || isBogQuarterStreet(tsid);
}

/** Z-index base for Bottletree apartment doors inside a Bog Villa (above room_background* 0..13, below props 54..135). */
export const BOG_DOOR_Z_BASE = 14;
const BOG_PROP_Z_SHIFT = 40;

/**
 * Build a Bog Apartment building street from Tiny Speck's archived SM Apartment 01 template (GCR18H2DTFS17FB):
 * unhides its middle-center exit door back to the parent street, shifts middleground props (z >= 14) above the
 * apartment door band, mounts the 10 Bottletree apartment doors + plates + For Sale art, and applies any
 * hub-specific palette tint (`building.theme`).
 */
export function bogVillaStreet(building, template, { parentArrive, quarter, doorDecos = [] }) {
  const street = JSON.parse(JSON.stringify(template));
  street.tsid = building.tsid;
  street.label = building.name;
  street.internalLabel = building.name;
  street.hubId = building.hubId;
  street.hubName = building.hubName;
  street.noMap = true;
  street.source = `rebuilt from ${FROUGHTFUL_VILLA_TEMPLATE_TSID} (SM Apartment 01, CC0)`;
  street.quarter = quarter;

  if (building.theme?.gradient) {
    street.gradient = { ...building.theme.gradient };
  }

  const mg = (street.layers || []).find((l) => l.name === 'middleground');
  if (!mg) throw new Error('SM Apartment 01 template has no middleground layer');
  if (building.theme?.filter) {
    for (const layer of street.layers || []) {
      if (layer.name === 'middleground' || layer.name === 'T_1297896140429') {
        // Players are drawn in the middleground and take its tint, so its share stays small; the hollow trunk around the rooms carries the hub's colour.
        const trunk = layer.name !== 'middleground';
        layer.filters = { ...(layer.filters || {}), ...building.theme.filter, ...(trunk ? { tintAmount: TRUNK_TINT } : {}) };
      }
    }
  }
  const existing = (mg.decos || [])
    .filter((d) => !String(d.id || '').startsWith('apt_'))
    .map((d) => ({ ...d, z: (Number(d.z) || 0) >= BOG_DOOR_Z_BASE ? (Number(d.z) || 0) + BOG_PROP_Z_SHIFT : (Number(d.z) || 0) }));
  const stepDecos = new Set(VILLA_STEPS.decos.map((d) => d.id));
  mg.decos = [...existing.filter((d) => !stepDecos.has(d.id)), ...VILLA_STEPS.decos.map((d) => ({ ...d })), ...doorDecos];
  const stepIds = new Set(VILLA_STEPS.platforms.map((p) => p.id));
  street.platforms = [...(street.platforms || []).filter((p) => !stepIds.has(p.id)), ...VILLA_STEPS.platforms.map((p) => ({ ...p }))];
  street.barriers = (street.barriers || []).filter((b) => !VILLA_STEPS.removeWalls.includes(b.id));

  const exitDoor = (street.doors || []).find((d) => d.id === FROUGHTFUL_VILLA_EXIT_DOOR_ID) || street.doors?.[0];
  if (!exitDoor) throw new Error('SM Apartment 01 template has no exit door');
  exitDoor.hidden = false;
  exitDoor.is_locked = false;
  exitDoor.connect = {
    tsid: `L${building.parent.slice(1)}`,
    label: building.parentLabel,
    street: building.parent,
    x: building.entry.door.x,
    y: building.entry.door.y,
    hub_id: building.hubId,
    arrive: { x: parentArrive.x, y: parentArrive.y },
  };
  street.stats = {
    ...(street.stats || {}),
    decoCount: (street.layers || []).reduce((n, l) => n + (l.decos?.length || 0), 0),
    doorCount: (street.doors || []).length,
  };
  return street;
}

/** Backwards-compatible builder for Froughtful Villa Apartments (GQF0100000001). */
export function froughtfulVillaStreet(template, { fenArrive, quarter, doorDecos = [] }) {
  return bogVillaStreet(BOG_APARTMENT_BUILDINGS[0], template, { parentArrive: fenArrive, quarter, doorDecos });
}

/** Index row for a Bog Villa Apartments street in assets/streets/index.json. */
export function froughtfulVillaIndexEntry(street) {
  return {
    tsid: street.tsid,
    label: street.label,
    hubId: street.hubId,
    hubName: street.hubName,
    noMap: true,
    file: `assets/streets/${street.tsid}.json`,
  };
}

/**
 * Add (idempotently) a Bog Villa's entrance door + apartment signboard onto its parent street's Bottletree balcony.
 */
export function bogParentEntry(building, parentStreet, { villaArrive }) {
  const street = JSON.parse(JSON.stringify(parentStreet));
  const mg = (street.layers || []).find((l) => l.name === 'middleground');
  if (!mg) throw new Error(`${building.parentLabel} has no middleground layer`);
  const s = building.entry.sign;
  mg.decos = [
    ...(mg.decos || []).filter((d) => d.id !== s.id),
    { sprite: s.sprite, x: s.x, y: s.y, w: s.w, h: s.h, z: s.z, r: 0, id: s.id },
  ];
  const d = building.entry.door;
  const { l, t } = street.bounds;
  const door = {
    id: d.id,
    x: Math.round(d.x - l),
    y: Math.round(d.y - 12 - t),
    w: d.w,
    h: d.h,
    sprite: d.sprite,
    key_id: 0,
    requires_level: 0,
    is_locked: false,
    hidden: false,
    connect: {
      tsid: `L${building.tsid.slice(1)}`,
      label: building.name,
      street: building.tsid,
      x: building.arrive.x,
      y: building.arrive.y,
      hub_id: building.hubId,
      arrive: { x: villaArrive.x, y: villaArrive.y },
    },
  };
  street.doors = [...(street.doors || []).filter((x) => x.id !== d.id), door];
  street.stats = {
    ...(street.stats || {}),
    decoCount: (street.layers || []).reduce((n, l) => n + (l.decos?.length || 0), 0),
    doorCount: street.doors.length,
  };
  return street;
}

/** Backwards-compatible entrance helper for Froughtful Fen (GTJ103U2KJK1BLG). */
export function froughtfulFenEntry(fenStreet, { villaArrive }) {
  return bogParentEntry(BOG_APARTMENT_BUILDINGS[0], fenStreet, { villaArrive });
}

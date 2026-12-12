/**
 * What a Group Hall's lot must stand clear of (hallfit, Austin 2026-12-08: on Archimedes Acres the
 * Forest shack stood over a planned Bean Tree, "Do we need to bump the group building over?"). The
 * rule: no piece of the lot (its building, its name sign, its shop boxes) overlaps a thing on the
 * street a player clicks: a tree, a rock or node, the shrine, the Street Spirit and its walk, a garden
 * bed, the street furniture, a signpost, a door, a ladder's foot. Glitch set each of them down by
 * hand, clear of each other (the archived streets); here the lot goes in last and slides to the
 * nearest spot where all of it is clear (js/group-hall-lot.js lotFit).
 *
 * Each planned group's box is its art as drawn (street-ecology.js): a tree's canopy (TREE_CANOPY, the
 * widest trant), the vendor, shrine and street furniture by FRONT_BOXES, a rock by its footprint and
 * height, a node by FRONT_BOXES. The street's own fixed things come from streetReservedSpots (their
 * `block`); front, branch and pen art is scenery, not something you click, and is left out.
 * Moving things (animals, butterflies, quoins) pass in front of anything and are left out too.
 */
import { FRONT_BOXES, PLACEMENT_FOOTPRINTS, PLACEMENT_HEIGHTS, TREE_CANOPY, UNDER_CANOPY_HEIGHTS, UNDER_CANOPY_WIDTHS } from './street-ecology.js?v=b4d3e3b2';

/** The planned groups the lot keeps clear of, each its art's box [w, h] standing on its spot. */
export const LOT_BLOCK_BOXES = Object.freeze({
  trees: Object.freeze([TREE_CANOPY.w, TREE_CANOPY.h]),
  rocks: Object.freeze([PLACEMENT_FOOTPRINTS.rocks, PLACEMENT_HEIGHTS.rocks]),
  shrine: FRONT_BOXES.shrine,
  vendor: FRONT_BOXES.vendor,
  gardens: Object.freeze([PLACEMENT_FOOTPRINTS.gardens, PLACEMENT_HEIGHTS.gardens]),
  furnitureMailbox: FRONT_BOXES.furnitureMailbox,
  furnitureStone: FRONT_BOXES.furnitureStone,
  furnitureBoard: FRONT_BOXES.furnitureBoard,
  raceDispenser: Object.freeze([UNDER_CANOPY_WIDTHS.raceDispenser, UNDER_CANOPY_HEIGHTS.raceDispenser]),
  'street-job-board': FRONT_BOXES.furnitureBoard,
  // The resource nodes the planner seats (a Salmon swims past anything).
  ...Object.fromEntries(Object.entries(FRONT_BOXES).filter(([k]) => k.startsWith('resource:') && k !== 'resource:npc_salmon')),
});

/**
 * A planned tree's art as drawn, by its class (the street's population.treeClasses, index for index,
 * as game.js spawnTrees draws them): the trants' full-grown frames at spawnTrees' 210 px (street-ecology.js
 * "Big scenery needs a floor": trant_bean 154, trant_bubble 127, trant_egg 224, trant_fruit 229,
 * trant_gas 225, trant_spice 267) and the Wood Tree's 88 px frame. A class not listed takes TREE_CANOPY.
 */
export const LOT_TREE_WIDTHS = Object.freeze({ trant_bean: 154, trant_bubble: 127, trant_egg: 224, trant_fruit: 229, trant_gas: 225, trant_spice: 267, wood_tree: 88 });

/** The planner keys the lot asks engine.placement for. */
export const LOT_BLOCK_KEYS = Object.freeze(Object.keys(LOT_BLOCK_BOXES));

/**
 * PURE: the boxes the lot keeps clear of, { key, l, r, t, b } in street px: the planned groups'
 * (`planned`: { key: [{ x, y }] }), the street's fixed things (`reserved`: streetReservedSpots) and
 * the Street Spirits' walks (`walks`: vendorPaceBlock boxes). `treeClasses` (population.treeClasses)
 * gives each planned tree its own width (LOT_TREE_WIDTHS).
 */
export function lotBlocks(planned = {}, reserved = [], walks = [], { treeClasses = [] } = {}) {
  const out = [];
  for (const [key, [bw, h]] of Object.entries(LOT_BLOCK_BOXES)) {
    (planned[key] || []).forEach((p, i) => {
      if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) return;
      const w = key === 'trees' ? LOT_TREE_WIDTHS[treeClasses?.[i]] || bw : bw;
      out.push({ key: `${key}:${i}${key === 'trees' && treeClasses?.[i] ? `:${treeClasses[i]}` : ''}`, l: p.x - w / 2, r: p.x + w / 2, t: p.y - h, b: p.y });
    });
  }
  for (const spot of reserved || []) {
    if (!spot?.block || spot.front || spot.branch || spot.pen) continue;
    out.push({ key: String(spot.key || 'reserved'), l: spot.block.l, r: spot.block.r, t: spot.block.t, b: spot.block.b });
  }
  (walks || []).forEach((w, i) => w && out.push({ key: `walk:${i}`, l: w.l, r: w.r, t: w.t, b: w.b, walk: true }));
  return out;
}

/**
 * Wood Trees where the street's 2011-2012 pictures show them, or on bare ground the pictures match
 * (lane trees1203, Austin 2026-12-03, #943). Glitch set every Wood Tree by hand (wood_tree.js
 * obey_physics false) and the 2012 location files only count them, so the planner seats them
 * (street-ecology.js planStreetPlacements); the snaps never measured them (TREE_SPOTS: our art does
 * not match the snaps' well enough to find them by machine). A street here pins its Wood Trees that the
 * planner put somewhere the pictures show to be wrong: in a landmark (Lotha Harte's tree stood in the
 * heart, which every picture of the street shows bare), on a path, in the air or under a ledge.
 *
 * Rows are [tree index, x, y]: the tree's index in the street's treeClasses (its id tree:<i> and the
 * slot of its saved state, so a pinned tree keeps its state), and its trunk's foot in street px
 * (0, 0 = the street's top left, as TREE_SPOTS). Read by eye off the pictures, each one checked on a
 * zoomed crop; the evidence per tree (which picture shows what) is kept with the research notes, not
 * here. Hand-kept.
 */
export const WOOD_TREE_SPOTS = Object.freeze({
  // Becca Guille: tree 0 stood on top of the big boulder in front (x 860-1190); now on the grass at a
  // tree spot a 2012 whole-street picture shows (a Fruit Tree there then), 20 px behind the walk line.
  GIFG1L8GLGE2HIA: Object.freeze([Object.freeze([0, 2600, 902])]),
  // Lotha Harte: a Wood Tree west of the mailbox, where the Nov 2012 whole-street picture shows one
  // (a tree spot the later pictures show holding a Bubble Tree), 36 px behind the walk line; not in
  // the heart.
  GHV88RQU60B3Q0G: Object.freeze([Object.freeze([1, 1610, 744])]),
});

/**
 * Trees moved to make room for a Group Hall's lot (lane hallfit, Austin 2026-12-08: "Go ahead and shift
 * the trees and new group halls around as you'd recommend"). On Estevan Hummock the lot's level ground
 * had no clear stretch for any hall building; the Bubble Tree (tree 7, planned at x 1219, y 910) moves
 * the least distance that clears every level in both arts, up the same floor line to x 2219, its trunk
 * clear of the Bean and Fruit Trees beside it (tools/hall-lot-fit/sweep.mjs). Rows are [tree index, x,
 * y, class]: pinned as WOOD_TREE_SPOTS's (its index, id tree:<i> and saved state kept; only its x
 * changes), for a tree of that class (street-ecology.js pinnedWoodTrees). The realtime server's
 * objects.json is built from the same pin (tools/build-realtime-objects.mjs). Trees moved off another
 * landmark's ground are pinned here the same way.
 */
export const HALL_LOT_TREE_SPOTS = Object.freeze({
  GLI32KHF0UD1AOK: Object.freeze([Object.freeze([7, 2219, 805, 'trant_bubble'])]),
  // Groddle Forest Junction (Austin 2026-12-12, updated 2027-01-02 #2404): tree 3 (Fruit Tree in the
  // 5 fruit / 2 bean / 1 wood seed) stays clear of the Glitchmas Tree site (street x -1410) at x 1220.
  GLI3272LOTD1B1F: Object.freeze([Object.freeze([3, 1220, 1115, 'trant_fruit'])]),
  // Louise Pasture (Austin 2026-12-12: "Should we move this bean tree? It's over a sign."): the Bean
  // Tree (tree 3, planned at x 4255.5, y 859 = street x 1255.5) stood in front of Louise Pasture
  // Villa's apartment sign (louise-pasture-villa.js LOUISE_PASTURE_SIGN_ID, sign_apartment_groddle
  // between its two stone pillars at street x 1260, its 279 px frame 1120.5 to 1399.5), right of the
  // villa's door, and hid it. 264.5 px right on the same walk line (x 4520 = street x 1520), its
  // canopy (154 px drawn, 1443 to 1597) 43.5 px clear of the sign's frame and clear of the house
  // (565 to 1243) and of the Fruit Tree's (tree 2, street x 2419.3).
  GLIFIG7BP8G1MU9: Object.freeze([Object.freeze([3, 4520, 871, 'trant_bean'])]),
});

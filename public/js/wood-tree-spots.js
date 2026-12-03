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

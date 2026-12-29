/**
 * Streets of Bottletree homes in the Firebog (I875; Austin 2026-12-29: "Build this but keep in development only. Don't
 * switch them on yet."). One row a quarter, one entry a street; everything else reads this table, so a second street is one
 * more `blocks` entry (the 1200 block below the 1100) and a second quarter one more row. No imports: every module may read it.
 *
 * What Glitch had (GameServerJS, CC0):
 * - Shimla Mirch's quarters sold Bottletree homes in three sizes, rows sm_large_01 to sm_small_02 of inc_data_pols_prod.js
 *   ("SM Large 01" 7,500, "SM Medium 01" and "02" 5,000, "SM Small 01" and "02" 3,500), all behind one door:
 *   door_asset_bottletree_apartment, 148 x 175, its number on a slice of log. Players' pictures name Mucid Memes Quarter
 *   (1527), Tana Trample Quarter (2146) and Koita Clutter Quarter (3300 block).
 * - The street templates (quarter templates sm_01, sm_02, sm_amber_01, sm_amber_02) are lost. What they looked like is not: a
 *   player's picture of 1209 and thexcneo's film of the Koita Clutter Quarter's 3300 block (reference only) show round
 *   Bottletrees on bent legs, a deck of planks around each at its own height, the numbered door on the deck and a rope ladder
 *   down to the mud. The parts are all in Tiny Speck's archived Firebog streets (firebog.swf, CC0): tools/bog-quarter.mjs
 *   stacks them as Froughtful Fen, Soggy Bottoms and Mucid Memes do.
 *
 * A Bottletree home is a Bottletree apartment with its door outside (js/bog-apartment.js, #1324): the same rooms, root
 * cellar, keys, name plaque and moving house, and the same slot. It costs what a Quarter lot costs (js/quarter.js).
 *
 * `open`: false keeps the whole quarter out of the game. Nothing that lists streets has it (js/quarter.js WAITING_QUARTERS),
 * no street file, server data or site page names it, and the site and the realtime server refuse its homes. Only
 * tools/waiting-streets.mjs --local lays it on a development copy. To open it for players: set `open` true, run the
 * builders (tools/model-home/readme.md, "After adding one") and release the server, then the site, then the game.
 *
 * A block:
 *   base     the street its sky, far hills and colours are from
 *   floor    the walk line, world [x, y] points from end to end
 *   signX    its signpost out
 *   homes    left to right: `num` the ## of its number (its place along the street in hundredths, as on the other quarters),
 *            `x` the tree's middle, `tree` one of tools/bog-quarter.mjs TREES, `flip` drawn the other way round
 *   props    what else stands on it: [where, sprite, x, how far over the walk line (below 0: nearer you), w, h, more], where one
 *            of `hill` (behind the mud), `far` (at its back), `shelf` (its raised edges), `back` (behind the trees), `ground` (flat on the mud), `front`, `near` (the layer in front)
 */
const freeze = (v) => {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v);
    Object.values(v).forEach(freeze);
  }
  return v;
};

export const BOG_QUARTERS = freeze([
  {
    id: 'MQ',
    open: false,
    name: 'Mucid Memes Quarter',
    parent: 'GTJ11TPQUMO197U',
    parentLabel: 'Mucid Memes',
    hubId: '63',
    hubName: 'Shimla Mirch',
    tower: 'mucid',
    had: "Mucid Memes had a quarter (a player's home, 1527 Mucid Memes Quarter, kept in two pictures)",
    // On Mucid Memes' open middle, before the tree with two decks.
    parentSignX: 60,
    blocks: [
      {
        tsid: 'GQRMQ1100BLOCK1',
        x: 1,
        y: 1,
        base: 'GTJ11TPQUMO197U',
        floor: [[-3000, -132], [-2640, -128], [-2250, -140], [-1700, -126], [-1180, -122], [-640, -134], [-160, -126], [330, -138], [820, -130], [1330, -122], [1880, -134], [2420, -126], [3000, -130]],
        signX: -370,
        homes: [
          { num: 8, x: -2500, tree: 'crown' },
          { num: 21, x: -1720, tree: 'tall', flip: true },
          { num: 34, x: -940, tree: 'windows' },
          { num: 53, x: 180, tree: 'round' },
          { num: 66, x: 960, tree: 'crown', flip: true },
          { num: 79, x: 1740, tree: 'tall' },
          { num: 91, x: 2500, tree: 'gold', flip: true },
        ],
        props: [
          // The far bank, where the hills leave a gap.
          ['hill', 'ground_generic_2', 2240, 176, 900, 86],
          ['hill', 'ground_generic_2', 2760, 184, 960, 92, { flip: true }],
          ['hill', 'ground_generic_2', -2760, 172, 940, 80],
          // Bottletrees that are nobody's, behind (background_bottletree_hut stands behind 1209).
          ['far', 'background_bottletree_hut', -2890, 192, 330, 420],
          ['far', 'background_bottletree_face', -2120, 184, 360, 440],
          ['far', 'background_bottletree_hut', -1330, 196, 310, 395, { flip: true }],
          ['far', 'background_bottletree_barred', -560, 190, 340, 430],
          ['far', 'background_bottletree_hut', 566, 194, 320, 405],
          ['far', 'background_bottletree_face', 1350, 188, 340, 420, { flip: true }],
          ['far', 'background_bottletree_hut', 2130, 192, 330, 415, { flip: true }],
          ['far', 'background_bottletree_barred', 2900, 190, 320, 405],
          // Shelves of mud at their feet, as along Mucid Memes.
          ['shelf', 'front_ground_set_2', -2900, 26, 420, 158],
          ['shelf', 'front_ground_set_1', -2170, 30, 340, 170],
          ['shelf', 'front_ground_set_2', -2010, 6, 330, 140, { flip: true }],
          ['shelf', 'front_ground_set_2', -1330, 28, 400, 158, { flip: true }],
          ['shelf', 'front_ground_set_1', -640, 34, 340, 168, { flip: true }],
          ['shelf', 'front_ground_set_2', -440, 12, 380, 142],
          ['shelf', 'front_ground_set_2', 540, 30, 430, 158],
          ['shelf', 'front_ground_set_1', 1400, 30, 350, 168],
          ['shelf', 'front_ground_set_2', 1240, 8, 330, 138, { flip: true }],
          ['shelf', 'front_ground_set_2', 2130, 30, 410, 158, { flip: true }],
          ['shelf', 'front_ground_set_1', 2900, 30, 350, 168, { flip: true }],
          // On the mud.
          ['ground', 'firebog_puddle_1', -2080, -56, 470, 70],
          ['ground', 'firebog_puddle_2', -680, -74, 500, 84],
          ['ground', 'firebog_puddle_1', 1390, -58, 500, 74, { flip: true }],
          ['ground', 'lilypad_dried', -1980, -40, 68, 24],
          ['ground', 'pod_egg1', -585, -26, 92, 69],
          ['back', 'ground_rootpipe2', -2230, 22, 126, 116],
          ['back', 'ground_rootpipe1', -1330, 14, 145, 105],
          ['back', 'ground_rootpipe2', -1240, 6, 98, 90],
          ['back', 'sprout', 590, 4, 230, 243],
          ['back', 'ground_rootpipe1', 2140, 14, 150, 108, { flip: true }],
          ['back', 'ground_rootpipe2', 2230, 4, 104, 96],
          ['front', 'grass_solid', -2300, -30, 99, 83],
          ['front', 'grass_solid', -1390, -22, 91, 76],
          ['front', 'grass_solid', -1120, -64, 99, 83],
          ['front', 'grass_solid', -250, -52, 99, 83],
          ['front', 'grass_solid', 480, -34, 99, 83],
          ['front', 'grass_solid', 730, -60, 84, 70],
          ['front', 'grass_solid', 1160, -72, 99, 83],
          ['front', 'grass_solid', 2020, -40, 91, 76],
          ['front', 'grass_solid', 2790, -46, 99, 83],
          // Nearest of all, a little out of step with the street: bogwillow and grass.
          ['near', 'underground_bogwillow', -2700, -168, 166, 168],
          ['near', 'underground_bogwillow_1', -2600, -160, 72, 123],
          ['near', 'grass_solid', -1500, -134, 99, 83],
          ['near', 'grass_solid', -1440, -144, 99, 83],
          ['near', 'underground_bogwillow', -160, -170, 150, 152],
          ['near', 'grass_solid', 760, -136, 99, 83],
          ['near', 'underground_bogwillow', 1960, -168, 166, 168],
          ['near', 'underground_bogwillow_3', 2060, -160, 61, 105],
        ],
      },
    ],
  },
]);

const BY_TAIL = new Map(BOG_QUARTERS.flatMap((q) => q.blocks.map((b) => [b.tsid.slice(1), q])));

/** The quarter of Bottletree homes a street is in (either tsid prefix), open or not, or null. PURE. */
export const bogQuarterOf = (tsid) => BY_TAIL.get(String(tsid || '').slice(1)) || null;

/** True on a street of Bottletree homes (either tsid prefix). PURE. */
export const isBogQuarterStreet = (tsid) => bogQuarterOf(tsid) != null;

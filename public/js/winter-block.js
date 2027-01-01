/**
 * A block of homes on a snowy street, one signpost from the snow of Nottis (I1315; Austin 2026-12-30: "Did Glitch ever sell houses
 * on a winter street? If not I'd be curious to develop locally, a single block of our own creation using Tiny Speck's own art
 * on a winter street close to a subway"). OURS. Open from v0.133.0 (Austin 2027-01-01: "Let's plan to release the first block
 * on the next release", then "2 full blocks (20 winter homes total)"). No imports: every module may read it.
 *
 * What Glitch had (GameServerJS, CC0, and Tiny Speck's own pictures):
 * - Aranna, the snowy highlands, sold homes: rows 58 to 60 of inc_data_pols_prod.js ("Aranna Large 01" 10,000, "Aranna Medium
 *   01" 7,500, "Aranna Small 01" 5,000), with quarter templates aranna_01 and aranna_02, both lost. Their yards have snow on
 *   the ground and on the trees; their fronts are cave houses with none on them.
 * - Aranna had no subway station (config_prod.js names twelve), and the regions of deep winter, Nottis and Drifa, came in
 *   autumn 2012, after homes for sale had gone. No quarter stood there.
 * - It drew four houses in the snow, never for sale: k03_igloo_01, k03_snowcastle_01 and k03_gingerbreadhouse_01
 *   (kukubee_misc), scenery on Wintry Place, and k03_logcabin_01, on Winter Wingding. They
 *   are the homes here (Austin 2026-12-30: "For the snowfall quarter I want players to be able to buy ice houses using tiny
 *   spec artworks not new ones"), as drawn, the cabin in the middle: js/lot-houses.js SNOW_HOUSES. No other block has them.
 *
 * The street is laid from Tiny Speck's Winter Wingding and Wintry Place (kukubee_misc, CC0): tools/winter-block.mjs. It leads
 * off Snullin Ballin, in the snow of Nottis (Austin 2026-12-31: "I'd like to add the Snowfall Quarter to Snullin Ballin in
 * Nottis"; it was to be the subway at Tallish Crest, then Stenina Jora in the ice caves). A lot here is a home of its own, as on the Alakol Estates
 * (js/quarter.js kind `model`): one more home, at a Quarter lot's price, sold back for half, with its own inside
 * (`layout`, tools/model-home/layouts/snow-home.json) and its own snowy yard. It stands as the house that was for sale
 * until its owner picks another of the four, and never as any other house (Austin 2026-12-30: "limit these styles to just
 * the 4 or so winter house styles and not let owners pick anything else"; js/lot-houses.js SNOW_HOUSE_PICKS).
 *
 * `open` is the one switch, for the street and its houses alike. False keeps them out of the game, as it did until the first block opened: nothing that lists streets has it (js/quarter.js WAITING_QUARTERS), no street file,
 * server data or site page names it, and the site and the realtime server refuse its
 * lots, the houses on them and a hand-made request for either. Only tools/waiting-streets.mjs --local lays it on a
 * development copy, which js/quarter.js streetLaidHere looks for.
 *
 * The quarter's sign on Snullin Ballin has an arm to Model Houses, a street of their own with one of each house, furnished, to
 * walk through (`models`; js/snow-homes.js SNOW_MODEL_STREET), and one to each block. The blocks come after that street, and
 * the signposts lead from each of the three to the others (Austin 2027-01-01). While `open` is false the sign has Coming
 * Soon taped to its post and the one arm (js/quarter.js soonSignpost, soonSignAt).
 *
 * The Testers' Lab's card takes a tester to that same street, free (Austin 2026-12-31: "I also don't want lab testers to
 * accidentally purchase them before opening for everyone"): there is no other copy, and no lot on it.
 *
 * A block: `floor` the walk line, `width`, `sky` { base, from }: the street its far layers are from, and where along it they
 * start; `lots` [the ## of its number (its place along the street in hundredths), x, the For Sale house]; `props` what else
 * stands on it: [layer, sprite, x, how far over the walk line its foot is (below 0: nearer you), w, h, more].
 */
const freeze = (v) => {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v);
    Object.values(v).forEach(freeze);
  }
  return v;
};

export const WINTER_QUARTERS = freeze([
  {
    id: 'SF',
    open: true,
    name: 'Snowfall Quarter',
    parent: 'GHV7EKEL4MA3L56',
    parentLabel: 'Snullin Ballin',
    hubId: '137',
    hubName: 'Nottis',
    had: 'Ours: Glitch had no quarter in Nottis or Drifa, its regions of deep winter',
    // Against the ice right of Stafli Joli's signpost, well clear of it (Austin 2026-12-31).
    parentSignX: -340,
    // The street of model houses (js/snow-homes.js SNOW_MODEL_STREET), open to everyone and laid as a block is, with no lot: one
    // of each house. `onX`: where the way on to the first block stands (while the blocks wait, a plot sign).
    models: {
      width: 3500,
      floor: -110,
      sky: { base: 'GDOOS17UPNJ2HT7', from: 250 },
      signX: -1450,
      onX: 1470,
      lots: [
        [0, -960, 'k03_igloo_01'],
        [0, -320, 'k03_snowcastle_01'],
        [0, 320, 'k03_logcabin_01'],
        [0, 960, 'k03_gingerbreadhouse_01'],
      ],
      props: [
        ['back', 'k03_tree01_snow_02', -1660, 6, 300, 455],
        ['back', 'k03_tree02_snow_02', -640, 8, 340, 450],
        ['back', 'k03_tree01_snow_01', 0, 8, 300, 456],
        ['back', 'k03_tree02_snow_02', 642, 6, 350, 463, { flip: true }],
        ['back', 'k03_tree01_snow_02', 1330, 6, 300, 455, { flip: true }],
        ['ground', 'k03_footprint_03', -1140, -34, 460, 76],
        ['ground', 'k03_footprint_03', 690, -38, 460, 76],
        ['front', 'k03_snowman_01', -700, -14, 104, 118],
        ['front', 'k03_candycane_01', 640, -6, 58, 135],
        ['near', 'k03_snowbank_01', -1700, -170, 480, 216],
        ['near', 'k03_snowbank_01', 1740, -170, 480, 216, { flip: true }],
      ],
    },
    blocks: [
      {
        tsid: 'GQRSF1100BLOCK1',
        x: 1,
        y: 1,
        width: 7800,
        floor: -110,
        sky: { base: 'GDOOS17UPNJ2HT7', from: 250 },
        // Ten houses, five to a side of the signpost, and a signpost at either end (Austin 2026-12-31).
        signX: 0,
        endX: 3680,
        layout: 'snow-home',
        lots: [
          [10, -3120, 'k03_logcabin_01'],
          [18, -2480, 'k03_igloo_01'],
          [26, -1840, 'k03_snowcastle_01'],
          [35, -1200, 'k03_gingerbreadhouse_01'],
          [43, -560, 'k03_igloo_01'],
          [57, 560, 'k03_logcabin_01'],
          [65, 1200, 'k03_snowcastle_01'],
          [74, 1840, 'k03_gingerbreadhouse_01'],
          [82, 2480, 'k03_igloo_01'],
          [90, 3120, 'k03_snowcastle_01'],
        ],
        props: [
          // Behind the houses, a tree in each gap but the middle one, where the signpost has the sky to itself; two are dressed.
          ['back', 'k03_tree01_snow_02', -3800, 6, 300, 455],
          ['back', 'k03_tree02_snow_02', -2800, 8, 340, 450],
          ['back', 'k03_tree01_snow_01', -2160, 8, 300, 456],
          ['back', 'k03_tree02_snow_01', -1520, 6, 360, 444],
          ['back', 'k03_tree01_snow_02', -880, 6, 300, 455, { flip: true }],
          ['back', 'k03_tree02_snow_02', 880, 6, 350, 463, { flip: true }],
          ['back', 'k03_tree01_snow_01', 1520, 8, 300, 456, { flip: true }],
          ['back', 'k03_tree02_snow_01', 2160, 6, 360, 444, { flip: true }],
          ['back', 'k03_tree01_snow_02', 2800, 6, 300, 455],
          ['back', 'k03_tree02_snow_02', 3810, 8, 340, 450, { flip: true }],
          // On the snow.
          ['ground', 'k03_pond_01', -1530, -44, 520, 92],
          ['ground', 'k03_footprint_03', -2820, -34, 460, 76],
          ['ground', 'k03_footprint_03', -300, -38, 460, 76],
          ['ground', 'k03_footprint_03', 1010, -34, 460, 76],
          ['ground', 'k03_pond_01', 2170, -44, 520, 92, { flip: true }],
          ['ground', 'k03_footprint_03', 3560, -38, 460, 76],
          ['front', 'k03_snowball_01', -3420, -8, 58, 61],
          ['front', 'k03_snowman_01', -2205, -14, 104, 118],
          ['front', 'k03_candycane_01', -190, -6, 58, 135],
          ['front', 'k03_snowman_01', 215, -14, 104, 118, { flip: true }],
          ['front', 'k03_treetrunk_01', 2762, -12, 150, 121],
          // Nearest of all.
          ['near', 'k03_snowbank_01', -3860, -170, 480, 216],
          ['near', 'k03_snowbank_01', 640, -170, 480, 216],
          ['near', 'k03_snowbank_01', 3885, -170, 480, 216, { flip: true }],
        ],
      },
      // Ten more, on past it (Austin 2027-01-01: "let's open with 2 full blocks (20 winter homes total)"): five of each house on the two.
      {
        tsid: 'GQRSF1200BLOCK1',
        x: 1,
        y: 2,
        width: 7800,
        floor: -110,
        sky: { base: 'GDOOS17UPNJ2HT7', from: 900 },
        signX: 0,
        endX: 3680,
        layout: 'snow-home',
        lots: [
          [10, -3120, 'k03_gingerbreadhouse_01'],
          [18, -2480, 'k03_logcabin_01'],
          [26, -1840, 'k03_igloo_01'],
          [35, -1200, 'k03_logcabin_01'],
          [43, -560, 'k03_snowcastle_01'],
          [57, 560, 'k03_gingerbreadhouse_01'],
          [65, 1200, 'k03_igloo_01'],
          [74, 1840, 'k03_logcabin_01'],
          [82, 2480, 'k03_snowcastle_01'],
          [90, 3120, 'k03_gingerbreadhouse_01'],
        ],
        props: [
          ['back', 'k03_tree02_snow_02', -3810, 8, 340, 450],
          ['back', 'k03_tree01_snow_01', -2800, 8, 300, 456, { flip: true }],
          ['back', 'k03_tree01_snow_02', -2160, 6, 300, 455],
          ['back', 'k03_tree02_snow_02', -1520, 6, 350, 463, { flip: true }],
          ['back', 'k03_tree02_snow_01', -880, 6, 360, 444],
          ['back', 'k03_tree01_snow_01', 880, 8, 300, 456],
          ['back', 'k03_tree02_snow_02', 1520, 8, 340, 450],
          ['back', 'k03_tree01_snow_02', 2160, 6, 300, 455, { flip: true }],
          ['back', 'k03_tree02_snow_01', 2800, 6, 360, 444, { flip: true }],
          ['back', 'k03_tree01_snow_02', 3800, 6, 300, 455, { flip: true }],
          ['ground', 'k03_footprint_03', -3560, -38, 460, 76],
          ['ground', 'k03_pond_01', -2170, -44, 520, 92],
          ['ground', 'k03_footprint_03', -1010, -34, 460, 76],
          ['ground', 'k03_footprint_03', 300, -38, 460, 76],
          ['ground', 'k03_pond_01', 890, -44, 520, 92, { flip: true }],
          ['ground', 'k03_footprint_03', 2810, -34, 460, 76],
          ['front', 'k03_treetrunk_01', -2800, -12, 150, 121, { flip: true }],
          ['front', 'k03_snowman_01', -1525, -14, 104, 118, { flip: true }],
          ['front', 'k03_snowball_01', -215, -8, 58, 61],
          ['front', 'k03_candycane_01', 190, -6, 58, 135, { flip: true }],
          ['front', 'k03_snowman_01', 1525, -14, 104, 118],
          ['near', 'k03_snowbank_01', -3885, -170, 480, 216],
          ['near', 'k03_snowbank_01', -640, -170, 480, 216, { flip: true }],
          ['near', 'k03_snowbank_01', 3860, -170, 480, 216, { flip: true }],
        ],
      },
    ],
  },
]);

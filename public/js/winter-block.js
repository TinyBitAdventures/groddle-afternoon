/**
 * A block of homes on a snowy street, one signpost from the snow of Nottis (I1315; Austin 2026-12-30: "Did Glitch ever sell houses
 * on a winter street? If not I'd be curious to develop locally, a single block of our own creation using Tiny Speck's own art
 * on a winter street close to a subway"). OURS, and for a development site only. No imports: every module may read it.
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
 * `open` is the one switch, for the street and its houses alike (Austin 2026-12-30: "put under a development feature flag,
 * only playable locally"). False keeps them out of the game: nothing that lists streets has it (js/quarter.js WAITING_QUARTERS), no street file,
 * server data or site page names it, and the site and the realtime server refuse its
 * lots, the houses on them and a hand-made request for either. Only tools/waiting-streets.mjs --local lays it on a
 * development copy, which js/quarter.js streetLaidHere looks for.
 *
 * What everyone sees of it (Austin 2026-12-31: "Folks should be able to see the model homes but not see anything else"): the
 * quarter's sign on Snullin Ballin, Coming Soon taped to its post (js/quarter.js soonSignpost, soonSignAt), with one way on
 * it: Model Houses, a street of their own with one of each house, furnished, to walk through (`models`; js/snow-homes.js
 * SNOW_MODEL_STREET). The blocks with homes for sale come after that street on the day they open.
 *
 * Testers have a copy of it under construction (Austin 2026-12-31: "lab testers should see it in the lab's teleporter", "show
 * them as under construction"): a street of its own, js/model-home.js LAB_STREET, with the same snow and houses and no lot
 * at all, so nothing on it can be bought (tools/winter-block.mjs labWinterStreet).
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
    open: false,
    name: 'Snowfall Quarter',
    parent: 'GHV7EKEL4MA3L56',
    parentLabel: 'Snullin Ballin',
    hubId: '137',
    hubName: 'Nottis',
    had: 'Ours: Glitch had no quarter in Nottis or Drifa, its regions of deep winter',
    // Clear snow between a pine and Stafli Joli's signpost.
    parentSignX: -1300,
    // The street of model houses (js/snow-homes.js SNOW_MODEL_STREET), open to everyone and laid as a block is, with no lot: one
    // of each house. `onX`: where the way on to the first block will stand, a plot sign until then.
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
        width: 4000,
        floor: -110,
        sky: { base: 'GDOOS17UPNJ2HT7', from: 250 },
        signX: -1690,
        layout: 'snow-home',
        lots: [
          [18, -1280, 'k03_igloo_01'],
          [34, -640, 'k03_snowcastle_01'],
          [50, 0, 'k03_logcabin_01'],
          [66, 640, 'k03_gingerbreadhouse_01'],
          [82, 1280, 'k03_igloo_01'],
        ],
        props: [
          // Behind the houses, a tree in each gap; the middle one is dressed.
          ['back', 'k03_tree01_snow_02', -1905, 6, 300, 455],
          ['back', 'k03_tree02_snow_02', -960, 8, 340, 450],
          ['back', 'k03_tree02_snow_01', -318, 6, 360, 444],
          ['back', 'k03_tree01_snow_01', 322, 8, 300, 456],
          ['back', 'k03_tree02_snow_02', 962, 6, 350, 463, { flip: true }],
          ['back', 'k03_tree01_snow_02', 1745, 6, 300, 455, { flip: true }],
          // On the snow.
          ['ground', 'k03_pond_01', 330, -44, 520, 92],
          ['ground', 'k03_footprint_03', -1420, -34, 460, 76],
          ['ground', 'k03_footprint_03', 1010, -38, 460, 76],
          ['front', 'k03_snowman_01', -1030, -14, 104, 118],
          ['front', 'k03_candycane_01', -290, -6, 58, 135],
          ['front', 'k03_treetrunk_01', 1005, -12, 150, 121],
          ['front', 'k03_snowball_01', 1560, -8, 58, 61],
          // Nearest of all.
          ['near', 'k03_snowbank_01', -1960, -170, 480, 216],
          ['near', 'k03_snowbank_01', 1985, -170, 480, 216, { flip: true }],
        ],
      },
    ],
  },
]);

/**
 * Small fixes to Tiny Speck's street art and geometry: places where a street was laid out with a
 * visible slip or broken climb zone and the remake mends it. Each one is a departure from the
 * source, kept out of the street files (assets/streets/*.json stay what the location XML says, so
 * a re-import changes nothing here) and listed with what the source has, what was changed and who
 * asked.
 *
 * A fix adds decos to a street's middleground (or a named `layer`, in that layer's local coords),
 * patches ladders, and/or adds standable bridge platforms on the street when it loads
 * (features/street-fixes-feature.js prepareStreet). Middleground rows are in the street file's own
 * world space: x the deco's middle, y its bottom edge, and platform endpoints x1/y1..x2/y2 in
 * world px.
 *
 * The missing steps of loose-piece ladders on every street (#381, G826) are found and written by
 * tools/ladder-gaps.mjs into js/ladder-gap-fixes.js; this table keeps the fixes made by hand.
 */
import { LADDER_GAP_FIXES } from './ladder-gap-fixes.js?v=5fdf3b27';

export const STREET_FIXES = Object.freeze({
  // Camsteeple Strat (live report #2320, Dr Flavius): ladder_1293046513554 (x 1192, y -444, h 250,
  // spanning -694..-444) only has one 87 px `heights_ladder_2` deco at y -603, leaving the lower
  // 159 px (-603..-444) visually bare. Stack two matching `heights_ladder_2` decos down to -444.
  GCR1356LOEM1NUI: Object.freeze({
    why: 'ladder_1293046513554 lower 159 px (-603..-444) had no visual rungs below the single heights_ladder_2 deco',
    decos: Object.freeze([
      Object.freeze({ id: 'fix_2320_camsteeple_ladder_1', sprite: 'heights_ladder_2', x: 1190, y: -522, w: 70, h: 87, z: 158, r: 0 }),
      Object.freeze({ id: 'fix_2320_camsteeple_ladder_2', sprite: 'heights_ladder_2', x: 1190, y: -444, w: 70, h: 87, z: 158, r: 0 }),
    ]),
  }),

  // Cebarkul (live report #1401; Austin 2026-12-16, Option A: extend the hanging vine climb zone).
  // The hanging vine (liana_2: x -273, y -296, h 158) hangs beneath the floating island platform
  // pl1266767856551 (x -491..-71, y -545), but ladder_1332910180960 (x -264, y -289, w 50) only
  // has h 70 (yTop -359) in the source XML, leaving players 186 px short of the island deck.
  // Extending h to 256 sets yTop to -545 so ladderTopDeck steps smoothly onto pl1266767856551.
  GIF12PMQ5121D68: Object.freeze({
    why: 'the hanging vine ladder under the floating island stopped 186 px short of its deck (h 70 -> 256)',
    ladders: Object.freeze([
      Object.freeze({ id: 'ladder_1332910180960', h: 256 }),
    ]),
  }),

  // Mucid Memes (live report #1434): two narrow gaps between the three eastern bog-island platforms
  // (_pl1295473029366 right end 2240,-92 -> _pl1295473034541 left end 2307,-113, and _pl1295473034541
  // right end 2654,-90 -> _pl1295473037891 left end 2735,-114) had no connecting platform, causing
  // players walking across the bog islands to drop to the street floor (y = 1000) behind foreground
  // bog grass. Bridge both gaps with gentle standable segments connecting the exact endpoints.
  GTJ11TPQUMO197U: Object.freeze({
    why: 'two narrow bog-island platform gaps dropped players to y = 1000 behind foreground bog grass',
    platforms: Object.freeze([
      Object.freeze({ id: 'fix_1434_gap_1', x1: 2240, y1: -92, x2: 2307, y2: -113, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'fix_1434_gap_2', x1: 2654, y1: -90, x2: 2735, y2: -114, pc_perm: -1, item_perm: -1 }),
    ]),
  }),

  // The Game of Crowns and the Abbasid river (I1607): the sandy road edge is laid end to end from
  // ground_curb_1, 1,253 px of drawing at a deco w of 204, and the source leaves 1 px (river, two rows) and
  // 1.4 px (Crowns) between two pieces, a hairline of sky or backdrop. One more piece behind each joint,
  // the left one's row moved 20 px right: both neighbours cover all of it but the joint.
  GHFFV931FRF3TMS: Object.freeze({
    why: 'the two lengths of sandy road edge stop 1.4 px short of each other (x 102)',
    decos: Object.freeze([
      Object.freeze({ id: 'fix_1607_curb_joint', sprite: 'ground_curb_1', x: -1374, y: -210, w: 266, h: 114, z: 54, r: 0 }),
    ]),
  }),
  GA9R6BM705F3L3N: Object.freeze({
    why: 'two rows of sandy road edge have a 1 px joint showing the dark behind them (x -760)',
    decos: Object.freeze([
      Object.freeze({ id: 'fix_1607_curb_joint_1', sprite: 'ground_curb_1', x: -1887, y: -306, w: 204, h: 87, z: 10, r: 0 }),
      Object.freeze({ id: 'fix_1607_curb_joint_2', sprite: 'ground_curb_1', x: -1888, y: -225, w: 204, h: 87, z: 10, r: 0 }),
    ]),
  }),

  // Vada Widens (live report #1664, flask, Root R22): in the 1x layers (`new asset mg` z=-1 +
  // `middleplus` z=1), the curved top-left corner of `z=17 dirt_horizon` (x=3518, y=931, 1080x97)
  // leaves a transparent ground wedge at x=[3020..3097], y=[838..851] right at flask's feet
  // (x=3053, y=836), plus an adjacent thin seam crack along y=837..842. Behind it, `bg_1` (w=5400,
  // z=-3) has an empty 63 px horizontal strip across y=759..822 and nothing left of `z=26
  // dirt_horizon` (x=2643..3555, y=822..904) down to y=907. At Glitch's 1000 px viewport width the
  // wedge had already scrolled off the left edge before `bg_1` slid past it; on wide viewports
  // (vpW >= 1280, e.g. 1660) bright yellow sky (#FFDE59) showed through the dirt. Place one
  // native-size `dirt_horizon` (1080x97) at z=-1 in `new asset mg` (`T_1308589170049`, a 1x layer
  // that never parallax-slides off the wedge and shares the surrounding dirt's colour filter).
  GHV140E5N352BGF: Object.freeze({
    why: 'wide-viewport parallax uncovered yellow sky through a transparent dirt wedge at x 3020..3097, y 838..851',
    decos: Object.freeze([
      Object.freeze({
        id: 'fix_1664_vada_ground_backing',
        layer: 'T_1308589170049',
        sprite: 'dirt_horizon',
        x: 3250,
        y: 895,
        w: 1080,
        h: 97,
        z: -1,
        r: 0,
      }),
    ]),
  }),

  // Trabriz Tale (live report #1722, flask, Root R22/R2): Tiny Speck's archived `new asset mg`
  // (`T_1308788122485`, 1x layer) leaves a 64x8 px transparent hole at x=[2251..2314], y=[859..868]
  // where `dirt_platform_long` and `patch_dirt_2a` tapered margins fail to meet. Live Glitch hid it
  // under a Dirt Pile at x≈2249; placing one backing `dirt_platform_long` at z=-1 seals it cleanly
  // even when the pile is elsewhere or dug down.
  GHV144684H42FI4: Object.freeze({
    why: 'transparent ground deco hole at x 2251..2314, y 859..868 showed yellow sky through the dirt',
    decos: Object.freeze([
      Object.freeze({
        id: 'fix_1722_trabriz_ground_backing',
        layer: 'T_1308788122485',
        sprite: 'dirt_platform_long',
        x: 2285,
        y: 905,
        w: 400,
        h: 69,
        z: -1,
        r: 0,
      }),
    ]),
  }),

  // Kajuu R22 wide-viewport siblings of #1664 Vada Widens / #1722 Trabriz Tale (cloned savanna
  // templates whose 1x `new asset mg` ground layer leaves a sky-leaking wedge when `bg_1` slides past
  // on wide viewports): Uppma Uplands, Sadam Savanna, Piyaz Prone, Robenaa Range, Tonga Trips,
  // Pitika Parse. Each gets one `dirt_horizon` backing at z=-1 on its 1x ground layer.
  GHV14CBAO352I1I: Object.freeze({
    why: 'wide-viewport parallax uncovered sky through a ground wedge at x 3013..3483, y 833..853 (Kajuu sibling of #1664/#1722)',
    decos: Object.freeze([
      Object.freeze({
        id: 'fix_1722_uppma_ground_backing',
        layer: 'T_1308589170049',
        sprite: 'dirt_horizon',
        x: 3250,
        y: 900,
        w: 1080,
        h: 97,
        z: -1,
        r: 0,
      }),
    ]),
  }),

  GHV43I0BI352TG6: Object.freeze({
    why: 'wide-viewport parallax uncovered sky through a ground wedge at x 2250..3091, y 838..912 (Kajuu sibling of #1664/#1722)',
    decos: Object.freeze([
      Object.freeze({
        id: 'fix_1722_sadam_ground_backing',
        layer: 'T_1308589170049',
        sprite: 'dirt_horizon',
        x: 2750,
        y: 925,
        w: 1080,
        h: 97,
        z: -1,
        r: 0,
      }),
    ]),
  }),

  GHV5B9093K42J9S: Object.freeze({
    why: 'wide-viewport parallax uncovered sky through a ground wedge at x 3043..3097, y 860..885 (Kajuu sibling of #1664/#1722)',
    decos: Object.freeze([
      Object.freeze({
        id: 'fix_1722_piyaz_ground_backing',
        layer: 'T_1308780325301',
        sprite: 'dirt_horizon',
        x: 3250,
        y: 920,
        w: 1080,
        h: 97,
        z: -1,
        r: 0,
      }),
    ]),
  }),

  GHV9BF0AUJ42CLQ: Object.freeze({
    why: 'wide-viewport parallax uncovered sky through a ground wedge at x 3057..3093, y 879..889 (Kajuu sibling of #1664/#1722)',
    decos: Object.freeze([
      Object.freeze({
        id: 'fix_1722_robenaa_ground_backing',
        layer: 'T_1308777036538',
        sprite: 'dirt_horizon',
        x: 3250,
        y: 930,
        w: 1080,
        h: 97,
        z: -1,
        r: 0,
      }),
    ]),
  }),

  GHVB16RSG652GJ4: Object.freeze({
    why: 'wide-viewport parallax uncovered sky through a ground wedge at x 3057..3093, y 879..889 (Kajuu sibling of #1664/#1722)',
    decos: Object.freeze([
      Object.freeze({
        id: 'fix_1722_tonga_ground_backing',
        layer: 'T_1308777036538',
        sprite: 'dirt_horizon',
        x: 3250,
        y: 930,
        w: 1080,
        h: 97,
        z: -1,
        r: 0,
      }),
    ]),
  }),

  GHVE9CULH652BV2: Object.freeze({
    why: 'wide-viewport parallax uncovered sky through a ground wedge at x 3057..3096, y 879..893 (Kajuu sibling of #1664/#1722)',
    decos: Object.freeze([
      Object.freeze({
        id: 'fix_1722_pitika_ground_backing',
        layer: 'T_1308777036538',
        sprite: 'dirt_horizon',
        x: 3250,
        y: 930,
        w: 1080,
        h: 97,
        z: -1,
        r: 0,
      }),
    ]),
  }),

  // Mino Kree (live report #1730, Jark, Root R22): cliff rocks in `middleground` right of the
  // upper signpost (2618, -718) leave sky-leaking gaps at world x=2971..2999, y=-344..-320 (392 px)
  // and x=2887..2991, y=-684..-671 (11 px). Two native `mound_modular_1b_al1` pieces at z=-1 seal
  // every gap behind the cliff rockwork cleanly.
  GNV19KE3NSH2JG3: Object.freeze({
    why: 'cliff rock gaps right of the upper signpost showed sky underneath the rocks (#1730)',
    decos: Object.freeze([
      Object.freeze({
        id: 'fix_1730_mino_cliff_backing_low',
        sprite: 'mound_modular_1b_al1',
        x: 2960,
        y: -290,
        w: 298,
        h: 139,
        z: -1,
        r: 0,
      }),
      Object.freeze({
        id: 'fix_1730_mino_cliff_backing_high',
        sprite: 'mound_modular_1b_al1',
        x: 2945,
        y: -610,
        w: 298,
        h: 139,
        z: -1,
        r: 0,
      }),
    ]),
  }),

  // Unnu Slight (live report #2269, flask / Jark / Aaor / Pandora Kouti; #2283 left-corner jaw slip):
  // - #2269: the dragon nose top platform plat_1305281073636 ends at screen x=1095, y=772 directly
  //   beneath one-way wall wall_1305281073629 (x=1095, y=4..772, pc_perm=1 solid from right).
  //   Without lineEndsAtWalls, the 4 px platform endpoint margin let players stand at x=1096..1099.
  // - #2283: jumping left from x=983..1083 over wall_1305279164557 (x=982, y=1414..1490) slipped
  //   under one-way ramp plat_1305279164556 ((926,1338)->(982,1414)) into the void down to y=1600.
  //   Seal the cavity with a one-way upper lip barrier above wall_1305279164557, a one-way back
  //   barrier under the ramp's left end at x=926, and a floor catch at y=1414.
  GIFUNGIBHQ1243A: Object.freeze({
    why: 'dragon nose top platform extended past wall_1305281073629 (#2269) and jumps left slipped under plat_1305279164556 to y=1600 (#2283)',
    lineEndsAtWalls: true,
    platforms: Object.freeze([
      Object.freeze({ id: 'fix_2283_jaw_floor', x1: -574, y1: -186, x2: -518, y2: -186, pc_perm: -1, item_perm: -1 }),
    ]),
    barriers: Object.freeze([
      Object.freeze({ id: 'fix_2283_jaw_lip', x: -518, y: -230, h: 44, pc_perm: 1 }),
      Object.freeze({ id: 'fix_2283_jaw_back', x: -574, y: -262, h: 262, pc_perm: 1 }),
    ]),
  }),
});

/** The fix for a street (by its G tsid), or null. */
export function streetFixFor(tsid) {
  return STREET_FIXES[String(tsid || '')] || null;
}

/** Every deco a street's fixes add: the hand fix's, then its ladders' missing steps. */
export function streetFixDecos(tsid) {
  const key = String(tsid || '');
  return [...(STREET_FIXES[key]?.decos || []), ...(LADDER_GAP_FIXES[key] || [])];
}

/** Every ladder override a street's hand fix applies. */
export function streetFixLadders(tsid) {
  const key = String(tsid || '');
  return [...(STREET_FIXES[key]?.ladders || [])];
}

/** Every bridge/supplemental platform a street's hand fix adds. */
export function streetFixPlatforms(tsid) {
  const key = String(tsid || '');
  return [...(STREET_FIXES[key]?.platforms || [])];
}

/** Every supplemental barrier wall a street's hand fix adds. */
export function streetFixBarriers(tsid) {
  const key = String(tsid || '');
  return [...(STREET_FIXES[key]?.barriers || [])];
}

/**
 * Add a street's fixes to its middleground, patch any listed ladders, and add any listed
 * platforms, once (idempotent). Returns how many fixes (decos + ladders + platforms) were applied.
 */
export function applyStreetFixes(street) {
  if (!street || typeof street !== 'object') return 0;
  let applied = 0;
  const decos = streetFixDecos(street.tsid);
  if (decos.length) {
    for (const deco of decos) {
      const layerId = deco.layer || 'middleground';
      const target = (street.layers || []).find((layer) => layer.id === layerId);
      if (!target || !Array.isArray(target.decos)) continue;
      if (target.decos.some((d) => d.id === deco.id)) continue;
      const row = { ...deco };
      delete row.layer;
      target.decos.push(row);
      applied += 1;
    }
  }
  const ladders = streetFixLadders(street.tsid);
  if (ladders.length && Array.isArray(street.ladders)) {
    for (const patch of ladders) {
      const target = street.ladders.find((l) => l && l.id === patch.id);
      if (!target) continue;
      let changed = false;
      for (const key of ['x', 'y', 'w', 'h']) {
        if (Number.isFinite(patch[key]) && target[key] !== patch[key]) {
          target[key] = patch[key];
          changed = true;
        }
      }
      if (changed) applied += 1;
    }
  }
  const platforms = streetFixPlatforms(street.tsid);
  if (platforms.length && Array.isArray(street.platforms)) {
    for (const plat of platforms) {
      if (street.platforms.some((p) => p && p.id === plat.id)) continue;
      street.platforms.push({ ...plat });
      applied += 1;
    }
  }
  const barriers = streetFixBarriers(street.tsid);
  if (barriers.length) {
    if (!Array.isArray(street.barriers)) street.barriers = [];
    for (const barrier of barriers) {
      if (street.barriers.some((b) => b && b.id === barrier.id)) continue;
      street.barriers.push({ ...barrier });
      applied += 1;
    }
  }
  const fix = streetFixFor(street.tsid);
  if (fix?.lineEndsAtWalls && !street.lineEndsAtWalls) {
    street.lineEndsAtWalls = true;
    applied += 1;
  }
  return applied;
}

/**
 * EDGE REACH CAPS (#1042, lane ext9, 2026-12-06): per street and far layer, the share of the edge
 * reach (street-render parallaxSlideWidth) the layer may take. Near the right end with the Social
 * drawer open, a far layer slides further than Glitch's slide (to meet the view's right edge past the
 * end); on Switchback (GLI4HC7IO2E1U31) that moved its far cave layer ~130 px right of where Glitch had
 * it and opened a ~100 x 37 px hole above the floor, where the street's sky gradient (its orange bottom
 * colour) showed through: where the front ground row ends, the far layer's ground piece no longer
 * covered. A capped layer slides that much less past Glitch's position (0: Glitch's slide alone), so
 * it never uncovers sky its Glitch position covered. Measured, not guessed: tools/edge-sweep/holes.mjs
 * renders each street's end zone with the reach and with Glitch's slide at 1920, 2560 and 3440 wide,
 * drawer open and as the rail, and writes the largest share with no hole (--write-caps).
 * A street or layer not listed takes the whole reach.
 */
export const EDGE_REACH_CAPS = Object.freeze({
  GA5PV4T79OE2AOA: { T_1318889580832: 0 },
  GA5S44RM9OE2416: { T_1318461785253: 0, T_1318464297332: 0, T_1318464297371: 0, T_1318464297409: 0, T_1318464297527: 0 },
  GA94O989H3D3RN7: { T_1296180098847: 0 },
  GA99VU1246A2VND: { T_1313790503834: 0, T_1313790503835: 0, T_1314033507667: 0 },
  GHFIEG6R1JD30UH: { T_1348191266336: 0 },
  GHFIV4V8J6J2I7U: { T_1317338073609: 0, T_1317338073611: 0, T_1317338073612: 0 },
  GHFRAQFOGMI2QAI: { T_1319476071390: 0.75 },
  GHH101L162117H2: { L5536862769621: 0, bg_1: 0, bg_2: 0 },
  GHH110KCF411NK6: { L5536862769621: 0, bg_1: 0, bg_2: 0 },
  GHV7VE7O4MA35H6: { T_1347572591654: 0 },
  GHVCKEPHO403BN5: { T_1335478257326: 0, T_1335478257327: 0 },
  GHVHP2BJI652O9S: { T_1307143906441: 0, bg_1: 0 },
  GHVN4R7V7OA3MFN: { T_1347572591654: 0, T_1347572591655: 0, T_1347572591657: 0, T_1347658912416: 0 },
  GIF102FDNU11314: { L5325363596621: 0, L6535263596621: 0 },
  GIF12PMQ5121D68: { L7133138576621: 0 },
  GIF14TS9V872U9I: { T_1309388549233: 0.25, T_1309481037891: 0, T_1309801546764: 0 },
  GIF18V95I972R96: { T_1309481037891: 0.75 },
  GLI101QQRA211SM: { bg_2: 0, sky: 0 },
  GLI14TT8T921J21: { L6280728041721: 0 },
  GLI4HC7IO2E1U31: { sky: 0 },
  GM113FUK5422FVO: { T_1305592992266: 0.25 },
  GM4109NI2R640: { L9675856784521: 0 },
  GM410TMR0S2S1: { bg_2: 0 },
  GTJ108JAODQ11KH: { bg_1: 0, bg_2: 0 },
  GTJ1PV6RLCV1L08: { T_1300747124299: 0.25 },
  GTJ8GSQV1IV1FBE: { T_1299714061187: 0, T_1299714061188: 0 },
});

/** The share of the edge reach a street's layer may take (1 unless capped). */
export function edgeReachCap(tsid, layerId) {
  const c = EDGE_REACH_CAPS[tsid]?.[layerId];
  return Number.isFinite(c) ? Math.min(1, Math.max(0, c)) : 1;
}

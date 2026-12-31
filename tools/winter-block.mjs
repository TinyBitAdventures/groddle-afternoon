/**
 * Lays a block of homes on a snowy street (public/js/winter-block.js) from Tiny Speck's winter art (CC0). The sources are in
 * the head of that file. PURE: data in, street out.
 */
import { arrivalInTarget } from '../public/js/location-navigation.js?v=68e6d462';
import {
  QUARTER_BLOCK_SIGN_ID, QUARTER_PARENT_SIGN_ID, WAITING_QUARTERS, blockLabel, blockLots, groundYAt, quarterInfo, quarterPriceField, quarterSignpost,
} from '../public/js/quarter.js?v=b9a3a827';
import { QUARTER_HOUSES } from '../public/js/lot-houses.js?v=dd492347';

const VIEW_W = 1440; // tools/map-parity's stage: a far layer moves by its width less this over the street's
const round = Math.round;

/** The far layers of `base` as they look from `from` px along it, for a street `width` px wide (without its candy canes, which would hang in the air). PURE. */
export function farLayers(base, from, width) {
  const W = base.bounds.r - base.bounds.l;
  const PAD = 700;
  return base.layers.filter((l) => !['middleground', 'middleplus', 'Snowman Stuff'].includes(l.name)).map((l) => {
    const w = Number(l.w) || W;
    const share = (w - VIEW_W) / (W - VIEW_W);
    const next = round(VIEW_W + share * (width - VIEW_W));
    const off = share * from;
    const decos = l.decos.map((d) => ({ ...d, x: round(d.x - off) })).filter((d) => d.sprite !== 'k03_candycane_01' && d.x + d.w / 2 > -PAD && d.x - d.w / 2 < next + PAD);
    return { ...JSON.parse(JSON.stringify(l)), w: next, decos };
  });
}

/** Snow from end to end and down past the bottom of the picture: Wintry Place's own ground tiles under a row of its patches. */
export function snowGround(width, floor) {
  const out = [];
  const tiles = ['plat_tile_center_02_snow', 'plat_tile_center_04_snow'];
  const patches = ['k03_snowpatch_01', 'k03_snowpatch_04', 'k03_snowpatch_02', 'k03_snowpatch_03'];
  for (let i = 0, x = -width / 2 - 10; x < width / 2 + 100; x += 98, i++) out.push({ sprite: tiles[(i * 7) % 3 ? 1 : 0], x: round(x), y: floor + 182, w: 100, h: 200, r: 0 });
  for (let i = 0, x = -width / 2 - 100; x < width / 2 + 300; x += 360, i++) {
    out.push({ sprite: patches[i % 4], x: round(x), y: floor + 18, w: 440, h: 56, r: 0 }, { sprite: patches[(i + 2) % 4], x: round(x + 150), y: floor + 72, w: 460, h: 59, r: 0 });
  }
  return out;
}

/** One block, without its way out: `q` its js/quarter.js entry, `block` one of its blocks, `base` the street its sky is from. PURE. */
export function winterStreet(q, block, base) {
  const plan = block.winter;
  const half = plan.width / 2;
  const H = base.bounds.b - base.bounds.t;
  const lots = blockLots(block).map((lot, i) => {
    const [, x, sprite] = plan.lots[i];
    const size = QUARTER_HOUSES[sprite];
    if (!size) throw new Error(`${sprite} is not a quarter house deco`);
    return { lot, x, y: plan.floor, sprite, w: size[0], h: size[1] };
  });
  const props = { back: [], ground: [], front: [], near: [] };
  for (const [where, sprite, x, dy, w, h, more] of plan.props) props[where].push({ sprite, x, y: plan.floor - dy, w, h, r: 0, ...(more || {}) });
  // A long low rise behind the houses: the far hills end above the walk line.
  const rise = Array.from({ length: Math.ceil(plan.width / 560) + 1 }, (_, i) => ({ sprite: 'k03_background_snowhill_01', x: round(-half + i * 560), y: plan.floor + 14, w: 1213, h: i % 2 ? 96 : 118, r: 0 }));
  const mid = [...rise, ...props.back, ...snowGround(plan.width, plan.floor), ...props.ground, ...props.front].map((d, z) => ({ ...d, z }));
  const layers = [
    ...farLayers(base, plan.sky.from, plan.width),
    { id: 'middleground', name: 'middleground', z: 0, w: plan.width, h: H, decos: mid },
    { id: 'middleplus', name: 'middleplus', z: 1, w: plan.width, h: H, decos: props.near.map((d, z) => ({ ...d, x: d.x + half, y: d.y + H, z })) },
  ];
  const label = blockLabel(q.name, block.x, block.y);
  return {
    source: `ours: ${label}. Glitch had no street like it. Its sky and far layers are ${base.label}'s (${plan.sky.base}, tinyspeck/glitch-locations locations-xml.zip, CC0), its snow and trees ${base.label}'s and Wintry Place's own pieces (kukubee_misc, CC0), and its ${lots.length} homes Tiny Speck's igloo, snow castle, log cabin and gingerbread house (k03_igloo_01, k03_snowcastle_01, k03_logcabin_01 and k03_gingerbreadhouse_01, kukubee_misc, CC0), their For Sale sign the Alakol houses' (pol_ext_alakol, CC0)`,
    reconstructed: true,
    tsid: block.tsid,
    label,
    hubId: q.hubId,
    hubName: q.hubName,
    swf_file: base.swf_file,
    bounds: { l: -half, r: half, t: base.bounds.t, b: base.bounds.b },
    gradient: { ...base.gradient },
    platforms: [{ id: 'plat_floor', x1: -half, y1: plan.floor, x2: half, y2: plan.floor, pc_perm: -1, item_perm: -1 }],
    layers,
    signposts: [],
    quarter: { ...quarterInfo(q), block: { x: block.x, y: block.y }, parent: q.parent, kind: q.kind, layout: block.layout, ...quarterPriceField(q, block), ...(WAITING_QUARTERS.includes(q) ? { waiting: true } : {}), lots },
    stats: { platformCount: 1, layerCount: layers.length, decoCount: layers.reduce((k, l) => k + l.decos.length, 0), signpostCount: 1, doorCount: 0, ladderCount: 0, barrierCount: 0 },
    why: {
      street: 'Ours (Austin 2026-12-30). Glitch sold homes in snowy Aranna (inc_data_pols_prod.js, Aranna Large, Medium and Small 01), with no subway near, and none in Nottis or Drifa, its regions of deep winter.',
      geometry: `One flat floor at y ${plan.floor}, ${plan.width} px wide, under Winter Wingding's sky and hills.`,
      lots: `Tiny Speck's own houses in the snow, as they drew them for Wintry Place's and Winter Wingding's scenery (Austin 2026-12-30): igloo, snow castle, log cabin, gingerbread house, igloo. Numbers ## are a house's place along the block in hundredths, as on the other quarters.`,
      name: `generate_label: '<Name>, <x><y>00 block'. ${q.had}.`,
      wayOut: `Every signpost on a block leads to the quarter exit (get_exit_position), here ${q.parentLabel} beside its QUARTER signpost, a few steps from the subway.`,
    },
  };
}

/** Where you land beside a signpost: `dx` from it, on the floor. */
function beside(room, sign, dx, what) {
  const at = arrivalInTarget(room, sign.x + dx, sign.y - 4);
  if (!at?.snapped) throw new Error(`no floor beside ${what}`);
  return { x: at.x, y: at.y };
}

/** The whole quarter, as tools/quarter-streets.mjs buildQuarter answers: { rooms, parent }. */
export function buildWinterQuarter(q, { read }) {
  const parent = read(`${q.parent}.json`);
  const footY = groundYAt(parent.platforms, q.parentSignX);
  if (footY == null) throw new Error(`no floor under ${q.parentLabel}'s QUARTER signpost`);
  const out = beside(parent, { x: q.parentSignX, y: footY }, 90, `${q.parentLabel}'s QUARTER signpost`);
  const rooms = q.blocks.map((block) => winterStreet(q, block, read(`${block.winter.sky.base}.json`)));
  const arrives = rooms.map((room, i) => {
    const sign = { id: QUARTER_BLOCK_SIGN_ID, x: q.blocks[i].signX, y: groundYAt(room.platforms, q.blocks[i].signX), w: 150, h: 200 };
    room.signposts = [{ ...sign, connects: [{ tsid: `L${q.parent.slice(1)}`, label: q.parentLabel, hub_id: q.hubId, arrive: { ...out } }] }];
    return beside(room, sign, 100, `${room.label}'s signpost`);
  });
  parent.signposts = [...parent.signposts.filter((p) => p.id !== QUARTER_PARENT_SIGN_ID), quarterSignpost({ y: footY, arrives, quarter: q })];
  parent.stats.signpostCount = parent.signposts.length;
  return { rooms, parent };
}

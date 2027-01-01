/**
 * Lays a block of homes on a snowy street (public/js/winter-block.js) from Tiny Speck's winter art (CC0). The sources are in
 * the head of that file. PURE: data in, street out.
 */
import { arrivalInTarget } from '../public/js/location-navigation.js?v=68e6d462';
import {
  QUARTER_BLOCK_SIGN_ID, QUARTER_END_SIGN_IDS, QUARTER_PARENT_SIGN_ID, WAITING_QUARTERS, blockLabel, blockLots, groundYAt, quarterEnds, quarterInfo, quarterPriceField, quarterSignpost,
} from '../public/js/quarter.js?v=9da78b9f';
import { QUARTER_HOUSES, SNOW_HOUSE_PICKS, lotHouseRoofLines } from '../public/js/lot-houses.js?v=27435189';
import { SNOW_MODEL_STREET, SNOW_ROOF_PREFIX } from '../public/js/snow-homes.js?v=4a804197';
import { WINTER_QUARTERS } from '../public/js/winter-block.js?v=822a58b9';

const VIEW_W = 1440; // tools/map-parity's stage: a far layer moves by its width less this over the street's
const round = Math.round;

/** The far layers of `base` as they look from `from` px along it, for a street `width` px wide (without its candy canes, which would hang in the air). PURE. */
export function farLayers(base, from, width) {
  const W = base.bounds.r - base.bounds.l;
  const PAD = 700;
  return base.layers.map(longer).filter((l) => !['middleground', 'middleplus', 'Snowman Stuff'].includes(l.name)).map((l) => {
    const w = Number(l.w) || W;
    const share = (w - VIEW_W) / (W - VIEW_W);
    const next = round(VIEW_W + share * (width - VIEW_W));
    const off = share * from;
    const decos = l.far(next + PAD + off).map((d) => ({ ...d, x: round(d.x - off) })).filter((d) => d.sprite !== 'k03_candycane_01' && d.x + d.w / 2 > -PAD && d.x - d.w / 2 < next + PAD);
    const { far, ...rest } = l;
    return { ...JSON.parse(JSON.stringify(rest)), w: next, decos };
  });
}

/**
 * A far layer for a street longer than the one it is from: `far(to)` is its decos as they are while they reach `to`, and past
 * its last one the same again as in a mirror, so that the hills and the sky go on from where they stopped. PURE.
 */
function longer(layer) {
  const own = layer.decos.map((d) => ({ ...d }));
  closeSky(own);
  // The mirror stands where the sky's last sheet ends (a px in: no hairline), else at the layer's own end.
  const sky = own.filter((d) => d.sprite === 'k03_sky').map((d) => d.x + d.w / 2);
  const at = sky.length ? Math.max(...sky) - 1 : Number(layer.w);
  const top = Math.max(...own.map((d) => d.z)) + 1;
  const far = (to) => (to <= at + 700 ? own : [...own, ...own.map((d) => ({ ...d, x: 2 * at - d.x, z: d.z + top, r: d.r ? -d.r : 0, flip: !d.flip }))]);
  return { ...layer, far };
}

/** The base's two sky sheets stand 104 px apart, a pale bar from top to bottom behind the mountains: here they meet, each moved half of it. */
function closeSky(decos) {
  const [a, b, ...more] = decos.filter((d) => d.sprite === 'k03_sky').sort((p, q) => p.x - q.x);
  if (!b || more.length) return;
  const gap = b.x - b.w / 2 - (a.x + a.w / 2) + 2; // two px over each other: no hairline
  if (gap <= 0) return;
  a.x += Math.ceil(gap / 2);
  b.x -= Math.floor(gap / 2);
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
      wayOut: `The middle signpost leads to the quarter exit (get_exit_position), here ${q.parentLabel} beside its QUARTER signpost, and to every street of the quarter, as the ones at the ends do (ours).`,
    },
  };
}

/** Tiny Speck's sign for a plot with a building going up on it (a house, a hammer and a saw: tools/group-hall-lot-art), here a little larger. */
const PLOT_SIGN = { sprite: 'group_hall_lot_sign', src: 'assets/sprites/street-jobs/group_hall_lot_sign@3x.webp', w: 112, h: 141 };
/**
 * The street of model houses everyone may walk (`at`: js/snow-homes.js SNOW_MODEL_STREET), laid as a block of `q` is from its
 * plan (js/winter-block.js `models`) and with no lot on it: each house is a front door into the furnished home like it
 * (`homes`: js/snow-homes.js SNOW_SHOW_HOMES). Its signpost leads back to `out` { tsid, label, arrive }. At its far end stands
 * the sign of a plot being built on, and once the blocks are open a signpost on to the first of them (`on`, the same for each block). The
 * one you come in by leads to every block (Austin 2027-01-01: "When I go into either model homes or 1100 block I should be able to go
 * to others and vice versa"). PURE.
 */
export function modelWinterStreet(q, plan, base, { at, homes, out, on = [] }) {
  const { quarter, ...street } = winterStreet(q, { tsid: at.tsid, x: 1, y: 1, nums: plan.lots.map(([num]) => num), winter: plan }, base);
  const { l, t } = street.bounds;
  const doors = quarter.lots.map((lot) => {
    const home = homes.find((h) => SNOW_HOUSE_PICKS[h.house].sprite === lot.sprite);
    if (!home) throw new Error(`no model home like ${lot.sprite}`);
    return {
      id: `door_snow_${home.house}`, label: `Look inside the ${home.label}`, x: lot.x - l, y: lot.y - t, w: lot.w, h: lot.h, sprite: lot.sprite, key_id: 0, requires_level: 0, is_locked: false, hidden: false,
      connect: { tsid: home.source, label: home.label, street: home.tsid, hub_id: home.hubId, arrive: { ...home.arrive } },
    };
  });
  // Once the blocks are open both are the quarter's own board, as Snullin Ballin's is (buildWinterQuarter).
  const post = (id, x, ...ways) => ({ id, x, y: plan.floor, w: 150, h: 200, ...(on.length ? { quarter: quarterInfo(q) } : {}), connects: ways.filter(Boolean).map((c) => ({ tsid: `L${c.tsid.slice(1)}`, label: c.label, hub_id: q.hubId, arrive: { ...c.arrive } })) });
  const signposts = [post(QUARTER_BLOCK_SIGN_ID, plan.signX, ...on, out), ...(on.length ? [post('signpost_quarter_on', plan.onX, ...on, out)] : [])];
  if (!on.length) {
    const { decos } = street.layers.find((q2) => q2.id === 'middleground');
    decos.push({ sprite: PLOT_SIGN.sprite, src: PLOT_SIGN.src, x: plan.onX, y: plan.floor + 6, w: PLOT_SIGN.w, h: PLOT_SIGN.h, z: Math.max(...decos.map((d) => d.z)) + 1, r: 0 });
  }
  // Their roofs hold you, as those of the houses for sale do (features/quarter-feature.js lotHouseLines).
  const roofs = quarter.lots.flatMap((lot) => {
    const { house } = homes.find((h) => SNOW_HOUSE_PICKS[h.house].sprite === lot.sprite);
    return lotHouseRoofLines(lot.sprite, lot.w, lot.h, { x: lot.x, y: lot.y, prefix: `${SNOW_ROOF_PREFIX}${house}_` }).map(({ reachOpen, roof, slide, ...line }) => line); // js/street-model.js platformsScreen says these by the id
  });
  const platforms = [...street.platforms, ...roofs];
  return {
    ...street,
    label: at.label,
    platforms,
    source: street.source.replace(/^ours: [^.]*\./, `ours: ${at.label}.`).replace(/, their For Sale sign .*$/, ''),
    doors,
    signposts,
    stats: { ...street.stats, platformCount: platforms.length, decoCount: street.layers.reduce((n, y) => n + y.decos.length, 0), doorCount: doors.length, signpostCount: signposts.length },
    why: {
      ...street.why,
      lots: "None is a lot: one of each of Tiny Speck's own houses in the snow, a way into a furnished home (Austin 2026-12-31: \"a street with 4 different models they can view and explore\").",
      name: `The quarter's name and what stands here. ${q.had}.`,
      wayOut: `Every signpost on a block leads to the quarter exit (get_exit_position), here ${q.parentLabel} beside its QUARTER signpost.`,
    },
  };
}

/** Where you land beside a signpost: `dx` from it, on the floor. */
export function beside(room, sign, dx, what) {
  const at = arrivalInTarget(room, sign.x + dx, sign.y - 4);
  if (!at?.snapped) throw new Error(`no floor beside ${what}`);
  return { x: at.x, y: at.y };
}

/** The arms to the street of model houses: `near`, beside the signpost it is entered by, and `far`, beside the one at its other end, where the blocks go on. */
function modelArms(q, read) {
  const { models } = WINTER_QUARTERS.find((w) => w.id === q.id);
  const at = SNOW_MODEL_STREET;
  const room = winterStreet(q, { tsid: at.tsid, x: 1, y: 1, nums: models.lots.map(([num]) => num), winter: models }, read(`${models.sky.base}.json`));
  const arm = (x, dx, what) => () => ({ tsid: at.source, label: at.arm, hub_id: at.hubId, arrive: beside(room, { x, y: models.floor }, dx, `${at.label}'s ${what} signpost`) });
  return { near: arm(models.signX, 100, 'near'), far: arm(models.onX, -100, 'far') };
}

/** The whole quarter, as tools/quarter-streets.mjs buildQuarter answers: { rooms, parent }. */
export function buildWinterQuarter(q, { read }) {
  const parent = read(`${q.parent}.json`);
  const footY = groundYAt(parent.platforms, q.parentSignX);
  if (footY == null) throw new Error(`no floor under ${q.parentLabel}'s QUARTER signpost`);
  const out = beside(parent, { x: q.parentSignX, y: footY }, 90, `${q.parentLabel}'s QUARTER signpost`);
  const rooms = q.blocks.map((block) => winterStreet(q, block, read(`${block.winter.sky.base}.json`)));
  // A signpost in the middle of each block, and one at either end. Each is the quarter's board, the one Snullin Ballin has, and its
  // menu is the same wherever you stand: the model houses, each other block in turn, and the way out last (Austin 2027-01-01: "we
  // should just use this quarter sign on the other streets. That makes it easier for everyone to hop around"). From an end you
  // come in by the facing end of the street beside it (Austin 2026-12-31: "at the ends of each block it should flow to the
  // next/previous blocks"), and from anywhere else by its middle post. Before the first block stand the model houses.
  const spot = (id, x, room) => ({ id, x, y: groundYAt(room.platforms, x), w: 150, h: 200, quarter: quarterInfo(q) });
  const posts = rooms.map((room, i) => {
    const { signX, winter: { endX } } = q.blocks[i];
    return { middle: spot(QUARTER_BLOCK_SIGN_ID, signX, room), left: spot(QUARTER_END_SIGN_IDS.left, -endX, room), right: spot(QUARTER_END_SIGN_IDS.right, endX, room) };
  });
  const arm = (tsid, label, arrive) => ({ tsid: `L${tsid.slice(1)}`, label, hub_id: q.hubId, arrive: { ...arrive } });
  const home = () => arm(q.parent, q.parentLabel, out);
  const models = modelArms(q, read);
  const at = (b) => q.blocks.findIndex((x) => x.tsid === b.tsid);
  rooms.forEach((room, i) => {
    const { before, after } = quarterEnds(q.blocks[i], q);
    const next = (b, side, dx) => arm(b.tsid, `${b.x}${b.y}00 block`, beside(rooms[at(b)], posts[at(b)][side], dx, `${b.tsid}'s ${side} signpost`));
    const ways = (side) => [
      side === 'left' && !before ? models.far() : models.near(),
      ...q.blocks.filter((b) => b !== q.blocks[i]).map((b) => (side === 'left' && b === before ? next(b, 'right', -100) : side === 'right' && b === after ? next(b, 'left', 100) : next(b, 'middle', 100))),
      home(),
    ];
    room.signposts = ['middle', 'left', 'right'].map((side) => ({ ...posts[i][side], connects: ways(side) }));
    room.stats.signpostCount = room.signposts.length;
  });
  const arrives = rooms.map((room, i) => beside(room, posts[i].middle, 100, `${room.label}'s signpost`));
  parent.signposts = [...parent.signposts.filter((p) => p.id !== QUARTER_PARENT_SIGN_ID), quarterSignpost({ y: footY, arrives, quarter: q, homes: models.near() })];
  parent.stats.signpostCount = parent.signposts.length;
  return { rooms, parent };
}

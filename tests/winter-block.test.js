/**
 * The block of homes on a snowy street (I1315: js/winter-block.js, tools/winter-block.mjs). Austin 2026-12-30: "develop
 * locally". So first that it is off: nothing the game is sent with, the server or the site has it. Then that the street works
 * where it is laid on (a development site), and that it is where he asked for it: snow underfoot, one sign from Snullin Ballin in Nottis. And
 * that testers have a copy of it under construction (Austin 2026-12-31), for them alone, with nothing on it to buy.
 * Run: node --test tests/winter-block.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { WINTER_QUARTERS } from '../public/js/winter-block.js?v=7a9b0ce0';
import { QUARTERS, QUARTER_BLOCKS, SNOW_HOME_POL, WAITING_QUARTERS, blockLots, blockOf, homeKind, isSnowStreet, judgeClaim, lotArrival, modelHouseOf, normalizeHoldings, normalizeQuarterSlice, pickedHouse, quarterSliceSave, quarterTextFor, lotHouseOf, lotName, normalizeHeld, quarterById, sellBack, soonSignAt } from '../public/js/quarter.js?v=8c1ffb3d';
import { indoorReason } from '../public/js/indoors.js?v=e4f53931';
import { platformYAt, platformsScreen, signpostReachY, wallsScreen } from '../public/js/street-model.js?v=f049b36b';
import { SNOW_HOUSES, SNOW_HOUSE_PICKS, LOT_HOUSE_MAX_W, MEADOW_HOUSES, isBlockOnlyHouse, lotHouseName } from '../public/js/lot-houses.js?v=27435189';
import { HOUSE_LAYOUT_LOT_STYLES, houseLines, houseLot, labQuarterHouseChoices, lotHouse } from '../public/js/home-house.js?v=836c4cca';
import { normalizeLotHouse } from '../public/js/homes.js?v=7c50070d';
import { visitLotHouse } from '../public/js/neighbours-mp.js?v=07b1f029';
import { frontOf, lotHouseLines, pickedSpot } from '../public/js/features/quarter-feature.js?v=4d4e78b6';
import { doorSaleArt } from '../public/js/door-sign-art.js?v=e9759562';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=69c3b8bb';
import { SNOW_ART, SNOW_SHOW_HOMES, withSnowLook } from '../public/js/snow-homes.js?v=6335b8ee';
import { normalizeModelAt } from '../public/js/model-home-scene.js?v=dbdd81fb';
import { LAB_HOMES, MODEL_HOMES, MODEL_STREET, isLabHome, modelHome, modelHomeEcology } from '../public/js/model-home.js?v=7aeb1ae1';
import { TESTER_LAB_LABEL, TESTER_LAB_PROTOTYPES, TESTER_LAB_TSID } from '../public/js/tester-lab.js?v=063aa90c';
import { jumpChain, lineYAt, walk } from './jump-sweep.js';
import { rideFromLab, testerLabFeature } from '../public/js/features/tester-lab-feature.js?v=a02ae52b';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { unlistedStreetWhy } from '../public/js/map-graph.js?v=e2f629f0';
import { isNonCountingStreet } from '../public/js/exploration.js?v=4722ea92';
import { streetsData } from '../tools/build-realtime-streets.mjs';
import { buildWinterQuarter } from '../tools/winter-block.mjs';
import { buildWaiting, realtimeWaiting } from '../tools/waiting-streets.mjs';
import { GAME_DIR, HAS_SERVER, HAS_SITE, SERVER_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const pub = join(GAME_DIR, 'public');
const Q = quarterById('SF');
const BLOCK = 'GQRSF1100BLOCK1';
const TAIL = BLOCK.slice(1);
const built = buildWaiting();
const street = built.streets[BLOCK];
const parent = built.streets[Q.parent];

/** Where a throwaway database may be made (as tests/home-swap-i1328.test.js). */
function testMysql() {
  const env = process.env.GRODDLE_TEST_MYSQL;
  if (env) {
    const [host, user, pass] = env.split(',');
    return { host, user, pass: pass || '' };
  }
  let text;
  try { text = readFileSync(join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php'), 'utf8'); } catch { return null; }
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}

/** The page's list of files, as tools/waiting-streets.mjs --local leaves it on a development copy; without it the block is laid nowhere. */
const laid = () => { globalThis.GRODDLE_DATA_VERSIONS = { files: { [`assets/streets/${BLOCK}.json`]: '00000000' } }; };
const unlaid = () => { delete globalThis.GRODDLE_DATA_VERSIONS; };

describe('switched off everywhere (the default)', () => {
  it('it waits: no list of streets, homes or lots has it', () => {
    assert.equal(WINTER_QUARTERS.every((q) => q.open === false), true);
    assert.ok(WAITING_QUARTERS.includes(Q));
    assert.equal(QUARTERS.includes(Q) || QUARTER_BLOCKS.some((b) => b.tsid === BLOCK), false);
  });

  it('nothing the game is sent with names it but its own module, and the model homes\'', () => {
    const hits = execFileSync('git', ['grep', '-l', '--untracked', '-e', TAIL, '-e', Q.name, '--', 'public'], { cwd: GAME_DIR, encoding: 'utf8' }).trim().split('\n');
    const files = [Q.parent, ...SNOW_SHOW_HOMES.map((h) => h.tsid), MODEL_STREET.tsid, 'index'].map((t) => `public/assets/streets/${t}.json`);
    assert.deepEqual(hits.filter((f) => f.startsWith('public/assets/streets/')), files.sort(), 'the sign and the model homes, by name');
    assert.deepEqual(hits.filter((f) => f.startsWith('public/js/')), ['public/js/snow-homes.js', 'public/js/tester-lab.js', 'public/js/winter-block.js']);
    assert.deepEqual(execFileSync('git', ['grep', '-l', '--untracked', '-e', TAIL, '--', 'public'], { cwd: GAME_DIR, encoding: 'utf8' }).trim().split('\n'), ['public/js/winter-block.js']);
    assert.equal(existsSync(join(pub, 'assets/streets', `${BLOCK}.json`)), false);
  });

  it('everyone sees its sign on Snullin Ballin, Coming Soon on the post, with one way on it: Model Houses, a street of four to walk into and none to buy (Austin 2026-12-31)', () => {
    const file = (tsid) => JSON.parse(readFileSync(join(pub, 'assets/streets', `${tsid}.json`), 'utf8'));
    const g = (tsid) => `G${tsid.slice(1)}`;
    const snullin = file(Q.parent);
    const [post, ...more] = snullin.signposts.filter((s) => s.quarter);
    assert.deepEqual([snullin.label, more.length, post.quarter.label, post.quarter.soon], ['Snullin Ballin', 0, 'Snowfall Quarter', true]);
    assert.deepEqual(post.connects.map((c) => [g(c.tsid), c.label]), [[MODEL_STREET.tsid, 'Model Houses']]);
    assert.deepEqual(soonSignAt(snullin), { name: Q.name, x: post.x, y: post.y, posted: true });
    const models = file(MODEL_STREET.tsid);
    const { arrive } = post.connects[0];
    assert.ok(platformsScreen(models).some((p) => Math.abs(platformYAt(p, arrive.x) - arrive.y) <= 3) && signpostReachY(models, models.signposts[0], arrive.y));
    assert.deepEqual(models.signposts.flatMap((p) => p.connects).map((c) => c.label), ['Snullin Ballin']);
    assert.deepEqual(models.doors.map((d) => [d.sprite, modelHome(d.connect.tsid).house]), [['k03_igloo_01', 'igloo'], ['k03_snowcastle_01', 'castle'], ['k03_logcabin_01', 'cabin'], ['k03_gingerbreadhouse_01', 'ginger']]);
    assert.doesNotMatch(JSON.stringify(models), /for ?sale/i);
    for (const h of SNOW_SHOW_HOMES) {
      const home = file(h.tsid);
      const ways = [...home.doors.map((d) => d.connect), ...home.signposts.flatMap((s) => s.connects)].filter((c) => g(c.tsid) !== h.tsid);
      assert.deepEqual(ways.map((c) => g(c.tsid)), [MODEL_STREET.tsid, MODEL_STREET.tsid], 'the only way on is back out, by the front door or the signpost');
      assert.deepEqual(ways[1].arrive, ways[0].arrive, 'before its own house');
      const [sign] = home.signposts;
      const at = { x: h.arrive.x + home.bounds.l, y: h.arrive.y + home.bounds.t };
      assert.ok(home.signposts.length === 1 && sign.connects[0].label === 'Model Houses' && sign.y === at.y && Math.abs(sign.x - at.x) < 400, 'in sight of where you come in');
      assert.equal(isLabHome(h.tsid), false);
    }
    // Nothing on it is a lot, laid or not; no plots, animals or quoins, and no Completist counts it.
    for (const on of [unlaid, laid, unlaid]) {
      on();
      for (const t of [MODEL_STREET.tsid, ...SNOW_SHOW_HOMES.map((h) => h.tsid)]) assert.deepEqual(['quarter' in file(t), blockOf(t), normalizeHeld({ street: t, lot: 1118 }), modelHouseOf(t, 1118)], [false, null, null, '']);
    }
    assert.deepEqual([modelHomeEcology(MODEL_STREET.tsid).counts, isNonCountingStreet(MODEL_STREET.tsid), unlistedStreetWhy(MODEL_STREET.tsid, '137')], [{}, true, '']);
    assert.equal(new Set(SNOW_SHOW_HOMES.map((h) => JSON.stringify(file(h.tsid).layers))).size, 4, 'four different insides');
  });

  it('its sky has no gap: the sheets meet and cover the layer on every one of its streets', () => {
    const shipped = [MODEL_STREET.tsid].map((t) => JSON.parse(readFileSync(join(pub, 'assets/streets', `${t}.json`), 'utf8')));
    for (const s of [...shipped, street]) {
      const far = s.layers.find((l) => l.name === 'Mountains');
      const sheets = far.decos.filter((d) => d.sprite === 'k03_sky').map((d) => [d.x - d.w / 2, d.x + d.w / 2]).sort((p, q) => p[0] - q[0]);
      assert.ok(sheets[0][0] <= 0 && sheets.at(-1)[1] >= far.w, s.label);
      for (let i = 1; i < sheets.length; i++) assert.ok(sheets[i][0] <= sheets[i - 1][1], `${s.label}, sheet ${i}`);
      // The hills go on as far as the sky does.
      for (const l of s.layers.filter((q) => q.z < 0 && q.decos.length > 20)) assert.ok(Math.max(...l.decos.map((d) => d.x + d.w / 2)) >= l.w, `${s.label}, ${l.name}`);
    }
  });

  it('on the day the blocks open they come after that street: its far signpost leads on to the first, which leads back', () => {
    const models = built.streets[MODEL_STREET.tsid];
    const g = (c) => `G${c.tsid.slice(1)}`;
    assert.deepEqual([...models.signposts].sort((a, b) => a.x - b.x).map((p) => p.connects.map(g)), [[Q.parent], [BLOCK]]);
    assert.ok(models.signposts[1].x > Math.max(...models.doors.map((d) => d.x + models.bounds.l)));
    assert.deepEqual(street.signposts[0].connects.map(g), [Q.parent, MODEL_STREET.tsid]);
    assert.deepEqual(parent.signposts.find((s) => s.quarter).connects.map(g), [MODEL_STREET.tsid, BLOCK]);
  });

  it('the realtime server has none of it, and a build run too early is marked', { skip: !HAS_SERVER && 'no groddle-afternoon-server checkout' }, () => {
    for (const f of readdirSync(join(SERVER_DIR, 'data'))) if (f.endsWith('.json')) assert.equal(readFileSync(join(SERVER_DIR, 'data', f), 'utf8').includes(TAIL), false, f);
    assert.equal(built.quarters.streets[BLOCK].waiting, true);
  });

  it('the site refuses its lots', { skip: (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip() }, () => {
    const php = `define('SRC', ${JSON.stringify(SITE_DIR)} . '/src/'); spl_autoload_register(function ($c) { $f = SRC . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; });
      echo json_encode(Groddle\\Minn\\Quarter::waits(json_decode(stream_get_contents(STDIN), true)));`;
    assert.equal(execFileSync(PHP, ['-r', php], { input: JSON.stringify(street), encoding: 'utf8' }), 'true');
  });
});

describe('the block, where it is laid', () => {
  before(laid);
  after(unlaid);

  it('ten homes at a price of their own, between a Medium Alakol\'s and a Large one\'s, each one more home beside the house you have, numbered by their place along the street', () => {
    assert.deepEqual(blockLots(Q.blocks[0]), [1110, 1118, 1126, 1135, 1143, 1157, 1165, 1174, 1182, 1190]);
    for (const l of street.quarter.lots) assert.ok(Math.abs((l.x + 3900) / 78 - (l.lot % 100)) <= 1, `${l.lot} stands at ${l.x}`);
    assert.deepEqual([street.quarter.price, SNOW_HOME_POL.price], [120000, 120000]);
    assert.equal(homeKind(BLOCK), 'model');
    assert.equal(isSnowStreet(BLOCK), true);
    assert.equal(sellBack(120000, 'model'), 60000);
    assert.equal(lotName(1118, BLOCK), '1118 Snowfall Quarter');
    assert.deepEqual(normalizeHeld({ street: BLOCK, lot: 1126 }), { street: BLOCK, lot: 1126 });
    const ask = (o) => judgeClaim({ lots: new Map(), me: 1, lot: 1118, street: BLOCK, all: blockLots(blockOf(BLOCK)), currants: 120000, price: 120000, bonusRemaining: 1, ...o });
    assert.equal(ask({}), null);
    assert.equal(ask({ lot: 1119 }), 'lot');
    assert.equal(ask({ bonusRemaining: 0 }), 'have', 'it needs an extra abode slot');
  });

  it('is out of doors, on snow from end to end, and room for an owner\'s house on every lot', () => {
    assert.equal(indoorReason({ street }), null);
    const mid = street.layers.find((l) => l.name === 'middleground').decos;
    assert.ok(mid.filter((d) => /_snow$|snowpatch/.test(d.sprite)).length > 50);
    const xs = street.quarter.lots.map((l) => l.x);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 565);
    for (const p of street.signposts) for (const x of xs) assert.ok(Math.abs(p.x - x) > 282 + 150, `${p.id} and its arms are clear of the widest house at ${x}`);
  });

  it('five houses on either side of a signpost in the middle, and one at either end: on to the next block and back, or out where there is none (Austin 2026-12-31)', () => {
    const g = (c) => `G${c.tsid.slice(1)}`;
    const ways = (s) => [...s.signposts].sort((a, b) => a.x - b.x).map((p) => p.connects.map(g));
    const [left, middle, right] = [...street.signposts].sort((a, b) => a.x - b.x);
    assert.deepEqual([street.quarter.lots.filter((l) => l.x < middle.x).length, street.quarter.lots.length], [5, 10]);
    const xs = street.quarter.lots.map((l) => l.x);
    assert.ok(left.x < Math.min(...xs) && right.x > Math.max(...xs));
    assert.deepEqual(ways(street), [[Q.parent], [Q.parent, MODEL_STREET.tsid], [Q.parent]]);
    for (const h of [0, 1, 2, 3, 4, 5, 6, 7, 8]) assert.notEqual(street.quarter.lots[h].sprite, street.quarter.lots[h + 1].sprite, 'no two alike side by side');
    // With more blocks: each end leads on to the near end of the next, and lands you there.
    const [first] = Q.blocks;
    const more = [1, 2, 3].map((y) => Object.freeze({ ...first, y, tsid: `GQRSF1${y}00BLOCK1` }));
    const { rooms } = buildWinterQuarter({ ...Q, blocks: more }, { read: (f) => JSON.parse(readFileSync(join(pub, 'assets/streets', f), 'utf8')) });
    assert.deepEqual(rooms.map(ways), [
      [[Q.parent], [Q.parent], [more[1].tsid]],
      [[more[0].tsid], [Q.parent], [more[2].tsid]],
      [[more[1].tsid], [Q.parent], [Q.parent]],
    ]);
    const [a, b] = rooms;
    const on = a.signposts.find((p) => p.x === right.x).connects[0];
    const back = b.signposts.find((p) => p.x === left.x).connects[0];
    assert.deepEqual([on.label, back.label], ['1200 block', '1100 block']);
    assert.ok(Math.abs(on.arrive.x + b.bounds.l - left.x) <= 120 && Math.abs(back.arrive.x + a.bounds.l - right.x) <= 120);
  });

  it('every picture on it is there and Tiny Speck\'s, and each house has its For Sale sign', () => {
    const own = new Set(street.layers.flatMap((l) => l.decos).map((d) => d.sprite));
    for (const f of own) assert.ok(existsSync(join(pub, `assets/decos/groddle/${f}.webp`)), f);
    assert.equal([...own].some((f) => /^(gz_|gza_)/.test(f)), false);
    for (const l of street.quarter.lots) assert.ok(doorSaleArt(l.sprite), l.sprite);
  });

  it('the way in and out: its QUARTER signpost stands in the snow of Nottis, on Snullin Ballin', () => {
    const land = (s, x, y) => Math.min(...platformsScreen(s).map((p) => platformYAt(p, x)).filter((v) => v != null && v >= y));
    const post = parent.signposts.find((s) => s.quarter);
    assert.deepEqual([parent.label, parent.hubName, street.hubName], ['Snullin Ballin', 'Nottis', 'Nottis']);
    for (const s of parent.signposts) if (s !== post) assert.ok(Math.abs(s.x - post.x) > 180, `${s.id} is clear of the board`);
    const inside = post.connects[0].arrive;
    assert.ok(Math.abs(land(street, inside.x, inside.y - 4) - inside.y) <= 3 && signpostReachY(street, street.signposts[0], inside.y));
    const back = street.signposts[0].connects[0];
    assert.equal(back.label, 'Snullin Ballin');
    assert.ok(Math.abs(land(parent, back.arrive.x, back.arrive.y - 4) - back.arrive.y) <= 3);
    for (const { lot } of street.quarter.lots) assert.ok(lotArrival(street, lot));
    assert.equal(realtimeWaiting(built).streets[BLOCK].quarter.lots.length, 10);
  });

  it('the homes are the four winter houses, no other one stands about, and nothing stands in a doorway', () => {
    assert.deepEqual(street.quarter.lots.map((l) => l.sprite), Q.blocks[0].winter.lots.map((l) => l[2]));
    assert.deepEqual([...new Set(street.quarter.lots.map((l) => l.sprite))].sort(), Object.keys(SNOW_HOUSES).sort());
    for (const l of street.quarter.lots) assert.deepEqual([l.w, l.h], SNOW_HOUSES[l.sprite]);
    assert.equal(street.layers.flatMap((l) => l.decos).some((d) => d.sprite in SNOW_HOUSES), false);
    const front = street.layers.find((l) => l.name === 'middleground').decos.filter((d) => /snowman|candycane|treetrunk|snowball_/.test(d.sprite));
    assert.equal(front.length, 5);
    for (const d of front) for (const l of street.quarter.lots) assert.ok(Math.abs(d.x - l.x) >= (l.w + d.w) / 2 - 4, `${d.sprite} stands in front of ${l.lot}`);
  });

  it('a jump from the snow lands on every roof, and either way off it comes down on the snow', () => {
    const B = street.bounds;
    const floor = platformsScreen(street);
    const spots = street.quarter.lots.map((l) => ({ ...l, x: l.x - B.l, y: l.y - B.t }));
    const roofs = spots.map((s) => lotHouseLines(s));
    const scene = { platforms: [...floor, ...roofs.flat()], barriers: [], bounds: B };
    const on = (p) => scene.platforms.find((l) => Math.abs((lineYAt(l, p.x) ?? 1e9) - p.y) <= 3);
    spots.forEach((s, i) => {
      assert.ok(roofs[i].length >= 2, `${s.lot} has roof lines`);
      for (const l of roofs[i]) assert.ok(Math.abs(l.y2 - l.y1) <= 1.55 * (l.x2 - l.x1), `${l.id} is no wall`);
      let landed = false;
      for (let dx = -s.w / 2 - 120; dx <= s.w / 2 + 120 && !landed; dx += 20) for (const dir of [-1, 0, 1]) landed ||= roofs[i].includes(on(jumpChain(scene, { start: { x: s.x + dx, y: s.y }, dir, mult: 1.8, stopOnLand: true }).end));
      assert.ok(landed, `${s.lot} ${s.sprite}`);
      for (const l of roofs[i]) for (const dir of [-1, 1]) assert.ok(floor.includes(on(walk(scene, { start: { x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 }, dir, frames: 500, buff: NORMAL_BUFF }))), `${l.id} ${dir}`);
    });
  });

  it('the words players read have no dashes', () => assert.doesNotMatch(`${street.label} ${Q.name}`, /[–—]/));
});

describe('a snow home is one of four winter houses, and nothing else is (Austin 2026-12-30: "just the 4 or so winter house styles")', () => {
  before(laid);
  after(unlaid);
  const MEADOW = 'GQRMM1100BLOCK1';
  const own = { 1118: 'k03_igloo_01', 1126: 'k03_snowcastle_01', 1135: 'k03_gingerbreadhouse_01', 1157: 'k03_logcabin_01', 1182: 'k03_igloo_01' };

  it('bought, it is the house that was for sale; its owner may pick any of the four', () => {
    assert.deepEqual(Object.values(SNOW_HOUSE_PICKS).map((p) => [p.sprite, p.name]), Object.keys(SNOW_HOUSES).map((n) => [n, lotHouseName(n)]));
    for (const [lot, sprite] of Object.entries(own)) {
      assert.equal(modelHouseOf(BLOCK, Number(lot)), sprite);
      for (const [id, pick] of Object.entries(SNOW_HOUSE_PICKS)) assert.equal(modelHouseOf(BLOCK, Number(lot), id), pick.sprite);
    }
    assert.equal(modelHouseOf(BLOCK, 1119), '');
    for (const word of ['meadow', 'gf04', 'k03_igloo_01', 'toString', null, 3]) assert.equal(pickedHouse(BLOCK, word), '', String(word));
    assert.match(quarterTextFor(BLOCK).buyAsk(4000), /stands as the house you see[^]*four winter houses[^]*2,000 currants/);
  });

  it('the street draws the picked one, at its own size, on the lot it stands on', () => {
    const at = { ...street.quarter.lots[0] };
    const row = (treeStyle) => frontOf(BLOCK, { owner: { id: 1, name: 'A' }, house: { chassis: 'cottage' }, treeStyle });
    assert.equal(pickedSpot(BLOCK, at, null), at);
    assert.equal(pickedSpot(BLOCK, at, row('')), at);
    for (const [id, { sprite }] of Object.entries(SNOW_HOUSE_PICKS)) {
      const spot = pickedSpot(BLOCK, at, row(id));
      assert.deepEqual([spot.sprite, spot.w, spot.h, spot.x, spot.y, spot.lot], [sprite, ...SNOW_HOUSES[sprite], at.x, at.y, at.lot]);
      assert.ok(spot.w <= LOT_HOUSE_MAX_W);
      const { bounds, door } = houseLot('lot', { sprite });
      assert.ok(door.x1 < door.x2 && door.x1 >= bounds.l - 1, sprite);
    }
    assert.equal(pickedSpot(MEADOW, at, row('cabin')), at, 'no other street has a pick');
  });

  it('a save and the site\'s list keep the pick, on this street only', () => {
    const model = { street: BLOCK, lot: 1118, paid: 4000, room: 1, treeStyle: 'cabin' };
    assert.deepEqual(normalizeQuarterSlice(quarterSliceSave(normalizeQuarterSlice({ model }))).model, model);
    assert.equal('treeStyle' in normalizeQuarterSlice({ model: { ...model, treeStyle: 'gf04' } }).model, false);
    const [h] = normalizeHoldings([{ ...model, kind: 'model' }]);
    assert.equal(h.treeStyle, 'cabin');
    assert.equal(normalizeHoldings([{ street: 'GQRAM1100BLOCK1', lot: 1116, room: 1, kind: 'model', treeStyle: 'cabin' }])[0]?.treeStyle ?? '', '');
  });

  it('none is ever a home street\'s house: no lot, save, move or list gives one', () => {
    assert.deepEqual(Object.keys(HOUSE_LAYOUT_LOT_STYLES), ['lot_meadow', 'lot_alakol']);
    for (const lot of Object.keys(own)) assert.equal(lotHouseOf(BLOCK, Number(lot)), '');
    for (const b of QUARTER_BLOCKS) for (const lot of blockLots(b)) assert.equal(isBlockOnlyHouse(lotHouseOf(b.tsid, lot)), false, `${b.tsid} ${lot}`);
    for (const sprite of Object.keys(SNOW_HOUSES)) {
      for (const h of [{ street: BLOCK, lot: 1118, sprite }, { street: MEADOW, lot: 1105, sprite }]) assert.deepEqual([normalizeLotHouse(h), visitLotHouse(h)], [null, null]);
      assert.equal(normalizeLotHouse({ lab: true, sprite }), null);
    }
    assert.ok(normalizeLotHouse({ lab: true, sprite: Object.keys(MEADOW_HOUSES)[0] }));
    assert.equal(labQuarterHouseChoices().some((c) => isBlockOnlyHouse(c.sprite)), false);
  });

  it('the site: the Lab gives none', { skip: !HAS_SITE && 'no groddle-afternoon-site checkout' }, () => {
    const lab = new RegExp(/preg_match\('\/(\^door_asset_[^']+\$)\/'/.exec(readFileSync(join(SITE_DIR, 'src/Neighbours.php'), 'utf8'))[1]);
    assert.ok(lab.test('door_asset_alakol_1'));
    for (const sprite of Object.keys(SNOW_HOUSES)) assert.equal(lab.test(sprite), false, sprite);
  });
});

describe('inside: one plan, and rooms that match the house (Austin 2026-12-31)', () => {
  const file = JSON.parse(built.interiors['assets/home-interiors/snow-home.json']);
  const art = (f) => [...f.layers.flatMap((l) => l.decos), ...f.home.doors].map((d) => d.src).filter((s) => s?.startsWith(SNOW_ART));
  const where = (f) => f.layers.flatMap((l) => l.decos).map(({ src, ...d }) => d);

  it('an Igloo and a Snow Castle have the rooms of snow, a Log Cabin and a Gingerbread House their own, all the art there', () => {
    assert.equal(art(file).length, 8, 'five strips of the house, two floorboards, the front door');
    for (const id of ['igloo', 'castle', '', 'meadow', undefined]) assert.equal(withSnowLook(file, id), file);
    for (const id of ['cabin', 'ginger']) {
      const f = withSnowLook(file, id);
      const candy = (s) => /snow_home_ladder_/.test(s);
      assert.deepEqual(art(f).filter((s) => !candy(s)), art(file).map((s) => s.replace(SNOW_ART, `${SNOW_ART}${id}/`)));
      assert.deepEqual(art(f).filter(candy).map((s) => s.split('/').pop()), id === 'ginger' ? ['snow_home_ladder_loft.webp', 'snow_home_ladder_cave.webp'] : [], 'candy cane ladders in the Gingerbread House only (Austin 2027-01-01)');
      if (id !== 'ginger') assert.deepEqual(where(f), where(file), 'nothing in it moves');
      assert.deepEqual([f.platforms, f.ladders, f.home.rooms, f.home.gardens], [file.platforms, file.ladders, file.home.rooms, file.home.gardens]);
    }
    for (const id of ['', 'cabin', 'ginger']) for (const s of art(withSnowLook(file, id))) assert.ok(existsSync(join(pub, s)), s);
  });

  it('its floors are on the walk line, its walls clear of the ladders, and both ladders can be climbed', () => {
    const lines = platformsScreen(file);
    const nearest = (x, y) => Math.min(...lines.map((p) => platformYAt(p, x)).filter((v) => v != null).map((v) => Math.abs(v - y)));
    for (const room of file.home.rooms) for (let x = room.l + 10; x < room.r; x += 40) assert.ok(nearest(x, room.floor) <= 6, `${room.id} at ${x}`);
    for (const g of file.home.gardens) assert.ok(nearest(g.x, g.y) <= 6, g.id);
    const walls = wallsScreen(file);
    assert.deepEqual(walls.map((w) => w.id).sort(), ['ladder_model_home_cave', 'ladder_model_home_loft']);
    for (const w of walls) for (const y of [w.yTop, w.yBot]) assert.ok(nearest(w.x, y) <= 8, `${w.id} ends on a floor (${y})`);
    for (const w of walls) for (const room of file.home.rooms.filter((q) => w.yTop < q.floor && w.yBot > q.ceil)) for (const [a, b] of room.walls) assert.ok(b <= w.x - 25 || a >= w.x + 25, `${room.id}: a picture would hang on the ${w.id} ladder`);
  });

  it('where you are is kept with the house, so its rooms are right after a reload', () => {
    laid();
    const at = { street: BLOCK, lot: 1118, room: 1 };
    assert.equal(normalizeModelAt(at).house, 'igloo');
    assert.equal(normalizeModelAt({ ...at, house: 'ginger' }).house, 'ginger');
    assert.equal(normalizeModelAt({ ...at, house: 'gf04' }).house, 'igloo');
    unlaid();
    assert.equal(normalizeModelAt({ ...at, house: 'ginger', layout: 'snow-home' })?.house, undefined);
  });

  it('an owner\'s empty one waits, and a development site needs no word of the model homes', () => {
    for (const h of SNOW_SHOW_HOMES) assert.equal(h.tsid in realtimeWaiting(built).streets, false);
    assert.equal(existsSync(join(pub, 'assets/home-interiors/snow-home.json')), false, 'the empty one, an owner\'s, waits');
  });
});

describe('the Testers\' Lab takes a tester to the street everyone has (Austin 2026-12-31)', () => {
  const RETIRED = ['GM5NOWSTREET001', 'GM5NOWHOME00001', 'GM5NOWHOME00002', 'GM5NOWHOME00003'];
  const page = (streetTsid) => {
    globalThis.GRODDLE_MP_BOOT = { testerPoints: 26 };
    testerLabFeature._reset();
    const host = createFeatureHost([testerLabFeature]);
    const engine = { mode: 'multiplayer', streetTsid, street: { tsid: streetTsid }, player: { x: 0, y: 0 }, instanceHold: null, param: () => null, query: (...a) => host.query(...a), transientInstance: () => false, toast() {}, pushActivity() {}, playSound() {}, async enter(tsid, opts) { this.streetTsid = tsid; this.street = { tsid }; this.opts = opts; return true; } };
    return { host, engine };
  };
  const done = () => { delete globalThis.GRODDLE_MP_BOOT; testerLabFeature._reset(); };

  it('its card is a free ride there, with nothing for sale and no place of its own', () => {
    const card = TESTER_LAB_PROTOTYPES.find((p) => p.id === 'snowfall-quarter');
    assert.deepEqual([card.action, card.to.tsid, card.to.x, card.to.y, card.rooms], ['ride', MODEL_STREET.tsid, MODEL_STREET.arrive.x, MODEL_STREET.arrive.y, undefined]);
    assert.doesNotMatch(JSON.stringify(card), /[–—]/);
    assert.equal(LAB_HOMES.some((h) => h.house), false);
  });

  it('the ride leaves the Lab, sets you down on the snow, and costs nothing', async () => {
    const { engine } = page(TESTER_LAB_TSID);
    const { to } = TESTER_LAB_PROTOTYPES.find((p) => p.id === 'snowfall-quarter');
    assert.equal(await rideFromLab(engine, to), true);
    assert.deepEqual([engine.streetTsid, engine.opts.spawnX, engine.opts.spawnY, engine.instanceHold], [MODEL_STREET.tsid, to.x, to.y, null]);
    assert.equal(await rideFromLab(engine, to), false, 'only from the Lab');
    done();
  });

  it('the copy the Lab had is gone from the game and the server; a save made in it wakes on the street everyone has', () => {
    const index = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8')).streets;
    const { refused, places } = streetsData();
    const { engine } = page('GLI2V0UN7RD1T2J');
    for (const t of RETIRED) {
      assert.deepEqual([existsSync(join(pub, 'assets/streets', `${t}.json`)), t in index, t in refused, t in places, isLabHome(t)], [false, false, false, false, false], t);
      for (const tsid of [t, `L${t.slice(1)}`]) assert.deepEqual(testerLabFeature.reloadLocation({ tsid, x: 1, y: 1 }, engine), { tsid: MODEL_STREET.tsid, ...MODEL_STREET.arrive });
    }
    done();
  });
});

describe('one switch, for the street and its houses: off unless somebody turns it on (Austin 2026-12-30)', () => {
  it('js/winter-block.js `open` is false: the day it is not, this fails, and that is what it is for', () => {
    assert.deepEqual(WINTER_QUARTERS.map((q) => q.open), [false], 'opening it for players is Austin\'s word alone');
    const src = readFileSync(join(pub, 'js/winter-block.js'), 'utf8');
    assert.equal(src.match(/^\s*open: (?!false,)/m), null);
    // Nothing the game is sent with says the street is laid.
    assert.equal(readFileSync(join(pub, 'js/data-versions.js'), 'utf8').includes(TAIL), false);
    assert.equal(readFileSync(join(pub, 'js/quarter-lot-houses.js'), 'utf8').includes(TAIL), false);
  });

  it('the game, not laid: no such block, lot, house, sign, address or pick, whatever a save or a link says', () => {
    unlaid();
    for (const tsid of [BLOCK, `L${TAIL}`]) {
      assert.equal(blockOf(tsid), null);
      assert.equal(lotHouseOf(tsid, 1118) + modelHouseOf(tsid, 1118, 'cabin'), '', 'nor by ?roofhouse=, which asks the first');
      assert.equal(normalizeHeld({ street: tsid, lot: 1118 }), null);
      assert.equal(normalizeLotHouse({ street: tsid, lot: 1118, sprite: 'k03_igloo_01', picked: true }), null);
      assert.equal(visitLotHouse({ street: tsid, lot: 1118, sprite: 'k03_igloo_01' }), null);
    }
    const index = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8')).streets;
    assert.equal(BLOCK in index, false, 'the map, its search and ?streetdemo= read this list');
    laid();
    assert.equal(modelHouseOf(BLOCK, 1118), 'k03_igloo_01', 'laid, it is all there');
    unlaid();
  });

  it('no street the game is sent with sells an ice house, and no page or list names one', () => {
    const dir = join(pub, 'assets/streets');
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.json') || f === 'index.json' || f === `${MODEL_STREET.tsid}.json`) continue; // doors to look inside, with nothing to buy
      const s = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      for (const l of [...(s.quarter?.lots || []), ...(s.doors || [])]) assert.equal(isBlockOnlyHouse(l.sprite), false, `${f} ${l.sprite}`);
    }
    const hits = execFileSync('git', ['grep', '-l', '--untracked', '-e', 'Snow Castle', '--', 'public'], { cwd: GAME_DIR, encoding: 'utf8' }).trim().split('\n');
    assert.deepEqual(hits.filter((f) => f !== 'public/play/changes.json' /* What's New on the model homes */ && !/^public\/(assets\/(streets|content)|encyclopedia|world|restoration)\//.test(f)), ['public/js/features/model-home-feature.js', 'public/js/features/quarter-feature.js', 'public/js/lot-houses.js', 'public/js/quarter.js', 'public/js/snow-hatch.js', 'public/js/snow-homes.js', 'public/js/tester-lab.js'].filter((f) => hits.includes(f)));
  });

  const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
  const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
  const db = testMysql();
  const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
  const skip = (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip('mysqli') || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)') || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

  describe('the site, asked by hand, with the street\'s file lying there', { skip }, () => {
    let tmp;
    let r;
    before(() => {
      tmp = mkdtempSync(join(tmpdir(), 'groddle-snow-'));
      for (const [root, waiting] of [['waiting', true], ['opened', false]]) {
        mkdirSync(join(tmp, root, 'assets/streets'), { recursive: true });
        mkdirSync(join(tmp, root, 'assets/decos/groddle'), { recursive: true });
        const snow = JSON.parse(JSON.stringify(street));
        if (!waiting) delete snow.quarter.waiting;
        writeFileSync(join(tmp, root, `assets/streets/${BLOCK}.json`), JSON.stringify(snow));
        copyFileSync(join(pub, 'assets/streets/GQRMM1100BLOCK1.json'), join(tmp, root, 'assets/streets/GQRMM1100BLOCK1.json'));
        writeFileSync(join(tmp, root, 'assets/streets/index.json'), JSON.stringify({ streets: Object.fromEntries([[BLOCK, street.label], ['GQRMM1100BLOCK1', 'Marylpole Mount Quarter, 1100 block']].map(([t, label]) => [t, { label, file: `assets/streets/${t}.json` }])) }));
        for (const f of ['k03_igloo_01', 'door_asset_house_small_03']) copyFileSync(join(pub, `assets/decos/groddle/${f}.webp`), join(tmp, root, `assets/decos/groddle/${f}.webp`));
      }
      const res = spawnSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/quarter/snowfall-switch.php'), engineDir, SITE_DIR, tmp, db.host, db.user, db.pass], { encoding: 'utf8' });
      if (res.status !== 0) throw new Error(`fixture failed: ${res.stdout}\n${res.stderr}`);
      r = JSON.parse(res.stdout);
      if (process.env.SNOW_SHOW) console.log(JSON.stringify(r, null, 1));
    });
    after(() => { if (tmp) rmSync(tmp, { recursive: true, force: true }); });

    it('live refuses all of it: seeing, buying, moving in, swapping, picking, showing, and a profile with one', () => {
      const v = r.live;
      assert.equal(v.local, false);
      assert.deepEqual(v.see, [404, 0]);
      assert.equal(v.buy[0], 409);
      assert.equal(v.buy[1], 'refused');
      assert.deepEqual(v.boughtSnow, []);
      assert.deepEqual(v.move, [409, 'refused', ['GQRMM1100BLOCK1#1105']]);
      assert.deepEqual([v.pick, v.pickOwn], Array(2).fill([422, 'groddle_invalid']));
      assert.equal(Object.keys({ ...v.asBought, ...v.picked }).length, 0, 'no house is told of');
      assert.equal(v.visitor, null, 'even with a row for the lot in the table');
      assert.equal(v.labVisitor, null, 'nor by a save that says the Testers\' Lab gave it');
      assert.equal(v.swap[0], 409);
      assert.deepEqual([v.layout.holder, v.layout.byPicture], Array(2).fill([403, 'groddle_home_layout_house']));
      assert.equal(v.places, false, 'nor on the Homes page');
      // The very same requests for a street that is open go through, so it is the switch that refused them.
      assert.deepEqual([v.buyMeadow[0], v.layout.meadow], [200, [200, 'kept']]);
    });

    it('the development site has it all, for whoever holds the lot', () => {
      const v = r.development;
      assert.equal(v.local, true);
      assert.deepEqual(v.see, [200, 0], 'the block, with nobody on it yet');
      assert.equal(v.buy[0], 200);
      assert.deepEqual(v.boughtSnow, [`${BLOCK}#1118`]);
      assert.deepEqual(v.boughtAs.map((x) => [x.kind, Number(x.room), Number(x.home_house), x.tree_style]), [['model', 1, 0, '']], 'a home of its own, as it was for sale');
      assert.deepEqual([v.move[0], v.move[2]], [409, ['GQRMM1100BLOCK1#1105']], 'no Quarter lot moves into one');
      assert.deepEqual([v.asBought, v.pick, v.picked], [{ 'model:1': 'igloo' }, [200, 'cabin'], { 'model:1': 'cabin' }]);
      assert.deepEqual([v.signOnly, v.seenPicked], [[200, 'cabin'], { 1118: 'cabin' }], 'hiding the name leaves the house');
      assert.deepEqual(v.wrongPicks, Array(3).fill([422, 'groddle_invalid']));
      assert.deepEqual(v.pickOwn, [200, ''], 'its own again');
      assert.equal(v.meadowPick[0], 422, 'and no other lot takes one');
      assert.equal(v.visitor, null, 'its owner\'s home street keeps its own house');
      assert.equal(v.labVisitor, null);
      assert.deepEqual([v.layout.holder, v.layout.byPicture], Array(2).fill([403, 'groddle_home_layout_house']), 'no home street shows one, there either');
      assert.equal(v.places, true);
    });

    it('turned on for live (`open: true`, so the built street no longer waits), nothing on the site needs changing', () => {
      const v = r.opened;
      assert.equal(v.local, false);
      assert.deepEqual([v.see, v.buy[0], v.pick, v.layout.holder[0]], [[200, 0], 200, [200, 'cabin'], 403]);
    });
  });

  it('the site knows the same houses, and which addresses are a development site\'s', { skip: (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip() }, () => {
    const php = `define('SRC', ${JSON.stringify(SITE_DIR)} . '/src/'); spl_autoload_register(function ($c) { $f = SRC . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; });
      echo json_encode([Groddle\\Minn\\HomeLayout::BLOCK_ONLY_HOUSES, array_map(fn ($h) => Groddle\\Minn\\HomesMap::isLocal($h), ['groddleafternoon.com', 'www.groddleafternoon.com', 'localhost.groddleafternoon.com', 'groddle.localhost.evil.com', '', 'groddle.localhost'])]);`;
    assert.deepEqual(JSON.parse(execFileSync(PHP, ['-r', php], { encoding: 'utf8' })), [Object.fromEntries(Object.entries(SNOW_HOUSE_PICKS).map(([id, p]) => [id, p.sprite])), [false, false, false, false, false, true]]);
  });
});

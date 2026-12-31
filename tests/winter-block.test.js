/**
 * The block of homes on a snowy street (I1315: js/winter-block.js, tools/winter-block.mjs). Austin 2026-12-30: "develop
 * locally". So first that it is off: nothing the game is sent with, the server or the site has it. Then that the street works
 * where it is laid on (a development site), and that it is where he asked for it: snow underfoot, a subway one sign away.
 * Run: node --test tests/winter-block.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { WINTER_QUARTERS } from '../public/js/winter-block.js?v=502a0cbd';
import { QUARTERS, QUARTER_BLOCKS, QUARTER_POL, WAITING_QUARTERS, blockLots, blockOf, homeKind, judgeClaim, lotArrival, lotHouseOf, lotName, normalizeHeld, quarterById, sellBack, soonSignAt } from '../public/js/quarter.js?v=28d9e1c8';
import { indoorReason } from '../public/js/indoors.js?v=4c7a9863';
import { platformYAt, platformsScreen, signpostReachY } from '../public/js/street-model.js?v=4ded635c';
import { SNOW_HOUSES, LOT_HOUSE_MAX_W, MEADOW_HOUSES, isBlockOnlyHouse, lotHouseName } from '../public/js/lot-houses.js?v=fafcf468';
import { houseLayoutStyle, houseLines, houseLot, labQuarterHouseChoices, lotHouse } from '../public/js/home-house.js?v=ebdfb7df';
import { normalizeLotHouse } from '../public/js/homes.js?v=a97872b0';
import { moveChangesHouse } from '../public/js/home-move.js?v=251ed677';
import { visitLotHouse } from '../public/js/neighbours-mp.js?v=a2a33831';
import { lotHouseLines, startsAsItself } from '../public/js/features/quarter-feature.js?v=7daafafa';
import { doorSaleArt } from '../public/js/door-sign-art.js?v=f981394f';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=bc7656c0';
import { jumpChain, lineYAt, walk } from './jump-sweep.js';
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

  it('nothing the game is sent with names it but its own module, and no sign says it is coming', () => {
    const hits = execFileSync('git', ['grep', '-l', '--untracked', '-e', TAIL, '-e', Q.name, '--', 'public'], { cwd: GAME_DIR, encoding: 'utf8' }).trim().split('\n');
    assert.deepEqual(hits, ['public/js/winter-block.js']);
    assert.equal(existsSync(join(pub, 'assets/streets', `${BLOCK}.json`)), false);
    const crest = JSON.parse(readFileSync(join(pub, 'assets/streets', `${Q.parent}.json`), 'utf8'));
    assert.equal(crest.signposts.some((s) => s.quarter), false, 'no QUARTER signpost on Tallish Crest');
    assert.equal(soonSignAt(crest), null);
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

  it('five Quarter lots at the Quarter\'s price, numbered by their place along the street', () => {
    assert.deepEqual(blockLots(Q.blocks[0]), [1118, 1134, 1150, 1166, 1182]);
    for (const l of street.quarter.lots) assert.ok(Math.abs((l.x + 2000) / 40 - (l.lot % 100)) <= 1, `${l.lot} stands at ${l.x}`);
    assert.equal(street.quarter.price, QUARTER_POL.price);
    assert.equal(homeKind(BLOCK), 'lot');
    assert.equal(sellBack(4000), 3200);
    assert.equal(lotName(1118, BLOCK), '1118 Snowfall Quarter');
    assert.deepEqual(normalizeHeld({ street: BLOCK, lot: 1134 }), { street: BLOCK, lot: 1134 });
    const ask = (o) => judgeClaim({ lots: new Map(), me: 1, lot: 1118, street: BLOCK, all: blockLots(blockOf(BLOCK)), currants: 4000, price: 4000, ...o });
    assert.equal(ask({}), null);
    assert.equal(ask({ lot: 1119 }), 'lot');
    assert.equal(ask({ mine: { street: 'GQRMM1100BLOCK1', lot: 1105 } }), 'have', 'one Quarter lot a player, as anywhere');
  });

  it('is out of doors, on snow from end to end, and room for an owner\'s house on every lot', () => {
    assert.equal(indoorReason({ street }), null);
    const mid = street.layers.find((l) => l.name === 'middleground').decos;
    assert.ok(mid.filter((d) => /_snow$|snowpatch/.test(d.sprite)).length > 50);
    const xs = street.quarter.lots.map((l) => l.x);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 565);
    assert.ok(xs[0] - 282 > street.signposts[0].x + 75, 'the signpost is clear of the first house');
  });

  it('every picture on it is there and Tiny Speck\'s, and each house has its For Sale sign', () => {
    const own = new Set(street.layers.flatMap((l) => l.decos).map((d) => d.sprite));
    for (const f of own) assert.ok(existsSync(join(pub, `assets/decos/groddle/${f}.webp`)), f);
    assert.equal([...own].some((f) => /^(gz_|gza_)/.test(f)), false);
    for (const l of street.quarter.lots) assert.ok(doorSaleArt(l.sprite), l.sprite);
  });

  it('the way in and out: its QUARTER signpost is within a screen of Tallish Crest\'s subway stairs', () => {
    const land = (s, x, y) => Math.min(...platformsScreen(s).map((p) => platformYAt(p, x)).filter((v) => v != null && v >= y));
    const post = parent.signposts.find((s) => s.quarter);
    const stairs = parent.doors.find((d) => /subway/.test(d.sprite));
    assert.ok(Math.abs(post.x - (stairs.x + parent.bounds.l)) < 600);
    for (const s of parent.signposts) if (s !== post) assert.ok(Math.abs(s.x - post.x) > 300, s.id);
    const inside = post.connects[0].arrive;
    assert.ok(Math.abs(land(street, inside.x, inside.y - 4) - inside.y) <= 3 && signpostReachY(street, street.signposts[0], inside.y));
    const back = street.signposts[0].connects[0];
    assert.equal(back.label, 'Tallish Crest');
    assert.ok(Math.abs(land(parent, back.arrive.x, back.arrive.y - 4) - back.arrive.y) <= 3);
    for (const { lot } of street.quarter.lots) assert.ok(lotArrival(street, lot));
    assert.equal(realtimeWaiting(built).streets[BLOCK].quarter.lots.length, 5);
  });

  it('the homes are igloo, snow castle, log cabin, snow castle, igloo, no sixth one stands about, and nothing stands in a doorway', () => {
    assert.deepEqual(street.quarter.lots.map((l) => l.sprite), ['k03_igloo_01', 'k03_snowcastle_01', 'k03_logcabin_01', 'k03_snowcastle_01', 'k03_igloo_01']);
    for (const l of street.quarter.lots) assert.deepEqual([l.w, l.h], SNOW_HOUSES[l.sprite]);
    assert.equal(street.layers.flatMap((l) => l.decos).some((d) => d.sprite in SNOW_HOUSES), false);
    const front = street.layers.find((l) => l.name === 'middleground').decos.filter((d) => /snowman|candycane|treetrunk|snowball_/.test(d.sprite));
    assert.equal(front.length, 4);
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

describe('the ice houses are this block\'s alone', () => {
  before(laid);
  after(unlaid);

  const home = { street: BLOCK, lot: 1134, sprite: 'k03_snowcastle_01' };

  it('its owner can pick their lot\'s house, by a plain name, for their home street too', () => {
    assert.equal(lotHouseOf(BLOCK, 1118), 'k03_igloo_01');
    assert.equal(lotHouseOf(BLOCK, 1134), 'k03_snowcastle_01');
    assert.equal(lotHouseOf(BLOCK, 1150), 'k03_logcabin_01');
    assert.equal(lotHouseOf(BLOCK, 1119), '');
    assert.deepEqual(normalizeLotHouse(home), home);
    assert.deepEqual(visitLotHouse(home), home);
    for (const sprite of Object.keys(SNOW_HOUSES)) {
      const cabin = sprite === 'k03_logcabin_01';
      assert.equal(lotHouseName(sprite), cabin ? 'Log Cabin' : 'Ice House');
      const h = lotHouse(sprite);
      assert.equal(houseLayoutStyle(h), cabin ? 'lot_cabin' : 'lot_ice');
      const { bounds, door } = houseLot(h.chassis, h.config, h.facingRight);
      assert.ok(bounds.w <= LOT_HOUSE_MAX_W && door.x1 < door.x2 && door.x1 >= bounds.l - 1, JSON.stringify({ bounds, door }));
      assert.ok(houseLines(h, 0, 0).length >= 2, 'its roof holds you there as well');
    }
  });

  it('bought, it starts as the house that was for sale, and no other lot does', () => {
    for (const lot of [1118, 1134, 1150, 1166, 1182]) assert.equal(startsAsItself(BLOCK, lot), true, String(lot));
    for (const b of QUARTER_BLOCKS) for (const lot of blockLots(b)) assert.equal(startsAsItself(b.tsid, lot), false, `${b.tsid} ${lot}`);
  });

  it('no other lot, no save and no list gives one', () => {
    for (const b of QUARTER_BLOCKS) for (const lot of blockLots(b)) assert.equal(isBlockOnlyHouse(lotHouseOf(b.tsid, lot)), false, `${b.tsid} ${lot}`);
    assert.equal(normalizeLotHouse({ street: 'GQRMM1100BLOCK1', lot: 1105, sprite: 'k03_igloo_01' }), null);
    assert.equal(normalizeLotHouse({ ...home, lot: 1118 }), null, 'the other house is not this lot\'s');
    assert.equal(normalizeLotHouse({ lab: true, sprite: 'k03_igloo_01' }), null);
    assert.ok(normalizeLotHouse({ lab: true, sprite: Object.keys(MEADOW_HOUSES)[0] }));
    assert.equal(labQuarterHouseChoices().some((c) => isBlockOnlyHouse(c.sprite)), false);
  });

  it('a move takes the new lot\'s house, never the ice one along', () => {
    assert.equal(moveChangesHouse(home, { street: 'GQRMM1100BLOCK1', lot: 1105 }, true), true);
  });

  it('the site: the Lab gives none, a swap starts without the pick, and it knows the name', { skip: !HAS_SITE && 'no groddle-afternoon-site checkout' }, () => {
    const src = (f) => readFileSync(join(SITE_DIR, 'src', f), 'utf8');
    const lab = new RegExp(/preg_match\('\/(\^door_asset_[^']+\$)\/'/.exec(src('Neighbours.php'))[1]);
    assert.ok(lab.test('door_asset_alakol_1'));
    for (const sprite of Object.keys(SNOW_HOUSES)) assert.equal(lab.test(sprite), false, sprite);
    assert.doesNotMatch(src('HomeSwap.php'), /home_house/);
    assert.match(src('HomeLayout.php'), /'lot_ice' => 'Ice House', 'lot_cabin' => 'Log Cabin'/);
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
      assert.equal(lotHouseOf(tsid, 1118), '', 'nor by ?roofhouse=, which asks this');
      assert.equal(normalizeHeld({ street: tsid, lot: 1118 }), null);
      assert.equal(normalizeLotHouse({ street: tsid, lot: 1118, sprite: 'k03_igloo_01', picked: true }), null);
      assert.equal(visitLotHouse({ street: tsid, lot: 1118, sprite: 'k03_igloo_01' }), null);
    }
    const index = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8')).streets;
    assert.equal(BLOCK in index, false, 'the map, its search and ?streetdemo= read this list');
    laid();
    assert.equal(lotHouseOf(BLOCK, 1118), 'k03_igloo_01', 'laid, it is all there');
    unlaid();
  });

  it('no street the game is sent with sells an ice house, and no page or list names one', () => {
    const dir = join(pub, 'assets/streets');
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.json') || f === 'index.json') continue;
      const s = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      for (const l of [...(s.quarter?.lots || []), ...(s.doors || [])]) assert.equal(isBlockOnlyHouse(l.sprite), false, `${f} ${l.sprite}`);
    }
    const hits = execFileSync('git', ['grep', '-l', '--untracked', '-e', 'Ice House', '--', 'public'], { cwd: GAME_DIR, encoding: 'utf8' }).trim().split('\n');
    assert.deepEqual(hits, ['public/js/home-house.js', 'public/js/lot-houses.js']);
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
      assert.deepEqual(v.pick, [409, 'groddle_quarter_none']);
      assert.equal(v.visitor, null, 'even with a row for the lot in the table');
      assert.equal(v.labVisitor, null, 'nor by a save that says the Testers\' Lab gave it');
      assert.equal(v.swap[0], 409);
      assert.deepEqual([v.layout.holder, v.layout.byName, v.layout.cabin, v.layout.byPicture], Array(4).fill([403, 'groddle_home_layout_house']));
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
      assert.deepEqual([v.boughtAs, v.meadowAs], [[1], [0]], 'the ice house stays the house that was bought; any other lot starts as its owner\'s own');
      assert.deepEqual([v.move[0], v.move[2]], [200, [`${BLOCK}#1134`]]);
      assert.deepEqual(v.pick, [200, true]);
      assert.deepEqual(v.visitor, { street: BLOCK, lot: 1118, sprite: 'k03_igloo_01' });
      assert.equal(v.labVisitor, null);
      assert.deepEqual(v.layout.holder, [200, 'kept']);
      assert.deepEqual([v.layout.byName, v.layout.cabin, v.layout.byPicture], Array(3).fill([403, 'groddle_home_layout_house']), 'nobody else, there either');
      assert.equal(v.places, true);
    });

    it('turned on for live (`open: true`, so the built street no longer waits), nothing on the site needs changing', () => {
      const v = r.opened;
      assert.equal(v.local, false);
      assert.deepEqual([v.see, v.buy[0], v.pick, v.layout.holder, v.layout.byName[0]], [[200, 0], 200, [200, true], [200, 'kept'], 403]);
    });
  });

  it('the site knows the same houses, and which addresses are a development site\'s', { skip: (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip() }, () => {
    const php = `define('SRC', ${JSON.stringify(SITE_DIR)} . '/src/'); spl_autoload_register(function ($c) { $f = SRC . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; });
      echo json_encode([Groddle\\Minn\\HomeLayout::BLOCK_ONLY_HOUSES, array_map(fn ($h) => Groddle\\Minn\\HomesMap::isLocal($h), ['groddleafternoon.com', 'www.groddleafternoon.com', 'localhost.groddleafternoon.com', 'groddle.localhost.evil.com', '', 'groddle.localhost'])]);`;
    assert.deepEqual(JSON.parse(execFileSync(PHP, ['-r', php], { encoding: 'utf8' })), [Object.keys(SNOW_HOUSES), [false, false, false, false, false, true]]);
  });
});

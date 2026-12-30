/**
 * The block of homes on a snowy street (I1315: js/winter-block.js, tools/winter-block.mjs). Austin 2026-12-30: "develop
 * locally". So first that it is off: nothing the game is sent with, the server or the site has it. Then that the street works
 * where it is laid on (a development site), and that it is where he asked for it: snow underfoot, a subway one sign away.
 * Run: node --test tests/winter-block.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { WINTER_QUARTERS } from '../public/js/winter-block.js?v=00000000';
import { QUARTERS, QUARTER_BLOCKS, QUARTER_POL, WAITING_QUARTERS, blockLots, blockOf, homeKind, judgeClaim, lotArrival, lotHouseOf, lotName, normalizeHeld, quarterById, sellBack, soonSignAt } from '../public/js/quarter.js?v=212c234b';
import { indoorReason } from '../public/js/indoors.js?v=a44a7888';
import { platformYAt, platformsScreen, signpostReachY } from '../public/js/street-model.js?v=4ded635c';
import { ICE_HOUSES, LOT_HOUSE_MAX_W, MEADOW_HOUSES, isBlockOnlyHouse, lotHouseName } from '../public/js/lot-houses.js?v=7c8e1d0e';
import { houseLayoutStyle, houseLines, houseLot, labQuarterHouseChoices, lotHouse } from '../public/js/home-house.js?v=389e2c38';
import { normalizeLotHouse } from '../public/js/homes.js?v=00000000';
import { moveChangesHouse } from '../public/js/home-move.js?v=00000000';
import { visitLotHouse } from '../public/js/neighbours-mp.js?v=00000000';
import { lotHouseLines } from '../public/js/features/quarter-feature.js?v=de3f17ae';
import { doorSaleArt } from '../public/js/door-sign-art.js?v=00000000';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=a8bbd053';
import { jumpChain, lineYAt, walk } from './jump-sweep.js';
import { buildWaiting, realtimeWaiting } from '../tools/waiting-streets.mjs';
import { GAME_DIR, HAS_SERVER, HAS_SITE, SERVER_DIR, SITE_DIR } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const pub = join(GAME_DIR, 'public');
const Q = quarterById('SF');
const BLOCK = 'GQRSF1100BLOCK1';
const TAIL = BLOCK.slice(1);
const built = buildWaiting();
const street = built.streets[BLOCK];
const parent = built.streets[Q.parent];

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

  it('the homes are the two ice houses by turns, no sixth one stands about, and nothing stands in a doorway', () => {
    assert.deepEqual(street.quarter.lots.map((l) => l.sprite), ['k03_igloo_01', 'k03_snowcastle_01', 'k03_igloo_01', 'k03_snowcastle_01', 'k03_igloo_01']);
    for (const l of street.quarter.lots) assert.deepEqual([l.w, l.h], ICE_HOUSES[l.sprite]);
    assert.equal(street.layers.flatMap((l) => l.decos).some((d) => d.sprite in ICE_HOUSES), false);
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
  const home = { street: BLOCK, lot: 1134, sprite: 'k03_snowcastle_01' };

  it('its owner can pick their lot\'s house, by a plain name, for their home street too', () => {
    assert.equal(lotHouseOf(BLOCK, 1118), 'k03_igloo_01');
    assert.equal(lotHouseOf(BLOCK, 1134), 'k03_snowcastle_01');
    assert.equal(lotHouseOf(BLOCK, 1119), '');
    assert.deepEqual(normalizeLotHouse(home), home);
    assert.deepEqual(visitLotHouse(home), home);
    for (const sprite of Object.keys(ICE_HOUSES)) {
      assert.equal(lotHouseName(sprite), 'Ice House');
      const h = lotHouse(sprite);
      assert.equal(houseLayoutStyle(h), 'lot_ice');
      const { bounds, door } = houseLot(h.chassis, h.config, h.facingRight);
      assert.ok(bounds.w <= LOT_HOUSE_MAX_W && door.x1 < door.x2 && door.x1 >= bounds.l - 1, JSON.stringify({ bounds, door }));
      assert.ok(houseLines(h, 0, 0).length >= 2, 'its roof holds you there as well');
    }
  });

  it('no other lot, no save and no list gives one', () => {
    for (const b of QUARTER_BLOCKS) for (const lot of blockLots(b)) assert.equal(isBlockOnlyHouse(lotHouseOf(b.tsid, lot)), false, `${b.tsid} ${lot}`);
    assert.equal(normalizeLotHouse({ street: 'GQRMM1100BLOCK1', lot: 1105, sprite: 'k03_igloo_01' }), null);
    assert.equal(normalizeLotHouse({ ...home, lot: 1118 }), null, 'the other ice house is not this lot\'s');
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
    for (const sprite of Object.keys(ICE_HOUSES)) assert.equal(lab.test(sprite), false, sprite);
    assert.doesNotMatch(src('HomeSwap.php'), /home_house/);
    assert.match(src('HomeLayout.php'), /'lot_ice' => 'Ice House'/);
  });
});

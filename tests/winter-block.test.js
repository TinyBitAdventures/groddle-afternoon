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
import { QUARTERS, QUARTER_BLOCKS, QUARTER_POL, WAITING_QUARTERS, blockLots, blockOf, homeKind, judgeClaim, lotArrival, lotName, normalizeHeld, quarterById, sellBack, soonSignAt } from '../public/js/quarter.js?v=212c234b';
import { indoorReason } from '../public/js/indoors.js?v=a44a7888';
import { platformYAt, platformsScreen, signpostReachY } from '../public/js/street-model.js?v=4ded635c';
import { doorSaleArt } from '../public/js/door-sign-art.js?v=00000000';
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

  it('the words players read have no dashes', () => assert.doesNotMatch(`${street.label} ${Q.name}`, /[–—]/));
});

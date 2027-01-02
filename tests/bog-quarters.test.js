/**
 * Streets of Bottletree homes in the Firebog (I875: js/bog-quarters.js, tools/bog-quarter.mjs, tools/waiting-streets.mjs).
 * Austin 2026-12-29: "Build this but keep in development only. Don't switch them on yet." So first that it is off: nothing the
 * game is sent with, the server or the site has it. Then that the street works where it is laid on (a development site).
 * Run: node --test tests/bog-quarters.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { BOG_QUARTERS, isBogQuarterStreet } from '../public/js/bog-quarters.js?v=8857e634';
import {
  BOTTLETREE_HOME_POL, QUARTERS, QUARTER_BLOCKS, QUARTER_POL, WAITING_QUARTERS, apartmentQuarterAt, blockLots, blockOf, homeKind, isOutdoorHomes, isQuarterTsid, judgeClaim, lotArrival, lotName, normalizeHeld, quarterById, sellBack, soonSignAt,
} from '../public/js/quarter.js?v=ad7593a3';
import { isBogApartmentStreet } from '../public/js/bog-apartments.js?v=1f5b2a60';
import { defaultBogStyleForLot, resolveBogStyle } from '../public/js/bog-apartment.js?v=52076ce3';
import { homeShape } from '../public/js/home-move.js?v=ca34e76b';
import { arrivalInside, arrivalLine } from '../public/js/arrival-line.js?v=df3ae000';
import { indoorReason } from '../public/js/indoors.js?v=048b142e';
import { buildingShotState } from '../public/js/home-shot.js?v=d093837b';
import { doorGnomeSpot } from '../public/js/door-gnome.js?v=d1734410';
import { isStandable, ladderTopDeck, platformYAt, platformsScreen, signpostReachY, wallsScreen } from '../public/js/street-model.js?v=f049b36b';
import { buildBogQuarter } from '../tools/bog-quarter.mjs';
import { buildWaiting, openLocally, realtimeWaiting, versionsWith } from '../tools/waiting-streets.mjs';
import { GAME_DIR, HAS_SITE, HAS_SERVER, SERVER_DIR, SITE_DIR } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const pub = join(GAME_DIR, 'public');
const MQ = quarterById('MQ');
const BLOCK = 'GQRMQ1100BLOCK1';
const TAIL = BLOCK.slice(1);
const DASH = /[–—]/;
const built = buildWaiting();
const street = built.streets[BLOCK];
const parent = built.streets[MQ.parent];

describe('switched off everywhere (the default)', () => {
  it('the quarter waits: no list of streets, homes or lots has it', () => {
    assert.equal(BOG_QUARTERS.every((q) => q.open === false), true);
    assert.deepEqual(WAITING_QUARTERS.filter((q) => q.outdoors).map((q) => q.id), ['MQ']);
    assert.equal(QUARTERS.some((q) => q.outdoors), false);
    assert.equal(QUARTER_BLOCKS.some((b) => isBogQuarterStreet(b.tsid)), false);
    assert.equal(apartmentQuarterAt(MQ.parent), null);
  });

  it('nothing the game is sent with names it but its own module: no street, index, graph, map, sitemap, Encyclopedia page or sign', () => {
    // git grep reads every tracked file under public/ (and what is new there) in one go.
    const hits = execFileSync('git', ['grep', '-l', '--untracked', '-e', TAIL, '-e', 'Mucid Memes Quarter', '--', 'public'], { cwd: GAME_DIR, encoding: 'utf8' }).trim().split('\n');
    assert.deepEqual(hits, ['public/js/bog-quarters.js']);
    assert.equal(existsSync(join(pub, 'assets/streets', `${BLOCK}.json`)), false);
    const memes = JSON.parse(readFileSync(join(pub, 'assets/streets', `${MQ.parent}.json`), 'utf8'));
    assert.equal(memes.signposts.some((s) => s.quarter), false, 'no QUARTER signpost on Mucid Memes');
    assert.equal(soonSignAt(memes), null, 'and no Coming soon sign');
  });

  it('the realtime server\'s own data has none of it', { skip: !HAS_SERVER && 'no groddle-afternoon-server checkout' }, () => {
    for (const f of readdirSync(join(SERVER_DIR, 'data'))) if (f.endsWith('.json')) assert.equal(readFileSync(join(SERVER_DIR, 'data', f), 'utf8').includes(TAIL), false, f);
    assert.equal(built.quarters.streets[BLOCK].waiting, true, 'a build of it run too early is marked, and dropped (waiting_test.go)');
  });

  it('the site refuses it even with the street\'s files there, unless the site itself is a development one', { skip: (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip() }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'bogq-'));
    try {
      mkdirSync(join(dir, 'assets/streets'), { recursive: true });
      const row = JSON.parse(built.files['index.json']).streets[BLOCK];
      const open = JSON.parse(readFileSync(join(pub, 'assets/streets/GQRMM1100BLOCK1.json'), 'utf8'));
      writeFileSync(join(dir, 'assets/streets/index.json'), JSON.stringify({ streets: { [BLOCK]: row, GQRMM1100BLOCK1: { label: open.label, file: 'assets/streets/GQRMM1100BLOCK1.json' } } }));
      writeFileSync(join(dir, `assets/streets/${BLOCK}.json`), JSON.stringify(street));
      writeFileSync(join(dir, 'assets/streets/GQRMM1100BLOCK1.json'), JSON.stringify(open));
      const php = `define('SRC', ${JSON.stringify(SITE_DIR)} . '/src/'); spl_autoload_register(function ($c) { $f = SRC . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; });
        use Groddle\\Minn\\{HomesMap, HomesPages, Quarter}; $d = ${JSON.stringify(dir)}; $s = json_decode(file_get_contents($d . '/assets/streets/${BLOCK}.json'), true);
        $now = 1798500000; $dev = HomesMap::placesAt($d, true); $snap = HomesMap::build($dev, [], $now);
        $bog = array_values(array_filter($snap['areas'], fn ($a) => $a['name'] === 'Mucid Memes Quarter'))[0];
        echo json_encode(['live' => array_column(HomesMap::placesAt($d)['areas'], 'name'), 'dev' => array_column($dev['areas'], 'name'), 'waits' => [Quarter::waits($s), Quarter::waits(['quarter' => ['lots' => []]]), Quarter::waits(null)],
          'kind' => Quarter::kindOf($s), 'price' => Quarter::priceOf($s, 1121), 'none' => Quarter::shapeOf($s, 1122), 'shape' => Quarter::shapeOf($s, 1121), 'parts' => array_column($bog['parts'], 'label'), 'total' => $bog['total'], 'html' => HomesPages::tower($bog, false, '/'),
          'local' => array_map([HomesMap::class, 'isLocal'], ['groddle.localhost', 'omarchy.tail7a2af4.ts.net', 'groddleafternoon.com', 'groddle.localhost.example.com', ''])]);`;
      const r = JSON.parse(execFileSync(PHP, ['-r', php], { encoding: 'utf8', maxBuffer: 1 << 24 }));
      assert.deepEqual(r.live, ['Marylpole Mount Quarter'], 'the Homes page of a live site');
      assert.deepEqual([...r.dev].sort(), ['Marylpole Mount Quarter', 'Mucid Memes Quarter']);
      assert.deepEqual(r.waits, [true, false, false]);
      assert.deepEqual(r.local, [true, true, false, false, false]);
      assert.deepEqual([r.kind, r.price, r.none, r.shape], ['apartment', 4000, '', 'apartment-bog']);
      assert.deepEqual([r.parts, r.total], [['1100 block'], 7]);
      assert.ok(r.html.includes('4,000 currants each') && !DASH.test(r.html));
      // Every route (see, buy, sell, move, look inside, who lives there) reads a block through streetAt: no street on a live site.
      const at = `namespace Minn\\Extension { class Seams { public function __construct(public object $site) {} } }
        namespace { define('SRC', ${JSON.stringify(SITE_DIR)} . '/src/'); spl_autoload_register(function ($c) { $f = SRC . basename(str_replace(chr(92), '/', $c)) . '.php'; if (is_file($f)) require $f; });
        $out = []; foreach (['https://groddleafternoon.com', 'https://groddle.localhost', ''] as $home) {
          $minn = new Minn\\Extension\\Seams(new class($home) { public function __construct(private string $home) {} public function option(string $k): ?string { return ['home' => $this->home, 'groddle_static_root' => ${JSON.stringify(dir)}][$k] ?? null; } });
          $m = new ReflectionMethod(Groddle\\Minn\\Quarter::class, 'streetAt');
          $out[] = [$m->invoke(null, $minn, '${BLOCK}')['label'] ?? null, $m->invoke(null, $minn, 'GQRMM1100BLOCK1')['label'] ?? null];
        } echo json_encode($out); }`;
      assert.deepEqual(JSON.parse(execFileSync(PHP, ['-r', at], { encoding: 'utf8' })), [[null, open.label], [street.label, open.label], [null, open.label]]);
      const src = readFileSync(join(SITE_DIR, 'src/Quarter.php'), 'utf8');
      assert.match(src, /private function blockStreet\([^)]*\): mixed\s*\{\s*return self::streetAt/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('is laid on a .localhost site only, with its own data keys', () => {
    assert.throws(() => openLocally(tmpdir()), /development site only/);
    const dir = mkdtempSync(join(tmpdir(), 'bogq-'));
    try {
      const site = join(dir, 'x.localhost');
      for (const d of ['game/js', 'game/play', 'game/assets/streets', 'game/assets/content', 'realtime']) mkdirSync(join(site, d), { recursive: true });
      writeFileSync(join(site, 'game/assets/streets/index.json'), '{}');
      writeFileSync(join(site, 'game/js/data-versions.js'), readFileSync(join(pub, 'js/data-versions.js')));
      writeFileSync(join(site, 'game/play/index.html'), '<script src="js/data-versions.js?v=00000000"></script>');
      openLocally(site);
      const once = readFileSync(join(site, 'game/js/data-versions.js'), 'utf8');
      assert.match(once, new RegExp(`"assets/streets/${BLOCK}\\.json": "[0-9a-f]{8}",`));
      openLocally(site);
      assert.equal(readFileSync(join(site, 'game/js/data-versions.js'), 'utf8'), once, 'the same a second time');
      assert.doesNotMatch(readFileSync(join(site, 'game/play/index.html'), 'utf8'), /00000000/);
      const rt = JSON.parse(readFileSync(join(site, 'realtime/waiting-homes.json'), 'utf8'));
      assert.deepEqual(rt, JSON.parse(JSON.stringify(realtimeWaiting(built))));
      assert.deepEqual([rt.streets[BLOCK].quarter.kind, rt.streets[BLOCK].quarter.lots.length, rt.streets[MQ.parent].quarter], ['apartment', 7, undefined]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const v = readFileSync(join(pub, 'js/data-versions.js'), 'utf8');
    assert.equal(versionsWith(v, {}), v);
  });
});

describe('the homes', () => {
  it('seven, numbered by their place along the street, at a Quarter lot\'s price with its 80% back', () => {
    assert.deepEqual(blockLots(MQ.blocks[0]), [1108, 1121, 1134, 1153, 1166, 1179, 1191]);
    for (const l of street.quarter.lots) assert.ok(Math.abs(Math.round((l.x + 3000) / 60) - (l.lot % 100)) <= 2, `${l.lot} stands at ${l.x}`);
    assert.equal(street.quarter.price, QUARTER_POL.price);
    assert.equal(BOTTLETREE_HOME_POL.price, 4000);
    assert.equal(sellBack(4000, 'apartment'), 3200);
    assert.equal(street.label, 'Mucid Memes Quarter, 1100 block');
    assert.equal(lotName(1121, BLOCK), '1121 Mucid Memes Quarter');
  });

  it('are Bottletree apartments: the kind, the rooms and the shape to move between', () => {
    for (const t of [BLOCK, `L${TAIL}`]) {
      assert.equal(isQuarterTsid(t) && isBogApartmentStreet(t) && isBogQuarterStreet(t) && isOutdoorHomes(t), true);
      assert.equal(homeKind(t), 'apartment');
    }
    assert.equal(homeShape(BLOCK, 1121), homeShape('GQF0100000001', 101));
    assert.equal(defaultBogStyleForLot(1108), 'grand');
    assert.deepEqual([101, 201, 305].map(defaultBogStyleForLot), ['twin', 'stacked', 'grand']);
    assert.equal(resolveBogStyle({ bogLayout: 'den' }, { lot: 1108 }), 'den', 'the owner\'s own pick stays');
    assert.deepEqual(normalizeHeld({ street: BLOCK, lot: 1121 }), { street: BLOCK, lot: 1121 });
    assert.equal(normalizeHeld({ street: BLOCK, lot: 1122 }), null);
  });

  it('sell by the rules of the other homes', () => {
    const ask = (o) => judgeClaim({ lots: new Map(), me: 1, lot: 1121, street: BLOCK, all: blockLots(MQ.blocks[0]), currants: 4000, price: 4000, ...o });
    assert.equal(ask({}), null);
    assert.equal(ask({ currants: 3999 }), 'currants');
    assert.equal(ask({ lot: 1122 }), 'lot');
    assert.equal(ask({ lots: new Map([[1121, { owner: { id: 2 } }]]) }), 'taken');
    assert.equal(ask({ mine: { street: 'GQF0100000001', lot: 101 } }), 'have', 'one apartment a slot');
    assert.equal(ask({ mine: { street: 'GQRMM1100BLOCK1', lot: 1105 } }), null, 'a Quarter lot is no bar');
  });

  it('stand out of doors: weather, "on" the street, no lift, no picture of a building', () => {
    assert.equal(indoorReason({ street }), null);
    assert.equal(arrivalInside({ tsid: BLOCK }), false);
    assert.match(arrivalLine(street.label, { inside: false }), / begins on Mucid Memes Quarter, 1100 block\.$/);
    assert.equal(apartmentQuarterAt(BLOCK), null);
    assert.equal(buildingShotState(street), null);
    assert.ok(buildingShotState(JSON.parse(readFileSync(join(pub, 'assets/streets/GQF0100000001.json'), 'utf8'))), 'a building still has one');
  });
});

describe('the street', () => {
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  const lines = platformsScreen(street);
  const walls = wallsScreen(street).filter((w) => w.source === 'ladder');
  /** Where feet that fall from (x, y) come to rest, or null. */
  const land = (x, y, on = lines) => {
    const under = on.filter(isStandable).map((p) => platformYAt(p, x)).filter((v) => v != null && v >= y);
    return under.length ? Math.min(...under) : null;
  };

  it('every picture on it is there, all of it Tiny Speck\'s', () => {
    const own = new Set(street.layers.filter((l) => ['middleground', 'middleplus'].includes(l.name)).flatMap((l) => l.decos).map((d) => d.src || `assets/decos/groddle/${d.sprite}.webp`));
    for (const f of own) assert.ok(existsSync(join(pub, f)) || existsSync(join(pub, f.replace(/\.png$/, '.webp'))), f);
    assert.equal([...own].some((f) => /\/(gz_|gza_)/.test(f)), false);
  });

  it('each home has the original door on its deck, its number, its slip and a lantern', () => {
    const decos = street.layers.find((l) => l.name === 'middleground').decos;
    const ids = new Set(decos.map((d) => d.id));
    for (const { lot } of street.quarter.lots) {
      assert.ok(ids.has(`apt_door_${lot}`) && ids.has(`apt_sale_${lot}`) && ids.has(`apt_digit_${lot}_3`), `${lot}`);
    }
    assert.equal(decos.filter((d) => d.sprite === 'lantern').length, 7);
    assert.equal(new Set(decos.map((d) => d.z)).size, decos.length, 'each has a place of its own in the drawing order');
  });

  it('the mud runs from end to end, so nobody falls through and any deck\'s edge leads back down', () => {
    for (let x = 1; x < W; x += 7) {
      let y = 0;
      for (let i = 0; i < 6 && y !== null; i++) {
        const next = land(x, y);
        if (next === null) break;
        y = next + 1;
      }
      assert.ok(y - 1 > H - 200, `x ${x}: the lowest floor is at ${y - 1}`);
    }
    for (const p of street.platforms) assert.deepEqual([p.pc_perm, p.item_perm], [-1, -1], `${p.id} can be jumped up through`);
    assert.equal(street.barriers, undefined);
  });

  it('a ladder goes from the mud (or the deck below) up to every deck, and its top steps onto it', () => {
    assert.equal(walls.length, street.ladders.length);
    for (const w of walls) {
      const foot = w.yBot;
      const start = land(w.x, foot - 40);
      assert.ok(start !== null && Math.abs(start - foot) <= 12, `${w.id}: its foot (${foot}) is on a floor (${start})`);
      const deck = ladderTopDeck(lines, w.x, w.yTop, foot);
      assert.ok(deck !== null && Math.abs(deck - w.yTop) <= 6, `${w.id}: its top (${w.yTop}) is at a deck (${deck})`);
    }
    for (const spot of street.quarter.lots) {
      const mine = street.ladders.filter((l) => l.id.startsWith(`ladder_${spot.lot}_`));
      const top = Math.min(...mine.map((l) => l.y - l.h));
      assert.ok(Math.abs(top - spot.ground) < 60, `${spot.lot}: a ladder ends on the door's deck`);
      // No ladder stands in the door: Up there would climb, not go in.
      for (const l of street.ladders) assert.ok(Math.abs(l.x - spot.x) > 100 || Math.abs(l.y - spot.ground) > 12 && l.y - l.h > spot.ground + 40, `${l.id} is clear of ${spot.lot}'s door`);
    }
  });

  it('you arrive at a door standing in front of it, and beside the signpost', () => {
    for (const { lot, ground } of street.quarter.lots) {
      const at = lotArrival(street, lot);
      assert.ok(Math.abs(land(at.spawnX, at.spawnY - 4) - (ground - street.bounds.t)) <= 3, `${lot}`);
      const gnome = doorGnomeSpot(street, lot, at.spawnX + 110);
      assert.ok(gnome && Math.abs(gnome.y - at.spawnY) < 40, `${lot}: room for a Garden Gnome by the door`);
    }
    const out = parent.signposts.find((s) => s.quarter).connects[0].arrive;
    assert.ok(Math.abs(land(out.x, out.y - 4) - out.y) <= 3 && signpostReachY(street, street.signposts[0], out.y));
    const back = street.signposts[0].connects[0];
    assert.equal(back.label, 'Mucid Memes');
    assert.ok(Math.abs(land(back.arrive.x, back.arrive.y - 4, platformsScreen(parent)) - back.arrive.y) <= 3);
  });
});

/** The local MariaDB, as tests/home-move.test.js finds it (GRODDLE_TEST_MYSQL="host user pass"). */
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const def = (k) => readFileSync(cfg, 'utf8').match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const noPhp = phpSkip('mysqli');
const phpArgs = noPhp || spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status === 0 ? [] : ['-d', 'extension=mysqli'];
const db = mysql();
const reachable = () => db && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site') || noPhp
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable() && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site itself, on a real database', { skip: skipDb }, () => {
  it('nothing on a site players use; bought, moved, keyed and sold on a development one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'groddle-bogq-'));
    try {
      mkdirSync(join(dir, 'assets/streets'), { recursive: true });
      writeFileSync(join(dir, 'assets/streets', `${BLOCK}.json`), JSON.stringify(street));
      writeFileSync(join(dir, 'assets/streets/GQFTEST00000001.json'), JSON.stringify({ quarter: { style: 'apartment', price: 1500, single: true, lots: [{ lot: 101, x: 101, y: 0, sprite: 'door' }] } }));
      const res = spawnSync(PHP, [...phpArgs, join(import.meta.dirname, 'fixtures/quarter/bog-quarter.php'), engineDir, SITE_DIR, dir, db.host, db.user, db.pass], { encoding: 'utf8' });
      assert.equal(res.status, 0, res.stderr || res.stdout);
      const out = JSON.parse(res.stdout);
      // The street's own file is there, and still: no buying, no moving in, no word of it, and nobody's currants touched.
      assert.deepEqual([out.live.buy.why, out.live.move.why, out.live.say], ['lot', 'lot', { http: 404, code: 'groddle_quarter_street' }]);
      assert.deepEqual(out.liveRows, [[], 'GQFTEST00000001', true]);
      // Bought once, asked twice.
      assert.deepEqual([out.buy.status, out.again.status, out.spent, out.row[0].lot, out.row[0].paid], ['settled', 'settled', 4000, 1121, 4000]);
      assert.deepEqual([out.taken.why, out.noDoor.why, out.poor.why], ['taken', 'lot', 'currants']);
      assert.deepEqual([out.say.lots.map((l) => l.lot), out.say.moves], [[1121], true]);
      // Along the street for the fee and the fifth a sale keeps; a Bog Apartment moves in and out; the key stays good.
      assert.deepEqual([out.along.spent, out.in.spent, out.out.spent, out.key], [1800, 3800, -700, true]);
      assert.deepEqual([out.sell.status, out.back, out.after], ['settled', 3200, []]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('a second street is only data', () => {
  it('one more block lays itself, with the way between the two on both signposts', () => {
    const plan = BOG_QUARTERS[0].blocks[0];
    const more = { ...plan, tsid: 'GQRMQ1200BLOCK1', y: 2, signX: 1360, homes: plan.homes.map((h, i) => ({ ...h, tree: plan.homes[6 - i].tree })) };
    const block = { ...MQ.blocks[0], tsid: more.tsid, y: 2, signX: more.signX, bog: more, nums: more.homes.map((h) => h.num) };
    const read = (f) => JSON.parse(readFileSync(join(pub, 'assets/streets', f), 'utf8'));
    const { rooms, parent: memes } = buildBogQuarter({ ...MQ, blocks: [MQ.blocks[0], block] }, { read });
    assert.equal(rooms[1].label, 'Mucid Memes Quarter, 1200 block');
    assert.equal(rooms[1].quarter.lots[0].lot, 1208);
    assert.deepEqual(rooms.map((r) => r.signposts[0].connects.map((c) => c.label)), [['1200 block', 'Mucid Memes'], ['1100 block', 'Mucid Memes']]);
    assert.equal(memes.signposts.at(-1).connects.length, 2);
  });
});

it('the words players read have no dashes', () => {
  assert.equal(DASH.test(street.label), false);
  assert.ok(blockOf(BLOCK));
});

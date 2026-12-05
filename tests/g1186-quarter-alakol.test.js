/**
 * G1186 / I208, a quarter in Alakol (Austin 2026-12-04: "Let's open up Alakol for a housing quarter."; seven
 * players asked, naming Alakol, where they once lived). Isalan Interval Quarter, 1100 block, off Isalan
 * Interval (hub 76). Why Isalan Interval: Alakol's three quarter templates (inc_data_pols_prod.js
 * quarter_templates alakol_01..03) are lost, but the Glitchen wiki keeps a picture of a whole Isalan
 * Interval Quarter block (research/community-2026-11-22/glitchen/images/Isalan_Interval_Quarter.jpg,
 * reference only): seven white Alakol houses in a row, a signpost between the third and the fourth. A
 * player's house 4422 Isalan Interval Quarter and a snap on Isalan Interval ("My old housing quarters")
 * name it too. The houses are Tiny Speck's own: pol_ext_alakol.swf door_asset_alakol_1..5 (CC0), the
 * Alakol POL types 41-45, each with its For Sale sign. Glitch's naming (groups/quarter.js generate_label,
 * generate_pol_label), its QUARTER signpost on the parent street (SignpostView.as), the block's signpost
 * back (locations/quarter.js get_exit_position), one lot per player across every quarter
 * (locations/inc_pols.js pols_canBuy has_other). The block street is composed from Isalan Interval's own
 * CC0 art (js/quarter.js composeBlockBase; inventions alakol-quarter-block).
 * Run: node --test tests/g1186-quarter-alakol.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import {
  ALAKOL_HOUSES,
  QUARTERS,
  QUARTER_BLOCKS,
  QUARTER_PARENT_SIGN_ID,
  QUARTER_TEXT,
  blockChoice,
  blockLabel,
  blockLots,
  claimLook,
  composeBlockBase,
  groundYAt,
  homeArm,
  judgeClaim,
  lotName,
  quarterInfo,
  quarterOfStreet,
  quarterSignpost,
  quarterStreet,
} from '../public/js/quarter.js?v=b1724c55';
import { HOUSE_FURNISHINGS } from '../public/js/old-house-storage.js?v=4de90fef';
import { HOUSE_STYLE_IDS, houseLot } from '../public/js/home-house.js?v=28ed812b';
import { doorSaleArt } from '../public/js/door-sign-art.js?v=deae4984';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=e9221d85';
import { closedForEveryone, freeWays, openWorld } from '../public/js/open-roads.js?v=ddf27898';
import { TELEPORTERS } from '../public/js/hidden-floors.js?v=f1f6c55a';
import { WINTRY_PORTAL_TELEPORTERS } from '../public/js/wintry-portal.js?v=1437deda';
import { drawnHouse, quarterFeature, _quarterState, _resetQuarter } from '../public/js/features/quarter-feature.js?v=b6a084d6';
import { quartersData } from '../tools/build-realtime-quarters.mjs';
import { GAME_DIR, HAS_SERVER, HAS_SITE, SITE_DIR, serverPath } from '../tools/repos.mjs';
import { Display, fakePixi } from './fake-scene.js';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));
const street = (tsid) => readJson(`public/assets/streets/${tsid}.json`);

const II = QUARTERS.find((q) => q.id === 'II');
const BLOCK = II?.blocks[0];
const ISALAN = 'GCR137T2HK123RR';
const parent = street(ISALAN);
const block = existsSync(join(root, 'public/assets/streets/GQRII1100BLOCK1.json')) ? street('GQRII1100BLOCK1') : null;
const sign = parent.signposts.find((p) => p.id === QUARTER_PARENT_SIGN_ID);

describe('Isalan Interval Quarter: an Alakol quarter in the quarters list', () => {
  it('its parent street, hub, block and seven lots, numbered by their place along the block', () => {
    assert.ok(II, 'QUARTERS has Isalan Interval Quarter');
    assert.deepEqual([II.name, II.parent, II.parentLabel, II.hubId, II.hubName], ['Isalan Interval Quarter', ISALAN, 'Isalan Interval', '76', 'Alakol']);
    assert.equal(parent.label, 'Isalan Interval');
    assert.equal(parent.hubId, '76');
    assert.deepEqual([BLOCK.tsid, BLOCK.x, BLOCK.y, BLOCK.quarter], ['GQRII1100BLOCK1', 1, 1, 'II']);
    assert.ok(QUARTER_BLOCKS.includes(BLOCK));
    assert.ok(block, 'node tools/build-rebuilt-rooms.mjs writes the block street');
    assert.equal(block.label, 'Isalan Interval Quarter, 1100 block');
    assert.equal(blockLabel(II.name, 1, 1), block.label);
    // The attested Alakol house numbers 4422, 4479, 5208, 5491 have ## 22, 79, 08, 91.
    assert.deepEqual(block.quarter.lots.map((l) => l.lot), [1108, 1122, 1134, 1151, 1164, 1179, 1191]);
    assert.deepEqual(block.quarter.lots.map((l) => l.lot), blockLots(BLOCK));
    for (const [i, l] of block.quarter.lots.entries()) {
      const along = Math.round(((l.x - block.bounds.l) / (block.bounds.r - block.bounds.l)) * 100);
      assert.ok(Math.abs(along - BLOCK.nums[i]) <= 2, `${l.lot} stands ${along} hundredths along`);
    }
    assert.deepEqual([block.hubId, block.hubName], ['76', 'Alakol']);
    assert.equal(quarterOfStreet('LQRII1100BLOCK1'), II);
    assert.equal(lotName(1122, BLOCK.tsid), '1122 Isalan Interval Quarter');
    const index = readJson('public/assets/streets/index.json').streets;
    assert.equal(index[BLOCK.tsid].label, block.label);
    assert.equal(index[BLOCK.tsid].hubId, '76');
    assert.deepEqual(quarterInfo(II), { style: 'normal', label: 'Isalan Interval Quarter', cols: 1, rows: 1 });
  });

  it('costs what the other quarters cost (one price per quarter, Austin 2026-11-30)', () => {
    assert.equal(block.quarter.price, QUARTERS.find((q) => q.id === 'ME').pol.price);
  });

  it('a first claim there comes with Alakol\'s own trophy case and cabinet', () => {
    assert.deepEqual(HOUSE_FURNISHINGS.II, ['bag_trophycase_alakol', 'bag_cabinet_alakol_4_4']);
  });
});

describe('the block street, composed from Isalan Interval on one flat floor (ours)', () => {
  const composed = composeBlockBase(parent, BLOCK);
  it('is what the builder writes from Isalan Interval', () => {
    assert.deepEqual(quarterStreet(composed, { parentArrive: block.signposts[0].connects[0].arrive, block: BLOCK }), block);
    assert.match(block.source, /composed from Isalan Interval's sky, layers, filters and decos \(GCR137T2HK123RR/);
    assert.match(block.source, /Alakol house decos \(pol_ext_alakol, CC0\)/);
    assert.match(block.why.geometry, /\(ours\)/);
  });

  it('keeps Isalan Interval\'s sky and layers, 6000 px, without its end cave and rock', () => {
    assert.deepEqual(block.gradient, parent.gradient);
    assert.deepEqual(block.layers.map((l) => [l.name, l.z, l.filters]), parent.layers.map((l) => [l.name, l.z, l.filters]));
    assert.deepEqual(block.bounds, parent.bounds);
    const sprites = (s, name) => new Set((s.layers.find((l) => l.name === name)?.decos || []).map((d) => d.sprite));
    for (const gone of ['penaltybox_cell_background', 'heights_face_rock_2', 'tree_dead_1']) {
      assert.ok(sprites(parent, 'middleground').has(gone), `Isalan Interval has ${gone}`);
      assert.ok(!sprites(block, 'middleground').has(gone), `no ${gone} on the block`);
    }
    assert.ok(!sprites(block, 'middleplus').has('heights_mound_3'), 'the cave\'s front pieces are gone too');
    assert.ok(sprites(block, 'middleplus').has('flower_bush_7'), 'the flower bushes in front stay (the picture\'s row of white flowers)');
    assert.deepEqual(block.platforms, [{ id: 'plat_quarter_floor', x1: -3000, y1: -100, x2: 3000, y2: -100, pc_perm: -1, item_perm: -1 }]);
  });

  it('seven lots, each one of Tiny Speck\'s Alakol houses with its For Sale sign, in the picture\'s order', () => {
    const lots = block.quarter.lots;
    assert.deepEqual(lots.map((l) => l.sprite), ['door_asset_alakol_1', 'door_asset_alakol_4', 'door_asset_alakol_3', 'door_asset_alakol_2', 'door_asset_alakol_5', 'door_asset_alakol_1', 'door_asset_alakol_5']);
    // inc_data_pols_prod.js pol_types: each Alakol house's asset size (asset_w x asset_h) is the deco's.
    const pols = read('../glitch-GameServerJS/inc_data_pols_prod.js');
    for (const [sprite, [w, h]] of Object.entries(ALAKOL_HOUSES)) {
      const m = [...pols.matchAll(new RegExp(`"asset_name"\\s*:\\s*"${sprite}",\\s*"asset_w"\\s*:\\s*(\\d+),\\s*"asset_h"\\s*:\\s*(\\d+)`, 'g'))];
      assert.ok(m.some((x) => Math.abs(Number(x[1]) - w) <= 1 && Math.abs(Number(x[2]) - h) <= 1), `${sprite} ${w} x ${h} is a pol type's size`);
    }
    const manifest = readJson('public/assets/decos/manifest.json');
    let maxL = 0;
    let maxR = 0;
    for (const id of HOUSE_STYLE_IDS) for (const facing of [false, true]) {
      const { bounds } = houseLot(id, null, facing);
      maxL = Math.max(maxL, -bounds.l);
      maxR = Math.max(maxR, bounds.r);
    }
    lots.forEach((lot, i) => {
      assert.equal(lot.y, -100);
      assert.deepEqual([lot.w, lot.h], ALAKOL_HOUSES[lot.sprite]);
      assert.ok(manifest.includes(lot.sprite), `${lot.sprite} is a shipped deco`);
      assert.ok(existsSync(join(root, 'public/assets/decos/groddle', `${lot.sprite}.webp`)), `${lot.sprite}.webp`);
      const art = doorSaleArt(lot.sprite);
      assert.ok(art && existsSync(join(root, 'public', art)), `${lot.sprite} has its For Sale sign (tools/deco-pipeline/door-signs.py)`);
      assert.ok(arrivalInTarget(block, lot.x, lot.y - 4)?.snapped, `${lot.lot} stands on the floor`);
      assert.ok(lot.x - lot.w / 2 > block.bounds.l && lot.x + lot.w / 2 < block.bounds.r, `${lot.lot} inside the street`);
      if (i) {
        const prev = lots[i - 1];
        assert.ok(prev.x + prev.w / 2 <= lot.x - lot.w / 2, `${prev.lot} and ${lot.lot} do not overlap`);
        assert.ok(lot.x - prev.x >= maxL + maxR, `an owner's house fits between ${prev.lot} and ${lot.lot}`);
      }
    });
    // The block's signpost stands between the third house and the fourth, where the picture has it.
    const exit = block.signposts[0];
    assert.ok(lots[2].x + lots[2].w / 2 < exit.x - exit.w / 2 && exit.x + exit.w / 2 < lots[3].x - lots[3].w / 2);
  });
});

describe('the QUARTER signpost on Isalan Interval', () => {
  it('stands on Isalan Interval\'s floor and leads to the block; the block\'s signpost leads back beside it', () => {
    assert.ok(sign, 'Isalan Interval has a QUARTER signpost');
    assert.equal(sign.x, II.parentSignX);
    assert.deepEqual(sign.quarter, quarterInfo(II));
    assert.ok(Math.abs(sign.y - groundYAt(parent.platforms, sign.x)) <= 2, 'on the floor');
    for (const other of parent.signposts.filter((p) => p !== sign)) assert.ok(Math.abs(other.x - sign.x) > 600, `clear of ${other.id}`);
    assert.deepEqual(sign.connects.map((c) => [c.label, c.hub_id]), [['Isalan Interval Quarter, 1100 block', '76']]);
    assert.deepEqual(sign, quarterSignpost({ y: sign.y, arrives: [sign.connects[0].arrive], quarter: II }));
    const c = sign.connects[0];
    assert.equal(c.tsid.slice(1), BLOCK.tsid.slice(1));
    assert.ok(arrivalInTarget(block, c.arrive.x + block.bounds.l, c.arrive.y + block.bounds.t - 4)?.snapped, 'arrives on the block\'s floor');
    assert.ok(Math.abs(c.arrive.x + block.bounds.l - block.signposts[0].x) < 120, 'beside the block\'s own signpost');
    const back = block.signposts[0].connects;
    assert.deepEqual(back.map((b) => [b.label, b.hub_id]), [['Isalan Interval', '76']]);
    assert.ok(Math.abs(back[0].arrive.x + parent.bounds.l - II.parentSignX) < 120, 'lands beside the QUARTER signpost');
    assert.deepEqual(blockChoice(c), { tsid: BLOCK.tsid, label: '1100 block', col: 1, row: 1 });
  });

  it('the road graph joins Isalan Interval and the block both ways', () => {
    const g = readJson('public/assets/content/signpost-graph.json').streets;
    assert.ok(g[ISALAN].includes(BLOCK.tsid));
    assert.deepEqual(g[BLOCK.tsid], [ISALAN]);
  });
});

describe('reachable on the live world on day one, by road', () => {
  const catalog = readJson('public/assets/content/street-jobs.json');
  const index = readJson('public/assets/streets/index.json');
  const graph = readJson('public/assets/content/signpost-graph.json');
  const ways = freeWays([...TELEPORTERS, ...WINTRY_PORTAL_TELEPORTERS]);
  const world = (built) => {
    const rows = Object.fromEntries(built.map((id) => [id, { doneAt: 1 }]));
    for (const [id, j] of Object.entries(catalog.jobs)) if (j.builtFromStart) rows[id] = { doneAt: 1 };
    const closed = closedForEveryone(catalog, rows, { starters: [index.default] });
    return { closed, reach: openWorld(graph, { closed, starter: index.default, free: ways }) };
  };

  it('no street project builds the block: it opens with Isalan Interval', () => {
    assert.ok(!Object.values(catalog.jobs).some((j) => String(j.street).slice(1) === BLOCK.tsid.slice(1)));
    const fresh = world([]);
    assert.ok(fresh.closed.includes(ISALAN), 'a new world has Isalan Interval to build (job 284)');
    assert.ok(!fresh.reach.has(BLOCK.tsid), 'so a new world reaches the block only once it is built');
  });

  it('the live world of 2026-12-04 (Isalan Interval built, job 284) reaches the block on foot from the start', () => {
    const live = readJson('tests/fixtures/quarter/live-built-2026-12-04.json').jobs;
    assert.ok(live.includes('284'), 'Build Isalan Interval In Alakol is done on live');
    const { closed, reach } = world(live);
    assert.ok(!closed.includes(ISALAN));
    assert.ok(reach.has(ISALAN), 'Isalan Interval is in the open world');
    assert.ok(reach.has(BLOCK.tsid), 'and so is its quarter block');
  });
});

/* ------------------------------------------------------------------ */
/* Claims: the game, and the server's data                             */
/* ------------------------------------------------------------------ */

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

function fakeEngine(where) {
  const targets = new Set();
  const log = { toasts: [] };
  return {
    log,
    targets,
    mode: 'solo',
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    streetTsid: where.tsid,
    street: where,
    pc: { name: 'Ur', currants: 100000 },
    setData() {},
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    homeContext: () => ({ owned: true, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false } }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
}
const lotTarget = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);

describe('lots are claimable, one lot per player across every quarter', () => {
  let savedPixi;
  before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
  after(() => { globalThis.PIXI = savedPixi; });
  beforeEach(() => _resetQuarter());

  it('solo: claim 1151 and give it up, the lot saved with its street; the home arm names it', () => {
    const engine = fakeEngine(block);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block, engine);
    assert.equal(engine.targets.size, 7);
    const t = lotTarget(engine, 1151);
    assert.equal(t.label, '1151 Isalan Interval Quarter');
    assert.equal(t.subtitle, QUARTER_TEXT.forSale);
    quarterFeature.runVerb(t, 'quarter_claim', engine);
    assert.equal(engine.log.toasts.at(-1), QUARTER_TEXT.claimed('1151 Isalan Interval Quarter', 4000));
    assert.deepEqual(quarterFeature.save(), { street: BLOCK.tsid, lot: 1151, paid: 4000, look: 'plain' }, 'the block\'s own look, saved');
    assert.deepEqual(homeArm({ street: BLOCK.tsid, lot: 1151 }), { label: '1151 Isalan Interval Quarter', tsid: BLOCK.tsid, lot: 1151 });
    quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_release', engine);
    assert.equal(engine.log.toasts.at(-1), QUARTER_TEXT.released('1151 Isalan Interval Quarter', 3200));
    assert.equal(quarterFeature.save(), undefined);
  });

  it('a lot held on Marylpole Mount or Mien Evoke refuses one here', () => {
    const none = new Map();
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1108, mine: { street: 'GQRME1100BLOCK1', lot: 1105 }, street: BLOCK.tsid }), 'have');
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1108, mine: null, street: BLOCK.tsid }), null);
  });

  it('the realtime server knows the block and its seven lots (data/quarters.json)', () => {
    const data = quartersData();
    assert.deepEqual(data.streets[BLOCK.tsid], { label: 'Isalan Interval Quarter, 1100 block', kind: 'lot', lots: [1108, 1122, 1134, 1151, 1164, 1179, 1191] });
    if (HAS_SERVER) assert.equal(readFileSync(serverPath('data', 'quarters.json'), 'utf8'), `${JSON.stringify(data)}\n`, 'run node tools/build-realtime-quarters.mjs');
  });

  it('the composition is registered as ours', () => {
    const reg = readJson('tools/inventions/inventions.json').entries.find((e) => e.id === 'alakol-quarter-block');
    assert.ok(reg, 'inventions alakol-quarter-block');
    assert.ok(reg.where.some((w) => w.file === 'public/assets/streets/GQRII1100BLOCK1.json'));
  });
});

describe('Austin 2026-12-04: a lot claimed on Isalan Interval Quarter shows the block\'s own Alakol house', () => {
  let savedPixi;
  before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
  after(() => { globalThis.PIXI = savedPixi; });
  beforeEach(() => _resetQuarter());
  const spotOf = (s, lot) => s.quarter.lots.find((l) => l.lot === lot);

  it('the block street names its claim look; the other quarters\' blocks name none (own, as before)', () => {
    assert.equal(block.quarter.look, 'plain');
    assert.equal(claimLook(block), 'plain');
    for (const b of QUARTER_BLOCKS.filter((x) => x.quarter === 'MM' || x.quarter === 'ME')) {
      const s = street(b.tsid);
      assert.equal(s.quarter.look, undefined, b.tsid);
      assert.equal(claimLook(s), 'own', b.tsid);
    }
  });

  it('a fresh claim shows the Alakol house; switching to own shows the owner\'s house, and back', () => {
    const engine = fakeEngine(block);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block, engine);
    quarterFeature.runVerb(lotTarget(engine, 1122), 'quarter_claim', engine);
    const row = () => _quarterState().lots.get(1122);
    assert.equal(row().look, 'plain');
    assert.deepEqual(drawnHouse(spotOf(block, 1122), row()), { sprite: 'door_asset_alakol_4', house: null }, 'the lot\'s own Alakol house');
    quarterFeature.runVerb(lotTarget(engine, 1122), 'quarter_look', engine);
    assert.equal(row().look, 'own');
    const own = drawnHouse(spotOf(block, 1122), row());
    assert.equal(own.owners, true, 'the owner\'s home house');
    assert.equal(own.house.chassis, 'frog');
    assert.equal(quarterFeature.save().look, undefined, 'own is saved as no look');
    quarterFeature.runVerb(lotTarget(engine, 1122), 'quarter_look', engine);
    assert.equal(row().look, 'plain');
    // A save with no look reads as own (the owner's choice kept), on this block too.
    _resetQuarter();
    quarterFeature.restore({ street: BLOCK.tsid, lot: 1122, paid: 4000 }, engine);
    quarterFeature.onStreetEnter(block, engine);
    assert.equal(row().look, 'own');
  });

  it('a Marylpole Mount claim still starts with the owner\'s own house', () => {
    const mm = street('GQRMM1100BLOCK1');
    const engine = fakeEngine(mm);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(mm, engine);
    quarterFeature.runVerb(lotTarget(engine, 1125), 'quarter_claim', engine);
    const row = _quarterState().lots.get(1125);
    assert.equal(row.look, 'own');
    assert.equal(drawnHouse(spotOf(mm, 1125), row).owners, true);
    assert.equal(quarterFeature.save().look, undefined);
  });
});

// —— The site (src/Quarter.php) on a throwaway database: what a claim stores, as the game reads it ——
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('online: the site stores a new Isalan Interval Quarter claim with its plain look (Quarter.php)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/quarter/quarter-claim-look.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('reads the claim look from the street JSON: plain on Isalan Interval Quarter, none on Marylpole Mount Quarter', () => {
    assert.deepEqual(r.lookOf, { alakol: 'plain', marylpole: '' });
  });

  it('a fresh Isalan Interval Quarter claim is stored plain and drawn as the Alakol house; own and back again', () => {
    assert.deepEqual(r.adaClaim, { status: 'settled', lot: 1151 });
    assert.equal(r.adaStored, 'plain');
    assert.equal(r.adaFront, 'plain');
    assert.deepEqual(r.adaToOwn, { status: 'saved', look: 'own' });
    assert.equal(r.adaStoredOwn, '', 'own is kept as no look');
    assert.equal(r.adaFrontOwn, 'own');
    assert.deepEqual(r.adaToPlain, { status: 'saved', look: 'plain' });
    assert.equal(r.adaFrontPlain, 'plain');
  });

  it('Austin 2026-12-04: the lot\'s house for the owner\'s home street, from the claims (Quarter::lotHouse, block `mine`)', () => {
    assert.equal(r.adaLotHouseOwn, null, 'own look: their home house');
    assert.equal(r.adaMineOwn.look, 'own');
    assert.equal(r.adaMineOwn.homeHouse, false);
    assert.equal(r.adaLotHousePlain, null, '#1004: a plain lot alone leaves the home street\'s own house');
    assert.equal(r.adaMinePlain.look, 'plain');
    assert.equal(r.adaMinePlain.homeHouse, false);
    assert.deepEqual(r.adaPick, { status: 'saved', look: 'plain', homeHouse: true });
    assert.equal(r.adaFrontPicked, 'plain', 'the pick leaves the lot\'s look as it was');
    assert.deepEqual(r.adaLotHouse, { street: 'GQRII1100BLOCK1', lot: 1151, sprite: 'door_asset_alakol_2' });
    assert.equal(r.adaMine.look, 'plain');
    assert.equal(r.adaMine.homeHouse, true);
    assert.equal(r.cyLotHouse, null, 'a row with no look: none');
  });

  it('#1004: the lot\'s look and the home street\'s pick are set apart', () => {
    assert.deepEqual(r.adaToOwnPicked, { status: 'saved', look: 'own' });
    assert.deepEqual(r.adaLotHouseOwnPicked, { street: 'GQRII1100BLOCK1', lot: 1151, sprite: 'door_asset_alakol_2' }, 'the lot going own keeps the pick');
    assert.deepEqual(r.adaToPlainPicked, { status: 'saved', look: 'plain' });
    assert.equal(r.badPick, null, 'homeHouse is a boolean');
    assert.equal(r.aptPick, null, 'an apartment is a door: no house to pick');
  });

  it('#1004: a row from before the pick (a plain lot) shows its owner\'s own house, to them and to visitors', () => {
    assert.equal(r.deeLotHouse, null);
    assert.equal(r.deeHeld.look, 'plain');
    assert.equal(r.deeHeld.homeHouse, false);
    assert.equal(r.boVisitsDee.lotHouse, null);
  });

  it('#1004: the pick goes with the lot: sold and claimed again, the home street shows its own house', () => {
    assert.deepEqual(r.adaRelease, { status: 'settled', lot: 1151 });
    assert.equal(r.adaLotHouseSold, null);
    assert.deepEqual(r.adaReclaim, { status: 'settled', lot: 1151 });
    assert.equal(r.adaLotHouseReclaim, null, 'claimed plain on Isalan Interval Quarter, yet not on the home street');
    assert.equal(r.adaMineReclaim.look, 'plain');
    assert.equal(r.adaMineReclaim.homeHouse, false);
  });

  it('two players: a visitor sees the owner\'s lot house on their home street only once the owner picked it', () => {
    assert.deepEqual(r.boVisitsAda.lotHouse, { street: 'GQRII1100BLOCK1', lot: 1151, sprite: 'door_asset_alakol_2' });
    assert.equal(r.adaVisitsBo.lotHouse, null, 'Bo\'s Marylpole Mount lot starts with his own house');
    assert.deepEqual(r.boToPlain, { status: 'saved', look: 'plain' });
    assert.equal(r.adaVisitsBoPlain.lotHouse, null, '#1004: his lot plain, his home street still his own house');
    assert.deepEqual(r.boPick, { status: 'saved', look: 'plain', homeHouse: true });
    assert.deepEqual(r.adaVisitsBoPicked.lotHouse, { street: 'GQRMM1100BLOCK1', lot: 1105, sprite: 'door_asset_house_medium_03' }, 'picked: his Meadow House');
    assert.deepEqual(r.boUnpick, { status: 'saved', look: 'plain', homeHouse: false });
    assert.equal(r.adaVisitsBoUnpicked.lotHouse, null);
    assert.equal(r.boFrontUnpicked, 'plain', 'unpicking leaves his lot plain');
  });

  it('a Marylpole Mount claim still starts with the owner\'s house, and a row with no look reads own on every block', () => {
    assert.deepEqual(r.boClaim, { status: 'settled', lot: 1105 });
    assert.equal(r.boStored, '');
    assert.equal(r.boFront, 'own');
    assert.equal(r.cyFront, 'own');
  });
});

/**
 * I1277 (Austin 2026-12-30): machines also stand in the owner's treehouse, tower apartment and extra Quarter houses.
 * Not on a roof, not in an Alakol estate, and not in a Bottletree apartment (its rooms are on several levels and a
 * machine remembers only its x). Glitch let a Machine Stand down in any location of one's own but an instance
 * (items/machine_stand.js canDrop 770-794). Giving the home up sends its machines back, once.
 *
 * Run: GRODDLE_SITE_DIR=<site> GRODDLE_SERVER_DIR=<server> node --test tests/home-machines-homes-i1277.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import * as HM from '../public/js/home-machines.js?v=51d2de2e';
import { APARTMENT, apartmentWalls } from '../public/js/apartment.js?v=fc07f816';
import { TREEHOUSE, treehouseFloorLines } from '../public/js/treehouse.js?v=8ade2f1d';
import { TREEHOUSE_STORE } from '../public/js/treehouse-store.js?v=f6203f08';
import { createBackYardState } from '../public/js/home-cultivation.js?v=3d46dfbf';
import { homeSaleLines } from '../public/js/home-sale.js?v=6590b348';
import { homeMachinesFeature } from '../public/js/features/home-machines-feature.js?v=e379c477';
import { homesFeature } from '../public/js/features/homes-feature.js?v=dd398c33';
import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
const T = HM.HOME_MACHINE_TEXT;
const base = homesFeature._state;

describe('I1277: which homes, and where in them', () => {
  it('an apartment, a treehouse and an extra Quarter house are places; an estate and a misspelt one are not', () => {
    for (const p of ['apartment', 'apartment:1', 'treehouse', 'treehouse:99', 'lot:1']) assert.equal(HM.isPlace(p), true, p);
    for (const p of ['model:1', 'model', 'lot', 'lot:0', 'apartment:01', 'apartment:100', 'cabin']) assert.equal(HM.isPlace(p), false, p);
    for (const p of ['apartment', 'treehouse:1', 'lot:2']) assert.deepEqual([HM.slidePlace(p), HM.placePays(p), HM.placeIsAltar(p)], [true, false, false], p);
  });
  it('the apartment\'s floor is its art\'s, between its walls', () => {
    const { x0, groundY, span } = HM.MACHINE_HOMES.apartment;
    assert.deepEqual([x0, groundY], [APARTMENT.x0, APARTMENT.floorY]);
    assert.ok(span.lo + x0 >= APARTMENT.balcony.stepTo, 'past the step up from the balcony');
    const right = Math.max(...apartmentWalls().map((w) => w.x).filter(Number.isFinite));
    assert.ok(!Number.isFinite(right) || span.hi + x0 <= right, 'inside the wall by the hall door');
    assert.equal(HM.machineGroundY('apartment', 400), APARTMENT.floorY);
  });
  it('the treehouse\'s floor is level all along its span, clear of the hatch', () => {
    const { x0, groundY, span, hatch } = HM.MACHINE_HOMES.treehouse;
    assert.deepEqual([x0, groundY, span.lo + x0], [TREEHOUSE.x0, 620, TREEHOUSE.back.rampEnd]);
    assert.equal(hatch + x0, TREEHOUSE_STORE.hatchX);
    const at = (x) => treehouseFloorLines().filter((l) => l.x1 <= x && l.x2 >= x).map((l) => Math.round(l.y1 + ((l.y2 - l.y1) * (x - l.x1)) / ((l.x2 - l.x1) || 1)));
    for (let x = span.lo + 70; x <= span.hi - 70; x += 40) assert.ok(at(x + x0).includes(groundY), `the deck at room x ${x}: ${at(x + x0)}`);
  });
  it('an extra Quarter house is the house over again, its own yard with it', () => {
    assert.deepEqual(HM.roomSpan('lot:1', { wallSegments: 9 }, { yardLeft: 6 }), HM.roomSpan('house', { wallSegments: 9 }, { yardLeft: 6 }));
    assert.equal(HM.machineGroundY('lot:1', -200), HM.YARD_GROUND_Y);
    assert.equal(HM.machineGroundY('lot:1', 200), HM.ROOM_GROUND_Y);
  });
  it('off that floor it says where to stand', () => {
    const check = (place, rx, from) => HM.placeCheck({ machines: [], rx, span: HM.roomSpan(place), classTsid: 'fuelmaker', from, place });
    assert.equal(check('apartment', 400, { rx: 400, dy: 0 }).ok, true);
    assert.equal(check('apartment', -200, { rx: -200, dy: 8 }).msg, T.placeInside('Fuelmaker'));
    assert.equal(check('treehouse', 600, { rx: 600, dy: 160 }).msg, T.placeUp('Fuelmaker'), 'down in the store');
    assert.equal(check('apartment', 400, { rx: 400, dy: -600 }).why, 'roof');
  });
  it('the site\'s table is the game\'s', { skip: skipWithoutSite }, () => {
    const rooms = JSON.parse(readFileSync(join(SITE_DIR, 'data/home-machines.json'), 'utf8')).rooms;
    for (const kind of ['apartment', 'treehouse']) assert.deepEqual(rooms[kind], [HM.MACHINE_HOMES[kind].span.lo, HM.MACHINE_HOMES[kind].span.hi], kind);
  });
  it('the words name the places, with no dash and no "Glitch"', () => {
    for (const w of [T.placeHome, T.standHome, T.placeEstate, T.placeBog, T.cameBack, T.placeInside('X'), T.placeUp('X')]) assert.doesNotMatch(w, /[\u2013\u2014]|glitch/i, w);
    for (const w of [/home street/, /back yard/, /Tower/, /treehouse/, /tower apartment/, /extra Quarter house/]) {
      assert.match(T.placeHome, w);
      assert.match(T.standHome, w);
    }
  });
  it('selling one says its machines come back', () => {
    for (const [kind, opts] of [['apartment'], ['treehouse'], ['lot', { room: 1 }]]) assert.ok(homeSaleLines(kind, opts).some((l) => /^Machines you set down there come back/.test(l)), kind);
    for (const [kind, opts] of [['model'], ['lot', { room: 0 }]]) assert.ok(!homeSaleLines(kind, opts).some((l) => /Machines/.test(l)), kind);
  });
});

describe('I1277 solo: set down, used, and back when the home is given up', () => {
  const saved = {};
  const toasts = [];
  let engine;
  let s;
  let scene;
  const lotYard = createBackYardState({ yardLeft: 1 }, { room: 1 });
  const go = (tsid, next, y) => {
    scene = next;
    engine.streetTsid = tsid;
    engine.player.y = y;
    homeMachinesFeature.onTick(16, Date.now() + 1000, engine);
  };

  before(() => {
    for (const k of ['document', 'groddleHomeMachines', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
    globalThis.PIXI = fakePixi;
    homesFeature._state = () => ({ scene, decor: { wallSegments: 7 }, cult: null, backCult: createBackYardState({}), roomParts: (kind) => (kind === 'lot' ? { cult: lotYard } : null) });
    engine = {
      mode: 'solo', started: true, PIXI: { Sprite: Display, Graphics: Display }, entityLayer: new Display(), streetTsid: '', platforms: [],
      inv: { woodworker: 2, fuelmaker: 2, machine_stand: 1 }, learnedSkills: ['engineering_1'], player: { x: 0, y: 0 }, query: () => null, param: () => null, transientInstance: () => false,
      homeContext: () => ({ inHome: true, owned: true }), setData() {}, toast: (t) => toasts.push(t), save() {}, refreshPack() {}, pushActivity() {}, register: (t) => t, unregister() {},
    };
    homeMachinesFeature._reset();
    scene = null;
    homeMachinesFeature.onTick(16, Date.now(), engine);
    s = globalThis.groddleHomeMachines;
  });
  after(() => {
    homesFeature._state = base;
    homeMachinesFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('in the apartment, drawn on its floor; not out on the balcony', () => {
    go('RH_HOME_APT', { room: 'interior', apartment: true, background: { houseX: 600 } }, 642);
    assert.equal(s.state().where?.place, 'apartment');
    assert.equal(homeMachinesFeature.packVerbs('fuelmaker', engine)[0].enabled, true);
    s.placeAt('fuelmaker', -200);
    assert.equal(toasts.at(-1), T.placeInside('Fuelmaker'));
    assert.equal(s.placeAt('fuelmaker', 300), true, toasts.at(-1));
    const m = s.state().machines[0];
    assert.deepEqual([m.place, s.drawnX(m.id), s.drawnY(m.id)], ['apartment', 900, 642]);
    assert.equal(s.placeAt('machine_stand', 700), true, toasts.at(-1));
  });
  it('in the treehouse, clear of its hatch', () => {
    go('RH_HOME_TREE', { room: 'interior', treehouse: true, background: { houseX: 100 } }, 620);
    assert.equal(s.state().machines.length, 0, 'the apartment\'s stay in the apartment');
    s.placeAt('woodworker', 926);
    assert.equal(toasts.at(-1), 'Keep it clear of your hatch.');
    assert.equal(s.placeAt('woodworker', 500), true, toasts.at(-1));
    assert.equal(s.drawnX(s.state().machines[0].id), 600);
  });
  it('in an extra Quarter house and its own yard, which a cultivation there keeps clear of', () => {
    go('RH_HOME_LOT', { room: 'interior', place: 'lot', lot: true, lotRoom: 1, background: { houseX: 900 } }, HM.YARD_GROUND_Y);
    assert.equal(s.placeAt('fuelmaker', -400), true, toasts.at(-1));
    assert.equal(s.drawnY(s.state().machines[0].id), HM.YARD_GROUND_Y);
    assert.deepEqual(homeMachinesFeature.homeYardMachines(engine, 'lot:1').map((m) => m.rx), [-400]);
    assert.deepEqual(homeMachinesFeature.homeYardMachines(engine), [], 'the house\'s own yard has none');
  });
  it('refused with the reason in an estate and a Bottletree apartment', () => {
    go('RH_HOME_MODEL', { room: 'interior', model: true, modelRoom: 1, background: { houseX: 0 } }, 620);
    assert.deepEqual([homeMachinesFeature.packVerbs('woodworker', engine)[0].enabled, homeMachinesFeature.packVerbs('woodworker', engine)[0].reason], [false, T.placeEstate]);
    go('RH_HOME_APT', { room: 'interior', apartment: true, background: { houseX: 600, bogApartment: true } }, 642);
    assert.equal(homeMachinesFeature.packVerbs('woodworker', engine)[0].reason, T.placeBog);
    s.placeFromPack('woodworker');
    assert.equal(toasts.at(-1), T.placeBog);
    assert.equal(engine.inv.woodworker, 1);
  });
  it('kept by the save, and the save never drops one whose place it does not know', () => {
    const kept = JSON.parse(JSON.stringify(homeMachinesFeature.save()));
    assert.deepEqual(kept.machines.map((m) => m.place).sort(), ['apartment', 'apartment', 'lot:1', 'treehouse']);
    assert.equal(HM.normalizeSlice(kept).machines.length, 4);
    assert.equal(HM.normalizeSlice({ machines: [{ ...kept.machines[0], place: 'castle' }] }).machines[0].place, 'street');
  });
  it('given up: back once, with what was being made, a part built one as its parts; the others stay', () => {
    const row = s.slice.machines.find((m) => m.place === 'apartment' && m.classTsid === 'fuelmaker');
    row.job = { user: 'you', key: 'fuel_cell', recipeId: '192', name: 'Fuel Cell', qty: 1, held: {}, need: 1, startedAt: Date.now(), readyAt: Date.now() + 60000 };
    const half = HM.soloRow({ ...row, id: 'hm-00000000000000ab', job: null, step: 3, loose: false });
    s.slice.machines.push(half);
    const inv = { ...engine.inv };
    assert.equal(homeMachinesFeature.homeMachinesGiveBack('apartment', engine), 3);
    const got = Object.fromEntries(Object.entries(engine.inv).map(([k, n]) => [k, n - (inv[k] || 0)]).filter(([, n]) => n));
    const outputs = got.fuel_cell;
    delete got.fuel_cell;
    assert.ok(outputs === undefined || outputs >= 1);
    assert.deepEqual(got, { fuelmaker: 1, machine_stand: 2, fuelmaker_case: 1, fuelmaker_core: 1 });
    assert.equal(toasts.at(-1), T.cameBack);
    assert.equal(homeMachinesFeature.homeMachinesGiveBack('apartment', engine), 0, 'asked again, nothing');
    assert.deepEqual(s.slice.machines.map((m) => m.place).sort(), ['lot:1', 'treehouse']);
    assert.equal(homeMachinesFeature.homeMachinesGiveBack('house', engine), 0, 'the house is never given up this way');
  });
  it('every give-up asks for them: apartment, treehouse and lot', () => {
    const src = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
    for (const kind of ['apartment', 'treehouse', 'lot']) assert.match(src, new RegExp(`homeMachinesGiveBack', placeName\\('${kind}', `), kind);
  });
});

/** The database to make the throwaway one on: GRODDLE_TEST_MYSQL, else the local groddle.localhost's wp-config. */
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
const minn = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(minn, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('I1277 online: the site decides (HomeMachines, Quarter::release)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/home-machines/rooms-i1277.php'), minn, SITE_DIR, db.host, db.user, db.pass, join(root, 'public')], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });
  it('sets one down in each, and keeps the place in ten letters', () => {
    assert.deepEqual([r.apt, r.tree, r.lot, r.lotYard].map((a) => [a.status, a.machine?.place]), [['settled', 'apartment'], ['settled', 'treehouse'], ['settled', 'lot:1'], ['settled', 'lot:1']]);
    assert.deepEqual(r.kept, ['apt', 'lot:1', 'lot:1', 'tree']);
  });
  it('refuses past the floor, in a home not held, a Bottletree apartment, an estate, and by anybody else', () => {
    assert.deepEqual(r.refused, {
      aptBalcony: 'edge', aptHall: 'edge', aptNear: 'near', treePorch: 'edge', treePast: 'edge', lotDoor: 'door', lotSmall: 'edge',
      notHeld: 'gone', bog: 'levels', estate: 'groddle_machine_invalid', lotZero: 'groddle_machine_invalid', spelling: 'groddle_machine_invalid', visitor: 'own',
    });
    assert.equal(r.bogText, T.placeBog);
  });
  it('used by a visitor there, never from another home; picked up only with that home\'s own key', () => {
    assert.deepEqual([r.slide.machine.rx, r.use.status, r.elsewhere], [300, 'settled', 'gone']);
    assert.deepEqual([r.houseKeyTake, r.aptKeyOther, r.aptKeyApart], ['denied', 'denied', 'settled']);
  });
  it('lists them only to a game that asks, for the homes that player may enter', () => {
    assert.deepEqual(r.seen.old, { places: [], room: null });
    assert.deepEqual([...r.seen.owner.places].sort(), ['apartment', 'apartment', 'lot:1', 'lot:1', 'treehouse']);
    assert.deepEqual(r.seen.owner.room, { place: 'lot:1', mayTake: true, backYard: { yardLeft: 6 }, segments: 9 });
    assert.deepEqual([r.seen.holder.places, r.seen.holder.room.mayTake], [['apartment', 'apartment'], true]);
    assert.deepEqual(r.seen.houseKey, { places: [], room: null });
  });
  it('given up: the machine waits for its owner once, the stand and the visitor\'s Board are in their ledgers once', () => {
    assert.equal(r.release.status, 'settled');
    assert.equal(r.releaseAgain.status, 'settled');
    assert.equal(r.after[7].machine_stand, 1);
    assert.deepEqual([r.after[9].board, r.after[9].plank], [1, r.before[9].plank]);
    assert.deepEqual([r.rowApt.status, r.rowApt.fuel, r.rowStand], ['taken', 49, null]);
    assert.deepEqual(r.mineAfter.taken.map((t) => [t.class, t.fuel, t.id]), [['woodworker', 49, r.apt.id]]);
    assert.deepEqual(r.mineAfter.credits.map((c) => c.got.items), [[{ c: 'machine_stand', n: 1 }]]);
    assert.deepEqual(r.visitorAfter.credits.map((c) => c.got.items), [[{ c: 'board', n: 1 }]]);
    assert.equal(r.rowTree.status, 'placed', 'her other homes keep theirs');
  });
  it('afterwards nothing is done there, and a home bought with the same number starts bare', () => {
    assert.deepEqual([r.afterUse, r.afterPlace, r.takeOld], ['gone', 'gone', 'gone']);
    assert.ok(!r.rebought.includes('apartment'));
    assert.deepEqual([r.releaseLot, r.lotRows, r.otherLot], ['settled', ['taken', 'taken'], 'settled']);
  });
});

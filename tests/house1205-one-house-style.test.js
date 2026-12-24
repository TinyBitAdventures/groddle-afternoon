/**
 * Lane house1205 (Austin 2026-12-05): "The housing customize style is too complex. It shouldn't be possible
 * to display one thing for the quarter but another on your street. Let's remove the ability to present the
 * quarter style vs your own but keep the ability to pick the location/quarter style only as an option at
 * those specific locations. That gives players a reason to pick one location over another and a reason to
 * optionally pick that unique location style."
 * - one house style per player, drawn on their home street and on their Quarter lot (and seen so by visitors);
 * - Customize your house offers Glitch's ten styles always, and the lot's own house (Alakol House, Meadow
 *   House) only while the player holds a lot in that quarter;
 * - the Lot look verb (plain / your own house) and its saved `look` are gone; selling the lot while its
 *   house is picked brings back the last Glitch style;
 * - migration: a v0.93.0 save with a plain lot shows its owner's style on the lot too; a v0.94.0 pick
 *   (game `homeHouse` / picked lotHouse, site home_house 1) keeps the quarter style in both places.
 * Failing on main (233abe6ff46), passing on house1205.
 * Run: node --test tests/house1205-one-house-style.test.js (the site part: GRODDLE_SITE_DIR=<site worktree>)
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { shownHouse } from '../public/js/home-house.js?v=62a06dcb';
import { createHomeState, setHomeLotHouse } from '../public/js/homes.js?v=cc06a6aa';
import { lotHouseOf, normalizeLots } from '../public/js/quarter.js?v=5d4ea2ab';
import { withLooks } from '../public/js/quarter-lot-look.js?v=1563b278';
import { housePickerModel } from '../public/js/ui/house-picker.js?v=a8b6ae56';
import { drawnHouse, quarterFeature, quarterHouseCard, _quarterState, _resetQuarter } from '../public/js/features/quarter-feature.js?v=157b94d8';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { Display, fakePixi } from './fake-scene.js';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const II = 'GQRII1100BLOCK1';
const MM = 'GQRMM1100BLOCK1';
const ME = 'GQRME1100BLOCK1';
const APT = 'GNV6ECKIS2V26JU'; // Sabudana Drama Towers, floor 2 (floor 1 is kept for a coffee shop and sells nothing, Austin 2026-12-12)

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
class FakeSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

function fakeEngine(where, home = createHomeState({ owned: true, style: 'meadow', house: { chassis: 'whimsy' } })) {
  const targets = new Set();
  const engine = {
    home,
    targets,
    mode: 'solo',
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    platforms: [],
    streetTsid: where.tsid,
    street: where,
    pc: { name: 'Ur', currants: 100000 },
    setData() {},
    param: () => null,
    save() {},
    toast() {},
    pushActivity() {},
    homeContext: () => ({ owned: true, style: 'meadow', house: { ...home.house }, lotHouse: home.lotHouse ? { ...home.lotHouse } : null }),
    setHomeLotHouse: (row) => setHomeLotHouse(home, row),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
  return engine;
}
const lotTarget = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);
const enter = (engine, s) => { engine.street = s; engine.streetTsid = s.tsid; quarterFeature.onStreetEnter(s, engine); };
/** The house the home street shows: { chassis } or { sprite } (the lot's house). */
const atHome = (engine) => {
  const h = shownHouse(engine.home.house, engine.home.lotHouse);
  return h.chassis === 'lot' ? { sprite: h.config.sprite } : { chassis: h.chassis };
};
/** The house drawn on lot `lot` of the street the engine stands on: { chassis } or { sprite }. */
const onLot = (engine, lot) => {
  const spot = engine.street.quarter.lots.find((l) => l.lot === lot);
  const d = drawnHouse(spot, _quarterState().lots.get(lot));
  const art = lotTarget(engine, lot).sprite;
  // What is drawn agrees with drawnHouse: a deco sprite for a lot's house, a house container for a chassis.
  assert.equal(art instanceof FakeSprite, !d.house, `lot ${lot}: the picture is the house drawnHouse names`);
  return d.house ? { chassis: d.house.chassis } : { sprite: d.sprite };
};

describe('house1205: one house style, on the home street and the Quarter lot alike (solo)', () => {
  let savedPixi;
  before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
  after(() => { globalThis.PIXI = savedPixi; });
  beforeEach(() => _resetQuarter());

  it('the lot shows what the home street shows, through every pick; there is no Lot look verb', () => {
    const block = street(MM);
    const engine = fakeEngine(block);
    quarterFeature.restore(undefined, engine);
    enter(engine, block);
    quarterFeature.runVerb(lotTarget(engine, 1125), 'quarter_claim', engine);
    assert.deepEqual(atHome(engine), { chassis: 'whimsy' });
    assert.deepEqual(onLot(engine, 1125), { chassis: 'whimsy' }, 'the owner\'s House of Whimsy on the lot');
    const ids = quarterFeature.verbsFor(lotTarget(engine, 1125), engine).map((v) => v.id);
    assert.deepEqual(ids, ['quarter_visit', 'quarter_house', 'quarter_name', 'quarter_sign', 'quarter_release'], 'no Lot look verb');
    assert.equal(quarterFeature.runVerb(lotTarget(engine, 1125), 'quarter_look', engine), false, 'an old verb does nothing');
    // Customize your house: the lot's Meadow House picked.
    const sprite = lotHouseOf(MM, 1125);
    assert.equal(quarterFeature.quarterHouseShown(true, engine), true);
    enter(engine, block);
    assert.deepEqual(atHome(engine), { sprite });
    assert.deepEqual(onLot(engine, 1125), { sprite }, 'the lot shows the same Meadow House');
    assert.equal(quarterFeature.save().homeHouse, true);
    assert.equal(quarterFeature.save().look, undefined, 'no look saved');
    // Back to a Glitch style: both places again.
    quarterFeature.quarterHouseShown(false, engine);
    enter(engine, block);
    assert.deepEqual(atHome(engine), { chassis: 'whimsy' });
    assert.deepEqual(onLot(engine, 1125), { chassis: 'whimsy' });
  });

  it('an Isalan Interval claim shows its owner\'s style on the lot too, until they pick the Alakol House', () => {
    const block = street(II);
    assert.equal(block.quarter.look, undefined, 'the block names no claim look');
    const engine = fakeEngine(block);
    quarterFeature.restore(undefined, engine);
    enter(engine, block);
    quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_claim', engine);
    assert.deepEqual(onLot(engine, 1151), { chassis: 'whimsy' });
    assert.deepEqual(atHome(engine), { chassis: 'whimsy' });
    quarterFeature.quarterHouseShown(true, engine);
    enter(engine, block);
    assert.deepEqual(onLot(engine, 1151), { sprite: 'door_asset_alakol_2' });
    assert.deepEqual(atHome(engine), { sprite: 'door_asset_alakol_2' });
  });

  it('the quarter\'s card only with a lot in that quarter; its words say it shows in both places', () => {
    const mm = street(MM);
    const engine = fakeEngine(mm);
    quarterFeature.restore(undefined, engine);
    enter(engine, mm);
    assert.equal(quarterHouseCard(engine), null, 'no lot: Glitch\'s ten styles only');
    assert.equal(housePickerModel(engine.home.house, null).lotCard, null);
    quarterFeature.runVerb(lotTarget(engine, 1125), 'quarter_claim', engine);
    const card = quarterHouseCard(engine);
    assert.deepEqual(card, { sprite: lotHouseOf(MM, 1125), name: 'Meadow House', label: '1125 Marylpole Mount Quarter', on: false });
    const tip = housePickerModel(engine.home.house, card).lotCard.tip;
    assert.match(tip, /same here and on your lot/);
    assert.doesNotMatch(tip, /keeps the look/);
    // Sold, then a lot in another quarter: that quarter's house instead.
    quarterFeature.runVerb(lotTarget(engine, 1125), 'quarter_release', engine);
    assert.equal(quarterHouseCard(engine), null);
    const ii = street(II);
    enter(engine, ii);
    quarterFeature.runVerb(lotTarget(engine, 1164), 'quarter_claim', engine);
    assert.deepEqual(quarterHouseCard(engine), { sprite: 'door_asset_alakol_5', name: 'Alakol House', label: '1164 Isalan Interval Quarter', on: false });
    // An apartment alone (doors, no house): no card.
    _resetQuarter();
    quarterFeature.restore({ apartment: { street: APT, lot: 210 } }, engine);
    assert.equal(quarterHouseCard(engine), null);
  });

  it('selling the lot while its house is picked brings back the last Glitch style, and a new lot shows it', () => {
    const mm = street(MM);
    const engine = fakeEngine(mm);
    quarterFeature.restore(undefined, engine);
    enter(engine, mm);
    quarterFeature.runVerb(lotTarget(engine, 1125), 'quarter_claim', engine);
    quarterFeature.quarterHouseShown(true, engine);
    assert.deepEqual(atHome(engine), { sprite: lotHouseOf(MM, 1125) });
    enter(engine, mm);
    quarterFeature.runVerb(lotTarget(engine, 1125), 'quarter_release', engine);
    assert.deepEqual(atHome(engine), { chassis: 'whimsy' }, 'the House of Whimsy back');
    assert.equal(engine.home.house.chassis, 'whimsy', 'kept all along');
    assert.equal(quarterFeature.save(), undefined);
    const ii = street(II);
    enter(engine, ii);
    quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_claim', engine);
    assert.deepEqual(onLot(engine, 1151), { chassis: 'whimsy' }, 'the new lot shows it, not its own house');
    assert.deepEqual(atHome(engine), { chassis: 'whimsy' });
  });

  it('migration: a v0.93.0 save with a plain lot shows the owner\'s own style on the lot and at home', () => {
    const mm = street(MM);
    // v0.93.0 wrote the lot's look and a lotHouse row with no picked mark.
    const home = createHomeState({ owned: true, style: 'meadow', house: { chassis: 'frog' }, lotHouse: { street: MM, lot: 1125, sprite: lotHouseOf(MM, 1125) } });
    const engine = fakeEngine(mm, home);
    quarterFeature.restore({ street: MM, lot: 1125, paid: 4000, look: 'plain' }, engine);
    enter(engine, mm);
    assert.deepEqual(atHome(engine), { chassis: 'frog' });
    assert.deepEqual(onLot(engine, 1125), { chassis: 'frog' }, 'the plain lot now shows her Frog House');
    assert.equal(quarterFeature.save().look, undefined, 'the old look is read once, then gone');
  });

  it('migration: a v0.94.0 save that picked the lot\'s house keeps it, at home and now on the lot', () => {
    const me = street(ME);
    const sprite = lotHouseOf(ME, 1135);
    const home = createHomeState({ owned: true, style: 'meadow', house: { chassis: 'frog' }, lotHouse: { street: ME, lot: 1135, sprite, picked: true } });
    const engine = fakeEngine(me, home);
    quarterFeature.restore({ street: ME, lot: 1135, paid: 4000, homeHouse: true }, engine);
    enter(engine, me);
    assert.deepEqual(atHome(engine), { sprite });
    assert.deepEqual(onLot(engine, 1135), { sprite }, 'the lot shows the same Meadow House (it showed the Frog House on v0.94.0)');
    assert.equal(quarterFeature.save().homeHouse, true);
  });
});

describe('house1205: online, a lot row from the site draws its owner\'s one style (visitors included)', () => {
  it('homeHouse true draws the lot\'s own house; false the owner\'s Glitch house; an old `look` is not read', () => {
    const mm = street(MM);
    const spot = (lot) => mm.quarter.lots.find((l) => l.lot === lot);
    const rows = [
      { lot: 1105, owner: { id: 7, name: 'Ada' }, house: { chassis: 'frog', config: {}, facingRight: false }, style: 'meadow', homeHouse: true, showName: true, name: '' },
      { lot: 1115, owner: { id: 8, name: 'Bo' }, house: { chassis: 'firebog', config: {}, facingRight: false }, style: 'meadow', homeHouse: false, showName: true, name: '' },
      // A v0.94.0 row's look 'plain' from an older site: the owner's style (homeHouse absent: not picked).
      { lot: 1125, owner: { id: 9, name: 'Dee' }, house: { chassis: 'shipwreck', config: {}, facingRight: false }, style: 'meadow', look: 'plain', showName: true, name: '' },
    ];
    const lots = withLooks(normalizeLots(rows, mm.quarter.lots.map((l) => l.lot)), rows);
    assert.deepEqual(drawnHouse(spot(1105), lots.get(1105)), { sprite: lotHouseOf(MM, 1105), house: null });
    assert.equal(drawnHouse(spot(1115), lots.get(1115)).house.chassis, 'firebog');
    assert.equal(drawnHouse(spot(1125), lots.get(1125)).house.chassis, 'shipwreck');
    assert.equal(lots.get(1125).look, undefined);
  });
});

// —— The site (src/Quarter.php, Neighbours::home) on a throwaway database: two players, the migration rows ——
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

describe('house1205: the site draws one style for the lot and the home street, for every player', { skip: skipDb }, () => {
  let r;
  const fixture = join(GAME_DIR, 'tests/fixtures/quarter/quarter-house-style.php');
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, fixture, engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('ran on its own database and dropped it; minn.json no longer declares the look column', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    assert.equal(r.declaresLook, false);
  });

  it('a new claim, Isalan Interval\'s too, shows its owner\'s Glitch house to another player', () => {
    assert.deepEqual(r.adaClaim, { status: 'settled', lot: 1151 });
    assert.deepEqual(r.adaFront, { homeHouse: false, chassis: 'frog', hasLook: false });
    assert.equal(r.adaStored.look, '', 'no plain start written');
    assert.deepEqual(r.adaMine, { street: II, lot: 1151, paid: 4000, homeHouse: false });
    assert.deepEqual(r.boFront, { homeHouse: false, chassis: 'firebog', hasLook: false });
    assert.deepEqual(r.adaVisitsBo, { chassis: 'firebog', lotHouse: null });
  });

  it('two players: Ada picks her lot\'s Alakol House and Bo sees it on her lot and on her home street', () => {
    assert.deepEqual(r.adaPick, { status: 'saved', homeHouse: true, hasLook: false });
    assert.deepEqual(r.adaFrontPicked, { homeHouse: true, chassis: 'frog', hasLook: false });
    assert.deepEqual(r.adaFrontPickedOwn, r.adaFrontPicked, 'the owner reads the same row');
    assert.deepEqual(r.boVisitsAda.lotHouse, { street: II, lot: 1151, sprite: 'door_asset_alakol_2' });
    assert.equal(r.adaMinePicked.homeHouse, true);
    assert.deepEqual(r.adaUnpick, { status: 'saved', homeHouse: false, hasLook: false });
    assert.equal(r.adaFrontUnpicked.homeHouse, false);
    assert.deepEqual(r.boVisitsAdaUnpicked, { chassis: 'frog', lotHouse: null });
  });

  it('an older game\'s look is ignored; only a lot holder picks, never for an apartment, only true or false', () => {
    assert.match(r.oldLookAlone.threw || '', /Not a lot look/, 'a look alone changes nothing');
    assert.deepEqual(r.oldLookWithSign, { status: 'saved', homeHouse: true, hasLook: false }, 'beside a sign change it is dropped');
    assert.equal(r.adaFrontAfterOldLook.homeHouse, true, 'the pick is untouched');
    // #1026 (Austin 2026-12-05: "if the name is hidden, only the owner sees the arm"): the sign hid above.
    assert.deepEqual(r.boVisitsAdaHidden, { chassis: 'frog', lotHouse: { sprite: 'door_asset_alakol_2' } }, 'a visitor: the house alone, no street or number');
    assert.deepEqual(r.guestVisitsAdaHidden.lotHouse, { sprite: 'door_asset_alakol_2' }, 'signed out: the same');
    assert.deepEqual(r.adaVisitsAdaHidden.lotHouse, { street: II, lot: 1151, sprite: 'door_asset_alakol_2' }, 'the owner keeps both');
    assert.equal(r.badPick, null);
    assert.equal(r.aptPick, null);
    assert.match(r.noLot.threw || '', /lot in the Quarter/);
  });

  it('a save naming a lot house without the claim shows none (forged)', () => {
    assert.deepEqual(r.boVisitsCy, { chassis: 'tipi', lotHouse: null });
  });

  it('migration rows: a v0.93.0 plain lot shows its owner\'s style; a v0.94.0 pick keeps the lot\'s house in both places', () => {
    assert.deepEqual(r.deeFront, { homeHouse: false, chassis: 'shipwreck', hasLook: false });
    assert.deepEqual(r.deeVisit, { chassis: 'shipwreck', lotHouse: null });
    assert.deepEqual(r.deeHeld, { street: MM, lot: 1125, paid: 4000, homeHouse: false });
    assert.deepEqual(r.eveFront, { homeHouse: true, chassis: 'whimsy', hasLook: false });
    assert.deepEqual(r.eveVisit.lotHouse, { street: ME, lot: 1135, sprite: lotHouseOf(ME, 1135) });
    assert.deepEqual(r.eveHeld, { street: ME, lot: 1135, paid: 4000, homeHouse: true });
  });

  it('sold, the pick goes with the lot; claimed again, the owner\'s Glitch house in both places', () => {
    assert.deepEqual(r.adaRelease, { status: 'settled', lot: 1151 });
    assert.deepEqual(r.boVisitsAdaSold, { chassis: 'frog', lotHouse: null });
    assert.deepEqual(r.adaReclaim, { status: 'settled', lot: 1151 });
    assert.equal(r.adaFrontReclaim.homeHouse, false);
    assert.deepEqual(r.boVisitsAdaReclaim, { chassis: 'frog', lotHouse: null });
  });
});

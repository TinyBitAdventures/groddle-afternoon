/**
 * The Staff plaque (Austin 2026-12-04: "an administrator feature where I can put a label on the front of my
 * house that says 'Staff'"; inventions staff-house-plaque). An administrator's house says Staff on the blank
 * plaque beside its door, for everyone who sees it online, solo never:
 * - the Quarter houses' own plaque (every meadow and Alakol house deco has a `plate`; the word sits in the
 *   row Glitch's showNumber gave a house number: js/house-plaque-art.js from tools/deco-pipeline/house-plaques.py),
 *   on a lot showing its own house and on the home street that shows it;
 * - the home street's house (a chassis, Glitch's ten styles, no plaque of its own): an administrator's has a
 *   small plaque by its door saying Staff, Tiny Speck's oval meadow plate (ours: the placement, Austin
 *   2026-12-04), on the home street and on a Quarter lot showing the owner's house; a player's has none, as
 *   in Glitch (#1020, Austin 2026-12-05: "Staff houses only"); and the apartment door's name plaque;
 * - the site decides who (groddle-afternoon-site src/StaffPlaque.php: the team, on by default, the console's
 *   switch; a player refused) and marks the owner in its answers (`owner.staff`).
 * js/staff-plaque.js, features/quarter-feature.js lotView / apartmentView, features/homes-feature.js
 * houseContainer, js/apartment-name-plate.js, js/neighbours-mp.js, js/online-boot.js.
 *
 * Run: node --test tests/staff-plaque.test.js
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { Display, fakePixi } from './fake-scene.js';
import { HOME_PLAQUE, HOUSE_PLAQUES } from '../public/js/house-plaque-art.js?v=7610fb65';
import { STAFF_PLAQUE, hasStaffPlaque, homePlaqueAt, ownStaffPlaque, ownerIsStaff, staffPlaqueAt, staffPlaqueView } from '../public/js/staff-plaque.js?v=2b169923';
import { ALAKOL_HOUSES, MEADOW_HOUSES, lotHouseArt } from '../public/js/lot-houses.js?v=27435189';
import { normalizeLots } from '../public/js/quarter.js?v=4de23e97';
import { apartmentPlateWords } from '../public/js/apartment-name-plate.js?v=d379a542';
import { normalizeHomeView } from '../public/js/neighbours-mp.js?v=d139f866';
import { bootDataFrom } from '../public/js/online-boot.js?v=5c272acb';
import { HOUSE_STYLE_IDS, composeHouse, houseBounds, lotHouse, randomHouseConfig } from '../public/js/home-house.js?v=836c4cca';
import { houseContainer, visitorHomeState } from '../public/js/features/homes-feature.js?v=acbe53ee';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=911d0710';

const root = join(import.meta.dirname, '..');
const TSID = 'GQRMM1200BLOCK1'; // Marylpole Mount Quarter, 1200 block (Austin's lot 1205: door_asset_house_large_01)
const block = JSON.parse(readFileSync(join(root, `public/assets/streets/${TSID}.json`), 'utf8'));
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2 (apartments)
const hall = JSON.parse(readFileSync(join(root, `public/assets/streets/${GT2}.json`), 'utf8'));
const spotOf = (lot) => block.quarter.lots.find((l) => l.lot === lot);

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
class FakeSprite extends Display { constructor(texture) { super(); this.texture = texture; this.visible = true; } }
// About 9 px a character at 17 px (bold Nunito "Staff" is about 2.2 em).
class FakeText extends Display {
  constructor(o = {}) {
    super();
    this.text = o.text;
    this.style = o.style;
    this.anchor = { set() {} };
    this.width = String(o.text || '').split('\n').reduce((m, l) => Math.max(m, l.length), 0) * (Number(o.style?.fontSize) || 13) * 0.45;
  }
}
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Text: FakeText, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

const HOMINID = { chassis: 'hominid', config: {}, facingRight: false };

function fakeEngine({ street = block, mode = 'multiplayer', client = null, name = 'Ur' } = {}) {
  const targets = new Set();
  const log = { toasts: [], data: {} };
  const decoViews = new Map();
  for (const d of street.layers.flatMap((l) => l.decos)) {
    if (!String(d.id || '').startsWith('apt_')) continue;
    const v = new FakeSprite();
    Object.assign(v, { x: d.x - street.bounds.l, y: d.y - street.bounds.t });
    decoViews.set(d.id, v);
  }
  return {
    log, targets, mode, started: true, PIXI: testPixi, entityLayer: new Display(), platforms: [], decoViews,
    streetTsid: street.tsid, street, pc: { name, currants: 100000 }, setData: (k, v) => { log.data[k] = v; }, param: () => null, save() {},
    toast: (t) => log.toasts.push(t), pushActivity() {}, playSound() {},
    homeContext: () => ({ owned: true, style: 'meadow', house: HOMINID }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; }, unregister(t) { targets.delete(t); },
    query: (what) => (what === 'realtimeClient' ? client : null),
  };
}
const lotTarget = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);
const staffViews = (engine) => engine.entityLayer.children.filter((c) => c.staffPlaque === true && !c.destroyed);
const signWords = (engine, lot) => {
  const at = lotTarget(engine, lot).sprite;
  const sign = engine.entityLayer.children.filter((c) => c.quarterSign === true).sort((a, b) => Math.abs(a.x - at.x) - Math.abs(b.x - at.x))[0];
  return sign?.children.find((c) => c instanceof FakeText)?.text ?? null;
};
const settle = () => new Promise((r) => setTimeout(r, 30));

let savedPixi;
let savedDoc;
let savedFetch;
let savedBoot;
before(() => {
  savedPixi = globalThis.PIXI;
  globalThis.PIXI = testPixi;
  savedDoc = globalThis.document;
  savedFetch = globalThis.fetch;
  savedBoot = globalThis.GRODDLE_MP_BOOT;
  // A page for the online code (its base URL), with a canvas for the textures' 1 px placeholder.
  globalThis.document = { baseURI: 'https://groddle.localhost/play/online/', createElement: () => ({ getContext: () => null }) };
});
after(() => {
  globalThis.PIXI = savedPixi;
  globalThis.document = savedDoc;
  globalThis.fetch = savedFetch;
  globalThis.GRODDLE_MP_BOOT = savedBoot;
});
beforeEach(() => _resetQuarter());
afterEach(() => { globalThis.GRODDLE_MP_BOOT = savedBoot; });

/** The site's block answer: `rows` as Quarter::block sends them (owner.staff only where StaffPlaque says so). */
function siteAnswers(rows, street = TSID) {
  globalThis.fetch = async (url) => {
    const path = String(url).split('/wp-json/groddle/v1/')[1] || '';
    const data = path === `quarter/${street}` ? { street, lots: rows, mine: null, signKinds: ['lot', 'apartment'] } : { code: 'rest_no_route' };
    return { status: path === `quarter/${street}` ? 200 : 404, ok: path === `quarter/${street}`, headers: { get: () => null }, json: async () => data };
  };
}

async function visitBlock(rows, { me = 9, street = block } = {}) {
  siteAnswers(rows, street.tsid);
  globalThis.GRODDLE_MP_BOOT = { player: { id: me }, nonce: '0123456789' };
  const client = { me: { id: me }, on: () => () => {}, send: () => true, emote() { return true; } };
  const engine = fakeEngine({ street, client });
  quarterFeature.restore(undefined, engine);
  quarterFeature.onStreetEnter(street, engine);
  await settle();
  return engine;
}

/** The houses Tiny Speck drew a number plate on. The ice houses (js/lot-houses.js SNOW_HOUSES) have none: their number stands over the roof. */
const QUARTER_HOUSES = { ...MEADOW_HOUSES, ...ALAKOL_HOUSES };

describe('every Quarter house has a plaque, and the word sits in the row Glitch numbered it in', () => {
  it('all twenty decos (fifteen meadow, five Alakol) have their plaque row, read from their own SWF', () => {
    assert.deepEqual(Object.keys(HOUSE_PLAQUES).sort(), Object.keys(QUARTER_HOUSES).sort());
    for (const sprite of Object.keys(QUARTER_HOUSES)) assert.ok(hasStaffPlaque(sprite), sprite);
    assert.equal(hasStaffPlaque('door_asset_apartment_pol'), false, 'an apartment door has its own name plaque');
  });

  it('the row is a small box inside the house, beside the door, lower than the roof', () => {
    for (const [sprite, [w, h]] of Object.entries(QUARTER_HOUSES)) {
      const at = staffPlaqueAt(sprite, w, h);
      assert.ok(at.x - at.w / 2 > -w / 2 && at.x + at.w / 2 < w / 2, `${sprite} across`);
      assert.ok(at.y < 0 && at.y > -h * 0.62, `${sprite} up: ${at.y} of ${h}`);
      assert.ok(at.w > 35 && at.w < 70 && at.h > 8 && at.h < 30, `${sprite} size ${at.w} x ${at.h}`);
      assert.ok(at.fontSize >= 12 && at.fontSize <= 30, `${sprite} font ${at.fontSize}`);
    }
  });

  it('Austin\'s lot house (1205, door_asset_house_large_01): the oval plaque right of the door, in the digits\' dark ink', () => {
    const { w, h } = spotOf(1205);
    const at = staffPlaqueAt('door_asset_house_large_01', w, h);
    // The oval spans about x 286-341 and y 207-257 of the 415 x 335 stage (its plate, the SWF's own).
    assert.ok(at.x > 286 - w / 2 && at.x < 341 - w / 2, `x ${at.x}`);
    assert.ok(at.y > 215 - h && at.y < 250 - h, `y ${at.y}`);
    assert.equal(at.ink, 0x2c2520);
    const turned = staffPlaqueAt('door_asset_house_large_01', w, h, true);
    assert.equal(turned.x, -at.x, 'a house turned round moves its plaque');
    assert.equal(turned.y, at.y);
  });

  it('tools/deco-pipeline/house-plaques.py --check: the JS is what the SWFs gave', () => {
    execFileSync('python3.11', ['-I', 'tools/deco-pipeline/house-plaques.py', '--check'], { cwd: root, stdio: 'pipe' });
  });
});

describe('the site\'s word reaches the drawing', () => {
  it('normalizeLots keeps owner.staff (a hidden name too) and never makes it up', () => {
    const lots = normalizeLots([
      { lot: 1205, owner: { id: 1, name: 'Austin', staff: true } },
      { lot: 1215, owner: { id: 8, name: null, hidden: true, staff: true } },
      { lot: 1225, owner: { id: 9, name: 'Bo' } },
      { lot: 1235, owner: { id: 10, name: 'Cy', staff: 'yes' } },
    ]);
    assert.equal(ownerIsStaff(lots.get(1205)), true);
    assert.equal(ownerIsStaff(lots.get(1215)), true);
    assert.equal(lots.get(1215).owner.name, '');
    assert.equal(ownerIsStaff(lots.get(1225)), false);
    assert.equal(ownerIsStaff(lots.get(1235)), false, 'only a true from the site');
  });

  it('a visit\'s owner keeps it; the boot data carries the own flag; solo never shows it', () => {
    const view = normalizeHomeView({ owner: { id: 1, name: 'Austin', staff: true }, home: { owned: true, style: 'meadow' } });
    assert.equal(view.owner.staff, true);
    assert.equal(visitorHomeState(view).staff, true);
    const plain = normalizeHomeView({ owner: { id: 9, name: 'Bo' }, home: { owned: true, style: 'meadow' } });
    assert.equal(plain.owner.staff, undefined);
    assert.equal(visitorHomeState(plain).staff, false);
    const account = { urls: { api: 'https://groddle.localhost/wp-json/groddle/v1/', nonce: '' }, nonce: '' };
    const freshSave = { version: 0, data: null };
    assert.equal(bootDataFrom({ account, session: { player: { id: 1 }, staffPlaque: true }, save: freshSave }).staffPlaque, true);
    assert.equal(bootDataFrom({ account, session: { player: { id: 9 } }, save: freshSave }).staffPlaque, undefined);
    assert.equal(ownStaffPlaque({ mode: 'multiplayer' }, { staffPlaque: true }), true);
    assert.equal(ownStaffPlaque({ mode: 'solo' }, { staffPlaque: true }), false, 'solo previews excluded');
    assert.equal(ownStaffPlaque({ mode: 'multiplayer' }, { player: { id: 9 } }), false);
  });
});

describe('online on the block: an administrator\'s house says Staff, a player\'s never', () => {
  it('an admin\'s lot house (their picked style) says Staff on its plaque; a player\'s lot house next door has its number', async () => {
    const engine = await visitBlock([
      { lot: 1205, owner: { id: 1, name: 'Austin', staff: true }, house: HOMINID, style: 'meadow', homeHouse: true, showName: true, name: '' },
      { lot: 1215, owner: { id: 9, name: 'Bo' }, house: HOMINID, style: 'meadow', homeHouse: true, showName: true, name: '' },
    ]);
    assert.equal(engine.log.data.quarterStaff, '1205:plaque');
    const views = staffViews(engine);
    assert.equal(views.length, 1);
    assert.equal(views[0].words, 'Staff');
    const art = lotTarget(engine, 1205).sprite;
    const at = staffPlaqueAt(spotOf(1205).sprite, spotOf(1205).w, spotOf(1205).h);
    assert.equal(views[0].x, Math.round((art.x + at.x) * 10) / 10);
    assert.equal(views[0].y, Math.round((art.y + at.y) * 10) / 10);
    // The ink, and a light edge under it.
    const [edge, ink] = views[0].children;
    assert.equal(ink.style.fill, 0x2c2520);
    assert.equal(edge.style.fill, STAFF_PLAQUE.edge);
    assert.equal(ink.style.fontFamily.split(',')[0], 'Nunito');
    // Austin 2026-12-28, as Glitch (DoorView.as 233-235): every other lot house has its number on its plaque, never Staff.
    const numbers = engine.entityLayer.children.filter((c) => c.numberPlaque === true).map((c) => c.words);
    assert.ok(numbers.includes('1215') && !numbers.includes('1205'), numbers.join());
    // The mailbox keeps its words: the plaque says it already.
    assert.equal(signWords(engine, 1205), 'Austin');
  });

  it('a hidden name still says Staff (it names nobody)', async () => {
    const engine = await visitBlock([{ lot: 1205, owner: { id: 1, name: null, hidden: true, staff: true }, homeHouse: true, showName: false, name: '' }]);
    assert.equal(engine.log.data.quarterStaff, '1205:plaque');
  });

  it('turned off (the site sends no mark): the plaque has the number again', async () => {
    const engine = await visitBlock([{ lot: 1205, owner: { id: 1, name: 'Austin' }, house: HOMINID, style: 'meadow', homeHouse: true, showName: true, name: '' }]);
    assert.equal(engine.log.data.quarterStaff, '');
    assert.equal(staffViews(engine).length, 0);
    assert.ok(engine.entityLayer.children.some((c) => c.numberPlaque === true && c.words === '1205'));
  });

  it('a lot showing its owner\'s chassis house says it on that house\'s plaque by the door; the mailbox keeps the name', async () => {
    const engine = await visitBlock([
      { lot: 1205, owner: { id: 1, name: 'Austin', staff: true }, house: HOMINID, style: 'meadow', homeHouse: false, showName: true, name: '' },
      { lot: 1215, owner: { id: 9, name: 'Bo' }, house: HOMINID, style: 'meadow', homeHouse: false, showName: true, name: '' },
    ]);
    assert.equal(engine.log.data.quarterStaff, '1205:plaque');
    assert.equal(signWords(engine, 1205), 'Austin');
    const art = (lot) => lotTarget(engine, lot).sprite;
    assert.equal(art(1205).homePlaque.staff.words, 'Staff');
    // #1020 (Austin 2026-12-05: "Staff houses only"): a player's house has no plaque at all.
    assert.equal(art(1215).children.some((c) => c.homePlaque === true), false, 'a player\'s house has none');
  });

  it('solo, nothing says Staff (the slice has no site to ask)', () => {
    const engine = fakeEngine({ mode: 'solo' });
    quarterFeature.restore({ street: TSID, lot: 1205, homeHouse: true }, engine);
    quarterFeature.onStreetEnter(block, engine);
    assert.equal(engine.log.data.quarterStaff, '');
  });
});

describe('an apartment door\'s name plaque says Staff under the name', () => {
  it('apartmentPlateWords: the name over Staff; Staff alone with a hidden name; a player\'s just the name', () => {
    assert.equal(apartmentPlateWords({ owner: { id: 1, name: 'Austin', staff: true } }), 'Austin\nStaff');
    assert.equal(apartmentPlateWords({ owner: { id: 1, name: '', hidden: true, staff: true }, showName: false }), 'Staff');
    assert.equal(apartmentPlateWords({ owner: { id: 9, name: 'Bo' } }), 'Bo');
    assert.equal(apartmentPlateWords({ owner: { id: 9, name: '', hidden: true }, showName: false }), '');
  });

  it('online in the hall: the admin\'s door plaque is two lines, taller, a player\'s one', async () => {
    const engine = await visitBlock([
      { lot: 220, owner: { id: 1, name: 'Austin', staff: true }, showName: true },
      { lot: 240, owner: { id: 9, name: 'Bo' }, showName: true },
    ], { street: hall });
    assert.equal(engine.log.data.quarterStaff, '220:door');
    assert.equal(engine.log.data.quarterPlates, '220:Austin\nStaff,240:Bo');
    const plates = engine.entityLayer.children.filter((c) => c.aptNamePlate === true);
    const board = (p) => p.children.find((c) => !(c instanceof FakeText));
    assert.equal(plates.length, 2);
    assert.ok(plates[0].children.find((c) => c instanceof FakeText).style.lineHeight > 0);
    assert.ok(board(plates[0]) && board(plates[1]));
  });
});

describe('the home street that shows the lot\'s house says Staff on it too', () => {
  it('houseContainer: a lot house of an admin carries the plaque at the house\'s own size; a player\'s none', () => {
    const lot = lotHouse('door_asset_alakol_1');
    const art = lotHouseArt('door_asset_alakol_1');
    const box = houseContainer(testPixi, lot, { staff: true });
    const plaque = box.children.find((c) => c.staffPlaque === true);
    assert.ok(plaque, 'the Alakol house says Staff');
    const at = staffPlaqueAt('door_asset_alakol_1', art.w, art.h);
    assert.equal(plaque.x, at.x);
    assert.equal(plaque.y, at.y);
    // Shrunk to fit its row (the Alakol plate's digits were tall).
    assert.ok(plaque.fitScale <= 1);
    const turned = houseContainer(testPixi, lotHouse('door_asset_alakol_1', true), { staff: true }).children.find((c) => c.staffPlaque === true);
    assert.equal(turned.x, -at.x, 'flipped with the house');
    assert.equal(houseContainer(testPixi, lot).children.some((c) => c.staffPlaque === true), false, 'a player\'s');
    assert.notEqual(box.homePlaque?.homePlaque, true, 'a lot house has its own plaque, not the home one');
  });

  it('the small houses\' wooden boards get a light word over a dark edge; the oval and metal plates keep the digits\' ink', () => {
    const small = staffPlaqueAt('door_asset_house_small_03', 341, 234);
    assert.equal(small.light, true);
    const [edge, ink] = staffPlaqueView(testPixi, small).children;
    assert.equal(ink.style.fill, STAFF_PLAQUE.light);
    assert.equal(edge.style.fill, STAFF_PLAQUE.lightEdge);
    for (const sprite of ['door_asset_house_large_01', 'door_asset_house_medium_02', 'door_asset_alakol_3']) assert.equal(staffPlaqueAt(sprite, 400, 300).light, false, sprite);
  });
});

describe('a staff house of every home-street style has a small plaque by its door (ours, Austin 2026-12-04; staff only, #1020)', () => {
  const overlap = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const boxOf = (at) => ({ l: at.x - at.w / 2, r: at.x + at.w / 2, t: at.y - at.h / 2, b: at.y + at.h / 2 });

  it('the art is the meadow house\'s own plate (CC0), shipped from its SWF', () => {
    assert.equal(HOME_PLAQUE.from, 'door_asset_house_large_01');
    assert.ok(existsSync(join(root, 'public', HOME_PLAQUE.url)));
    assert.ok(HOME_PLAQUE.w > 50 && HOME_PLAQUE.w < 70 && HOME_PLAQUE.h > 45 && HOME_PLAQUE.h < 60);
  });

  it('every style, its own look and a random one, both ways round: inside the house, clear of the door, beside or over it', () => {
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const id of HOUSE_STYLE_IDS) {
      for (const cfg of [null, randomHouseConfig(id, rand), randomHouseConfig(id, rand)]) {
        for (const right of [false, true]) {
          const ops = composeHouse(id, cfg, right);
          const at = homePlaqueAt(ops);
          const house = houseBounds(ops);
          const door = houseBounds(ops.filter((op) => op.part === 'door'));
          const p = boxOf(at);
          const name = `${id} ${JSON.stringify(cfg)} ${right}`;
          assert.ok(p.l >= house.l && p.r <= house.r && p.t >= house.t && p.b <= house.b, `${name}: inside`);
          assert.ok(!overlap(p, door), `${name}: clear of the door`);
          assert.ok(p.b > door.t - at.h - 20 && p.t < door.b, `${name}: by the door, not up the roof`);
          // The word's row is inside the plate.
          assert.ok(Math.abs(at.word.y - at.y) < at.h / 2 && at.word.w < at.w, name);
        }
      }
    }
  });

  it('turned round, the plaque goes to the door\'s other side', () => {
    const a = homePlaqueAt(composeHouse('cottage', null, false));
    const b = homePlaqueAt(composeHouse('cottage', null, true));
    assert.equal(a.x, -b.x);
    assert.equal(a.y, b.y);
  });

  it('houseContainer: an administrator\'s chassis house carries it with Staff; a player\'s has none (#1020)', () => {
    for (const id of HOUSE_STYLE_IDS) {
      const house = { chassis: id, config: {}, facingRight: false };
      // #1020 (Austin 2026-12-05: "Staff houses only"): no plaque by a player's door, as Glitch had none.
      const plain = houseContainer(testPixi, house);
      // (The fake scene answers an unknown property with a function: the drawn children are what count.)
      assert.equal(plain.children.some((c) => c.homePlaque === true || c.staffPlaque === true), false, id);
      const staff = houseContainer(testPixi, house, { staff: true });
      assert.equal(staff.homePlaque.staff.words, 'Staff', id);
      assert.equal(staff.staffPlaque, staff.homePlaque.staff, id);
      const at = homePlaqueAt(composeHouse(id, house.config, false));
      assert.equal(staff.homePlaque.plate.x, at.x);
      assert.equal(staff.homePlaque.plate.width, at.w);
    }
  });
});

// —— The site: who says Staff, the console's switch, its refusal of a player ——
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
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
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site decides (src/StaffPlaque.php), on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(import.meta.dirname, 'fixtures/staff-plaque/staff-plaque.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_staff_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('on by default for the team (an administrator and a character of their login); a player never', () => {
    assert.deepEqual(r.byDefault, [7, 8]);
    assert.deepEqual(r.setting, { 0: null, 7: true, 8: true, 9: null });
  });

  it('the setting off hides it, on brings it back, each in the console\'s record', () => {
    assert.equal(r.off.staffPlaque, false);
    assert.deepEqual(r.afterOff, [8], 'per character');
    assert.deepEqual(r.showsAfterOff, { 7: false, 8: true });
    assert.deepEqual(r.afterOn, [7, 8]);
    assert.deepEqual(r.actions.map((a) => [a.kind, a.player, a.detail.show]), [['staff', 7, false], ['staff', 7, true]]);
  });

  it('refuses a non-admin: a player\'s house is never made to say Staff (409), nothing stored', () => {
    assert.deepEqual({ refused: r.player.refused, error: r.player.error, status: r.player.status }, { refused: true, error: 'groddle_admin_not_staff', status: 409 });
    assert.equal(r.playerMeta, null);
    assert.deepEqual(r.playerAfter, []);
    assert.equal(r.nobody.status, 404);
  });

  it('only an administrator may call it: a player 403, signed out 401', () => {
    assert.equal(r.policy.method, 'Post');
    assert.equal(r.policy.access, 'Cap');
    assert.deepEqual(r.policy.caps, ['manage_options']);
    assert.deepEqual(r.gate, { 0: 'signed out (401)', 7: 'allowed', 8: 'rest_forbidden (403)', 9: 'rest_forbidden (403)' });
  });

  it('the mark rides on the owner, a hidden name too, and never on a player', () => {
    assert.deepEqual(r.front, { id: 7, name: 'Zz Admin', staff: true });
    assert.deepEqual({ ...r.hiddenFront, id: r.hiddenFront.id !== 7 }, { id: true, name: null, hidden: true, staff: true }, 'the lot\'s stand-in number, never whose it is');
    assert.deepEqual(r.playerFront, { id: 9, name: 'Zz Player' });
  });
});

describe('the site\'s answers carry it (source)', { skip: skipWithoutSite }, () => {
  const src = (f) => readFileSync(sitePath(f), 'utf8');
  it('Quarter::block marks each front, Neighbours\' visit the owner, /me the caller, the console its rows', () => {
    assert.match(src('src/Quarter.php'), /\$staff = StaffPlaque::of\(\$db, /);
    assert.match(src('src/Quarter.php'), /\$front\['owner'\] = StaffPlaque::mark\(\$front\['owner'\], isset\(\$staff\[\$id\]\)\);/);
    assert.match(src('src/Neighbours.php'), /'owner' => StaffPlaque::mark\(/);
    assert.match(src('src/Player.php'), /'staffPlaque' => StaffPlaque::shows\(\$this->minn->db, \$user->id\)/);
    assert.match(src('src/AdminConsole.php'), /'staffPlaque' => isset\(\$team\[\$id\]\) \? isset\(\$staff\[\$id\]\) : null/);
    assert.match(src('src/Extension.php'), /new StaffPlaque\(\$minn\)/);
  });

  it('the console offers it only on an administrator\'s row', async () => {
    // The console page boots itself when it finds a page: import it with none (as tests/g407-admin-console.test.js does).
    const page = globalThis.document;
    delete globalThis.document;
    const mod = await import(join(SITE_DIR, 'console/console.js')).finally(() => { globalThis.document = page; });
    const ids = (p, o) => mod.menuFor(p, o).map((i) => i.id);
    assert.ok(!ids({ id: 9, staffPlaque: null }, { me: 1 }).includes('staff'));
    assert.ok(!ids({ id: 9 }, { me: 1 }).includes('staff'));
    const own = mod.menuFor({ id: 1, name: 'Austin', admin: true, staffPlaque: true }, { me: 1 }).find((i) => i.id === 'staff');
    assert.equal(own.label, 'Take Staff off my house');
    assert.equal(mod.menuFor({ id: 2, name: 'Ada', admin: true, staffPlaque: false }, { me: 1 }).find((i) => i.id === 'staff').label, "Show Staff on Ada's house");
    assert.equal(mod.logWords({ kind: 'staff', player: { id: 1, name: 'Austin' }, detail: { show: false }, delivery: 'stored' }), "took Staff off Austin's house");
  });
});

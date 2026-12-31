/**
 * #1024 (a player, 2026-12-05): from a friend's home street she used to reach their apartment through the
 * signpost's Quarter arm, which v0.88 took away on purpose (#854: the sign names Quarter lots only).
 * Austin 2026-12-05: "keep the sign for houses only however visiting someone's house also gives us a
 * way to go to their apartment ... Maybe click on their door prompts to enter house or travel to their
 * apartment? Or maybe a small building icon to show they have an apartment." (inventions
 * friend-apartment-door.)
 *
 * - The sign stays houses only (js/quarter.js homeArm).
 * - On another player's home street, when they hold an apartment, their house door's menu has a second
 *   verb after Go inside / Knock: "Go to <name>'s apartment" (features/home-street-mp-feature.js
 *   extraVerbs on neighbours-mp-feature's door), which goes to that apartment's floor standing at its
 *   door (features/quarter-feature.js friendApartmentGo: lotArrival, the apartment shortcut's arrival),
 *   a plain street move. Never on your own home street; none when they hold no apartment.
 * - A small tower beside that door (js/apartment-tower-look.js towerMark: the Home window's tower
 *   picture, Tiny Speck's decos) only while they hold one.
 * - The site sends the apartment on the home street's answer (groddle-afternoon-site src/HomeStreet.php
 *   `apartment`, src/Quarter.php apartmentFor), and (#1026, Austin 2026-12-05: "A hidden apartment should
 *   not display a travel option from their house front door") keeps it back from everyone but the owner
 *   while they hide their name on its door, buddies and key holders too; a blocked player gets no home
 *   street at all. The lot's sign and the door are hidden apart (each its own show_name), and the home
 *   street signpost's Quarter arm follows the lot's the same way (src/Quarter.php lotFor).
 *
 * Run: node --test tests/friend-apartment-door-1024.test.js
 */
import assert from 'node:assert/strict';
import { houseLot, normalizeHouse } from '../public/js/home-house.js?v=2bd26d01';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { homeStreetMpFeature, VISIT_DOOR_CLASS } from '../public/js/features/home-street-mp-feature.js?v=d1efaadc';
import { homesFeature } from '../public/js/features/homes-feature.js?v=e0668788';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=55d8dcfb';
import { visitSceneTsid } from '../public/js/neighbours-mp.js?v=abfe097b';
import { APARTMENT_TEXT, friendApartment, homeArm, lotArrival } from '../public/js/quarter.js?v=d5034035';
import { towerMarkSize } from '../public/js/apartment-tower-look.js?v=3f16e591';
import { clearStreetCache, clearStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const read = (p) => readFileSync(join(pub, p), 'utf8');
const street = (tsid) => JSON.parse(read(`assets/streets/${tsid}.json`));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const SD2 = 'GNV6ECKIS2V26JU'; // Sabudana Drama Towers, floor 2 (floor 1 is kept for a coffee shop and sells nothing, Austin 2026-12-12)
const ME = { id: 1, name: 'Bo' };
const NUB = { id: 7, name: 'Bess' };
const NUB_VIEW = { owner: NUB, home: { owned: true, style: 'meadow' }, homes: { decor: { placed: [] }, cult: { items: [] } }, key: false, pass: '', random: false, butler: null };
const FRIENDS = [{ position: 0, id: 9, name: 'Cy' }];

describe('the sign stays houses only; the door names the apartment (js/quarter.js)', () => {
  it('no Quarter arm for an apartment (#854 kept)', () => {
    assert.equal(homeArm({ street: GT2, lot: 260 }), null);
  });

  it('friendApartment: an apartment\'s words, floor, door and tower; nothing for a Quarter lot', () => {
    assert.deepEqual(friendApartment({ street: GT2, lot: 260 }), { label: '260 Gregarious Towers', tsid: GT2, lot: 260, tower: 'gregarious' });
    assert.equal(friendApartment({ street: SD2, lot: 270 }).label, '270 Sabudana Drama Towers');
    assert.equal(friendApartment({ street: 'GQRMM1100BLOCK1', lot: 1105 }), null, 'a Quarter lot is the sign\'s, not the door\'s');
    assert.equal(friendApartment(null), null);
    assert.equal(friendApartment({ street: GT2, lot: 1105 }), null, 'a door the floor does not have');
    assert.equal(APARTMENT_TEXT.friendVerb("Bess'"), "Go to Bess' apartment");
  });
});

describe('a friend\'s house door (home-street-mp-feature, the real session)', () => {
  const saved = {};
  let engine;
  let home;
  let answers;
  const went = [];
  const door = { x: 1400, y: 870, height: 162 };

  before(() => {
    for (const k of ['document', 'fetch', 'groddleHomeStreet', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    answers = {};
    globalThis.fetch = async (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      const out = answers[path] || {};
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    const client = { state: 'online', me: ME, on: () => () => {}, send: () => true };
    home = { inHome: false, room: 'street', style: 'meadow' };
    const entityLayer = new Display();
    const data = {};
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer,
      data,
      streetTsid: 'GLI32N0F1UD114O',
      player: { x: 100, y: 870 },
      inv: [],
      pc: { name: ME.name, currants: 100000 },
      query: (hook, ...args) => {
        if (hook === 'realtimeClient') return client;
        if (hook === 'friendApartmentGo') { went.push(args[0]); return true; }
        return null;
      },
      param: () => null,
      homeContext: () => home,
      setData(k, v) { data[k] = v; },
      toast() {},
      pushActivity() {},
      achievement() {},
      save() {},
      register(t) { return t; },
      clear() {
        for (const s of [...entityLayer.children]) entityLayer.removeChild(s);
        homesFeature.onStreetClear(engine);
        homeStreetMpFeature.onStreetClear(engine);
      },
    };
    homeStreetMpFeature.onTick(16, 1, engine);
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  async function visitNub() {
    engine.clear();
    home = { inHome: false, room: 'street', style: 'meadow' };
    engine.streetTsid = visitSceneTsid(NUB.id, 'street');
    assert.equal(homeStreetMpFeature.homeStreetVisit({ owner: NUB.id, name: NUB.name, room: 'street', key: false, view: NUB_VIEW, spots: { door } }, engine), true);
    await wait(5);
  }

  const theDoor = () => ({ classId: VISIT_DOOR_CLASS, featureId: 'neighbours-mp', state: { owner: NUB.id } });
  const marks = () => engine.entityLayer.children.filter((c) => c.label === 'apartment-mark');

  it('the door class is neighbours-mp-feature\'s own door', () => {
    assert.match(read('js/features/neighbours-mp-feature.js'), new RegExp(`const CLASS_DOOR = '${VISIT_DOOR_CLASS}';`));
  });

  it('they hold an apartment: their door gets "Go to Bess\' apartment" (StringUtil.nameApostrophe) after its own verb, which goes to that door', async () => {
    answers = { [`homes/${NUB.id}/street`]: { signpost: FRIENDS, poles: [], restores: [], sales: [], quarter: null, apartment: { street: GT2, lot: 260 } } };
    await visitNub();
    const verbs = homeStreetMpFeature.extraVerbs(theDoor());
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.tooltip, v.enabled]), [['go_apartment', "Go to Bess' apartment", 'Travel to the door of 260 Gregarious Towers', true]]);
    assert.equal(engine.data.hsFriendApartment, '260 Gregarious Towers');
    // Still no Quarter arm for it on the sign.
    assert.equal(engine.data.hsQuarterArm, '');
    assert.deepEqual(globalThis.groddleHomeStreet.act('signpost'), ['sign_go_0']);
    went.length = 0;
    assert.equal(homeStreetMpFeature.runVerbOverride(theDoor(), 'go_apartment'), true);
    assert.deepEqual(went, [{ street: GT2, lot: 260 }]);
    // Go inside / Knock stay neighbours-mp-feature's.
    assert.equal(homeStreetMpFeature.runVerbOverride(theDoor(), 'knock'), null);
    assert.equal(homeStreetMpFeature.runVerbOverride(theDoor(), 'enter'), null);
  });

  it('the small tower over their door, only while they hold one', async () => {
    answers = { [`homes/${NUB.id}/street`]: { signpost: FRIENDS, poles: [], restores: [], sales: [], quarter: null, apartment: { street: GT2, lot: 260 } } };
    await visitNub();
    assert.equal(marks().length, 1);
    const m = marks()[0];
    assert.equal(m.x, door.x, 'over the door\'s middle');
    // #2122: over the roof, so a hover on the house is never the apartment's.
    const house = normalizeHouse(null, NUB_VIEW.home.style);
    const { bounds } = houseLot(house.chassis, house.config, house.facingRight);
    assert.ok(m.y < door.y + bounds.t && m.y > door.y + bounds.t - 40, `its foot just clear of the roof (${m.y})`);
    assert.equal(engine.data.hsAptMark, `${m.x},${m.y}`);
    assert.equal(m._markH, 40, 'small');
    assert.equal(towerMarkSize('gregarious', 40).h, 40);
    answers = { [`homes/${NUB.id}/street`]: { signpost: FRIENDS, poles: [], restores: [], sales: [], quarter: null, apartment: null } };
    await visitNub();
    assert.equal(marks().length, 0, 'no apartment: no mark');
  });

  it('no apartment (or an older site that sends none): the door as before', async () => {
    for (const answer of [{ apartment: null }, {}, { apartment: { street: 'GQRMM1100BLOCK1', lot: 1105 } }]) {
      answers = { [`homes/${NUB.id}/street`]: { signpost: FRIENDS, poles: [], restores: [], sales: [], quarter: null, ...answer } };
      await visitNub();
      assert.equal(homeStreetMpFeature.extraVerbs(theDoor()), null, JSON.stringify(answer));
      assert.equal(engine.data.hsFriendApartment, '');
      assert.equal(homeStreetMpFeature.runVerbOverride(theDoor(), 'go_apartment'), null);
    }
  });

  it('my own home street: nothing changes', async () => {
    answers = { [`homes/${ME.id}/street`]: { signpost: FRIENDS, poles: [], restores: [], quarter: null, apartment: { street: GT2, lot: 240 } } };
    engine.clear();
    home = { inHome: true, room: 'street', style: 'meadow' };
    homesFeature.homeScene('street', engine).spawnTargets();
    engine.streetTsid = 'RH_HOME_EXT';
    homeStreetMpFeature.onTick(16, 1000 + Math.random(), engine);
    await wait(5);
    homeStreetMpFeature.onTick(16, 90000 + Math.random() * 1000, engine);
    await wait(5);
    assert.equal(homeStreetMpFeature.extraVerbs({ classId: 'home_door', state: { room: 'street' } }), null);
    assert.equal(homeStreetMpFeature.extraVerbs(theDoor()), null);
    assert.equal(engine.data.hsFriendApartment, '');
    assert.equal(marks().length, 0);
  });
});

describe('the trip (features/quarter-feature.js friendApartmentGo)', () => {
  const saved = {};
  before(() => {
    saved.fetch = globalThis.fetch;
    clearStreetIndex();
    clearStreetCache();
    globalThis.fetch = async (url) => {
      const text = readFileSync(join(pub, String(url).replace(/^\/+/, '').replace(/\?.*$/, '')), 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(text) };
    };
    _resetQuarter();
  });
  after(() => {
    globalThis.fetch = saved.fetch;
    clearStreetIndex();
    clearStreetCache();
  });

  it('lands on their floor at their door, on the floor line in front of it, as a plain move (no teleport)', async () => {
    const trips = [];
    const engine = { mode: 'multiplayer', setData() {}, param: () => null, toast() {}, pushActivity() {}, query: () => null, enter: async (tsid, opts) => { trips.push([tsid, opts]); return true; } };
    assert.equal(quarterFeature.friendApartmentGo({ street: GT2, lot: 260 }, engine), true);
    await wait(30);
    const s = street(GT2);
    const at = lotArrival(s, 260);
    const spot = s.quarter.lots.find((l) => l.lot === 260);
    assert.deepEqual(trips, [[GT2, { spawnX: at.spawnX, spawnY: at.spawnY }]]);
    assert.equal(at.spawnX, Math.round(spot.x - s.bounds.l), 'at door 260\'s x');
    assert.equal(at.spawnY, Math.round(spot.ground - s.bounds.t), 'on the floor in front of it');
    assert.equal(quarterFeature.friendApartmentGo({ street: 'GQRMM1100BLOCK1', lot: 1105 }, engine), null, 'a Quarter lot is not this way\'s');
    assert.equal(quarterFeature.quarterGo({ street: GT2, lot: 260 }, engine), null, 'and the sign still never goes to an apartment');
  });
});

/* The site (groddle-afternoon-site src/HomeStreet.php, src/Quarter.php apartmentFor) on a throwaway database. */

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

describe('the site tells a visitor the apartment, unless its owner hides their name on its door (HomeStreet `apartment`)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(root, 'tests/fixtures/quarter/friend-apartment-door.php'), engineDir, SITE_DIR, pub, db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });
  const ada = { street: GT2, lot: 260 };
  const eve = { street: GT2, lot: 250 };

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a shown name: Eve\'s apartment to everyone who may visit; a blocked player gets no home street at all', () => {
    for (const as of [7, 9, 10, 11, 12]) assert.deepEqual(r.street[11][as].apartment, eve, `as ${as}`);
    assert.match(String(r.street[11][8].refused), /blocked/);
    for (const as of [7, 9, 10, 11, 12]) assert.equal(r.street[11][as].quarter, null, 'no Quarter lot: still no sign arm');
  });

  it('a hidden name on the door (#1026, Austin 2026-12-05): to Ada only, no buddy or key exception; the Quarter lot as before', () => {
    assert.deepEqual(r.street[7][7].apartment, ada, 'the owner');
    assert.equal(r.street[7][10].apartment, null, 'Ada on her buddy list: no way there');
    assert.equal(r.street[7][12].apartment, null, 'her apartment\'s key: no way there');
    assert.equal(r.street[7][8].apartment, null, 'a stranger');
    assert.equal(r.street[7][9].apartment, null, 'her house key');
    assert.equal(r.street[7][11].apartment, null);
    for (const as of [7, 8, 9, 10, 11, 12]) assert.deepEqual(r.street[7][as].quarter, { street: 'GQRMM1200BLOCK1', lot: 1205 }, 'her lot\'s sign shows her name');
  });

  it('I947: the small signpost names a place to visitors only while its name is shown, buddies and key holders too', () => {
    assert.deepEqual(r.places, {
      '7 as 7 at house': ['house', 'apartment 260'],
      '7 as 7 at apartment': ['house', 'apartment 260'],
      '7 as 8 at house': ['house'],
      '7 as 10 at house': ['house'],
      '7 as 12 at apartment': [],
      '11 as 7 at house': ['house', 'apartment 250'],
      '11 as 7 at apartment': ['house', 'apartment 250'],
      '11 as 7 at treehouse': [],
      '11 as 8 at house': 'refused',
      '13 as 8 at house': ['house', 'apartment 270'],
      '13 as 8 at apartment': ['apartment 270'],
    });
  });

  it('the buddy and the key-holder still read her hidden name on the door itself (nameShownTo, not ruled on)', () => {
    assert.deepEqual(r.plate, { 7: true, 8: false, 9: false, 10: true, 11: false, 12: true, 13: false });
  });

  it('#1026 the other way round: Gus hides his name on his lot only; his apartment still has its way, his lot\'s arm is his own', () => {
    for (const as of [7, 8, 9, 10, 11, 12]) assert.deepEqual(r.street[13][as].apartment, { street: GT2, lot: 270 }, `as ${as}`);
    assert.deepEqual(r.street[13][13].quarter, { street: 'GQRMM1200BLOCK1', lot: 1215 }, 'the owner keeps his own arm');
    for (const as of [7, 8, 9, 10, 11, 12]) assert.equal(r.street[13][as].quarter, null, `no arm to a hidden lot as ${as} (lotFor)`);
  });

  it('#1026 the rows: each home\'s name by its own show_name (a buddy still reads a hidden one, not ruled on)', () => {
    assert.equal(r.block[8][1205], 'Zz Ada', 'Ada\'s lot sign shows her name though her door hides it');
    assert.equal(r.floor[8][260], null, 'her door hides it from a stranger');
    assert.equal(r.block[8][1215], null, 'Gus\'s lot sign hides his name from a stranger');
    assert.equal(r.floor[8][270], 'Zz Gus', 'his door shows it');
    assert.equal(r.block[10][1215], 'Zz Gus', 'a buddy reads a hidden lot name (nameShownTo)');
    assert.equal(r.floor[10][260], 'Zz Ada', 'and a hidden door name');
    assert.equal(r.block[13][1215], 'Zz Gus', 'the owner his own');
  });

  it('#1026 the look route changes only the kind asked: the door and the lot sign are hidden and shown apart', () => {
    assert.deepEqual(r.look, [
      { kind: 'apartment', showName: true, rows: { apartment: 1, lot: 1 } },
      { kind: 'lot', showName: false, rows: { apartment: 1, lot: 0 } },
      { kind: 'apartment', showName: false, rows: { apartment: 0, lot: 0 } },
      { kind: 'lot', showName: true, rows: { apartment: 0, lot: 1 } },
    ]);
  });

  it('no apartment: null (never what was paid)', () => {
    for (const as of [7, 8, 9]) assert.equal(r.street[8][as].apartment, null);
    assert.equal(JSON.stringify(r.street).includes('paid'), false);
  });
});

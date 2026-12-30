/**
 * The apartment shortcut (ours, Austin 2026-11-30, looking at the Home window and the Map's
 * Shortcuts home card: "For apartment owners, can we extend these teleport areas for our
 * apartment?"; his pick: it lands you on your apartment's floor, beside your apartment's door, one
 * click on the door to go in). For a player who holds an apartment (the quarter feature's apartment
 * holding: the save solo, the site's `held` online), the Home window and the Map's home card have a
 * button named for it ("240 Gregarious Towers") beside Teleport home / House. It takes you to that
 * floor at the door's x, on the floor line in front of it (js/quarter.js lotArrival), under Teleport
 * home's own rules: free, no cooldown, and stopped by whatever stops Teleport home (game.js
 * homeTripBlock, with its words). At home too (Austin 2026-11-30, a second ruling): from your
 * house, your home street or your apartment, it takes you to the hallway by your door. Glitch had no
 * such button (its map had no home buttons; inc_houses.js had /home and /house only).
 *
 * Run: node --test tests/apartment-shortcut.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=362ec7e9';
import { clearStreetCache, clearStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const street = (tsid) => JSON.parse(readFileSync(join(pub, `assets/streets/${tsid}.json`), 'utf8'));
const part = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const SD2 = 'GNV6ECKIS2V26JU'; // Sabudana Drama Towers, floor 2 (floor 1 is kept for a coffee shop and sells nothing, Austin 2026-12-12)
const LOT_BLOCK = 'GQRMM1100BLOCK1';
const BLOCKED = { reason: 'quest', msg: 'Finish or leave this instance before teleporting home.' };

function fakeEngine({ mode = 'solo', home = { owned: true, inHome: false, room: 'street' }, block = null } = {}) {
  const log = { trips: [], toasts: [], changed: 0 };
  return {
    log,
    mode,
    pc: { name: 'Ur', currants: 500, energy: 40 },
    street: { tsid: 'GLI32HBOUTD1GQV' }, // Marylpole Mount, out in the world
    setData() {},
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    homeContext: () => home,
    homeTripBlock: () => block,
    homeShortcutsChanged: () => { log.changed += 1; },
    enter: async (tsid, opts) => { log.trips.push([tsid, opts]); return true; },
    query: () => null,
  };
}

const saved = {};
before(() => {
  saved.fetch = globalThis.fetch;
  clearStreetIndex();
  clearStreetCache();
  // The street loader reads the index and the floor from the game's own files.
  globalThis.fetch = async (url) => {
    const file = join(pub, String(url).replace(/^\/+/, '').replace(/\?.*$/, ''));
    const text = readFileSync(file, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text) };
  };
});
after(() => {
  globalThis.fetch = saved.fetch;
  clearStreetIndex();
  clearStreetCache();
});
beforeEach(() => _resetQuarter());

describe('who sees it', () => {
  it('only an apartment holder: named as the game names the apartment', () => {
    const none = fakeEngine();
    quarterFeature.restore(undefined, none);
    assert.equal(quarterFeature.apartmentShortcut(none), null, 'no apartment: nothing new');
    quarterFeature.restore({ street: LOT_BLOCK, lot: 1105 }, none);
    assert.equal(quarterFeature.apartmentShortcut(none), null, 'a Quarter lot alone: nothing new');
    const engine = fakeEngine();
    quarterFeature.restore({ street: LOT_BLOCK, lot: 1105, apartment: { street: GT2, lot: 240, paid: 1500 } }, engine);
    const s = quarterFeature.apartmentShortcut(engine);
    assert.equal(s.label, '240 Gregarious Towers');
    assert.doesNotMatch(`${s.label} ${s.tip}`, /—/);
    quarterFeature.restore({ apartment: { street: SD2, lot: 270 } }, engine);
    assert.equal(quarterFeature.apartmentShortcut(engine).label, '270 Sabudana Drama Towers');
    // No home street (a claim needs one, so only an odd save): Teleport home is not offered, nor this.
    const homeless = fakeEngine({ home: { owned: false, inHome: false } });
    quarterFeature.restore({ apartment: { street: GT2, lot: 240 } }, homeless);
    assert.equal(quarterFeature.apartmentShortcut(homeless), null);
  });

  it('online: the apartment the site says you hold (src/Quarter.php held), asked once and shown when it answers', async () => {
    const engine = fakeEngine({ mode: 'multiplayer' });
    const client = { me: { id: 9 }, on: () => () => {}, send: () => true };
    engine.query = (hook) => (hook === 'realtimeClient' ? client : null);
    const keep = { document: globalThis.document, boot: globalThis.GRODDLE_MP_BOOT, fetch: globalThis.fetch };
    globalThis.document = { baseURI: 'https://groddle.localhost/play/online/' };
    globalThis.GRODDLE_MP_BOOT = { player: { id: 9 }, nonce: '' };
    const asked = [];
    globalThis.fetch = async (url) => {
      asked.push(String(url));
      return new Response(JSON.stringify({ street: SD2, lots: [], mine: null, held: { lot: null, apartment: { street: GT2, lot: 240, paid: 1500 } } }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    try {
      quarterFeature.restore(undefined, engine);
      assert.equal(quarterFeature.apartmentShortcut(engine), null, 'not known yet');
      await wait(30);
      assert.equal(asked.length, 1);
      assert.match(asked[0], /groddle\/v1\/quarter\/G/);
      assert.equal(engine.log.changed, 1, 'the Home window and the Map are told');
      assert.equal(quarterFeature.apartmentShortcut(engine).label, '240 Gregarious Towers');
      await wait(10);
      assert.equal(asked.length, 1, 'not asked again at once');
    } finally {
      globalThis.document = keep.document;
      globalThis.GRODDLE_MP_BOOT = keep.boot;
      globalThis.fetch = keep.fetch;
    }
  });
});

describe('the trip', () => {
  it('lands on the apartment\'s floor at its door\'s x, on the floor line in front of it; free', async () => {
    const engine = fakeEngine();
    quarterFeature.restore({ apartment: { street: GT2, lot: 240 } }, engine);
    assert.equal(quarterFeature.apartmentShortcutGo(engine), true);
    await wait(30);
    const s = street(GT2);
    const door = s.quarter.lots.find((l) => l.lot === 240);
    assert.deepEqual(engine.log.trips, [[GT2, { spawnX: Math.round(door.x - s.bounds.l), spawnY: Math.round(door.ground - s.bounds.t) }]]);
    // The door the trip stands at is 240's own deco, not its neighbour's.
    const deco = s.layers.flatMap((l) => l.decos).find((d) => d.id === 'apt_door_240');
    assert.equal(deco.x, door.x);
    // Teleport home is free: so is this (nothing spent).
    assert.deepEqual([engine.pc.currants, engine.pc.energy], [500, 40]);
    assert.deepEqual(engine.log.toasts, []);
  });

  it('stops where Teleport home stops, with its words, and never without an apartment', async () => {
    const quest = fakeEngine({ block: BLOCKED });
    quarterFeature.restore({ apartment: { street: GT2, lot: 240 } }, quest);
    assert.equal(quarterFeature.apartmentShortcutGo(quest), false);
    assert.deepEqual(quest.log.toasts, [BLOCKED.msg]);
    const tutorial = fakeEngine({ block: { reason: 'tutorial', msg: 'Not yet: finish the tour first.' } });
    assert.equal(quarterFeature.apartmentShortcutGo(tutorial), false);
    assert.deepEqual(tutorial.log.toasts, ['Not yet: finish the tour first.']);
    // At home a block still stops it (the tutorial's go-home step holds every trip).
    const heldHome = fakeEngine({ home: { owned: true, inHome: true, room: 'interior' }, block: { reason: 'tutorial', msg: 'Not yet: finish the tour first.' } });
    assert.equal(quarterFeature.apartmentShortcutGo(heldHome), false);
    await wait(20);
    for (const e of [quest, tutorial, heldHome]) assert.deepEqual(e.log.trips, []);
    _resetQuarter();
    const none = fakeEngine();
    quarterFeature.restore(undefined, none);
    assert.equal(quarterFeature.apartmentShortcutGo(none), null, 'no apartment: not this feature\'s');
  });

  it('at home too (Austin 2026-11-30): from the house, the home street or the apartment, to the hallway by the door', async () => {
    const s = street(GT2);
    const door = s.quarter.lots.find((l) => l.lot === 240);
    for (const room of ['interior', 'street']) {
      _resetQuarter();
      const engine = fakeEngine({ home: { owned: true, inHome: true, room } });
      quarterFeature.restore({ apartment: { street: GT2, lot: 240 } }, engine);
      assert.equal(quarterFeature.apartmentShortcut(engine)?.label, '240 Gregarious Towers', `offered at home (${room})`);
      assert.equal(quarterFeature.apartmentShortcutGo(engine), true);
      await wait(30);
      assert.deepEqual(engine.log.trips, [[GT2, { spawnX: Math.round(door.x - s.bounds.l), spawnY: Math.round(door.ground - s.bounds.t) }]]);
      assert.deepEqual(engine.log.toasts, []);
    }
  });

  it('game.js asks homeTripBlock for Teleport home and gives it to the feature', () => {
    const src = read('public/game.js');
    assert.match(part(src, 'async function teleportHome(', '\n}\n'), /const blocked = homeTripBlock\(\);/);
    assert.ok(/homeTripBlock: \(\) => homeTripBlock\(\),/.test(src), 'engine.homeTripBlock');
  });
});

describe('where it shows', () => {
  const src = read('public/game.js');

  it('the Home window: a place of its own beside your home, its picture runs the feature\'s trip', () => {
    const panel = part(src, 'function renderHomePanel() {', '\n}\n');
    // #865 (Austin 2026-12-01): one list of your places, each a picture with a click to go there
    // (tests/apartment-home-window-865.test.js); away and at home alike (Austin 2026-11-30).
    assert.match(panel, /const apartment = features\.query\('apartmentShortcut', engine\);/);
    assert.match(panel, /id: 'home', pic: 'house',[\s\S]*?action: 'teleport'/);
    assert.match(panel, /if \(\(apartment \|\| inApartment\) && !multiAbodes\.has\('apartment'\)\) \{\s+places\.push\(\{\s+id: 'apartment', pic: 'tower',[\s\S]*?action: 'apartment'/);
    assert.match(panel, /data-home-action="\$\{p\.action\}"/);
    assert.match(panel, /action === 'apartment'\) features\.query\('apartmentShortcutGo', engine\)/);
  });

  it('the Map\'s home card: after Teleport home and House, at home too', () => {
    const card = part(src, 'function renderHomeMapCallout(panel) {', '\n}\n');
    assert.match(card, /actions\.append\(\.\.\.mapAbodeButtons\(place\)\)/);
    // #1749: one button for each home, by its own Teleport when a kind is held twice.
    const homes = part(src, 'function mapAbodeButtons(place) {', '\n}\n');
    assert.match(homes, /if \(!homeState\.owned\) return \[\];/);
    assert.match(homes, /multi\.has\('apartment'\) \? null : features\.query\('apartmentShortcut', engine\)/);
    assert.match(homes, /multi\.has\('treehouse'\) \? null : features\.query\('treehouseShortcut', engine\)/);
    assert.match(homes, /abodes\.filter\(\(r\) => !r\.here\)\.map\(mapAbodeButton\)/);
    assert.match(part(src, 'function mapAbodeButton(row) {', '\n}\n'), /closeMap\(\);\s+features\.query\('abodePlaceGo', row\.id, engine\);/);
    const button = part(src, 'function mapApartmentButton(apartment) {', '\n}\n');
    assert.match(button, /mapHomeName\(button, \{ kind: 'apartment', street: apartment\.street, lot: apartment\.lot \}, apartment\.label\);/);
    assert.match(button, /dataset\.mapHomeApartment/);
    assert.match(button, /closeMap\(\);\s+features\.query\('apartmentShortcutGo', engine\);/);
    assert.ok(card.indexOf("'mapHomeShortcuts'") < card.indexOf('mapAbodeButtons('), 'after House and Tower');
    // The redraw finds the card at home too (the Return to Ur card).
    assert.doesNotMatch(part(src, 'function homeShortcutsChangedNow() {', '\n}\n'), /map-home-return|homeIsInstanced/);
  });

  it('online the site\'s answer redraws both (engine.homeShortcutsChanged)', () => {
    assert.ok(/homeShortcutsChanged\(\) \{/.test(src), 'engine.homeShortcutsChanged');
  });

  it('is in the Inventions list as ours', () => {
    const entry = JSON.parse(read('tools/inventions/inventions.json')).entries.find((e) => e.id === 'apartment-shortcut');
    assert.ok(entry, 'apartment-shortcut entry');
    assert.equal(entry.kind, 'UI');
    assert.equal(entry.status, 'kept');
    assert.match(entry.ruling, /Austin 2026-11-30/);
  });
});

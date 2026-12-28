/**
 * Austin 2026-12-28: Note Poles stand on the finished floors of a player's Tower, and every Tower has the Group
 * Hall's guestbook (I414) on its ground floor.
 *
 * Glitch's Tower was a home as the house was (locations/tower.js tower_create is_home, homes_belongs_to), and its Note
 * Pole's place asked only houses_is_at_home (items/note_pole.js), so a pole stood there; our game kept poles to the
 * street and the house. Glitch had no guestbook.
 *
 * The rules, the real session (home-street-mp-feature) on a fake Pixi, and the site (TowerGuestbook, HomeStreet) on a
 * throwaway database. Run: GRODDLE_SITE_DIR=<site> node --test tests/tower-guestbook.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, copyTags, createToolConditionState } from '../public/js/tools.js?v=7a614886';
import { GUEST_STAND } from '../public/js/hall-guestbook.js?v=35e4b362';
import { furnitureSize } from '../public/js/home-decor.js?v=1617ac4c';
import { normalizeHomeStreetSlice, normalizePole, polesIn } from '../public/js/home-street-mp.js?v=f399b34b';
import { TOWER_GEO } from '../public/js/home-tower.js?v=05a12416';
import { towerBookSpot } from '../public/js/tower-guestbook.js?v=e815625b';
import { giveCarriedNote, streetFurnitureFeature } from '../public/js/features/street-furniture-feature.js?v=46998c64';
import { homeStreetMpFeature } from '../public/js/features/home-street-mp-feature.js?v=c2aeac54';
import { homesFeature } from '../public/js/features/homes-feature.js?v=9afbc66f';
import { towerGuestbookFeature } from '../public/js/features/tower-guestbook-feature.js?v=7ab99c01';
import { visitSceneTsid } from '../public/js/neighbours-mp.js?v=607f2cbc';
import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { runGuests, skip } from './fixtures/hall-guests/run.mjs';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const HALF = GUEST_STAND.w / 2;

describe('the pole rules', () => {
  it('a Tower pole and one upstairs keep their floor through a save (I880); the street has none', () => {
    const poles = [{ id: 1, room: 'street', rx: 1 }, { id: 2, room: 'house', rx: 2, floor: 3 }, { id: 3, room: 'tower', rx: 3, floor: 2 }, { id: 4, room: 'tower', rx: 4 }];
    const slice = normalizeHomeStreetSlice(JSON.parse(JSON.stringify(normalizeHomeStreetSlice({ poles }))));
    assert.deepEqual(slice.poles.map((p) => [p.id, p.room, p.floor]), [[1, 'street', undefined], [2, 'house', 2], [3, 'tower', 2], [4, 'tower', 0]]);
    assert.deepEqual([polesIn(slice.poles, 'tower', 2), polesIn(slice.poles, 'tower', 0), polesIn(slice.poles, 'tower', 1), polesIn(slice.poles, 'house', 2), polesIn(slice.poles, 'house')].map((l) => l.map((p) => p.id)), [[3], [4], [], [2], []]);
    assert.equal(normalizePole({ id: 1, room: 'tower', rx: 0, floor: 99 }).floor, 8);
  });
});

describe('the stand on the ground floor', () => {
  const offAll = ({ x }) => {
    assert.ok(x - HALF > 180, `elevator, ${x}`);
    assert.ok(x + HALF < TOWER_GEO.arriveX - 60, `the door out and the spot before it you come in on, ${x}`);
  };
  it('stands by the door out, off it and the elevator', () => {
    const spot = towerBookSpot();
    offAll(spot);
    assert.equal(spot.clear, true);
    assert.ok(spot.x > 900, 'near the way in');
  });
  it('steps past furniture and Note Poles, and still finds a spot on a full floor', () => {
    const { x } = towerBookSpot();
    const chair = towerBookSpot({ placed: [{ classTsid: 'furniture_chair', x }] });
    offAll(chair);
    assert.ok(Math.abs(chair.x - x) >= furnitureSize('furniture_chair').w / 2 + HALF);
    assert.equal(towerBookSpot({ placed: [{ classTsid: 'furniture_rug', slot: 'rug', x }] }).x, x);
    const pole = towerBookSpot({ poles: [x] });
    offAll(pole);
    assert.ok(Math.abs(pole.x - x) >= 43 + HALF);
    const full = towerBookSpot({ placed: Array.from({ length: 24 }, (_, i) => ({ classTsid: 'furniture_bookcase', x: 100 + i * 50 })) });
    offAll(full);
    assert.equal(full.clear, false);
  });
});

describe('in the Tower (features/home-street-mp-feature.js)', () => {
  const ME = { id: 1, name: 'Bo' };
  const ADA = { id: 7, name: 'Ada' };
  const saved = {};
  const wasState = homesFeature._state;
  const note = (title) => ({ title, body: 'Mind the snails.', by: ADA, at: 5 });
  let engine;
  let scene;
  let session;
  let log;
  let asked;
  let now = 0;
  let theirs;

  const target = (id) => engine.interactables.filter((t) => t.classId === id);
  const poles = () => session.slice.poles;
  const settle = async () => {
    homeStreetMpFeature.onTick(16, now += 5000, engine);
    await wait(5);
  };
  /** Rides to floor `n` of my own Tower (`construction`: the one being built). */
  async function floor(n, construction = false) {
    engine.clear();
    engine.streetTsid = 'RH_HOME_TOWER';
    scene = { room: 'interior', tower: n, construction };
    session.loadOwn({ force: true });
    await settle();
  }

  before(async () => {
    for (const k of ['document', 'fetch', 'groddleHomeStreet', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
    const body = new FakeEl('body');
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null, addEventListener() {}, removeEventListener() {} };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    asked = [];
    globalThis.fetch = async (url, opts = {}) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '').split('?')[0];
      asked.push(`${opts.method || 'GET'} ${path}`);
      let out = {};
      if (path === `homes/${ME.id}/street`) out = { signpost: [], poles: [], restores: [], guestbook: { new: 2 } };
      if (path === `homes/${ADA.id}/street`) out = { signpost: [], restores: [], sales: [], ...theirs };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    homesFeature._state = () => ({ scene, houseDecor: { placed: [] }, towerDecor: [{ placed: [] }, { placed: [] }, { placed: [] }], cult: { items: [] }, backCult: { items: [] } });
    const client = { state: 'online', me: ME, on: () => () => {}, sent: [], send(...a) { this.sent.push(a); return true; } };
    const entityLayer = new Display();
    engine = {
      mode: 'multiplayer', started: true, PIXI: fakePixi, entityLayer, streetTsid: 'GLI32N0F1UD114O', player: { x: 700, y: 620 },
      inv: {}, toolState: null, learnedSkills: ['penmanship_1'], pc: { name: ME.name }, interactables: [], client, data: {},
      query: (hook, ...args) => (hook === 'realtimeClient' ? client : hook === 'towerFloorShown' ? towerGuestbookFeature.towerFloorShown(...args) : null),
      param: () => null, homeContext: () => ({ inHome: String(engine.streetTsid).startsWith('RH_HOME'), room: 'interior' }), setData(k, v) { this.data[k] = v; }, playSound() {}, refreshPack() {}, updateHud() {}, achievement() {}, save() {},
      toast(t) { log.push(t); }, pushActivity(t) { log.push(typeof t === 'string' ? t : t?.base); },
      register(t) { this.interactables.push(t); return t; },
      unregister(t) { this.interactables = this.interactables.filter((x) => x !== t); if (!t.sprite.destroyed) t.sprite.destroy(); },
      clear() {
        for (const s of [...entityLayer.children]) entityLayer.removeChild(s);
        this.interactables = [];
        homeStreetMpFeature.onStreetClear(engine);
        towerGuestbookFeature.onStreetClear(engine);
      },
    };
    homeStreetMpFeature.onTick(16, 1, engine);
    session = globalThis.groddleHomeStreet;
  });

  after(() => {
    homesFeature._state = wasState;
    streetFurnitureFeature.restore({});
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  beforeEach(async () => {
    log = [];
    asked.length = 0;
    streetFurnitureFeature.restore({});
    engine.inv = {};
    engine.toolState = createToolConditionState();
    bindToolInventory(engine.toolState, engine.inv);
    addItem(engine.inv, 'quill', 1);
    addItem(engine.inv, 'note_pole', 1);
    session.slice.poles = [];
    await floor(0);
  });

  it('Place puts it on the floor you stand on, seen there and on no other floor', async () => {
    await floor(1);
    assert.equal(homeStreetMpFeature.packVerbs('note_pole', engine)[0].enabled, true);
    session.placePole();
    assert.deepEqual(poles().map(({ room, floor: f, rx }) => [room, f, rx]), [['tower', 1, 700]]);
    assert.equal(countItem(engine.inv, 'note_pole'), 0);
    const [t] = target('mp_note_pole');
    assert.deepEqual([t.sprite.x, t.sprite.y], [700, 620]);
    await floor(2);
    assert.equal(target('mp_note_pole').length, 0);
    await floor(1);
    assert.equal(target('mp_note_pole').length, 1);
  });

  it('up on one floor and down on another: one pole all the while, with its look and its note back', async () => {
    session.placePole();
    session.placePole();
    assert.equal(poles().length, 1, 'one pole in the pack, one placed');
    giveCarriedNote(engine, { title: 'Hi', body: 'There', lastEditor: 'player', lastEdited: 1700000000 });
    session.act('pole', 'pole_post');
    assert.equal(poles()[0].note.title, 'Hi');
    poles()[0].cfg = { size: 'Short', pole: '4', sign: '7' };
    session.act('pole', 'pole_pickup');
    assert.deepEqual([poles().length, countItem(engine.inv, 'note_pole'), countItem(engine.inv, 'note')], [0, 1, 1]);
    await floor(2);
    assert.deepEqual(copyTags(engine.toolState, 'note_pole'), [{ size: 'Short', pole: '4', sign: '7' }]);
    session.placePole();
    assert.deepEqual([poles().length, poles()[0].floor, poles()[0].cfg.size, countItem(engine.inv, 'note_pole')], [1, 2, 'Short', 0]);
    assert.equal(normalizeHomeStreetSlice(homeStreetMpFeature.save()).poles[0].floor, 2);
  });

  it('not on the floor being built', async () => {
    await floor(3, true);
    const [v] = homeStreetMpFeature.packVerbs('note_pole', engine);
    assert.deepEqual([v.enabled, v.reason], [false, 'Note Poles can only be placed at home.']);
    session.placePole();
    assert.deepEqual([poles().length, countItem(engine.inv, 'note_pole')], [0, 1]);
  });

  it('my book lies on my ground floor alone, with what is new', async () => {
    const [t] = target('home_tower_guestbook');
    assert.equal(t.subtitle, "Bo's Tower");
    assert.deepEqual(towerGuestbookFeature.verbsFor(t).map((v) => v.label), ['Read the guestbook (2 new)']);
    // The site's later answers do not draw it again.
    await session.loadOwn({ force: true });
    assert.deepEqual(target('home_tower_guestbook'), [t]);
    await floor(1);
    assert.equal(target('home_tower_guestbook').length, 0);
  });

  it('a visitor reads the poles of the floor they are on, and no more; the book is on the ground floor', async () => {
    theirs = { guestbook: { new: 0 }, poles: [{ id: 1, room: 'tower', floor: 0, rx: 500, note: note('Down') }, { id: 2, room: 'tower', floor: 1, rx: 400, note: note('Up') }, { id: 3, room: 'street', rx: 10, note: note('Out') }] };
    const visit = async (n, construction = false) => {
      engine.clear();
      engine.streetTsid = visitSceneTsid(ADA.id, 'tower', n);
      homeStreetMpFeature.homeStreetVisit({ owner: ADA.id, name: ADA.name, room: 'tower', floor: n, construction, view: { homes: { tower: { built: true, floors: 3 } } }, spots: { pieces: [] } }, engine);
      await wait(5);
    };
    await visit(1);
    assert.deepEqual(target('mp_note_pole').map((t) => [t.label, t.subtitle, t.sprite.x]), [['Up', "Ada's Note Pole", 400]]);
    assert.deepEqual(session.act('pole'), ['pole_read']);
    session.act('pole', 'pole_pickup');
    assert.deepEqual([poles().length, countItem(engine.inv, 'note_pole')], [0, 1], 'a visitor takes nothing');
    assert.equal(target('home_tower_guestbook').length, 0);
    await visit(0);
    assert.deepEqual(target('mp_note_pole').map((t) => t.label), ['Down']);
    assert.equal(target('home_tower_guestbook')[0].subtitle, "Ada's Tower");
    await homeStreetMpFeature.towerGuestbookCall({ owner: ADA.id, path: '', opts: { method: 'POST', body: { text: 'Hi' } } }, engine);
    assert.equal(asked.at(-1), 'POST homes/7/tower/guestbook');
    await visit(3, true);
    assert.equal(target('mp_note_pole').length + target('home_tower_guestbook').length, 0, 'nothing on the floor being built');
    // An older site says nothing of a book.
    theirs = { poles: [] };
    await visit(0);
    assert.equal(target('home_tower_guestbook').length, 0);
  });

  it('solo has neither', () => {
    const solo = { ...engine, mode: 'solo' };
    assert.deepEqual(homeStreetMpFeature.packVerbs('note_pole', solo), []);
    assert.equal(homeStreetMpFeature.towerGuestbookCall({ owner: 1 }, solo), null);
  });
});

describe('the site (throwaway database)', { skip }, () => {
  let r;
  before(() => { r = runGuests('book', 'tower.php'); });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('tells a visitor of the Tower\'s poles on the floors it has, its notes filtered; the house\'s stay with who may enter', () => {
    assert.deepEqual(r.poles.owner, ['1:street', '2:house', '3:tower0', '4:tower2', '7:street']);
    assert.deepEqual(r.poles.visitor, ['1:street', '3:tower0', '4:tower2', '7:street']);
    assert.deepEqual(r.poles.noTower, ['1:street', '2:house', '7:street']);
    assert.equal(r.note.body, 'What a #!@$ view <3');
  });

  it('a line a day for a login, cleaned and filtered, in that Tower\'s book alone', () => {
    assert.deepEqual([r.empty.status, r.empty.body.sign.ok, r.empty.body.pages], [200, true, []]);
    const { text } = r.first.body.pages[0];
    assert.ok(text.startsWith('Lovely tower! Back ') && [...text].length <= 140 && !/[\n‮]/.test(text), text);
    assert.deepEqual(r.refused, ['groddle_guestbook_today', 'groddle_guestbook_today', 'groddle_guestbook_level', 'groddle_guestbook_empty']);
    assert.deepEqual(r.otherTower, [201, 1, 1]);
    assert.equal(r.swear, 'What a #!@$ tower');
  });

  it('no Tower, no such player, no home, or the tutorial on either side: no book', () => {
    assert.deepEqual([r.none[0].code, ...r.none.slice(1)], ['groddle_tower_none', 'groddle_tower_none', 404, 404, null]);
    assert.deepEqual(r.tutorial, ['groddle_home_newxp_us', 'groddle_home_newxp_us', 'groddle_home_newxp']);
  });

  it('only the owner is told what is new, and only the owner\'s looking clears it', () => {
    assert.deepEqual([r.ada.card, r.ada.new, r.di.card], [{ new: 2 }, 2, { new: 0 }]);
    assert.deepEqual(r.seen, [{ new: 0 }, { new: 2 }, 400, { new: 0 }, { new: 0 }]);
    assert.deepEqual(r.own, [201, { new: 0 }]);
  });

  it('the owner removes any line, a writer their own, nobody one through another Tower; a report opens one ticket', () => {
    assert.deepEqual([r.ada.lead, r.ada.remove, r.di.lead, r.di.remove], [true, [true, true], false, [false, true]]);
    assert.deepEqual([r.remove[0], r.remove[1], ...r.remove.slice(3)], [403, 404, 200, 404, 'groddle_guestbook_today']);
    assert.deepEqual(r.report, [409, 201, { status: 'already' }, 404]);
    assert.match(r.ticket, /^Reporting a guestbook line in Zz Ada's Tower\n\nSigned by: Zz Ed \(player \d+\)[\s\S]*Why: Rude\nTower of: Zz Ada/);
  });

  it('a player the owner blocks neither reads nor writes, their other character signs nothing; a muted or suspended one neither', () => {
    assert.deepEqual(r.blocked, [...Array(5).fill('groddle_home_blocked'), 'groddle_guestbook_blocked']);
    assert.deepEqual(r.readerBlocks, [0, 1]);
    assert.equal(r.muted, 'groddle_chat_silenced');
    assert.deepEqual(r.banned, ['groddle_suspended', 0]);
  });

  it('keeps the newest hundred and calls nobody', () => {
    assert.deepEqual(r.kept, [201, 100, 100]);
    assert.equal(r.calls, 0);
  });
});

/**
 * I947 (Austin 2026-12-30): a small signpost beside the door of every place a player has, a plank to each of the
 * others; a Testers' Lab switch. What the site tells of a friend's places: tests/friend-apartment-door-1024.test.js.
 * Run: node --test tests/places-signpost-i947.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { OUTSIDE_DX, PLACE_DOORS, outsideDoor, placeList, placesSignEnabled, setPlacesSignChoice } from '../public/js/places-signpost.js?v=774a861b';
import { placesSignpostFeature as feature } from '../public/js/features/places-signpost-feature.js?v=8e2dd883';
import { existsSync, readFileSync } from 'node:fs';
import { HUNG_BOARDS, OVER_DOOR, SIGN_MARK, boardFile, markFile, overDoorLayout, signLayout } from '../public/js/places-marks.js?v=697c9138';
import { HOUSE_SPOT, layoutPlaces } from '../public/js/ui/places-map.js?v=2a68c2db';
import { WORLD_MAP } from '../public/js/map-views-data.js?v=07734585';
import { frontDoorsOf } from '../public/js/door-gnome.js?v=72c861c6';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.PIXI = fakePixi;
const APT = { kind: 'apartment', street: 'GDOBRNDMU2V2Q34', lot: 240, room: 0, label: '240 Gregarious Towers', name: '', here: false, tower: '', sprite: '' };
const TREE = { kind: 'treehouse', street: 'GTREE', lot: 1125, room: 0, label: '1125 Tii Street', name: '', here: false, tower: '', sprite: 'door_asset_treehouse_02' };
const ESTATE = { kind: 'model', street: 'GQRAM1100BLOCK1', lot: 1116, room: 1, label: '1116 Alakol Estates', name: '', here: false, tower: '', sprite: 'x' };

describe('the homes', () => {
  it('the house first, then each other place, the one you are at marked', () => {
    assert.deepEqual(placeList([TREE, APT, ESTATE], { at: 'house' }).map((p) => [p.words, p.here]), [['House', true], ['Apartment', false], ['Treehouse', false], ['Estate', false]]);
    assert.deepEqual(placeList([TREE, { ...APT, here: true }], { at: 'apartment' }).filter((p) => p.here).map((p) => p.words), ['Apartment']);
    assert.deepEqual(placeList([APT], { house: false }).map((p) => p.words), ['Apartment']);
  });

  it('several of a kind are numbered by address, and a place goes by the name it was given', () => {
    const two = { ...APT, lot: 303, room: 1, label: '303 Froughtful Villa Apartments' };
    assert.deepEqual(placeList([two, APT]).slice(1).map((p) => [p.words, p.tip]), [['Apartment 1', '240 Gregarious Towers'], ['Apartment 2', '303 Froughtful Villa Apartments']]);
    assert.equal(placeList([{ ...APT, name: 'The Den' }])[1].words, 'The Den');
  });
});

describe('the sign and the map', () => {
  it('the board grows with the homes, every outline inside it and clear of the next', () => {
    for (let n = 2; n <= 15; n += 1) {
      const { board, spots } = signLayout(n);
      assert.equal(spots.length, Math.min(n, 12));
      assert.ok(board.cols * board.rows - spots.length < board.cols || n < 4, `${n}: no empty row`);
      for (const [i, a] of spots.entries()) {
        assert.ok(Math.abs(a.x) + SIGN_MARK.w / 2 <= board.w / 2 - 6);
        for (const b of spots.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= SIGN_MARK.w || Math.abs(a.y - b.y) >= SIGN_MARK.h);
      }
      assert.ok(existsSync(new URL(`../public/${boardFile(board.id)}`, import.meta.url)));
    }
    for (const kind of ['house', 'apartment', 'treehouse', 'model', 'lot']) for (const on of ['mark', 'wall']) assert.ok(existsSync(new URL(`../public/${markFile(kind, on)}`, import.meta.url)));
  });

  it('a treehouse\'s board and the outlines over a door hold as many, in rows of six', () => {
    for (let n = 2; n <= 12; n += 1) {
      const { board, spots } = signLayout(n, HUNG_BOARDS);
      assert.equal(spots.length, n);
      assert.ok(spots.every((a) => Math.abs(a.x) + SIGN_MARK.w / 2 <= board.w / 2 - 4));
      assert.ok(existsSync(new URL(`../public/${boardFile(board.id)}`, import.meta.url)));
      const over = overDoorLayout(n);
      assert.equal(over.spots.length, n);
      assert.ok(over.w <= 137, 'no wider than the door');
      for (const [i, a] of over.spots.entries()) for (const b of over.spots.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= OVER_DOOR.h);
    }
  });

  it('#2324: a house\'s pin is at the map\'s foot, far from every region, and a Quarter house has an outline of its own', () => {
    assert.ok(HOUSE_SPOT[1] > WORLD_MAP.h - 30);
    for (const [hub, r] of Object.entries(WORLD_MAP.regions)) assert.ok(Math.hypot(r.centre[0] - HOUSE_SPOT[0], r.centre[1] - HOUSE_SPOT[1]) > 50, hub);
    assert.notEqual(markFile('lot'), markFile('house'));
  });

  it('every kind of home is at a region of the map, and no pin or name covers another', () => {
    const homes = (n) => Array.from({ length: n }, (_, i) => ({ id: i, kind: 'apartment', words: `Apartment ${i}`, tip: '240 Gregarious Towers', hub: ['76', '58', '63', '72', '98', '76', '76'][i % 7] }));
    for (const hub of ['76', '58', '63']) assert.ok(WORLD_MAP.regions[hub]);
    for (let n = 1; n <= 7; n += 1) {
      const at = layoutPlaces([{ id: 'house', kind: 'house', words: 'House', tip: 'Home street', hub: '', here: true }, ...homes(n)]);
      const boxes = at.map((p) => [p.tag.x, p.tag.y, p.tag.w, 32]);
      for (const [i, a] of at.entries()) {
        for (const b of at.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 38, `${n}: pins ${a.id} and ${b.id}`);
        for (const [x, y, w, h] of boxes.slice(i + 1)) {
          const [X, Y, W, H] = boxes[i];
          const shared = Math.max(0, Math.min(x + w, X + W) - Math.max(x, X)) * Math.max(0, Math.min(y + h, Y + H) - Math.max(y, Y));
          assert.ok(shared < (n < 5 ? 1 : 700), `${n}: names, ${shared}`);
        }
      }
    }
  });
});

const streetOf = (tsid) => JSON.parse(readFileSync(new URL(`../public/assets/streets/${tsid}.json`, import.meta.url), 'utf8'));

describe('outside (#2261)', () => {
  it('stands a few steps from a front door of yours: an estate and a Quarter lot', () => {
    for (const tsid of ['GQRAM1100BLOCK1', 'GQRMM1100BLOCK1']) {
      const s = streetOf(tsid);
      for (const d of frontDoorsOf(s)) {
        const at = outsideDoor(s, [{ kind: 'apartment', street: tsid, lot: d.lot }], d.x);
        assert.equal(at?.lot, d.lot, `${tsid} ${d.lot}`);
        assert.ok(Math.abs(at.x - d.x) > d.w / 2 && Math.abs(at.x - d.x) <= 300);
      }
    }
  });

  it('over an apartment\'s door, and hung under a treehouse\'s porch', () => {
    const hall = streetOf('GDOBRNDMU2V2Q34');
    for (const d of frontDoorsOf(hall)) {
      const l = hall.quarter.lots.find((a) => a.lot === d.lot);
      assert.deepEqual(outsideDoor(hall, [{ kind: 'apartment', street: 'GDOBRNDMU2V2Q34', lot: d.lot }], d.x), { kind: 'apartment', lot: d.lot, how: 'over', x: d.x, y: l.y - l.h - hall.bounds.t });
    }
    const trees = streetOf('GTRDW1100BLOCK1');
    assert.equal(outsideDoor(trees, [{ kind: 'treehouse', street: 'GTRDW1100BLOCK1', lot: 1105 }], 0).how, 'hung');
  });

  it('by the one of yours nearest you, never by a door that is not yours, on the side no gnome has', () => {
    const s = streetOf('GQRAM1100BLOCK1');
    const [a, b] = frontDoorsOf(s);
    const mine = [a, b].map((d) => ({ ...ESTATE, lot: d.lot }));
    assert.equal(outsideDoor(s, mine, b.x).lot, b.lot);
    assert.equal(outsideDoor(s, [mine[0]], b.x).lot, a.lot);
    assert.equal(outsideDoor(s, [APT], a.x), null);
    assert.equal(outsideDoor(s, mine, a.x).x, a.x + OUTSIDE_DX);
    assert.equal(outsideDoor(s, mine, a.x, [a.x + 110]).x, a.x - OUTSIDE_DX);
  });
});

describe('the post', () => {
  let engine;
  let went;
  let visit;
  let site;
  const saved = globalThis.document;
  const tick = (() => { let now = 0; return () => feature.onTick(16, now += 1000, engine); })();
  const post = () => engine.interactables.find((t) => t.classId === 'places_signpost');
  const door = (classId, state = {}) => {
    feature.onStreetClear();
    const sprite = new Display();
    sprite.x = 1400;
    sprite.y = 870;
    engine.interactables = [{ classId, sprite, state }];
  };

  beforeEach(() => {
    went = [];
    visit = null;
    site = [];
    setPlacesSignChoice(true);
    globalThis.document = saved;
    engine = {
      mode: 'multiplayer', started: true, PIXI: fakePixi, entityLayer: new Display(), groundY: 870, interactables: [], data: {},
      pc: { testerLab: {} },
      param: () => null,
      setData(k, v) { this.data[k] = v; },
      homeContext: () => ({ owned: true, style: 'meadow', house: null }),
      register(t) { this.interactables.push(t); return t; },
      unregister(t) { this.interactables = this.interactables.filter((x) => x !== t); t.sprite.destroy(); },
      homeTravel: (a) => went.push(a),
      save() {},
      toast() {},
      query(hook, ...a) {
        if (hook === 'placesMine') return [APT, TREE].map((p) => ({ ...p, here: engine.here === p.kind }));
        if (hook === 'homeVisitHere') return visit;
        if (hook === 'homePlacesAsk') { went.push(['ask', a[0], a[1]]); return Promise.resolve(site); }
        if (hook === 'placesTheirs') return a[0].map((r) => ({ ...r, label: `${r.lot}`, tower: '', sprite: '' }));
        if (hook === 'placeDoorGo') { went.push([a[0].kind, a[0].lot, a[0].mine === true]); return Promise.resolve(true); }
        if (hook === 'visitHome') { went.push(['visit', a[0]]); return true; }
        return null;
      },
    };
    globalThis.GRODDLE_MP_BOOT = { testerLab: { tier: 1 }, player: { id: 1, testerPoints: 500 } };
  });

  it('is off until a tester turns it on', () => {
    setPlacesSignChoice(false);
    assert.equal(placesSignEnabled(engine), false);
    door('home_door', { room: 'street' });
    tick();
    assert.equal(post(), undefined);
    assert.equal(feature.save(), undefined);
    assert.equal(placesSignEnabled({ mode: 'solo', param: (k) => (k === 'placesign' ? '1' : null) }), true);
  });

  it('tells somebody who had it on before it got small, once', () => {
    solo();
    const said = [];
    engine.toast = (words) => said.push(words);
    feature.restore({ on: true });
    assert.deepEqual(feature.save(), { on: true }, 'not told yet');
    door('home_door', { room: 'street' });
    tick();
    assert.equal(said.length, 1);
    assert.deepEqual(feature.save(), { on: true, look: 2 });
    for (const before of [feature.save(), undefined]) {
      feature.restore(before);
      if (!before) feature.placesSignpostFlag(true, engine);
      door('home_door', { room: 'street' });
      tick();
    }
    assert.equal(said.length, 1, 'not again, nor to somebody who turns it on now');
  });

  /** Click the sign, then a home in the window it opens; the homes there. */
  const press = (place) => {
    assert.deepEqual(feature.verbsFor(post()).map((v) => v.label), ['See the map']);
    assert.equal(post().firstVerb, true, 'a click opens it');
    const body = new FakeEl('body');
    const make = (tag) => Object.assign(new FakeEl(tag), { showModal() {}, close() { this.fire('close'); } });
    globalThis.document = { body, activeElement: null, createElement: make, createElementNS: (_, tag) => make(tag), querySelector: () => null };
    feature.runVerb(post(), 'places_map', engine);
    const pins = body.all().filter((e) => e.attrs['data-place']);
    const pin = pins.find((e) => e.attrs['data-place'].startsWith(place));
    assert.ok(!pin.disabled);
    pin.fire('click');
    globalThis.document = saved;
    return pins.map((e) => e.attrs['aria-label']);
  };
  const solo = () => { engine.mode = 'solo'; engine.param = (k) => (k === 'placesign' ? '1' : null); };

  it('stands outside the house and outside each other place, never in a room, and leads to the rest', () => {
    solo();
    door('home_door', { room: 'interior' });
    tick();
    assert.equal(post(), undefined, 'not inside the house');
    door('home_door', { room: 'street' });
    tick();
    assert.equal(post().label, 'Your places');
    assert.equal(post().sprite.x, 1400 + PLACE_DOORS.home_door.dx);
    assert.deepEqual(press('treehouse'), ['House. You are here', 'Go to Apartment, 240 Gregarious Towers', 'Go to Treehouse, 1125 Tii Street']);
    assert.deepEqual(went, [['treehouse', 1125, true]]);

    door('apartment_door');
    tick();
    assert.equal(post(), undefined, 'not inside the apartment');
    engine.street = streetOf(APT.street);
    door('quarter_lot');
    tick();
    engine.here = 'apartment';
    door('quarter_lot');
    tick();
    assert.deepEqual(press('house'), ['Go to House, Home street', 'Apartment. You are here', 'Go to Treehouse, 1125 Tii Street']);
    assert.equal(went.at(-1), 'teleport');
  });

  it('#2324, #2322: in front of a Vine Radio by the door, and a phone\'s [Tap] chip stands over the outlines on an apartment\'s arch', () => {
    solo();
    door('home_door', { room: 'street' });
    tick();
    assert.ok(post().sprite.zIndex > 31 && post().sprite.zIndex < 50);
    engine.street = streetOf(APT.street);
    door('quarter_lot');
    const d = engine.interactables[0];
    d.quarterLot = APT.lot;
    tick();
    const top = post().sprite.y - post().sprite._worldHitH;
    assert.ok(d.sprite.y - d.sprite._promptLift < top, 'the chip is over them');
    // The door drawn again, when its owner's name comes.
    const again = new Display();
    Object.assign(again, { x: d.sprite.x, y: d.sprite.y, _promptLift: 0 });
    d.sprite.destroy();
    d.sprite = again;
    tick();
    assert.ok(again._promptLift > 0);
    setPlacesSignChoice(false);
    engine.param = () => null;
    tick();
    assert.equal(post(), undefined);
    assert.equal(again._promptLift, 0, 'as it was, without the sign');
  });

  it('at a friend\'s, only what the site tells; none where the home names nobody', async () => {
    solo();
    visit = { owner: 7, name: 'Bess', room: 'street', floor: 0 };
    site = [{ kind: 'house', room: 0 }, { kind: 'apartment', room: 0, street: 'GDOBRNDMU2V2Q34', lot: 260 }];
    door('mp_home_apartment_door');
    tick();
    assert.deepEqual(went, [], 'nothing in a room');
    door('mp_home_door');
    tick();
    assert.deepEqual(went, [['ask', 7, 'house']]);
    assert.equal(post(), undefined, 'nothing until the site has said');
    await new Promise((r) => setTimeout(r, 1));
    tick();
    assert.equal(post().label, "Bess's places");
    assert.deepEqual(press('apartment'), ['House. You are here', 'Go to Apartment, 260']);
    assert.deepEqual(went.at(-1), ['apartment', 260, false]);

    visit = { ...visit, owner: 8, hidden: true };
    door('mp_home_door');
    tick();
    assert.equal(post(), undefined);
    assert.equal(went.filter((w) => w[0] === 'ask').length, 1, 'and the site is not asked');
  });
});

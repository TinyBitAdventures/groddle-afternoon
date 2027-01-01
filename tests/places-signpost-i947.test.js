/**
 * I947 (Austin 2026-12-30): a small signpost beside the door of every place a player has, a plank to each of the
 * others; a Testers' Lab switch. What the site tells of a friend's places: tests/friend-apartment-door-1024.test.js.
 * Run: node --test tests/places-signpost-i947.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { OUTSIDE_DX, PLACE_DOORS, PLACES_SIGN_MAX, outsideDoor, placePlanks, placesSignEnabled, setPlacesSignChoice } from '../public/js/places-signpost.js?v=ea5331ed';
import { placesSignpostFeature as feature } from '../public/js/features/places-signpost-feature.js?v=baa86200';
import { readFileSync } from 'node:fs';
import { frontDoorsOf } from '../public/js/door-gnome.js?v=0';
import { Display, fakePixi } from './fake-scene.js';

globalThis.PIXI = fakePixi;
const APT = { kind: 'apartment', street: 'GDOBRNDMU2V2Q34', lot: 240, room: 0, label: '240 Gregarious Towers', name: '', here: false, tower: '', sprite: '' };
const TREE = { kind: 'treehouse', street: 'GTREE', lot: 1125, room: 0, label: '1125 Tii Street', name: '', here: false, tower: '', sprite: 'door_asset_treehouse_02' };
const ESTATE = { kind: 'model', street: 'GQRAM1100BLOCK1', lot: 1116, room: 1, label: '1116 Alakol Estates', name: '', here: false, tower: '', sprite: 'x' };

describe('the planks', () => {
  it('one for each other place, the house first, none for the place you are in', () => {
    assert.deepEqual(placePlanks([TREE, APT, ESTATE], { at: 'house' }).map((p) => p.words), ['Apartment', 'Treehouse', 'Estate']);
    assert.deepEqual(placePlanks([TREE, { ...APT, here: true }, ESTATE], { at: 'apartment' }).map((p) => p.words), ['House', 'Treehouse', 'Estate']);
    assert.deepEqual(placePlanks([], { at: 'house' }), []);
  });

  it('several of a kind are numbered by address, and a place goes by the name it was given', () => {
    const two = { ...APT, lot: 303, room: 1, label: '303 Froughtful Villa Apartments' };
    assert.deepEqual(placePlanks([two, APT]).map((p) => [p.words, p.tip]), [['Apartment 1', '240 Gregarious Towers'], ['Apartment 2', '303 Froughtful Villa Apartments']]);
    assert.deepEqual(placePlanks([{ ...APT, here: true }, two], { at: 'apartment' }).map((p) => p.words), ['House', 'Apartment 2']);
    assert.equal(placePlanks([{ ...APT, name: 'The Den' }])[0].words, 'The Den');
    assert.ok(placePlanks([{ ...APT, name: 'A very long name for a flat' }])[0].words.length <= 18);
    assert.equal(placePlanks(Array.from({ length: 9 }, (_, i) => ({ ...ESTATE, lot: i }))).length, PLACES_SIGN_MAX);
  });
});

const streetOf = (tsid) => JSON.parse(readFileSync(new URL(`../public/assets/streets/${tsid}.json`, import.meta.url), 'utf8'));

describe('outside (#2261)', () => {
  it('stands a few steps from a front door of yours: a hallway, an estate and a Quarter lot', () => {
    for (const tsid of ['GDOBRNDMU2V2Q34', 'GQRAM1100BLOCK1', 'GQRMM1100BLOCK1']) {
      const s = streetOf(tsid);
      for (const d of frontDoorsOf(s)) {
        const at = outsideDoor(s, [{ kind: 'apartment', street: tsid, lot: d.lot }], d.x);
        assert.equal(at?.lot, d.lot, `${tsid} ${d.lot}`);
        assert.ok(Math.abs(at.x - d.x) > d.w / 2 && Math.abs(at.x - d.x) <= 300);
      }
    }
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
    assert.equal(post().sprite.signBoards.length, 2);
    const verbs = feature.verbsFor(post());
    assert.deepEqual(verbs.map((v) => v.label), ['Go to Apartment', 'Go to Treehouse']);
    assert.deepEqual(post().sprite.signBoards.map((b) => b.verbId), verbs.map((v) => v.id), 'a click on a plank is that plank');
    feature.runVerb(post(), verbs[1].id, engine);
    assert.deepEqual(went, [['treehouse', 1125, true]]);

    door('apartment_door');
    tick();
    assert.equal(post(), undefined, 'not inside the apartment');
    engine.street = streetOf(APT.street);
    door('quarter_lot');
    tick();
    assert.deepEqual(feature.verbsFor(post()).map((v) => v.label), ['Go to House', 'Go to Treehouse']);
    feature.runVerb(post(), 'house', engine);
    assert.equal(went.at(-1), 'teleport');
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
    assert.deepEqual(feature.verbsFor(post()).map((v) => v.label), ['Go to Apartment']);
    feature.runVerb(post(), feature.verbsFor(post())[0].id, engine);
    assert.deepEqual(went.at(-1), ['apartment', 260, false]);

    visit = { ...visit, owner: 8, hidden: true };
    door('mp_home_door');
    tick();
    assert.equal(post(), undefined);
    assert.equal(went.filter((w) => w[0] === 'ask').length, 1, 'and the site is not asked');
  });
});

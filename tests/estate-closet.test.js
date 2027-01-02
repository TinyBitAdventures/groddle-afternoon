/**
 * An estate's built-in storage closet (Austin 2026-12-28; js/estate-closet.js): Glitch's own cabinet behind the yard's
 * double doors, one in every owned model home, that can be opened and filled and never moved, taken, sold or copied.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import * as D from '../public/js/home-decor.js?v=9f15b655';
import { ESTATE_CLOSET_CLASS, ESTATE_CLOSET_TEXT, isEstateCloset } from '../public/js/estate-closet.js?v=9be9b798';
import { CABINETS, movesLoose } from '../public/js/home-storage.js?v=f7a77faa';
import { OLD_CABINETS } from '../public/js/old-house-storage-data.js?v=fa3e6097';
import { keepModelHome } from '../public/js/model-home-rooms.js?v=417b734e';
import { buybackRoom } from '../public/js/home-buyback.js?v=24c16272';
import { boxSelect, pickable } from '../public/js/home-steward.js?v=2d05c406';
import { isOneClick } from '../public/js/world-context-menu.js?v=461badc8';
import { homesFeature } from '../public/js/features/homes-feature.js?v=cc17fc24';
import { modelHomeCloset, modelHomeFeature } from '../public/js/features/model-home-feature.js?v=7e9a6018';

const root = join(import.meta.dirname, '..');
const json = (rel) => JSON.parse(readFileSync(join(root, 'public', rel), 'utf8'));
const LAYOUTS = ['alakol-large', 'alakol-medium'];
const files = Object.fromEntries(LAYOUTS.map((l) => [l, json(`assets/home-interiors/${l}.json`)]));
const closets = (state) => state.placed.filter(isEstateCloset);
const APPLES = [{ classTsid: 'apple', count: 7 }];

describe('before its rooms are known', () => {
  it('a home waits: none is made up, and one it has is kept with what it holds', () => {
    assert.equal(closets(D.createModelHomeDecorState('alakol-large')).length, 0);
    const had = D.createModelHomeDecorState('alakol-large', { placed: [{ id: 3, classTsid: ESTATE_CLOSET_CLASS, x: 3689, y: 1316, contents: APPLES }], nextId: 4 });
    assert.equal(closets(had)[0].contents[0].count, 7);
  });
});

describe('the closet', () => {
  before(() => { for (const l of LAYOUTS) assert.ok(keepModelHome(l, files[l])); });

  it('has the slots of Glitch\'s cabinet there, and no place to put things on top', () => {
    const d = OLD_CABINETS.bag_cabinet_alakol_4_4;
    assert.deepEqual({ ...CABINETS[ESTATE_CLOSET_CLASS] }, { cols: d.cols, rows: d.rows, rowsDisplay: d.rowsDisplay });
    assert.equal(D.surfaceHeight(ESTATE_CLOSET_CLASS), 0);
    assert.ok(isOneClick({ classId: 'home_storage', state: { itemClass: ESTATE_CLOSET_CLASS } }) && isOneClick({ classId: 'model_home_closet' }), 'one click opens it');
    assert.equal(movesLoose({ classTsid: ESTATE_CLOSET_CLASS }), false);
  });

  for (const layout of LAYOUTS) {
    it(`${layout}: one, at the show home's own doors, however often it is loaded`, () => {
      const { closet } = files[layout].home;
      let state = D.createModelHomeDecorState(layout);
      assert.deepEqual(closets(state).map(({ x, y }) => ({ x, y })), [closet]);
      const { id } = closets(state)[0];
      D.setModelHomeLayout(state, layout);
      state = D.createModelHomeDecorState(layout, JSON.parse(JSON.stringify(state)));
      assert.deepEqual(closets(state).map((r) => [r.id, r.x, r.y]), [[id, closet.x, closet.y]]);
      assert.ok(state.nextId > id);
      // One saved somewhere else, or twice, is one again, with what was in it.
      const odd = D.createModelHomeDecorState(layout, { placed: [{ id: 5, classTsid: ESTATE_CLOSET_CLASS, x: 9, y: 9 }, { id: 8, classTsid: ESTATE_CLOSET_CLASS, x: 50, y: 60, contents: APPLES }], nextId: 9 });
      assert.deepEqual(closets(odd).map((r) => [r.id, r.x, r.y, r.contents[0].count]), [[8, closet.x, closet.y, 7]]);
    });
  }

  it('stands beside furniture that was already there', () => {
    const state = D.createModelHomeDecorState('alakol-large', { placed: [{ id: 4, classTsid: 'furniture_chair', x: 3700, y: 400, plat: 'chair' }], nextId: 5 });
    assert.deepEqual(state.placed.map((r) => [r.id, r.classTsid]), [[4, 'furniture_chair'], [5, ESTATE_CLOSET_CLASS]]);
  });

  it('can\'t be moved, turned, restacked, picked up or picked with others', () => {
    const state = D.createModelHomeDecorState('alakol-large');
    const [row] = closets(state);
    const was = JSON.stringify(state);
    for (const res of [D.moveFurniture(state, row.id, { x: 3000, y: 900 }), D.flipFurniture(state, row.id), D.restackFurniture(state, row.id), D.pickUpFurniture(state, row.id)]) {
      assert.equal(res.ok, false);
      assert.equal(res.msg, ESTATE_CLOSET_TEXT.fixed);
    }
    assert.equal(JSON.stringify(state), was);
    assert.equal(pickable(row), false);
    assert.deepEqual(boxSelect(state, { x: 0, y: 0 }, { x: 4500, y: 1400 }), []);
  });

  it('is never in the Furniture tab, in a save made by hand either, and never placed from one', () => {
    const state = D.createHomeDecorState({ storage: { [ESTATE_CLOSET_CLASS]: 3, furniture_chair: 1 } });
    assert.deepEqual(state.storage, { furniture_chair: 1 });
    assert.ok(!D.listPlaceable(state, {}).some((r) => isEstateCloset(r)));
    assert.equal(D.placeFurniture(state, {}, ESTATE_CLOSET_CLASS).ok, false);
    assert.equal(closets(D.createHomeDecorState()).length, 0, 'and no other home has one');
  });

  it('a home given up packs what was in it, and no closet comes with it', () => {
    const boxes = [];
    const e = { setData() {}, save() {}, toast() {}, param: () => null, streetSlot: () => ({}), homeContext: () => ({ owned: true }), droppedItems: { streets: {} }, query: (h, spec) => { if (h !== 'movingBoxPack') return null; if (!spec.dryRun) boxes.push(spec.stacks); return [{ items: spec.stacks }]; } };
    homesFeature.restore({ modelRooms: { 1: { layout: 'alakol-large', placed: [], nextId: 1 } } }, e);
    const { decor } = homesFeature._state().roomParts('model', 1);
    const [row] = closets(decor);
    row.contents = Array.from({ length: 32 }, (_, i) => (i === 4 ? { classTsid: 'apple', count: 7 } : null));
    const res = homesFeature.homeModelGiveBack(e, { room: 1 });
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal(res.pieces, 0);
    assert.deepEqual(boxes.map((b) => b.map((s) => [s.classTsid, s.count])), [[['apple', 7]]]);
    assert.ok(!homesFeature._state().houseDecor.storage?.[ESTATE_CLOSET_CLASS]);
    assert.deepEqual(homesFeature.save().modelRooms, {});
    assert.deepEqual(buybackRoom({ placed: [row] }).pieces, [], 'nor does a quick rebuy look for it');
  });

  it('the model homes with those doors can be asked about them, where they are drawn', () => {
    const index = ['GHV38BSD7G32CMQ', 'GHV3O6D3AG32NTH', 'GIF1737DK0526F5', 'GIFCH1JF8K42GUU'];
    for (const tsid of index) {
      const at = modelHomeCloset(json(`assets/streets/${tsid}.json`));
      assert.ok(at?.w > 200 && at.h > 240, tsid);
    }
    const large = modelHomeCloset(json('assets/streets/GHV38BSD7G32CMQ.json'));
    assert.deepEqual([Math.round(large.x), Math.round(large.y)], [files['alakol-large'].home.closet.x, files['alakol-large'].home.closet.y]);
    assert.equal(modelHomeCloset({ tsid: 'GHV38BSD7G32CMQX', layers: [] }), null);
    assert.equal(large.display, undefined, 'its own closet');
  });

  it('every other show home\'s cabinet says it is only for show (Austin 2027-01-01, #2298)', () => {
    for (const tsid of ['GCR16D52TSL1BSH', 'GA5BHS0TKEB2L5R', 'GLI11DPLDT71MD4', 'GLI1219QFT7184O', 'GLI125HTFT71C3R']) {
      const at = modelHomeCloset(json(`assets/streets/${tsid}.json`));
      assert.ok(at?.display === true && at.w > 90 && at.h > 90, tsid);
    }
    assert.equal(modelHomeCloset(json('assets/streets/GM5NOWMODEL0001.json')).display, undefined, 'a winter home has the closet');
    const said = [];
    const look = (state) => modelHomeFeature.runVerb({ classId: 'model_home_closet', state }, 'closet_look', { toast: (t) => said.push(t) });
    assert.ok(look({ display: true }) && look({}));
    assert.deepEqual(said, [ESTATE_CLOSET_TEXT.display, ESTATE_CLOSET_TEXT.show]);
  });
});

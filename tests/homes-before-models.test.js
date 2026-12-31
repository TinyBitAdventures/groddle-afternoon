/**
 * Own a model home, lane 5: the homes players have (house, tower, apartment, Bog apartment, treehouse) answer
 * exactly as they did before home-decor.js and home-cultivation.js learned a model home's rooms and gardens. The
 * answers of a broad sample of pieces and points are kept as one hash per home and thing
 * (tests/fixtures/homes-before-models.json, written on 2026-12-26 before the first edit).
 *
 * A deliberate change to those homes (a new piece's size, a moved door) changes them: look at which keys the
 * failure names, and write the file again with UPDATE_HOMES_BEFORE_MODELS=1.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import * as D from '../public/js/home-decor.js?v=a0e444d4';
import * as C from '../public/js/home-cultivation.js?v=78d2e3e0';
import { FURNITURE_CATALOG } from '../public/js/homes-catalog.js?v=b0793a8f';
import { classUpgrades } from '../public/js/furniture-upgrades.js?v=16a6c0b7';
import { apartmentDecorSeed } from '../public/js/apartment.js?v=1b6b2718';
import { treehouseDecorSeed } from '../public/js/treehouse.js?v=0433847c';

const FILE = join(import.meta.dirname, 'fixtures', 'homes-before-models.json');
const got = {};
const hash = (value) => createHash('sha1').update(JSON.stringify(value) ?? 'undefined').digest('hex').slice(0, 16);

/** A small fixed random (mulberry32), so every run asks the same. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EXTRA = ['trophy_gem', 'furniture_house_radio', 'furniture_light_switch', 'bag_furniture_refrigerator', 'glitchmas_tree', 'bag_cabinet_treehouse_3_3', 'bag_trophycase_treehouse', 'library_furniture_lamp'].filter((c) => D.isFurniture(c));
const CLASSES = [...Object.keys(FURNITURE_CATALOG), ...EXTRA];
/** Two styles a class, besides its plain one: the first and the middle of its upgrades. */
const styles = (cls) => {
  const ids = Object.keys(classUpgrades(cls)?.upgrades || {});
  return ['', ...new Set([ids[0], ids[Math.floor(ids.length / 2)]].filter(Boolean))];
};

const apt = (extra = {}) => ({ ...apartmentDecorSeed(), ...extra });
const BOG_FIXTURES = { twin: { exit: 'ladder' } };
const HOMES = {
  ground: [{ yardDoor: true, wallSegments: 7 }, null],
  upper: [{ wallSegments: 10 }, null],
  tower: [{ layout: 'tower' }, null],
  apartment: [apt(), { bogStyle: false }],
  hall: [{ place: 'hall', wallSegments: 9 }, null],
  treehouse: [treehouseDecorSeed(), null],
  ...Object.fromEntries(D.BOG_APARTMENT_LAYOUTS.map((l) => [`bog-${l}`, [apt({ bogLayout: l }), null]])),
  'bog-fixtures': [apt({ bogLayout: 'twin', bogFixtures: BOG_FIXTURES }), null],
  // The scene's own word for a Bog apartment whose save has no layout yet.
  'bog-told': [apt(), { bogStyle: 'grand' }],
};
const XS = [null, -60, 90, 155, 330, 480, 641, 800, 955, 1130, 1420];
const YS = [null, 60, 230, 380, 520, 575, 600, 622, 660, 840];

function furnished(seed, opts, n, r) {
  const state = D.normalizeHomeDecorState({ ...seed, starterKit: true }, opts);
  const log = [];
  for (let i = 0; i < n; i += 1) {
    const cls = CLASSES[Math.floor(r() * CLASSES.length)];
    const list = styles(cls);
    const upgradeId = list[Math.floor(r() * list.length)];
    state.storage[cls] = 1;
    if (upgradeId) state.styles = { ...(state.styles || {}), [cls]: [{ upgradeId }] };
    const at = { x: Math.round(-40 + r() * 1500), y: Math.round(100 + r() * 800), ...(opts?.bogStyle !== undefined ? { bogStyle: opts.bogStyle } : {}) };
    log.push(D.placeFurniture(state, {}, cls, at, { facingRight: r() > 0.5 }));
  }
  return { state, log };
}

describe('the homes players have, before and after model homes', () => {
  it('lines: where each piece rests in a house', () => {
    got.restY = hash(CLASSES.flatMap((c) => styles(c).flatMap((u) => [...['bookshelf', 'chair', 'rug', 'front', 'none'].map((s) => D.restY(c, s, u)), D.floorRestY(c, u), D.surfaceHeight(c, u), D.extraSurfaceLines(c, u), D.shelfLines(c, u), D.hearthLedgeLines(c, u), D.piecePlatRows(c, u), D.pieceBarrierRows(c, u), D.foregroundFrontY(c, u), ...YS.map((y) => [D.standSetAt(c, y, u), D.nearestStandSet(c, y, u)])])));
  });

  for (const [name, [seed, opts]] of Object.entries(HOMES)) {
    it(`${name}: bounds, snaps, a furnished room`, () => {
      const told = opts?.bogStyle ?? null;
      const empty = D.normalizeHomeDecorState({ ...seed, starterKit: true }, opts);
      got[`${name}/empty`] = hash(empty);
      got[`${name}/bounds`] = hash([D.interiorBounds(empty), D.interiorWidth(empty), D.wallSlots(empty), D.switchSideWalls(empty), D.doorCrestWall(empty), D.placementRoom(empty, told), ...XS.flatMap((x) => YS.map((y) => D.placementRoom(empty, told, { x, y }))), ...CLASSES.map((c) => [D.placementSpan(empty, c, null, told), D.placementSpan(empty, c, 'chair', told, { x: 700, y: 600 })])]);
      for (const cls of CLASSES) {
        got[`${name}/snap/${cls}`] = hash(styles(cls).flatMap((u) => XS.flatMap((x) => YS.map((y) => D.snapPlacement(empty, cls, { x, y, bogStyle: told }, null, u)))));
      }
      const r = rng(name.length * 977 + 5);
      const { state, log } = furnished(seed, opts, 60, r);
      got[`${name}/placed`] = hash([log, state]);
      const o = { bogStyle: told };
      const lines = () => [D.furniturePlatforms(state, 100, o), D.furnitureBarriers(state, 100, 620, o), D.renderOrder(state).map((row) => row.id)];
      got[`${name}/lines`] = hash(lines());
      got[`${name}/surfaces`] = hash(XS.flatMap((x) => YS.flatMap((y) => [D.stackSurfaceAt(state, x, y, o), D.stackSurfaceAt(state, x, y, { ...o, floorBands: true, wallPieces: false }), D.dropSurfaceAt(state, x, y), D.surfaceUnder(state, x)])));
      const did = [];
      for (let i = 0; i < 120; i += 1) {
        const row = state.placed[Math.floor(r() * state.placed.length)];
        const what = Math.floor(r() * 6);
        const at = { x: Math.round(-40 + r() * 1500), ...(r() > 0.3 ? { y: Math.round(100 + r() * 800) } : {}), ...o };
        if (what < 3) did.push(D.moveFurniture(state, row.id, at));
        else if (what === 3) did.push(D.toggleForegroundFurniture(state, row.id, null, o));
        else if (what === 4) did.push(D.angleFurniture(state, row.id, null, o));
        else did.push(D.flipFurniture(state, row.id), D.toggleSnapFrameOrientation(state, row.id, null, o));
      }
      got[`${name}/moved`] = hash([did, state, lines()]);
      const stacks = Array.from({ length: 80 }, () => ({ classTsid: r() > 0.5 ? 'apple' : 'bag_gift_box', x: Math.round(100 + r() * 1400), y: Math.round(200 + r() * 640), ...(r() > 0.6 ? { on: 1 + Math.floor(r() * 70) } : {}), ...(r() > 0.8 ? { band: 'front' } : {}) }));
      got[`${name}/stacks`] = hash([D.settleStacks(state, stacks, 100, 0), stacks]);
      const again = D.normalizeHomeDecorState(JSON.parse(JSON.stringify(state)), opts);
      got[`${name}/loaded`] = hash(again);
      const old = JSON.parse(JSON.stringify({ ...state, geo: 1 }));
      for (const row of old.placed) { row.x += 37; row.y -= 21; delete row.plat; }
      got[`${name}/old-save`] = hash(D.normalizeHomeDecorState(old, opts));
      got[`${name}/looks`] = hash([D.setHomeTexture(state, 'wall', D.listTextures('wall', { place: state.place })[3]?.key), D.setHomeFrameStyle(state, 'andra', { labTier: 5 }), D.quoteInteriorExpansion(state, { wall_segment: 1 }), D.expandInterior(state, { wall_segment: 1 }), D.quoteInteriorUnexpand(state), D.unexpandInterior(state, {}), state]);
    });
  }

  const YARDS = {
    street: () => C.createCultivationState({ yardRight: 2 }),
    back: () => C.createBackYardState({ yardLeft: 4 }),
    balcony: () => C.createBalconyState(),
    tree: () => C.createTreeYardState(),
    cellar: () => C.createBogCellarState(),
    unknown: () => C.normalizeCultivationState({ yard: 'elsewhere' }),
  };
  for (const [name, make] of Object.entries(YARDS)) {
    it(`${name} yard: spots, states, prices`, () => {
      const r = rng(name.length * 31 + 7);
      const fresh = make();
      const protos = C.listCultivationClasses().map((d) => d.protoClass);
      const rxs = Array.from({ length: 180 }, (_, i) => -1800 + i * 23);
      got[`${name}-yard/fresh`] = hash([fresh, C.homeStreetLayout(fresh), C.yardSegments(fresh), C.cultivationSpans(fresh)]);
      got[`${name}-yard/checks`] = hash(protos.flatMap((p) => rxs.map((x) => C.placementCheck(fresh, p, x))));
      got[`${name}-yard/shop`] = hash([C.cultivationChoices(fresh, { level: 20, imagination: 5000 }), protos.map((p) => C.cultivationCost(fresh, p)), C.quoteYardExpansion(fresh, { imagination: 1e6 }, 'left'), ['rock', 'mailbox', 'dispatcher', 'radio'].map((id) => C.fixtureRx(fresh, id, { at: { mailboxX: 900 } }))]);
      const st = make();
      const pc = { level: 60, imagination: 1e9 };
      const did = [];
      for (let i = 0; i < 90; i += 1) {
        const rx = Math.round(-1700 + r() * 4200);
        const id = 1 + Math.floor(r() * 24);
        const what = Math.floor(r() * 8);
        const opts = { now: 1000 + i, rng: r };
        if (what < 4) did.push(C.cultivate(st, pc, protos[Math.floor(r() * protos.length)], C.nearestFreeRx(st, 'proto_patch', rx) ?? rx, opts));
        else if (what === 4) did.push(C.nudgeCultivation(st, id, rx, ['nudgery_1']));
        else if (what === 5) did.push(C.depleteCultivation(st, id, { wotd: r() > 0.7 }));
        else if (what === 6) did.push(C.restoreCultivation(st, id, opts));
        else did.push(C.addWear(st, id, 5));
      }
      got[`${name}-yard/used`] = hash([did, pc, st, st.items.map((it) => [C.restoreJobId(it, st), C.restoreJobId(it, { ...st, homeRoom: 2 }), C.maxWear(it), C.removeDropTable(it)])]);
      st.gardens = Object.fromEntries(st.items.map((it) => [it.id, { plots: { '1-1': { crop: 'potato' } } }]));
      got[`${name}-yard/loaded`] = hash(C.normalizeCultivationState(JSON.parse(JSON.stringify(st))));
      got[`${name}-yard/fixtures`] = hash([C.putAwayDispatcher(st), C.putOutDispatcher(st), C.putOutRadio(st), C.setRadioState(st, { pick: 'x' }), C.putAwayRadio(st), C.expandYard(st, pc, 'left'), C.removeCultivation(st, st.items[0]?.id), st]);
    });
  }

  it('every answer is what it was', () => {
    if (process.env.UPDATE_HOMES_BEFORE_MODELS === '1' || !existsSync(FILE)) writeFileSync(FILE, `${JSON.stringify(got, null, 1)}\n`);
    const was = JSON.parse(readFileSync(FILE, 'utf8'));
    assert.deepEqual(Object.keys(got).filter((k) => got[k] !== was[k]), []);
    assert.equal(Object.keys(got).length, Object.keys(was).length);
  });
});

/**
 * Lane annexroof (Austin 2026-12-11, previewing the Library: the Library Annex's roof walkable, the way I367 made
 * the Quarter house roofs walkable; ours, inventions hall-library-annex-roof). The Forest and Meadow Annexes stand
 * roof lines that follow their art (read off its alpha by tools/hall-library-art/roofs.py, as
 * tools/lot-house-roofs/measure.py reads the Quarter houses), one-way from below like Glitch's house roofs; the
 * build stage's timber frame stands its rafters' line and its scaffold's walkway plank (the way up). They are in
 * the hall street's lines only while the Annex (or the stage) stands.
 * Checks, on every hall street at its Bookcase spot: the lines inside the art, walkable (no wall-steep segment)
 * and joined; a max-skill jump from the street lands on the roof (the stage: on its plank, and from the plank on
 * its rafters); the jump sweep (tests/jump-sweep.js, #1163) finds no trap and every line walks off to the street;
 * the Annex's door and the Bookcase are still used from the ground.
 * Run: node --test tests/hall-library-annex-roof.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Display, fakePixi } from './fake-scene.js';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { HALL_BOOK_PLACES } from '../public/js/group-hall-books.js?v=f91e741a';
import { floorYAt, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { LIBRARY_ANNEX, LIBRARY_ANNEX_ROOFS, LIBRARY_ROOF_PREFIX, libraryAnnexBaseY, libraryAnnexFor, libraryAnnexRoofLines, libraryAnnexX } from '../public/js/group-hall-library.js?v=170a4761';
import { isSolidFromBelow, isStandable, isSteepSide, platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { roofUnder } from '../public/js/rooftop.js?v=b2264ed0';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=91deacc2';
import { demoAccount, hallBooksFeature } from '../public/js/features/hall-books-feature.js?v=960e4f90';
import { hallLibraryFeature as L } from '../public/js/features/hall-library-feature.js?v=ff4652ea';
import { jumpChain, lineYAt, strandedRuns, sweepJumps, walk } from './jump-sweep.js';

setHallFeatures(true);
globalThis.PIXI = fakePixi;
const root = join(import.meta.dirname, '..');
const readStreet = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const JOBS = Object.keys(HALL_STREET_JOBS).filter((j) => HALL_BOOK_PLACES[j]);
const MULTS = [1, 1.2, 1.4, 1.6, 1.8];
const LOOKS = ['forest', 'meadow', 'stage'];

/** A hall street as the game stands it with `state`'s Annex (or stage) at its Bookcase spot (hall-library-feature drawStreet). */
function hallScene(job, state) {
  const street = readStreet(HALL_STREET_JOBS[job].tsid);
  const B = street.bounds;
  const base = platformsScreen(street);
  const place = HALL_BOOK_PLACES[job].bookcase;
  const look = libraryAnnexFor(job, state);
  const x = libraryAnnexX(place.x - B.l);
  const y = libraryAnnexBaseY(base, x, place.y - B.t, look.w);
  const roofs = libraryAnnexRoofLines(look, { x, y });
  return { look, x, y, base, roofs, scene: { platforms: [...base, ...roofs], barriers: street.barriers || [], bounds: B } };
}
const lineAt = (lines, { x, y }) => lines.find((p) => { const ly = lineYAt(p, x); return ly != null && Math.abs(ly - y) <= 3; }) || null;
const floorY = (base, x) => Math.max(...base.map((p) => lineYAt(p, x)).filter((v) => v != null));

describe('the Annex roofs follow their art (js/group-hall-library.js LIBRARY_ANNEX_ROOFS)', () => {
  it('the table is the art\'s (tools/hall-library-art/roofs.py --check)', () => {
    const out = execFileSync('python3', ['-I', join(root, 'tools/hall-library-art/roofs.py'), '--check'], { encoding: 'utf8' });
    assert.match(out, /3 Annex roofs match the art/);
  });

  for (const key of LOOKS) {
    it(`${key}: inside its art, one-way from below, walkable, joined from eave over the ridge to eave`, () => {
      const look = LIBRARY_ANNEX[key];
      const [X, Y] = [1000, 800];
      const lines = libraryAnnexRoofLines(look, { x: X, y: Y });
      const top = Y - look.h + look.foot;
      assert.ok(lines.length >= 2, `${key}: ${lines.length} lines`);
      for (const l of lines) {
        assert.ok(l.id.startsWith(LIBRARY_ROOF_PREFIX), l.id);
        for (const [x, y] of [[l.x1, l.y1], [l.x2, l.y2]]) assert.ok(x >= X - look.w / 2 && x <= X + look.w / 2 && y >= top && y < Y, `${key} ${l.id} inside the art`);
        assert.ok(l.x1 < l.x2, `${key} ${l.id} runs left to right`);
        assert.ok(isStandable(l) && !isSolidFromBelow(l) && l.pc_perm === -1 && l.item_perm === 0 && l.reachOpen === true, `${key} ${l.id}: a floor jumped up through from below, players only, never in the way of a reach`);
        assert.equal(isSteepSide(l), false, `${key} ${l.id}: no wall`);
      }
      const roof = lines.filter((l) => l.roof);
      for (let i = 1; i < roof.length; i += 1) assert.deepEqual([roof[i].x1, roof[i].y1], [roof[i - 1].x2, roof[i - 1].y2], `${key}: segments ${i - 1} and ${i} joined`);
      assert.ok(roof.every((l) => l.y1 < Y - look.h / 2 + 10 && l.y2 < Y - look.h / 2 + 10), `${key}: the roof in the art's top half`);
      // Job 31's angled Meadow ridge runs back at 0.19 of the art's height (its finial's stand is the tallest).
      assert.ok(Math.min(...roof.map((l) => Math.min(l.y1, l.y2))) <= top + 0.2 * look.h, `${key}: climbs to the ridge`);
      // The angled stage's left scaffold post stands outside its eave (the tie beam's end, 0.038 of the width in).
      const inset = key === 'stage' ? 0.05 * look.w : 2;
      assert.ok(roof[0].x1 <= X - look.w / 2 + inset && roof.at(-1).x2 >= X + look.w / 2 - 2, `${key}: from eave to eave`);
    });
  }

  it('the stage\'s walkway plank is a floor of its own under the rafters; the Annexes have only their roof', () => {
    assert.deepEqual(Object.keys(LIBRARY_ANNEX_ROOFS).sort(), LOOKS);
    for (const key of ['forest', 'meadow']) assert.equal(LIBRARY_ANNEX_ROOFS[key].length, 1, key);
    const plank = libraryAnnexRoofLines(LIBRARY_ANNEX.stage, { x: 0, y: 800 }).filter((l) => !l.roof);
    assert.equal(plank.length, 1);
    assert.equal(plank[0].y1, plank[0].y2, 'level');
    assert.ok(800 - plank[0].y1 > 80 && 800 - plank[0].y1 < 120, 'about a hop over the street');
    assert.deepEqual(libraryAnnexRoofLines(null, { x: 0, y: 0 }), [], 'nothing standing: no lines');
  });
});

describe('getting up and getting down, on every hall street (R81)', () => {
  for (const job of JOBS) {
    for (const state of ['built', 'build']) {
      it(`${job} ${state}: a max-skill jump from the street lands on the ${state === 'built' ? 'Annex\'s roof' : 'stage (its plank, and from it the rafters)'}`, () => {
        const { look, x, base, roofs, scene } = hallScene(job, state);
        const roof = roofs.filter((l) => l.roof);
        const lands = (starts, want) => {
          for (const start of starts) {
            for (const dir of [-1, 0, 1]) {
              for (const jumps of [1, 2, 3]) {
                const r = jumpChain(scene, { start, dir, mult: 1.8, jumps, stopOnLand: true });
                if (r.end.onGround && want.includes(lineAt(scene.platforms, r.end))) return r;
              }
            }
          }
          return null;
        };
        const street = [];
        for (let dx = -look.w / 2 - 160; dx <= look.w / 2 + 160; dx += 20) street.push({ x: x + dx, y: floorY(base, x + dx) });
        if (state === 'built') {
          assert.ok(lands(street, roof), `${job}: no jump from the street lands on the Annex's roof`);
        } else {
          const plank = roofs.filter((l) => !l.roof);
          const on = lands(street, plank);
          assert.ok(on, `${job}: no jump from the street lands on the stage's plank`);
          const along = [];
          for (let px = plank[0].x1 + 10; px < plank[0].x2; px += 20) along.push({ x: px, y: plank[0].y1 });
          assert.ok(lands(along, roof), `${job}: no jump from the plank lands on the rafters`);
        }
      });

      it(`${job} ${state}: the sweep finds no trap, and every line walks off to the street both ways`, () => {
        const { look, x, base, roofs, scene } = hallScene(job, state);
        const W = scene.bounds.r - scene.bounds.l;
        const starts = [];
        for (const k of [-0.7, -0.4, -0.15, 0, 0.15, 0.4, 0.7]) starts.push({ x: x + k * look.w, y: floorY(base, x + k * look.w) });
        for (const r of roofs) starts.push({ x: (r.x1 + r.x2) / 2, y: (r.y1 + r.y2) / 2 });
        const runs = sweepJumps(scene, { starts, mults: MULTS });
        assert.deepEqual(strandedRuns(scene, runs).map((r) => [r.start, r.dir, r.mult, r.end]), [], 'runs that ended under every floor');
        assert.deepEqual(runs.filter((r) => r.end.x < 0 || r.end.x > W).map((r) => [r.start, r.end]), [], 'runs that left the street past its ends');
        const stuck = [];
        for (const r of roofs) {
          for (const dir of [-1, 1]) {
            const end = walk(scene, { start: { x: (r.x1 + r.x2) / 2, y: (r.y1 + r.y2) / 2 }, dir, frames: 400, buff: NORMAL_BUFF });
            const on = lineAt(scene.platforms, end);
            if (!end.onGround || !on || !base.includes(on)) stuck.push(`${r.id} ${dir}: ${JSON.stringify(end)}`);
          }
        }
        assert.deepEqual(stuck, [], 'lines a player cannot walk off to the street');
      });
    }
  }

  it('standing on the Annex counts as a roof (js/rooftop.js: stargazing, the jump off); the stage\'s plank does not', () => {
    const { roofs } = hallScene('692', 'build');
    const [ridge, plank] = [roofs.find((l) => l.roof), roofs.find((l) => !l.roof)];
    assert.ok(roofUnder(roofs, { x: (ridge.x1 + ridge.x2) / 2, y: (ridge.y1 + ridge.y2) / 2, onGround: true }));
    assert.equal(roofUnder(roofs, { x: (plank.x1 + plank.x2) / 2, y: plank.y1, onGround: true }), null);
  });
});

describe('the lines are in the hall street\'s lines only while the Annex stands (features/hall-library-feature.js)', () => {
  const job = '692';
  const STREET = { tsid: HALL_STREET_JOBS[job].tsid, bounds: readStreet(HALL_STREET_JOBS[job].tsid).bounds };
  let state = null;
  const targets = [];
  const data = {};
  const base = platformsScreen(readStreet(STREET.tsid));
  const engine = {
    mode: 'multiplayer',
    streetTsid: STREET.tsid,
    inv: {},
    platforms: [...base],
    PIXI: fakePixi,
    entityLayer: new Display(),
    data,
    setData: (k, v) => { data[k] = v; },
    toast() {},
    transientInstance: () => false,
    register: (t) => { targets.push(t); return t; },
    unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
    query(hook, ...args) {
      if (hook === 'groupHallLibrary') return state;
      if (hook === 'hallBooksAccount') return demoAccount({ groupName: 'Zebra Club' });
      if (hook === 'hallBookcaseHidden') return L.hallBookcaseHidden(args[0], engine);
      if (hook === 'groupHallOwner') return { owned: true, group: { id: 1, name: 'Zebra Club' } };
      if (hook === 'realtimeClient') return { me: { id: 1 }, state: 'online', on() {} };
      return null;
    },
  };
  const ours = () => engine.platforms.filter((p) => String(p.id).startsWith(LIBRARY_ROOF_PREFIX));
  let now = 0;
  const tick = () => { now += 2000; L.onTick(16, now, engine); hallBooksFeature.onTick(16, now, engine); };

  it('not started: none; the stage: its rafters and plank; built: the Annex\'s roof on its art; gone again: none', () => {
    L._reset();
    hallBooksFeature._reset();
    hallBooksFeature._setAccount(demoAccount({ groupName: 'Zebra Club' }));
    hallBooksFeature.onStreetEnter(STREET, engine);
    L.onStreetEnter(STREET, engine);
    assert.deepEqual(ours(), [], 'the Library not started');
    state = 'build';
    tick();
    const stage = engine.entityLayer.children.find((c) => c.label === 'hall-library-stage');
    assert.deepEqual(ours(), libraryAnnexRoofLines(LIBRARY_ANNEX.stage, { x: stage.x, y: stage.y }), 'the stage\'s lines where it stands');
    assert.ok(ours().some((l) => !l.roof));
    state = 'built';
    tick();
    const annex = engine.entityLayer.children.find((c) => c.label === 'hall-library-annex');
    assert.deepEqual(ours(), libraryAnnexRoofLines(LIBRARY_ANNEX.meadow, { x: annex.x, y: annex.y }), 'Archimedes Acres\'s Meadow Annex: only its roof, the stage\'s taken out');
    assert.ok(Math.abs(annex.y - stage.y) <= 1, 'standing on the street\'s floor, not on its own roof');
    assert.equal(engine.platforms.length, base.length + ours().length, 'the street\'s own lines untouched');
    // Its door and the way in are used from the street's floor; the Bookcase's spot too.
    const door = targets.find((t) => t.classId === 'hall_library_annex_door');
    assert.ok(door, 'the Annex\'s door');
    assert.equal(door.sprite.y, annex.y - LIBRARY_ANNEX.meadow.door.foot + LIBRARY_ANNEX.meadow.foot, 'its door on the street');
    assert.ok(ours().every((l) => l.reachOpen === true && l.pc_perm === -1), 'never between a player and the door');
    state = null;
    tick();
    assert.deepEqual(ours(), [], 'the Annex gone: its roof too');
    state = 'built';
    tick();
    assert.ok(ours().length > 0);
    L.onStreetClear(engine);
    assert.deepEqual(ours(), [], 'the street left: none carried to the next');
  });

  it('the stage stands behind the Bookcase, which is still used from the ground', () => {
    L._reset();
    hallBooksFeature._reset();
    hallBooksFeature._setAccount(demoAccount({ groupName: 'Zebra Club' }));
    engine.platforms = [...base];
    targets.length = 0;
    state = 'build';
    hallBooksFeature.onStreetEnter(STREET, engine);
    L.onStreetEnter(STREET, engine);
    const bookcase = engine.entityLayer.children.find((c) => c.label === 'hall-bookcase');
    const stage = engine.entityLayer.children.find((c) => c.label === 'hall-library-stage');
    assert.ok(bookcase && stage);
    assert.ok(stage.y >= bookcase.y && stage.y - bookcase.y <= 5, 'seated cleanly on the street\'s floor across its footprint');
    assert.ok(targets.some((t) => t.classId === 'hall_bookcase'));
    assert.ok(ours().length > 0);
  });
});

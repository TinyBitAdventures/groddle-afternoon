/**
 * Lane aptboard (Austin 2026-12-12, on the tower restoration preview: "the project placement could be better.
 * Maybe put it outside in front? Or maybe it inside further?"; his shot had the Gregarious Towers lobby's board
 * at the far right edge, half off screen). Each tower's project board stands at its own spot
 * (js/apartment-tower-restore.js towerBoardSpot): on the tower street beside the front door, in the lobby
 * between the lift and the steps, beside the notice board. features/street-jobs-feature.js placementGroups seats
 * it there as a `late` fixed point, so nothing planned before it moves, and the tower's project is the board's,
 * not the street spirit's. Every other street plans its board as before.
 * Run: node --test tests/apartment-tower-board-spot.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  TOWER_RESTORES,
  applyTowerLobbyLook,
  applyTowerStreetLook,
  setTowerProjects,
  towerBoardSpot,
  towerProjectsOn,
} from '../public/js/apartment-tower-restore.js?v=f0ef2589';
import { BOARD_ART, BOARD_SPOTS, DOOR_CLEARANCE } from '../public/js/street-furniture.js?v=a6402d5c';
import { planStreetPlacements } from '../public/js/street-ecology.js?v=c5988860';
import { platformsScreen, streetWidth, worldToScreen } from '../public/js/street-model.js?v=4ded635c';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=3985d0ef';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const streetJson = (tsid) => JSON.parse(read(`assets/streets/${tsid}.json`));

/** The board (sign_stake.webp, 67 x 105) and its "Project available" bubble, from the foot (measured at 1600 px: x ±74, top 186 up). */
const BOARD = { half: 34, h: 105 };
const BUBBLE = { half: 80, top: 192, bottom: 150 };
/** The lift: the signpost's art (signpost_asset_elevator, its door and plate at -138..+58 of the signpost's x) inside the hall's housing (its right edge drawn 133 to 143 px right of the signpost). */
const LIFT = { left: 196, right: 150 };

const boardBox = (s) => ({ l: s.x - BOARD.half, r: s.x + BOARD.half, t: s.y - BOARD.h, b: s.y });
const bubbleBox = (s) => ({ l: s.x - BUBBLE.half, r: s.x + BUBBLE.half, t: s.y - BUBBLE.top, b: s.y - BUBBLE.bottom });
const overlaps = (a, b, gap = 0) => a.l < b.r + gap && a.r > b.l - gap && a.t < b.b && a.b > b.t;
const decoBox = (d) => ({ l: d.x - d.w / 2, r: d.x + d.w / 2, t: d.y - d.h, b: d.y, what: d.sprite });
/** The street JSON's doors in world px (their x, y are screen px: x the middle, y the foot). */
const doorBoxes = (street) => (street.doors || []).map((d) => {
  const x = d.x + street.bounds.l;
  const y = d.y + street.bounds.t;
  return { l: x - d.w / 2, r: x + d.w / 2, t: y - d.h, b: y, what: `door ${d.id} (${d.connect?.label || ''})` };
});
const middleground = (street) => street.layers.find((l) => l.name === 'middleground')?.decos || [];

/** The walk line's y under x: the standable platform at x nearest `near` (platforms are world px). */
function floorY(street, x, near) {
  let best = null;
  for (const p of street.platforms || []) {
    if (p.pc_perm === 1) continue; // an underside
    const lo = Math.min(p.x1, p.x2);
    const hi = Math.max(p.x1, p.x2);
    if (x < lo || x > hi || hi === lo) continue;
    const y = p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1);
    if (best == null || Math.abs(y - near) < Math.abs(best - near)) best = y;
  }
  return best;
}

const towers = Object.values(TOWER_RESTORES);

describe('each tower\'s board spot (js/apartment-tower-restore.js towerBoardSpot)', () => {
  it('is the street\'s beside the door and the lobby\'s beside the notice board; any other street has none', () => {
    for (const r of towers) {
      assert.deepEqual(towerBoardSpot(r.street), r.boardSpot, r.label);
      assert.deepEqual(towerBoardSpot(`L${r.street.slice(1)}`), r.boardSpot, `${r.label}: the location tsid too`);
      assert.deepEqual(towerBoardSpot(r.lobby), r.lobbyBoardSpot, `${r.label} lobby`);
    }
    for (const tsid of ['GLI32KHF0UD1AOK', 'GCR10157DMK1L0G', '', null]) assert.equal(towerBoardSpot(tsid), null, String(tsid));
  });

  for (const r of towers) {
    it(`${r.streetLabel}: on the walk line beside the front door, clear of every door, the name sign and the posters (both looks)`, () => {
      const street = streetJson(r.street);
      const s = r.boardSpot;
      const y = floorY(street, s.x, s.y);
      assert.ok(y != null && Math.abs(y - s.y) <= 1, `foot ${s.y} on the walk line (${y})`);
      assert.ok(Math.abs(s.x - r.door.x) <= 400, `${Math.abs(s.x - r.door.x)} px from the tower's door`);
      for (const restored of [false, true]) {
        applyTowerStreetLook(street, restored);
        const look = restored ? 'restored' : 'ruin';
        const doors = doorBoxes(street);
        assert.ok(doors.some((d) => d.what.includes(r.door.id)), 'the tower door is checked');
        for (const d of doors) {
          assert.ok(!overlaps(boardBox(s), d, DOOR_CLEARANCE), `${look}: the board clear of ${d.what}`);
          assert.ok(!overlaps(bubbleBox(s), d), `${look}: the bubble clear of ${d.what}`);
        }
        const signs = middleground(street).filter((d) => /sign|poster/.test(d.sprite)).map(decoBox);
        assert.ok(signs.some((d) => d.what === 'sign_apartment_groddle'), `${look}: the tower's name sign is checked`);
        for (const d of signs) {
          assert.ok(!overlaps(boardBox(s), d), `${look}: the board clear of ${d.what}`);
          assert.ok(!overlaps(bubbleBox(s), d), `${look}: the bubble clear of ${d.what}`);
        }
      }
      applyTowerStreetLook(street, false);
    });

    it(`${r.label} (lobby): further in, beside the notice board, clear of the lift, doors, steps and the notice board (both looks)`, () => {
      const street = streetJson(r.lobby);
      const s = r.lobbyBoardSpot;
      const y = floorY(street, s.x, s.y);
      assert.ok(y != null && Math.abs(y - s.y) <= 1, `foot ${s.y} on the floor (${y})`);
      const { l, r: right } = street.bounds;
      // On screen: the camera stops at the lobby's ends, so a bubble inside them, well clear of the street door, shows.
      assert.ok(bubbleBox(s).l >= l + 100 && bubbleBox(s).r <= right - 100, 'the bubble well inside the lobby');
      const exit = doorBoxes(street).find((d) => d.what.includes(r.lobbyDoor));
      assert.ok(exit && exit.l - s.x >= 150, `${Math.round(exit.l - s.x)} px in from the street door`);
      const nb = (BOARD_SPOTS[r.lobby] || [])[0];
      assert.ok(nb, 'the lobby has its notice board spot');
      const notice = { l: nb.x - BOARD_ART.w / 2, r: nb.x + BOARD_ART.w / 2, t: nb.y - BOARD_ART.h, b: nb.y, what: 'the notice board' };
      assert.ok(Math.min(Math.abs(boardBox(s).r - notice.l), Math.abs(boardBox(s).l - notice.r)) <= 40, 'beside the notice board');
      const lift = street.signposts.map((p) => ({ l: p.x - LIFT.left, r: p.x + LIFT.right, t: p.y - p.h, b: p.y, what: `the lift (${p.id})` }));
      assert.equal(lift.length, 1);
      for (const restored of [false, true]) {
        applyTowerLobbyLook(street, restored);
        const look = restored ? 'restored' : 'ruin';
        const steps = middleground(street).filter((d) => /stairs|lobby_door/.test(d.sprite)).map(decoBox);
        if (restored) assert.equal(steps.length, 2, 'the restored steps and doorway are checked');
        for (const d of [...doorBoxes(street), ...lift, ...steps, notice]) {
          const gap = /^door/.test(d.what) ? DOOR_CLEARANCE : 0;
          assert.ok(!overlaps(boardBox(s), d, gap), `${look}: the board clear of ${d.what}`);
        }
        for (const d of [...doorBoxes(street), ...steps]) assert.ok(!overlaps(bubbleBox(s), d), `${look}: the bubble clear of ${d.what}`);
      }
      applyTowerLobbyLook(street, false);
    });
  }

  it('the planner seats the board there (a late fixed point) and moves nothing planned before it', () => {
    for (const r of towers) {
      for (const [tsid, spot] of [[r.street, r.boardSpot], [r.lobby, r.lobbyBoardSpot]]) {
        const street = streetJson(tsid);
        const at = worldToScreen(street, spot.x, spot.y);
        const opts = { worldW: streetWidth(street), seed: tsid };
        const before = [{ key: 'vendor', count: 1, clearance: 120 }, { key: 'piggies', count: 2, clearance: 92 }];
        const plain = planStreetPlacements(platformsScreen(street), before, opts);
        const plan = planStreetPlacements(platformsScreen(street), [...before, { key: 'street-job-board', count: 1, clearance: 110, fixed: [at], late: true }], opts);
        const p = plan.groups['street-job-board'];
        assert.equal(p.length, 1);
        assert.deepEqual([p[0].x, p[0].y], [at.x, at.y], tsid);
        for (const { key } of before) assert.deepEqual(plan.groups[key], plain.groups[key], `${tsid}: ${key} unmoved`);
      }
    }
  });
});

describe('the board on the street (features/street-jobs-feature.js)', () => {
  let engine;
  let planned = [];
  const saved = {};
  const spirit = { classId: 'street_spirit_groddle', label: 'Street Spirit', state: { vendorKey: 'groceries' }, sprite: null };
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  let wasOn = [];

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(read(rel)) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    wasOn = towerProjectsOn();
    setTowerProjects(Object.keys(TOWER_RESTORES));
    spirit.sprite = new Display();
    engine = {
      mode: 'solo',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: '',
      street: null,
      player: { x: 500, y: 800 },
      interactables: [],
      inv: {},
      pc: { level: 10, energy: 500, mood: 100, currants: 0 },
      learnedSkills: [],
      unlockedAchievements: [],
      param: () => null,
      placement: (key) => (key === 'street-job-board' ? planned : []),
      query: () => null,
      register: (t) => t,
      unregister: (t) => t.sprite?.destroy?.(),
      say() {},
      setData() {},
      toast() {},
      prompt() {},
      pushActivity() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      achievement() {},
      grantAchievement() {},
      visitedStreets: () => [],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
  });

  after(() => {
    streetJobsFeature.onStreetClear(engine);
    setTowerProjects(wasOn);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  /** Enter a street as game.js does: the planner's groups (with the features'), then onStreetEnter. */
  const enter = async (tsid, here = []) => {
    streetJobsFeature.onStreetClear(engine);
    const street = streetJson(tsid);
    const groups = streetJobsFeature.placementGroups({ vendor: here.length ? 1 : 0 }, street);
    const plan = planStreetPlacements(platformsScreen(street), groups, { worldW: streetWidth(street), seed: tsid });
    planned = plan.groups['street-job-board'] || [];
    engine.streetTsid = tsid;
    engine.street = street;
    engine.interactables = here;
    streetJobsFeature.onStreetEnter(street, engine);
    await wait(5);
    return { street, groups };
  };
  const boardSprite = () => engine.entityLayer.children.find((c) => c._worldHitW === 70 && !c.destroyed);

  for (const r of towers) {
    it(`${r.streetLabel}: the board stands at its spot beside the door, the spirit there or not`, async () => {
      const { street, groups } = await enter(r.street, [spirit]);
      const g = groups.find((x) => x.key === 'street-job-board');
      const at = worldToScreen(street, r.boardSpot.x, r.boardSpot.y);
      assert.deepEqual(g?.fixed, [at], 'asked for as a fixed point');
      assert.equal(g.late, true, 'seated at its turn: the shared plan before it never moves');
      assert.equal(streetJobsFeature._state().board, true, 'the tower\'s project is the board\'s, not the spirit\'s');
      const spr = boardSprite();
      assert.ok(spr, 'the board drawn');
      assert.deepEqual([spr.x, spr.y], [at.x, at.y + 2]);
    });

    it(`${r.label} (lobby): the board stands beside the notice board`, async () => {
      const { street } = await enter(r.lobby);
      const at = worldToScreen(street, r.lobbyBoardSpot.x, r.lobbyBoardSpot.y);
      assert.equal(streetJobsFeature._state().board, true);
      const spr = boardSprite();
      assert.deepEqual([spr.x, spr.y], [at.x, at.y + 2]);
    });
  }

  it('every other street plans its board as before (no fixed point)', async () => {
    const { groups } = await enter('GLI32KHF0UD1AOK');
    const g = groups.find((x) => x.key === 'street-job-board');
    assert.deepEqual(g, { key: 'street-job-board', count: 1, clearance: 110 });
  });
});

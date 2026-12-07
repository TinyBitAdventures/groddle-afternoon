/**
 * Light the Glitchmas Tree, slice 1 (G1375, ideas I351; plan research/plans/glitchmas-tree-2026-12-05.md):
 * the season's window and its per-year project, the sizing from yesterday's players, the phase order
 * and the delay between phases, the Bulbs counted one by one (online rows and solo), the tree drawn
 * per phase, the lights at dusk, and the end after January 3. The rules are js/glitchmas-tree.js; the
 * server's side is groddle-afternoon-server glitchmas_tree.go (its own tests).
 * Run: node --test tests/glitchmas-tree.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { activeSeasons } from '../public/js/seasons.js?v=7f2fd51a';
import {
  BULBS,
  BULB_REQ,
  BULB_SPOTS,
  ORNAMENT_SPOTS,
  PHASE_DELAY_S,
  SOLO_SCALE,
  SWAG_BULBS,
  TINSEL,
  TINSEL_ART_OF,
  TREE_AT,
  TREE_CLASSES,
  TREE_TEXT,
  TREE_PHASES,
  TREE_STREET,
  bulbsLit,
  lightsOn,
  scaledNeed,
  treeJob,
  treeJobId,
  treeJobIdAt,
  treeLook,
  treeNear,
  treeNight,
  treeNotices,
  treeScale,
  treeStage,
} from '../public/js/glitchmas-tree.js?v=d24c67a1';
import {
  contributeItems,
  jobStatus,
  normalizeStreetJobState,
  phaseIsComplete,
  phaseRequirements,
  settlePhase,
} from '../public/js/street-jobs.js?v=b9ad61d5';
import { GAME_HOUR_MS } from '../public/js/game-day.js?v=1d62b128';

/** A wall time in Pacific (Ur's calendar, America/Los_Angeles; December and January are PST, UTC-8). */
const pst = (y, m, d, h = 0, min = 0) => Date.UTC(y, m - 1, d, h + 8, min);
const on = (t) => activeSeasons(t).ids.includes('glitchmas');

describe('the season and its tree', () => {
  it('spawns at midnight Pacific on December 12 and packs away after January 3', () => {
    assert.equal(on(pst(2026, 12, 11, 23, 59)), false, 'not on December 11');
    assert.equal(on(pst(2026, 12, 12, 0, 0)), true, 'the opening');
    assert.equal(on(pst(2027, 1, 3, 23, 59)), true, 'still up on January 3');
    assert.equal(on(pst(2027, 1, 4, 0, 0)), false, 'packed away on January 4');
  });

  it('is one project a season, the January days in the December one', () => {
    assert.equal(treeJobIdAt(pst(2026, 12, 12)), 'xmas-tree-2026');
    assert.equal(treeJobIdAt(pst(2027, 1, 3, 12)), 'xmas-tree-2026');
    assert.equal(treeJobIdAt(pst(2027, 12, 20)), 'xmas-tree-2027', 'fresh next year');
    assert.equal(treeJobId('glitchmas:2026'), 'xmas-tree-2026');
    assert.match(treeJobId('glitchmas:2026'), /^[a-z0-9-]{1,16}$/, 'the server accepts the id (projIDOK; a give names its job in 16 characters at most)');
    assert.equal(TREE_STREET, 'GLI3272LOTD1B1F', 'Groddle Forest Junction');
  });
});

describe('sized to the players', () => {
  it('scales once from yesterday\'s players against 20, clamped 0.5x to 2x', () => {
    assert.equal(treeScale(20), 1);
    assert.equal(treeScale(30), 1.5);
    assert.equal(treeScale(5), 0.5);
    assert.equal(treeScale(200), 2);
    assert.equal(treeScale(0), 1, 'no count yet: the 20-player size');
    assert.equal(treeScale(Number.NaN), 1);
  });

  it('keeps the Bulbs at 66 at every size and the rest in step', () => {
    assert.equal(BULBS, 66, 'six swags, 6 x 11 (Austin 2026-12-05: the big tree, more lights)');
    for (const s of [0.2, 0.5, 1, 1.5, 2]) {
      const bulbs = treeJob(s).classes.job_glitchmas_tree_3.requirements.find((r) => r.id === BULB_REQ);
      assert.equal(bulbs.num, BULBS, `Bulbs at ${s}x`);
    }
    assert.equal(scaledNeed(60, 2), 120);
    assert.equal(scaledNeed(60, 0.5), 30);
    assert.equal(scaledNeed(44, 0.5), 22, 'elevens stay elevens');
    assert.equal(scaledNeed(33, 0.5), 22, 'elevens round to elevens');
    assert.equal(scaledNeed(33, 0.2), 7, 'under eleven: plain rounding');
    assert.equal(scaledNeed(4, 0.2), 1, 'at least one');
    assert.equal(scaledNeed(66, 2, true), 66, 'a fixed one keeps its number');
    assert.equal(scaledNeed(66, 0.2, true), 66);
  });

  it('solo is the small size: Bulbs 66, the rest about a fifth', () => {
    assert.equal(SOLO_SCALE, 0.2);
    const solo = treeJob(SOLO_SCALE).classes;
    const full = treeJob(1).classes;
    const planks = (c) => c.job_glitchmas_tree_1.requirements.find((r) => r.id === 'gx101').num;
    assert.equal(planks(full), 60);
    assert.equal(planks(solo), 12);
  });
});

describe('three phases a Groddle day apart', () => {
  const ID = 'xmas-tree-2026';
  const make = (scale = 1) => {
    const job = treeJob(scale);
    const { classes, ...rest } = job;
    return { catalog: { jobs: { [ID]: { street: TREE_STREET, hub: '', connecting: [], ...rest } }, classes }, state: normalizeStreetJobState({}) };
  };
  const fill = (state, catalog, now) => {
    const row = (state.jobs[ID] ||= normalizeStreetJobState({ jobs: { [ID]: {} } }).jobs[ID]);
    for (const r of phaseRequirements(state, catalog, ID)) row.got[r.id] = r.need;
    if (!row.startedAt) row.startedAt = now;
  };

  it('raises, trims, then strings the lights, in that order, a Groddle day apart', () => {
    assert.deepEqual(TREE_PHASES, ['job_glitchmas_tree_1', 'job_glitchmas_tree_2', 'job_glitchmas_tree_3']);
    const job = treeJob(1);
    assert.equal(job.kind, 'season');
    assert.deepEqual(job.phases.map((p) => p.delaySeconds), [0, PHASE_DELAY_S, PHASE_DELAY_S]);
    assert.equal(PHASE_DELAY_S, 14_400, 'one Groddle day is four hours');
    const { catalog, state } = make();
    let now = Date.UTC(2026, 11, 12, 9);
    assert.equal(treeStage(jobStatus(state, catalog, ID, now)), 0, 'the empty site');
    fill(state, catalog, now);
    assert.ok(settlePhase(state, catalog, ID, now, () => 0.99).ok);
    const waiting = jobStatus(state, catalog, ID, now + 1000);
    assert.equal(waiting.status, 'delayed', 'trimming waits a Groddle day');
    assert.equal(treeStage(waiting), 1, 'the bare pine stands meanwhile');
    now += PHASE_DELAY_S * 1000 + 1;
    assert.equal(jobStatus(state, catalog, ID, now).status, 'active');
    fill(state, catalog, now);
    assert.ok(settlePhase(state, catalog, ID, now, () => 0.99).ok);
    assert.equal(treeStage(jobStatus(state, catalog, ID, now + 1)), 2, 'trimmed');
    now += PHASE_DELAY_S * 1000 + 1;
    fill(state, catalog, now);
    assert.ok(settlePhase(state, catalog, ID, now, () => 0.99).ok);
    const done = jobStatus(state, catalog, ID, now + 1);
    assert.equal(treeStage(done), 3, 'lit');
  });

  it('counts the Bulbs one by one as they are given (solo)', () => {
    const { catalog, state } = make(SOLO_SCALE);
    const row = (state.jobs[ID] = normalizeStreetJobState({ jobs: { [ID]: {} } }).jobs[ID]);
    row.phase = 2;
    row.startedAt = 1;
    const status = () => jobStatus(state, catalog, ID, Date.UTC(2026, 11, 14));
    assert.equal(bulbsLit(treeStage(status()), row.got), 0);
    const inv = { bulb: BULBS + 5 };
    for (let n = 1; n <= BULBS; n += 1) {
      const res = contributeItems(state, catalog, ID, 'bulb', 1, inv, Date.UTC(2026, 11, 14), BULB_REQ);
      assert.ok(res.ok, res.msg);
      assert.equal(bulbsLit(treeStage(status()), state.jobs[ID].got), n, `bulb ${n} goes on`);
    }
    assert.equal(contributeItems(state, catalog, ID, 'bulb', 1, inv, Date.UTC(2026, 11, 14), BULB_REQ).ok, false, 'no 67th');
    assert.equal(inv.bulb, 5);
    assert.equal(phaseRequirements(state, catalog, ID).find((r) => r.id === BULB_REQ).need, BULBS);
    assert.equal(phaseIsComplete(state, catalog, ID), false, 'the copper and the stringing still owed');
  });

  it('counts the Bulbs from an online row (the server\'s got), never more than 66', () => {
    assert.equal(bulbsLit(2, { [BULB_REQ]: 17 }), 17);
    assert.equal(bulbsLit(2, { [BULB_REQ]: 999 }), BULBS);
    assert.equal(bulbsLit(1, { [BULB_REQ]: 17 }), 0, 'no bulbs before the trim is done');
    assert.equal(bulbsLit(3, {}), BULBS, 'all of them once lit');
    assert.equal(BULB_SPOTS.length, BULBS, 'a spot for every bulb');
  });

  it('dresses the full-size pine: six swags of bulbs, five of tinsel, 22 ornaments, the count in the words', () => {
    assert.deepEqual([TREE_AT.w, TREE_AT.h], [440, 600], 'Tiny Speck\'s own size for the pine (439 x 598)');
    assert.equal(SWAG_BULBS.reduce((a, b) => a + b, 0), BULBS);
    assert.deepEqual(SWAG_BULBS, [...SWAG_BULBS].sort((a, b) => a - b), 'narrow at the top, widest at the bottom');
    assert.equal(TINSEL.length, 5);
    assert.equal(TINSEL_ART_OF.length, TINSEL.length, 'an E picture for every tinsel swag');
    assert.equal(ORNAMENT_SPOTS.length, 22);
    for (const p of BULB_SPOTS) assert.ok(p.x > 0 && p.x < 964 && p.y > 0 && p.y < 1314, 'on the pine');
    assert.match(TREE_TEXT.desc, /66 bulbs; the 66th lights the star/);
    assert.match(TREE_CLASSES.job_glitchmas_tree_3.desc, /66 bulbs\. The 66th/);
  });

  it('draws the tree for each phase', () => {
    assert.equal(treeStage(null), 0);
    assert.equal(treeStage({ status: 'open', phase: 0 }), 0);
    assert.equal(treeStage({ status: 'active', phase: 0 }), 0);
    assert.equal(treeStage({ status: 'delayed', phase: 1 }), 1);
    assert.equal(treeStage({ status: 'active', phase: 2 }), 2);
    assert.equal(treeStage({ status: 'done', phase: 2 }), 3);
    assert.equal(treeStage({ status: 'built', phase: 0 }), 3);
  });
});

describe('the camera and the night', () => {
  // The Junction at 1440 x 900, the default zoom (measured 2026-12-05): a 493 px location view, the camera
  // stopped at the street's bottom (its top at most 618), the feet 459 px under it, the top bar 33 px deep,
  // the pack row from 583 px. The star's top 703 px over the ground.
  const ground = 1084;
  const desk = { feetY: ground, anchor: 370, camMax: 618, top: 33, bottom: 577, starTopY: ground - 703 };

  it('looks up near the tree as far as keeps the feet over the pack row', () => {
    const look = treeLook(desk);
    assert.ok(look < 0, 'up');
    const camTop = desk.feetY + look - desk.anchor;
    assert.equal(desk.feetY - camTop, desk.bottom, 'the feet just over the pack row');
    assert.equal(treeLook({ ...desk, near: 0 }), 0, 'away from the tree: none');
    assert.ok(treeLook({ ...desk, near: 0.5 }) > look, 'half way: less');
  });

  it('frames the star at the lighting, whatever the feet', () => {
    const look = treeLook({ ...desk, moment: true });
    const camTop = desk.feetY + look - desk.anchor;
    assert.equal(desk.starTopY - camTop, desk.top + 12, 'the star 12 px under the top bar');
  });

  it('needs no look when the star is already in view (a small tree, a tall screen)', () => {
    assert.equal(treeLook({ ...desk, starTopY: ground - 300 }), 0);
    assert.equal(treeLook({ ...desk, feetY: Number.NaN }), 0);
  });

  it('eases in with the distance from the trunk', () => {
    assert.equal(treeNear(0), 1);
    assert.equal(treeNear(400), 1);
    assert.equal(treeNear(900), 0);
    const mid = treeNear(590);
    assert.ok(mid > 0 && mid < 1);
  });

  it('darkens the street round the lit tree from dusk, a warm pool under it, nothing by day', () => {
    assert.deepEqual(treeNight({ phase: 'night', stage: 3, bulbs: 66, on: true }), { shade: 0.38, pool: 0.6 });
    const dusk = treeNight({ phase: 'dusk', stage: 3, bulbs: 66, on: true });
    assert.ok(dusk.shade > 0 && dusk.shade < 0.38);
    assert.deepEqual(treeNight({ phase: 'day', stage: 3, bulbs: 66, on: false }), { shade: 0, pool: 0 });
    assert.equal(treeNight({ phase: 'day', stage: 3, bulbs: 66, on: true }).shade, 0, 'the switch-on hour by day: no darkening');
    const half = treeNight({ phase: 'night', stage: 2, bulbs: 33, on: true });
    assert.equal(half.shade, 0, 'not lit yet: no darkening');
    assert.equal(half.pool, 0.3, 'the pool grows with the bulbs');
  });
});

describe('the lights and the notices', () => {
  it('glow from Dametime dusk to dawn, and for a game hour after the lighting', () => {
    assert.equal(lightsOn('day'), false);
    assert.equal(lightsOn('dawn'), false);
    assert.equal(lightsOn('dusk'), true);
    assert.equal(lightsOn('night'), true);
    const litAt = 1_000_000;
    assert.equal(lightsOn('day', { litAt, now: litAt + 1000 }), true, 'the switch-on');
    assert.equal(lightsOn('day', { litAt, now: litAt + GAME_HOUR_MS + 1 }), false);
  });

  it('tells solo each stage once a season', () => {
    const key = 'glitchmas:2026';
    assert.deepEqual(treeNotices({}, 0, key), ['spawn']);
    assert.deepEqual(treeNotices({ spawn: key }, 0, key), []);
    assert.deepEqual(treeNotices({ spawn: key }, 1, key), ['stood']);
    assert.deepEqual(treeNotices({ spawn: key, stood: key }, 2, key), ['trimmed']);
    assert.deepEqual(treeNotices({ spawn: key, stood: key, trimmed: key }, 3, key), [], 'the lit moment says its own');
    assert.deepEqual(treeNotices({ spawn: 'glitchmas:2025' }, 0, key), ['spawn'], 'fresh next year');
    assert.deepEqual(treeNotices({}, 0, ''), [], 'out of season');
  });

  it('gives every phase rewards for helpers', () => {
    for (const cls of TREE_PHASES) {
      assert.ok(TREE_CLASSES[cls].rewards?.xp > 0, `${cls} pays`);
      assert.ok(TREE_CLASSES[cls].requirements.length >= 3);
    }
  });
});

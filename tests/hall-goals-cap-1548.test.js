/**
 * #1548: Giant's Requests at group halls. Austin 2026-12-18: "Cap at 25% for 12 hours, like street
 * projects, and double the amounts. The cap lifts after 12 hours so a small group can still finish."
 *
 * - js/hall-goals.js: every request's `per` doubled; the server's cap read from its answer
 *   (goalsFrom, requestCap) and worded as street projects word theirs.
 * - js/features/hall-goals-feature.js: the request's window shows your share and what you've given;
 *   a give the server cut to your share takes only what it took from the pack; act reports past
 *   your share are not sent again.
 * - The server (groddle-afternoon-server hall_goals.go reqCap) enforces it: hall_goals_cap_1548_test.go.
 *
 * Run: node --test tests/hall-goals-cap-1548.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { HALL_GOALS_TEXT, REQUEST_BY_ID, REQUEST_POOL, gameWeek, giveRange, goalsFrom, requestCap, requestCapLine, requestCapMax, requestTarget } from '../public/js/hall-goals.js?v=a7f17b72';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { hallGoalsFeature as feature, demoGoalsClient } from '../public/js/features/hall-goals-feature.js?v=8b567a25';
import { setHallDemo } from '../public/js/hall-demo.js?v=bd30e0a5';
import { fakePixi } from './fake-scene.js';
import { HAS_SERVER, serverPath } from '../tools/repos.mjs';

globalThis.PIXI = fakePixi;
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const HOUR = 3600e3;

afterEach(() => {
  feature._reset();
  setHallFeatures(false);
  setHallDemo(null);
});

// The amounts before #1548 (one active member's share), each now doubled.
const BEFORE = { alph_make: 6, alph_planks: 10, cosma_bubbles: 15, cosma_butterflies: 5, friendly_beer: 4, grendaline_water: 10, humbaba_piggies: 6, humbaba_meat: 6, lem_paper: 10, mab_harvest: 12, mab_grain: 15, pot_eggs: 6, pot_cheese: 3, spriggan_pet: 10, spriggan_cherries: 20, tii_shrines: 3, tii_salt: 8, zille_mine: 40, zille_dig: 15 };

function fakeClient() {
  const handlers = new Map();
  const sent = [];
  return {
    state: 'online',
    me: { id: 1, name: 'Ada' },
    sent,
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, []);
      handlers.get(evt).push(fn);
      return () => {};
    },
    send(t, body) {
      sent.push({ t, ...body });
      return true;
    },
    emit(evt, msg) {
      for (const fn of handlers.get(evt) || []) fn(msg);
    },
  };
}

function engineFor() {
  const inv = {};
  const log = [];
  const receipts = [];
  return {
    mode: 'multiplayer',
    inv,
    log,
    receipts,
    data: {},
    targets: [],
    streetTsid: 'GA51318ODPB2UF7',
    platforms: [],
    PIXI: fakePixi,
    entityLayer: new (fakePixi.Container)(),
    refreshPack: () => {},
    playSound: () => {},
    toast: (t) => log.push(t),
    pushActivity: () => {},
    setData: () => {},
    save: () => {},
    param: () => null,
    query: (hook, a) => {
      if (hook === 'myGroupList') return [{ id: 12, name: 'Zz Pals', hall: { job: '692' } }];
      if (hook === 'groupHallOwner') return { owned: true, group: { id: 12, name: 'Zz Pals' } };
      if (hook === 'ledgerReceipt') {
        if (receipts.includes(a)) return false;
        receipts.push(a);
        return true;
      }
      return null;
    },
    register(t) { this.targets.push(t); return t; },
    unregister(t) { const i = this.targets.indexOf(t); if (i >= 0) this.targets.splice(i, 1); },
  };
}

const lifts = () => Date.now() + 9 * HOUR;
const answer = (req) => ({ t: 'hall_goals', on: true, group: 12, job: '692', week: gameWeek(Date.now()), active: 2, fulfilled: 0, req: { giant: 'alph', total: 0, mine: 0, done: 0, by: [], ...req }, seed: null, garden: false, canPlant: false, plantedWeek: false });

describe('#1548 / I555 the amounts are scaled (2.5x original)', () => {
  it('every request in the pool scales cleanly (1.25x over #1548, 2.5x original)', () => {
    assert.equal(REQUEST_POOL.length, Object.keys(BEFORE).length);
    for (const r of REQUEST_POOL) assert.equal(r.per, Math.round(BEFORE[r.id] * 2.5), r.id);
    assert.equal(requestTarget(REQUEST_BY_ID.friendly_beer, 1), 20);
    assert.equal(requestTarget(REQUEST_BY_ID.friendly_beer, 12), 120);
  });

  it("the realtime server's table carries the scaled amounts", { skip: !HAS_SERVER && 'no server checkout' }, () => {
    const t = JSON.parse(readFileSync(serverPath('data/hall-goals.json'), 'utf8'));
    for (const d of t.pool) assert.equal(d.per, Math.round(BEFORE[d.id] * 2.5), d.id);
  });
});

describe('#1548 the cap in the request window', () => {
  it("reads the server's cap and says it as street projects do, no dashes", () => {
    const g = goalsFrom(answer({ id: 'alph_planks', target: 40, mine: 4, cap: 10, capLeft: 6, capLiftsAt: lifts() }));
    assert.deepEqual(requestCap(g.req), { cap: 10, left: 6, used: 4, liftsAt: g.req.capLiftsAt });
    assert.equal(requestCap(goalsFrom(answer({ id: 'alph_planks', target: 40 })).req), null, 'no cap: none');
    assert.equal(requestCap(goalsFrom(answer({ id: 'alph_planks', target: 40, cap: 10, capLeft: 0, capLiftsAt: Date.now() - 1 })).req), null, 'lifted: none');
    const now = Date.now();
    assert.equal(HALL_GOALS_TEXT.capShare(4, 10, now + 9 * HOUR, now), 'Your share of this request: 4 of 10 so far. The limit lifts in 9 hours so others can join in.');
    assert.equal(HALL_GOALS_TEXT.capFull(now + 30 * 60e3, now), 'You have reached your share of this request so others can join in. The limit lifts in 30 minutes.');
    for (const s of [HALL_GOALS_TEXT.capShare(1, 2, now + HOUR, now), HALL_GOALS_TEXT.capFull(now, now)]) assert.doesNotMatch(s, /[—–]/);
  });

  it('the window shows your share and limits a give to it; full, it says why', () => {
    const now = Date.now();
    const r = goalsFrom(answer({ id: 'alph_planks', target: 40, total: 12, mine: 4, cap: 10, capLeft: 6, capLiftsAt: now + 9 * HOUR })).req;
    assert.equal(requestCapLine(r, now), 'Your share of this request: 4 of 10 so far. The limit lifts in 9 hours so others can join in.');
    assert.deepEqual(giveRange(r, 30, now), { max: 6, value: 6, full: false });
    assert.deepEqual(giveRange(r, 3, now), { max: 3, value: 3, full: false });
    const full = goalsFrom(answer({ id: 'alph_planks', target: 40, mine: 10, cap: 10, capLeft: 0, capLiftsAt: now + 9 * HOUR })).req;
    assert.equal(requestCapLine(full, now), 'You have reached your share of this request so others can join in. The limit lifts in 9 hours.');
    assert.deepEqual(giveRange(full, 30, now), { max: 1, value: 1, full: true });
    // No cap (or lifted): what you have and what the request still needs, as before.
    const open = goalsFrom(answer({ id: 'alph_planks', target: 40, total: 12 })).req;
    assert.equal(requestCapLine(open, now), '');
    assert.deepEqual(giveRange(open, 500, now), { max: 500, value: 28, full: false });
  });

  it('Help on the board is off with the reason once your share is full', () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    addItem(engine.inv, 'plank', 30);
    feature.onStreetEnter({ tsid: 'GA51318ODPB2UF7', bounds: { l: -3000, t: -1000 } }, engine);
    c.emit('msg:hall_goals', answer({ id: 'alph_planks', target: 40, mine: 10, cap: 10, capLeft: 0, capLiftsAt: lifts() }));
    const board = engine.targets.find((t) => t.hallGoal === 'board');
    const help = feature.verbsFor(board, engine).find((v) => v.id === 'hall_goal_help');
    assert.equal(help.enabled, false);
    assert.match(help.reason, /^You have reached your share of this request so others can join in\. The limit lifts in (8|9) hours\.$/);
  });

  it('a give the server cut to your share leaves the pack with only what was taken', async () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    addItem(engine.inv, 'plank', 30);
    c.emit('msg:hall_goals', answer({ id: 'alph_planks', target: 40, cap: 10, capLeft: 10, capLiftsAt: lifts() }));
    assert.equal(await feature._give(engine, 25), true);
    const g = c.sent.find((m) => m.t === 'hall_req_give');
    const text = 'You have reached your share of this request so other players can join in. The limit lifts in 9 hours.';
    c.emit('msg:hall_goal_said', { what: 'give', group: 12, ok: true, op: g.op, class: 'plank', n: 10, capped: true, text });
    assert.equal(countItem(engine.inv, 'plank'), 20, 'only the 10 taken leave');
    assert.ok(engine.log.includes('You brought 10 Planks for the request.'), JSON.stringify(engine.log));
    assert.ok(engine.log.includes(text), JSON.stringify(engine.log));
    // Refused for the cap: nothing leaves, the words said.
    assert.equal(await feature._give(engine, 5), true);
    const g2 = c.sent.filter((m) => m.t === 'hall_req_give')[1];
    c.emit('msg:hall_goal_said', { what: 'give', group: 12, ok: false, why: 'cap', op: g2.op, n: 5, text });
    assert.equal(countItem(engine.inv, 'plank'), 20);
  });

  it('acts past your share are dropped, not sent again', () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    c.emit('msg:hall_goals', answer({ id: 'zille_mine', giant: 'zille', target: 160, cap: 40, capLeft: 40, capLiftsAt: lifts() }));
    for (let i = 0; i < 60; i += 1) feature.onEvent('rock_metal_1:mine', 1, engine);
    feature._flush();
    assert.deepEqual(c.sent.filter((m) => m.t === 'hall_req_add'), [{ t: 'hall_req_add', group: 12, act: 'mine', n: 40 }], 'sends no more than the share left');
    const text = 'You have reached your share of this request so other players can join in. The limit lifts in 9 hours.';
    c.emit('msg:hall_goal_said', { what: 'add', group: 12, ok: true, n: 40, capped: true, text });
    assert.equal(feature._state().queue.get(12) || 0, 0, 'the rest dropped');
    c.emit('msg:hall_goals', answer({ id: 'zille_mine', giant: 'zille', target: 160, mine: 40, total: 40, cap: 40, capLeft: 0, capLiftsAt: lifts() }));
    for (let i = 0; i < 5; i += 1) feature.onEvent('rock_metal_1:mine', 1, engine);
    assert.equal(feature._state().queue.get(12) || 0, 0, 'full: nothing queued');
    assert.equal(engine.log.filter((l) => l === text).length, 1, 'said once');
    // Lifted: counts again.
    c.emit('msg:hall_goals', answer({ id: 'zille_mine', giant: 'zille', target: 160, mine: 40, total: 40 }));
    feature.onEvent('rock_metal_1:mine', 1, engine);
    assert.equal(feature._state().queue.get(12), 1);
  });

  it('the demo serves the adaptive cap (&hallcap=on|full) for QA', async () => {
    setHallFeatures(true);
    setHallDemo('?halldemo=garden');
    for (const [cap, full] of [['on', false], ['full', true]]) {
      const c = demoGoalsClient(`?halldemo=garden&hallreq=half&hallreqid=friendly_beer&hallcap=${cap}`);
      let got = null;
      c.on('msg:hall_goals', (m) => { got = m; });
      c.send('hall_goals_sync', { group: 1 });
      await wait(150);
      const r = goalsFrom(got).req;
      assert.equal(r.cap, requestCapMax(r.target, 4), cap);
      assert.equal(r.capLeft === 0, full, cap);
      assert.ok(requestCap(r), cap);
    }
  });
});

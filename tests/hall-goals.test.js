/**
 * Group hall goals, stage 2B (lane hallgoals; ours, inventions hall-giants-request and
 * hall-mystery-seed): each game week a group's hall gets one Giant's Request (bring N of a thing, or
 * do N of a verb), every contributor rewarded when it is met, and the group can grow one mystery seed
 * beside its Community Garden, tended by several members, its harvest shared by the tenders.
 *
 * - js/hall-goals.js: the switch (off by default), the game week, the pool, the pick, the sizes, the
 *   acts, the seed's stages and shares, the art and places, the server's answer.
 * - tools/build-realtime-hall-goals.mjs: the realtime server's table (data/hall-goals.json) is the game's.
 * - js/features/hall-goals-feature.js against a made-up server: the board and the seed on the hall
 *   street, acts reported and paced, a give that leaves the pack only once the server took it, a
 *   reward applied once and acked, the demo's states.
 * - The site (groddle-afternoon-site): LedgerSpend takes a request's things (hall_request, hreq-),
 *   LedgerCredits mails the rewards (hall_goal), HallGoals shows only known fields.
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> GRODDLE_SERVER_DIR=<server checkout> node --test tests/hall-goals.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  GOAL_PLACES_BY_HAND,
  HALL_GOALS_TEXT,
  REQUEST_ACTS,
  REQUEST_BY_ID,
  REQUEST_GIANTS,
  REQUEST_POOL,
  SEED_KIND_IDS,
  SEED_KINDS,
  SEED_PLOT_ART,
  SEED_READY,
  actIncrement,
  boardArt,
  gameWeek,
  goalHash,
  goalsFrom,
  hallGoalsFromPage,
  hallGoalsOn,
  inWords,
  pickRequest,
  requestAsk,
  requestTarget,
  seedArt,
  seedHelpersNeeded,
  seedKindFor,
  seedShare,
  setHallGoals,
  stageTended,
} from '../public/js/hall-goals.js?v=bedf31e0';
import { GAME_DAY_MS } from '../public/js/game-day.js?v=2828827e';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { ITEM_CATALOG, addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { goalPlaces, hallGoalsFeature as feature, demoGoalsClient } from '../public/js/features/hall-goals-feature.js?v=7122a48e';
import { setHallDemo } from '../public/js/hall-demo.js?v=ccac0b9b';
import { FEATURES } from '../public/js/features/index.js?v=6d59d019';
import { fakePixi } from './fake-scene.js';
import { HAS_SERVER, HAS_SITE, SITE_DIR, serverPath } from '../tools/repos.mjs';
import { hallGoalsJson } from '../tools/build-realtime-hall-goals.mjs';
import { HAS_PHP, PHP } from './php.js';

globalThis.PIXI = fakePixi;

const root = join(import.meta.dirname, '..');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

afterEach(() => {
  feature._reset();
  setHallFeatures(false);
  setHallDemo(null);
});

describe('hall goals: the rules (js/hall-goals.js)', () => {
  it('is off by default, and never without the hall work', () => {
    assert.equal(hallGoalsFromPage({ location: { search: '' } }), false);
    assert.equal(hallGoalsFromPage({ location: { search: '?hallgoals=1' } }), true);
    assert.equal(hallGoalsFromPage({ location: { search: '?halldemo=garden' } }), true);
    assert.equal(hallGoalsFromPage({ location: { search: '?halldemo=garden&hallgoals=0' } }), false);
    setHallGoals(true);
    setHallFeatures(false);
    assert.equal(hallGoalsOn(), false);
    setHallFeatures(true);
    assert.equal(hallGoalsOn(), true);
    setHallGoals(false);
    assert.equal(hallGoalsOn(), false);
  });

  it('a week is eight game days (32 real hours), starting on Hairday', () => {
    const w = gameWeek(1_700_000_000_000);
    assert.deepEqual(w, { n: 3992, start: 1699938000000, end: 1700053200000 });
    assert.equal(w.end - w.start, 8 * GAME_DAY_MS);
    assert.equal(gameWeek(w.start).n, w.n);
    assert.equal(gameWeek(w.end - 1).n, w.n);
    assert.equal(gameWeek(w.end).n, w.n + 1);
  });

  it('holds 15 to 20 requests, every Giant asks, nothing needs money, every item is real', () => {
    assert.ok(REQUEST_POOL.length >= 15 && REQUEST_POOL.length <= 20, `${REQUEST_POOL.length}`);
    for (const g of REQUEST_GIANTS) assert.ok(REQUEST_POOL.some((r) => r.giant === g), g);
    const known = JSON.parse(readFileSync(join(root, 'public/assets/content/item-info.json'), 'utf8')).items;
    const has = (c) => Boolean(ITEM_CATALOG[c] || known[c]);
    for (const r of REQUEST_POOL) {
      assert.ok(Boolean(r.act) !== Boolean(r.give), r.id);
      assert.ok(!r.give || r.give.cls !== 'currants', r.id);
      if (r.act) assert.ok(REQUEST_ACTS[r.act], r.id);
      if (r.give) assert.ok(has(r.give.cls), `${r.id}: ${r.give.cls}`);
      for (const it of r.items) assert.ok(has(it.c) && it.n > 0, `${r.id}: ${it.c}`);
      assert.ok(r.favor > 0 && r.favor <= 50 && r.mood > 0 && r.mood <= 50, r.id);
      assert.match(requestAsk(r, requestTarget(r, 3)), /^(bring|mine|harvest|make|water|pet|milk|dig|donate) /);
    }
  });

  it('scales with the active members (2 to 12) and picks the chosen Giant when there is one', () => {
    const r = REQUEST_BY_ID.zille_mine;
    // #1548 (2x) + I555 (1.25x further = 2.5x original: 100 a member -> 200, 500, 1200).
    assert.equal(requestTarget(r, 1), 200);
    assert.equal(requestTarget(r, 5), 500);
    assert.equal(requestTarget(r, 40), 1200);
    assert.deepEqual([pickRequest(12, 5).giant, pickRequest(12, 5).def.id], ['humbaba', 'humbaba_meat']);
    assert.equal(pickRequest(12, 5, 'zille').def.id, 'zille_dig');
    assert.equal(goalHash('giant:12:5'), 3268307486);
    // Random Giants over many weeks: every Giant comes up.
    const seen = new Set();
    for (let w = 0; w < 400; w += 1) seen.add(pickRequest(7, w).giant);
    assert.equal(seen.size, REQUEST_GIANTS.length);
  });

  it('counts the verbs from the badge counters the game already emits', () => {
    assert.equal(actIncrement(REQUEST_BY_ID.zille_mine, 'rock_metal_1:mine'), 1);
    assert.equal(actIncrement(REQUEST_BY_ID.zille_mine, 'trants_harvested:trant_bean'), 0);
    assert.equal(actIncrement(REQUEST_BY_ID.mab_harvest, 'garden_harvest:carrot'), 1);
    assert.equal(actIncrement(REQUEST_BY_ID.zille_dig, 'soil_dug:earth', 3), 3);
    assert.equal(actIncrement(REQUEST_BY_ID.tii_shrines, 'shrines_donated:alph'), 1);
    assert.equal(actIncrement(REQUEST_BY_ID.alph_planks, 'making_recipe:plank'), 0);
  });

  it('the seed: four stages tended by two members, shares by tending, the kind a mystery until ready', () => {
    assert.equal(SEED_READY, 4);
    const t = { water: [1], fertilize: [1], sing: [1] };
    assert.equal(stageTended(t, 2), false);
    assert.equal(stageTended({ ...t, sing: [2] }, 2), true);
    assert.equal(stageTended(t, seedHelpersNeeded(1)), true);
    assert.deepEqual([seedShare(0), seedShare(4), seedShare(20)], [20, 52, 60]);
    assert.ok(SEED_KIND_IDS.includes(seedKindFor(12, 5)));
    for (let s = 0; s < SEED_READY; s += 1) assert.equal(seedArt(s, 'trant_gas').url, seedArt(s, 'trant_egg').url);
    for (const k of SEED_KIND_IDS) assert.match(seedArt(SEED_READY, k).url, new RegExp(`${k}_m10`));
    const files = [SEED_PLOT_ART.url, ...[0, 1, 2, 3].map((s) => seedArt(s).url), ...SEED_KIND_IDS.map((k) => seedArt(4, k).url), ...[0, 5, 10].map((n) => boardArt(n, 10).url), `assets/sprites/giant-icons/icon_${REQUEST_GIANTS[0]}.webp`];
    for (const f of files) assert.ok(existsSync(join(root, 'public', f)), f);
    assert.equal(boardArt(3, 10).frame, 3);
    assert.equal(boardArt(1, 10, true).frame, 10);
  });

  it('has a board and a seed place on every hall street', () => {
    for (const job of Object.keys(HALL_STREET_JOBS)) {
      const p = goalPlaces(job);
      assert.ok(p?.board && p?.seed, job);
    }
    assert.deepEqual(Object.keys(GOAL_PLACES_BY_HAND).sort(), ['692', '697']);
  });

  it("reads the server's answer, dropping what it does not know", () => {
    const g = goalsFrom({ t: 'hall_goals', group: 12, job: '692', fulfilled: 3, req: { id: 'zille_mine', giant: 'zille', target: 80, total: 30, by: [{ id: 2, name: 'Bo', n: 10 }, { id: 1, name: 'Ada', n: 20 }, { id: 0, name: 'x' }] }, seed: { stage: 9, kind: 'nope', tends: { water: [1, 'x'] } } });
    assert.equal(g.req.def.id, 'zille_mine');
    assert.deepEqual(g.req.by.map((p) => p.name), ['Ada', 'Bo']);
    assert.equal(g.seed.stage, SEED_READY);
    assert.equal(g.seed.kind, '');
    assert.deepEqual(g.seed.tends.water, [1]);
    assert.equal(goalsFrom({ req: { id: 'not_a_request' } }).req, null);
  });

  it('#1337: Mystery Seed stageWait clarifies growth wait is real time, with no em/en-dashes', () => {
    const line = HALL_GOALS_TEXT.stageWait(inWords(3 * 60 * 60 * 1000));
    assert.equal(line, "It's had all it needs for now and will grow in 3 hours (real time).");
    assert.doesNotMatch(line, /[—–]/);
  });
});

describe("hall goals: the realtime server's table", { skip: !HAS_SERVER && 'no server checkout' }, () => {
  it('data/hall-goals.json is the game rules (node tools/build-realtime-hall-goals.mjs)', () => {
    assert.equal(readFileSync(serverPath('data/hall-goals.json'), 'utf8'), hallGoalsJson());
    const go = readFileSync(serverPath('hall_goals.go'), 'utf8');
    assert.match(go, /var hallGoalsOn = hallSwitch\("GRODDLE_HALL_GOALS"\)/);
    assert.match(go, /hallGoalsWhySpend\s+= "hall_request"/);
    assert.match(go, /hallGoalsWhyCredit = "hall_goal"/);
  });
});

// —— The feature against a made-up server ——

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

function engineFor({ tsid = 'GA51318ODPB2UF7', group = 12 } = {}) {
  const inv = {};
  const log = [];
  const data = {};
  const targets = [];
  const favor = {};
  const pc = { metabolics: { mood: 100, energy: 100 }, max: { mood: 1000 }, giantFavor: favor, addGiantFavor: (g, n) => { favor[g] = (favor[g] || 0) + n; } };
  const receipts = [];
  return {
    mode: 'multiplayer',
    inv,
    pc,
    log,
    data,
    targets,
    receipts,
    streetTsid: tsid,
    platforms: [],
    PIXI: fakePixi,
    entityLayer: new (fakePixi.Container)(),
    refreshPack: () => {},
    playSound: () => {},
    toast: (t) => log.push(t),
    pushActivity: () => {},
    setData: (k, v) => { data[k] = v; },
    save: () => log.push('saved'),
    param: () => null,
    query: (hook, a) => {
      if (hook === 'myGroupList') return [{ id: group, name: 'Zz Pals', hall: { job: '692' } }];
      if (hook === 'groupHallOwner') return { owned: true, group: { id: group, name: 'Zz Pals' } };
      if (hook === 'ledgerReceipt') {
        if (receipts.includes(a)) return false;
        receipts.push(a);
        return true;
      }
      return null;
    },
    register: (t) => { targets.push(t); return t; },
    unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
  };
}

const answer = (extra = {}) => ({ t: 'hall_goals', on: true, group: 12, job: '692', week: gameWeek(Date.now()), active: 2, fulfilled: 1, req: { id: 'zille_mine', giant: 'zille', target: 80, total: 10, mine: 0, done: 0, by: [{ id: 2, name: 'Bo', n: 10 }] }, seed: null, garden: true, canPlant: true, plantedWeek: false, ...extra });

describe('hall goals: the feature', () => {
  it('is registered behind the hall work, and draws nothing until the server says the goals are on', () => {
    assert.ok(FEATURES.some((f) => f.id === 'hall-goals'));
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature.restore(null, engine);
    feature._setClient(c, engine);
    feature.onStreetEnter({ tsid: 'GA51318ODPB2UF7', bounds: { l: -3000, t: -1000 } }, engine);
    assert.deepEqual(c.sent, [{ t: 'hall_goals_sync', group: 12 }]);
    assert.equal(engine.targets.length, 0);
    c.emit('msg:hall_goals', { t: 'hall_goals', on: false, group: 12 });
    assert.equal(engine.targets.length, 0);
    assert.equal(hallGoalsOn(), false);
    c.emit('msg:hall_goals', answer());
    assert.equal(hallGoalsOn(), true);
    assert.deepEqual(engine.targets.map((t) => t.hallGoal), ['board', 'seed']);
    assert.match(engine.targets[0].subtitle, /mine 80 times · 10 of 80/);
    assert.equal(engine.data.hallGoalsReq, 'zille_mine 10/80');
    const verbs = feature.verbsFor(engine.targets[1], engine).map((v) => v.id);
    assert.deepEqual(verbs, ['hall_seed_plant', 'hall_seed_look']);
    feature.runVerb(engine.targets[1], 'hall_seed_plant', engine);
    assert.deepEqual(c.sent.at(-1), { t: 'hall_seed_plant', group: 12 });
  });

  it('reports the verbs a request counts, a few at a time, and sends a held remainder again', () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    c.emit('msg:hall_goals', answer());
    for (let i = 0; i < 130; i += 1) feature.onEvent('rock_metal_1:mine', 1, engine);
    feature.onEvent('trants_harvested:trant_bean', 1, engine);
    feature._flush();
    const adds = c.sent.filter((m) => m.t === 'hall_req_add');
    assert.deepEqual(adds, [{ t: 'hall_req_add', group: 12, act: 'mine', n: 100 }]);
    c.emit('msg:hall_goal_said', { what: 'add', group: 12, ok: true, n: 60 });
    assert.equal(feature._state().queue.get(12), 70);
    feature._flush();
    assert.deepEqual(c.sent.filter((m) => m.t === 'hall_req_add').at(-1), { t: 'hall_req_add', group: 12, act: 'mine', n: 70 });
  });

  it('a give leaves the pack only when the server says the ledger took it, once', async () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    addItem(engine.inv, 'plank', 12);
    c.emit('msg:hall_goals', answer({ req: { id: 'alph_planks', giant: 'alph', target: 20, total: 0, by: [] } }));
    assert.equal(await feature._give(engine, 10), true);
    const g = c.sent.find((m) => m.t === 'hall_req_give');
    assert.match(g.op, /^hreq-[0-9a-f]{16}$/);
    assert.deepEqual({ ...g, op: '' }, { t: 'hall_req_give', group: 12, op: '', class: 'plank', n: 10 });
    assert.equal(countItem(engine.inv, 'plank'), 12, 'nothing leaves before the ledger takes it');
    c.emit('msg:hall_goal_said', { what: 'give', group: 12, ok: true, op: g.op, n: 10 });
    assert.equal(countItem(engine.inv, 'plank'), 2);
    assert.deepEqual(engine.receipts, [g.op]);
    c.emit('msg:hall_goal_said', { what: 'give', group: 12, ok: true, op: g.op, n: 10 });
    assert.equal(countItem(engine.inv, 'plank'), 2, 'once');
    // Refused: nothing leaves. More than you have: not sent.
    assert.equal(await feature._give(engine, 2), true);
    const g2 = c.sent.filter((m) => m.t === 'hall_req_give')[1];
    c.emit('msg:hall_goal_said', { what: 'give', group: 12, ok: false, why: 'short', op: g2.op, text: "You don't have that many." });
    assert.equal(countItem(engine.inv, 'plank'), 2);
    assert.equal(await feature._give(engine, 5), false);
  });

  it('applies a reward once (favor with the Giant, mood) and acks it after the save', async () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    c.emit('msg:hall_goals', answer());
    const msg = { t: 'hall_goal_reward', id: 'hgr-12-3992-1', group: 12, kind: 'request', giant: 'tii', favor: 25, mood: 30, items: [{ c: 'plank', n: 6 }] };
    c.emit('msg:hall_goal_reward', msg);
    await wait(5);
    c.emit('msg:hall_goal_reward', msg);
    await wait(5);
    assert.equal(engine.pc.giantFavor.ti, 25);
    assert.ok(engine.log.includes("Request fulfilled! Tii's request for Zz Pals is done. A few things are on their way to your mailbox."), `expected group name in request reward toast, got ${JSON.stringify(engine.log)}`);
    assert.deepEqual(c.sent.filter((m) => m.t === 'hall_goal_ack').map((m) => m.id), ['hgr-12-3992-1', 'hgr-12-3992-1']);
    assert.deepEqual(feature.save(), { applied: ['hgr-12-3992-1'] });
    feature._reset();
    feature.restore({ applied: ['hgr-12-3992-1', 'junk'] }, engine);
    assert.deepEqual(feature.save(), { applied: ['hgr-12-3992-1'] });
  });

  it('#1308: remote hall goal toasts (grew, seed share, request reward) name the group and fall back cleanly', async () => {
    setHallFeatures(true);
    const engine = engineFor({ group: 12 });
    const c = fakeClient();
    feature._setClient(c, engine);
    // 1. Seed grew toast names Zz Pals when stage advances.
    c.emit('msg:hall_goals', answer({ canPlant: false, seed: { stage: 1, planted: 1, stageAt: 1, growAt: 0, helpers: 2, tends: {}, by: [] } }));
    c.emit('msg:hall_goals', answer({ canPlant: false, seed: { stage: 2, planted: 1, stageAt: 2, growAt: 0, helpers: 2, tends: {}, by: [] } }));
    assert.ok(engine.log.includes('The mystery seed for Zz Pals grew: a sapling.'), `expected named grew toast, got ${JSON.stringify(engine.log)}`);
    // 2. Seed harvest share reward toast names Zz Pals.
    c.emit('msg:hall_goal_reward', { t: 'hall_goal_reward', id: 'hgs-12-1000-1', group: 12, kind: 'seed', items: [{ c: 'cherry', n: 28 }] });
    await wait(5);
    assert.ok(engine.log.includes('Your share from Zz Pals: 28 Cherries, on the way by mail.'), `expected named share toast, got ${JSON.stringify(engine.log)}`);
    // 3. Request reward toast names Zz Pals.
    c.emit('msg:hall_goal_reward', { t: 'hall_goal_reward', id: 'hgr-12-3993-1', group: 12, kind: 'request', giant: 'zille', favor: 25, mood: 30, items: [{ c: 'plank', n: 6 }] });
    await wait(5);
    assert.ok(engine.log.includes("Request fulfilled! Zille's request for Zz Pals is done. A few things are on their way to your mailbox."), `expected named request toast, got ${JSON.stringify(engine.log)}`);
    // 4. Unknown group id falls back to generic wording without dashes.
    c.emit('msg:hall_goals', answer({ group: 99, canPlant: false, seed: { stage: 1, planted: 1, stageAt: 1, growAt: 0, helpers: 2, tends: {}, by: [] } }));
    c.emit('msg:hall_goals', answer({ group: 99, canPlant: false, seed: { stage: 3, planted: 1, stageAt: 2, growAt: 0, helpers: 2, tends: {}, by: [] } }));
    assert.ok(engine.log.includes('The mystery seed grew: a young tree.'), `expected fallback grew toast, got ${JSON.stringify(engine.log)}`);
    c.emit('msg:hall_goal_reward', { t: 'hall_goal_reward', id: 'hgs-99-1000-1', group: 99, kind: 'seed', items: [{ c: 'bean_plain', n: 20 }] });
    await wait(5);
    assert.ok(engine.log.includes('Your share: 20 Beans, on the way by mail.'), `expected fallback share toast, got ${JSON.stringify(engine.log)}`);
    c.emit('msg:hall_goal_reward', { t: 'hall_goal_reward', id: 'hgr-99-3993-1', group: 99, kind: 'request', giant: 'alph', favor: 25, mood: 30, items: [{ c: 'plank', n: 6 }] });
    await wait(5);
    assert.ok(engine.log.includes("Request fulfilled! Alph's request for your hall is done. A few things are on their way to your mailbox."), `expected fallback request toast, got ${JSON.stringify(engine.log)}`);
    for (const s of [
      HALL_GOALS_TEXT.grew(2, 'Zz Pals'),
      HALL_GOALS_TEXT.share(28, 'Cherry', 'Cherries', 'Zz Pals'),
      HALL_GOALS_TEXT.rewardBody('tii', 'Zz Pals'),
    ]) assert.doesNotMatch(s, /[—–]/, s);
  });

  it('the seed offers each tend once a stage, then Harvest; the kind shows only when ready', () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    c.emit('msg:hall_goals', answer({ canPlant: false, seed: { stage: 1, planted: 1, stageAt: 1, growAt: 0, helpers: 2, tends: { water: [1], fertilize: [], sing: [2] }, by: [] } }));
    const seed = engine.targets.find((t) => t.hallGoal === 'seed');
    const v = Object.fromEntries(feature.verbsFor(seed, engine).map((x) => [x.id, x.enabled]));
    assert.deepEqual(v, { hall_seed_water: false, hall_seed_fertilize: true, hall_seed_sing: true, hall_seed_look: true });
    feature.runVerb(seed, 'hall_seed_fertilize', engine);
    assert.deepEqual(c.sent.at(-1), { t: 'hall_seed_tend', group: 12, verb: 'fertilize' });
    c.emit('msg:hall_goals', answer({ canPlant: false, seed: { stage: 4, kind: 'trant_gas', planted: 1, stageAt: 1, growAt: 0, helpers: 2, tends: {}, by: [] } }));
    assert.equal(feature.verbsFor(seed, engine)[0].id, 'hall_seed_harvest');
  });

  it('the group card shows the week and the seed under a hall group', () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    c.emit('msg:hall_goals', answer({ seed: { stage: 2, tends: {}, by: [] } }));
    const node = () => ({ children: [], attrs: {}, dataset: {}, style: { setProperty(k, v) { this[k] = v; } }, setAttribute(k, v) { this.attrs[k] = v; }, append(...k) { this.children.push(...k); }, appendChild(k) { this.children.push(k); return k; } });
    const was = globalThis.document;
    globalThis.document = { createElement: (tag) => Object.assign(node(), { tag }) };
    try {
      const [box] = feature.groupHallExtras({ group: { id: 12 } });
      const text = box.children.map((p) => p.textContent);
      assert.deepEqual(text, ["This week's request: Zille asks this hall to mine 80 times this week. 10 of 80.", 'Mystery seed: A sapling.', 'Requests fulfilled: 1']);
      assert.equal(feature.groupHallExtras({ group: { id: 99 } }), null);
      // #1634 (Yen): the request also stands on the group's own row, so the card under Members can leave it out.
      const row = feature.groupHallRequest({ group: { id: 12 } });
      // In a box of its own (#1634 again: as a small grey line it was missed): a title, the request, a bar.
      assert.deepEqual(row.children.map((p) => p.textContent), ["This week's request", 'Zille asks this hall to mine 80 times this week. 10 of 80.', undefined]);
      assert.equal(row.children[2].style['--share'], '0.125');
      assert.equal(row.className, 'grp-hall-req');
      assert.equal(feature.groupHallRequest({ group: { id: 99 } }), null);
      const [lean] = feature.groupHallExtras({ group: { id: 12 }, requestShown: true });
      assert.deepEqual(lean.children.map((p) => p.textContent), ['Mystery seed: A sapling.', 'Requests fulfilled: 1']);
    } finally {
      globalThis.document = was;
    }
  });

  it('#1634: news of the goals draws an open Groups window again', () => {
    setHallFeatures(true);
    const engine = engineFor();
    const asked = [];
    const query = engine.query;
    engine.query = (name, ...rest) => { asked.push(name); return query?.(name, ...rest); };
    const c = fakeClient();
    feature._setClient(c, engine);
    c.emit('msg:hall_goals', answer({}));
    assert.ok(asked.includes('groupsRender'));
    const groups = readFileSync(new URL('../public/js/features/groups-feature.js', import.meta.url), 'utf8');
    assert.match(groups, /engine\.query\?\.\('groupHallRequest', \{ group: g \}, engine\)/);
    assert.match(groups, /'groupHallExtras', \{ group: g, requestShown: true \}/);
  });
});

describe('hall goals: the demo (?halldemo=…&hallreq=…&hallseed=…)', () => {
  it('serves a new, a half done and a done request, and every seed stage', async () => {
    setHallFeatures(true);
    setHallGoals(true);
    setHallDemo('?halldemo=garden');
    for (const [req, total] of [['new', 0], ['half', 0.5], ['done', 1]]) {
      const c = demoGoalsClient(`?halldemo=garden&hallreq=${req}&hallseed=sprout`);
      let got = null;
      c.on('msg:hall_goals', (m) => { got = m; });
      c.send('hall_goals_sync', { group: 1 });
      await wait(150);
      assert.equal(got.req.total, Math.floor(got.req.target * total), req);
      assert.equal(Boolean(got.req.done), req === 'done');
      assert.equal(got.seed.stage, 1);
      assert.equal(got.seed.kind, undefined);
    }
    for (const [seed, stage] of [['none', null], ['planted', 0], ['young', 3], ['ready', 4], ['harvested', null]]) {
      const c = demoGoalsClient(`?halldemo=garden&hallseed=${seed}`);
      let got = null;
      c.on('msg:hall_goals', (m) => { got = m; });
      c.send('hall_goals_sync', { group: 1 });
      await wait(150);
      assert.equal(got.seed ? got.seed.stage : null, stage, seed);
      assert.equal(got.canPlant, seed === 'none', seed);
    }
  });

  it('a give or an act that meets the request rewards you', async () => {
    setHallDemo('?halldemo=garden');
    // &hallcap=off: in a game week's first 12 hours the #1548 share cap cuts the 500 to your share
    // and the request is not met (tests/hall-goals-cap-1548 covers the cap).
    const c = demoGoalsClient('?halldemo=garden&hallreq=half&hallreqid=zille_mine&hallcap=off');
    const rewards = [];
    c.on('msg:hall_goal_reward', (m) => rewards.push(m));
    c.send('hall_req_add', { group: 1, act: 'mine', n: 500 });
    await wait(150);
    assert.equal(rewards.length, 1);
    assert.equal(rewards[0].giant, 'zille');
  });
});

describe('hall goals: the site', { skip: !HAS_SITE ? 'no site checkout' : !HAS_PHP ? 'no php' : false }, () => {
  const php = (code) => {
    const r = spawnSync(PHP, ['-r', code], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    return JSON.parse(r.stdout);
  };
  const req = (classes) => `foreach (${JSON.stringify(classes)} as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";`;

  it('LedgerSpend takes a request\'s things (hall_request, hreq-): one tradeable class, 1 to 500, no currants', () => {
    const out = php(`${req(['Economy', 'LedgerMath', 'LedgerSpend'])}
      use Groddle\\Minn\\LedgerSpend;
      $g = fn ($items, $c = 0) => ['items' => $items, 'currants' => $c];
      echo json_encode([
        LedgerSpend::accepts('hreq-00000000000000a1', 'hall_request', $g(['plank' => 10])),
        LedgerSpend::accepts('fdon-00000000000000a1', 'hall_request', $g(['plank' => 10])),
        LedgerSpend::accepts('hreq-00000000000000a1', 'hall_request', $g(['plank' => 10, 'board' => 1])),
        LedgerSpend::accepts('hreq-00000000000000a1', 'hall_request', $g(['plank' => 501])),
        LedgerSpend::accepts('hreq-00000000000000a1', 'hall_request', $g([], 50)),
        LedgerSpend::accepts('hreq-00000000000000a1', 'hall_request', $g(['plank' => 5], 3)),
      ]);`);
    assert.deepEqual(out, [true, false, false, false, false, false]);
  });

  it('LedgerCredits mails hall_goal credits with their letter; HallGoals shows only known fields', () => {
    const credits = readFileSync(join(SITE_DIR, 'src/LedgerCredits.php'), 'utf8');
    assert.match(credits, /'garden', 'hall_goal'\]/);
    assert.match(credits, /HallGoals::eventGroup\(\$ev\['id'\]\)/);
    assert.match(credits, /HallGoals::mailText\(\$ev\['id'\], \$groupName\)/);
    const out = php(`${req(['HallGoals'])}
      use Groddle\\Minn\\HallGoals;
      echo json_encode([
        HallGoals::shown(null, 12),
        HallGoals::shown(['status' => 'none'], 12),
        HallGoals::shown(['status' => 'ok', 'job' => '692', 'fulfilled' => 3, 'req' => ['id' => 'zille_mine', 'giant' => 'zille', 'target' => 80, 'total' => 10, 'by' => [['id' => 1, 'name' => '<b>Ada</b>', 'n' => 10]], 'mine' => 4], 'seed' => ['stage' => 2, 'kind' => 'trant_gas', 'tends' => ['water' => [1]]], 'secret' => 1], 12),
        HallGoals::mailText('cr-hgs-12-1-1'),
        HallGoals::mailText('cr-hgr-12-1-1'),
        HallGoals::mailText('cr-hgs-12-1-1', 'Sunday Club'),
        HallGoals::mailText('cr-hgr-12-1-1', 'Sunday Club'),
        HallGoals::eventGroup('cr-hgs-52-1765372144000-576'),
        HallGoals::eventGroup('cr-hgr-12-3992-1'),
        HallGoals::eventGroup('cr-q-12-1-1'),
        HallGoals::subject(HallGoals::mailText('cr-hgs-12-1-1', 'Sunday Club')),
        HallGoals::subject(HallGoals::mailText('cr-hgr-12-1-1', 'Sunday Club')),
      ]);`);
    assert.equal(out[0].on, false);
    assert.equal(out[1].hall, false);
    assert.equal(out[2].fulfilled, 3);
    assert.equal(out[2].req.by[0].name, 'Ada');
    assert.equal(out[2].req.mine, undefined);
    assert.equal(out[2].secret, undefined);
    assert.equal(out[2].seed.kind, 'trant_gas');
    assert.match(out[3], /mystery seed/);
    assert.match(out[4], /Giant's Request/);
    assert.equal(out[5], 'Sunday Club harvested its mystery seed. Here is your share of what it grew. Thank you for tending it!');
    assert.equal(out[6], "The Group Hall for Sunday Club fulfilled this week's Giant's Request. Thank you for helping! Here is a little something for the hall.");
    assert.deepEqual([out[7], out[8], out[9]], [52, 12, 0]);
    assert.deepEqual([out[10], out[11]], ['Your mystery seed harvest', "Giant's Request reward"]);
  });

  it('the group goals route is members only and off by default', () => {
    const src = readFileSync(join(SITE_DIR, 'src/HallGoals.php'), 'utf8');
    assert.match(src, /'\/groddle\/v1\/groups\/\{id:\\d\+\}\/goals'/);
    assert.match(src, /Groups::MEMBERS/);
    assert.match(src, /public const OPTION = 'groddle_hall_goals'/);
    assert.match(readFileSync(join(SITE_DIR, 'src/Extension.php'), 'utf8'), /new HallGoals\(\$minn\)/);
    assert.match(readFileSync(join(SITE_DIR, 'src/HallLibrary.php'), 'utf8'), /'requests' => HallGoals::fulfilled/);
  });
});


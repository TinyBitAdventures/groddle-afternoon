/**
 * Report #1820 (Austin 2026-12-24: "Allow all visitors to tend treehouse trees"): the trees in the
 * Patches of someone's treehouse yard take a visitor's pet, water and harvest as the trees on their
 * home street do, by the same path: the site's view names them (src/HomeYard.php placeAnimalsView, "t:patch:0",
 * "t1:patch:0" in a treehouse past the first), features/yard-verbs-mp-feature.js draws them to use and
 * asks first, the server checks the visitor stands in that treehouse (home_yard.go; home_yard_test.go),
 * the site judges the act against the owner's stored yard and the acts still waiting, and the owner's
 * game applies it to that treehouse's Patches. A Seedling's pet too, as on the street. Digging, tending
 * and planting a Patch there stay the owner's.
 * Run: node --test tests/treehouse-visitor-trees-1820.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';

import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.height = 210; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class Sprite extends Display { constructor(texture) { super(); this.texture = texture; } destroy() { this.destroyed = true; } }
class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } }
const pixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite, Rectangle }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };
globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };

const { visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=8180ab3c');
const { yardVerbsMpFeature } = await import('../public/js/features/yard-verbs-mp-feature.js?v=e2947dd8');
const { applyYardAct, barePlaceAnswer, normalizeYardActs, normalizeYardView } = await import('../public/js/yard-verbs-mp.js?v=56c16efc');
const { visitSceneTsid } = await import('../public/js/neighbours-mp.js?v=47a6a989');
const { homeLiveParts, visitSceneKey } = await import('../public/js/home-live.js?v=40923b85');
const { TREEHOUSE } = await import('../public/js/treehouse.js?v=4d2864bf');

const MIN = 60000;
const now = Date.now();
const Y = TREEHOUSE.yard;
const patch = (id, rx) => ({ id, protoClass: 'proto_patch', endClass: 'patch', rx, wear: 0, placedAt: 1 });
const YARD = { yard: 'tree', items: [patch(2, Y.patches[0]), patch(3, Y.patches[1]), patch(4, Y.patches[2])], gardens: {} };
const tree = (over = {}, classId = 'trant_fruit') => ({ classTsid: 'patch', kind: 'patch', stage: 'tree', since: now - 90 * MIN, dueAt: 0, seedling: null, tree: { classId, grownAt: now - 90 * MIN, lastCycleAt: now, resetAt: now, state: { classTsid: classId, maturity: 8, health: 8, fruitCount: 12, fruitCapacity: 40, harvestsToday: 0, petted: false, watered: false, ...over } } });
const seedling = () => ({ classTsid: 'patch', kind: 'patch', stage: 'seedling', since: now, dueAt: 0, seedling: { trantClass: 'trant_spice', beanClass: 'bean_spice', plantedAt: now, minAt: now + 60 * MIN, maxAt: now + 200 * MIN, upgradeGrowLevel: 0, petted: 1, petters: 1, growLevel: 0, thirdPetAt: 0 } });
const bare = () => ({ classTsid: 'patch', kind: 'patch', stage: 'clean', since: now, dueAt: now + 90 * MIN });
const PLOTS = () => ({ 'patch:0': tree(), 'patch:1': seedling(), 'patch:2': bare() });

// —— The visit: a page with a stand-in engine, and the site's answer for a treehouse ——

/** The site's answer for someone's treehouse (HomeYard::placeAnimalsView). */
function answer(place = 'treehouse', prefix = 't:') {
  const plots = PLOTS();
  return { owner: 7, name: 'Kit', place, cult: YARD, patches: [], trees: Object.keys(plots).map((k, i) => ({ key: prefix + k, rx: Y.patches[i], plot: plots[k] })), animals: [], sticks: [], machines: [], rocks: [], nodes: [], mine: {} };
}

let yard = answer();
let asked = [];
let waiting = [];
globalThis.fetch = async (url) => {
  const u = String(url);
  if (/homes\/7\/yard/.test(u)) asked.push(u);
  const body = /homes\/7\/yard/.test(u) ? yard : /homes\/yard/.test(u) ? { acts: waiting } : {};
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(body)), text: async () => '' };
};
const sent = [];
const handlers = {};
const client = { state: 'online', me: { id: 9 }, on: (ev, fn) => { (handlers[ev] ||= []).push(fn); }, send: (t, m) => sent.push({ t, ...m }) };
const hear = (ev, msg) => (handlers[`msg:${ev}`] || []).forEach((fn) => fn(msg));
const registered = new Set();
const slots = {};
const toasts = [];
const ran = [];
const engine = new Proxy({
  mode: 'multiplayer',
  started: true,
  streetTsid: visitSceneTsid(7, 'treehouse'),
  PIXI: pixi,
  entityLayer: new Display(),
  register(t) { registered.add(t); return t; },
  unregister(t) { registered.delete(t); },
  query: (k) => (k === 'realtimeClient' ? client : null),
  toast: (m) => toasts.push(m),
  homeContext: () => ({ inHome: false }),
  executeVerb: (t, verbId) => ran.push(`${t.yardVisit?.id}:${verbId}`),
  streetSlot: (id, tsid) => (slots[`${id}:${tsid}`] ||= {}),
  activeBuffIds: () => ['max_luck'],
  inv: { watering_can: 1, hoe: 1, shovel: 1, bean_plain: 1 },
  pc: { energy: 100, maxEnergy: 100, imaginationUpgrades: [] },
  toolState: {},
  learnedSkills: [],
  worldW: 1400,
  worldLeft: Y.left,
  platforms: [],
}, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : () => undefined) });

let clock = 0;
/** Ticks the feature until the visit at `tsid` is drawn. */
async function visitAt(tsid) {
  engine.streetTsid = tsid;
  yardVerbsMpFeature.onStreetClear();
  for (let i = 0; i < 60; i += 1) {
    clock += 400;
    yardVerbsMpFeature.onTick(16, clock, engine);
    const v = globalThis.groddleYard?.visit;
    if (v?.tsid === tsid) return v;
    await new Promise((r) => setTimeout(r, 5));
  }
  return null;
}
const asks = () => sent.filter((m) => m.t === 'home_yard').map((m) => `${m.kind}:${m.id}:${m.verb}`);

describe('#1820 a visitor in someone\'s treehouse', () => {
  it('the trees in its yard are there to use, on the yard\'s floor, with the home street\'s visitor verbs', async () => {
    const visit = await visitAt(visitSceneTsid(7, 'treehouse'));
    assert.ok(visit, 'the visit is drawn');
    const t = visit.trees.get('patch:0');
    assert.ok(t, 'the tree in the first Patch is a tree of the visit');
    assert.equal(registered.has(t.target), true, 'something to click');
    assert.deepEqual([t.sprite.x, t.sprite.y], [Y.patches[0], Y.floorY + 2], 'on the yard\'s floor, not the deck\'s');
    const verbs = yardVerbsMpFeature.decorateVerbs(t.target, ['pet', 'water', 'harvest', 'talk_to', 'poison', 'remove', 'trantsform'].map((id) => ({ id })));
    assert.deepEqual(verbs.map((v) => v.id), ['pet', 'water', 'harvest', 'talk_to'], 'poison, remove and trantsform are the owner\'s');
  });

  it('each verb asks the site first, named as that treehouse\'s, and runs on its yes; a refusal runs nothing', async () => {
    const visit = await visitAt(visitSceneTsid(7, 'treehouse'));
    const t = visit.trees.get('patch:0').target;
    sent.length = 0;
    ran.length = 0;
    assert.equal(yardVerbsMpFeature.runVerbOverride(t, 'harvest', engine), true);
    assert.deepEqual(asks(), ['tree:t:patch:0:harvest']);
    assert.deepEqual(ran, [], 'nothing before the site\'s yes');
    hear('home_yard_done', { req: sent.at(-1).req, owner: 7, status: 'settled', act: { kind: 'tree', target: 't:patch:0', verb: 'harvest', took: 2 }, added: 8 });
    assert.deepEqual(ran, ['patch:0:harvest']);
    yardVerbsMpFeature.runVerbOverride(t, 'pet', engine);
    hear('home_yard_done', { req: sent.at(-1).req, owner: 7, status: 'refused', why: 'tended', text: 'no' });
    assert.deepEqual(ran, ['patch:0:harvest'], 'refused: not run');
  });

  it('a treehouse past the first is asked and named as its own', async () => {
    yard = answer('treehouse:1', 't1:');
    asked = [];
    sent.length = 0;
    const visit = await visitAt(visitSceneTsid(7, 'treehouse', 1));
    assert.ok(asked.some((u) => /place=treehouse(:|%3A)1/.test(u)), String(asked));
    yardVerbsMpFeature.runVerbOverride(visit.trees.get('patch:0').target, 'harvest', engine);
    assert.deepEqual(asks(), ['tree:t1:patch:0:harvest']);
    yard = answer();
  });

  it('a Seedling takes a pet, and bare Patches take dig, tend and plant as on the street (#2241)', async () => {
    const visit = await visitAt(visitSceneTsid(7, 'treehouse'));
    const s = visit.plots.get('patch:1').target;
    const p = visit.plots.get('patch:2').target;
    assert.deepEqual(yardVerbsMpFeature.verbsFor(s).map((v) => v.id), ['pet']);
    const bareIds = yardVerbsMpFeature.verbsFor(p).map((v) => v.id.split(':')[0]);
    assert.ok(bareIds.includes('dig'), `bare patch should offer dig: ${bareIds}`);
    assert.ok(bareIds.includes('plant'), `bare patch should offer plant: ${bareIds}`);
    assert.equal(p.emptyMenuGrowl, undefined);
    sent.length = 0;
    yardVerbsMpFeature.runVerb(p, 'dig');
    assert.deepEqual(asks(), ['plot:t:patch:2:dig']);
    assert.equal(engine.inv.bean_plain, 1);
  });

  it('another visitor\'s act there lands on my copy; one on the street\'s tree of the same number does not', async () => {
    const visit = await visitAt(visitSceneTsid(7, 'treehouse'));
    const state = visit.trees.get('patch:0').state;
    hear('home_yard_acted', { owner: 7, from: { id: 11, name: 'Cy' }, act: { id: 'yd-00000000000000a1', kind: 'tree', target: 'patch:0', verb: 'water', took: 0, at: Date.now() } });
    assert.equal(state.watered, false, 'the street\'s');
    hear('home_yard_acted', { owner: 7, from: { id: 11, name: 'Cy' }, act: { id: 'yd-00000000000000a2', kind: 'tree', target: 't:patch:0', verb: 'water', took: 0, at: Date.now() } });
    assert.equal(state.watered, true);
    hear('home_yard_acted', { owner: 7, from: { id: 11, name: 'Cy' }, act: { id: 'yd-00000000000000a3', kind: 'tree', target: 't:patch:0', verb: 'harvest', took: 5, at: Date.now() } });
    assert.equal(state.fruitCount, 7, 'their fruit is gone from mine');
  });

  it('a site from before it sends no trees: the scene\'s stills stay and nothing is drawn twice', () => {
    const old = answer();
    delete old.trees;
    assert.deepEqual(normalizeYardView(barePlaceAnswer(old)).patches, []);
  });
});

describe('#1820 the treehouse\'s scene draws each Patch once', () => {
  const view = (yardLive) => ({ owner: { id: 7, name: 'Kit' }, home: { owned: true, style: 'meadow' }, homes: { treehouse: { placed: [], yard: YARD, plots: PLOTS(), ...(yardLive ? { yardLive: true } : {}) } } });
  const stills = (v) => {
    const drawn = [];
    const eng = new Proxy({ PIXI: pixi, entityLayer: new Display(), fxLayer: new Display() }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
    visitorHomeScene(eng, v, 'treehouse', { drawn }).populate(eng);
    return drawn.filter((d) => d.part === 'patch').length;
  };
  it('no stills where the site says the yard is live (yardLive); stills from an older site', () => {
    assert.equal(stills(view(true)), 0);
    assert.equal(stills(view(false)), 3);
  });
  it('a live yard\'s tree changing is the yard\'s to redraw, not a new scene', () => {
    const a = view(true);
    const b = view(true);
    b.homes.treehouse.plots['patch:0'].tree.state.fruitCount = 1;
    assert.equal(visitSceneKey(a), visitSceneKey(b));
  });
});

describe('#1820 the owner\'s game', () => {
  it('applies a visitor\'s tree acts to that treehouse\'s Patches, and says so', async () => {
    slots['patches:RH_HOME_TREE'] = { plots: PLOTS() };
    slots['patches:RH_HOME_EXT'] = { plots: PLOTS() };
    client.me.id = 7;
    try {
      hear('home_yard_acted', { owner: 7, from: { id: 9, name: 'Bo' }, act: { id: 'yd-00000000000000b1', kind: 'tree', target: 't:patch:0', verb: 'harvest', took: 5, at: Date.now() } });
      hear('home_yard_acted', { owner: 7, from: { id: 9, name: 'Bo' }, act: { id: 'yd-00000000000000b2', kind: 'plot', target: 't:patch:1', verb: 'pet', took: 0, at: Date.now() } });
    } finally {
      client.me.id = 9;
    }
    assert.equal(slots['patches:RH_HOME_TREE'].plots['patch:0'].tree.state.fruitCount, 7);
    assert.equal(slots['patches:RH_HOME_TREE'].plots['patch:1'].seedling.petted, 2);
    assert.equal(slots['patches:RH_HOME_EXT'].plots['patch:0'].tree.state.fruitCount, 12, 'the street\'s tree is another');
    assert.equal(globalThis.groddleYard.state().lastLine, 'Bo petted your Seedling.');
  });
  it('applies bare Patch work on a treehouse or apartment Patch (#2241), and drops missing Patches', () => {
    const row = (kind, target, verb, extra = {}) => ({ id: 'yd-00000000000000c1', kind, target, verb, at: 1, ...extra });
    for (const ok of [row('plot', 't:patch:0', 'dig'), row('plot', 't:patch:0', 'tend'), row('plot', 't:patch:0', 'plant', { what: 'bean_plain' }), row('plot', 'p:patch:0', 'dig')]) {
      assert.equal(normalizeYardActs([ok]).length, 1, `${ok.kind} ${ok.target} ${ok.verb}`);
    }
    // #1851 (2026-12-27): its yard's rocks and nodes are a visitor's too, as the street's are.
    assert.deepEqual(normalizeYardActs([row('rock', 't:rock:0', 'mine')]).map((a) => [a.kind, a.target, a.place]), [['rock', 'rock:0', 'treehouse']]);
    assert.deepEqual(normalizeYardActs([row('tree', 't2:patch:0', 'water')]).map((a) => [a.target, a.place]), [['patch:0', 'treehouse:2']]);
    assert.equal(applyYardAct({ plots: {} }, normalizeYardActs([row('tree', 't:patch:0', 'water')])[0]), null, 'a Patch gone since: nothing');
  });
  it('a treehouse tree the owner tends is a yard change visitors read again', () => {
    const save = (plots, key = 'RH_HOME_TREE') => ({ systems: { home: { owned: true }, features: {} }, world: { streets: { [key]: { features: { patches: { plots } } } } } });
    const a = homeLiveParts(save(PLOTS()));
    const more = PLOTS();
    more['patch:0'].tree.state.fruitCount = 0;
    assert.notDeepEqual(homeLiveParts(save(more)).yard, a.yard);
    assert.notDeepEqual(homeLiveParts(save(more, 'RH_HOME_TREE_1')).yard, homeLiveParts(save(PLOTS(), 'RH_HOME_TREE_1')).yard);
  });
});

// —— The site (src/HomeYard.php) ——

describe('#1820 the site: a treehouse\'s trees by the home street\'s rules', { skip: skipSite }, () => {
  const save = {
    systems: { home: { owned: true }, features: { homes: { cult: { items: [] }, treehouse: { placed: [], yard: YARD }, treehouseRooms: { 1: { placed: [], yard: { yard: 'tree', items: [patch(2, -1517)], gardens: {} } } } } } },
    world: { streets: { RH_HOME_TREE: { features: { patches: { plots: PLOTS() } } }, RH_HOME_TREE_1: { features: { patches: { plots: { 'patch:0': tree({ fruitCount: 3 }) } } } } } },
  };
  const run = (body, s = save) => JSON.parse(execFileSync(PHP, ['-r', `foreach (['HomePool', 'HomeYard', 'Neighbours'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeYard as Y; use Groddle\\Minn\\Neighbours as N; $s = json_decode(${JSON.stringify(JSON.stringify(s))}); ${body}`]).toString());
  /** The route's own steps (HomeYard::act): the act by its wire id, the acts waiting and the visitor's uses today. */
  const judge = (kind, id, verb, waitingActs = [], uses = {}) => run(`$id = ${JSON.stringify(id)}; if (!Y::validId(${JSON.stringify(kind)}, $id)) { echo json_encode(['why' => 'invalid']); return; } $p = Y::placeOf($id); echo json_encode(Y::judge(Y::rules(), Y::placeState($s, $p), Y::placeRows(json_decode(${JSON.stringify(JSON.stringify(waitingActs))}, true), $p), Y::placeKeyed(json_decode(${JSON.stringify(JSON.stringify(uses))}, true), $p), [], ${JSON.stringify(kind)}, Y::bare($id), ${JSON.stringify(verb)}, ${now}));`);
  const act = (target, verb, took = 0, kind = 'tree') => ({ id: 'yd-00000000000000d1', kind, target, verb, took, what: '', at_ms: now - 1000 });

  it('pet, water and harvest: the street\'s answers, pool and fruit', () => {
    assert.deepEqual(judge('tree', 't:patch:0', 'pet'), { pool: 'trant:pet' });
    assert.deepEqual(judge('tree', 't:patch:0', 'water'), { pool: 'trant:water' });
    const h = judge('tree', 't:patch:0', 'harvest');
    assert.equal(h.pool, 'trant:harvest');
    assert.ok(h.took > 0 && h.got.cherry === h.took, JSON.stringify(h));
    assert.equal(judge('tree', 't1:patch:0', 'harvest').took, Math.min(3, h.took), 'the second treehouse\'s own tree');
    assert.equal(judge('plot', 't:patch:1', 'pet').pool, 'patch_seedling:pet');
  });

  it('two visitors at once: the second sees what the first took; my own day limit is this tree\'s', () => {
    assert.equal(judge('tree', 't:patch:0', 'harvest', [act('t:patch:0', 'harvest', 11)]).took, 1, 'one fruit was left');
    assert.equal(judge('tree', 't:patch:0', 'harvest', [act('t:patch:0', 'harvest', 12)]).why, 'empty');
    assert.equal(judge('tree', 't:patch:0', 'pet', [act('t:patch:0', 'pet')]).why, 'tended');
    assert.equal(judge('tree', 't:patch:0', 'harvest', [act('patch:0', 'harvest', 12), act('t1:patch:0', 'harvest', 12)]).pool, 'trant:harvest', 'other places\' acts are not this tree\'s');
    assert.equal(judge('tree', 't:patch:0', 'harvest', [], { 'harvest:t:patch:0': 99 }).why, 'limit');
  });

  it('allows bare Patch dig/plant (#2241), refuses poison/remove and doubled prefixes, and a rock or node not in there is gone', () => {
    assert.equal(judge('plot', 't:patch:2', 'dig').pool, 'patch:dig');
    assert.equal(judge('plot', 't:patch:2', 'plant').pool, 'patch:plant');
    assert.equal(judge('plot', 't:patch:2', 'tend').why, 'stage');
    for (const verb of ['poison', 'remove', 'trantsform']) assert.equal(judge('tree', 't:patch:0', verb).why, 'gone', verb);
    for (const [kind, id] of [['tree', 't:t:patch:0'], ['tree', 'p:t:patch:0'], ['tree', 't:b:patch:0']]) assert.equal(judge(kind, id, 'pet').why, 'invalid', id);
    for (const [kind, id] of [['rock', 't:rock:0'], ['node', 't:node:peat_1:0']]) assert.equal(judge(kind, id, 'pet').why, 'gone', id); // #1851
    assert.equal(judge('tree', 't:patch:7', 'pet').why, 'gone', 'no such Patch');
  });

  it('the view names them with the acts still waiting laid on, and my uses; an older page\'s `patches` stays empty', () => {
    const v = run(`echo json_encode(Y::placeAnimalsView($s, 'treehouse', ['harvest:t:patch:0' => 1, 'harvest:patch:0' => 3], json_decode(${JSON.stringify(JSON.stringify([act('t:patch:0', 'harvest', 5)]))}, true), ${now}));`);
    assert.deepEqual(v.trees.map((t) => [t.key, t.rx]), [['t:patch:0', -1517], ['t:patch:1', -1207], ['t:patch:2', -474]]);
    assert.equal(v.trees[0].plot.tree.state.fruitCount, 7);
    assert.deepEqual(v.patches, []);
    assert.deepEqual(v.mine, { 'harvest:t:patch:0': 1 });
    const second = run(`echo json_encode(Y::placeAnimalsView($s, 'treehouse:1', [], [], ${now}));`);
    assert.deepEqual(second.trees.map((t) => t.key), ['t1:patch:0']);
    assert.deepEqual(run(`echo json_encode(Y::placeAnimalsView($s, 'apartment', [], [], ${now})['trees']);`), []);
  });

  it('the visit says a kept yard is live, and a treehouse with none kept is not', () => {
    const slice = run(`echo json_encode(N::homesSlice($s, true));`);
    assert.equal(slice.treehouse.yardLive, true);
    assert.equal(slice.treehouseRooms['1'].yardLive, true);
    const none = JSON.parse(JSON.stringify(save));
    none.systems.features.homes.treehouse = { placed: [], yardLive: true };
    assert.equal(run('echo json_encode(N::homesSlice($s, true));', none).treehouse.yardLive, undefined);
  });
});

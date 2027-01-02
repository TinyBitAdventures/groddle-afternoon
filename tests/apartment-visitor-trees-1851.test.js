/**
 * W148 (Austin 2026-12-25; reports #1851, #1849, #1820): in an apartment, visitors let in pet, water and harvest the
 * trees in its Patches as in a treehouse (tests/treehouse-visitor-trees-1820.test.js), on a tower apartment's balcony
 * (homes.apartment.balcony) and in a Bottletree apartment's root cellar (homes.apartment.bogCellar): "p:patch:0",
 * "p1:patch:0" in an apartment past the first. Bare Patches stay the owner's; the gardens keep asking for the key.
 * The server's side: groddle-afternoon-server home_yard_places_test.go.
 * Run: node --test tests/apartment-visitor-trees-1851.test.js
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

const { visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=9d98b838');
const { yardVerbsMpFeature } = await import('../public/js/features/yard-verbs-mp-feature.js?v=7ac05d55');
const { applyYardAct, barePlaceAnswer, normalizeYardActs, normalizeYardView } = await import('../public/js/yard-verbs-mp.js?v=cf28b32d');
const { visitSceneTsid } = await import('../public/js/neighbours-mp.js?v=f4321834');
const { homeLiveParts, visitSceneKey } = await import('../public/js/home-live.js?v=40923b85');
const { BALCONY_BED, BOG_CELLAR_BED } = await import('../public/js/home-cultivation.js?v=cfa5b080');

const MIN = 60000;
const now = Date.now();
const patch = (id, rx) => ({ id, protoClass: 'proto_patch', endClass: 'patch', rx, wear: 0, placedAt: 1 });
const [NEAR, FRONT] = BALCONY_BED.spots;
const BALCONY = { yard: 'balcony', items: [patch(2, NEAR.x), patch(3, FRONT.x)], gardens: {} };
const CELLAR = { yard: 'bog_cellar', items: [patch(2, 600), patch(3, 855), patch(4, 1085)], gardens: {} };
const tree = (over = {}, classId = 'trant_fruit') => ({ classTsid: 'patch', kind: 'patch', stage: 'tree', since: now - 90 * MIN, dueAt: 0, seedling: null, tree: { classId, grownAt: now - 90 * MIN, lastCycleAt: now, resetAt: now, state: { classTsid: classId, maturity: 8, health: 8, fruitCount: 12, fruitCapacity: 40, harvestsToday: 0, petted: false, watered: false, ...over } } });
const seedling = () => ({ classTsid: 'patch', kind: 'patch', stage: 'seedling', since: now, dueAt: 0, seedling: { trantClass: 'trant_spice', beanClass: 'bean_spice', plantedAt: now, minAt: now + 60 * MIN, maxAt: now + 200 * MIN, upgradeGrowLevel: 0, petted: 1, petters: 1, growLevel: 0, thirdPetAt: 0 } });
const bare = () => ({ classTsid: 'patch', kind: 'patch', stage: 'clean', since: now, dueAt: now + 90 * MIN });
const PLOTS = () => ({ 'patch:0': tree(), 'patch:1': seedling(), 'patch:2': bare() });

/** The site's answer for someone's apartment (HomeYard::placeAnimalsView). */
function answer(cult = CELLAR, place = 'apartment', prefix = 'p:') {
  const plots = PLOTS();
  return { owner: 7, name: 'Kit', place, cult, patches: [], trees: cult.items.map((it, i) => ({ key: `${prefix}patch:${i}`, rx: it.rx, plot: plots[`patch:${i}`] })), animals: [], sticks: [], machines: [], rocks: [], nodes: [], mine: {} };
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
  streetTsid: visitSceneTsid(7, 'apartment'),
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
  worldLeft: 0,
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
const HERE = visitSceneTsid(7, 'apartment');

describe('W148 a visitor in someone\'s apartment', () => {
  it('a root cellar\'s trees stand on its floor, a balcony\'s each on its own bed, the front one over the other', async () => {
    let visit = await visitAt(HERE);
    assert.ok(asked.some((u) => /place=apartment/.test(u)), String(asked));
    assert.deepEqual([visit.trees.get('patch:0').sprite.x, visit.trees.get('patch:0').sprite.y], [600, BOG_CELLAR_BED.groundY + 2]);
    yard = answer(BALCONY);
    yard.trees[1].plot = tree();
    visit = await visitAt(HERE);
    const [a, b] = ['patch:0', 'patch:1'].map((k) => visit.trees.get(k).sprite);
    assert.deepEqual([a.x, a.y, b.x, b.y], [NEAR.x, NEAR.y + 2, FRONT.x, FRONT.y + 2]);
    assert.ok(b.zIndex > a.zIndex, 'the front bed over the one behind');
    yard = answer();
  });

  it('a tree\'s pet, water and harvest ask the site first, named as that apartment\'s, and run once on its yes', async () => {
    const visit = await visitAt(HERE);
    const t = visit.trees.get('patch:0').target;
    assert.deepEqual(yardVerbsMpFeature.decorateVerbs(t, ['pet', 'water', 'harvest', 'poison', 'remove'].map((id) => ({ id }))).map((v) => v.id), ['pet', 'water', 'harvest']);
    sent.length = 0;
    ran.length = 0;
    assert.equal(yardVerbsMpFeature.runVerbOverride(t, 'harvest', engine), true);
    assert.deepEqual(asks(), ['tree:p:patch:0:harvest']);
    assert.deepEqual(ran, []);
    const done = { req: sent.at(-1).req, owner: 7, status: 'settled', act: { kind: 'tree', target: 'p:patch:0', verb: 'harvest', took: 2 }, added: 8 };
    hear('home_yard_done', done);
    hear('home_yard_done', done);
    assert.deepEqual(ran, ['patch:0:harvest'], 'the harvest comes once, the same answer twice or not');
  });

  it('a bare Patch takes dig, tend and plant; a Seedling takes a pet; a further apartment\'s are its own', async () => {
    const visit = await visitAt(HERE);
    const p = visit.plots.get('patch:2').target;
    const bareIds = yardVerbsMpFeature.verbsFor(p).map((v) => v.id.split(':')[0]);
    assert.ok(bareIds.includes('dig'), `bare patch should offer dig: ${bareIds}`);
    assert.ok(bareIds.includes('plant'), `bare patch should offer plant: ${bareIds}`);
    assert.equal(p.emptyMenuGrowl, undefined);
    assert.deepEqual(yardVerbsMpFeature.verbsFor(visit.plots.get('patch:1').target).map((v) => v.id), ['pet']);
    sent.length = 0;
    yardVerbsMpFeature.runVerb(p, 'dig');
    assert.deepEqual(asks(), ['plot:p:patch:2:dig']);
    sent.length = 0;
    yard = answer(BALCONY, 'apartment:1', 'p1:');
    const second = await visitAt(visitSceneTsid(7, 'apartment', 1));
    yardVerbsMpFeature.runVerbOverride(second.trees.get('patch:0').target, 'water', engine);
    assert.deepEqual(asks(), ['tree:p1:patch:0:water']);
    yard = answer();
  });
});

describe('W148 the apartment\'s scene draws each Patch once', () => {
  const view = (street, yardLive) => ({ owner: { id: 7, name: 'Kit' }, home: { owned: true, style: 'meadow' }, apartment: { street, lot: 101 }, homes: { apartment: { placed: [], balcony: BALCONY, bogCellar: CELLAR, ...(yardLive ? { plots: PLOTS(), yardLive: true } : {}) } } });
  const stills = (v) => {
    const drawn = [];
    const eng = new Proxy({ PIXI: pixi, setData() {}, entityLayer: new Display(), fxLayer: new Display() }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
    visitorHomeScene(eng, v, 'apartment', { drawn }).populate(eng);
    return drawn.filter((d) => d.part === 'patch').length;
  };
  it('no stills where the site says its trees are live; stills from an older site', () => {
    assert.equal(stills(view('GTOWER0000001', true)), 0);
    assert.equal(stills(view('GTOWER0000001', false)), 2);
    assert.equal(stills(view('GQF0100000001', true)), 0, 'a Bottletree apartment\'s root cellar');
    assert.equal(stills(view('GQF0100000001', false)), 3);
  });
  it('a fruit off a live tree is no new scene', () => {
    const a = view('GTOWER0000001', true);
    const b = view('GTOWER0000001', true);
    b.homes.apartment.plots['patch:0'].tree.state.fruitCount = 1;
    assert.equal(visitSceneKey(a), visitSceneKey(b));
  });
});

describe('W148 the owner\'s game', () => {
  it('applies a visitor\'s tree acts to the apartment\'s Patches, takes no Patch work there, and tells visitors when a tree changes', () => {
    slots['patches:RH_HOME_APT'] = { plots: PLOTS() };
    slots['patches:RH_HOME_TREE'] = { plots: PLOTS() };
    client.me.id = 7;
    try {
      const act = { id: 'yd-00000000000000b1', kind: 'tree', target: 'p:patch:0', verb: 'harvest', took: 5, at: Date.now() };
      hear('home_yard_acted', { owner: 7, from: { id: 9, name: 'Bo' }, act });
      hear('home_yard_acted', { owner: 7, from: { id: 9, name: 'Bo' }, act });
    } finally {
      client.me.id = 9;
    }
    assert.equal(slots['patches:RH_HOME_APT'].plots['patch:0'].tree.state.fruitCount, 7, 'once');
    assert.equal(slots['patches:RH_HOME_TREE'].plots['patch:0'].tree.state.fruitCount, 12, 'the treehouse\'s tree is another');
    const row = (kind, target, verb, extra = {}) => ({ id: 'yd-00000000000000c1', kind, target, verb, at: 1, ...extra });
    // #2241: bare Patch verbs (dig, tend, plant) in an apartment reach the owner as that apartment's.
    for (const ok of [row('plot', 'p:patch:0', 'dig'), row('plot', 'p:patch:0', 'tend'), row('plot', 'p:patch:0', 'plant', { what: 'bean_plain' })]) {
      assert.deepEqual(normalizeYardActs([ok]).map((a) => [a.kind, a.target, a.verb, a.place]), [['plot', 'patch:0', ok.verb, 'apartment']]);
    }
    // #1851 (2026-12-27): its cellar's rocks and nodes are a visitor's too, as the street's are.
    assert.deepEqual(normalizeYardActs([row('node', 'p:node:peat_1:0', 'harvest')]).map((a) => [a.kind, a.target, a.place]), [['node', 'node:peat_1:0', 'apartment']]);
    assert.deepEqual(normalizeYardActs([row('tree', 'p2:patch:0', 'water')]).map((a) => [a.target, a.place]), [['patch:0', 'apartment:2']]);
    const save = (plots, key) => homeLiveParts({ systems: { home: { owned: true }, features: {} }, world: { streets: { [key]: { features: { patches: { plots } } } } } }).yard;
    const picked = PLOTS();
    picked['patch:0'].tree.state.fruitCount = 0;
    for (const key of ['RH_HOME_APT', 'RH_HOME_APT_1']) assert.notDeepEqual(save(picked, key), save(PLOTS(), key), key);
  });
});

describe('W148 the site: an apartment\'s trees by the treehouse\'s rules', { skip: skipSite }, () => {
  const plots = PLOTS();
  const save = {
    systems: { home: { owned: true }, features: { homes: { cult: { items: [] }, apartment: { placed: [], balcony: BALCONY, bogCellar: CELLAR }, apartmentRooms: { 1: { placed: [], balcony: { yard: 'balcony', items: [patch(2, 300)], gardens: {} } } }, treehouse: { placed: [], yard: { yard: 'treehouse', items: [patch(2, -1517)], gardens: {} } } } } },
    world: { streets: { RH_HOME_APT: { features: { patches: { plots } } }, RH_HOME_APT_1: { features: { patches: { plots: { 'patch:0': tree({ fruitCount: 3 }) } } } }, RH_HOME_TREE: { features: { patches: { plots } } } } },
  };
  const run = (body, s = save) => JSON.parse(execFileSync(PHP, ['-r', `foreach (['HomePool', 'HomeYard', 'Neighbours'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeYard as Y; use Groddle\\Minn\\Neighbours as N; $s = json_decode(${JSON.stringify(JSON.stringify(s))}); ${body}`]).toString());
  const judge = (kind, id, verb, { waitingActs = [], uses = {}, bog = true } = {}) => run(`$id = ${JSON.stringify(id)}; if (!Y::validId(${JSON.stringify(kind)}, $id)) { echo json_encode(['why' => 'invalid']); return; } $p = Y::placeOf($id); echo json_encode(Y::judge(Y::rules(), Y::placeState($s, $p, ${bog}), Y::placeRows(json_decode(${JSON.stringify(JSON.stringify(waitingActs))}, true), $p), Y::placeKeyed(json_decode(${JSON.stringify(JSON.stringify(uses))}, true), $p), [], ${JSON.stringify(kind)}, Y::bare($id), ${JSON.stringify(verb)}, ${now}));`);
  const act = (target, verb, took = 0, kind = 'tree') => ({ id: 'yd-00000000000000d1', kind, target, verb, took, what: '', at_ms: now - 1000 });

  it('pet, water and harvest: word for word the treehouse\'s answers, its fruit, its pool and its day limit', () => {
    for (const verb of ['pet', 'water', 'harvest']) assert.deepEqual(judge('tree', 'p:patch:0', verb), judge('tree', 't:patch:0', verb), verb);
    for (const place of ['p', 't']) {
      assert.equal(judge('tree', `${place}:patch:0`, 'harvest', { uses: { [`harvest:${place}:patch:0`]: 1 } }).why, 'limit', place);
      assert.equal(judge('tree', `${place}:patch:0`, 'harvest', { waitingActs: [act(`${place}:patch:0`, 'harvest', 12)] }).why, 'empty', place);
    }
    assert.equal(judge('tree', 'p1:patch:0', 'harvest', { bog: false }).pool, 'trant:harvest');
  });

  it('a bare Patch accepts dig and plant (#2241), owner-only tree verbs are refused, and a rock or node not in there is gone', () => {
    assert.equal(judge('plot', 'p:patch:2', 'dig').pool, 'patch:dig');
    assert.equal(judge('plot', 'p:patch:2', 'plant').pool, 'patch:plant');
    assert.equal(judge('plot', 'p:patch:2', 'tend').why, 'stage', 'already clean');
    assert.equal(judge('tree', 'p:patch:2', 'harvest').why, 'gone', 'no tree in it');
    for (const verb of ['poison', 'remove']) assert.equal(judge('tree', 'p:patch:0', verb).why, 'gone');
    for (const [kind, id] of [['rock', 'p:rock:0'], ['node', 'p:node:peat_1:0']]) assert.equal(judge(kind, id, 'pet').why, 'gone', id); // #1851: none in this cellar
    assert.equal(judge('tree', 'p:b:patch:0', 'pet').why, 'invalid');
  });

  it('the view and the visit name the root cellar\'s Patches in a Bottletree apartment and the balcony\'s in a tower\'s', () => {
    const keys = (place, bog) => run(`echo json_encode(array_map(static fn ($t) => [$t['key'], $t['rx']], Y::placeAnimalsView($s, '${place}', [], [], ${now}, ${bog})['trees']));`);
    assert.deepEqual(keys('apartment', true), [['p:patch:0', 600], ['p:patch:1', 855], ['p:patch:2', 1085]]);
    assert.deepEqual(keys('apartment', false), [['p:patch:0', NEAR.x], ['p:patch:1', FRONT.x]]);
    assert.deepEqual(keys('apartment:1', false), [['p1:patch:0', 300]]);
    const homes = run('$h = N::homesSlice($s, true); $l = N::liveApartments($h, $s, [0 => true, 1 => false]); echo json_encode([$h, $l]);');
    assert.equal(homes[0].apartment.yardLive, undefined, 'the slice it was made from is as it was');
    assert.deepEqual([homes[1].apartment.yardLive, Object.keys(homes[1].apartment.plots)], [true, ['patch:0', 'patch:1', 'patch:2']]);
    assert.deepEqual([homes[1].apartmentRooms['1'].yardLive, Object.keys(homes[1].apartmentRooms['1'].plots)], [true, ['patch:0']]);
  });
});

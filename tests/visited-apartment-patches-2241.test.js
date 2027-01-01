/**
 * #2241 (Nen visiting Yen's Bog Apartment `102 Froughtful Villa Apartments` `MPH_681_APT`):
 *   Part A: visitors can dig, tend, plant, and pet bare Patches in visited Apartments (balcony &
 *     Bog cellar), Treehouses, and Estates/Model homes (same visitor verbs as Home Streets,
 *     Main House Back Yards, and Extra Quarter Lots).
 *   Part B: visitors can see and click Restore on worn-down cultivations (`proto_patch`,
 *     `proto_dirt_pile`, `proto_metal_rock`, etc.) in Apartments, Treehouses, Estates, and
 *     Extra Quarter Lots, with wire IDs, project registration, token delivery, and site
 *     HomeStreet/HomeRestored persistence across all room types.
 *
 * Run: node --test tests/visited-apartment-patches-2241.test.js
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
globalThis.document ??= {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
};

const { PLOT_VERBS, ROOM_PLOT_VERBS, placePlotVerbs, normalizeYardActs } = await import('../public/js/yard-verbs-mp.js?v=748db903');
const {
  HOME_STREET_TEXT,
  missingRestoreWires,
  normalizeRestores,
  readWireId,
  restoreWireId,
  restoreYardMatchesPlace,
} = await import('../public/js/home-street-mp.js?v=4c44bde1');
const { visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=10c0861b');
const { homeStreetMpFeature } = await import('../public/js/features/home-street-mp-feature.js?v=d658b416');
const { projectApi } = await import('../public/js/features/street-jobs-feature.js?v=4e8baa68');
const { visitSceneTsid } = await import('../public/js/neighbours-mp.js?v=8ee4e8f7');
const { BOG_CELLAR_BED } = await import('../public/js/home-cultivation.js?v=31fe7489');

function php(classes, body) {
  const code = `foreach (${JSON.stringify(classes)} as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; ${body}`;
  return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
}

describe('#2241 Part A — bare Patches in Apartments, Treehouses, and Estates', () => {
  it('placePlotVerbs and ROOM_PLOT_VERBS expose tend, dig, pet, plant across all home types', () => {
    assert.deepEqual(ROOM_PLOT_VERBS, PLOT_VERBS);
    for (const place of ['street', 'yard', 'apartment', 'apartment:1', 'treehouse', 'treehouse:2', 'model:1', 'lot:1']) {
      assert.deepEqual(placePlotVerbs(place), ['tend', 'dig', 'pet', 'plant'], place);
    }
  });

  it('normalizeYardActs accepts dig, tend, plant, pet on apartment, treehouse, model, and lot patches', () => {
    const acts = normalizeYardActs([
      { id: 'yd-0000000000002241', kind: 'plot', target: 'p:patch:0', verb: 'dig' },
      { id: 'yd-0000000000002242', kind: 'plot', target: 'p:patch:0', verb: 'tend' },
      { id: 'yd-0000000000002243', kind: 'plot', target: 'p:patch:0', verb: 'plant', what: 'bean_fruit' },
      { id: 'yd-0000000000002244', kind: 'plot', target: 't:patch:1', verb: 'dig' },
      { id: 'yd-0000000000002245', kind: 'plot', target: 'm1:patch:0', verb: 'tend' },
      { id: 'yd-0000000000002246', kind: 'plot', target: 'l1:patch:0', verb: 'plant', what: 'bean_plain' },
    ]);
    assert.deepEqual(
      acts.map((a) => [a.place, a.target, a.verb]),
      [
        ['apartment', 'patch:0', 'dig'],
        ['apartment', 'patch:0', 'tend'],
        ['apartment', 'patch:0', 'plant'],
        ['treehouse', 'patch:1', 'dig'],
        ['model:1', 'patch:0', 'tend'],
        ['lot:1', 'patch:0', 'plant'],
      ],
    );
  });

  it('site HomeYard::judge allows dig, tend, plant on dirty/clean Patches in Bog apartment, balcony, treehouse, and estate', { skip: skipSite }, () => {
    const now = Date.now();
    const save = {
      systems: {
        home: { owned: true },
        features: {
          homes: {
            cult: { items: [] },
            apartment: {
              placed: [],
              bogCellar: { yard: 'bog_cellar', items: [{ id: 1, protoClass: 'proto_patch', endClass: 'patch', rx: 600, wear: 0, placedAt: 1 }] },
              balcony: { yard: 'balcony', items: [{ id: 1, protoClass: 'proto_patch', endClass: 'patch', rx: 300, wear: 0, placedAt: 1 }] },
            },
            treehouse: {
              placed: [],
              yard: { yard: 'tree', items: [{ id: 1, protoClass: 'proto_patch', endClass: 'patch', rx: -1517, wear: 0, placedAt: 1 }] },
            },
            modelRooms: {
              1: {
                placed: [],
                yard: { yard: 'model', items: [{ id: 1, protoClass: 'proto_patch', endClass: 'patch', rx: 500, wear: 0, placedAt: 1 }] },
              },
            },
          },
        },
      },
      world: {
        streets: {
          RH_HOME_APT: { features: { patches: { plots: { 'patch:0': { classTsid: 'patch', kind: 'patch', stage: 'dirty', since: 1, dueAt: 0 } } } } },
          RH_HOME_TREE: { features: { patches: { plots: { 'patch:0': { classTsid: 'patch', kind: 'patch', stage: 'clean', since: now, dueAt: now + 60000 } } } } },
          RH_HOME_MODEL_1: { features: { patches: { plots: { 'patch:0': { classTsid: 'patch', kind: 'patch', stage: 'dirty', since: 1, dueAt: 0 } } } } },
        },
      },
    };
    const res = php(
      ['HomePool', 'HomeYard'],
      `use Groddle\\Minn\\HomeYard as Y;
       $s = json_decode(${JSON.stringify(JSON.stringify(save))});
       $j = static fn (string $id, string $verb, bool $bog = false) => Y::judge(Y::rules(), Y::placeState($s, Y::placeOf($id), $bog), [], [], [], 'plot', Y::bare($id), $verb, ${now});
       echo json_encode([
         'bogTend' => $j('p:patch:0', 'tend', true),
         'bogDig' => $j('p:patch:0', 'dig', true),
         'balcTend' => $j('p:patch:0', 'tend', false),
         'treeDig' => $j('t:patch:0', 'dig', false),
         'treePlant' => $j('t:patch:0', 'plant', false),
         'modelTend' => $j('m1:patch:0', 'tend', false),
         'modelDig' => $j('m1:patch:0', 'dig', false),
         'badRemove' => $j('p:patch:0', 'remove', true),
       ]);`,
    );
    assert.equal(res.bogTend.pool, 'patch:tend');
    assert.equal(res.bogDig.pool, 'patch:dig');
    assert.equal(res.balcTend.pool, 'patch:tend');
    assert.equal(res.treeDig.pool, 'patch:dig');
    assert.equal(res.treePlant.pool, 'patch:plant');
    assert.equal(res.modelTend.pool, 'patch:tend');
    assert.equal(res.modelDig.pool, 'patch:dig');
    assert.equal(res.badRemove.why, 'gone', 'remove stays forbidden');
  });
});

describe('#2241 Part B — worn-down restoration projects across all home types', () => {
  it('restoreWireId and readWireId round-trip street, back, balcony, bog_cellar, tree, model, and lot yards', () => {
    const cases = [
      ['street', 'hix-5-1'],
      ['back', 'yix-5-1'],
      ['balcony', 'pix-5-1'],
      ['balcony:2', 'pix-5-1-2'],
      ['bog_cellar', 'cix-5-1'],
      ['bog_cellar:1', 'cix-5-1-1'],
      ['tree', 'tix-5-1'],
      ['tree:3', 'tix-5-1-3'],
      ['model:1', 'mix-5-1-1'],
      ['lot:2', 'lix-5-1-2'],
    ];
    for (const [yard, want] of cases) {
      const wire = restoreWireId(681, { id: 5, cycle: 1 }, yard);
      assert.equal(wire, want, yard);
      assert.deepEqual(readWireId(wire), { owner: 681, item: 5, cycle: 1, yard }, wire);
    }
    // Invalid room-0 / room-1 combos rejected.
    for (const badYard of ['model', 'lot', 'street:1', 'back:1', 'bogus']) {
      assert.equal(restoreWireId(681, { id: 5, cycle: 1 }, badYard), '', badYard);
    }
    for (const badWire of ['mix-5-1', 'lix-5-1', 'hix-5-1-1', 'yix-5-1-1', 'cix-5-1-0', 'xix-5-1']) {
      assert.equal(readWireId(badWire), null, badWire);
    }
  });

  it('restoreYardMatchesPlace and copy helpers match each room cleanly', () => {
    assert.equal(restoreYardMatchesPlace('bog_cellar', 'apartment', 0), true);
    assert.equal(restoreYardMatchesPlace('balcony', 'apartment', 0), true);
    assert.equal(restoreYardMatchesPlace('bog_cellar:1', 'apartment', 0), false);
    assert.equal(restoreYardMatchesPlace('bog_cellar:1', 'apartment', 1), true);
    assert.equal(restoreYardMatchesPlace('tree', 'treehouse', 0), true);
    assert.equal(restoreYardMatchesPlace('tree:1', 'treehouse', 1), true);
    assert.equal(restoreYardMatchesPlace('model:1', 'model', 1), true);
    assert.equal(restoreYardMatchesPlace('model:1', 'model', 2), false);
    assert.equal(restoreYardMatchesPlace('lot:1', 'lot', 1), true);
    assert.equal(HOME_STREET_TEXT.restorePlace('Yen', 'bog_cellar'), "in Yen's root cellar");
    assert.equal(HOME_STREET_TEXT.restoreKicker('Yen', 'balcony:1'), "Yen's balcony");
    assert.equal(HOME_STREET_TEXT.restorePlace('Yen', 'tree'), "in Yen's treehouse yard");
    assert.equal(HOME_STREET_TEXT.restorePlace('Yen', 'model:1'), "at Yen's estate");
  });

  it('missingRestoreWires scans Bog cellar, balcony, treehouse, model, and extra Quarter lot cults', () => {
    const homes = {
      cult: { items: [] },
      backCult: { items: [] },
      bogCult: { yard: 'bog_cellar', items: [{ id: 5, cycle: 1, depleted: true }] },
      aptCult: { yard: 'balcony', homeRoom: 1, items: [{ id: 6, cycle: 2, depleted: true }] },
      treeCult: { yard: 'tree', items: [{ id: 7, cycle: 1, depleted: true }] },
      modelRooms: new Map([[1, { cult: { yard: 'model', homeRoom: 1, items: [{ id: 8, cycle: 1, depleted: true }] } }]]),
      lotRooms: new Map([[2, { cult: { yard: 'back', homeRoom: 2, items: [{ id: 9, cycle: 1, depleted: true }] } }]]),
    };
    assert.deepEqual(
      missingRestoreWires(homes, 681, new Map()),
      ['pix-6-2-1', 'cix-5-1', 'tix-7-1', 'mix-8-1-1', 'lix-9-1-2'],
    );
  });

  it('visitor in Yen\'s Bog Apartment (MPH_681_APT) sees Restore verb on worn-down proto_patch and sends project_home token', async () => {
    // 1. drawVisitorYard tags the drawn proto container with _visitProto at the Bog cellar bed's coordinates.
    const view = {
      owner: { id: 681, name: 'Yen' },
      home: { owned: true, style: 'meadow' },
      apartment: { street: 'GQF0100000001', lot: 102 },
      homes: {
        apartment: {
          placed: [],
          bogCellar: {
            yard: 'bog_cellar',
            items: [{ id: 5, protoClass: 'proto_patch', endClass: 'patch', rx: 600, depleted: true, cycle: 1 }],
            gardens: {},
          },
        },
      },
    };
    const entityLayer = new Display();
    const buildEng = new Proxy(
      { PIXI: pixi, setData() {}, entityLayer, fxLayer: new Display() },
      { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) },
    );
    visitorHomeScene(buildEng, view, 'apartment', {}).populate(buildEng);
    const tagged = entityLayer.children.find((c) => c._visitProto?.id === 5);
    assert.ok(tagged, 'drawVisitorYard should tag the depleted proto_patch with _visitProto');
    assert.equal(tagged._visitProto.x, 600);
    assert.equal(tagged._visitProto.y, BOG_CELLAR_BED.groundY);

    // 2. homeStreetMpFeature detects MPH_681_APT, fetches ?place=apartment, registers restore project, draws Restore target.
    const askedUrls = [];
    const sent = [];
    const handlers = {};
    const registered = [];
    const client = {
      state: 'online',
      me: { id: 9, name: 'Nen' },
      on: (ev, fn) => { (handlers[ev] ||= []).push(fn); },
      send: (t, m) => sent.push({ t, ...m }),
    };
    const wire = restoreWireId(681, { id: 5, cycle: 1 }, 'bog_cellar');
    globalThis.fetch = async (url) => {
      const u = String(url);
      askedUrls.push(u);
      if (/homes\/681\/street/.test(u)) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: async () => ({
            owner: { id: 681, name: 'Yen' },
            signpost: [],
            poles: [],
            sales: [],
            boxes: [],
            restores: [{ job: wire, proto: 'proto_patch', yard: 'bog_cellar', item: 5, cycle: 1, mult: 1, rx: 600, token: 'tok.sig' }],
            towers: [],
          }),
          text: async () => '',
        };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}), text: async () => '' };
    };

    const origCatalog = projectApi.catalog;
    const origRegister = projectApi.register;
    const origRegistered = projectApi.registered;
    const regJobs = new Set();
    projectApi.catalog = () => ({
      restorations: { proto_patch: { label: 'Patch', phases: [{ classTsid: 'job_cult_patch' }] } },
      classes: { job_cult_patch: { title: 'Restore Patch', desc: 'Restore it' } },
    });
    projectApi.registered = (id) => regJobs.has(id);
    projectApi.register = (id) => { regJobs.add(id); return true; };

    try {
      const engine = new Proxy(
        {
          mode: 'multiplayer',
          started: true,
          streetTsid: visitSceneTsid(681, 'apartment'),
          PIXI: pixi,
          entityLayer,
          register(t) { registered.push(t); return t; },
          unregister() {},
          query: (k) => (k === 'realtimeClient' ? client : k === 'homeVisitHere' ? { owner: 681, name: 'Yen', room: 'apartment', floor: 0 } : null),
          homeContext: () => ({ inHome: false }),
          setData() {},
        },
        { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : () => undefined) },
      );

      homeStreetMpFeature.onTick(16, 1000, engine);
      for (let i = 0; i < 30; i += 1) {
        if (registered.some((t) => t.classId === 'mp_restore_proto')) break;
        await new Promise((r) => setTimeout(r, 10));
      }
      assert.ok(askedUrls.some((u) => /homes\/681\/street\?place=apartment/.test(u)), `asked URLs: ${askedUrls}`);
      const protoTarget = registered.find((t) => t.classId === 'mp_restore_proto');
      assert.ok(protoTarget, 'expected clickable mp_restore_proto target in Bog Apartment');
      assert.equal(protoTarget.state.wire, wire);
      assert.equal(protoTarget.sprite.x, 600);
      assert.equal(protoTarget.sprite.y, BOG_CELLAR_BED.groundY + 6);
      assert.deepEqual(homeStreetMpFeature.verbsFor(protoTarget).map((v) => v.id), ['restore']);
      assert.ok(sent.some((m) => m.t === 'project_home' && m.token === 'tok.sig'), 'project_home token sent to realtime server');
      homeStreetMpFeature.onStreetClear();
    } finally {
      projectApi.catalog = origCatalog;
      projectApi.register = origRegister;
      projectApi.registered = origRegistered;
    }
  });

  it('site HomeStreet::restore and HomeRestored::parse/applyRow handle Bog cellar, balcony, treehouse, model, and lot rooms', { skip: skipSite }, () => {
    const out = php(
      ['HomeStreet', 'HomeRestored'],
      `use Groddle\\Minn\\HomeStreet as S;
       use Groddle\\Minn\\HomeRestored as R;
       use Groddle\\Minn\\HomeKinds as K;
       $it = static fn (int $id) => (object) ['id' => $id, 'protoClass' => 'proto_patch', 'depleted' => true, 'cycle' => 1, 'lifeSteps' => 2];
       $rows = [
         'bog0' => S::restore(681, 'bog_cellar', $it(5)),
         'balc1' => S::restore(681, 'balcony:1', $it(6)),
         'tree0' => S::restore(681, 'tree', $it(7)),
         'model1' => S::restore(681, 'model:1', $it(8)),
         'lot2' => S::restore(681, 'lot:2', $it(9)),
         'badModel0' => S::restore(681, 'model', $it(8)),
       ];
       $parsed = [
         'bog0' => R::parse(['owner' => 681, 'job' => 'cix-5-1', 'kind' => 'restore', 'proto' => 'proto_patch', 'yard' => 'bog_cellar', 'end' => 'patch']),
         'balc1' => R::parse(['owner' => 681, 'job' => 'pix-6-1-1', 'kind' => 'restore', 'proto' => 'proto_patch', 'yard' => 'balcony:1', 'end' => 'patch']),
         'model1' => R::parse(['owner' => 681, 'job' => 'mix-8-1-1', 'kind' => 'restore', 'proto' => 'proto_patch', 'yard' => 'model:1', 'end' => 'patch']),
         'lot2' => R::parse(['owner' => 681, 'job' => 'lix-9-1-2', 'kind' => 'restore', 'proto' => 'proto_patch', 'yard' => 'lot:2', 'end' => 'patch']),
         'wrongYard' => R::parse(['owner' => 681, 'job' => 'cix-5-1', 'kind' => 'restore', 'proto' => 'proto_patch', 'yard' => 'balcony', 'end' => 'patch']),
         'keptLens' => array_map(static fn (string $y): int => strlen(K::yardKept($y)), ['street', 'back', 'balcony', 'bog_cellar', 'balcony:12', 'bog_cellar:12', 'tree:12', 'model:12', 'lot:12']),
       ];
       $state = json_decode(json_encode([
         'systems' => ['features' => ['homes' => [
           'apartment' => ['bogCellar' => ['items' => [['id' => 5, 'protoClass' => 'proto_patch', 'depleted' => true, 'cycle' => 1, 'wear' => 99, 'lifeSteps' => 1]]]],
           'apartmentRooms' => ['1' => ['balcony' => ['items' => [['id' => 6, 'protoClass' => 'proto_patch', 'depleted' => true, 'cycle' => 1, 'wear' => 99]]]]],
           'treehouse' => ['yard' => ['items' => [['id' => 7, 'protoClass' => 'proto_patch', 'depleted' => true, 'cycle' => 1, 'wear' => 99]]]],
           'modelRooms' => ['1' => ['yard' => ['items' => [['id' => 8, 'protoClass' => 'proto_patch', 'depleted' => true, 'cycle' => 1, 'wear' => 99]]]]],
           'lotRooms' => ['2' => ['yard' => ['items' => [['id' => 9, 'protoClass' => 'proto_patch', 'depleted' => true, 'cycle' => 1, 'wear' => 99]]]]],
         ]]],
       ]));
       $applied = [
         'bog0' => R::applyRow($state, ['job' => 'cix-5-1', 'kind' => 'restore', 'end' => 'patch', 'floor' => 0, 'at' => 12345]),
         'bog0Again' => R::applyRow($state, ['job' => 'cix-5-1', 'kind' => 'restore', 'end' => 'patch', 'floor' => 0, 'at' => 12345]),
         'balc1' => R::applyRow($state, ['job' => 'pix-6-1-1', 'kind' => 'restore', 'end' => 'patch', 'floor' => 0, 'at' => 12345]),
         'tree0' => R::applyRow($state, ['job' => 'tix-7-1', 'kind' => 'restore', 'end' => 'patch', 'floor' => 0, 'at' => 12345]),
         'model1' => R::applyRow($state, ['job' => 'mix-8-1-1', 'kind' => 'restore', 'end' => 'patch', 'floor' => 0, 'at' => 12345]),
         'lot2' => R::applyRow($state, ['job' => 'lix-9-1-2', 'kind' => 'restore', 'end' => 'patch', 'floor' => 0, 'at' => 12345]),
       ];
       echo json_encode(['rows' => $rows, 'parsed' => $parsed, 'applied' => $applied, 'bogItem' => $state->systems->features->homes->apartment->bogCellar->items[0]]);`,
    );
    assert.equal(out.rows.bog0.job, 'cix-5-1');
    assert.equal(out.rows.balc1.job, 'pix-6-1-1');
    assert.equal(out.rows.tree0.job, 'tix-7-1');
    assert.equal(out.rows.model1.job, 'mix-8-1-1');
    assert.equal(out.rows.lot2.job, 'lix-9-1-2');
    assert.equal(out.rows.badModel0, null);
    assert.equal(out.parsed.bog0.yard, 'bog_cellar');
    assert.equal(out.parsed.balc1.yard, 'balcony:1');
    assert.equal(out.parsed.model1.yard, 'model:1');
    assert.equal(out.parsed.lot2.yard, 'lot:2');
    assert.equal(out.parsed.wrongYard, null);
    assert.ok(out.parsed.keptLens.every((len) => len <= 8), `every yardKept must fit varchar(8): ${out.parsed.keptLens}`);
    assert.deepEqual(out.applied, { bog0: 'applied', bog0Again: 'stale', balc1: 'applied', tree0: 'applied', model1: 'applied', lot2: 'applied' });
    assert.equal(out.bogItem.depleted, undefined);
    assert.equal(out.bogItem.endClass, 'patch');
    assert.equal(out.bogItem.wear, 0);
    assert.equal(out.bogItem.lifeSteps, 2);
  });
});

/**
 * I441: the two arcade cottages are for the Testers' Lab only (Austin, 2026-12-25: "wire in the arcade cottages for the
 * testing lab only"; js/cottages.js LAB_COTTAGES, js/model-home.js ARCADE_COTTAGES, features/tester-lab-feature.js).
 *
 * - Nothing leads to one but the Lab's Prototype Teleporter: no signpost, no door, no Map card, no list a player reads.
 * - A tester of any tier goes in and comes back to the Lab; anyone else is turned back at every way the game has in.
 * - The realtime server's table gives each the class lab_home, which its street gate opens to testers alone
 *   (groddle-afternoon-server tester_lab_test.go TestTesterLabHomes).
 *
 * Run: node --test tests/i441-lab-cottages.test.js
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ARCADE_COTTAGES, MODEL_HOMES, isLabHome, isModelHome, modelHomeCard, modelHomeEcology } from '../public/js/model-home.js?v=a21769f4';
import { LAB_ART } from '../public/js/cottages.js?v=26835ce9';
import { TESTER_LAB_ARRIVE_SCREEN, TESTER_LAB_LABEL, TESTER_LAB_PROTOTYPES, TESTER_LAB_TSID } from '../public/js/tester-lab.js?v=64b7fbce';
import { enterLabHome, leaveTesterLab, returnFromWeirdRoom, testerLabFeature } from '../public/js/features/tester-lab-feature.js?v=dc9863b2';
import { mapSearchStreets, unlistedStreetWhy } from '../public/js/map-graph.js?v=56eddc23';
import { isNonCountingStreet } from '../public/js/exploration.js?v=4ac51529';
import { streetRows } from '../public/js/builder/api.js?v=86da755c';
import { facetCounts, searchDecos } from '../public/js/builder/deco-search.js?v=9b6a7ce7';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { buildModelHomes } from '../tools/model-home/build.mjs';
import { streetsData } from '../tools/build-realtime-streets.mjs';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'public/assets/streets');
const IDS = ARCADE_COTTAGES.map((h) => h.tsid);
const built = buildModelHomes();
const index = JSON.parse(built.files['index.json']);
const HOME = 'GLI2V0UN7RD1T2J';

/** A page: online as `boot` says, or solo (with ?qa=testerlab when `preview`), standing on `streetTsid`. */
function page({ online = false, boot = {}, preview = false, streetTsid = TESTER_LAB_TSID } = {}) {
  globalThis.GRODDLE_MP_BOOT = boot;
  const host = createFeatureHost([testerLabFeature]);
  const said = [];
  const engine = {
    mode: online ? 'multiplayer' : 'solo',
    streetTsid,
    street: { tsid: streetTsid, label: 'Hechey Track' },
    player: { x: 500, y: 600 },
    instanceHold: null,
    entered: [],
    said,
    param: (k) => (k === 'qa' && preview ? 'testerlab' : null),
    query: (hook, ...args) => host.query(hook, ...args),
    transientInstance: () => Boolean(engine.instanceHold),
    toast: (t) => said.push(t),
    pushActivity() {},
    playSound() {},
    setData() {},
    save() {},
    async enter(tsid, opts) {
      engine.entered.push([tsid, opts]);
      engine.streetTsid = tsid;
      return true;
    },
  };
  return { engine, host };
}
const PLAIN = { online: true, boot: { testerPoints: 25 } };
const TIER1 = { online: true, boot: { testerPoints: 26 } };

beforeEach(() => testerLabFeature._reset());

describe('I441: the arcade cottages are named nowhere a player looks', () => {
  it('two of them, apart from the model homes, and known by their own rule', () => {
    assert.deepEqual(IDS, ['GLI10NU4CT71617', 'GLI11DPLDT71MD4']);
    for (const id of IDS) {
      assert.equal(MODEL_HOMES.some((h) => h.tsid === id), false);
      assert.equal(isLabHome(id) && isLabHome(id.replace(/^G/, 'L')) && isModelHome(id), true);
      assert.equal(isNonCountingStreet(id), true);
      assert.deepEqual(modelHomeEcology(id).counts, {});
    }
    assert.equal(MODEL_HOMES.some((h) => isLabHome(h.tsid)), false);
  });

  it('no street in the game has a sign or a door to one', () => {
    const files = readdirSync(dir).filter((f) => /^G[A-Z0-9]+\.json$/.test(f));
    for (const f of files) {
      const text = built.files[f] || readFileSync(join(dir, f), 'utf8');
      const street = JSON.parse(text);
      if (IDS.includes(street.tsid)) continue;
      for (const id of IDS) assert.equal(text.includes(id.slice(1)), false, `${street.label} names ${id}`);
    }
    // Nor does anything say there is one missing: the others of each size are numbered straight on.
    for (const size of ['Small', 'Medium', 'Large']) {
      const names = MODEL_HOMES.filter((h) => h.row === `${size} Cottage Model Homes`).map((h) => h.label);
      assert.deepEqual(names, names.map((_, i) => `${size} Cottage Model Home ${i + 1}`));
    }
  });

  it('not the Map card, the street search, the finders and Encyclopedia, or the map maker', () => {
    for (const hubId of ['58', '67', '']) assert.equal(JSON.stringify(modelHomeCard({ hubId }) || '').match(/Arcade/), null);
    for (const id of IDS) {
      assert.equal(unlistedStreetWhy(id, '58'), 'members-only'); // finder.js, vendor-finder.js and the site's builders ask this
      assert.deepEqual([index.streets[id].unlisted, index.streets[id].label, index.streets[id].hubName], [true, TESTER_LAB_LABEL, '']);
    }
    const hubs = [{ hubId: '58', hubName: 'Groddle Meadow' }, { hubId: '67', hubName: 'x' }];
    assert.equal(mapSearchStreets(index.streets, hubs).some((r) => IDS.some((id) => r.value.includes(id))), false);
    assert.equal(streetRows(index).some((r) => IDS.includes(r.tsid)), false);
    const rows = [...LAB_ART, 'house_large_01'].map((name) => ({ name, family: 'house', layers: {}, bundle: 'corey3' }));
    assert.deepEqual(searchDecos(rows, 'house').map((r) => r.row.name), ['house_large_01']);
    assert.equal(facetCounts(rows, 'house').neverPlaced, 0);
  });

  it('its house decos are placed on no other street', () => {
    const drawn = (h) => built.homes.find((b) => b.home === h).street.layers.flatMap((l) => l.decos).map((d) => d.sprite);
    assert.deepEqual(ARCADE_COTTAGES.map((h) => drawn(h).find((n) => LAB_ART.includes(n))), [...LAB_ART]);
    for (const h of MODEL_HOMES) assert.equal(drawn(h).some((n) => LAB_ART.includes(n)), false);
  });
});

describe('I441: who gets into one', () => {
  it('a card on the Teleporter names both', () => {
    const card = TESTER_LAB_PROTOTYPES.find((p) => p.action === 'lab-homes');
    assert.deepEqual(card.rooms.map((r) => r.tsid), IDS);
    assert.doesNotMatch([card.name, card.desc].join(' '), /[–—]/);
  });

  it('a tester of the first tier goes in, is somewhere of the Lab\'s, and comes back to it', async () => {
    for (const how of [TIER1, { online: true, boot: { testerLab: true } }, { online: true, boot: { admin: true } }, { preview: true }]) {
      for (const h of ARCADE_COTTAGES) {
        testerLabFeature._reset();
        const { engine, host } = page(how);
        assert.equal(await enterLabHome(engine, h.tsid), true);
        assert.deepEqual(engine.entered[0], [h.tsid, { spawnX: h.arrive.x, spawnY: h.arrive.y, bypassFeatureGates: true, teleport: true }]);
        assert.equal(engine.instanceHold, null, 'others in it are seen');
        assert.equal(host.query('deadEndRun', engine), 'weird-room');
        assert.equal(host.query('instanceStreet', h.tsid, engine), true, 'no Teleportation Point, script or summons');
        assert.equal(host.query('skipStreetVisit', h.tsid, engine), true);
        assert.deepEqual(testerLabFeature.labelFor(h.tsid).street, TESTER_LAB_LABEL, 'what buddies are told');
        assert.deepEqual(testerLabFeature.snapPlaceHere(engine).place, 'tester_lab');
        // Its door leads to the Lab; the Map and signposts lead nowhere else from it.
        assert.equal(host.travelGate(TESTER_LAB_TSID, engine, {}).ok, true);
        assert.equal(host.travelGate(HOME, engine, {})?.ok, false);
        assert.equal(await returnFromWeirdRoom(engine), true);
        assert.equal(engine.streetTsid, TESTER_LAB_TSID);
      }
    }
  });

  it('leaving the Lab from inside one goes back where the tester came from', async () => {
    const { engine } = page({ ...TIER1, streetTsid: HOME });
    await enterLabHome(engine, IDS[0]);
    await leaveTesterLab(engine);
    assert.equal(engine.streetTsid, HOME);
  });

  it('somebody who is no tester is turned back by every way in', async () => {
    for (const how of [PLAIN, { online: false }]) {
      for (const id of [...IDS, ...IDS.map((t) => t.replace(/^G/, 'L'))]) {
        testerLabFeature._reset();
        const { engine, host } = page({ ...how, streetTsid: HOME });
        assert.equal(await enterLabHome(engine, id), false);
        assert.deepEqual(engine.entered, []);
        // The Map, a sign, a Snap, a script or a summons; then a page address, a saved place or an administrator's trip.
        for (const via of ['map', 'signpost', 'teleport', 'snap', 'summon', undefined]) assert.equal(host.travelGate(id, engine, { via })?.ok, false);
        assert.equal(host.travelGate(id, engine, { bypassFeatureGates: true })?.ok, false);
        const to = host.enterGate(id, engine);
        assert.ok(to?.tsid && !isLabHome(to.tsid) && to.tsid !== TESTER_LAB_TSID);
        assert.ok(!isLabHome(host.query('reloadLocation', { tsid: id, x: 1, y: 1 }, engine).tsid));
        // And were it loaded all the same, it does not keep them.
        engine.streetTsid = id;
        testerLabFeature.onStreetEnter({ tsid: id }, engine);
        await new Promise((r) => { setTimeout(r, 300); });
        assert.equal(isLabHome(engine.streetTsid), false);
      }
    }
  });

  it('a tester outside the Lab has no way in but the Lab, and a page saved in one opens in the Lab', () => {
    const { engine, host } = page({ ...TIER1, streetTsid: HOME });
    assert.equal(host.travelGate(IDS[0], engine, { via: 'map' })?.ok, false);
    assert.deepEqual(host.query('reloadLocation', { tsid: IDS[0], x: 1, y: 1 }, engine), { tsid: TESTER_LAB_TSID, ...TESTER_LAB_ARRIVE_SCREEN });
  });

  it('the realtime server is told whom to let in: class lab_home, never an ordinary street', () => {
    const { streets, refused } = streetsData(index);
    for (const id of IDS) assert.deepEqual([streets.includes(id), refused[id]], [true, 'lab_home']);
    for (const h of MODEL_HOMES) assert.equal(refused[h.tsid], undefined);
  });
});

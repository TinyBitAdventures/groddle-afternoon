/**
 * Resource Finder out of The Testers' Lab (Austin 2026-12-19: "move Resource Finder out of the lab for
 * everyone to use"): no Lab feature flag, no Lab prototype entry, and its queries answer a plain
 * online player with no Lab clearance and nothing in localStorage. Teleport Here on a picked row asks
 * the Map's own check (it called a canMapTeleport shape and an engine.teleportToStreet that never
 * existed, so the button stayed greyed with no reason).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _useStreetGraph } from '../public/js/street-graph.js?v=f8e1e050';
import * as finder from '../public/js/finder.js?v=627ea4a5';
import { finderFeature, finderTeleportCheck } from '../public/js/features/finder-feature.js?v=cc327097';
import { TESTER_LAB_GUIDE, TESTER_LAB_PROTOTYPES } from '../public/js/tester-lab.js?v=24e6b2ea';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const catalog = JSON.parse(readFileSync(join(pub, 'assets/content/finder.json'), 'utf8'));
const idx = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8'));
const rawGraph = JSON.parse(readFileSync(join(pub, 'assets/content/signpost-graph.json'), 'utf8'));
const otterlane = Object.entries(idx.streets).find(([, s]) => s.label === 'Otterlane')[0];

function plainOnlinePlayer(calls = []) {
  return {
    mode: 'multiplayer',
    started: true,
    streetTsid: otterlane,
    streetIndex: idx,
    param: () => '',
    query(name, ...args) {
      calls.push([name, ...args.slice(0, -1)]);
      if (name === 'mapRoute') return { ok: true, destination: { tsid: args[1]?.to }, stops: [args[1]?.to] };
      if (name === 'mapTeleport' && args[0] === 'check') return { ok: true, energyCost: 25, tooltip: 'Costs 25 energy' };
      return null;
    },
    toast() {},
    pushActivity() {},
  };
}

describe('Resource Finder is for everyone', () => {
  it('answers a plain online player (no Lab clearance, no flag in localStorage)', () => {
    const prevBoot = globalThis.GRODDLE_MP_BOOT;
    const prevStorage = globalThis.localStorage;
    const store = new Map();
    globalThis.GRODDLE_MP_BOOT = { testerLab: false, testerTier: 0, isAdmin: false };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
    try {
      finderFeature._reset();
      finderFeature._useCatalog(catalog);
      _useStreetGraph(rawGraph);
      const calls = [];
      const engine = plainOnlinePlayer(calls);

      const hit = finderFeature.finderForItem('metal_rock', engine);
      assert.equal(hit?.thing?.id, 'rock_metal_1', 'Where to find it shows on the item card');
      assert.ok(hit.nearest, 'with a nearest open street');

      assert.equal(finderFeature.finderSetDest({ row: hit.nearest, thing: hit.thing }, engine), true);
      assert.ok(calls.some(([n, a, o]) => n === 'mapRoute' && a === 'set' && o?.to === hit.nearest.tsid));
      assert.equal(finderFeature.finderAddStop({ row: hit.nearest, thing: hit.thing }, engine)?.ok, true);
      assert.equal(store.size, 0, 'nothing written to localStorage to turn it on');
    } finally {
      finderFeature._reset();
      _useStreetGraph(null);
      globalThis.GRODDLE_MP_BOOT = prevBoot;
      globalThis.localStorage = prevStorage;
    }
  });

  it('has no Lab flag left in the rules or the feature', () => {
    for (const gone of ['FINDER_FLAG_KEY', 'finderFlagOn', 'setFinderFlag', 'finderEnabled']) {
      assert.equal(gone in finder, false, `finder.js still exports ${gone}`);
    }
    assert.equal(typeof finderFeature.finderToggle, 'undefined', 'no Lab toggle query');
    const featSrc = readFileSync(join(pub, 'js/features/finder-feature.js'), 'utf8');
    assert.doesNotMatch(featSrc, /finderEnabled|setFinderFlag|btn\.hidden\s*=/, 'the Map Find button is never hidden');
  });

  it('leaves The Testers\' Lab list and guide', () => {
    assert.equal(TESTER_LAB_PROTOTYPES.some((p) => p.id === 'resource-finder' || /Resource Finder/.test(p.name)), false);
    const guide = TESTER_LAB_GUIDE.sections.map((s) => s.body).join('\n');
    assert.doesNotMatch(guide, /Resource Finder/);
    assert.match(guide, /Climb Lab, Host an Event, Group Library Card Catalog/);
    const labSrc = readFileSync(join(pub, 'js/features/tester-lab-feature.js'), 'utf8');
    assert.doesNotMatch(labSrc, /data-tlab-finder-toggle|data-tlab-launch-finder|finderToggle|finder\.js/);
  });

  it('Teleport Here on a picked row asks the Map\'s teleport check and goes the Map\'s way', () => {
    const calls = [];
    const engine = plainOnlinePlayer(calls);
    const row = { tsid: otterlane, label: 'Otterlane', hubId: '58', hubName: 'Groddle Meadow' };
    const tele = finderTeleportCheck(engine, row);
    assert.deepEqual(tele, { ok: true, energyCost: 25, tooltip: 'Costs 25 energy' });
    assert.deepEqual(calls[0], ['mapTeleport', 'check', { tsid: otterlane, label: 'Otterlane', hubId: '58', hubName: 'Groddle Meadow' }]);
    assert.equal(finderTeleportCheck({}, row).ok, false, 'no teleport feature: greyed, with a reason');
    assert.ok(finderTeleportCheck({}, row).error);
    const featSrc = readFileSync(join(pub, 'js/features/finder-feature.js'), 'utf8');
    assert.doesNotMatch(featSrc, /teleportToStreet|canMapTeleport/);
    assert.match(featSrc, /query\?\.\('mapTeleport', 'go', mapStreetOf\(row\), engine\)/);
  });

  it('on a phone the results sheet sits at the foot of the Map, not over the Find bar', () => {
    const featSrc = readFileSync(join(pub, 'js/features/finder-feature.js'), 'utf8');
    const phone = featSrc.slice(featSrc.indexOf('@media (max-width: 680px)'));
    assert.match(phone, /#map-panel \.map-card\.map-hub > \.rf-list,\s*\.rf-list \{\s*left: 6px; right: 6px; width: auto; top: auto; bottom: 6px;/,
      'the phone rule matches the desktop ID rule, so top: auto wins');
  });
});

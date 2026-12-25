/**
 * Apartment graphic preload & scene-texture readiness on slow links:
 * 1. waitForSceneTextures (js/start-backdrop.js) resolves immediately when all textures are loaded,
 *    awaits unsettled visible textures (including already-in-flight preloads) across chained rounds,
 *    skips hidden/culled/destroyed nodes, and caps waits at capMs so broken art never stalls entry.
 * 2. landingDecoNames (js/balcony-jump.js) collects the visible decos around a balcony-jump landing
 *    spot, prioritizing the tower exterior (abandoned_apt_base_1 / abandoned_apt_extension_1) and ground.
 * 3. balcony-jump-feature preloads landing decos while in an apartment; quarter-feature preloads
 *    apartment_room in tower hallways; game.js renderHomeScene, streetTripTo (!useFx), and
 *    neighbours-mp-feature await waitForSceneTextures before revealing/releasing the scene.
 *
 * Run: node --test tests/apartment-preload.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { waitForSceneTextures } from '../public/js/start-backdrop.js?v=e69844d6';
import { jumpLanding, landingDecoNames, towerStreetExit } from '../public/js/balcony-jump.js?v=9d9c4b69';
import { TOWERS } from '../public/js/tower-floors.js?v=8126f02d';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, 'public', p), 'utf8');
const street = (tsid) => JSON.parse(read(`assets/streets/${tsid}.json`));

describe('waitForSceneTextures', () => {
  it('resolves immediately without waiting when all visible textures are already settled', async () => {
    let waited = false;
    const settled = { id: 'ok', loaded: true };
    const rootNode = { children: [{ texture: { source: settled } }] };
    const ok = await waitForSceneTextures({
      roots: [rootNode],
      isSettled: (s) => s.loaded,
      whenSettled: () => { waited = true; return Promise.resolve(); },
      capMs: 1000,
    });
    assert.equal(ok, true);
    assert.equal(waited, false);
  });

  it('waits for pending visible textures (including already-in-flight preloads) and ignores hidden/culled ones', async () => {
    let resolveArt;
    const art = { id: 'apartment_room', loaded: false };
    const hidden = { id: 'hidden_art', loaded: false };
    const culled = { id: 'culled_art', loaded: false };
    const tree = {
      children: [
        { texture: { source: art } },
        { visible: false, texture: { source: hidden } },
        { culled: true, texture: { source: culled } },
      ],
    };
    const pending = waitForSceneTextures({
      roots: () => [tree],
      isSettled: (s) => s.loaded,
      whenSettled: (s) => {
        assert.equal(s.id, 'apartment_room', 'only visible unculled texture is waited on');
        return new Promise((r) => { resolveArt = r; });
      },
      capMs: 2000,
    });
    let finished = false;
    pending.then(() => { finished = true; });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(finished, false, 'holds until texture settles');
    art.loaded = true;
    resolveArt();
    assert.equal(await pending, true);
  });

  it('follows chained texture loads across rounds (e.g., secondary sprite added after load)', async () => {
    const first = { id: 'first', loaded: false };
    const second = { id: 'second', loaded: false };
    const tree = { children: [{ texture: { source: first } }] };
    const waitedIds = [];
    const ok = await waitForSceneTextures({
      roots: () => [tree],
      isSettled: (s) => s.loaded,
      whenSettled: async (s) => {
        waitedIds.push(s.id);
        s.loaded = true;
        if (s.id === 'first') tree.children.push({ texture: { source: second } });
      },
      capMs: 1000,
    });
    assert.equal(ok, true);
    assert.deepEqual(waitedIds, ['first', 'second']);
  });

  it('returns false at capMs when a texture never settles (never stalls entry)', async () => {
    const stuck = { id: 'stuck', loaded: false };
    const ok = await waitForSceneTextures({
      roots: [{ texture: { source: stuck } }],
      isSettled: (s) => s.loaded,
      whenSettled: () => new Promise(() => {}),
      capMs: 25,
    });
    assert.equal(ok, false);
  });
});

describe('landingDecoNames (balcony jump landing art preload)', () => {
  it('prioritizes the apartment tower exterior decos on Gregarious Grange and Sabudana Drama', () => {
    for (const id of ['gregarious', 'sabudana']) {
      const tower = TOWERS.find((t) => t.id === id);
      const exit = towerStreetExit(street(tower.lobby), tower);
      const land = jumpLanding(exit);
      const decos = landingDecoNames(street(exit.tsid), land);
      assert.ok(decos.length > 0 && decos.length <= 24, `${id}: bounded count (${decos.length})`);
      assert.ok(decos.includes('abandoned_apt_base_1'), `${id}: includes tower base`);
      assert.ok(decos.includes('abandoned_apt_extension_1'), `${id}: includes tower extension`);
    }
  });

  it('returns empty for missing or invalid inputs', () => {
    assert.deepEqual(landingDecoNames(null, { spawnX: 100 }), []);
    assert.deepEqual(landingDecoNames({ layers: [] }, null), []);
  });
});

describe('wiring across apartment entry, hallway preload, visitor apartment, and balcony jump', () => {
  it('game.js awaits waitForSceneTextures on non-inPlace renderHomeScene and seamless streetTripTo', () => {
    const game = read('game.js');
    const render = game.slice(game.indexOf('async function renderHomeScene('), game.indexOf('async function showLocationTransition('));
    assert.match(render, /if \(opts\.inPlace !== true\)\s*\{\s*await waitForSceneTextures\(/);
    const trip = game.slice(game.indexOf('async function streetTripTo('), game.indexOf('function energyCap('));
    assert.match(trip, /if \(!useFx \|\| !el\)\s*\{[\s\S]*?waitForSceneTextures\(/);
  });

  it('quarter-feature preloads apartment interior art in tower hallways', () => {
    const q = read('js/features/quarter-feature.js');
    assert.match(q, /APARTMENT\.art/);
    assert.match(q, /textureFromUrl\(`assets\/decos\/groddle\/\$\{name\}\.png`\)/);
  });

  it('neighbours-mp-feature awaits waitForSceneTextures under the loading card for visited homes/apartments', () => {
    const n = read('js/features/neighbours-mp-feature.js');
    assert.match(n, /onMid: async \(\) => \{\s*setup\(\);[\s\S]*?waitForSceneTextures\(/);
  });

  it('balcony-jump-feature preloads landing street decos when prefetching the tower street', () => {
    const bj = read('js/features/balcony-jump-feature.js');
    assert.match(bj, /landingDecoNames\(street, landing\)/);
    assert.match(bj, /textureFromUrl\(url\)/);
  });
});

/**
 * #1343: Mountain Climbing Track (climb-lab-feature.js) threw ReferenceError: CLIMB_TUNING is not
 * defined in onStreetEnter, causing game.js to fall back to Hechey Track.
 *
 * Run: node --test tests/climb-lab-1343.test.js
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import { CLIMB_LAB_TSID, CLIMB_TUNING } from '../public/js/climb-lab.js?v=412b97ee';
import { startClimbLab } from '../public/js/climb-lab-boot.js?v=d6588b6c';
import { climbLabStreet } from '../public/js/climb-lab-street.js?v=e43f569f';
import { climbLabFeature, climbLabFeatureState } from '../public/js/features/climb-lab-feature.js?v=defc8c1f';
import { canUseOnlineReports, reportContext } from '../public/js/features/bug-report-feature.js?v=347f1b76';
import { bootMapVisit, clearMapVisit, mapVisit, mapVisitParams } from '../public/js/map-visit.js?v=011767af';
import { createBrowserSaveStore } from '../public/js/save-store.js?v=73050a51';
import { TESTER_LAB_PROTOTYPES } from '../public/js/tester-lab.js?v=ba8e4edc';
import { countItem } from '../public/js/inventory.js?v=f2b875a0';
import { fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const DATA = JSON.parse(readFileSync(join(root, 'public/assets/lab/climb-lab.json'), 'utf8'));

function makeEngine() {
  const data = {};
  const targets = [];
  let packRefreshed = 0;
  return {
    streetTsid: CLIMB_LAB_TSID,
    PIXI: fakePixi,
    entityLayer: new fakePixi.Container(),
    inv: {},
    player: { x: 200, y: Number(DATA.height) + Number(DATA.groundY || 0), vx: 0, vy: 0, rotation: 0, onGround: true, scale: { x: 1, y: 1 } },
    setData: (k, v) => { data[k] = v; },
    refreshPack: () => { packRefreshed += 1; },
    register: (t) => { targets.push(t); return t; },
    unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
    toast: () => {},
    get data() { return data; },
    get targets() { return targets; },
    get packRefreshed() { return packRefreshed; },
  };
}

let lastEngine = null;
afterEach(() => {
  if (lastEngine) climbLabFeature.onStreetClear(lastEngine);
  climbLabFeatureState.on = false;
  lastEngine = null;
  clearMapVisit();
});

describe('#1343: climbLabFeature.onStreetEnter enters the Mountain Climbing Track cleanly', () => {
  it('does not throw ReferenceError and grants CLIMB_TUNING.novice.needs items', async () => {
    const prevPixi = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    try {
      const started = await startClimbLab('?climblab=novice&climbpanel=0', {
        mode: 'solo',
        fetchJson: async () => DATA,
      });
      assert.equal(started?.tsid, CLIMB_LAB_TSID);

      const street = climbLabStreet(DATA);
      const engine = makeEngine();
      lastEngine = engine;

      assert.doesNotThrow(() => climbLabFeature.onStreetEnter(street, engine));
      assert.equal(engine.data.climbLab, '1');
      assert.equal(engine.data.climbTier, 'novice');
      assert.ok(engine.packRefreshed >= 1, 'refreshPack called after granting starter gear');
      for (const id of CLIMB_TUNING.novice.needs) {
        assert.ok(countItem(engine.inv, id) >= 1, `novice starter item granted: ${id}`);
      }
      assert.ok(engine.targets.length >= 1, 'rock wall target registered');
    } finally {
      globalThis.PIXI = prevPixi;
    }
  });

  it('supports online character visits (?climblab=...&as=online) with in-game bug reporting and /play/online/?climblab= redirect', async () => {
    assert.deepEqual(mapVisitParams('?climblab=novice&as=online'), { kind: 'climblab', map: 'novice' });
    assert.deepEqual(mapVisitParams('?climblab=expert&as=online'), { kind: 'climblab', map: 'expert' });
    assert.equal(mapVisitParams('?climblab=novice'), null);

    // Testers' Lab prototype links launch with as=online so testers arrive as their online account.
    const proto = TESTER_LAB_PROTOTYPES.find((p) => p.id === 'climb-lab');
    assert.ok(proto?.href.includes('as=online'));
    for (const l of proto.extraLinks) assert.ok(l.href.includes('as=online'));

    // Before online visit: solo cannot use online reports.
    assert.equal(canUseOnlineReports({ mode: 'solo' }), false);

    // Boot a Climb Lab online visit against a mocked signed-in WordPress session.
    const mem = new Map();
    const store = createBrowserSaveStore({
      storage: {
        getItem: (k) => (mem.has(k) ? mem.get(k) : null),
        setItem: (k, v) => mem.set(k, String(v)),
        removeItem: (k) => mem.delete(k),
      },
    });
    const fakeFetch = async (url) => {
      const u = new URL(url);
      const res = (body, text) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => text ?? JSON.stringify(body) });
      if (u.pathname.endsWith('/admin-ajax.php')) return res(null, '0123456789');
      if (u.pathname.endsWith('/groddle/v1/me')) return res({ signedIn: true, player: { id: 42, name: 'Austin' } });
      if (u.pathname.endsWith('/groddle/v1/save')) {
        return res({
          version: 7,
          data: { entries: { playerState: JSON.stringify({ v: 7, pc: { level: 24 } }), appearance: '{"style":"vector"}' } },
        });
      }
      return { status: 404, ok: false, headers: { get: () => null }, json: async () => ({}), text: async () => '' };
    };
    const v = await bootMapVisit({
      win: {
        GRODDLE_MODE: 'solo',
        groddlePractice: true,
        location: { href: 'https://groddle.localhost/play/?climblab=novice&as=online', search: '?climblab=novice&as=online', origin: 'https://groddle.localhost' },
        document: { documentElement: { setAttribute() {} } },
      },
      doc: { baseURI: 'https://groddle.localhost/' },
      fetch: fakeFetch,
      store,
    });
    assert.equal(v?.kind, 'climblab');
    assert.equal(v?.name, 'Austin');
    assert.equal(v?.nonce, '0123456789');
    assert.equal(mapVisit()?.name, 'Austin');
    assert.equal(canUseOnlineReports({ mode: 'solo' }), true);

    const ctx = reportContext(
      { mode: 'solo', street: { tsid: CLIMB_LAB_TSID, label: 'Climb Lab' }, player: { x: 200, y: 500 } },
      [],
      { groddleClimbLab: { state: () => ({ tier: 'novice', look: 'walk', mode: 'wall' }) } },
    );
    assert.match(ctx.panels, /climblab:novice\/walk\/wall \(as Austin\)/);

    // /play/online/?climblab=... hands off cleanly to /play/?climblab=...&as=online.
    const onlineHtml = readFileSync(join(root, 'public/play/online/index.html'), 'utf8');
    const script = onlineHtml.match(/<script id="mode-entry">([\s\S]*?)<\/script>/)[1];
    const calls = [];
    const location = { pathname: '/play/online/', search: '?climblab=expert&climblook=free&resetgame=1', hash: '', replace(url) { calls.push(url); } };
    vm.runInNewContext(script, {
      window: { location, history: { state: null, replaceState() {} } },
      document: { documentElement: { getAttribute: (n) => (n === 'data-mode' ? 'multiplayer' : null) } },
    });
    assert.deepEqual(calls, ['../?climblab=expert&climblook=free&as=online']);
  });
});

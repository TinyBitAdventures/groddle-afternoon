/**
 * #1021: no request for player 0. A window waiting on Play here has no realtime id (client.me null);
 * home-machines read it as 0 and asked the site for homes/0/machines (403), so the house drew no
 * machines. Every homes/<id> route goes through js/home-route.js askHome, and the features that name
 * the player use the account's own id when the socket has none.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const { askHome, NO_HOME_CODE } = await import('../public/js/home-route.js?v=c847a705');
const { homeMachinesFeature } = await import('../public/js/features/home-machines-feature.js?fresh=r1021-zero');
const { Display, FakeEl, fakePixi } = await import('./fake-scene.js');

const settle = () => new Promise((r) => setTimeout(r, 30));

function jsFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === 'vendor') continue;
    if (statSync(p).isDirectory()) out.push(...jsFiles(p));
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}

describe('#1021 askHome', () => {
  for (const bad of [0, '0', null, undefined, -3, 1.5, 'x', '']) {
    it(`refuses owner ${JSON.stringify(bad)} without asking`, async () => {
      let asked = false;
      await assert.rejects(askHome(bad, () => { asked = true; return Promise.resolve({}); }), (err) => err.code === NO_HOME_CODE && err.status === 0);
      assert.equal(asked, false);
    });
  }
  it('asks for a real owner, as a number', async () => {
    assert.deepEqual(await askHome('626', (id) => Promise.resolve({ id })), { id: 626 });
  });
  it('every homes/<id> route in the game goes through askHome', () => {
    const offenders = [];
    for (const f of jsFiles(join(ROOT, 'public/js'))) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i, lines) => {
        // A call told in three lines has its askHome on the first.
        if (/homes\/\$\{/.test(line) && ![line, lines[i - 1], lines[i - 2]].some((l) => /askHome\(/.test(l || ''))) offenders.push(`${f.slice(ROOT.length)}:${i + 1}`);
      });
    }
    assert.deepEqual(offenders, []);
  });
});

describe('#1021 machines with no id anywhere: nothing is asked for player 0', () => {
  const saved = {};
  const fetches = [];
  let engine;
  before(() => {
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => { fetches.push(String(url)); return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ now: Date.now(), machines: [] }) }; };
    const client = { state: 'asleep', me: null, on() { return () => {}; }, send() { return true; } };
    engine = { mode: 'multiplayer', started: true, PIXI: { Sprite: Display, Graphics: Display }, entityLayer: new Display(), streetTsid: 'GCR101Q98A12EHH', platforms: [], inv: {},
      query: (h) => (h === 'realtimeClient' ? client : null), param: () => null, transientInstance: () => false, homeContext: () => ({ inHome: false }),
      setData() {}, toast() {}, register(t) { return t; }, unregister() {} };
    homeMachinesFeature._reset();
  });
  after(() => { homeMachinesFeature._reset(); for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; } });
  it('no fetch at all, and none names homes/0', async () => {
    homeMachinesFeature.onTick(16, Date.now(), engine);
    await settle();
    await Promise.all(homeMachinesFeature.homeShotPrepare(engine));
    assert.deepEqual(fetches.filter((u) => /homes\/0\b/.test(u)), []);
    assert.deepEqual(fetches, []);
  });
});

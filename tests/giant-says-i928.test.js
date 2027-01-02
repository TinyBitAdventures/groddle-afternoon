/**
 * I928: an administrator speaks as a Giant to everyone online. The player's page keeps the words until what they
 * are doing is over, shows the Giant's screen once, and never ends anything to do it.
 * Run: node --test tests/giant-says-i928.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, it } from 'node:test';
import { GIANT_SAYS_KEEP_MS, GIANT_SAYS_MAX, LOVE_GIANTS, giantSaysScreen } from '../public/js/giant-love.js?v=81bd781e';
import { giantSaysHold, shrineHintFeature as feature } from '../public/js/features/shrine-hint-feature.js?v=d4e35239';

const src = (p) => readFileSync(new URL(`../public/js/features/${p}`, import.meta.url), 'utf8');

/** A game page with nothing going on; `on` turns things on. */
function page(on = {}) {
  const data = {};
  const shown = [];
  const engine = {
    started: true, interactables: [], player: null, streetTsid: 'GA', questState: {}, data, shown, on,
    canvas: { dataset: {} },
    param: () => null,
    setData: (k, v) => { data[k] = v; },
    query: (hook) => (hook === 'holdsScreens' ? on.race || null : hook === 'realtimeStreet' ? on.street || null : null),
    acting: () => Boolean(on.acting), makingNow: () => Boolean(on.making), questOffersHeld: () => Boolean(on.held),
    busy: (o) => { assert.deepEqual(o, { ignoreHome: true, ignoreInstance: true, ignoreHold: true }); return Boolean(on.busy); },
    queueScreen: async (run) => { on.late?.(); const r = run(); if (r !== null) shown.push(1); await r; },
  };
  return engine;
}
const said = (n, text = 'Dig deep') => ({ t: 'giant_says', id: `gs-${n}`, giant: 'ti', text });
const settle = () => new Promise((r) => setTimeout(r, 5));
async function tick(engine, at) {
  const real = Date.now;
  Date.now = () => at;
  try { feature.onTick(16, 0, engine); } finally { Date.now = real; }
  await settle();
}

describe('a Giant speaks to everyone online (I928)', () => {
  beforeEach(() => feature._reset());

  it('the screen is the Giant\'s own, with the words as one capped line', () => {
    const s = giantSaysScreen({ id: 'gs-1', giant: 'ti', text: '  Dig\n <b>deep</b> ' });
    assert.deepEqual([s.id, s.giant, s.screen.title, s.screen.tipBody, s.screen.bg, s.screen.early], ['gs-1', 'ti', 'Tii says...', 'Dig <b>deep</b>', '#2e3548', true]);
    for (const giant of LOVE_GIANTS) assert.ok(giantSaysScreen({ giant, text: 'Hi' }).screen.art.src, giant);
    assert.equal([...giantSaysScreen({ giant: 'lem', text: 'é'.repeat(300) }).screen.tipBody].length, GIANT_SAYS_MAX);
    for (const bad of [null, {}, { giant: 'rook', text: 'Hi' }, { giant: 'lem', text: '  ' }, { giant: 'lem', text: 7 }, { giant: 'constructor', text: 'Hi' }]) assert.equal(giantSaysScreen(bad), null);
    assert.match(src('shrine-hint-feature.js'), /\.gs-tip'\)\.textContent = screen\.tipBody;/, 'text only, never markup');
  });

  it('waits for a race, a fight, a talk, cooking, a meditation and anything else under way', async () => {
    const t = Date.now();
    for (const [on, why] of [[{ race: true }, 'race'], [{ street: 'CROWNS_0123456789ABCDEF' }, 'race'], [{ street: 'MAYHEM_0123456789ABCDEF' }, 'race'], [{ making: true }, 'making'],
      [{ acting: true }, 'acting'], [{ held: true }, 'held'], [{ busy: true }, 'busy']]) {
      feature._reset();
      const engine = page(on);
      assert.equal(feature.giantSays(said(1), engine), true);
      await tick(engine, t);
      await tick(engine, t + 1000);
      assert.equal(engine.data.giantSays, `waiting:${why}`);
      assert.equal(engine.shown.length, 0, why);
      for (const k of Object.keys(on)) delete on[k];
      await tick(engine, t + 2000);
      assert.equal(engine.shown.length, 1, `shown once ${why} is over`);
      await tick(engine, t + 4000);
      assert.equal(engine.shown.length, 1, 'and only once');
    }
    const engine = page();
    engine.canvas.dataset.meditationActive = '1';
    assert.equal(giantSaysHold(engine), 'meditation');
    engine.canvas.dataset.meditationActive = '0';
    assert.equal(giantSaysHold(engine), '', 'a shared street of any other kind, a home or a hall is no reason to wait');
    assert.equal(giantSaysHold(page({ street: 'HOME_12' })), '');
    engine.started = false;
    assert.equal(giantSaysHold(engine), 'loading');
  });

  it('something begun while the screen stood in the queue is not cut short', async () => {
    const on = {};
    const engine = page(on);
    on.late = () => { on.making = true; };
    feature.giantSays(said(1), engine);
    const t = Date.now();
    await tick(engine, t);
    assert.equal(engine.shown.length, 0);
    on.late = null;
    on.making = false;
    await tick(engine, t + 1000);
    assert.equal(engine.shown.length, 1);
  });

  it('the same message twice shows once, and words half an hour old are dropped (Global Chat has them)', async () => {
    const on = { race: true };
    const engine = page(on);
    assert.equal(feature.giantSays(said(1), engine), true);
    assert.equal(feature.giantSays(said(1), engine), null);
    await tick(engine, Date.now() + GIANT_SAYS_KEEP_MS + 1000);
    on.race = false;
    await tick(engine, Date.now() + GIANT_SAYS_KEEP_MS + 9000);
    assert.equal(engine.shown.length, 0);
  });

  it('the server\'s frame reaches it, and nothing in the game can send one', () => {
    const rt = src('realtime-feature.js');
    assert.match(rt, /client\.on\('msg:giant_says', \(msg\) => engine\.query\?\.\('giantSays', msg, engine\)\);/);
    assert.doesNotMatch(rt, /t: 'giant_says'/);
  });
});

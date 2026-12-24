/**
 * #1698 follow-up: the lookup of the abodes you hold is asked for every second until one lands, so a
 * site that is not answering was asked every second by every online player. A failure now waits.
 *
 * Run: node --test tests/held-lookup-retry.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=157b94d8';

const keep = { document: globalThis.document, boot: globalThis.GRODDLE_MP_BOOT, fetch: globalThis.fetch, warn: console.warn, now: Date.now };
const T0 = 1.8e12;
let clock = T0;
let asked = [];
let up = false;

function online() {
  const client = { me: { id: 1 }, on: () => () => {}, send: () => true };
  return {
    mode: 'multiplayer', started: true, pc: { level: 5 }, street: { tsid: 'X' }, questState: { active: {}, completed: [] },
    visitedStreets: () => [], homeContext: () => ({}), homeShortcutsChanged() {}, setData() {}, param: () => null, achievement() {},
    query: (hook) => (hook === 'realtimeClient' ? client : null),
  };
}
async function play(engine, seconds) {
  for (let s = 0; s < seconds; s++) {
    clock += 1000;
    quarterFeature.onTick(16, clock, engine);
    for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
  }
}

describe('a failed lookup of the abodes you hold waits before the next', () => {
  beforeEach(() => {
    _resetQuarter();
    clock = T0; asked = []; up = false;
    Date.now = () => clock;
    console.warn = () => {};
    globalThis.document = { baseURI: 'https://groddle.localhost/play/online/' };
    globalThis.GRODDLE_MP_BOOT = { player: { id: 1 }, nonce: 'abc' };
    globalThis.fetch = async () => {
      asked.push((clock - T0) / 1000);
      const body = up ? { street: 'X', lots: [], mine: null, held: { lot: null, apartment: null }, holdings: [] } : { code: 'down' };
      return new Response(JSON.stringify(body), { status: up ? 200 : 503, headers: { 'content-type': 'application/json' } });
    };
  });
  afterEach(() => {
    _resetQuarter();
    Date.now = keep.now;
    console.warn = keep.warn;
    globalThis.document = keep.document;
    globalThis.GRODDLE_MP_BOOT = keep.boot;
    globalThis.fetch = keep.fetch;
  });

  it('a site that is down is asked after 5, 15, then every 60 seconds', async () => {
    await play(online(), 200);
    const gaps = asked.slice(1).map((t, i) => t - asked[i]);
    assert.ok(asked.length >= 4 && asked.length <= 6, `asked ${asked.length} times in 200 s`);
    assert.ok(gaps[0] >= 5 && gaps[1] >= 15 && gaps.slice(2).every((g) => g >= 60), JSON.stringify(gaps));
  });

  it('it still lands soon after the site is back, and is then left alone', async () => {
    const engine = online();
    await play(engine, 3);
    assert.equal(asked.length, 1);
    up = true;
    await play(engine, 6);
    assert.equal(asked.length, 2);
    await play(engine, 120);
    assert.equal(asked.length, 2);
  });
});

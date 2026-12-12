/**
 * #1031: an online Quarter block drew every lot For Sale, the viewer's own included.
 * features/quarter-feature.js refresh() handed back the in-flight request of the street just left; its
 * answer was thrown away (generation check) and nothing asked for the block you were on. A failed GET
 * only warned and was never asked again. Now:
 * - a request answers only for its own street and visit; one landing for a street you left asks for yours;
 * - a failed GET is asked again after a short wait (1, 2, 4, 8 s, onTick);
 * - until the site answers, the block's lots draw their own house with no For Sale sign and offer no Buy
 *   (ownersPending, Claude's default pending Austin's word).
 * Run: node --test tests/quarter-owners-pending-1031.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { doorSaleArt } from '../public/js/door-sign-art.js?v=3731d873';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeSprite extends Display { constructor(texture) { super(); this.texture = texture; this.visible = true; } }
class FakeText extends Display { constructor(o = {}) { super(); this.text = o.text; this.style = o.style; this.width = String(o.text || '').length * 8; this.anchor = { set() {} }; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Text: FakeText, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
const saved = {};
for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
const hadImage = 'Image' in globalThis;
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
globalThis.document = { baseURI: 'https://groddle.localhost/play/online/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
const { lotArt, ownersPending, quarterFeature, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=beea8688');
after(() => {
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  if (!hadImage) delete globalThis.Image;
});

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const BLOCK = 'GQRMM1200BLOCK1';
const PREV = 'GQRMM1100BLOCK1';
const ME = 608;
const settle = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const house = (chassis) => ({ chassis, config: {}, facingRight: false });
const own = (lot, id, extra = {}) => ({ lot, owner: { id, name: `P${id}` }, house: house('cottage'), style: 'meadow', homeHouse: false, showName: true, name: '', ...extra });
// The 1200 block as the report's trace had it: all ten claimed, 1265 the viewer's.
const ANSWER = {
  street: BLOCK,
  lots: [own(1205, 501, { homeHouse: true }), own(1215, 502), own(1225, 503), own(1235, 504), own(1245, 505),
    own(1255, 506, { house: house('orient') }), own(1265, ME, { house: house('firebog'), name: 'Lot name' }), own(1275, 507), own(1285, 509), own(1295, 510)],
  mine: { street: BLOCK, lot: 1265, paid: 0, homeHouse: false },
  held: { lot: { street: BLOCK, lot: 1265, paid: 0, homeHouse: false }, apartment: { street: '', lot: 0, paid: 0 } },
  signKinds: ['lot', 'apartment'],
};
const PREV_ANSWER = { street: PREV, lots: [], mine: ANSWER.mine, held: ANSWER.held, signKinds: ['lot', 'apartment'] };
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const tsidOf = (url) => decodeURIComponent(String(url).split('/quarter/')[1] || '').split(/[?&]/)[0];

function engineOn(tsid) {
  const targets = new Set();
  const data = {};
  const client = { me: { id: ME }, on: () => () => {}, send: () => true, emote() {} };
  return {
    targets, data, mode: 'multiplayer', started: true, PIXI: testPixi, entityLayer: new Display(), platforms: [], decoViews: new Map(), street: street(tsid),
    pc: { name: 'Me', currants: 100000 }, setData: (k, v) => { data[k] = v; }, param: () => null, save() {}, toast() {}, pushActivity() {}, playSound() {},
    homeContext: () => ({ owned: true, style: 'meadow' }), homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; }, unregister(t) { targets.delete(t); },
    query: (hook) => (hook === 'realtimeClient' ? client : null),
  };
}
const targetOf = (e, lot) => [...e.targets].find((t) => t.quarterLot === lot);
const subtitle = (e, lot) => targetOf(e, lot)?.subtitle;
const enter = (e, tsid) => {
  quarterFeature.onStreetClear(e);
  e.street = street(tsid);
  quarterFeature.onStreetEnter(e.street, e);
};

describe('#1031: a Quarter block before the site says who owns it', () => {
  beforeEach(() => { _resetQuarter(); globalThis.GRODDLE_MP_BOOT = { player: { id: ME }, nonce: '' }; });

  it('arriving with the site answering draws your lot as yours', async () => {
    globalThis.fetch = async (url) => json(tsidOf(url) === BLOCK ? ANSWER : PREV_ANSWER);
    const e = engineOn(BLOCK);
    quarterFeature.restore(undefined, e);
    quarterFeature.onStreetEnter(e.street, e);
    await settle();
    assert.equal(e.data.quarterMine, '1265');
    assert.equal(e.data.quarterPending, '');
    assert.notEqual(subtitle(e, 1265), 'This location is for sale!');
  });

  it('walking in while the last block\'s answer is still out asks for this block', async () => {
    let release;
    const slow = new Promise((r) => { release = r; });
    const asked = [];
    globalThis.fetch = async (url) => {
      asked.push(tsidOf(url));
      if (tsidOf(url) === PREV) { await slow; return json(PREV_ANSWER); }
      return json(ANSWER);
    };
    const e = engineOn(PREV);
    quarterFeature.restore(undefined, e);
    quarterFeature.onStreetEnter(e.street, e);
    enter(e, BLOCK);
    release();
    await settle(80);
    assert.ok(asked.includes(BLOCK), `asked: ${asked.join(', ')}`);
    assert.equal(e.data.quarterMine, '1265', 'your lot is yours');
    assert.notEqual(subtitle(e, 1265), 'This location is for sale!');
  });

  it('there and back while the first answer is out: the block is asked again for this visit', async () => {
    const gates = [];
    const asked = [];
    globalThis.fetch = async (url) => {
      asked.push(tsidOf(url));
      if (asked.length <= 2) await new Promise((r) => gates.push(r));
      return json(tsidOf(url) === BLOCK ? ANSWER : PREV_ANSWER);
    };
    const e = engineOn(BLOCK);
    quarterFeature.restore(undefined, e);
    quarterFeature.onStreetEnter(e.street, e);
    enter(e, PREV);
    enter(e, BLOCK);
    for (const g of gates) g();
    await settle(80);
    assert.equal(asked.filter((t) => t === BLOCK).length, 2, `asked: ${asked.join(', ')}`);
    assert.equal(e.data.quarterMine, '1265');
  });

  it('a failed answer is asked again after a short wait', async () => {
    let n = 0;
    globalThis.fetch = async () => { n += 1; if (n === 1) throw new TypeError('Load failed'); return json(ANSWER); };
    const e = engineOn(BLOCK);
    quarterFeature.restore(undefined, e);
    quarterFeature.onStreetEnter(e.street, e);
    await settle();
    assert.equal(n, 1);
    assert.equal(e.data.quarterPending, '1');
    for (let i = 0; i < 8; i += 1) { quarterFeature.onTick(250, Date.now() + i * 250, e); await settle(5); }
    await settle(40);
    assert.equal(n, 2, 'asked again once the wait passed');
    assert.equal(e.data.quarterMine, '1265');
    assert.equal(e.data.quarterPending, '');
  });

  it('gives up after a few tries, and a new visit asks again', async () => {
    let n = 0;
    globalThis.fetch = async () => { n += 1; throw new TypeError('Load failed'); };
    const e = engineOn(BLOCK);
    quarterFeature.restore(undefined, e);
    quarterFeature.onStreetEnter(e.street, e);
    for (let i = 0; i < 80; i += 1) { quarterFeature.onTick(250, 0, e); await settle(2); }
    await settle(20);
    assert.equal(n, 5, 'the first ask and four retries');
    enter(e, BLOCK);
    await settle(20);
    assert.equal(n, 6);
  });

  it('while unanswered: no For Sale sign, no Buy, and the plain lot house', async () => {
    globalThis.fetch = () => new Promise(() => {});
    const e = engineOn(BLOCK);
    quarterFeature.restore(undefined, e);
    quarterFeature.onStreetEnter(e.street, e);
    await settle();
    assert.equal(ownersPending(e), true);
    assert.equal(e.data.quarterPending, '1');
    for (const spot of e.street.quarter.lots) {
      const t = targetOf(e, spot.lot);
      assert.ok(t, `lot ${spot.lot} drawn`);
      assert.notEqual(t.subtitle, 'This location is for sale!', `lot ${spot.lot}`);
      const verbs = quarterFeature.verbsFor(t, e);
      assert.ok(!verbs.some((v) => v.id === 'quarter_claim'), `lot ${spot.lot}: no Buy`);
      assert.ok(verbs.every((v) => v.enabled === false), `lot ${spot.lot}: nothing to do yet`);
      assert.equal(quarterFeature.runVerb(t, 'quarter_claim', e), true);
    }
    const spot = e.street.quarter.lots.find((s) => doorSaleArt(s.sprite));
    assert.ok(spot, 'a lot whose house has a For Sale picture');
    assert.equal(lotArt(spot, null, true), lotArt(spot, {}), 'unanswered: the plain house, as a claimed lot shows it');
    assert.equal(lotArt(spot, null), doorSaleArt(spot.sprite), 'answered and unclaimed: For Sale');
  });

  it('solo is never pending', () => {
    const e = engineOn(BLOCK);
    e.mode = 'solo';
    quarterFeature.restore(undefined, e);
    quarterFeature.onStreetEnter(e.street, e);
    assert.equal(ownersPending(e), false);
    assert.equal(subtitle(e, 1205), 'This location is for sale!');
  });
});

// #949: the Extremely Rare Items Vendor stands at one spot on Haqiq Cedony during the game's night
// and is gone by day, for every player alike (Austin 2026-12-04; js/rare-vendor.js, features/
// rare-vendor-feature.js, the server's rare_vendor.go). He sells GSJS's store 25.
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  RARE_VENDOR_OFFERS,
  RARE_VENDOR_SPOT,
  RARE_VENDOR_STREET,
  rareVendorHere,
  rareVendorNight,
  readRareVendorFrame,
} from '../public/js/rare-vendor.js?v=21bef582';
import { rareVendorFeature } from '../public/js/features/rare-vendor-feature.js?v=9125ad1c';
import { FEATURES } from '../public/js/features/index.js?v=073a3627';
import { RARE_STORE } from '../public/js/quest-rooms/penalty.js?v=aa46932e';
import { daylightState, timestampForGameHour, GAME_HOUR_MS, GAME_DAY_MS } from '../public/js/game-day.js?v=1d62b128';
import { platformsScreen } from '../public/js/street-model.js?v=b305b14d';
import { landingY } from '../public/js/walk-surface.js?v=fa5ff992';

const root = join(import.meta.dirname, '..');
const at = (hour, minute = 0) => timestampForGameHour(Date.UTC(2026, 11, 4, 12), hour, minute);

describe('when he is about', () => {
  it('only in the game clock\'s own night: before 5:00 and from 21:00 Dametime', () => {
    for (const [h, m, night] of [[0, 0, true], [4, 59, true], [5, 0, false], [12, 0, false], [20, 59, false], [21, 0, true], [23, 59, true]]) {
      assert.equal(rareVendorNight(at(h, m)), night, `${h}:${m}`);
      assert.equal(rareVendorNight(at(h, m)), daylightState(at(h, m)).phase === 'night', 'the clock\'s night, no other');
      assert.equal(rareVendorHere(RARE_VENDOR_STREET, { now: at(h, m) }), night);
    }
    assert.equal(GAME_DAY_MS - 16 * GAME_HOUR_MS, 80 * 60 * 1000, 'night is 80 real minutes of every four hours');
  });

  it('on Haqiq Cedony only, and online only on the server\'s word', () => {
    assert.equal(rareVendorHere('GLI2V0UN7RD1T2J', { now: at(23) }), false);
    assert.equal(rareVendorHere(RARE_VENDOR_STREET, { now: at(23), online: true, server: null }), false, 'not before the server speaks');
    assert.equal(rareVendorHere(RARE_VENDOR_STREET, { now: at(12), online: true, server: true }), true, 'the server\'s clock, not the page\'s');
    assert.equal(rareVendorHere(RARE_VENDOR_STREET, { now: at(23), online: true, server: false }), false);
    assert.deepEqual(readRareVendorFrame({ t: 'rare_vendor', street: RARE_VENDOR_STREET, here: true, until: 5 }), { here: true, until: 5 });
    assert.equal(readRareVendorFrame({ street: 'GLI2V0UN7RD1T2J', here: true }), null);
    assert.equal(readRareVendorFrame({ street: RARE_VENDOR_STREET, here: 'yes' }), null);
  });

  it('stands on the photo\'s rise on Haqiq Cedony, on the street\'s own floor', () => {
    const street = JSON.parse(readFileSync(join(root, 'public/assets/streets/GDORIA62TLQ2HOH.json'), 'utf8'));
    assert.equal(street.label, 'Haqiq Cedony');
    const y = landingY(platformsScreen(street), RARE_VENDOR_SPOT.x, RARE_VENDOR_SPOT.y - 40);
    assert.ok(Math.abs(y - RARE_VENDOR_SPOT.y) < 3, `floor at ${y}`);
    // The two pampas tufts at the step left of him and the upper ledge's tuft above, as the photo shows.
    const pampas = street.layers.flatMap((l) => l.decos || []).filter((d) => d.sprite === 'pampas_2').map((d) => d.x);
    for (const x of [3766, 3804, 3950]) assert.ok(pampas.includes(x), `pampas at ${x}`);
  });
});

function fakeEngine({ mode = 'solo', tsid = RARE_VENDOR_STREET, timedemo = '', autoplay = '' } = {}) {
  const registered = [];
  const data = {};
  const handlers = {};
  const sent = [];
  let shop = null;
  const street = JSON.parse(readFileSync(join(root, 'public/assets/streets/GDORIA62TLQ2HOH.json'), 'utf8'));
  const engine = {
    mode,
    streetTsid: tsid,
    platforms: platformsScreen(street),
    entityLayer: { children: [], addChild(c) { this.children.push(c); } },
    register(t) { registered.push(t); return t; },
    unregister(t) { const i = registered.indexOf(t); if (i >= 0) registered.splice(i, 1); },
    setData(k, v) { data[k] = v; },
    param: (name) => (name === 'timedemo' ? timedemo : name === 'rarevendorautoplay' ? autoplay || null : null),
    openShop(p) { shop = p; },
    shopOpen: () => Boolean(shop),
    query: (name) => (name === 'realtimeClient' && mode === 'multiplayer'
      ? { on: (k, fn) => { handlers[k] = fn; }, send: (k, p) => sent.push([k, p]) }
      : null),
  };
  return { engine, registered, data, handlers, sent, shop: () => shop };
}

describe('the feature', () => {
  beforeEach(() => {
    rareVendorFeature._reset();
    rareVendorFeature._makeSprite = () => ({ x: 0, y: 0, scale: { x: 1 }, destroyed: false, destroy() { this.destroyed = true; } });
  });

  it('is registered', () => {
    assert.ok(FEATURES.includes(rareVendorFeature));
  });

  it('solo: there at night (the timedemo clock hook), gone by day', () => {
    const night = fakeEngine({ timedemo: 'night' });
    rareVendorFeature.onStreetEnter({}, night.engine);
    assert.equal(night.data.rareVendor, 'here');
    assert.equal(night.data.rareVendorClock, 'demo');
    assert.equal(night.registered.length, 1);
    const v = night.registered[0];
    assert.equal(v.classId, 'npc_rare_item_vendor');
    assert.equal(v.label, 'Extremely Rare Items Vendor');
    assert.equal(v.sprite.x, RARE_VENDOR_SPOT.x);
    assert.ok(Math.abs(v.sprite.y - RARE_VENDOR_SPOT.y) < 3);
    assert.equal(v.sprite.scale.x, -1, 'faces left, toward the step');
    rareVendorFeature.onStreetClear(night.engine);

    rareVendorFeature._reset();
    const day = fakeEngine({ timedemo: 'day' });
    rareVendorFeature.onStreetEnter({}, day.engine);
    assert.equal(day.data.rareVendor, 'gone');
    assert.equal(day.registered.length, 0);
  });

  it('solo: ?rarevendorautoplay=buy opens his store and says so on the step log', () => {
    const e = fakeEngine({ timedemo: 'night', autoplay: 'buy' });
    rareVendorFeature.onStreetEnter({}, e.engine);
    rareVendorFeature.onTick(16, 5000, e.engine);
    assert.equal(e.data.rareVendorShop, 'open');
    assert.equal(e.data.rareVendorAutoplay, 'done');
    assert.equal(e.shop().storeId, 25);
  });

  it('solo: never on another street', () => {
    const e = fakeEngine({ tsid: 'GLI2V0UN7RD1T2J', timedemo: 'night' });
    rareVendorFeature.onStreetEnter({}, e.engine);
    rareVendorFeature.onTick(16, 5000, e.engine);
    assert.equal(e.registered.length, 0);
  });

  it('Buy opens store 25, the Smuggler\'s; a store left open at dawn closes', () => {
    const e = fakeEngine({ mode: 'multiplayer' });
    rareVendorFeature.onStreetEnter({}, e.engine);
    assert.deepEqual(e.sent, [['rare_vendor_sync', {}]]);
    assert.equal(e.registered.length, 0, 'not before the server speaks');
    e.handlers['msg:rare_vendor']({ t: 'rare_vendor', street: RARE_VENDOR_STREET, here: true, until: 1 });
    assert.equal(e.registered.length, 1);
    assert.equal(e.data.rareVendorClock, 'server');
    const v = e.registered[0];
    const verbs = rareVendorFeature.verbsFor(v, e.engine);
    assert.deepEqual(verbs.map((x) => [x.id, x.label, x.tooltip]), [['buy', 'Buy', 'Buy extremely rare items']]);
    assert.equal(rareVendorFeature.runVerb(v, 'buy', e.engine), true);
    const shop = e.shop();
    assert.equal(shop.storeId, 25);
    // Store 25, then the rare stock only he keeps (#1060: the Stoot doll at its base cost).
    assert.deepEqual(shop.offers.map((o) => [o.classTsid, o.buyPrice]), [...RARE_STORE.offers, ...RARE_VENDOR_OFFERS].map((o) => [o.classTsid, o.cost]));
    assert.deepEqual(shop.offers.at(-1), { classTsid: 'stoot_barfield_pullstring_doll', label: 'Stoot Barfield Pullstring Doll', buyPrice: 1_333_100, sellPrice: 0 });
    assert.equal(e.data.rareVendorShop, 'open');
    // Dawn, by the server's word: he goes, his store with him.
    e.handlers['msg:rare_vendor']({ t: 'rare_vendor', street: RARE_VENDOR_STREET, here: false, until: 2 });
    assert.equal(e.registered.length, 0);
    assert.equal(e.shop(), null);
    assert.equal(e.data.rareVendor, 'gone');
  });

  it('Smuggle the Smuggler stays one time each, as in GSJS (no is_repeatable)', () => {
    const file = JSON.parse(readFileSync(join(root, 'public/assets/content/quests.json'), 'utf8'));
    const quests = file.quests || file;
    for (const id of ['smuggle_the_smuggler_part1', 'smuggle_the_smuggler_part2', 'smuggle_the_smuggler_part3']) {
      assert.equal(quests[id]?.isRepeatable, false, id);
    }
  });
});

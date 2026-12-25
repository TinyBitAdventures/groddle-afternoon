/**
 * Report #1381 (R60): owner Butler menu item and talk-to option to see if and how
 * many visitor gifts are left (visible on touch and desktop, refreshing live online
 * stock from ButlerGifts.php when available).
 *
 * Run: node --test tests/butler-visitor-gifts-1381.test.js
 */
import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  BUTLER,
  BUTLER_SERVICE,
  createButler,
  createButlerState,
  pluralize,
  setGift,
  visitorGiftsReport,
} from '../public/js/butler.js?v=52047801';
import { butlerApi, butlerFeature } from '../public/js/features/butler-feature.js?v=b7e531c3';
import { applyButlerStock } from '../public/js/neighbours-mp.js?v=4fdbe46a';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const DASH = /[—–]/;

const names = (cls, n) => {
  if (cls === 'apple') return pluralize(n, 'Apple', 'Apples');
  if (cls === 'cherry') return pluralize(n, 'Cherry', 'Cherries');
  return pluralize(n, cls, `${cls}s`);
};

function makeEngine({ mode = 'solo' } = {}) {
  const said = [];
  const activity = [];
  const data = {};
  return {
    mode,
    started: true,
    streetTsid: 'RH_HOME_EXT',
    inv: {},
    pc: { level: 5, name: 'Sporkbender' },
    player: { x: 400, y: 500 },
    homeContext: () => ({ inHome: true, owned: true }),
    setData: (k, v) => { data[k] = v; },
    pushActivity: (line) => activity.push(line),
    chatLine: (who, text) => said.push(`${who}: ${text}`),
    say: (_target, text) => said.push(text),
    save: () => {},
    param: () => '',
    _said: said,
    _activity: activity,
    _data: data,
  };
}

describe('#1381 visitorGiftsReport and BUTLER_SERVICE copy', () => {
  it('formats plural, singular and empty visitor gift counts cleanly with zero em/en dashes', () => {
    const s = createButlerState();
    const none = visitorGiftsReport(s, { names });
    assert.equal(none, "I don't have any gifts left to give to visitors.");
    assert.equal(DASH.test(none), false);

    setGift(s, { classTsid: 'apple', count: 5 });
    const five = visitorGiftsReport(s, { names });
    assert.equal(five, 'Right now I have 5 Apples left to give to visitors.');
    assert.equal(DASH.test(five), false);

    s.gift = null;
    setGift(s, { classTsid: 'apple', count: 1 });
    const one = visitorGiftsReport(s, { names });
    assert.equal(one, 'Right now I have 1 Apple left to give to visitors.');
    assert.equal(DASH.test(one), false);
  });

  it('BUTLER_SERVICE includes the visitor_gifts choice for the talk-to dialog', () => {
    const choice = BUTLER_SERVICE.choices.find((c) => c.value === 'visitor_gifts');
    assert.ok(choice, 'BUTLER_SERVICE has a visitor_gifts option');
    assert.match(choice.txt.toLowerCase(), /visitor gifts/);
    assert.equal(DASH.test(choice.txt), false);
  });
});

describe('#1381 owner Butler verb menu and live online stock refresh', () => {
  beforeEach(() => {
    butlerFeature._reset();
    butlerApi.setGiftHook(null);
  });

  it('shows visitor gifts verb with live count in label and speaks exact status in solo', () => {
    const s = createButlerState();
    createButler(s, { now: 1_800_000_000_000, rand: () => 0 });
    s.introDone = true;
    butlerFeature.restore(s);

    const eng = makeEngine({ mode: 'solo' });
    const target = { classId: BUTLER.CLASS };

    // Empty stock: plain "visitor gifts" label, speaks none-left line.
    let verb = butlerFeature.verbsFor(target, eng).find((v) => v.id === 'visitor_gifts');
    assert.ok(verb, 'visitor_gifts verb is present');
    assert.equal(verb.label, 'visitor gifts');
    assert.equal(verb.enabled, true);
    assert.equal(DASH.test(verb.tooltip), false);

    assert.equal(butlerFeature.runVerb(target, 'visitor_gifts', eng), true);
    assert.equal(eng._data.butlerLast, "I don't have any gifts left to give to visitors.");
    assert.ok(eng._said.some((l) => l.includes("I don't have any gifts left to give to visitors.")));

    // With 5 Apples stocked: label shows "(5)", speaks count.
    setGift(butlerFeature._state().st, { classTsid: 'apple', count: 5 });
    verb = butlerFeature.verbsFor(target, eng).find((v) => v.id === 'visitor_gifts');
    assert.equal(verb.label, 'visitor gifts (5)');
    assert.match(verb.tooltip, /5 Apples/);
    assert.equal(DASH.test(verb.tooltip), false);

    assert.equal(butlerFeature.runVerb(target, 'visitor_gifts', eng), true);
    assert.equal(eng._data.butlerLast, 'Right now I have 5 Apples left to give to visitors.');
    assert.ok(eng._said.some((l) => l.includes('Right now I have 5 Apples left to give to visitors.')));
  });

  it('refreshes online stock via giftHook.refresh before reporting in multiplayer', async () => {
    const s = createButlerState();
    createButler(s, { now: 1_800_000_000_000, rand: () => 0 });
    s.introDone = true;
    setGift(s, { classTsid: 'apple', count: 5 });
    butlerFeature.restore(s);

    const eng = makeEngine({ mode: 'multiplayer' });
    const target = { classId: BUTLER.CLASS };

    let refreshed = 0;
    butlerApi.setGiftHook({
      give: async () => ({ ok: true }),
      async refresh() {
        refreshed += 1;
        // Simulate a visitor having taken 2 Apples on the site (ButlerGifts.php now has 3 left).
        applyButlerStock(butlerApi.mpState(eng), { gift: { c: 'apple', n: 3 }, visits: [] });
        butlerApi.stockArrived(eng);
      },
    });

    assert.equal(butlerFeature.runVerb(target, 'visitor_gifts', eng), true);
    await new Promise((r) => setImmediate(r));
    assert.equal(refreshed, 1, 'refresh() ran before speaking');
    assert.equal(eng._data.butlerLast, 'Right now I have 3 Apples left to give to visitors.');

    // Graceful fallback if refresh rejects: still reports current cached stock.
    butlerApi.setGiftHook({
      give: async () => ({ ok: true }),
      async refresh() {
        refreshed += 1;
        throw new Error('offline');
      },
    });
    assert.equal(butlerFeature.runVerb(target, 'visitor_gifts', eng), true);
    await new Promise((r) => setImmediate(r));
    assert.equal(refreshed, 2);
    assert.equal(eng._data.butlerLast, 'Right now I have 3 Apples left to give to visitors.');
  });

  it('wires talkTo visitor_gifts choice and neighbours-mp-feature giftHook.refresh', () => {
    const bf = read('public/js/features/butler-feature.js');
    assert.match(bf, /if \(value === 'visitor_gifts'\) return visitorGifts\(engine, \{ dialog: true \}\);/);
    const nmp = read('public/js/features/neighbours-mp-feature.js');
    assert.match(nmp, /butlerApi\.setGiftHook\?\.\(\{[\s\S]{0,180}refresh\(\)\s*\{\s*return stockReady \|\| loadStock\(\);\s*\}/);
  });
});

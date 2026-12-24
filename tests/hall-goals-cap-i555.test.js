/**
 * I555 (W5, Austin Option A): Adaptive per-member contribution cap + 1.25x larger weekly Group Hall
 * Giant's Request totals (e.g. 120 Beers at 12 active members) on top of #1548.
 *
 * Run: node --test tests/hall-goals-cap-i555.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import {
  REQUEST_BY_ID,
  REQUEST_POOL,
  gameWeek,
  giveRange,
  goalsFrom,
  requestCap,
  requestCapLine,
  requestCapMax,
  requestCapPercent,
  requestTarget,
} from '../public/js/hall-goals.js?v=e33a292f';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { addItem } from '../public/js/inventory.js?v=f2b875a0';
import { hallGoalsFeature as feature, demoGoalsClient, openBoard } from '../public/js/features/hall-goals-feature.js?v=e712b4a4';
import { setHallDemo } from '../public/js/hall-demo.js?v=9b2a68c0';
import { fakePixi } from './fake-scene.js';
import { HAS_SERVER, serverPath } from '../tools/repos.mjs';

globalThis.PIXI = fakePixi;
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const HOUR = 3600e3;

afterEach(() => {
  feature._reset();
  setHallFeatures(false);
  setHallDemo(null);
});

function fakeClient() {
  const handlers = new Map();
  const sent = [];
  return {
    state: 'online',
    me: { id: 1, name: 'Ada' },
    sent,
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, []);
      handlers.get(evt).push(fn);
      return () => {};
    },
    send(t, body) {
      sent.push({ t, ...body });
      return true;
    },
    emit(evt, msg) {
      for (const fn of handlers.get(evt) || []) fn(msg);
    },
  };
}

function makeFakeDom() {
  const makeNode = (tag) => {
    const listeners = new Map();
    const node = {
      tagName: String(tag).toUpperCase(),
      className: '',
      textContent: '',
      value: '',
      disabled: false,
      hidden: false,
      attrs: {},
      dataset: {},
      style: {},
      children: [],
      setAttribute(k, v) {
        this.attrs[k] = String(v);
        if (k === 'value') this.value = String(v);
      },
      getAttribute(k) {
        return this.attrs[k] ?? null;
      },
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      replaceChildren(...nodes) {
        this.children = [...nodes];
      },
      addEventListener(evt, fn) {
        if (!listeners.has(evt)) listeners.set(evt, []);
        listeners.get(evt).push(fn);
      },
      dispatch(evt, payload = {}) {
        for (const fn of listeners.get(evt) || []) fn(payload);
      },
      remove() {},
      focus() {},
      querySelectorAll(pred) {
        const out = [];
        const walk = (n) => {
          if (pred(n)) out.push(n);
          for (const c of n.children || []) walk(c);
        };
        walk(this);
        return out;
      },
    };
    return node;
  };
  const head = makeNode('head');
  const body = makeNode('body');
  const doc = {
    head,
    body,
    activeElement: null,
    createElement: (tag) => makeNode(tag),
    getElementById: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  return { doc, body };
}

function engineFor() {
  const inv = {};
  const log = [];
  return {
    mode: 'multiplayer',
    inv,
    log,
    data: {},
    targets: [],
    streetTsid: 'GA51318ODPB2UF7',
    platforms: [],
    PIXI: fakePixi,
    entityLayer: new (fakePixi.Container)(),
    refreshPack: () => {},
    playSound: () => {},
    toast: (t) => log.push(t),
    pushActivity: () => {},
    setData: () => {},
    save: () => {},
    param: () => null,
    query: (hook) => {
      if (hook === 'myGroupList') return [{ id: 12, name: 'Zz Pals', hall: { job: '692' } }];
      if (hook === 'groupHallOwner') return { owned: true, group: { id: 12, name: 'Zz Pals' } };
      return null;
    },
    register(t) { this.targets.push(t); return t; },
    unregister(t) { const i = this.targets.indexOf(t); if (i >= 0) this.targets.splice(i, 1); },
  };
}

describe('I555 adaptive cap tiers and scaled totals', () => {
  it('computes adaptive cap tiers for M=1,2,3,4,5..7,8+ and matches integer ceiling math', () => {
    const tiers = [
      [0, 0, 0, 0],
      [1, 0, 0, 0],
      [2, 65, 65, 46],
      [3, 50, 50, 35],
      [4, 40, 40, 28],
      [5, 30, 30, 21],
      [6, 30, 30, 21],
      [7, 30, 30, 21],
      [8, 15, 15, 11],
      [10, 15, 15, 11],
      [12, 15, 15, 11],
    ];
    for (const [m, pct, cap100, cap70] of tiers) {
      assert.equal(requestCapPercent(m), pct, `M=${m} pct`);
      assert.equal(requestCapMax(100, m), cap100, `M=${m} cap(100)`);
      assert.equal(requestCapMax(70, m), cap70, `M=${m} cap(70)`);
    }
    assert.equal(requestCapMax(3, 8), 0, 'targets below 4 stay uncapped');
  });

  it('scales totals 1.25x over #1548 (friendly_beer = 120 at 12 active) and matches server table', () => {
    assert.equal(REQUEST_BY_ID.friendly_beer.per, 10);
    assert.equal(requestTarget(REQUEST_BY_ID.friendly_beer, 2), 20);
    assert.equal(requestTarget(REQUEST_BY_ID.friendly_beer, 12), 120);
    assert.equal(requestTarget(REQUEST_BY_ID.alph_planks, 12), 300);
    assert.equal(requestTarget(REQUEST_BY_ID.zille_mine, 12), 1200);
    if (HAS_SERVER) {
      const serverTable = JSON.parse(readFileSync(serverPath('data/hall-goals.json'), 'utf8'));
      const byId = Object.fromEntries(serverTable.pool.map((d) => [d.id, d.per]));
      for (const r of REQUEST_POOL) assert.equal(byId[r.id], r.per, r.id);
    }
  });

  it('demoGoalsClient serves adaptive caps per ?hallactive=1|2|3|4|5|8', async () => {
    setHallFeatures(true);
    setHallDemo('?halldemo=garden');
    for (const active of [1, 2, 3, 4, 5, 8]) {
      const c = demoGoalsClient(`?halldemo=garden&hallreq=new&hallreqid=friendly_beer&hallcap=on&hallactive=${active}`);
      let got = null;
      c.on('msg:hall_goals', (m) => { got = m; });
      c.send('hall_goals_sync', { group: 1 });
      await wait(150);
      const g = goalsFrom(got);
      const wantCap = requestCapMax(g.req.target, active);
      if (active === 1) {
        assert.equal(requestCap(g.req), null, 'solo hall uncapped');
      } else {
        assert.equal(g.req.cap, wantCap, `active=${active}`);
        assert.equal(g.req.capLeft, wantCap, `active=${active}`);
      }
    }
  });

  it('board UI shows share cap, clamps form submit to capLeft, and disables input + button when full', async () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    addItem(engine.inv, 'beer', 100);
    feature.onStreetEnter({ tsid: 'GA51318ODPB2UF7', bounds: { l: -3000, t: -1000 } }, engine);
    const liftsAt = Date.now() + 9 * HOUR;

    const wasDoc = globalThis.document;
    try {
      // 1. Partially capped (4-member group, target=40 -> cap=16, given=10, capLeft=6).
      c.emit('msg:hall_goals', {
        t: 'hall_goals', on: true, group: 12, job: '692', week: gameWeek(Date.now()), active: 4, fulfilled: 0,
        req: { id: 'friendly_beer', giant: 'friendly', target: 40, total: 10, mine: 10, done: 0, cap: 16, capLeft: 6, capLiftsAt: liftsAt, by: [{ id: 1, name: 'Ada', n: 10 }] },
        seed: null, garden: false, canPlant: false, plantedWeek: false,
      });
      const { doc, body } = makeFakeDom();
      globalThis.document = doc;
      assert.equal(openBoard(engine), true);
      const capEl = body.querySelectorAll((n) => n.attrs['data-hall-goal-cap'] !== undefined)[0];
      assert.match(capEl.textContent, /^Your share of this request: 10 of 16 so far\./);
      const input = body.querySelectorAll((n) => n.tagName === 'INPUT' && n.attrs.id === 'hall-goal-n')[0];
      assert.equal(input.attrs.max, '6');
      assert.equal(input.disabled, false);
      // Even if user types 50 above max, form submit clamps to capLeft (6).
      input.value = '50';
      const form = body.querySelectorAll((n) => n.className === 'hall-goal-give')[0];
      form.dispatch('submit', { preventDefault() {} });
      await wait(5);
      const sentGive = c.sent.find((m) => m.t === 'hall_req_give');
      assert.equal(sentGive.n, 6, 'form clamps submitted give to remaining cap');

      // 2. At cap (capLeft=0): both input and submit button disabled.
      globalThis.document = wasDoc;
      c.emit('msg:hall_goals', {
        t: 'hall_goals', on: true, group: 12, job: '692', week: gameWeek(Date.now()), active: 4, fulfilled: 0,
        req: { id: 'friendly_beer', giant: 'friendly', target: 40, total: 16, mine: 16, done: 0, cap: 16, capLeft: 0, capLiftsAt: liftsAt, by: [{ id: 1, name: 'Ada', n: 16 }] },
        seed: null, garden: false, canPlant: false, plantedWeek: false,
      });
      const { doc: doc2, body: body2 } = makeFakeDom();
      globalThis.document = doc2;
      assert.equal(openBoard(engine), true);
      const input2 = body2.querySelectorAll((n) => n.tagName === 'INPUT' && n.attrs.id === 'hall-goal-n')[0];
      const btn2 = body2.querySelectorAll((n) => n.attrs['data-hall-goal-give'] !== undefined)[0];
      assert.equal(input2.attrs['aria-disabled'], 'true', 'input marked off when at cap');
      assert.equal(input2.readOnly, true, 'input readOnly when at cap');
      assert.equal(btn2.attrs['aria-disabled'], 'true', 'submit marked off when at cap');
      assert.match(btn2.attrs['data-why-off'], /You have reached your share of this request/);
    } finally {
      globalThis.document = wasDoc;
    }
  });

  it('handles backward-compatible active goal payloads with pre-I555 targets', () => {
    const now = Date.now();
    const g = goalsFrom({
      t: 'hall_goals', on: true, group: 12, job: '692', week: gameWeek(now), active: 4, fulfilled: 2,
      req: { id: 'friendly_beer', giant: 'friendly', target: 48, total: 12, mine: 12, done: 0, cap: 20, capLeft: 8, capLiftsAt: now + 6 * HOUR, by: [{ id: 1, name: 'Ada', n: 12 }] },
      seed: null, garden: false, canPlant: false, plantedWeek: false,
    });
    assert.equal(g.req.target, 48);
    assert.deepEqual(requestCap(g.req, now), { cap: 20, left: 8, used: 12, liftsAt: now + 6 * HOUR });
    assert.deepEqual(giveRange(g.req, 50, now), { max: 8, value: 8, full: false });
    assert.match(requestCapLine(g.req, now), /Your share of this request: 12 of 20 so far\./);
  });
});

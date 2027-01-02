/**
 * Greeters see the new players online (Austin 2026-12-30: "Maybe the Greeters get access to see level 5 and
 * under?"): features/greeters-feature.js newPlayers, drawn in People, Groups. Who is on the list and who may
 * ask is the server's (groddle-afternoon-server greeters_new.go, greeters_new_test.go).
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { greetersFeature } from '../public/js/features/greeters-feature.js?v=bdc703c8';
import { NEW_PLAYERS_TEXT, newPlayersOf } from '../public/js/greeters.js?v=23f2c97a';
import { page } from './social-fake-dom.js';

function setup({ gr = 'f' } = {}) {
  const on = new Map();
  const sent = [];
  const asked = [];
  const client = {
    state: 'online',
    me: { id: 7 },
    on: (t, fn) => { on.set(t, [...(on.get(t) || []), fn]); },
    send: (t, p) => { sent.push({ t, ...p }); return true; },
    frame: (m) => { for (const fn of on.get(`msg:${m.t}`) || []) fn(m); },
    go: (state) => { client.state = state; for (const fn of on.get('state') || []) fn({ state }); },
  };
  const engine = { mode: 'multiplayer', started: true, inv: {}, query: (n, ...a) => { asked.push([n, ...a]); return null; }, setData() {}, save() {}, refreshPack() {} };
  const site = { greeterState: async () => ({ opted: Boolean(gr), graduated: gr === 'f', trainee: gr === 't', great: 0, meh: 0, eligible: true, why: '', text: '', level: 20, need: 11, barredUntil: 0 }) };
  const s = greetersFeature._session(engine, client, { account: site });
  if (gr) client.frame({ t: 'greeter_state', gr, muted: true });
  return { s, client, engine, asked, asks: () => sent.filter((m) => m.t === 'greeter_new_players').length };
}

describe('new players online, for Greeters', () => {
  let was;
  beforeEach(() => { was = globalThis.document; globalThis.document = page().doc; });
  afterEach(() => { globalThis.document = was; greetersFeature._reset(); });

  it('nobody else asks or sees a list, whatever comes', () => {
    const t = setup({ gr: '' });
    assert.equal(t.s.newPlayers(), null);
    t.client.frame({ t: 'greeter_new_players', players: [{ id: 3, name: 'Ada', level: 1 }] });
    assert.equal(t.s.newPlayers(), null);
    assert.equal(t.asks(), 0);
  });

  it('a Greeter, in training too, asks once; no list until the server answers (an older one never does)', () => {
    for (const gr of ['f', 't']) {
      const t = setup({ gr });
      assert.equal(t.s.newPlayers(), null);
      assert.equal(t.s.newPlayers(), null);
      assert.equal(t.asks(), 1);
    }
  });

  it('shows name, level and where, and Say hi opens an IM', () => {
    const t = setup();
    t.s.newPlayers();
    t.client.frame({ t: 'greeter_new_players', players: [{ id: 3, name: '<b>Ada</b>', level: 1, street: 'GA5101HF7F429V5' }, { id: 4, name: 'Bo', level: 5 }] });
    assert.ok(t.asked.some(([n]) => n === 'groupsRender'));
    const { title, count, rows } = t.s.newPlayers();
    assert.deepEqual([title, count, rows.length], ['New players online', 2, 2]);
    assert.match(rows[0].textContent, /<b>Ada<\/b>/, 'a name is only ever words');
    assert.match(rows[0].textContent, /Level 1 · /);
    assert.match(rows[1].textContent, /Level 5 · Not on a street right now/);
    const hi = rows[0].querySelector('[data-new-player-hi]');
    assert.equal(hi.getAttribute('aria-label'), 'Say hi to <b>Ada</b> in an IM');
    hi.dispatch('click');
    assert.deepEqual(t.asked.at(-1).slice(0, 3), ['imOpen', 3, '<b>Ada</b>']);
  });

  it('nobody new says so; going offline forgets the names', () => {
    const t = setup();
    t.client.frame({ t: 'greeter_new_players', players: [] });
    const { count, rows } = t.s.newPlayers();
    assert.equal(count, 0);
    assert.match(rows[0].textContent, /Nobody at level 5 or under is online right now\./);
    t.client.go('offline');
    t.client.go('online');
    assert.equal(t.s.newPlayers(), null);
  });

  it('the answer is checked, and no line has a dash players would read', () => {
    assert.deepEqual(newPlayersOf({ players: [{ id: 0, name: 'x' }, { id: 2 }, { id: 3, name: 'Ada', level: 'x' }] }), [{ id: 3, name: 'Ada', level: 1, street: '' }]);
    assert.deepEqual(newPlayersOf(null), []);
    assert.doesNotMatch(JSON.stringify([NEW_PLAYERS_TEXT.title, NEW_PLAYERS_TEXT.none, NEW_PLAYERS_TEXT.row(1, ''), NEW_PLAYERS_TEXT.hiTo('A')]), /[—–]/);
  });

  it('is drawn in People, Groups, and kept fresh only while it is on screen', () => {
    assert.match(readFileSync(new URL('../public/js/features/groups-feature.js', import.meta.url), 'utf8'), /sectionOf\('new-players', fresh\.title/);
    const t = setup();
    t.s.tickNew();
    assert.equal(t.asks(), 0);
  });

  it('Social gets the same list for a Greeter, asks while its row is on screen, and loses it with the badge (#2278)', () => {
    const t = setup();
    const told = [];
    let shown = true;
    t.engine.social = { setNewPlayers: (v) => told.push(v), newPlayersShown: () => shown };
    t.s.tickNew(Date.now());
    assert.equal(t.asks(), 1);
    t.client.frame({ t: 'greeter_new_players', players: [{ id: 3, name: 'Ada', level: 1 }] });
    assert.deepEqual(told.at(-1).players.map((p) => [p.id, p.name]), [[3, 'Ada']]);
    told.at(-1).hi({ id: 3, name: 'Ada' });
    assert.ok(t.asked.some(([n, id]) => n === 'imOpen' && id === 3));
    shown = false;
    t.s.tickNew(Date.now() + 60000);
    assert.equal(t.asks(), 1, 'never while nobody looks');
    t.client.frame({ t: 'greeter_state', gr: '', muted: false });
    assert.equal(told.at(-1), null);
  });
});

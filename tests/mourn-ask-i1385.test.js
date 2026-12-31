/** I1385: the croak's message names your grave's street, and Ask to be mourned sends one line to Global, once per croak. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOURN_ASK_WAIT_MS, MOURN_TEXT, createMournAsk, croakPrompt } from '../public/js/mourn-ask.js?v=00000000';
import { namedPlace } from '../public/js/named-place.js?v=00000000';
import { gravesMpFeature } from '../public/js/features/graves-mp-feature.js?v=f80d52ea';
import { hellFeature } from '../public/js/features/hell-feature.js?v=40475224';
import { STREET_INDEX, applyStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';
import { gameLinkSegments } from '../public/js/chat-game-links.js?v=da4855c4';

const index = JSON.parse(readFileSync(new URL('../public/assets/streets/index.json', import.meta.url), 'utf8'));
applyStreetIndex(index);
const GRANGE = Object.keys(index.streets).find((k) => index.streets[k].label === 'Gregarious Grange');

describe('the words', () => {
  it('name the street in bold; a private place is not named; the button brings when it goes and what it does', () => {
    const p = croakPrompt('You croaked!', namedPlace(GRANGE), { asks: true });
    assert.deepEqual(p.parts[2], { b: 'Gregarious Grange' });
    assert.equal(p.text, `You croaked!\n\nYour grave is on Gregarious Grange in Groddle Meadow. ${MOURN_TEXT.gone} ${MOURN_TEXT.says}`);
    assert.equal(croakPrompt('You croaked!', namedPlace(GRANGE)).text, 'You croaked!\n\nYour grave is on Gregarious Grange in Groddle Meadow.');
    assert.deepEqual(croakPrompt('You croaked!', null, { asks: true }), { text: 'You croaked!' });
  });
});

describe('one ask', () => {
  function rig({ open = true, says = true } = {}) {
    const r = { said: [], opens: 0, done: [], timers: [], open };
    r.ask = createMournAsk({
      joined: () => r.open,
      open: () => { r.opens += 1; },
      say: (l) => { r.said.push(l); return says; },
      done: (sent, croak) => r.done.push([sent, croak]),
      later: (fn, ms) => { const t = { fn, ms, on: true }; r.timers.push(t); return () => { t.on = false; }; },
    });
    r.wait = () => { for (const t of r.timers.splice(0)) if (t.on) t.fn(); };
    return r;
  }
  it('one line, once per croak, counted when the server says it back; the next croak may ask again', () => {
    const r = rig();
    assert.equal(r.ask.ask(3, 'L'), true);
    assert.equal(r.ask.ask(3, 'L'), false, 'a second press while it goes');
    r.ask.heard('something else you said');
    assert.deepEqual(r.done, []);
    r.ask.heard('L');
    r.wait();
    assert.equal(r.ask.ask(3, 'L'), false);
    assert.deepEqual([r.said, r.done], [['L'], [[true, 3]]]);
    assert.equal(r.ask.ask(4, 'M'), true);
  });
  it('refused (suspended, too fast, offline): not used up', () => {
    const r = rig();
    r.ask.ask(3, 'L');
    assert.equal(r.timers[0].ms, MOURN_ASK_WAIT_MS);
    r.wait();
    assert.deepEqual(r.done, [[false, 3]]);
    assert.equal(r.ask.free(3), true);
    const off = rig({ says: false });
    off.ask.ask(3, 'L');
    assert.deepEqual(off.done, [[false, 3]]);
    assert.equal(off.ask.free(3), true);
  });
  it('Global closed: it opens first, then the line goes, once', () => {
    const r = rig({ open: false });
    r.ask.ask(3, 'L');
    assert.deepEqual([r.opens, r.said], [1, []]);
    r.ask.opened();
    r.ask.opened();
    assert.deepEqual(r.said, ['L']);
  });
});

describe('in the game', () => {
  const setup = (over = {}) => {
    gravesMpFeature._reset();
    hellFeature.restore({});
    const on = new Map();
    const client = { state: 'online', me: { id: 7, name: 'Ada' }, sent: [], on(k, fn) { (on.get(k) || on.set(k, []).get(k)).push(fn); return () => {}; }, emit(k, m) { for (const f of on.get(k) || []) f(m); }, send(t, m) { this.sent.push({ t, ...m }); return true; } };
    const log = { prompts: [], removed: [], toasts: [], global: [] };
    globalThis.groddleGroups = { chats: new Map([['global', { joined: true }]]) };
    const engine = {
      started: true, mode: 'multiplayer', streetTsid: GRANGE, street: { tsid: GRANGE, hubId: '58' }, player: { x: 1, y: 2 }, pc: {}, setData() {}, save() {}, param: () => null,
      homeContext: () => ({ inHome: false }), transientInstance: () => false,
      query: (hook, ...a) => (hook === 'realtimeClient' ? client : hook === 'chatSayIn' ? log.global.push(a[1]) > 0 : null),
      prompt: (p) => { log.prompts.push(p); return `p${log.prompts.length}`; }, removePrompt: (u) => log.removed.push(u), toast: (t) => log.toasts.push(t),
      ...over,
    };
    const now = Date.now();
    gravesMpFeature.init(engine);
    hellFeature.restore({ isDead: true, visitId: 4, hellVisits: 1, croakedAt: now, graveMarker: { tsid: GRANGE, x: 1, y: 2, giant: '', createdAt: now, state: 'none' } });
    gravesMpFeature.onEvent('player:deaths', 1, engine);
    return { client, engine, log };
  };
  const words = { text: 'You croaked!' };

  it('the press sends the street link to Global, says so when it is heard, and cannot be repeated', () => {
    const { client, engine, log } = setup();
    assert.equal(gravesMpFeature.askMourners(words, engine), true);
    const p = log.prompts[0];
    assert.deepEqual(p.choices.map((c) => c.label), [MOURN_TEXT.ask, MOURN_TEXT.ok]);
    assert.equal(p.timeoutMs, undefined, 'it waits for you');
    assert.deepEqual(log.global, [], 'nothing goes without the press');
    p.onChoice('mourn');
    const seg = gameLinkSegments(log.global[0]);
    assert.deepEqual(seg.map((s) => s.text), ['I croaked on ', 'Gregarious Grange in Groddle Meadow', '. Would anyone come and mourn me?']);
    assert.equal(seg[1].link.tsid, GRANGE);
    client.emit('msg:channel_said', { channel: 'global', id: 9, text: log.global[0] });
    assert.deepEqual(log.toasts, [], 'someone else saying the same is not yours');
    client.emit('msg:channel_said', { channel: 'global', id: 7, text: log.global[0] });
    assert.deepEqual(log.toasts, [MOURN_TEXT.sent]);
    assert.equal(gravesMpFeature.canAskMourners(engine), false);
  });
  it('mourned, celebrated or out of Hell: the button goes, and an old press sends nothing', () => {
    for (const change of [(s) => ({ ...s, graveMarker: { ...s.graveMarker, state: 'mourn' } }), (s) => ({ ...s, isDead: false, graveMarker: null }), (s) => ({ ...s, graveMarker: { ...s.graveMarker, createdAt: Date.now() - 61 * 60_000 } })]) {
      const { engine, log } = setup();
      gravesMpFeature.askMourners(words, engine);
      gravesMpFeature.onTick(16, Date.now(), engine);
      assert.deepEqual(log.removed, []);
      hellFeature.restore(change(hellFeature._state()));
      gravesMpFeature.onTick(16, Date.now(), engine);
      assert.deepEqual(log.removed, ['p1']);
      log.prompts[0].onChoice('mourn');
      assert.deepEqual(log.global, []);
    }
  });
  it('no button solo, offline, at a home, in a party or in the Testers\' Lab', () => {
    const party = (key) => ({ transientInstance: () => true, query: (h) => (h === 'realtimeStreet' ? key : null) });
    const places = [{ mode: 'solo' }, party('PARTY_AB12'), party('RACE_12'), party('HALLCLUB_3'), { homeContext: () => ({ inHome: true }), streetTsid: 'RH_HOME_EXT' }, { streetTsid: 'GIFTESTERSLAB01' }];
    for (const over of places) {
      const { engine } = setup();
      gravesMpFeature._reset();
      const c = { state: 'online', me: { id: 7 }, on: () => () => {}, send: () => true };
      const q = over.query;
      const e = { ...engine, ...over, query: (h, ...a) => (h === 'realtimeClient' ? c : q ? q(h, ...a) : null) };
      gravesMpFeature.init(e);
      gravesMpFeature.onEvent('player:deaths', 1, e);
      assert.equal(gravesMpFeature.askMourners(words, e), null, JSON.stringify([over.mode, over.streetTsid, q?.('realtimeStreet')]));
    }
    const { client, engine } = setup();
    client.state = 'offline';
    assert.equal(gravesMpFeature.canAskMourners(engine), false);
  });
});

/**
 * Root R31 (2026-12-07): the game and the realtime server keep separate ideas of where the player
 * is. Inside a shared instance (a Party Space or the birthday room, PARTY_<id>; a race, a hall, a
 * train, a home) the page's engine.streetTsid is the template street the instance was laid out
 * from, while the server knows the player on the instance's own id (realtime-feature joins
 * sharedStreet, js/shared-street.js). An online message that names the page's street there is
 * refused: Rainbow Juice could not be poured at the birthday party ("You can't pour this here",
 * street_potions.go pour) and the others' pours were dropped by the page's own filter.
 *
 * 1. Every message the game sends the server with a `street` names it through sharedStreet (or a
 *    street the server itself named), never engine.streetTsid: a static scan of public/js.
 * 2. Rainbow Juice in the birthday room asks for PARTY_<id> and draws the others' pours there; in a
 *    place of your own (no shared street) the pour is the page's own, as solo.
 * Run: node --test tests/r31-online-street.test.js
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { potionsFeature, usePotionNow } from '../public/js/features/potions-feature.js?v=18957b08';
import { sharedStreet } from '../public/js/shared-street.js?v=1d09f273';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=27c8c590';

const root = join(import.meta.dirname, '..');
const jsDir = join(root, 'public/js');

const walk = (d) => readdirSync(d).flatMap((n) => {
  const p = join(d, n);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
});

function closeParen(s, i) {
  let depth = 0;
  for (let j = i; j < s.length; j += 1) {
    if (s[j] === '(') depth += 1;
    else if (s[j] === ')') {
      depth -= 1;
      if (!depth) return j;
    }
  }
  return s.length;
}

/** Each `.send('<kind>', { ... street ... })` in public/js: the street's expression (a shorthand reads its declaration). */
function streetSends() {
  const out = [];
  for (const file of walk(jsDir)) {
    const s = readFileSync(file, 'utf8');
    const re = /\.send\??\.?\(\s*(['"`])([a-z_0-9]+)\1\s*,/g;
    let m;
    while ((m = re.exec(s))) {
      const open = s.indexOf('(', m.index + 5);
      const body = s.slice(open, closeParen(s, open) + 1);
      const kv = /\bstreet\s*:\s*([^,}]+)/.exec(body);
      const short = /[{,]\s*street\s*[,}]/.test(body);
      if (!kv && !short) continue;
      let expr = kv ? kv[1].trim() : '';
      if (short) {
        // The nearest declaration before the send (a parameter or a roster's street has none).
        const decl = [...s.slice(0, m.index).matchAll(/(?:const|let)\s+street\s*=\s*([^;\n]+)/g)].pop();
        expr = decl ? decl[1].trim() : '';
      }
      out.push({ where: `${relative(root, file)}:${s.slice(0, m.index).split('\n').length}`, kind: m[2], expr });
    }
  }
  return out;
}

describe('R31: online messages name the street the server knows', () => {
  it('no message to the server names engine.streetTsid as its street', () => {
    const sends = streetSends();
    // The scan must keep finding the senders it was written for.
    const kinds = new Set(sends.map((r) => r.kind));
    for (const k of ['potion_pour', 'portal_pour', 'follow_teleport', 'key_take', 'spice_take', 'quoin_claim']) {
      assert.ok(kinds.has(k), `the scan no longer finds ${k}`);
    }
    const bad = sends.filter((r) => /streetTsid/.test(r.expr));
    assert.deepEqual(bad.map((r) => `${r.where} ${r.kind} street: ${r.expr}`), [],
      'inside an instance the page\'s street is the template, which the server refuses: send sharedStreet(engine) (js/shared-street.js)');
  });

  it('sharedStreet is the instance\'s own id where a feature holds one, else the public street, else none', () => {
    const base = { player: { x: 0, y: 0 }, streetTsid: 'GIFBDAYPARTY001', transientInstance: () => false, homeContext: () => ({ inHome: false }) };
    assert.equal(sharedStreet({ ...base, query: (h) => (h === 'realtimeStreet' ? 'PARTY_ABC123' : null) }), 'PARTY_ABC123');
    assert.equal(sharedStreet({ ...base, query: () => null }), 'GIFBDAYPARTY001');
    assert.equal(sharedStreet({ ...base, transientInstance: () => true, query: () => null }), '');
  });
});

describe('R31: Rainbow Juice in the birthday room', () => {
  before(async () => { await loadContentCatalogsFromDir(join(root, 'public/assets/content')); });
  beforeEach(() => potionsFeature._reset());

  function client() {
    const L = new Map();
    return {
      state: 'online', me: { id: 7 }, sent: [],
      on(t, f) { (L.get(t) || L.set(t, []).get(t)).push(f); return () => {}; },
      send(k, p = {}) { this.sent.push({ t: k, ...p }); return true; },
      emit(t, d) { for (const f of L.get(t) || []) f(d); },
    };
  }

  function partyEngine(c, { instance = 'PARTY_ABC123', transient = false } = {}) {
    return {
      mode: 'multiplayer', inv: { potion_rainbow_juice: 1 },
      pc: { energy: 50, mood: 50, energyMax: 100, moodMax: 100, imaginationUpgrades: [] },
      player: { x: -250, y: -318, baseScale: 0.5 }, interactables: [], streetTsid: 'GIFBDAYPARTY001',
      street: { bounds: { l: -540, t: -1296 }, signposts: [] },
      quoinState: { dailyLimit: 100, collectedToday: 0 }, shrineState: { favor: {}, emblems: {} }, data: {},
      hasBuff: () => false, buffRow: () => null, applyBuff: () => ({ ok: true }), removeBuff() {}, achievement() {}, playSound() {},
      pushActivity() {}, toast() {}, refreshPack() {}, save() {}, setData(k, v) { this.data[k] = String(v); }, param: () => null, floatText() {},
      metabolicGate: () => ({ ok: true }), homeContext: () => ({ inHome: false }), transientInstance: () => transient, inScene: () => false,
      dropWorldStack() {}, unregister() {},
      query(h) {
        if (h === 'realtimeClient') return c;
        if (h === 'realtimeStreet') return instance;
        return null;
      },
    };
  }

  it('asks the server for PARTY_<id>, not the template street', () => {
    const c = client();
    const engine = partyEngine(c);
    if (usePotionNow(engine, 'potion_rainbow_juice')) potionsFeature._complete(engine);
    const ask = c.sent.find((m) => m.t === 'potion_pour');
    assert.ok(ask, 'no potion_pour sent');
    assert.equal(ask.street, 'PARTY_ABC123');
  });

  it('draws another guest\'s rainbow and the room\'s pours on arrival', () => {
    const c = client();
    const engine = partyEngine(c);
    potionsFeature.onTick(16, 1000, engine);
    c.emit('msg:potion_state', { street: 'PARTY_ABC123', items: [{ id: 5, cls: 'potion_rainbow_juice', item: 'anti_gravitys_rainbow', x: -100, y: -318, ms: 60000, by: 9 }] });
    c.emit('msg:potion_item', { street: 'PARTY_ABC123', item: { id: 4, cls: 'potion_rainbow_juice', item: 'anti_gravitys_rainbow', x: -200, y: -318, ms: 60000, by: 9 } });
    assert.deepEqual(potionsFeature._state().items.map((i) => i.sid).sort(), [4, 5]);
    c.emit('msg:potion_gone', { street: 'PARTY_ABC123', id: 4 });
    assert.deepEqual(potionsFeature._state().items.map((i) => i.sid), [5]);
  });

  it('in a place of your own nobody shares, the pour is the page\'s own (no ask)', () => {
    // An Embiggenifying Potion (the rainbow is refused in memory rooms, potion_rainbow_juice.js canPour).
    const c = client();
    const engine = partyEngine(c, { instance: null, transient: true });
    engine.inv = { potion_avatar_large: 1 };
    if (usePotionNow(engine, 'potion_avatar_large')) potionsFeature._complete(engine);
    assert.equal(c.sent.filter((m) => m.t === 'potion_pour').length, 0);
    assert.equal(potionsFeature._state().items.filter((i) => i.classTsid === 'avatar_embiggenifier').length, 1, potionsFeature._state().last);
  });
});

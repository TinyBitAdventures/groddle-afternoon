/**
 * #758 (Austin's ruling 2026-11-28: share all four, as Glitch): online a poured Rainbow Juice,
 * Embiggenifying Potion, De-Embiggenifying Potion or Alphabet Sauce is the street's. In Glitch each
 * onPour made a location item (potion_rainbow_juice.js 554-557 createItemStackWithPoof
 * 'anti_gravitys_rainbow', potion_avatar_large.js / potion_avatar_small.js 'avatar_embiggenifier' /
 * 'avatar_smallifier', potion_alphabet_sauce.js 551-559 'alphabet_sauce' and its
 * sendLocationActivity) that every player there saw and could touch until its timer ran out
 * (anti_gravitys_rainbow.js onCreate 5 minutes, the clouds 120 s, alphabet_sauce.js 5 minutes).
 * The realtime server holds them (groddle-afternoon-server street_potions.go); this checks the
 * page's side in js/features/potions-feature.js and realtime-feature's remote scale, and that solo
 * stays as it was. Run: node --test tests/potions-street-shared-758.test.js
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { potionsFeature, usePotionNow } from '../public/js/features/potions-feature.js?v=f1367ad3';
import { PHYSICS_ITEMS, ALPHABET_SAUCE } from '../public/js/potions.js?v=4f4c996d';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=cf2b304f';
import { SERVER_DIR, SITE_DIR, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const STREET_POURS = ['potion_rainbow_juice', 'potion_avatar_large', 'potion_avatar_small', 'potion_alphabet_sauce'];

before(async () => { await loadContentCatalogsFromDir(join(root, 'public/assets/content')); });
beforeEach(() => potionsFeature._reset());

function mockClient({ state = 'online', id = 7 } = {}) {
  const listeners = new Map();
  return {
    state,
    me: { id },
    sent: [],
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
      return () => {};
    },
    send(kind, payload = {}) {
      this.sent.push({ t: kind, ...payload });
      return true;
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
  };
}

function rig({ mode = 'multiplayer', client = mockClient(), inv = {}, x = 500, y = 400 } = {}) {
  const calls = { activity: [], toasts: [], receipts: [], achievements: [] };
  const engine = {
    mode,
    inv: { ...inv },
    pc: { energy: 50, mood: 50, energyMax: 100, moodMax: 100, imaginationUpgrades: [] },
    player: { x, y, baseScale: 0.5 },
    interactables: [],
    streetTsid: 'GPOTIONSTREET',
    street: { bounds: { l: 0, t: 0 }, signposts: [] },
    quoinState: { dailyLimit: 100, collectedToday: 0 },
    shrineState: { favor: {}, emblems: {} },
    data: {},
    hasBuff: () => false, buffRow: () => null, applyBuff: () => ({ ok: true }), removeBuff() {},
    achievement(c, n) { calls.achievements.push([c, n]); },
    playSound() {},
    pushActivity(line) { calls.activity.push(line); },
    toast(line) { calls.toasts.push(line); },
    refreshPack() {}, save() {}, setData(k, v) { this.data[k] = String(v); },
    param: () => null, floatText() {}, metabolicGate: () => ({ ok: true }), homeContext: () => ({ inHome: false }),
    transientInstance: () => false, inScene: () => false, dropWorldStack() {}, unregister() {},
    query(hook, ...args) {
      if (hook === 'realtimeClient') return mode === 'multiplayer' ? client : null;
      if (hook === 'ledgerReceipt') { calls.receipts.push(args[0]); return true; }
      return null;
    },
  };
  return { engine, client, calls };
}

function pour(engine, classTsid, extra) {
  const started = usePotionNow(engine, classTsid, extra);
  if (started) potionsFeature._complete(engine);
  return started;
}

const shared = () => potionsFeature._state().items.filter((i) => i.sid);

describe('#758 a poured Rainbow Juice is the street\'s online', () => {
  it('the pour asks the realtime server, and nothing is spent or drawn before its go-ahead', () => {
    const { engine, client } = rig({ inv: { potion_rainbow_juice: 1 } });
    pour(engine, 'potion_rainbow_juice');
    const asked = client.sent.filter((m) => m.t === 'potion_pour');
    assert.equal(asked.length, 1, `nothing about the rainbow left this client: ${JSON.stringify(client.sent)}`);
    assert.equal(asked[0].cls, 'potion_rainbow_juice');
    assert.equal(asked[0].street, 'GPOTIONSTREET');
    assert.equal(engine.inv.potion_rainbow_juice, 1, 'the bottle waits for the server');
    assert.equal(potionsFeature._state().items.length, 0, 'no rainbow of this page\'s own');
  });

  it('the go-ahead puts the rainbow on the street and uses the bottle the ledger used', () => {
    const { engine, client, calls } = rig({ inv: { potion_rainbow_juice: 1 } });
    pour(engine, 'potion_rainbow_juice');
    client.emit('msg:potion_poured', { t: 'potion_poured', cls: 'potion_rainbow_juice', ok: true,
      item: { id: 4, cls: 'potion_rainbow_juice', item: 'anti_gravitys_rainbow', x: 510, y: 400, ms: 300000, by: 7, name: 'Ada' },
      use: { op: 'use-0000000000000001', c: 'potion_rainbow_juice', left: 0, spent: true } });
    const [item] = shared();
    assert.equal(item.classTsid, 'anti_gravitys_rainbow');
    assert.equal(item.x, 510);
    assert.ok(Math.abs(item.expiresAt - Date.now() - 300000) < 1000);
    assert.equal(engine.inv.potion_rainbow_juice ?? 0, 0, 'Rainbow Juice has one pour');
    assert.deepEqual(calls.receipts, ['use-0000000000000001']);
    assert.ok(calls.achievements.some(([c]) => c === 'potions_used:potion_rainbow_juice'));
    assert.equal(potionsFeature.save().items.length, 0, 'the street\'s rainbow is not this save\'s');
  });

  it('a refusal (no bottle on the ledger) says the ledger\'s line and keeps the bottle', () => {
    const { engine, client, calls } = rig({ inv: { potion_rainbow_juice: 1 } });
    pour(engine, 'potion_rainbow_juice');
    client.emit('msg:potion_poured', { cls: 'potion_rainbow_juice', ok: false, why: 'no_item', message: "You don't have enough of that item." });
    assert.equal(engine.inv.potion_rainbow_juice, 1);
    assert.equal(shared().length, 0);
    assert.ok(calls.toasts.includes("You don't have enough of that item."));
  });

  it('another player\'s rainbow shows up, its touch is felt here and told to the server, and it ends with the server', () => {
    const { engine, client } = rig({ x: 900, y: 400 });
    potionsFeature.onTick(16, 0, engine); // listens from the start
    client.emit('msg:potion_item', { street: 'GSTREETJUSTLEFT', item: { id: 8, item: 'anti_gravitys_rainbow', x: 500, y: 400, ms: 300000 } });
    assert.equal(shared().length, 0, 'a rainbow on the street just left is not drawn here');
    client.emit('msg:potion_item', { street: 'GPOTIONSTREET', item: { id: 9, item: 'anti_gravitys_rainbow', x: 500, y: 400, ms: 300000, by: 8, name: 'Bo' } });
    assert.equal(shared().length, 1);
    engine.player.x = 500;
    potionsFeature.onTick(16, Date.now(), engine);
    assert.deepEqual(client.sent.filter((m) => m.t === 'potion_touch'), [{ t: 'potion_touch', id: 9 }]);
    assert.equal(potionsFeature.physics(engine).gravity, PHYSICS_ITEMS.anti_gravitys_rainbow.gravity, 'gravity -5 for the toucher');
    client.emit('msg:potion_gone', { id: 9, street: 'GPOTIONSTREET' });
    assert.equal(shared().length, 0, 'gone for everyone together');
  });

  it('a player arriving mid-effect is sent what is there, with the time it has left', () => {
    const { engine, client } = rig();
    potionsFeature.onTick(16, 0, engine);
    client.emit('msg:potion_state', { street: 'GPOTIONSTREET', items: [
      { id: 2, item: 'avatar_embiggenifier', x: 100, y: 400, ms: 60000 },
      { id: 3, item: 'alphabet_sauce', x: 2000, y: 400, ms: 120000, word: 'glitch', name: 'Bo' },
    ], letters: [{ id: 7, letter: 'G' }, { id: 8, letter: 'L' }], scaled: [{ id: 8, cls: 'avatar_embiggenifier', ms: 5000 }] });
    assert.deepEqual(shared().map((i) => i.classTsid), ['avatar_embiggenifier']);
    assert.ok(Math.abs(shared()[0].expiresAt - Date.now() - 60000) < 1000);
    assert.deepEqual(potionsFeature._state().sauces.map((i) => i.word), ['glitch']);
    assert.equal(potionsFeature._state().letter, 'G', 'your own letter, from the server');
    assert.equal(potionsFeature.remoteAvatarScale?.(8), PHYSICS_ITEMS.avatar_embiggenifier.pcScale, 'Bo, big for the rest of his 10 s');
  });
});

describe('#758 the clouds and the sauce online', () => {
  it('another player touching a cloud scales their Glitch here (pc_physics_changes)', () => {
    const { engine, client } = rig();
    potionsFeature.onTick(16, 0, engine);
    client.emit('msg:potion_touched', { id: 8, cls: 'avatar_smallifier', ms: 10000 });
    assert.equal(potionsFeature.remoteAvatarScale?.(8), 0.6);
    client.emit('msg:potion_touched', { id: 9, cls: 'anti_gravitys_rainbow', ms: 2000 });
    assert.equal(potionsFeature.remoteAvatarScale(9), null, 'the rainbow lifts them: their moves show it');
    const src = readFileSync(join(root, 'public/js/features/realtime-feature.js'), 'utf8');
    assert.match(src, /engine\.query\?\.\('remoteAvatarScale', r\.id(?:, at)?\)/);
  });

  it('an Embiggenifying pour names the bottle (k) for the ledger', () => {
    const { engine, client } = rig({ inv: { potion_avatar_large: 1 } });
    pour(engine, 'potion_avatar_large');
    const [m] = client.sent.filter((s) => s.t === 'potion_pour');
    assert.equal(m.cls, 'potion_avatar_large');
    client.emit('msg:potion_poured', { cls: 'potion_avatar_large', ok: true, item: { id: 5, item: 'avatar_embiggenifier', x: 500, y: 400, ms: 120000 }, use: { op: 'use-0000000000000002', left: 4, spent: false } });
    assert.equal(engine.inv.potion_avatar_large, 1, 'four pours left in it');
    assert.equal(potionsFeature._state().uses.potion_avatar_large, 4);
    // The pourer stands in it: no touch until they walk in again (createItemStackWithPoof).
    potionsFeature.onTick(16, Date.now(), engine);
    assert.equal(client.sent.filter((s) => s.t === 'potion_touch').length, 0);
  });

  it('Alphabet Sauce: the word goes to the server, the street hears the phrase, letters are rolled there', () => {
    const { engine, client } = rig({ inv: { potion_alphabet_sauce: 1 }, x: 3000 });
    pour(engine, 'potion_alphabet_sauce', { word: 'glitch' });
    assert.deepEqual(client.sent.filter((s) => s.t === 'potion_pour').map((s) => [s.cls, s.word]), [['potion_alphabet_sauce', 'glitch']]);
    potionsFeature._reset();
    const other = rig({ x: 3000 });
    potionsFeature.onTick(16, 0, other.engine);
    other.client.emit('msg:potion_item', { item: { id: 6, item: 'alphabet_sauce', x: 500, y: 400, ms: 300000, word: 'glitch', name: 'Ada' } });
    assert.deepEqual(other.calls.activity, ['Ada poured an Alphabet Sauce to try and spell: glitch']);
    other.engine.player.x = 500 + ALPHABET_SAUCE.hitW / 2 - 10;
    potionsFeature.onTick(16, Date.now(), other.engine);
    assert.deepEqual(other.client.sent.filter((s) => s.t === 'potion_touch'), [{ t: 'potion_touch', id: 6 }]);
    assert.equal(potionsFeature._state().letter, null, 'no roll of this page\'s own');
    other.client.emit('msg:potion_letter', { id: 7, letter: 'H' });
    assert.equal(potionsFeature._state().letter, 'H');
  });

  it('while the street cannot be reached the pour is refused and nothing is poured or used', () => {
    const { engine, client, calls } = rig({ client: mockClient({ state: 'offline' }), inv: { potion_avatar_small: 1 } });
    assert.equal(usePotionNow(engine, 'potion_avatar_small'), null);
    assert.equal(client.sent.length, 0);
    assert.equal(engine.inv.potion_avatar_small, 1);
    assert.ok(calls.toasts.includes('Reconnecting...'));
  });
});

describe('#758 solo stays as it was', () => {
  for (const cls of STREET_POURS) {
    it(`${cls} pours here in solo`, () => {
      const { engine, client } = rig({ mode: 'solo', inv: { [cls]: 1 } });
      pour(engine, cls, cls === 'potion_alphabet_sauce' ? { word: 'glitch' } : {});
      assert.equal(client.sent.length, 0);
      const st = potionsFeature._state();
      assert.equal(st.items.length + st.sauces.length, 1);
    });
  }

  it('a site with no realtime (client "off") keeps the pour on this page too', () => {
    const { engine, client } = rig({ client: mockClient({ state: 'off' }), inv: { potion_rainbow_juice: 1 } });
    pour(engine, 'potion_rainbow_juice');
    assert.equal(client.sent.length, 0);
    assert.equal(potionsFeature._state().items.length, 1);
  });
});

describe('#758 the server and the site agree with the page', () => {
  it('street_potions.go puts the same four items on the street for the same times', { skip: skipWithoutServer }, () => {
    const go = readFileSync(join(SERVER_DIR, 'street_potions.go'), 'utf8');
    const life = { anti_gravitys_rainbow: /5 \* time\.Minute/, avatar_embiggenifier: /120 \* time\.Second/, avatar_smallifier: /120 \* time\.Second/ };
    for (const [item, re] of Object.entries(life)) {
      const row = go.split('\n').find((l) => l.includes(`item: "${item}"`));
      assert.ok(row, item);
      assert.match(row, re);
      assert.equal(Number(PHYSICS_ITEMS[item].lifeSec) * 1000, item === 'anti_gravitys_rainbow' ? 300000 : 120000);
      assert.match(row, new RegExp(`scale: ${PHYSICS_ITEMS[item].pcScale}`));
    }
    for (const cls of STREET_POURS) assert.match(go, new RegExp(`"${cls}":`));
  });

  it('the site\'s ledger knows each bottle\'s pours (LedgerUse.php)', { skip: skipWithoutSite }, () => {
    const php = readFileSync(join(SITE_DIR, 'src/LedgerUse.php'), 'utf8');
    for (const [cls, n] of [['potion_avatar_large', 5], ['potion_avatar_small', 5], ['potion_rainbow_juice', 1], ['potion_alphabet_sauce', 1]]) {
      assert.ok(new RegExp(`'${cls}' => \\[${n}, 'potions', 'uses'\\]`).test(php), `LedgerUse::CLASSES has no ${cls} with ${n} pours`);
    }
    assert.ok(existsSync(join(SITE_DIR, 'src/LedgerUse.php')));
  });
});

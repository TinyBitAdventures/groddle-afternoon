/**
 * I1292 (Austin 2026-12-30, option B): the De-Embiggenifying Potion keeps its ten seconds, and a stronger one, the
 * Pocket-Size Potion, keeps you small to look at for 30 minutes. Run: node --test tests/i1292-pocket-size-potion.test.js
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { POCKET_SIZE, POCKET_SIZE_ITEM, POCKET_SIZE_RECIPE, SMALL_MS, SMALL_SCALE, SMALL_TEXT, savedSmall, smallLeft } from '../public/js/small-potion.js?v=c918e6d0';
import { smallPotionFeature as small } from '../public/js/features/small-potion-feature.js?v=3ad70e19';
import { potionsFeature } from '../public/js/features/potions-feature.js?v=cc47ffab';
import { PHYSICS_ITEMS, POTIONS } from '../public/js/potions.js?v=ddd367ee';
import { sellValue, unitValue } from '../tools/build-economy.mjs';
import { SERVER_DIR, SITE_DIR } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

function client() {
  const on = new Map();
  return {
    state: 'online', me: { id: 7 }, sent: [],
    on(k, fn) { on.set(k, [...(on.get(k) || []), fn]); },
    send(t, p = {}) { this.sent.push({ t, ...p }); return true; },
    emit(k, d) { for (const fn of on.get(k) || []) fn(d); },
  };
}
function rig(c = null, { instance = false } = {}) {
  const log = [];
  const uses = [];
  const engine = {
    mode: c ? 'multiplayer' : 'solo', streetTsid: 'GSMALL', inv: { [POCKET_SIZE]: 1 },
    query(name, ...a) {
      if (name === 'realtimeClient') return c;
      if (name === 'potionServerUse') { uses.push(a.slice(0, 3)); return true; }
      if (name === 'potionCloudOn') return engine.cloud === true;
      return undefined;
    },
    transientInstance: () => instance, toast: (t) => log.push(t), pushActivity() {}, playSound() {}, save() {}, refreshPack() {}, setData() {},
  };
  small.onStreetEnter({}, engine);
  return { engine, log, uses };
}

describe('I1292: the Pocket-Size Potion', () => {
  beforeEach(() => small._reset());

  it('leaves the De-Embiggenifying Potion at its ten seconds', () => {
    assert.equal(PHYSICS_ITEMS.avatar_smallifier.durationSec, 10);
    assert.equal(SMALL_SCALE, PHYSICS_ITEMS.avatar_smallifier.pcScale);
  });

  it('is made in a Cauldron, and a vendor pays less for it than its ingredients cost or sell for', () => {
    const r = json('public/assets/content/recipes.json').recipes?.[POCKET_SIZE] || json('public/assets/content/recipes.json')[POCKET_SIZE];
    assert.deepEqual(r.inputs, POCKET_SIZE_RECIPE.inputs.map((x) => ({ ...x })));
    const old = (json('public/assets/content/recipes.json').recipes || json('public/assets/content/recipes.json')).potion_avatar_small;
    for (const x of old.inputs) assert.ok(r.inputs.find((y) => y.classTsid === x.classTsid).qty >= x.qty * 2, x.classTsid);
    const sum = (f) => r.inputs.reduce((n, x) => n + x.qty * f(x.classTsid), 0);
    assert.equal(sellValue(POCKET_SIZE), 990);
    assert.ok(sellValue(POCKET_SIZE) < sum(sellValue), 'the ingredients sell for more');
    assert.ok(sellValue(POCKET_SIZE) < sum(unitValue), 'and cost more');
    assert.equal(POTIONS[POCKET_SIZE].capacity, 5);
  });

  it('is known to the site and the realtime server', { skip: !SITE_DIR || !SERVER_DIR }, () => {
    assert.match(readFileSync(join(SITE_DIR, 'src/LedgerUse.php'), 'utf8'), /'potion_pocket_size' => \[5, 'potions', 'uses'\]/);
    assert.match(readFileSync(join(SITE_DIR, 'data/economy.json'), 'utf8'), /"recipe:potion_pocket_size"/);
    assert.match(readFileSync(join(SERVER_DIR, 'data/trade.json'), 'utf8'), /"potion_pocket_size":/);
    assert.match(readFileSync(join(SERVER_DIR, 'small_potion.go'), 'utf8'), /smallLife += 30 \* time\.Minute/);
  });

  it('solo: one drink is small for 30 minutes, saved, never longer than a drink gives, and ends by hand', () => {
    const { engine, log } = rig();
    assert.equal(small.playerLooksScale(engine), 1);
    assert.equal(small.pocketSizeDrink(engine).ok, true);
    assert.equal(small.playerLooksScale(engine), SMALL_SCALE);
    assert.equal(small.pocketSizeDrink(engine).msg, SMALL_TEXT.again);
    const saved = small.save();
    assert.ok(Math.abs(saved.until - Date.now() - SMALL_MS) < 1000);
    engine.cloud = true;
    assert.equal(small.playerLooksScale(engine), 1, 'a cloud has its own ten seconds');
    engine.cloud = false;
    const row = small.buffPanelRows()[0];
    assert.equal(row.endByHand.label, 'Grow back');
    row.endByHand.run();
    assert.equal(small.playerLooksScale(engine), 1);
    assert.equal(small.save(), undefined);
    assert.ok(log.includes(SMALL_TEXT.grown));
    small.restore({ until: Date.now() + 1e10 });
    assert.ok(smallLeft(small.save().until) <= SMALL_MS);
    assert.deepEqual(savedSmall({ until: Date.now() - 5 }), { until: 0, pass: '' });
  });

  it('rests where a quest room gives you a size of its own', () => {
    const { engine } = rig(null, { instance: true });
    small.pocketSizeDrink(engine);
    assert.equal(small.playerLooksScale(engine), 1);
  });

  it('online: the server uses the drink once, and its word says who is small', () => {
    const c = client();
    const { engine, uses } = rig(c);
    assert.deepEqual(c.sent, [{ t: 'small_show' }]);
    c.emit('msg:small_me', { ms: 0, pass: '' });
    assert.deepEqual(small.pocketSizeDrink(engine, 0), { ok: true, asked: true });
    assert.equal(small.pocketSizeDrink(engine, 0).ok, false, 'one at a time');
    assert.equal(c.sent.filter((m) => m.t === 'small_drink').length, 1);
    assert.equal(small.playerLooksScale(engine), 1, 'not before the server says so');
    c.emit('msg:small_ok', { ms: SMALL_MS, pass: 'p.q', use: { op: 'use-1', left: 4 } });
    assert.equal(uses.length, 1);
    assert.equal(small.playerLooksScale(engine), SMALL_SCALE);
    c.emit('state', { state: 'online' });
    assert.deepEqual(c.sent.at(-1), { t: 'small_show', pass: 'p.q' });
    // Someone else: seen small, then grown back; a refused drink uses nothing.
    c.emit('msg:small_state', { small: [{ id: 9, ms: 5000 }] });
    assert.equal(small.remoteAvatarScale(9), SMALL_SCALE);
    c.emit('msg:small', { id: 9, ms: 0 });
    assert.equal(small.remoteAvatarScale(9), null);
    c.emit('msg:small_no', { message: 'No.' });
    assert.equal(uses.length, 1);
    small.growBack(engine);
    assert.equal(c.sent.at(-1).t, 'small_stop');
  });

  it('an older server never answers: the drink is this page alone, and nothing is asked twice', () => {
    const c = client();
    const { engine } = rig(c);
    assert.deepEqual(small.pocketSizeDrink(engine, 0), { ok: true, msg: SMALL_TEXT.done, tag: 'small' });
    assert.equal(c.sent.some((m) => m.t === 'small_drink'), false);
    assert.equal(small.playerLooksScale(engine), SMALL_SCALE);
  });

  it('grown back while the line was down: the server hears it on the next connect', () => {
    const c = client();
    const { engine } = rig(c);
    c.emit('msg:small_me', { ms: 60000, pass: 'p.q' });
    c.state = 'offline';
    small.growBack(engine);
    c.state = 'online';
    c.emit('state', { state: 'online' });
    assert.deepEqual(c.sent.slice(-2).map((m) => m.t), ['small_show', 'small_stop']);
  });

  it('game.js draws you small and leaves baseScale alone; the pack offers Quaff and Grow back', () => {
    const src = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.ok(src.includes("features.query('playerLooksScale', engine)"));
    const engine = { inv: { [POCKET_SIZE]: 1 }, pc: {}, hasBuff: () => false, query: (n) => (n === 'isPocketSize' ? true : undefined) };
    const verbs = potionsFeature.packVerbs(POCKET_SIZE, engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.enabled]), [['quaff', false], ['grow_back', true]]);
    assert.equal(POCKET_SIZE_ITEM.stackMax, 1);
  });
});

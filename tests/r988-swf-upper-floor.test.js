/**
 * #988: on an upper house floor or a Tower floor (homes-feature dropTsid: RH_HOME_FLOOR_n / a Tower
 * floor's key, street RH_HOME_INT) the three SWFs go down under the floor's own key (game.js
 * dropWorldStack, droppedStacksTsid), but createGlitchGame's finish looked for them under the
 * street's: they stayed on the floor, and picking them up again made another Game each time.
 * Siblings: a reload's settleCutGame (same drop records; an old save's records still name the street,
 * so the finish finds the SWF by its id anywhere in the save) and a Piggy's food search and eating
 * (animal-mood-feature streetStacks/consumeStack read the street's key, not the floor's).
 * Glitch: createGlitchGame drops with apiPutItemIntoPosition and onFinishCreateGame apiDeletes the
 * same itemstacks wherever they are (GSJS players/inc_items.js 737-798), so nothing is left behind.
 * Sibling (the report's "no game is produced", a 16/16 pack): createItemFromGround puts what the pack
 * cannot take at your feet (players/inc_items.js 292-317); the remake gave the Game to the magic rock.
 * Run: node --test tests/r988-swf-upper-floor.test.js
 */
import { afterEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { swfFeature } from '../public/js/features/swf-feature.js?v=cfaa9271';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function fakeEngine({ dropTsid = 'RH_HOME_FLOOR_1' } = {}) {
  const dropped = { streets: {} };
  let nextId = 1;
  const engine = {
    started: true, inv: {}, pc: { mood: 100, moodMax: 100, imagination: 0, xp: 0 },
    player: { x: 500, y: 600 }, streetTsid: 'RH_HOME_INT', dropTsid, worldW: 3000,
    setData() {}, pushActivity() {}, toast() {}, refreshPack() {}, save() {}, updateHud() {},
    floatText() {}, playSound() {}, param: () => null,
    get droppedItems() { return dropped; }, droppedItemsChanged() {},
    // game.js dropWorldStack: the save's own rows under droppedStacksTsid() (the floor's key).
    dropWorldStack(classTsid, count, x, y) {
      const rows = (dropped.streets[engine.dropTsid] ||= []);
      const stack = { id: `world-item-${nextId++}`, classTsid, count, x, y };
      rows.push(stack);
      return { ok: true, stack: { ...stack } };
    },
  };
  return engine;
}
const run = (e, from, until) => { for (let t = from; t <= until; t += 100) swfFeature.onTick(100, t, e); };
const left = (e, key) => (e.droppedItems.streets[key] || []).filter((r) => r.count > 0).map((r) => r.classTsid);
afterEach(() => swfFeature._reset());

for (const key of ['RH_HOME_FLOOR_1', 'RH_HOME_TOWER_2']) {
  it(`#988: a Game made on ${key} takes its three SWFs away`, () => {
    const e = fakeEngine({ dropTsid: key });
    swfFeature.restore({});
    run(e, 0, 0);
    e.inv.swf_1 = 1; e.inv.swf_2 = 1; e.inv.swf_3 = 1;
    run(e, 100, 3000);
    assert.equal(e.inv.game_box, 1, 'one Game');
    assert.deepEqual(left(e, key), [], 'the SWFs are gone from the floor');
    assert.deepEqual(Object.keys(e.droppedItems.streets), [], 'and the floor key with them');
    const saved = swfFeature.save();
    assert.equal(saved.game, null);
  });
}

it('#988: the drop records name the floor the SWFs lie on', () => {
  const e = fakeEngine();
  swfFeature.restore({});
  run(e, 0, 0);
  e.inv.swf_1 = 1; e.inv.swf_2 = 1; e.inv.swf_3 = 1;
  run(e, 100, 700);
  const cut = swfFeature.save().game;
  assert.ok(cut && cut.drops.length >= 1, 'a game under way with an SWF down');
  for (const d of cut.drops) assert.equal(d.tsid, 'RH_HOME_FLOOR_1');
});

it('#988: a reload mid-game upstairs settles it with the SWFs gone, even from an old save that named the street', () => {
  const e = fakeEngine();
  // An SWF on the floor recorded under the street's key (what v0.93.0 and earlier saved).
  e.droppedItems.streets.RH_HOME_FLOOR_1 = [{ id: 'world-item-7', classTsid: 'swf_1', count: 1, x: 400, y: 600 }];
  e.inv.swf_2 = 1; e.inv.swf_3 = 1;
  swfFeature.restore({ game: { stage: 'drop2', created: false, drops: [{ id: 'world-item-7', tsid: 'RH_HOME_INT', classTsid: 'swf_1' }] } });
  swfFeature.onStreetEnter({ tsid: 'RH_HOME_INT' }, e);
  assert.equal(e.inv.game_box, 1, 'the Game');
  assert.ok(!(e.inv.swf_1 > 0) && !(e.inv.swf_2 > 0) && !(e.inv.swf_3 > 0), 'no SWF in the pack');
  assert.deepEqual(left(e, 'RH_HOME_FLOOR_1'), [], 'and none on the floor');
});

it('#988 sibling: a Piggy looks for and eats food on the floor it stands on (the save key, not the street)', () => {
  const src = readFileSync(join(ROOT, 'public/js/features/animal-mood-feature.js'), 'utf8');
  assert.ok(!/ownGroundRows\(engine, engine\.streetTsid\)/.test(src), 'food search reads the street key');
  assert.ok(!/pruneOwnGround\(engine, engine\.streetTsid\)/.test(src), 'eating prunes the street key');
  const swf = readFileSync(join(ROOT, 'public/js/features/swf-feature.js'), 'utf8');
  assert.ok(!/tsid: engine\.streetTsid/.test(swf), 'SWF drops recorded under the street key');
});

it('#988: with a full pack the Game lands at your feet (createItemFromGround), not out of sight with the magic rock', () => {
  const e = fakeEngine();
  e.query = (name) => (name === 'packRoom' ? 0 : null);
  swfFeature.restore({});
  run(e, 0, 0);
  e.inv.swf_1 = 1; e.inv.swf_2 = 1; e.inv.swf_3 = 1;
  run(e, 100, 3000);
  assert.ok(!(e.inv.game_box > 0), 'not in the pack');
  const rows = e.droppedItems.streets.RH_HOME_FLOOR_1 || [];
  assert.deepEqual(rows.map((r) => r.classTsid), ['game_box'], 'the Game alone on the floor, the SWFs gone');
  assert.equal(rows[0].x, 500);
  assert.equal(rows[0].y, 600 - 29, 'put in at y - 29 (players/inc_items.js 316-317)');
  assert.equal(swfFeature._state().state.games, 1);
});

it('#988: with room in the pack the Game goes into it as before', () => {
  const e = fakeEngine();
  e.query = (name) => (name === 'packRoom' ? 1 : null);
  swfFeature.restore({});
  run(e, 0, 0);
  e.inv.swf_1 = 1; e.inv.swf_2 = 1; e.inv.swf_3 = 1;
  run(e, 100, 3000);
  assert.equal(e.inv.game_box, 1);
  assert.deepEqual(Object.keys(e.droppedItems.streets), []);
});

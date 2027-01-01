/**
 * Settings that follow the character (Austin 2026-12-19, js/synced-prefs.js): Settings' switches, the
 * interface, Decorate's grid, list sorts and Make filters ride in the save slice 'synced-prefs', and the
 * online boot writes them back to the device before game.js loads.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  SYNCED_PREFS_CHECK_MS,
  SYNCED_PREFS_FEATURE_ID,
  SYNCED_PREF_KEYS,
  SYNCED_PREF_MAX_LEN,
  applyBootPrefs,
  applySyncedPrefs,
  readSyncedPrefs,
  syncedPrefsFeature,
} from '../public/js/synced-prefs.js?v=6c3ac79c';
import { createFeatureHost, normalizeFeatureSlices } from '../public/js/feature-host.js?v=658580e9';

const PUB = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(PUB, rel), 'utf8');

function memoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

let prev;
let storage;
beforeEach(() => {
  prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  storage = memoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  syncedPrefsFeature._reset();
});
afterEach(() => {
  if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
  else delete globalThis.localStorage;
});

describe('synced prefs', () => {
  it('names the settings that follow the character and leaves device settings alone', () => {
    for (const k of ['groddle.ui', 'groddle.nightTint', 'groddle.skyOrb', 'groddle.needBubbles', 'groddle.streetMap',
      'groddle.zoomKeys', 'groddle.focusFollowsMouse', 'groddle.arrange', 'groddle.questSort', 'groddle.buddySort',
      'groddle.projects.filter', 'groddle.projects.sort', 'groddle.makeCanMakeNow', 'groddle.makeShowUnknown']) {
      assert.ok(SYNCED_PREF_KEYS.includes(k), k);
    }
    for (const k of ['groddle.ui.size', 'groddle.zoom', 'groddle.zoom.phone', 'groddle.audio.muted', 'groddle.liteGraphics',
      'groddle.safeGraphics', 'groddle.simpleGraphics', 'groddle.floatStick', 'groddle-social-drawer', 'groddle.climblab.records.v1']) {
      assert.equal(SYNCED_PREF_KEYS.includes(k), false, `${k} stays on the device`);
    }
  });

  it('every synced key is still the key its owner module uses', () => {
    const src = readdirSync(join(PUB, 'js'), { recursive: true })
      .filter((f) => f.endsWith('.js') && f !== 'synced-prefs.js')
      .map((f) => read(join('js', f)))
      .join('\n');
    for (const k of SYNCED_PREF_KEYS) assert.ok(src.includes(`'${k}'`), `no module uses ${k} any more`);
  });

  it('save() reads every key, unset ones as null, and restore() writes them back', () => {
    storage.setItem('groddle.ui', 'classic');
    storage.setItem('groddle.nightTint', 'off');
    storage.setItem('groddle.arrange', '{"grid":16,"guides":true}');
    storage.setItem('groddle.zoom', '0.4');
    const slice = JSON.parse(JSON.stringify(syncedPrefsFeature.save()));
    assert.equal(slice.keys['groddle.ui'], 'classic');
    assert.equal(slice.keys['groddle.nightTint'], 'off');
    assert.equal(slice.keys['groddle.questSort'], null);
    assert.equal('groddle.zoom' in slice.keys, false);
    assert.deepEqual(Object.keys(slice.keys).sort(), [...SYNCED_PREF_KEYS].sort());

    // Another device: its own choices give way to the character's, and a key the character never set goes back to the default.
    storage = memoryStorage({ 'groddle.ui': 'modern', 'groddle.questSort': 'name', 'groddle.zoom': '1' });
    globalThis.localStorage = storage;
    syncedPrefsFeature.restore(slice);
    assert.equal(storage.getItem('groddle.ui'), 'classic');
    assert.equal(storage.getItem('groddle.nightTint'), 'off');
    assert.equal(storage.getItem('groddle.arrange'), '{"grid":16,"guides":true}');
    assert.equal(storage.getItem('groddle.questSort'), null);
    assert.equal(storage.getItem('groddle.zoom'), '1', 'the zoom level stays on the device');
  });

  it('a save from before has no slice: nothing changes, and the first save takes this device', () => {
    storage.setItem('groddle.ui', 'classic');
    syncedPrefsFeature.restore(undefined);
    assert.equal(storage.getItem('groddle.ui'), 'classic');
    assert.equal(syncedPrefsFeature.save().keys['groddle.ui'], 'classic');
  });

  it('only known keys and short strings are written', () => {
    const n = applySyncedPrefs({ keys: {
      'groddle.ui': 'classic',
      'groddle_player_state_v1': 'X',
      'groddle.zoom': '0',
      'groddle.nightTint': 42,
      'groddle.arrange': 'x'.repeat(SYNCED_PREF_MAX_LEN + 1),
    } }, storage);
    assert.equal(n, 1);
    assert.deepEqual([...storage.map.keys()], ['groddle.ui']);
    assert.equal(applySyncedPrefs(null, storage), 0);
    assert.equal(applySyncedPrefs({ keys: ['groddle.ui'] }, storage), 0);
  });

  it('the online boot writes the character choices from the loaded save, and never throws', () => {
    const playerState = JSON.stringify({ systems: { features: { [SYNCED_PREFS_FEATURE_ID]: { keys: { 'groddle.ui': 'classic', 'groddle.skyOrb': 'off' } } } } });
    assert.equal(applyBootPrefs({ entries: { playerState } }, storage), 2);
    assert.equal(storage.getItem('groddle.ui'), 'classic');
    assert.equal(storage.getItem('groddle.skyOrb'), 'off');
    assert.equal(applyBootPrefs({ entries: { playerState: '{"systems":{}}' } }, storage), 0);
    assert.equal(applyBootPrefs({ entries: { playerState: `{"${SYNCED_PREFS_FEATURE_ID}": broken` } }, storage), 0);
    assert.equal(applyBootPrefs({ entries: {} }, storage), 0);
    assert.equal(applyBootPrefs(null, storage), 0);
  });

  it('online-boot applies them after the save loads and before game.js is added; the module stays light', () => {
    const boot = read('js/online-boot.js');
    const at = boot.indexOf('applyBootPrefs(window.GRODDLE_MP_BOOT)');
    assert.ok(at > boot.indexOf('window.GRODDLE_MP_BOOT = bootDataFrom('), 'after the boot data');
    assert.ok(at < boot.indexOf("game.src = script.dataset.game"), 'before game.js');
    assert.doesNotMatch(read('js/synced-prefs.js'), /^import /m);
    assert.match(read('js/features/index.js'), /FEATURES\.push\(syncedPrefsFeature\)/);
  });

  it('a changed setting asks for a save at the next check; no change, no save', () => {
    let saves = 0;
    const engine = { save: () => { saves += 1; } };
    syncedPrefsFeature.restore({ keys: { 'groddle.nightTint': 'on' } });
    let now = 1_000_000;
    syncedPrefsFeature.onTick(16, now, engine);
    assert.equal(saves, 0);
    storage.setItem('groddle.nightTint', 'off');
    syncedPrefsFeature.onTick(16, now + 100, engine);
    assert.equal(saves, 0, 'waits for the check interval');
    now += SYNCED_PREFS_CHECK_MS;
    syncedPrefsFeature.onTick(16, now, engine);
    assert.equal(saves, 1);
    now += SYNCED_PREFS_CHECK_MS;
    syncedPrefsFeature.onTick(16, now, engine);
    assert.equal(saves, 1);
  });

  it('rides in the feature host save under its id, nulls kept', () => {
    storage.setItem('groddle.buddySort', 'online');
    const host = createFeatureHost([syncedPrefsFeature]);
    const slices = normalizeFeatureSlices(JSON.parse(JSON.stringify(host.save())));
    assert.equal(slices[SYNCED_PREFS_FEATURE_ID].keys['groddle.buddySort'], 'online');
    assert.equal(slices[SYNCED_PREFS_FEATURE_ID].keys['groddle.ui'], null);
    storage = memoryStorage();
    globalThis.localStorage = storage;
    host.restore(slices, {});
    assert.equal(storage.getItem('groddle.buddySort'), 'online');
  });
});

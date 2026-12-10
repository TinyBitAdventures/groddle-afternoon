/**
 * #1121: C (Camera Mode, and so Enter's Snap) did nothing in street quest rooms (Le Misérable, Gwendolyn,
 * EZ Cookin', Soil Appreciation). quest-instances-feature buildStage sets engine.instanceHold for the whole
 * run; instance-holds holdKeepsBusy counts that hold as busy (it is not a place hold), game.js busy() kept
 * it even with ignoreInstance, and camera-mode-feature blocked() refused any hold, without a word.
 * Glitch refused Camera Mode only on no_camera_mode streets (TSFrontController.as 2065-2078), so snaps
 * worked in instances. Now the quest room answers cameraHoldAllowed during its run (not while arriving or
 * leaving, not in Vision Quest, which runs its own camera), that answer lifts the hold from busy() too
 * (ignoreHold), and a refused C says so in a toast. The Camera's "Go there!" still refuses in a quest room.
 * Run: node --test tests/camera-quest-room-1121.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const pub = join(import.meta.dirname, '../public');
const read = (f) => readFileSync(join(pub, f), 'utf8');

const listeners = {};
globalThis.window ||= { addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); }, removeEventListener() {} };
const { cameraModeFeature: F } = await import('../public/js/features/camera-mode-feature.js?fresh=1121');
const { holdKeepsBusy } = await import('../public/js/instance-holds.js?v=1046ccff');
const { snapStreet } = await import('../public/js/snaps.js?v=1b4695d7');

const data = {};
const toasts = [];
const sounds = [];
const engine = {
  instanceHold: null,
  holdAllowed: false,
  // game.js busy(): with ignoreInstance the room itself is not busy; the hold is, unless ignoreHold.
  busy: ({ leaving = false, ignoreHold = false } = {}) => !ignoreHold && holdKeepsBusy(engine.instanceHold, { leaving }),
  acting: () => false,
  street: {},
  query: (q) => (q === 'cameraHoldAllowed' ? (engine.holdAllowed || null) : null),
  setData: (k, v) => { data[k] = v; },
  setCameraLook() {},
  playSound: (k) => sounds.push(k),
  toast: (m) => toasts.push(m),
  param: () => null,
  learnedSkills: [],
  mode: 'solo',
};
F.init(engine);
const press = (key) => {
  const e = { key, target: null, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, repeat: false, preventDefault() {}, stopImmediatePropagation() {} };
  for (const fn of listeners.keydown || []) fn(e);
};
const tryC = (hold, allowed = false, street = {}) => {
  if (data.cameraMode === '1') press('c');
  engine.instanceHold = hold;
  engine.holdAllowed = allowed;
  engine.street = street;
  toasts.length = 0;
  sounds.length = 0;
  press('c');
  return data.cameraMode;
};

describe('#1121 Camera Mode in a quest room', () => {
  it('Mental Block (a scene room, no hold) and the birthday room (a place hold it allows) open it, as before', () => {
    assert.equal(tryC(null), '1');
    assert.equal(tryC('birthday', true), '1');
  });

  it('a street quest room during its run (the room allows its hold) opens it, though its hold is busy', () => {
    assert.equal(holdKeepsBusy('quest-instances'), true, 'not a place hold');
    assert.equal(tryC('quest-instances', true), '1');
    assert.deepEqual(toasts, []);
    // The next frame does not take it away again (onTick ends Camera Mode when busy).
    try { F.onTick(16, 1000, engine); } catch { /* the frame fit needs a renderer; the busy check runs first */ }
    assert.equal(data.cameraMode, '1', 'still on after a frame');
    engine.holdAllowed = false;
    try { F.onTick(16, 1016, engine); } catch { /* as above */ }
    assert.equal(data.cameraMode, '0', 'arriving or leaving (no allowance) ends it');
  });

  it('a refused C says so: a toast and the client\'s failure click', () => {
    assert.equal(tryC('quest-instances', false), '0');
    assert.equal(toasts.length, 1, 'one toast');
    assert.match(toasts[0], /Camera Mode/);
    assert.deepEqual(sounds, ['CLICK_FAILURE']);
    assert.equal(tryC(null, false, { noCameraMode: true }), '0');
    assert.match(toasts[0], /Camera Mode does not work here/);
    if (data.cameraMode === '1') press('c');
  });

  it('game.js busy() lifts the hold only when asked (ignoreHold)', () => {
    const game = read('game.js');
    assert.match(game, /busy\(\{ ignoreHome = false, ignoreInstance = false, ignoreHold = false, leaving = false \} = \{\}\)/);
    assert.match(game, /\(!ignoreHold && holdKeepsBusy\(engine\.instanceHold, \{ leaving \}\)\)/);
  });

  it('the quest room allows it during the run only: not arriving, leaving, held, or in Vision Quest', () => {
    const src = read('js/features/quest-instances-feature.js');
    const hook = src.match(/\n  cameraHoldAllowed\(engine\) \{([\s\S]*?)\n  \},/)?.[1];
    assert.ok(hook, 'quest-instances-feature answers cameraHoldAllowed');
    for (const need of ['entering', 'heldNow()', "room.id === 'vision_quest'", '_awaitStreet', '_leaving', 'QUEST_INSTANCES_FEATURE_ID']) {
      assert.ok(hook.includes(need), `the hook checks ${need}`);
    }
    assert.match(hook, /return true;/);
  });

  it('the Camera\'s "Go there!" still refuses in a quest room, and a snap there is never a travel target', () => {
    const snaps = read('js/features/snaps-feature.js');
    assert.match(snaps, /function snapTravelGateOk\(engine, target\) \{\s*const gate = engine\.transientInstance\?\.\(\) \? \{ ok: false/);
    assert.equal(snapStreet({ realtime: 'GIFM4BD43383DKV', street: 'GIFM4BD43383DKV', transient: true }), '');
  });
});

describe('#1121 review: Vision Quest keeps its own C', () => {
  it('a refused C stays quiet where the room answers C itself (its viewfinder)', async () => {
    const { readFileSync } = await import('node:fs');
    const read = (p) => readFileSync(new URL(`../public/js/${p}`, import.meta.url), 'utf8');
    const cam = read('features/camera-mode-feature.js');
    assert.match(cam, /if \(engine\.query\?\.\('roomOwnsCameraKey', engine\) !== true\) refuse\(engine\);/);
    const qi = read('features/quest-instances-feature.js');
    assert.match(qi, /roomOwnsCameraKey\(\) \{\s*return run && room\?\.id === 'vision_quest' \? true : null;/);
    assert.match(read('quest-rooms/vision-quest.js'), /k === 'c' \|\| k === 'C'/);
  });
});

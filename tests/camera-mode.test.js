/**
 * Camera Mode (features/camera-mode-feature.js): players/player.js getCameraAbilities.
 * Run: node --test tests/camera-mode.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAMERA_MENU_ID, CAMERA_PHONE_COPY, CAMERA_RANGE, EYEBALLERY_SKILL, cameraRange, dragLook, stepLook } from '../public/js/features/camera-mode-feature.js?v=127b02d4';

const here = dirname(fileURLToPath(import.meta.url));

describe('camera mode', () => {
  it('looks 400 px from the avatar, or the whole street with Eyeballery', () => {
    assert.equal(CAMERA_RANGE, 400);
    assert.equal(cameraRange([]), 400);
    assert.equal(cameraRange([EYEBALLERY_SKILL]), Infinity);
  });

  it('pans with held directions and stops at the range', () => {
    let look = { x: 0, y: 0 };
    look = stepLook(look, { x: 1, y: 0 }, 100, 400);
    assert.ok(look.x > 0 && look.y === 0);
    for (let i = 0; i < 50; i++) look = stepLook(look, { x: 1, y: -1 }, 100, 400);
    assert.deepEqual(look, { x: 400, y: -400 });
    for (let i = 0; i < 50; i++) look = stepLook(look, { x: 1, y: 0 }, 100, Infinity);
    assert.ok(look.x > 400);
  });

  it('is registered and the engine offsets the camera target', () => {
    const index = readFileSync(join(here, '../public/js/features/index.js'), 'utf8');
    assert.match(index, /cameraModeFeature/);
    const game = readFileSync(join(here, '../public/game.js'), 'utf8');
    assert.match(game, /cameraTargetForPlayer\(player\.x \+ cameraLook\.x/);
    assert.match(game, /setCameraLook\(/);
  });

  it('the Eyeballery note no longer says the camera is missing', async () => {
    const { SKILL_REMAKE_NOTES } = await import('../public/js/skill-tree.js?v=e6f2fbfc');
    assert.equal(SKILL_REMAKE_NOTES.Eyeballery.status, 'live');
  });
});

describe('camera mode in quest instances', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../public/js/features/camera-mode-feature.js'), 'utf8');
  const body = src.slice(src.indexOf('function blocked('), src.indexOf('\n}', src.indexOf('function blocked(')) + 2);
  it('starts in an instance, as the client allowed (only no_camera_mode refused it)', () => {
    assert.doesNotMatch(body, /transientInstance/);
    assert.match(body, /busyHere\(engine, allowed\)/);
    // busy() counts an instance as busy unless asked not to; a hold its feature allows too (#1121).
    assert.match(src, /engine\.busy\(\{ ignoreHome: true, ignoreInstance: true, ignoreHold: allowed \}\)/);
    assert.match(body, /engine\.street\?\.noCameraMode/);
  });
  it('starts in a rebuilt room too, and still waits out an instance arrival or exit', () => {
    assert.doesNotMatch(body, /inScene/);
    assert.match(body, /engine\.instanceHold/);
  });
  it('does not end itself every tick inside an instance', () => {
    const tick = src.slice(src.indexOf('onTick('), src.indexOf('onTick(') + 400);
    assert.match(tick, /busyHere\(engine\)/);
  });
});

describe('#271: Camera Mode on a phone, without a keyboard', () => {
  const src = readFileSync(join(here, '../public/js/features/camera-mode-feature.js'), 'utf8');
  it('a drag moves the look the other way, scaled to the world and held to the range', () => {
    assert.deepEqual(dragLook({ x: 0, y: 0 }, 10, -5, 2, 400), { x: -20, y: 10 });
    assert.deepEqual(dragLook({ x: 390, y: 0 }, -50, 0, 1, 400), { x: 400, y: 0 });
    assert.deepEqual(dragLook({ x: 0, y: 0 }, -5000, 0, 1, Infinity), { x: 5000, y: 0 });
    assert.deepEqual(dragLook({ x: 1, y: 2 }, 0, 0, 0, 400), { x: 1, y: 2 });
  });
  it('the phone Menu has a Camera Mode row in World, before Snaps', async () => {
    const { MENU_ROWS, menuRowFor } = await import('../public/js/ui/topbar.js?v=8962756e');
    assert.equal(CAMERA_MENU_ID, 'menu-camera-btn');
    assert.deepEqual(menuRowFor(CAMERA_MENU_ID, { phone: true }), { group: 'world', rank: 2.5 });
    assert.ok(MENU_ROWS[CAMERA_MENU_ID].rank < MENU_ROWS['snaps-btn'].rank);
    // Touch devices (phone, tablet, coarse pointer) make the row; a computer keeps C.
    assert.match(src, /if \(isTouchCameraDevice\(\)\) attachTouch\(engine\);/);
  });
  it('one finger looks, two pinch; Done ends it; taps do nothing while it is on', () => {
    assert.match(src, /fingers\.size !== 1/);
    assert.match(src, /onDone = \(\) => setActive\(engine, false\)/);
    assert.equal(CAMERA_PHONE_COPY.done, 'Done');
    for (const v of Object.values(CAMERA_PHONE_COPY)) assert.doesNotMatch(v, /\u2014|Arrows|\bC to\b/);
    const game = readFileSync(join(here, '../public/game.js'), 'utf8');
    // #500: no press on the street acts in Camera Mode, a finger's or a mouse's.
    assert.match(game, /\n    if \(features\.query\('cameraModeActive', engine\) === true\) return;/);
    const css = readFileSync(join(here, '../public/style.css'), 'utf8');
    assert.match(css, /:root:is\(\.touch-phone, \.touch-tablet\)\.camera-mode-on \.touch-controls \{ display: none; \}/);
  });
});

// #2339 (Austin 2027-01-01): a new character sees how Snaps and Quoin Focus are unlocked; their cards' own levels.
describe('#2339: unlock hints', () => {
  it('name the levels the cards really have', async () => {
    const { SNAPS_TEXT } = await import('../public/js/snaps.js?v=5b533962').then((m) => ({ SNAPS_TEXT: Object.values(m).find((v) => v?.hintUnlock) }));
    const { QUOIN_PANEL_TEXT } = await import('../public/js/ui/quoin-panel.js?v=0726c63d');
    const { REMAKE_CARDS } = await import('../public/js/imagination-remake-cards.js?v=8c645e6a').then((m) => ({ REMAKE_CARDS: Object.values(m).find((v) => v?.quoin_focus) }));
    const data = await import('../public/js/imagination-data.js?v=97e742bd').then((m) => Object.values(m).find((v) => v?.snapshotting));
    const level = (card) => card.conditions.find((c) => c.type === 2).level;
    assert.match(SNAPS_TEXT.hintUnlock, new RegExp(`level ${level(data.snapshotting)} `));
    assert.match(QUOIN_PANEL_TEXT.focusLocked, new RegExp(`level ${level(REMAKE_CARDS.quoin_focus)} `));
  });
});

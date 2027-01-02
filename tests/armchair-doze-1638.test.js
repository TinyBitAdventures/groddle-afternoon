/**
 * #1638 (flask) & #1649 (Osprey) — Root R17: Sitting in an armchair (house or Library Reading
 * Armchair) nodded off after 12.4 s even while active/chatting because `sit_armchair` baked a
 * 900-frame DOZE (9010) directly into its animation loop.
 *
 * Fix: `sit_armchair` is now an awake blink loop (9007/9008/9009 only), and `doze_armchair`
 * (9010) is a separate pose selected only while `afkState.afk` is true (120 s idle or /afk),
 * waking immediately on chat/key/click input and notifying remote players via `seatChanged`.
 *
 * Run: node --test tests/armchair-doze-1638.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AFK_TIMEOUT_MS,
  ANIMS,
  POSE_STATES,
  SHEET_FRAMES,
  animForState,
  idleSheetFor,
  poseSheetFor,
  seatedPoseFor,
} from '../public/js/avatar-anims.js?v=67a1e88f';
import { decodeAnim, encodeAnim } from '../public/js/realtime-client.js?v=896ae350';
import { SEAT_CLASSES, seatFor, seatedAvatarZ } from '../public/js/sit-lie.js?v=9725f46c';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');

describe('#1638 / #1649 armchair sit stays awake while active and dozes only when AFK', () => {
  it('sit_armchair has no DOZE (9010) frame; doze_armchair holds frame 9010 on the sit sheet', () => {
    assert.ok(ANIMS.sit_armchair.length > 0);
    assert.ok(!ANIMS.sit_armchair.includes(9010), 'sit_armchair must never nod off while awake');
    assert.ok(ANIMS.sit_armchair.includes(9007), 'awake eyes open frame');
    assert.ok(ANIMS.sit_armchair.includes(9008) && ANIMS.sit_armchair.includes(9009), 'awake blink frames');

    assert.ok(POSE_STATES.includes('doze_armchair'), 'doze_armchair is a valid POSE_STATE');
    assert.deepEqual([...ANIMS.doze_armchair], [9010]);
    assert.equal(poseSheetFor('doze_armchair'), 'sit');
    assert.equal(idleSheetFor('doze_armchair'), 'sit');
    assert.ok(SHEET_FRAMES.sit.includes(9010));
    assert.equal(animForState('doze_armchair').anim, 'doze_armchair');
    assert.equal(animForState('doze_armchair').loop, true);
  });

  it('doze_armchair round-trips over realtime anim encoding and keeps seated z-order', () => {
    assert.equal(decodeAnim(encodeAnim('sit_armchair')), 'sit_armchair');
    assert.equal(decodeAnim(encodeAnim('doze_armchair')), 'doze_armchair');
    assert.equal(
      seatedAvatarZ({ base: 50, mine: true, pose: 'doze_armchair' }),
      seatedAvatarZ({ base: 50, mine: true, pose: 'sit_armchair' })
    );
  });

  it('seatedPoseFor closes the eyes of whoever sits or lies while AFK, in every seat (#2390)', () => {
    assert.equal(seatedPoseFor('sit_armchair', { afk: false }), 'sit_armchair');
    assert.equal(seatedPoseFor('sit_armchair', { afk: true }), 'doze_armchair');
    // #1942: lying poses close their eyes (doze_lie_*) when AFK.
    assert.equal(seatedPoseFor('lie_bed', { afk: true }), 'doze_lie_bed');
    assert.equal(seatedPoseFor('lie_sofa', { afk: true }), 'doze_lie_sofa');
    for (const seat of ['chair', 'sofa', 'ground']) {
      assert.equal(seatedPoseFor(`sit_${seat}`, { afk: false }), `sit_${seat}`);
      assert.equal(seatedPoseFor(`sit_${seat}`, { afk: true }), `doze_${seat}`);
    }
    for (const afk of [false, true]) assert.equal(seatedPoseFor('nap_bed', { afk }), 'nap_bed');
    assert.equal(AFK_TIMEOUT_MS, 120000);
  });

  it('both furniture_armchair and library_furniture_armchair sit in sit_armchair', () => {
    assert.equal(SEAT_CLASSES.furniture_armchair.verbs.sit, 'sit_armchair');
    assert.equal(SEAT_CLASSES.library_furniture_armchair.verbs.sit, 'sit_armchair');
    const libSeat = seatFor({ id: 9, classTsid: 'library_furniture_armchair', x: 925, y: 640 }, 'seat_sit', { fromX: 900, fromY: 620, facing: 1 });
    assert.equal(libSeat?.pose, 'sit_armchair');
  });

  it('game.js wires currentSeatPose through glitchAnimState, playerSeat, holdSeated, goAfk, and wakeFromAfk', () => {
    assert.match(game, /function currentSeatPose\(\) \{\n\s*return seat\.active \? seatedPoseFor\(seat\.pose, \{ afk: afkState\.afk \}\) : '';\n\}/);
    const hold = game.slice(game.indexOf('function holdSeated('), game.indexOf('function glitchAnimState('));
    assert.match(hold, /const asleep = \/\^\(\?:nap\|doze\)_\/\.test\(currentSeatPose\(\)\);/);
    const glitch = game.slice(game.indexOf('function glitchAnimState('), game.indexOf('function applyGlitchState('));
    assert.match(glitch, /const pose = currentSeatPose\(\);\n\s*if \(player\.pack\) ensureIdleSheet\(player\.pack, poseSheetFor\(pose\)\);\n\s*return pose;/);
    assert.match(game, /playerSeat: \(\) => \(seat\.active \? \{ \.\.\.seat, pose: currentSeatPose\(\) \} : null\),/);

    const wake = game.slice(game.indexOf('function wakeFromAfk('), game.indexOf('function goAfk('));
    assert.match(wake, /const asleep = !seat\.active &&/);
    assert.match(wake, /if \(seat\.active\) \{\n\s*const pose = currentSeatPose\(\);\n\s*setCanvasData\('playerSeat', `\$\{pose\}:\$\{seat\.id\}`\);\n\s*setPlayerAnim\('idle'\);\n\s*features\.collect\('seatChanged', \{ \.\.\.seat, pose \}, engine\);\n\s*\}/);

    const go = game.slice(game.indexOf('function goAfk('), game.indexOf('function playEmoteKey('));
    assert.match(go, /if \(seat\.active\) \{\n\s*const pose = currentSeatPose\(\);\n\s*setCanvasData\('playerSeat', `\$\{pose\}:\$\{seat\.id\}`\);\n\s*setPlayerAnim\('idle'\);\n\s*features\.collect\('seatChanged', \{ \.\.\.seat, pose \}, engine\);\n\s*\}/);
  });
});

/**
 * /dance (I1332): js/dance.js, held as a sit is (features/seats-feature.js), seen by the street through
 * the `seat` message and the moves' anim word.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DANCE_POSE, DANCE_TEXT, danceSeat, danceStep, danceStill } from '../public/js/dance.js?v=3984a4c4';
import { POSE_STATES, animForState, idleSheetFor, seatedPoseFor } from '../public/js/avatar-anims.js?v=67a1e88f';
import { decodeAnim, encodeAnim } from '../public/js/realtime-client.js?v=896ae350';
import { groundSeat } from '../public/js/sit-lie.js?v=9725f46c';
import { slashPlan } from '../public/js/slash-commands.js?v=7aa8f0ad';
import { seatsFeature } from '../public/js/features/seats-feature.js?v=7e893197';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('the dance itself', () => {
  it('hops a little, a bigger one now and then, never under the ground, and turns about', () => {
    const steps = Array.from({ length: 800 }, (_, i) => danceStep(i / 100));
    const top = (from, to) => Math.max(...steps.slice(from * 100, to * 100).map((s) => s.hop));
    assert.ok(steps.every((s) => s.hop >= 0 && s.hop <= 12));
    assert.ok(top(0, 2.4) > 11.9, 'the first hops are the big ones');
    assert.ok(top(2.4, 7.2) <= 4, 'then the small ones');
    assert.deepEqual([danceStep(0).flip, danceStep(1).flip, danceStep(2).flip], [1, -1, 1]);
  });

  it('is the quick step on the walk\'s own sheet; a screen with less motion shows a stand', () => {
    assert.ok(POSE_STATES.includes(DANCE_POSE));
    assert.deepEqual(animForState('dance'), { anim: 'walk2x', loop: true });
    assert.deepEqual(animForState('dance', { idles: true, still: true }), { anim: 'idle0', loop: false });
    assert.equal(idleSheetFor('dance'), null, 'nothing more to load');
    assert.equal(seatedPoseFor('dance', { afk: true }), 'dance');
    assert.equal(danceStill(), false, 'no preference here');
  });

  it('travels as its own word; a word no game knows is drawn standing, so an older game shows a stand', () => {
    assert.equal(encodeAnim('dance'), 'dance');
    assert.equal(decodeAnim('dance'), 'dance');
    assert.equal(decodeAnim('some_later_word'), 'stand');
    assert.match('dance', /^[a-z0-9_]{1,24}$/, 'hub.go wordRe');
  });

  it('both screens draw it by the same step, and the feet the street hears of stay put', () => {
    const game = read('public/game.js');
    const hold = game.slice(game.indexOf('function holdSeated('), game.indexOf('/** The Glitch sheet state for a requested walk'));
    assert.match(hold, /if \(danceStill\(\)\) return;/);
    assert.match(hold, /player\.pivot\.y = step\.hop/);
    assert.doesNotMatch(hold.slice(hold.indexOf('DANCE_POSE')), /player\.y =|player\.facing =/);
    assert.match(read('public/js/features/realtime-feature.js'), /!danceStill\(\) \? danceStep\(/);
  });
});

describe('/dance', () => {
  let seat;
  let body;
  let said;
  let engine;
  beforeEach(() => {
    seat = null;
    body = { onGround: true };
    said = [];
    engine = {
      started: true,
      player: { x: 100, y: 50, facing: 'left' },
      seatBody: () => body,
      playerSeat: () => seat,
      seatPlayer: (s) => { seat = { ...s }; return true; },
      standPlayer: () => { if (!seat) return false; seat = null; return true; },
      toast: (t) => said.push(t),
      setData: () => {},
      query: () => null,
      homeContext: () => ({ inHome: false }),
    };
  });
  const dance = () => seatsFeature.seatCommand('dance', engine);

  it('the chat hands it to the seats feature; dead or busy say so', () => {
    assert.deepEqual(slashPlan('/dance', {}), { command: '/dance', seat: 'dance' });
    assert.ok(slashPlan('/dance', { dead: true }).say);
    assert.ok(slashPlan('/dance', { busy: true }).say);
  });

  it('dances where you stand, says how to stop once, and /dance again stops', () => {
    assert.deepEqual(dance(), { ok: true, how: 'dance', line: '' });
    assert.deepEqual(seat, danceSeat(groundSeat({ x: 100, y: 50, facing: -1 })));
    assert.deepEqual([seat.pose, seat.id], ['dance', 'ground']);
    assert.deepEqual(said, [DANCE_TEXT.tip]);
    assert.equal(dance().how, 'stand');
    assert.equal(seat, null);
    dance();
    assert.equal(said.length, 1);
  });

  it('not on a ladder, in the air, in water or walking, each in its own words', () => {
    const lines = [{ climbing: true }, { onGround: false }, { onGround: true, water: true }, { onGround: true, moving: true }].map((b) => { body = b; return dance(); });
    assert.ok(lines.every((o) => !o.ok && o.line));
    assert.equal(lines[1].line, DANCE_TEXT.inAir);
    assert.equal(lines[2].line, DANCE_TEXT.water);
    assert.equal(new Set(lines.map((o) => o.line)).size, 4);
    assert.equal(seat, null);
  });

  it('sitting on a chair, you dance where you got on; and /sit takes a dancer down again', () => {
    seat = { id: 'h:1', pose: 'sit_chair', x: 300, y: 20, standX: 280, standY: 50 };
    assert.equal(dance().ok, true);
    assert.deepEqual([seat.pose, seat.x, seat.y], ['dance', 280, 50]);
    seatsFeature.seatCommand('sit', engine);
    assert.equal(seat.pose, 'sit_ground');
  });

  it('a menu or a verb ends it; a chat line does not', () => {
    dance();
    const tick = read('public/js/features/seats-feature.js');
    assert.match(tick, /if \(s\?\.pose === DANCE_POSE && engine\.seatBody\?\.\(\)\.acting\) engine\.standPlayer\?\.\('walk'\);/);
    assert.match(read('public/game.js'), /acting: Boolean\(currentAction \|\| menuTarget \|\| isPackPopoverOpen\(\)\)/);
  });

  it('the Rook\'s knock-down holds a dancer down as it holds a sitter', () => {
    engine.query = (q) => (q === 'avatarHeld' ? true : null);
    assert.equal(dance().ok, false);
  });
});

/**
 * Lane hints (live chat 2026-12-13, no ticket): a player asked how to sit where nothing is clickable.
 * /sit already sits you on the ground when no seat is in reach (ours, Austin 2026-12-10; js/sit-lie.js
 * seatCommand) and /help lists it, but nothing in play pointed at it. The first Sit on a seat you
 * clicked now says so ("Type /sit to sit anywhere."); a /sit, Lie down or Nap keeps the plain tip.
 * The Encyclopedia's chat commands guide answers "sit down" and "sit on the ground".
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SIT_LIE_TEXT, seatCommand } from '../public/js/sit-lie.js?v=b25f6e31';
import { commandHelp } from '../public/js/slash-commands.js?v=1c51f55a';
import { commandsGuide } from '../tools/encyclopedia/commands.mjs';

const STILL = Object.freeze({ onGround: true, climbing: false, water: false, moving: false, acting: false });

describe('/sit with nothing to sit on', () => {
  it('sits you on the ground (not silent, not refused), and /help lists it', () => {
    assert.deepEqual(seatCommand('sit', { body: STILL, seats: [] }), { ground: true });
    assert.ok(commandHelp().some(([cmd, line]) => cmd === '/sit' && /ground/.test(line)));
  });
});

describe('the first Sit you click names /sit (features/seats-feature.js)', async () => {
  const { seatsFeature } = await import('../public/js/features/seats-feature.js?v=bf6fa4bd');

  function fakeEngine() {
    class Node { constructor() { this.children = []; this.destroyed = false; } addChild(c) { this.children.push(c); return c; } destroy() { this.destroyed = true; } }
    class Graphics extends Node { rect() { return this; } fill() { return this; } }
    let held = null;
    const toasts = [];
    const engine = {
      mode: 'multiplayer',
      streetTsid: 'MPH_7_IN',
      PIXI: { Container: Node, Graphics },
      entityLayer: new Node(),
      player: { x: 380, y: 600, facing: 'left', onGround: true },
      registered: [],
      register(t) { this.registered.push(t); return t; },
      unregister() {},
      data: {},
      setData(k, v) { this.data[k] = v; },
      toast(text, ms) { toasts.push([text, ms]); },
      save() {},
      homeContext: () => ({ inHome: false }),
      query: () => null,
      seatBody: () => STILL,
      verbInReach: () => true,
      seatPlayer: (at) => { held = { ...at }; return true; },
      standPlayer: () => { if (!held) return false; held = null; return true; },
      playerSeat: () => held,
    };
    const chair = { id: 1, classTsid: 'furniture_chair', upgradeId: '', x: 300, y: 600, facingRight: true };
    const sofa = { id: 2, classTsid: 'furniture_sofa', upgradeId: '', x: 560, y: 600, facingRight: true };
    seatsFeature.restore(undefined);
    seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces: [{ item: chair }, { item: sofa }] } }, engine);
    seatsFeature.onTick(16, Date.now(), engine);
    const target = (id) => engine.registered.find((t) => t.classId === 'home_seat' && String(t.state?.key || '').endsWith(`:${id}`));
    return { engine, toasts, target };
  }

  it('says "Type /sit to sit anywhere." with the way up, long enough to read', () => {
    assert.equal(SIT_LIE_TEXT.sitAnywhereTip, 'Jump or walk off to get up. Type /sit to sit anywhere.');
    assert.doesNotMatch(SIT_LIE_TEXT.sitAnywhereTip, /[—–]/);
    const { engine, toasts, target } = fakeEngine();
    assert.ok(target(1), 'the chair is a seat target');
    seatsFeature.runVerb(target(1), 'seat_sit', engine);
    assert.equal(engine.playerSeat()?.pose, 'sit_chair');
    assert.deepEqual(toasts, [[SIT_LIE_TEXT.sitAnywhereTip, 4200]]);
    // Once a session: the next sit says nothing.
    seatsFeature.runVerb(target(2), 'seat_sit', engine);
    assert.equal(toasts.length, 1);
    seatsFeature.onStreetClear(engine);
  });

  it('a /sit, Lie down or Nap keeps the plain tip (you know /sit already, or you did not sit)', () => {
    {
      const { engine, toasts } = fakeEngine();
      assert.equal(seatsFeature.seatCommand('sit', engine).how, 'seat:v:7:1');
      assert.deepEqual(toasts, [[SIT_LIE_TEXT.standTip, 2600]]);
      seatsFeature.onStreetClear(engine);
    }
    {
      const { engine, toasts, target } = fakeEngine();
      seatsFeature.runVerb(target(2), 'seat_lie', engine);
      assert.equal(engine.playerSeat()?.pose, 'lie_sofa');
      // #1541: the first lie also says Lie down again turns you round.
      assert.deepEqual(toasts, [[SIT_LIE_TEXT.lieTip('lie'), 4200]]);
      seatsFeature.onStreetClear(engine);
    }
  });
});

describe('the Encyclopedia finds /sit for "sit down"', () => {
  it('the chat commands guide takes the words and the sample searches', () => {
    const g = commandsGuide();
    for (const w of ['sit', 'down', 'ground']) assert.ok(g.words.split(' ').includes(w), w);
    for (const q of ['sit down', 'sit on the ground']) assert.ok(g.queries.includes(q), q);
    // tests/encyclopedia-how-668.test.js runs every query against the built search and wants this guide first.
  });
});

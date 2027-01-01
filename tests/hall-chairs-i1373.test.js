/**
 * I1373 (Austin 2026-12-31): the Bureaucratic Halls' seven upright waiting room chairs are seats, and
 * sitting is part of Please Wait; getting up starts it over; nobody is called sitting down.
 * Run: node --test tests/hall-chairs-i1373.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { HALL, HALL_LAYOUT, HALL_SEATS, PLEASE_WAIT_MS, createHallFlow } from '../public/js/bureaucratic-hall.js?v=19565587';
import { streetDecoSeats } from '../public/js/deco-seats.js?v=afb69f42';
import { hasSeat, seatFor, seatTaken, seatVerbs } from '../public/js/sit-lie.js?v=590b082b';

const flush = () => new Promise((r) => setImmediate(r));

function visit() {
  let t = 1000;
  const pos = { x: HALL_LAYOUT.arrival.x, y: HALL.ground };
  const h = { pos, seated: false, going: false, acting: false, called: [], prompts: 0 };
  let answer = null;
  h.sit = () => {
    h.seated = true;
    h.going = false;
    Object.assign(pos, { x: 1020, y: 472 });
  };
  h.stand = () => {
    h.seated = false;
    pos.y = HALL.ground;
  };
  h.flow = createHallFlow({
    now: () => t,
    player: () => pos,
    pcLabel: () => 'Ur',
    clerkCount: 4,
    clerkLabel: () => 'Bureaucrat',
    drawClerk() {},
    say: (i, text) => h.called.push({ text, seated: h.seated }),
    converse: () => new Promise((resolve) => { answer = resolve; }),
    prompt: () => `p${h.prompts += 1}`,
    removePrompt() {},
    applyBuff() {},
    removeBuff() {},
    acting: () => h.acting,
    seated: () => h.seated,
    goingToSit: () => h.going,
    standUp: () => h.seated && h.stand(),
    learned: () => [],
    achievements: () => [],
    buy: () => 'ok',
    setData() {},
    rng: () => 0,
  });
  h.run = (ms) => {
    for (let left = ms; left > 0; left -= 100) {
      t += 100;
      h.flow.tick(100);
    }
  };
  h.toWait = async () => {
    h.flow.tick(16);
    h.flow.hurryClerks();
    h.flow.tick(16);
    answer('greeting-ok');
    await flush();
    pos.x = 900;
    h.run(100);
    assert.equal(h.flow.state.buffOn, true);
  };
  return h;
}

describe('the chairs', () => {
  const seats = streetDecoSeats({ tsid: 'HALL_X', layers: [], seats: HALL_SEATS });
  it('seven, each with one place, all inside the waiting area', () => {
    assert.equal(seats.length, 7);
    assert.equal(new Set(seats.map((s) => s.key)).size, 7);
    for (const { row, key } of seats) {
      assert.match(key, /^[A-Za-z0-9:_-]{1,48}$/, 'a key seats.go takes');
      assert.ok(hasSeat(row));
      assert.deepEqual(seatVerbs(row.classTsid).map((v) => v.verb), ['sit']);
      assert.ok(row.x >= HALL_LAYOUT.waitingArea[0] && row.x <= HALL_LAYOUT.waitingArea[1]);
      assert.equal(seatTaken(row.classTsid, 'sit', ['sit_chair']), true, 'one player to a chair');
      const at = seatFor(row, 'seat_sit', { fromX: row.x + 60, fromY: HALL.ground, facing: -1 });
      assert.deepEqual([at.x, at.y, at.standY, at.facing], [row.x, 472, HALL.ground, -1]);
    }
    assert.ok(Math.min(...seats.map((s) => s.row.x)) > 750, 'the tipped chair is left out');
  });

  it('a scene hands its painted seats to the seats feature', () => {
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(game, /seats: Array\.isArray\(scene\.seats\) \? scene\.seats : \[\]/);
    const halls = readFileSync(new URL('../public/js/features/bureaucratic-halls-feature.js', import.meta.url), 'utf8');
    assert.match(halls, /seats: HALL_SEATS/);
  });
});

describe('sitting and Please Wait', () => {
  it('walking over to a chair, sitting down, its menu and staying there are the wait', async () => {
    const h = visit();
    await h.toWait();
    h.run(1000);
    h.going = true;
    for (let i = 0; i < 6; i += 1) {
      h.pos.x += 20;
      h.run(100);
    }
    h.sit();
    h.run(1000);
    assert.equal(h.flow.state.refusals, 0);
    h.run(PLEASE_WAIT_MS - 2700);
    assert.equal(h.flow.state.buffOn, true, 'and it is no shorter for sitting');
    h.run(300);
    assert.equal(h.flow.state.buffOn, false);
    assert.equal(h.flow.state.refusals, 0);
  });

  it('called: up from the chair first', async () => {
    const h = visit();
    await h.toWait();
    h.sit();
    h.run(PLEASE_WAIT_MS + 100);
    assert.equal(h.seated, true, 'the bureaucrat is still on the way over');
    h.flow.hurryClerks();
    h.run(200);
    await flush();
    assert.equal(h.flow.state.phase, 'called');
    assert.equal(h.seated, false);
    assert.deepEqual(h.called.map((c) => c.seated), [false]);
  });

  it('getting up starts it over, as a step or a verb does', async () => {
    for (const act of [(h) => h.stand(), (h) => { h.stand(); h.pos.x += 30; }, (h) => { h.acting = true; }]) {
      const h = visit();
      await h.toWait();
      h.sit();
      h.run(3000);
      act(h);
      h.run(100);
      assert.equal(h.flow.state.refusals, 1);
      assert.equal(h.flow.state.buffOn, false);
    }
    const h = visit();
    await h.toWait();
    h.run(1000);
    h.pos.x += 30;
    h.run(100);
    assert.equal(h.flow.state.refusals, 1, 'a plain step still does');
  });

  it('up again within the first half second is a move too', async () => {
    const h = visit();
    await h.toWait();
    h.sit();
    h.run(100);
    h.stand();
    h.run(100);
    assert.equal(h.flow.state.refusals, 1);
  });
});

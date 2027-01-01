/**
 * Join the Club (quest-rooms/clubhouse.js): source constants, the noticing
 * puzzle, and reachability of both measured locations against Glitch's own
 * jump (room.clientJump: 142 px up).
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as kit from '../public/js/quest-rooms/kit.js?v=65a70e7f';
import * as club from '../public/js/quest-rooms/clubhouse.js?v=522feee8';
import { LAYOUT as CLUB_ART } from '../public/js/quest-rooms/clubhouse-art.js?v=77a500fb';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const JUMP_RISE = 138;
const JUMP_GAP = 280; // a running jump carries 320 px
const DROP_GAP = 300;

/** Platforms reachable from `start` by walking, ladders and ordinary jumps. */
function reachable(platforms, walls, startId) {
  const yAt = (p, x) => kit.surfaceAt(p, x);
  const seen = new Set([startId]);
  const queue = [startId];
  const byId = Object.fromEntries(platforms.map((p) => [p.id, p]));
  while (queue.length) {
    const a = byId[queue.shift()];
    for (const b of platforms) {
      if (seen.has(b.id)) continue;
      let ok = false;
      // Walk across touching ends.
      for (const [xa, xb] of [[a.x2, b.x1], [a.x1, b.x2]]) {
        if (Math.abs(xa - xb) <= 2 && Math.abs(yAt(a, xa) - yAt(b, xb)) <= 6) ok = true;
      }
      // Overlapping in x: step up within a jump, or drop down.
      const lo = Math.max(a.x1, b.x1);
      const hi = Math.min(a.x2, b.x2);
      if (!ok && lo <= hi) {
        for (let x = lo; x <= hi; x += 10) {
          const rise = yAt(a, x) - yAt(b, x);
          if (rise <= JUMP_RISE) ok = true;
        }
      }
      // A gap between the ends.
      if (!ok) {
        const gapR = b.x1 - a.x2;
        const gapL = a.x1 - b.x2;
        if (gapR > 0 && gapR <= DROP_GAP) {
          const rise = yAt(a, a.x2) - yAt(b, b.x1);
          ok = rise <= JUMP_RISE && (rise <= 0 || gapR <= JUMP_GAP);
        }
        if (!ok && gapL > 0 && gapL <= DROP_GAP) {
          const rise = yAt(a, a.x1) - yAt(b, b.x2);
          ok = rise <= JUMP_RISE && (rise <= 0 || gapL <= JUMP_GAP);
        }
      }
      // Ladders join the platform at their foot to the one at their top.
      for (const w of walls) {
        const onA = yAt(a, w.x) != null;
        const onB = yAt(b, w.x) != null;
        if (!onA || !onB) continue;
        const ends = [yAt(a, w.x), yAt(b, w.x)];
        if (ends.every((y) => y >= w.yTop - 10 && y <= w.yBot + 2)) ok = true;
      }
      if (ok) {
        seen.add(b.id);
        queue.push(b.id);
      }
    }
  }
  return seen;
}

describe('Join the Club (clubhouse)', () => {
  let quests;
  before(() => {
    quests = JSON.parse(readFileSync(join(root, 'public/assets/content/quests.json'), 'utf8'));
  });

  it('keeps the source quest data, timers and reach', () => {
    const q = quests.join_club;
    assert.deepEqual(q.requirements.map((r) => r.name), ['solved_puzzle', 'instance_exit_via_signpost', 'talk_to_butler']);
    assert.equal(q.rewards.currants, 750);
    assert.equal(q.rewards.favor['0'].points, 100);
    const r = quests.join_club_reminisce;
    assert.deepEqual(r.requirements.map((x) => x.name), ['solved_puzzle', 'instance_exit_via_signpost']);
    assert.equal(r.rewards.currants, 200);
    assert.equal(r.rewards.favor['0'].points, 25);
    // Ticket 41: the 5 * 60 exit delay is the "Are you stuck?" prompt, not a clock.
    assert.equal(club.EXIT_PROMPT_MS, 5 * 60 * 1000);
    assert.equal(club.room.durationMs, 0);
    assert.equal(club.PICTURE_REACH, 175);
    assert.equal(club.BUTTON_RESET_MS, 1000);
    assert.deepEqual(club.INTRO_LINES, ['Clubs can be very exclusive!', 'In this case, only the observant may enter.']);
    assert.equal(club.room.id, 'clubhouse');
    assert.equal(club.room.stageLabel('clubhouse'), 'The Society of Keen-Eyed Noticers');
    assert.equal(club.room.stageLabel('pintura'), 'Pintura Prosa');
  });

  it('takes its answer from the huts: one sketch each, the mushrooms in the pot count its frame', () => {
    // The players' snaps "Step 1 to Step 4" and "ENTER".
    assert.deepEqual(club.FRAMES.map((f) => f.answer), ['friendly', 'spriggan', 'humbaba', 'cosma']);
    assert.deepEqual([...club.SIGNS].sort((a, b) => a.mushrooms - b.mushrooms).map((x) => x.sketch), club.FRAMES.map((f) => f.answer));
    assert.equal(new Set(club.SIGNS.map((x) => x.hut)).size, 4);
    // Every button turns through the same ring of eight.
    const ring = ['humbaba', 'lem', 'friendly', 'cosma', 'tii', 'spriggan', 'pot', 'mab'];
    assert.deepEqual([...club.SKETCH_IDS], ring);
    for (const f of club.FRAMES) {
      assert.equal(f.options.length, 8);
      f.options.forEach((o, i) => assert.equal(f.options[(i + 1) % 8], ring[(ring.indexOf(o) + 1) % 8]));
    }
  });

  it('draws each hut its sketch, and as many red mushrooms as its frame', () => {
    const decos = CLUB_ART.layers.flatMap((l) => l.decos);
    for (const s of club.SIGNS) {
      const hut = club.HUTS[s.hut];
      const at = decos.filter((d) => d[0] === club.sketchPiece(s.sketch));
      assert.equal(at.length, 1, `${s.sketch} hangs once in the village`);
      assert.ok(Math.abs(at[0][1] - hut.sign.x) < 3, `${s.sketch} in the ${s.hut} hut`);
      const y = club.DECKS[hut.deck].y;
      const caps = decos.filter((d) => /^mushroom[123]$/.test(d[0]) && d[1] > hut.x1 && d[1] < hut.x2 && d[2] < y && d[2] > y - 110);
      assert.equal(caps.length, s.mushrooms, `${s.hut} mushrooms`);
    }
  });

  it('flips frames with their buttons and solves only on the right pictures', () => {
    let c = club.initialChoices();
    assert.equal(club.framesSolved(c), false);
    // The first pictures in "with everything".
    assert.deepEqual(c.map((_, i) => club.shownSketch(c, i)), ['pot', 'humbaba', 'spriggan', 'friendly']);
    // A full turn of any button comes back round.
    let spun = c;
    for (let k = 0; k < 8; k++) spun = club.cycleFrame(spun, 2);
    assert.deepEqual(spun, c);
    const need = club.pressesToSolve(c);
    assert.deepEqual(need, [4, 5, 3, 1]);
    for (const [i, n] of need.entries()) for (let k = 0; k < n; k++) c = club.cycleFrame(c, i);
    assert.equal(club.framesSolved(c), true);
    assert.deepEqual(club.pressesToSolve(c), [0, 0, 0, 0]);
    assert.equal(club.framesSolved(club.cycleFrame(c, 0)), false);
  });

  it('reaches every deck of the treehouse village from the floor', () => {
    const plats = club.clubPlatforms(kit);
    const walls = club.clubWalls(kit);
    const got = reachable(plats, walls, 'club_floor');
    for (const p of plats) assert.ok(got.has(p.id), `${p.id} reachable`);
    // The way up, as the picture has it: no rungs on the fourth trunk, and the third trunk's stop at a ledge.
    assert.deepEqual(club.LADDERS.map((l) => l.x), [640, 1435, 2112]);
    assert.ok(club.LADDERS.filter((l) => l.yBot === club.FLOOR).length === 1, 'one way up from the ground');
    // Bridges join their decks end to end.
    for (const b of club.BRIDGES) {
      const from = Object.values(club.DECKS).find((d) => (d.x2 === b.from[0] || d.x1 === b.from[0]) && d.y === b.from[1]);
      const to = Object.values(club.DECKS).find((d) => (d.x1 === b.to[0] || d.x2 === b.to[0]) && d.y === b.to[1]);
      assert.ok(from && to, `${b.id} joins two decks`);
    }
    for (const l of club.LADDERS) {
      const top = plats.find((p) => p.id !== 'club_floor' && kit.surfaceAt(p, l.x) === l.yTop);
      assert.ok(top, `${l.id} tops out on a deck`);
      assert.ok(plats.some((p) => kit.surfaceAt(p, l.x) === l.yBot), `${l.id} stands on something`);
    }
  });

  it('keeps what you must see or click within 160 px of its floor, the painting over the mantel aside', () => {
    for (const h of club.clickHeights()) assert.ok(h.up <= (h.id === 'picture' ? 230 : 160), `${h.id} is ${h.up} px up`);
    // Each hut sign hangs on its own hut.
    for (const s of club.SIGNS) {
      const hut = club.HUTS[s.hut];
      assert.ok(hut.sign.x > hut.x1 && hut.sign.x < hut.x2, `${s.hut} sign on its wall`);
    }
    // Frames and buttons stand on the clubhouse wall, ENTER beside the door.
    const c = club.CLUBHOUSE;
    for (const x of c.frameXs) assert.ok(x > c.wallX1 && x < c.wallX2);
    assert.ok(c.enterX > c.frameXs[3] && c.enterX < c.door.x1);
    assert.ok(c.fireplaceX > c.door.x2 && c.fireplaceX < club.DECKS.club.x2);
    // Every quoin is a jump from some walk line, as pictured (the highest want a triple jump, 248 px).
    const plats = club.clubPlatforms(kit);
    for (const q of club.CLUB_QUOINS) {
      const from = plats.filter((p) => q.x >= p.x1 - 180 && q.x <= p.x2 + 180).map((p) => kit.surfaceAt(p, Math.max(p.x1, Math.min(p.x2, q.x))));
      assert.ok(from.some((y) => y >= q.y && y - q.y <= 230), `quoin ${q.id}`);
    }
    // The interior quoins are behind the door.
    for (const q of club.CLUB_QUOINS.filter((x) => x.id.startsWith('i'))) assert.ok(q.x > c.door.x2);
  });

  it('crosses Pintura Prosa pad to pad to the exit signpost', () => {
    const plats = club.prosaPlatforms(kit);
    const got = reachable(plats, [], 'prosa_floor');
    for (const p of plats) assert.ok(got.has(p.id), `${p.id} reachable`);
    const qurazy = club.PROSA_QUOINS.filter((q) => q.type === 'qurazy');
    assert.equal(qurazy.length, 5);
    for (const q of club.PROSA_QUOINS) {
      const under = plats.map((p) => kit.surfaceAt(p, q.x)).filter((y) => y != null && y >= q.y);
      assert.ok(under.some((y) => y - q.y <= 110), `quoin ${q.id}`);
    }
    assert.ok(club.SIGNPOST.x > club.PROSA_SPAWN.x + 2000 && club.SIGNPOST.x < club.PROSA_W);
    assert.equal(club.SIGNPOST.y, club.PROSA_FLOOR);
  });

  it('ships its recovered art', () => {
    for (const f of ['club_house_picture', 'wall_button_lockIn', 'wall_button_lockOut']) {
      assert.ok(existsSync(join(root, 'public/assets/sprites/quest-rooms/clubhouse', `${f}.webp`)), f);
    }
    for (const f of ['furniture_fireplace@3x', 'upgrades/furniture_chair/27@3x', 'upgrades/furniture_table/363@3x', 'upgrades/furniture_tabledeco/622@3x']) {
      assert.ok(existsSync(join(root, 'public/assets/sprites/furniture', `${f}.webp`)), f);
    }
    for (const d of ['door_asset_apartment_lobby', 'jethimadh_int_lantern_1']) assert.ok(existsSync(join(root, 'public/assets/decos/groddle', `${d}.webp`)), d);
  });
});

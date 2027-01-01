/**
 * The player's meters as they move: the circle and amount at the one that changed (I1083,
 * js/stat-burst.js), the numbers that count to the new amount (I1084, js/stat-roll.js), and Classic's
 * portrait: its percent, its numbers and its expressions (I1085, js/vitals.js, js/mood-face.js).
 * Run: node --test tests/stat-burst-i1083.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BURST_MS, STAT_BURST, burstSpot, burstText, burstTone, createStatWatch, slugLandings } from '../public/js/stat-burst.js?v=04a59511';
import { createRoll, rollAt, rollNumber, rollStep, statRollsLive } from '../public/js/stat-roll.js?v=6efb69a0';
import { createFaceCache, MOOD_FACE_FRAMES } from '../public/js/mood-face.js?v=bdec693c';
import { ratioOf, moodState } from '../public/js/classic/classic-topbar.js?v=277d2b26';
import { moodPercent } from '../public/js/vitals.js?v=5f95ff2b';
import { drawHudCount } from '../public/js/ui/topbar.js?v=b5a3bcc1';
import { GAIN_FLOAT_SEC } from '../public/js/gain-float.js?v=de17139d';
import { SHEET_FRAMES } from '../public/js/avatar-anims.js?v=6f84ecbc';
import { mergeBursts, parseStatDemo, statBurstFeature } from '../public/js/features/stat-burst-feature.js?v=423ade53';

const read = (p) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'public', p), 'utf8');
const at = (energy, mood = 50, imagination = 100, currants = 10) => ({ energy, mood, imagination, currants });

describe('I1083: the QA demo', () => {
  it('never touches an online player, whatever the address says', () => {
    const engine = { mode: 'multiplayer', param: () => 'currants=99999,energy=100', pc: { currants: 5, energy: 9 }, setData() {} };
    delete globalThis.groddleStats;
    statBurstFeature.init(engine);
    assert.equal(globalThis.groddleStats, undefined);
    const solo = { ...engine, mode: 'solo', updateHud() {} };
    statBurstFeature.init(solo);
    solo.mode = 'multiplayer';
    globalThis.groddleStats('currants=99999');
    assert.equal(solo.pc.currants, 5);
    statBurstFeature._reset();
    delete globalThis.groddleStats;
  });
});

describe('I1083: what pops, and when', () => {
  it('nothing for the first numbers, a street that reads the same ones, or a save restored', () => {
    const w = createStatWatch();
    assert.deepEqual(w.step(at(80), 0), []);
    for (let t = 16; t < 2000; t += 16) assert.deepEqual(w.step(at(80), t), []);
    w.reset();
    assert.deepEqual(w.step(at(20, 90, 5000, 900), 2000), []);
    assert.deepEqual(w.step(at(20, 90, 5000, 900), 3000), []);
  });

  it('changes within 120 ms are one amount; a change back to where it was is none', () => {
    const w = createStatWatch();
    w.step(at(50), 0);
    assert.deepEqual(w.step(at(53), 100), []);
    assert.deepEqual(w.step(at(58), 160), []);
    assert.deepEqual(w.step(at(58), 219), []);
    assert.deepEqual(w.step(at(58), 220), [{ stat: 'energy', delta: 8 }]);
    assert.deepEqual(w.step(at(58), 400), []);
    w.step(at(60), 1000);
    w.step(at(58), 1050);
    assert.deepEqual(w.step(at(58), 1200), []);
  });

  it('a silent drain pops nothing, and is left out of a change in the same frame', () => {
    const w = createStatWatch();
    w.step(at(80, 60), 0);
    w.step(at(78, 59), 100, { energy: 2, mood: 1 });
    assert.deepEqual(w.step(at(78, 59), 400), []);
    w.step(at(73, 59), 500, { energy: 1 });
    assert.deepEqual(w.step(at(73, 59), 700), [{ stat: 'energy', delta: -4 }]);
  });

  it('an amount flying from a speech bubble pops where it lands, one after another (SlugAnimator.as)', () => {
    assert.deepEqual(slugLandings('imagination:+1,energy:-4,mood:+1'), { imagination: { at: 1200, sign: 1 }, energy: { at: 2000, sign: -1 }, mood: { at: 2800, sign: 1 } });
    assert.deepEqual(slugLandings('favor:+1@cosma,xp:+7'), { imagination: { at: 2000, sign: 1 } });
    assert.deepEqual(slugLandings(''), {});
    const w = createStatWatch();
    w.step(at(72, 87, 5612, 5), 0);
    w.bubble('imagination:+1,energy:-4,mood:+1', 1010);
    const seen = [];
    for (let t = 1000; t < 5000; t += 10) for (const b of w.step(at(68, 88, 5613, 0), t)) seen.push([b.stat, b.delta, t]);
    // Currants had no slug: they pop at once.
    assert.deepEqual(seen, [['currants', -5, 1120], ['imagination', 1, 2210], ['energy', -4, 3010], ['mood', 1, 3810]]);
    // An old bubble, or one the other way, holds nothing back.
    w.step(at(69, 88, 5613, 0), 6000);
    assert.deepEqual(w.step(at(69, 88, 5613, 0), 6120), [{ stat: 'energy', delta: 1 }]);
  });

  it('words, colours and StatBurst.as timing', () => {
    assert.deepEqual([1, -4, -3500, 1250].map(burstText), ['+1', '-4', '-3,500', '+1,250']);
    assert.deepEqual([burstTone('mood', 1), burstTone('mood', -1), burstTone('currants', -50), burstTone('imagination', -3500)], ['gain', 'loss', 'loss', 'imagination']);
    assert.equal(STAT_BURST.circle, 50);
    // The same life as the amount over the avatar (js/gain-float.js), 0.2 s after the circle starts.
    assert.equal(BURST_MS, STAT_BURST.textDelayMs + GAIN_FLOAT_SEC * 1000);
  });

  it('Classic pops on the face and right of the words, Modern under the meter; on the page and never over another', () => {
    const view = { width: 1280, height: 800 };
    const box = { left: 100, top: 40, width: 40, height: 20, right: 140, bottom: 60 };
    assert.deepEqual(burstSpot({ stat: 'mood', classic: true, box, view }), { x: 120, y: 50 });
    assert.deepEqual(burstSpot({ stat: 'energy', classic: true, box, view }), { x: 165, y: 50 });
    assert.deepEqual(burstSpot({ stat: 'energy', classic: false, box, view }), { x: 120, y: 85 });
    const edge = { left: 0, top: 780, width: 10, height: 16, right: 10, bottom: 796 };
    assert.deepEqual(burstSpot({ stat: 'mood', classic: false, box: edge, width: 30, view }), { x: 29, y: 771 });
    const first = { x: 120, y: 85, width: 60 };
    assert.equal(burstSpot({ stat: 'mood', classic: false, box, width: 60, taken: [first], view }).y, 107);
  });

  it('what a loading card hid is one burst a meter afterwards', () => {
    assert.deepEqual(mergeBursts([{ stat: 'currants', delta: -50, at: 5 }, { stat: 'mood', delta: 3 }, { stat: 'currants', delta: -10 }, { stat: 'mood', delta: -3 }]), [{ stat: 'currants', delta: -60 }]);
  });

  it('the feature is last, so it reads the drains of its own frame, and ticks while a street arrives', () => {
    const lines = read('js/features/index.js').split('\n').filter((l) => /FEATURES\.push/.test(l));
    const n = (id) => lines.findIndex((l) => l.includes(id));
    assert.ok(n('statBurstFeature') > n('moodDecayFeature') && n('statBurstFeature') > n('energyDecayFeature') && n('energyDecayFeature') >= 0);
    assert.equal(statBurstFeature.onStreetEnter, undefined);
    for (const [file, keys] of [['energy-decay', ['energyLossTicks', 'energyLossLast']], ['mood-decay', ['moodDecayTicks', 'moodDecayLast']]]) {
      for (const k of keys) assert.ok(read(`js/features/${file}-feature.js`).includes(`setData('${k}'`), k);
    }
    assert.deepEqual(parseStatDemo('energy=72:-4, mood:1,nope:3'), [{ stat: 'energy', set: 72, by: -4 }, { stat: 'mood', set: null, by: 1 }]);
  });
});

/** A roll on a clock of its own. */
function rig({ still = false } = {}) {
  let t = 0;
  let id = 0;
  const timers = new Map();
  const drawn = [];
  const lit = [];
  const roll = createRoll({
    draw: (n) => drawn.push([t, n]), lit: (on) => lit.push([t, on]), still: () => still, now: () => t,
    later: (fn, ms) => { id += 1; timers.set(id, [t + ms, fn]); return id; }, cancel: (k) => timers.delete(k),
  });
  const run = (ms) => {
    const end = t + ms;
    for (;;) {
      const next = [...timers].filter(([, [at2]]) => at2 <= end).sort((a, b) => a[1][0] - b[1][0])[0];
      if (!next) break;
      timers.delete(next[0]);
      t = next[1][0];
      next[1][1]();
    }
    t = end;
  };
  return { roll, run, drawn, lit, timers };
}

describe('I1084: the numbers count to the new amount', () => {
  it('a step that always ends within 1.5 s, exactly on the number (PlayerInfoUI.as 784-787)', () => {
    assert.deepEqual([1, 60, 61, 160, 3500].map(rollStep), [1, 1, 2, 3, 59]);
    for (const [from, to] of [[0, 1], [7788, 7697], [35766, 36547], [749164, 739164], [5, 5_000_000], [12480, 0]]) {
      assert.equal(rollAt(from, to, 1475), to);
      let was = from;
      for (let ms = 0; ms <= 1500; ms += 25) {
        const n = rollAt(from, to, ms);
        assert.ok(to > from ? n >= was && n <= to : n <= was && n >= to, `${from} to ${to} at ${ms}`);
        was = n;
      }
    }
  });

  it('the first number is just shown; a change counts, stays lit a second more and rests on the true text', () => {
    const r = rig();
    r.roll.to(1240, true);
    assert.deepEqual(r.drawn, [[0, null]]);
    r.run(1000);
    r.roll.to(1100);
    assert.deepEqual(r.drawn.at(-1), [1000, 1237]);
    r.run(1200);
    assert.equal(r.roll.shown, 1100);
    assert.notEqual(r.drawn.at(-1)[1], null);
    r.run(1000);
    assert.equal(r.drawn.at(-1)[1], null);
    assert.equal(r.lit.at(-1)[1], false);
    assert.equal(r.timers.size, 0);
  });

  it('a change while it counts goes on from the number showing, to the last one', () => {
    const r = rig();
    r.roll.to(0);
    r.roll.to(600);
    r.run(500);
    const mid = r.roll.shown;
    assert.ok(mid > 0 && mid < 600);
    r.roll.to(300);
    assert.ok(Math.abs(r.drawn.at(-1)[1] - mid) <= rollStep(mid - 300));
    r.run(1500);
    assert.equal(r.roll.shown, 300);
  });

  it('reduced motion: no counting, the meter only lights up', () => {
    const r = rig({ still: true });
    r.roll.to(10);
    r.roll.to(900);
    assert.ok(r.drawn.every(([, n]) => n === null));
    assert.equal(r.lit.at(-1)[1], true);
    r.run(1500);
    assert.equal(r.lit.at(-1)[1], false);
  });

  it('the text is the true number all along; only an attribute counts, and not before the game is running', () => {
    const el = {
      id: 'stat-img', textContent: '0', dataset: {}, attrs: {}, style: { setProperty() {}, removeProperty() {} },
      setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, hasAttribute(k) { return k in this.attrs; }, closest: () => null,
    };
    drawHudCount({}, el, 5612, false, '5,612');
    drawHudCount({}, el, 5000, false, '5,000');
    assert.deepEqual([el.textContent, el.attrs], ['5,000', {}]);
    statRollsLive(true);
    drawHudCount({}, el, 5160, false, '5,160');
    assert.deepEqual([el.textContent, el.attrs], ['5,160', { 'data-roll': '5,003' }]);
    statRollsLive(false);
    drawHudCount({}, el, 5161, false, '5,161');
    assert.deepEqual([el.textContent, el.attrs], ['5,161', {}]);
    assert.doesNotThrow(() => rollNumber(null, 3));
  });

  it('the Menu does not measure the bar again at each step', () => {
    assert.match(read('js/ui/topbar.js'), /attributes: el === badge, childList: true/);
  });
});

describe('I1085: the Classic portrait', () => {
  it('the percent is rounded up, and 100 only when full (PlayerFaceUI.as 254-258)', () => {
    // Eight readings from film: 2042 of 2190 is 94%, 2012 is 92%, 1976 is 91%, 1946 is 89%.
    for (const [now, max, want] of [[2042, 2190, 94], [2012, 2190, 92], [1976, 2190, 91], [1946, 2190, 89], [2184, 2190, 99], [2190, 2190, 100], [7, 100, 7], [57, 100, 57], [1, 1000, 1], [0, 100, 0], [120, 100, 100]]) {
      assert.equal(moodPercent(now, max), want, `${now}/${max}`);
    }
    assert.equal(moodPercent(5, 0), null);
    assert.deepEqual(ratioOf('11,635/11650'), [11635, 11650]);
    assert.equal(ratioOf(''), null);
  });

  it('a face for each of the five moods, from frames the avatar has', () => {
    assert.deepEqual(Object.keys(MOOD_FACE_FRAMES).sort(), [...new Set([1, 0.85, 0.75, 0.5, 0.1].map(moodState))].sort());
    const have = new Set([...SHEET_FRAMES.base, ...SHEET_FRAMES.happy, ...SHEET_FRAMES.angry]);
    for (const f of Object.values(MOOD_FACE_FRAMES)) assert.ok(have.has(f), String(f));
  });

  it('a face is painted once for a look and a band; another look starts over; a failed one is asked again', async () => {
    const painted = [];
    let fail = true;
    const face = createFaceCache(async (band, look) => {
      painted.push(`${look}:${band}`);
      if (band === 'low' && fail) throw new Error('no art');
      return `${look}:${band}`;
    });
    for (const band of ['sun', 'meh', 'sun', 'meh', 'sun']) assert.equal(await face('a', band, 'a'), `a:${band}`);
    await Promise.all([face('a', 'glow', 'a'), face('a', 'glow', 'a')]);
    assert.deepEqual(painted, ['a:sun', 'a:meh', 'a:glow']);
    assert.equal(await face('a', 'low', 'a'), null);
    fail = false;
    assert.equal(await face('a', 'low', 'a'), 'a:low');
    assert.equal(await face('b', 'sun', 'b'), 'b:sun');
  });
});

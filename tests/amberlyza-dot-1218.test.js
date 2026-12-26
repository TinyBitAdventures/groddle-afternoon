/**
 * #1218 (live v0.104.0, Amberlyza GHVDKQ2O6S23LVJ): "This pulsing red light seems like something you could
 * interact with, but you can't." The pulsing red dot (pulseDot_1341884449719, x 1334 y 402) sits on the low cap
 * (plat_1340390468231, x 1330-1386, y 420-422). v0.105.0 (lane puzzlefix) made its `secret_dot` box reach the cap,
 * but the release review found it still did nothing visible: the box fired, and nothing changed.
 * - Glitch's scripts for it work as archived (LHVDKQ2O6S23LVJ.xml): first_player_enter sets secret1_a/b/c, hides
 *   the three rope charms, shows the dot and switches the rope stones off; unhide_secret1_a runs once while
 *   secret1_a is set (flag_not_exit): it clears it, hides the dot, puts rope stone a back and fades in the charm
 *   over it; stone a then lights stone b (unhide_secret1_b), stone b the top stone (unhide_secret1_c). The
 *   remake carried a "repaired" copy (puzzle-triggers.json `events`) that read them as never runnable and
 *   inverted the flags (flag_has_exit): with first_player_enter's flags set, it exited at once. The copy is
 *   gone, so the street's own scripts run.
 * - The box spanned x 1316-1352, short of the cap's right half (2 of 3 drops onto the cap landed past it): it
 *   now covers the dot and the whole cap, x 1325-1391.
 * Glitch fired it from a Collision-triggered Event Box whose place was never archived.
 * Browser part (solo QA route): the dot and the charm as drawn, before and after landing on the cap; holds the
 * browser lock. GRODDLE_SHOTS=<dir> for pictures.
 * Run: node --test tests/amberlyza-dot-1218.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { streetWorld } from '../public/js/builder/reach-graph.js?v=a8a58c8f';
import { JUMP_SPEED, stepAvatar } from '../public/js/avatar-step.js?v=3ace8bc7';
import { createEventRuntime, runLocationEvent } from '../public/js/location-events.js?v=fac54a7b';
import { normalizePuzzleData, stepTriggers, triggerHit } from '../public/js/puzzle-triggers.js?v=7a6034de';

const PUB = join(import.meta.dirname, '..', 'public');
const TSID = 'GHVDKQ2O6S23LVJ';
const DOT = 'pulseDot_1341884449719';
const CHARM_A = 'bling_charms_4_1340664170610';
const CHARM_B = 'bling_charms_4_1340407775205';
const CHARM_C = 'bling_charms_4_1340407775201';
const rawDefs = JSON.parse(readFileSync(join(PUB, 'assets/content/puzzle-triggers.json'), 'utf8'));
const defs = normalizePuzzleData(rawDefs);
const dot = defs[TSID].triggers.find((t) => t.id === 'secret_dot');
const street = JSON.parse(readFileSync(join(PUB, 'assets/streets', `${TSID}.json`), 'utf8'));
const world = streetWorld(street);
const cap = world.lines.find((l) => l.id === 'plat_1340390468231');

function frame(b) {
  stepAvatar(b, { buff: world.buff, platforms: world.lines, barriers: world.barriers, worldW: world.W, bodyScale: world.scale, ground: world.ground });
  return b;
}

/** The decos and platforms a run of events leaves, as the street draws them (last effect wins). */
function apply(state, effects) {
  for (const e of effects) {
    if (e.type === 'deco') state.decos[e.id] = e.visible;
    if (e.type === 'plat') state.plats[e.id] = e.pc_perm;
  }
  return state;
}

describe('#1218 Amberlyza: the dot runs the street\'s own scripts, and they change what is drawn', () => {
  it('no repaired copy stands in for unhide_secret1_a/b/c: the street\'s scripts are the ones that run', () => {
    assert.equal(rawDefs.streets[TSID].events?.unhide_secret1_a, undefined);
    assert.equal(rawDefs.streets[TSID].events?.unhide_secret1_b, undefined);
    assert.equal(rawDefs.streets[TSID].events?.unhide_secret1_c, undefined);
    assert.deepEqual(dot.onEnter, ['unhide_secret1_a']);
  });

  it('first_player_enter, then the dot: the dot goes, rope stone a comes back, its charm fades in; once only', () => {
    const rt = createEventRuntime();
    const state = apply({ decos: {}, plats: {} }, runLocationEvent(rt, street.events, 'first_player_enter', { target: true }));
    assert.equal(state.decos[DOT], true, 'the dot is shown on arrival');
    for (const id of [CHARM_A, CHARM_B, CHARM_C]) assert.equal(state.decos[id], false, `${id} is hidden on arrival`);
    assert.equal(state.plats.plat_1340664170624, 0, 'rope stone a is off on arrival');
    // A rope stone stood on before the dot lights nothing.
    assert.deepEqual(runLocationEvent(rt, street.events, 'unhide_secret1_b', { target: true }).filter((e) => e.type !== 'sound'), []);
    const fx = runLocationEvent(rt, street.events, 'unhide_secret1_a', { target: true });
    apply(state, fx);
    assert.equal(state.decos[DOT], false, 'the dot is hidden');
    assert.equal(state.decos[CHARM_A], true, 'the low rope\'s charm is shown');
    assert.equal(fx.find((e) => e.type === 'deco' && e.id === CHARM_A).fade, 800);
    assert.equal(state.plats.plat_1340664170624, -1, 'rope stone a is back');
    assert.ok(fx.some((e) => e.type === 'sound' && e.name === 'HIT_TRIGGER_SUMMER'));
    assert.deepEqual(runLocationEvent(rt, street.events, 'unhide_secret1_a', { target: true }), [], 'a second touch does nothing');
    // Then the chain on up: stone a lights stone b, stone b the top stone.
    apply(state, runLocationEvent(rt, street.events, 'unhide_secret1_b', { target: true }));
    assert.equal(state.decos[CHARM_B], true);
    assert.equal(state.plats.plat_1340664170622, -1);
    apply(state, runLocationEvent(rt, street.events, 'unhide_secret1_c', { target: true }));
    assert.equal(state.decos[CHARM_C], true);
    assert.equal(state.plats.plat_1340664170623, -1);
  });

  it('the box covers the dot and the whole cap, from the cap up through the dot', () => {
    assert.ok(cap && cap.x1 === 1330 && cap.x2 === 1386);
    assert.ok(dot.x - dot.w / 2 <= 1334 - 17 / 2, 'the dot\'s left edge');
    assert.ok(dot.x + dot.w / 2 >= cap.x2, 'the cap\'s right end');
    assert.ok(dot.y - dot.h <= 402 - 12, 'up through the dot');
    assert.equal(triggerHit(dot, 1340, 440), false, 'the floor below the cap is outside');
  });

  it('set down anywhere over the cap, the avatar lands on it and the box fires once', () => {
    for (const x of [1332, 1340, 1361, 1368, 1372, 1384]) {
      const b = { x, y: 400, vx: 0, vy: 0, onGround: false };
      const inside = new Set();
      const fired = [];
      for (let f = 0; f < 120; f += 1) {
        frame(b);
        for (const e of stepTriggers([dot], inside, new Set(), b.x, b.y)) if (e.edge === 'enter') fired.push(f);
      }
      assert.ok(b.onGround && b.y >= 419 && b.y <= 423, `x ${x}: not standing on the cap (y ${b.y.toFixed(2)})`);
      assert.equal(fired.length, 1, `x ${x}: fired ${fired.length} times`);
    }
  });

  it('a jump from the cap still passes through the box', () => {
    const b = { x: 1340, y: 400, vx: 0, vy: 0, onGround: false };
    for (let f = 0; f < 60; f += 1) frame(b);
    b.vy = JUMP_SPEED * world.buff.jump;
    b.onGround = false;
    const seen = [];
    for (let f = 0; f < 80; f += 1) seen.push(triggerHit(dot, frame(b).x, b.y));
    assert.ok(seen.includes(true));
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1218 in the browser: landing on the cap puts the dot out and lights the charm', { skip: !chromium && 'no Playwright' }, () => {
  it('from the ledge beside it, then dropped at x 1368: the dot hides, the charm shows, the rope stone holds', { timeout: 90_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: PUB });
    const chrome = await openBrowser({ label: 'amberlyza-dot-1218', waitMs: 30 * 60_000 });
    const shots = process.env.GRODDLE_SHOTS;
    try {
      const page = await chrome.browser.newPage({ viewport: { width: 1687, height: 967 } });
      await page.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      // On the ledge left of and above the dot (plat_1340385652547, x 1267-1342, y 345): outside the box.
      await page.goto(`http://127.0.0.1:${server.address().port}/play/?resetgame=1&fresh=1&autostart=1&questoffer=off&seasonnotice=off&timedemo=day&hstip=0&prompt=off&puzzledemo=${TSID}&puzzlex=1280&puzzley=330`);
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.puzzleDemo === 'arrived', null, { timeout: 30_000 });
      await page.waitForTimeout(2500);
      const read = () => page.evaluate((ids) => {
        const q = globalThis.groddleQA;
        const d = document.querySelector('canvas').dataset;
        const p = q.snapshot().player;
        const deco = (id) => { const s = q.streetDeco(id); return s ? { visible: s.visible, alpha: +Number(s.alpha).toFixed(2) } : null; };
        return { x: +p.x.toFixed(1), y: +p.y.toFixed(1), onGround: p.onGround, last: d.puzzleLast || '', fired: d.puzzleFired, dot: deco(ids.DOT), a: deco(ids.CHARM_A), b: deco(ids.CHARM_B) };
      }, { DOT, CHARM_A, CHARM_B });
      const before = await read();
      if (shots) await page.screenshot({ path: join(shots, 'amberlyza-dot-1218-1-before.png') });
      assert.ok(before.onGround && before.y < 360, `not on the ledge: ${JSON.stringify(before)}`);
      assert.deepEqual([before.dot?.visible, before.a?.visible], [true, false], `on arrival the dot pulses and the charm is hidden: ${JSON.stringify(before)}`);
      assert.doesNotMatch(before.last, /^secret_dot\b/);
      // Dropped onto the cap's right half (where 2 of 3 review drops fired nothing).
      await page.evaluate(() => globalThis.groddleQA.placeAvatar(1368, 400));
      await page.waitForTimeout(2000);
      const landed = await read();
      if (shots) await page.screenshot({ path: join(shots, 'amberlyza-dot-1218-2-after.png') });
      assert.ok(landed.onGround && landed.y > 418 && landed.y < 424, `not on the cap: ${JSON.stringify(landed)}`);
      assert.match(landed.last, /^secret_dot\b/, `landing at ${landed.x},${landed.y} fired nothing: ${JSON.stringify(landed)}`);
      assert.equal(landed.dot?.visible, false, `the dot still shows: ${JSON.stringify(landed)}`);
      assert.deepEqual(landed.a, { visible: true, alpha: 1 }, `the charm over rope stone a is not shown: ${JSON.stringify(landed)}`);
      // Rope stone a holds now (it was switched off on arrival), and standing on it lights the next charm.
      await page.evaluate(() => globalThis.groddleQA.placeAvatar(1047, 240));
      await page.waitForTimeout(2000);
      const stone = await read();
      if (shots) await page.screenshot({ path: join(shots, 'amberlyza-dot-1218-3-rope-stone.png') });
      assert.ok(stone.onGround && Math.abs(stone.y - 262) < 3, `rope stone a does not hold: ${JSON.stringify(stone)}`);
      assert.equal(stone.b?.visible, true, `the next charm is not shown: ${JSON.stringify(stone)}`);
      await page.close();
    } finally {
      await chrome.close();
      await server.stop();
    }
  });
});

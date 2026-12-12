/**
 * #1218 (live v0.104.0, Amberlyza GHVDKQ2O6S23LVJ): the pulsing red dot (pulseDot_1341884449719,
 * x 1334 y 402) sits on the low cap (plat_1340390468231, x 1330-1386, y 420-422), and standing on it
 * lit nothing. Its `secret_dot` box (puzzle-triggers.json, the dot's unhide_secret1_a) counts the
 * feet only (no `body`) and spanned y 364-408, 12 px over the cap, so only a jump through it fired.
 * Glitch fired it from a Collision-triggered Event Box whose place was never archived. Now the box
 * reaches the cap (y 364-428): feet standing on the cap under the dot fire it, and a jump through
 * the dot still does.
 * Browser part (solo QA route): holds the browser lock.
 * Run: node --test tests/amberlyza-dot-1218.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { streetWorld } from '../public/js/builder/reach-graph.js?v=93898b5e';
import { JUMP_SPEED, stepAvatar } from '../public/js/avatar-step.js?v=85ce767e';
import { normalizePuzzleData, stepTriggers, triggerHit } from '../public/js/puzzle-triggers.js?v=cbd88d94';

const PUB = join(import.meta.dirname, '..', 'public');
const TSID = 'GHVDKQ2O6S23LVJ';
const defs = normalizePuzzleData(JSON.parse(readFileSync(join(PUB, 'assets/content/puzzle-triggers.json'), 'utf8')));
const dot = defs[TSID].triggers.find((t) => t.id === 'secret_dot');
const world = streetWorld(JSON.parse(readFileSync(join(PUB, 'assets/streets', `${TSID}.json`), 'utf8')));

function frame(b) {
  stepAvatar(b, { buff: world.buff, platforms: world.lines, barriers: world.barriers, worldW: world.W, bodyScale: world.scale, ground: world.ground });
  return b;
}

describe('#1218 Amberlyza: the pulsing red dot fires for feet standing on its cap', () => {
  it('the box still lights the charm: secret_dot -> unhide_secret1_a, feet only, under the dot', () => {
    assert.deepEqual(dot.onEnter, ['unhide_secret1_a']);
    assert.ok(!dot.body);
    assert.ok(Math.abs(dot.x - 1334) <= 2);
  });

  it('set down over the dot, the avatar lands on the cap and the box fires once', () => {
    for (const x of [1332, 1334, 1340, 1348]) {
      const b = { x, y: 400, vx: 0, vy: 0, onGround: false };
      const inside = new Set();
      const fired = [];
      for (let f = 0; f < 120; f += 1) {
        frame(b);
        for (const e of stepTriggers([dot], inside, new Set(), b.x, b.y)) if (e.edge === 'enter') fired.push(f);
      }
      assert.ok(b.onGround && b.y >= 419 && b.y <= 423, `x ${x}: not standing on the cap (y ${b.y.toFixed(2)})`);
      assert.ok(triggerHit(dot, b.x, b.y), `x ${x}: feet standing on the cap at y ${b.y.toFixed(2)} are outside the box`);
      assert.equal(fired.length, 1, `x ${x}: fired ${fired.length} times`);
    }
  });

  it('a jump from the cap still passes through the box, and standing on the floor below does not', () => {
    const b = { x: 1340, y: 400, vx: 0, vy: 0, onGround: false };
    for (let f = 0; f < 60; f += 1) frame(b);
    b.vy = JUMP_SPEED * world.buff.jump;
    b.onGround = false;
    const seen = [];
    for (let f = 0; f < 80; f += 1) seen.push(triggerHit(dot, frame(b).x, b.y));
    assert.ok(seen.includes(true));
    // Under the cap, past the box's foot: nothing.
    assert.equal(triggerHit(dot, 1340, 440), false);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1218 in the browser: standing on the cap under the dot lights the charm', { skip: !chromium && 'no Playwright' }, () => {
  it('set down at x 1340 over the cap: secret_dot fires without a jump', { timeout: 90_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: PUB });
    const chrome = await openBrowser({ label: 'amberlyza-dot-1218', waitMs: 30 * 60_000 });
    try {
      const page = await chrome.browser.newPage({ viewport: { width: 1687, height: 967 } });
      await page.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      await page.goto(`http://127.0.0.1:${server.address().port}/play/?resetgame=1&fresh=1&autostart=1&questoffer=off&hstip=0&prompt=off&puzzledemo=${TSID}&puzzlex=1340&puzzley=410`);
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.puzzleDemo === 'arrived', null, { timeout: 30_000 });
      await page.waitForTimeout(2500);
      const stood = await page.evaluate(() => {
        const d = document.querySelector('canvas').dataset;
        const p = globalThis.groddleQA.snapshot().player;
        return { x: p.x, y: p.y, onGround: p.onGround, last: d.puzzleLast, fired: d.puzzleFired };
      });
      assert.ok(stood.onGround && stood.y > 418, `not standing on the cap: ${JSON.stringify(stood)}`);
      // puzzleLast is '<trigger>:<events>' (secret_dot:unhide_secret1_a).
      assert.match(String(stood.last), /^secret_dot\b/, `standing at ${stood.x},${stood.y} under the dot fired nothing: ${JSON.stringify(stood)}`);
      await page.close();
    } finally {
      await chrome.close();
      await server.stop();
    }
  });
});

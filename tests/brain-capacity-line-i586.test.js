/**
 * I586 (call 188, Austin 2026-12-20): a player asked in Global how many skills they can learn before the
 * "must expand brain" slowdown. Glitch slowed every study by 1.05 for each skill known or queued past
 * brain capacity (inc_skills.js:1792-1808; 20 to start, Brain Capacity cards raise it to 60) and said
 * nothing until then. The Skills sheet now says it up front: "Your brain holds 20 skills. You know 14."
 * and, once over, how much longer study takes. Modern shows it above the studies (skills-panel.js),
 * Classic in its header under the study line (classic-skills.js).
 * Run: node --test --import ./tools/qa/browser-turn.mjs tests/brain-capacity-line-i586.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brainCapacityLine } from '../public/js/skills-panel.js?v=515a5175';
import { learningTimeModifier } from '../public/js/imagination-effects.js?v=97efb054';
import { BRAIN_CAPACITY_DEFAULT, BRAIN_CAPACITY_LIMIT } from '../public/js/imagination.js?v=0ac9a0f1';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('I586: the brain capacity line', () => {
  it('under capacity: what it holds and what you know', () => {
    assert.equal(BRAIN_CAPACITY_DEFAULT, 20);
    assert.equal(brainCapacityLine({ count: 14, known: 14, queued: 0, capacity: 20 }), 'Your brain holds 20 skills. You know 14.');
    assert.equal(brainCapacityLine({ count: 20, known: 20, queued: 0, capacity: 20 }), 'Your brain holds 20 skills. You know 20.', 'full, not over');
    assert.equal(brainCapacityLine({ count: 0, known: 0, queued: 0, capacity: 20 }), 'Your brain holds 20 skills. You know 0.');
    assert.equal(brainCapacityLine({ count: 15, known: 14, queued: 1, capacity: 20 }), 'Your brain holds 20 skills. You know 14 and are learning 1.');
  });

  it('over: the slowdown, from the real formula (known + queued past capacity, 1.05 each)', () => {
    assert.equal(brainCapacityLine({ count: 21, known: 21, queued: 0, capacity: 20 }),
      'Your brain holds 20 skills. You know 21. That is 1 over, so each skill takes 5% longer to learn. Brain Capacity cards raise the limit.');
    assert.equal(brainCapacityLine({ count: 21, known: 20, queued: 1, capacity: 20 }),
      'Your brain holds 20 skills. You know 20 and are learning 1. That is 1 over, so each skill takes 5% longer to learn. Brain Capacity cards raise the limit.');
    assert.equal(learningTimeModifier(39, 20).toFixed(1), '2.5');
    assert.equal(brainCapacityLine({ count: 39, known: 39, queued: 0, capacity: 20 }),
      'Your brain holds 20 skills. You know 39. That is 19 over, so each skill takes 2.5 times as long to learn. Brain Capacity cards raise the limit.');
    assert.equal(brainCapacityLine({ count: 30, known: 30, queued: 0, capacity: 24 }),
      'Your brain holds 24 skills. You know 30. That is 6 over, so each skill takes 34% longer to learn. Brain Capacity cards raise the limit.');
  });

  it('at the cards\' limit it no longer points at them', () => {
    assert.equal(BRAIN_CAPACITY_LIMIT, 60);
    assert.equal(brainCapacityLine({ count: 61, known: 61, queued: 0, capacity: 60 }),
      'Your brain holds 60 skills. You know 61. That is 1 over, so each skill takes 5% longer to learn.');
  });

  it('an older load without known/queued still reads; nothing without a capacity', () => {
    assert.equal(brainCapacityLine({ count: 14, capacity: 20 }), 'Your brain holds 20 skills. You know 14.');
    assert.equal(brainCapacityLine(null), '');
    assert.equal(brainCapacityLine({ count: 3, capacity: 0 }), '');
  });

  it('plain words: no em or en dash', () => {
    for (const n of [5, 25, 70]) assert.doesNotMatch(brainCapacityLine({ count: n, known: n, capacity: 20 }), /[—–]/);
  });

  it('wired: the feature splits known from queued; Modern and Classic both draw it', () => {
    assert.match(read('public/js/features/imagination-feature.js'), /return \{ count: learned\.length \+ queued, known: learned\.length, queued, capacity: state\.brainCapacity \};/);
    const panel = read('public/js/skills-panel.js');
    assert.match(panel, /const brainLine = brainCapacityLine\(ctx\.brainLoad\?\.\(\)\);/);
    const classic = read('public/js/classic/classic-skills.js');
    assert.match(classic, /engine\?\.query\?\.\('skillBrainLoad', engine\)/);
    assert.match(classic, /brainCapacityLine\(load\)/);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('I586 in Chrome: the line on the Skills sheet, Modern and Classic', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'brain-capacity-line-i586 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('a save knowing 14 skills, then 23: Modern and Classic at 1536x702', { timeout: 300_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const booted = (tab) => tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    const viewport = { width: 1536, height: 702 };
    const first = await chrome.browser.newContext({ viewport });
    const t1 = await first.newPage();
    await t1.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0`);
    await booted(t1);
    await t1.waitForTimeout(2500);
    const saveWith = await t1.evaluate(async () => {
      const cat = await (await fetch('/assets/content/skills.json')).json();
      const ids = Object.keys(cat.skills || cat).filter((id) => /_1$/.test(id));
      const s = JSON.parse(localStorage.getItem('groddle_player_state_v1'));
      return [14, 23].map((n) => {
        s.systems.skills.learned = ids.slice(0, n);
        s.systems.skills.queue = {};
        return JSON.stringify(s);
      });
    });
    await first.close();
    const seen = [];
    for (const [i, known] of [[0, 14], [1, 23]]) {
      for (const ui of ['modern', 'classic']) {
        const ctx = await chrome.browser.newContext({ viewport });
        await ctx.addInitScript((s) => {
          if (!sessionStorage.getItem('seeded')) {
            sessionStorage.setItem('seeded', '1');
            localStorage.setItem('groddle_player_state_v1', s);
          }
        }, saveWith[i]);
        const tab = await ctx.newPage();
        await tab.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&ui=${ui}`);
        await booted(tab);
        await tab.waitForTimeout(1000);
        await tab.evaluate(() => window.groddleQA?.open?.('skills') ?? document.getElementById('skills-btn')?.click());
        await tab.waitForFunction(() => [...document.querySelectorAll('#skills-panel [data-brain-line]')].some((n) => n.textContent && n.getClientRects().length), null, { timeout: 15_000 });
        const r = await tab.evaluate(() => {
          const shown = [...document.querySelectorAll('#skills-panel [data-brain-line]')].filter((n) => n.getClientRects().length && getComputedStyle(n).visibility === 'visible');
          const n = shown[0];
          if (!n) return { count: 0 };
          const box = n.getBoundingClientRect();
          const card = n.closest('.side-card').getBoundingClientRect();
          return { count: shown.length, text: n.textContent, w: box.width, inside: box.left >= card.left - 1 && box.right <= card.right + 1 && box.top >= card.top && box.bottom <= card.bottom, size: parseFloat(getComputedStyle(n).fontSize) };
        });
        await ctx.close();
        seen.push({ ui, known, ...r });
      }
    }
    for (const r of seen) {
      assert.equal(r.count, 1, `${r.ui} ${r.known}: one line shows (${JSON.stringify(r)})`);
      // A new save may learn its starter skill on load, so the save knows at least the seeded count.
      const k = Number(/You know (\d+)\./.exec(r.text || '')?.[1]);
      assert.ok(k >= r.known && k <= r.known + 2, `${r.ui} ${r.known}: knows ${k}`);
      assert.equal(r.text, brainCapacityLine({ count: k, known: k, queued: 0, capacity: 20 }), `${r.ui} ${r.known}: the real numbers`);
      if (r.known > 20) assert.match(r.text, /over, so each skill takes \d+% longer to learn\./, `${r.ui}: the slowdown once over`);
      assert.ok(r.w > 100 && r.inside, `${r.ui} ${r.known}: inside the sheet (${JSON.stringify(r)})`);
      assert.ok(r.size >= 11, `${r.ui}: readable type (${r.size}px)`);
    }
  });
});

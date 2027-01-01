/**
 * CHOOSERLOCK (Austin 2026-12-05, option A of the chooser mockup): the Modern Enter chooser
 * ("Choose the thing you want to interact with:") shows, on each thing's tile with a locked verb,
 * the verb menu's lock and "locked/total"; a thing with nothing open is dimmed; the line under the
 * title names the focused thing and what is open and locked. The counts come from the list the verb
 * menu draws (game.js menuVerbsFor; renderVerbMenu locks a row when `!v.enabled`).
 * Run: node --test tests/chooser-lock-counts-1205.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  chooserLockLine,
  chooserLockText,
  chooserTileName,
  joinWords,
  lockPillText,
  nothingOpen,
  verbLockCounts,
} from '../public/js/enter-chooser.js?v=693d90ae';

const root = join(import.meta.dirname, '..');
const piggy = { kind: 'item', classId: 'npc_piggy', label: 'Piggy Hammurabi' };
const garden = { kind: 'item', classId: 'garden_new', label: 'Crop Garden' };
const verbs = (...rows) => rows.map(([label, enabled]) => ({ id: label.toLowerCase().replace(/ /g, '_'), label, enabled }));

describe('CHOOSERLOCK counts and words', () => {
  it('joins lists with commas and "and"', () => {
    assert.equal(joinWords([]), '');
    assert.equal(joinWords(['Pet']), 'Pet');
    assert.equal(joinWords(['Pet', 'Nibble']), 'Pet and Nibble');
    assert.equal(joinWords(['Pet', 'Nibble', 'Give a cubimal to']), 'Pet, Nibble and Give a cubimal to');
    assert.equal(joinWords(['A', '', 'B', 'C', 'D']), 'A, B, C and D');
  });

  it('mixed open and locked: Austin\'s example, pill 3/4', () => {
    const c = verbLockCounts(verbs(['Talk to', true], ['Pet', false], ['Nibble', false], ['Give a cubimal to', false]));
    assert.deepEqual(c, { open: ['Talk to'], locked: ['Pet', 'Nibble', 'Give a cubimal to'], total: 4 });
    assert.equal(lockPillText(c), '3/4');
    assert.equal(nothingOpen(c), false);
    assert.equal(chooserLockText(piggy, c), 'Piggy Hammurabi · Talk to is open · Pet, Nibble and Give a cubimal to are locked');
    assert.deepEqual(chooserLockLine(piggy, c), { name: 'Piggy Hammurabi', rest: 'Talk to is open · Pet, Nibble and Give a cubimal to are locked' });
    assert.equal(chooserTileName(piggy, c), 'Piggy Hammurabi, 3 of 4 actions locked');
  });

  it('all open: no pill, no dim, "everything is open"', () => {
    const c = verbLockCounts(verbs(['Pet', true], ['Talk to', true], ['Feed', true]));
    assert.equal(lockPillText(c), '');
    assert.equal(nothingOpen(c), false);
    assert.equal(chooserLockText(piggy, c), 'Piggy Hammurabi · everything is open');
    assert.equal(chooserTileName(piggy, c), 'Piggy Hammurabi');
  });

  it('none open: pill 3/3, dimmed, the locked ones named', () => {
    const c = verbLockCounts(verbs(['Water', false], ['Fertilize', false], ['Harvest', false]));
    assert.equal(lockPillText(c), '3/3');
    assert.equal(nothingOpen(c), true);
    assert.equal(chooserLockText(garden, c), 'Crop Garden · Water, Fertilize and Harvest are locked');
    assert.equal(chooserTileName(garden, c), 'Crop Garden, nothing open, 3 of 3 actions locked');
  });

  it('one locked: "is" and "are" agree with each list', () => {
    const c = verbLockCounts(verbs(['Pet', true], ['Talk to', true], ['Nibble', false]));
    assert.equal(lockPillText(c), '1/3');
    assert.equal(chooserLockText(piggy, c), 'Piggy Hammurabi · Pet and Talk to are open · Nibble is locked');
    assert.equal(chooserTileName(piggy, c), 'Piggy Hammurabi, 1 of 3 actions locked');
    const one = verbLockCounts(verbs(['Enter', false]));
    assert.equal(chooserTileName({ kind: 'door', label: 'Door' }, one), 'Door, nothing open, 1 of 1 action locked');
  });

  it('verbs read as the menu shows them, the first letter capitalised ("talk to" is "Talk to")', () => {
    const c = verbLockCounts([{ id: 'pet', label: 'pet', enabled: true }, { id: 'talk_to', label: 'talk to', enabled: true }, { id: 'capture', label: 'capture' }]);
    assert.equal(chooserLockText({ kind: 'item', label: 'Piggy' }, c), 'Piggy · Pet and Talk to are open · Capture is locked');
  });

  it('a row the menu draws locked is any not enabled, as renderVerbMenu does (disabled: !v.enabled)', () => {
    const c = verbLockCounts([{ id: 'pet', label: 'Pet' }, { id: 'talk', label: 'Talk to', enabled: true }, null, { id: 'x', label: 'Wait', enabled: false, waiting: true }]);
    assert.deepEqual(c, { open: ['Talk to'], locked: ['Pet', 'Wait'], total: 3 });
  });

  it('no menu (a signpost, a tended garden, Classic): no counts, the line as before', () => {
    assert.equal(verbLockCounts(null), null);
    assert.equal(lockPillText(null), '');
    assert.equal(nothingOpen(null), false);
    assert.equal(chooserLockText({ kind: 'signpost', labels: ['Kalavana', 'Hechey Track'] }, null), 'Signpost to Kalavana, Hechey Track');
    assert.equal(chooserTileName(piggy, null), 'Piggy Hammurabi');
    assert.equal(chooserLockText({ kind: 'cancel' }, verbLockCounts([])), 'Cancel');
  });

  it('a menu with no verbs at all says so and is dimmed', () => {
    const c = verbLockCounts([]);
    assert.equal(lockPillText(c), '');
    assert.equal(nothingOpen(c), true);
    assert.equal(chooserLockText(piggy, c), 'Piggy Hammurabi · nothing to do here');
    assert.equal(chooserTileName(piggy, c), 'Piggy Hammurabi, nothing to do');
  });
});

describe('CHOOSERLOCK reads the verb menu\'s own list', () => {
  const game = readFileSync(join(root, 'public/game.js'), 'utf8');
  const chooser = readFileSync(join(root, 'public/js/enter-chooser.js'), 'utf8');

  it('the chooser counts menuVerbsFor of the target its choice opens, Modern only', () => {
    const fn = game.slice(game.indexOf('function enterChoiceVerbs('), game.indexOf('/** planEnter for the hint chip'));
    assert.match(fn, /if \(!modernUi\(\) \|\| !choice \|\| choice\.kind === 'signpost'\) return null;/);
    assert.match(fn, /gardenTendable\(choice\.target\)\) return null;/);
    assert.match(fn, /const t = choice\.open \|\| choice\.target;/);
    assert.match(fn, /return menuVerbsFor\(t\);/);
    assert.match(game, /verbsFor: enterChoiceVerbs,/);
    const open = game.slice(game.indexOf('function openEnterChoice('), game.indexOf('function enterChoiceVerbs('));
    // I863 / #1544: the pick is what Act stays on, then its menu, or straight through a one-click door.
    assert.match(open, /const t = choice\.open \|\| choice\.target;\s*if \(!t\?\.sprite \|\| t\.sprite\.destroyed\) return;[\s\S]{0,200}rememberInteractionTarget\(t\);\s*openMenuOrDoor\(t\);/);
    assert.match(game, /function startGardenTend\(entity\) \{\s*if \(!gardenTendable\(entity\)\) return false;/);
  });

  it('the menu draws every verb it is given, a row locked when not enabled', () => {
    const render = game.slice(game.indexOf('function renderVerbMenu('), game.indexOf('function renderVerbMenu(') + 9000);
    assert.match(render, /verbs\.forEach\(\(v, i\) => \{/);
    assert.match(render, /disabled: !v\.enabled,/);
    const open = game.slice(game.indexOf('function openVerbMenu('), game.indexOf('function openVerbMenu(') + 400);
    assert.match(open, /const verbs = menuVerbsFor\(target\);/);
  });

  it('the pill uses the verb menu\'s lock icon and the counts are read once, when the chooser opens', () => {
    assert.match(chooser, /import \{ LOCK_ICON \} from '\.\/ui\/verb-menu\.js/);
    assert.match(chooser, /chip\.innerHTML = LOCK_ICON;/);
    const show = chooser.slice(chooser.indexOf('function show(list'), chooser.indexOf('function close('));
    assert.match(show, /verbLockCounts\(opts\.verbsFor\(choice\)\)/);
  });
});

// ---------------------------------------------------------------------------------------------
// In the browser: a crowd on Jethimadh Herb Gardens (three Piggies, a Chicken and a Herb Garden
// stood still by &chooserdemo=crowd), every other thing rooked by &rookdemo=aftermath, and the
// player spent (groddleQA.chooserSpent: 2 energy, no Rook Balm), so a rooked thing has its one
// verb, Revive, locked. Chrome at 1440x900, then WebKit in an iPhone context at 390x844, each one
// hold of the browser lock (GRODDLE_BROWSER_LOCK) under 55 s.
// ---------------------------------------------------------------------------------------------

let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const SHOTS = process.env.CHOOSER1205_SHOTS || '';
const ROUTE = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&seasonnotice=off&awardautoclose=400&streetdemo=GA97L62229522GS&chooserdemo=crowd&rookdemo=aftermath';

/** WCAG contrast of two computed rgb() colours. */
function contrast(a, b) {
  const lum = (s) => {
    const [r, g, bl] = (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Loads the crowd, spends the player, and opens the chooser (Enter, or Act on a phone). */
async function openCrowdChooser(page, base, { phone = false } = {}) {
  await page.goto(`${base}${ROUTE}`);
  await page.waitForFunction(() => {
    const c = document.querySelector('canvas');
    return c?.dataset?.chooserDemo && Number(c.dataset.rookRooked) > 0 && document.getElementById('overlay')?.classList.contains('hidden');
  }, null, { timeout: 30_000 });
  await page.waitForTimeout(600);
  for (let k = 0; k < 2; k++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
  }
  const spent = await page.evaluate(() => window.groddleQA.chooserSpent());
  assert.deepEqual(spent, { energy: 2, balm: 0 });
  if (phone) await page.locator('[data-touch-act]').tap();
  else await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.getElementById('enter-chooser')?.hidden && document.querySelectorAll('#enter-chooser-grid button').length > 3, null, { timeout: 5000 });
  await page.waitForTimeout(300);
}

/** Each tile as drawn: its name, pill, dim, picture opacity and the pill's colours. */
function readTiles(page) {
  return page.evaluate(() => [...document.querySelectorAll('#enter-chooser-grid button')].map((b) => {
    const pill = b.querySelector('.enter-chooser-lock');
    const ps = pill && getComputedStyle(pill);
    const box = pill?.getBoundingClientRect();
    const tile = b.getBoundingClientRect();
    return {
      label: b.querySelector('.feed-picker-choice-label')?.textContent || '',
      name: b.getAttribute('aria-label'),
      pill: pill?.textContent || '',
      lockIcon: Boolean(pill?.querySelector('svg.vm-lock')),
      pillColor: ps?.color || '',
      pillBg: ps?.backgroundColor || '',
      pillInside: box ? box.right <= tile.right + 0.5 && box.top >= tile.top - 0.5 && box.right > tile.right - 20 && box.top < tile.top + 20 : null,
      dim: b.classList.contains('is-nothing-open'),
      imgOpacity: Number(getComputedStyle(b.querySelector('img') || b).opacity),
    };
  }));
}

const lineNow = (page) => page.evaluate(() => document.getElementById('enter-chooser-sub').textContent);

/** The pill, the dim and the line, checked on the open chooser. */
async function checkChooser(page) {
  const tiles = await readTiles(page);
  const things = tiles.filter((t) => t.label !== 'Cancel');
  const pilled = things.filter((t) => t.pill);
  const dimmed = things.filter((t) => t.dim);
  assert.ok(pilled.length >= 2, `pills on the crowd: ${JSON.stringify(tiles)}`);
  assert.ok(dimmed.length >= 1, `a rooked, spent-on thing is dimmed: ${JSON.stringify(tiles)}`);
  for (const t of pilled) {
    assert.match(t.pill, /^\d+\/\d+$/);
    assert.ok(t.lockIcon, `${t.label}: the verb menu's lock icon`);
    assert.ok(t.pillInside, `${t.label}: the pill sits in the tile's top-right corner`);
    assert.ok(contrast(t.pillColor, t.pillBg) >= 4.5, `${t.label}: pill text ${t.pillColor} on ${t.pillBg} is ${contrast(t.pillColor, t.pillBg).toFixed(2)}:1`);
    const [locked, total] = t.pill.split('/').map(Number);
    assert.match(t.name, new RegExp(`, ${locked} of ${total} actions? locked$`));
  }
  for (const t of dimmed) {
    const [locked, total] = t.pill.split('/').map(Number);
    assert.equal(locked, total, `${t.label}: dimmed only with nothing open`);
    assert.ok(Math.abs(t.imgOpacity - 0.45) < 0.01, `${t.label}: the picture at 45% (${t.imgOpacity})`);
    assert.match(t.name, /, nothing open, /);
  }
  for (const t of things.filter((x) => !x.dim)) assert.equal(t.imgOpacity, 1, `${t.label}: not dimmed`);
  const garden = things.find((t) => t.label === 'Herb Garden');
  assert.ok(garden && !garden.pill && !garden.dim, 'the garden is tended plot by plot (no menu): no pill');
  return tiles;
}

describe('CHOOSERLOCK in Chrome, 1440x900', { skip: !playwright && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'chooser-lock-counts-1205 (Chrome)', waitMs: 30 * 60_000 });
    h.kill = setTimeout(() => { h.chrome?.close(); }, 55_000);
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1440, height: 900 } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15_000);
  });
  after(async () => {
    clearTimeout(h.kill);
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('pills, the dim and the line; each count is the menu\'s own', { timeout: 52_000 }, async () => {
    const page = h.page;
    const base = `http://127.0.0.1:${h.server.address().port}`;
    await openCrowdChooser(page, base);
    const tiles = await checkChooser(page);
    // The line follows the focus: the keys, then the mouse.
    const first = await lineNow(page);
    assert.match(first, /^\S.* · /);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(100);
    const second = await lineNow(page);
    const dimAt = tiles.findIndex((t) => t.dim);
    await page.locator(`#enter-chooser-grid button[data-index="${dimAt}"]`).hover();
    await page.waitForTimeout(100);
    const dimLine = await lineNow(page);
    assert.match(dimLine, /^[^·]+ · [^·]+ (is|are) locked$/, `the dimmed thing's line names only locked verbs: ${dimLine}`);
    assert.equal(await page.evaluate(() => document.querySelector('#enter-chooser-sub strong')?.textContent), dimLine.split(' · ')[0]);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, 'chooser-chrome-1440x900.png') });
    // Every tile with counts: the menu it opens shows the same open and locked verbs.
    const lines = [first, second];
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    const stand = await page.evaluate(() => { const p = globalThis.groddleQA.snapshot().player; return [p.x, p.y]; });
    for (let i = 0; i < tiles.length - 1; i++) {
      // I863: Enter stays on what was picked until you walk, so a step, then back on the same spot.
      await page.keyboard.press('ArrowLeft', { delay: 60 });
      await page.evaluate(([x, y]) => globalThis.groddleQA.placeAvatar(x, y), stand);
      await page.waitForTimeout(150);
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !document.getElementById('enter-chooser')?.hidden, null, { timeout: 5000 });
      await page.waitForTimeout(150);
      // It opens with the last pick lit: go on from there.
      const lit = await page.evaluate(() => Number(document.querySelector('#enter-chooser-grid button.is-selected')?.dataset.index) || 0);
      for (let k = lit; k !== i; k += Math.sign(i - lit)) await page.keyboard.press(i > lit ? 'ArrowRight' : 'ArrowLeft');
      await page.waitForTimeout(80);
      const line = await lineNow(page);
      lines[i] = line;
      // The tile in focus now, as drawn (the chooser is built again each time it opens).
      const tile = await page.evaluate(() => {
        const b = document.querySelector('#enter-chooser-grid button.is-selected');
        return { index: Number(b?.dataset.index), label: b?.querySelector('.feed-picker-choice-label')?.textContent || '', pill: b?.querySelector('.enter-chooser-lock')?.textContent || '', dim: Boolean(b?.classList.contains('is-nothing-open')) };
      });
      assert.equal(tile.index, i);
      if (tile.label === 'Herb Garden') {
        assert.equal(line, 'Herb Garden');
        await page.keyboard.press('Escape');
        continue;
      }
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !document.getElementById('verb-menu')?.hidden, null, { timeout: 5000 });
      const rows = await page.evaluate(() => [...document.querySelectorAll('#verb-menu-list .vm-row')].map((r) => {
        const w = r.querySelector('.vm-label')?.textContent || '';
        return { word: w.charAt(0).toUpperCase() + w.slice(1), locked: r.getAttribute('aria-disabled') === 'true' };
      }));
      const open = rows.filter((r) => !r.locked).map((r) => r.word);
      const locked = rows.filter((r) => r.locked).map((r) => r.word);
      assert.equal(tile.pill, locked.length ? `${locked.length}/${rows.length}` : '', `${tile.label}: pill as the menu (${JSON.stringify(rows)})`);
      assert.equal(tile.dim, open.length === 0);
      const expected = chooserLockText({ kind: 'item', label: line.split(' · ')[0] }, { open, locked, total: rows.length });
      assert.equal(line, expected, `tile ${i}: the line names the menu's verbs`);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('verb-menu')?.hidden, null, { timeout: 5000 });
      await page.waitForTimeout(150);
    }
    assert.ok(new Set(lines).size >= 2, `the line changes with the focus: ${JSON.stringify(lines)}`);
  });
});

describe('CHOOSERLOCK in WebKit, an iPhone at 390x844', { skip: !playwright && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    try {
      h.wk = await openBrowser({ engine: 'webkit', label: 'chooser-lock-counts-1205 (WebKit)', waitMs: 30 * 60_000 });
    } catch (e) {
      h.skip = `no WebKit (${e.message.split('\n')[0]})`;
      return;
    }
    h.kill = setTimeout(() => { h.wk?.close(); }, 55_000);
    const viewport = { width: 390, height: 844 };
    h.ctx = await h.wk.browser.newContext({ ...playwright.devices['iPhone 15 Pro'], viewport, screen: viewport, reducedMotion: 'reduce' });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15_000);
  });
  after(async () => {
    clearTimeout(h.kill);
    // WebKit's web process crashes when closed with the game running: leave the page first, then wait.
    await h.page?.goto('about:blank').catch(() => {});
    if (h.page) await new Promise((r) => setTimeout(r, 1000));
    await h.ctx?.close().catch(() => {});
    await h.wk?.close();
    await h.server?.stop();
  });

  it('the pill, the dim and the line on a phone, the chooser in its room', { timeout: 52_000 }, async (t) => {
    if (h.skip) return t.skip(h.skip);
    const page = h.page;
    const base = `http://127.0.0.1:${h.server.address().port}`;
    await openCrowdChooser(page, base, { phone: true });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('phone-layout')), true);
    const tiles = await checkChooser(page);
    const card = await page.evaluate(() => {
      const r = document.querySelector('#enter-chooser .feed-picker-card').getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
    assert.ok(card.left >= 0 && card.right <= 390 && card.top >= 0 && card.bottom <= 844, `the chooser on the screen: ${JSON.stringify(card)}`);
    const first = await lineNow(page);
    const dimAt = tiles.findIndex((x) => x.dim);
    // Act's drag steps the focus (ACTPRESS, enterChooser.step), as the arrow keys do.
    for (let k = 0; k < dimAt; k++) await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(150);
    const dimLine = await lineNow(page);
    assert.notEqual(dimLine, first);
    assert.match(dimLine, /^[^·]+ · [^·]+ (is|are) locked$/);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, 'chooser-webkit-iphone-390x844.png') });
  });
});

/**
 * Review of v0.90 (lane polish1202): a Snap Frame on a phone (384x748), solo. Its one verb, Choose a
 * Snap, is locked ("Snaps need an online character."), and the verb menu shows it as every locked
 * row is shown: muted, with the lock. The phone's Act button still read "Choose" in the lavender
 * that means a press does it, though a press only says why (bindVerbMenu's refusal).
 * Now Act follows the row it would choose (js/ui/verb-menu.js verbMenuLocked): on a locked row it
 * shows that row's lock and "Locked" in muted words, its reason in its label; a press still says why,
 * and a row that can be done reads Choose as before.
 *
 * Browser part: a phone (384x748, touch, Modern), solo, a Snap Frame hung at home (homedemo=decorate,
 * groddleHomePieces.place), a tap on it; then Act. Holds the browser lock.
 * Run: node --test tests/act-locked-verb-1202.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { ACT_CHOOSE_LABEL, ACT_LOCKED_LABEL, actMenuLook } from '../public/js/touch-controls.js?v=0bbc6974';
import { actVerbMenu, verbMenuLocked } from '../public/js/ui/verb-menu.js?v=c4efbb3b';
import { fakeControls } from './touch-fake-dom.js';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** A verb menu with just enough DOM for verb-menu.js: rows [label, 'ok' | 'locked' | 'wait', reason]. */
function fakeMenu(spec) {
  const doc = { activeElement: null };
  const rows = spec.map(([label, how, reason = '']) => {
    const row = {
      label,
      dataset: how === 'locked' && reason ? { vmReason: reason } : {},
      disabled: false,
      classList: { contains: (c) => c === 'vm-row' },
      getAttribute: (a) => (a === 'aria-disabled' && how !== 'ok' ? 'true' : null),
      getClientRects: () => [1],
      closest: (sel) => (sel === '.vm-row' ? row : null),
      matches: (sel) => sel === 'button',
      wait: how === 'wait',
    };
    return row;
  });
  const el = {
    ownerDocument: doc,
    contains: (n) => n === el || rows.includes(n),
    querySelector: (sel) => (sel === '[data-vm-wait]' ? rows.find((r) => r.wait) || null : null),
    querySelectorAll: () => rows,
  };
  return { el, rows, doc };
}

describe('Act follows a locked verb (Snap Frame, solo)', () => {
  it('verbMenuLocked: the row Act would choose is locked: its reason; a row that can be done: nothing', () => {
    const solo = fakeMenu([['Choose a Snap', 'locked', 'Snaps need an online character.']]);
    assert.equal(verbMenuLocked(solo.el), 'Snaps need an online character.', 'the frame\'s one verb, nothing lit yet');
    solo.doc.activeElement = solo.rows[0];
    assert.equal(verbMenuLocked(solo.el), 'Snaps need an online character.', 'lit');
    assert.equal(actVerbMenu(solo.el).locked(), 'Snaps need an online character.', 'Act\'s hands on the menu say so');
    assert.equal(verbMenuLocked(fakeMenu([['Hug', 'locked']]).el), true, 'locked with no reason given');

    const mixed = fakeMenu([['Water', 'locked', 'You need a Watering Can.'], ['Pet', 'ok']]);
    assert.equal(verbMenuLocked(mixed.el), '', 'nothing lit: Act chooses the first row that can be done');
    mixed.doc.activeElement = mixed.rows[0];
    assert.equal(verbMenuLocked(mixed.el), 'You need a Watering Can.', 'a locked row lit (the arrows) reads locked');
    mixed.doc.activeElement = mixed.rows[1];
    assert.equal(verbMenuLocked(mixed.el), '');

    const waiting = fakeMenu([['Pet', 'wait'], ['Talk to', 'ok']]);
    waiting.doc.activeElement = waiting.rows[0];
    assert.equal(verbMenuLocked(waiting.el), '', '#586: a menu waiting on the street keeps Act\'s presses, not locked');
    assert.equal(verbMenuLocked(null), '');
  });

  it('actMenuLook: no menu, a menu, a locked row', () => {
    assert.deepEqual(actMenuLook(null), { look: '', reason: '' });
    assert.deepEqual(actMenuLook({ choose() {} }), { look: 'open', reason: '' }, 'a chooser or a post (no locked()) reads Choose');
    assert.deepEqual(actMenuLook({ locked: () => '' }), { look: 'open', reason: '' });
    assert.deepEqual(actMenuLook({ locked: () => 'Snaps need an online character.' }), { look: 'locked', reason: 'Snaps need an online character.' });
    assert.deepEqual(actMenuLook({ locked: () => true }), { look: 'locked', reason: '' });
    assert.deepEqual(actMenuLook({ locked: () => { throw new Error('gone'); } }), { look: 'open', reason: '' });
  });

  it('the Act button: Locked with the lock on a locked row, Choose again on one that can be done; a press still chooses', () => {
    const state = { open: false, locked: 'Snaps need an online character.' };
    const log = [];
    const menu = { step: (n) => log.push(`step ${n}`), choose: () => log.push('choose'), locked: () => state.locked };
    const c = fakeControls({ install: { act: () => { log.push('act'); state.open = true; }, actMenu: () => (state.open ? menu : null) } });
    assert.equal(c.act.dataset.actLocked, undefined);
    c.act.fire('pointerdown', { clientX: 300, clientY: 500 });
    c.act.fire('pointerup', { clientX: 300, clientY: 500 });
    assert.deepEqual(log, ['act']);
    assert.equal(c.act.dataset.menu, 'open');
    assert.equal(c.act.dataset.actLocked, 'Snaps need an online character.', 'Act shows the row is locked');
    assert.notEqual(c.act.textContent, ACT_CHOOSE_LABEL, 'never Choose on a locked row');
    assert.match(c.act.innerHTML, new RegExp(`touch-act-lock[\\s\\S]*${ACT_LOCKED_LABEL}`), 'the lock and its word');
    assert.equal(c.act.getAttribute('aria-label'), 'Locked: Snaps need an online character.');
    c.act.fire('pointerdown', { clientX: 300, clientY: 500 });
    c.act.fire('pointerup', { clientX: 300, clientY: 500 });
    assert.deepEqual(log, ['act', 'choose'], 'a press still chooses it, which only says why');
    state.locked = '';
    c.act.fire('pointerdown', { clientX: 300, clientY: 500 });
    c.act.fire('pointerup', { clientX: 300, clientY: 500 });
    assert.equal(c.act.dataset.actLocked, undefined, 'a row that can be done');
    assert.equal(c.act.textContent, ACT_CHOOSE_LABEL);
  });

  it('game.js and the stylesheet: the pack\'s item card is followed too; Act locked looks like a locked row', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /if \(pop\) return \{ step: \(n\) => stepVerbRow\(pop, n\), choose: \(\) => chooseVerbRow\(pop\), locked: \(\) => verbMenuLocked\(pop\) \};/);
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    const rule = css.match(/\.touch-act\[data-act-locked\] \{[^}]*\}/)?.[0] || '';
    assert.match(rule, /color: var\(--text-muted\)/, 'muted, as [data-ui="modern"] #verb-menu .vm-row[aria-disabled="true"]');
    assert.match(rule, /cursor: not-allowed/);
    assert.doesNotMatch(rule, /--accent/, 'not the lavender Choose');
  });
});

describe('Act on a Snap Frame in the browser (phone 384x748, Modern, solo)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'act-locked-verb-1202', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 384, height: 748 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('a tap on the frame opens its locked Choose a Snap; Act reads Locked, not Choose, and a press says why', { timeout: 150_000 }, async () => {
    const page = h.page;
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&homedemo=decorate&awardautoclose=1`);
    await page.waitForFunction(() => globalThis.groddleHomePieces?.list?.().length, null, { timeout: 60_000 });
    await page.waitForTimeout(800);
    const uid = await page.evaluate(() => globalThis.groddleHomePieces.place('furniture_snap_frame', 300));
    assert.ok(uid != null, 'a Snap Frame on the wall');
    for (let k = 0; k < 3 && await page.evaluate(() => globalThis.groddleHomePieces.mode()); k++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
    await page.waitForTimeout(600);
    const verbs = await page.evaluate((u) => globalThis.groddleSnapFrame.verbs(u), uid);
    // I342: the frame's size (Change style) works solo too; Fit in the frame is online only (solo frames stay empty).
    assert.deepEqual(verbs.map((v) => [v.label, v.enabled]), [['Choose a Snap', false], ['Change style', true]], 'solo: Choose a Snap is locked');
    const act = page.locator('[data-touch-act]');
    assert.equal(await act.textContent(), 'Act', 'no menu yet');
    const p = await page.evaluate((u) => globalThis.groddleHomePieces.point(u), uid);
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForFunction(() => !document.getElementById('verb-menu')?.hidden, null, { timeout: 5000 });
    await page.waitForTimeout(400);
    const menu = await page.evaluate(() => [...document.querySelectorAll('#verb-menu .vm-row')].map((r) => [r.textContent.trim().replace(/^\d/, ''), r.getAttribute('aria-disabled') === 'true']));
    assert.deepEqual(menu, [['Choose a Snap', true], ['Change style', false]], 'the menu shows Choose a Snap locked');
    // I342: the menu lights Change style (it works); Act reads Choose for it. A step up lights the locked row.
    assert.equal((await act.textContent()).trim(), 'Choose', 'Act chooses the lit row that works');
    await page.focus('#verb-menu .vm-row');
    await page.waitForTimeout(400);
    const look = await act.evaluate((b) => ({ text: b.textContent.trim(), locked: b.dataset.actLocked ?? null, label: b.getAttribute('aria-label'), lock: Boolean(b.querySelector('.touch-act-lock')), color: getComputedStyle(b).color, row: getComputedStyle(document.querySelector('#verb-menu .vm-row')).color }));
    assert.notEqual(look.text, 'Choose', 'Act no longer reads Choose as if it works');
    assert.equal(look.text, 'Locked');
    assert.equal(look.locked, 'Snaps need an online character.');
    assert.equal(look.label, 'Locked: Snaps need an online character.');
    assert.ok(look.lock, 'the row\'s lock');
    assert.equal(look.color, look.row, 'in the locked row\'s muted colour');
    // A press still does what a tap on the row does: the menu stays and says why.
    await act.tap();
    await page.waitForTimeout(400);
    const after1 = await page.evaluate(() => ({ open: !document.getElementById('verb-menu')?.hidden, text: document.getElementById('verb-menu')?.innerText || '' }));
    assert.equal(after1.open, true, 'the menu stays');
    assert.match(after1.text, /Snaps need an online character\./);
  });
});

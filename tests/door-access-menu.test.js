/**
 * "Who can come in" on your own doors (js/door-access.js): the house's front door, each apartment's and treehouse's,
 * and the Magic Rock offer Open, Knock and Locked as the Home window does, for the home that door belongs to; and the
 * Home window's three buttons have a heading you can see.
 *
 * Browser part: the house door's menu, its choices and the Home window, Modern and Classic, 1280x800 and a phone's
 * 390x844. The site is stood in for in the page (three lines of neighbours-mp-feature.js). Holds the browser lock.
 * Run: node --test tests/door-access-menu.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOOR_ACCESS_TEXT, DOOR_ACCESS_VERB, doorAccessVerb, resetDoorAccess } from '../public/js/door-access.js?v=984cbe5d';
import { PLACE_ACCESS_TEXT, placeDoorMarkup } from '../public/js/neighbours-mp.js?v=cfb5d10c';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const settle = () => new Promise((r) => setTimeout(r, 0));

/** An engine whose site keeps `state` and answers setPlaceAccess with `answer`. */
function fakeEngine(state, { mode = 'multiplayer', answer = true, load = null } = {}) {
  const e = {
    mode, state, sets: [], loads: 0, toasts: [], redrawn: [],
    toast: (t) => e.toasts.push(t),
    refreshVerbMenu: (t) => e.redrawn.push(t),
    query(hook, ...a) {
      if (hook === 'placeAccess') return e.state;
      if (hook === 'placeAccessLoad') { e.loads += 1; if (load) e.state = load; return Promise.resolve(e.state); }
      if (hook === 'setPlaceAccess') { e.sets.push(a.slice(0, 2)); return Promise.resolve(typeof answer === 'function' ? answer(e, a) : answer); }
      return null;
    },
  };
  return e;
}
const mine = { access: { house: 'knock', apartment: 'open', 'apartment:1': 'locked', treehouse: 'knock' }, places: { house: true, apartment: true, 'apartment:1': true, treehouse: false } };

beforeEach(() => resetDoorAccess());

describe('the row', () => {
  it('offers the Home window\'s three, the one in force marked, each door its own', () => {
    const e = fakeEngine(mine);
    const v = doorAccessVerb(e, 'house');
    assert.deepEqual([v.id, v.label, v.enabled], [DOOR_ACCESS_VERB, 'who can come in', true]);
    assert.equal(v.heading, 'Who can come in');
    assert.deepEqual(v.choices.map((c) => [c.label, c.value, c.current]), [['Open', 'open', false], ['Knock', 'knock', true], ['Locked', 'locked', false]]);
    assert.equal(v.tooltip, PLACE_ACCESS_TEXT.knockTip('house'));
    const on = (p) => doorAccessVerb(e, p).choices.find((c) => c.current).value;
    assert.deepEqual([on('apartment'), on('apartment:1')], ['open', 'locked']);
  });

  it('is not there offline, nor for a place that is not yours', async () => {
    assert.equal(doorAccessVerb(fakeEngine(mine, { mode: 'solo' }), 'house'), null);
    const e = fakeEngine(mine);
    assert.equal(doorAccessVerb(e, 'treehouse').enabled, false, 'asked once: a home just bought is not named yet');
    await settle();
    assert.equal(doorAccessVerb(e, 'treehouse'), null);
    assert.equal(e.loads, 1);
  });

  it('waits for the site, then draws the open menu again; says so when the site is out of reach', async () => {
    const door = {};
    const e = fakeEngine(null, { load: mine });
    const v = doorAccessVerb(e, 'house', door);
    assert.deepEqual([v.enabled, v.reason, v.choices], [false, DOOR_ACCESS_TEXT.checking, undefined]);
    doorAccessVerb(e, 'house', door);
    assert.equal(e.loads, 1, 'not asked on every draw');
    await settle();
    assert.deepEqual(e.redrawn, [door]);
    assert.equal(doorAccessVerb(e, 'house', door).enabled, true);
    resetDoorAccess();
    const dead = fakeEngine(null);
    doorAccessVerb(dead, 'house');
    await settle();
    assert.equal(doorAccessVerb(dead, 'house').reason, DOOR_ACCESS_TEXT.unknown);
  });

  it('a choice is the Home window\'s own setter; the one in force sends nothing; one change at a time', async () => {
    let done;
    const e = fakeEngine(mine, { answer: () => new Promise((r) => { done = r; }) });
    const v = doorAccessVerb(e, 'apartment:1');
    assert.equal(await v.choose('locked'), true);
    assert.deepEqual(e.sets, []);
    const first = v.choose('open');
    assert.equal(await v.choose('knock'), false);
    assert.deepEqual(e.toasts, [PLACE_ACCESS_TEXT.busy]);
    done(true);
    assert.equal(await first, true);
    assert.deepEqual(e.sets, [['apartment:1', 'open']]);
  });

  it('a refusal keeps the old setting, and the setter has said why', async () => {
    const e = fakeEngine(mine, { answer: false });
    assert.equal(await doorAccessVerb(e, 'house').choose('open'), false);
    assert.equal(doorAccessVerb(e, 'house').choices.find((c) => c.current).value, 'knock');
    const set = read('public/js/features/neighbours-mp-feature.js');
    assert.match(set.slice(set.indexOf('async function setAccess('), set.indexOf('async function loadVisitors(')), /catch \(err\) \{\s+notice\(err\?\.message \|\| T\.failed, 3600\);\s+return false;/);
  });
});

describe('where it is', () => {
  it('your own doors only, each by its room', () => {
    const homes = read('public/js/features/homes-feature.js');
    const door = homes.slice(homes.indexOf("target?.classId !== 'home_door' || target.state?.room !== 'street'"));
    assert.match(door.slice(0, 900), /onOwnHomeStreet\(\) \|\| !engine\.homeContext\?\.\(\)\.inHome\) return null;[\s\S]*doorAccessVerb\(engine, 'house', target\)/);
    assert.match(homes.slice(homes.indexOf('function magicRockVerbs('), homes.indexOf('function talkToRock(')), /doorAccessVerb\(engine, 'house', target\)/);
    const tree = read('public/js/features/treehouse-feature.js');
    assert.match(tree.slice(tree.indexOf('if (s.owned) {'), tree.indexOf("v('treehouse_sell'")), /doorAccessVerb\(engine, placeName\('treehouse', mine\?\.room\), target\)/);
    const apt = read('public/js/features/quarter-feature.js');
    assert.match(apt.slice(apt.indexOf('if (apartment && row.owner.id === myId(engine)) {'), apt.indexOf('// Someone else\'s apartment')), /doorAccessVerb\(engine, placeName\('apartment', roomAt\(engine, engine\.street\?\.tsid, lot\)\), target\)/);
  });

  it('the Home window\'s buttons have a heading, and nothing without a door', () => {
    const html = placeDoorMarkup('apartment:1', mine);
    assert.match(html, /role="radiogroup"[^>]*><span class="home-door-head" aria-hidden="true">Who can come in<\/span><button/);
    assert.equal(placeDoorMarkup('treehouse', mine), '');
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
const SHOTS = process.env.GRODDLE_SHOTS || '';

/** neighbours-mp-feature.js with the site stood in for, and door-access.js told it is online. */
function standIn(src) {
  const swap = (from, to) => { assert.ok(src.includes(from), from); src = src.replace(from, () => to); };
  swap('return ensure(engine)?.access || null;', 'return (window.qaDoors ??= { access: { house: "knock" }, places: { house: true } });');
  swap('return ensure(engine)?.setAccess(place, value) ?? Promise.resolve(false);', `
    if (window.qaDoorsDown) { engine.toast?.("That didn't work. Try again in a moment.", 3600); return Promise.resolve(false); }
    window.qaDoors = { ...window.qaDoors, access: { ...window.qaDoors.access, [place]: value } };
    engine.toast?.(value === 'locked' ? 'Your house is locked. Only key holders can come in.' : 'Door set.', 3200);
    return Promise.resolve(true);`);
  return src;
}

describe('in the browser', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    if (SHOTS) mkdirSync(SHOTS, { recursive: true });
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'door-access-menu', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  const DESK = { viewport: { width: 1280, height: 800 } };
  const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  for (const [name, context, query] of [['modern', DESK, ''], ['classic', DESK, '&ui=classic'], ['phone', PHONE, ''], ['phone-classic', PHONE, '&ui=classic']]) {
    it(`${name}: the door's menu, its three choices, a change, a failure and the Home window's heading`, { timeout: 120_000 }, async () => {
      const ctx = await h.chrome.browser.newContext({ deviceScaleFactor: 1, ...context });
      try {
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const js = (body) => (r) => r.fulfill({ contentType: 'text/javascript', body });
        await page.route(/\/features\/neighbours-mp-feature\.js(\?|$)/, js(standIn(read('public/js/features/neighbours-mp-feature.js'))));
        await page.route(/\/js\/door-access\.js(\?|$)/, js(read('public/js/door-access.js').replace("engine?.mode !== 'multiplayer' || ", '')));
        await page.route(/\/game\.js(\?|$)/, js(read('public/game.js').replace("engine.mode === 'multiplayer' ? features.query('placeAccess', engine) : null", "features.query('placeAccess', engine)")));
        await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&resetgame=1&fresh=1&questoffer=off&hstip=0&prompt=off&awardautoclose=1&seasondate=2026-07-01&homedemo=home${query}`);
        await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.querySelector('canvas')?.dataset.homePlace === 'street' && window.groddleQA?.snapshot?.().interactables?.some((t) => t.classId === 'home_door'), null, { timeout: 60_000 });
        await page.waitForTimeout(1500);
        const shot = (what) => (SHOTS ? page.screenshot({ path: join(SHOTS, `1804-${name}-${what}.png`) }) : null);
        const find = () => page.evaluate(() => window.groddleQA.snapshot().interactables.find((x) => x.classId === 'home_door'));
        const openDoor = async () => {
          const t = await find();
          await page.evaluate(([x, y]) => window.groddleQA.placeAvatar(x - 60, y - 10), [t.x, t.y]);
          await page.waitForTimeout(700);
          const at = await find();
          await page.mouse.click(at.page.x, at.page.y);
        };
        const rows = () => page.evaluate(() => [...document.querySelectorAll('#verb-menu-list .vm-row')].map((r) => [r.dataset.verb || 'back', r.getAttribute('aria-checked'), r.getAttribute('aria-disabled')]));
        await openDoor();
        await page.waitForSelector('#verb-menu:not([hidden]) [data-verb="place_access"]', { timeout: 10_000 });
        await shot('menu');
        const top = await rows();
        assert.equal(top.filter(([id]) => id === 'place_access').length, 1);
        await page.click('#verb-menu [data-verb="place_access"]');
        assert.deepEqual(await rows(), [['back', null, null], ['place_access:open', 'false', null], ['place_access:knock', 'true', null], ['place_access:locked', 'false', null]]);
        await page.waitForTimeout(150);
        await shot('choices');
        const fits = await page.evaluate(() => { const b = document.querySelector('#verb-menu .verb-menu-card').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight; });
        assert.equal(fits, true);
        // By key: the focus starts on the one in force; down one and Enter is Locked.
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => window.qaDoors.access.house === 'locked', null, { timeout: 5000 });
        assert.equal(await page.evaluate(() => document.getElementById('verb-menu').hidden), true);
        await page.waitForTimeout(300);
        await shot('said');
        // A refusal keeps Locked.
        await page.evaluate(() => { window.qaDoorsDown = true; });
        await openDoor();
        await page.click('#verb-menu [data-verb="place_access"]');
        await page.click('#verb-menu [data-verb="place_access:open"]');
        await page.waitForTimeout(200);
        assert.equal(await page.evaluate(() => window.qaDoors.access.house), 'locked');
        // The Home window.
        await page.evaluate(() => document.getElementById('home-btn').click());
        await page.waitForSelector('#home-body .home-door-head', { timeout: 10_000 });
        await page.waitForTimeout(400);
        await shot('home');
        const head = await page.evaluate(() => {
          const door = document.querySelector('#home-body .home-place-door');
          const el = door.querySelector('.home-door-head');
          const r = document.createRange();
          r.selectNodeContents(el);
          const t = r.getBoundingClientRect();
          const b = door.getBoundingClientRect();
          const tops = [...door.querySelectorAll('.home-door-opt')].map((o) => Math.round(o.getBoundingClientRect().top));
          return { text: el.textContent, inside: t.left >= b.left && t.right <= b.right && t.height > 5, above: tops.every((y) => y >= t.bottom - 1), oneRow: new Set(tops).size === 1, on: door.querySelector('[aria-checked="true"]').dataset.doorValue };
        });
        assert.deepEqual(head, { text: 'Who can come in', inside: true, above: true, oneRow: true, on: 'locked' });
        assert.deepEqual(errors, []);
      } finally { await ctx.close(); }
    });
  }
});

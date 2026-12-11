/**
 * Report #1134: inside a Group Hall's Community Machine Room, clicking the arched door offered
 * "Enter" (beside "Go to the hall room") even though that choice takes you outside to the hall
 * street. The way out now reads "Exit" (keeping "Enter" for doors that go in).
 *
 * I415 (Austin 2026-12-11): the machine room is reached from the Hall Room now, so the arch's Exit
 * goes back into the Hall Room, the one way out: "Go to the hall room" is gone, and a click goes
 * straight through (a door with one verb, #385). The hall building's door outside says "Enter the
 * Hall" (group-hall-social-feature verbOverride; doors-feature's own word for it stays Enter).
 * Lane hallobby (Austin 2026-12-11): the machine room's door is in the middle of the Hall Room now, and
 * the Exit comes back to it: you stand beside the middle door.
 *
 * Run: node --test tests/machine-room-exit-verb-1134.test.js (GRODDLE_TEST_PURE=1: pure only).
 */
import assert from 'node:assert/strict';
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { doorsFeature } from '../public/js/features/doors-feature.js?v=dc0489ae';
import { groupHallSocialFeature } from '../public/js/features/group-hall-social-feature.js?v=992fe127';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=7f9e97a5';
import { HALL_ROOM_TSIDS } from '../public/js/group-hall-room.js?v=eec41a69';
import { OPEN_HALL_STREETS } from '../public/js/group-hall-lot.js?v=bf0ae0dc';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));

describe('#1134: the Community Machine Room door labels the way out as Exit (pure)', () => {
  it('every Group Hall machine room door offers one Exit (not Enter), back to the Hall Room online', () => {
    const engine = { inv: { slots: [] }, mode: 'multiplayer', query: (h) => (h === 'realtimeClient' ? { state: 'online' } : null) };
    for (const tsid of HALL_ROOM_TSIDS) {
      const s = street(tsid);
      assert.equal(s.doors.length, 1, `${tsid} has one door`);
      const target = { classId: 'street_door', featureId: 'doors', door: s.doors[0] };
      const own = doorsFeature.verbsFor(target, { ...engine, streetTsid: tsid });
      assert.deepEqual(own.map((v) => v.label), ['Exit'], `${tsid}: its own (a hall with no Hall Room)`);
      assert.equal(own[0].id, 'enter', `${tsid}: verb id stays enter for door routing`);
      const job = String(Number(tsid.slice(-5)));
      if (!OPEN_HALL_STREETS.includes(job)) continue;
      const menu = groupHallSocialFeature.verbOverride(target, { ...engine, streetTsid: tsid });
      assert.deepEqual(menu.map((v) => [v.id, v.label, v.tooltip]), [['enter', 'Exit', 'Back to the Hall Room']], tsid);
    }
    assert.equal(groupHallSocialFeature.extraVerbs, undefined, 'no "Go to the hall room" beside it');
  });

  it('public Community Machine Rooms label their interior door Exit too', () => {
    const engine = { inv: { slots: [] } };
    for (const tsid of ['GCR101Q98A12EHH', 'GIF16EM56A12FSB', 'GA9MU59GB792T80']) {
      const s = street(tsid);
      const target = { classId: 'street_door', featureId: 'doors', door: s.doors[0] };
      const own = doorsFeature.verbsFor(target, { ...engine, streetTsid: tsid });
      assert.equal(own[0].label, 'Exit', `${tsid} (${s.label})`);
    }
  });

  it('the exterior hut door on every hall street still offers Enter: "Enter the Hall" online (I415)', () => {
    const engine = { inv: { slots: [] } };
    const online = { ...engine, mode: 'multiplayer', query: (h) => (h === 'realtimeClient' ? { state: 'online' } : null) };
    for (const [job, row] of Object.entries(HALL_STREET_JOBS)) {
      const s = street(row.tsid);
      const hutDoor = s.doors.find((d) => d.id === 'door_group_hall_room');
      assert.ok(hutDoor, `hall ${job} has hut door`);
      const target = { classId: 'street_door', featureId: 'doors', door: hutDoor };
      const own = doorsFeature.verbsFor(target, engine);
      assert.equal(own[0].label, 'Enter', `hall ${job} exterior hut door`);
      if (!OPEN_HALL_STREETS.includes(job)) continue;
      assert.deepEqual(groupHallSocialFeature.verbOverride(target, { ...online, streetTsid: row.tsid }).map((v) => [v.id, v.label]), [['enter', 'Enter the Hall']], `hall ${job}`);
    }
  });
});

let chromium = null;
if (process.env.GRODDLE_TEST_PURE !== '1') {
  try {
    chromium = (await import('playwright')).chromium;
  } catch {
    /* no Playwright */
  }
}

describe('#1134 in Chrome: the machine room arch door is one Exit, back into the Hall Room by its middle door (I415, hallobby)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'machine-room-exit-verb-1134 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('a right-click on the arch door shows one Exit; a click goes through into the Hall Room', { timeout: 60_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    const tab = await ctx.newPage();
    try {
      await tab.goto(`${base}/play/?autostart=1&fresh=1&questoffer=off&halldemo=built&hallstart=machine`);
      await tab.waitForFunction(() => window.groddleQA?.snapshot?.()?.interactables?.some((t) => t.classId === 'street_door'), null, { timeout: 40_000 });
      await tab.waitForTimeout(1200);
      await tab.evaluate(() => {
        const s = window.groddleQA.snapshot();
        const d = s.interactables.find((x) => x.classId === 'street_door');
        window.groddleQA.placeAvatar(d.x - 140, s.player.y - 10);
      });
      await tab.waitForTimeout(800);
      const at = await tab.evaluate(() => window.groddleQA.snapshot().interactables.find((x) => x.classId === 'street_door')?.page);
      await tab.mouse.click(at.x, at.y - 80, { button: 'right' });
      await tab.waitForTimeout(600);
      const labels = await tab.evaluate(() => [...document.querySelectorAll('#verb-menu button')]
        .filter((b) => b.getClientRects().length)
        .map((b) => b.textContent.replace(/^\s*\d+\s*/, '').trim()));
      if (process.env.OUT) await tab.screenshot({ path: join(process.env.OUT, 'machine-room-door-1134.png') });
      assert.deepEqual(labels, ['Exit']);
      await tab.keyboard.press('Escape');
      await tab.waitForTimeout(300);
      await tab.mouse.click(at.x, at.y - 80);
      await tab.waitForFunction(() => document.querySelector('canvas')?.dataset.hallSocial === 'room:692', null, { timeout: 15_000 });
      await tab.waitForFunction(() => window.groddleQA.snapshot().interactables.some((x) => x.classId === 'group_hall_machine_door'), null, { timeout: 15_000 });
      const by = await tab.evaluate(() => {
        const s = window.groddleQA.snapshot();
        const d = s.interactables.find((x) => x.classId === 'group_hall_machine_door');
        return { player: Math.round(s.player.x), door: Math.round(d.x) };
      });
      assert.ok(Math.abs(by.player - by.door) <= 100, `beside the middle door: ${JSON.stringify(by)}`);
    } finally {
      await ctx.close();
    }
  });
});

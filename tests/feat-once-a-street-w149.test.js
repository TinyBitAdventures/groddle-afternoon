/**
 * W149 (Austin 2026-12-25, "as in Glitch"): each player's line of the Incantations counts once a street
 * (locations/location.js 4522-4570: incantations_redux[pc.tsid]), so groups tour the world. The realtime
 * server hears the lines and counts them (groddle-afternoon-server feats_chain.go, feats_chain_test.go);
 * this is the page's half: it follows the server's word, reports nothing, and its Feat window says so.
 * Run: node --test tests/feat-once-a-street-w149.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { applyServerChain, createFeatState } from '../public/js/feats.js?v=ddcc8206';
import { runFromServer } from '../public/js/feats-mp.js?v=95831364';

const PUBLIC = join(import.meta.dirname, '..', 'public');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('the chain as the server tells it', () => {
  it("your counted line is yours, and the next line is the server's to say", () => {
    const s = createFeatState();
    const one = applyServerChain(s, { by: 7, name: 'Ada', step: 1, points: 1, next: 2 }, true);
    assert.deepEqual([one.ok, one.participant, one.points, one.firstContribution, s.nextStep], [true, 'Ur', 1, true, 2]);
    const two = applyServerChain(s, { by: 9, name: 'Bo', step: 2, points: 2, next: 3 });
    assert.equal(two.activityLine, 'Bo got two points for The Incantations of Absurdity chain.');
    const three = applyServerChain(s, { by: 3, name: 'Cy', step: 3, points: 3, next: 1 });
    assert.deepEqual([three.chainCompleted, three.chainParticipants, s.nextStep, s.personalPoints, s.totalPoints], [true, ['Ur', 'Bo', 'Cy'], 1, 1, 6]);
  });
  it('already spoken here: nothing counts, the chain stays where it is', () => {
    const s = createFeatState();
    applyServerChain(s, { by: 7, name: 'Ada', step: 1, next: 2 }, true);
    const again = applyServerChain(s, { by: 7, already: true, next: 2 }, true);
    assert.deepEqual([again.ok, again.already, again.broken, s.nextStep, s.totalPoints], [false, true, false, 2, 1]);
  });
  it('broken, and coming onto a street part way through', () => {
    const s = createFeatState();
    assert.equal(applyServerChain(s, { next: 3, said: false, counts: true }), null);
    assert.equal(s.nextStep, 3);
    const last = applyServerChain(s, { by: 3, name: 'Cy', step: 3, next: 1 });
    assert.deepEqual([last.ok, last.points, last.chainCompleted], [true, 3, false], 'not told as three names it did not hear');
    applyServerChain(s, { by: 3, name: 'Cy', step: 1, next: 2 });
    const broke = applyServerChain(s, { by: 9, name: 'Bo', broken: true, next: 1 });
    assert.deepEqual([broke.broken, broke.activityLine, s.nextStep], [true, 'Oops! The incantation chain has been broken!', 1]);
  });
  it('only a run the server marks is counted that way; the page reports nothing in one', () => {
    assert.equal(runFromServer({ feat: 'makeup_feat_redux', run: 1, chain: { next: 1 } }).chain, true);
    assert.equal('chain' in runFromServer({ feat: 'makeup_feat_redux', run: 1 }), false, 'a run from before keeps the old rule');
    const src = readFileSync(join(PUBLIC, 'js/features/solo-feats-feature.js'), 'utf8');
    const report = src.slice(src.indexOf('function mpReport('), src.indexOf('function flushOwed('));
    assert.ok(report.indexOf('run?.chain && featId === INCANTATIONS') > 0 && report.indexOf('run?.chain') < report.indexOf('oweReport('));
  });
});

describe('the Feat window', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: PUBLIC });
    h.chrome = await openBrowser({ label: 'feat-once-a-street', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => { await h.chrome?.close(); await h.server?.stop(); });
  const look = async (street) => {
    const page = await (await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&featboarddemo=12&featboardfeat=makeup_feat_redux&featboardstreet=${street}`, { timeout: 120_000 });
    await page.waitForSelector('#feat-panel [data-feat="makeup_feat_redux"]', { state: 'attached', timeout: 60_000 });
    await page.waitForTimeout(2500);
    if (await page.evaluate(() => document.getElementById('feat-panel').hidden)) await page.keyboard.press('h');
    await page.waitForSelector('#feat-panel:not([hidden]) #feat-chain', { timeout: 10_000 });
    await page.waitForTimeout(800);
    if (process.env.FEAT_SHOTS) await page.screenshot({ path: join(process.env.FEAT_SHOTS, `feat-${street}.png`) });
    const got = await page.evaluate(() => {
      const say = document.getElementById('feat-say');
      return { copy: document.getElementById('feat-copy').textContent, prompt: document.getElementById('feat-prompt').textContent, say: say.hidden ? null : say.textContent };
    });
    await page.close();
    return got;
  };
  it("a street you have not spoken on: the next line's button", { timeout: 200_000 }, async () => {
    const got = await look('new');
    assert.equal(got.say, 'Put line 1 in Local chat');
    assert.match(got.copy, /Each street counts you once/);
  });
  it('one you have: no button, and where to go', { timeout: 200_000 }, async () => {
    const got = await look('said');
    assert.equal(got.say, null);
    assert.equal(got.prompt, "You've already said your line on this street. Try another street!");
  });
  it('a home or another place the lines do not count', { timeout: 200_000 }, async () => {
    const got = await look('off');
    assert.equal(got.say, null);
    assert.equal(got.prompt, 'The lines count out on the streets, not in here.');
  });
});

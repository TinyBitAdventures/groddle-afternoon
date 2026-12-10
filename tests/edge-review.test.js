/**
 * EDGE REVIEW (lane edgeview, Austin 2026-12-07): /play/?edgereview=1 is a solo practice copy that puts
 * the player at a street's right end, on the floor, with the Social drawer open (the view #1042 saw),
 * and a panel (js/edge-review-qa.js) that steps street to street and records the ones that look wrong.
 * The pure parts, the status data (tools/street-ext/build.mjs writes public/assets/edge-review.json),
 * then the link in Chrome: the panel, Next twice, the player at the right end with the drawer open, and
 * no boot notice or Qurazy Quoin in the view.
 * Holds the browser lock (about 15 s).
 * Run: node --test tests/edge-review.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { edgeStatus, inFilter, marksJson, reviewOrder, startIndex, statusText, stepIndex } from '../public/js/edge-review-qa.js?v=047cab91';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const STREETS = json('public/assets/streets/index.json').streets;
const EXT = json('public/assets/street-ext/index.json').streets;
const REVIEW = json('public/assets/edge-review.json');
const SWITCHBACK = 'GLI4HC7IO2E1U31';

describe('edge review: order, status, stepping', () => {
  const order = reviewOrder(STREETS);

  it('reviews every street once, by region then name', () => {
    assert.equal(order.length, Object.keys(STREETS).length);
    assert.equal(new Set(order).size, order.length);
    for (let i = 1; i < order.length; i++) assert.ok(String(STREETS[order[i - 1]].hubName || '').localeCompare(String(STREETS[order[i]].hubName || '')) <= 0);
  });

  it('gives every street one status from the street-ext data', () => {
    const veto = json('tools/street-ext/vetoed.json').streets;
    for (const t of order) {
      const st = edgeStatus(t, { extended: EXT, review: REVIEW });
      if (EXT[t]) assert.equal(st.kind, 'extended', t);
      else if (veto[t]) assert.equal(st.kind, 'vetoed', t);
      else assert.ok(st.kind === 'not' && st.reason, `${t}: a reason it keeps its old edge`);
    }
    const sw = edgeStatus(SWITCHBACK, { extended: EXT, review: REVIEW });
    assert.ok(sw.capped > 0 && /capped/.test(statusText(sw)), 'Switchback (#1042) shows its capped layer');
    assert.ok(inFilter(sw, 'capped') && !inFilter(sw, 'vetoed'));
  });

  it('starts from a TSID or a 1-based index and steps within a filter, wrapping', () => {
    assert.equal(startIndex(SWITCHBACK.toLowerCase(), order), order.indexOf(SWITCHBACK));
    assert.equal(startIndex('1', order), 0);
    assert.equal(startIndex(String(order.length + 1), order), -1);
    assert.equal(stepIndex(['a', 'b', 'c'], 2, 1), 0);
    assert.equal(stepIndex(['a', 'b', 'c'], 0, -1), 2);
    assert.equal(stepIndex(['a', 'b', 'c'], 0, 1, (t) => t === 'c'), 2);
    assert.equal(stepIndex(['a', 'b'], 0, 1, () => false), -1);
    const out = JSON.parse(marksJson({ [SWITCHBACK]: { name: 'Switchback', note: 'hole' } }, order));
    assert.equal(out.count, 1);
    assert.equal(out.marks[0].index, order.indexOf(SWITCHBACK) + 1);
  });
});

let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

describe('edge review link in the browser', { skip: !pw && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import(join(root, 'tools/qa/serve.mjs'));
    h.server = await startServer({ root: join(root, 'public') });
    h.openBrowser = (await import(join(root, 'tools/qa/browser.mjs'))).openBrowser;
  });
  after(async () => { await h.server?.stop(); });

  it('opens on a street\'s right end with the drawer open, and Next twice lands the same way', { timeout: 32 * 60_000 }, async () => { // the browser lock can be waited for up to 30 min
    const b = await h.openBrowser({ label: 'edge review', waitMs: 30 * 60_000 });
    const seen = [];
    try {
      const ctx = await b.browser.newContext({ viewport: { width: 1600, height: 900 } });
      const page = await ctx.newPage();
      page.setDefaultTimeout(30_000);
      await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?edgereview=1&street=${SWITCHBACK}`);
      const ready = (tsid) => page.waitForFunction((t) => {
        const r = document.getElementById('edge-review');
        return r?.dataset.state === 'ready' && (!t || r.dataset.tsid !== t);
      }, tsid, { timeout: 40_000 });
      const look = () => page.evaluate(() => {
        const r = document.getElementById('edge-review');
        const s = window.groddleQA.snapshot();
        return {
          ...r.dataset,
          name: r.querySelector('.er-name').textContent,
          idx: r.querySelector('.er-idx').textContent,
          status: r.querySelector('.er-status').textContent,
          street: s.street?.tsid,
          x: s.player.x,
          onGround: s.player.onGround,
          rest: Boolean(window.groddleQA.cameraFrame()?.rest?.x),
          practice: document.documentElement.dataset.practice,
          url: location.search,
          qurazy: document.querySelector('canvas')?.dataset.qurazyRoll || '',
          packLast: document.querySelector('canvas')?.dataset.packLast || '',
          notices: (document.body.innerText.match(/Qurazy Quoin|slots now|begins on|loaded\. Press/g) || []),
        };
      });
      await ready(null);
      seen.push(await look());
      for (let k = 0; k < 2; k++) {
        const from = seen.at(-1).tsid;
        await page.click('#edge-review .er-next');
        await ready(from);
        seen.push(await look());
      }
      await ctx.close();
    } finally { await b.close(); }
    const [first, , last] = seen;
    assert.equal(first.tsid, SWITCHBACK, JSON.stringify(first));
    assert.equal(first.name, 'Switchback');
    assert.match(first.idx, /^\d+ \/ \d+$/);
    assert.match(first.status, /Extended .* capped/);
    assert.equal(first.practice, '1', 'a practice copy: the saved game is untouched');
    assert.match(first.url, /questoffer=off/);
    assert.equal(Number(last.index), Number(first.index) + 2, 'Next twice: two streets on');
    for (const s of seen) {
      const { bounds } = json(`public/assets/streets/${s.tsid}.json`);
      const W = bounds.r - bounds.l;
      assert.equal(s.street, s.tsid, JSON.stringify(s));
      assert.ok(s.x >= W - 60, `${s.name}: at the right end (${s.x} of ${W})`);
      assert.ok(s.onGround && s.rest, `${s.name}: on the floor, the camera at rest`);
      assert.equal(s.drawer, 'open', `${s.name}: the Social drawer open`);
      assert.equal(s.side, 'right');
      // A clear view: no boot notices, no Qurazy Quoin (qurazy=off), on the first street and after each Next.
      assert.deepEqual(s.notices, [], `${s.name}: notices ${s.notices}`);
      assert.match(s.qurazy, /^skip:off/, `${s.name}: ${s.qurazy}`);
      assert.equal(s.packLast, '');
    }
  });
});

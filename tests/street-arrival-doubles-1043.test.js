/**
 * Report #1043 (desktop, a Quarter street): "my released pig and chicken show up twice"; after naming
 * one, one copy vanished, and next time both showed the new name. The save held one row per animal:
 * the street drew each row twice.
 *
 * game.js enterStreet clears the old street, then awaits the new street's files before the features'
 * onStreetEnter, and frames run meanwhile. The husbandry feature's tick drew the street's rows in that
 * gap (spawnStreet), then onStreetEnter reset its "drawn" marker without removing them and the next
 * tick drew them all again: two copies on one row and one path, after every walk or teleport arrival
 * (never on a page load). Its other rows (Batterflies, Guano and Plop piles) doubled the same way, and
 * a doubled pile paid twice (removePile takes one copy).
 *
 * Fixed at the root (js/feature-host.js): between a street's clear and its onStreetEnter the street is
 * arriving, and a feature that owns street content (has onStreetEnter) is not ticked. And each
 * husbandry draw is idempotent: a row's earlier copy goes before it is drawn (undrawCopies).
 *
 * Run: node --test tests/street-arrival-doubles-1043.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { husbandryDrawnRows, undrawCopies } from '../public/js/features/animal-husbandry-feature.js?v=55f96a40';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('#1043 the feature host: no street content ticks while a street is arriving', () => {
  const ticks = [];
  const street = { id: 'street-owner', onStreetEnter() { ticks.push('enter'); }, onTick() { ticks.push('street'); } };
  const global = { id: 'global', onTick() { ticks.push('global'); } };
  const host = createFeatureHost([street, global], { onError: () => {} });
  const tick = () => host.tick(16, 0, {});

  it('a street on its way in: only features with no onStreetEnter tick; after onStreetEnter, all', () => {
    ticks.length = 0;
    host.streetClear({}, { arriving: true });
    assert.equal(host.arriving(), true);
    tick();
    tick();
    assert.deepEqual(ticks, ['global', 'global'], 'the street owner waits for its street');
    host.streetEnter({}, {});
    assert.equal(host.arriving(), false);
    tick();
    assert.deepEqual(ticks, ['global', 'global', 'enter', 'street', 'global']);
  });

  it('any other clear (a home, a quest room: no onStreetEnter follows) ticks every feature as before', () => {
    ticks.length = 0;
    host.streetClear({}, { arriving: true });
    host.streetClear({});
    assert.equal(host.arriving(), false);
    tick();
    assert.deepEqual(ticks, ['street', 'global']);
  });

  it('game.js: only enterStreet clears as an arrival, after the street is named and before onStreetEnter', () => {
    const game = read('public/game.js');
    assert.equal((game.match(/clearWorldEntities\(\{ arriving: true \}\)/g) || []).length, 1);
    assert.match(game, /features\.streetClear\(engine, \{ arriving(?:, inPlace: keepWindows === true)? \}\);/);
    const body = game.slice(game.indexOf('async function enterStreet('), game.indexOf('features.streetEnter(data, engine, opts);'));
    assert.ok(body.indexOf('currentStreetTsid = data.tsid;') < body.indexOf('clearWorldEntities({ arriving: true });'));
    // The street's art loads (in one Promise.all since 5c002420c5b) wait until after the clear.
    const clear = body.indexOf('clearWorldEntities({ arriving: true });');
    for (const art of ['loadDecoManifest()', 'loadSignpostTextures(PIXI)', 'loadStreetExt(data)']) {
      const at = body.indexOf(art);
      assert.ok(at > 0 && clear < at, `the awaits come after the clear: ${art}`);
    }
  });
});

describe('#1043 husbandry: a row is drawn once', () => {
  const engine = { gone: [], unregister(t) { this.gone.push(t); } };

  it('undrawCopies takes a row\'s earlier copies off the street (unregistered) and keeps the rest', () => {
    const row = { id: 'a1' };
    const a = { row, target: { husbandryAnimal: 'a1' } };
    const b = { row: { id: 'a2' }, target: { husbandryAnimal: 'a2' } };
    const left = undrawCopies(engine, [a, b], (e) => e.row === row);
    assert.deepEqual(left, [b]);
    assert.deepEqual(engine.gone, [a.target]);
    const same = [b];
    assert.equal(undrawCopies(engine, same, () => false), same, 'nothing to take: the list as it was');
  });

  it('each builder clears its row\'s copies first (animals, piles, Batterflies, sticks and machines)', () => {
    const src = read('public/js/features/animal-husbandry-feature.js');
    assert.match(src, /function buildBatterfly\(engine, key, x, y, state\) \{\n\s+batterflies = undrawCopies\(engine, batterflies, \(b\) => b\.key === key\);/);
    assert.match(src, /function buildPile\(engine, kind, row\) \{\n\s+piles = undrawCopies\(engine, piles, /);
    assert.match(src, /function buildExtraAnimal\(engine, row\) \{\n\s+extras = undrawCopies\(engine, extras, /);
    assert.match(src, /function buildPlaced\(engine, kind, row\) \{\n\s+placed = undrawCopies\(engine, placed, \(p\) => p\.row === row\);/);
  });

  it('husbandryDrawn counts what is registered per row, so a doubled row reads =2', () => {
    const stick = { classTsid: 'magic_pig_stick', x: 300 };
    const rows = husbandryDrawnRows([
      { husbandryAnimal: 'a1' }, { husbandryAnimal: 'a1' }, { husbandryPile: 'g3' }, { husbandryKey: 'batterfly:0' },
      { husbandryPlaced: stick }, { husbandryPlaced: { classTsid: 'meat_collector', x: 500 } }, { classId: 'npc_piggy' },
    ]);
    assert.deepEqual(rows, ['animal:a1=2', 'batterfly:batterfly:0=1', 'machine:meat_collector@500=1', 'pile:g3=1', 'stick:magic_pig_stick=1']);
  });
});

// ---------------------------------------------------------------------------
// In the browser (desktop 1440x900, solo): street trips, each row drawn once
// ---------------------------------------------------------------------------

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** The report's street (a released Piggy walks there), and a cave street with two Batterflies. */
const REPORT_STREET = 'GLI32HBOUTD1GQV';
const CAVE_STREET = 'GHH110KCF411NK6';
const Q = 'autostart=1&questoffer=off&hstip=0&awardautoclose=400';

/** Page helpers over one tab. */
function tabKit(page) {
  const data = (k) => page.evaluate((key) => document.querySelector('canvas')?.dataset?.[key] ?? '', k);
  const snap = () => page.evaluate(() => window.groddleQA?.snapshot?.());
  /** husbandryDrawn as { row: copies }. */
  const drawn = async () => Object.fromEntries((await data('husbandryDrawn')).split(' ').filter(Boolean).map((r) => {
    const at = r.lastIndexOf('=');
    return [r.slice(0, at), Number(r.slice(at + 1))];
  }));
  /** Award screens and other windows a trip waits for (a fresh game's quests finish as it starts). */
  const clearBusy = async () => {
    for (let i = 0; i < 40 && (await snap())?.busy; i += 1) {
      const clicked = await page.evaluate(() => {
        const b = [...document.querySelectorAll('#award-screen button, #overlay button, .glitch-modal-card button, dialog[open] button')]
          .find((x) => x.offsetParent && x.textContent.trim() && x.textContent.trim() !== '×');
        b?.click();
        return Boolean(b);
      });
      if (!clicked) await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
    }
  };
  const waitFor = async (fn, ms) => {
    for (let i = 0; i < ms / 200; i += 1) {
      if (await fn()) return true;
      await page.waitForTimeout(200);
    }
    return false;
  };
  /** Walk off by a signpost: stand at a post with an arm (to `to`, or anywhere else) and press its key. */
  const walk = async ({ to = null, notTo = null }) => {
    await clearBusy();
    const s = await snap();
    for (const p of s?.signposts || []) {
      const arm = (p.arms || []).find((r) => r.tsid && (to ? r.tsid === to : r.tsid !== notTo));
      if (!arm) continue;
      await page.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [p.x, p.y - 20]);
      await page.waitForTimeout(700);
      await clearBusy();
      await page.keyboard.press(arm.key);
      await waitFor(async () => {
        const now = await snap();
        return now?.street?.tsid && now.street.tsid !== s.street.tsid && !now.busy;
      }, 9000);
      return (await snap())?.street?.tsid;
    }
    return null;
  };
  return { data, snap, drawn, clearBusy, waitFor, walk };
}

describe('#1043 in the browser: a street trip draws each of your rows once', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.base = `http://127.0.0.1:${h.server.address().port}`;
  });
  after(async () => {
    await h.server?.stop();
  });
  /** One browser hold per check (the shared lock; each well under a minute). */
  const withPage = async (label, fn) => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const chrome = await openBrowser({ label: `street-arrival-doubles-1043 ${label}`, waitMs: 30 * 60_000 });
    try {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await fn(page, tabKit(page));
      assert.deepEqual(errors, [], 'no page errors');
    } finally {
      await chrome.close();
    }
  };
  const once = (rows) => Object.entries(rows).filter(([, n]) => n !== 1);

  it('the report: a released Piggy, off by a signpost and back, is one Piggy', { timeout: 35 * 60_000 }, async () => {
    await withPage('walk', async (page, t) => {
      await page.goto(`${h.base}/play/?${Q}&fresh=1&resetgame=1&streetdemo=${REPORT_STREET}&animaldemo=sad`);
      assert.ok(await t.waitFor(async () => (await t.data('extraWalks')) !== '', 30000), 'the Piggy is released');
      assert.deepEqual(await t.drawn(), { 'animal:a1': 1 });
      const pigs = async () => (await t.snap()).interactables.filter((i) => i.classId === 'npc_piggy').length;
      const before = await pigs();
      const away = await t.walk({ notTo: REPORT_STREET });
      assert.ok(away && away !== REPORT_STREET, `walked off (${away})`);
      assert.deepEqual(await t.drawn(), {}, 'none of it drawn on the next street');
      assert.equal(await t.walk({ to: REPORT_STREET }), REPORT_STREET, 'walked back');
      await page.waitForTimeout(1200);
      assert.deepEqual(await t.drawn(), { 'animal:a1': 1 }, 'v0.96.0 drew it twice here (a1=2)');
      const walks = (await t.data('extraWalks')).split(' ').filter(Boolean);
      assert.equal(walks.length, 1, walks.join(' '));
      assert.equal(await pigs(), before, 'the street\'s Piggies and yours, as before the trip');
    });
  });

  it('a teleport back: the Piggy, a Guano pile, a Plop and the Batterflies once each, and the Plop pays once', { timeout: 35 * 60_000 }, async () => {
    await withPage('teleport', async (page, t) => {
      // A Piggy released on the cave street, then a Guano pile and a Plop beside it in the save.
      await page.goto(`${h.base}/play/?${Q}&fresh=1&resetgame=1&streetdemo=${CAVE_STREET}&animaldemo=sad`);
      assert.ok(await t.waitFor(async () => (await t.data('extraWalks')) !== '', 30000), 'the Piggy is released');
      await page.waitForTimeout(1200);
      const p = (await t.snap()).player;
      await page.goto(`${h.base}/play/none-1043.txt`);
      await page.evaluate(([tsid, x, y]) => {
        const ps = JSON.parse(localStorage.getItem('groddle_player_state_v1'));
        const slot = ps.world.streets[tsid].features['animal-husbandry'];
        (slot.guano ||= []).push({ id: 'g901', x: x + 200, y, count: 2 });
        (slot.plops ||= []).push({ id: 'p902', x: x + 320, y, seedClass: 'potato', seedCount: 1 });
        localStorage.setItem('groddle_player_state_v1', JSON.stringify(ps));
      }, [CAVE_STREET, Math.round(p.x), Math.round(p.y)]);
      // The teleport demo: Teleport Point 1 here, off to Sylvan Grove, a real teleport back to the point.
      await page.goto(`${h.base}/play/?${Q}&streetdemo=${CAVE_STREET}&teleportdemo=point&teleportautoplay=1`);
      const back = await t.waitFor(async () => {
        const s = await t.snap();
        if (s?.busy) await t.clearBusy();
        return (await t.data('teleportDemo')) === 'done' && s?.street?.tsid === CAVE_STREET && !s.busy;
      }, 40000);
      assert.ok(back, `teleported back (${await t.data('teleportDemo')})`);
      await page.waitForTimeout(1500);
      const rows = await t.drawn();
      assert.deepEqual(once(rows), [], `each row once: ${JSON.stringify(rows)}`);
      for (const row of ['animal:a1', 'pile:g901', 'pile:p902', 'batterfly:batterfly:0', 'batterfly:batterfly:1']) assert.equal(rows[row], 1, row);
      // v0.96.0 drew the Plop twice, and each copy paid: its pack went 0 -> 2 from one row.
      for (let k = 0; k < 2; k += 1) {
        const plop = (await t.snap()).interactables.find((i) => i.classId === 'plop');
        if (!plop) break;
        await page.mouse.click(plop.page.x, plop.page.y + 14);
        await page.waitForTimeout(500);
        const verbs = await page.evaluate(() => [...document.querySelectorAll('#verb-menu .vm-row')].map((r) => r.textContent.trim()));
        const i = verbs.findIndex((r) => /pick up/i.test(r));
        assert.ok(i >= 0, verbs.join(','));
        await page.locator('#verb-menu .vm-row').nth(i).click();
        await page.waitForTimeout(1200);
      }
      assert.equal(await t.data('packPlops'), '1', 'one Plop row, one Plop in the pack');
      assert.equal((await t.snap()).interactables.filter((i) => i.classId === 'plop').length, 0);
    });
  });

  it('home: the back yard\'s stick and machines, away and home again, once each', { timeout: 35 * 60_000 }, async () => {
    await withPage('home', async (page, t) => {
      await page.goto(`${h.base}/play/?${Q}&fresh=1&resetgame=1&homedemo=home&animaldemo=remote`);
      assert.ok(await t.waitFor(async () => (await t.data('yardSticks')) !== '', 30000), 'the yard demo');
      await page.waitForTimeout(1200);
      const first = await t.drawn();
      assert.equal(first['stick:magic_pig_stick'], 1, JSON.stringify(first));
      await page.evaluate((tsid) => window.groddleQA.audio.travel(tsid), CAVE_STREET);
      await page.waitForTimeout(800);
      assert.equal((await t.drawn())['stick:magic_pig_stick'], undefined, 'not drawn away from home');
      await page.evaluate(() => window.groddleQA.audio.travel('RH_HOME_EXT'));
      await page.waitForTimeout(2000);
      const again = await t.drawn();
      assert.deepEqual(once(again), [], JSON.stringify(again));
      assert.deepEqual(Object.keys(again).sort(), Object.keys(first).sort(), 'the same rows as before');
    });
  });
});

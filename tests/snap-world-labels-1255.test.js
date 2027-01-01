/**
 * #1255 (a player's Snaps carried "Glitchmas Tree" and "Hardware Vendor" like a date stamp on a
 * photo). The names the remake draws over the street (the vendors', the garden beds', the Glitchmas
 * Tree's board) were always-on Pixi texts in the world layers, and engine.snapshotView drew the whole
 * stage, hiding only the Enter prompt and the highlights. Glitch named things in a hover tip drawn
 * above the street view (TSMainView.as 303), so a Snap never held one; it kept the players' names,
 * the speech bubbles, the words painted on signs and the action indicators (CameraMan.as 501-508,
 * LocationItemstackView.as adjustForSnapping).
 *
 * The root: words over the street that are not part of it are made with js/world-text.js
 * makeWorldLabel (or flagged with markWorldLabel), and every picture made for the player hides each
 * flagged one for the draw (withoutWorldLabels, from game.js withoutHighlights: Camera Mode's Snap,
 * the home picture, the whole-place Snap; js/home-shot-render.js for a floor built from the save).
 *
 * Here: the helpers on a plain tree; a scan that fails on a new text in the world made without the
 * helper and not listed as kept (with why); the wiring; and in Chrome, at Groddle Forest Junction with
 * the Glitchmas Tree lit beside the Hardware Vendor, a real Snap with both labels hidden for the draw
 * and shown again right after.
 * Run: node --test tests/snap-world-labels-1255.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeWorldLabel, markWorldLabel, shownWorldLabels, withoutWorldLabels } from '../public/js/world-text.js?v=965e337a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');

/**
 * Every Pixi text made in the game WITHOUT makeWorldLabel, per file, and why it stays in a Snap.
 * A new text in the world fails here until it is a world label (makeWorldLabel) or listed with why.
 */
const KEPT = Object.freeze({
  'js/features/tower-guestbook-feature.js': [1, 'the count of new messages on your own guestbook, a badge'],
  'game.js': [15, 'the Enter prompt chip (2, hidden by snapshotView itself), speech bubbles (2), stat slugs (2) and gain floats, the player nameplate, sign and button lettering on art (Greedy story acts, Rook museum, paradise signs and the way-out plank of a paradise, the way-home arch (its words only: no down arrow since slipslide), Back to Ur)'],
  'js/features/animal-husbandry-feature.js': [1, 'a stack count badge'],
  'js/features/birthday-party-feature.js': [2, 'the banner message, guest Glitches\' names (nameplates)'],
  'js/cat-fetch-view.js': [1, 'the giant cat\'s sleeping z, part of the cat'],
  'js/features/crowns-feature.js': [1, 'rival Glitches\' names (nameplates)'],
  'js/features/dead-ends-feature.js': [1, 'the word painted on the dead end\'s board'],
  'js/features/doors-feature.js': [1, 'a door\'s house number plate'],
  'js/features/glitchmas-tree-feature.js': [1, 'the site plank sign\'s words'],
  'js/features/group-hall-street-feature.js': [1, 'the hall door board\'s plate'],
  'js/features/hall-books-feature.js': [1, 'the charter board\'s plate'],
  'js/features/hall-library-feature.js': [1, 'the bay name on the alcove\'s plinth'],
  'js/features/hidden-floors-feature.js': [1, 'the painted word on its sign'],
  'js/features/home-storage-feature.js': [1, 'a price tag (Glitch\'s furn_price_tag)'],
  'js/features/home-street-mp-feature.js': [1, 'a price tag (Glitch\'s furn_price_tag)'],
  'js/features/home-tower-feature.js': [3, 'the tower sign and the lift marks painted on the column'],
  'js/features/homes-feature.js': [1, 'the empty snap frame\'s matte words'],
  'js/features/host-event-feature.js': [3, 'the hosted event room banner title, subtitle and sign art'],
  'js/features/mayhem-feature.js': [1, 'the round\'s disc over each player'],
  'js/features/meditation-feature.js': [1, 'the group meditation count sign (I788)'],
  'js/features/newxp-feature.js': [1, 'sign faces'],
  'js/features/party-spaces-feature.js': [3, 'the party ATM\'s screen, a stack count badge, guest Glitches\' names (nameplates)'],
  'js/features/pot-luck-feast-feature.js': [1, 'the feast table\'s count'],
  'js/features/new-ur-table-feature.js': [1, 'the party table\'s count'],
  'js/features/puzzle-scenes-feature.js': [5, 'the puzzle scenes\' signs and EXIT words'],
  'js/features/puzzles-feature.js': [1, 'puzzle sign words'],
  'js/features/quarter-feature.js': [4, 'lot plates, a block\'s signs and the mailbox words'],
  'js/features/quoin-shards-feature.js': [1, 'a quoin\'s amount in its burst (QuoinAnimation)'],
  'js/features/races-feature.js': [1, 'the rival racer\'s name (a nameplate)'],
  'js/features/realtime-feature.js': [1, 'other players\' nameplates'],
  'js/features/rebuilt-rooms-feature.js': [3, 'the practice street\'s EXIT word, Winter Haven\'s EXIT word and the Winter Walk caption (in the source snaps)'],
  'js/features/rook-attack-feature.js': [8, 'the rook attack\'s own screen (clock, phase, stun, armour, feed, its headline and the orb\'s count)'],
  'js/features/street-jobs-feature.js': [3, 'the lot name plank and street project sign words'],
  'js/features/tend-bubbles-feature.js': [1, 'a tend bubble\'s count (an action indicator)'],
  'js/features/tester-lab-feature.js': [3, 'the Testers Lab station plaques, sign art and clearance board'],
  'js/features/tower-floors-feature.js': [1, 'the floor number painted on the wall'],
  'js/features/tower-rooms-feature.js': [2, 'plaque and sign words'],
  'js/features/vine-radio-feature.js': [2, 'the music notes it plays'],
  'js/job-indicator.js': [3, 'the job pill\'s words (Glitch\'s action indicator, kept in a user Snap)'],
  'js/overlay-stand-in.js': [1, 'a stand-in for missing overlay art'],
  'js/paradise-course-runtime.js': [2, 'paradise sign words and the EXIT plank'],
  'js/quest-rooms/an-autumn-day.js': [1, 'the quest room\'s words (its art)'],
  'js/quest-rooms/kit.js': [1, 'quest room signs'],
  'js/race-render.js': [1, 'the Winner arc\'s word'],
  'js/staff-plaque.js': [1, 'the Staff plaque'],
  'js/street-render.js': [4, 'signpost arms, the empty Signpost, sign deco plates and sign words'],
  'js/treehouse-name-plank.js': [1, 'the treehouse name plank'],
});

const TEXT_NEW = /new\s+(?:[A-Za-z_$][\w$]*\.)*(?:Bitmap|HTML)?Text\s*\(/g;

function gameFiles() {
  const out = ['game.js'];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) out.push(relative(pub, p));
    }
  };
  walk(join(pub, 'js'));
  return out.filter((f) => f !== 'js/world-text.js').sort();
}

/** A display-object stand-in: visible, children. */
const node = (props = {}, children = []) => ({ visible: true, destroyed: false, children, ...props });

describe('#1255: world labels are left out of every picture made for the player', () => {
  it('withoutWorldLabels hides each shown label for the draw and puts it back, whatever the draw does', () => {
    const vendor = markWorldLabel(node({ text: 'Hardware Vendor' }));
    const hiddenTag = markWorldLabel(node({ text: 'Herbs', visible: false }));
    const inHiddenBranch = markWorldLabel(node({ text: 'Garden' }));
    const pill = markWorldLabel(node({ label: 'pill' }, [markWorldLabel(node({ text: 'inner' }))]));
    const nameplate = node({ text: 'A player' });
    const bubble = node({ text: 'hi' });
    const stage = node({}, [node({}, [vendor, nameplate, hiddenTag]), node({ visible: false }, [inHiddenBranch]), bubble, pill]);
    assert.deepEqual(shownWorldLabels(stage).map((n) => n.text ?? n.label).sort(), ['Hardware Vendor', 'pill'], 'shown labels only, a flagged container once');
    let during = null;
    let heard = null;
    const got = withoutWorldLabels(stage, () => {
      during = { vendor: vendor.visible, pill: pill.visible, nameplate: nameplate.visible, bubble: bubble.visible };
      return 'drawn';
    }, (labels) => { heard = labels.length; });
    assert.equal(got, 'drawn');
    assert.deepEqual(during, { vendor: false, pill: false, nameplate: true, bubble: true }, 'labels hidden, the nameplate and the bubble kept');
    assert.equal(heard, 2);
    assert.equal(vendor.visible, true, 'the label is back after');
    assert.equal(pill.visible, true);
    assert.equal(hiddenTag.visible, false, 'a label hidden before stays hidden');
    assert.throws(() => withoutWorldLabels(stage, () => { throw new Error('draw failed'); }), /draw failed/);
    assert.equal(vendor.visible, true, 'back after a failed draw too');
    const made = makeWorldLabel({ Text: class { constructor(o) { this.text = o.text; } } }, { text: 'Glitchmas Tree' });
    assert.equal(made.worldLabel, true, 'makeWorldLabel flags what it makes');
  });

  it('every text made in the world is a world label or kept on purpose (KEPT says why)', () => {
    const counts = {};
    for (const f of gameFiles()) {
      const n = (read(f).match(TEXT_NEW) || []).length;
      if (n) counts[f] = n;
    }
    const kept = Object.fromEntries(Object.entries(KEPT).map(([f, [n]]) => [f, n]));
    assert.deepEqual(counts, kept, 'a new Pixi text in the game: make it with makeWorldLabel (js/world-text.js) when it names something or speaks to the player, else add it to KEPT with why a Snap keeps it');
    for (const [f, [, why]] of Object.entries(KEPT)) assert.ok(why.length > 8, `${f}: say why it is kept`);
  });

  it('the names over things and the tips are made as world labels', () => {
    const uses = [
      ['game.js', /makeWorldLabel\(PIXI, \{ text: activeVendor\.label/, 'the vendor\'s name'],
      ['game.js', /const tag = makeWorldLabel\(PIXI, \{ text: opts\.label/, 'the garden bed\'s tag'],
      ['game.js', /const promptText = makeWorldLabel\(PIXI,/, 'a paradise course\'s instruction'],
      ['js/features/glitchmas-tree-feature.js', /const label = makeWorldLabel\(PIXI, \{ text: ''/, 'the Glitchmas Tree board\'s name'],
      ['js/features/glitchmas-tree-feature.js', /const text = makeWorldLabel\(engine\.PIXI/, 'an ornament\'s hover name'],
      ['js/features/street-jobs-feature.js', /plate = makeWorldLabel\(PIXI, \{ text: ownerLabel\(owner\)/, 'a group hall\'s name over its sign'],
      ['js/features/street-jobs-feature.js', /const tag = makeWorldLabel\(PIXI, \{ text: closed\.length/, 'the under-construction words'],
      ['js/features/group-hall-social-feature.js', /const sign = makeWorldLabel\(engine\.PIXI/, 'a hall shop\'s name'],
      ['js/features/vine-radio-feature.js', /const label = markWorldLabel\(new PIXI\.Container\(\)\)/, 'the radio\'s pill'],
      ['js/street-render.js', /const cap = markWorldLabel\(new PIXI\.Container\(\)\)/, 'a signpost arm\'s key'],
      ['js/home-stack-marks.js', /const box = markWorldLabel\(new PIXI\.Container\(\)\)/, 'the padlock\'s words'],
      ['js/features/rook-attack-feature.js', /const tip = markWorldLabel\(new PIXI\.Container\(\)\)/, 'a rook tool\'s tip'],
    ];
    for (const [f, re, what] of uses) assert.match(read(f), re, `${what} (${f}) is a world label`);
    assert.equal((read('js/features/homes-feature.js').match(/const tip = makeWorldLabel\(PIXI/g) || []).length, 2, 'Decoration Mode\'s drop tips');
  });

  it('the pictures made for the player go through it; a report\'s does not', () => {
    const game = read('game.js');
    const body = game.slice(game.indexOf('function withoutHighlights(fn)'), game.indexOf('function wireInteractableSprite'));
    assert.match(body, /withoutWorldLabels\(app\?\.stage \|\| world, fn,/, 'withoutHighlights hides the world labels over the whole stage');
    const view = game.slice(game.indexOf('  snapshotView({'), game.indexOf('  withoutHighlights: (fn)'));
    assert.match(view, /withoutHighlights\(\(\) => stageCanvas/, 'snapshotView draws through withoutHighlights');
    const report = game.slice(game.indexOf('  snapshotCanvas('), game.indexOf('  snapshotCanvas(') + 1500);
    assert.doesNotMatch(report, /withoutHighlights|withoutWorldLabels/, 'a report\'s picture shows what the player saw');
    const shot = read('js/home-shot-render.js');
    assert.match(shot, /engine\.withoutHighlights\(draw\)/, 'the whole-place Snap\'s live frames');
    assert.match(shot, /withoutWorldLabels\(container, \(\) => io\.read\(container/, 'a floor built from the save');
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const W = 1453;
const H = 805;
const TSID = 'GLI3272LOTD1B1F'; // Groddle Forest Junction: the Glitchmas Tree beside the Hardware Vendor
const QUERY = `autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&streetdemo=${TSID}&seasondate=2026-12-12&snapcard=1`;

describe('#1255: a Snap at Groddle Forest Junction leaves out the tree\'s and the vendor\'s names (Chrome)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  let page = null;
  const errors = [];
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: '#1255 snap world labels test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: pub });
    page = await chrome.browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => errors.push(String(e?.message || e).split('\n')[0]));
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('the labels show on screen, are hidden for the Snap\'s draw and show again after', { timeout: 120_000 }, async (t) => {
    await page.goto(`http://127.0.0.1:${server.address().port}/play/?${QUERY}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && window.groddleSnaps?.snap && window.groddleQA?.worldLabels
      && globalThis.groddleTree?.boardLabel?.()?.text, null, { timeout: 60_000 });
    // Stage 4 (still being decorated so #1405 keeps the project sign visible; stage 5 hides it once finished).
    await page.evaluate(() => { globalThis.groddleTree.stage(4); globalThis.groddleTree.go(); });
    await page.waitForTimeout(800);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && globalThis.groddleTree?.boardLabel?.()?.text
      && window.groddleQA.snapshot().interactables.some((o) => /Vendor$/.test(o.label)), null, { timeout: 30_000 });
    await page.waitForTimeout(1500);
    await page.mouse.move(3, H - 3);
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const names = await page.evaluate(() => ({
      tree: globalThis.groddleTree.boardLabel().text,
      vendor: window.groddleQA.snapshot().interactables.find((o) => /Vendor$/.test(o.label)).label,
    }));
    const want = [norm(names.tree), norm(names.vendor)];
    t.diagnostic(`labels: ${want.join(' / ')}`);
    const before = await page.evaluate(() => window.groddleQA.worldLabels());
    for (const w of want) assert.ok(before.includes(w), `"${w}" shows on screen (${before.join(', ')})`);

    await page.evaluate(() => window.groddleSnaps.snap());
    await page.waitForSelector('.snap-polaroid img', { timeout: 10_000 });
    const during = await page.evaluate(() => {
      const d = document.querySelector('#game-root canvas').dataset;
      return { n: Number(d.snapLabelsHidden || 0), names: String(d.snapLabels || '').split('|') };
    });
    t.diagnostic(`hidden for the draw: ${during.n} (${during.names.join(', ')})`);
    for (const w of want) assert.ok(during.names.includes(w), `"${w}" is hidden for the Snap's draw`);
    // Every label that showed was hidden: none was left in the picture.
    for (const w of before) assert.ok(during.names.includes(w), `"${w}" (shown before) is hidden for the draw`);
    const after = await page.evaluate(() => window.groddleQA.worldLabels());
    for (const w of want) assert.ok(after.includes(w), `"${w}" shows again right after the Snap`);
    await page.click('[data-snap-close]');
    await page.waitForFunction(() => !document.querySelector('.snap-shade'), null, { timeout: 5000 });
    assert.deepEqual(errors, [], 'no page error');
  });
});

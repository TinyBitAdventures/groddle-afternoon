/**
 * #953 (phone 402x812, Your Home Street): the Act chooser ("Choose the thing you want to interact with:")
 * showed Mailbox and the garden with art and "Your House" with none. The house's target is an invisible
 * hit area (homes-feature.js spawnStreetTargets: a PIXI.Graphics at alpha 0.001) with no chooserIcon or
 * itemClass, so game.js enterChoiceIcon drew a near-transparent box, found nothing, and the tile got no
 * picture; about 20 other targets are hit areas the same way. Glitch drew a DoorView in its tile
 * (InteractionMenu.as buildTargetItemCUIs 533-567). Austin (12-03): a shared fallback picture.
 * Run: node --test tests/r953-chooser-pictures.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHOOSER_FALLBACK_PICTURE, chooserTilePicture } from '../public/js/enter-chooser.js?v=05e46728';
import { HOME_DOOR_PICTURE } from '../public/js/features/homes-feature.js?v=e78e65b6';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#953 chooser tiles always have a picture', () => {
  it('a tile with no art of its own shows the shared picture', () => {
    assert.equal(chooserTilePicture(null), CHOOSER_FALLBACK_PICTURE);
    assert.equal(chooserTilePicture(''), CHOOSER_FALLBACK_PICTURE);
    assert.equal(chooserTilePicture('assets/sprites/icons/apple.webp'), 'assets/sprites/icons/apple.webp');
    assert.ok(existsSync(join(root, 'public', CHOOSER_FALLBACK_PICTURE)));
    const src = readFileSync(join(root, 'public/js/enter-chooser.js'), 'utf8');
    assert.match(src, /image\.src = chooserTilePicture\(opts\.iconFor\?\.\(choice\)\);/);
    assert.match(src, /image\.src = CHOOSER_FALLBACK_PICTURE;/, 'a picture that fails to load falls back too');
  });

  it('a house door names Tiny Speck\'s way-in picture, yours and a neighbour\'s', () => {
    assert.ok(existsSync(join(root, 'public', HOME_DOOR_PICTURE)));
    const homes = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
    assert.match(homes, /classId: 'home_door',\s*label: 'Your House',[\s\S]{0,400}chooserIcon: HOME_DOOR_PICTURE,/);
    const visit = readFileSync(join(root, 'public/js/features/neighbours-mp-feature.js'), 'utf8');
    assert.match(visit, /classId: CLASS_DOOR,[^\n]*chooserIcon: HOME_DOOR_PICTURE/);
  });
});

describe('#953 in the browser (phone 402x812, Modern, solo)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'r953 chooser pictures', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 402, height: 812 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('every tile on the home street has a picture, Your House the door', { timeout: 150_000 }, async () => {
    const page = h.page;
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=cultivate&awardautoclose=1`);
    await page.waitForFunction(() => window.groddleQA?.snapshot?.().interactables?.some((t) => t.classId === 'home_door'), null, { timeout: 60_000 });
    await page.waitForTimeout(800);
    for (let k = 0; k < 3; k++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
    }
    const targets = await page.evaluate(() => window.groddleQA.snapshot().interactables.filter((t) => ['home_door', 'npc_mailbox'].includes(t.classId)).map((t) => ({ c: t.classId, x: t.x, y: t.y })));
    const door = targets.find((t) => t.c === 'home_door');
    const mail = targets.find((t) => t.c === 'npc_mailbox');
    // Between the door and the mailbox, as in the report's picture (Mailbox, Your House, Crop Garden).
    const x = mail ? (door.x + mail.x) / 2 : door.x - 40;
    await page.evaluate(([px, py]) => window.groddleQA.placeAvatar(px, py - 5), [x, door.y]);
    await page.waitForTimeout(900);
    await page.locator('[data-touch-act]').tap();
    await page.waitForFunction(() => document.querySelectorAll('#enter-chooser-grid button').length > 1, null, { timeout: 5000 });
    await page.waitForTimeout(500);
    const tiles = await page.evaluate(() => [...document.querySelectorAll('#enter-chooser-grid button')].map((b) => {
      const img = b.querySelector('img');
      return { label: b.querySelector('.feed-picker-choice-label')?.textContent || '', src: img?.getAttribute('src') || '', loaded: Boolean(img?.complete && img.naturalWidth > 0) };
    }));
    const house = tiles.find((t) => t.label === 'Your House');
    assert.ok(house, `Your House is in the chooser: ${JSON.stringify(tiles)}`);
    assert.match(house.src, /enter_home_door/);
    for (const t of tiles.filter((r) => r.label !== 'Cancel')) assert.ok(t.loaded, `${t.label}: a picture in its tile (${t.src})`);
  });
});

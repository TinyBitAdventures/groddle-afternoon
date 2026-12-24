/**
 * The see-through preview of a thing you carry matches the thing: its size, which way it faces, its tint and what is
 * on it. The Mailbox's was drawn facing the other way and the Vine Radio's 1.67 times too big; a moved piece that
 * faces left was previewed facing right; a dyed hall banner was carried white.
 *
 * Browser part: Cultivate on the home street, each fixture carried beside where it stands; its drawn size against the
 * placed one's (which way it faces is drawnCopy's, above). Holds the browser lock.
 * Run: node --test tests/carry-preview-matches.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { drawnCopy } from '../public/js/drawn-copy.js?v=62b6da09';

const root = join(import.meta.dirname, '..');
const point = (x, y = x) => ({ x, y, set(a, b = a) { this.x = a; this.y = b; } });
class Node {
  constructor() {
    Object.assign(this, { children: [], position: point(0), scale: point(1), pivot: point(0), skew: point(0), anchor: undefined, rotation: 0, alpha: 1, visible: true, renderable: true, destroyed: false });
  }
  addChild(...k) { this.children.push(...k); return k[0]; }
}
class Sprite extends Node { constructor(texture) { super(); this.texture = texture; this.anchor = point(0); this.tint = 0xffffff; } }
class Graphics extends Node { constructor(context) { super(); this.context = context; } }
const PIXI = { Container: Node, Sprite, Graphics };

describe('drawnCopy', () => {
  it('keeps size, mirroring, tint, place and turn', () => {
    const s = new Sprite('mailbox');
    s.anchor.set(0.5, 1);
    s.scale.set(-0.6, 0.6);
    s.tint = 0x8899aa;
    s.position.set(40, 12);
    s.rotation = 0.2;
    const c = drawnCopy(PIXI, s);
    assert.notEqual(c, s);
    assert.deepEqual([c.texture, c.anchor.x, c.anchor.y, c.scale.x, c.scale.y, c.tint, c.position.x, c.position.y, c.rotation], ['mailbox', 0.5, 1, -0.6, 0.6, 0x8899aa, 40, 12, 0.2]);
    assert.equal(c.eventMode, 'none');
  });

  it('a dyed banner: its cloth and crest, not the plain art they stand in for', () => {
    const box = new Node();
    const art = new Sprite('plain');
    art.renderable = false;
    const cloth = new Sprite('cloth');
    cloth.tint = 0x3355cc;
    const crest = new Graphics({ clone: () => 'crest' });
    const off = new Sprite('off');
    off.visible = false;
    box.addChild(art, cloth, crest, off);
    const c = drawnCopy(PIXI, box);
    assert.deepEqual(c.children.map((k) => [k.texture || k.context, k.tint]), [['cloth', 0x3355cc], ['crest', undefined]]);
    assert.equal(drawnCopy(PIXI, new Node()), null);
    assert.equal(drawnCopy(PIXI, null), null);
  });
});

it('every fixture is carried as a copy of itself (homes-feature makeGhost)', () => {
  const homes = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
  const make = homes.slice(homes.indexOf('function makeGhost('), homes.indexOf('export const CULTIVATION_PIN'));
  assert.match(make, /const art = drawnCopy\(PIXI, live\);/);
});

describe('carriedRow: a piece is carried as it is placed', () => {
  let carriedRow;
  before(async () => { ({ carriedRow } = await import('../public/js/features/homes-feature.js?v=1ec55292')); });
  const moved = { id: 9, classTsid: 'furniture_chair', slot: 'floor', x: 400, y: 620, facingRight: false, upgradeId: '12' };

  it('facing left stays facing left, in the style it shows', () => {
    const row = carriedRow({ classTsid: moved.classTsid, moved, wear: '40' });
    assert.deepEqual([row.facingRight, row.upgradeId, row.slot, row.id], [false, '40', 'floor', null]);
    assert.equal(moved.upgradeId, '12', 'the placed piece is not touched');
    assert.equal(moved.id, 9);
  });
  it('a new one faces right; the side of the wall it is over goes with it', () => {
    assert.equal(carriedRow({ classTsid: 'furniture_chair', wear: '', slot: 'floor' }).facingRight, true);
    assert.equal(carriedRow({ classTsid: 'furniture_light_switch', wear: '', slot: 'wall', at: { side: 'left' } }).side, 'left');
    assert.equal(carriedRow({ classTsid: 'x', moved: { ...moved, side: 'left' }, at: {} }).side, undefined);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('each fixture carried beside itself', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'carry-preview-matches', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('the Mailbox, Magic Rock, Mail Dispatcher and Vine Radio: one size', { timeout: 120_000 }, async () => {
    const page = await h.chrome.browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&prompt=off&fresh=1&resetgame=1&seasondate=2026-07-01&homedemo=cultivate&radiodemo=out`);
    await page.waitForFunction(() => window.groddleQA && document.querySelector('[data-home-fixture="mailbox"]') && document.querySelector('#overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    await page.waitForTimeout(2000);
    for (const [id, art] of [['mailbox', 'mailbox'], ['rock', 'rock'], ['dispatcher', 'dispatcher'], ['radio', 'vine_radio']]) {
      await page.evaluate((f) => document.querySelector(`[data-home-fixture="${f}"]`).click(), id);
      await page.waitForSelector(`[data-home-action="${id}-move"]`);
      await page.evaluate((f) => document.querySelector(`[data-home-action="${f}-move"]`).click(), id);
      await page.mouse.move(600, 420);
      await page.mouse.move(620, 430);
      const drawn = await page.waitForFunction((m) => {
        const all = window.groddleQA.drawnArt(m).filter((a) => a.bounds.width > 1);
        return all.length > 1 && all.map((a) => ({ w: a.bounds.width, h: a.bounds.height }));
      }, art, { timeout: 10_000 }).then((r) => r.jsonValue());
      const ghost = drawn.at(-1);
      const like = drawn.slice(0, -1).some((p) => Math.abs(p.w - ghost.w) < 1.5 && Math.abs(p.h - ghost.h) < 1.5);
      assert.ok(like, `${id}: ${JSON.stringify(drawn)}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }
    assert.deepEqual(errors, []);
    await page.close();
  });
});

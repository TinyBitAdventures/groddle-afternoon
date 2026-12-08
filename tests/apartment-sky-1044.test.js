/**
 * #1044 (Austin 2026-12-06: "change apartments so sky there shows night sky when appropriate"; a
 * meteor shower was on and the player had turned her yard to watch it). The apartment's balcony drew
 * the 2011 render's day sky at every hour: the scene said it was all room (homePlace 'room'), so the
 * clock's sky (#749, js/sky-clock.js) never ran there, and it had no setSkyLook to draw one with.
 * The Visiting Stone's neighbour streets had the same gap (a scene with no homePlace).
 *
 * Now the balcony follows the clock as a back yard does (homePlace 'balcony': the balcony left of the
 * room's edge, the room indoors): the sky's gradient by the hour, stars at night, meteors during a
 * shower, its mountains, forest and pines tinted by depth. The neighbour streets follow it as a home
 * street does. Both draw it with js/sky-clock-view.js clockSkyView. Glitch had no day/night at all:
 * this is ours (inventions day-night-skies).
 *
 * Browser part (solo QA routes, Modern and Classic): holds the browser lock.
 * Run: node --test tests/apartment-sky-1044.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
/** A fake Graphics that counts its circles (the stars) and keeps its last fill colours. */
class DotGraphics extends Display {
  constructor() { super(); this.dots = 0; this.fills = []; }
  circle() { this.dots += 1; return this; }
  rect() { return this; }
  poly() { return this; }
  ellipse() { return this; }
  moveTo() { return this; }
  lineTo() { return this; }
  stroke() { return this; }
  clear() { this.dots = 0; this.fills = []; return this; }
  fill(c) { this.fills.push(typeof c === 'object' ? c.color : c); return this; }
}
class FakeColorMatrix { constructor() { this.matrix = []; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Graphics: DotGraphics, ColorMatrixFilter: FakeColorMatrix, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { HOME_PLACES, homePlaceAt, ownSkyReason, skyFollowsClock, skyLook } = await import('../public/js/sky-clock.js?v=98daf61b');
const { APARTMENT, APARTMENT_TSID } = await import('../public/js/apartment.js?v=3adcb3dc');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=2085c10b');
const { buildNeighbourBackground } = await import('../public/js/features/neighbour-scene.js?v=9e96121b');
const { NEIGHBOURS } = await import('../public/js/neighbours.js?v=13f35acd');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const AT = { street: 'GDOBRNDMU2V2Q34', lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };
const BALCONY_SKY = { top: 'a9d8f0', bottom: 'd8eef6' };

function homeEngine() {
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    updateHud() {},
    refreshHomeScene() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    learnedSkills: [],
    player: { x: 0, y: 650 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { return t; },
    unregister() {},
    query: () => null,
    streetWorld: () => null,
    streetSlot: () => ({}),
    spawnGarden: (opts) => ({ opts, sprite: new Display(), state: {} }),
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

/** The pieces of the apartment's back the clock tints, by label or by kind. */
const backOf = (bg) => bg.children.find((c) => c.zIndex === -10);
const starsIn = (c) => c.children.find((x) => x.label === 'sky-stars');
const night = (g) => skyLook(g.top, g.bottom, 23.5);
const noon = (g) => skyLook(g.top, g.bottom, 12.5);
const dusk = (g) => skyLook(g.top, g.bottom, 19.5);

describe('#1044: the apartment is a balcony with a room (pure: sky-clock.js)', () => {
  it('the balcony is out of doors and follows the clock; the room stays indoors', () => {
    assert.equal(HOME_PLACES.balcony, true);
    assert.equal(ownSkyReason({ tsid: APARTMENT_TSID, hubId: 'home', homePlace: 'balcony', gradient: BALCONY_SKY }), null);
    assert.equal(skyFollowsClock({ tsid: 'visit:7:apartment', hubId: 'scene', homePlace: 'balcony', gradient: BALCONY_SKY }), true, "a visited apartment's too");
    assert.equal(skyFollowsClock({ hubId: 'home', homePlace: 'balcony', gradient: BALCONY_SKY }, { on: false }), false, 'NIGHT TINT off');
  });

  it('where you stand: left of the room is the balcony, the room from its edge on', () => {
    assert.equal(homePlaceAt('balcony', { houseX: APARTMENT.x0, x: 300 }), 'balcony');
    assert.equal(homePlaceAt('balcony', { houseX: APARTMENT.x0, x: APARTMENT.x0 }), 'room');
    assert.equal(homePlaceAt('balcony', { houseX: APARTMENT.x0, x: 1500 }), 'room');
    assert.equal(homePlaceAt('balcony', { houseX: undefined, x: 10 }), 'room', 'no edge known: indoors');
  });

  it('a scene whose open air ends short of its room (outsideX) splits there instead', () => {
    assert.equal(homePlaceAt('balcony', { houseX: 100, outsideX: 60, x: 80 }), 'room');
    assert.equal(homePlaceAt('balcony', { houseX: 100, outsideX: 60, x: 20 }), 'balcony');
    assert.equal(homePlaceAt('yard', { houseX: 1400, outsideX: 1300, x: 1350 }), 'room');
  });
});

describe('#1044: the apartment draws the clock sky behind its balcony', () => {
  beforeEach(() => homesFeature.restore({ apartmentAt: AT }, homeEngine()));

  const ownApartment = () => {
    const scene = homesFeature.homeScene('interior', homeEngine());
    assert.equal(scene.tsid, APARTMENT_TSID);
    return scene.background;
  };
  const visitedApartment = () => {
    const view = { owner: { id: 7, name: 'Ada' }, home: { owned: true, style: 'meadow' }, homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { placed: [] } }, key: false, inside: false, insideApartment: true };
    return visitorHomeScene(homeEngine(), view, 'apartment').background;
  };

  for (const [who, make] of [['yours', ownApartment], ["a visitor's", visitedApartment]]) {
    it(`${who}: a balcony scene with the render's sky for the clock`, () => {
      const bg = make();
      assert.equal(bg.homePlace, 'balcony');
      assert.equal(bg.houseX, APARTMENT.x0);
      assert.deepEqual({ top: bg.skyGradient.top, bottom: bg.skyGradient.bottom }, BALCONY_SKY);
      assert.equal(bg.skyGradient.ownStars, false);
      assert.equal(typeof bg.setSkyLook, 'function');
      assert.equal(typeof bg.updateParallax, 'function');
    });

    it(`${who}: at night stars over the sky, the sky dark, the far pieces tinted; by day its own again`, () => {
      const bg = make();
      const back = backOf(bg);
      assert.equal(back.sortableChildren, true);
      const sky = back.children.find((c) => c.label === 'apartment-sky');
      const forest = back.children.find((c) => c.label === 'apartment-air-forest');
      const dayTop = sky.fills[0];
      assert.equal(bg.setSkyLook(night(bg.skyGradient)), true);
      bg.updateParallax(-200, 0, 1280, 700, 800);
      const stars = starsIn(back);
      assert.ok(stars?.visible && stars.dots > 50, 'a star field');
      assert.equal(stars.x, -200, 'pinned to the view');
      assert.ok(stars.zIndex > sky.zIndex && stars.zIndex < forest.zIndex, 'over the sky, behind the forest');
      assert.notEqual(sky.fills[0], dayTop, 'the sky repainted');
      assert.ok(sky.fills[0] < 0x303030 || ((sky.fills[0] >> 16) & 255) < 0x30, 'a dark top');
      assert.notEqual(forest.tint, 0xffffff, 'the forest tinted');
      assert.equal(bg.skyLookNow().day, false);
      bg.setSkyLook(noon(bg.skyGradient));
      assert.equal(stars.visible, false);
      assert.equal(sky.fills[0], dayTop, "the render's own sky by day");
      assert.equal(forest.tint, 0xffffff);
      assert.equal(bg.skyLookNow(), null);
    });
  }

  it('dusk: the sunset sky and a few stars', () => {
    const bg = ownApartment();
    const look = dusk(bg.skyGradient);
    bg.setSkyLook(look);
    assert.ok(look.stars > 0 && look.stars < 1);
    assert.equal(starsIn(backOf(bg)).alpha, look.stars);
  });

  it('meteors: in front of the far mountains, behind the forest, pinned to the view', () => {
    const bg = ownApartment();
    const layer = bg.meteorLayer();
    assert.equal(layer.label, 'sky-meteors');
    assert.equal(bg.meteorLayer(), layer, 'one layer');
    const back = backOf(bg);
    const forest = back.children.find((c) => c.label === 'apartment-air-forest');
    assert.ok(back.children.includes(layer));
    assert.ok(layer.zIndex > -99 && layer.zIndex < forest.zIndex);
    bg.updateParallax(-300, 40, 1100, 600, 760);
    assert.deepEqual([layer.x, layer.y, layer.viewW, layer.viewH], [-300, 40, 1100, 760]);
  });
});

describe("#1044: the Visiting Stone's neighbour streets follow the clock", () => {
  for (const n of NEIGHBOURS) {
    it(`${n.first} (${n.style})`, () => {
      const bg = buildNeighbourBackground(testPixi, n);
      assert.equal(bg.homePlace, 'street');
      const street = { tsid: `NB_${n.id}`, hubId: 'scene', homePlace: bg.homePlace, gradient: bg.skyGradient };
      assert.equal(ownSkyReason(street), null);
      assert.equal(bg.setSkyLook(night(bg.skyGradient)), true);
      bg.updateParallax(0, 0, 1280, 700, 800);
      const stars = starsIn(bg);
      assert.ok(stars?.visible && stars.dots > 50);
      const layers = bg.children.filter((c) => Number.isFinite(c.parallaxF));
      assert.ok(layers.every((lc) => lc.tint !== 0xffffff), 'every far layer tinted');
      assert.notEqual(layers[0].tint, layers.at(-1).tint, 'the furthest the most');
      assert.ok(bg.meteorLayer().zIndex > layers[0].zIndex && bg.meteorLayer().zIndex < layers[1].zIndex);
      bg.setSkyLook(noon(bg.skyGradient));
      assert.equal(stars.visible, false);
      assert.ok(layers.every((lc) => lc.tint === 0xffffff));
    });
  }

  it('enterScene carries the place and the sky onto the street', () => {
    const game = read('public/game.js');
    const at = game.indexOf('  enterScene(scene) {');
    assert.match(game.slice(at, at + 6000), /\.\.\.homeSkyFields\(scene\.background\),/);
  });
});

describe('#1044: the day-night skies invention covers them', () => {
  it('its entry names the balcony and the neighbour streets', () => {
    const inv = JSON.parse(read('tools/inventions/inventions.json'));
    const list = inv.entries;
    const row = list.find((r) => r.id === 'day-night-skies');
    assert.ok(row, 'day-night-skies');
    const text = JSON.stringify(row);
    assert.match(text, /apartment|balcony/i);
    assert.match(text, /neighbour/i);
    assert.match(text, /sky-clock-view\.js/);
  });
});

// ---------------------------------------------------------------------------
// In the game (solo QA routes): the drawn sky, its QA data and the meteors.
// ---------------------------------------------------------------------------

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1044 in the game: the balcony and a neighbour street at night, by day, Modern and Classic', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'apartment-sky-1044', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(20000);
    h.url = (q) => `http://127.0.0.1:${h.server.address().port}/play/?resetgame=1&autostart=1&questoffer=off&hstip=0&${q}`;
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  const data = () => h.page.evaluate(() => {
    const c = document.querySelector('canvas')?.dataset || {};
    return { sky: c.sky, homePlace: c.homePlace, meteor: c.meteor, strength: Number(c.meteorStrength), streaks: Number(c.meteorStreaks), tsid: document.getElementById('street-name')?.dataset.tsid || '' };
  });
  /** The drawn sky's mean luma in a screen box (the canvas as the screen shows it). */
  const skyLuma = async (clip) => {
    const png = await h.page.screenshot({ clip });
    return h.page.evaluate(async (b64) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, img.width, img.height).data;
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      return Math.round(sum / (px.length / 4));
    }, png.toString('base64'));
  };
  const intoApartment = async (q) => {
    await h.page.goto(h.url(`homedemo=interior&homeapt=1&${q}`));
    await h.page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'apartment', null, { timeout: 40_000 });
    await h.page.waitForTimeout(1500);
    // The new home's badge card dims the screen: closed first, so the sky is read as drawn.
    for (let i = 0; i < 4; i++) {
      const shut = await h.page.evaluate(() => { let n = 0; for (const b of document.querySelectorAll('button')) if (/^(Got it|OK, Good)/.test(b.textContent.trim()) && b.offsetParent) { b.click(); n += 1; } return n; });
      if (!shut) break;
      await h.page.waitForTimeout(700);
    }
  };
  // Above the balcony's pines and left of the tower, at a 1280 x 800 view standing on the balcony.
  const BALCONY_SKY_BOX = { x: 120, y: 90, width: 180, height: 50 };

  it('the balcony at night: the night sky with meteors in a shower', { timeout: 90_000 }, async () => {
    await intoApartment('homex=-300&timedemo=night&meteordemo=shower');
    await h.page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.meteorStreaks) > 0, null, { timeout: 15_000 });
    const d = await data();
    assert.notEqual(d.sky, 'own', 'the clock look');
    assert.equal(d.strength, 1);
    assert.ok(d.streaks > 0, 'meteors drawn');
    const luma = await skyLuma(BALCONY_SKY_BOX);
    assert.ok(luma < 80, `a night sky (${luma})`);
  });

  it('the room at night stays indoors: no meteors from it (Classic)', { timeout: 60_000 }, async () => {
    await intoApartment('homex=700&timedemo=night&meteordemo=shower&ui=classic');
    assert.equal(await h.page.evaluate(() => document.documentElement.dataset.ui), 'classic');
    await h.page.waitForTimeout(1500);
    const d = await data();
    assert.equal(d.strength, 0, 'meteors are not seen from the room');
    assert.equal(d.streaks, 0);
  });

  it('the balcony by day: its own day sky', { timeout: 60_000 }, async () => {
    await intoApartment('homex=-300&timedemo=day');
    const d = await data();
    assert.equal(d.sky, 'own');
    const luma = await skyLuma(BALCONY_SKY_BOX);
    assert.ok(luma > 120, `a day sky (${luma})`);
  });

  it("a neighbour's street at night (Classic): the clock's sky and its meteors", { timeout: 60_000 }, async () => {
    await h.page.goto(h.url('stonedemo=1&stoneautoplay=home&stoneneighbour=dorrit&timedemo=night&meteordemo=shower&ui=classic'));
    await h.page.waitForFunction(() => (document.getElementById('street-name')?.dataset.tsid || '').startsWith('NB_'), null, { timeout: 40_000 });
    await h.page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.meteorStreaks) > 0, null, { timeout: 15_000 });
    const d = await data();
    assert.notEqual(d.sky, 'own');
    assert.equal(d.strength, 1);
  });
});

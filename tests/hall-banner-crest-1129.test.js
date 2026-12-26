/**
 * #1129: the Hall Banner wears its group's crest. The banner (js/group-hall-furniture.js, ours) was plain
 * art "waiting for the group's colours"; the crest was drawn only on the lot's sign (hall-extras-feature
 * drawSign). The hall room now hands its pieces to stage 3 (hallRoomShown { pieces }), and each Hall Banner
 * gets the sign's own crest drawing (crestCanvas: the existing face, rim and symbol art only) on its cloth,
 * as a child of the piece's box: it stands on the floor where the piece stands and is never flipped. A group
 * with no crest keeps the plain banner. Crests are public (the site's groups/crests route), so every viewer
 * online sees it; the solo demo answers with its own crest.
 *
 * Run: node --test tests/hall-banner-crest-1129.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { BANNER_CREST, HALL_FURNITURE_DECOR } from '../public/js/group-hall-furniture.js?v=efc6c979';
import { hallExtrasFeature as X, hallExtrasQA } from '../public/js/features/hall-extras-feature.js?v=66ebab4b';
import { CREST_SHAPE_ART, crestUrls } from '../public/js/hall-extras.js?v=41088610';
import { Display, chain, fakePixi } from './fake-scene.js';

// A fake Pixi whose textures load (as tests/apartment-balcony.test.js): the vault beside the banners draws too.
class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

const read = (p) => readFileSync(new URL(`../public/js/${p}`, import.meta.url), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const BANNER = 'hall_furniture_banner';

describe('where the crest sits (pure)', () => {
  it('on the flat cloth of the 90 x 191 banner (x 13-76, y 28-120 from its top), centred on the pole', () => {
    const art = HALL_FURNITURE_DECOR[BANNER].art;
    assert.deepEqual([art.w, art.h], [90, 191]);
    assert.equal(BANNER_CREST.classTsid, BANNER);
    const top = art.h - BANNER_CREST.cy - BANNER_CREST.h / 2;
    const bottom = art.h - BANNER_CREST.cy + BANNER_CREST.h / 2;
    const w = (BANNER_CREST.h * 100) / 120;
    assert.ok(top >= 28 && bottom <= 120, `${top}-${bottom}`);
    assert.ok(art.w / 2 + BANNER_CREST.cx - w / 2 >= 13 && art.w / 2 + BANNER_CREST.cx + w / 2 <= 76);
  });

  it('the banner stays a floor piece', () => {
    assert.equal(HALL_FURNITURE_DECOR[BANNER].slot, 'floor');
  });

  it('only the crest parts that exist: the shapes\' own face and rim, a symbol from the crest symbols', () => {
    const u = crestUrls({ shape: 'banner', symbol: 'leaf', field: 'blue', charge: 'gold' });
    assert.equal(u.face, CREST_SHAPE_ART.banner.face);
    assert.equal(u.rim, CREST_SHAPE_ART.banner.rim);
    const src = read('features/hall-extras-feature.js');
    const drawBanner = src.slice(src.indexOf('function drawBanner('), src.indexOf('function refreshBanners('));
    assert.match(drawBanner, /crestCanvas\(crests\.get\(spot\.gid\)/, 'the sign\'s drawing, no art of its own');
    assert.doesNotMatch(drawBanner, /textureFromUrl|\.webp|\.png/);
  });

  it('the hall room hands its pieces over after they stand', () => {
    const src = read('features/group-hall-social-feature.js');
    const at = src.indexOf('function showRoom(');
    const show = src.slice(at, src.indexOf('\n}\n', at) + 2);
    assert.ok(show.indexOf('room.pieces = spots?.pieces') < show.indexOf("'hallRoomShown'"));
    // Lane hallseats: the room's name and its Decorate window's state go along too (features/seats-feature.js).
    assert.match(show, /'hallRoomShown', \{ job: room\.job, group: room\.group, [^}]*groundY: built\.groundY, doorX: built\.doorX, [^}]*pieces: room\.pieces[,}]/);
  });
});

describe('in the hall room, online (any viewer: crests are public)', () => {
  const saved = {};
  const asked = [];
  let engine;
  const CRESTS = { 5: { shape: 'heater', symbol: 'leaf', field: 'blue', charge: 'gold' } };

  class FakeImage {
    constructor() { this.complete = false; this.naturalWidth = 0; this.fns = []; }
    set src(u) { this._src = u; setTimeout(() => { this.complete = true; this.naturalWidth = 10; for (const f of this.fns.splice(0)) f(); }, 0); }
    get src() { return this._src; }
    addEventListener(t, f) { if (t === 'load') this.fns.push(f); }
  }
  const canvas = () => ({ width: 0, height: 0, getContext: () => chain, ownerDocument: { createElement: () => canvas() } });

  before(() => {
    for (const k of ['document', 'fetch', 'Image', 'PIXI', 'GRODDLE_MP_BOOT']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/play/online/', createElement: (t) => (t === 'canvas' ? canvas() : chain), getElementById: () => null, querySelector: () => null, head: chain, body: chain };
    globalThis.Image = FakeImage;
    globalThis.PIXI = testPixi;
    globalThis.fetch = async (url) => {
      asked.push(String(url));
      const ids = (String(url).match(/crests\?ids=([\d,]+)/)?.[1] || '').split(',').filter(Boolean);
      const body = { crests: Object.fromEntries(ids.filter((id) => CRESTS[id]).map((id) => [id, CRESTS[id]])) };
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => body };
    };
    engine = {
      mode: 'multiplayer',
      PIXI: testPixi,
      entityLayer: new Display(),
      platforms: [],
      query: (hook) => (hook === 'realtimeClient' ? { me: { id: 3, hallExtras: true }, state: 'online', on() {} } : null),
    };
  });

  after(() => {
    X.onStreetClear();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  const pieces = () => [
    { item: { classTsid: BANNER, x: 900 }, box: new Display() },
    { item: { classTsid: 'hall_furniture_table', x: 700 }, box: new Display() },
    { item: { classTsid: BANNER, x: 1300, facingRight: false }, box: new Display() },
  ];
  const crestOn = (box) => box.children.find((c) => c.label === 'hall-banner-crest');

  it('a group with a crest: each banner wears it on its cloth, nothing else does', async () => {
    const ps = pieces();
    X.hallRoomShown({ job: '692', group: 5, groundY: 600, doorX: 1500, pieces: ps }, engine);
    await wait(20);
    assert.ok(asked.some((u) => /groups\/crests\?ids=5$/.test(u)), asked.join(' | '));
    for (const p of [ps[0], ps[2]]) {
      const c = crestOn(p.box);
      assert.ok(c, 'the banner has its crest');
      assert.deepEqual([c.x, c.y, c.height, c.width], [BANNER_CREST.cx, -BANNER_CREST.cy, BANNER_CREST.h, 50]);
      assert.deepEqual([c.anchor.x, c.anchor.y], [0.5, 0.5]);
      assert.equal(c.scale.x >= 0, true, 'never mirrored, whichever way the banner faces');
    }
    assert.equal(crestOn(ps[1].box), undefined);
    assert.deepEqual(hallExtrasQA.state().banners, [{ gid: 5, drawn: true }, { gid: 5, drawn: true }]);
  });

  it('the room drawn again (decorating): the new boxes get it, once each', async () => {
    const ps = pieces();
    X.hallRoomShown({ job: '692', group: 5, groundY: 600, doorX: 1500, pieces: ps }, engine);
    await wait(20);
    assert.equal(ps[0].box.children.filter((c) => c.label === 'hall-banner-crest').length, 1);
    assert.equal(hallExtrasQA.state().banners.length, 2);
  });

  it('a group with no crest yet keeps the plain banner', async () => {
    const ps = pieces();
    X.hallRoomShown({ job: '697', group: 6, groundY: 600, doorX: 1500, pieces: ps }, engine);
    await wait(20);
    assert.equal(crestOn(ps[0].box), undefined);
    assert.equal(crestOn(ps[2].box), undefined);
    assert.deepEqual(hallExtrasQA.state().banners, [{ gid: 6, drawn: false }, { gid: 6, drawn: false }]);
  });

  it('leaving the room forgets the banners', () => {
    X.onStreetClear();
    assert.deepEqual(hallExtrasQA.state().banners, []);
  });
});

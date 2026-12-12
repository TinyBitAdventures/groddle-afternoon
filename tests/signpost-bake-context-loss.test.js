/**
 * Lane neonfix: 39215a8 baked the middleground colour onto the signposts' wood (street-render.js
 * bakeSignpostWood) instead of a live filter per part. Two things it left out:
 * - G714: the bakes are render textures, which a restored WebGL context gives back empty, but
 *   dropBakes only forgot the decos' copies: after a context loss (WebKit, a background tab) the
 *   posts, arms, shadows and tower lifts drew nothing. Now dropBakes gives each baked part its own
 *   art under the live filter, and the next frame (cullDecos) bakes it again.
 * - #284 / G663: it baked at `cache.cap`, which the cache does not have (it is `resolutionCap`), so a
 *   phone's posts baked at the art's 2x or 3x, and it kept the original's GPU copy too.
 *
 * Run: node --test tests/signpost-bake-context-loss.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

class Container {
  constructor() {
    Object.assign(this, { children: [], destroyed: false, filters: null, label: '' });
    this.scale = { x: 1, y: 1 };
  }
}
class Sprite extends Container {
  constructor(texture) {
    super();
    this.texture = texture;
  }
  set width(v) { this.scale.x = v / (this.texture?.orig?.width || 1); }
  get width() { return Math.abs(this.scale.x) * (this.texture?.orig?.width || 1); }
  set height(v) { this.scale.y = v / (this.texture?.orig?.height || 1); }
  get height() { return Math.abs(this.scale.y) * (this.texture?.orig?.height || 1); }
  destroy() { this.destroyed = true; }
}
let uid = 0;
class ImageSource {
  constructor(w, h, resolution) {
    Object.assign(this, { width: w, height: h, resolution, uid: ++uid, destroyed: false, unloads: 0 });
  }
  unload() { this.unloads += 1; }
}
class Texture {
  constructor(o) {
    Object.assign(this, o, { destroyed: false });
    this.orig = o.orig || { width: o.source?.width || 1, height: o.source?.height || 1 };
  }
  once() {}
  destroy() { this.destroyed = true; }
}
class Rectangle { constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); } }
const PIXI = { Sprite, Container, ImageSource, Texture, Rectangle };
globalThis.PIXI = PIXI;

const { bakeSignpostWood, dropSignpostBakes, rebakeSignposts } = await import('../public/js/street-render.js?v=aaff4634');

/** A renderer whose bakes are fresh textures, each noting the resolution it was asked for. */
function fakeRenderer() {
  const bakes = [];
  return {
    bakes,
    generateTexture({ frame, resolution }) {
      const t = new Texture({ source: { width: frame.width, height: frame.height }, resolution });
      bakes.push(t);
      return t;
    },
  };
}
/** A signpost as buildSignpostSprite makes one: post, shadow and an arm, art at 2x. */
function signpost(art) {
  const g = new Container();
  for (const label of ['sign-shadow', 'sign-post', 'sign-arm']) {
    const spr = new Sprite(new Texture({ source: art[label] }));
    spr.label = label;
    spr.width = 50;
    spr.height = 120;
    g.children.push(spr);
  }
  return g;
}
const colour = { matrix: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0] };
const newArt = () => ({ 'sign-shadow': new ImageSource(80, 20, 2), 'sign-post': new ImageSource(40, 200, 2), 'sign-arm': new ImageSource(180, 40, 2) });
const newCache = (resolutionCap = Infinity) => ({ textures: new Map(), entries: new Map(), signs: new Map(), resolutionCap });
const wood = (g) => g.children;

describe('neonfix: baked signpost wood', () => {
  it('a phone bakes at its render cap, and the original art leaves the GPU', () => {
    const art = newArt();
    const renderer = fakeRenderer();
    bakeSignpostWood(PIXI, renderer, signpost(art), colour, newCache(1));
    assert.equal(renderer.bakes.length, 3);
    assert.deepEqual(renderer.bakes.map((t) => t.resolution), [1, 1, 1], 'baked at the cap of 1, not the art\'s 2');
    for (const src of Object.values(art)) assert.equal(src.unloads, 1, 'the original\'s GPU copy goes');
  });

  it('two posts share one bake per part; a computer bakes at the art\'s resolution', () => {
    const art = newArt();
    const renderer = fakeRenderer();
    const cache = newCache(4);
    const a = signpost(art);
    const b = signpost(art);
    bakeSignpostWood(PIXI, renderer, a, colour, cache);
    bakeSignpostWood(PIXI, renderer, b, colour, cache);
    assert.equal(renderer.bakes.length, 3);
    assert.deepEqual(renderer.bakes.map((t) => t.resolution), [2, 2, 2]);
    assert.equal(wood(a)[1].texture, wood(b)[1].texture);
    assert.equal(wood(a)[1].filters, null, 'no live filter pass');
    assert.equal(Math.round(wood(a)[1].width), 50);
    assert.equal(Math.round(wood(a)[1].height), 120);
  });

  it('a lost context: the parts go back to their art under the live filter, then bake again', () => {
    const art = newArt();
    const renderer = fakeRenderer();
    const cache = newCache(4);
    const g = signpost(art);
    bakeSignpostWood(PIXI, renderer, g, colour, cache);
    const first = wood(g).map((s) => s.texture);
    assert.equal(dropSignpostBakes(cache), 3);
    for (const t of first) assert.equal(t.destroyed, true, 'the empty render texture is freed');
    wood(g).forEach((spr) => {
      assert.equal(spr.texture.source, art[spr.label], `${spr.label}: its own art`);
      assert.deepEqual(spr.filters, [colour], `${spr.label}: the live filter until rebaked`);
      assert.equal(Math.round(spr.width), 50);
    });
    assert.equal(rebakeSignposts(PIXI, renderer, cache), 3);
    assert.equal(renderer.bakes.length, 6);
    wood(g).forEach((spr) => {
      assert.ok(!spr.texture.destroyed && spr.texture !== first[0] && renderer.bakes.includes(spr.texture), `${spr.label}: a fresh bake`);
      assert.equal(spr.filters, null);
      assert.equal(Math.round(spr.height), 120);
    });
    assert.equal(cache.textures.size, 3, 'the street\'s destroy frees the new bakes');
  });

  it('buildStreetView: dropBakes drops the signposts\' bakes and cullDecos bakes them again', () => {
    const src = readFileSync(new URL('../public/js/street-render.js', import.meta.url), 'utf8');
    const drop = src.slice(src.indexOf('root.dropBakes = () => {'), src.indexOf('root.bakeForSnapshot'));
    assert.match(drop, /dropSignpostBakes\(recolourCache\)/);
    const cull = src.slice(src.indexOf('root.cullDecos = ('), src.indexOf('root.cullDecos = (') + 800);
    assert.match(cull, /rebakeSignposts\(PIXI, opts\.renderer, recolourCache\)/);
    assert.doesNotMatch(src, /cache\.cap\b/);
  });
});

/**
 * #1119: street project work (and a shared garden's tenders, and the Group Hall build's thought icon) showed
 * the tool in a hand-drawn speech balloon (a circle and a triangle tail). Glitch sent the work's pc_overlay
 * with bubble: true, 40x40, delta_y -110 (GSJS items/include/jobs.js 293-305), and the client drew it in
 * overlay_bubble, Tiny Speck's thought bubble: a cloud with two small trailing circles
 * (glitch-client InLocationAnnouncementOverlay.as 157, sized 259-261 and 316-342). The CC0 art is
 * public/assets/sprites/overlays/overlay_bubble.svg (js/overlays.js OVERLAY_BUBBLE_URL, overlayBubbleBox).
 * Run: node --test tests/job-work-thought-bubble-1119.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import * as fx from '../public/js/job-work-fx.js?v=9bb8f523';
import { OVERLAY_BUBBLE_URL, overlayBubbleBox } from '../public/js/overlays.js?v=d98aabac';

const pub = join(import.meta.dirname, '../public');
const read = (f) => readFileSync(join(pub, f), 'utf8');

/** Pixi in a sandbox (as tests/animitems.test.js), with images that never load: enough to build the bubble. */
function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(readFileSync(join(pub, 'vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
  return g.PIXI;
}

describe('#1119 the work bubble is Glitch\'s thought bubble', () => {
  it('job-work-fx builds it from the overlay_bubble art, sized for the 40x40 overlay', () => {
    assert.equal(typeof fx.buildJobWorkBubble, 'function', 'one helper builds the work bubble');
    assert.ok(existsSync(join(pub, OVERLAY_BUBBLE_URL)), OVERLAY_BUBBLE_URL);
    const box = overlayBubbleBox(40, 40);
    assert.deepEqual({ ...fx.JOB_WORK_BUBBLE }, box);
    const PIXI = loadPixi();
    const had = { PIXI: globalThis.PIXI, Image: globalThis.Image };
    globalThis.PIXI = PIXI;
    globalThis.Image = class { set src(url) { this._src = url; } get src() { return this._src; } };
    let root;
    let art;
    try {
      ({ root, art } = fx.buildJobWorkBubble(PIXI, { label: 'job-work-tool', iconUrl: 'assets/items/hoe.svg' }));
    } finally {
      globalThis.PIXI = had.PIXI;
      globalThis.Image = had.Image;
    }
    const bubble = root.children.find((c) => c.label === 'job-work-bubble');
    assert.ok(bubble instanceof PIXI.Sprite, 'the bubble is a sprite');
    assert.ok(String(bubble.texture.label).includes('overlay_bubble.svg'), `its art: ${bubble.texture.label}`);
    assert.ok(!root.children.some((c) => c instanceof PIXI.Graphics), 'nothing drawn by hand');
    assert.deepEqual([bubble.anchor.x, bubble.anchor.y], [0.5, 1], 'anchored at its bottom centre, the overlay\'s point');
    assert.deepEqual([bubble.width, bubble.height], [box.w, box.h]);
    assert.equal(art.y + 20, -box.artBottom, 'the tool sits in the top 70%, its bottom artBottom over the point');
    assert.deepEqual([art.anchor.x, art.anchor.y], [0.5, 0.5]);
  });

  it('the bubble sprite\'s texture is the overlay_bubble art', () => {
    const src = read('js/job-work-fx.js');
    assert.match(src, /new PIXI\.Sprite\(textureFromUrl\(OVERLAY_BUBBLE_URL/);
  });

  it('no drawn balloon with a tail is left (street projects, crews, the Group Hall icon, shared gardens)', () => {
    for (const f of ['js/features/street-jobs-feature.js', 'js/features/shared-gardens-feature.js', 'js/job-work-fx.js']) {
      const src = read(f);
      assert.doesNotMatch(src, /bubble\.poly\(/, `${f} draws a tail`);
      assert.doesNotMatch(src, /bubble\.circle\(0, 0, r\)/, `${f} draws a balloon`);
    }
    assert.match(read('js/features/street-jobs-feature.js'), /buildJobWorkBubble\(engine\.PIXI/);
    assert.match(read('js/features/shared-gardens-feature.js'), /buildJobWorkBubble\(PIXI/);
  });

  it('the bubble hangs over the head: its point 110 px over the feet', () => {
    assert.equal(fx.jobWorkBubbleY(500), 390);
  });
});

/**
 * #1572: Decorate's Layout tab in a Bog Apartment drew four blank tiles. The tray paints a swatch as
 * `background-image:url(<swatch>)` (js/ui/home-builder.js), and BOG_STYLE_META's previews were CSS
 * gradients, so url(linear-gradient(...)) drew nothing and Open Loft looked like the other three.
 * Each preview is now a data: URL of an SVG plan of that layout's own pods, ladders and root cellar.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOG_APARTMENT_STYLES,
  BOG_STYLE_META,
  bogLayoutPreview,
  bogStyleSpec,
} from '../public/js/bog-apartment.js?v=2bbb8ed4';

describe('#1572 Bog Layout tab swatches', () => {
  it('every layout preview is an image URL safe inside an unquoted CSS url()', () => {
    for (const id of BOG_APARTMENT_STYLES) {
      const p = BOG_STYLE_META[id].preview;
      assert.match(p, /^data:image\/svg\+xml,/, `${id} preview is an SVG data URL`);
      assert.equal(/[\s()'"]/.test(p), false, `${id} preview has no raw space, quote or parenthesis`);
      assert.equal(bogLayoutPreview(id), p);
    }
  });

  it('draws each layout from its own geometry, so the tiles differ (five with #1572 Downstairs Den)', () => {
    const seen = new Set();
    for (const id of BOG_APARTMENT_STYLES) {
      const svg = decodeURIComponent(BOG_STYLE_META[id].preview.slice('data:image/svg+xml,'.length));
      assert.match(svg, /^<svg [^>]*viewBox=/);
      const spec = bogStyleSpec(id);
      const rects = (svg.match(/<rect /g) || []).length;
      const pods = spec.pods.length;
      const inners = spec.pods.filter((p) => p.inner).length;
      assert.equal(rects, 2 + pods + inners + (spec.ladders || []).length, `${id}: earth, cellar, pods, rooms, ladders`);
      seen.add(svg);
    }
    assert.equal(seen.size, BOG_APARTMENT_STYLES.length, 'one distinct plan per layout');
  });

  it('falls back to Twin-Pod for an unknown style', () => {
    assert.equal(bogLayoutPreview('nope'), bogLayoutPreview('twin'));
  });
});

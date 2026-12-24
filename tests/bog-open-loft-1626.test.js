/**
 * #1626 (repeat of #1572; about #1411): "the Open Loft layout has not been implemented as of v0.116."
 *
 * Not a bug. Open Loft ('loft') shipped in v0.113.0 (a47158278db0) and Downstairs Den ('den') in v0.116.0
 * (d4339457e228), but both are a choice, not a replacement: an apartment that never picked a layout gets its
 * floor's default and keeps it (Floor 3, lots 300..399, is Grand 3-Pod). Apartment 305 is Floor 3, so the
 * report's picture (two pods up top, one down left, the exit door in the upper right pod at x 1005, the
 * report's own position) is Grand 3-Pod. The owner switches in Change Style, which opens on the Layout tab.
 *
 * Run: node --test tests/bog-open-loft-1626.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BOG_APARTMENT_STYLES,
  BOG_STYLE_META,
  bogStyleSpec,
  resolveBogStyle,
} from '../public/js/bog-apartment.js?v=ca0c13b6';
import { normalizeHomeDecorState, setBogApartmentLayout } from '../public/js/home-decor.js?v=61fa3d1f';

describe('#1626 Open Loft in apartment 305', () => {
  it('an apartment on Floor 3 that never picked a layout shows Grand 3-Pod, the picture', () => {
    assert.equal(resolveBogStyle(null, { lot: 305 }), 'grand');
    const grand = bogStyleSpec('grand');
    assert.deepEqual(grand.pods.map((p) => p.id), ['upperLeft', 'lowerLeft', 'upperRight']);
    assert.equal(grand.door.x, 1005, 'the exit door stands in the upper right pod');
    assert.equal(grand.arriveX, 1005);
  });

  it('the floor default is kept once saved, so an update does not change an existing apartment', () => {
    const saved = normalizeHomeDecorState({ place: 'apartment', bogLayout: 'grand' });
    assert.equal(resolveBogStyle(saved, { lot: 305 }), 'grand');
  });

  it('the Layout tab offers Open Loft and Downstairs Den, each with a plan tile', () => {
    for (const id of ['loft', 'den']) {
      assert.ok(BOG_APARTMENT_STYLES.includes(id), id);
      assert.ok(String(BOG_STYLE_META[id].preview).startsWith('data:image/'), `${id} tile draws a plan`);
    }
    assert.equal(BOG_STYLE_META.loft.shortName, 'Open Loft');
    assert.equal(BOG_STYLE_META.den.shortName, 'Downstairs Den');
  });

  it('picking Open Loft switches apartment 305: two wide level pods, the exit up a ceiling hatch', () => {
    const state = normalizeHomeDecorState({ place: 'apartment', bogLayout: 'grand' });
    assert.equal(setBogApartmentLayout(state, 'loft').ok, true);
    const reloaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
    assert.equal(resolveBogStyle(reloaded, { lot: 305 }), 'loft');
    const loft = bogStyleSpec('loft');
    assert.equal(loft.pods.length, 2);
    assert.equal(new Set(loft.pods.map((p) => p.y)).size, 1, 'both pods on one level');
    assert.equal(loft.door.ceilingExit, true, 'no middle door; the way out is the ceiling hatch');
  });

  it('picking Downstairs Den gives the wide main floor and the roomy downstairs pod', () => {
    const state = normalizeHomeDecorState({ place: 'apartment', bogLayout: 'grand' });
    assert.equal(setBogApartmentLayout(state, 'den').ok, true);
    assert.equal(resolveBogStyle(state, { lot: 305 }), 'den');
    assert.deepEqual(bogStyleSpec('den').pods.map((p) => p.id), ['mainLeft', 'mainRight', 'downstairs']);
  });
});

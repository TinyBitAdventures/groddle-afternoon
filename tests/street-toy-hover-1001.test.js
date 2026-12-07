/**
 * #1001 (a player, Lotha Harte): hovering an icicle showed a chip, "Icicle". Glitch showed no tip at all over a
 * street toy: items/clickable_broadcaster.js gave it an empty tooltip (59, 168), and Itemstack.as 553-563 draws
 * no tip without one. So the street toys (Lotha Harte's icicles, Gaare Grims' and Icicle Dangles' lights)
 * register with noHoverName: the Enter hint chip never names them, on hover, after a click (the keyboard
 * chain's `recent`) or as a phone's nearest. They keep their label ("Icicle", "Light") so nothing ever names
 * them by raw class id (tests/hover-names-raw-id.test.js).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { enterHintPick, hoverText } from '../public/js/enter-chooser.js?v=71b8f098';
import { streetToysFeature } from '../public/js/features/street-toys-feature.js?v=f5ab11d2';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));

function fakeEngine() {
  const registered = [];
  const g = () => {
    const s = { x: 0, y: 0, scale: { set() {} }, destroy() { s.destroyed = true; } };
    s.rect = () => s;
    s.fill = () => s;
    return s;
  };
  return {
    registered,
    PIXI: { Graphics: function Graphics() { return g(); } },
    entityLayer: { addChild() {} },
    decoViews: new Map(),
    mode: 'solo',
    register(t) { registered.push(t); return t; },
    unregister() {},
    setData() {},
    param() { return null; },
    query() { return null; },
  };
}

describe('#1001 street toys have no hover name', () => {
  for (const [tsid, word] of [['GHV88RQU60B3Q0G', 'Icicle'], ['GA512IH5226256P', 'Light'], ['GHF70EIUS0D3RDM', 'Light']]) {
    it(`${tsid}: every toy registers with noHoverName, and keeps its label "${word}"`, () => {
      const s = street(tsid);
      const engine = fakeEngine();
      streetToysFeature.prepareStreet(s);
      streetToysFeature.onStreetEnter(s, engine);
      try {
        assert.ok(engine.registered.length > 0, 'the street has toys');
        for (const t of engine.registered) {
          assert.equal(t.noHoverName, true, t.streetToy);
          assert.equal(hoverText(t), word);
        }
      } finally {
        streetToysFeature.onStreetClear(engine);
      }
    });
  }

  it('the Enter hint chip never picks a noHoverName thing', () => {
    const icicle = { classId: 'clickable_broadcaster', label: 'Icicle', noHoverName: true };
    const apple = { classId: 'apple', label: 'Apple' };
    assert.equal(enterHintPick({ hover: icicle, hoverInReach: true }), null);
    assert.equal(enterHintPick({ hover: icicle, hoverInReach: false }), null);
    // Just clicked (the keyboard chain's thing): still no chip.
    assert.equal(enterHintPick({ recent: icicle, hover: icicle, hoverInReach: true }), null);
    assert.deepEqual(enterHintPick({ recent: icicle, hover: apple, hoverInReach: true }), { target: apple, via: 'hover' });
    assert.equal(enterHintPick({ nearest: icicle, phone: true }), null);
    // Everything else as before.
    assert.deepEqual(enterHintPick({ hover: apple, hoverInReach: false }), { target: apple, via: 'name' });
  });
});

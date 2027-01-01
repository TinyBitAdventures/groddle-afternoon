/**
 * I1409: the tag beside a stack dragged over the pack (public/js/ui/drag-tip.js): "Put in Gathering", or in red why not,
 * from what the move itself would answer (pack-slots.js moveStack), so a full bag with a stack to top up is not "full".
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dragTipSpot, packTipWords, TIP_ABOVE, TIP_BESIDE } from '../public/js/ui/drag-tip.js?v=37c768b0';
import { BAG_DEFS, PACK_COPY, bagAccepts, isBagClass, layoutPack, moveStack } from '../public/js/pack-slots.js?v=faee49b7';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const say = (w) => (w ? `${w.no ? 'no: ' : ''}${w.parts.map((p) => (p.b ? `<${p.b}>` : p)).join('')}` : '');

describe('the tag beside a dragged stack (I1409)', () => {
  it('says what the server said (GSJS main.js 5398-5441)', () => {
    const at = { bag: 'Gathering' };
    assert.equal(say(packTipWords({ ok: true }, at)), 'Put in <Gathering>');
    assert.equal(say(packTipWords({ ok: false, reason: PACK_COPY.noRoom('Gathering') }, at)), 'no: <Gathering> is full');
    assert.equal(say(packTipWords({ ok: false, reason: PACK_COPY.wontHold('Gathering') }, at)), "no: <Gathering> can't hold that");
    assert.equal(say(packTipWords({ ok: false, reason: PACK_COPY.bagInBag }, at)), `no: ${PACK_COPY.bagInBag}`);
    assert.equal(say(packTipWords({ ok: true }, { bag: '' })), 'Move here', 'a slot of the pack');
    assert.equal(say(packTipWords({ ok: true }, { bag: 'Gathering', same: true })), 'Move here', 'another slot of its own bag');
    assert.equal(packTipWords({ ok: false, reason: '' }, at), null, 'its own slot, or a full stack of it');
    assert.equal(packTipWords({ ok: false, reason: 'missing' }, at), null);
    assert.equal(packTipWords(null), null);
  });

  it('a bag with no empty slot still takes what tops up a stack in it: red only when nothing fits', () => {
    const opts = { catalog: ITEM_CATALOG };
    const bagCls = 'bag_generic';
    const cap = BAG_DEFS[bagCls].capacity ?? BAG_DEFS[bagCls].slots;
    // A bag filled with one not-full stack of meat and other things, and a stack of meat and one of beans outside it.
    const fill = Object.keys(ITEM_CATALOG).filter((c) => c !== 'meat' && c !== 'bean_plain' && !isBagClass(c) && bagAccepts(BAG_DEFS[bagCls], c, opts)).slice(0, cap - 1);
    assert.equal(fill.length, cap - 1);
    const inv = { [bagCls]: 1, meat: 5, bean_plain: 3, ...Object.fromEntries(fill.map((c) => [c, 1])) };
    let prefs = layoutPack(inv, undefined, opts).prefs;
    const where = (c, l) => l.pack.slots.findIndex((s) => s?.cls === c);
    const key = () => Object.keys(layoutPack(inv, prefs, opts).bags)[0];
    for (const c of [...fill, 'meat']) {
      const l = layoutPack(inv, prefs, opts);
      if (where(c, l) < 0) continue;
      const r = moveStack(inv, prefs, { container: 'pack', index: where(c, l) }, { bag: key() }, opts);
      assert.equal(r.ok, true, `${c}: ${r.reason}`);
      prefs = r.prefs;
    }
    inv.meat += 2;
    const l = layoutPack(inv, prefs, opts);
    const label = l.bags[key()].label;
    const meat = where('meat', l);
    const tip = (i) => say(packTipWords(moveStack(inv, l.prefs, { container: 'pack', index: i }, { bag: key() }, opts), { bag: label }));
    assert.equal(l.bags[key()].slots.filter((s) => s && s.kind === 'stack').length, cap, 'no empty slot');
    if (meat >= 0) assert.equal(tip(meat), `Put in <${label}>`);
    assert.equal(tip(where('bean_plain', l)), `no: <${label}> is full`);
  });

  it('sits right of the picture, its middle on the pointer, and above a finger; never off the window', () => {
    const v = { tw: 120, th: 30, w: 1000, h: 800 };
    assert.deepEqual(dragTipSpot({ x: 100, y: 400, ...v }), { left: 100 + TIP_BESIDE, top: 385 });
    assert.deepEqual(dragTipSpot({ x: 950, y: 400, ...v }), { left: 950 - TIP_BESIDE - 120, top: 385 }, 'the other side by the right edge');
    assert.deepEqual(dragTipSpot({ x: 100, y: 795, ...v }), { left: 136, top: 762 });
    assert.deepEqual(dragTipSpot({ x: 200, y: 700, ...v, touch: true }), { left: 140, top: 700 - TIP_ABOVE - 30 });
    assert.deepEqual(dragTipSpot({ x: 20, y: 30, ...v, touch: true }), { left: 8, top: 8 });
  });

  it('the pack and the gifts share the one tag, and it goes when the drag leaves or ends', () => {
    const game = read('game.js');
    const pack = game.slice(game.indexOf("    id: 'pack',\n    order: 20,"), game.indexOf('  // Touch (player report 37): a stack held still'));
    assert.match(pack, /showDragTip\(words\?\.parts, \{ x: at\.x, y: at\.y, no: words\?\.no, touch: d\.input === 'touch' \}\)/);
    assert.match(pack, /leave\(\) \{\n\s+unlight\(\);\n\s+hideDragTip\(\);/);
    assert.match(pack, /end\(\) \{\n\s+unlight\(\);\n\s+hideDragTip\(\);/);
    assert.doesNotMatch(pack, /\.title = /, 'no browser tooltip');
    assert.match(read('js/features/gifts-feature.js'), /showDragTip\(drag\.kept/);
    const feature = read('js/features/bags-feature.js');
    const tryMove = feature.slice(feature.indexOf('  packMoveTry('), feature.indexOf('  packFocus('));
    assert.doesNotMatch(tryMove.slice(0, 500), /doMove|slice\.prefs =/, 'asking moves nothing');
  });
});

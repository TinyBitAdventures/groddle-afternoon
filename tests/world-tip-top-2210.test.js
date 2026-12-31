/**
 * #2210: "Enter Sloth" over a sloth high in a tree was cut off by the top of the screen: the hover label was kept off the
 * right edge but never off the top one. It stands under the top bar now, and under a notice that is up there too.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createWorldTip } from '../public/js/world-tip.js?v=97fdfaf4';

const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
function stage({ bar = null, notices = [] } = {}) {
  const node = () => ({ style: { setProperty() {} }, dataset: {}, setAttribute() {}, append() {}, offsetWidth: 140, offsetHeight: 26 });
  const doc = { createElement: node, querySelectorAll: (sel) => (sel === '.top-bar' ? (bar ? [{ getBoundingClientRect: () => bar }] : []) : sel !== '#notify-notices > *' ? [] : notices.map((b) => ({ getBoundingClientRect: () => b }))) };
  const root = { appendChild() {}, getBoundingClientRect: () => box(0, 0, 960, 550) };
  const tip = createWorldTip({ root, canvas: { getBoundingClientRect: () => box(0, 0, 960, 550) }, doc, win: { devicePixelRatio: 1 } });
  let now = 0;
  return (y) => {
    now += 1000;
    const el = tip.update({ key: 'Enter', label: 'Sloth', anchor: { x: 400, y }, chipScale: 1, alpha: 1 }, { screen: { width: 960, height: 550 }, now });
    return Number(/, (-?[\d.]+)px\)/.exec(el.style.transform)[1]);
  };
}

describe('#2210 the hover label stays on the screen', () => {
  it('stops under the top bar', () => {
    const at = stage({ bar: box(0, 0, 960, 52) });
    assert.equal(at(-80), 56);
    assert.equal(at(20), 56);
    assert.equal(at(300), 274, 'a lower one stands on its thing');
  });
  it('and under a notice there', () => {
    const at = stage({ bar: box(0, 0, 960, 52), notices: [box(250, 58, 300, 34)] });
    assert.equal(at(-80), 96);
  });
  it('a notice to the side does not move it', () => {
    assert.equal(stage({ bar: box(0, 0, 960, 52), notices: [box(700, 58, 200, 34)] })(-80), 56);
  });
  it('no bar over the world (Classic): the screen\'s own top', () => {
    assert.equal(stage()(-80), 2);
  });
});

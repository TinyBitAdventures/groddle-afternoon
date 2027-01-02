// The verb menu's footer keeps one height while it is open (Austin 2026-10-30): it hangs from its
// bottom edge, so a footer that grew and shrank with the hovered row slid the rows under a still
// pointer, picked another row, and looped.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lockVerbMenuSize, tipText, verbRowAttrs } from '../public/js/ui/verb-menu.js?v=97431108';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');

/** A footer whose height is one 18 px line per 30 characters, and rows carrying their tips. */
function fakeMenu(tips, { def = '' } = {}) {
  const detail = { textContent: '', hidden: false, style: {}, get offsetHeight() { return this.hidden ? 0 : 12 + 18 * Math.max(1, Math.ceil(this.textContent.length / 30)); } };
  const rows = tips.map((t) => ({ hidden: false, dataset: { vmTip: t }, getAttribute: () => null, hasAttribute: () => false, getClientRects: () => [1] }));
  const el = { dataset: { vmDefault: def }, querySelector: (q) => (q === '.vm-detail' ? detail : null), querySelectorAll: () => rows };
  return { el, detail, rows };
}

describe('verb menu footer lock', () => {
  it('reserves the tallest line any row can show, and puts back what was shown', () => {
    const { el, detail } = fakeMenu(['Move to Bigger Bag', '+2 mood, fresh tune +50 iMG · DR series 2/5']);
    detail.textContent = 'Move to Bigger Bag';
    lockVerbMenuSize(el);
    assert.equal(detail.style.minHeight, '48px', 'two lines');
    assert.equal(detail.textContent, 'Move to Bigger Bag');
    assert.ok(el.dataset.vmLock);
  });
  it('I1671: a list is a line each with its names in bold; markup from anywhere else stays words', () => {
    assert.equal(tipText(['+5 mood', '<b>Smashed</b> for 4 min', '', 'a <i>b</i>']), '+5 mood\n**Smashed** for 4 min\na b');
    assert.equal(tipText('a <b>b</b>\nc'), 'a b c', 'one line, as before');
    assert.match(verbRowAttrs({ tip: ['a', '"<img>"'] }), /data-vm-tip="a\n&quot;&quot;"/);
    const { el, detail } = fakeMenu(['+5 mood\n**Smashed** for 4 min\n<b>x']);
    const drawn = [];
    Object.defineProperty(detail, 'innerHTML', { get: () => '', set: (v) => drawn.push(v) });
    lockVerbMenuSize(el);
    assert.deepEqual(drawn, ['+5 mood<br><b>Smashed</b> for 4 min<br>&lt;b&gt;x']);
  });
  it('measures once per set of rows', () => {
    const { el, detail } = fakeMenu(['a', 'b']);
    lockVerbMenuSize(el);
    detail.style.minHeight = 'kept';
    lockVerbMenuSize(el);
    assert.equal(detail.style.minHeight, 'kept');
  });
  it('keeps no room when no row has a line: never an empty box', () => {
    const { el, detail } = fakeMenu(['', '']);
    lockVerbMenuSize(el);
    assert.equal(detail.hidden, true);
    assert.equal(el.dataset.vmLock, undefined);
  });
  it('waits while the footer has no layout (a hidden menu), so it measures when shown', () => {
    const { el, detail } = fakeMenu(['a']);
    Object.defineProperty(detail, 'offsetHeight', { get: () => 0 });
    lockVerbMenuSize(el);
    assert.equal(el.dataset.vmLock, undefined);
  });
  it('both menus lock before they are measured and placed, and forget the lock when redrawn', () => {
    const pack = game.slice(game.indexOf('function positionPackPopover('), game.indexOf('function paradiseCourseForTicket('));
    assert.ok(pack.indexOf('lockVerbMenuSize(pop)') < pack.indexOf('pop.offsetWidth'));
    const world = game.slice(game.indexOf('function placeWorldVerbMenu('));
    assert.ok(world.indexOf('lockVerbMenuSize(menu)') < world.indexOf('card.offsetHeight'));
    assert.match(game, /pop\.innerHTML = markup;\n\s+delete pop\.dataset\.vmLock;/);
    assert.match(game, /delete menu\.dataset\.vmLock;\n\s+list\.innerHTML = '';/);
  });
});

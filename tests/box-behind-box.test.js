/**
 * Austin 2026-12-30 ("Boxes that land exactly on top of each other": say it when it happens): a Storage
 * Display Box set down exactly over another says "Another box is behind this one." (js/home-arrange.js
 * boxHidden, features/homes-feature.js noteBoxHidden).
 * Run: node --test tests/box-behind-box.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARRANGE_TEXT, BOX_HIDDEN_PX, boxHidden } from '../public/js/home-arrange.js?v=ad165e9c';

const box = (id, x, y, z = id, more = {}) => ({ id, classTsid: 'bag_furniture_sdb', slot: 'wall', x, y, z, ...more });
const room = (...placed) => ({ placed });

describe('a box that lands exactly over another', () => {
  it('names the one behind, and only when it is hidden', () => {
    assert.deepEqual(boxHidden(room(box(1, 400, 300), box(2, 400, 300)), [2]), { id: 2, other: 1, behind: false });
    assert.deepEqual(boxHidden(room(box(1, 400, 300), box(2, 400 + BOX_HIDDEN_PX, 300)), [2]), { id: 2, other: 1, behind: false });
    assert.equal(boxHidden(room(box(1, 400, 300), box(2, 400 + BOX_HIDDEN_PX + 1, 300)), [2]), null);
    assert.equal(boxHidden(room(box(1, 400, 300), box(2, 400, 340)), [2]), null);
    assert.equal(boxHidden(room(box(1, 400, 300)), [1]), null);
  });

  it('says so the other way round when the moved box is the hidden one', () => {
    assert.deepEqual(boxHidden(room(box(1, 400, 300, 9), box(2, 400, 300, 3)), [2]), { id: 2, other: 1, behind: true });
  });

  it('speaks of boxes only, never of the picked group\'s own, and never of a missing piece', () => {
    assert.equal(boxHidden(room({ ...box(1, 400, 300), classTsid: 'furniture_wall_decoration' }, box(2, 400, 300)), [2]), null);
    assert.equal(boxHidden(room(box(1, 400, 300), box(2, 400, 300)), [1, 2]), null);
    assert.equal(boxHidden(room(box(1, 400, 300)), [undefined]), null);
  });

  it('is asked after a drop, a nudge and a group move, in plain words', () => {
    const src = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
    assert.equal(src.match(/noteBoxHidden\(engine, /g).length, 5);
    assert.equal(ARRANGE_TEXT.boxBehind, 'Another box is behind this one.');
  });
});

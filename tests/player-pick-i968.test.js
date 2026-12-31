/** I968: choosing whom shows faces in rows of three: the look worn here over the site's picture over the first letter, by mouse or keys. */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PICK_COLUMNS, createPlayerGrid, gridStep } from '../public/js/ui/player-pick.js?v=e2f3a034';
import { page } from './social-fake-dom.js';

const real = globalThis.document;
afterEach(() => { globalThis.document = real; });
const settle = () => new Promise((r) => setTimeout(r, 5));
const PLAYERS = ['Tansy Pibble', 'Old Biscuit', 'Mossy Quill', 'Nettie Thimble', 'Fig <b>Dapple</b>'].map((name, i) => ({ id: 10 + i, name, look: { vector: { hair: i } } }));
function grid(o = {}) {
  const p = page();
  globalThis.document = p.doc;
  const picked = [];
  const g = createPlayerGrid({ doc: p.doc, players: PLAYERS, pick: (x) => picked.push(x.id), ...o });
  p.dock.append(g.node);
  return { ...p, g, picked, cells: g.node.querySelectorAll('[data-pverb-to]') };
}

describe('I968: whom, by their faces', () => {
  it('a cell each, in the street\'s order: the letter, the site\'s picture, the name as plain text', () => {
    const t = grid();
    assert.deepEqual(t.cells.map((b) => b.getAttribute('data-pverb-to')), ['10', '11', '12', '13', '14']);
    assert.equal(t.cells[4].querySelector('.pverb-name').textContent, 'Fig <b>Dapple</b>');
    assert.equal(t.cells[4].querySelector('b'), null);
    assert.equal(t.cells[0].querySelector('.social-av').children[0].children[0].getAttribute('src'), '/players/10/tile');
    t.cells[2].click();
    assert.deepEqual(t.picked, [12]);
  });
  it('the look they wear here goes over the picture, one at a time, and none after the picker closes', async () => {
    const asked = [];
    let let2 = null;
    const t = grid({ portrait: (p) => { asked.push(p.id); return p.id === 11 ? new Promise((r) => { let2 = r; }) : p.id === 10 ? 'data:image/png;base64,AA==' : null; } });
    await settle();
    assert.deepEqual(asked, [10, 11], 'the third waits for the second');
    const av = t.cells[0].querySelector('.social-av');
    assert.equal(av.children.at(-1).children[0].src, 'data:image/png;base64,AA==');
    t.g.stop();
    let2(null);
    await settle();
    assert.deepEqual(asked, [10, 11]);
  });
  it('a look that will not paint leaves the site\'s picture', async () => {
    const t = grid({ portrait: async () => { throw new Error('no parts'); } });
    await settle();
    assert.equal(t.cells[0].querySelector('.social-av').children.length, 1);
  });
  it('arrow keys: along everybody, up and down a row, never past an end', () => {
    assert.equal(PICK_COLUMNS, 3);
    const to = (i, key, n = 5) => gridStep(i, key, n);
    assert.deepEqual([to(0, 'ArrowRight'), to(2, 'ArrowRight'), to(4, 'ArrowRight'), to(0, 'ArrowLeft'), to(3, 'ArrowLeft')], [1, 3, 4, 0, 2]);
    assert.deepEqual([to(0, 'ArrowDown'), to(2, 'ArrowDown'), to(4, 'ArrowDown'), to(4, 'ArrowUp'), to(1, 'ArrowUp')], [3, 4, 4, 1, 1]);
    assert.deepEqual([to(3, 'Home'), to(1, 'End'), to(1, 'a'), gridStep(0, 'End', 0)], [0, 4, -1, -1]);
    const t = grid();
    t.cells[0].focus();
    t.cells[0].dispatch('keydown', { key: 'ArrowDown' });
    assert.equal(t.doc.activeElement, t.cells[3]);
  });
});

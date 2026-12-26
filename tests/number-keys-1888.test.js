/**
 * #1888: the energy popover prints 1, 2, 3 on its foods, but its key listener sat on the popover itself,
 * and a click that opens it gives the focus to the world (js/ui/focus-return.js, data-click-releases): the
 * numbers went to the street. js/ui/number-keys.js answers them while the list is open, wherever the focus is.
 * Run: node --test tests/number-keys-1888.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { bindNumberKeys, numberedRow } from '../public/js/ui/number-keys.js?v=f3480c2c';

const PUB = join(import.meta.dirname, '../public');
const game = readFileSync(join(PUB, 'game.js'), 'utf8');

/** The page as the module sees it: what has the focus, the list, and the street behind it all. */
function page() {
  const listeners = [];
  const doc = { activeElement: null, addEventListener: (_t, fn) => listeners.push(fn), removeEventListener: () => {} };
  const picked = [];
  const world = [];
  const node = (own = false) => ({ closest: () => (own ? {} : null) });
  const rows = ['a', 'b'].map((n) => ({ ...node(), click: () => picked.push(n) }));
  const pop = { hidden: false, ownerDocument: doc, contains: (el) => rows.includes(el) };
  const on = { street: node(), row: rows[0], field: node(true), menu: node(true) };
  bindNumberKeys(pop, { rows: () => rows });
  const press = (key, focus, more = {}) => {
    doc.activeElement = on[focus];
    const e = { key, defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...more };
    for (const fn of listeners) fn(e);
    if (!e.stopped) world.push(key);
  };
  return { pop, picked, world, press };
}

describe('an open popover answers the numbers it prints (#1888)', () => {
  it('numberedRow: a row, a number with no row, or not its key', () => {
    assert.equal(numberedRow({ key: '1' }, 2), 0);
    assert.equal(numberedRow({ key: '5' }, 2), -1, 'taken, so 5 says no hi');
    for (const e of [{ key: '0' }, { key: 'a' }, { key: '1', ctrlKey: true }, { key: '1', altKey: true }, null]) assert.equal(numberedRow(e, 2), null);
    assert.equal(numberedRow({ key: '1' }, 0), null, 'an empty list leaves the key to the world');
  });

  it('with the focus on the street (a click opened it) or in the list, and the street never hears it', () => {
    const p = page();
    p.press('2', 'street');
    p.press('1', 'row');
    p.press('7', 'street');
    assert.deepEqual(p.picked, ['b', 'a']);
    assert.deepEqual(p.world, []);
    p.press(' ', 'street');
    assert.deepEqual(p.world, [' '], 'other keys go on');
  });

  it('a held key picks once; closed, typing or under a menu of its own keys it takes nothing', () => {
    const p = page();
    p.press('1', 'street');
    p.press('1', 'street', { repeat: true });
    assert.deepEqual(p.picked, ['a']);
    p.press('1', 'field');
    p.press('1', 'menu');
    p.pop.hidden = true;
    p.press('1', 'street');
    assert.deepEqual(p.picked, ['a']);
    assert.deepEqual(p.world, ['1', '1', '1']);
  });

  it('the energy and mood popover uses it, and a pick by number leaves the focus with the world', () => {
    assert.match(game, /bindNumberKeys\(menu, \{ rows: \(\) => menu\.querySelectorAll\('\[data-vital-use\]'\) \}\);/);
    assert.match(game, /const hadKeys = menu\.contains\(document\.activeElement\);/);
  });

  it('the class: every list numbered by the stylesheet is wired here, and no popover listens for digits on its own element', () => {
    const css = ['style.css', ...readdirSync(join(PUB, 'css')).filter((f) => f.endsWith('.css')).map((f) => `css/${f}`)].map((f) => readFileSync(join(PUB, f), 'utf8')).join('\n');
    assert.deepEqual([...new Set([...css.matchAll(/content:\s*counter\(([\w-]+)\)/g)].map((m) => m[1]))], ['snack'], 'a new numbered list: wire it with bindNumberKeys and add it here');
    const own = [];
    for (const dir of ['js', 'js/ui', 'js/features']) {
      for (const f of readdirSync(join(PUB, dir)).filter((x) => x.endsWith('.js'))) {
        const src = readFileSync(join(PUB, dir, f), 'utf8');
        for (const m of src.matchAll(/(\w+)\.addEventListener\('keydown', \(e\) => \{([\s\S]{0,700}?)\n {2,6}\}\);/g)) if (/\[1-9\]/.test(m[2]) && !['window', 'document', 'win', 'doc'].includes(m[1])) own.push(`${dir}/${f}: ${m[1]}`);
      }
    }
    assert.deepEqual(own, []);
  });

  it('the right-click menu keeps its focus, and so its numbers, when its title is pressed', () => {
    assert.match(readFileSync(join(PUB, 'js/ui/context-menu.js'), 'utf8'), /addEventListener\('mousedown', \(e\) => \{\s*if \(!e\.target\?\.closest\?\.\('\.vm-row'\)\) e\.preventDefault\(\);/);
  });
});

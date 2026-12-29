/**
 * #2014 (Austin 2026-12-28: "It should be possible to play Glitch nearly exclusively on the keyboard"): the pack by keys,
 * as Glitch's was (glitch-client PackDisplayManager.as 250-485), and the Map's streets, which only took a click.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { clientKeyAction, hotkeySections } from '../public/js/client-hotkeys.js?v=80387218';
import { packStep } from '../public/js/ui/pack-keys.js?v=7b756018';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const game = read('game.js');

describe('#2014: the pack by keys', () => {
  it('Left and Right go round the row, Up and Down in and out of a bag', () => {
    assert.equal(packStep('ArrowRight', 4, 5), 0);
    assert.equal(packStep('a', 0, 5), 4);
    assert.equal(packStep('Home', 3, 5), 0);
    assert.equal(packStep('End', 0, 5), 4);
    assert.equal(packStep('ArrowUp', 2, 5), 'up');
    assert.equal(packStep('s', 2, 5), 'down');
    assert.equal(packStep('Enter', 2, 5), null, 'Enter is the slot\'s own');
  });

  it('in a bag Up and Down go a line at a time, and out from its last line', () => {
    assert.equal(packStep('ArrowDown', 1, 12, 8), 9);
    assert.equal(packStep('ArrowDown', 9, 12, 8), 'down');
    assert.equal(packStep('ArrowDown', 6, 12, 8), 'down', 'nothing under it');
    assert.equal(packStep('ArrowUp', 9, 12, 8), 1);
    assert.equal(packStep('ArrowUp', 1, 12, 8), 'up');
  });

  it('Shift+B is its key; B alone stays Badges', () => {
    assert.equal(clientKeyAction({ key: 'B', shiftKey: true }), 'pack');
    assert.equal(clientKeyAction({ key: 'b' }), null);
    const rows = hotkeySections().flatMap((s) => s.rows);
    assert.deepEqual(rows.find((r) => r[0] === 'Pack')[1], [['Shift', 'B']]);
  });

  it('a stack\'s menu closed with Esc goes back to its slot', () => {
    assert.match(game, /if \(fromSlot\) packKeys\(\)\.back\(\);/);
  });
});

describe('#2014: the rest by keys', () => {
  it('a street found on the Map opens its menu, unless a pointer found it', () => {
    assert.match(game, /function pickFoundStreet\(g\) \{\s+if \(lastInput\(\) === 'pointer'\) return;/);
    assert.match(game, /if \(!find\) keepMapKeys\(panel, keysWere\);/);
  });

  it('Esc on a button round the game gives the keys back', () => {
    assert.match(game, /keyboardOn\?\.closest\?\.\('\.top-bar, #local-chat-dock, #pack-bar'\)\) focusWorld\(\);/);
  });

  it('Decorate keeps Tab for its tray', () => {
    assert.match(game, /tabToChat: \(\) => !features\.query\('homeEditMode', engine\)/);
    assert.match(read('js/features/homes-feature.js'), /#homes-bar \[role="tab"\]\[aria-selected="true"\]/);
  });
});

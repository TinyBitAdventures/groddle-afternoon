/**
 * #1794: key 5 picked a seed and said hi at once, because the hi had a key listener of its own beside game.js's.
 * Glitch: an open menu took the focus and 1 to 5 stopped (LocationInputHandler.as 115-163, TSMainView.as 556).
 * #1786: a tablet online has the Hi button a phone has, and the hint names it.
 * Run: node --test tests/hi-key-menus-1794.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const hi = read('public/js/features/hi-signs-feature.js');
const game = read('public/game.js');
const realtime = read('public/js/features/realtime-feature.js');

describe('key 5 says hi only when nothing open wants it', () => {
  it('the hi has no key listener of its own', () => {
    assert.doesNotMatch(hi, /addEventListener\('key(down|up|press)', onKey/);
    assert.match(hi, /hiKey: \(e\) => onKey\(e\)/);
  });

  it('game.js asks after the menu numbers, the signpost and the emotes', () => {
    const at = game.indexOf("features.query('hiKey', e)");
    assert.ok(at > 0);
    assert.equal(game.indexOf("features.query('hiKey', e)", at + 1), -1, 'asked once');
    const emote = game.indexOf('playEmoteKey(emoteKey);');
    assert.ok(emote > 0 && emote < at && at - emote < 200, 'straight after 1 to 4');
  });
});

describe('a tablet has the Hi button', () => {
  it('the button and the hint ask the same question', () => {
    assert.match(realtime, /if \(isPhoneDevice\(\) \|\| isTabletDevice\(\)\) emoteRow\.append\([^\n]*data-say-hi/);
    assert.match(hi, /phone: isPhoneDevice\(\) \|\| isTabletDevice\(\)/);
  });
});

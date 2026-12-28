/**
 * Austin's picks of December 28.
 * - The Party ATM's sign counts down as 00:44:34 in the middle of its glass (glitch-client LocationItemstackView.as
 *   929-972, StringUtil.as formatSecsAsDigitalClock 159-167).
 * - #1976: the finished Make card goes to the same tool's other recipes without leaving the window.
 * Run: node --test tests/dec28-party-sign-and-make-other.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partySignClock } from '../public/js/party-spaces.js?v=d3bbc51d';

const src = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const fnSrc = (text, name) => { const at = text.indexOf(`function ${name}(`); return at < 0 ? '' : text.slice(at, text.indexOf('\n}\n', at) + 2); };

describe('the Party ATM sign', () => {
  it('always shows hours, minutes and seconds', () => {
    assert.equal(partySignClock((44 * 60 + 34) * 1000), '00:44:34');
    assert.equal(partySignClock(3600 * 1000), '01:00:00');
    assert.equal(partySignClock(0), '00:00:00');
    assert.equal(partySignClock(-5), '00:00:00');
    assert.equal(partySignClock(undefined), '00:00:00');
  });
  it('is set every tick while the party lives', () => {
    const feature = src('js/features/party-spaces-feature.js');
    assert.match(feature, /if \(insideLiveParty\(engine\)\) \{[^}]*tickAtm\(now\);/);
    assert.match(fnSrc(feature, 'tickAtm'), /partySignClock\(partyRemainingMs\(party\(\), now\)\)/);
  });
});

describe('#1976: Make something else', () => {
  const game = src('game.js');
  it('sits beside Make more, and Enter stays Done', () => {
    const show = fnSrc(game, 'showMakeResult');
    assert.match(show, /data-mr-other data-enter-choice>\$\{MAKE_OTHER_LABEL\}/);
    assert.match(show, /data-mr-done data-enter-primary/);
  });
  it('opens the list of the tool that made it, with no search left over', () => {
    const fn = fnSrc(game, 'makeSomethingElse');
    assert.match(fn, /if \(makingNow\(\)\) return;/);
    assert.match(fn, /makeView = 'tool';\s*makeToolFilter = tool;/);
    assert.match(fn, /makeSearchQuery = '';\s*makeSelected = null;/);
    assert.match(fn, /renderMakePanel\(\);/);
  });
});

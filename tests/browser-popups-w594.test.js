/**
 * W594: the game asks on its own card, never in the browser's pop-up (which froze the page, named the site's address and
 * wore neither skin): leaving the Museum of the Rook, the tutorial, Gentle Island's second try and a race.
 * Run: node --test tests/browser-popups-w594.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ENTER_HIGHLIGHT, ENTER_PRIMARY, resetEnterHighlight } from '../public/js/ui/enter-primary.js?v=79f0c30f';

const pub = join(import.meta.dirname, '..', 'public');
const read = (p) => readFileSync(join(pub, p), 'utf8');
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : d.name.endsWith('.js') ? [join(dir, d.name)] : []));
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const between = (src, a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));

const game = read('game.js');
const races = read('js/features/races-feature.js');
const newxp = read('js/features/newxp-feature.js');

describe('the game never opens the browser’s own pop-up', () => {
  it('no confirm, alert or prompt in anything the game runs (the map maker is a page of its own)', () => {
    const all = [join(pub, 'game.js'), ...files(join(pub, 'js')).filter((f) => !relative(pub, f).startsWith('js/builder/'))];
    for (const f of all) assert.doesNotMatch(code(readFileSync(f, 'utf8')), /\b(?:window|globalThis)\.(?:confirm|alert|prompt)\b|typeof confirm\b/, relative(pub, f));
  });
});

describe('each question has a way out, and nothing is left without the yes', () => {
  it('the museum: an unfinished tour asks, a finished one just leaves', () => {
    const fn = between(game, 'function confirmLeaveRookMuseum()', 'function updateRookMuseum()');
    assert.match(fn, /if \(rookMuseumState\.status === 'complete'\) return leave\(\);/);
    assert.match(fn, /cancelable: true,[\s\S]*cancelLabel: 'Stay',[\s\S]*onComplete: leave,/);
  });
  it('a race: it runs on behind the question, which goes by itself when that race ends', () => {
    const fn = between(races, 'function confirmForfeit(engine)', 'function respawn(');
    assert.match(fn, /if \(run !== asked \|\| !raceIsLive\(run\)\) return;/, 'a late yes gives nothing up');
    assert.match(fn, /id: LEAVE_QUESTION,[\s\S]*cancelLabel: 'Keep racing',[\s\S]*onComplete: leave,/);
    assert.match(races, /if \(leaveAsked && \(run !== leaveAsked \|\| !raceIsLive\(run\)\)\) \{\s*leaveAsked = null;\s*engine\.closeQuestion\?\.\(LEAVE_QUESTION\);/);
    assert.match(game, /closeQuestion: \(id\) => closeScriptedQuestion\(id\),/);
    for (const [, t] of read('js/races.js').matchAll(/ticket: '([^']+)'/g)) assert.ok(existsSync(join(pub, `assets/sprites/icons/${t}@3x.webp`)), t);
  });
  it('the tutorial: both ways out ask, and Enter answers the card, not the bubble behind it', () => {
    assert.match(newxp, /askFirst\(engineRef, \{\s*title: 'Skip the tutorial\?'/);
    assert.match(newxp, /askFirst\(engine, REPLAY_TEXT\.leaveAsk, /);
    assert.match(newxp, /if \(!bubbleTakesEnter\(e\) \|\| engineRef\?\.questDialogueOpen\?\.\(\)\) return;/);
    assert.match(newxp, /onComplete: \(\) => \{\s*if \(active\(\)\) go\(\);/);
  });
  it('a Cubimal is never set free without its own question’s yes', () => {
    const fn = between(game, 'function setPackedCubimalFree(', 'const result = setCubimalFree(');
    assert.match(fn, /if \(opts\.confirm !== false\) \{\s*features\.query\('confirmCubimalFree'[^\n]*\n\s*return false;\s*\}/);
  });
});

describe('the card it is asked on', () => {
  it('a question with no speaker says so (kicker: null): in Classic an empty one was headed Magic Rock', () => {
    for (const f of ['game.js', ...['races', 'newxp', 'cubimal-race', 'game-teleporter'].map((n) => `js/features/${n}-feature.js`)]) assert.doesNotMatch(read(f), /kicker: ''|: '',\n\s+beats/, f);
  });
  it('a card that waits unseen behind a street\u2019s name has its ring when it shows', () => {
    const marks = new Set();
    const button = { disabled: false, closest: () => null, getClientRects: () => [1], ownerDocument: { defaultView: { getComputedStyle: () => ({ visibility: 'hidden' }) } }, setAttribute: (k) => marks.add(k), hasAttribute: (k) => marks.has(k), removeAttribute: (k) => marks.delete(k) };
    resetEnterHighlight({ querySelectorAll: (q) => (q === `[${ENTER_PRIMARY}]` ? [button] : []) });
    assert.ok(marks.has(ENTER_HIGHLIGHT));
  });
});

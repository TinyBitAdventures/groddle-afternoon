/**
 * #1209: emdot's arrow keys stopped on an iPad until a browser restart; not reproduced. A report and a stuck
 * press now carry one line of key diagnostics (js/key-trail.js): the last keydown and keyup (key, when, the
 * element it went to), the element with the keyboard, the keys held and the last let-go (keysReleased), and
 * what holds the keys (inputBlockReason, the signpost). It rides in the context's errors, which the site keeps
 * and shows as they come (BugReports::context, console.js contextRows, stuck.js), so no site change.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEY_LINE_MAX, createKeyTrail, elementName, keyLine } from '../public/js/key-trail.js?v=09255be6';
import { reportContext } from '../public/js/features/bug-report-feature.js?v=503f3e54';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const el = (tagName, id = '', field = false) => ({ tagName, id, matches: (sel) => field && /textarea/.test(sel) });

describe('#1209: key diagnostics in a report and a stuck press', () => {
  it('names elements as tag#id', () => {
    assert.equal(elementName(el('canvas')), 'CANVAS#');
    assert.equal(elementName(el('TEXTAREA', 'local-chat-input')), 'TEXTAREA#local-chat-input');
    assert.equal(elementName(null), '-');
  });

  it('keeps only the last keydown and keyup, and the last let-go', () => {
    const t = createKeyTrail();
    const canvas = el('CANVAS');
    t.note({ type: 'keydown', key: 'ArrowRight', target: canvas, isTrusted: true }, 1000);
    t.note({ type: 'keydown', key: 'ArrowLeft', target: canvas, isTrusted: true, repeat: true }, 2000);
    t.note({ type: 'keyup', key: 'ArrowLeft', target: canvas, isTrusted: false }, 2500);
    t.released('blur', 3000);
    const line = t.line({ held: ['ArrowLeft'], focused: el('BODY'), blocked: 'quest dialogue' }, 4000);
    // The last movement press (not an auto-repeat) is kept too, with the count since load (#1209 again),
    // and the last walking keydown with whether it reached the game (#1278).
    assert.equal(line, 'keys: down ArrowLeft 2s ago on CANVAS# (repeat); up ArrowLeft 1.5s ago on CANVAS# (scripted); moved ArrowRight 3s ago on CANVAS# (1 since load); held ArrowLeft; let go blur 1s ago; focus BODY#; blocked quest dialogue; move ArrowLeft 2s ago on CANVAS# not reached, card none');
    assert.doesNotMatch(line.replace(/; moved [^;]*/, ''), /ArrowRight/, 'no history beyond the last');
  });

  it('a key typed in a text field is only "typing"; nothing seen says so', () => {
    const t = createKeyTrail();
    t.note({ type: 'keydown', key: 'h', target: el('TEXTAREA', 'local-chat-input', true) }, 0);
    assert.match(t.line({}, 0), /^keys: down typing 0s ago on TEXTAREA#local-chat-input; up none; moved none \(0 since load\); held none; let go never; focus -; blocked none$/);
    assert.equal(keyLine({}, {}, 0), 'keys: down none; up none; moved none (0 since load); held none; let go never; focus -; blocked none');
  });

  it('stays one short line, however many keys are held', () => {
    const held = Array.from({ length: 30 }, (_, i) => `Key${i}`.repeat(4));
    const line = keyLine({}, { held }, 0);
    assert.ok(line.length <= KEY_LINE_MAX);
    assert.match(line, /\+24;/);
  });

  it('rides in the context errors a report and a stuck press send (the site keeps errors as they come)', () => {
    const engine = { keyLine: () => 'keys: down ArrowLeft 1s ago on CANVAS#; up none; held ArrowLeft; let go never; focus BODY#; blocked none' };
    const ctx = reportContext(engine, ['TypeError: x'], { document: null, location: {}, navigator: {} }, null, '');
    assert.ok(ctx.errors.includes(engine.keyLine()), JSON.stringify(ctx.errors));
    assert.equal(ctx.errors[0], 'TypeError: x');
    // The stuck press sends a report's context (js/stuck-report.js stuckPayload).
    assert.match(read('public/js/stuck-report.js'), /`context` is a report's/);
    // Without the hook (an old engine, a test) nothing is added.
    assert.deepEqual(reportContext({}, [], { document: null, location: {}, navigator: {} }, null, '').errors.filter((e) => /^keys:/.test(e)), []);
  });

  it('wired in game.js: every key heard, the let-go, and the reason the keys are held', () => {
    const game = read('public/game.js');
    assert.match(game, /const keyTrail = createKeyTrail\(\{ cardNow: \(\) => enterCardSummary\(document\) \}\);/);
    assert.match(game, /onRelease: \(why\) => \{\n\s+keyTrail\.released\(why\);\n\s+setCanvasData\('keysReleased', why\);/);
    assert.match(game, /window\.addEventListener\('keydown', \(e\) => keyTrail\.note\(e\), \{ capture: true \}\);/);
    assert.match(game, /window\.addEventListener\('keyup', \(e\) => keyTrail\.note\(e\), \{ capture: true \}\);/);
    assert.match(game, /function gameplayInputBlocked\(\) \{\n\s+return Boolean\(inputBlockReason\(\)\);/);
    assert.match(game, /keyLine: \(\) => keyTrail\.line\(\{ held: keys, focused: document\.activeElement, blocked: signpostStillHeld\(\) \? 'signpost' : inputBlockReason\(\) \}\)/);
  });
});

/**
 * The report form's error list (js/features/bug-report-feature.js; the site keeps ten lines,
 * BugReports.php MAX_ERRORS), after #913-#922 and the Firefox for iOS reports:
 * - an unhandled rejection kept its message alone ("Unhandled: Cannot read properties of null
 *   (reading 'orig')", no file or line); it now keeps a short stack as the window error handler
 *   does (rejectionLine: the message and up to five frames, the page's origin left out);
 * - "Script error." with no file (a script from another site: Firefox for iOS's own injected
 *   scripts) took a line each and pushed real errors out of the ten; they now share one counted line;
 * - the same line again (five trophies throwing alike) is one line with a count, moved to newest.
 * Run: node --test tests/report-errors-collect-1202.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as report from '../public/js/features/bug-report-feature.js?v=03bab89e';

const { rememberError, pageErrorLine } = report;
const root = join(import.meta.dirname, '..');

function withOrigin(origin, fn) {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { value: { origin }, configurable: true });
  try { return fn(); } finally {
    if (saved) Object.defineProperty(globalThis, 'location', saved);
    else delete globalThis.location;
  }
}

describe('the report form\'s error list', () => {
  it('an unhandled rejection keeps its message and a short stack (Chrome: the stack leads with the message)', () => {
    assert.equal(typeof report.rejectionLine, 'function', 'rejectionLine exists');
    const frames = Array.from({ length: 8 }, (_, i) => `    at fit${i} (https://groddleafternoon.com/js/features/home-storage-feature.js?v=0123abcd:${400 + i}:19)`);
    const err = new TypeError("Cannot read properties of null (reading 'orig')");
    err.stack = [`TypeError: ${err.message}`, ...frames].join('\n');
    const line = withOrigin('https://groddleafternoon.com', () => report.rejectionLine({ reason: err }));
    assert.match(line, /^Unhandled: TypeError: Cannot read properties of null \(reading 'orig'\) at fit0 \(\/js\/features\/home-storage-feature\.js\?v=0123abcd:400:19\)/);
    assert.match(line, /at fit4 \(/, 'five frames');
    assert.doesNotMatch(line, /fit5|groddleafternoon\.com/, 'no more, and no origin');
  });

  it('Firefox and Safari stacks are frames only: the message leads; a rejection with no stack keeps its words', () => {
    const err = new TypeError("can't access property \"orig\", this._texture is null");
    err.stack = 'fit@https://groddleafternoon.com/js/features/home-storage-feature.js:403:7\nonLoaded/<@https://groddleafternoon.com/js/textures.js:684:42\n';
    const line = withOrigin('https://groddleafternoon.com', () => report.rejectionLine({ reason: err }));
    assert.equal(line, 'Unhandled: TypeError: can\'t access property "orig", this._texture is null fit@/js/features/home-storage-feature.js:403:7 onLoaded/<@/js/textures.js:684:42');
    assert.equal(report.rejectionLine({ reason: 'plain words' }), 'Unhandled: plain words');
    assert.equal(report.rejectionLine({ reason: undefined }), 'Unhandled: undefined');
    assert.equal(report.rejectionLine({ reason: { message: 'no stack' } }), 'Unhandled: no stack');
  });

  it('"Script error." with no file shares one counted line and never pushes real errors out', () => {
    const list = [];
    for (let i = 0; i < 6; i++) rememberError(list, `Error ${i} at game.js:${i}`);
    for (let i = 0; i < 25; i++) rememberError(list, pageErrorLine({ message: 'Script error.' }));
    rememberError(list, 'Uncaught Script error.');
    assert.equal(list.filter((l) => /^Script error\./.test(l)).length, 1, 'one line for all of them');
    assert.equal(list.length, 7);
    assert.deepEqual(list.slice(0, 6), Array.from({ length: 6 }, (_, i) => `Error ${i} at game.js:${i}`), 'the real errors stay');
    assert.equal(list.at(-1), `${report.SCRIPT_ERROR_LINE} (x26)`);
    assert.ok(!list.at(-1).includes('—'), 'no em dash');
  });

  it('the same line again is one line with a count, moved to newest; other lines are left alone', () => {
    const list = [];
    rememberError(list, 'A');
    for (let i = 0; i < 5; i++) rememberError(list, "Unhandled: TypeError: Cannot read properties of null (reading 'orig') at fit (/js/x.js:1:1)");
    rememberError(list, 'B');
    rememberError(list, 'A');
    assert.deepEqual(list, ["Unhandled: TypeError: Cannot read properties of null (reading 'orig') at fit (/js/x.js:1:1) (x5)", 'B', 'A (x2)']);
    // A counted line stays within the site's 600.
    const long = 'y'.repeat(900);
    rememberError(list, long);
    rememberError(list, long);
    assert.equal(list.at(-1).length, 600);
    assert.match(list.at(-1), / \(x2\)$/);
    // Ten distinct lines still keep the last ten; a line pushed out starts counting afresh.
    const ten = [];
    for (let i = 0; i < 12; i++) rememberError(ten, `E${i}`);
    rememberError(ten, 'E0');
    assert.equal(ten.length, 10);
    assert.equal(ten.at(-1), 'E0');
  });

  it('the page listeners feed rememberError through pageErrorLine and rejectionLine', () => {
    const src = readFileSync(join(root, 'public/js/features/bug-report-feature.js'), 'utf8');
    assert.match(src, /window\.addEventListener\('error', \(e\) => rememberError\(pageErrors, pageErrorLine\(e\)\)\);/);
    assert.match(src, /window\.addEventListener\('unhandledrejection', \(e\) => rememberError\(pageErrors, rejectionLine\(e\)\)\);/);
  });
});

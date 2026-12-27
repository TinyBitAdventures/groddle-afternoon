/**
 * No file may forget a kind of home (Austin 2026-12-26: "Every house needs a unique key and spaces."; plan K4.2 of
 * own-a-model-home): every file of the game, the site and the realtime server whose code names an apartment or a
 * treehouse is on a list that says how it answers for the other kinds (tests/fixtures/home-kinds-register.json). A new
 * file, one more switch in an old one, or an "apartment, else treehouse" fails here until somebody answers:
 *   node tools/home-kinds-register.mjs --write js/x.js=model        (or =table, or "=reason:why")
 * tools/home-kinds-register.mjs says what is counted and what each answer means.
 *
 * Run: node --test tests/home-kinds-register.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { HOWS, plainCode, readRegister, refreshed, registerFaults, reposHere, scanKinds, todoAllowed } from '../tools/home-kinds-register.mjs';

const list = readRegister();
const scan = scanKinds();

describe('every file that names a kind of home', () => {
  it('is on the list with an answer that still holds', () => {
    const faults = registerFaults(list, scan, { todo: todoAllowed(list), repos: reposHere() });
    assert.deepEqual(faults, [], `\n${faults.join('\n')}\nAnswer with: node tools/home-kinds-register.mjs --write <file>=table|model|"reason:why"\n`);
  });

  it('the list is one the tool wrote: every row has its counts and an answer', () => {
    for (const [key, row] of Object.entries(list.files)) {
      assert.match(key, /^(game|site|server):\S+$/);
      assert.ok(Number.isInteger(row.old) && row.old > 0 && Number.isInteger(row.model) && HOWS.includes(row.how), key);
    }
  });

  it('the list catches what it is for', () => {
    const now = { old: 3, model: 0, elses: 0, table: false };
    const row = (over) => ({ files: { 'game:a.js': { old: 3, model: 0, how: 'reason', why: 'Glitch\'s own', ...over } } });
    const faults = (l, s, o = {}) => registerFaults(l, { 'game:a.js': { ...now, ...s } }, { repos: ['game'], ...o }).length;
    assert.equal(faults(row({}), {}), 0);
    assert.equal(faults({ files: {} }, {}), 1, 'a new file');
    assert.equal(faults(row({}), { old: 4 }), 1, 'one more switch');
    assert.equal(faults(row({ why: '' }), {}), 1, 'no reason');
    assert.equal(faults(row({ how: 'model' }), {}), 1, 'says it knows the model home, and does not');
    assert.equal(faults(row({ how: 'table' }), {}), 1, 'says it reads the table, and does not');
    assert.ok(faults(row({}), { elses: 1 }) >= 1, 'an unknown kind read as another home');
    assert.equal(faults(row({ elses: 1 }), { elses: 1 }), 1, 'and it needs a reason of its own');
    assert.equal(faults(row({ how: 'todo' }), { old: 9 }), 1, 'still to do');
    assert.equal(faults(row({ how: 'todo' }), { old: 9 }, { todo: true }), 0, 'while the work goes on');
    assert.equal(registerFaults(row({}), {}, { repos: ['game'] }).length, 1, 'a file that names no kind any more');
    assert.equal(registerFaults(row({}), {}, { repos: ['site'] }).length, 0, 'a repo that is not checked out here');
    assert.deepEqual([todoAllowed({ todoAllowed: true }, undefined), todoAllowed({ todoAllowed: true }, '0'), todoAllowed({}, undefined), todoAllowed({}, '1')], [true, false, false, true]);
  });

  it('a refresh keeps the answers, and marks what is new as still to do', () => {
    const before = { note: 'x', files: { 'game:a.js': { old: 3, model: 0, how: 'reason', why: 'w' }, 'game:gone.js': { old: 1, model: 0, how: 'todo' }, 'site:b.php': { old: 1, model: 1, how: 'model' } } };
    const { list: after, changed } = refreshed(before, { 'game:a.js': { old: 4, model: 0, elses: 0 }, 'game:new.js': { old: 1, model: 0, elses: 1 } }, {}, ['game']);
    assert.deepEqual(after, { note: 'x', files: { 'game:a.js': { old: 4, model: 0, how: 'reason', why: 'w' }, 'game:new.js': { old: 1, model: 0, elses: 1, how: 'todo' }, 'site:b.php': { old: 1, model: 1, how: 'model' } } });
    assert.equal(changed.length, 3);
    const { list: answered } = refreshed(before, { 'game:a.js': { old: 4, model: 1, elses: 0 } }, { 'game:a.js': { how: 'model' } }, ['game']);
    assert.deepEqual(answered.files['game:a.js'], { old: 4, model: 1, how: 'model' }, 'a new answer, without the old one\'s reason');
  });

  it('reads code and not comments, in PHP and Go', () => {
    assert.equal(plainCode("$a = 'http://x'; // 'treehouse'\n# 'treehouse'\n/* 'treehouse' */ $b = <<<'SQL'\n -- 'kept' // too\n SQL;\n#[Attr] $c", true).replace(/\s+/g, ' ').trim(), "$a = 'http://x'; $b = <<<'SQL' -- 'kept' // too SQL; #[Attr] $c");
    assert.equal(plainCode('x := `// kept` // gone\ny := "a\\"b" /* gone */', false).trim(), 'x := `// kept` \ny := "a\\"b"');
  });
});

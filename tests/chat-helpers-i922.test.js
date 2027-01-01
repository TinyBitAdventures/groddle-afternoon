/**
 * I922 (Austin 2026-12-30: "A few Greeters you choose can hide a line until you have looked, and slow a channel
 * down for an hour. They cannot delete or ban."): groddle-afternoon-site src/ChatHelpers.php on a throwaway
 * database with a stand-in realtime server, and js/chat-helpers.js, which the game and /chat/ share. The realtime
 * server's half is groddle-afternoon-server chat_slow_test.go.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HELPER_TEXT, dressSlow, helpOf, mayHide, slowUntil } from '../public/js/chat-helpers.js?v=531880be';
import { normalizeGroups } from '../public/js/groups.js?v=7235b4f2';
import { hiddenWords } from '../../groddle-afternoon-site/console/greeters.js';
import { SITE_DIR } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

describe('trusted chat helpers (the site)', { skip: dbSkip }, () => {
  const out = dbSkip ? {} : runFixture('chat-kit/chat-helpers.php', [engineDir, SITE_DIR]);
  const no = 'groddle_chat_helper';
  it('are chosen by an administrator from the players who greet, and nobody else can do any of it', () => {
    assert.equal(out.error, undefined);
    assert.equal(out['not a greeter'], no);
    assert.deepEqual(out.before, [[403, no], [403, no], null]);
    assert.equal(out.chosen, 'Clover can hide lines and slow a channel now.');
    assert.deepEqual(out.helper.map((h) => h?.role ?? h), ['helper', null, 'team']);
  });
  it('hide a line for everyone at once, but never one of the team\'s, a group\'s or an IM', () => {
    assert.deepEqual(out.hide, [[200, { status: 'hidden', lid: 11, parent: 0 }], 200, [14, 13, 12], no, 'groddle_chat_no_line', no]);
    assert.deepEqual(out.told, [['chat_delete', 11, 8, true]]);
  });
  it('an administrator looks: the line comes back whole, or stays away for good', () => {
    assert.deepEqual(out.waiting, [[11, 'Global Chat', 'unkind', 'Marmalade', 'Clover']]);
    assert.deepEqual(out.show, ['shown', [14, 13, 12, 11], 'groddle_chat_no_line', []]);
    assert.deepEqual(out['put back'], ['chat_restore', 'global', 'unkind']);
    assert.deepEqual(out.delete, ['deleted', [14, 13, 12], 1]);
  });
  it('hide at most ten lines an hour', () => assert.deepEqual(out['an hour'], [9, 'groddle_chat_helper_slow']));
  it('slow a channel for an hour: the server is told once, and every signed list says it', () => {
    assert.deepEqual(out.slow, [['help'], true, 1, 'chat_slow', ['help', 'newbie'], no, no]);
    const all = 'help:N,newbie:N,global:N';
    assert.deepEqual(out.tokens, [[all, 1], [all, 0], [all, 1]]);
    assert.deepEqual(out.web, [[429, 'groddle_chat_slow'], 201]);
    assert.deepEqual(out.off, [['help'], 0, ['', 0]]);
  });
  it('stop helping when they stop greeting or are taken off, and each press is in the Activity log', () => {
    assert.deepEqual(out['stopped greeting'], [no, null]);
    assert.deepEqual(out['taken off'], [no, null]);
    assert.deepEqual(out.log, ['chat_helper', 'chat_hide', 'chat_look', 'chat_slow']);
  });
});

describe('what a chat helper has (the game and /chat/)', () => {
  it('comes from the site alone; an older site says nothing and nothing shows', () => {
    assert.equal(normalizeGroups({ groups: [] }).chatHelp, null);
    assert.equal(helpOf({ role: 'king' }), null);
    assert.deepEqual(normalizeGroups({ groups: [], chatHelp: { role: 'helper', slow: { global: 5, 'group:5': 9 } } }).chatHelp, { role: 'helper', slow: { global: 5 } });
  });
  it('hides others\' lines in the public channels only; the team deletes', () => {
    const helper = helpOf({ role: 'helper' });
    assert.deepEqual([mayHide(helper, 'global'), mayHide(helper, 'global', true), mayHide(helper, 'group:5'), mayHide(helper, 'im:9'), mayHide(helpOf({ role: 'team' }), 'global'), mayHide(null, 'global')], [true, false, false, false, false, false]);
  });
  it('the Slow mode button says whether it is on, and is not there for anyone else', () => {
    const btn = {};
    const help = helpOf({ role: 'team', slow: { global: 2000 } });
    dressSlow(btn, help, 'global', 1000);
    assert.deepEqual([btn.hidden, btn.textContent], [false, 'End slow mode']);
    assert.match(btn.title, /^On until /);
    dressSlow(btn, help, 'global', 3000);
    assert.deepEqual([btn.textContent, btn.title], ['Slow mode', HELPER_TEXT.slowOnTip]);
    dressSlow(btn, null, 'global');
    assert.equal(btn.hidden, true);
    dressSlow(btn, help, 'group:5');
    assert.equal(btn.hidden, true);
    assert.equal(slowUntil(help, 'trade', 0), 0);
  });
  it('the console counts what waits', () => assert.deepEqual([0, 1, 3].map(hiddenWords), ['Nothing is hidden.', '1 line is waiting for you.', '3 lines are waiting for you.']));
});

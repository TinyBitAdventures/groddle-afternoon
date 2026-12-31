/**
 * I960 (Austin 2026-12-30: "Removing members and a board for each group. The two that are missed most"): a
 * group's administrator removes a member, asked first, and may keep them out. The site: groddle-afternoon-site
 * src/GroupRemovals.php, on a throwaway database. The realtime server's group_out: buddy_chats_test.go there.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { SITE_DIR } from '../tools/repos.mjs';
import { GROUP_TEXT } from '../public/js/groups.js?v=e27abd07';
import { dbSkip, engineDir, runFixture } from './php-db.js';
import { PHP, phpSkip } from './php.js';

describe('removing a member of a group (the site)', { skip: dbSkip }, () => {
  const out = dbSkip ? {} : runFixture('chat-kit/group-removals.php', [engineDir, SITE_DIR]);
  it('is the administrator\'s to do, and never to themselves', () => {
    assert.equal(out.error, undefined);
    assert.equal(out.member, 'groddle_group_not_admin');
    assert.equal(out.officer, 'groddle_group_not_admin');
    assert.equal(out.outsider, 'groddle_group_missing');
    assert.equal(out.self, 'groddle_group_role');
    assert.equal(out.nobody, 'groddle_group_not_member');
  });
  it('takes them out, tells their bell without a name, and they may join a public group again', () => {
    assert.deepEqual(out.removed, [200, [8, 12, 10, 11], { id: 7, name: 'Pipkin', keptOut: false }, []]);
    assert.equal(out['may join again'], 5);
    assert.deepEqual(out.bell, [['group', 'You are no longer in Pie Club', null]]);
  });
  it('kept out, none of that login\'s characters get in; nobody learns whose the other one is', () => {
    assert.deepEqual(out.kept[0], [{ id: 10, name: 'Yarrow' }]);
    const no = 'groddle_group_kept_out';
    assert.deepEqual(out.out, [no, no, no, 9, no, no], 'the other character can be invited, and is refused only to themselves');
    assert.equal(out['only the administrator sees who'], false);
    assert.deepEqual(out.back, ['groddle_group_not_admin', [], 5]);
  });
  it('a group with a hall removes two people a day', () => {
    assert.equal(out.hall, 'groddle_group_removals');
    assert.deepEqual(out.tomorrow, [8, 12, 7, 10]);
  });
});

describe('the question first', () => {
  it('is the same in the game and on the website', { skip: phpSkip() }, () => {
    const php = (hall) => execFileSync(PHP, ['-r', `namespace Groddle\\Minn; require '${join(SITE_DIR, 'src/GroupRemovals.php')}'; echo GroupRemovals::ask('Fay', 'Pie Club', ${hall});`]).toString();
    for (const hall of [true, false]) assert.equal(GROUP_TEXT.removeAsk('Fay', 'Pie Club', hall), php(hall));
    assert.match(GROUP_TEXT.removeAsk('Fay', 'Pie Club', true), /2 people a day/);
  });
});

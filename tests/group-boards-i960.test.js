/**
 * I960 (Austin 2026-12-30: "Removing members and a board for each group. The board uses what the community
 * boards already do"): a group's own board at /chat/group-<id>/. The site: groddle-afternoon-site
 * src/GroupBoards.php, on a throwaway database. Who the realtime server tells: live_test.go there.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { SITE_DIR } from '../tools/repos.mjs';
import { groupBoardHref, normalizeGroups } from '../public/js/groups.js?v=adb697fb';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const NO = 'groddle_community_no_board';
const GONE = 'groddle_community_no_thread';

describe('a group\'s board (the site)', { skip: dbSkip }, () => {
  const out = dbSkip ? {} : runFixture('chat-kit/group-boards.php', [engineDir, SITE_DIR]);
  it('is there for the group\'s members, and for nobody else', () => {
    assert.equal(out.error, undefined);
    assert.deepEqual(out.start, [NO, NO, NO], 'not in the group, the site\'s administrator, a visitor');
    assert.deepEqual(out.made, [201, '/chat/group-5/1-pie-night-on-friday/', 'group-5']);
    assert.deepEqual(out.read.member, [['Pie Club\'s board', 1], 1]);
    for (const who of ['outsider', 'team', 'visitor']) assert.deepEqual(out.read[who], [NO, GONE], who);
    assert.deepEqual(out.pages, { 0: [404, 404, 404, 404], 1: [404, 404, 404, 404], 10: [200, 200, 200, 200], 11: [404, 404, 404, 404] });
    assert.deepEqual(out.reply, ['ok', GONE, GONE]);
    assert.deepEqual(out.react, [200, 404]);
    assert.equal(out['another group'], NO);
  });
  it('is in no search of the public boards, no list of them, no search engine and no shared cache', () => {
    assert.deepEqual(out.search, { here: true, 'all, a member': false, 'all, the team': false });
    assert.deepEqual(out.boards, ['announcements', 'general', 'ideas', 'marketplace', 'bugs', 'off-topic']);
    assert.deepEqual(out.page, { noindex: true, words: true, canonical: false, store: true, description: 'Only the group reads this board.' });
  });
  it('is pinned and locked by the group\'s administrator and officers', () => {
    assert.deepEqual(out.lead, ['groddle_community_not_lead', GONE, [true, false], [true, true], 'groddle_community_locked', [true, false]]);
    assert.deepEqual(out.forms, [true, false]);
  });
  it('the team sees a topic once a post in it is reported, and only reads it', () => {
    assert.deepEqual(out.team, [[0, GONE, 404], [1, 2, 200], GONE, 404]);
  });
  it('is gone at once for somebody who is out of the group, with what it had to tell them', () => {
    assert.deepEqual(out.notice, ['Yarrow replied to your thread “Pie night on Friday” on Pie Club\'s board.']);
    assert.equal(out['unread before'], 1);
    assert.deepEqual(out.removed, [NO, GONE, 404, { unread: 0, notices: [] }, 'groddle_community_gone']);
    assert.equal(out.ended, 'deleted', 'the last one out ends it');
  });
});

describe('the way there', () => {
  it('shows in the game only when the site has the boards, and opens in place on the website', async () => {
    assert.equal(normalizeGroups({ groups: [] }).boards, false);
    assert.equal(normalizeGroups({ groups: [], boards: true }).boards, true);
    assert.equal(groupBoardHref(5), '/chat/group-5/');
    const { chatRoute } = await import(join(SITE_DIR, 'community/chat-pure.js'));
    const at = (path) => chatRoute(path, 'https://groddle.test');
    assert.deepEqual([at('/chat/group-5/').view, at('/chat/group-5/12-pie-night/').thread, at('/chat/group-5/new/').board], ['board', 12, 'group-5']);
    assert.equal(at('/chat/group-0/'), null);
    assert.equal(at('/chat/group-5/12-pie-night/lead/'), null);
  });
});

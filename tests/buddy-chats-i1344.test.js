/**
 * I1344 (Austin 2026-12-30: "Pick them, name it if you like, leave when you want. Private like IMs: nobody else
 * reads it, me included").
 *
 * The site: groddle-afternoon-site src/BuddyChats.php (on a throwaway database). The realtime server's part,
 * and that its chat log keeps none of it, is groddle-afternoon-server buddy_chats_test.go. The game and /chat/:
 * js/buddy-chats.js.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR } from '../tools/repos.mjs';
import { BUDDY_CHAT_BASE, buddiesToAdd, buddyChatLabel, isBuddyChat, normalizeBuddyChats, openBuddyChat } from '../public/js/buddy-chats.js?v=74ceb18c';
import { chatLabel, mayOpen, normalizeGroups } from '../public/js/groups.js?v=6e197b84';
import { playerReportView } from '../public/js/player-report.js?v=d52afad8';
import { chatSearchKey } from '../public/js/ui/social-drawer.js?v=2e0e65d7';
import { page } from './social-fake-dom.js';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const ONE = BUDDY_CHAT_BASE + 1;

describe('private chats of buddies on the site', { skip: dbSkip }, () => {
  const out = dbSkip ? {} : runFixture('chat-kit/buddy-chats.php', [engineDir, SITE_DIR]);
  it('starts with buddies who have you too, ten at most, and gives the same one back', () => {
    assert.equal(out.error, undefined);
    assert.equal(out.nobody, 'groddle_buddy_chat_nobody');
    assert.equal(out['one way'], 'groddle_buddy_chat_not_buddy');
    assert.equal(out.blocked, 'groddle_buddy_chat_not_buddy');
    assert.equal(out.swear, 'groddle_buddy_chat_name');
    assert.equal(out.ten, 'groddle_buddy_chat_full');
    assert.deepEqual(out.made, [201, 1, [[ONE, '', [7, 8, 10]]], 1], 'and it is no group');
    assert.equal(out.same, true);
  });
  it('anybody in it adds their own buddies and names it; nobody else finds it', () => {
    assert.deepEqual(out.add.slice(0, 2), ['groddle_buddy_chat_gone', 'groddle_buddy_chat_not_buddy']);
    assert.deepEqual(out.add[2][0], [ONE, '', [7, 8, 10, 11]]);
    assert.deepEqual(out.name, ['groddle_buddy_chat_gone', [[ONE, 'Fork search', [7, 8, 10, 11]]]]);
  });
  it('only the people in it read it: not the administrator, not a search, not the player pages', () => {
    assert.deepEqual(out.read, [2, 2, 'groddle_chat_closed', 'groddle_chat_closed']);
    assert.deepEqual(out.search[0], [503]);
    assert.ok(!JSON.stringify(out.search[1]).match(/50[12]/), 'nor asked for by its key');
    assert.deepEqual(out.search[2], []);
    assert.deepEqual(out['audit sql'], ['group:5']);
    assert.deepEqual(out.extras, [{ pin: true, poll: true }, 'groddle_chat_closed']);
    assert.equal(out.places, true);
  });
  it('a report sends the lines of the player it is about, and no others', () => {
    assert.deepEqual(out.report, [[8, 'the treasure is under the hall']]);
  });
  it('the last one out takes the lines along', () => {
    assert.deepEqual(out.left, ['groddle_chat_closed', 2, 'groddle_buddy_chat_gone']);
    assert.equal(out.gone, 0);
    assert.equal(out['group kept'], 1);
  });
  it('no other file of the site reads the kept lines without leaving these out', () => {
    // Who reads groddle_chat_lines, and why that is all right. A new one must say so here.
    const known = {
      'ChatHistory.php': 'by a room the reader may read (readable), or by a line\'s id',
      'ChatExtras.php': 'by a room the reader may read',
      'ChatPlaces.php': 'counts, in the reader\'s own chats',
      'ChatSearch.php': 'groupChats without the private ones',
      'Moderation.php': 'a line\'s author, by its id',
      'PlayerAudit.php': 'counts, without these (notThese)',
      'ChatHelpers.php': 'lines of Global, Live Help and Trade alone (the routes\' key and rooms()), and the ones hidden there',
      'BuddyChats.php': 'keeps them',
    };
    const readers = readdirSync(join(SITE_DIR, 'src')).filter((f) => /ChatHistory::LINES|groddle_chat_lines/.test(readFileSync(join(SITE_DIR, 'src', f), 'utf8')) || f === 'ChatHistory.php' || f === 'BuddyChats.php');
    assert.deepEqual(readers.filter((f) => !known[f]), []);
    const audit = readFileSync(join(SITE_DIR, 'src/PlayerAudit.php'), 'utf8');
    assert.equal((audit.match(/FROM \{\$chatTable\}/g) || []).length, (audit.match(/BuddyChats::notThese\(\)/g) || []).length);
  });
});

describe('in the game (js/buddy-chats.js)', () => {
  const chat = { id: ONE, name: '', people: [{ id: 7, name: 'Ada' }, { id: 8, name: 'Bo' }, { id: 9, name: 'Cy' }] };
  it('is called by its name or by who else is in it, and opens as a chat', () => {
    const list = { ...normalizeGroups({ groups: [{ id: 5, name: 'Pie Club' }], buddyChats: [chat, { id: 5, people: [] }, null] }), me: 7 };
    assert.equal(list.buddyChats.length, 1, 'a group is none');
    assert.equal(chatLabel(`group:${ONE}`, list), 'Bo, Cy');
    assert.equal(buddyChatLabel({ ...chat, name: 'Fork search' }, 7), 'Fork search');
    assert.equal(mayOpen(`group:${ONE}`, list), true);
    assert.equal(mayOpen(`group:${ONE + 1}`, list), false);
    assert.equal(isBuddyChat(5), false);
    assert.equal(chatSearchKey(`group:${ONE}`), '', 'never searched');
    assert.equal(chatSearchKey('group:5'), 'group-5');
    assert.deepEqual(normalizeGroups({ groups: [] }).buddyChats, [], 'a site from before them');
  });
  it('offers the buddies who have you too and are not in it', () => {
    assert.deepEqual(buddiesToAdd([{ id: 8, name: 'Bo', mutual: true }, { id: 11, name: 'Fay', mutual: true }, { id: 10, name: 'Dot', mutual: true }, { id: 12, name: 'Eve', mutual: false }], chat).map((b) => b.name), ['Dot', 'Fay']);
  });
  it('picks, starts and leaves, with a second press to leave for good', async () => {
    const p = page();
    const asked = [];
    const opened = [];
    const open = (over) => {
      const box = openBuddyChat({ doc: p.doc, host: p.game, me: 7, buddies: [{ id: 8, name: 'Bo', mutual: true }, { id: 10, name: 'Dot', mutual: true }], ask: async (...a) => { asked.push(a); return { ok: true, id: a[0] === 'new' ? ONE : 0 }; }, opened: (id) => opened.push(id), ...over });
      box.close = () => {};
      return box;
    };
    const box = open({});
    const go = box.querySelector('.is-main');
    assert.equal(go.disabled, true);
    const bo = box.querySelectorAll('input').find((i) => i.getAttribute('value') === '8');
    bo.checked = true;
    bo.dispatch('change');
    assert.equal(go.disabled, false);
    box.querySelector('form').dispatch('submit');
    await new Promise((r) => { setTimeout(r, 2); });
    assert.deepEqual(asked, [['new', 0, { people: [8], name: '' }]]);
    assert.deepEqual(opened, [ONE]);
    const leave = open({ chat }).querySelector('.is-leave');
    leave.click();
    assert.equal(asked.length, 1);
    assert.equal(leave.textContent, 'Leave for good?');
    leave.click();
    await new Promise((r) => { setTimeout(r, 2); });
    assert.deepEqual(asked[1], ['leave', ONE, {}]);
  });
  it('a report says what of it is read', () => {
    const say = (groupId) => playerReportView({ player: { id: 8, name: 'Bo' }, source: 'group', groupId, send() {} }).hint;
    assert.match(say(ONE), /last 30 lines Bo said in this chat, and nothing else/);
    assert.doesNotMatch(say(5), /nothing else/);
    assert.deepEqual(normalizeBuddyChats('x'), []);
  });
});

/**
 * I1345 (Austin 2026-12-30: "Pins by the team in channels and by officers in groups. Polls by anybody in a
 * group, and by the team in channels").
 *
 * The site: groddle-afternoon-site src/ChatExtras.php (on a throwaway database). The realtime server's part is
 * groddle-afternoon-server chat_tell_test.go. The game and /chat/: js/chat-extras.js, js/ui/social-drawer.js.
 */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SITE_DIR } from '../tools/repos.mjs';
import { EXTRAS_TEXT, createExtras, extrasKey, pressed } from '../public/js/chat-extras.js?v=7918266b';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=fdfa4a70';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { memoryStore, page } from './social-fake-dom.js';
import { dbSkip, engineDir, runFixture } from './php-db.js';

describe('pins and polls on the site', { skip: dbSkip }, () => {
  const out = dbSkip ? {} : runFixture('chat-kit/extras.php', [engineDir, SITE_DIR]);
  it('pins for who looks after the chat, the newest five, of lines that are there', () => {
    assert.equal(out.error, undefined);
    assert.equal(out.member, 'groddle_chat_not_lead');
    assert.equal(out.outsider, 'groddle_chat_closed');
    assert.equal(out['team in a group'], 'groddle_chat_closed', 'the team reads no group it is not in');
    assert.equal(out['player in global'], 'groddle_chat_not_lead');
    assert.deepEqual(out.officer, [101]);
    assert.equal(out['wrong room'], 'groddle_chat_no_line');
    assert.deepEqual(out.most, [106, 105, 104, 103, 102]);
    assert.deepEqual(out.deleted, [105, 104, 103, 102]);
    assert.deepEqual(out.unpin, [104, 103, 102]);
    assert.deepEqual(out.team, [108]);
    assert.deepEqual(out.blocked, [0, 1], 'nothing by a player you block');
    assert.deepEqual(out.can, [{ pin: false, poll: true }, { pin: true, poll: true }, { pin: false, poll: false }, { pin: true, poll: true }]);
  });
  it('asks with two to six different answers, and only where you may', () => {
    // The last one is right; there is no realtime server here to say it.
    assert.deepEqual(out.ask, ['groddle_chat_closed', 'groddle_chat_not_lead', 'groddle_poll_blank', 'groddle_poll_options', 'groddle_poll_hours', 'groddle_chat_down']);
  });
  it('counts one vote a player, theirs to change until it closes', () => {
    assert.deepEqual(out.vote.slice(0, 4), [[[1, 0, 0], 1, [0]], [[2, 0, 0], 2, [0]], [[1, 0, 1], 2, [2]], [[1, 0, 0], 1, []]]);
    assert.deepEqual(out.vote.slice(4), ['groddle_poll_choice', 'groddle_poll_choice', 'groddle_poll_choice', 'groddle_chat_closed', 'groddle_poll_closed', 'groddle_poll_gone']);
    assert.deepEqual(out.many, [[1, 0, 1], 1, [0, 2]]);
    assert.deepEqual(out.close, ['groddle_poll_not_yours', true, 'groddle_poll_closed']);
    assert.deepEqual(out.shown, [[107, true], [104, false], [103, true]]);
  });
});

describe('in the game and on /chat/ (js/chat-extras.js)', () => {
  const saved = { document: globalThis.document, addEventListener: globalThis.addEventListener };
  after(() => { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; });
  it('knows which chats have them, and what a press does', () => {
    assert.deepEqual(['global', 'group:5', 'local', 'im:9', 'party'].map(extrasKey), ['global', 'group-5', '', '', '']);
    assert.deepEqual([pressed([], 1, false), pressed([0], 1, false), pressed([1], 1, false), pressed([2], 0, true), pressed([0, 2], 0, true)], [[1], [1], [], [0, 2], [2]]);
    assert.deepEqual([30, 60 * 5, 60 * 72].map((m) => EXTRAS_TEXT.closes(m * 60000)), ['Closes in 30 minutes', 'Closes in 5 hours', 'Closes in 3 days']);
  });
  const mount = (answers) => {
    const p = page();
    globalThis.document = p.doc;
    globalThis.addEventListener = () => {};
    let drawer = null;
    const notifier = createNotifier({ now: () => 1, clock: () => 1, onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: p.game, dock: p.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 390, canChat: () => true, streetName: () => 'Hechey Track', setData: () => {} });
    drawer.open();
    drawer.channel('group:5', { label: 'Pie Club' });
    const asked = [];
    const extras = createExtras({ ask: async (...a) => { asked.push(a); return answers[a[0]] ? { ok: true, data: answers[a[0]] } : { ok: false }; }, me: () => 7, changed: (id) => drawer.extrasIn(id), doc: p.doc });
    drawer.setExtras(extras);
    drawer.select('group:5');
    drawer.setLines('group:5', [{ name: 'Clover', text: 'Poll: Pie?\n1. Yes\n2. No', at: 1e12, playerId: 8, rk: 'l:9' }, { name: 'Clover', text: 'Pies on Thursday', at: 1e12 + 1, playerId: 8, rk: 'l:10' }]);
    return { dock: p.dock, drawer, extras, asked };
  };
  const settle = () => new Promise((r) => { setTimeout(r, 5); });
  const poll = (n, mine, more = {}) => ({ lid: 9, id: 8, q: 'Pie?', options: ['Yes', 'No'], n, voters: n[0] + n[1], multi: false, closes: Date.now() + 3.6e6, closed: false, mine, ...more });
  it('draws the poll in the line\'s place, votes, and hears the others\' votes without losing yours', async () => {
    const t = mount({ load: { pins: [], polls: [poll([1, 0], [])], can: { pin: false, poll: true } }, vote: { poll: poll([1, 1], [1]) } });
    await settle();
    assert.deepEqual(t.asked, [['load', 'group-5']], 'asked once');
    const options = () => t.dock.querySelectorAll('.chat-poll-option');
    assert.equal(options().length, 2);
    assert.equal(t.dock.querySelector('.chat-poll-close'), null, 'not yours to close');
    assert.equal(t.dock.querySelector('[data-line-pin]'), null);
    options()[1].click();
    await settle();
    assert.deepEqual(t.asked[1], ['vote', 'group-5', 9, [1]]);
    t.extras.heardPoll('group:5', { ...poll([2, 1]), mine: undefined });
    assert.deepEqual(options().map((o) => [o.getAttribute('aria-pressed'), o.getAttribute('aria-label')]), [['false', 'Yes, 2 votes'], ['true', 'No, 1 vote']]);
    t.extras.heardPoll('group:5', { ...poll([2, 1], undefined, { closed: true }) });
    assert.ok(options().every((o) => o.getAttribute('disabled') !== null));
  });
  it('an older site leaves the chat as it was', async () => {
    const t = mount({});
    await settle();
    assert.equal(t.dock.querySelector('.chat-poll'), null);
    assert.equal(t.dock.querySelector('[data-social-poll]').hidden, true);
    assert.equal(t.asked.length, 1);
  });
});

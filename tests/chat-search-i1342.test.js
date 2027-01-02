/**
 * I1342 (Austin 2026-12-30): search what was said in the channels and in your own groups, by word, by
 * player and by day. Private messages are never searched, read or logged.
 *
 * - the site (groddle-afternoon-site): src/ChatSearch.php, its page in the boards' search
 *   (/chat/search/?in=chat) and the route the game's chat asks (groddle/v1/chat/search)
 * - the game: features/chat-search-feature.js and the glass of js/ui/social-drawer.js
 * - on a throwaway database (tests/fixtures/chat-search/chat-search.php): who finds what, and that a
 *   private message with the very words asked for is never found by anybody
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { chatSearchUrl } from '../public/js/features/chat-search-feature.js?v=c8ebf6c7';
import { chatSearchKey, mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=a4146f47';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { memoryStore, page } from './social-fake-dom.js';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const site = (p) => readFileSync(join(SITE_DIR, p), 'utf8');

describe('what the search can reach (src/ChatSearch.php)', { skip: skipWithoutSite }, () => {
  it('reads the kept channel and group lines and never names the private messages\' table', () => {
    const src = site('src/ChatSearch.php');
    const tables = [...new Set([...src.matchAll(/->table\(([^)]+)\)/g)].map((m) => m[1]))].sort();
    assert.deepEqual(tables, ["'users'", 'Buddies::IGNORES', 'Characters::TABLE', 'ChatHistory::LINES']);
    assert.doesNotMatch(src, /IMS|IM_REVISIONS|im_line|imReport|->ims\(|conversations\(/, 'nothing of the private messages');
    assert.doesNotMatch(src, /deletedLines|chat_line_revisions|adminChatlog|error_log|INSERT|UPDATE|DELETE/, 'only reads, and keeps nothing of what was looked for');
    assert.match(src, /WHERE l\.room IN \(\?\) AND l\.deleted_ms = 0/);
    assert.equal(/[—–]/.test(src.slice(src.indexOf("COPY = ["), src.indexOf("public function __construct"))), false);
  });

  it('every read starts from the rooms the reader has now', () => {
    const src = site('src/ChatSearch.php');
    assert.match(src, /\$history->open\(\$me\)/);
    assert.match(src, /\$history->groupChats\(\$me, false\)/);
    assert.equal([...src.matchAll(/\$this->readable\(\$me, \$rooms\)/g)].length, 2, 'find and around');
    assert.equal([...src.matchAll(/FROM \{\$t\} l /g)].length, 1, 'one place says what may be read');
  });
});

describe('searching', { skip: dbSkip }, () => {
  let r;
  before(() => { r = runFixture('chat-search/chat-search.php', [engineDir, SITE_DIR]); });
  const lids = (k) => r.find[k].lids;

  it('ran and dropped its database', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a private message is never found: not by its reader, its writer or an administrator', () => {
    for (const k of ['im word', 'im word, its writer', 'im word, admin', 'im as a chat', 'im as a room']) assert.deepEqual(lids(k), [], k);
    assert.equal(r.around['an IM id'], null);
    assert.doesNotMatch(JSON.stringify([r.find, r.page, r.rest]), /zanzibarquokka/, 'nor does its text leave the site');
  });

  it('the channels and your own groups, newest first; not the Trade Channel without the upgrade, nor the Greeters\'', () => {
    assert.deepEqual(lids('member'), [110, 108, 107, 102, 101]);
    assert.deepEqual(r.find.member.chats, ['Live Help', 'Pie Club', 'Global Chat']);
    assert.deepEqual(lids('group only'), [108]);
    assert.equal(r.find.greeters.why, 'closed');
    assert.deepEqual(lids('help'), [110], 'the Live Help you have at your level');
  });

  it('a group is for its members at the time: not an outsider, not an administrator, not one who left', () => {
    assert.ok(!lids('outsider').includes(108) && !lids('admin').includes(108));
    assert.equal(r.find['group outsider'].why, 'closed');
    assert.equal(r.find['group admin'].why, 'closed');
    assert.equal(r.around['group outsider'], null);
    assert.deepEqual(r.around.group.lids, [108]);
    assert.ok(!r.left.lids.includes(108));
    assert.equal(r['left at'], null);
  });

  it('leaves out removed lines, replies under one, blocked players and replies under theirs, and accounts that are gone', () => {
    for (const lid of [103, 104, 105, 106, 113]) assert.ok(!lids('member').includes(lid), String(lid));
    assert.deepEqual(lids('outsider'), [110, 107, 106, 103, 102, 101], 'somebody who blocks nobody');
    assert.deepEqual(lids('by blocked'), []);
    for (const k of ['deleted', 'under a deleted one', 'blocked', 'under a blocked one', 'greeters']) assert.equal(r.around[k], null, k);
  });

  it('by player and by day', () => {
    assert.deepEqual(lids('by'), [107, 102]);
    assert.deepEqual(lids('by part'), [107, 102]);
    assert.equal(r.find['by nobody'].why, 'who');
    assert.deepEqual(lids('days'), [103, 102]);
    assert.deepEqual(lids('one day'), [102], 'the last day is counted to its end');
    assert.deepEqual(lids('bad day'), lids('outsider'), 'a day that is none is left out');
    assert.equal(r.find['day alone'].why, 'short');
  });

  it('every word; % and _ are letters; 200 at most', () => {
    assert.deepEqual(lids('both words'), [101]);
    assert.deepEqual(lids('percent'), [114]);
    assert.equal(r.find.many.total, 200);
    assert.equal(r.find.many.pages, 8);
    assert.equal(r.find.many.more, true);
  });

  it('what was said around a line: its chat, or its thread', () => {
    assert.equal(r.around['in the middle'].lids.length, 25);
    assert.deepEqual(r.around['a reply'], { lids: [101, 107], chat: 'Global Chat', thread: true });
    assert.ok(!r.around['a line'].lids.includes(103));
  });

  it('the page: beside the boards, signed-in players only, everything escaped, never indexed or kept', () => {
    const p = r.page;
    assert.match(p.found.pane, /<mark>lantern<\/mark>/i);
    assert.match(p.found.pane, /href="\/chat\/search\/\?in=chat&amp;c=group-5&amp;at=108"/);
    assert.match(p.found.pane, /Chat is kept from [A-Z][a-z]+ \d+, 20\d\d\. Local and party chat are not kept\./);
    assert.match(p.escaped.pane, /&lt;b&gt;cherry_pie&lt;\/b&gt; &amp; jam/);
    assert.doesNotMatch(p.tags.pane, /"><img>/);
    assert.match(p.around.pane, /aria-current="true" class="cchan-line csearch-hit"/);
    assert.match(p['outsider at'].pane, /That line is not there any more\./);
    assert.match(p.out.pane, /Sign in to search the chat\./);
    assert.doesNotMatch(p.out.pane, /csearch-chat|Pipkin|Clover/);
    assert.match(p.boards.pane, /href="\/chat\/search\/\?in=chat&amp;q=lantern">The chat</, 'the boards\' search leads to it with the same words');
    assert.doesNotMatch(p['boards out'].pane, /in=chat/);
    for (const [k, x] of Object.entries(p)) {
      assert.equal(x.noindex, true, k);
      assert.equal(x.headers['cache-control'], 'private, no-store', k);
    }
  });

  it('the game\'s route: signed in, a character, enough to look for, twenty a minute', () => {
    assert.equal(r.rest.found[1].lines[0].lid, 108);
    assert.equal(r.rest.found[2], 'private, no-store');
    assert.equal(r.rest.out[0], 401);
    assert.equal(r.rest.short[0], 400);
    assert.equal(r.rest['no character'][0], 403);
    assert.deepEqual(r.tries, { 200: 20, 429: 2 });
  });
});

describe('the glass in the game\'s chat (js/ui/social-drawer.js)', () => {
  const saved = {};
  before(() => {
    for (const k of ['document', 'addEventListener', 'CSS', 'requestAnimationFrame']) saved[k] = globalThis[k];
    globalThis.CSS = { escape: (s) => s };
    globalThis.requestAnimationFrame = (fn) => fn();
  });
  after(() => { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; });

  function mount(search) {
    const p = page();
    globalThis.document = p.doc;
    globalThis.addEventListener = () => {};
    let drawer = null;
    const notifier = createNotifier({ now: () => 1, clock: () => 1, onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: p.game, dock: p.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 390, canChat: () => true, streetName: () => 'Hechey Track', setData: () => {} });
    drawer.open();
    if (search) drawer.setChatSearch({ search, url: ({ c, q }) => chatSearchUrl({ c, q }), isMe: (id) => id === 3 });
    const q = (sel) => p.dock.querySelector(sel);
    const press = (box, key) => box.dispatch('keydown', { key });
    return { ...p, drawer, q, press };
  }

  it('is for channels and groups: never Local, a party, the Greeters or a private message', () => {
    assert.deepEqual(['global', 'help', 'trade', 'group:9901'].map(chatSearchKey), ['global', 'help', 'trade', 'group-9901']);
    assert.deepEqual(['im:8', 'local', 'party', 'greeters', 'activity', 'chats', 'group:x', null].map(chatSearchKey), Array(8).fill(''));
    const t = mount(async () => ({ lines: [] }));
    t.drawer.select('local');
    assert.equal(t.q('[data-social-find]').hidden, true);
    t.drawer.select('activity');
    assert.equal(t.q('[data-social-find]').getAttribute('aria-label'), 'Search Activity');
  });

  it('asks when Enter is pressed, shows what was found oldest first, and Esc gives the chat back', async () => {
    const asked = [];
    const t = mount(async (a) => { asked.push(a); return { lines: [{ id: 3, name: 'Ada', text: 'pie two', at: 2000 }, { id: 8, name: 'Bo', text: 'pie one', at: 1000 }], total: 2, more: false, since: Date.UTC(2026, 10, 4), message: '' }; });
    t.drawer.addTab?.({ id: 'global', kind: 'chat', label: 'Global' });
    t.drawer.select('global');
    const btn = t.q('[data-social-find]');
    assert.equal(btn.hidden, false);
    assert.match(btn.getAttribute('aria-label'), /^Search Global/);
    btn.click();
    assert.match(t.q('[data-social-found]').textContent, /press Enter/);
    const box = t.q('#social-find-input');
    box.value = 'pie';
    t.press(box, 'Enter');
    await new Promise((r) => setTimeout(r));
    assert.deepEqual(asked, [{ c: 'global', q: 'pie' }]);
    const log = t.q('[data-social-log]');
    assert.match(log.textContent, /2 lines.*Chat is kept from.*2026.*Bo pie one.*Ada pie two/s);
    assert.equal(t.q('[data-social-found]').children.at(-1).getAttribute('href'), '/chat/search/?in=chat&c=global&q=pie');
    t.press(box, 'Escape');
    assert.equal(t.q('[data-social-found]'), null);
  });

  it('says why a search did not go', async () => {
    const t = mount(async () => { throw new Error('Wait a minute, then try again.'); });
    t.drawer.select('global');
    t.q('[data-social-find]').click();
    const box = t.q('#social-find-input');
    box.value = 'pie';
    t.press(box, 'Enter');
    await new Promise((r) => setTimeout(r));
    assert.match(t.q('[data-social-found]').textContent, /Wait a minute/);
  });
});

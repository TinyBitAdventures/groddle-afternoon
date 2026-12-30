/**
 * I957: search the forum boards. The site's src/CommunitySearch.php, its pages in CommunityPages.php
 * (/chat/<board>/?q= and /chat/search/?q=) and the box's script in community/community.js. The pages
 * run on a throwaway database with made-up topics (tests/fixtures/community-search/).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const php = (expr) => JSON.parse(execFileSync(PHP, ['-r', `foreach (['Html'] as $c) if (is_file($f = ${JSON.stringify(engineDir)} . "/src/Minn/$c.php")) require $f; foreach (['CommunityText', 'CommunitySearch'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\CommunitySearch as S; echo json_encode(${expr}, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);`]).toString());

describe('what is searched for (site repo)', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
  it('three letters or more; each word once; the marks around a word go; no more than six', () => {
    assert.deepEqual(php(`S::words('snap frame')`), ['snap', 'frame']);
    assert.deepEqual(php(`S::words(S::query('  "Snap",  snap   (frame)? '))`), ['Snap', 'frame']);
    assert.deepEqual(php(`S::words('ab')`), []);
    assert.deepEqual(php(`S::words('!!! ???')`), []);
    assert.deepEqual(php(`S::words('a frame')`), ['frame']);
    assert.deepEqual(php(`S::words('a b c')`), ['a b c']);
    assert.equal(php(`count(S::words('one two three four five six seven eight'))`), 6);
    assert.equal(php(`mb_strlen(S::query(str_repeat('é', 300)))`), 80);
    assert.equal(php(`S::query(['x'])`), '');
    assert.equal(php(`S::query("snap\\n\\x07frame")`), 'snap frame');
  });

  it('marks words and escapes everything, the word itself too', () => {
    assert.equal(php(`S::marked('A Snap Frame, a snap & <i>', ['snap', 'frame'])`), 'A <mark>Snap Frame</mark>, a <mark>snap</mark> &amp; &lt;i&gt;');
    assert.equal(php(`S::marked('see <script> here', ['<script>'])`), 'see <mark>&lt;script&gt;</mark> here');
    assert.equal(php(`S::marked('1+1 (a/b)', ['1+1', '(a/b)'])`), '<mark>1+1 (a/b)</mark>', 'a word is never a pattern');
  });

  it('a long post shows the part with the words', () => {
    const s = php(`S::around(str_repeat('many words come first ', 20) . 'then the **lantern** at last', ['lantern'])`);
    assert.match(s, /^….*the lantern at last$/);
    assert.ok(s.length <= 121);
    assert.equal(php(`S::around('Short and lantern', ['lantern'])`), 'Short and lantern');
  });

  it('reads the boards\' two tables and no other; nothing typed goes into the SQL', () => {
    const src = readFileSync(sitePath('src/CommunitySearch.php'), 'utf8');
    assert.deepEqual([...new Set([...src.matchAll(/->table\(([^)]+)\)/g)].map((m) => m[1]))], ['Community::THREADS', 'Community::POSTS']);
    assert.doesNotMatch(src, /LIKE '|\$like['"}]|\{\$w/);
  });

  it('a search stays in the chat app: the address is a board\'s view', async () => {
    const { chatRoute } = await import(pathToFileURL(sitePath('community/chat-pure.js')).href);
    assert.equal(chatRoute('/chat/search/?q=snap+frame', 'https://x.test').view, 'board');
    assert.equal(chatRoute('/chat/bugs/?q=snap+frame', 'https://x.test').path, '/chat/bugs/?q=snap+frame');
  });
});

describe('the search on the pages', { skip: dbSkip }, () => {
  let r;
  const titles = (k) => r.pages[k].rows.map((x) => x.title.replace(/<\/?mark>/g, ''));
  before(() => { r = runFixture('community-search/community-search.php', [engineDir, SITE_DIR]); });

  it('ran and dropped its database', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('every board, newest first, one row a topic, opening at the post that has the words', () => {
    const p = r.pages['snap frame'];
    assert.deepEqual(titles('snap frame'), ['Snap Frame shows the old picture', 'Where do you all hang your Snap Frames?', 'Pictures vanish from my wall', 'A taller Snap Frame', 'Frame wanted']);
    assert.deepEqual(p.rows.map((x) => x.board), ['Bugs', 'General', 'Bugs', 'Ideas', 'Marketplace']);
    assert.deepEqual(p.rows.map((x) => x.opens), ['old picture+2', 'where+45', 'vanish+1', null, 'split+1'], 'null: only the title has them, so the topic opens at its top');
    assert.match(p.rows[1].url, /\?page=2#post-\d+$/, 'the page of the topic the post is on');
    assert.equal(p.count, '5 topics on all boards, newest first');
    assert.deepEqual(p.box, ['/chat/bugs/', 'snap frame']);
    assert.equal(p.clear, '/chat/bugs/');
    assert.deepEqual(titles('list'), titles('snap frame'), 'the same from the list of boards, whatever the order, case or quotes');
  });

  it('leaves out deleted and removed topics and posts, for an administrator too', () => {
    for (const k of ['snap frame', 'admin']) for (const t of ['Snap Frame giveaway', 'Snap Frame for sale', 'Rainy day']) assert.ok(!titles(k).includes(t), `${k}: ${t}`);
    assert.deepEqual(r.pages['removed words'].rows, []);
  });

  it('leaves out posts and titles by someone the reader blocks', () => {
    assert.deepEqual(titles('blocker'), ['Snap Frame shows the old picture', 'Pictures vanish from my wall', 'A taller Snap Frame', 'Frame wanted']);
  });

  it('what players wrote and what was typed are escaped; % and _ are letters', () => {
    assert.equal(r['raw tag'], false);
    assert.match(r.pages.tags.rows[0].title, /^&lt;b&gt;Bold/);
    assert.deepEqual(r.pages.tags.box, ['/chat/search/', 'gumball <img "x']);
    assert.equal(r.pages.percent.rows.length, 1, 'not "1000 reals"');
    assert.equal(r.pages.wild.rows.length, 0);
  });

  it('says when there is too little to look for, or nothing found', () => {
    assert.equal(r.pages.short.empty, 'Type three letters or more.');
    assert.match(r.pages.nothing.empty, /^Nothing on the boards has those words/);
    assert.equal(r.pages['empty box'].empty, null);
    assert.equal(r.pages.array.empty, null, '?q[]= is no search');
  });

  it('twenty a page, a hundred at most', () => {
    assert.equal(r.pages.many.rows.length, 20);
    assert.equal(r.pages.many.count, 'The newest 100 topics on all boards');
    assert.deepEqual(r.pages.many.pager, { prev: '/chat/off-topic/?q=marble', next: '/chat/off-topic/?q=marble&page=3' });
    assert.deepEqual(r.pages['many end'].pager, { prev: '/chat/off-topic/?q=marble&page=4' });
  });

  it('results stay out of search engines and caches; a board without a search is as it was', () => {
    for (const k of ['snap frame', 'list', 'short', 'empty box', 'many']) {
      const p = r.pages[k];
      assert.equal(p.noindex && !p.canonical, true, k);
      assert.equal(p.headers['x-robots-tag'], 'noindex');
      assert.equal(p.headers['cache-control'], 'private, no-store');
    }
    for (const k of ['plain board', 'boards']) assert.equal(r.pages[k].noindex, false, k);
    assert.deepEqual(r.pages['plain board'].box, ['/chat/bugs/', '']);
    assert.deepEqual(r.pages.boards.box, ['/chat/search/', '']);
    for (const k of ['boards', 'player']) assert.equal(r.rail[k], '/chat/search/', 'and in the rail');
  });

  it('twenty searches a minute from one address or one player; reading the boards is never limited', () => {
    assert.deepEqual(r.tries, { 200: 20, 429: 2 });
    assert.equal(r.slow.headers['retry-after'], '60');
    assert.match(r.slow.empty, /Wait a minute/);
    assert.deepEqual(r.slow.rows, []);
    assert.equal(r['other address'], 200);
    assert.equal(r['signed in there'], 200);
    assert.equal(r['browsing still'], 200);
    assert.deepEqual(r.window, [0, true, false]);
  });
});

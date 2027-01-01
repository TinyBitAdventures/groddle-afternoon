/**
 * The Community boards (Austin 2026-11-04: "threaded longer form conversations ... a true community
 * for the game"), the site's /chat/ (groddle-afternoon-site src/Community.php, CommunityPages.php,
 * CommunityText.php, AdminCommunity.php, community/community.js; the console's Community tab), and
 * what the game does with their notices (js/community-notices.js, features/community-mp-feature.js).
 * Glitch had forums with the same six boards (glitchthegame.com/forum/, Wayback forum root).
 *
 * The site's pure rules run here through php -r: links follow the chat's rule (js/chat-links.js,
 * compared case by case), the limits, the words. The routes are checked from their source (who may
 * call them); the live flow (two throwaway players posting, quoting, reacting, reporting, blocking,
 * the console removing and stopping) was run on groddle.localhost by hand.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HAS_SITE, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { reactionsFile, reactionsJson } from '../tools/build-reactions.mjs';
import { linkSegments } from '../public/js/chat-links.js?v=b227b1a5';
import { NAMES_SHOWN, PICKER_COLUMNS, REACTIONS, pickerMove } from '../public/js/chat-reactions.js?v=e2534d9c';
import { NOTICE_MAX, communityNoticeHtml, communityNoticesFrom, normalCommunityNotice } from '../public/js/community-notices.js?v=f676c372';
import { chatLine, historyKey, keepEarlier, mergeEarlier, oldestLid } from '../public/js/groups.js?v=6e197b84';
import { WEB_MARK, webMark } from '../public/js/name-marks.js?v=67512463';
import { mergeEarlierIms, oldestAt } from '../public/js/player-im.js?v=66db5790';
import { communityMpFeature, createCommunitySession } from '../public/js/features/community-mp-feature.js?v=607fcc95';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const hasPhp = HAS_PHP;
const skipPhp = skipWithoutSite || (!hasPhp && 'no php');

function php(body) {
  const code = `foreach (['WordFilter', 'BugReports', 'AdminConsole', 'CommunityText', 'Community', 'ChatHistory', 'Notifications', 'CommunityPages'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\CommunityText as T; use Groddle\\Minn\\ChatHistory; use Groddle\\Minn\\Notifications as N; use Groddle\\Minn\\CommunityPages as P; echo json_encode(${body}, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);`;
  return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
}
const phpString = (s) => `base64_decode('${Buffer.from(s).toString('base64')}')`;

describe('the game logs the boards\' notices in Activity (js/community-notices.js)', () => {
  const good = { id: 4, kind: 'reply', count: 1, from: 'Ada', text: 'Ada replied to your thread “Hats” on the Community boards.', url: '/chat/general/7-hats/#post-12' };

  it('keeps a notice the site sent, and only a link to a post on the boards', () => {
    assert.deepEqual(normalCommunityNotice(good), { id: 4, text: good.text, url: good.url });
    assert.equal(normalCommunityNotice({ ...good, url: 'https://evil.example/' }), null);
    assert.equal(normalCommunityNotice({ ...good, url: 'javascript:alert(1)' }), null);
    assert.equal(normalCommunityNotice({ ...good, url: '/chat/general/7-hats/?page=2#post-12' }).url, '/chat/general/7-hats/?page=2#post-12');
    assert.equal(normalCommunityNotice({ ...good, id: 0 }), null);
    assert.equal(normalCommunityNotice({ ...good, text: '  ' }), null);
    assert.equal(communityNoticesFrom({ notices: Array.from({ length: 9 }, (_, i) => ({ ...good, id: i + 1 })) }).length, NOTICE_MAX);
    assert.deepEqual(communityNoticesFrom(null), []);
  });

  it('the line is escaped, with a link that opens the post in a new tab', () => {
    const html = communityNoticeHtml({ id: 1, text: 'Bo <b>quoted</b> you in “<i>x</i>”', url: '/chat/ideas/3-x/#post-9' });
    assert.match(html, /^Bo &lt;b&gt;quoted&lt;\/b&gt; you in “&lt;i&gt;x&lt;\/i&gt;” <a class="chat-link" data-chat-link="home" href="\/chat\/ideas\/3-x\/#post-9" target="_blank" rel="noopener">Read it<\/a>$/);
  });

  it('a session logs each notice once, waits before its first ask, and solo asks nothing', async () => {
    let t = 1000;
    let asked = 0;
    const lines = [];
    const engine = { notify: { log: (text, o) => lines.push([text, o.html]) }, setData() {} };
    const account = { async communityNotices() { asked += 1; return { notices: [good, good] }; } };
    const s = createCommunitySession(engine, account, { now: () => t });
    s.tick(t);
    assert.equal(asked, 0, 'not at once');
    t += 20000;
    s.tick(t);
    await new Promise((r) => setImmediate(r));
    assert.equal(asked, 1);
    assert.equal(lines.length, 1, 'the same id twice logs once');
    s.tick(t + 1000);
    assert.equal(asked, 1, 'not again before the poll');
    const solo = { mode: 'solo', started: true };
    communityMpFeature.onTick(16, 0, solo);
    assert.equal(globalThis.groddleCommunity, undefined);
  });

  it('the feature sits before street-objects in features/index.js, and the account asks the right route', () => {
    const index = read('public/js/features/index.js');
    assert.ok(index.indexOf('community-mp-feature.js') > 0 && index.indexOf('community-mp-feature.js') < index.indexOf('street-objects-feature.js'));
    assert.match(read('public/js/minn-account.js'), /async communityNotices\(\) \{\s*return buddyCall\('Checking the Community boards', 'community\/notices\/game', \{ method: 'POST' \}\);/);
  });
});

describe('the boards\' words and links (groddle-afternoon-site src/CommunityText.php)', { skip: skipPhp }, () => {
  it('links follow the chat\'s rule, case for case with js/chat-links.js', () => {
    const cases = [
      'see https://groddleafternoon.com/contribute/ now',
      'www.example.com/x?y=1. and (https://a.org/b)',
      'groddleafternoon.com/chat/ and groddleafternoon.com.evil.net',
      'javascript:alert(1) data:text/html,x https://user:pw@evil.com https://groddleafternoon.com@evil.com',
      'xhttps://a.com nothttps://b.com http://plain.org/path_(x)',
      'https://example.com/~me#frag, https://a.com/[x]] https://b.com/"q"',
      `https://long.com/${'a'.repeat(420)}`,
      'no links at all, just words: www. and https://',
      'émoji 🎉 https://ünicode.com https://xn--nicode-2ya.com/',
      'https://a.com:8080/x https://b.com:443/y',
    ];
    for (const text of cases) {
      const js = linkSegments(text).map((s) => (s.href ? [s.text, s.host, s.home] : [s.text]));
      const p = php(`array_map(fn ($s) => isset($s['href']) ? [$s['text'], $s['host'], $s['home']] : [$s['text']], T::linkSegments(${phpString(text)}))`);
      assert.deepEqual(p, js, text);
    }
  });

  it('a post is drawn escaped, with paragraphs, line breaks and safe links', () => {
    const html = php(`T::bodyHtml(${phpString('Hi <script>x</script>\nline two\n\n\nsee https://example.com/a and groddleafternoon.com/chat/')})`);
    assert.equal(html, '<p>Hi &lt;script&gt;x&lt;/script&gt;<br />line two</p><p>see <a class="chat-link" data-chat-link="away" data-host="example.com" href="https://example.com/a" target="_blank" rel="noopener noreferrer nofollow ugc" title="Opens example.com">https://example.com/a</a> and <a class="chat-link" data-chat-link="home" href="https://groddleafternoon.com/chat/" rel="ugc">groddleafternoon.com/chat/</a></p>');
    assert.doesNotMatch(php(`T::bodyHtml(${phpString('<a href="javascript:x">y</a> " onmouseover="z')})`), /<a href|" onmouseover/);
    assert.match(php(`T::bodyHtml(${phpString('https://groddle.localhost/x')}, T::homeHosts('groddle.localhost'))`), /data-chat-link="home"/);
    assert.match(php(`T::bodyHtml(${phpString('https://groddle.localhost/x')}, T::homeHosts('groddleafternoon.com'))`), /data-chat-link="away"/);
  });

  it('a post draws basic Markdown, still escaped, and its snippets drop the marks', () => {
    const md = (text) => php(`T::bodyHtml(${phpString(text)})`);
    assert.equal(md('Hi **bold**, *it*, _it_, __b__, ~~x~~ and `c*d*` end'), '<p>Hi <strong>bold</strong>, <em>it</em>, <em>it</em>, <strong>b</strong>, <del>x</del> and <code>c*d*</code> end</p>');
    // snake_case and lone or unpaired marks stay as typed.
    assert.equal(md('snake_case_name and a * b and **open'), '<p>snake_case_name and a * b and **open</p>');
    // Emphasis spans an address; the address keeps its underscores.
    assert.match(md('**see https://example.com/a_b_c now**'), /^<p><strong>see <a [^>]*href="https:\/\/example\.com\/a_b_c"[^>]*>https:\/\/example\.com\/a_b_c<\/a> now<\/strong><\/p>$/);
    // [words](link) passes readLink like a bare address, or stays as typed.
    assert.match(md('[the map](https://groddleafternoon.com/encyclopedia/)'), /<a class="chat-link" data-chat-link="home" href="https:\/\/groddleafternoon\.com\/encyclopedia\/" rel="ugc">the map<\/a>/);
    assert.equal(md('[bad](javascript:alert(1)) [x](ftp://a.b)'), '<p>[bad](javascript:alert(1)) [x](ftp://a.b)</p>');
    assert.equal(md('- one\n* **two**\n\n1. first\n2) second\nafter'), '<ul><li>one</li><li><strong>two</strong></li></ul><ol><li>first</li><li>second</li></ol><p>after</p>');
    assert.equal(md('> said *so*\n> twice\nme'), '<blockquote><p>said <em>so</em><br />twice</p></blockquote><p>me</p>');
    assert.equal(md('```\n<b>raw</b> **no**\n```\nafter'), '<pre><code>&lt;b&gt;raw&lt;/b&gt; **no**</code></pre><p>after</p>');
    assert.equal(md('```\nnot closed'), '<p>```<br />not closed</p>');
    assert.equal(md('<script>x</script> **<i>y</i>**'), '<p>&lt;script&gt;x&lt;/script&gt; <strong>&lt;i&gt;y&lt;/i&gt;</strong></p>');
    assert.equal(md('*a **b** c*'), '<p><em>a <strong>b</strong> c</em></p>');
    // W516 (montuos): three are both, and may end two that stand inside each other.
    assert.equal(md('***a*** and ___b___'), '<p><strong><em>a</em></strong> and <strong><em>b</em></strong></p>');
    assert.equal(md('**a *b***'), '<p><strong>a <em>b</em></strong></p>');
    assert.equal(md('*a **b***'), '<p><em>a <strong>b</strong></em></p>');
    assert.equal(md('***open and *** alone'), '<p>***open and *** alone</p>');
    assert.equal(php(`T::plain(${phpString('**Bold** [map](https://x.com) `code` and _it_\n- item')})`), 'Bold map code and it\nitem');
    // Chat lines keep lineHtml: no Markdown there.
    assert.equal(php(`T::lineHtml(${phpString('**hi**')}, T::HOME_HOSTS)`), '**hi**');
  });

  it('titles and posts are cleaned and word-filtered when written; the limits refuse what is too much', () => {
    assert.equal(php(`T::title(${phpString('  Lost\n my  hat\u0007 you fuck  ')})`), 'Lost my hat you #!@$');
    assert.equal(php(`T::body(${phpString('  hi  \r\n\r\n\r\n\r\n\r\nthere\t!  ')})`), 'hi\n\n\nthere    !');
    assert.equal(php(`T::bodyRefusal('   ')`), 'groddle_community_body');
    assert.equal(php(`T::bodyRefusal(str_repeat('é', 4001))`), 'groddle_community_long');
    assert.equal(php(`T::bodyRefusal(str_repeat('é', 4000))`), null);
    assert.equal(php(`T::titleRefusal('Hi')`), 'groddle_community_title');
    assert.equal(php(`T::slug(${phpString('The Wizard’s & Friends: a really long title that goes on and on beyond sixty')})`), 'the-wizards-and-friends-a-really-long-title-that-goes-on-and');
    assert.equal(php(`T::threadPath('general', 7, '!!!')`), '/chat/general/7/');
    assert.equal(php(`T::threadPath('ideas', 12, 'Bigger packs?')`), '/chat/ideas/12-bigger-packs/');
    // Posts a minute, an hour, a day; tighter for a character under a day old; threads on top.
    assert.equal(php('T::limitRefusal(false, [60 => 4, 3600 => 39, 86400 => 199], [3600 => 3, 86400 => 11])'), null);
    assert.equal(php('T::limitRefusal(false, [60 => 5], null)'), 'groddle_community_slow');
    assert.equal(php('T::limitRefusal(false, [86400 => 200], null)'), 'groddle_community_slow');
    assert.equal(php('T::limitRefusal(true, [60 => 2], null)'), 'groddle_community_new_slow');
    assert.equal(php('T::limitRefusal(true, [3600 => 12], null)'), 'groddle_community_new_slow');
    assert.equal(php('T::limitRefusal(false, [], [3600 => 4])'), 'groddle_community_threads_slow');
    assert.equal(php('T::limitRefusal(true, [], [3600 => 1])'), 'groddle_community_threads_slow');
    assert.deepEqual(php('T::windows()'), [60, 3600, 86400]);
    assert.deepEqual(php('[T::editable(1000, 1900), T::editable(1000, 1901)]'), [true, false], '15 minutes to edit');
  });

  it('the boards are Glitch\'s six, in its order (its Announcements & Events is our Announcements); the words are plain', () => {
    assert.deepEqual(php('array_map(fn ($b) => $b[0], T::BOARDS)'), { announcements: 'Announcements', general: 'General', ideas: 'Ideas', marketplace: 'Marketplace', bugs: 'Bugs', 'off-topic': 'Off Topic' });
    const words = JSON.stringify(php('[T::BOARDS, T::SAID]'));
    assert.doesNotMatch(words, /[—–]/);
    assert.doesNotMatch(words, /Glitch/);
    for (const f of ['src/CommunityPages.php', 'community/community.js', 'src/AdminCommunity.php']) assert.doesNotMatch(readFileSync(sitePath(f), 'utf8').replace(/^\s*(\*|\/\/|\/\*).*$/gm, ''), /—/, f);
  });

  it('the reactions are the chat\'s set, from one place (tools/build-reactions.mjs writes data/reactions.json)', () => {
    assert.equal(readFileSync(reactionsFile(), 'utf8'), reactionsJson(), 'run node tools/build-reactions.mjs');
    const set = php('array_map(fn ($r) => [$r[0], $r[1], $r[2]], T::reactions())');
    assert.deepEqual(Object.keys(set), REACTIONS.map((r) => r.key));
    for (const r of REACTIONS) assert.deepEqual(set[r.key], [r.glyph, r.label, r.art ? `/${r.art}` : '']);
    const names = Array.from({ length: NAMES_SHOWN + 2 }, (_, i) => `P${i}`);
    assert.equal(php(`T::reactionLabel('like', ${JSON.stringify(names).replace(/"/g, "'")})`), `Thumbs up: ${names.slice(0, NAMES_SHOWN).join(', ')} and 2 others`);
    assert.deepEqual(php("[T::isReaction('hi'), T::isReaction('nope'), T::isReaction(1)]"), [true, false, false]);
  });

  it('Thank you and Austin\'s eight are in the boards\' set: after Hooray, the Hi sign last, labelled, kept by their keys', () => {
    const keys = Object.keys(php('array_map(fn ($r) => $r[1], T::reactions())'));
    assert.deepEqual(keys.slice(5), ['tada', 'thanks', 'clap', 'smile', 'think', 'love', 'fire', 'eyes', 'phew', 'hundred', 'hi']);
    for (const r of REACTIONS) {
      assert.equal(php(`T::isReaction('${r.key}')`), true, r.key);
      assert.equal(php(`T::reactionLabel('${r.key}', ['Ada'])`), `${r.label}: Ada`, r.key);
    }
    assert.equal(php("T::reactionLabel('love', [])"), 'Heart eyes');
    assert.equal(php("T::isReaction('thanks')"), true);
    assert.equal(php("T::reactionLabel('thanks', ['Ada', 'Bo'])"), 'Thank you: Ada and Bo');
    assert.equal(php("T::reactionLabel('thanks', [])"), 'Thank you');
    // Kept by its key: the boards' column is varchar(12), a chat line's set is JSON text.
    const tables = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8')).tables;
    assert.ok(tables.groddle_community_reactions.includes('reaction varchar(12) NOT NULL'));
    for (const r of REACTIONS) assert.ok(r.key.length <= 12, r.key);
    assert.equal(php(`ChatHistory::reactionsJson([['e' => 'thanks', 'by' => [7, 9]], ['e' => 'someday', 'by' => [7]]])`), '[{"e":"thanks","by":[7,9]}]', 'a key the site does not know is not kept');
    // A chat line's kept set (the realtime server's, ChatHistory) keeps each of the sixteen.
    const every = REACTIONS.map((r) => ({ e: r.key, by: [7] }));
    assert.equal(php(`ChatHistory::reactionsJson(json_decode(${phpString(JSON.stringify(every))}, true))`), JSON.stringify(every));
    assert.deepEqual(php(`ChatHistory::reactionsOut(${phpString(JSON.stringify(every))}, [7 => 'Ada'], [])`).map((x) => x.e), REACTIONS.map((r) => r.key));
    assert.deepEqual(php(`ChatHistory::reactionsOut('[{"e":"hi","by":[9]},{"e":"thanks","by":[7]},{"e":"someday","by":[7]}]', [7 => 'Ada', 9 => 'Bo'], [])`), [{ e: 'thanks', by: [{ id: 7, name: 'Ada' }] }, { e: 'hi', by: [{ id: 9, name: 'Bo' }] }]);
  });

  it('the boards\' picker fits a phone: two rows of eight at 390 px, smaller buttons on the narrowest', () => {
    const css = readFileSync(sitePath('community/community.css'), 'utf8');
    const picker = /\n\.cpicker \{[^}]*\}/.exec(css)[0];
    const button = /\n\.cpicker button \{[^}]*\}/.exec(css)[0];
    assert.match(picker, /display: grid; grid-template-columns: repeat\((\d+), auto\);/);
    const n = Number(/repeat\((\d+), auto\)/.exec(picker)[1]);
    assert.equal(n, PICKER_COLUMNS, 'the game\'s columns (js/chat-reactions.js PICKER_COLUMNS)');
    assert.equal(Math.ceil(REACTIONS.length / n), 2, 'two rows');
    const row = (w, gap, pad) => n * w + (n - 1) * gap + 2 * pad + 2;
    const wide = row(Number(/width: (\d+)px/.exec(button)[1]), Number(/gap: (\d+)px/.exec(picker)[1]), Number(/padding: (\d+)px/.exec(picker)[1]));
    // community.js keeps 8 px to each side of the window.
    assert.ok(wide <= 390 - 16, `${wide} px at 390`);
    const m = /@media \(max-width: (\d+)px\) \{\s*\.cpicker \{ gap: (\d+)px; padding: (\d+)px; \}\s*\.cpicker button \{ width: (\d+)px; height: \d+px; \}\s*\}/.exec(css);
    assert.ok(m, 'the narrow rule');
    assert.ok(wide <= Number(m[1]) + 1 - 16, 'the full row fits every window wider than the rule');
    assert.ok(row(Number(m[4]), Number(m[2]), Number(m[3])) <= 320 - 16, 'and the small row fits 320 px');
  });

  it('the boards\' and the console\'s picker keys follow the grid as the game\'s do (community.js gridStep, console.js pickerStep)', async () => {
    const { pickerStep } = await import(pathToFileURL(sitePath('console/console.js')).href);
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'a'];
    for (const [n, cols] of [[REACTIONS.length, PICKER_COLUMNS], [10, 4], [3, 8]]) {
      for (let i = 0; i < n; i++) for (const k of keys) assert.equal(pickerStep(i, k, n, cols), pickerMove(i, k, n, cols), `${n}/${cols} ${i} ${k}`);
    }
    // community.js has the same rule (it is not importable here: it starts the page): its body is console.js's.
    const body = (src, name) => src.slice(src.indexOf(`function ${name}(`)).split('\n').slice(1, 12).join('\n');
    assert.equal(body(readFileSync(sitePath('community/community.js'), 'utf8'), 'gridStep'), body(readFileSync(sitePath('console/console.js'), 'utf8'), 'pickerStep'));
    assert.match(readFileSync(sitePath('community/community.js'), 'utf8'), /gridStep\(at, e\.key, items\.length, gridColumns\(items\)\)/);
  });
});

describe('the routes (src/Community.php, CommunityPages.php, AdminCommunity.php)', { skip: skipWithoutSite }, () => {
  const src = (f) => readFileSync(sitePath(f), 'utf8');

  it('lists the Boards above a signed-in player\'s Buddies in the rail (Austin 2026-11-10)', () => {
    // The Buddies list grows with every buddy; the six boards must not sit under it.
    const php = src('src/CommunityPages.php');
    const at = (id) => php.indexOf(`id="cx-sec-${id}"`);
    for (const id of ['channels', 'chats', 'boards', 'buddies']) assert.ok(at(id) > 0, `the rail has ${id}`);
    // Since 2026-12-19 (Explainer dec-19-afternoon-check call 12) the boards are built first and added right after the
    // channels, above groups and IMs (tests/chat-rail-boards-first.test.js checks the order they are added in).
    const added = php.indexOf('$rail .= $boardsRail;');
    assert.ok(at('channels') < added && added < at('chats') && at('chats') < at('buddies'), 'Channels, Boards, Chats, Buddies');
  });

  it('reads are open, writes need a signed-in player, the console needs manage_options', () => {
    const c = src('src/Community.php');
    for (const [m, path] of [['Get', 'community/boards'], ['Get', "community/boards/{board:' . GroupBoards::ROUTE . '}"], ['Get', 'community/threads/{id:\\d+}'], ['Get', 'community/threads/{id:\\d+}/updates']]) {
      assert.ok(c.includes(`#[Route(Method::${m}, '/groddle/v1/${path}', policy: new Policy(Access::Public))]`), path);
    }
    for (const [m, path] of [['Post', "community/boards/{board:' . GroupBoards::ROUTE . '}/threads"], ['Put', 'community/threads/{id:\\d+}'], ['Post', 'community/threads/{id:\\d+}/posts'], ['Put', 'community/posts/{id:\\d+}'], ['Delete', 'community/posts/{id:\\d+}'], ['Post', 'community/posts/{id:\\d+}/reactions'], ['Post', 'community/posts/{id:\\d+}/report'], ['Get', 'community/notices'], ['Post', 'community/notices/read'], ['Post', 'community/notices/game']]) {
      assert.ok(c.includes(`#[Route(Method::${m}, '/groddle/v1/${path}', policy: new Policy(Access::SignedIn))]`), path);
    }
    const a = src('src/AdminCommunity.php');
    assert.equal((a.match(/#\[Route\(/g) || []).length, 6);
    assert.equal((a.match(/policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/g) || []).length, 6);
    assert.match(a, /private const ADMIN = 'manage_options';/);
    // Administrators are never stopped; the caller never stops themselves.
    assert.match(a, /groddle_admin_ban_admin/);
    assert.match(a, /groddle_admin_self/);
    // A post's JSON names the character, never a login or an email.
    assert.doesNotMatch(c.slice(c.indexOf('public static function postOut')), /user_login|user_email|->email/);
    const ext = src('src/Extension.php');
    assert.match(ext, /routes\(new CommunityPages\(\$minn\)\)/);
    assert.match(ext, /new Community\(\$minn\), new AdminCommunity\(\$minn\)/);
  });

  it('posting checks the account, the stop, the limits, the lock; a block hides a post from the one who blocks', () => {
    const c = src('src/Community.php');
    assert.match(c, /AdminConsole::banned\(\$db, \$viewer\['id'\]\) !== null/);
    assert.match(c, /\$this->stopped\(\$viewer\['id'\]\) !== null/);
    assert.match(c, /CommunityText::limitRefusal\(\$new, \$counts/);
    assert.match(c, /'groddle_community_locked', 409/);
    assert.match(c, /\$r\['blocked'\] = isset\(\$blocks\[\$author\]\);/);
    assert.match(c, /SELECT 1 FROM \{\$ignores\} WHERE user_id = \? AND ignored_id = \?/, 'no notice from a player you block');
    const pages = src('src/CommunityPages.php');
    assert.match(pages, /'blocked' => 'A post from a player you blocked'/);
    assert.match(pages, /<details class="cpost-blocked">/);
    // The forms without JavaScript check the page's nonce.
    assert.match(pages, /Nonce::verify\(\$nonce, \$reader->userId, \$reader->sessionToken\)/);
  });

  it('the tables are declared, additive, and the reports go to the tickets', () => {
    const tables = JSON.parse(src('minn.json')).tables;
    for (const t of ['boards', 'threads', 'posts', 'reactions', 'reports', 'edits', 'bans', 'notices']) assert.ok(Array.isArray(tables[`groddle_community_${t}`]), t);
    assert.match(src('src/Community.php'), /\$store->open\(\$viewer\['id'\], \$message, BugReports::context\(\['page' => "community-post:\{\$id\}"\]\), \$now\)/);
  });

  it('the header carries the unread count on the Community link (SiteNav)', () => {
    const nav = src('src/SiteNav.php');
    assert.match(nav, /public const COMMUNITY = '\/chat\/';/);
    assert.match(nav, /'<span class="site-nav-badge"><span class="visually-hidden">, <\/span>' \. \(\$n > 9 \? '9\+' : \$n\) \. '<span class="visually-hidden"> new<\/span><\/span>'/);
  });

  it('the console has a Community tab', () => {
    const page = src('src/AdminConsolePage.php');
    assert.match(page, /data-console-tab="community">Community/);
    const js = src('console/console.js');
    for (const k of ['comm_remove', 'comm_restore', 'comm_pin', 'comm_lock', 'comm_stop', 'comm_unstop']) assert.ok(js.includes(`case '${k}'`), k);
    assert.match(js, /admin\/community_posts\?show=/);
  });
});

describe('the game\'s chat kept for good, on the website and in the drawer (ChatHistory, groups.js, player-im.js)', () => {
  it('a line said on the website has a small globe after the name, and the name stays the player\'s own', () => {
    const l = chatLine({ id: 7, name: 'Ada', text: 'hi', at: 5, lid: 9, web: true });
    assert.deepEqual([l.web, l.name], [true, 'Ada']);
    assert.equal(chatLine({ id: 7, name: 'Ada', text: 'hi', web: 'yes' }).web, false);
    const feature = read('public/js/features/groups-feature.js');
    assert.match(feature, /name: line\.name, web: line\.web === true/, 'the drawer');
    assert.match(feature, /line\.web \? \[webMark\(\)\] : \[\]/, 'the old chat box');
    assert.match(read('public/js/features/chat-threads-feature.js'), /name: l\.name,\s*web: l\.web,/, 'a thread');
    assert.match(read('public/js/ui/social-drawer.js'), /line\.web \? \[webMark\(document\)\] : \[\]/);
    const doc = { createElement: () => ({ at: {}, setAttribute(k, v) { this.at[k] = v; } }) };
    const mark = webMark(doc);
    assert.deepEqual([mark.at.role, mark.at['aria-label'], mark.at.title], ['img', 'Said on the website', 'Said on the website']);
    assert.equal(mark.innerHTML, WEB_MARK.svg);
    if (HAS_SITE) assert.ok(readFileSync(join(SITE_DIR, 'src/CommunityPages.php'), 'utf8').includes(WEB_MARK.svg), 'the site draws the same one');
  });

  it('earlier channel lines come from the site, before the oldest one, each once, blocks left out', () => {
    assert.deepEqual(['global', 'help', 'trade', 'group:12', 'street', 'party'].map(historyKey), ['global', 'help', 'trade', 'group-12', '', '']);
    const have = [{ id: 7, name: 'Ada', text: 'c', at: 3, lid: 30 }, { id: 9, name: 'Bo', text: 'd', at: 4, lid: 40 }];
    assert.equal(oldestLid(have), 30);
    const site = [{ lid: 30, id: 7, name: 'Ada', text: 'c', at: 3 }, { lid: 20, id: 11, name: 'Cy', text: 'b', at: 2 }, { lid: 10, id: 7, name: 'Ada', text: 'a', at: 1 }];
    assert.deepEqual(mergeEarlier(have, site).map((l) => l.lid), [10, 20, 30, 40]);
    assert.deepEqual(mergeEarlier(have, site, { hidden: (id) => id === 11 }).map((l) => l.lid), [10, 30, 40]);
    const many = Array.from({ length: 300 }, (_, i) => ({ lid: i + 1, id: 7, name: 'Ada', text: 'x', at: i }));
    assert.equal(mergeEarlier([], many).length, 300, 'no limit on how far back you read');
    const was = mergeEarlier(have, site);
    assert.deepEqual(keepEarlier(was, have).map((l) => l.lid), [10, 20, 30, 40], 'a new connection keeps what you were reading');
    assert.deepEqual(keepEarlier(was, [{ lid: 50 }]).map((l) => l.lid), [50], 'but never with a gap in it');
    const feature = read('public/js/features/groups-feature.js');
    assert.match(feature, /account\.chatEarlier\(historyKey\(channel\), oldestLid\(chat\.lines\)/);
    assert.match(feature, /pushLine\(chat\.lines, line, chat\.earlier \? Infinity : EARLIER_MAX\)/, 'new lines do not push the earlier ones out while you read them');
  });

  it('earlier IM lines come from the site for the conversation, by id and time', () => {
    const have = [{ id: 1, from: 7, text: 'new', at: 500 }];
    assert.equal(oldestAt(have), 500);
    const site = [{ id: 1, from: 7, text: 'new', at: 500 }, { id: 3, from: 9, text: 'old conv', at: 200 }, { id: 1, from: 7, text: 'older conv', at: 100 }];
    assert.deepEqual(mergeEarlierIms(have, site).map((l) => l.text), ['older conv', 'old conv', 'new']);
    assert.match(read('public/js/minn-account.js'), /`chat\/ims\/\$\{Math\.floor\(Number\(withId\)\) \|\| 0\}\?before_at=/);
    if (!skipWithoutSite) {
      const app = readFileSync(sitePath('community/chat-app.js'), 'utf8');
      assert.match(app, /const lineKey = \(c, l\) => \(c\.kind === 'chan' \? l\.id : `\$\{l\.id\}:\$\{l\.at\}`\)/);
      assert.match(app, /c\.lines\.set\(lineKey\(c, l\), l\)/);
    }
  });
});

describe('who may read the kept chat (src/ChatHistory.php)', { skip: skipWithoutSite }, () => {
  const src = (f) => readFileSync(sitePath(f), 'utf8');

  it('signed-in players only; the server\'s batches signed; visitors and crawlers get nothing', () => {
    const c = src('src/ChatHistory.php');
    const routes = [...c.matchAll(/#\[Route\(Method::(\w+), '([^']+)', policy: new Policy\(Access::(\w+)\)\)\]/g)].map((m) => [m[1], m[2], m[3]]);
    assert.deepEqual(routes.map((r) => r[1]), [
      // R5: the server asks whether an older line is kept (signed, as ingest), and hydrates older lines for reactions.
      '/groddle/v1/chat/ingest', '/groddle/v1/chat/line', '/groddle/v1/chat/react-line', '/groddle/v1/chat/im-react-line', '/groddle/v1/chat/channels', '/groddle/v1/chat/channels/{key:global|help|trade|group-[1-9][0-9]{0,18}}', '/groddle/v1/chat/channels/{key:global|help|trade|group-[1-9][0-9]{0,18}}',
      // The website's chat app (Austin 2026-11-04): your IM conversations, an IM written there, threads on channel and IM lines.
      '/groddle/v1/chat/ims', '/groddle/v1/chat/ims/{with:[1-9][0-9]{0,18}}', '/groddle/v1/chat/ims/{with:[1-9][0-9]{0,18}}',
      '/groddle/v1/chat/channels/{key:global|help|trade|group-[1-9][0-9]{0,18}}/threads/{lid:[1-9][0-9]{0,18}}', '/groddle/v1/chat/channels/{key:global|help|trade|group-[1-9][0-9]{0,18}}/threads/{lid:[1-9][0-9]{0,18}}',
      '/groddle/v1/chat/channels/{key:global|help|trade|greeters|group-[1-9][0-9]{0,18}}/lines/{lid:[1-9][0-9]{0,18}}/edit', '/groddle/v1/chat/channels/{key:global|help|trade|greeters|group-[1-9][0-9]{0,18}}/lines/{lid:[1-9][0-9]{0,18}}/revisions', '/groddle/v1/chat/channels/{key:global|help|trade|greeters|group-[1-9][0-9]{0,18}}/lines/{lid:[1-9][0-9]{0,18}}/own',
      '/groddle/v1/chat/ims/{with:[1-9][0-9]{0,18}}/threads/{line:[1-9][0-9]{0,18}}',
      '/groddle/v1/chat/ims/{with:[1-9][0-9]{0,18}}/lines/{line:[1-9][0-9]{0,18}}/edit',
      '/groddle/v1/chat/ims/{with:[1-9][0-9]{0,18}}/lines/{line:[1-9][0-9]{0,18}}/revisions',
    ]);
    const signed = (p) => p.endsWith('/ingest') || p.endsWith('/chat/line') || p.endsWith('/chat/react-line') || p.endsWith('/chat/im-react-line');
    for (const [, path, access] of routes) assert.equal(access, signed(path) ? 'Public' : 'SignedIn', path);
    assert.match(c, /ServiceCall::verify\(\$request->header\(ServiceCall::HEADER\), 'POST', '\/groddle\/v1\/chat\/ingest', \$request->body, \$secret, time\(\)\)/);
    assert.match(c, /ServiceCall::verify\(\$request->header\(ServiceCall::HEADER\), 'POST', '\/groddle\/v1\/chat\/line', \$request->body, \$secret, time\(\)\)/);
    assert.match(c, /ServiceCall::verify\(\$request->header\(ServiceCall::HEADER\), 'POST', '\/groddle\/v1\/chat\/react-line', \$request->body, \$secret, time\(\)\)/);
    assert.match(c, /ServiceCall::verify\(\$request->header\(ServiceCall::HEADER\), 'POST', '\/groddle\/v1\/chat\/im-react-line', \$request->body, \$secret, time\(\)\)/);
    // Older-line reaction lookups never return message text.
    const reactLineFn = c.slice(c.indexOf('public function reactLine('), c.indexOf('public function imReactLine('));
    assert.match(reactLineFn, /SELECT room, author_id, parent_lid, reactions, deleted_ms FROM/);
    assert.doesNotMatch(reactLineFn, /'text'|,\s*text\b/);
    const imReactLineFn = c.slice(c.indexOf('public function imReactLine('), c.indexOf('public static function clearWhenDue('));
    assert.match(imReactLineFn, /SELECT from_id, at_ms, reactions FROM/);
    assert.doesNotMatch(imReactLineFn, /'text'|,\s*text\b/);
    // The kept-line answer says yes or no only: no words, no author.
    const line = c.slice(c.indexOf('public function line('), c.indexOf('public function line(') + 1400);
    assert.match(line, /'status' => \$kept \? 'settled' : 'refused'/);
    assert.match(line, /SELECT parent_lid, deleted_ms FROM/);
    assert.match(c, /->withHeader\('Cache-Control', 'private, no-store'\)->withHeader\('X-Robots-Tag', 'noindex'\)/);
    // The page draws the channels only for a signed-in reader; a visitor gets the sign-in line alone.
    const pages = src('src/CommunityPages.php');
    assert.match(pages, /\$channels = \$viewer\['id'\] > 0\s*\? \$this->channelsPanel\(\$viewer, /);
    assert.match(pages, /'channelsSignedOut' => 'Sign in to see what players are saying in the game\.'/);
    assert.doesNotMatch(src('src/SocialTags.php'), /ChatHistory|chat_lines/);
    // Presence and the chat app's people and setting: signed-in players only (Austin 2026-11-04).
    for (const f of ['src/PresenceSetting.php', 'src/ChatPeople.php']) {
      const r = [...src(f).matchAll(/policy: new Policy\(Access::(\w+)\)/g)].map((m) => m[1]);
      assert.ok(r.length > 0 && r.every((x) => x === 'SignedIn'), f);
    }
    // The app's live parts (IMs, buddies, Who's around, the thread panel) are drawn for a signed-in reader only.
    const shell = pages.slice(pages.indexOf('private function shell('));
    assert.match(shell, /if \(\$signed\) \{[\s\S]*data-cx-ims[\s\S]*\}/);
    assert.match(shell, /\$side = '';\s*if \(\$signed\) \{[\s\S]*data-cx-people/);
  });

  it('IMs: only the two players read a conversation; no other code reads the table', () => {
    const c = src('src/ChatHistory.php');
    assert.match(c, /\[\$a, \$b\] = \$me < \$other \? \[\$me, \$other\] : \[\$other, \$me\];/, 'the pair is the reader and the other: nobody else\'s');
    assert.match(c, /WHERE i\.a_id = \? AND i\.b_id = \?/);
    const dir = sitePath('src');
    for (const f of execFileSync('ls', [dir]).toString().trim().split('\n')) {
      // Moderation included: no IM is ever reported or read by a moderator (Austin 2026-11-09).
      if (f === 'ChatHistory.php') continue;
      const text = readFileSync(join(dir, f), 'utf8');
      assert.doesNotMatch(text, /groddle_im_lines|ChatHistory::IMS/, `${f} reads IMs`);
    }
    assert.doesNotMatch(src('console/console.js'), /chat\/ims|im_lines/);
    assert.doesNotMatch(src('console/moderation.js'), /chat\/ims|im_lines/);
  });

  it('kept reactions read as the chat\'s, blocks and gone accounts left out', { skip: skipPhp }, () => {
    assert.equal(php(`ChatHistory::reactionsJson([['e' => 'like', 'by' => [7, 9, 7, 'x', -1]], ['e' => 'nope', 'by' => [7]], ['e' => 'hi', 'by' => []]])`), '[{"e":"like","by":[7,9]}]');
    assert.equal(php(`ChatHistory::reactionsJson('x')`), null);
    assert.equal(php(`ChatHistory::reactionsJson([])`), '[]');
    const out = php(`ChatHistory::reactionsOut('[{"e":"heart","by":[9]},{"e":"like","by":[7,9,11]}]', [7 => 'Ada', 9 => 'Bo'], [9 => true])`);
    assert.deepEqual(out, [{ e: 'like', by: [{ id: 7, name: 'Ada' }] }], 'the set\'s order; Bo blocked; 11 gone');
    const line = php(`ChatHistory::lineOut(['lid' => 5, 'author_id' => 7, 'name' => 'Old name', 'text' => 'hi', 'at_ms' => 9, 'web' => 1, 'reactions' => null], [7 => 'Ada'], [])`);
    assert.deepEqual(line, { lid: 5, id: 7, name: 'Ada', text: 'hi', at: 9, web: true, r: [] });
  });

  it('the tables are declared; the server repo\'s chatstore.go is the sender', () => {
    const tables = JSON.parse(src('minn.json')).tables;
    assert.ok(tables.groddle_chat_lines.includes('PRIMARY KEY  (lid)'));
    assert.ok(tables.groddle_im_lines.includes('UNIQUE KEY pair_line (a_id,b_id,line_id,at_ms)'));
  });
});

describe('the chat app\'s header, its bell and its right-click menus (/chat/, Austin 2026-11-04)', { skip: skipWithoutSite }, () => {
  const src = (f) => readFileSync(sitePath(f), 'utf8');
  const pure = () => import(pathToFileURL(sitePath('community/chat-pure.js')).href);

  it('/chat/ draws the chat app\'s layout of the header from the menu, with the bell for a signed-in reader', () => {
    const pages = src('src/CommunityPages.php');
    assert.match(pages, /SiteNav::nav\(SiteNav::links\(\$this->minn, 0\), \$path, \$badges, \['bell' => \$signed \? \(\$badges\[SiteNav::COMMUNITY\] \?\? 0\) : null\]\)/);
    assert.match(src('src/SiteNav.php'), /\$n = \(new Notifications\(\$minn\)\)->unread\(\$reader\);/, 'the Community link counts what the bell counts');
    // Only /chat/, the console (Austin 2026-11-09, tests/console-skin.test.js) and the editor's shell (the map maker and the
    // level builder, Austin 2026-11-29, tests/maker-header.test.js) take the app layout: the other pages keep the centred header.
    for (const f of ['src/PlayerPages.php', 'src/MapsPages.php', 'src/MapsAgentsPage.php']) assert.doesNotMatch(src(f), /'bell' =>/, f);
  });

  it('the notifications are signed-in only, the caller\'s own, and IMs are read through ChatHistory alone', () => {
    const n = src('src/Notifications.php');
    const routes = [...n.matchAll(/#\[Route\(Method::(\w+), '([^']+)', policy: new Policy\(Access::(\w+)\)\)\]/g)].map((m) => m.slice(1));
    assert.deepEqual(routes, [['Get', '/groddle/v1/notifications', 'SignedIn'], ['Post', '/groddle/v1/notifications/read', 'SignedIn']]);
    assert.match(n, /\$user = \$this->minn->user\(\);/);
    assert.doesNotMatch(n, /request->json\(\)\['(?:user|id|player)'\]/, 'never a user from the request');
    assert.match(n, /\$chat->imNotices\(\$me, \$sinceMs, 20, \$seen, \$marks\['all'\]\)/);
    assert.match(src('src/ChatHistory.php'), /public function imNotices\(int \$me, int \$sinceMs, int \$limit = 20, array \$seen = \[\], int \$seenAll = 0\): array/);
    assert.match(src('src/Extension.php'), /new ChatPeople\(\$minn\), .*new Notifications\(\$minn\)/);
  });

  it('notifications: newest first, unread by their source and both marks; Mark all read clears the keys', { skip: skipPhp }, () => {
    const items = [
      { key: 'bud:7', at: 100 }, { key: 'im:9', at: 300 }, { key: 'n:4', at: 300, unread: false }, { key: 'th:global:5', at: 200 }, { key: 'tk:2', at: 50, unread: true },
    ];
    const merged = php(`N::merge(json_decode('${JSON.stringify(items)}', true), ['all' => 150, 'k' => ['th:global:5' => 250]], 30)`);
    assert.deepEqual(merged.map((i) => [i.key, i.unread]), [['im:9', true], ['n:4', false], ['th:global:5', false], ['bud:7', false], ['tk:2', false]],
      'newest first, ties by key; read by its own row, by its key mark, by Mark all read');
    assert.equal(php(`N::count(N::merge(json_decode('${JSON.stringify(items)}', true), ['all' => 0, 'k' => []], 30))`), 4);
    assert.equal(php(`count(N::merge(json_decode('${JSON.stringify(items)}', true), ['all' => 0, 'k' => []], 2))`), 2);
    assert.deepEqual(php(`N::marks('{"all":10,"k":{"im:9":20,"im:8":5,"x":30,"n:1":"no"}}')`), { all: 10, k: { 'im:9': 20 } }, 'kept keys newer than all, known shapes only');
    assert.deepEqual(php("N::marks('nope')"), { all: 0, k: [] });
    const marked = php("N::marked(['all' => 1, 'k' => ['im:1' => 5, 'im:2' => 6, 'im:3' => 7]], 'im:1', 9, 2)");
    assert.deepEqual(marked, { all: 1, k: { 'im:1': 9, 'im:3': 7 } }, 'the newest kept');
    assert.deepEqual(php("N::marked(['all' => 1, 'k' => ['im:1' => 5]], null, 9, 2)"), { all: 9, k: [] });
    for (const k of ['n:1', 'th:global:12', 'th:trade:3', 'im:9', 'bud:7', 'tk:2']) assert.equal(php(`preg_match(N::KEY, '${k}')`), 1, k);
    for (const k of ['th:group-1:2', 'im:x', 'n:', 'all']) assert.equal(php(`preg_match(N::KEY, '${k}')`), 0, k);
  });

  it('the sample notifications show only on a .localhost site, asked with ?notifdemo=1', { skip: skipPhp }, async () => {
    const ask = (home, host, flag) => php(`P::notifDemo('${home}', '${host}', ${flag === null ? 'null' : `'${flag}'`})`);
    assert.equal(ask('https://groddle.localhost', 'groddle.localhost', '1'), true);
    assert.equal(ask('https://groddle.localhost', 'groddle.localhost:8443', '1'), true);
    assert.equal(ask('https://groddleafternoon.com', 'groddleafternoon.com', '1'), false, 'never live');
    assert.equal(ask('https://groddleafternoon.com', 'groddle.localhost', '1'), false, 'the site\'s own home decides too');
    assert.equal(ask('https://groddle.localhost', 'evil-localhost.com', '1'), false);
    assert.equal(ask('https://groddle.localhost', 'groddle.localhost', '0'), false);
    assert.equal(ask('https://groddle.localhost', 'groddle.localhost', null), false);
    const { demoAllowed, demoNotifications, unreadCount } = await pure();
    assert.equal(demoAllowed('groddle.localhost', true), true);
    assert.equal(demoAllowed('groddleafternoon.com', true), false);
    assert.equal(demoAllowed('groddle.localhost', false), false);
    const demo = demoNotifications(1_800_000_000_000);
    assert.deepEqual([...new Set(demo.map((i) => i.kind))].sort(), ['buddy', 'im', 'quote', 'reply', 'thread', 'ticket']);
    assert.ok(demo.every((i) => i.sample === true), 'each marked as a sample');
    assert.ok(demo.every((i) => !i.from || (i.from.id !== 1 && i.from.id !== 54)), 'never names user 1 or 54');
    assert.ok(unreadCount(demo) > 0 && unreadCount(demo) < demo.length, 'some read, some not');
    const js = src('community/notifications.js');
    assert.match(js, /const demo = demoAllowed\(location\.hostname, document\.body\.hasAttribute\('data-notif-demo'\)\);/);
    assert.match(js, /async function read\(key = null\) \{\n\s*items = markRead\(items, key\);\n[^\n]*\n\s*draw\(\);\n\s*if \(demo\) return true;/, 'samples are read in the page only');
  });

  it('the panel orders and reads them as the site does, and the bell and the Community link show one count', async () => {
    const { sortNotifications, markRead, unreadCount, countLabel } = await pure();
    const list = sortNotifications([{ key: 'b', at: 1, unread: true }, { key: 'a', at: 2, unread: true }, { key: 'c', at: 2, unread: false }]);
    assert.deepEqual(list.map((i) => i.key), ['a', 'c', 'b']);
    assert.equal(unreadCount(markRead(list, 'a')), 1);
    assert.equal(unreadCount(markRead(list)), 0);
    assert.deepEqual([0, 3, 9, 12].map(countLabel), ['', '3', '9', '9+']);
    const js = src('community/notifications.js');
    assert.match(js, /document\.querySelectorAll\('\.site-nav-links a\[href="\/chat\/"\]'\)/, 'the Community link follows the bell');
    // Live where the socket says something (chat-app.js), else a poll; what you are looking at is read.
    const app = src('community/chat-app.js');
    assert.match(app, /if \(m\.t === 'thread_said' \|\| m\.t === 'board_post' \|\| m\.t === 'buddy_added' \|\| \(m\.t === 'im' && Number\(m\.line\?\.from\) !== ME\)\) notif\?\.soon\(\);/);
    assert.match(js, /const POLL_MS = 60 \* 1000;/);
    // The socket's IM or reply under your line shows at once and stands until the site has kept it (its batches come every 3 s).
    assert.match(js, /function hint\(next\) \{/);
    assert.match(js, /if \(got && Number\(got\.at\) >= Number\(h\.at\)\) hinted\.delete\(key\);/);
    assert.match(app, /notif\?\.hint\(\{ key: c\.key, kind: 'im',/);
    assert.match(app, /notif\?\.hint\(\{ key: `th:\$\{m\.channel\}:\$\{Number\(m\.parent\)\}`, kind: 'thread',/);
    assert.match(js, /const looking = new Set\(document\.hidden \? \[\] : app\.looking\(\)\);/);
    assert.match(src('community/community.js'), /import\(`\.\/notifications\.js\$\{v\}`\)[\s\S]*?import\(`\.\/chat-app\.js\$\{v\}`\)/, 'the bell starts first and is handed to the app');
  });

  it('/chat/ is the whole window: no site footer, its credit row at the foot of the rail, nothing but the app\'s parts scroll', { skip: skipPhp }, () => {
    const pages = src('src/CommunityPages.php');
    const page = pages.slice(pages.indexOf('private function page('));
    assert.doesNotMatch(page, /footer\.html|class="foot"/, 'no site footer on a community page');
    assert.match(page, /content=\\"width=device-width, initial-scale=1, viewport-fit=cover\\"/, 'the safe area is the app\'s to keep');
    // The footer's first line, as the rail's last row (signed in and out, a phone's list screen).
    const foot = php('P::RAIL_FOOT');
    assert.match(foot, /^<p class="cx-rail-foot">/);
    const footer = src('parts/footer.html');
    for (const href of ['https://tinybitadventures.com', '/credits/', '/privacy-policy/']) {
      assert.ok(foot.includes(`href="${href}"`), href);
      assert.ok(footer.includes(`href="${href}"`), `the site footer still has ${href}`);
    }
    assert.match(foot, />fan remake<\/a> of Tiny Speck’s Glitch · <a href="\/credits\/">Credits<\/a> · <a href="\/privacy-policy\/">Privacy<\/a><\/p>$/);
    assert.match(pages, /'<div class="cx-rail"><nav class="cx-rail-list" aria-label="Community">' \. \$railOffline \. \$rail \. '<\/nav>' \. self::RAIL_FOOT \. '<\/div>'/, 'drawn for every reader');
    assert.match(pages, /\$railOffline = \$signed\s*\? '<div class="cx-rail-offline">/, 'Appear offline over the list is a signed-in player\'s alone (#1761)');
    assert.match(pages, /\$this->shell\(\$community, \$viewer, \$viewer\['id'\] > 0 \? 'chan' : 'boards', \$channels, 'list', \[\], is_string\(\$asked\) \? \$asked : ''\)/, 'a phone opens /chat/ on the rail (the channel asked for marked)');
    // The page never scrolls; the app fills what the header leaves; its parts scroll inside themselves.
    const css = src('community/community.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = (sel) => { const i = css.indexOf(`\n${sel} {`); assert.ok(i >= 0, sel); return css.slice(i, css.indexOf('}', i)); };
    assert.match(rule('html:has(> body.community-page)'), /overflow: hidden;/);
    const body = rule('body.community-page');
    assert.match(body, /display: flex; flex-direction: column; height: 100vh; height: 100dvh;/);
    assert.match(body, /overflow: hidden;/);
    const cx = rule('.cx');
    assert.match(cx, /flex: 1 1 auto;/);
    assert.match(cx, /min-height: 0;/);
    assert.doesNotMatch(cx, /min-height: [1-9]/, 'no floor that could push the page past the window');
    assert.match(rule('.cx-rail-list'), /overflow-y: auto;/);
    assert.match(rule('.cx-rail-foot'), /flex: none;/);
    assert.match(rule('.cx-log'), /overflow-y: auto;/);
    assert.match(rule('.cx-compose'), /flex: none;.*env\(safe-area-inset-bottom\)/);
    assert.match(rule('.cx-around .cx-people'), /overflow-y: auto;/);
    // Closed, Who's around leaves the grid (wide, it went under the rail and grew the page); narrow, its panel sits inside the app.
    assert.match(css, /\n\.cx\[data-cx-around="off"\] \.cx-around \{ display: none; \}/);
    assert.match(css, /\.cx-side \{ position: absolute; z-index: 25; grid-column: auto; grid-row: auto; top: 0; right: 0; bottom: 0;/);
    assert.doesNotMatch(css, /position: fixed; z-index: 25;/);
    // The header: compact, the app's palette and surface, one hairline; the section being read is the site's own
    // underline (site/site-nav.css), never a soft pill that reads as a link held open (#899).
    assert.match(css, /\.community-page \{ --site-nav-h: 48px;/);
    assert.match(css, /\.community-page \.site-nav\.site-nav-app \{[^}]*background: var\(--surface\);[^}]*backdrop-filter: none;[^}]*border-bottom: 1px solid var\(--border\);/);
    assert.doesNotMatch(css, /\.site-nav-app \.site-nav-links a\[aria-current="page"\] \{/);
    assert.match(css, /\n\.community-page, \.console-page, \.cx \{\n  --bg:/, 'the header wears the app\'s tokens (and the console, which shares the look)');
  });

  it('right-click menus use the game\'s component, with its keys and long press, and leave the browser\'s menu on fields, selections and links', async () => {
    const menus = src('community/chat-menus.js');
    assert.match(menus, /^import \{ bindContextTrigger, createContextMenu \} from '\/js\/ui\/context-menu\.js';$/m);
    const game = read('public/js/ui/context-menu.js');
    assert.match(game, /export function createContextMenu\(/, 'the game still offers it at that path');
    assert.match(game, /export function bindContextTrigger\(/);
    assert.match(menus, /longPress: true,/);
    assert.match(menus, /target\.closest\('input, textarea, select, \[contenteditable=""\], \[contenteditable="true"\]'\)/);
    assert.match(menus, /target\.closest\('\.cchan-text a, \.cpost-body a, \.cquote p a'\)/);
    assert.match(menus, /return selectedOver\(target\);/);
    assert.match(menus, /press\.had = selectedOver\(e\.target\);/, 'Safari\'s own word selection on a right-click is not the reader\'s');
    assert.match(src('community/chat-app.js'), /import\(`\.\/chat-menus\.js\$\{new URL\(import\.meta\.url\)\.search\}`\)\.then\(\(m\) => m\.startMenus\(menuApi\(\)\)\)/);
    const { playerRows, lineRows, postRows, railRows } = await pure();
    const ids = (rows) => rows.map((r) => r.id);
    assert.deepEqual(playerRows({ me: 7, id: 7 }), [], 'your own name has no menu');
    assert.deepEqual(ids(playerRows({ me: 7, id: 9, profile: '/players/bo/' })), ['profile', 'im', 'buddy', 'block', 'report']);
    assert.deepEqual(ids(playerRows({ me: 7, id: 9, buddy: true })), ['profile', 'im', 'unbuddy', 'block', 'report']);
    const blocked = playerRows({ me: 7, id: 9, blocked: true });
    assert.deepEqual(ids(blocked), ['profile', 'im', 'buddy', 'unblock', 'report']);
    assert.ok(blocked.find((r) => r.id === 'im').disabled && blocked.find((r) => r.id === 'buddy').disabled);
    assert.ok(playerRows({ me: 7, id: 9 })[0].disabled, 'no public page: View profile says why');
    assert.deepEqual(ids(lineRows({})), ['thread', 'react', 'copy', 'link', 'report']);
    assert.deepEqual(ids(lineRows({ thread: false, mine: true })), ['react', 'copy', 'link'], 'a reply has no thread; your own line no Report');
    assert.deepEqual(ids(postRows({ quote: true, react: true, report: true })), ['quote', 'react', 'copy', 'link', 'report']);
    assert.deepEqual(ids(railRows({ kind: 'chan', unread: 2 })), ['open', 'read', 'mute']);
    assert.deepEqual(ids(railRows({ kind: 'im', muted: true })), ['open', 'read', 'unmute']);
    assert.deepEqual(ids(railRows({ kind: 'board' })), ['open', 'read'], 'a board: no Mute');
    assert.ok(railRows({ kind: 'chan', unread: 0 })[1].disabled, 'nothing new: Mark as read says so');
  });

  it('a line\'s link opens /chat/ at it, a reply\'s its thread; muted rows are kept on this browser', async () => {
    const { lineLink, lineHash, readMuted } = await pure();
    assert.equal(lineLink('https://groddle.localhost', 'chan:global', 123), 'https://groddle.localhost/chat/?c=global#l123');
    assert.equal(lineLink('https://groddle.localhost/', 'im:9', 4), 'https://groddle.localhost/chat/?im=9#l4');
    assert.deepEqual(lineHash('#l123'), { line: 123 });
    assert.deepEqual(lineHash('#t55'), { thread: 55 });
    assert.deepEqual(lineHash('#post-3'), {});
    // A group's chat is a row too since the rail lists the reader's groups (idea I338, tests/web-group-chats.test.js).
    assert.deepEqual([...readMuted('["chan:help","im:9","nope","chan:group-1","chan:group-0"]')], ['chan:help', 'im:9', 'chan:group-1']);
    assert.deepEqual([...readMuted('{')], []);
    const app = src('community/chat-app.js');
    assert.match(app, /wanted = \{ key, \.\.\.lineHash\(location\.hash\) \};/);
    assert.match(src('community/chat-menus.js'), /lineLink\(location\.origin, of\.conv, of\.parent\)\.replace\(\/#l\(\\d\+\)\$\/, '#t\$1'\)/);
  });

  it('"N replies" under a line is a button of its own with room before the next line (the drawer, both skins, and /chat/)', () => {
    const block = (css, sel) => css.slice(css.indexOf(`${sel} {`), css.indexOf('}', css.indexOf(`${sel} {`)));
    const modern = block(read('public/style.css'), '\n.thread-open');
    assert.match(modern, /margin-bottom: var\(--sp-4\);/);
    assert.match(modern, /border: 1px solid var\(--border\);/);
    assert.match(read('public/style.css'), /\.thread-open::before \{[^}]*mask:/, 'its thread icon');
    assert.match(block(read('public/css/classic.css'), ':root[data-ui="classic"] .thread-open'), /margin-bottom: calc\(6 \* var\(--cu\)\);/);
    const web = block(src('community/community.css'), '.cx-replies');
    assert.match(web, /margin: 5px 0 6px;/);
    assert.match(web, /border: 1px solid var\(--cx-strong\); border-radius: 999px;/);
    assert.match(src('community/chat-app.js'), /a\.innerHTML = ICON\.thread;/);
  });
});

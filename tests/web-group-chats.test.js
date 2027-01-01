/**
 * Austin's calls of 2026-12-02 for the website's /chat/ app (groddle-afternoon-site):
 * - Idea I338 ("Group chats on the community boards page": "I'd like to be able to check in on group
 *   chats here, too."): the signed-in character's groups' chats are in the rail under Groups, read and
 *   written as the channels are (groddle/v1/chat/channels/group-<id>, the realtime socket's
 *   channel_said "group:<id>"), for the group's members only. The server's web_say takes group:<id>
 *   only when the site names the group as the player's (the server repo's webchat.go, as channel_join
 *   has it in channels.go); a group muted in the game (Groups::chats, per character) is drawn muted.
 *   Before, the rail had Channels and Chats only, the site refused to post into a group
 *   (POST chat/channels/{global|help|trade}), and the server refused group:<id> from the web.
 * - A player: "Sorry I can't seem to line break on my phone". The boards' reply box sends on Enter
 *   and only Shift+Enter made a new line, and a phone's keyboard has no Shift+Enter. On a touch
 *   keyboard (no hover, a coarse pointer) Enter now makes a new line and the send button sends; a
 *   computer is as before; the hint under the box says which.
 * The site's PHP runs on a throwaway MariaDB database (tests/fixtures/groups/web-group-chats.php).
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/web-group-chats.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { GAME_DIR, HAS_SITE, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const src = (p) => readFileSync(sitePath(p), 'utf8');
const pure = () => import(`${pathToFileURL(sitePath('community/chat-pure.js')).href}?fresh=web-group-chats`);

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('group chats on /chat/, members only (idea I338), on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/groups/web-group-chats.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('the rail lists the reader\'s groups under Groups, by name; a group muted in the game is drawn muted', () => {
    assert.ok(r.adaGroupsTitle, 'a Groups section');
    assert.deepEqual(r.adaRail.map((g) => [g.key, g.name, g.note, g.muted]), [
      [`group-${r.apple}`, 'Apple Pickers', 'Group', false],
      [`group-${r.zebra}`, 'Zebra Club', 'Group', true],
    ]);
    assert.equal(r.adaHomeShows, 'global', '/chat/ still opens on the first channel');
    assert.deepEqual(r.groupChats.cy, [], 'nobody else\'s groups');
  });

  it('?c=group-<id> opens a group\'s chat for a member: its lines, Group, the group hint, its row marked', () => {
    assert.deepEqual([r.adaZebra.chan, r.adaZebra.note, r.adaZebra.line, r.adaZebra.hint], [`group-${r.zebra}`, 'Group', true, true]);
    assert.deepEqual(r.adaZebra.rail.map((g) => g.current), [false, true]);
    assert.equal(r.adaZebra.globalCurrent, false, 'Global Chat is not marked as well');
  });

  it('a player outside the group sees only the way to the Groups page (I1406), and asking for it opens Global Chat with nothing of the group', () => {
    assert.deepEqual(r.cy, { rail: [], groupsTitle: true, asked: 'global', leak: false });
    assert.deepEqual(r.read.cy, [403, 'groddle_chat_closed']);
    assert.deepEqual(r.read.ada, [200, ['zebra secret words']]);
  });

  it('a member writes in a group\'s chat: the server is asked for group:<id> with the groups the site names', () => {
    assert.match(r.routes.say, /\{key:global\|help\|trade\|group-\[1-9\]\[0-9\]\{0,18\}\}$/);
    assert.match(r.routes.reply, /\{key:global\|help\|trade\|group-\[1-9\]\[0-9\]\{0,18\}\}\/threads\//, 'a reply in a group line\'s thread too');
    assert.equal(r.adaSay.status, 201);
    assert.equal(r.adaSay.line, 'hi zebras');
    assert.equal(r.adaSay.calls.length, 1);
    const call = r.adaSay.calls[0];
    assert.match(call.url, /\/ws\?call=web_say$/);
    assert.equal(call.body.channel, `group:${r.zebra}`);
    assert.deepEqual([...call.body.groups].sort((a, b) => a - b), [r.zebra, r.apple].sort((a, b) => a - b));
    assert.equal(call.body.text, 'hi zebras');
  });

  it('anyone else is refused before the server is asked; a channel line carries no groups', () => {
    assert.deepEqual(r.cySay, { status: 403, code: 'groddle_chat_closed', calls: 0 });
    assert.deepEqual(r.cyGlobal, { status: 201, channel: 'global', groups: 'none' });
  });
});

describe('the /chat/ app keeps group chats live (community/chat-app.js, chat-pure.js)', { skip: skipWithoutSite }, () => {
  it('maps the server\'s group:<id> to the website\'s group-<id>', async () => {
    const { webChannel, groupOf } = await pure();
    assert.equal(webChannel('group:12'), 'group-12');
    assert.equal(webChannel('global'), 'global');
    assert.equal(webChannel('help'), 'help');
    assert.equal(webChannel('greeters'), '', 'not a website chat');
    assert.equal(webChannel('group:012'), '');
    assert.equal(groupOf('chan:group-12'), 12);
    assert.equal(groupOf('chan:global'), 0);
    assert.equal(groupOf('im:12'), 0);
  });

  it('mute: on this browser, or for the character in the game; muting a group writes the character\'s list', async () => {
    const { isQuiet, chatsWithMute, readMuted, railRows } = await pure();
    assert.equal(isQuiet('chan:group-12', new Set(), new Set(['group:12'])), true, 'muted in the game');
    assert.equal(isQuiet('chan:group-12', new Set(['chan:group-12']), new Set()), true, 'muted here');
    assert.equal(isQuiet('chan:group-13', new Set(), new Set(['group:12'])), false);
    assert.equal(isQuiet('chan:help', new Set(), new Set(['help'])), false, 'channels stay this browser\'s');
    assert.equal(isQuiet('im:12', new Set(), new Set(['group:12'])), false, 'IMs as before');
    assert.deepEqual([...readMuted('["chan:group-12","chan:group-0","im:4","chan:nope"]')], ['chan:group-12', 'im:4']);
    const chats = { channels: ['global'], muted: ['help', 'group:3'], closed: [9] };
    assert.deepEqual(chatsWithMute(chats, 'chan:group-12', true), { channels: ['global'], muted: ['help', 'group:3', 'group:12'], closed: [9] });
    assert.deepEqual(chatsWithMute(chats, 'chan:group-3', false), { channels: ['global'], muted: ['help'], closed: [9] });
    assert.equal(chatsWithMute(null, 'chan:group-3', true), null, 'the game keeps no list yet: this browser only');
    assert.equal(chatsWithMute(chats, 'chan:global', true), null, 'a channel: this browser only');
    assert.equal(railRows({ kind: 'chan', group: true }).at(-1).tip, 'No count for new lines, here and in the game.');
    assert.equal(railRows({ kind: 'chan' }).at(-1).tip, 'No count for new lines, on this browser.');
  });

  it('the socket\'s group lines, replies and deletions reach the group\'s row', () => {
    const app = src('community/chat-app.js');
    assert.match(app, /case 'channel_said': \{\n\s+const key = `chan:\$\{webChannel\(m\.channel\)\}`;/);
    assert.match(app, /case 'thread_said': \{\n\s+const ch = webChannel\(m\.channel\);/);
    assert.match(app, /dropLine\(`chan:\$\{webChannel\(m\.channel\)\}`/);
    assert.match(app, /isMuted: \(key\) => isQuiet\(key, muted, charMuted\),/);
    assert.match(app, /const quiet = isQuiet\(c\.key, muted, charMuted\);/);
    assert.match(app, /if \(g\.ok\) \{\n\s+keepChats\(g\.data\?\.chats\);/, 'the groups answer brings the character\'s mutes');
    assert.match(app, /await call\('groups\/chats', \{ method: 'PUT', body: next \}\)/);
    assert.match(src('community/chat-menus.js'), /group: row\.hasAttribute\('data-cx-group'\)/);
  });
});

describe('a phone makes a new line in the boards\' reply box (community/community.js)', { skip: skipWithoutSite }, () => {
  /** community.js's sendKey and its touch test, run without a page. */
  function sendKeyOf(touchMatches) {
    const js = src('community/community.js');
    const touch = js.match(/\nconst TOUCH_KEYS = '([^']+)';\nfunction touchKeys\(\) \{[\s\S]*?\n\}\n/);
    const key = js.match(/\nconst sendKey = (\(e, touch = touchKeys\(\)\) => [^;]+);\n/);
    assert.ok(touch && key, 'TOUCH_KEYS, touchKeys and sendKey(e, touch)');
    const asked = [];
    const globalThis = { matchMedia: (q) => { asked.push(q); return { matches: touchMatches }; } };
    // eslint-disable-next-line no-new-func
    const fn = new Function('globalThis', `${touch[0]}\nreturn ${key[1]};`)(globalThis);
    return { fn, asked, query: touch[1] };
  }

  it('a computer: Enter sends, Shift+Enter (and Alt, Ctrl, Cmd, composing) makes a new line', () => {
    const { fn, asked, query } = sendKeyOf(false);
    assert.equal(query, '(hover: none) and (pointer: coarse)');
    assert.equal(fn({ key: 'Enter' }), true);
    for (const e of [{ key: 'Enter', shiftKey: true }, { key: 'Enter', altKey: true }, { key: 'Enter', ctrlKey: true }, { key: 'Enter', metaKey: true }, { key: 'Enter', isComposing: true }, { key: 'Enter', keyCode: 229 }, { key: 'a' }]) {
      assert.equal(fn(e), false, JSON.stringify(e));
    }
    assert.deepEqual([...new Set(asked)], ['(hover: none) and (pointer: coarse)']);
  });

  it('a phone or a tablet: Enter never sends (it makes a new line), the send button does', () => {
    const { fn } = sendKeyOf(true);
    assert.equal(fn({ key: 'Enter' }), false);
    assert.equal(fn({ key: 'Enter', shiftKey: true }), false);
  });

  it('the hint under the box says which, and changes with the device', () => {
    const js = src('community/community.js');
    assert.match(js, /enterHint: 'Enter sends, Shift\+Enter for a new line\.',/);
    assert.match(js, /enterHintTouch: 'Enter makes a new line\. Tap the send button to post\.',/);
    assert.match(js, /const words = touchKeys\(\) \? SAID\.enterHintTouch : SAID\.enterHint;/);
    assert.match(js, /matchMedia\?\.\(TOUCH_KEYS\)\.addEventListener\?\.\('change', \(\) => enterHints\(\)\)/);
    assert.match(js, /\n {4}enterHints\(replyForm\);\n/);
    assert.ok(!/—/.test(js.match(/enterHintTouch: '[^']+'/)[0]));
  });

  it('the chat\'s one-line boxes and the other forms are not sendKey\'s: only the reply box sends on Enter', () => {
    const js = src('community/community.js');
    assert.equal([...js.matchAll(/sendKey\(e\)/g)].length, 1);
    for (const f of ['community/chat-app.js', 'community/chat-menus.js', 'community/support-files.js', 'console/console.js']) {
      assert.ok(!/sendKey/.test(src(f)), `${f} has its own keys`);
    }
  });

  it('a new asset key for the changed scripts', () => {
    assert.ok(Number(src('src/CommunityPages.php').match(/public const ASSET_KEY = 'community-(\d+)';/)?.[1]) >= 28, 'community-28 or later');
  });
});

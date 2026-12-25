/**
 * Three small chat changes (Austin 2026-12-24):
 * A. A player deletes their own line for ten minutes after saying it ("It leaves everyone's screen. You still see
 *    it in the console."; Glitch's channels had no deletion): js/chat-edit.js mayDeleteOwn, the drawer's button
 *    (js/ui/social-drawer.js MODERATION), features/groups-feature.js, the site's deleteOwnLine on a throwaway
 *    database, /chat/'s line menu, and the console's mark. The realtime server's side: its chatdelete_own_test.go.
 * B. Up and Down never change words of your own you have not sent (glitch-client ChatArea.as handleHistory
 *    611-614), and Classic's lower Local box leaves them in the box above (js/classic/classic-panes.js).
 * C. A message that is only a command with one slip in it runs the command (js/slash-commands.js slipCommand).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GAME_DIR, HAS_SITE, SITE_DIR, serverPath, sitePath, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';
import { DELETE_TEXT, deleteConfirmRows } from '../public/js/chat-delete.js?v=c13de035';
import { DELETE_OWN_MS, deleteOwnUntil, mayDeleteOwn } from '../public/js/chat-edit.js?v=c867fbcf';
import { sayOnLocal } from '../public/js/classic/classic-panes.js?v=61db64c1';
import { slashCommandsFeature } from '../public/js/features/slash-commands-feature.js?v=be3342cb';
import { createMinnAccount } from '../public/js/minn-account.js?v=32fc2908';
import { createNotifier } from '../public/js/notify.js?v=52bcead0';
import { slipCommand } from '../public/js/slash-commands.js?v=1c51f55a';
import { createHistory, mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=a60260f8';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { memoryStore, page } from './social-fake-dom.js';

const DASH = /[—–]/;
const MIN = 60_000;
const wait = (ms = 0) => new Promise((res) => setTimeout(res, ms));
const SAVED = ['document', 'addEventListener', 'CSS', 'requestAnimationFrame', 'groddleSocial', 'groddleGroups', 'groddleRealtime', 'groddleBuddies', 'GRODDLE_MP_BOOT', 'fetch'];

/** The drawer on a fake page, with a fake of the game's menu. */
function drawerRig() {
  const t = page();
  globalThis.document = t.doc;
  globalThis.addEventListener = () => {};
  globalThis.CSS = { escape: (s) => s };
  globalThis.requestAnimationFrame = (fn) => fn();
  const menu = {
    cur: null,
    open(o) { menu.cur = o; return true; },
    isOpenFor: (owner) => menu.cur?.owner === owner,
    close() { menu.cur = null; return true; },
    pick(id) { const o = menu.cur; menu.cur = null; o.onPick?.(id, {}); },
  };
  let drawer = null;
  const notifier = createNotifier({ onChange: () => drawer?.update() });
  drawer = mountSocialDrawer({ root: t.game, dock: t.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 1920, playerMenu: () => true, contextMenu: () => menu });
  const button = (rk) => t.dock.querySelector('[data-social-log]').querySelector(`[data-line-delete="${rk}"]`);
  return { t, drawer, menu, button };
}

function keepGlobals() {
  const saved = {};
  before(() => {
    for (const k of SAVED) saved[k] = globalThis[k];
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });
}

describe('A: which lines are yours to delete (js/chat-edit.js mayDeleteOwn)', () => {
  const now = 1_800_000_000_000;
  const mine = { name: 'Ada', text: 'oops', mine: true, rk: 'l:42', at: now - MIN };

  it('your own kept line of a channel or group, ten minutes from when it was said', () => {
    assert.equal(DELETE_OWN_MS, 10 * MIN);
    for (const chatId of ['global', 'help', 'trade', 'greeters', 'group:12']) assert.equal(mayDeleteOwn({ chatId, line: mine, now }), true, chatId);
    for (const chatId of ['local', 'party', 'butler', 'activity', '', 'im:7']) assert.equal(mayDeleteOwn({ chatId, line: mine, now }), false, chatId);
    assert.equal(mayDeleteOwn({ chatId: 'im:7', line: { ...mine, rk: 'im:7:3' }, now }), false, 'IMs are left out');
    assert.equal(mayDeleteOwn({ chatId: 'global', line: { ...mine, mine: false }, now }), false, 'another player\'s');
    assert.equal(mayDeleteOwn({ chatId: 'global', line: { ...mine, note: true }, now }), false, 'a note');
    assert.equal(mayDeleteOwn({ chatId: 'global', line: { ...mine, rk: '' }, now }), false, 'no lid');
    assert.equal(mayDeleteOwn({ chatId: 'global', line: { ...mine, at: 0 }, now }), false, 'no time');
    assert.equal(mayDeleteOwn({ chatId: 'global', line: { ...mine, at: now - 11 * MIN, edited: now }, now }), false, 'an edit does not start it again');
    assert.equal(deleteOwnUntil({ chatId: 'global', line: mine }), now + 9 * MIN);
  });

  it('a line somebody else has replied to stays; your own replies do not keep it (Austin 2026-12-25)', () => {
    const may = (thread) => mayDeleteOwn({ chatId: 'global', line: mine, now, thread, me: 9 });
    assert.equal(may({ n: 0, last: null, replies: [] }), true);
    assert.equal(may({ n: 1, last: { id: 7, name: 'Bo' }, replies: [] }), false, 'not loaded, somebody else replied last');
    assert.equal(may({ n: 2, last: { id: 9, name: 'Ada' }, replies: [{ mine: false }, { mine: true }] }), false, 'somebody else, then you');
    assert.equal(may({ n: 1, last: { id: 9, name: 'Ada' }, replies: [{ mine: true }] }), true);
  });

  it('plain words, and the confirm step says the team keeps it', () => {
    assert.equal(DELETE_TEXT.title, 'Delete this line for everyone?');
    assert.match(deleteConfirmRows({ own: true })[0].tip, /The team's chat log keeps it\.$/);
    assert.doesNotMatch(deleteConfirmRows()[0].tip, /chat log/);
    for (const v of Object.values(DELETE_TEXT)) assert.doesNotMatch(typeof v === 'function' ? v('') : v, DASH);
  });

  it('asks the site\'s own route', async () => {
    const calls = [];
    const account = createMinnAccount({ baseUri: 'https://groddle.localhost/', nonce: 'abcdef0123', fetch: async (url, init) => { calls.push([String(url), init.method]); return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ status: 'deleted', lid: 12, parent: 0, live: true }) }; } });
    assert.equal((await account.deleteOwnChannelLine('group-3', 12)).status, 'deleted');
    assert.deepEqual(calls, [['https://groddle.localhost/wp-json/groddle/v1/chat/channels/group-3/lines/12/own', 'DELETE']]);
  });

  it('the site and the server hold the same ten minutes', { skip: skipWithoutSite || skipWithoutServer }, () => {
    assert.match(readFileSync(sitePath('src/ChatHistory.php'), 'utf8'), /public const DELETE_OWN_MS = 600_000;/);
    assert.match(readFileSync(serverPath('chatdelete_own.go'), 'utf8'), /const chatDeleteOwnFor = 10 \* time\.Minute/);
  });
});

describe('A: the drawer\'s button goes when the time is up', () => {
  keepGlobals();

  it('without a redraw; an administrator\'s button (no `until`) stays', async () => {
    const r = drawerRig();
    r.drawer.channel('global', { label: 'Global Chat', threads: true });
    const at = Date.now();
    r.drawer.push('global', { name: 'You', mine: true, text: 'oops', playerId: 9, at, rk: 'l:1' });
    r.drawer.push('global', { name: 'Bo', text: 'hm', playerId: 7, at, rk: 'l:2' });
    r.drawer.select('global');
    const end = Date.now() + 300;
    r.drawer.moderation.connect({
      can: (chatId, line) => (line.rk === 'l:1' ? Date.now() < end : true),
      until: (chatId, line) => (line.rk === 'l:1' ? end : 0),
      remove: () => true,
    });
    assert.ok(r.button('l:1'));
    assert.ok(r.button('l:2'));
    await wait(600);
    assert.equal(r.button('l:1'), null);
    assert.ok(r.button('l:2'));
  });
});

describe('A: a player\'s game (features/groups-feature.js)', () => {
  keepGlobals();

  it('has the button on their own fresh line only, asks the site, says when it is too late', async () => {
    const r = drawerRig();
    const boot = { nonce: 'abcdef0123', player: { id: 9, name: 'Bo' } };
    globalThis.GRODDLE_MP_BOOT = boot;
    const LIST = { groups: [{ id: 12, name: 'Zebra Club', description: '', mode: 'public', role: 'member', members: 2 }], invites: [], channels: { global: true, help: 'help', trade: false }, silenced: [], token: 't', ttl: 900, limits: {} };
    const asked = [];
    let reply = { status: 403, body: { code: 'groddle_chat_delete_late', message: 'It\'s too late to delete that line. You can delete a line for 10 minutes after you say it.' } };
    globalThis.fetch = async (url, init = {}) => {
      const answer = init.method === 'DELETE' ? (asked.push(String(url)), reply) : { status: 200, body: LIST };
      return { status: answer.status, ok: answer.status < 300, headers: { get: () => null }, json: async () => structuredClone(answer.body) };
    };
    const listeners = new Map();
    const client = {
      me: boot.player,
      state: 'online',
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
      send: () => true,
    };
    const toasts = [];
    const engine = { mode: 'multiplayer', started: true, social: r.drawer, pc: { level: 4, imaginationUpgrades: [] }, query: (hook) => (hook === 'realtimeClient' ? client : null), setData() {}, toast: (x) => toasts.push(x), prompt: () => 'uid', chatLine() {} };
    const mod = await import('../public/js/features/groups-feature.js?fresh=chat-w132');
    mod.groupsFeature.onTick(16, 0, engine);
    await wait(5);
    client.msg({ t: 'groups_status', groups: [], channels: ['global', 'help'], open: [] });
    await globalThis.groddleGroups.openChat('global', { intro: false });
    // This computer's clock is an hour fast: the server's times are what count.
    const server = Date.now() - 60 * MIN;
    client.msg({ t: 'channel_joined', channel: 'global', history: [
      { id: 9, name: 'Bo', text: 'long ago', at: server - 11 * MIN, lid: 70 },
      { id: 7, name: 'Ada', text: 'hers', at: server - MIN, lid: 71 },
    ] });
    r.drawer.select('global');
    client.msg({ t: 'channel_said', channel: 'global', id: 9, name: 'Bo', text: 'oops', at: server, lid: 72 });
    assert.equal(r.button('l:70'), null, 'eleven minutes old');
    assert.equal(r.button('l:71'), null, 'another player\'s');
    const b = r.button('l:72');
    assert.ok(b);
    const row = b.parentElement.children;
    assert.equal(row[row.indexOf(b) - 1].getAttribute('data-line-edit'), 'l:72', 'beside Edit');

    r.drawer.threads.connect({ send: () => true, load() {} });
    client.msg({ t: 'channel_said', channel: 'global', id: 9, name: 'Bo', text: 'a question', at: server, lid: 73 });
    assert.ok(r.button('l:73'));
    r.drawer.threads.summary('l:73', { n: 1, last: { id: 9, name: 'Bo' } });
    assert.ok(r.button('l:73'), 'your own reply');
    r.drawer.threads.summary('l:73', { n: 2, last: { id: 7, name: 'Ada' } });
    assert.equal(r.button('l:73'), null, 'the button goes as soon as somebody else replies');

    b.dispatch('click', { detail: 0 });
    assert.equal(r.menu.cur.title, 'Delete this line for everyone?');
    r.menu.pick('cancel');
    await wait(5);
    assert.deepEqual(asked, [], 'Cancel asks nothing');
    b.dispatch('click', { detail: 0 });
    r.menu.pick('confirm');
    await wait(5);
    assert.deepEqual(asked, ['https://groddle.localhost/wp-json/groddle/v1/chat/channels/global/lines/72/own']);
    assert.match(toasts.at(-1), /^It's too late to delete that line\./);
    assert.ok(r.drawer.lines('global').some((l) => l.text === 'oops'), 'a refusal keeps it');

    reply = { status: 200, body: { status: 'deleted', lid: 72, parent: 0, live: true } };
    r.button('l:72').dispatch('click', { detail: 0 });
    r.menu.pick('confirm');
    await wait(5);
    assert.equal(toasts.at(-1), 'Line deleted for everyone.');
    assert.ok(!r.drawer.lines('global').some((l) => l.text === 'oops'));
  });
});

describe('A: /chat/\'s line menu and the console (groddle-afternoon-site)', { skip: skipWithoutSite }, () => {
  it('Delete line beside Edit on your own line while it is open, and only there', async () => {
    const p = await import(pathToFileURL(sitePath('community/chat-pure.js')).href);
    assert.deepEqual(p.lineRows({ mine: true, edit: true, own: true }).map((r) => r.id), ['thread', 'react', 'edit', 'delete', 'copy', 'link']);
    assert.ok(!p.lineRows({ mine: true, edit: true }).some((r) => r.id === 'delete'), 'the time is up');
    assert.equal(p.lineRows({ mine: true, edit: true, own: true, del: true }).filter((r) => r.id === 'delete').length, 1, 'once for an administrator');
    assert.equal(p.ownDeleteOpen(1000, 1000 + 10 * MIN - 1), true);
    assert.equal(p.ownDeleteOpen(1000, 1000 + 10 * MIN), false);
    assert.equal(p.ownDeleteOpen(0, 5), false, 'not theirs');
    for (const r of [...p.lineRows({ own: true }), ...p.deleteConfirmRows(true)]) assert.doesNotMatch(`${r.label} ${r.tip}`, DASH);
    const app = readFileSync(sitePath('community/chat-app.js'), 'utf8');
    assert.match(app, /await call\(`chat\/channels\/\$\{key\}\/lines\/\$\{Number\(id\)\}\/own`, \{ method: 'DELETE' \}\);/);
    assert.match(app, /if \(!l \|\| l\.from !== ME \|\| \(l\.th\?\.n > 0 && Number\(l\.th\.last\?\.id\) !== ME\)\) return 0;/);
  });

  it('the console tells an author\'s delete from an administrator\'s', async () => {
    const { chatDeleted } = await import(pathToFileURL(sitePath('console/console.js')).href);
    const own = chatDeleted({ deleted: { at: '2026-12-24T14:03:05.000Z', by: { id: 7, name: 'Ada' }, own: true } });
    assert.equal(own.text, 'Deleted by its author');
    assert.match(own.title, /^Ada deleted their own line for everyone, /);
    assert.equal(chatDeleted({ deleted: { at: '', by: { id: 1, name: 'Austin' } } }).text, 'Deleted');
    assert.match(readFileSync(sitePath('src/AdminConsole.php'), 'utf8'), /\(\(\$d\['own'\] \?\? false\) === true \? \['own' => true\] : \[\]\)/);
  });
});

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const t = readFileSync(cfg, 'utf8');
  const def = (k) => t.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('A: the site\'s deleteOwnLine (throwaway database, a fake realtime server)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/chat-own-delete/own.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });
  const refused = (a, status, code) => assert.deepEqual([a.status, a.code, a.row?.gone ?? false], [status, code, false]);

  it('another player\'s line, an old one and a banned player\'s: refused before the server is asked', () => {
    refused(r.another, 403, 'groddle_chat_not_yours');
    refused(r.late, 403, 'groddle_chat_delete_late');
    assert.equal(r.late.message, 'It\'s too late to delete that line. You can delete a line for 10 minutes after you say it.');
    refused(r.banned, 403, 'groddle_suspended');
    for (const a of [r.another, r.late, r.banned]) assert.equal(a.asked, 0);
  });

  it('nothing goes when the server does not answer, is older, or says no', () => {
    refused(r.down, 503, 'groddle_chat_down');
    refused(r.oldServer, 503, 'groddle_chat_down');
    refused(r.serverSaysLate, 403, 'groddle_chat_delete_late');
    refused(r.serverSaysNotYours, 403, 'groddle_chat_not_yours');
  });

  it('a line somebody else has replied to stays, by the site\'s own rows and by the server\'s', () => {
    refused(r.answered, 409, 'groddle_chat_answered');
    assert.equal(r.answered.asked, 0);
    assert.equal(r.answeredReply.status, 200, 'the reply is its author\'s to take back');
    refused(r.serverSaysAnswered, 409, 'groddle_chat_answered');
    assert.doesNotMatch(r.answered.message, DASH);
  });

  it('deleted: the row stays, marked by its author; no reader gets it, its versions or its thread', () => {
    assert.equal(r.ok.status, 200);
    assert.deepEqual(r.ok.body, { status: 'deleted', lid: 10, parent: 0, live: true });
    assert.deepEqual(r.ok.row, { text: 'second words', gone: true, by: 981 });
    assert.deepEqual({ by: r.ok.call.by, author: r.ok.call.author, rooms: r.ok.call.rooms }, { by: 981, author: 981, rooms: 'global' });
    assert.equal(r.again.status, 200, 'asked twice is done');
    assert.equal(r.again.asked, 0);
    assert.ok(!r.read.body.lines.some((l) => l.lid === 10));
    assert.ok(r.poll.body.gone.some((g) => g.lid === 10), 'a page polling takes it away');
    assert.deepEqual([r.thread.body.parent, r.thread.body.lines], [null, []]);
    assert.deepEqual([r.revs_bea.status, r.revs_ada.status], [404, 404]);
    assert.equal(r.revsKept, 1, 'the evidence stays');
  });

  it('a line said a moment ago is the server\'s to judge, and its batch marks the row', () => {
    assert.deepEqual(r.fresh.body, { status: 'deleted', lid: 30, parent: 29, live: true });
    assert.equal('room' in r.fresh.call, false);
    refused(r.freshUnknown, 404, 'groddle_chat_no_line');
    assert.equal(r.freshRow.text, 'fresh two');
    assert.equal(Number(r.freshRow.deleted_by), 981);
    assert.ok(Number(r.freshRow.deleted_ms) > 0);
  });

  it('both Live Help rooms, a group\'s chat for its members; never by another chat\'s key', () => {
    assert.equal(r.help.row.gone, true);
    assert.equal(r.newbie.row.gone, true);
    assert.equal(r.group.row.gone, true);
    assert.equal(r.groupOutside.code, 'groddle_chat_closed');
    refused(r.wrongKey, 404, 'groddle_chat_no_line');
    assert.equal('author' in r.wrongKey.call, false, 'nothing of a line in another room is told or trusted');
  });

  it('an administrator\'s delete stays theirs; a silenced player may take words back; too many are held', () => {
    assert.deepEqual([r.adminGone.status, r.adminGone.row.by], [404, 1]);
    assert.equal(r.silenced.row.gone, true);
    refused(r.throttle, 429, 'groddle_chat_slow');
  });
});

describe('B: words you have not sent stay (Up, Down, Classic\'s lower box)', () => {
  keepGlobals();

  it('createHistory.may: an empty box or a line you said as it was, nothing else', () => {
    const h = createHistory();
    h.push('hello');
    assert.equal(h.may(''), true);
    assert.equal(h.may('hello'), true);
    assert.equal(h.may('hello there'), false);
    assert.equal(createHistory().may('x'), false);
  });

  it('Up and Down in the drawer\'s box', () => {
    const { t } = drawerRig();
    for (const line of ['one', 'two']) {
      t.input.value = line;
      t.form.dispatch('submit');
      t.input.value = '';
    }
    const press = (key) => t.input.dispatch('keydown', { key });
    t.input.value = 'a long message I am writing';
    const e = press('ArrowUp');
    assert.equal(t.input.value, 'a long message I am writing');
    assert.equal(e.defaultPrevented, false, 'the caret moves as in any box');
    press('ArrowDown');
    assert.equal(t.input.value, 'a long message I am writing');
    t.input.value = '';
    press('ArrowUp');
    press('ArrowUp');
    assert.equal(t.input.value, 'one', 'walking still works');
    t.input.value = 'one more thing';
    press('ArrowUp');
    press('ArrowDown');
    assert.equal(t.input.value, 'one more thing', 'a line from before, changed, is your own words');
    t.input.value = 'two';
    press('ArrowDown');
    press('ArrowDown');
    assert.equal(t.input.value, '');
  });

  it('Classic\'s lower box says its words on Local and leaves the box above as it was', () => {
    const picked = [];
    const d = { select: (id) => picked.push(id) };
    const real = { value: 'half a message to a friend' };
    const said = [];
    const form = { requestSubmit() { said.push(real.value); real.value = ''; } };
    assert.equal(sayOnLocal(d, { real, form, text: 'hi street' }), true);
    assert.deepEqual([said, picked, real.value], [['hi street'], ['local'], 'half a message to a friend']);
    assert.equal(sayOnLocal(d, { real, form: { requestSubmit() {} }, text: 'too soon' }), false, 'nothing took it');
    assert.equal(real.value, 'half a message to a friend');
  });
});

describe('C: a command with one slip (js/slash-commands.js slipCommand)', () => {
  keepGlobals();

  it('the whole message: runs', () => {
    for (const [t, cmd] of [['aa/leave', '/leave'], ['aaaa/house', '/house'], ['Ss/Leave', '/leave'], ['5/tower', '/tower'], ['`/home', '/home'], ['../home', '/home'], [' .home ', '/home'], ['5home', '/home'], ['-home', '/home'], [']home', '/home'], ['\\sit', '/sit'], ['\'nap', '/nap']]) assert.deepEqual(slipCommand(t), { run: cmd }, t);
  });

  it('chat stays chat', () => {
    for (const t of ['', '...', '.', '1. home', '1. /home', 'home', 'leave', 'ad/home', 'go/home', 'and/or', '24/7', 'w/ invite', 'w/invite', 'w/party', '5/p each', '1234/home', '🙂/home', 'try /home', '.home sweet home', '\'home\'', '\'im bob', '.beans', 'aa/beans', 'https://example.com/home', '/home', '/', '/?']) assert.equal(slipCommand(t), null, t);
  });

  it('words after it, or a command that reaches another player: only the hint', () => {
    for (const [t, cmd] of [['aa/clothing 2', '/clothing'], ['5/butler hello', '/butler'], ['a/invite Bo', '/invite'], ['aa/im Bo a secret', '/im'], ['`/trade Bo', '/trade'], ['aa/leaveparty', '/leaveparty']]) assert.deepEqual(slipCommand(t), { hint: cmd }, t);
  });

  it('in the box: run at once; or held back, the words left and the hint beside them', () => {
    const input = { value: '.home' };
    globalThis.document = { getElementById: (id) => (id === 'local-chat-input' ? input : null), addEventListener() {}, activeElement: null };
    const lines = [];
    const engine = { mode: 'multiplayer', started: true, setData() {}, pushActivity() {}, toast() {}, social: { showing: 'global', has: () => true, push: (id, l) => { lines.push([id, l.text]); return true; } } };
    slashCommandsFeature.init(engine);
    const submit = () => {
      const e = { target: { id: 'local-chat-form' }, stopped: false, prevented: false, preventDefault() { e.prevented = true; }, stopImmediatePropagation() { e.stopped = true; } };
      slashCommandsFeature._onChatSubmit(e);
      return e;
    };
    assert.equal(submit().stopped, false);
    assert.equal(input.value, '/home', 'the game\'s own handler then runs it');
    input.value = 'aa/im Bo a secret';
    const e = submit();
    assert.deepEqual([e.stopped, e.prevented, input.value], [true, true, 'aa/im Bo a secret']);
    assert.deepEqual(lines, [['global', 'Commands go at the start of a message: /im']]);
  });
});

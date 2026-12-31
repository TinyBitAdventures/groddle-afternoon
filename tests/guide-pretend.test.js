/**
 * The Guide's pretend multiplayer (?guide=1&pretend=1: js/practice-mode.js, js/guide-pretend.js,
 * js/guide-pretend-world.js; tools/guide/PRETEND.md).
 *
 * - SHUT: nothing the page does reaches the site's routes or a socket, signed in or not, and no real save, token or
 *   storage is read or written. In Chrome the whole network traffic is recorded; the ways out are tried by hand too.
 * - Every other page is as before: no other link loads it, and practice copies stay solo.
 * - The pretend server answers the game's own client and account calls.
 *
 * Run: node --test tests/guide-pretend.test.js   (the last part needs Playwright's Chrome and waits for the browser lock)
 */
import assert from 'node:assert/strict';
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import vm from 'node:vm';

import { resolveGameMode } from '../public/js/game-mode.js?v=3c344dd8';
import { createRealtimeClient } from '../public/js/realtime-client.js?v=bdc5789c';
import { createMinnAccount } from '../public/js/minn-account.js?v=f4cadf59';
import { normalizeListing, normalizeReceipt } from '../public/js/auctions.js?v=ff55d19f';
import { letterRow } from '../public/js/player-mail.js?v=98f9fcf9';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const BASE = 'https://groddle.localhost/';

function storage(seed = {}) {
  const kept = new Map(Object.entries(seed));
  return {
    kept, reads: [], writes: [],
    getItem(k) { this.reads.push(k); return kept.has(k) ? kept.get(k) : null; },
    setItem(k, v) { this.writes.push(k); kept.set(k, String(v)); },
    removeItem(k) { this.writes.push(k); kept.delete(k); },
    key: (i) => [...kept.keys()][i] ?? null,
    get length() { return kept.size; },
  };
}

/** A page's window, as far as the scripts of the head use it. Its clock runs `fast` times as fast. */
function page(search, { fast = 40, mode = '' } = {}) {
  const net = [];
  const written = [];
  const localStorage = storage({ 'groddle.player.v1': 'the real save', 'groddle.audio.muted': '1' });
  const sessionStorage = storage({ 'groddle-online-continue': '7' });
  const location = { search, href: `${BASE}play/${search}`, pathname: '/play/', hash: '', origin: BASE.slice(0, -1), hostname: 'groddle.localhost' };
  const metas = [];
  const w = {
    location, localStorage, sessionStorage, URL, URLSearchParams, Response, Request, DOMException, console: { info() {}, warn() {} },
    setTimeout: (fn, ms) => setTimeout(fn, (ms || 0) / fast), clearTimeout,
    navigator: { sendBeacon: (u) => { net.push(`beacon ${u}`); return true; } },
    history: { state: null, replaceState(s, t, url) { const u = new URL(url, BASE); location.search = u.search; location.pathname = u.pathname; } },
    fetch: async (u) => {
      const url = String(u.url ?? u);
      net.push(url);
      return new Response(/trade-items/.test(url) ? read('public/assets/content/trade-items.json') : '{"jobs":{}}');
    },
    WebSocket: class { constructor(u) { net.push(`socket ${u}`); } },
    EventSource: class { constructor(u) { net.push(`events ${u}`); } },
    BroadcastChannel: class { constructor(n) { net.push(`channel ${n}`); } },
    XMLHttpRequest: class { open(m, u) { net.push(`xhr ${u}`); } },
    open: (u) => { net.push(`open ${u}`); },
    document: {
      baseURI: BASE, readyState: 'loading', documentElement: { dataset: {} }, body: null,
      addEventListener() {}, getElementById: () => null, write: (html) => written.push(html),
      createElement: () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }), head: { append: (m) => metas.push(m) },
    },
  };
  if (mode) w.GRODDLE_MODE = mode;
  w.window = w;
  w.top = w;
  w.globalThis = w;
  vm.createContext(w);
  // import() in a page's script finds the game's modules, as it does in the browser.
  const run = (rel) => vm.runInContext(read(rel), w, { filename: join(root, rel), importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
  run('public/js/practice-mode.js');
  for (const html of written) run(`public/${/src="([^"?]+)/.exec(html)[1]}`);
  return { w, net, written, localStorage, sessionStorage, metas };
}

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
async function until(what, fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (fn()) return; await wait(5); }
  assert.fail(`never: ${what}`);
}

describe('who gets it', () => {
  it('only guide=1 with pretend=1 loads it, by its keyed address', () => {
    for (const search of ['', '?pretend=1', '?practice=1&pretend=1', '?guide=1', '?guide=1&pretend=0', '?guide=1&pretend=1&map=3', '?guide=1&pretend=1&draft=x', '?guide=1&pretend=1&climblab=1', '?showroom=house&pretend=1']) {
      const { written, w } = page(search);
      assert.deepEqual(written, [], search);
      assert.equal(resolveGameMode(w), 'solo', search);
      assert.equal(w.groddlePretend, undefined, search);
    }
    const { written, w } = page('?guide=1&pretend=1');
    assert.equal(written.length, 2);
    for (const html of written) assert.match(html, /^<script src="js\/guide-pretend(?:-world)?\.js\?v=[0-9a-f]{8}"><\/script>$/, html);
    assert.equal(resolveGameMode(w), 'multiplayer');
  });

  it('no other file or page names it: a normal player never downloads it', () => {
    const files = execFileSync('git', ['grep', '-l', '--untracked', 'guide-pretend', '--', 'public'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
    assert.deepEqual(files.filter((f) => !/^public\/js\/guide-pretend(?:-world)?\.js$/.test(f)).sort(), ['public/js/features/snaps-feature.js', 'public/js/game-mode.js', 'public/js/practice-mode.js']);
    for (const f of ['public/js/game-mode.js', 'public/js/features/snaps-feature.js']) assert.doesNotMatch(read(f).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''), /guide-pretend/, `${f}: a comment only`);
  });

  it('a multiplayer entry page never pretends, and a practice copy without the shut page is solo', () => {
    assert.deepEqual(page('?guide=1&pretend=1', { mode: 'multiplayer' }).written, []);
    assert.equal(resolveGameMode({ groddlePractice: true, GRODDLE_MODE: 'multiplayer' }), 'solo');
    assert.equal(resolveGameMode({ groddlePractice: true, GRODDLE_MODE: 'multiplayer', groddlePretend: {} }), 'solo');
    assert.equal(resolveGameMode({ groddlePractice: true, GRODDLE_MODE: 'multiplayer', groddlePretend: { shut: true } }), 'multiplayer');
  });
});

describe('the page is shut', () => {
  it('every way out but the game\'s own files stays in the page', async () => {
    const { w, net } = page('?guide=1&pretend=1');
    net.length = 0;
    for (const url of ['wp-json/groddle/v1/me', '/wp-json/groddle/v1/save', '/wp-json/anything/else', '/?rest_route=/groddle/v1/me', '/wp-admin/admin-ajax.php?action=rest-nonce', '/players/7/', '/chat/', 'https://groddleafternoon.com/wp-json/groddle/v1/me', 'https://example.com/',
      'assets/../wp-json/groddle/v1/me', 'assets/%2e%2e/wp-json/groddle/v1/me', 'assets/..%2fwp-json/groddle/v1/me', 'assets', '/wp-content/uploads/x.png']) {
      for (const method of ['GET', 'POST']) {
        const res = await w.fetch(url, { method });
        assert.ok(res instanceof Response, `${method} ${url} is answered`);
      }
      assert.throws(() => new w.XMLHttpRequest().open('GET', url), /Guide/, url);
      assert.equal(w.open(url), null);
      assert.equal(w.groddlePretend.isFile(url), false, url);
    }
    await w.fetch(new Request(`${BASE}wp-json/groddle/v1/groups`, { method: 'POST', body: '{}' }));
    await w.fetch('assets/content/quests.json', { method: 'POST' });
    assert.throws(() => new w.XMLHttpRequest().open('POST', 'assets/content/quests.json'));
    w.navigator.sendBeacon('/wp-json/groddle/v1/hit', '{}');
    assert.throws(() => new w.EventSource('/wp-json/x'));
    new w.BroadcastChannel('groddle-save').postMessage('claim'); // eslint-disable-line no-new
    new w.WebSocket('wss://groddle.localhost/ws').close();
    assert.deepEqual(net, []);
    assert.equal((await (await w.fetch('/wp-json/groddle/v1/not/written')).json(), [...w.groddlePretend.unanswered].filter((x) => x.endsWith('not/written')).length), 1, 'an unknown route is named, and answers {}');
    await w.fetch('assets/content/quests.json?v=1');
    await w.fetch(`${BASE}js/x.js`);
    assert.deepEqual(net, ['assets/content/quests.json?v=1', `${BASE}js/x.js`], 'the game\'s files still load');
  });

  it('the browser is told the same (a policy in the head)', () => {
    const { metas } = page('?guide=1&pretend=1');
    const csp = metas.find((m) => m.attrs['http-equiv'] === 'Content-Security-Policy').attrs.content;
    const connect = /connect-src ([^;]+)/.exec(csp)[1].split(' ');
    assert.ok(connect.includes(`${BASE}assets/`));
    assert.ok(connect.every((s) => /^(?:data:|blob:)$/.test(s) || (s.startsWith(BASE) && s.length > BASE.length && !/wp-|ws/.test(s))), csp);
    assert.match(csp, /frame-src 'none'; form-action 'none'/);
  });

  it('no real save, token or storage is read or written', async () => {
    const { w, localStorage, sessionStorage } = page('?guide=1&pretend=1');
    localStorage.reads.length = 0; // practice-mode.js itself reads nothing real either:
    assert.deepEqual(localStorage.writes, []);
    w.localStorage.setItem('groddle.player.v1', 'pretend');
    w.sessionStorage.setItem('groddle-online-continue', '990001');
    assert.equal(w.localStorage.getItem('groddle.player.v1'), 'pretend');
    assert.equal(w.sessionStorage.getItem('groddle-online-continue'), '990001');
    assert.equal(localStorage.kept.get('groddle.player.v1'), 'the real save');
    assert.equal(sessionStorage.kept.get('groddle-online-continue'), '7');
    assert.ok(!sessionStorage.reads.includes('groddle-online-continue'));
    assert.ok([...sessionStorage.kept.keys()].every((k) => k === 'groddle-online-continue' || k.startsWith('groddle-practice:guide:')));
    assert.equal(w.GRODDLE_MP_BOOT.player.name, 'Visitor');
  });
});

describe('the pretend world', () => {
  const { w } = page('?guide=1&pretend=1');
  const world = w.groddlePretendWorld;

  it('names nobody real, and everything it points at is there', () => {
    const ids = new Set([world.me.id, ...world.cast.map((p) => p.id)]);
    const streets = JSON.parse(read('public/assets/streets/index.json')).streets;
    for (const p of world.cast) {
      assert.ok(p.street === '' || p.street === 'here' || streets[p.street], p.name);
      assert.ok(existsSync(join(root, `public/guide/pics/pretend/${p.id}.webp`)), `${p.name} has a face (tools/guide/pretend-faces.mjs)`);
    }
    for (const g of world.groups) for (const [id] of g.people) assert.ok(ids.has(id), g.name);
    for (const a of world.auctions) assert.ok(ids.has(a.by) && /^[0-9a-f]{16}$/.test(a.id), a.id);
    const items = JSON.parse(read('public/assets/content/trade-items.json')).items;
    for (const c of [...world.auctions.map((a) => a.c), ...Object.values(world.offers).flatMap((o) => o.items.map((i) => i.c)), ...world.mail.filter((l) => l.item).map((l) => l.item.c)]) assert.ok(items[c], c);
    const ledger = join(root, '..', 'research/reports/ledger.sqlite');
    if (existsSync(ledger)) {
      for (const p of world.cast) {
        let n = '0';
        try { n = execFileSync('sqlite3', ['-readonly', ledger, `SELECT COUNT(*) FROM reports WHERE lower(player) = lower('${p.name}')`], { encoding: 'utf8' }).trim(); } catch { /* no sqlite3 here */ }
        assert.equal(n, '0', `${p.name} is a real player's name`);
      }
    }
  });

  it('says nothing a page of the Guide may not say', () => {
    assert.doesNotMatch(read('public/js/guide-pretend-world.js'), /[–—]/);
    assert.doesNotMatch(JSON.stringify(world), /glitch(?!mas|fashion)/i);
  });

  it('PRETEND.md lists every state', () => {
    const md = read('tools/guide/PRETEND.md');
    for (const [name, s] of Object.entries(world.states)) {
      assert.ok(md.includes(`\`${name}\``), `${name} is not in PRETEND.md`);
      assert.ok(s.about, name);
    }
  });
});

/** The game's own client and account on a pretend page, standing on a street. */
async function play(state = '', opts) {
  const p = page(`?guide=1&pretend=1${state ? `&pretendstate=${state}` : ''}`, opts);
  const { w } = p;
  const account = createMinnAccount({ baseUri: BASE, fetch: w.fetch, nonce: w.GRODDLE_MP_BOOT.nonce, character: w.GRODDLE_MP_BOOT.player.id });
  const client = createRealtimeClient({ ticket: () => account.realtimeTicket(), baseUri: BASE, WebSocket: w.WebSocket, setTimeout: w.setTimeout, clearTimeout });
  const got = [];
  const kinds = ['said', 'typing', 'emoted', 'moved', 'joined', 'left', 'error', ...['party', 'party_said', 'party_activity', 'party_invited', 'im', 'im_state', 'im_reacted', 'channel_joined', 'channel_said', 'channel_note', 'groups_status', 'buddies_status', 'buddy_added', 'reacted', 'thread', 'thread_said', 'trade_open', 'trade_state', 'trade_done', 'trade_requested', 'mail_arrived', 'gift_got', 'gift_given', 'verb_done', 'verb_got', 'follow_asked', 'follow_list', 'objs', 'quoins', 'project_world'].map((k) => `msg:${k}`)];
  for (const k of kinds) client.on(k, (m) => got.push([k, m]));
  client.start();
  client.join({ street: w.groddlePretendWorld.street.tsid, x: 2870, y: 900 });
  await until('on the street', () => client.street);
  const heard = (k, test = () => true) => got.find(([kind, m]) => kind === `msg:${k}` && test(m))?.[1] || got.find(([kind, m]) => kind === k && test(m))?.[1];
  return { ...p, account, client, got, heard };
}
const TANSY = 990002;
const BISCUIT = 990003;
const MOSSY = 990004;

describe('the pretend server, with the game\'s own client', () => {
  it('three players stand on the street, and answer', async () => {
    const { client, heard } = await play();
    assert.deepEqual(client.players.map((p) => p.name), ['Tansy Pibble', 'Old Biscuit', 'Mossy Quill']);
    assert.ok(client.players.every((p) => p.look?.vector?.outfit && Math.abs(p.x - 2870) < 700));
    client.chat('Hi, Mossy!');
    await until('your line', () => heard('said', (m) => m.mine));
    await until('a hi back', () => heard('said', (m) => m.id === MOSSY && /^(Hi|Hello|Hey)/.test(m.text)));
    client.emote('happy');
    await until('an emote back', () => heard('emoted'));
    const mine = heard('said', (m) => m.mine);
    client.send('react', { line: mine.lid, e: 'heart', on: true });
    await until('the reaction', () => heard('reacted', (m) => m.line === mine.lid && m.r[0].by[0].name === 'Visitor'));
    client.stop();
  });

  it('channels, threads and IMs', async () => {
    const { client, heard, account } = await play();
    client.send('groups_watch', { token: 'x' });
    await until('the channels open', () => heard('groups_status')?.open.includes('group:9901'));
    const global = heard('channel_joined', (m) => m.channel === 'global');
    const threaded = global.history.find((l) => l.th);
    assert.ok(global.history.length > 3 && global.history.every((l) => l.at < Date.now()) && threaded.th.n === 2);
    client.send('channel_say', { channel: 'help', text: 'I am stuck' });
    await until('help comes', () => heard('channel_said', (m) => m.channel === 'help' && m.id !== 990001 && m.text.includes('/stuck')));
    client.send('thread_say', { channel: 'global', parent: threaded.lid, text: 'Jam!' });
    await until('a reply in the thread', () => heard('thread_said', (m) => m.parent === threaded.lid && m.n === 4));
    client.send('im_sync');
    await until('the IMs', () => heard('im_state')?.convs.length === 2);
    client.send('im_send', { to: BISCUIT, text: 'hello' });
    await until('an IM back', () => heard('im', (m) => m.line.from === BISCUIT && m.unread > 0));
    const said = heard('channel_said', (m) => m.id === 990001);
    const edited = await account.editChannelLine('help', said.lid, 'I am unstuck');
    assert.deepEqual([edited.status, edited.text, edited.revisions[0].text], ['edited', 'I am unstuck', 'I am stuck']);
    client.stop();
  });

  it('buddies, blocking and groups', async () => {
    const { client, heard, account } = await play();
    client.send('buddies_watch', { token: 'x' });
    await until('who is online', () => heard('buddies_status')?.online.length === 5);
    const list = await account.addBuddy(MOSSY);
    assert.ok(list.buddies.some((b) => b.id === MOSSY));
    await until('they add you back', () => heard('buddy_added', (m) => m.id === MOSSY));
    await account.ignorePlayer(BISCUIT);
    assert.deepEqual((await account.buddies()).ignoring.map((p) => p.name), ['Old Biscuit']);
    client.send('party_chat', { text: 'x' });
    const groups = await account.groups();
    assert.deepEqual(groups.groups.map((g) => [g.name, g.hall?.job]), [['Thursday Pie Club', '692']]);
    assert.equal((await account.searchGroups('')).groups.length, 3);
    assert.equal((await account.joinGroup(9902)).count, 2);
    assert.equal((await account.group(9902)).people.some((p) => p.name === 'Visitor'), true);
    assert.equal((await account.createGroup({ name: 'My Club' })).count, 3);
    assert.equal((await account.leaveGroup(9902)).count, 2);
    client.stop();
  });

  it('a party starts, and one can be joined', async () => {
    const { client, heard } = await play('party-ask');
    await until('the invitation', () => heard('party_invited', (m) => m.from.id === BISCUIT));
    client.send('party_accept', { from: BISCUIT });
    await until('in it', () => heard('party')?.party.members.length === 2);
    client.send('party_leave');
    client.send('party_invite', { id: TANSY });
    await until('they come', () => heard('party', (m) => m.party?.leader === 990001 && m.party.members.some((x) => x.id === TANSY)));
    client.send('party_chat', { text: 'Hello all' });
    await until('party talk', () => heard('party_said', (m) => m.id === TANSY));
    client.stop();
  });

  it('a trade completes, with what each side offered', async () => {
    const { client, heard } = await play('trade-open');
    await until('the window', () => heard('trade_open')?.with.id === TANSY);
    const { trade } = heard('trade_open');
    await until('their offer', () => heard('trade_state', (m) => m.theirs.items.length));
    client.send('trade_offer', { trade, v: 1, items: [{ c: 'cherry', n: 2 }], currants: 5 });
    await until('yours', () => heard('trade_state', (m) => m.mine.v === 1));
    client.send('trade_accept', { trade, mine: 1, seen: 1 });
    await until('done', () => heard('trade_done'));
    const done = heard('trade_done');
    assert.deepEqual([done.gave, done.got], [{ items: [{ c: 'cherry', n: 2 }], currants: 5 }, { items: [{ c: 'plank', n: 5 }], currants: 0 }]);
    client.stop();
  });

  it('auctions: browse, buy, post, cancel; mail: read, send, collect', async () => {
    const { client, heard, account } = await play('delivery,mail-now');
    const all = await account.auctions({ others: 1 });
    assert.equal(all.total, 12);
    assert.ok(all.auctions.map(normalizeListing).every((a) => a && a.ends > Date.now() && !a.mine));
    assert.equal((await account.auctions({ q: 'biscuit' })).total, 2);
    const bought = await account.buyAuction(all.auctions[0].id);
    assert.equal(normalizeReceipt(bought.receipt).gave.currants, all.auctions[0].cost);
    await assert.rejects(account.buyAuction(all.auctions[0].id), (e) => e.status === 409 && /snooze/.test(e.data.text));
    const posted = await account.listAuction({ id: 'd000000000000001', c: 'cherry', n: 3, cost: 45 });
    assert.deepEqual(normalizeReceipt(posted.receipt).gave, { items: { cherry: 3 }, currants: 3 });
    assert.equal((await account.cancelAuction('d000000000000001')).status, 'cancelled');
    const mine = await account.myAuctions();
    assert.equal(normalizeReceipt(mine.receipts[0]).got.currants > 0, true);
    assert.equal(mine.deliveries.filter((d) => d.at < Date.now()).length, 1);
    const mail = await account.playerMail();
    assert.ok(mail.letters.map(letterRow).every(Boolean) && mail.letters.length >= 3);
    const parcel = mail.letters.find((l) => l.item?.c === 'cherry');
    assert.equal((await account.collectMail(parcel.id)).receipt.got.items[0].n, 12);
    await until('a parcel comes', () => heard('mail_arrived'));
    const sent = await account.sendMail({ id: 'e000000000000001', to: 'Tansy Pibble', text: 'Hi', item: null, currants: 0, reply: parcel.id });
    assert.deepEqual([sent.status, sent.letter.postage, sent.letter.reply.from.id], ['sent', 2, TANSY]);
    await assert.rejects(account.sendMail({ id: 'e000000000000002', to: 'Nobody', text: 'Hi' }), (e) => /no player/i.test(e.data.text));
    client.stop();
  });

  it('Sell lists what the site would: its classes, its prices; a posted stack leaves, and comes back when cancelled', async () => {
    const { client, account } = await play('quick-post', { fast: 1 });
    const { listable } = await account.myAuctions();
    assert.ok(Object.keys(listable).length > 600);
    assert.deepEqual([listable.cherry, listable.pick], [{ n: 9999, v: 1 }, { n: 9999, v: 450 }]);
    assert.equal(listable.bag_generic, undefined, 'a bag is never auctioned');
    const site = join(root, '..', 'groddle-afternoon-site/data');
    if (existsSync(site)) {
      const json = (f) => JSON.parse(readFileSync(join(site, f), 'utf8'));
      const [auctions, economy] = [json('auctions.json'), json('economy.json')];
      const real = Object.keys(auctions.items).filter((c) => economy.items[c]);
      assert.deepEqual(Object.keys(listable).sort(), real.sort(), 'LedgerAuction::listable');
    }
    await assert.rejects(account.listAuction({ id: 'd000000000000009', c: 'bag_generic', n: 1, cost: 5 }), (e) => e.data.why === 'forbidden');
    const posted = await account.listAuction({ id: 'd000000000000002', c: 'cherry', n: 3, cost: 45 });
    assert.deepEqual(normalizeReceipt(posted.receipt).gave.items, { cherry: 3 });
    assert.ok((await account.myAuctions()).active.some((a) => a.id === 'd000000000000002' && a.mine));
    const { delivery } = await account.cancelAuction('d000000000000002');
    assert.equal(delivery.kind, 'cancelled');
    assert.ok(!(await account.myAuctions()).active.some((a) => a.id === 'd000000000000002'));
    await assert.rejects(account.collectAuction('d000000000000002'), (e) => e.data.why === 'early');
    await wait(delivery.at - Date.now() + 20);
    assert.deepEqual(normalizeReceipt((await account.collectAuction('d000000000000002')).receipt).got.items, { cherry: 3 });
    client.stop();
  });

  it('things on the street are yours alone; a lost connection comes back', async () => {
    const { client, heard, w } = await play('hiccup');
    client.send('obj_sync');
    client.send('quoin_sync', { street: client.street });
    await until('nothing shared', () => heard('objs')?.none === true && heard('quoins')?.shared === false);
    await until('it drops', () => client.state === 'offline' || client.state === 'connecting');
    await until('it is back', () => client.state === 'online' && client.players.length === 3);
    assert.equal([...w.groddlePretend.unanswered].length, 0);
    client.stop();
  });

  it('every state plays with no error', async () => {
    for (const name of Object.keys(page('?guide=1&pretend=1').w.groddlePretendWorld.states)) {
      const { client, w } = await play(name, { fast: 400 });
      await wait(40);
      assert.deepEqual([...w.groddlePretend.unanswered], [], name);
      client.stop();
    }
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome, in a frame on the site, signed in', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let chrome = null;
  let server = null;
  /** Every request the server really got, whatever the browser says of them. */
  const got = [];
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    server.on('request', (req) => got.push(`${req.method} ${req.url}`));
    server.on('upgrade', (req) => got.push(`UPGRADE ${req.url}`));
    chrome = await openBrowser({ label: 'guide-pretend test', waitMs: LOCK_WAIT_MS });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => { await chrome?.close(); await server?.stop(); });

  for (const signedIn of [true, false]) {
    it(`records all traffic: only the game's files, ${signedIn ? 'signed in' : 'signed out'}`, { timeout: 180_000 }, async () => {
      const base = `http://127.0.0.1:${server.address().port}/`;
      const ctx = await chrome.browser.newContext({ viewport: { width: 1100, height: 700 } });
      if (signedIn) await ctx.addCookies([{ name: 'wordpress_logged_in_x', value: 'someone%7C1', url: base }]);
      const page1 = await ctx.newPage();
      got.length = 0;
      const out = [];
      const sockets = [];
      ctx.on('request', (r) => { const u = new URL(r.url()); if (/^https?:|^wss?:/.test(u.protocol)) out.push(`${r.method()} ${u.href}`); });
      page1.on('websocket', (s) => sockets.push(s.url()));
      const errors = [];
      page1.on('pageerror', (e) => errors.push(e.message));
      await page1.goto(`${base}guide/guide.css`); // a plain page of the same site, for the frame to sit in
      await page1.evaluate((b) => {
        localStorage.setItem('groddle.player.v1', 'the real save');
        sessionStorage.setItem('groddle-online-continue', '7');
        window.heard = [];
        for (const n of ['groddle-save', 'groddle.pageLife', 'groddle-im']) new BroadcastChannel(n).onmessage = (e) => window.heard.push([n, e.data]);
        const f = document.createElement('iframe');
        f.id = 'demo';
        f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0';
        f.src = `${b}play/?guide=1&pretend=1&pretendstate=crowd,im-now,mail-now,global-now`;
        document.body.replaceChildren(f);
      }, base);
      const frame = await (await page1.waitForSelector('#demo')).contentFrame();
      await frame.waitForFunction(() => document.querySelector('#overlay')?.classList.contains('hidden') && !document.body.classList.contains('is-booting') && document.querySelector('#game-root canvas')?.dataset.realtimeState === 'online', null, { timeout: 120_000 });
      await frame.click('[data-social-rail-tab="local"]');
      await frame.fill('#local-chat-input', 'Hi there');
      await frame.press('#local-chat-input', 'Enter');
      await frame.waitForFunction(() => /:(Hi|Hello|Hey)/.test(document.querySelector('#game-root canvas').dataset.realtimeLastSaid || ''), null, { timeout: 15_000 });
      for (const id of ['#auctions-btn', '#groups-btn', '#buddies-btn', '#keys-btn']) {
        await frame.click('#more-btn');
        await frame.click(id);
        await page1.waitForTimeout(500);
        await page1.keyboard.press('Escape');
      }
      // Ways out nobody took over by name: the browser's policy stops them.
      const tried = await frame.evaluate(async (b) => {
        const said = [];
        document.addEventListener('securitypolicyviolation', (e) => said.push(e.effectiveDirective));
        const img = document.createElement('img');
        img.setAttributeNS(null, 'src', `${b}wp-json/groddle/v1/hit?img=2`);
        const inner = document.createElement('iframe');
        inner.src = `${b}wp-json/groddle/v1/hit?frame=1`;
        document.body.append(inner, img);
        await new Promise((r) => { setTimeout(r, 600); });
        inner.remove();
        img.remove();
        return said;
      }, base);
      assert.ok(tried.includes('img-src') && tried.includes('frame-src'), String(tried));
      const state = await frame.evaluate(() => ({ mode: document.querySelector('#game-root canvas').dataset.mode, unanswered: [...window.groddlePretend.unanswered], players: window.groddleRealtime.client?.players?.length }));
      assert.equal(state.mode, 'multiplayer');
      assert.deepEqual(state.unanswered, [], 'every route and message the game used here has an answer written');
      // The two tries above: Chrome lists a request its policy stops, so the server's own list is the proof there.
      const tries = /\/wp-json\/groddle\/v1\/hit\?(?:img|frame)=\d$/;
      assert.deepEqual(got.filter((r) => !r.startsWith('GET ') || /wp-json|wp-admin|rest_route|\/players\/|\/chat\/|\/ws/.test(r)), [], 'what reached the server');
      assert.ok(got.length > 100);
      const bad = out.filter((r) => !tries.test(r)).filter((r) => !r.startsWith(`GET ${base}`) || /wp-json|wp-admin|rest_route|\/players\/|\/chat\//.test(r));
      assert.deepEqual(bad, []);
      assert.ok(out.length > 100, 'the recorder saw the game load');
      assert.deepEqual(sockets, []);
      assert.deepEqual(errors, []);
      const after = await page1.evaluate(() => ({ save: localStorage.getItem('groddle.player.v1'), keys: Object.keys(localStorage), tab: sessionStorage.getItem('groddle-online-continue'), others: Object.keys(sessionStorage).filter((k) => !k.startsWith('groddle-practice:guide:')), heard: window.heard }));
      assert.deepEqual([after.save, after.keys, after.tab, after.others, after.heard], ['the real save', ['groddle.player.v1'], '7', ['groddle-online-continue'], []]);
      await ctx.close();
    });
  }
});

/**
 * Austin's calls of 2026-12-02 on chats and groups (#910, idea I334; the group invite trace):
 * - The chats a character keeps open are the character's, not the browser's: kept on the site
 *   (groddle/v1/groups/chats, every groups list carries them) so a phone and a computer match. Before,
 *   each browser kept its own (localStorage groddle-chats:<id>). The first list from a site that keeps
 *   none takes this browser's, once.
 * - A group's chat opens by itself for its members (unless they closed it).
 * - Mute: a muted chat stays joined and keeps its lines and count, quietly; Close still exists.
 * - An invitation reaches the invitee at once (the server's group_invited, told by the site): the list
 *   comes again, with a toast, an Activity line and a count on the Menu button. Before, the game learned
 *   of it at load or every 30 minutes, and only "Groups (1)" inside the Menu said so.
 * Two browsers of one character are two boots here, each with its own storage, sharing one site.
 * The site's side is tests/group-chats-site.test.js, the server's group_invite_test.go.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { FakeEl, memoryStore, page } from './social-fake-dom.js';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=bc657923';
import { createNotifier } from '../public/js/notify.js?v=c9d79ec5';

const GROUP = (id, name) => ({ id, name, description: '', mode: 'public', members: 3, role: 'member' });
const site = {
  chats: null,
  groups: [GROUP(12, 'Zebra Club')],
  invites: [],
  puts: [],
  answer() {
    return {
      max: 20,
      count: this.groups.length,
      groups: structuredClone(this.groups),
      invites: structuredClone(this.invites),
      channels: { global: true, help: 'help', trade: true, greeters: false, silenced: [] },
      chats: structuredClone(this.chats),
      watch: { token: 'gtok.sig', expiresIn: 3600 },
    };
  },
};
let fetches = 0;

function fakeClient() {
  const listeners = new Map();
  const sent = [];
  return {
    state: 'online',
    me: { id: 1, name: 'Ada' },
    players: [],
    here: 1,
    sent,
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    emit(type, payload) { for (const fn of listeners.get(type) || []) fn(payload); },
    msg(m) { this.emit(`msg:${m.t}`, m); },
    send(kind, payload = {}) { sent.push({ t: kind, ...payload }); return true; },
    take(kind) { const out = sent.filter((m) => m.t === kind); for (const m of out) sent.splice(sent.indexOf(m), 1); return out; },
  };
}
const wait = (ms = 10) => new Promise((r) => setTimeout(r, ms));
const status = (open = []) => ({ t: 'groups_status', groups: site.groups.map((g) => g.id), channels: ['global', 'help', 'trade'], open });

describe('chats kept per character, mute, and invitations at once', () => {
  const saved = {};
  let savedStorage;
  let n = 0;
  const A = {};
  const B = {};

  /** One browser of the character: its own page, drawer and storage. */
  async function boot(who, store) {
    const t = page();
    const menu = new FakeEl('div');
    menu.id = 'more-list';
    const more = new FakeEl('button');
    more.id = 'more-btn';
    more.setAttribute('aria-label', 'Menu');
    t.doc.body.append(more, menu);
    globalThis.document = t.doc;
    use(store);
    let drawer = null;
    const notifier = createNotifier({ onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: t.game, dock: t.dock, notifier, mode: 'online', storage: store, width: () => 402, streetName: () => 'Your Home Street' });
    const client = fakeClient();
    const events = [];
    const engine = {
      mode: 'multiplayer', started: true, social: drawer, pc: { level: 20, imaginationUpgrades: ['trade_channel'] },
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      setData: (k, v) => { engine.data[k] = v; }, data: {},
      toast: (text) => events.push(`toast:${text}`),
      pushActivity: (text) => events.push(`activity:${text}`),
      prompt: (p) => { p.onChoice?.(true); return 'uid'; },
      chatLine: (name, text) => drawer.localLine(name, text),
    };
    n += 1;
    const { groupsFeature } = await import(`../public/js/features/groups-feature.js?fresh=kept-${n}`);
    groupsFeature.onTick(16, 0, engine);
    await wait();
    Object.assign(who, { client, engine, drawer, events, more, store, doc: t.doc, g: globalThis.groddleGroups });
    return who;
  }
  /** The browser in hand: its storage is the one the page reads. */
  function use(store) {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: store });
    const who = [A, B].find((w) => w.store === store);
    if (who?.doc) globalThis.document = who.doc;
  }

  before(() => {
    for (const k of ['document', 'fetch', 'addEventListener', 'groddleGroups', 'groddleSocial', 'GRODDLE_MP_BOOT', 'CSS', 'requestAnimationFrame']) saved[k] = globalThis[k];
    savedStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    globalThis.addEventListener = () => {};
    globalThis.CSS = { escape: (s) => s };
    globalThis.requestAnimationFrame = (fn) => fn();
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123', player: { id: 1, name: 'Ada' } };
    globalThis.fetch = async (url, init = {}) => {
      const method = init.method || 'GET';
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      let out;
      if (method === 'GET' && path === 'groups') {
        fetches += 1;
        out = site.answer();
      } else if (method === 'PUT' && path === 'groups/chats') {
        // Groups::keepChats: stored as checked.
        const b = JSON.parse(init.body);
        site.chats = { channels: b.channels || [], muted: b.muted || [], closed: b.closed || [], quiet: b.quiet || [] };
        site.puts.push(structuredClone(site.chats));
        out = { chats: site.chats };
      } else if (method === 'POST' && /^groups\/\d+\/members$/.test(path)) {
        const id = Number(path.split('/')[1]);
        site.groups.push(GROUP(id, 'Nine Lives'));
        site.invites = site.invites.filter((g) => g.id !== id);
        out = { ...site.answer(), joined: id };
      } else throw new Error(`unexpected ${method} ${path}`);
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
    delete globalThis.localStorage;
    if (savedStorage) Object.defineProperty(globalThis, 'localStorage', savedStorage);
  });

  it('the first list takes this browser\'s chats up to the site, once, the group\'s chat quiet (calls1203)', async () => {
    // The computer: Live Help and the Trade Channel open, as this browser remembered them; the group's chat never opened.
    await boot(A, memoryStore({ 'groddle-chats:1': JSON.stringify({ open: ['help', 'trade'], tab: 'street', intro: { help: true, trade: true } }) }));
    await wait();
    // calls1203 (Austin 2026-12-02): no saved list yet, so the group chats start closed but joined (quiet).
    assert.deepEqual(site.puts, [{ channels: ['help', 'trade'], muted: [], closed: [], quiet: [12] }], 'stored for the character, once');
    assert.deepEqual([...A.g.chats.keys()].sort(), ['group:12', 'help', 'trade'], 'Zebra Club\'s chat is joined');
    assert.ok(!A.drawer.chatList().flatMap((x) => x.rows).some((r) => r.id === 'group:12'), 'and not shown');
    A.client.msg(status());
    assert.deepEqual(A.client.take('channel_join').map((m) => m.channel).sort(), ['group:12', 'help', 'trade']);
  });

  it('the phone (another browser, nothing remembered) shows the same chats and sends nothing up', async () => {
    await boot(B, memoryStore());
    assert.deepEqual([...B.g.chats.keys()].sort(), ['group:12', 'help', 'trade']);
    assert.equal(site.puts.length, 1, 'the site\'s list wins: this browser\'s is not taken');
    B.client.msg(status());
    assert.deepEqual(B.client.take('channel_join').map((m) => m.channel).sort(), ['group:12', 'help', 'trade']);
  });

  it('what the phone closes and mutes, the computer shows when it plays there again', async () => {
    use(B.store);
    B.g.closeChat('trade');
    B.g.closeChat('group:12');
    assert.equal(B.g.mute('help', true), true);
    await wait();
    assert.deepEqual(site.chats, { channels: ['help'], muted: ['help'], closed: [12], quiet: [] });
    assert.deepEqual(B.client.take('channel_leave').map((m) => m.channel).sort(), ['group:12', 'trade']);
    assert.equal(B.client.take('channel_leave').length, 0);
    // The computer was replaced by the phone; Play here: a new connection asks the site again.
    use(A.store);
    const before = fetches;
    const puts = site.puts.length;
    A.client.take('channel_leave');
    A.client.emit('state', { state: 'replaced' });
    A.client.emit('hello', { id: 1 });
    await wait();
    assert.equal(fetches, before + 1);
    assert.deepEqual([...A.g.chats.keys()], ['help']);
    assert.deepEqual(A.client.take('channel_leave').map((m) => m.channel).sort(), ['group:12', 'trade']);
    assert.equal(A.engine.data.groupsMuted, 'help');
    assert.equal(site.puts.length, puts, 'the computer took the list, it did not send its own back');
  });

  it('a muted chat stays joined and keeps its lines and count, quietly; Unmute brings the count back', async () => {
    use(A.store);
    A.client.msg(status());
    for (const m of A.client.take('channel_join')) A.client.msg({ t: 'channel_joined', channel: m.channel, history: [] });
    A.drawer.select('local');
    A.client.msg({ t: 'channel_said', channel: 'help', id: 2, name: 'Bo', text: 'how do I fish?', at: 10, lid: 5 });
    assert.equal(A.g.chats.get('help').unread, 1);
    assert.equal(A.drawer.lines('help').at(-1).text, 'how do I fish?', 'the line is kept');
    assert.equal(A.drawer.unread('chats'), 0, 'not counted on the Chats button');
    const row = A.drawer.chatList().flatMap((s) => s.rows).find((r) => r.id === 'help');
    assert.deepEqual([row.unread, row.muted, row.note], [1, true, 'Muted'], 'its own row shows its count, quietly');
    assert.equal(A.client.take('channel_leave').length, 0, 'still joined');
    A.drawer.open();
    A.drawer.select('help');
    const muteBtn = A.doc.body.querySelector('[data-groups-mute="help"]');
    assert.equal(muteBtn?.textContent, 'Unmute', 'the chat\'s head says Unmute');
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'true');
    A.drawer.select('local');
    A.drawer.close();
    assert.equal(A.g.mute('help', false), true);
    await wait();
    A.client.msg({ t: 'channel_said', channel: 'help', id: 2, name: 'Bo', text: 'anyone?', at: 11, lid: 6 });
    assert.equal(A.drawer.unread('chats'), 1, 'unmuted: counted again');
    assert.deepEqual(site.chats.muted, []);
  });

  it('joining a group opens its chat by itself; a group chat closed stays closed', async () => {
    use(A.store);
    site.invites = [{ ...GROUP(9, 'Nine Lives'), invitedBy: { id: 2, name: 'Bo' } }];
    await A.g.join(9);
    assert.ok(A.g.chats.has('group:9'), 'Nine Lives\' chat opened');
    assert.ok(!A.g.chats.has('group:12'), 'Zebra Club stays closed, as the phone left it');
  });

  it('an invitation shows at once: the list, a card, an Activity line and a count on the Menu button', async () => {
    use(A.store);
    assert.equal(A.more.querySelector('[data-groups-invites-count]').hidden, true, 'no invitations: no count');
    site.invites = [{ ...GROUP(15, 'Quiet Ones'), mode: 'private', invitedBy: { id: 2, name: 'Bo' } }];
    const before = fetches;
    A.events.length = 0;
    A.client.msg({ t: 'group_invited', group: 15, name: 'Quiet Ones', by: 'Bo' });
    await wait();
    // hallux: the harness's prompt answers See invitation at once, which opens the window (its own list and Find).
    assert.ok(fetches >= before + 1, 'the list again, at once (not in 30 minutes)');
    const text = 'Bo invited you to Quiet Ones. Join it from Menu, Groups.';
    // hallux: the toast became a card that waits (engine.prompt, See invitation); the harness's prompt answers it.
    assert.deepEqual(A.events, [`activity:${text}`]);
    const count = A.more.querySelector('[data-groups-invites-count]');
    assert.equal(count.hidden, false);
    assert.equal(count.textContent, '1');
    assert.equal(A.more.getAttribute('aria-label'), 'Menu, 1 group invitation waiting');
    assert.equal(A.engine.data.groupsInvites, '1');
    // Declined or joined elsewhere: the count goes.
    site.invites = [];
    await A.g.refresh();
    assert.equal(count.hidden, true);
    assert.equal(A.more.getAttribute('aria-label'), 'Menu');
  });
});

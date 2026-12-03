/**
 * #910 (iPhone): open chats (Live Help, Trade, Greeters, a group) after a phone sleeps and wakes.
 * - A wake-up whose groups-list fetch fails left every chat looking open while the server had none
 *   of them, and nothing tried again for 30 minutes: now the token in hand is watched again while
 *   the server still takes it, the fetch is retried (backoff, and when the page shows again), and a
 *   chat not open on this connection says Reconnecting.
 * - Lines said while away came back in the chat's history with no unread count: lines newer than the
 *   last one held now count as new (also across a reload, from this browser's memory).
 * - A list that once came back without a channel (Greeters while barred, Trade before the save
 *   lands) forgot it for good: it stays remembered now and opens again when a list allows it.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { FakeEl, memoryStore, page } from './social-fake-dom.js';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=5213abe7';
import { createNotifier } from '../public/js/notify.js?v=c9d79ec5';
import * as groups from '../public/js/groups.js?v=359d48f4';

const ANSWER = {
  max: 20,
  count: 1,
  groups: [{ id: 12, name: 'Zebra Club', description: '', mode: 'public', members: 3, role: 'member' }],
  invites: [],
  channels: { global: true, help: 'help', trade: true, greeters: true, silenced: [] },
  watch: { token: 'gtok.sig', expiresIn: 3600 },
};
const ALL = ['help', 'trade', 'greeters', 'group:12'];
const STATUS = { t: 'groups_status', groups: [12], channels: ['global', 'help', 'trade', 'greeters'], open: [] };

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
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const realSetTimeout = globalThis.setTimeout;

describe('#910: chats kept open through a phone sleeping and waking', () => {
  const saved = {};
  let savedStorage;
  let store;
  let fetchFails = 0;
  let fetches = 0;
  let n = 0;
  /** Timers of a second or more the feature starts (the retry, the memory write), run by hand. */
  let later = [];

  async function boot() {
    const t = page();
    const menu = new FakeEl('div');
    menu.id = 'more-list';
    t.doc.body.append(menu);
    globalThis.document = t.doc;
    let drawer = null;
    const notifier = createNotifier({ onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: t.game, dock: t.dock, notifier, mode: 'online', storage: store, width: () => 402, streetName: () => 'Your Home Street' });
    const client = fakeClient();
    const engine = {
      mode: 'multiplayer', started: true, social: drawer, pc: { level: 20, imaginationUpgrades: ['trade_channel'] },
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      setData: (k, v) => { engine.data[k] = v; }, data: {}, toast: () => {}, prompt: (p) => { p.onChoice?.(true); return 'uid'; },
      chatLine: (name, text) => drawer.localLine(name, text),
    };
    n += 1;
    const { groupsFeature } = await import(`../public/js/features/groups-feature.js?fresh=c910-${n}`);
    groupsFeature.onTick(16, 0, engine);
    await wait(5);
    return { client, engine, drawer, doc: t.doc, g: globalThis.groddleGroups };
  }

  /** Every chat the server opened, with its history. */
  function joinAll(client, history = {}) {
    for (const m of client.take('channel_join')) client.msg({ t: 'channel_joined', channel: m.channel, history: history[m.channel] || [] });
  }

  const rowNote = (drawer, id) => drawer.chatList().flatMap((s) => s.rows).find((r) => r.id === id)?.note;

  before(() => {
    for (const k of ['document', 'fetch', 'addEventListener', 'groddleGroups', 'groddleSocial', 'GRODDLE_MP_BOOT', 'CSS', 'requestAnimationFrame', 'setTimeout']) saved[k] = globalThis[k];
    savedStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    globalThis.addEventListener = () => {};
    globalThis.CSS = { escape: (s) => s };
    globalThis.requestAnimationFrame = (fn) => fn();
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123', player: { id: 1, name: 'Ada' } };
    globalThis.setTimeout = (fn, ms, ...rest) => {
      if (Number(ms) >= 1000 && Number(ms) <= 60 * 1000) {
        const timer = { fn, ms, unref() { return this; } };
        later.push(timer);
        return timer;
      }
      return realSetTimeout(fn, ms, ...rest);
    };
    store = memoryStore({ 'groddle-chats:1': JSON.stringify({ open: ALL, tab: 'street', intro: { help: true, trade: true } }) });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: store });
    globalThis.fetch = async () => {
      fetches += 1;
      if (fetchFails > 0) {
        fetchFails -= 1;
        throw new TypeError('Load failed');
      }
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => structuredClone(ANSWER) };
    };
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
    delete globalThis.localStorage;
    if (savedStorage) Object.defineProperty(globalThis, 'localStorage', savedStorage);
  });
  const reset = () => store.setItem('groddle-chats:1', JSON.stringify({ open: ALL, tab: 'street', intro: { help: true, trade: true } }));

  it('retries a failed ask quickly, doubling up to a minute', () => {
    const { retryDelay } = groups;
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 40].map(retryDelay), [2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000]);
  });

  it('counts only lines newer than the last one held, never notes or your own', () => {
    const { lineMark, newerThan } = groups;
    const lines = [{ id: 2, lid: 4, at: 10 }, { id: 2, lid: 6, at: 12 }, { id: 1, lid: 7, at: 13 }, { note: true, text: 'Welcome' }, { id: 3, lid: 8, at: 14 }];
    assert.equal(newerThan(lines, null, 1), 0, 'a chat never seen: its history is not news');
    assert.equal(newerThan(lines, { lid: 5, at: 11 }, 1), 2);
    assert.equal(newerThan(lines.map(({ lid, ...l }) => l), { lid: 0, at: 12 }, 1), 1, 'by time when lines have no id');
    assert.deepEqual(lineMark(lines), { lid: 8, at: 14 });
    assert.deepEqual(lineMark([], { lid: 3, at: 9 }), { lid: 3, at: 9 });
    assert.equal(lineMark([{ note: true }]), null);
  });

  it('a reload (or a game update) rejoins every chat remembered on this browser', async () => {
    reset();
    const { client, g } = await boot();
    client.msg(STATUS);
    assert.deepEqual(client.take('channel_join').map((m) => m.channel).sort(), [...ALL].sort());
    assert.deepEqual([...g.chats.keys()].sort(), [...ALL].sort());
  });

  it('a reconnect with a fresh token rejoins them', async () => {
    reset();
    const { client } = await boot();
    client.msg(STATUS);
    client.take('channel_join');
    client.take('groups_watch');
    client.emit('hello', { id: 1 });
    assert.equal(client.take('groups_watch').length, 1);
    client.msg(STATUS);
    assert.deepEqual(client.take('channel_join').map((m) => m.channel).sort(), [...ALL].sort());
  });

  it('a wake-up whose groups fetch fails watches with the token in hand, says Reconnecting, and asks again', async () => {
    reset();
    const { client, g, engine, drawer, doc } = await boot();
    client.msg(STATUS);
    joinAll(client);
    client.take('groups_watch');
    assert.equal(rowNote(drawer, 'help'), 'Everyone', 'open: the usual note');
    // The phone sleeps: the socket drops.
    client.state = 'offline';
    client.emit('state', { state: 'offline' });
    assert.equal(rowNote(drawer, 'help'), 'Reconnecting', 'not open on any connection now');
    // It wakes 31 minutes later: the token is past its refresh but still good on the server (an hour).
    const realNow = Date.now;
    Date.now = () => realNow() + 31 * 60 * 1000;
    fetchFails = 2;
    later = [];
    const before = fetches;
    try {
      client.state = 'online';
      client.emit('hello', { id: 1 });
      assert.deepEqual(client.take('groups_watch'), [{ t: 'groups_watch', token: 'gtok.sig' }], 'the token in hand, at once');
      await wait(20);
      assert.equal(fetches, before + 1, 'and a fresh list asked for');
      assert.deepEqual([...g.chats.keys()].sort(), [...ALL].sort());
      assert.equal(engine.data.groupsOpen, '', 'nothing open on this connection yet');
      for (const ch of ['help', 'trade', 'greeters', 'group:12']) assert.equal(rowNote(drawer, ch), 'Reconnecting', ch);
      // Saying something now says it was not heard, rather than sending it into nothing.
      g.sayIn('help', 'anyone there?');
      assert.equal(client.take('channel_say').length, 0);
      assert.match(drawer.lines('help').at(-1).text, /reconnecting/i);
      // The failed fetch is tried again soon (not in 30 minutes).
      const retry = later.find((t) => t.ms === 2000);
      assert.ok(retry, 'a retry in 2 s');
      later = [];
      retry.fn();
      await wait(20);
      assert.equal(fetches, before + 2, 'asked again');
      // The page shows again (the player unlocks the phone): asked again at once, and this one works.
      doc.hidden = false;
      for (const fn of doc.listeners.visibilitychange || []) fn();
      await wait(20);
      assert.equal(fetches, before + 3);
      assert.equal(fetchFails, 0);
    } finally {
      Date.now = realNow;
      fetchFails = 0;
    }
    assert.ok(client.take('groups_watch').length >= 1, 'the new list watched');
    client.msg(STATUS);
    assert.deepEqual([...new Set(client.take('channel_join').map((m) => m.channel))].sort(), [...ALL].sort());
    for (const ch of ALL) client.msg({ t: 'channel_joined', channel: ch, history: [] });
    assert.equal(engine.data.groupsOpen.split(',').sort().join(','), [...ALL].sort().join(','));
    assert.equal(rowNote(drawer, 'help'), 'Everyone');
    assert.equal(rowNote(drawer, 'group:12'), '3 members');
  });

  it('lines said while away count as new when the history comes back', async () => {
    reset();
    const { client, g, drawer } = await boot();
    client.msg(STATUS);
    joinAll(client, { help: [{ id: 2, name: 'Bo', text: 'hi', at: 100, lid: 5 }] });
    assert.equal(g.chats.get('help').unread, 0, 'a first join: its history is not news');
    assert.equal(drawer.unread('help'), 0);
    // Asleep: the socket drops, three lines are said (one of them yours, from the website), it wakes.
    client.emit('state', { state: 'offline' });
    client.emit('hello', { id: 1 });
    client.msg(STATUS);
    client.take('channel_join');
    client.msg({
      t: 'channel_joined',
      channel: 'help',
      history: [
        { id: 2, name: 'Bo', text: 'hi', at: 100, lid: 5 },
        { id: 3, name: 'Cy', text: 'how do I fish?', at: 200, lid: 6 },
        { id: 1, name: 'Ada', text: 'me too', at: 250, lid: 7 },
        { id: 2, name: 'Bo', text: 'with a rod', at: 300, lid: 8 },
      ],
    });
    assert.equal(g.chats.get('help').unread, 2);
    assert.equal(drawer.unread('help'), 2, 'the drawer row shows them');
    // A reload: the newest line held is remembered on this browser.
    g.closeChat('trade');
    const seen = JSON.parse(store.getItem('groddle-chats:1')).seen;
    assert.deepEqual(seen.help, [8, 300]);
    assert.equal(seen.trade, undefined, 'a closed chat forgets its mark');
    const again = await boot();
    again.client.msg(STATUS);
    again.client.take('channel_join');
    again.client.msg({ t: 'channel_joined', channel: 'help', history: [{ id: 2, name: 'Bo', text: 'with a rod', at: 300, lid: 8 }, { id: 4, name: 'Di', text: 'welcome back', at: 400, lid: 9 }] });
    assert.equal(again.g.chats.get('help').unread, 1);
    assert.equal(again.drawer.unread('help'), 1);
  });

  it('a list that once lacks a channel keeps it remembered and opens it again when allowed', async () => {
    reset();
    const { client, g } = await boot();
    // Greeters while barred: off the tabs (never shown as open), still remembered.
    client.msg({ ...STATUS, channels: ['global', 'help', 'trade'] });
    assert.ok(!g.chats.has('greeters'));
    assert.ok(!client.take('channel_join').some((m) => m.channel === 'greeters'));
    assert.ok(JSON.parse(store.getItem('groddle-chats:1')).open.includes('greeters'), 'kept in this browser\'s memory');
    for (const ch of ['help', 'trade', 'group:12']) client.msg({ t: 'channel_joined', channel: ch, history: [] });
    // Trade closed by the server (a list without it: the save with the upgrade not in yet): kept too.
    client.msg({ t: 'channel_left', channel: 'trade' });
    assert.ok(!g.chats.has('trade'));
    assert.ok(JSON.parse(store.getItem('groddle-chats:1')).open.includes('trade'));
    // The next list allows both: both open again.
    client.msg({ ...STATUS, open: ['help', 'group:12'] });
    assert.deepEqual(client.take('channel_join').map((m) => m.channel).sort(), ['greeters', 'trade']);
    assert.ok(g.chats.has('greeters') && g.chats.has('trade'));
    // A group the site's list no longer has (left on the website, removed) is gone for good.
    client.msg({ t: 'channel_left', channel: 'group:12' });
    assert.ok(!g.chats.has('group:12'));
    assert.ok(!JSON.parse(store.getItem('groddle-chats:1')).open.includes('group:12'));
    // Closing a channel forgets it.
    g.closeChat('greeters');
    assert.ok(!JSON.parse(store.getItem('groddle-chats:1')).open.includes('greeters'));
  });
});

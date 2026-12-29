/**
 * calls1203 (Austin 2026-12-02, card groupopen: "Start closed with unread counts"): with chats kept per
 * character on the site (groups1202), a character's first load opened every group's chat by itself, a
 * wall of chats for a player in many groups, and that first device's list became the saved one. Now a
 * character with no saved list starts with its group chats closed but still joined (quiet): none shows
 * until a member says something, then it shows with its unread count, and opening it clears the count
 * and keeps it open. A group chat this browser already had open stays open; the list still goes up from
 * that first load, the rest quiet. Global and the other channels are as before, and a character who
 * already has a saved list sees no change. Harness as tests/group-chats-kept.test.js.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { FakeEl, memoryStore, page } from './social-fake-dom.js';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=858b398e';
import { createNotifier } from '../public/js/notify.js?v=93a427f6';

const GROUP = (id, name) => ({ id, name, description: '', mode: 'public', members: 3, role: 'member' });
const site = {
  chats: null,
  groups: [GROUP(12, 'Zebra Club'), GROUP(14, 'Otters')],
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

describe('calls1203: group chats start closed for a character with no saved list', () => {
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
    const { groupsFeature } = await import(`../public/js/features/groups-feature.js?fresh=closed1203-${n}`);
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

  const rows = (who) => who.drawer.chatList().flatMap((x) => x.rows);

  it('the first load: group chats joined but not shown, the one this browser had open kept, the list stored with them quiet', async () => {
    await boot(A, memoryStore({ 'groddle-chats:1': JSON.stringify({ open: ['help', 'group:14'], tab: 'street', intro: { help: true } }) }));
    await wait();
    assert.deepEqual(site.puts, [{ channels: ['help'], muted: [], closed: [], quiet: [12] }], 'seeded once, Zebra Club quiet');
    assert.deepEqual([...A.g.chats.keys()].sort(), ['global', 'group:12', 'group:14', 'help'], 'Zebra Club is joined, so its lines come; and Global (#2012)');
    assert.deepEqual(rows(A).map((r) => r.id).sort(), ['group:14', 'help'], 'but its chat did not pop open');
    A.client.msg(status());
    assert.deepEqual(A.client.take('channel_join').map((m) => m.channel).sort(), ['global', 'group:12', 'group:14', 'help']);
    for (const ch of ['group:12', 'group:14', 'help']) A.client.msg({ t: 'channel_joined', channel: ch, history: [] });
    assert.ok(!rows(A).some((r) => r.id === 'group:12'), 'still out of sight with nothing new');
  });

  it('a line from another member: the closed group shows with its unread count', async () => {
    use(A.store);
    A.drawer.select('local');
    A.client.msg({ t: 'channel_said', channel: 'group:12', id: 2, name: 'Bo', text: 'zebras!', at: 10, lid: 3 });
    const row = rows(A).find((r) => r.id === 'group:12');
    assert.ok(row, 'Zebra Club shows in the chats list');
    assert.equal(row.unread, 1);
    assert.equal(row.last, 'Bo: zebras!');
    assert.equal(A.drawer.unread('chats'), 1, 'counted on the Chats button too');
    A.client.msg({ t: 'channel_said', channel: 'group:12', id: 2, name: 'Bo', text: 'anyone?', at: 11, lid: 4 });
    assert.equal(rows(A).find((r) => r.id === 'group:12').unread, 2);
    assert.deepEqual(A.drawer.lines('group:12').map((l) => l.text), ['zebras!', 'anyone?'], 'each line once');
  });

  it('opening it clears the count and keeps it open', async () => {
    use(A.store);
    A.drawer.open();
    A.drawer.select('group:12');
    await wait();
    assert.equal(A.g.chats.get('group:12').unread, 0);
    assert.equal(rows(A).find((r) => r.id === 'group:12')?.unread, 0);
    assert.deepEqual(site.chats.quiet, [], 'open from now on, for the character');
    A.drawer.select('local');
    A.drawer.close();
    assert.ok(rows(A).some((r) => r.id === 'group:12'), 'stays listed with nothing new');
  });

  it('another browser takes the saved list: the same chats, nothing sent up', async () => {
    const puts = site.puts.length;
    await boot(B, memoryStore());
    assert.deepEqual([...B.g.chats.keys()].sort(), ['group:12', 'group:14', 'help']);
    assert.equal(site.puts.length, puts);
  });

  it('a character who already has a saved list: unchanged, its group chats open by themselves', async () => {
    site.chats = { channels: ['global'], muted: [], closed: [] };
    site.puts.length = 0;
    const C = {};
    await boot(C, memoryStore());
    assert.deepEqual([...C.g.chats.keys()].sort(), ['global', 'group:12', 'group:14']);
    assert.deepEqual(rows(C).map((r) => r.id).sort(), ['group:12', 'group:14'], 'both groups shown, as before');
    assert.equal(site.puts.length, 0, 'the saved list is left as it is');
  });
});

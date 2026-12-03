/**
 * calls1203 (Austin 2026-12-02, card groupopen): with chats kept per character on the site (groups1202),
 * a character's first load opened every group's chat by itself, a wall of tabs for a player in many
 * groups, and that first device's list became the saved one. Now a character with no saved list starts
 * with its group chats closed (a group chat this browser already had open stays open); the list still
 * goes up from that first load, with them closed. Global and the other channels are as before, and a
 * character who already has a saved list sees no change. Harness as tests/group-chats-kept.test.js.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { FakeEl, memoryStore, page } from './social-fake-dom.js';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=5213abe7';
import { createNotifier } from '../public/js/notify.js?v=c9d79ec5';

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
        site.chats = { channels: b.channels || [], muted: b.muted || [], closed: b.closed || [] };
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

  it('the first load: group chats closed, the one this browser had open kept, the list stored with them closed', async () => {
    await boot(A, memoryStore({ 'groddle-chats:1': JSON.stringify({ open: ['help', 'group:14'], tab: 'street', intro: { help: true } }) }));
    await wait();
    assert.deepEqual([...A.g.chats.keys()].sort(), ['group:14', 'help'], 'Zebra Club did not pop open; Otters, open here before, stayed');
    assert.deepEqual(site.puts, [{ channels: ['help'], muted: [], closed: [12] }], 'seeded once, Zebra Club closed');
    A.client.msg(status());
    assert.deepEqual(A.client.take('channel_join').map((m) => m.channel).sort(), ['group:14', 'help']);
  });

  it('an open group chat still counts its unread lines', async () => {
    use(A.store);
    A.client.msg({ t: 'channel_joined', channel: 'group:14', history: [] });
    A.drawer.select('local');
    A.client.msg({ t: 'channel_said', channel: 'group:14', id: 2, name: 'Bo', text: 'otters!', at: 10, lid: 3 });
    assert.equal(A.g.chats.get('group:14').unread, 1);
  });

  it('another browser takes the saved list: the same chats, nothing sent up', async () => {
    await boot(B, memoryStore());
    assert.deepEqual([...B.g.chats.keys()].sort(), ['group:14', 'help']);
    assert.equal(site.puts.length, 1);
  });

  it('a character who already has a saved list: unchanged, its group chats open by themselves', async () => {
    site.chats = { channels: ['global'], muted: [], closed: [] };
    site.puts.length = 0;
    const C = {};
    await boot(C, memoryStore());
    assert.deepEqual([...C.g.chats.keys()].sort(), ['global', 'group:12', 'group:14']);
    assert.equal(site.puts.length, 0, 'the saved list is left as it is');
  });
});

/**
 * Groups and chat channels in multiplayer (register G326), the game side:
 * js/groups.js (the list, the tabs, the copy), the group calls in
 * js/minn-account.js, and js/features/groups-feature.js (off in solo, wired
 * before realtime, against a fake DOM and a fake realtime client). The
 * site's routes and tables are read from the site repo and the server's
 * messages from the server repo (both skip without them, tools/repos.mjs);
 * channels_test.go has the server's own rules.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CHANNELS,
  CHANNEL_INTRO,
  CHANNEL_WELCOME,
  DESCRIPTION_MAX,
  GROUPS_MAX,
  GROUP_TEXT,
  chatLabel,
  chatLine,
  chatPlaceholder,
  groupChannel,
  groupIdOf,
  groupNameProblem,
  knownChat,
  mayOpen,
  normalizeGroups,
  pushLine,
  readMemory,
  tabCommand,
  tabOrder,
  writeMemory,
} from '../public/js/groups.js?v=113bdaaf';
import { createMinnAccount } from '../public/js/minn-account.js?v=ae6da735';
import { groupsFeature } from '../public/js/features/groups-feature.js?v=fbeb58cd';
import { FEATURES } from '../public/js/features/index.js?v=a5ada2c9';
import { moreButtonAriaLabel } from '../public/js/ui/topbar.js?v=180203f7';
import { serverPath, sitePath, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const ANSWER = {
  max: 20,
  count: 2,
  groups: [
    { id: 12, name: 'Zebra Club', description: 'Stripes.', mode: 'public', members: 3, role: 'member' },
    { id: 7, name: 'apple pickers', description: '', mode: 'private', members: 1, role: 'admin' },
  ],
  invites: [{ id: 9, name: 'Nine', description: '', mode: 'private', members: 2, invitedBy: { id: 4, name: 'Di' } }],
  channels: { global: true, help: 'newbie', trade: false, silenced: [] },
  watch: { token: 'gtok.sig', expiresIn: 3600 },
};

describe('groups rules (js/groups.js)', () => {
  it('G1185: the input says who reads the line: everyone in Global, a channel\'s or group\'s own members elsewhere', () => {
    assert.equal(chatPlaceholder('global', 'Global Chat'), 'Say something to everyone in Global Chat');
    assert.equal(chatPlaceholder('help', 'Live Help'), 'Say something in Live Help');
    assert.equal(chatPlaceholder('group:12', 'Zebra Club'), 'Say something in Zebra Club');
    assert.notEqual(chatPlaceholder('global', 'Global Chat'), 'Chat in Global Chat');
    assert.match(read('public/js/features/party-feature.js'), /placeholder: 'Say something to your party'/);
  });

  it('reads the site\'s answer', () => {
    const list = normalizeGroups(ANSWER);
    assert.equal(list.max, GROUPS_MAX);
    assert.deepEqual(list.groups.map((g) => [g.id, g.mode, g.role]), [[12, 'public', 'member'], [7, 'private', 'admin']]);
    assert.deepEqual(list.invites.map((g) => [g.id, g.invitedBy.name]), [[9, 'Di']]);
    assert.deepEqual(list.channels, { global: true, help: 'newbie', trade: false, greeters: false, silenced: [] });
    assert.equal(list.token, 'gtok.sig');
    const odd = normalizeGroups({ groups: [{ id: 'x' }, { id: 3, mode: 'secret', role: 'king' }], invites: [{ id: 3 }], channels: { help: 'regular', silenced: ['chat', 'nope'] } });
    assert.deepEqual(odd.groups.map((g) => [g.id, g.mode, g.role]), [[3, 'public', 'member']]);
    assert.equal(odd.invites.length, 0, 'an invite to a group you are in is not shown');
    assert.equal(odd.channels.help, 'newbie');
    assert.deepEqual(odd.channels.silenced, ['chat']);
    assert.equal(odd.token, '');
  });

  it('names chats and orders the tabs as the original\'s contact list did', () => {
    const list = normalizeGroups(ANSWER);
    assert.equal(groupChannel(12), 'group:12');
    assert.equal(groupIdOf('group:12'), 12);
    for (const bad of ['group:0', 'group:012', 'group:', 'global', 'g12']) assert.equal(groupIdOf(bad), 0, bad);
    assert.ok(knownChat('help') && knownChat('group:3') && !knownChat('newbie') && !knownChat('street'));
    // Greeters (Austin 2026-11-28): the greeters' channel last, shown to greeters only.
    assert.deepEqual(CHANNELS.map((c) => c.label), ['Live Help', 'Global Chat', 'Trade Channel', 'Greeters']);
    assert.equal(chatLabel('group:7', list), 'apple pickers');
    assert.equal(chatLabel('global', list), 'Global Chat');
    // BaseContacts.as:163-177: Live Help, Global, Trade, then groups by name, case aside.
    assert.deepEqual(tabOrder(['group:12', 'trade', 'global', 'group:7', 'help'], list, { inParty: true }), ['street', 'party', 'help', 'global', 'trade', 'group:7', 'group:12']);
    assert.deepEqual(tabOrder([], list), ['street']);
  });

  it('says who may open what', () => {
    const list = normalizeGroups(ANSWER);
    assert.ok(mayOpen('global', list) && mayOpen('help', list) && mayOpen('group:12', list));
    assert.ok(!mayOpen('trade', list), 'the Trade Channel needs the upgrade (player.js:3404)');
    assert.ok(!mayOpen('group:9', list), 'an invitation is not membership');
    assert.ok(mayOpen('trade', normalizeGroups({ ...ANSWER, channels: { ...ANSWER.channels, trade: true } })));
    assert.ok(!mayOpen('global', null));
  });

  it('reads what is typed in a chat tab', () => {
    assert.deepEqual(tabCommand(' hi there '), { say: 'hi there' });
    assert.deepEqual(tabCommand('/who'), { who: true });
    assert.deepEqual(tabCommand('/WHO '), { who: true });
    assert.equal(tabCommand('/happy'), null, 'other commands are the game\'s');
    assert.equal(tabCommand('   '), null);
  });

  it('checks a group name as the site does', () => {
    assert.equal(groupNameProblem('The Order of the Lem'), '');
    assert.equal(groupNameProblem('ab'), groupNameProblem(''));
    assert.ok(groupNameProblem('x'.repeat(33)));
    assert.ok(groupNameProblem(' -nope'));
  });

  it('keeps lines and remembers the open chats per player', () => {
    const lines = [];
    for (let i = 0; i < 60; i++) pushLine(lines, { text: String(i) });
    assert.equal(lines.length, 50);
    assert.equal(lines[0].text, '10');
    assert.equal(chatLine({ id: 0, text: 'x' }), null);
    assert.deepEqual(chatLine({ id: 2, name: 'Bo', text: 'hi', at: 5 }), { id: 2, name: 'Bo', text: 'hi', at: 5, lid: 0, web: false, edited: 0, revisions: null });
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    assert.ok(writeMemory(storage, 5, { open: ['global', 'group:3', 'bogus', 'global'], tab: 'group:3', intro: { help: true } }));
    assert.deepEqual(readMemory(storage, 5), { open: ['global', 'group:3'], tab: 'group:3', intro: { help: true }, seen: {}, muted: [], closed: [] });
    assert.deepEqual(readMemory(storage, 6), { open: [], tab: 'street', intro: {}, seen: {}, muted: [], closed: [] });
    // #910: the newest line held per chat, checked.
    assert.ok(writeMemory(storage, 5, { open: ['global'], tab: 'street', seen: { global: [41, 1700], bogus: [1, 1], help: ['x', -2], trade: 'no' } }));
    assert.deepEqual(readMemory(storage, 5).seen, { global: [41, 1700] });
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    assert.deepEqual(readMemory(broken, 5), { open: [], tab: 'street', intro: {}, seen: {}, muted: [], closed: [] });
    assert.equal(writeMemory(broken, 5, { open: [] }), false);
  });

  it('keeps the original\'s channel dialogs', () => {
    assert.equal(CHANNEL_INTRO.help.ok, 'OK! I will only use this for help!');
    assert.equal(CHANNEL_INTRO.trade.title, 'Hello! This is the Trade Channel!');
    for (const t of [...Object.values(CHANNEL_INTRO).flatMap((d) => Object.values(d)), ...Object.values(GROUP_TEXT).filter((v) => typeof v === 'string')]) assert.ok(!t.includes('—'), `no em-dashes: ${t}`);
  });
});

// —— minn-account group calls ——

function routedFetch(routes) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, ...init });
    const key = Object.keys(routes).find((k) => url.endsWith(k) && (!routes[k].method || routes[k].method === (init.method || 'GET')));
    const answer = key ? routes[key] : { status: 200, body: ANSWER };
    return { status: answer.status, ok: answer.status >= 200 && answer.status < 300, headers: { get: () => null }, json: async () => answer.body };
  };
  return { fn, calls };
}

describe('minn-account group calls', () => {
  const BASE = 'https://groddle.localhost/';
  it('calls the routes with the nonce', async () => {
    const { fn, calls } = routedFetch({ 'groups/search?q=zeb%20ra': { status: 200, body: { q: 'zeb ra', groups: [] } } });
    const a = createMinnAccount({ baseUri: BASE, fetch: fn, nonce: 'abcdef0123' });
    assert.equal((await a.groups()).max, 20);
    await a.searchGroups('zeb ra');
    await a.group(12);
    await a.createGroup({ name: 'Zebra Club', description: 'Stripes.', mode: 'private' });
    await a.joinGroup('12');
    await a.leaveGroup(12);
    await a.inviteToGroup(7, '4');
    await a.declineGroupInvite(9);
    await a.editGroup('7', { description: 'Quests on Sundays.' });
    await a.editGroup('7', { name: 'Sunday Club', description: 'Quests on Sundays.' });
    await a.handOverGroup('7', '4');
    assert.deepEqual(calls.map((c) => [c.method || 'GET', c.url.replace(`${BASE}wp-json/groddle/v1/`, ''), c.body ?? null, c.headers['X-WP-Nonce']]), [
      ['GET', 'groups', null, 'abcdef0123'],
      ['GET', 'groups/search?q=zeb%20ra', null, 'abcdef0123'],
      ['GET', 'groups/12', null, 'abcdef0123'],
      ['POST', 'groups', '{"name":"Zebra Club","description":"Stripes.","mode":"private"}', 'abcdef0123'],
      ['POST', 'groups/12/members', null, 'abcdef0123'],
      ['DELETE', 'groups/12/members', null, 'abcdef0123'],
      ['POST', 'groups/7/invites', '{"id":4}', 'abcdef0123'],
      ['DELETE', 'groups/9/invites', null, 'abcdef0123'],
      ['PUT', 'groups/7', '{"description":"Quests on Sundays."}', 'abcdef0123'],
      ['PUT', 'groups/7', '{"name":"Sunday Club","description":"Quests on Sundays."}', 'abcdef0123'],
      ['PUT', 'groups/7/members/4', '{"role":"admin"}', 'abcdef0123'],
    ]);
  });

  it('throws the site\'s refusal with its words', async () => {
    const { fn } = routedFetch({ 'groups/3/members': { status: 400, method: 'POST', body: { code: 'groddle_group_limit', message: GROUP_TEXT.limit(20) } } });
    const a = createMinnAccount({ baseUri: BASE, fetch: fn, nonce: 'abcdef0123' });
    await assert.rejects(a.joinGroup(3), (err) => err.status === 400 && err.code === 'groddle_group_limit' && err.message === GROUP_TEXT.limit(20));
  });
});

// —— The feature ——

class FakeEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.attrs = {};
    this.dataset = {};
    this.listeners = {};
    this.hidden = false;
    this.textContent = '';
    this.disabled = false;
    this.value = '';
    this.placeholder = '';
    this.id = '';
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'hidden') this.hidden = true;
    if (k === 'id') this.id = String(v);
    if (k === 'placeholder') this.placeholder = String(v);
    if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
  }
  append(...kids) { for (const k of kids) { if (k && typeof k === 'object') k.parentElement = this; } this.children.push(...kids); }
  insertBefore(kid, ref) { kid.parentElement = this; const i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, kid); }
  replaceChildren(...kids) { this.children = kids; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  click() { this.fire('click'); }
  focus() {}
  fire(type, e = {}) { for (const fn of this.listeners[type] || []) fn({ preventDefault() {}, stopPropagation() {}, target: this, ...e }); }
  all() { return [this, ...this.children.flatMap((c) => (c instanceof FakeEl ? c.all() : []))]; }
  find(attr, value) { return this.all().find((n) => attr in n.attrs && (value === undefined || n.attrs[attr] === String(value))); }
  findAll(attr) { return this.all().filter((n) => attr in n.attrs); }
  text() { return this.all().map((n) => n.textContent).concat(this.all().flatMap((n) => n.children.filter((c) => c && c.text).map((c) => c.text))).join(' '); }
}

function fakeClient() {
  const listeners = new Map();
  const sent = [];
  return {
    state: 'online',
    me: { id: 1, name: 'Ada' },
    players: [{ id: 6, name: 'Fi' }],
    sent,
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    emit(type, payload) { for (const fn of listeners.get(type) || []) fn(payload); },
    msg(m) { this.emit(`msg:${m.t}`, m); },
    send(kind, payload = {}) { sent.push({ t: kind, ...payload }); return this.state === 'online'; },
    take(kind) { const out = sent.filter((m) => m.t === kind); for (const m of out) sent.splice(sent.indexOf(m), 1); return out; },
  };
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
/**
 * SOCIALUI (Austin 2026-11-30): Members, Edit and Leave group are in a group row's ... menu (the People
 * window, js/ui/social-window.js): open it, then the item.
 */
const viaMore = (shade, id, hook) => {
  shade.find('data-group-more', id).click();
  return shade.find(hook, id);
};

describe('groups feature (js/features/groups-feature.js)', () => {
  const saved = {};
  let savedStorage;
  let client;
  let engine;
  let dock;
  let form;
  let input;
  let menu;
  let answer;
  const events = [];
  const store = new Map();
  /** groupadmin: answers a test sets for one route ('METHOD path' -> (init) => body). */
  const routes = new Map();

  before(() => {
    for (const k of ['document', 'fetch', 'groddleGroups', 'groddleBuddies', 'GRODDLE_MP_BOOT']) saved[k] = globalThis[k];
    // Node's own localStorage is a getter that warns when read without a file: keep its descriptor, not its value.
    savedStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const body = new FakeEl('body');
    menu = new FakeEl('div');
    dock = new FakeEl('section');
    form = new FakeEl('form');
    input = new FakeEl('input');
    input.placeholder = 'Chat with this street (press /)';
    dock.append(form);
    form.append(input);
    const byId = { 'more-list': menu, 'local-chat-dock': dock, 'local-chat-form': form, 'local-chat-input': input };
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: (id) => byId[id] || null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123', player: { id: 1, name: 'Ada' } };
    // Remembered from last time: Global Chat open and in front, and a group no longer joined.
    store.set('groddle-chats:1', JSON.stringify({ open: ['global', 'group:99'], tab: 'global', intro: {} }));
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } });
    globalThis.groddleBuddies = { list: { buddies: [{ id: 4, name: 'Di' }] } };
    answer = structuredClone(ANSWER);
    globalThis.fetch = async (url, init = {}) => {
      const method = init.method || 'GET';
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      events.push(`fetch:${method} ${path}`);
      if (routes.has(`${method} ${path}`)) return { status: 200, ok: true, headers: { get: () => null }, json: async () => routes.get(`${method} ${path}`)(init) };
      let out = answer;
      if (method === 'DELETE' && path === 'groups/12/members') {
        answer.groups = answer.groups.filter((g) => g.id !== 12);
        answer.watch = { token: 'gtok2.sig', expiresIn: 3600 };
      }
      if (method === 'POST' && path === 'groups') out = { status: 400, body: { code: 'groddle_group_limit', message: GROUP_TEXT.limit(20) } };
      if (method === 'PUT' && path === 'groups/7') {
        // #698: the site answers as show() does (Groups::edit).
        const sent = JSON.parse(init.body);
        events.push(`body:${init.body}`);
        const g = answer.groups.find((x) => x.id === 7);
        // G1300: a name another group has is the site's 409, with its words.
        if (sent.name === 'Zebra Club') return { status: 409, ok: false, headers: { get: () => null }, json: async () => ({ code: 'groddle_group_taken', message: 'There is already a group with that name. Try another.', data: { fields: { name: 'There is already a group with that name. Try another.' } } }) };
        if (sent.name !== undefined) g.name = sent.name;
        g.description = sent.description;
        out = { ...g, member: true, invited: false, people: [{ id: 1, name: 'Ada', role: 'admin' }] };
        delete out.role;
      }
      if (method === 'PUT' && path === 'groups/12') out = { status: 403, body: { code: 'groddle_group_not_admin', message: 'Only the group\'s administrator can change it.' } };
      if (out.status) return { status: out.status, ok: false, headers: { get: () => null }, json: async () => out.body };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    client = fakeClient();
    engine = {
      mode: 'multiplayer',
      started: true,
      pc: { level: 4, imaginationUpgrades: [] },
      query: (hook, id) => (hook === 'realtimeClient' ? client : hook === 'realtimeHidden' ? (id === 3 ? true : null) : null),
      setData: (k, v) => { engine.data[k] = v; },
      data: {},
      toast: (t) => events.push(`toast:${t}`),
      prompt: (p) => { events.push(`prompt:${p.title || ''}|${p.text}`); p.onChoice?.(true); },
    };
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
    delete globalThis.localStorage;
    if (savedStorage) Object.defineProperty(globalThis, 'localStorage', savedStorage);
  });

  it('does nothing in solo', () => {
    groupsFeature.onTick(16, 0, { mode: 'solo', started: true, query: () => client });
    assert.equal(globalThis.groddleGroups, undefined);
    assert.equal(client.sent.length, 0);
  });

  it('is wired before realtime, after buddies and profiles', () => {
    const ids = FEATURES.map((f) => f.id);
    assert.ok(ids.indexOf('groups') > ids.indexOf('buddies'));
    assert.ok(ids.indexOf('groups') > ids.indexOf('profiles'));
    assert.ok(ids.indexOf('groups') < ids.indexOf('realtime'));
    assert.equal(ids.indexOf('street-objects') + 1, ids.indexOf('realtime'), 'street objects stays just before realtime');
    assert.match(read('public/js/features/index.js'), /groups-feature\.js\?v=[0-9a-f]{8}'/);
  });

  it('loads the list, sends the signed list, and opens the chats remembered', async () => {
    groupsFeature.onTick(16, 0, engine);
    await wait(5);
    const s = globalThis.groddleGroups;
    assert.ok(s);
    assert.deepEqual(client.take('groups_watch'), [{ t: 'groups_watch', token: 'gtok.sig' }]);
    assert.equal(engine.data.groupsCount, '2');
    const groupsBtn = menu.find('id', 'groups-btn');
    const menuCount = groupsBtn.find('data-groups-menu-count');
    assert.ok(menuCount, 'groups-btn carries a .menu-row-count pill badge (#1406)');
    assert.equal(menuCount.attrs.class, 'menu-row-count');
    assert.equal(menuCount.hidden, false);
    assert.equal(menuCount.textContent, '1');
    assert.equal(groupsBtn.attrs['aria-label'], 'Groups, 1 group invitation waiting');
    // The server's word: the chats are opened on this socket, a group no longer in the list is dropped.
    client.msg({ t: 'groups_status', groups: [7, 12], channels: ['global', 'help'], newbie: true, open: [] });
    assert.deepEqual(client.take('channel_join'), [{ t: 'channel_join', channel: 'global' }]);
    assert.deepEqual([...s.chats.keys()], ['global']);
    client.msg({ t: 'channel_joined', channel: 'global', history: [{ id: 2, name: 'Bo', text: 'hello', at: 1 }, { id: 3, name: 'Cy', text: 'blocked words', at: 2 }] });
    assert.equal(s.tab, 'global');
    assert.deepEqual(s.chats.get('global').lines.map((l) => l.text), ['hello'], 'a blocked player\'s lines are dropped (RightSideManager.as:218-223)');
    const tabs = dock.find('data-groups-tabs');
    assert.deepEqual(tabs.findAll('data-groups-tab').map((t) => t.attrs['data-groups-tab']), ['street', 'global']);
    assert.equal(dock.find('data-groups-box').hidden, false);
    assert.equal(input.placeholder, 'Say something to everyone in Global Chat');
  });

  it('sends what is typed in a chat tab there, and leaves the rest to the game', () => {
    const s = globalThis.groddleGroups;
    assert.equal(s.submit('anyone selling beans?'), true);
    assert.deepEqual(client.take('channel_say'), [{ t: 'channel_say', channel: 'global', text: 'anyone selling beans?' }]);
    assert.equal(input.value, '');
    assert.equal(s.submit('/who'), true);
    assert.deepEqual(client.take('channel_who'), [{ t: 'channel_who', channel: 'global' }]);
    assert.equal(s.submit('/happy'), false, 'an emote is still the game\'s');
    s.setTab('street');
    assert.equal(s.submit('hi street'), false);
    assert.equal(client.take('channel_say').length, 0);
    assert.equal(input.placeholder, 'Chat with this street (press /)');
  });

  it('counts new lines on a tab not in front, and drops a blocked player\'s', () => {
    const s = globalThis.groddleGroups;
    client.msg({ t: 'channel_said', channel: 'global', id: 2, name: 'Bo', text: 'beans here', at: 3 });
    client.msg({ t: 'channel_said', channel: 'global', id: 3, name: 'Cy', text: 'spam', at: 4 });
    client.msg({ t: 'channel_said', channel: 'global', id: 1, name: 'Ada', text: 'mine', at: 5 });
    assert.equal(engine.data.groupsUnread, 'global:1');
    assert.equal(engine.data.groupsLastSaid, 'global|Ada|mine');
    const tab = dock.find('data-groups-tab', 'global');
    assert.match(dock.find('data-groups-tabs').text(), /Global Chat/);
    assert.ok(tab.children.some((c) => c.attrs?.class === 'grp-unread' && c.textContent === '1'));
    s.setTab('global');
    assert.equal(engine.data.groupsUnread, '');
    assert.deepEqual(s.chats.get('global').lines.map((l) => l.text), ['hello', 'beans here', 'mine']);
    // #910: with the newest line held (lid, at), so lines said while away count as new next time.
    assert.deepEqual(JSON.parse(store.get('groddle-chats:1')), { open: ['global'], tab: 'global', intro: {}, seen: { global: [0, 5] } });
  });

  it('opens Live Help with the original\'s dialog, and refuses the Trade Channel without the upgrade', async () => {
    const s = globalThis.groddleGroups;
    events.length = 0;
    await s.openChat('help');
    assert.ok(events.includes(`prompt:${CHANNEL_INTRO.help.title}|${CHANNEL_INTRO.help.body}`));
    assert.deepEqual(client.take('channel_join'), [{ t: 'channel_join', channel: 'help' }]);
    assert.equal(s.tab, 'help');
    assert.equal(JSON.parse(store.get('groddle-chats:1')).intro.help, true);
    // CMDHELP: each join ends Live Help's history with its welcome, a note only you see.
    client.msg({ t: 'channel_joined', channel: 'help', history: [{ id: 2, name: 'Bo', text: 'how do I get home?', at: 1 }] });
    assert.deepEqual(s.chats.get('help').lines.at(-1), { note: true, text: CHANNEL_WELCOME.help });
    assert.match(CHANNEL_WELCOME.help, /Type \/ in chat for commands\.$/);
    assert.equal(client.take('channel_say').length, 0, 'the welcome is never sent');
    events.length = 0;
    await s.openChat('trade', { intro: false });
    assert.ok(events.includes(`toast:${GROUP_TEXT.needsTrade}`));
    assert.equal(client.take('channel_join').length, 0);
  });

  it('opens a group\'s chat, hears its notes, and closes it on leaving the group', async () => {
    const s = globalThis.groddleGroups;
    await s.openChat(groupChannel(12));
    assert.deepEqual(client.take('channel_join'), [{ t: 'channel_join', channel: 'group:12' }]);
    client.msg({ t: 'channel_joined', channel: 'group:12', history: [] });
    client.msg({ t: 'channel_note', channel: 'group:12', text: 'Bo is here' });
    assert.deepEqual(s.chats.get('group:12').lines, [{ note: true, text: 'Bo is here' }]);
    assert.deepEqual(dock.find('data-groups-tabs').findAll('data-groups-tab').map((t) => t.attrs['data-groups-tab']), ['street', 'help', 'global', 'group:12']);
    events.length = 0;
    await s.leave(normalizeGroups(answer).groups.find((g) => g.id === 12));
    assert.ok(events.includes('fetch:DELETE groups/12/members'));
    assert.deepEqual(client.take('groups_watch'), [{ t: 'groups_watch', token: 'gtok2.sig' }], 'a fresh list after leaving');
    assert.ok(!s.chats.has('group:12'));
    assert.equal(s.tab, 'street');
    // The server's channel_left (from the new list) changes nothing more.
    client.msg({ t: 'channel_left', channel: 'group:12' });
    assert.ok(!s.chats.has('group:12'));
  });

  it('shows the Party tab while in a party and sends what is typed there as /p', () => {
    const s = globalThis.groddleGroups;
    client.msg({ t: 'party', party: { members: [] } });
    assert.ok(dock.find('data-groups-tab', 'party'));
    s.setTab('party');
    assert.equal(s.submit('to the party'), false, 'the game sends it, as /p');
    assert.equal(input.value, '/p to the party');
    client.msg({ t: 'party', party: null });
    assert.equal(s.tab, 'street');
    assert.equal(dock.find('data-groups-tab', 'party'), undefined);
  });

  it('draws the panel: channels, groups, invitations, find and make, and says the site\'s refusals', async () => {
    const s = globalThis.groddleGroups;
    s.openPanel();
    await wait(5);
    const panel = document.body.children.find((c) => c.attrs?.id === 'people-shade');
    assert.equal(panel.hidden, false);
    assert.ok(panel.find('data-channel-open', 'trade') && panel.find('data-channel-close', 'help'));
    assert.match(panel.text(), /The newbie channel, until level 11/);
    assert.ok(panel.find('data-group-chat', '7'));
    assert.equal(panel.find('data-group-leave', '7'), undefined, 'Leave is not on the row');
    assert.ok(viaMore(panel, '7', 'data-group-leave'), 'Leave group is in the row\'s ... menu');
    panel.find('data-group-more', '7').click();
    assert.ok(panel.find('data-group-accept', '9'), 'the invitation to Nine');
    const allNodes = panel.all();
    const invIdx = allNodes.indexOf(panel.find('data-groups-invites'));
    const chanIdx = allNodes.indexOf(panel.find('data-groups-channels'));
    const mineIdx = allNodes.indexOf(panel.find('data-groups-mine'));
    assert.ok(invIdx >= 0 && chanIdx > invIdx && mineIdx > invIdx, 'Invitations render at the top of the Groups panel above Chat channels and Your groups (#1406)');
    assert.ok(panel.find('data-groups-make'));
    assert.match(panel.text(), /Your groups/);
    assert.match(panel.text(), /1 of 20/);
    events.length = 0;
    await s.create({ name: 'Zz', description: '', mode: 'public' });
    assert.match(panel.text(), /Group names are 3 to 32/);
    await s.create({ name: 'Twenty First', description: '', mode: 'public' });
    assert.ok(events.includes(`toast:${GROUP_TEXT.limit(20)}`));
    s.closePanel();
    assert.equal(engine.data.groupsPanel, 'closed');
  });

  it('#698: the administrator gets Edit, a form filled with the description, and Save changes the row', async () => {
    const s = globalThis.groddleGroups;
    answer.groups.push({ id: 12, name: 'Zebra Club', description: 'Stripes.', mode: 'public', members: 3, role: 'member' });
    answer.groups.find((g) => g.id === 7).description = 'Sunday nights.';
    s.openPanel();
    await wait(5);
    const shade = document.body.children.find((c) => c.attrs?.id === 'people-shade');
    assert.equal(viaMore(shade, '12', 'data-group-edit'), undefined, 'no Edit for a plain member (group.js:46-50: level 1 held the permissions)');
    shade.find('data-group-more', '12').click();
    assert.ok(viaMore(shade, '7', 'data-group-edit'), 'Edit on the group Ada runs');
    assert.equal(shade.find('data-group-edit-form'), undefined, 'the form waits for Edit');
    shade.find('data-group-edit', '7').click();
    const box = shade.find('data-group-edit-description', '7');
    assert.ok(box, 'the form opens under the row');
    assert.equal(box.tagName, 'TEXTAREA');
    assert.equal(box.value, 'Sunday nights.', 'filled with the words now');
    assert.equal(box.attrs.maxlength, String(DESCRIPTION_MAX), 'the Make a group form\'s limit');
    assert.match(shade.find('data-group-edit-form', '7').text(), /Description/);
    const nameBox = shade.find('data-group-edit-name', '7');
    assert.ok(nameBox, 'G1300: a Name field');
    assert.equal(nameBox.value, 'apple pickers', 'filled with the name now');
    assert.equal(nameBox.attrs.maxlength, '32', 'the Make a group form\'s limit');
    assert.match(shade.find('data-group-edit-form', '7').text(), /Name/);
    // What is typed survives a redraw (a chat line, a refresh).
    box.value = 'Come work on quests that you need multiple people around for!';
    box.fire('input');
    await s.refresh();
    const again = shade.find('data-group-edit-description', '7');
    assert.equal(again.value, 'Come work on quests that you need multiple people around for!');
    events.length = 0;
    shade.find('data-group-edit-form', '7').fire('submit');
    await wait(5);
    assert.ok(events.includes('fetch:PUT groups/7'));
    assert.ok(events.includes('body:{"description":"Come work on quests that you need multiple people around for!"}'), 'the description only: the name was not changed');
    assert.equal(s.list.groups.find((g) => g.id === 7).description, 'Come work on quests that you need multiple people around for!');
    assert.equal(s.list.groups.find((g) => g.id === 7).role, 'admin', 'the row keeps its place in the list');
    assert.ok(events.includes(`toast:${GROUP_TEXT.edited('apple pickers')}`));
    assert.equal(shade.find('data-group-edit-form'), undefined, 'the form closes on saving');
    assert.match(shade.find('data-group', '7').text(), /Come work on quests that you need multiple people around for!/);
    // Cancel closes it without a call.
    viaMore(shade, '7', 'data-group-edit').click();
    assert.equal(shade.find('data-group-edit-description', '7').value, 'Come work on quests that you need multiple people around for!');
    events.length = 0;
    shade.find('data-group-edit-cancel', '7').click();
    assert.equal(shade.find('data-group-edit-form'), undefined);
    assert.ok(!events.some((e) => e.startsWith('fetch:PUT')));
    // The site's refusal is said in its words.
    assert.equal(await s.edit({ id: 12, name: 'Zebra Club' }, { description: 'x' }), false);
    assert.match(shade.text(), /Only the group's administrator can change it\./);
    s.closePanel();
  });

  it('G1300: the administrator renames the group from the form; the row and the chat tab take the name', async () => {
    const s = globalThis.groddleGroups;
    await s.openChat(groupChannel(7));
    client.msg({ t: 'channel_joined', channel: 'group:7', history: [] });
    const tabLabel = (ch) => dock.find('data-groups-tab', ch)?.text().trim();
    assert.equal(tabLabel('group:7'), 'apple pickers');
    s.openPanel();
    await wait(5);
    const shade = document.body.children.find((c) => c.attrs?.id === 'people-shade');
    // A name Make a group would refuse is refused here, in the same words, before any call.
    viaMore(shade, '7', 'data-group-edit').click();
    shade.find('data-group-edit-name', '7').value = 'Zz';
    events.length = 0;
    shade.find('data-group-edit-form', '7').fire('submit');
    await wait(5);
    assert.ok(!events.some((e) => e.startsWith('fetch:PUT')));
    assert.match(shade.text(), /Group names are 3 to 32/);
    // A name another group has: the site's words, and the row keeps its name.
    shade.find('data-group-edit-name', '7').value = 'Zebra Club';
    shade.find('data-group-edit-form', '7').fire('submit');
    await wait(5);
    assert.ok(events.includes('body:{"name":"Zebra Club","description":"Come work on quests that you need multiple people around for!"}'));
    assert.match(shade.text(), /There is already a group with that name\. Try another\./);
    assert.ok(events.includes('toast:There is already a group with that name. Try another.'));
    assert.equal(s.list.groups.find((g) => g.id === 7).name, 'apple pickers');
    assert.ok(shade.find('data-group-edit-form', '7'), 'the form stays open to try another');
    // A good one: both fields are saved; the row, the tab and the toast take the new name.
    shade.find('data-group-edit-name', '7').value = '  Apple   Pickers Club ';
    shade.find('data-group-edit-description', '7').value = 'Orchards on Sundays.';
    events.length = 0;
    shade.find('data-group-edit-form', '7').fire('submit');
    await wait(5);
    assert.ok(events.includes('body:{"name":"Apple Pickers Club","description":"Orchards on Sundays."}'), 'name and description, spaces as Make a group sends them');
    assert.equal(s.list.groups.find((g) => g.id === 7).name, 'Apple Pickers Club');
    assert.equal(s.list.groups.find((g) => g.id === 7).description, 'Orchards on Sundays.');
    assert.ok(events.includes(`toast:${GROUP_TEXT.renamed('Apple Pickers Club')}`));
    assert.equal(GROUP_TEXT.renamed('Apple Pickers Club'), 'You renamed the group to Apple Pickers Club.');
    assert.match(shade.find('data-group', '7').text(), /Apple Pickers Club/);
    assert.equal(tabLabel('group:7'), 'Apple Pickers Club');
    assert.equal(shade.find('data-group-edit-form'), undefined);
    s.closePanel();
  });

  it('G1300: a member hears the server\'s group_renamed and note: the tab, the list and the chat say the new name', async () => {
    const s = globalThis.groddleGroups;
    if (!s.list.groups.some((g) => g.id === 12)) answer.groups.push({ id: 12, name: 'Zebra Club', description: 'Stripes.', mode: 'public', members: 3, role: 'member' });
    await s.refresh();
    await s.openChat(groupChannel(12));
    client.msg({ t: 'channel_joined', channel: 'group:12', history: [] });
    assert.equal(dock.find('data-groups-tab', 'group:12')?.text().trim(), 'Zebra Club');
    client.msg({ t: 'channel_note', channel: 'group:12', text: 'Bo renamed the group to Stripes Club.', at: 1 });
    client.msg({ t: 'group_renamed', group: 12, name: 'Stripes Club' });
    assert.equal(s.list.groups.find((g) => g.id === 12).name, 'Stripes Club');
    assert.equal(dock.find('data-groups-tab', 'group:12')?.text().trim(), 'Stripes Club');
    assert.equal(engine.data.groupsRenamed, '12:Stripes Club');
    assert.deepEqual(s.chats.get('group:12').lines.at(-1), { note: true, text: 'Bo renamed the group to Stripes Club.' });
    // Nothing for a group not in the list, or a name that is none.
    client.msg({ t: 'group_renamed', group: 55, name: 'Elsewhere' });
    client.msg({ t: 'group_renamed', group: 12, name: '   ' });
    assert.equal(engine.data.groupsRenamed, '12:Stripes Club');
    assert.ok(!s.list.groups.some((g) => g.name === 'Elsewhere'));
  });

  it('G1301 #696: a group that owns a hall says so on its row and in its details, by the hall\'s street', async () => {
    const s = globalThis.groddleGroups;
    // The site's card (Groups::card hall, the LedgerHall row once built): job 692 is Archimedes Acres' hall.
    answer.groups.find((g) => g.id === 7).hall = { job: '692' };
    s.openPanel();
    await wait(5);
    const shade = document.body.children.find((c) => c.attrs?.id === 'people-shade');
    assert.match(shade.find('data-group', '7').text(), /Group Hall: Archimedes Acres/);
    assert.doesNotMatch(shade.find('data-group', '12').text(), /Group Hall/, 'a group with no hall says nothing');
    assert.equal(shade.find('data-group-hall'), undefined, 'the details wait for Members');
    viaMore(shade, '7', 'data-group-members').click();
    await wait(5);
    const details = shade.find('data-group-hall', '692');
    assert.ok(details, 'the details name the hall');
    // G1312: Archimedes Acres' hall has its street now.
    assert.equal(details.textContent, "This group owns the Group Hall on Archimedes Acres. Its members go in from the hall's lot there.");
    assert.ok(!/—/.test(details.textContent));
    viaMore(shade, '7', 'data-group-members').click();
    delete answer.groups.find((g) => g.id === 7).hall;
    s.closePanel();
  });

  it('groupadmin: the administrator hands the role over, asked first by name; officers are explained where they are named', async () => {
    const s = globalThis.groddleGroups;
    const people = [{ id: 1, name: 'Ada', role: 'admin', decorate: true }, { id: 4, name: 'Di', role: 'member', decorate: false }, { id: 6, name: 'Fi', role: 'officer', decorate: true }];
    const prompts = [];
    const prompt = engine.prompt;
    engine.prompt = (p) => { prompts.push(p); p.onChoice?.(true); };
    routes.set('GET groups/7', () => ({ id: 7, name: 'apple pickers', people }));
    routes.set('PUT groups/7/members/4', (init) => {
      events.push(`body:${init.body}`);
      return { id: 7, name: 'apple pickers', people: [{ ...people[1], role: 'admin' }, { ...people[0], role: 'officer' }, people[2]], handedOver: { id: 4, name: 'Di' } };
    });
    try {
      s.openPanel();
      await wait(5);
      const shade = document.body.children.find((c) => c.attrs?.id === 'people-shade');
      // The Manage page on the website, from the row's ... menu, for every member.
      const web = viaMore(shade, '7', 'data-group-manage-web');
      assert.ok(web, 'Manage on the website is in the row\'s menu');
      assert.equal(viaMore(shade, '12', 'data-group-manage-web')?.attrs['data-group-manage-web'], '12', 'a plain member has it too');
      shade.find('data-group-more', '12').click();
      // manage(id): the window at that group, its members shown under its row.
      events.length = 0;
      assert.equal(s.manage(7), true);
      await wait(5);
      assert.equal(engine.data.groupsManage, '7');
      assert.ok(events.includes('fetch:GET groups/7'), 'its members are asked for');
      assert.ok(shade.find('data-group-expand', '7'), 'members shown');
      assert.ok(shade.find('data-group-handover', '7:4'), 'hand over offered');
      const line = shade.find('data-group-officer-line');
      assert.equal(line?.textContent, GROUP_TEXT.officerLine, 'what officers may do, where Make officer is offered');
      assert.ok(!shade.find('data-group-handover', '7:1'), 'never on yourself');
      assert.ok(shade.find('data-group-handover', '7:6'), 'on an officer');
      events.length = 0;
      shade.find('data-group-handover', '7:4').click();
      await wait(5);
      assert.equal(prompts.length, 1);
      assert.equal(prompts[0].modal, true);
      assert.equal(prompts[0].text, "Make Di the group's administrator? You'll become an officer.");
      assert.deepEqual(prompts[0].choices.map((c) => c.label), ['Make administrator', 'Never mind']);
      assert.ok(events.includes('fetch:PUT groups/7/members/4'));
      assert.ok(events.includes('body:{"role":"admin"}'));
      assert.ok(events.includes(`toast:${GROUP_TEXT.handedOver('Di')}`));
      assert.equal(GROUP_TEXT.handedOver('Di'), "Di is the group's administrator now.");
      assert.equal(engine.data.groupsHandedOver, '7:4');
      assert.ok(events.includes('fetch:GET groups'), 'the list again: your role there changed');
      // Never mind asks the site nothing.
      engine.prompt = (p) => { prompts.push(p); p.onChoice?.(false); };
      events.length = 0;
      s.confirmHandOver({ id: 7, name: 'apple pickers' }, { id: 6, name: 'Fi' });
      await wait(5);
      assert.ok(!events.some((e) => e.startsWith('fetch:PUT')));
      s.closePanel();
    } finally {
      routes.clear();
      engine.prompt = prompt;
    }
  });

  it('groupadmin: a member of a group sees no Make administrator and no officer line', async () => {
    const s = globalThis.groddleGroups;
    routes.set('GET groups/12', () => ({ id: 12, people: [{ id: 6, name: 'Fi', role: 'admin' }, { id: 1, name: 'Ada', role: 'member' }, { id: 4, name: 'Di', role: 'member' }] }));
    try {
      s.manage(12);
      await wait(5);
      const shade = document.body.children.find((c) => c.attrs?.id === 'people-shade');
      assert.ok(shade.find('data-group-expand', '12'), 'the members are shown');
      assert.equal(shade.find('data-group-expand', '12').find('data-group-officer-line'), undefined);
      assert.equal(shade.find('data-group-expand', '12').find('data-group-handover'), undefined);
      s.closePanel();
    } finally {
      routes.clear();
    }
  });
});

describe('Trade Channelling in multiplayer (imagination-feature)', () => {
  it('is dealt in multiplayer only', async () => {
    const src = read('public/js/features/imagination-feature.js');
    assert.match(src, /offerable: engine\?\.mode === 'multiplayer' \? offeredInMultiplayer : isOfferedInRemake/);
    const { remakeStatus, isOfferedInRemake, isOfferedOnline } = await import('../public/js/imagination-remake.js?v=da30679f');
    assert.equal(remakeStatus('trade_channel').status, 'online');
    assert.equal(isOfferedInRemake('trade_channel'), false);
    assert.equal(isOfferedOnline('trade_channel'), true);
    const data = read('public/js/imagination-data.js');
    assert.match(data, /"trade_channel": \{\n  "name": "Trade Channelling"/);
  });
  it('#1406: installPhoneRows preserves #more-btn group invite aria-label', () => {
    assert.equal(moreButtonAriaLabel('Menu', { dataset: {} }), 'Menu');
    assert.equal(
      moreButtonAriaLabel('Menu', { dataset: { invitesLabel: '1 group invitation waiting' } }),
      'Menu, 1 group invitation waiting',
    );
    assert.equal(
      moreButtonAriaLabel('Menu. Learning Cooking, 1:20 left', { dataset: { invitesLabel: '2 group invitations waiting' } }),
      'Menu. Learning Cooking, 1:20 left, 2 group invitations waiting',
    );
    assert.equal(
      moreButtonAriaLabel('Menu', {
        dataset: {},
        querySelector: () => ({ hidden: false, textContent: '1' }),
      }),
      'Menu, 1 group invitation waiting',
    );
    assert.equal(
      moreButtonAriaLabel('Menu', {
        dataset: {},
        querySelector: () => ({ hidden: true, textContent: '' }),
      }),
      'Menu',
    );
  });
});

describe('groups across the repos', () => {
  it('the site declares the tables and routes', { skip: skipWithoutSite }, () => {
    const manifest = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8'));
    assert.ok(manifest.tables.groddle_groups.includes('UNIQUE KEY name_key (name_key)'));
    assert.ok(manifest.tables.groddle_group_members.includes('PRIMARY KEY  (group_id,user_id)'));
    assert.ok(manifest.tables.groddle_group_invites.includes('PRIMARY KEY  (group_id,user_id)'));
    assert.ok(manifest.tables.groddle_group_requests.includes('PRIMARY KEY  (group_id,user_id)'));
    const php = readFileSync(sitePath('src/Groups.php'), 'utf8');
    for (const route of ["'/groddle/v1/groups'", "'/groddle/v1/groups/search'", "'/groddle/v1/groups/{id:\\d+}'", "'/groddle/v1/groups/{id:\\d+}/members'", "'/groddle/v1/groups/{id:\\d+}/invites'"]) assert.ok(php.includes(route), route);
    assert.equal((php.match(/Access::SignedIn/g) || []).length, 16, 'every route is signed-in only (setMember, hallsocial1203, the eleventh; hallux skills, the twelfth; I804, asking to join and answering, four more)');
    assert.match(php, /#\[Route\(Method::Put, '\/groddle\/v1\/groups\/chats'/, 'the chats a character keeps open (Austin 2026-12-02)');
    assert.match(php, /->post\('group_invite', \['player' => \$who, 'group' => \$gid/, 'an invitation is told to the realtime server');
    assert.match(php, /#\[Route\(Method::Put, '\/groddle\/v1\/groups\/\{id:\\d\+\}'/, '#698: the administrator\'s edit');
    assert.match(php, /->post\('group_rename', \['group' => \$gid, 'name' => \$changes\['name'\], 'by' => \$by\]\)/, 'G1300: a new name is told to the realtime server');
    assert.ok(!/\$request->json\(\)\[['"](user|sub|user_id)/.test(php), 'the user never comes from the request');
    assert.ok(php.includes(`MAX_GROUPS = ${GROUPS_MAX}`));
    assert.ok(php.includes("'k' => 'groups'"));
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new Groups\(\$minn\)/);
    // The site's name rule is the game's.
    assert.ok(php.includes("NAME = '/^[A-Za-z0-9](?:[A-Za-z0-9 _-]{1,30})[A-Za-z0-9]$/'"));
  });

  it('the server handles the kinds the game sends and sends the ones it hears', { skip: skipWithoutServer }, () => {
    const p = serverPath('channels.go');
    if (!existsSync(p)) return;
    const go = readFileSync(p, 'utf8');
    for (const k of ['groups_watch', 'channel_join', 'channel_leave', 'channel_say', 'channel_who']) assert.ok(go.includes(`r.Handle("${k}"`), k);
    for (const k of ['groups_status', 'channel_joined', 'channel_left', 'channel_said', 'channel_note']) assert.ok(go.includes(`"${k}"`), k);
    // G1300: the site's group_rename call, and what it sends the members.
    const rename = readFileSync(serverPath('group_rename.go'), 'utf8');
    assert.ok(rename.includes('serviceHandlers["group_rename"]'));
    assert.ok(rename.includes('"group_renamed"') && rename.includes('" renamed the group to "'));
    // Austin 2026-12-02: the site's group_invite call tells the invitee's game.
    const invite = readFileSync(serverPath('group_invite.go'), 'utf8');
    assert.ok(invite.includes('serviceHandlers["group_invite"]') && invite.includes('"group_invited"'));
    assert.ok(go.includes('c.K != "groups"'));
    const feature = read('public/js/features/groups-feature.js');
    for (const k of ['groups_watch', 'channel_join', 'channel_leave', 'channel_say', 'channel_who', 'groups_status', 'channel_joined', 'channel_left', 'channel_said', 'channel_note']) assert.ok(feature.includes(k), k);
  });
});

describe('leaving a group with a hall, or as its administrator (hallux #2, #3)', () => {
  it('the administrator\'s confirm names who takes over; a hall says what leaving costs there', () => {
    const g = normalizeGroups({ groups: [{ id: 7, name: 'Walk Club', members: 3, role: 'admin', heir: { id: 9, name: 'Zz Bea' }, hall: { job: '694' } }] }).groups[0];
    assert.deepEqual(g.heir, { id: 9, name: 'Zz Bea' });
    const text = GROUP_TEXT.leaveConfirm(g.name, { heir: g.heir.name, hall: g.hall });
    assert.match(text, /^Leave Walk Club\? Zz Bea becomes its administrator\. You won't be able to go into its hall any more, and anything in your hall shop boxes comes back to you by mail\.$/);
    assert.equal(GROUP_TEXT.leaveConfirm('Walk Club'), 'Leave Walk Club?');
    assert.equal(normalizeGroups({ groups: [{ id: 7, name: 'x', heir: { id: 0 } }] }).groups[0].heir, null);
  });

  it('the last member\'s confirm says the hall waits 7 days with no members, then its things come by mail', () => {
    const g = normalizeGroups({ groups: [{ id: 7, name: 'Walk Club', members: 1, hall: { job: '694' } }] }).groups[0];
    assert.match(GROUP_TEXT.leaveLastConfirm(g.name, { hall: g.hall }), /^Leave Walk Club\? You are its last member, so the group ends\. Its Group Hall on \S.* will say it has no members for 7 days, then its lot is free for a new claim\. Anything left in the hall comes to you by mail then\.$/);
    const src = readFileSync(join(import.meta.dirname, '../public/js/features/groups-feature.js'), 'utf8');
    assert.match(src, /leaveLastConfirm\(g\.name, \{ hall: g\.hall \}\)/);
    assert.match(src, /leaveConfirm\(g\.name, \{ heir: g\.heir\?\.name \|\| '', hall: g\.hall \}\)/);
  });
});

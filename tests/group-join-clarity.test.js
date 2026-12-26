/**
 * groupjoin (Austin 2026-12-12): a player pressed Join on an invitation right after agreeing to it in chat,
 * then did not know which group it was: its name was not what it was called in chat, "You joined X." showed
 * for 3 seconds, and when its chat started talking he took it for an older group of his.
 * - Joining says which group, where its chat went and how to leave, and stays up for JOINED_MS.
 * - The invitation card and the Invitations list say what the group is: public or private, and its
 *   description (the site's invites carry both, Groups::card; the server's group_invited the name only,
 *   so the card waits for the list).
 * The site's side (who sent the invitation, kept on the membership) is tests/group-join-site.test.js.
 * Run: node --test tests/group-join-clarity.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { FakeEl, memoryStore, page } from './social-fake-dom.js';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=4c1cd614';
import { createNotifier } from '../public/js/notify.js?v=75337d31';
import { GROUP_TEXT, INVITE_CARD_DESCRIPTION_MAX, JOINED_MS, inviteCardParts } from '../public/js/groups.js?v=34e3e76a';

const GROUP = (id, name, more = {}) => ({ id, name, description: '', mode: 'public', members: 3, role: 'member', ...more });
const site = {
  groups: [GROUP(12, 'Zebra Club')],
  invites: [],
  answer() {
    return {
      max: 20,
      count: this.groups.length,
      groups: structuredClone(this.groups),
      invites: structuredClone(this.invites),
      channels: { global: true, help: 'help', trade: true, greeters: false, silenced: [] },
      chats: { channels: [], muted: [], closed: [], quiet: [] },
      watch: { token: 'gtok.sig', expiresIn: 3600 },
    };
  },
};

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
  };
}
const wait = (ms = 10) => new Promise((r) => setTimeout(r, ms));

describe('joining a group says which one, and how to leave it (groupjoin)', () => {
  const saved = {};
  let savedStorage;
  let g;
  let events;
  let prompts;
  let doc;
  let theClient;
  const client = () => theClient;

  before(async () => {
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
      if (method === 'GET' && path === 'groups') out = site.answer();
      else if (method === 'PUT' && path === 'groups/chats') out = { chats: JSON.parse(init.body) };
      else if (method === 'POST' && /^groups\/\d+\/members$/.test(path)) {
        const id = Number(path.split('/')[1]);
        const invite = site.invites.find((x) => x.id === id);
        site.groups.push(GROUP(id, invite?.name || 'Found', { description: invite?.description || '', mode: invite?.mode || 'public' }));
        site.invites = site.invites.filter((x) => x.id !== id);
        out = { ...site.answer(), joined: id };
      } else throw new Error(`unexpected ${method} ${path}`);
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    const t = page();
    doc = t.doc;
    const menu = new FakeEl('div');
    menu.id = 'more-list';
    const more = new FakeEl('button');
    more.id = 'more-btn';
    t.doc.body.append(more, menu);
    globalThis.document = t.doc;
    const store = memoryStore();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: store });
    let drawer = null;
    const notifier = createNotifier({ onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: t.game, dock: t.dock, notifier, mode: 'online', storage: store, width: () => 402, streetName: () => 'Your Home Street' });
    theClient = fakeClient();
    const client = theClient;
    events = [];
    prompts = [];
    const engine = {
      mode: 'multiplayer', started: true, social: drawer, pc: { level: 20, imaginationUpgrades: [] },
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      setData: (k, v) => { engine.data[k] = v; }, data: {},
      toast: (text, ms) => events.push({ toast: text, ms }),
      pushActivity: (text) => events.push({ activity: text }),
      prompt: (p) => { prompts.push(p); return 'uid'; },
      chatLine: (name, text) => drawer.localLine(name, text),
    };
    const { groupsFeature } = await import('../public/js/features/groups-feature.js?fresh=groupjoin');
    groupsFeature.onTick(16, 0, engine);
    await wait();
    g = globalThis.groddleGroups;
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
    delete globalThis.localStorage;
    if (savedStorage) Object.defineProperty(globalThis, 'localStorage', savedStorage);
  });

  it('the joined line names the group, where its chat went and how to leave, in plain words', () => {
    const text = GROUP_TEXT.joined('Doon-Doon-Doon');
    assert.equal(text, 'You joined Doon-Doon-Doon. Its group chat is in your Chats now, and you can leave the group any time from Menu, Groups.');
    assert.doesNotMatch(text, /—|–/, 'no dashes in player text');
    assert.ok(JOINED_MS >= 8000 && JOINED_MS <= 12000, 'up long enough to read, within the notifier\'s 12 s cap');
  });

  it('pressing Join on an invitation says it for JOINED_MS, and opens the group\'s chat', async () => {
    site.invites = [GROUP(9, 'Doon-Doon-Doon', { mode: 'private', description: 'Quoin runs on Sundays.', invitedBy: { id: 2, name: 'Bo' } })];
    await g.refresh();
    events.length = 0;
    assert.equal(await g.join(9), true);
    const said = GROUP_TEXT.joined('Doon-Doon-Doon');
    assert.deepEqual(events.filter((e) => e.toast), [{ toast: said, ms: JOINED_MS }]);
    assert.ok(g.chats.has('group:9'), 'its chat opened, as the line says');
  });

  it('the invitation card names the group in bold and says what it is, from the list', async () => {
    site.invites = [GROUP(15, 'Doon-Doon-Doon', { mode: 'private', description: 'Quoin runs on Sundays.', invitedBy: { id: 2, name: 'Bo' } })];
    prompts.length = 0;
    events.length = 0;
    client().msg({ t: 'group_invited', group: 15, name: 'Doon-Doon-Doon', by: 'Bo' });
    assert.deepEqual(events, [{ activity: GROUP_TEXT.invitedYouJoin('Bo', 'Doon-Doon-Doon') }], 'the Activity line at once');
    await wait();
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].text, 'Bo invited you to join Doon-Doon-Doon, a private group: "Quoin runs on Sundays."');
    assert.deepEqual(prompts[0].parts, ['Bo invited you to join ', { b: 'Doon-Doon-Doon' }, ', a private group: "Quoin runs on Sundays."']);
    assert.deepEqual(prompts[0].choices.map((c) => c.label), [GROUP_TEXT.inviteLater, GROUP_TEXT.seeInvite]);
  });

  it('the card says public with no description, cuts a long one, and names the group alone without the list', () => {
    assert.equal(GROUP_TEXT.invitedCard('Bo', 'Zebra Club', { mode: 'public', description: '' }), 'Bo invited you to join Zebra Club, a public group.');
    assert.equal(GROUP_TEXT.invitedCard('Bo', 'Zebra Club', null), 'Bo invited you to join Zebra Club.');
    const long = GROUP_TEXT.invitedCard('Bo', 'Zebra Club', { mode: 'public', description: 'stripes '.repeat(40) });
    const quoted = long.match(/"(.*)"$/)[1];
    assert.ok(quoted.length <= INVITE_CARD_DESCRIPTION_MAX && quoted.endsWith('\u2026'), quoted);
  });

  it('an invitation joined in another window meanwhile asks nothing', async () => {
    site.invites = [];
    site.groups.push(GROUP(16, 'Elsewhere'));
    prompts.length = 0;
    client().msg({ t: 'group_invited', group: 16, name: 'Elsewhere', by: 'Bo' });
    await wait();
    assert.equal(prompts.length, 0);
  });

  it('the Invitations list shows each group\'s description whole, above who sent it, with Public or Private', async () => {
    site.invites = [
      GROUP(15, 'Doon-Doon-Doon', { mode: 'private', description: 'Quoin runs on Sundays, then tea at the hall.', invitedBy: { id: 2, name: 'Bo' } }),
      GROUP(17, 'Plain', { mode: 'public', description: '', invitedBy: { id: 2, name: 'Bo' } }),
    ];
    await g.refresh();
    g.openPanel();
    await wait();
    const rows = doc.body.querySelector('[data-groups-invites]');
    assert.ok(rows, 'the Invitations section');
    const row = rows.querySelector('[data-group="15"]');
    const desc = row.querySelector('[data-group-desc="15"]');
    assert.equal(desc?.textContent, 'Quoin runs on Sundays, then tea at the hall.');
    assert.equal(row.querySelector('.sw-l2').textContent, 'Quoin runs on Sundays, then tea at the hall.Invited by Bo · 3 members');
    assert.ok(row.classList.contains('is-full'), 'the whole description, wrapped, not cut to one line');
    assert.equal(row.getAttribute('title'), null, 'no tooltip-only text');
    assert.match(row.querySelector('.sw-l1').textContent, /Private/);
    const plain = rows.querySelector('[data-group="17"]');
    assert.equal(plain.querySelector('[data-group-desc]'), null, 'no description: no empty line');
    assert.equal(plain.querySelector('.sw-l2').textContent, 'Invited by Bo · 3 members');
    assert.match(plain.querySelector('.sw-l1').textContent, /Public/);
    assert.ok(row.querySelector('[data-group-accept="15"]'), 'Join is on the row');
    g.closePanel();
  });
});

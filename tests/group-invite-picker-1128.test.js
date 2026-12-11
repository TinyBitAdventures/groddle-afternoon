/**
 * #1128: Invite on a group's row opened its picker at the bottom of the expanded row, below the
 * People window's fold at 1660x891 (the row's bank and hall lines above it), so the click seemed to do
 * nothing. The picker now scrolls into view and its first name takes the focus.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FakeEl, page } from './social-fake-dom.js';
import { groupsFeature } from '../public/js/features/groups-feature.js?v=fdf7083d';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const GROUPS = {
  max: 20,
  groups: [{ id: 7, name: 'Bean Counters', description: 'Beans.', mode: 'private', members: 2, role: 'admin' }],
  invites: [],
  channels: { global: true, help: true, trade: false, silenced: [] },
  watch: { token: 'gtok.sig', expiresIn: 3600 },
};

function fakeClient() {
  const listeners = new Map();
  return {
    state: 'online',
    me: { id: 1, name: 'Ada' },
    // Someone here (since #1127, the Hall Room's roster too) and a member, who is not offered.
    players: [{ id: 8, name: 'Clover' }, { id: 2, name: 'Pebble' }],
    sent: [],
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    emit(type, payload) { for (const fn of listeners.get(type) || []) fn(payload); },
    msg(m) { this.emit(`msg:${m.t}`, m); },
    send(kind, payload = {}) { this.sent.push({ t: kind, ...payload }); return true; },
  };
}

describe('#1128: the group Invite picker comes into view', () => {
  const saved = {};
  const scrolled = [];
  let t;
  let menu;
  const realScroll = FakeEl.prototype.scrollIntoView;

  before(async () => {
    for (const k of ['document', 'fetch', 'groddleGroups', 'GRODDLE_MP_BOOT', 'addEventListener', 'innerWidth', 'innerHeight']) saved[k] = globalThis[k];
    FakeEl.prototype.scrollIntoView = function scrollIntoView(opts) { scrolled.push({ el: this, opts }); };
    t = page();
    globalThis.document = t.doc;
    globalThis.addEventListener = () => {};
    globalThis.innerWidth = 1660;
    globalThis.innerHeight = 891;
    t.doc.documentElement = { classList: { contains: () => false } };
    menu = t.doc.createElement('div');
    menu.id = 'more-list';
    t.doc.body.append(menu);
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123', player: { id: 1, name: 'Ada' } };
    globalThis.fetch = async (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      let body = {};
      if (path === 'groups') body = GROUPS;
      else if (path.startsWith('groups/search')) body = { groups: [] };
      else if (path === 'groups/7') body = { ...GROUPS.groups[0], people: [{ id: 1, name: 'Ada', role: 'admin' }, { id: 2, name: 'Pebble', role: 'member' }] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    const client = fakeClient();
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'HALLCLUB_692',
      pc: { level: 12, currants: 0, imaginationUpgrades: [] },
      inv: {},
      data: {},
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      setData: (k, v) => { engine.data[k] = v; },
      toast: () => {},
      pushActivity: () => {},
      prompt: () => '',
      save: () => {},
      updateHud: () => {},
    };
    groupsFeature.onTick(16, 0, engine);
    await wait(20);
  });

  after(() => {
    FakeEl.prototype.scrollIntoView = realScroll;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('Invite scrolls the picker into view and focuses the first name; the people here are offered', async () => {
    menu.querySelector('#groups-btn').click();
    await wait(10);
    scrolled.length = 0;
    t.doc.body.querySelector('[data-group-invite="7"]').click();
    await wait(10);
    const picks = t.doc.body.querySelector('[data-group-expand="7"]')?.querySelector('.grp-picks');
    assert.ok(picks, 'the picker is open');
    const box = t.doc.body.querySelector('[data-group-expand="7"]');
    const head = box.querySelector('[data-group-invite-head]');
    assert.equal(head?.textContent, 'Who to invite', 'a line says what the names are for');
    assert.equal(box.children.indexOf(head) + 1, box.children.indexOf(picks), 'just above the names');
    const names = picks.querySelectorAll('[data-group-invite-pick]').map((b) => b.textContent);
    assert.deepEqual(names, ['Clover'], 'someone here is offered, a member is not');
    assert.ok(scrolled.some((s) => s.el === picks), 'the picker is scrolled into view');
    assert.equal(t.doc.activeElement?.getAttribute('data-group-invite-pick'), '8', 'its first name has the focus');
    // A later redraw (a member list coming in, say) does not scroll again.
    const before = scrolled.length;
    groupsFeature.groupsRender({ mode: 'multiplayer' });
    assert.equal(scrolled.length, before);
  });
});

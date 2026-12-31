/**
 * I1317, for a player who turned it on in Settings: in a wide window every chat is a row down the side of Social, with its own number, in place of the tabs;
 * a phone, a narrow window and Classic keep the tabs, with Live Help first inside Chats.
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chatSections, mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=16db611b';
import { SIDE_MIN_HEIGHT, SIDE_MIN_WIDTH, SIDE_STORAGE_KEY, createSideSetting, sideListFits, sideParts } from '../public/js/ui/social-side.js?v=aae29a64';
import { createNotifier } from '../public/js/notify.js?v=93a427f6';
import { FakeEl, memoryStore, page } from './social-fake-dom.js';

let clock = 1000;
function mount({ size = [1440, 900], ui = 'modern', list = true } = {}) {
  const chatListOn = createSideSetting(memoryStore());
  chatListOn.set(list);
  const p = page();
  p.doc.documentElement = new FakeEl('html');
  p.doc.documentElement.dataset.ui = ui;
  globalThis.document = p.doc;
  globalThis.CSS ||= { escape: (v) => String(v) };
  const win = {};
  globalThis.addEventListener = (type, fn) => (win[type] ||= []).push(fn);
  const data = {};
  const d = mountSocialDrawer({ root: p.game, dock: p.dock, notifier: createNotifier({ now: () => 0, clock: () => 0, onChange: () => {} }), mode: 'online', chatListOn, storage: memoryStore(), width: () => size[0], height: () => size[1], canChat: () => true, streetName: () => 'Hechey Track', setData: (k, v) => { data[k] = v; } });
  const closed = [];
  const head = (id) => {
    const h = new FakeEl('div');
    const c = new FakeEl('button');
    c.setAttribute('data-groups-close-chat', id);
    c.addEventListener('click', () => { closed.push(id); d.drop(id); });
    h.append(c);
    return h;
  };
  d.channel('global', { label: 'Global Chat' });
  d.channel('trade', { label: 'Trade Channel', header: head('trade'), order: 30 });
  d.channel('help', { label: 'Live Help', header: head('help'), order: 31 });
  d.channel('group:3', { label: 'Gardeners', header: head('group:3'), order: 32 });
  d.channel('party', { label: 'Party', header: new FakeEl('div') });
  d.channel('im:7', { label: 'Wren' });
  d.open();
  const say = (id, name) => d.push(id, { name, text: 'hi', playerId: 7, at: (clock += 1000) });
  const rows = () => p.dock.querySelectorAll('[data-social-side]').map((b) => b.getAttribute('data-social-side'));
  const row = (id) => p.dock.querySelector(`[data-social-side="${id}"]`);
  return { ...p, d, data, say, rows, row, closed, size, chatListOn, resize: () => (win.resize || []).forEach((fn) => fn()), side: () => !p.dock.querySelector('[data-social-side-list]').hidden };
}
const real = { document: globalThis.document, addEventListener: globalThis.addEventListener };
afterEach(() => Object.assign(globalThis, real));

describe('I1317: when', () => {
  it('off until the player turns it on, so Social keeps its width (Austin 2026-12-30)', () => {
    const store = memoryStore();
    const setting = createSideSetting(store);
    assert.equal(setting.get(), false);
    const t = mount({ size: [1920, 1080], list: false });
    assert.equal(t.side(), false);
    assert.equal(t.dock.classList.contains('has-side'), false);
    assert.equal(t.dock.querySelector('[data-social-tabs]').hidden, false);
    assert.equal(t.dock.querySelector('#social-title').textContent, 'Social');
    t.chatListOn.set(true);
    assert.equal(t.side(), true, 'at once');
    t.chatListOn.set(false);
    assert.equal(t.side(), false);
    setting.set(true);
    assert.equal(store.getItem(SIDE_STORAGE_KEY), 'on');
    assert.equal(createSideSetting(store).get(), true, 'and it is remembered');
  });
  it('a wide, tall enough window has the list; a phone either way round and a size not known have the tabs', () => {
    assert.equal(sideListFits(SIDE_MIN_WIDTH, SIDE_MIN_HEIGHT), true);
    for (const [w, h] of [[SIDE_MIN_WIDTH - 1, 900], [390, 844], [1400, 430], [1920, 0], [undefined, undefined]]) assert.equal(sideListFits(w, h), false, `${w} x ${h}`);
  });
  it('Classic keeps its own contact strip, and a narrow window its tabs', () => {
    assert.equal(mount().side(), true);
    assert.equal(mount({ ui: 'classic' }).side(), false);
    const n = mount({ size: [1100, 800] });
    assert.equal(n.side(), false);
    assert.equal(n.dock.querySelector('[data-social-tabs]').hidden, false);
  });
  it('a window made narrower goes over to the tabs, the chat still open', () => {
    const t = mount();
    t.d.select('help');
    assert.equal(t.dock.querySelector('[data-social-conv-head]').hidden, true, 'no way back to a page that is not there');
    t.size[0] = 1000;
    t.resize();
    assert.equal(t.side(), false);
    assert.equal(t.d.showing, 'help');
    assert.equal(t.d.tab, 'chats');
    assert.equal(t.dock.querySelector('[data-social-conv-head]').hidden, false);
  });
});

describe('I1317: the list', () => {
  it('a fixed order: Live Help under Global, then other channels, groups, private, Buddies', () => {
    const t = mount();
    const want = ['activity', 'local', 'global', 'help', 'trade', 'group:3', 'party', 'im:7', 'buddies'];
    assert.deepEqual(t.rows(), want);
    t.say('im:7', 'Wren');
    t.say('group:3', 'Wren');
    assert.deepEqual(t.rows(), want, 'news moves nobody');
    assert.deepEqual(sideParts([]), []);
  });
  it('each has its own number, the one you are in none', () => {
    const t = mount();
    t.say('help', 'Wren');
    t.say('help', 'Wren');
    t.say('group:3', 'Wren');
    assert.match(t.row('help').getAttribute('aria-label'), /Live Help, 2 new/);
    assert.match(t.row('group:3').getAttribute('aria-label'), /1 new/);
    t.row('help').click();
    assert.equal(t.d.showing, 'help');
    assert.equal(t.row('help').getAttribute('aria-current'), 'true');
    assert.equal(t.row('help').getAttribute('aria-label'), 'Live Help');
    assert.equal(t.dock.querySelector('#social-title').textContent, 'Live Help');
  });
  it('a muted chat counts quietly', () => {
    const t = mount();
    t.d.channel('group:3', { muted: true });
    t.say('group:3', 'Wren');
    assert.ok(t.row('group:3').querySelector('.is-quiet'));
    assert.match(t.row('group:3').getAttribute('aria-label'), /muted, 1 new/);
  });
  it('a chat you added has a cross; Live Help, your party and the fixed ones have none', () => {
    const t = mount();
    assert.deepEqual(t.dock.querySelectorAll('[data-social-side-x]').map((b) => b.getAttribute('data-social-side-x')), ['trade', 'group:3']);
    t.d.select('trade');
    t.dock.querySelector('[data-social-side-x="trade"]').click();
    assert.deepEqual(t.closed, ['trade']);
    assert.equal(t.rows().includes('trade'), false);
    assert.equal(t.d.showing, 'local', 'closed while open: back to Local');
  });
  it('by keyboard: Up and Down move, Delete closes', () => {
    const t = mount();
    t.row('help').focus();
    t.row('help').dispatch('keydown', { key: 'ArrowDown' });
    assert.equal(t.doc.activeElement, t.row('trade'));
    t.row('trade').dispatch('keydown', { key: 'Delete' });
    assert.deepEqual(t.closed, ['trade']);
    assert.equal(t.doc.activeElement, t.row('group:3'));
    t.row('help').dispatch('keydown', { key: 'Delete' });
    assert.deepEqual(t.closed, ['trade'], 'Live Help stays');
  });
  it('whoever asks for Chats gets the chat with news, never an empty page', () => {
    const t = mount();
    t.d.select('chats');
    assert.equal(t.d.showing, 'local');
    t.say('im:7', 'Wren');
    t.d.select('chats');
    assert.equal(t.d.showing, 'im:7');
  });
});

it('I1317: on a phone Live Help is first inside Chats, news or not', () => {
  const secs = chatSections([{ id: 'im:7', label: 'Wren', unread: 3, lastAt: 9 }, { id: 'help', label: 'Live Help' }, { id: 'trade', label: 'Trade Channel' }]);
  assert.deepEqual(secs.map((s) => [s.title, s.rows.map((r) => r.id)]), [['Help', ['help']], ['Private', ['im:7']], ['Channels', ['trade']]]);
});

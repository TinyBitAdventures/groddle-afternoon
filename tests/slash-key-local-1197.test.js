/**
 * #1197: pressing / (not in a text field) opens the chat on Local with the box focused and the
 * slash already typed, ready for a command, as the client did (glitch-client RightSideView.as
 * 120-133: slashKeyDownHandler focuses local_chat, and the key's own "/" lands in it). Before, the
 * drawer opened its front tab (Global, a party...) and dropped the slash. Both skins share the
 * drawer; Classic, under another chat, puts it in its own Local Chat / Activity field. The command
 * list as you type is not part of this (idea I449).
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=55e6e9a9';
import { putSlash } from '../public/js/ui/chat-input.js?v=5c0cf06e';
import { createNotifier } from '../public/js/notify.js?v=c9d79ec5';
import { FakeEl, memoryStore, page } from './social-fake-dom.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('#1197: the / key opens Local with the slash typed', () => {
  const saved = {};
  before(() => {
    for (const k of ['document', 'addEventListener', 'CSS', 'requestAnimationFrame']) saved[k] = globalThis[k];
    globalThis.CSS = { escape: (s) => s };
    globalThis.requestAnimationFrame = (fn) => fn();
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  function mount({ mode = 'online', canChat = () => true } = {}) {
    const p = page();
    globalThis.document = p.doc;
    const winListeners = {};
    globalThis.addEventListener = (type, fn) => (winListeners[type] ||= []).push(fn);
    let drawer = null;
    const notifier = createNotifier({ now: () => 0, clock: () => 0, onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: p.game, dock: p.dock, notifier, mode, storage: memoryStore(), width: () => 1280, canChat, streetName: () => 'Hechey Track' });
    const key = (k, target = p.doc.body, mods = {}) => {
      const e = { key: k, target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...mods };
      for (const fn of winListeners.keydown || []) fn(e);
      return e;
    };
    return { ...p, drawer, key };
  }

  it('online, from Global: Local in front, the box focused, "/" in it', () => {
    const t = mount();
    t.drawer.select('global');
    assert.equal(t.drawer.tab, 'global');
    const e = t.key('/');
    assert.equal(e.defaultPrevented, true, 'the key types nothing itself (the box gets one slash)');
    assert.equal(t.drawer.isOpen(), true);
    assert.equal(t.drawer.tab, 'local', 'Local, not the front tab');
    assert.equal(t.doc.activeElement, t.input);
    assert.equal(t.input.value, '/');
  });

  it('solo: the Activity tab\'s box (Local chat) gets the slash', () => {
    const t = mount({ mode: 'solo' });
    t.key('/');
    assert.equal(t.drawer.isOpen(), true);
    assert.equal(t.doc.activeElement, t.input);
    assert.equal(t.input.value, '/');
  });

  it('words already in the box stay; the slash goes after them, as a key typed there would', () => {
    const t = mount();
    t.input.value = 'hello';
    t.key('/');
    assert.equal(t.input.value, 'hello/');
  });

  it('a drawer button with the keyboard: the same', () => {
    const t = mount();
    t.drawer.open();
    t.drawer.select('buddies');
    const btn = t.dock.querySelector('[data-social-tab="buddies"]');
    assert.ok(btn, 'the Buddies tab button');
    btn.dispatch('keydown', { key: '/' });
    assert.equal(t.drawer.tab, 'local');
    assert.equal(t.doc.activeElement, t.input);
    assert.equal(t.input.value, '/');
  });

  it('typing in a field, a modifier, or the game saying no: nothing', () => {
    let ready = true;
    const t = mount({ canChat: () => ready });
    t.drawer.select('global');
    assert.equal(t.key('/', new FakeEl('input')).defaultPrevented, false);
    assert.equal(t.key('/', t.doc.body, { ctrlKey: true }).defaultPrevented, false);
    ready = false;
    assert.equal(t.key('/').defaultPrevented, false);
    assert.equal(t.input.value, '');
    assert.equal(t.drawer.tab, 'global');
  });

  it('Classic under another chat: its own Local Chat / Activity field takes it, the chat above stays', () => {
    const t = mount();
    t.drawer.select('global');
    const lower = new FakeEl('textarea');
    t.drawer.setSlashField(() => lower);
    t.key('/');
    assert.equal(t.doc.activeElement, lower);
    assert.equal(lower.value, '/');
    assert.equal(t.drawer.tab, 'global', 'the upper pane is not closed');
    assert.equal(t.input.value, '');
    t.drawer.setSlashField(() => null);
    t.key('/');
    assert.equal(t.drawer.tab, 'local');
    assert.equal(t.input.value, '/');
  });

  it('putSlash: at the end, the caret after it', () => {
    let sel = null;
    const box = { value: 'hi', setSelectionRange: (a, b) => { sel = [a, b]; } };
    assert.equal(putSlash(box), true);
    assert.equal(box.value, 'hi/');
    assert.deepEqual(sel, [3, 3]);
    assert.equal(putSlash(null), false);
  });

  it('wired: Classic hands the drawer its field; the page without a drawer types the slash too', () => {
    const panes = read('public/js/classic/classic-panes.js');
    assert.match(panes, /d\.setSlashField\?\.\(/);
    assert.match(panes, /lowerOwn && lower\.style\.display !== 'none' \? lowerInput : null/);
    const rt = read('public/js/features/realtime-feature.js');
    assert.match(rt, /input\.focus\(\);\n\s+putSlash\(input\);/);
  });
});

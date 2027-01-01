/**
 * #2014 (Pandora Kouti): "I'd like a way to use my keyboard to switch between the social windows and the game". Glitch had
 * one (glitch-client port/RightSideView.as tabKeyDownHandler 107-118, focusCycle 134-168): Tab went from the game to Local
 * chat, then to the open chat, then back. Here one chat shows at a time, so Tab starts with the one in front.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=871ad84a';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { hotkeySections } from '../public/js/client-hotkeys.js?v=5e913829';
import { memoryStore, page } from './social-fake-dom.js';

/** The windows over the game that keep the keys. */
const keepKeys = (doc, list) => { doc.querySelectorAll = (sel) => (sel.includes('aria-modal') ? list : []); };

describe('#2014: Tab between the game and the chats', () => {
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

  function mount({ mode = 'online', canChat = () => true, width = 1280 } = {}) {
    const p = page();
    globalThis.document = p.doc;
    // The stand-in page knows simple selectors only: it has no game canvas, so the keyboard is just let go.
    const find = p.doc.querySelector.bind(p.doc);
    keepKeys(p.doc, []);
    p.input.blur = () => { p.doc.activeElement = p.doc.body; };
    p.doc.querySelector = (s) => (s.includes('canvas') ? null : find(s));
    const winListeners = {};
    globalThis.addEventListener = (type, fn) => (winListeners[type] ||= []).push(fn);
    let drawer = null;
    const notifier = createNotifier({ now: () => 0, clock: () => 0, onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: p.game, dock: p.dock, notifier, mode, storage: memoryStore(), width: () => width, canChat, streetName: () => 'Hechey Track' });
    if (mode === 'online') drawer.channel('global', { label: 'Global Chat' });
    const ev = (target, over = {}) => ({ key: 'Tab', target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...over });
    /** Tab from the game, and from the chat box. */
    const world = (over, target = p.doc.body) => { const e = ev(target, over); for (const fn of winListeners.keydown || []) fn(e); return e; };
    const box = (over) => { const e = ev(p.input, over); drawer.chatTabKey(e); return e; };
    const inBox = () => p.doc.activeElement === p.input;
    return { ...p, drawer, world, box, inBox };
  }

  it('from the game: the chat in front, then the other, then the game; the drawer as it was', () => {
    const t = mount();
    t.drawer.close();
    t.drawer.select('global');
    assert.equal(t.world().defaultPrevented, true);
    assert.deepEqual([t.inBox(), t.drawer.isOpen(), t.drawer.tab], [true, true, 'global']);
    t.box();
    assert.deepEqual([t.inBox(), t.drawer.tab], [true, 'local']);
    t.box();
    assert.deepEqual([t.inBox(), t.drawer.isOpen()], [false, false], 'Tab opened the drawer, so it closes again');
  });

  it('with Local in front: Local, then the last other chat you had open (a group, else Global)', () => {
    const t = mount();
    t.drawer.open();
    t.drawer.channel('group:3', { label: 'Zebra Club' });
    t.drawer.select('group:3');
    t.drawer.select('local');
    t.world();
    assert.equal(t.drawer.tab, 'local');
    t.box();
    assert.equal(t.drawer.showing, 'group:3');
    t.box();
    assert.deepEqual([t.inBox(), t.drawer.isOpen()], [false, true], 'a drawer that was open stays');
  });

  it('a list in front (Buddies) starts at Local; a box clicked into goes on from there', () => {
    const t = mount();
    t.drawer.open();
    t.drawer.select('buddies');
    t.world();
    assert.deepEqual([t.inBox(), t.drawer.tab], [true, 'local']);
    const u = mount();
    u.drawer.open();
    u.drawer.select('global');
    u.input.focus();
    u.box();
    assert.equal(u.drawer.tab, 'local');
  });

  it('solo has the one box', () => {
    const t = mount({ mode: 'solo' });
    t.world();
    assert.equal(t.inBox(), true);
    t.box();
    assert.equal(t.inBox(), false);
  });

  it('is the browser\'s own Tab anywhere else: Shift+Tab, a button, a window that keeps the keys, no chat yet', () => {
    const t = mount();
    assert.equal(t.world({ shiftKey: true }).defaultPrevented, false);
    assert.equal(t.world({}, { matches: () => false }).defaultPrevented, false);
    assert.equal(t.box({ defaultPrevented: true }) && t.inBox(), false, 'the command list took it');
    keepKeys(t.doc, [{ hidden: false, getClientRects: () => [1] }]);
    assert.equal(t.world().defaultPrevented, false);
    assert.equal(mount({ canChat: () => false }).world().defaultPrevented, false);
  });

  it('is on the hotkey sheet, and in Classic\'s lower pane', () => {
    const row = hotkeySections().flatMap((s) => s.rows).find((r) => r[0] === 'Chat');
    assert.deepEqual(row[1], [['Tab'], ['/']]);
    assert.match(readFileSync(new URL('../public/js/classic/classic-panes.js', import.meta.url), 'utf8'), /if \(d\.chatTabKey\?\.\(e\)\) return;/);
  });
});

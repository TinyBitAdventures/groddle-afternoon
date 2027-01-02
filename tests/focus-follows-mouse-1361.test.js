/**
 * #1361 Option A: Optional "Focus follows mouse" (Chat <-> Game) toggle in Settings > Controls
 * (Modern) and Preferences (Classic), default OFF.
 *
 * Covers:
 * - Default-off behavior (setting defaults to false, hover does nothing while off)
 * - Preference persistence (localStorage round-trip, onChange, CustomEvent, storage throw safety)
 * - Settings UI wiring (Modern Settings > Controls non-phone switch, Classic Preferences checkbox,
 *   dash-free copy and <= 60 char short hint)
 * - Hover-to-canvas: blurs #local-chat-input / .classic-lower-input and focuses canvas; focuses
 *   canvas from body; leaves other inputs (e.g. Activity search) untouched
 * - Hover-to-chat: focuses visible chat input in Modern drawer & Classic lower pane; ignores
 *   hidden/collapsed/disabled inputs; preserves G563 heldAtFocus protection for held movement keys
 * - Guards: ignores touch (pointerType === 'touch'), ignores drags (buttons !== 0 or isDragging),
 *   and ignores when any modal/dialog/overlay is open
 *
 * Run: node --test tests/focus-follows-mouse-1361.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FOCUS_FOLLOWS_MOUSE_DEFAULT,
  FOCUS_FOLLOWS_MOUSE_EVENT,
  FOCUS_FOLLOWS_MOUSE_HINT,
  FOCUS_FOLLOWS_MOUSE_LABEL,
  FOCUS_FOLLOWS_MOUSE_SHORT_HINT,
  FOCUS_FOLLOWS_MOUSE_STORAGE_KEY,
  createFocusFollowsMouse,
  handleCanvasHoverFocus,
  handleChatHoverFocus,
  hasBlockingOverlay,
  isChatInputElement,
  isIgnoredHoverEvent,
  mountSocialDrawer,
  parseFocusFollowsMouse,
  setFocusFollowsMouse,
} from '../public/js/ui/social-drawer.js?v=d99c94cc';
import { SETTINGS_HINTS, createSettingsWindow } from '../public/js/ui/settings-window.js?v=1a823a8e';
import { createPreferences } from '../public/js/classic/classic-prefs.js?v=35342fde';
import { bindChatInput } from '../public/js/ui/chat-input.js?v=230c3a36';
import { FakeEl, page } from './social-fake-dom.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

function memoryStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

function makeDocHarness() {
  const doc = new FakeEl('document');
  const html = new FakeEl('html');
  const head = new FakeEl('head');
  const body = new FakeEl('body');
  doc.append(html);
  html.append(head, body);
  doc.documentElement = html;
  doc.head = head;
  doc.body = body;
  doc.activeElement = body;
  doc.createElement = (tag) => wireFocus(new FakeEl(tag), doc);
  doc.createTextNode = (t) => ({ textContent: String(t) });
  doc.getElementById = (id) => doc.querySelector(`#${id}`);
  const origQS = doc.querySelector.bind(doc);
  doc.querySelector = (sel) => {
    if (sel.includes(' ')) {
      const parts = sel.split(/\s+/).filter(Boolean);
      return origQS(parts[parts.length - 1]);
    }
    return origQS(sel);
  };

  function wireFocus(el, ownerDoc) {
    el.ownerDocument = ownerDoc;
    el.focusCalls = 0;
    el.blurCalls = 0;
    el.focus = (opts) => {
      el.focusCalls += 1;
      el.lastFocusOpts = opts;
      const prev = ownerDoc.activeElement;
      if (prev && prev !== el && prev !== ownerDoc.body) prev.dispatch?.('blur');
      ownerDoc.activeElement = el;
      el.dispatch?.('focus');
    };
    el.blur = () => {
      el.blurCalls += 1;
      if (ownerDoc.activeElement === el) {
        ownerDoc.activeElement = ownerDoc.body;
        el.dispatch?.('blur');
      }
    };
    el.after = (...nodes) => {
      if (!el.parentElement) return;
      const idx = el.parentElement.children.indexOf(el);
      const ref = idx >= 0 ? el.parentElement.children[idx + 1] || null : null;
      for (const n of nodes) el.parentElement.insertBefore(n, ref);
    };
    return el;
  }

  const canvas = wireFocus(new FakeEl('canvas'), doc);
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('tabindex', '0');

  const chatInput = wireFocus(new FakeEl('textarea'), doc);
  chatInput.id = 'local-chat-input';

  const classicLowerInput = wireFocus(new FakeEl('textarea'), doc);
  classicLowerInput.classList.add('classic-lower-input');

  const findInput = wireFocus(new FakeEl('input'), doc);
  findInput.id = 'social-find-input';
  findInput.setAttribute('type', 'search');

  body.append(canvas, chatInput, classicLowerInput, findInput);
  return { doc, html, head, body, canvas, chatInput, classicLowerInput, findInput, wireFocus };
}

describe('#1361 Option A: Focus follows mouse setting & persistence', () => {
  it('defaults to OFF, parses stored values safely, persists changes, and notifies listeners', () => {
    assert.equal(FOCUS_FOLLOWS_MOUSE_DEFAULT, false);
    assert.equal(FOCUS_FOLLOWS_MOUSE_LABEL, 'Focus follows mouse');
    assert.doesNotMatch(`${FOCUS_FOLLOWS_MOUSE_LABEL} ${FOCUS_FOLLOWS_MOUSE_HINT} ${FOCUS_FOLLOWS_MOUSE_SHORT_HINT}`, /—|–/);
    assert.ok(FOCUS_FOLLOWS_MOUSE_SHORT_HINT.length <= 60, `short hint <= 60 chars: ${FOCUS_FOLLOWS_MOUSE_SHORT_HINT.length}`);
    assert.equal(SETTINGS_HINTS.focusFollowsMouse, FOCUS_FOLLOWS_MOUSE_SHORT_HINT);

    assert.equal(parseFocusFollowsMouse(null), false);
    assert.equal(parseFocusFollowsMouse(''), false);
    assert.equal(parseFocusFollowsMouse('garbage'), false);
    assert.equal(parseFocusFollowsMouse('off'), false);
    assert.equal(parseFocusFollowsMouse('on'), true);
    assert.equal(parseFocusFollowsMouse('true'), true);
    assert.equal(parseFocusFollowsMouse('1'), true);
    assert.equal(parseFocusFollowsMouse(false), false);
    assert.equal(parseFocusFollowsMouse(true), true);

    const store = memoryStorage();
    const events = [];
    const fakeWin = {
      CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
      dispatchEvent: (ev) => events.push(ev),
    };
    const setting = createFocusFollowsMouse({ win: fakeWin, storage: store });
    assert.equal(setting.get(), false);

    const heard = [];
    const off = setting.onChange((v) => heard.push(v));
    setting.set(true);
    assert.equal(setting.get(), true);
    assert.equal(store.map.get(FOCUS_FOLLOWS_MOUSE_STORAGE_KEY), 'on');
    assert.deepEqual(heard, [true]);
    assert.equal(events.length, 1);
    assert.equal(events[0].type, FOCUS_FOLLOWS_MOUSE_EVENT);
    assert.deepEqual(events[0].detail, { on: true });

    // Persists across fresh instances
    assert.equal(createFocusFollowsMouse({ win: null, storage: store }).get(), true);

    // Turning back off persists 'off' and respects unsubscribe
    off();
    setting.set(false);
    assert.equal(store.map.get(FOCUS_FOLLOWS_MOUSE_STORAGE_KEY), 'off');
    assert.deepEqual(heard, [true]);
    assert.equal(createFocusFollowsMouse({ win: null, storage: store }).get(), false);

    // Blocked storage never throws
    const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    const safe = createFocusFollowsMouse({ win: null, storage: broken });
    assert.equal(safe.get(), false);
    assert.equal(safe.set(true), true);
  });

  it('is exposed in Settings > Controls (Modern, desktop only) and Preferences (Classic)', () => {
    const prevDoc = globalThis.document;
    try {
      const { doc } = makeDocHarness();
      globalThis.document = doc;
      const store = memoryStorage();
      const setting = createFocusFollowsMouse({ win: null, storage: store });

      const desktop = createSettingsWindow(doc, { focusFollowsMouse: setting, phone: false });
      desktop.open('controls');
      const controlsPanel = doc.getElementById('settings-panel-controls');
      const sw = controlsPanel.querySelector('#settings-focus-follows-mouse');
      assert.ok(sw, 'toggle exists in Modern Settings > Controls');
      assert.equal(sw.checked, false);
      sw.checked = true;
      sw.dispatch('change');
      assert.equal(setting.get(), true);
      assert.equal(store.map.get(FOCUS_FOLLOWS_MOUSE_STORAGE_KEY), 'on');
      desktop.close({ restore: false });

      // Phone omits Focus follows mouse
      const phoneHarness = makeDocHarness();
      globalThis.document = phoneHarness.doc;
      const phoneWin = createSettingsWindow(phoneHarness.doc, { focusFollowsMouse: setting, phone: true });
      phoneWin.open('controls');
      assert.equal(phoneHarness.doc.getElementById('settings-focus-follows-mouse'), null);
      phoneWin.close({ restore: false });

      // Classic Preferences checkbox exists and wires to shared preference
      const prefsHarness = makeDocHarness();
      globalThis.document = prefsHarness.doc;
      setFocusFollowsMouse(false);
      const prefs = createPreferences(prefsHarness.doc);
      prefs.open();
      const cb = prefsHarness.doc.getElementById('prefs-focus-follows-mouse');
      assert.ok(cb, 'checkbox exists in Classic Preferences');
      assert.equal(cb.checked, false);
      cb.checked = true;
      cb.dispatch('change');
      assert.equal(prefsHarness.doc.getElementById('prefs-focus-follows-mouse').checked, true);
      setFocusFollowsMouse(false);
      assert.equal(cb.checked, false);
      prefs.close();
    } finally {
      setFocusFollowsMouse(false);
      globalThis.document = prevDoc;
    }
  });
});

describe('#1361 Option A: Hover-to-canvas and hover-to-chat behavior', () => {
  it('does nothing when disabled (default OFF)', () => {
    const { doc, canvas, chatInput } = makeDocHarness();
    chatInput.focus();
    assert.equal(doc.activeElement, chatInput);

    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => false }), false);
    assert.equal(doc.activeElement, chatInput);
    assert.equal(chatInput.blurCalls, 0);
    assert.equal(canvas.focusCalls, 0);

    canvas.focus();
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 0 }, { input: chatInput, doc, enabled: () => false }), false);
    assert.equal(doc.activeElement, canvas);
  });

  it('hover-to-canvas blurs active chat inputs (#local-chat-input and .classic-lower-input) and focuses canvas', () => {
    const { doc, body, canvas, chatInput, classicLowerInput, findInput } = makeDocHarness();

    // From #local-chat-input -> blurs chat and focuses canvas
    chatInput.focus();
    assert.equal(isChatInputElement(chatInput), true);
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => true }), true);
    assert.equal(chatInput.blurCalls, 1);
    assert.equal(doc.activeElement, canvas);
    assert.deepEqual(canvas.lastFocusOpts, { preventScroll: true });

    // From .classic-lower-input -> blurs chat and focuses canvas
    classicLowerInput.focus();
    assert.equal(isChatInputElement(classicLowerInput), true);
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => true }), true);
    assert.equal(classicLowerInput.blurCalls, 1);
    assert.equal(doc.activeElement, canvas);

    // From body -> focuses canvas
    doc.activeElement = body;
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => true }), true);
    assert.equal(doc.activeElement, canvas);

    // Already on canvas -> no-op
    const callsBefore = canvas.focusCalls;
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => true }), false);
    assert.equal(canvas.focusCalls, callsBefore);

    // Non-chat input (Activity search) -> must NOT steal focus
    findInput.focus();
    assert.equal(isChatInputElement(findInput), false);
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => true }), false);
    assert.equal(doc.activeElement, findInput);
  });

  it('hover-to-chat focuses visible chat input, skips hidden/disabled/non-chat editable, and switches between chat boxes', () => {
    const { doc, canvas, chatInput, classicLowerInput, findInput } = makeDocHarness();

    // From canvas -> focuses chatInput
    canvas.focus();
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 0 }, { input: chatInput, doc, enabled: () => true }), true);
    assert.equal(doc.activeElement, chatInput);
    assert.deepEqual(chatInput.lastFocusOpts, { preventScroll: true });

    // From #local-chat-input -> hovering Classic lower pane focuses .classic-lower-input
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 0 }, { input: classicLowerInput, doc, enabled: () => true }), true);
    assert.equal(doc.activeElement, classicLowerInput);

    // Hidden or disabled input -> no-op
    canvas.focus();
    chatInput.hidden = true;
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 0 }, { input: chatInput, doc, enabled: () => true }), false);
    assert.equal(doc.activeElement, canvas);
    chatInput.hidden = false;

    chatInput.disabled = true;
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 0 }, { input: chatInput, doc, enabled: () => true }), false);
    assert.equal(doc.activeElement, canvas);
    chatInput.disabled = false;

    // Non-chat editable focused (e.g., Activity search) -> must NOT steal focus
    findInput.focus();
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 0 }, { input: chatInput, doc, enabled: () => true }), false);
    assert.equal(doc.activeElement, findInput);
  });

  it('guards against touch, dragging, and open modals/dialogs/overlays', () => {
    const { doc, body, canvas, chatInput, wireFocus } = makeDocHarness();

    // Touch ignored
    assert.equal(isIgnoredHoverEvent({ pointerType: 'touch', buttons: 0 }), true);
    chatInput.focus();
    assert.equal(handleCanvasHoverFocus({ pointerType: 'touch', buttons: 0 }, { canvas, doc, enabled: () => true }), false);
    assert.equal(doc.activeElement, chatInput);
    canvas.focus();
    assert.equal(handleChatHoverFocus({ pointerType: 'touch', buttons: 0 }, { input: chatInput, doc, enabled: () => true }), false);
    assert.equal(doc.activeElement, canvas);

    // Dragging (buttons !== 0 or isDragging callback) ignored
    assert.equal(isIgnoredHoverEvent({ pointerType: 'mouse', buttons: 1 }), true);
    assert.equal(isIgnoredHoverEvent({ pointerType: 'mouse', buttons: 0 }, { isDragging: () => true }), true);
    chatInput.focus();
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 1 }, { canvas, doc, enabled: () => true }), false);
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => true, isDragging: () => true }), false);
    assert.equal(doc.activeElement, chatInput);
    canvas.focus();
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 1 }, { input: chatInput, doc, enabled: () => true }), false);
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 0 }, { input: chatInput, doc, enabled: () => true, isDragging: () => true }), false);
    assert.equal(doc.activeElement, canvas);

    // Open modal/dialog blocks both directions; hiding it unblocks
    const shade = wireFocus(new FakeEl('div'), doc);
    const dialog = wireFocus(new FakeEl('section'), doc);
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    shade.append(dialog);
    body.append(shade);
    assert.equal(hasBlockingOverlay(doc), true);

    chatInput.focus();
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => true }), false);
    assert.equal(doc.activeElement, chatInput);

    canvas.focus();
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 0 }, { input: chatInput, doc, enabled: () => true }), false);
    assert.equal(doc.activeElement, canvas);

    // Hiding the shade unblocks hover
    shade.hidden = true;
    assert.equal(hasBlockingOverlay(doc), false);
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 0 }, { input: chatInput, doc, enabled: () => true }), true);
    assert.equal(doc.activeElement, chatInput);

    // Start overlay (#overlay without .hidden) blocks hover
    const overlay = wireFocus(new FakeEl('div'), doc);
    overlay.id = 'overlay';
    body.append(overlay);
    assert.equal(hasBlockingOverlay(doc), true);
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => true }), false);
    overlay.classList.add('hidden');
    assert.equal(hasBlockingOverlay(doc), false);

    // External isBlocked guard
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => true, isBlocked: () => true }), false);
    assert.equal(handleCanvasHoverFocus({ pointerType: 'mouse', buttons: 0 }, { canvas, doc, enabled: () => true, isBlocked: () => false }), true);
    assert.equal(doc.activeElement, canvas);
  });

  it('preserves G563 heldAtFocus when hovering into chat while holding a movement key', () => {
    const { doc, canvas, chatInput } = makeDocHarness();
    const form = new FakeEl('form');
    form.append(chatInput);
    const winListeners = {};
    const fakeWin = {
      addEventListener(type, fn, capture) { (winListeners[type] ||= []).push({ fn, capture: Boolean(capture) }); },
      fire(type, init = {}) {
        const e = { type, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...init };
        for (const l of winListeners[type] || []) l.fn(e);
        return e;
      },
    };
    bindChatInput(chatInput, { form, win: fakeWin });

    // Player walks right holding KeyD while canvas has focus
    canvas.focus();
    fakeWin.fire('keydown', { key: 'd', code: 'KeyD' });

    // Pointer enters chat pane while KeyD is still held down -> focuses chatInput
    assert.equal(handleChatHoverFocus({ pointerType: 'mouse', buttons: 0 }, { input: chatInput, doc, enabled: () => true }), true);
    assert.equal(doc.activeElement, chatInput);

    // Held KeyD repeat (or unmarked remote-desktop repeat) is blocked by G563 heldAtFocus
    const heldDown = chatInput.dispatch('keydown', { key: 'd', code: 'KeyD', repeat: false });
    assert.equal(heldDown.defaultPrevented, true, 'held KeyD keydown swallowed after hover-focus');
    const heldPress = chatInput.dispatch('keypress', { key: 'd', code: 'KeyD' });
    assert.equal(heldPress.defaultPrevented, true, 'held KeyD keypress swallowed');
    const heldBeforeInput = chatInput.dispatch('beforeinput', { inputType: 'insertText', data: 'd' });
    assert.equal(heldBeforeInput.defaultPrevented, true, 'held KeyD insertText swallowed');

    // Releasing KeyD clears heldAtFocus, and a fresh intentional 'd' types normally
    fakeWin.fire('keyup', { key: 'd', code: 'KeyD' });
    chatInput.dispatch('keyup', { key: 'd', code: 'KeyD' });
    const freshDown = chatInput.dispatch('keydown', { key: 'd', code: 'KeyD', repeat: false });
    assert.equal(freshDown.defaultPrevented, false, 'fresh KeyD after release types normally');
  });

  it('a page that moves under a mouse lying still takes no keys (Riscy 2027-01-01: back from large Social, the chat had them)', () => {
    const { doc, game, dock, input } = page();
    const on = {};
    const keep = { document: globalThis.document, add: globalThis.addEventListener };
    globalThis.document = doc;
    globalThis.addEventListener = (type, fn) => { (on[type] ||= []).push(fn); };
    try {
      setFocusFollowsMouse(true);
      mountSocialDrawer({ root: game, dock, notifier: { log: () => [], onChange: () => () => {} }, mode: 'online', canChat: () => true, width: () => 1600, height: () => 900, storage: memoryStorage() });
      const panel = dock.querySelector('.social-body');
      const move = (screenX, screenY) => on.pointermove.forEach((fn) => fn({ pointerType: 'mouse', screenX, screenY }));
      move(1500, 300);
      doc.activeElement = doc.body;
      panel.dispatch('pointerenter', { pointerType: 'mouse', buttons: 0, screenX: 1500, screenY: 300 });
      assert.equal(doc.activeElement, doc.body, 'the page moved, not the mouse');
      panel.dispatch('pointerenter', { pointerType: 'mouse', buttons: 0, screenX: 1490, screenY: 300 });
      assert.equal(doc.activeElement, input, 'the mouse came in');
    } finally {
      setFocusFollowsMouse(false);
      globalThis.document = keep.document;
      if (keep.add) globalThis.addEventListener = keep.add; else delete globalThis.addEventListener;
    }
  });

  it('large Social\'s second box is a chat box: the street takes the keys from it, and it from the other chat', () => {
    assert.equal(isChatInputElement({ classList: { contains: (c) => c === 'big-side-input' } }), true);
    assert.match(read('public/js/ui/social-big.js'), /side\.addEventListener\('pointerenter',[^\n]*handleChatHoverFocus\(e, \{ input: sideInput/);
  });

  it('wires pointerenter on the mounted Social drawer pane and respects collapsed rail / compose visibility', () => {
    const prevDoc = globalThis.document;
    const { doc, game, dock, input } = page();
    const notifier = { log: () => [], onChange: () => () => {} };
    globalThis.document = doc;
    try {
      setFocusFollowsMouse(false);
      const drawer = mountSocialDrawer({
        root: game,
        dock,
        notifier,
        mode: 'online',
        canChat: () => true,
        width: () => 1600,
        height: () => 900,
        storage: memoryStorage(),
      });
      const panel = dock.querySelector('.social-body');
      assert.ok(panel);

      // Default OFF: hovering panel does not focus input
      doc.activeElement = doc.body;
      panel.dispatch('pointerenter', { pointerType: 'mouse', buttons: 0 });
      assert.equal(doc.activeElement, doc.body);

      // Enabled + open on Local tab -> focuses #local-chat-input
      setFocusFollowsMouse(true);
      panel.dispatch('pointerenter', { pointerType: 'mouse', buttons: 0 });
      assert.equal(doc.activeElement, input);

      // Collapsed to rail -> does NOT focus hidden input
      doc.activeElement = doc.body;
      drawer.close();
      panel.dispatch('pointerenter', { pointerType: 'mouse', buttons: 0 });
      assert.equal(doc.activeElement, doc.body);

      // Open on Buddies tab (compose hidden) -> does NOT focus input
      drawer.open();
      drawer.select('buddies');
      panel.dispatch('pointerenter', { pointerType: 'mouse', buttons: 0 });
      assert.equal(doc.activeElement, doc.body);
    } finally {
      setFocusFollowsMouse(false);
      globalThis.document = prevDoc;
    }
  });

  it('is wired in game.js (app.canvas pointerenter) and classic-panes.js (lower pane pointerenter)', () => {
    const game = read('public/game.js');
    assert.match(game, /app\.canvas\.addEventListener\('pointerenter',\s*\(e\)\s*=>\s*\{[\s\S]*?handleCanvasHoverFocus\(e,/);
    const panes = read('public/js/classic/classic-panes.js');
    assert.match(panes, /lower\.addEventListener\('pointerenter',\s*onLowerHover\)/);
    assert.match(panes, /handleChatHoverFocus\(e,\s*\{[\s\S]*?input:\s*lowerInput/);
  });
});

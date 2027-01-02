/**
 * I1392 (Austin 2026-12-31): Social as big as the window, the street in it (js/ui/social-big.js). Large across the top for
 * Local, small in the corner for any other chat, a second chat beside; on a phone the street over the drawer. Your
 * Glitch stays as they are as you switch (#2293), and energy rests while you stay put.
 * Browser check: 1440 x 900, 1024 x 768, 2000 x 1100, 800 x 900, and phones at 390 x 780 and 780 x 390.
 * Run: node --test tests/social-big.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REST_AFTER_MS, STREET_SIZE_KEY, bigLayout, bigShape, createStreetSizes, dropOf, listParts, restsNow } from '../public/js/ui/social-big.js?v=9b8e374b';
import { MIN_PACK_HEIGHT, SOCIAL_STAGE_CUT, socialStage } from '../public/js/location-view.js?v=8ceb4714';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=d99c94cc';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { memoryStore, page } from './social-fake-dom.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('where the street goes', () => {
  it('takes one of three shapes', () => {
    assert.equal(bigShape({ width: 1440, height: 900 }), 'wide');
    assert.equal(bigShape({ width: 800, height: 900 }), 'stack');
    assert.equal(bigShape({ width: 390, height: 780, phone: true }), 'stack');
    assert.equal(bigShape({ width: 780, height: 390, phone: true }), 'side');
    assert.equal(bigShape({ width: 1000, height: 420 }), 'side');
  });
  it('holds the top right corner at both sizes, inside the window', () => {
    for (const [width, height] of [[960, 600], [1024, 768], [1440, 900], [2000, 1100], [3840, 2000]]) {
      for (const large of [true, false]) {
        const at = bigLayout({ width, height, large });
        const right = width - (at.street.left + at.street.width);
        assert.ok(right >= 0 && right <= 10 && at.street.top <= 10, `${width} ${large}`);
        assert.ok(at.street.width >= 300 && at.street.height >= 200);
        assert.ok(width - at.list - at.side >= 400, 'room for the chat itself');
        assert.ok(at.pad.side >= at.street.top + at.street.height, 'the second chat starts under the street');
        if (large) assert.ok(at.pad.main >= at.street.height && at.street.height < height / 2);
      }
    }
  });
  it('on an upright phone the street and the chat share the screen exactly, under the notch', () => {
    for (const large of [true, false]) {
      const at = bigLayout({ width: 390, height: 780, phone: true, large, safeTop: 47 });
      assert.equal(at.street.height + at.chat.height, 780);
      assert.equal(at.chat.top, at.street.height);
      assert.ok(at.street.height >= 140 + 47);
    }
  });
  it('#2299: keeps everything to press clear of an iPad\'s status bar', () => {
    for (const large of [true, false]) {
      const bare = bigLayout({ width: 1180, height: 820, large });
      const at = bigLayout({ width: 1180, height: 820, large, safeTop: 32 });
      assert.equal(at.pad.main, bare.pad.main + 32, 'the chat starts under the bar');
      assert.equal(at.pad.side, bare.pad.side + 32, 'the second chat too');
      assert.equal(at.street.top + at.street.height, bare.street.top + bare.street.height + 32);
    }
    const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
    assert.match(css, /html\[data-social-big="wide"\] \.big-list \{[^}]*padding: calc\(var\(--sp-4\) \+ var\(--safe-t\)\)/, 'Back to the game, at the top of the list');
  });

  it('typing leaves a strip of street over the keyboard, or none where there is no room', () => {
    const at = bigLayout({ width: 390, height: 780, phone: true, keys: { top: 0, height: 440 } });
    assert.equal(at.street.height, 116);
    assert.equal(at.chat.top + at.chat.height, 440);
    assert.equal(bigLayout({ width: 390, height: 780, phone: true, keys: { top: 0, height: 260 } }).street.height, 0);
    assert.equal(bigLayout({ width: 780, height: 390, phone: true, keys: { top: 20, height: 180 } }).chat.height, 180);
  });
  it('letting go of the edge picks the size, or goes back to the game', () => {
    assert.equal(dropOf(120, 780), 'small');
    assert.equal(dropOf(300, 780), 'large');
    assert.equal(dropOf(600, 780), 'game');
  });
  it('draws the street close: a whole Glitchen and what they say in the thinnest strip', () => {
    for (const [width, height] of [[1176, 333], [360, 210], [390, 140], [390, 116], [390, 312]]) {
      const s = socialStage({ width, height });
      const seen = height / s.scale;
      assert.ok(seen >= 229 && seen <= 401, `${width} x ${height}: ${seen}`);
      assert.ok(Math.abs(s.viewW * s.scale - width) < 2);
      assert.equal(s.canvasH, s.viewH + MIN_PACK_HEIGHT);
      assert.ok(Math.abs(s.cssHeight - height - SOCIAL_STAGE_CUT * s.scale) < 2, 'the foot of the canvas hangs under the box');
    }
    assert.ok(socialStage({ width: 1176, height: 333, sceneWidth: 900 }).viewW <= 900, 'never wider than the scene');
  });
});

describe('the size button', () => {
  it('starts large for Local and small for the rest, and keeps each on this device', () => {
    const store = memoryStore();
    const s = createStreetSizes(store);
    assert.deepEqual([s.get(true), s.get(false)], [true, false]);
    s.set(true, false);
    s.set(false, true);
    const again = createStreetSizes(store);
    assert.deepEqual([again.get(true), again.get(false)], [false, true]);
    assert.deepEqual([createStreetSizes({ getItem: () => 'junk' }).get(true), createStreetSizes(null).get(false)], [true, false]);
    assert.ok(store.getItem(STREET_SIZE_KEY));
  });
});

describe('energy', () => {
  it('rests while you sit or stay put, and falls as usual once you move or do something', () => {
    assert.equal(restsNow({ on: true, seated: true }), true);
    assert.equal(restsNow({ on: true, stillMs: REST_AFTER_MS }), true);
    assert.equal(restsNow({ on: true, stillMs: REST_AFTER_MS - 1 }), false, 'just walked');
    assert.equal(restsNow({ on: true, seated: true, busy: true }), false, 'an action from the seat');
    assert.equal(restsNow({ on: false, seated: true, stillMs: 1e9 }), false, 'in the ordinary game');
  });
});

describe('the list', () => {
  const chats = [
    { id: 'channels', rows: [{ id: 'live-help' }] },
    { id: 'groups', rows: [{ id: 'g:1' }] },
    { id: 'private', rows: [{ id: 'im:7' }] },
  ];
  it('has every chat once, and Activity and Buddies', () => {
    const parts = listParts(chats, { buddies: [{ id: 7 }] });
    assert.deepEqual(parts.map((p) => p.id), ['everyone', 'groups', 'private', 'buddies', 'more']);
    assert.deepEqual(parts.flatMap((p) => p.rows), ['local', 'global', 'live-help', 'g:1', 'im:7', 'buddies', 'activity']);
    assert.deepEqual(listParts([]).map((p) => p.id), ['everyone', 'more'], 'no empty headings');
  });
});

describe('two chats at once (js/ui/social-drawer.js)', () => {
  function mount() {
    const p = page();
    globalThis.document = p.doc;
    globalThis.CSS ||= { escape: (v) => String(v) };
    globalThis.addEventListener = () => {};
    const notifier = createNotifier({ now: () => 0, clock: () => 0, onChange: () => {} });
    const drawer = mountSocialDrawer({ root: p.game, dock: p.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 1920, height: () => 1080, canChat: () => true, streetName: () => 'Hechey Track', setData: () => {} });
    drawer.channel('global');
    drawer.open();
    drawer.select('local');
    return { ...p, drawer, input: p.doc.getElementById('local-chat-input'), form: p.doc.getElementById('local-chat-form') };
  }
  it('says words in the chat beside, and puts the chat in front and its half line back', () => {
    const { drawer, input, form } = mount();
    const heard = [];
    form.requestSubmit = () => { heard.push([drawer.showing, input.value, drawer.saying]); input.value = ''; };
    input.value = 'half a line';
    assert.equal(drawer.sayIn('global', 'hello all'), true);
    assert.deepEqual(heard, [['global', 'hello all', true]]);
    assert.equal(drawer.showing, 'local');
    assert.equal(input.value, 'half a line');
    assert.equal(drawer.saying, false);
  });
  it('keeps the words when nobody took them, and sends nothing empty or to a page that is no chat', () => {
    const { drawer, input, form } = mount();
    let n = 0;
    form.requestSubmit = () => { n += 1; };
    assert.equal(drawer.sayIn('global', 'hello'), false);
    assert.equal(drawer.sayIn('global', '   '), false);
    assert.equal(drawer.sayIn('activity', 'hello'), false);
    assert.equal(n, 1);
    assert.equal(input.value, '');
  });
  it('a chat open beside this one has no unread count', () => {
    const { drawer } = mount();
    drawer.push('global', { name: 'Ada', text: 'one', at: 1 });
    assert.equal(drawer.unread('global'), 1);
    drawer.beside('global');
    assert.equal(drawer.unread('global'), 0);
    drawer.push('global', { name: 'Ada', text: 'two', at: 2 });
    assert.equal(drawer.unread('global'), 0);
    drawer.beside('');
    drawer.push('global', { name: 'Ada', text: 'three', at: 3 });
    assert.equal(drawer.unread('global'), 1);
  });
});

describe('in the game', () => {
  const game = read('public/game.js');
  const css = read('public/style.css');
  it('stays while the game opens a window over it (Austin 2026-12-31: it bounced to the game and back)', () => {
    const block = game.slice(game.indexOf('? mountSocialBig({'), game.indexOf('function phoneSafeTop'));
    const busy = block.slice(block.indexOf('busy: () =>'), block.indexOf('windowOpen: () =>'));
    const open = block.slice(block.indexOf('windowOpen: () =>'), block.indexOf('packWindow: () =>'));
    for (const w of ['panelOnScreen()', 'panelShell?.open()', 'isScreenViewOpen()', 'isScreenFxBlocking()']) {
      assert.ok(!busy.includes(w), `${w} must not send it back to the game`);
      assert.ok(open.includes(w), `${w} keeps J and Esc for the window`);
    }
    for (const w of ["'homeEditMode'", 'cameraMode', 'transientInstance()']) assert.ok(busy.includes(w), w);
    const rules = css.slice(css.indexOf('/* === LARGE SOCIAL'), css.indexOf('/* === end LARGE SOCIAL'));
    assert.match(rules, /\.award-screen, [^{]*\.feed-picker[^{]*\{ position: fixed; \}/);
  });
  it('never sits anybody down by itself, on a computer or a phone (Austin 2027-01-01, #2293)', () => {
    const block = game.slice(game.indexOf('? mountSocialBig({'), game.indexOf('function phoneSafeTop'));
    assert.doesNotMatch(block, /seatCommand|\bsit:/);
    assert.doesNotMatch(readFileSync(new URL('../public/js/ui/social-big.js', import.meta.url), 'utf8'), /\bsit\(\)/);
    assert.match(game, /socialRests: \(\) => socialBig\?\.rests\(\) === true/);
  });
  it('keeps the way back on every shape', () => {
    const block = css.slice(css.indexOf('/* === LARGE SOCIAL'), css.indexOf('/* === end LARGE SOCIAL'));
    assert.match(block, /html\[data-social-big="stack"\] \.big-game, html\[data-social-big="side"\] \.big-game \{ display: flex !important;/);
    assert.match(block, /html\[data-social-big="wide"\] \.big-list \{ left: 0;/);
  });
  it('never squashes a line of a full log onto the next one (Austin 2027-01-01: chips and replies over the next name)', () => {
    const rule = css.match(/html\[data-social-big="wide"\] \.social-body \.social-msg\.has-face \{([^}]*)\}/)[1];
    assert.match(css, /\.social-log \{[^}]*flex-direction: column;/);
    assert.match(rule, /min-height:/);
    assert.match(rule, /flex-shrink: 0;/);
  });
});

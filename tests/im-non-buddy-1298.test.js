/**
 * #1298: Non-buddy IM handoff, /im <name>, and offline non-buddy UI fixes.
 *
 * Part A:
 *  - Clicking "Send them an IM" on a player's profile pings an open game tab over BroadcastChannel
 *    (groddle-im-handoff); if a game tab ACKs within ~250 ms, it opens the IM thread inside that
 *    tab and confirms on the profile page without triggering duplicate-session takeover. If no tab
 *    ACKs, the link falls back to navigating to /play/online/#im=<id>&name=<name>.
 *  - In-game /im <name> (and /msg, /whisper) resolves a player by character name (local street,
 *    buddies, open IMs, or site GET groddle/v1/chat/people/find) and opens their IM thread.
 *
 * Part B:
 *  - When the server refuses an IM (msg:im_no), the refused message text is restored into the
 *    input box (when empty) so the player does not lose what they typed.
 *  - Clicking "Earlier messages" preserves local system/refusal notes instead of wiping them.
 *  - An offline refusal for a non-buddy gives a helpful plain-English note (no em-dashes).
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/im-non-buddy-1298.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  IM_HANDOFF_CHANNEL,
  IM_TEXT,
  imCommand,
  refusalText,
} from '../public/js/player-im.js?v=e6c4a4ed';
import { playerImFeature } from '../public/js/features/player-im-feature.js?v=2e7a19d4';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=f002fbba';
import { createNotifier } from '../public/js/notify.js?v=52bcead0';
import { memoryStore, page } from './social-fake-dom.js';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** In-memory BroadcastChannel bus for testing multi-tab IM handoff. */
function makeBroadcastBus() {
  const peers = new Map();
  class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.onmessage = null;
      this.closed = false;
      if (!peers.has(name)) peers.set(name, new Set());
      peers.get(name).add(this);
    }
    postMessage(data) {
      if (this.closed) return;
      const copy = JSON.parse(JSON.stringify(data));
      for (const peer of [...(peers.get(this.name) || [])]) {
        if (peer !== this && !peer.closed && typeof peer.onmessage === 'function') {
          peer.onmessage({ data: copy });
        }
      }
    }
    close() {
      this.closed = true;
      peers.get(this.name)?.delete(this);
    }
  }
  return { FakeBroadcastChannel, peers };
}

function makeHarness({ buddies = [], streetPlayers = [], findPlayer = async () => ({ player: null }), imEarlier = async () => ({ lines: [], more: false }) } = {}) {
  const p = page();
  globalThis.document = p.doc;
  globalThis.CSS ||= { escape: (v) => String(v) };
  globalThis.addEventListener ||= () => {};
  const data = {};
  let drawer = null;
  const notifier = createNotifier({ now: () => 0, clock: () => 0, onChange: () => drawer?.update() });
  drawer = mountSocialDrawer({
    root: p.game,
    dock: p.dock,
    notifier,
    mode: 'online',
    storage: memoryStore(),
    width: () => 1920,
    canChat: () => true,
    streetName: () => 'Hechey Track',
    setData: (k, v) => { data[k] = v; },
  });
  const handlers = new Map();
  const sent = [];
  const client = {
    state: 'online',
    me: { id: 7, name: 'Ada' },
    players: streetPlayers,
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, []);
      handlers.get(type).push(fn);
    },
    emit(type, d) {
      for (const fn of handlers.get(type) || []) fn(d);
    },
    send(kind, payload) {
      sent.push({ t: kind, ...payload });
      return true;
    },
  };
  const sounds = [];
  const toasts = [];
  const engine = {
    mode: 'multiplayer',
    started: true,
    social: drawer,
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'realtimeHidden') return null;
      if (hook === 'buddyNames') return buddies;
      return null;
    },
    setData(k, v) { data[k] = v; },
    playSound(k) { sounds.push(k); },
    achievement() {},
    toast(t) { toasts.push(t); },
  };
  playerImFeature._setAccountFactory?.(() => ({ findPlayer, imEarlier }));
  playerImFeature.onTick(16, 1000, engine);
  return { p, drawer, client, sent, sounds, toasts, data, engine };
}

const origBroadcastChannel = globalThis.BroadcastChannel;

afterEach(() => {
  playerImFeature._reset?.();
  if (origBroadcastChannel === undefined) delete globalThis.BroadcastChannel;
  else globalThis.BroadcastChannel = origBroadcastChannel;
});

describe('#1298 part A: BroadcastChannel IM handoff and /im <name>', () => {
  it('parses /im, /msg and /whisper commands cleanly', () => {
    assert.equal(IM_HANDOFF_CHANNEL, 'groddle-im-handoff');
    assert.deepEqual(imCommand('/im Bo Peep'), { kind: 'open', name: 'Bo Peep' });
    assert.deepEqual(imCommand('/IM   Ada '), { kind: 'open', name: 'Ada' });
    assert.deepEqual(imCommand('/msg Cy'), { kind: 'open', name: 'Cy' });
    assert.deepEqual(imCommand('/whisper Dee'), { kind: 'open', name: 'Dee' });
    assert.deepEqual(imCommand('/im'), { kind: 'usage' });
    assert.equal(imCommand('/who'), null);
    assert.equal(imCommand('hello'), null);
  });

  it('game tab ACKs BroadcastChannel im_open, opens the thread, and focuses the input', () => {
    const { FakeBroadcastChannel } = makeBroadcastBus();
    globalThis.BroadcastChannel = FakeBroadcastChannel;
    const { p, drawer } = makeHarness();

    const acks = [];
    const profileChan = new FakeBroadcastChannel(IM_HANDOFF_CHANNEL);
    profileChan.onmessage = (e) => acks.push(e.data);
    profileChan.postMessage({ t: 'im_open', req: 'r1', id: 42, name: 'Zed', viewer: 7 });

    assert.equal(acks.length, 1);
    assert.equal(acks[0].t, 'im_ack');
    assert.equal(acks[0].req, 'r1');
    assert.equal(drawer.chat, 'im:42');
    assert.equal(drawer.label('im:42'), 'Zed');
    assert.equal(p.doc.activeElement, p.input);
    profileChan.close();
  });

  it('game tab ignores im_open for a different signed-in character', () => {
    const { FakeBroadcastChannel } = makeBroadcastBus();
    globalThis.BroadcastChannel = FakeBroadcastChannel;
    const { drawer } = makeHarness();

    const acks = [];
    const profileChan = new FakeBroadcastChannel(IM_HANDOFF_CHANNEL);
    profileChan.onmessage = (e) => acks.push(e.data);
    profileChan.postMessage({ t: 'im_open', req: 'r2', id: 42, name: 'Zed', viewer: 99 });

    assert.equal(acks.length, 0);
    assert.equal(drawer.has('im:42'), false);
    profileChan.close();
  });

  it('/im <name> resolves a player on the street, a buddy, or via site lookup', async () => {
    const lookedUp = [];
    const { p, drawer, engine, toasts } = makeHarness({
      buddies: [{ id: 9, name: 'Bo' }],
      streetPlayers: [{ id: 11, name: 'Cy' }],
      findPlayer: async (name) => {
        lookedUp.push(name);
        if (name.toLowerCase() === 'zed') return { player: { id: 55, name: 'Zed' } };
        return { player: null };
      },
    });

    // Street player: resolved locally without hitting site
    assert.equal(playerImFeature.chatCommand('/im cy', engine), true);
    assert.equal(drawer.chat, 'im:11');
    assert.equal(drawer.label('im:11'), 'Cy');
    assert.equal(p.doc.activeElement, p.input);
    assert.deepEqual(lookedUp, []);

    // Buddy: resolved locally
    assert.equal(playerImFeature.chatCommand('/im BO', engine), true);
    assert.equal(drawer.chat, 'im:9');
    assert.deepEqual(lookedUp, []);

    // Non-buddy off-street: resolved via site lookup
    assert.equal(playerImFeature.chatCommand('/im zed', engine), true);
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(lookedUp, ['zed']);
    assert.equal(drawer.chat, 'im:55');
    assert.equal(drawer.label('im:55'), 'Zed');

    // Missing player: toast message, no conversation
    assert.equal(playerImFeature.chatCommand('/im NobodyHere', engine), true);
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(toasts.some((t) => /NobodyHere/.test(t)));

    // Empty /im: usage hint
    assert.equal(playerImFeature.chatCommand('/im', engine), true);
    assert.ok(toasts.includes(IM_TEXT.usage));
  });

  it('site profile page buddy.js hands off via BroadcastChannel when game tab ACKs, and falls back when none answers', { skip: skipWithoutSite }, async () => {
    const buddyJs = readFileSync(sitePath('players/buddy.js'), 'utf8');
    const php = readFileSync(sitePath('src/PlayerPages.php'), 'utf8');
    assert.match(php, /data-im-name=/);
    assert.match(php, /data-im-viewer=/);

    const { FakeBroadcastChannel } = makeBroadcastBus();

    function runBuddyScript({ gameAnswers }) {
      let navigatedTo = '';
      const note = { textContent: '', dataset: {} };
      const linkListeners = {};
      const link = {
        href: '/play/online/#im=42&name=Zed',
        dataset: { imLink: '42', imName: 'Zed', imViewer: '7' },
        addEventListener(ev, fn) { linkListeners[ev] = fn; },
      };
      const form = {
        dataset: { buddyId: '42', buddyName: 'Zed', labelAdd: 'Add', labelRemove: 'Remove' },
        querySelector(sel) {
          if (sel === '[data-buddy-do]') return { dataset: {}, textContent: '', disabled: false, hidden: false };
          if (sel === 'input[name="do"]') return { value: 'add' };
          if (sel === 'input[name="_wpnonce"]') return { value: '0123456789' };
          if (sel === '.profile-buddy-note') return note;
          if (sel === '[data-im-link]') return link;
          return null;
        },
        addEventListener() {},
      };
      const sandbox = {
        BroadcastChannel: FakeBroadcastChannel,
        setTimeout,
        clearTimeout,
        window: { location: { get href() { return navigatedTo; }, set href(v) { navigatedTo = v; } } },
        document: { querySelectorAll: (sel) => (sel === '[data-buddy-form]' ? [form] : []) },
        fetch: async () => ({ ok: true, json: async () => ({}), headers: { get: () => '' } }),
      };
      sandbox.globalThis = sandbox;
      vm.runInNewContext(buddyJs, sandbox);

      let gameChan = null;
      const received = [];
      if (gameAnswers) {
        gameChan = new FakeBroadcastChannel(IM_HANDOFF_CHANNEL);
        gameChan.onmessage = (e) => {
          received.push(e.data);
          if (e.data?.t === 'im_open') gameChan.postMessage({ t: 'im_ack', req: e.data.req, id: e.data.id });
        };
      }
      let prevented = false;
      linkListeners.click?.({
        button: 0,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        defaultPrevented: false,
        preventDefault() { prevented = true; },
      });
      return {
        prevented,
        note,
        received,
        getNavigated: () => navigatedTo,
        cleanup: () => gameChan?.close(),
      };
    }

    // Case 1: game tab ACKs -> stays on profile page, shows confirmation
    const hit = runBuddyScript({ gameAnswers: true });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(hit.prevented, true);
    assert.equal(hit.received.length, 1);
    assert.equal(hit.received[0].id, 42);
    assert.equal(hit.getNavigated(), '');
    assert.match(hit.note.textContent, /Opened in your game window/i);
    hit.cleanup();

    // Case 2: no game tab -> falls back to navigating to /play/online/#im=...
    const miss = runBuddyScript({ gameAnswers: false });
    await new Promise((r) => setTimeout(r, 320));
    assert.equal(miss.prevented, true);
    assert.equal(miss.getNavigated(), '/play/online/#im=42&name=Zed');
    miss.cleanup();
  });
});

describe('#1298 part B: offline non-buddy IM draft recovery and Earlier messages notes', () => {
  it('restores the refused message text into the input box if empty, and does not overwrite new typing', () => {
    const { p, drawer, client } = makeHarness({ buddies: [] });

    // Open IM with offline non-buddy Zed (id 42)
    playerImFeature.imOpen(42, 'Zed', { mode: 'multiplayer' });
    assert.equal(drawer.chat, 'im:42');

    // Submit a message -> cleared immediately, then server refuses with offline
    p.input.value = 'Hey Zed, want to trade apples?';
    p.form.dispatch('submit');
    assert.equal(p.input.value, '');

    client.emit('msg:im_no', { t: 'im_no', reason: 'offline', with: 42, message: 'Zed is offline.' });
    assert.equal(p.input.value, 'Hey Zed, want to trade apples?', 'refused draft is restored to input');
    const noteText = drawer.lines('im:42').at(-1).text;
    assert.equal(noteText, 'Zed is offline. You can send them Mail or leave a message with their Butler.');
    assert.doesNotMatch(noteText, /[—–]/, 'no em or en dashes');

    // If the user already started typing something else before im_no arrives, keep what they typed
    p.input.value = 'Second message';
    p.form.dispatch('submit');
    p.input.value = 'Already typing something new';
    client.emit('msg:im_no', { t: 'im_no', reason: 'offline', with: 42 });
    assert.equal(p.input.value, 'Already typing something new');
  });

  it('refusalText keeps the source wording by default and gives helpful advice for offline non-buddies', () => {
    assert.equal(refusalText('offline', 'Bo'), 'Bo is offline.');
    assert.equal(
      refusalText('offline', 'Zed', '', { buddy: false }),
      'Zed is offline. You can send them Mail or leave a message with their Butler.',
    );
  });

  it('clicking Earlier messages preserves local refusal notes even when server history is empty', async () => {
    const { p, drawer, client } = makeHarness({
      buddies: [],
      imEarlier: async () => ({ lines: [], more: false }),
    });

    playerImFeature.imOpen(42, 'Zed', { mode: 'multiplayer' });
    p.input.value = 'Hello?';
    p.form.dispatch('submit');
    client.emit('msg:im_no', { t: 'im_no', reason: 'offline', with: 42 });
    assert.equal(drawer.lines('im:42').length, 1);

    const earlierBtn = p.dock.querySelector('[data-im-earlier="42"]');
    assert.ok(earlierBtn);
    earlierBtn.click();
    await new Promise((r) => setTimeout(r, 20));

    const lines = drawer.lines('im:42');
    assert.equal(lines.length, 1, 'local refusal note survives Earlier messages');
    assert.equal(lines[0].note, true);
    assert.match(lines[0].text, /Zed is offline\. You can send them Mail/);
  });

  it('clicking Earlier messages keeps local refusal notes after older history lines', async () => {
    const { p, drawer, client } = makeHarness({
      buddies: [],
      imEarlier: async () => ({
        lines: [{ id: 10, from: 42, text: 'Old hello', at: 500 }],
        more: false,
      }),
    });

    playerImFeature.imOpen(42, 'Zed', { mode: 'multiplayer' });
    p.input.value = 'Are you around?';
    p.form.dispatch('submit');
    client.emit('msg:im_no', { t: 'im_no', reason: 'offline', with: 42 });

    p.dock.querySelector('[data-im-earlier="42"]').click();
    await new Promise((r) => setTimeout(r, 20));

    const lines = drawer.lines('im:42');
    assert.equal(lines.length, 2);
    assert.equal(lines[0].text, 'Old hello');
    assert.equal(lines[1].note, true);
    assert.match(lines[1].text, /Zed is offline/);
  });
});

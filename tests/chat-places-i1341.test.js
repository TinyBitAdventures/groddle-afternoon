/**
 * I1341 (Austin 2026-12-30: "Remember it on the account"): how far you have read in each channel and group
 * chat is kept on the account, so the counts last, a line says where the new ones start, and the game and
 * the website agree.
 *
 * The site: groddle-afternoon-site src/ChatPlaces.php (on a throwaway database). The realtime server's part
 * is groddle-afternoon-server chat_places_test.go. The game: js/chat-places.js and js/ui/social-drawer.js.
 */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SITE_DIR } from '../tools/repos.mjs';
import { PLACE_TEXT, createPlaces } from '../public/js/chat-places.js?v=529a564d';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=d99c94cc';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { memoryStore, page } from './social-fake-dom.js';
import { dbSkip, engineDir, runFixture } from './php-db.js';

describe('the places on the site', { skip: dbSkip }, () => {
  const out = dbSkip ? {} : runFixture('chat-kit/places.php', [engineDir, SITE_DIR]);
  it('counts what came after the place, as the player would see it', () => {
    assert.equal(out.error, undefined);
    assert.deepEqual(out.first, { global: { lid: 101, n: 0 }, help: { lid: 0, n: 0 }, 'group:5': { lid: 102, n: 0 } }, 'the past is not news');
    assert.deepEqual(out.new.global, { lid: 101, n: 2 }, 'not your own, a blocked player\'s, a reply or a deleted line');
    assert.deepEqual(out.new['group:5'], { lid: 102, n: 1 });
    assert.deepEqual(out.moved, [1, 0, 0], 'forward only, and only in a real chat');
    assert.deepEqual(out.after.global, { lid: 103, n: 1 });
    assert.equal(out.many.n, 100);
  });
  it('gives only the chats you may read, and nothing signed out', () => {
    assert.ok(!('group:5' in out.outsider));
    assert.deepEqual(out.out, []);
    assert.deepEqual(out.left, ['global', 'help']);
    assert.equal(out.dropped, true);
  });
});

describe('the places in the game and on /chat/', () => {
  const rig = () => {
    const sent = [];
    let t = 100000;
    let due = null;
    const p = createPlaces({ send: (ch, lid) => sent.push([ch, lid]), now: () => t, later: (fn) => { due = fn; return 1; } });
    return { p, sent, tick: (ms) => { t += ms; const f = due; due = null; f?.(); } };
  };
  it('sends nothing to a server from before it', () => {
    const { p, sent } = rig();
    p.take({ global: { lid: 5, n: 2 } });
    p.read('global', 9);
    assert.deepEqual(sent, []);
    p.start({});
    assert.deepEqual(sent, [['global', 9]], 'and what was read goes once it keeps them');
  });
  it('sends a busy chat now and then, never back, and nothing it was told', () => {
    const { p, sent, tick } = rig();
    p.start({ global: 5 });
    p.read('global', 5);
    p.read('global', 6);
    p.read('global', 7);
    p.read('global', 8);
    assert.deepEqual(sent, [['global', 6]]);
    tick(3000);
    assert.deepEqual(sent, [['global', 6], ['global', 8]]);
    assert.equal(p.heard('global', 12), true);
    assert.equal(p.heard('global', 10), false);
    p.read('global', 12);
    tick(3000);
    assert.equal(sent.length, 2);
    assert.equal(p.of('global'), 12);
  });
});

describe('the line over the new ones (js/ui/social-drawer.js)', () => {
  const saved = { document: globalThis.document, addEventListener: globalThis.addEventListener };
  after(() => { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; });
  const mount = () => {
    const p = page();
    globalThis.document = p.doc;
    globalThis.addEventListener = () => {};
    let drawer = null;
    const notifier = createNotifier({ now: () => 1, clock: () => 1, onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: p.game, dock: p.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 390, canChat: () => true, streetName: () => 'Hechey Track', setData: () => {} });
    drawer.open();
    for (const id of ['global', 'group:5']) drawer.channel(id, { label: id });
    return { document: p.dock, drawer };
  };
  const said = (n, mine = false) => ({ name: `P${n}`, text: `line ${n}`, at: 1e12 + n * 1000, playerId: 10 + n, mine, rk: `l:${n}` });
  const shown = (document) => document.querySelector('.social-log').children.map((n) => (n.textContent === PLACE_TEXT.line ? 'NEW' : /line \d/.exec(n.textContent)?.[0] || '')).filter(Boolean);
  it('stands over the first new line when you come to the chat, and is gone the next time', () => {
    const { document, drawer } = mount();
    drawer.select('local');
    drawer.setLines('global', [1, 2, 3].map((n) => said(n)));
    drawer.newSince('global', 2);
    assert.equal(drawer.unread('global'), 2);
    drawer.select('global');
    assert.equal(drawer.unread('global'), 0);
    assert.deepEqual(shown(document), ['line 1', 'NEW', 'line 2', 'line 3']);
    drawer.push('global', said(4));
    assert.deepEqual(shown(document), ['line 1', 'NEW', 'line 2', 'line 3', 'line 4'], 'what comes while you read is not over it');
    drawer.select('local');
    drawer.select('global');
    assert.deepEqual(shown(document), ['line 1', 'line 2', 'line 3', 'line 4']);
  });
  it('shows in the chat that is open when the lines come, skips your own, and goes when you speak', () => {
    const { document, drawer } = mount();
    drawer.select('global');
    drawer.setLines('global', [said(1), said(2), said(3, true), said(4)]);
    drawer.newSince('global', 2);
    assert.equal(drawer.unread('global'), 0);
    assert.deepEqual(shown(document), ['line 1', 'NEW', 'line 2', 'line 3', 'line 4']);
    drawer.push('global', said(5, true));
    assert.ok(!shown(document).includes('NEW'));
  });
});

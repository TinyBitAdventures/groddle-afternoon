/**
 * I922 (Austin 2026-12-30: "for your own screen only, starting off"): Swear words in chat, Hidden or Shown
 * (js/chat-swears.js, the site's ChatSwears.php, the server's swears.go). The browser never uncovers a word: it
 * asks, the server sends, and going back to Hidden covers what is already drawn. A Snap never shows one.
 * The server's own rules are its swears_test.go.
 * Run: node --test tests/chat-swears.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=2e0e65d7';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { applyLineEdit } from '../public/js/chat-edit.js?v=95eaef73';
import { filterText } from '../public/js/word-filter.js?v=bbb92ee0';
import * as words from '../public/js/chat-swears.js?v=fd38a349';
import { memoryStore, page } from './social-fake-dom.js';
import { serverPath, sitePath, skipWithoutServer } from '../tools/repos.mjs';

const { CHAT_SWEARS_CHOICES, createChatSwears } = words;
const read = (p) => readFileSync(join(import.meta.dirname, '..', p), 'utf8');

function socket(me) {
  const on = {};
  return { me, on: (t, fn) => { (on[t] ||= []).push(fn); }, fire: (t, m) => { for (const fn of on[t] || []) fn(m); } };
}
function rig(me = { swears: false }) {
  const client = socket(me);
  const asked = [];
  const covers = [];
  const data = {};
  const s = createChatSwears();
  let answer = async (on) => ({ on, live: true });
  s.connect({ client, social: { reword: (fn) => covers.push(fn('oh shit')) }, setData: (k, v) => { data[k] = v; }, change: (on) => { asked.push(on); return answer(on); } });
  return { s, client, asked, covers, data, answer: (fn) => { answer = fn; } };
}

describe('the choice (js/chat-swears.js)', () => {
  it('starts on Hidden, and an older server has no switch', () => {
    assert.deepEqual(CHAT_SWEARS_CHOICES.map((c) => c.label), ['Hidden', 'Shown']);
    const old = rig({ id: 7 });
    assert.equal(old.s.offered(), false);
    assert.equal(old.s.get(), 'hidden');
    const r = rig();
    assert.equal(r.s.offered(), true);
    assert.equal(r.s.get(), 'hidden');
    r.client.fire('hello', { id: 7 }); // the server went back to an older one
    assert.equal(r.s.offered(), false);
  });
  it('asks the site; the server\'s word sets it, from another device too', async () => {
    const r = rig();
    assert.equal(await r.s.set('shown'), true);
    assert.deepEqual(r.asked, [true]);
    assert.equal(r.s.get(), 'shown');
    assert.equal(r.data.chatSwears, 'shown');
    r.client.fire('msg:chat_swears', { on: false });
    assert.equal(r.s.get(), 'hidden');
    assert.deepEqual(r.covers, ['oh #!@$'], 'the lines drawn are covered');
  });
  it('earlier lines a chat still holds are covered on Hidden, kept on Shown; a note is never touched', async () => {
    const r = rig();
    const lines = [{ lid: 1, text: 'oh shit' }, { note: true, text: 'shit' }];
    assert.deepEqual(r.s.held(lines), [{ lid: 1, text: 'oh #!@$' }, { note: true, text: 'shit' }]);
    await r.s.set('shown');
    assert.equal(r.s.held(lines), lines);
    assert.match(read('public/js/features/groups-feature.js'), /const held = chat\.earlier \? chatSwears\.held\(chat\.lines\)/);
    assert.match(read('public/js/features/player-im-feature.js'), /mergeEarlierIms\(s\.lines, chatSwears\.held\(/);
  });
  it('goes back when the site refuses, and a slow first answer never undoes a later press', async () => {
    const r = rig();
    r.answer(async () => { throw new Error('no'); });
    assert.equal(await r.s.set('shown'), false);
    assert.equal(r.s.get(), 'hidden');
    const waits = [];
    r.answer((on) => new Promise((res) => waits.push(() => res({ on }))));
    const a = r.s.set('shown');
    const b = r.s.set('hidden');
    waits[1]();
    await b;
    waits[0]();
    await a;
    assert.equal(r.s.get(), 'hidden');
  });
  it('plain words', () => {
    for (const w of Object.values(words).filter((v) => typeof v === 'string')) assert.doesNotMatch(w, /[—–]|glitch/i, w);
  });
});

describe('what is on screen', () => {
  const t = page();
  let drawer;
  const saved = {};
  before(() => {
    for (const k of ['document', 'CSS', 'requestAnimationFrame']) saved[k] = globalThis[k];
    Object.assign(globalThis, { document: t.doc, CSS: { escape: (x) => x }, requestAnimationFrame: (fn) => fn() });
    drawer = mountSocialDrawer({ root: t.game, dock: t.dock, notifier: createNotifier({}), mode: 'online', storage: memoryStore(), width: () => 1920, streetName: () => 'Hechey Track' });
  });
  after(() => Object.assign(globalThis, saved));
  it('your own Local line takes the words back with its id', () => {
    drawer.push('local', { name: 'Ada', text: 'oh #!@$ yes', mine: true });
    assert.equal(drawer.claimLine('local', filterText('oh shit yes'), 'l:200', 'oh shit yes'), true);
    assert.equal(drawer.lines('local').at(-1).text, 'oh shit yes');
  });
  it('Hidden again covers Local lines and thread replies, never a note', () => {
    drawer.push('local', { name: 'Bo', playerId: 9, text: 'holy shit', rk: 'l:201' });
    drawer.threads.connect({ send: () => true });
    drawer.threads.setReplies('l:201', [{ name: 'Bo', playerId: 9, text: 'shit yes', rk: 'l:202' }]);
    drawer.reword(filterText);
    assert.deepEqual(drawer.lines('local').slice(-2).map((l) => l.text), ['oh #!@$ yes', 'holy #!@$']);
    assert.equal(drawer.threads.get('l:201').replies[0].text, '#!@$ yes');
  });
  it('the site\'s covered answer to your own edit keeps the words the server sent for it', () => {
    const line = [{ lid: 5, text: 'utter shit', edited: 4000 }];
    assert.equal(applyLineEdit(line, { lid: 5, text: 'utter #!@$', edited: 4000 })[0].text, 'utter shit');
    assert.equal(applyLineEdit(line, { lid: 5, text: 'utter #!@$', edited: 5000 })[0].text, 'utter #!@$', 'a later edit is itself');
    assert.equal(applyLineEdit(line, { lid: 5, text: 'better', edited: 4000 })[0].text, 'better');
  });
  it('a Snap covers the bubbles it catches, and puts them back', () => {
    const fn = read('public/game.js').match(/function withoutHighlights\(fn\) \{[\s\S]*?\n\}/)[0];
    const seen = [];
    const fx = (text) => ({ _speechFx: { body: { text, destroyed: false } } });
    const speechBubbles = [fx('holy shit'), fx('hello')];
    const env = { shownHighlights: () => [], hoveredSignBoard: null, setSignpostHover() {}, app: null, world: null, filterText, speechBubbles, withoutWorldLabels: (_, f) => f() };
    const run = new Function(...Object.keys(env), `${fn}; return withoutHighlights;`)(...Object.values(env));
    run(() => { seen.push(...speechBubbles.map((b) => b._speechFx.body.text)); });
    assert.throws(() => run(() => { throw new Error('no picture'); }));
    assert.deepEqual(seen, ['holy #!@$', 'hello']);
    assert.deepEqual(speechBubbles.map((b) => b._speechFx.body.text), ['holy shit', 'hello']);
  });
});

describe('the site and the server', () => {
  it('the account\'s own, signed in only, never on the website\'s ticket', () => {
    const php = readFileSync(sitePath('src/ChatSwears.php'), 'utf8');
    assert.equal([...php.matchAll(/#\[Route\(Method::(\w+), '([^']+)', policy: new Policy\(Access::SignedIn\)\)\]/g)].map((m) => m.slice(1).join(' ')).join(', '),
      'Get /groddle/v1/account/swears, Put /groddle/v1/account/swears');
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new ChatSwears\(\$minn\)/);
    assert.match(readFileSync(sitePath('src/RealtimeTicket.php'), 'utf8'), /!isset\(\$payload\['via'\]\) && ChatSwears::on\(/);
  });
  it('the server never sends a website socket the words', { skip: skipWithoutServer }, () => {
    assert.match(readFileSync(serverPath('swears.go'), 'utf8'), /func \(h \*Hub\) swearsLocked\(cl \*Client\) bool \{ return [^\n]*!cl\.web && /);
  });
});

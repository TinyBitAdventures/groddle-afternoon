/**
 * "A round of small things" for chat (Austin 2026-12-30): spoilers (I587), quoting the line you answer, the dots
 * while somebody writes in a small chat, a few words of status (I1346) and the Team mark (I1008).
 *
 * The realtime server's part is groddle-afternoon-server chat_typing_test.go.
 */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SITE_DIR } from '../tools/repos.mjs';
import { coverSpoilers, quoteOf, spoilerCommand, styleRanges, withoutBoldMarks } from '../public/js/chat-style.js?v=ca497465';
import { createTyping, typingText } from '../public/js/chat-typing.js?v=7dd64dc9';
import { typingFrame, typingTab } from '../public/js/features/chat-typing-feature.js?v=d3459827';
import * as marks from '../public/js/name-marks.js?v=67512463';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=f4f1b7d6';
import { createNotifier } from '../public/js/notify.js?v=93a427f6';
import { memoryStore, page } from './social-fake-dom.js';
import { dbSkip, engineDir, runFixture } from './php-db.js';

describe('spoilers and quotes (js/chat-style.js)', () => {
  it('covers what stands between two bars, and nothing else', () => {
    for (const [said, shown] of [
      ['It is ||under the *old* bridge||!', 'It is (spoiler)!'], ['||one|| and ||two||', '(spoiler) and (spoiler)'], ['(||shh||)', '((spoiler))'],
      // Bars inside a word would join it once they are gone, past the word filter; spaces, no words and code are not spoilers.
      ['a||b||', 'a||b||'], ['||a||b', '||a||b'], ['|| x ||', '|| x ||'], ['||||', '||||'], ['`||x||`', '`||x||`'], ['||a\nb||', '||a\nb||'],
    ]) assert.equal(coverSpoilers(said), shown);
    assert.deepEqual(styleRanges('x ||y||').filter((r) => r.spoiler != null).map((r) => [r.from, r.to]), [[4, 5]]);
  });
  it('/spoiler covers each line it says', () => {
    assert.equal(spoilerCommand('/spoiler it was\nthe ||Butler||'), '||it was||\n||the Butler||');
    assert.equal(spoilerCommand('/spoiler'), '');
    assert.equal(spoilerCommand('/spoilers x'), null);
  });
  it('a quote is one line of theirs, calls nobody and gives no spoiler away', () => {
    assert.equal(quoteOf('Ada', '> Bo: hi\n@Bo yes\n*it is*'), '> Ada: Bo yes *it is*\n');
    const long = quoteOf('Ada', `||secret|| ${'word '.repeat(60)}`);
    assert.ok(long.length < 170 && long.endsWith('…\n') && !long.includes('secret'));
    assert.equal(withoutBoldMarks('> Ada: hi\n**yes** ||no||'), 'yes (spoiler)', 'a bubble shows only your own words');
  });
});

describe('the dots (js/chat-typing.js)', () => {
  it('tells now and then, only a server that takes it, and never of a command', () => {
    let t = 0;
    const sent = [];
    const p = createTyping({ send: (c) => sent.push(c), now: () => t, later: () => 0, cancel: () => {} });
    p.typed('group:5', 'he');
    p.live = true;
    for (const text of ['', '/home', 'he', 'hel']) p.typed('group:5', text);
    assert.deepEqual(sent, ['group:5']);
    t = 3000;
    p.typed('group:5', 'hell');
    p.sent('group:5');
    p.typed('group:5', 'w');
    assert.equal(sent.length, 3);
  });
  it('says who, until they are done', () => {
    const timers = [];
    const p = createTyping({ send: () => {}, later: (fn) => timers.push(fn), cancel: () => {} });
    p.heard('group:5', 8, 'Ada');
    p.heard('group:5', 9, 'Bo');
    assert.equal(p.text('group:5'), 'Ada and Bo are writing');
    p.said('group:5', 8);
    assert.equal(p.text('group:5'), 'Bo is writing');
    timers[1]();
    assert.equal(p.text('group:5'), '');
    assert.equal(typingText(['a', 'b', 'c']), '3 people are writing');
  });
  it('is for small chats only', () => {
    assert.deepEqual(['im:9', 'group:5', 'global', 'local', 'party'].map(typingFrame), [{ with: 9 }, { channel: 'group:5' }, null, null, null]);
    assert.deepEqual([typingTab({ with: 7, id: 7 }), typingTab({ channel: 'group:5', id: 7 })], ['im:7', 'group:5']);
  });
});

describe('in the drawer', () => {
  const saved = { document: globalThis.document, addEventListener: globalThis.addEventListener };
  after(() => { marks.setTeam([]); marks.setStatusWords({}); for (const [k, v] of Object.entries(saved)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; });
  it('a covered spoiler, the Team mark, a status in Buddies, and who writes', () => {
    const p = page();
    globalThis.document = p.doc;
    globalThis.addEventListener = () => {};
    let drawer = null;
    const notifier = createNotifier({ now: () => 1, clock: () => 1, onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: p.game, dock: p.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 390, canChat: () => true, streetName: () => 'Hechey Track', setData: () => {} });
    drawer.open();
    drawer.channel('global', { label: 'Global' });
    drawer.select('global');
    drawer.setLines('global', [{ name: 'Ada', text: 'It was ||the Butler||', at: 1e12, playerId: 8, rk: 'l:1' }]);
    const box = p.dock.querySelector('.chat-spoiler');
    assert.equal(box.getAttribute('data-spoiler'), 'covered');
    assert.equal(box.getAttribute('role'), 'button');
    assert.equal(p.dock.querySelector('.team-mark'), null);
    marks.setTeam([8]);
    assert.equal(p.dock.querySelector('.team-mark').textContent, 'Team');
    drawer.setLines('global', [
      { name: 'Austin', text: 'hi', at: 1e12, playerId: 1, rk: 'l:2' },
      { name: 'Ada', text: 'It was ||the Butler||', at: 1e12 + 1, playerId: 8, rk: 'l:1' },
    ]);
    marks.setTeam([1, 8], { 1: 'Dev' });
    assert.deepEqual(
      p.dock.querySelectorAll('.team-mark').map((n) => [n.textContent, n.getAttribute('title')]),
      [['Dev', 'Game developer'], ['Team', marks.TEAM_TEXT.tip]],
    );
    assert.deepEqual([marks.teamLabel(1), marks.teamLabel(8)], ['Dev', 'Team']);
    const typing = createTyping({ send: () => {}, onChange: (id) => drawer.typingIn(id), later: () => 0, cancel: () => {} });
    drawer.setTyping(typing);
    typing.heard('global', 9, 'Bo');
    assert.equal(p.dock.querySelector('[data-social-typing]').textContent, 'Bo is writing');
  });
  it('a status ends by itself, and is told as text', () => {
    marks.setStatusWords({ 8: { text: 'cooking', until: Date.now() + 1000 }, 9: { text: 'gone', until: 5 } });
    assert.deepEqual([marks.statusWord(8), marks.statusWord(9)], ['cooking', '']);
    marks.setStatusWord(8, '', 0);
    assert.equal(marks.statusWord(8), '');
  });
});

describe('the site', { skip: dbSkip }, () => {
  const out = dbSkip ? {} : runFixture('chat-kit/marks.php', [engineDir, SITE_DIR]);
  it('keeps a few filtered words for the hours picked', () => {
    assert.equal(out.error, undefined);
    assert.equal(out.set[0], 200);
    assert.match(out.set[1].text, /^cooking pies [#!@$%&*]+$/);
    assert.deepEqual(out.bad, ['groddle_status_bad', 'groddle_status_bad', true]);
    assert.ok(out.long <= 60);
    assert.deepEqual(Object.keys(out.all), ['7', '8']);
    assert.deepEqual(out.ended, []);
    assert.equal(out.many, 'groddle_status_slow');
  });
  it('says who is on the team by the account, and covers spoilers in what it draws', () => {
    assert.deepEqual(out.team, [1]);
    assert.deepEqual(out.plain, ['It is (spoiler)!', '> Ada: hi', 'a||b||', '(spoiler) (spoiler)']);
    assert.match(out.html, /<details class="chat-spoiler-plain"><summary>Spoiler<\/summary>&lt;i&gt;him&lt;\/i&gt;<\/details>/);
  });
});

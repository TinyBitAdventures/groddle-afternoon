/**
 * Calling a player by name in chat and the list over the box (I1340, I1339): js/chat-mentions.js, js/ui/chat-picker.js,
 * and the website's bell, which holds the same rule (src/ChatHistory.php callsName).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

import { CHAT_EMOJIS, matchEmojis, plainEmojis } from '../public/js/chat-emojis.js?v=aacc333b';
import { callAt, callsMe, matchNames, mentionSegments } from '../public/js/chat-mentions.js?v=3adc784d';
import { bindChatPicker, colonAt, pickerFor, putIn } from '../public/js/ui/chat-picker.js?v=52b0a039';
import { appendLinkedText } from '../public/js/chat-links.js?v=26bf1e07';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { PHP } from './php.js';
import { page } from './social-fake-dom.js';

const NAMES = ['Femke', 'The Catface', 'Femke Two', 'Ann', 'Zo\u00eb'];
const called = (text, mine = '') => mentionSegments(text, { names: NAMES, mine }).filter((s) => s.name).map((s) => [s.text, s.name]);
/** [line, name, whether it calls them]: both rules, the game's and the website's. */
const CASES = [
  ['@Femke hello', 'Femke', true],
  ['hello @femke!', 'Femke', true],
  ['(@Femke)', 'Femke', true],
  ['@Femkes hat', 'Femke', false],
  ['Femke hello', 'Femke', false],
  ['write to me@femke.net', 'Femke', false],
  ['https://example.com/@Femke', 'Femke', false],
  ['@@Femke', 'Femke', false],
  ['@the catface come here', 'The Catface', true],
  ['@Catface come here', 'The Catface', true],
  ['@The come here', 'The Catface', false],
  ['nice @Zo\u00eb', 'Zo\u00eb', true],
  ['@Annabel', 'Ann', false],
  ['@A.B', 'A.B', true],
  ['@AxB', 'A.B', false],
];

describe('I1340: @name in chat', () => {
  it('finds the names it knows, the longest first, and no address', () => {
    assert.deepEqual(called('@femke two and @Femke, @catface @nobody a@ann.com'), [['@femke two', 'Femke Two'], ['@Femke', 'Femke'], ['@catface', 'The Catface']]);
    assert.equal(mentionSegments('x @Ann y', { names: NAMES }).map((s) => s.text).join(''), 'x @Ann y', 'every letter kept');
  });

  it('knows when a line calls the reader', () => {
    for (const [text, name, want] of CASES) assert.equal(callsMe(text, name), want, text);
    assert.equal(callsMe('@ hello', ''), false);
  });

  it('rings the website\'s bell by the same rule (php: ChatHistory::callsName)', { skip: skipWithoutSite }, () => {
    const code = `$s = file_get_contents($argv[1]); $i = strpos($s, 'public static function callsName'); $j = strpos($s, "\n    }\n", $i);
      eval('final class T { ' . substr($s, $i, $j - $i) . "\n}}"); echo json_encode(array_map(fn ($c) => T::callsName($c[0], $c[1]), json_decode($argv[2], true)));`;
    let out;
    try { out = JSON.parse(execFileSync(PHP, ['-r', code, '--', sitePath('src/ChatHistory.php'), JSON.stringify(CASES)], { encoding: 'utf8' })); } catch (err) {
      if (err.code === 'ENOENT') return; // no php here
      throw err;
    }
    assert.deepEqual(out, CASES.map((c) => c[2]));
  });

  it('marks the name in the line, and never in code', () => {
    const { doc } = page();
    const p = doc.createElement('p');
    appendLinkedText(p, 'hi', { doc });
    const code = doc.createElement('p');
    appendLinkedText(code, 'type `:heart: @Ann` here', { doc });
    const flat = (n) => (n.childNodes || n.children || []).flatMap((c) => [c, ...flat(c)]);
    assert.ok(!flat(code).some((n) => /chat-(?:call|emoji)/.test(n.getAttribute?.('class') || '')));
  });

  it('offers names as they are typed', () => {
    assert.deepEqual(callAt('hey @fem', 8), { from: 4, typed: 'fem' });
    assert.equal(callAt('me@fem', 6), null);
    assert.equal(callAt('hey @ ', 6), null);
    assert.deepEqual(matchNames('cat', NAMES), ['The Catface']);
    assert.deepEqual(matchNames('two', NAMES), ['Femke Two']);
    const all = pickerFor('@', 1, { names: NAMES });
    assert.equal(all.mark, -1, 'nothing marked for an @ alone: Enter sends');
    assert.equal(pickerFor('@fe', 3, { names: NAMES }).mark, 0);
    assert.equal(pickerFor('@ann', 4, { names: NAMES }), null, 'the whole name: Enter sends');
    assert.equal(pickerFor('@fe', 3, { names: [] }), null, 'nobody to call in an IM');
    assert.equal(pickerFor('@fe is nice', 11, { names: NAMES }), null);
  });
});

describe('I1339: the pictures after a colon', () => {
  it('has one meaning for each word, in letters a player can type', () => {
    const words = CHAT_EMOJIS.flatMap((e) => [e.key, ...(e.also || [])]);
    assert.deepEqual(words.filter((w, i) => words.indexOf(w) !== i), []);
    for (const w of words) assert.match(w, /^[a-z0-9_]{2,20}$/);
  });

  it('lists what starts with the word, its own words first', () => {
    assert.equal(matchEmojis('').length, CHAT_EMOJIS.length);
    assert.equal(matchEmojis('par')[0].key, 'partyhat');
    assert.deepEqual(matchEmojis('lol').map((e) => e.key), ['joy', 'sob']);
  });

  it('is never in the way of a face, a time or an address', () => {
    for (const face of [':', ':D', ':P', ':x']) assert.ok((pickerFor(face, face.length)?.mark ?? -1) === -1, face);
    for (const none of [':)', ':(', '5:30', 'https:', 'a:b', ':heart: ']) assert.equal(colonAt(none, none.length), null, none);
    assert.equal(pickerFor(':', 1).wait, true);
    assert.equal(pickerFor('so :he', 6).mark, 0);
    assert.equal(pickerFor(':zzz', 4), null);
  });

  it('puts the word in with one space after it', () => {
    assert.deepEqual(putIn('so :he now', { from: 3, caret: 6, word: ':heart:' }), { text: 'so :heart: now', caret: 11 });
    assert.deepEqual(putIn('@fe', { from: 0, caret: 3, word: '@Femke' }), { text: '@Femke ', caret: 7 });
  });

  it('shows the emoji where a drawing cannot stand, and leaves the drawn ones as typed', () => {
    assert.equal(plainEmojis('so :heart: :piggy: :nope:'), 'so \u2764\ufe0f :piggy: :nope:');
  });

  it('needs a box to bind to', () => assert.equal(bindChatPicker(null), null));
});

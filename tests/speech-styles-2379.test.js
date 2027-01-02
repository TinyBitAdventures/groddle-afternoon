/** #2379: the bubble over a player wears the bold, italic, struck and code words the chat does. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chatBubble, chatBubbleText } from '../public/js/ui/chat-input.js?v=f9d7e0d3';
import { drawSpeechMarks, speechMarks, taggedSpeech } from '../public/js/speech-styles.js?v=f650c3a1';

const worn = (line) => {
  const b = chatBubble(line);
  return (b.runs || []).map((r) => `${b.text.slice(r.from, r.to)}:${['bold', 'italic', 'struck', 'code'].filter((k) => r[k]).join('+')}`);
};

describe('#2379: a chat line as its bubble shows it', () => {
  it('a plain line has no runs and the words it always had', () => {
    for (const line of ['hello there', '5 * 3 * 2', 'snake_case ^_^', 'https://x.org/a_b_c', 'y'.repeat(400)]) {
      assert.deepEqual(chatBubble(line), { text: chatBubbleText(line) }, line);
    }
  });
  it('the marks go and the words wear the style', () => {
    assert.equal(chatBubble('a **b** *c* ~~d~~ `e_f`').text, 'a b c d e_f');
    assert.deepEqual(worn('a **b** *c* ~~d~~ `e_f` ***g***'), ['b:bold', 'c:italic', 'd:struck', 'e_f:code', 'g:bold+italic']);
    assert.deepEqual(worn('*waves*'), ['*waves*:italic'], 'an action keeps its stars, as in the chat');
  });
  it('an address, a spoiler and a code block are not read for marks', () => {
    assert.equal(chatBubble('https://x.org/__a__/b **c**').text, 'https://x.org/__a__/b c');
    assert.deepEqual(worn('||secret *x*|| *y*'), ['y:italic']);
    assert.equal(chatBubble('||secret|| *y*').text, '(spoiler) y');
    assert.deepEqual(worn('```\n*a*\n```\n*b* c'), ['b:italic']);
  });
  it('emoji words, empty lines and a long line keep the runs on their words', () => {
    assert.deepEqual(worn(':heart: **one**\n\n_two_'), ['one:bold', 'two:italic']);
    const long = chatBubble(`**${'word '.repeat(80)}end**`);
    assert.ok(long.text.endsWith('…') && long.text.length <= 241);
    assert.deepEqual(long.runs.map((r) => [r.from, r.to]), [[0, long.text.length - 1]]);
  });
});

describe('#2379: drawn in the one Text', () => {
  it('a tag a player types is words, whatever it is called', () => {
    const line = '<wb> </w> <constructor> ';
    const t = taggedSpeech(`${line}x`, [{ from: line.length, to: line.length + 1, bold: true }]);
    const [tag] = Object.keys(t.tagStyles);
    assert.equal(t.text, `${line}<${tag}>x</${tag}>`);
    assert.ok(!line.includes(tag));
    assert.equal(t.tagStyles.constructor, undefined);
    assert.equal(taggedSpeech('plain', []), null);
  });
  it('a stroke follows its words over a wrap, which drops the spaces at the line\'s end', () => {
    const text = 'aa bb cc';
    const marks = speechMarks(text, [{ from: 3, to: 8, struck: true }], [[{ text: 'aa ', width: 30 }, { text: 'bb', width: 20 }], [{ text: 'cc', width: 20 }]], 17);
    assert.deepEqual(marks.map((m) => [m.kind, m.x, m.w, m.y > 17]), [['struck', 30, 20, false], ['struck', 0, 20, true]]);
  });
  it('only struck and code words take a second thing to draw', () => {
    assert.equal(drawSpeechMarks(null, null, 'x', [{ from: 0, to: 1, bold: true }], {}), null);
  });
  it('a line with no runs is made as it always was, and what is drawn goes with the bubble', () => {
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(game, /const tagged = speech\.runs\?\.length \? taggedSpeech\(text, speech\.runs\) : null;/);
    assert.match(game, /\.\.\.\(tagged \? \{ tagStyles: tagged\.tagStyles, padding: STYLED_PAD \} : \{\}\),/);
    assert.match(game, /bubble\.addChild\(marks\);/);
    assert.match(game, /bubble\.destroy\(\{ children: true \}\)/);
  });
});

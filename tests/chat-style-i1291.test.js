/**
 * I1291: bold and italic words in chat (js/chat-style.js, drawn by js/chat-links.js). One rule and one table of
 * cases (fixtures/chat-style-cases.json) for the game and the website, which draws its chat with the game's own
 * module (Extension.php MODULE_IMPORTS); the marks never put together a word the word filter would have hidden;
 * the DOM is text nodes and elements only; links, Snap cards, emoji and the line itself are as before.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { styleRanges, withoutBoldMarks } from '../public/js/chat-style.js?v=ca497465';
import { appendLinkedText, linkifyTextNodes } from '../public/js/chat-links.js?v=abc82c0a';
import { chatBubbleText } from '../public/js/ui/chat-input.js?v=d93172fe';
import { GAME_LINK_WRAP } from '../public/js/chat-game-links.js?v=da4855c4';
import { filterText, hasBadWord } from '../public/js/word-filter.js?v=bbb92ee0';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { FakeEl, page } from './social-fake-dom.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const { cases } = JSON.parse(read('tests/fixtures/chat-style-cases.json'));

const tag = (text, { bold, italic, struck, code }) => {
  let t = code ? `<c>${text}</c>` : text;
  if (struck) t = `<s>${t}</s>`;
  if (italic) t = `<i>${t}</i>`;
  return bold ? `<b>${t}</b>` : t;
};
const marked = (s) => (styleRanges(s) || [{ from: 0, to: s.length }]).map((r) => tag(s.slice(r.from, r.to), r)).join('');
/** What a line reads as once drawn. */
const shown = (s) => (styleRanges(s) || [{ from: 0, to: s.length }]).map((r) => s.slice(r.from, r.to)).join('');

/** A drawn line back as the table writes it, from its elements. */
function drawn(text, opts = {}) {
  const { doc } = page();
  const p = new FakeEl('p');
  appendLinkedText(p, text, { doc, ...opts });
  const walk = (n) => {
    if (n.nodeType === 3 || typeof n === 'string') return n.nodeValue ?? n.textContent ?? String(n);
    const kids = [...(n.childNodes || n.children || [])].map(walk).join('') || n.textContent || '';
    const name = String(n.tagName || '').toLowerCase();
    const as = { em: 'i', strong: 'b', del: 's', code: 'c', ul: 'ul', ol: 'ol', li: 'li', blockquote: 'q', pre: 'pre' }[name];
    return as ? `<${as}>${kids}</${as}>` : name === 'a' ? `[${kids}]` : kids;
  };
  return { html: [...p.childNodes].map(walk).join(''), p };
}

describe('the rule (js/chat-style.js)', () => {
  for (const [typed, want] of cases) it(JSON.stringify(typed), () => assert.equal(marked(typed), want));

  it('never makes a word the filter would have hidden: the filter reads what is typed', () => {
    // Made of the filter's own pieces: letters of a hidden word, its joiners, the marks, a space.
    const bits = ['f', 'u', 'c', 'k', 'fu', 'ck', 'a', 's', 'ss', 'sh', 'i', 't', '5', '!', '@', '$', '*', '*', '*', '*', '*', '**', '**', '_', '_', '~~', '~~', '`', '`', '.', '-', "'", '(', ')', ' '];
    let seed = 7;
    const next = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    let styled = 0;
    const slipped = [];
    for (let i = 0; i < 300000; i += 1) {
      const line = Array.from({ length: 3 + next(9) }, () => bits[next(bits.length)]).join('');
      const out = shown(line);
      if (out === line) continue;
      styled += 1;
      if (hasBadWord(out) && !hasBadWord(line)) slipped.push(line);
    }
    assert.ok(styled > 4000, `${styled} lines styled`);
    assert.deepEqual(slipped.slice(0, 10), [], `${slipped.length} slipped`);
  });

  it('a line the filter has been over keeps its row of symbols whole', () => {
    for (const w of ['fuck', 'fucker', 'fucking', 'motherfucker']) {
      const line = filterText(`well ${w} and ${w}`);
      assert.equal(marked(line), line, line);
      assert.equal(shown(filterText(`the *${w}* gate`)).replaceAll('*', ''), filterText(`the *${w}* gate`).replaceAll('*', ''));
    }
  });

  it('is quick on a long line of stars', () => {
    const from = performance.now();
    for (const s of ['*a '.repeat(333), '*'.repeat(1000), '*a* '.repeat(250), '**a *b* '.repeat(125), '_a '.repeat(333), `a*${'!'.repeat(990)}`]) styleRanges(s);
    assert.ok(performance.now() - from < 200);
  });
});

describe('drawn in a chat (js/chat-links.js appendLinkedText)', () => {
  it('draws every case with elements and text nodes, and nothing a player typed as a tag', () => {
    for (const [typed, want] of cases) {
      const { html, p } = drawn(typed);
      assert.equal(html, want, typed);
      assert.ok(!p.querySelector('img'));
    }
    assert.doesNotMatch(read('public/js/chat-links.js') + read('public/js/chat-style.js'), /innerHTML|insertAdjacentHTML/);
  });

  it('keeps links whole, inside bold and italic and beside them', () => {
    assert.equal(drawn('*see https://example.com/a_b*c_d/ now*').html, '<i>*see [https://example.com/a_b*c_d/] now*</i>');
    assert.equal(drawn('go **see https://example.com/x now** ok').html, 'go <b>see [https://example.com/x] now</b> ok');
    assert.equal(drawn('**https://example.com/x**').html, '<b>[https://example.com/x]</b>');
    const plain = 'https://example.com/*a*/_b_/ and www.example.com/_c_';
    assert.equal(drawn(plain).html, '[https://example.com/*a*/_b_/] and [www.example.com/_c_]');
    assert.equal(drawn('**bold** https://example.com/x').p.querySelector('a').getAttribute('href'), 'https://example.com/x');
  });

  it('keeps a link to an item, named by the game, and an emoji inside a style', () => {
    const link = `${GAME_LINK_WRAP}item|pickle|Pick*le_s*${GAME_LINK_WRAP}`;
    const plain = drawn(`have a ${link} *now* ok`);
    assert.match(plain.html, /^have a \[Pick.*\] <i>now<\/i> ok$/);
    assert.match(drawn(`**a ${link} please** ok`).html, /^<b>a \[.*\] please<\/b> ok$/);
    const kazoo = drawn('play **the :kazoo: loudly** ok').p;
    assert.equal(kazoo.querySelector('strong').childNodes.length, 3, 'words, the emoji, words');
  });

  it('I1336: lists, quotes and code blocks stand under each other, their words styled and linked', () => {
    assert.equal(drawn('bring:\n- *three* lemons\n- a https://example.com/x jug\nthanks').html, 'bring:<ul><li><i>three</i> lemons</li><li>a [https://example.com/x] jug</li></ul>thanks');
    const ol = drawn('3. mine\n4. cook');
    assert.equal(ol.html, '<ol><li>mine</li><li>cook</li></ol>');
    assert.deepEqual(ol.p.querySelectorAll('li').map((l) => l.getAttribute('value')), ['3', '4']);
    assert.equal(drawn('> is it *open*?\n> really\nyes').html, '<q>is it <i>open</i>?\nreally</q>yes');
    assert.equal(drawn('```js\na * b\n- *c*\n```\nok').html, '<pre><c>a * b\n- *c*</c></pre>ok');
    assert.equal(drawn('- one\n- two\n1. three\n2. four').html, '<ul><li>one</li><li>two</li></ul><ol><li>three</li><li>four</li></ol>');
    // One line alone is a signature, an answer, a face or a wave.
    for (const same of ['- Mab', '1. yes', '* waves', '>_<', '>:( no', '>tfw', '```\nnever closed', 'a\nb', '- one\n1. two']) assert.equal(drawn(same).html, same);
    assert.equal(drawn('- one\n- two', { styles: false }).html, '- one\n- two');
  });

  it('I1336: a link reads its own words, never the words of another address', () => {
    const { html, p } = drawn('see [the **big** map](https://example.com/m).');
    assert.equal(html, 'see [the **big** map].');
    assert.equal(p.querySelector('a').getAttribute('href'), 'https://example.com/m');
    assert.equal(drawn('[a](https://example.com/a) and [b](https://example.com/b)').html, '[a] and [b]');
    for (const same of ['[pie](javascript:x)', '[pie](not a link)', 'un[pie](x)']) assert.equal(drawn(same).html, same);
    assert.equal(drawn('[https://example.com/a](https://example.org/b)').html.includes('example.org'), true, 'both addresses show');
    assert.equal(drawn('```\n[a](https://example.com/a)\n```').html, '<pre><c>[a]([https://example.com/a])</c></pre>');
    assert.equal(drawn('f[u](https://example.com/a) x').html, 'f[u]([https://example.com/a]) x', 'the marks stay where they part letters');
  });

  it('leaves what is no chat line as typed: a report, a notice, the Activity feed', () => {
    assert.equal(drawn('press *this* **twice**', { styles: false }).html, 'press *this* **twice**');
    assert.match(read('public/js/ui/reports-sheet.js'), /appendLinkedText\(words, m\.body, \{ doc, styles: false \}\)/);
    assert.match(read('public/js/phone/companion.js'), /appendLinkedText\(body, text, \{ doc, styles: false \}\)/);
    const { doc } = page();
    const row = new FakeEl('div');
    row.append(doc.createTextNode('a *b* https://example.com/x'));
    linkifyTextNodes(row, { doc });
    assert.match(row.textContent, /a \*b\*/);
  });

  it('every chat draws its lines through it: Local and Global, group chats, parties, IMs and the website', () => {
    for (const f of ['public/js/ui/social-drawer.js', 'public/js/features/groups-feature.js', 'public/js/features/party-feature.js', 'public/js/features/realtime-feature.js']) assert.match(read(f), /appendLinkedText\((?:p|li), (?:String\(line\.text \?\? ''\)|line\.text)/, f);
  });

  it("the website's chat uses the game's own module, so there is no second copy of the rule", { skip: skipWithoutSite }, () => {
    const app = join(SITE_DIR, 'community/chat-app.js');
    assert.ok(existsSync(app));
    const js = readFileSync(app, 'utf8');
    assert.match(js, /import\('\/js\/chat-links\.js'\)/);
    assert.match(js, /links\.appendLinkedText\(node, String\(text \|\| ''\), \{ doc: document \}\)/);
    // The rail's one-line preview is a plain style, as a bubble is; a game without the rule yet leaves it as typed.
    assert.match(js, /links\?\.withoutBoldMarks\?\.\(text\) \?\? text/);
    assert.match(readFileSync(join(SITE_DIR, 'src/Extension.php'), 'utf8'), /'\/js\/chat-links\.js'/);
  });
});

describe('where there is one plain style: the speech bubble', () => {
  it('drops the double stars and keeps *waves* as typed', () => {
    assert.equal(chatBubbleText('*waves* The gate is on the **left** side!'), '*waves* The gate is on the left side!');
    assert.equal(withoutBoldMarks('**one** and 2 ** 3 ** 4 and **un**done'), 'one and 2 ** 3 ** 4 and **un**done');
    assert.equal(withoutBoldMarks('**a *b* c**\n**d**'), 'a *b* c\nd');
    assert.equal(chatBubbleText('plain'), 'plain');
  });
});

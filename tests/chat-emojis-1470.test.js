/**
 * #1470 + Global Chat: inline `:kazoo:` and `:partyhat:` chat emojis (js/chat-emojis.js),
 * wired through js/chat-links.js (`appendLinkedText` and `linkifyTextNodes`).
 *
 * Run: node --test tests/chat-emojis-1470.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CHAT_EMOJIS,
  appendEmojiText,
  chatEmojiElement,
  chatEmojiOf,
  emojiSegments,
  hasChatEmoji,
} from '../public/js/chat-emojis.js?v=f26b0728';
import { appendLinkedText, linkSegments, linkifyTextNodes } from '../public/js/chat-links.js?v=abc82c0a';
import { FakeEl, page } from './social-fake-dom.js';

const pub = join(import.meta.dirname, '..', 'public');

/** Minimal FakeDoc with createElementNS support to test SVG generation cleanly. */
function svgDoc() {
  const { doc } = page();
  doc.createElementNS = (ns, tag) => {
    const el = new FakeEl(tag);
    el.ns = ns;
    return el;
  };
  return doc;
}

describe('#1470 chat emojis (:kazoo: and :partyhat:)', () => {
  it('defines frozen :kazoo: and :partyhat: entries with vector shapes and labels', () => {
    assert.ok(Object.isFrozen(CHAT_EMOJIS));
    const keys = CHAT_EMOJIS.map((e) => e.key);
    assert.ok(keys.includes('kazoo'));
    assert.ok(keys.includes('partyhat'));
    for (const def of CHAT_EMOJIS) {
      assert.ok(Object.isFrozen(def));
      assert.equal(def.code, `:${def.key}:`);
      assert.ok(def.label.length > 0);
      // Drawn here, the system's emoji, or Tiny Speck's art (I1339).
      assert.ok(def.glyph || def.art || (Array.isArray(def.shapes) && def.shapes.length >= 3), def.key);
      if (def.art) assert.ok(existsSync(join(pub, def.art)), def.art);
      assert.doesNotMatch(def.label, /[—–]/);
    }
    assert.equal(chatEmojiOf('kazoo')?.key, 'kazoo');
    assert.equal(chatEmojiOf(':KAZOO:')?.key, 'kazoo');
    assert.equal(chatEmojiOf(':PartyHat:')?.key, 'partyhat');
    assert.equal(chatEmojiOf(':unknown:'), null);
  });

  it('tokenizes known shortcodes without touching unknown colons or timestamps', () => {
    assert.equal(hasChatEmoji('happy birthday :partyhat:!'), true);
    assert.equal(hasChatEmoji('toot :kazoo:'), true);
    assert.equal(hasChatEmoji('12:30:00 at :notreal:'), false);

    assert.deepEqual(
      emojiSegments('Toot :kazoo::partyhat:!').map((s) => (s.emoji ? [s.emoji.key, s.text] : s.text)),
      ['Toot ', ['kazoo', ':kazoo:'], ['partyhat', ':partyhat:'], '!'],
    );
    assert.deepEqual(
      emojiSegments('Meet at 12:30:00 with :unknown: and :KAZOO:').map((s) => (s.emoji ? s.emoji.key : s.text)),
      ['Meet at 12:30:00 with :unknown: and ', 'kazoo'],
    );
  });

  it('renders inline SVG spans via appendLinkedText without mangling URLs', () => {
    const doc = svgDoc();
    const row = doc.createElement('p');
    const line = 'Celebrate :partyhat: https://groddleafternoon.com/:kazoo:/info toot :kazoo:!';
    const linksMade = appendLinkedText(row, line, { doc });
    assert.equal(linksMade, 1, 'URL count is unchanged');

    const link = row.querySelector('a.chat-link');
    assert.equal(link.getAttribute('href'), 'https://groddleafternoon.com/:kazoo:/info');
    assert.equal(link.textContent, 'https://groddleafternoon.com/:kazoo:/info', 'shortcode inside URL stays intact');

    const emojis = row.querySelectorAll('[data-chat-emoji]');
    assert.deepEqual(emojis.map((e) => e.getAttribute('data-chat-emoji')), ['partyhat', 'kazoo']);
    for (const em of emojis) {
      assert.equal(em.getAttribute('role'), 'img');
      const svg = em.querySelector('svg');
      assert.ok(svg, 'inline SVG is built via createElementNS');
      assert.equal(svg.getAttribute('aria-hidden'), 'true');
      assert.ok(svg.children.length >= 3);
    }

    // linkSegments stays pure URL segmentation.
    assert.equal(linkSegments(line).map((s) => s.text).join(''), line);
  });

  it('falls back cleanly when createElementNS is unavailable and works in linkifyTextNodes', () => {
    const { doc } = page();
    const box = doc.createElement('span');
    assert.equal(appendEmojiText(box, 'hi :kazoo:', { doc }), 1);
    const em = box.querySelector('[data-chat-emoji="kazoo"]');
    assert.ok(em);
    assert.equal(em.textContent, ':kazoo:');

    // Mini DOM tree with nodeType / nodeValue / replaceWith (matching tests/chat-links.test.js).
    const text = (v) => ({
      nodeType: 3,
      nodeValue: v,
      parent: null,
      get textContent() { return this.nodeValue; },
      replaceWith(...ns) {
        const k = this.parent.childNodes;
        const i = k.indexOf(this);
        for (const n of ns) n.parent = this.parent;
        k.splice(i, 1, ...ns);
      },
    });
    const elem = (tag, ...kids) => {
      const e = {
        nodeType: 1,
        tagName: tag.toUpperCase(),
        childNodes: [],
        attrs: {},
        parent: null,
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return this.attrs[k] ?? null; },
        append(...ns) { for (const n of ns) { n.parent = this; this.childNodes.push(n); } },
        set textContent(v) { this.childNodes = [text(v)]; this.childNodes[0].parent = this; },
        get textContent() { return this.childNodes.map((c) => c.textContent).join(''); },
      };
      e.append(...kids);
      return e;
    };
    const treeDoc = { createElement: (t) => elem(t), createTextNode: (v) => text(v) };
    const existingLink = elem('a', text(':kazoo:'));
    const root = elem('div', text('party time :partyhat:! '), existingLink);
    linkifyTextNodes(root, { doc: treeDoc });
    const emojiSpans = root.childNodes.filter((c) => c.nodeType === 1 && c.getAttribute('data-chat-emoji') === 'partyhat');
    assert.equal(emojiSpans.length, 1);
    assert.equal(existingLink.childNodes.every((c) => c.nodeType === 3), true, 'links are left alone');

    // Direct chatEmojiElement smoke check.
    const node = chatEmojiElement(svgDoc(), chatEmojiOf('partyhat'));
    assert.equal(node.getAttribute('title'), ':partyhat:');
    assert.equal(node.getAttribute('aria-label'), 'Party hat');
  });

  it('defines .chat-emoji styles in style.css', () => {
    const css = readFileSync(join(pub, 'style.css'), 'utf8');
    assert.match(css, /\.chat-emoji \{/);
    assert.match(css, /\.chat-emoji svg \{/);
  });
});

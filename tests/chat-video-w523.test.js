/**
 * Videos in chat (Austin 2027-01-01, W523): a YouTube link alone on its line is a card, one with words beside it stays
 * the link that was typed (js/chat-video.js), read as the community boards read it (the site's CommunityText::videoOf).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { readVideoLink, videoPage, videoPlayer } from '../public/js/chat-video.js?v=b3914998';
import { appendLinkedText, bindChatLinks } from '../public/js/chat-links.js?v=b227b1a5';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { page } from './social-fake-dom.js';

const ID = 'nahRRxSQSM0';
const URL1 = `https://youtu.be/${ID}?si=2PnRo41Y8`;

/** A line drawn: { words, cards: [[id, start, name]], links }. */
function drawn(text, opts = {}) {
  const { doc } = page();
  const p = doc.createElement('p');
  const n = appendLinkedText(p, text, { doc, ...opts });
  const all = [];
  const walk = (node) => { for (const c of node.children || []) { all.push(c); walk(c); } };
  walk(p);
  const cards = all.filter((e) => e.getAttribute?.('data-video'));
  const holder = all.find((e) => e.getAttribute?.('data-snap-cards') != null);
  return {
    n, p, doc, cards,
    words: p.textContent.slice(0, p.textContent.length - (holder?.textContent.length || 0)),
    videos: cards.map((c) => [c.getAttribute('data-video'), c.getAttribute('data-video-start'), c.getAttribute('data-video-title')]),
    links: all.filter((e) => e.getAttribute?.('data-chat-link')).length,
  };
}

describe('W523: which addresses are videos', () => {
  const good = [`https://www.youtube.com/watch?v=${ID}`, URL1, `https://m.youtube.com/watch?app=desktop&v=${ID}&t=1m31s`, `https://www.youtube.com/shorts/${ID}`, `https://youtube.com/live/${ID}?t=90`, `https://youtu.be/${ID}?t=1h2m3s`];
  const bad = [`https://youtube.com.evil.example/watch?v=${ID}`, `https://evil.example/youtu.be/${ID}`, `https://notyoutube.com/watch?v=${ID}`, 'https://www.youtube.com/watch?v=short', `https://www.youtube.com/watch?v=${ID}x`, 'https://www.youtube.com/@AustinGinder', `https://a:b@youtu.be/${ID}`, `javascript:https://youtu.be/${ID}`, `https://youtu.be:8080/${ID}`, `https://youtu.be/${ID}"onload=x`];

  it('reads the id and the start, and nothing that only looks like YouTube', () => {
    assert.deepEqual(good.map((u) => readVideoLink(u)?.start), [0, 0, 91, 0, 90, 3723]);
    assert.ok(good.every((u) => readVideoLink(u).id === ID));
    assert.deepEqual(bad.map(readVideoLink), bad.map(() => null));
    assert.equal(videoPage({ id: ID, start: 90 }), `https://www.youtube.com/watch?v=${ID}&t=90s`);
    assert.equal(videoPlayer({ id: '"><script>' }), '');
  });

  it('agrees with the community boards on every one', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
    const lines = [...good, ...bad];
    const out = JSON.parse(execFileSync(PHP, ['-r', `require ${JSON.stringify(sitePath('src/CommunityText.php'))}; echo json_encode(array_map(static fn ($s) => Groddle\\Minn\\CommunityText::videoOf($s), json_decode(base64_decode('${Buffer.from(JSON.stringify(lines)).toString('base64')}'), true)));`]).toString());
    assert.deepEqual(lines.map(readVideoLink), out.map((v) => v && { id: v.id, start: v.start }));
  });
});

describe('W523: what a line draws', () => {
  it('a link alone is a card and nothing else; words beside it leave it a link', () => {
    const alone = drawn(` ${URL1} `);
    assert.deepEqual(alone.videos, [[ID, '0', 'YouTube video']]);
    assert.equal(alone.links, 0);
    assert.equal(alone.words.trim(), '');
    assert.equal(alone.cards[0].getAttribute('href'), `https://www.youtube.com/watch?v=${ID}`, 'the address is ours, from the id');
    for (const text of [`${URL1} if I can post links in here...`, `look: ${URL1}`, `${URL1} ${URL1}`, `> ${URL1}`, `||${URL1}||`, `\`\`\`\n${URL1}\n\`\`\``, `- ${URL1}`]) {
      assert.deepEqual(drawn(text).videos, [], text);
    }
    assert.equal(drawn(`${URL1} if I can post links in here...`).links, 1);
  });

  it('on a line of its own in a longer message, the other lines keep their words and breaks', () => {
    const d = drawn(`Golden Afternoon\n${URL1}\nlisten\n  to it`);
    assert.equal(d.videos.length, 1);
    assert.equal(d.words, 'Golden Afternoon\nlisten\n  to it');
    assert.equal(drawn(`Golden Afternoon\n${URL1}`).words, 'Golden Afternoon');
  });

  it('[words](link) names the card; the fourth video on stays a link; a note of the game draws none', () => {
    assert.deepEqual(drawn(`[The hangout](https://youtu.be/${ID}?t=90)`).videos, [[ID, '90', 'The hangout']]);
    const four = drawn([1, 2, 3, 4].map((i) => `https://youtu.be/${ID.slice(0, 10)}${i}`).join('\n'));
    assert.deepEqual([four.videos.length, four.links, four.n], [3, 1, 4]);
    assert.deepEqual(drawn(URL1, { snaps: false }).videos, []);
    assert.deepEqual(drawn(URL1, { styles: false }).videos, []);
  });
});

it('W523: a plain press asks the game to play it; Ctrl and a middle press are left to the browser', () => {
  const { p, doc, cards } = drawn(URL1);
  const asked = [];
  const win = { CustomEvent: class { constructor(type, o) { Object.assign(this, o, { type }); } }, dispatchEvent: (e) => { asked.push(e.detail.video); return false; } };
  const on = {};
  p.addEventListener = (type, fn) => { on[type] = fn; };
  p.contains = () => true;
  bindChatLinks(p, { doc, win });
  const press = (o) => {
    const e = { type: 'click', button: 0, target: { closest: (sel) => (sel === 'a[data-video]' ? cards[0] : null) }, held: false, preventDefault() { this.held = true; }, stopPropagation() {}, ...o };
    (o.type === 'auxclick' ? on.auxclick : on.click)(e);
    return e.held;
  };
  assert.equal(press({}), true);
  assert.deepEqual(asked, [{ id: ID, start: 0 }]);
  assert.equal(press({ ctrlKey: true }), false);
  assert.equal(press({ type: 'auxclick', button: 1 }), false);
  assert.equal(asked.length, 1);
});

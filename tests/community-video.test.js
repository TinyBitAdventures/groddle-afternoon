/**
 * Videos in Community posts (Austin 2026-12-21): a YouTube link alone on its line is a card
 * (groddle-afternoon-site src/CommunityText.php videoOf, videoHtml) that plays in a pop-up
 * (community/video-dialog.js).
 *
 * Run: node --test tests/community-video.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const skip = skipWithoutSite || (!HAS_PHP && 'no php');
const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `require ${JSON.stringify(sitePath('src/CommunityText.php'))}; use Groddle\\Minn\\CommunityText as T; echo json_encode(${body}, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);`]).toString());
const all = (fn, lines) => php(`array_map(static fn ($s) => T::${fn}($s), json_decode(base64_decode('${Buffer.from(JSON.stringify(lines)).toString('base64')}'), true))`);
const ID = 'nahRRxSQSM0';

describe('a YouTube link alone on its line is a video card', { skip }, () => {
  it('reads each kind of YouTube address, its title and its start', () => {
    const lines = [
      `https://www.youtube.com/watch?v=${ID}`, `  https://youtu.be/${ID}?si=abc  `, `https://m.youtube.com/watch?app=desktop&v=${ID}&t=1m31s`,
      `https://www.youtube.com/shorts/${ID}`, `https://youtube.com/live/${ID}?t=90`, `[The **hangout**](https://youtu.be/${ID}?t=1h2m3s)`,
    ];
    assert.deepEqual(all('videoOf', lines), [
      { id: ID, start: 0, title: '' }, { id: ID, start: 0, title: '' }, { id: ID, start: 91, title: '' },
      { id: ID, start: 0, title: '' }, { id: ID, start: 90, title: '' }, { id: ID, start: 3723, title: 'The hangout' },
    ]);
  });

  it('nothing else is one: other hosts, look-alikes, bad ids, a name in the address, words beside it', () => {
    const lines = [
      `https://youtube.com.evil.example/watch?v=${ID}`, `https://evil.example/youtu.be/${ID}`, `https://notyoutube.com/watch?v=${ID}`,
      'https://www.youtube.com/watch?v=short', `https://www.youtube.com/watch?v=${ID}x`, `https://www.youtube.com/watch?v[]=${ID}`, 'https://www.youtube.com/@AustinGinder',
      `https://a:b@youtu.be/${ID}`, `javascript:https://youtu.be/${ID}`, `watch https://youtu.be/${ID}`, `https://youtu.be:8080/${ID}`, `https://youtu.be/${ID}"onload=x`,
    ];
    assert.deepEqual(all('videoOf', lines), lines.map(() => null));
  });

  it('the card is escaped, keeps the words around it, and links to YouTube without JavaScript', () => {
    const [html] = all('bodyHtml', [`Hello\n["><img src=x onerror=alert(1)>](https://youtu.be/${ID}?t=5&x="y)\nhttps://youtu.be/${ID}?t=5\nBye`]);
    assert.doesNotMatch(html, /<img src=x|"onerror| onerror=alert\(1\)>"/);
    const [card] = all('bodyHtml', [`Hello\n[A <b>"title"</b>](https://youtu.be/${ID}?t=5)\nBye`]);
    assert.match(card, /^<p>Hello<\/p><figure class="cvideo">.*<\/figure><p>Bye<\/p>$/);
    assert.match(card, /data-video-title="A &lt;b&gt;&quot;title&quot;&lt;\/b&gt;"/);
    assert.equal(card.split(`href="https://www.youtube.com/watch?v=${ID}&amp;t=5s" target="_blank"`).length, 3, 'the picture and Watch on YouTube');
    assert.doesNotMatch(card, /<iframe|<script/);
  });

  it('a link in a sentence, a list, a quote or code stays a link, and so does a fifth video', () => {
    const url = `https://youtu.be/${ID}`;
    for (const html of all('bodyHtml', [`see ${url} now`, `- ${url}`, `> ${url}`, `\`\`\`\n${url}\n\`\`\``])) assert.doesNotMatch(html, /cvideo/);
    const [many] = all('bodyHtml', [Array(6).fill(url).join('\n')]);
    assert.equal(many.split('<figure').length - 1, 4);
    assert.equal(many.split('class="chat-link"').length - 1, 2);
  });
});

describe("a topic that opens with a video has its icon on the board's list (Austin 2026-12-26)", { skip }, () => {
  it('is asked of the drawn post: a card counts, a plain link, a code block or another site does not', () => {
    const url = `https://youtu.be/${ID}`;
    assert.deepEqual(all('hasVideo', [`Hi\n\n[The hangout](${url})\n\nBye`, url, `see ${url} now`, `- ${url}`, `\`\`\`\n${url}\n\`\`\``, '<figure class="cvideo"> youtu', 'Hello']), [true, true, false, false, false, false, false]);
  });
  it('the row says so to a screen reader too', () => {
    const page = readFileSync(sitePath('src/CommunityPages.php'), 'utf8');
    assert.match(page, /class="cthread-video" role="img" aria-label="Has a video"/);
    assert.match(readFileSync(sitePath('src/Community.php'), 'utf8'), /\$r\['has_video'\] = /);
  });
});

describe('the pop-up (community/video-dialog.js)', { skip: skipWithoutSite }, () => {
  it('plays only a real id, from its start, on the privacy-enhanced address', async () => {
    const { playerUrl } = await import(sitePath('community/video-dialog.js'));
    assert.equal(playerUrl(ID, '91'), `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&rel=0&playsinline=1&start=91`);
    assert.doesNotMatch(playerUrl(ID, 'x'), /start=/);
    for (const bad of ['', null, `${ID}?x`, '../../../evil', `${ID}\n`]) assert.equal(playerUrl(bad), '');
  });

  it('community.js loads it with its own key, after that key is set', () => {
    const js = readFileSync(sitePath('community/community.js'), 'utf8');
    assert.ok(js.indexOf('const v = new URL(import.meta.url).search;') < js.indexOf('import(`./video-dialog.js${v}`)'));
  });
});

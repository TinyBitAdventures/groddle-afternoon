/**
 * Players' own words with < and > in them ("I <3 visitors"): a note, a letter, a Book's page or a guestbook
 * line keeps them as written (the shared vectors, tests/item-copies-own-state-3.test.js, hold the game, the
 * server and the site to that), and a line that drops markup (a Butler's message, a gnome's phrase, an
 * event's title) drops only real tags. PHP's strip_tags took any < for a tag and cut the line there.
 * Run: node --test tests/player-words-kept.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { untag } from '../public/js/html-text.js?v=4835aba1';
import { cleanNoteText } from '../public/js/copy-tags.js?v=4037894c';
import { cleanEventText } from '../public/js/host-event.js?v=68732bfb';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP } from './php.js';

/** [as typed, with its markup out]. */
const LINES = [
  ['I <3 visitors', 'I <3 visitors'],
  ['I <3 visitors, come in >:)', 'I <3 visitors, come in >:)'],
  ['5 < 6 > 4', '5 < 6 > 4'],
  ['<- this way ->', '<- this way ->'],
  ['<b>hi</b> there', 'hi there'],
  ['<IMG src=x onerror=alert(1)>hi', 'hi'],
  ['x <<b>i>y</i> <img src=x o', 'x y img src=x o'],
  ['<<img src=x', 'img src=x'],
  ['<!-- note', '!-- note'],
];

describe('markup out, words kept', () => {
  it('the game (js/html-text.js untag)', () => {
    for (const [typed, want] of LINES) {
      assert.equal(untag(typed), want, typed);
      assert.doesNotMatch(untag(typed), /<[a-z!/?]/i, `${typed}: nothing a browser reads as a tag`);
    }
    assert.equal(cleanEventText('Party <3 <b>all</b>\u0001 day', 40), 'Party <3 all day');
    assert.equal(cleanEventText('<\u0001img src=x', 40), 'img src=x', 'a control character hides no tag');
  });

  it('the site (WordFilter::untag), and no player text goes through strip_tags', { skip: skipWithoutSite }, () => {
    const got = JSON.parse(execFileSync(PHP, ['-r', `require ${JSON.stringify(join(SITE_DIR, 'src/WordFilter.php'))};
      echo json_encode(array_map(\\Groddle\\Minn\\WordFilter::untag(...), json_decode(stream_get_contents(STDIN), true)));`], { input: JSON.stringify(LINES.map(([typed]) => typed)), encoding: 'utf8' }));
    assert.deepEqual(got, LINES.map(([, want]) => want));
    // Only HTML the site wrote itself is taken apart that way, and names the realtime server sends.
    const HTML_ONLY = ['TicketMigration.php', 'ReportMenu.php', 'SiteNav.php', 'HallGoals.php'];
    const src = join(SITE_DIR, 'src');
    const users = readdirSync(src).filter((f) => f.endsWith('.php') && /^(?!\s*(?:\*|\/\/)).*\bstrip_tags\(/m.test(readFileSync(join(src, f), 'utf8')));
    assert.deepEqual(users.filter((f) => !HTML_ONLY.includes(f)), [], 'use WordFilter::untag, or keep the words and escape them where a page shows them');
  });
});

describe('a note\'s words', () => {
  it('stay as written', () => {
    assert.equal(cleanNoteText('I <3 visitors >:)', 150, false), 'I <3 visitors >:)');
    assert.equal(cleanNoteText('a <b>\nc', 1000, true), 'a <b>\nc');
  });
});

describe('a notice says a player\'s words as they typed them', () => {
  it('through notify.js, which takes markup out of every line', async () => {
    const { asWritten } = await import('../public/js/html-text.js?v=4835aba1');
    const { plainText } = await import('../public/js/notify.js?v=75337d31');
    const { BOARD_MP_TEXT } = await import('../public/js/boards-mp.js?v=5562deb4');
    for (const words of ['I <3 you all >:)', 'a <b>bold</b> note', 'x &lt;y&gt; & z', 'wo<i>rd']) {
      assert.equal(plainText(asWritten(words)), words);
      assert.equal(plainText(BOARD_MP_TEXT.took(words)), `You took a note from the notice board: ${words}`, 'and a word a tag split stays split');
    }
  });

  it('every activity line or toast that quotes a note, a book or an event goes through asWritten', () => {
    const dir = new URL('../public/js/features/', import.meta.url);
    const bad = [];
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
      readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((line, i) => {
        if (/(?:pushActivity|toast)\??\.?\(.*\$\{(?:noteTitle\(|(?:msg\.)?event\.title|book\.title|note\.title|im\.text)/.test(line)) bad.push(`${f}:${i + 1}`);
      });
    }
    assert.deepEqual(bad, []);
  });
});

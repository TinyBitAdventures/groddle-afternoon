/**
 * Report #262 (87cae5bfe8e): on a phone the Crab's "Which tune do you want to play for me?" wrapped its tunes
 * right-aligned, the last one beside "Never mind" on one row. On a phone (html.touch-phone, or 560 px or
 * narrower) a list of three choices or more is a full-width column in the order sent, the cancel last: the
 * Crab, the Butler, and the Magic Rock's conversation and voice-of-rock looks. Two choices stay on one row
 * (glitch-client ChoicesDialog.as 731-741).
 * Reads the rules; each fails if its rule is taken out.
 * Run: node --test tests/phone-choice-columns-262.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PUBLIC = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(PUBLIC, rel), 'utf8');

/** Every declaration block whose selector list is exactly `selector` (whitespace-insensitive). */
function blocks(css, selector) {
  const want = selector.replace(/\s+/g, ' ').trim();
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m; (m = re.exec(css));) {
    const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*$/, '').replace(/\s+/g, ' ').trim();
    if (sel === want) out.push(m[2]);
  }
  return out;
}
// A plain column (never column-reverse): the choices in the order sent, the cancel last.
const COLUMN = /flex-direction:\s*column(\s*!important)?;/;

/** A phone column for `list` (the choices box): under html.touch-phone and under a 560 px media query. */
function assertPhoneColumn(css, list, what) {
  const phone = blocks(css, `:root.touch-phone ${list}`);
  assert.ok(phone.some((b) => COLUMN.test(b) && /flex-wrap:\s*nowrap/.test(b) && /align-items:\s*stretch/.test(b)), `${what}: a column on html.touch-phone`);
  const narrow = css.match(new RegExp(`@media \\(max-width: 560px\\) \\{\\s*${list.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`));
  assert.ok(narrow && COLUMN.test(narrow[1]) && /align-items:\s*stretch/.test(narrow[1]), `${what}: a column at 560 px or narrower`);
}

describe('#262 choice lists on a phone are one choice a row', () => {
  it('the Crab\'s tunes (three or more)', () => {
    // #1041 (G1347): the Crab asks in a talk bubble 276 px wide (ChatBubble MAX_WIDTH), so three tunes or
    // more are a column at every width, a phone's included.
    const css = read('js/features/crabs-feature.js');
    const any = blocks(css, '#crab-talk .ct-choices:has(> :nth-child(3))');
    assert.ok(any.some((b) => COLUMN.test(b) && /flex-wrap:\s*nowrap/.test(b) && /align-items:\s*stretch/.test(b)), 'Crab: a column at any width');
  });

  it('the Butler\'s choices (three or more)', () => {
    assertPhoneColumn(read('js/features/butler-feature.js'), '#butler-dialog .bd-choices:has(> :nth-child(3))', 'Butler');
  });

  it('the Magic Rock\'s conversation and voice-of-rock looks; a pinned cancel under a list at any width', () => {
    const css = read('style.css');
    const look = '.quest-dialogue:is([data-look="conversation"], [data-look="vog"])';
    assertPhoneColumn(css, `${look} [data-qi-choices]:is(:has(> :nth-child(3)), :has(> .qi-choice-list))`, 'quest dialog');
    const any = blocks(css, `${look} [data-qi-choices]:has(> .qi-choice-list)`);
    assert.ok(any.some((b) => COLUMN.test(b)), 'a list with its cancel pinned under it (#107) is a column at any width');
  });
});

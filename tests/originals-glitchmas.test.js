/**
 * The Light the Glitchmas Tree section of the Groddle Originals page (tools/new-content/add-glitchmas.mjs,
 * Austin 2026-12-12: "Add a section for it on the website like we did for the thanksgiving event"):
 * Pot Luck Day's shape, facts from the game's code, put before Pot Luck Day without changing a word
 * already on the page, and its card icons in the site's stylesheet with a fallback the live
 * stylesheet already has.
 * Run: node --test tests/originals-glitchmas.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { GLITCHMAS, GLITCHMAS_ICONS, glitchmasSection, withGlitchmas } from '../tools/new-content/add-glitchmas.mjs';
import { originalsContent } from '../tools/new-content/to-minn.mjs';
import { ADMIRE_MOOD, BULBS, LIGHTERS, PHASE_DELAY_S, TREE_BADGES, TREE_BADGE, TREE_CLASSES } from '../public/js/glitchmas-tree.js?v=f4fd0050';
import { STRING_SPOTS } from '../public/js/glitchmas-keepsake.js?v=a141706a';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = glitchmasSection();
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('Light the Glitchmas Tree on the Originals page', () => {
  it('is an original in Pot Luck Day\'s shape: status and date chips, the event line, the parts and cards', () => {
    assert.match(html, /"anchor":"glitchmas-tree"/);
    assert.match(html, /<h2 class="wp-block-heading nc-event-title" id="glitchmas-tree-h">Light the Glitchmas Tree<\/h2>/);
    assert.match(html, /nc-chip-status">Live</);
    assert.match(html, /nc-chip-date">Dec 12, 2026 to Jan 3, 2027</);
    for (const part of ['Why a new project', 'How big it is', 'The tree on Groddle Forest Junction', 'Three phases', 'Badge', 'The felt Glitchmas Tree', 'The helpers’ ornaments', 'What lasts', 'New art, made for Groddle']) {
      assert.ok(text.includes(part), part);
    }
    assert.equal((html.match(/<li>/g) || []).length, 3 + 2, 'three steps and two things that stay');
    assert.match(html, /class="wp-block-list nc-steps"/);
    assert.match(html, /nc-size/);
  });

  it('says what the game does, from its code', () => {
    assert.ok(text.includes(`${BULBS} Bulbs`));
    assert.ok(text.includes(`the ${BULBS}th lights the star`));
    assert.ok(text.includes(`a Groddle day (${PHASE_DELAY_S / 3600} hours)`));
    for (const cls of Object.values(TREE_CLASSES)) assert.ok(text.includes(`${cls.title}:`), cls.title);
    assert.ok(text.includes(TREE_BADGES[TREE_BADGE].name));
    assert.ok(text.includes(`top ${LIGHTERS} helpers`));
    assert.ok(text.includes(`${ADMIRE_MOOD} mood once a game day`));
    assert.ok(text.includes(`hangs ${STRING_SPOTS.length} little bulbs`));
    assert.match(text, /midnight Pacific \(08:00 UTC\) on December 12/);
    assert.match(text, /until the end of January 3/);
    assert.match(text, /half to twice the amounts for 20 players/);
    assert.match(text, /about a fifth of the amounts/);
    // Glitch named where it is about Glitch, and what it leaned on.
    assert.match(text, /Glitch never had a town tree, a tree lighting or a Glitchmas community goal/);
    assert.match(text, /Winter Wingding/);
    assert.match(text, /counts in 11s, as Glitch did/);
    assert.match(text, /ends on January 3, as Glitch’s own Glitchmas did/);
    assert.match(text, /Pop Idol/);
    assert.match(html, /href="\/restoration\/#made"/);
  });

  it('is plain: no em dashes, no I or we, nothing about where the work stands', () => {
    assert.doesNotMatch(html, /—/);
    assert.doesNotMatch(text, /\b(I|we|We|our|Our|I’ve|we’ve)\b/);
    assert.doesNotMatch(text, /Status: building|being drawn|\(planned\)|is a plan|planned here|coming soon|slice/i);
  });

  it('stands before Pot Luck Day with its jump link, every word already on the page kept', () => {
    const page = originalsContent();
    const out = withGlitchmas(page);
    assert.ok(out.indexOf('"anchor":"glitchmas-tree"') < out.indexOf('"anchor":"pot-luck-day"'));
    assert.ok(out.indexOf('"anchor":"how"') < out.indexOf('"anchor":"glitchmas-tree"'));
    assert.match(out, /<a href="#how">[^<]*<\/a> <a href="#glitchmas-tree">Light the Glitchmas Tree<\/a> <a href="#pot-luck-day">/);
    // Take the section and its link out again: the page as it was.
    const back = out.replace(`${html}\n\n`, '').replace('<a href="#glitchmas-tree">Light the Glitchmas Tree</a> ', '');
    assert.equal(back, page);
    assert.equal(withGlitchmas(out), null, 'left alone once it is there');
  });

  it('finds its place on a page edited since: before the first original, after the rules\' link, or refuses', () => {
    const page = originalsContent().replace(/"anchor":"pot-luck-day"/, '"anchor":"harvest"').replace('<a href="#pot-luck-day">', '<a href="#harvest">');
    const out = withGlitchmas(page);
    assert.ok(out.indexOf('"anchor":"glitchmas-tree"') < out.indexOf('"anchor":"harvest"'));
    assert.match(out, /<a href="#how">[^<]*<\/a> <a href="#glitchmas-tree">/);
    assert.throws(() => withGlitchmas('<!-- wp:paragraph --><p>nothing</p><!-- /wp:paragraph -->'));
  });

  it('wears icons that are on the site, each with a fallback the stylesheet had before them', { skip: skipWithoutSite }, () => {
    const css = readFileSync(sitePath('style.css'), 'utf8');
    for (const [name, { url, fallback }] of Object.entries(GLITCHMAS_ICONS)) {
      assert.match(html, new RegExp(`nc-icon-${fallback} nc-icon-${name} `), name);
      assert.ok(existsSync(join(ROOT, 'public', url)), `${url} ships with the game`);
      const rule = css.indexOf(`.nc-icon-${name} { --nc-icon: url("${url}"); }`);
      const before = css.indexOf(`.nc-icon-${fallback} { --nc-icon: url(`);
      assert.ok(rule > 0, `style.css has .nc-icon-${name}`);
      assert.ok(before > 0 && before < rule, `.nc-icon-${fallback} comes before .nc-icon-${name}, so the new rule wins`);
    }
    for (const name of [...html.matchAll(/nc-icon-([a-z0-9_]+)/g)].map((m) => m[1])) assert.ok(css.includes(`.nc-icon-${name} {`), name);
  });
});

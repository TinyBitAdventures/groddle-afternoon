/**
 * Encyclopedia review (Austin 2026-12-10, gap 3): walkthroughs for quests whose steps in Tiny Speck's words are one
 * line (tools/encyclopedia/walkthroughs.mjs), drawn on each quest's page in a "How to do it" band:
 *  - every walkthrough is on its quest's built page, after the steps;
 *  - every fact holds against the room's code, and every number is one of them;
 *  - every link resolves to a built page;
 *  - plain words: no em dash, no "I" or "we".
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { WALKTHROUGHS, checkWalkthroughs, walkTexts, walkthroughFor } from '../tools/encyclopedia/walkthroughs.mjs';
import { hrefOf, linksIn } from '../tools/encyclopedia/guides.mjs';

const pub = join(import.meta.dirname, '..', 'public');
const page = (id) => readFileSync(join(pub, 'encyclopedia', 'quests', id, 'index.html'), 'utf8');

describe('encyclopedia quest walkthroughs', () => {
  it('walks through the puzzle and room quests first', () => {
    for (const id of ['puzzle_level_light_perspective', 'puzzle_level_color_blockage', 'btc_room_3', 'rube_spy', 'smuggle_the_smuggler_part1', 'find_shiny_intrinsic_object']) assert.ok(WALKTHROUGHS[id], id);
  });

  it('draws each walkthrough on its quest page, after the steps', () => {
    for (const [id, w] of Object.entries(WALKTHROUGHS)) {
      const html = page(id);
      const at = html.indexOf('<h2 id="walk-h">How to do it</h2>');
      assert.ok(at > html.indexOf('id="steps-h"'), `${id}: the band follows the steps`);
      assert.equal((html.slice(at).match(/<li>/g) || []).length >= w.steps.length, true, id);
    }
  });

  it('a reminisce copy that plays the same room has the same walkthrough', () => {
    for (const [copy, base] of [['puzzle_level_light_perspective_rem', 'puzzle_level_light_perspective'], ['puzzle_level_color_blockage_rem', 'puzzle_level_color_blockage'], ['btc_room_3_reminisce', 'btc_room_3']]) {
      assert.equal(walkthroughFor(copy), WALKTHROUGHS[base], copy);
      assert.ok(page(copy).includes('<h2 id="walk-h">How to do it</h2>'), copy);
    }
    assert.equal(walkthroughFor('le_miserable'), null);
  });

  it('every fact holds against the game, and every number is a fact', () => {
    assert.deepEqual(checkWalkthroughs(), []);
    for (const [id, w] of Object.entries(WALKTHROUGHS)) {
      const text = walkTexts(w).join('\n');
      const covered = new Array(text.length).fill(false);
      for (const f of w.facts) for (let at = text.indexOf(f.say); at >= 0; at = text.indexOf(f.say, at + 1)) for (let i = at; i < at + f.say.length; i += 1) covered[i] = true;
      for (const m of text.matchAll(/\[\[[^\]|]+/g)) for (let i = m.index; i < m.index + m[0].length; i += 1) covered[i] = true;
      for (const m of text.matchAll(/\d[\d,.]*/g)) assert.ok(covered[m.index], `${id}: "${text.slice(Math.max(0, m.index - 30), m.index + 12)}" is not a checked fact`);
      assert.doesNotMatch(text, /[—–]|\b(I|we|We|our|Our)\b/, id);
    }
  });

  it('every link resolves to a built page', () => {
    for (const [id, w] of Object.entries(WALKTHROUGHS)) {
      for (const { key } of walkTexts(w).flatMap(linksIn)) {
        const href = hrefOf(key, () => true);
        assert.ok(existsSync(join(pub, href, 'index.html')), `${id}: ${key}`);
      }
      const html = page(id);
      const band = html.slice(html.indexOf('id="walk-h"'), html.indexOf('</section>', html.indexOf('id="walk-h"')));
      for (const [, href] of band.matchAll(/ href="([^"#]+)/g)) assert.ok(existsSync(join(resolve(pub, 'encyclopedia/quests', id), href, 'index.html')), `${id}: ${href}`);
    }
  });

  it('a walkthrough that drifts from its room is caught', () => {
    const w = WALKTHROUGHS.rube_spy;
    const was = w.steps[0];
    w.steps[0] = was.replace('all ten', 'all twelve');
    try {
      assert.ok(checkWalkthroughs().some((f) => f.id === 'rube_spy'));
    } finally { w.steps[0] = was; }
  });
});

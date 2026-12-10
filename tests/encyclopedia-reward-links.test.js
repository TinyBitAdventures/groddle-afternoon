/**
 * Encyclopedia review (Austin 2026-12-10, gaps 22 and 25): a reward's "Recipe: …" chip links what the recipe makes,
 * and a skill's page lists the Imagination upgrades that need it, as the upgrades' pages link back to the skill.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const enc = join(import.meta.dirname, '..', 'public', 'encyclopedia');
const pages = (sec) => readdirSync(join(enc, sec), { withFileTypes: true }).filter((x) => x.isDirectory() && existsSync(join(enc, sec, x.name, 'index.html'))).map((x) => [x.name, join(enc, sec, x.name, 'index.html')]);

describe('encyclopedia: recipe rewards and Imagination upgrades as links', () => {
  it('every "Recipe:" reward chip on an achievement or quest links a page that exists', () => {
    let linked = 0;
    for (const sec of ['achievements', 'quests']) for (const [id, file] of pages(sec)) {
      const html = readFileSync(file, 'utf8');
      assert.ok(!html.includes('<span class="ency-chip"><span>Recipe:'), `${sec}/${id}: a recipe reward with no link`);
      for (const [, href] of html.matchAll(/<a class="ency-chip" href="([^"]+)"[^>]*>(?:<img[^>]*>)?<span>Recipe:/g)) {
        assert.ok(existsSync(join(resolve(file, '..'), href, 'index.html')), `${sec}/${id}: ${href}`);
        linked += 1;
      }
    }
    assert.ok(linked >= 39, `${linked} recipe rewards linked`);
  });

  it('a skill page lists each Imagination upgrade whose page names the skill', () => {
    const need = new Map();
    for (const [card, file] of pages('imagination')) {
      // The skills it needs (its page's "What it opens" band lists the skills it opens instead).
      const all = readFileSync(file, 'utf8');
      const html = all.includes('id="opens-h"') ? all.slice(0, all.indexOf('id="opens-h"')) : all;
      for (const [, skill] of html.matchAll(/href="[./]*\/encyclopedia\/skills\/([a-z0-9_]+)\/"/g)) (need.get(skill) || need.set(skill, new Set()).get(skill)).add(card);
    }
    assert.ok(need.size > 60, `${need.size} skills`);
    for (const [skill, cards] of need) {
      const file = join(enc, 'skills', skill, 'index.html');
      if (!existsSync(file)) continue;
      const html = readFileSync(file, 'utf8');
      for (const card of cards) assert.ok(html.includes(`imagination/${card}/`), `skills/${skill} links imagination/${card}`);
    }
  });
});

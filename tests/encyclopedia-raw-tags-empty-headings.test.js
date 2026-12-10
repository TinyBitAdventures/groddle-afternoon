/**
 * Encyclopedia review (2026-12-10, content data issues 6 and 8): six pages printed the original's
 * <b> and <i> as text ("Raise 5 <b>fully-grown</b> trees", "Caution: this <i>is</i> a Crab"), and
 * 33 item pages had a "What it is for" heading with nothing under it but the next heading.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ency = join(import.meta.dirname, '..', 'public', 'encyclopedia');
const page = (rel) => readFileSync(join(ency, rel, 'index.html'), 'utf8');
const pages = (section) => readdirSync(join(ency, section)).filter((id) => existsSync(join(ency, section, id, 'index.html'))).map((id) => [id, page(`${section}/${id}`)]);

describe('encyclopedia: the original\'s bold and italic, and empty headings', () => {
  it('renders <b> and <i> instead of printing them', () => {
    assert.match(page('quests/soilappreciation_get_all_back_yard_trees_to_level10'), /Raise 5 <b>fully-grown<\/b> trees/);
    assert.match(page('quests/teleportation_teleport_between_zones'), /Teleport to <b>Tamila<\/b> from <b>Shimla Mirch<\/b>/);
    assert.match(page('animals/npc_crab'), /Caution: this <i>is<\/i> a Crab/);
    assert.match(page('items/butterfly_lotion'), /You <i>could<\/i> try it/);
    const bad = [];
    for (const s of ['quests', 'animals', 'items', 'people']) for (const [id, html] of pages(s)) if (/&lt;\/?(b|i)&gt;/.test(html)) bad.push(`${s}/${id}`);
    assert.deepEqual(bad, []);
  });

  it('no item page has a "What it is for" heading straight before another heading', () => {
    const bad = pages('items').filter(([, html]) => /<h3 class="cat-for">What it is for<\/h3>\s*<h3/.test(html)).map(([id]) => id);
    assert.deepEqual(bad, []);
    assert.match(page('items/fiber'), /<h3 class="cat-for">An ingredient in 6 recipes<\/h3>/);
  });
});

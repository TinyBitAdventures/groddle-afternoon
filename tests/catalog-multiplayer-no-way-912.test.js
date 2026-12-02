/**
 * #912: an item the remake gives in multiplayer (inventory status 'multiplayer') said "There is no way to
 * get it in the remake." under a status line saying it works in multiplayer (tools/catalog/build.mjs
 * remakeBody had only 'source' and 'missing' branches). Each such page now says how to get it, from the
 * override's mpHow (player words beside its mpReason in tools/inventory/overrides.json).
 * Run: node --test tests/catalog-multiplayer-no-way-912.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INVENTORY_DB, buildCatalog, esc, mpHowOf, readMpHows } from '../tools/catalog/build.mjs';

const spike = join(import.meta.dirname, '..');
const items = join(spike, 'public', 'encyclopedia', 'items');
const page = (id) => readFileSync(join(items, id, 'index.html'), 'utf8');
const overrides = JSON.parse(readFileSync(join(spike, 'tools', 'inventory', 'overrides.json'), 'utf8'));
const MP = ['petrified_rock_large', 'petrified_rock_medium', 'bag_escrow', 'bag_gift_box', 'bag_gift_box_wrapped', 'camera', 'note_pole', 'pile_of_currants'];
const skipWithoutInventory = existsSync(INVENTORY_DB) ? false : `needs the coverage inventory at ${INVENTORY_DB}`;

describe('#912 multiplayer items say how to get them', () => {
  it('gives every multiplayer item override player words for how to get it', () => {
    const mp = Object.entries(overrides).filter(([k, v]) => k.startsWith('item:') && v?.mp).map(([k]) => k.slice(5));
    assert.deepEqual(mp.sort(), [...MP].sort());
    const hows = readMpHows();
    for (const id of mp) {
      const how = hows.get(id);
      assert.ok(how, `${id} has an mpHow`);
      assert.doesNotMatch(how, /\.(js|go|php)\b|—|\bwe\b/i, `${id}: plain player words`);
    }
  });

  it('falls back to the mpReason in the evidence, without code references', () => {
    assert.equal(mpHowOf('a line', ''), 'A line.');
    assert.equal(mpHowOf(null, 'multiplayer (game 1, server 2): the shared Feat (server feats.go end) gives places 14 to 26 a Medium Petrified Rock; cracking a Large one can add a Medium (js/artifacts.js rollCrack) | auto: x'),
      'The shared Feat gives places 14 to 26 a Medium Petrified Rock; cracking a Large one can add a Medium.');
    assert.equal(mpHowOf(null, 'auto: missing'), null);
  });

  for (const id of MP) {
    it(`${id}: the built page says how to get it, not that there is no way`, () => {
      const html = page(id);
      assert.match(html, /<span class="pill st-multiplayer">In multiplayer<\/span>/);
      assert.doesNotMatch(html, /There is no way to get it in the remake/);
      assert.ok(html.includes(`<h3>How to get it</h3>\n          <p class="cat-mp-how">${esc(overrides[`item:${id}`].mpHow)}</p>`), `${id} shows its mpHow`);
    });
  }

  it('builds the same from the inventory', { skip: skipWithoutInventory }, async () => {
    const built = await buildCatalog();
    for (const id of MP) {
      const html = built.files[`encyclopedia/items/${id}/index.html`];
      assert.ok(html, `${id} page built`);
      assert.doesNotMatch(html, /There is no way to get it in the remake/);
      assert.match(html, /<h3>How to get it<\/h3>/);
    }
  });
});

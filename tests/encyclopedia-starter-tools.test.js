/**
 * Encyclopedia review (2026-12-10, content #6 / data issue 1): "Every new player starts with one"
 * stood on 20 tool pages and in the planner's "Tools you need" on 288 pages, but an online
 * character starts with an empty pack (js/new-player.js). The pages now name the real first
 * sources (the Gentle Island tour's practice streets, the skill practice quests), then the
 * vendors, and say "In solo play you start with one" only for the solo game's demo kit (game.js).
 * Meet the Merchants takes a Hoe and a Watering Can and gives them back, so it is no source.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { planHtml } from '../public/encyclopedia/planner-core.js?v=56b3b2f2';
import { STARTER_TOOL_IDS } from '../public/js/making.js?v=c66d683f';
import { starterGardenTools } from '../public/js/garden.js?v=86743fbf';
import { starterMiningTools } from '../public/js/mining.js?v=4267acf5';

const pub = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;|&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const itemPage = (id) => text(read(`encyclopedia/items/${id}/index.html`));
const planner = JSON.parse(read('encyclopedia/items/planner.json'));

describe('encyclopedia: a new player\'s first tools', () => {
  it('no generated page says every new player starts with a tool', () => {
    const bad = [];
    for (const dir of ['encyclopedia/items', 'encyclopedia/recipes']) {
      for (const id of readdirSync(join(pub, dir))) {
        let html;
        try { html = read(`${dir}/${id}/index.html`); } catch { continue; }
        if (/Every new player starts with one/.test(html)) bad.push(`${dir}/${id}`);
      }
    }
    assert.ok(!/Every new player starts with one/.test(read('encyclopedia/planner-core.js')), 'planner-core.js still says it');
    assert.deepEqual(bad, []);
  });

  it('names the tour\'s practice streets and the practice quests where they hand a tool out', () => {
    assert.match(itemPage('knife_and_board'), /On the new player tour on Gentle Island, one waits on the EZ Cooking practice street when you pick EZ Cooking as your first skill\./);
    assert.match(itemPage('knife_and_board'), /practice street of the quest “Breezy, EZ Cookin'”/);
    assert.match(itemPage('watering_can'), /one waits on the Light Green Thumb practice street/);
    assert.match(itemPage('hoe'), /practice street of the quest “Talking ‘bout Soil Appreciation”/);
    assert.match(itemPage('shovel'), /practice street of the quest “Talking ‘bout Soil Appreciation”/);
  });

  it('says Meet the Merchants gives back what it takes, not that it rewards a new tool', () => {
    for (const id of ['hoe', 'watering_can']) {
      const page = itemPage(id);
      assert.ok(!/A reward for the quest “Meet the Merchants”/.test(page), id);
      assert.match(page, /The quest “Meet the Merchants” asks you to bring one and gives it back when you finish\./, id);
    }
  });

  it('says "In solo play you start with one" only for tools the solo game\'s pack really holds', () => {
    const game = readFileSync(join(pub, 'game.js'), 'utf8');
    const seed = game.slice(game.indexOf('const inv = createInventory(NEW_PLAYER'), game.indexOf('bindToolInventory(toolState, inv)'));
    for (const fn of ['starterToolsInventory()', 'starterGardenTools()', 'starterMiningTools()', 'hatchet: 1']) assert.ok(seed.includes(fn), `the solo pack no longer has ${fn}`);
    const solo = new Set([...STARTER_TOOL_IDS, ...Object.keys(starterGardenTools()), ...Object.keys(starterMiningTools()), 'hatchet', 'scraper', 'shovel', 'firefly_jar']);
    for (const [id, it] of Object.entries(planner.items)) if (it.st) assert.ok(solo.has(id), `${id} is marked as a solo starter`);
    for (const id of ['spice_mill', 'pick', 'tinkertool', 'smelter', 'hoe']) assert.match(itemPage(id), /In solo play you start with one\./, id);
  });

  it('the planner\'s "Tools you need" names the first source, then the cheapest vendor, then the solo kit', () => {
    const res = { tree: [], raw: [], also: [], tools: ['knife_and_board', 'spice_mill'], skills: [], made: {}, energy: 0, ms: 0, cost: { known: 0 } };
    const html = text(planHtml(planner, res));
    const tools = html.slice(html.indexOf('Tools you need'));
    assert.match(tools, /Knife & Board : On the new player tour on Gentle Island[^.]*\. One waits on the practice street[^.]*\. Sold by [^.]+, 83 each\. In solo play you start with one\./);
    assert.match(tools, /Spice Mill : Sold by [^.]+, 158 each\. In solo play you start with one\./);
    const pages = readdirSync(join(pub, 'encyclopedia/items')).filter((id) => {
      try { return read(`encyclopedia/items/${id}/index.html`).includes('<h4 class="pl-h">Tools you need</h4>'); } catch { return false; }
    });
    assert.ok(pages.length > 250, `only ${pages.length} pages plan tools`);
  });
});

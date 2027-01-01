/**
 * Every item uncovered (Austin 2026-12-07: "I think we should add all of the items uncovered to the
 * encyclopedia. For unfinished items never added to Glitch, we can just mention that."): each item the
 * coverage inventory has without a player source in solo play (unbuilt_original, excluded, lost,
 * multiplayer) has one reason in tools/catalog/why-not.json, generated from the inventory and GSJS, and
 * every one but what is not an item at all has an encyclopedia page that says why it is not in Groddle.
 * Run: node --test tests/encyclopedia-not-in-groddle.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GSJS, INVENTORY_DB, readInventory } from '../tools/catalog/build.mjs';
import { WHY_NOT, classify, hasPage, loadWhyNot, readItemRows, shownStatus } from '../tools/catalog/why-not.mjs';
import { STATUS, inRemake } from '../tools/encyclopedia/parts.mjs';

const spike = join(import.meta.dirname, '..');
const items = join(spike, 'public', 'encyclopedia', 'items');
const page = (id) => readFileSync(join(items, id, 'index.html'), 'utf8');
const skipWithoutInventory = existsSync(INVENTORY_DB) ? false : `needs the coverage inventory at ${INVENTORY_DB}`;
const data = JSON.parse(readFileSync(join(items, 'data.json'), 'utf8'));
const search = JSON.parse(readFileSync(join(spike, 'public', 'encyclopedia', 'search.json'), 'utf8'));
const whyNot = loadWhyNot();
const NOT_SOURCE = ['unbuilt_original', 'excluded', 'lost', 'multiplayer'];

describe('items not in Groddle', () => {
  it('keeps tools/catalog/why-not.json current with the inventory', { skip: skipWithoutInventory }, () => {
    const r = spawnSync(process.execPath, [join(spike, 'tools/catalog/why-not.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  });

  it('gives every inventory item without a solo source a reason, and every item but what is not an item a page', { skip: skipWithoutInventory }, () => {
    const inventory = readInventory();
    const listed = new Set(data.items.map((i) => i.id));
    // A variant shares its thing's page (#505): its folder forwards there.
    const forwards = (id) => existsSync(join(items, id, 'index.html')) && /http-equiv="refresh"|rel="canonical"/.test(page(id));
    let paged = 0;
    for (const [id, inv] of inventory) {
      if (!existsSync(join(GSJS, 'items', `${id}.js`))) continue;
      if (NOT_SOURCE.includes(inv.status)) assert.ok(whyNot[id] && WHY_NOT[whyNot[id].reason], `${id}: no reason`);
      if (whyNot[id]) assert.ok(whyNot[id].evidence.length > 10, `${id}: no evidence`);
      if (hasPage(id, inv.status, whyNot)) {
        assert.ok(listed.has(id) || forwards(id), `${id}: no page`);
        if (whyNot[id] && listed.has(id)) paged += 1;
      } else {
        assert.equal(whyNot[id].reason, 'not_item', id);
        assert.ok(!existsSync(join(items, id)), `${id} is not an item but has a page`);
        assert.ok(!search.entries.some((x) => x.s === 'items' && x.id === id), `${id} is in search.json`);
      }
    }
    assert.ok(paged > 180, `only ${paged} items not in Groddle have pages`);
  });

  it('#1366: the four Testers Lab keepsakes are in Groddle, not marked Not in Groddle', () => {
    const keepsakes = [
      ['artifact_roll_of_blueprints', /Tier 1 \(Field Tester, 26\+ report points\)/],
      ['artifact_goggles', /Tier 2 \(Lab Technician, 100\+ report points\)/],
      ['gameserver', /Tier 3 \(Lead Investigator, 250\+ report points\)/],
      ['depression_button', /Tier 4 \(Chief Debugger, 500\+ report points\)/],
    ];
    for (const [id, tierRe] of keepsakes) {
      assert.equal(whyNot[id], undefined, `${id} should not be in why-not.json`);
      const entry = data.items.find((i) => i.id === id);
      assert.equal(entry?.status, 'source', `${id} is in the remake`);
      const html = page(id);
      assert.ok(!html.includes('<span class="cat-out">Not in Groddle</span>'), `${id} is not marked Not in Groddle`);
      assert.match(html, /<h2 id="remake-h" class="visually-hidden">In the remake<\/h2>/, `${id} is shown as in the remake`);
      assert.match(html, /Claimed online from the Tester Keepsakes Shelf in The Testers(?:'|&#39;) Lab/, `${id} explains how to claim it`);
      assert.match(html, tierRe, `${id} names its tier and point threshold`);
    }
  });

  it('reads each reason from GSJS evidence, with a path', { skip: skipWithoutInventory }, () => {
    const rows = readItemRows().filter((r) => ['furniture_lamp', 'dusty_stick', 'admin_widget', 'potion_xp', 'mental_hope', 'artifact_fan', 'catalog_buffs', 'test_item', 'store_spawner', 'garden_new', 'camera', 'bag_moving_box'].includes(r.id));
    const got = classify(rows);
    const reasons = Object.fromEntries(Object.entries(got).map(([id, w]) => [id, w.reason]));
    assert.deepEqual(reasons, {
      admin_widget: 'staff_tool', artifact_fan: 'unfinished', bag_moving_box: 'lost', camera: 'online', catalog_buffs: 'not_item', dusty_stick: 'gift',
      furniture_lamp: 'retired', garden_new: 'not_item', mental_hope: 'unfinished', potion_xp: 'retired', store_spawner: 'not_item', test_item: 'not_item',
    });
    assert.match(got.furniture_lamp.evidence, /^items\/catalog_tags\.js:\d+ tags it deleted$/);
    assert.match(got.store_spawner.evidence, /^items\/store_spawner\.js:\d+ is_hidden = true/);
    assert.equal(got.dusty_stick.event, 'the Great Item Loss of early 2012');
    assert.match(got.mental_hope.evidence, /mental_items_basic \(items\/catalog_drop_tables\.js:1752\)/);
  });

  it('says plainly on each page why the item is not in Groddle', { skip: skipWithoutInventory }, () => {
    for (const item of data.items) {
      const w = whyNot[item.id];
      if (!w || inRemake(item.status) || item.nr) continue;
      const html = page(item.id);
      assert.equal(item.status, WHY_NOT[w.reason].status, item.id);
      assert.ok(html.includes(`<span class="cat-out">Not in Groddle</span>`), `${item.id}: no Not in Groddle tag`);
      assert.ok(html.includes(`<p class="cat-why">${WHY_NOT[w.reason].line}`), `${item.id}: no status line`);
    }
    assert.match(page('mental_hope'), /Tiny Speck never finished this one: it was in Glitch’s files but never added to the game\./);
    assert.match(page('dusty_stick'), /A staff gift: Tiny Speck handed this one out themselves, so nothing in the game made it\. It marked the Great Item Loss of early 2012\./);
    assert.match(page('potion_xp'), /<span class="pill st-retired_original">Retired<\/span>/);
    assert.match(page('lot_marker'), /<span class="pill st-staff_only">Staff only<\/span>/);
    // Its own name kept by the item the remake has; the retired one says what it is.
    assert.match(page('furniture_walldecor'), /<h1>Wall Decoration \(retired\)<\/h1>/);
    assert.match(page('furniture_walldeco'), /<h1>Wall Decoration<\/h1>/);
  });

  it('never says "In the remake" on the page of an item that is not in it', () => {
    for (const item of data.items) {
      if (inRemake(item.status)) continue;
      const html = page(item.id);
      assert.ok(!html.includes('In the remake'), `${item.id} (${item.status}) says In the remake`);
      assert.match(html, /<h2 id="remake-h">In Groddle<\/h2>/, item.id);
    }
    for (const item of data.items.filter((i) => i.status === 'source').slice(0, 50)) assert.match(page(item.id), /<h2 id="remake-h" class="visually-hidden">In the remake<\/h2>/, item.id);
  });

  it('lets the list and the search tell what is in Groddle from what is not', () => {
    const index = readFileSync(join(items, 'index.html'), 'utf8');
    const out = data.items.filter((i) => !inRemake(i.status)).length;
    assert.match(index, new RegExp(`data-here="no" aria-pressed="false">Not in Groddle <span class="count">${out.toLocaleString('en-US')}</span>`));
    assert.match(index, /data-here="yes" aria-pressed="true">In Groddle <span class="count">/);
    for (const key of ['retired_original', 'staff_only', 'staff_gift']) assert.match(index, new RegExp(`data-status="${key}"`), key);
    const js = readFileSync(join(items, 'catalog.js'), 'utf8');
    assert.match(js, /state\.here = \['yes', 'no'\]\.includes\(p\.get\('here'\)\)/);
    assert.match(js, /IN_REMAKE\.has\(item\.status\) === \(state\.here === 'yes'\)/);
    assert.match(js, /Not in Groddle<span class="ency-sep">,<\/span><\/span>/);
    // The search carries each item's status, and its labels say which are in the remake.
    assert.equal(search.statuses.staff_gift, STATUS.staff_gift.label);
    assert.ok(!search.inRemake.includes('staff_gift') && !search.inRemake.includes('retired_original'));
    const row = search.entries.find((x) => x.s === 'items' && x.id === 'dusty_stick');
    assert.equal(row?.st, 'staff_gift');
    assert.equal(shownStatus('dusty_stick', 'excluded', whyNot), 'staff_gift');
  });
});

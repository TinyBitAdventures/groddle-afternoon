/**
 * #912 (Austin 2026-12-02, idea I341): items made for Groddle get encyclopedia pages of their own,
 * tagged "New in the remake", and a list page; Tiny Speck's item one is drawn from links to it
 * (the Cornucopia of Crops to Pot's Cornucopia). Which items comes from the inventions register's
 * kept entries (tools/inventions/inventions.json `items`), their words from the game
 * (tools/encyclopedia/new-items.mjs); tools/catalog/build.mjs writes the pages.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NEW_LIST_DIR, NEW_STATUS, loadNewItems } from '../tools/encyclopedia/new-items.mjs';

const spike = join(import.meta.dirname, '..');
const items = join(spike, 'public', 'encyclopedia', 'items');
const page = (id) => (existsSync(join(items, id, 'index.html')) ? readFileSync(join(items, id, 'index.html'), 'utf8') : '');
const GSJS = join(spike, '..', 'glitch-GameServerJS');
const made = await loadNewItems(spike, { isGsjsItem: (id) => existsSync(join(GSJS, 'items', `${id}.js`)) });
const register = JSON.parse(readFileSync(join(spike, 'tools', 'inventions', 'inventions.json'), 'utf8'));

describe('#912 New in the remake', () => {
  it('has a page for each item made for Groddle, the Pot Luck Day ones among them', () => {
    const ids = made.map((n) => n.id);
    for (const id of ['rooster_plume', 'turkey_tailfan', 'fancy_feather', 'harvest_stuffing', 'pots_cornucopia']) assert.ok(ids.includes(id), id);
    for (const n of made) {
      const html = page(n.id);
      assert.ok(html, `${n.id} has a page`);
      assert.match(html, new RegExp(`<span class="pill st-${NEW_STATUS}"[^>]*>New in the remake</span>`), `${n.id} is tagged`);
      assert.ok(html.includes(`<h1>${n.name.replace(/&/g, '&amp;')}</h1>`), `${n.id} is named ${n.name}`);
      assert.match(html, /<h3>How to get it<\/h3>/, `${n.id} says how to get it`);
    }
  });

  it('takes its items only from kept register entries, never one of Tiny Speck’s', () => {
    const kept = new Set(register.entries.filter((e) => e.status === 'kept').flatMap((e) => (e.items || []).map((r) => r.id)));
    assert.deepEqual(new Set(made.map((n) => n.id)), kept);
    for (const n of made) assert.ok(!existsSync(join(GSJS, 'items', `${n.id}.js`)), `${n.id} is ours`);
  });

  it('lists them all on the list page, linked from the item catalog', () => {
    const list = page(NEW_LIST_DIR);
    for (const n of made) assert.ok(list.includes(`href="../../../encyclopedia/items/${n.id}/"`), `${n.id} is on the list`);
    assert.ok(page('').includes(`href="${NEW_LIST_DIR}/"`), 'the catalog links the list');
  });

  it('says where each comes from, out of the game’s own data', () => {
    const say = (id) => page(id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.match(say('rooster_plume'), /Toy Vendor, during Pot Luck Day/);
    assert.match(say('harvest_stuffing'), /Awesome Pot/);
    assert.match(say('pots_cornucopia'), /Pot’s Empty Table/);
    assert.match(say('fancy_feather'), /dressed Chicken/);
  });

  it('links the Cornucopia of Crops to Pot’s Cornucopia, and back', () => {
    assert.ok(page('cornucopia_crops').includes('href="../../../encyclopedia/items/pots_cornucopia/"'), 'Cornucopia of Crops links Pot’s Cornucopia');
    assert.ok(page('pots_cornucopia').includes('href="../../../encyclopedia/items/cornucopia_crops/"'), 'and Pot’s Cornucopia links it');
  });
});

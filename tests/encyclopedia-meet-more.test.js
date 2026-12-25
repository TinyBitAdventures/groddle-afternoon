/**
 * Encyclopedia review (Austin 2026-12-10, gap 8): the 23 creatures and people whose pages said only "you will meet
 * it/them out in the world" now say where (tools/encyclopedia/where-to-meet.mjs MEET_MORE), and the ones the game's
 * data puts on fixed streets list those streets under "Where to find it", linked, as every other creature does.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MEET_MORE, checkMeetMore } from '../tools/encyclopedia/where-to-meet.mjs';
import { CRAB_STREETS } from '../public/js/crabs.js?v=7cdcd1df';
import { SMUGGLER_STREETS } from '../public/js/smuggling.js?v=0c9a3870';

const enc = join(import.meta.dirname, '..', 'public', 'encyclopedia');
const ANIMALS = ['npc_cactus', 'npc_crab', 'npc_deimaginator', 'npc_dustbunny', 'npc_flamingo', 'npc_fox', 'npc_juju_bandit', 'npc_squid', 'npc_swoonerfly'];
const PEOPLE = ['bag_butler', 'hell_bartender', 'magic_rock', 'npc_bureaucrat', 'npc_crafty_bot', 'npc_forehorseman', 'npc_garden_gnome', 'npc_jabba1', 'npc_jabba2', 'npc_quest_giver_widget', 'npc_rube', 'npc_smuggler', 'npc_sno_cone_vending_machine', 'npc_spinning_wheel', 'npc_yoga_frog'];
const pageOf = (id) => join(enc, ANIMALS.includes(id) ? 'animals' : 'people', id, 'index.html');
const read = (id) => readFileSync(pageOf(id), 'utf8');

describe('encyclopedia: where to meet the creatures and people that had no place', () => {
  it('covers all 24, and every line still holds against the game', () => {
    assert.deepEqual(Object.keys(MEET_MORE).sort(), [...ANIMALS, ...PEOPLE].sort());
    assert.deepEqual(checkMeetMore(), []);
  });

  it('no page of theirs says only "out in the world"; each says its own line', () => {
    for (const id of [...ANIMALS, ...PEOPLE]) {
      const html = read(id);
      assert.ok(!/meet (it|them) out in the world/.test(html), id);
      assert.ok(html.includes(MEET_MORE[id].words.replace(/’/g, '’').replace(/&/g, '&amp;')), `${id}: its line`);
      assert.doesNotMatch(MEET_MORE[id].words, /[—–]|\b(I|we|our)\b/, id);
    }
  });

  it('lists the streets the data puts them on, each linking its street page', () => {
    const crab = read('npc_crab');
    assert.ok(crab.includes(`On ${CRAB_STREETS.length} streets in `), 'crab streets');
    const smuggler = read('npc_smuggler');
    assert.ok(smuggler.includes(`On ${SMUGGLER_STREETS.length} streets in `), 'smuggler streets');
    for (const id of Object.keys(MEET_MORE).filter((k) => MEET_MORE[k].streets)) {
      const html = read(id);
      const at = html.indexOf('id="where-h"');
      assert.ok(at > 0, `${id}: a Where to find it band`);
      const band = html.slice(at, html.indexOf('</section>', at));
      const links = [...band.matchAll(/ href="([^"#]+streets\/[a-z0-9-]+\/)"/g)].map(([, h]) => h);
      assert.ok(links.length >= 1, `${id}: street links`);
      for (const h of links) assert.ok(existsSync(join(resolve(pageOf(id), '..'), h, 'index.html')), `${id}: ${h}`);
    }
  });
});

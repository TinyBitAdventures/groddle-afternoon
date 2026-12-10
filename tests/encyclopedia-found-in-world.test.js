/**
 * Encyclopedia review (2026-12-10, content #17 / data issue 3): "Found out in the world." was the
 * whole "How to get it" on 66 item pages. It is honest for street fixtures (trees, teleporters,
 * buttons), but misleading where the game hands the thing out somewhere you can name: the Butler's
 * delivery at level 3, a quest's room, a potion's cloud, Hell, your Tower's floor project. Those
 * pages now say where (tools/catalog/handouts.mjs, each line tied to the code that places it).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const pub = join(import.meta.dirname, '..', 'public');
const howTo = (id) => {
  const html = readFileSync(join(pub, `encyclopedia/items/${id}/index.html`), 'utf8');
  const a = html.indexOf('<h3>How to get it</h3>');
  const end = html.indexOf('</section>', a);
  const b = html.indexOf('<h3 class="cat-for">', a);
  return html.slice(a, b > 0 && b < end ? b : end).replace(/<[^>]+>/g, ' ').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ').replace('How to get it', '').trim();
};

const NAMED = {
  butler_box: /Delivered to your home street once you have a home and reach level 3\./,
  bag_butler: /Comes out of the Special One-Time Delivery/,
  firefly_whistle: /In the Fireflex 3000 Lab, on the quest “Firefly Whistle”\./,
  whistle_stand_button: /on the quest “Firefly Whistle”/,
  club_house_picture: /on the quest “Join the Club”/,
  esquibeth_button: /on the quest “The Last Pilgrimage of Esquibeth”/,
  letter_block: /on the quests “Child's Play” and “Word Up”/,
  rook_egg: /on the quest “Prove Your Rook-Fighting Mettle”/,
  light_beam: /Shim Shiri/,
  toy_star_1: /Symphonious Maximus/,
  crown_game_lock: /Game of Crowns arena/,
  golgi_apparatus: /Dust Trap in Baqala/,
  graveside_marker: /where someone croaks/,
  bunch_of_grapes_hell: /Grows in Hell[^.]*squish 11/,
  tower_expander: /your Tower while its floor project runs/,
  avatar_embiggenifier: /pours an Embiggenifying Potion/,
  avatar_smallifier: /pours a De-Embiggenifying Potion/,
  anti_gravitys_rainbow: /pours a Rainbow Juice/,
  bag_sdb: /Nothing in the remake hands out this older box yet/,
  bag_cabinet_crap_2_3: /Nothing in the remake hands out this size yet/,
};

describe('encyclopedia: "Found out in the world." only where nothing more is known', () => {
  for (const [id, line] of Object.entries(NAMED)) {
    it(`${id} says where it comes from`, () => {
      const how = howTo(id);
      assert.notEqual(how, 'Found out in the world.', `${id} still says only "Found out in the world."`);
      assert.match(how, line);
    });
  }

  it('street fixtures keep the plain line', () => {
    for (const id of ['trant_fruit', 'wood_tree', 'teleporter_visible', 'quoin']) assert.equal(howTo(id), 'Found out in the world.', id);
  });
});

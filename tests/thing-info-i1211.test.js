/**
 * I1211 (Austin 2026-12-31): the "i" on the menus of animals, trees, patches and rocks. Every one that gets it shows
 * its own picture and sensible words; one with nothing to say gets no button.
 * Run: node --test tests/thing-info-i1211.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const game = read('public/game.js');
const key = (name) => game.match(new RegExp(`\\./js/${name.replace('.', '\\.')}\\?v=[0-9a-f]{8}`))[0];
const load = (name) => import(join(root, 'public', key(name)));
const { THINGS, thingInfoClass } = await load('thing-info.js');
const { itemInfoCard } = await load('item-info.js');
const { ROCK_CATALOG } = await load('mining.js');
const { things, items } = JSON.parse(read('public/assets/content/item-info.json'));
const search = JSON.parse(read('public/encyclopedia/search.json'));
const novice = { skill: () => false, recipeKnown: () => true, has: () => false, badge: () => false, level: 1, energy: 50 };
const master = { skill: () => true, recipeKnown: () => true, has: () => true, badge: () => true, level: 60, energy: 50 };
const plain = (html) => html.replace(/<[^>]+>/g, '');
const cardOf = (cls, ctx = novice) => itemInfoCard(cls, { desc: things[cls], extras: items[cls] || [], ctx });

/** What the streets have that is an animal, plant, patch or rock and gets no button, and why. */
const NO_BUTTON = {
  npc_blimp: 'a ride, not an animal',
  npc_catch_me_ghost: 'a party game',
  npc_deimaginator: 'a chaser, no menu',
  npc_juju_bandit: 'a chaser, no menu',
  npc_flamingo: 'Tiny Speck gave it no words',
  npc_swoonerfly: 'Tiny Speck gave it no words',
};

describe('the things with an info card', () => {
  for (const [cls, { name, pic }] of Object.entries(THINGS)) {
    it(`${cls}: its picture, its words, nothing about price or slots`, () => {
      assert.ok(existsSync(join(root, 'public', pic)) && statSync(join(root, 'public', pic)).size > 300, `${pic} is there`);
      assert.match(pic, new RegExp(cls.replace(/^npc_|^trant_|_enchanted$|_\d$/g, '')), 'its own art');
      assert.ok(name && !/_/.test(name));
      const card = cardOf(cls);
      assert.ok(card.body.length > 10, 'a description');
      assert.deepEqual(card.rows, [], 'no price, slot or use lines');
      for (const line of [card.body, ...card.tips, ...card.warnings].map(plain)) {
        assert.doesNotMatch(line, /glitch\b|undefined|null|\\|<|_/i, line);
        assert.doesNotMatch(line, /[a-z]\.[A-Z]| {2}| \.$/, line);
        assert.doesNotMatch(line.replace(/\s*[\u2014\u2013]\s*/g, ', '), /[\u2014\u2013]/);
      }
    });
  }

  it('a tip about a skill you have stays hidden', () => {
    for (const cls of Object.keys(THINGS)) for (const tip of cardOf(cls, master).tips) assert.doesNotMatch(plain(tip), /is easier with/, `${cls}: ${plain(tip)}`);
    assert.ok(cardOf('jellisac').tips.some((t) => /Jellisac Hands/.test(t)));
  });

  it('the names are the Encyclopedia\'s, and each has its page there', () => {
    const page = (cls) => search.entries.find((e) => ['animals', 'items'].includes(e.s) && e.id === cls);
    for (const [cls, { name }] of Object.entries(THINGS)) {
      const e = page(cls);
      if (e) assert.equal(name, e.n);
      else assert.ok(search.folded[`items:${cls}`], `${cls} is folded into another page`);
    }
  });
});

describe('who gets the button', () => {
  it('every animal of the Encyclopedia but those with a reason', () => {
    const animals = search.entries.filter((e) => e.s === 'animals' && !e.id.startsWith('npc_cubimal')).map((e) => e.id);
    assert.ok(animals.length > 15);
    for (const id of animals) assert.equal(Boolean(THINGS[id]), !NO_BUTTON[id], id);
  });

  it('every tree, patch, rock and harvest the streets list', () => {
    const names = new Set(Object.values(THINGS).map((t) => t.name));
    const lists = search.entries.filter((e) => e.s === 'lists' && /harvest|rock mining|animal creature/.test(e.g || ''));
    assert.ok(lists.length > 25);
    for (const l of lists) {
      if (l.id.startsWith('dead-')) continue; // a dead tree is its own tree's class
      const pics = Object.entries(THINGS).filter(([, t]) => l.g.startsWith(`${t.name} `));
      assert.ok(pics.length, `${l.n}: ${[...names].join(', ')}`);
    }
    for (const id of Object.keys(ROCK_CATALOG)) assert.ok(THINGS[id], id);
  });

  it('an item on the ground, a person or a door has none; a baby animal has its item\'s card', () => {
    assert.equal(thingInfoClass({ classId: 'npc_piggy' }), 'npc_piggy');
    assert.equal(thingInfoClass({ classId: 'dropped_item', state: { classTsid: 'piglet' } }), 'piglet');
    assert.equal(thingInfoClass({ classId: 'dropped_item', state: { classTsid: 'apple' } }), '');
    for (const classId of ['npc_flamingo', 'npc_mailbox', 'home_door', 'pc_player', 'toString', undefined]) assert.equal(thingInfoClass({ classId }), '');
    assert.equal(thingInfoClass(null), '');
  });

  it('game.js: in the heading of the menu\'s first level, its card in the menu\'s place', () => {
    assert.match(game, /drawVerbMenuInfo\(menu, level \? '' : thingInfoClass\(target\)\);/);
    assert.match(game, /btn\.addEventListener\('click', \(\) => closeVerbMenu\(\)\);/);
    assert.match(game, /findItem: \(cls\) => \(THINGS\[cls\] \? null :/, 'no "Nibble it from Piggy" line');
  });
});

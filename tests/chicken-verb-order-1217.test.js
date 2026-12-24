/**
 * #1217 (live v0.104.0): the Chicken's menu put Squeeze first (sort 10) and Butter Up after it (60).
 * Glitch's npc_chicken.js lists butter_up sort_on 50, set_free 52, talk_to 53, incubate 56, name 57,
 * rename 58, squeeze 59, and the 2012 client sorted the menu ascending
 * (InteractionMenuController.as). Now the Chicken's verbs carry those numbers, except Squeeze, which stays
 * first (Austin 2026-12-12: the work verb leads, as on the piggy and butterfly). Chicken only: the
 * piggy, butterfly and tree menus stay as they are (Austin's call; #375 keeps Massage before Milk).
 * And the Chicken's dead feeding fields (`fed`, `hunger`, `feedCount`, from before G280 took Feed
 * away) are gone; an old save's are dropped at the next game day.
 * Run: node --test tests/chicken-verb-order-1217.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { animalStatusLabel, createAnimalState, resetAnimalDay } from '../public/js/animals.js?v=78573c8d';
import { getVerbsFor } from '../public/content.js?v=dca502ad';

const ROOT = join(import.meta.dirname, '..');
const GSJS = [join(ROOT, '..', 'glitch-GameServerJS', 'items'), join(homedir(), 'Documents/glitch-audit/glitch-GameServerJS/items')].find((p) => existsSync(p));

/** npc_chicken.js verbs.<id> sort_on, as read from the source (and checked against it below). */
const SORT_ON = Object.freeze({ butter_up: 50, set_free: 52, talk_to: 53, incubate: 56, name: 57, rename: 58, squeeze: 59 });

/** verbs.<key> -> sort_on from a GSJS item file. */
function gsjsSortOn(file) {
  const out = {};
  let cur = null;
  for (const line of readFileSync(join(GSJS, file), 'utf8').split('\n')) {
    const v = line.match(/^verbs\.([a-z_]+) = /);
    if (v) cur = v[1];
    const s = line.match(/"sort_on"\s*:\s*(\d+)/);
    if (s && cur && !(cur in out)) out[cur] = Number(s[1]);
  }
  return out;
}

const pc = { energy: 100, mood: 50, xp: 0, imagination: 0 };
const menu = (state, ctx = {}) => getVerbsFor({ classId: 'npc_chicken', state: createAnimalState('npc_chicken', state) }, { pc, inv: {}, ...ctx }).map((v) => v.id);
/** Ours: Squeeze first (sort 10), the rest by Glitch's sort_on. */
const OURS = Object.freeze({ ...SORT_ON, squeeze: 10 });
const glitchOrder = (ids) => [...ids].sort((a, b) => OURS[a] - OURS[b] || a.localeCompare(b));

describe('#1217 the Chicken menu in Glitch\'s order', () => {
  it('npc_chicken.js sort_on as the table says', { skip: !GSJS && 'no glitch-GameServerJS' }, () => {
    const so = gsjsSortOn('npc_chicken.js');
    for (const [id, n] of Object.entries(SORT_ON)) assert.equal(so[id], n, id);
  });

  it('on a street: Squeeze, Butter Up, Talk To', () => {
    assert.deepEqual(menu({}), ['squeeze', 'butter_up', 'talk_to']);
  });

  it('in your own yard with every skill, unnamed and named: Squeeze, then by sort_on', () => {
    const ctx = { streetTsid: 'RH_HOME_EXT', learned: ['animalhusbandry_1', 'animalkinship_5', 'herdkeeping_1'] };
    for (const state of [{}, { userName: 'Clucky' }]) {
      const ids = menu(state, ctx);
      const known = ids.filter((id) => id in SORT_ON);
      assert.ok(['butter_up', 'set_free', 'talk_to', 'incubate', 'squeeze'].every((id) => known.includes(id)), ids.join(','));
      assert.ok(known.includes(state.userName ? 'rename' : 'name'), ids.join(','));
      assert.deepEqual(known, glitchOrder(known));
    }
  });

  it('the piggy and butterfly keep their own order', () => {
    const ids = (classId) => getVerbsFor({ classId, state: createAnimalState(classId) }, { pc, inv: {} }).map((v) => v.id);
    const pig = ids('npc_piggy');
    assert.ok(pig.indexOf('pet') < pig.indexOf('nibble'), pig.join(','));
    const fly = ids('npc_butterfly');
    assert.ok(fly.indexOf('massage') < fly.indexOf('milk'), fly.join(','));
  });
});

describe('#1217 no feeding fields on a Chicken', () => {
  it('a new Chicken has no fed, hunger or feedCount', () => {
    const s = createAnimalState('npc_chicken');
    for (const k of ['fed', 'hunger', 'feedCount']) assert.equal(s[k], undefined, k);
  });

  it('an old save\'s fields read harmlessly and go at the next game day', () => {
    const s = createAnimalState('npc_chicken', { fed: true, hunger: 2, feedCount: 4, lastFed: 'grain', squeezed: 3 });
    assert.equal(animalStatusLabel('npc_chicken', s), 'Bok · squeeze for grain');
    resetAnimalDay('npc_chicken', s);
    for (const k of ['fed', 'hunger', 'feedCount', 'lastFed']) assert.equal(s[k], undefined, k);
    assert.equal(s.squeezed, 3);
  });
});

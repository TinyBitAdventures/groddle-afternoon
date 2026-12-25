/**
 * Renaming an animal follows the same "a place you own" rule as set free (chat 12-19 sibling).
 *
 * Glitch: animal_naming.js canName line 11, the owner of the place (pols_is_owner) can always name
 * and rename. Ours checked only the home street (husbandryCtx ownYard: RH_HOME_EXT) in the verb
 * list, while the rename handler (animal-husbandry-feature namingCtx, atHerdHome) already took any
 * home of yours, so a back yard or Tower animal named by someone else had no rename row.
 * Run: node --test tests/animal-rename-own-place.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createAnimalState } from '../public/js/animals.js?v=c2d1133a';
import { getVerbsFor } from '../public/content.js?v=74ce319e';

const GSJS = join(import.meta.dirname, '../../glitch-GameServerJS/items/include/animal_naming.js');
const LEARNED = ['animalkinship_5', 'herdkeeping_1'];
const pc = { energy: 100, mood: 100, level: 30 };

function rows(classId, ctx) {
  const state = { ...createAnimalState(classId), userName: 'Clucky', namer: 'someone-else', namedOn: Math.floor(Date.now() / 1000) };
  return getVerbsFor({ classId, state }, { pc, inv: {}, skills: { learned: LEARNED }, learned: LEARNED, ...ctx });
}

describe('rename in any place you own', () => {
  it("Glitch's canName lets the owner of the place rename", () => {
    assert.match(readFileSync(GSJS, 'utf8'), /pols_is_owner\(pc\)[^\n]*return true/);
  });

  it('a Chicken, Piggy and Butterfly named by someone else can be renamed in your back yard and Tower', () => {
    for (const classId of ['npc_chicken', 'npc_piggy', 'npc_butterfly']) {
      for (const streetTsid of ['RH_HOME_INT', 'RH_HOME_EXT', 'RH_HOME_TOWER']) {
        assert.ok(rows(classId, { streetTsid, ownsPlace: true }).some((v) => v.id === 'rename'), `${classId} at ${streetTsid}`);
      }
    }
  });

  it('not in a place that is not yours', () => {
    for (const classId of ['npc_chicken', 'npc_piggy', 'npc_butterfly']) {
      assert.ok(!rows(classId, { streetTsid: 'RH_HOME_INT', ownsPlace: false }).some((v) => v.id === 'rename'), classId);
      assert.ok(!rows(classId, { streetTsid: 'GA5101HF7F429V1', ownsPlace: false }).some((v) => v.id === 'rename'), classId);
    }
  });
});

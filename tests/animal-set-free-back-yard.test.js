/**
 * Chat (v0.116.0): "how does one release critters from a backyard? I am not seeing it on the menu".
 *
 * Glitch: a Chicken's and a Butterfly's "set free" shows wherever container.owner == pc (any place
 * of your own: the house with its back yard, the yard, the Tower), with Herdkeeping
 * (items/npc_chicken.js 359-391, npc_butterfly.js 320-352). Ours offered it only on the home
 * street (content.js husbandryCtx ownYard: RH_HOME_EXT), so a back yard animal (the house's ground
 * floor, RH_HOME_INT) had no row. Now it follows ownsPlace (homeContext inHome && owned), as
 * capture's own-place rule already did. Piggies had no set free in Glitch (Herdkeeping's capture, then
 * Release from the pack, hogtied_piggy.js verbs.release); ours have it at home since I1263.
 * Run: node --test tests/animal-set-free-back-yard.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createAnimalState } from '../public/js/animals.js?v=0380b501';
import { getVerbsFor } from '../public/content.js?v=05fb4d30';
import { SET_FREE, applySetFree, setFreePrompt } from '../public/js/animal-set-free.js?v=80b4607c';

const GSJS = join(import.meta.dirname, '../../glitch-GameServerJS/items');
const LEARNED = ['herdkeeping_1'];
const pc = { energy: 100, mood: 100, level: 30 };

function verbs(classId, ctx) {
  return getVerbsFor({ classId, state: createAnimalState(classId) }, { pc, inv: {}, skills: { learned: ctx.learned ?? LEARNED }, learned: ctx.learned ?? LEARNED, ...ctx });
}

describe('set free in any place you own (back yard chat 12-19)', () => {
  it("Glitch's set free asks container.owner == pc, not the yard street", () => {
    for (const file of ['npc_chicken.js', 'npc_butterfly.js']) {
      assert.match(readFileSync(join(GSJS, file), 'utf8'), /verbs\.set_free[\s\S]{0,900}this\.container\.owner != pc/, file);
    }
  });

  it('a Chicken and a Butterfly in your back yard (the house, RH_HOME_INT) can be set free', () => {
    for (const classId of ['npc_chicken', 'npc_butterfly']) {
      for (const streetTsid of ['RH_HOME_INT', 'RH_HOME_EXT', 'RH_HOME_TOWER']) {
        const row = verbs(classId, { streetTsid, ownsPlace: true }).find((v) => v.id === 'set_free');
        assert.ok(row, `${classId} at ${streetTsid}`);
        assert.equal(row.enabled, true, `${classId} at ${streetTsid}`);
      }
    }
  });

  it('online, your own house and yard (MPH_<id>_*) count as yours', () => {
    assert.ok(verbs('npc_chicken', { streetTsid: 'MPH_42_IN', ownsPlace: true }).some((v) => v.id === 'set_free'));
  });

  it("not where you are not the owner, and greyed with Glitch's line without Herdkeeping", () => {
    assert.equal(verbs('npc_chicken', { streetTsid: 'MPH_42_IN', ownsPlace: false }).some((v) => v.id === 'set_free'), false);
    assert.equal(verbs('npc_butterfly', { streetTsid: 'LA5101', ownsPlace: false }).some((v) => v.id === 'set_free'), false);
    const row = verbs('npc_chicken', { streetTsid: 'RH_HOME_INT', ownsPlace: true, learned: [] }).find((v) => v.id === 'set_free');
    assert.equal(row?.enabled, false);
    assert.equal(row.reason, SET_FREE.noSkill);
  });

  it('a Piggy of your own has it under Capture, for 5 energy (I1263, ours)', () => {
    for (const streetTsid of ['RH_HOME_INT', 'RH_HOME_EXT', 'MPH_42_IN']) {
      const rows = verbs('npc_piggy', { streetTsid, ownsPlace: true });
      const ids = rows.map((v) => v.id);
      assert.equal(ids[ids.indexOf('capture') + 1], 'set_free', ids.join(','));
      const row = rows.find((v) => v.id === 'set_free');
      assert.equal(row.enabled, true);
      assert.equal(row.energy, SET_FREE.energy);
    }
    assert.equal(verbs('npc_piggy', { streetTsid: 'LA5101', ownsPlace: false }).some((v) => v.id === 'set_free'), false);
    assert.equal(verbs('npc_piggy', { streetTsid: 'MPH_42_IN', ownsPlace: true, learned: [] }).find((v) => v.id === 'set_free').reason, SET_FREE.noSkill);
  });

  it('low energy never greys it, and it costs what the Chicken costs', () => {
    const row = getVerbsFor({ classId: 'npc_piggy', state: createAnimalState('npc_piggy') }, { pc: { ...pc, energy: 1 }, inv: {}, learned: LEARNED, streetTsid: 'RH_HOME_INT', ownsPlace: true }).find((v) => v.id === 'set_free');
    assert.equal(row.enabled, true);
    const me = { energy: 100, maxEnergy: 100, mood: 50, maxMood: 100 };
    const res = applySetFree('npc_piggy', me, 0);
    assert.deepEqual(res.slugs, { mood: 20, energy: 5 });
    assert.ok(res.line);
    assert.equal(setFreePrompt('npc_piggy', 'Truffle'), 'Are you sure you want to let your piggy named Truffle out into the wilderness?');
    for (const line of SET_FREE.classes.npc_piggy.responses) assert.doesNotMatch(line, /[\u2013\u2014]|Glitch/);
  });
});

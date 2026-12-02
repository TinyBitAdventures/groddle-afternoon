/**
 * #911: in Glitch, croaking left you Pooped. player.js croak() 1257-1261 bumps deaths_today, then
 * metabolics_lose_energy(all) runs while is_dead is still 0 (set at 1288), so inc_metabolics.js
 * 142-155 applies 'pooped' (half speed, half jump: catalog_buffs.js 1689-1704). Wine of the Dead
 * drunk while dead then lifts it (wine_of_the_dead.js 73, 87-90), and resurrect() gives 10% energy
 * instead of the Pooped 5% (player.js 1344-1347).
 * Before the fix croak() set isDead and energy 0 together and checkPooped() returns early on isDead,
 * so the dead were never Pooped and the wine was always refused in Naraka.
 * Run: node --test tests/croak-leaves-pooped-911.test.js
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRAPES_REQUIRED, HELL_ONE_GRAPES, createHellState, croak, checkPooped, drinkWineOfTheDead, energyConsumedTodayFor,
  hellPhysics, isPooped, resurrect, squishGrape, wineDrinkConditions,
} from '../public/js/hell.js?v=e2ae83c7';

const now = Date.UTC(2026, 11, 2, 15, 0, 0);
const pc = { energy: 0, energyMax: 100, maxEnergy: 100, mood: 0 };
const die = (state = createHellState(), extra = {}) => croak(state, { streetTsid: 'GLIF37ASJFE1AVQ', x: 0, y: 0, now, rng: () => 0, pc, ...extra });
const squishAll = (state) => HELL_ONE_GRAPES.slice(0, GRAPES_REQUIRED).reduce((s, g) => squishGrape(s, g.id, now + 2000).state, state);

it('a croak leaves you Pooped, so Wine of the Dead can be drunk in Naraka', () => {
  const died = die();
  assert.equal(died.ok, true);
  // The energy loss the croak itself causes (pc at 0 of 100), as hell-feature's watcher sees it.
  const after = checkPooped(died.state, { energy: 0, energyMax: 100, maxEnergy: 100 }, now + 1000);
  const state = after.applied ? after.state : died.state;
  assert.equal(isPooped(state, now + 1000), 'pooped', 'Glitch: croak -> Pooped');
  assert.equal(wineDrinkConditions(state, now + 1000).state, 'enabled', 'Glitch: the wine works while dead and Pooped');
});

it('the croak itself applies Pooped, with its prompt, and halves speed and jump', () => {
  const died = die();
  assert.equal(died.state.isDead, true);
  assert.equal(died.state.pooped?.kind, 'pooped');
  assert.ok(died.effects.some((e) => e.type === 'prompt' && /seriously pooped/.test(e.text)), 'the Pooped prompt (catalog_buffs.js 1706)');
  assert.deepEqual(hellPhysics(died.state, now + 1), { speed: 0.5, jump: 0.5 });
});

it('the energy a croak takes counts toward today, and a croak past 20 tanks is Super Pooped', () => {
  const died = die(createHellState(), { pc: { ...pc, energy: 40 } });
  assert.equal(energyConsumedTodayFor(died.state, now), 40);
  const spent = { ...createHellState(), energyConsumedToday: 100 * 20, energyConsumedDayKey: died.state.energyConsumedDayKey };
  assert.equal(die(spent).state.pooped?.kind, 'super_pooped');
});

it('Wine of the Dead protects: drunk before, the croak leaves you un-Pooped', () => {
  assert.equal(die({ ...createHellState(), dontGetPooped: true }).state.pooped, null);
});

it('Wine of the Dead in Naraka lifts Pooped, so you resurrect at 10% and jump in full', () => {
  const dead = die().state;
  const drunk = drinkWineOfTheDead(dead, { now: now + 1000 });
  assert.equal(drunk.ok, true);
  assert.equal(drunk.reason, 'unpooped');
  assert.equal(isPooped(drunk.state, now + 1000), null);
  assert.deepEqual(hellPhysics(drunk.state, now + 1000), { speed: 1, jump: 1 });
  const back = resurrect(squishAll(drunk.state), pc, now + 3000);
  assert.equal(back.ok, true);
  assert.equal(back.metabolics.energy, 10);

  // Without the wine: still Pooped on the way out, at 5% (player.js 1344-1347).
  const plain = resurrect(squishAll(dead), pc, now + 3000);
  assert.equal(plain.metabolics.energy, 5);
  assert.equal(isPooped(plain.state, now + 3000), 'pooped');
});

// #963: online, a Butterfly someone else massaged read "Massaged 1× today · ready for milking" for you,
// then milking refused you: Glitch keeps one massage per player (npc_butterfly.js 734-743,
// this.massagers[pc.tsid]), so only your own massage makes it ready for you.
import test from 'node:test';
import assert from 'node:assert/strict';

import { applyCreatureState, sharedCreatureLabel } from '../public/js/street-creatures.js?v=b493d593';
import { tendVerbStates } from '../public/js/tend-status.js?v=38a12db3';
import { animalStatusLabel } from '../public/js/animals.js?v=7fe86841';

// features/street-objects-feature.js: the shared label, else the animal's own.
const subtitle = (state) => sharedCreatureLabel('npc_butterfly', state) || animalStatusLabel('npc_butterfly', state);

test('#963 a Butterfly someone else massaged does not tell you it is ready for milking', () => {
  const state = { massageUsesToday: 0, milkUsesToday: 0 };
  applyCreatureState('npc_butterfly', state, { id: 'butterfly:0', ms: 1, mk: 0 });
  assert.equal(state.sharedMassages, 1);
  const bubble = tendVerbStates({ classId: 'npc_butterfly', state }, [{ id: 'massage', enabled: true }, { id: 'milk', enabled: true }], {});
  assert.equal(bubble.milk, undefined);
  assert.doesNotMatch(subtitle(state), /ready for milking/);
  assert.equal(subtitle(state), 'Milk can fly · massage first');
});

test('#963 your own massage makes it ready for you', () => {
  const state = { massageUsesToday: 1, milkUsesToday: 0 };
  applyCreatureState('npc_butterfly', state, { id: 'butterfly:0', ms: 3, mk: 0 });
  assert.equal(subtitle(state), 'Massaged 1× today · ready for milking');
});

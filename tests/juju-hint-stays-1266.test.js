/**
 * #1266: a held Secret Juju Hint's text changed over time without digging.
 * Glitch: the text lived on the note item (help_juju_bandits.js giveHint 297-301 passes title and
 * contents into createItemFromSource; note_hint.js readNote 214-231 shows them), the spot on the
 * quest (hint_location, set in onAccepted 364 and chooseNextHint 255-258 after a dig only).
 * Nothing re-rolled it. The remake read the text from quest memory each time, and liveHunt dealt
 * a NEW random street (from the hub you stand in) whenever that memory row was missing. Now the
 * clue rides on the hint's copy (js/tools.js copy tags) and the hunt is rebuilt from it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as mod from '../public/js/quest-rooms/juju-camp.js?v=d2b92ead';
import { normalizeInstanceSave } from '../public/js/quest-instance.js?v=f074548e';
import { addItem, createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, copyTags, createToolConditionState, normalizeToolConditionState, setCopyTag } from '../public/js/tools.js?v=0bf4588a';

/** A pack with one hint (and its words, when given), bound as game.js binds it. */
function pack(words = null) {
  const inv = createInventory();
  const toolState = bindToolInventory(createToolConditionState(), inv);
  addItem(inv, 'note_hint', 1);
  addItem(inv, 'juju_trowel', 1);
  if (words) setCopyTag(toolState, 'note_hint', 0, words);
  return { inv, toolState };
}
/** The pack after a reload: the tool state through its save normalizer. */
function reloadPack(p) {
  const toolState = bindToolInventory(normalizeToolConditionState(JSON.parse(JSON.stringify(p.toolState))), p.inv);
  return { inv: p.inv, toolState };
}
const world = (memory, hubId, p) => ({
  engine: { street: { hubId }, toolState: p.toolState },
  questMemory: (id) => (memory[id] ||= {}),
  questActive: (id) => id === 'help_juju_bandits',
  questProgress: () => 0,
  count: (cls) => p.inv[cls] || 0,
  save() {},
});
const text = (h) => mod.clueFor(h)?.text;
const reload = (save) => normalizeInstanceSave(JSON.parse(JSON.stringify(save)));
// The normalizer live from 2026-10-21 to v0.56.0 (36885415c8d^ quest-instance.js 366-368).
const oldReload = (save) => {
  const memory = {};
  for (const [id, row] of Object.entries(save.memory)) memory[String(id).replace(/[^a-zA-Z0-9_-]/g, '')] = JSON.parse(JSON.stringify(row));
  return { ...save, memory };
};

describe('#1266 the juju hint text', () => {
  const start = { hub: 'baqala', location: 'dust_path', used: ['baqala'], hint: 1, color: 'red' };

  it('stays put across reloads and days, wherever you read it (Glitch: one spot per hint)', () => {
    let save = { memory: { [mod.HUNT_KEY]: { ...start } } };
    let p = pack(mod.hintWords(start));
    const first = text(save.memory[mod.HUNT_KEY]);
    for (const hub of ['86', '90', '91', '95', '']) {
      save = reload(save);
      p = reloadPack(p);
      assert.equal(text(mod.liveHunt(world(save.memory, hub, p))), first);
    }
  });

  it('a hunt wiped from the save is rebuilt from the words on the hint, not dealt again', () => {
    let save = { memory: { [mod.HUNT_KEY]: { ...start } } };
    const p = pack(mod.hintWords(start));
    const first = text(save.memory[mod.HUNT_KEY]);
    save = oldReload(save);                                // reload 1: hunt now under roomjuju_camphunt
    world(save.memory, '86', p).questMemory(mod.HUNT_KEY); // reading the hint creates an empty real row
    save = oldReload(save);                                // reload 2: the empty row overwrites the hunt
    save = reload(save);                                   // first load on v0.56.0+: migration finds {}
    const h = mod.liveHunt(world(save.memory, '90', p));   // read standing in Choru
    assert.equal(text(h), first, `hint text changed: "${first}" -> "${text(h)}"`);
    assert.deepEqual([h.hub, h.location, h.hint], ['baqala', 'dust_path', 1], 'the dig spot follows the note');
    assert.equal(mod.heldHintWords(world(save.memory, '90', p)).text, first, 'Read shows the note\'s words');
  });

  it('a hint from before the fix (no words) takes the hunt\'s clue on first read, and keeps it', () => {
    const memory = { [mod.HUNT_KEY]: { ...start } };
    const p = pack();
    const first = text(start);
    assert.equal(mod.heldHintWords(world(memory, '90', p)), null, 'precondition: no words yet');
    mod.liveHunt(world(memory, '90', p));
    assert.equal(copyTags(p.toolState, 'note_hint')[0]?.text, first, 'written, not re-dealt');
    delete memory[mod.HUNT_KEY];
    assert.equal(text(mod.liveHunt(world(memory, '95', p))), first, 'the hunt comes back from the note');
  });

  it('a hint with neither words nor a hunt is dealt once, then stays wherever it is read', () => {
    const memory = {};
    const p = pack();
    const dealt = text(mod.liveHunt(world(memory, '86', p)));
    assert.ok(dealt, 'a clue to read');
    for (const hub of ['90', '91', '95']) {
      delete memory[mod.HUNT_KEY];
      assert.equal(text(mod.liveHunt(world(memory, hub, p))), dealt);
    }
  });
});

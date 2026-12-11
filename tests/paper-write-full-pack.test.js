/**
 * Write on Paper with a full pack: paper.js write_on (158-162) is greyed "Your bag is full." when the
 * new note has nowhere to go and the Paper is a stack of more than one (a last sheet frees its own
 * slot). Ours opened the writing box anyway; on save the Paper and a Quill use were spent and the note
 * had no slot. Now it is refused before anything is taken, as Copy is (branch copynote, I202).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ITEM_CATALOG, addItem, countItem, isToolItem } from '../public/js/inventory.js?v=a765eb41';
import { bindToolInventory, createToolConditionState } from '../public/js/tools.js?v=8e4a8635';
import { PACK_CAPACITY, roomFor } from '../public/js/pack-slots.js?v=be7cf866';
import { NOTE_TEXT, paperWriteVerb, writePaperNote } from '../public/js/street-furniture.js?v=24211293';
import { streetFurnitureFeature as feature } from '../public/js/features/street-furniture-feature.js?v=d285af98';

const PEN = { learned: ['penmanship_1'], quillWorking: true, playerId: 'player' };
// With the Quill and the Paper, 14 more stacks fill a 16-slot pack.
const FILL = ['cherry', 'apple', 'meat', 'plum', 'orange', 'lemon', 'spinach', 'hatchet', 'pick', 'hoe', 'shovel', 'scraper', 'watering_can', 'bun'];

function fullEngine(paper, { fill = FILL } = {}) {
  const inv = {};
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  addItem(inv, 'quill', 1);
  addItem(inv, 'paper', paper);
  for (const c of fill) addItem(inv, c, 1);
  const log = [];
  const opts = { capacity: PACK_CAPACITY, catalog: ITEM_CATALOG, isTool: isToolItem };
  return {
    inv, toolState, learnedSkills: ['penmanship_1'], log,
    query: (hook, cls, n, e) => (hook === 'packRoom' ? roomFor(e.inv, {}, cls, n, opts) : null),
    refreshPack: () => {}, toast: (t) => log.push(t), pushActivity: (t) => log.push(t),
    setData: () => {}, save: () => {}, updateHud: () => {}, param: () => null, playSound: () => {},
  };
}

const writeVerb = (engine) => feature.packVerbs('paper', engine).find((v) => v.id === 'write_note');

describe('Write on Paper refuses a full pack before taking anything', () => {
  it('the pack is full (a check on the fixture)', () => {
    const engine = fullEngine(3);
    assert.equal(roomFor(engine.inv, {}, 'note', 1, { capacity: PACK_CAPACITY, catalog: ITEM_CATALOG, isTool: isToolItem }), 0);
  });

  it('Paper in a stack of more than one: greyed with paper.js\'s line; using it takes nothing', () => {
    const engine = fullEngine(3);
    const verb = writeVerb(engine);
    assert.deepEqual([verb.enabled, verb.reason], [false, 'Your bag is full.']);
    feature.runPackVerb('paper', 'write_note', engine);
    assert.ok(engine.log.includes('Your bag is full.'), 'said why');
    assert.equal(countItem(engine.inv, 'paper'), 3, 'no Paper taken');
    assert.equal(countItem(engine.inv, 'note'), 0);
  });

  it('a single sheet frees its own slot: Write on still works', () => {
    const engine = fullEngine(1);
    assert.equal(writeVerb(engine).enabled, true);
  });

  it('room in the pack: Write on works with a stack of Paper', () => {
    const engine = fullEngine(3, { fill: FILL.slice(1) });
    assert.equal(writeVerb(engine).enabled, true);
  });

  it('the words: the full pack first (paper.js order), and a pack that filled while writing is refused at save', () => {
    assert.equal(paperWriteVerb({ packFull: true }).reason, NOTE_TEXT.bagFull);
    assert.equal(paperWriteVerb({ ...PEN, packFull: true }).enabled, false);
    assert.equal(paperWriteVerb({ ...PEN, packFull: false }).enabled, true);
    const out = writePaperNote([], { title: 'Hi', body: 'there' }, { ...PEN, paper: 3, packFull: true });
    assert.deepEqual([out.ok, out.error], [false, 'Your bag is full.']);
    assert.equal(out.costs, undefined, 'nothing to take');
  });
});

/**
 * I202 (board Ideas thread 14 "Copy A Note", Austin 2026-12-10 "Yes, let's add this and tie it to
 * Penpersonship"): keep a copy of a note found somewhere while leaving it there for others.
 *
 * Glitch copied no note (items/note.js verbs: pickup, give, drop, write_on, read), so Copy is ours
 * (tools/inventions/inventions.json note-copy). It asks what writing asks (Penpersonship and a working
 * Quill, paper.js / note.js) and one Paper, and costs one Paper and one Quill use. The copy keeps the
 * title, the words and the first writer (so Write on refuses it, "This is not your note."), names who
 * copied it, and the note copied stays where it was. Teleportation Scripts, hints and the puzzle and
 * seasonal notes are items of their own and offer no Copy.
 *
 * All fail on main (09313c60b01): there is no noteCopyVerb, no copy verb on any note.
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ITEM_CATALOG, addItem, countItem, isToolItem } from '../public/js/inventory.js?v=a765eb41';
import { bindToolInventory, createToolConditionState } from '../public/js/tools.js?v=a4443966';
import { PACK_CAPACITY, roomFor } from '../public/js/pack-slots.js?v=be7cf866';
import { createDroppedItemState, dropInventoryStack } from '../public/js/world-items.js?v=545be03a';
import * as furniture from '../public/js/street-furniture.js?v=24211293';
import { carriedNoteList, giveCarriedNote, streetFurnitureFeature as feature } from '../public/js/features/street-furniture-feature.js?v=b5c0c727';

const { NOTE_TEXT, editNote, noteView, noteWriteVerb } = furniture;
const ADA = { lastEditor: 'player:7', authorName: 'Ada' };
const LETTER = { title: 'For whoever finds this', body: 'The view from the top of the hill is worth the climb.', ...ADA, lastEdited: 1700000000 };
const PEN = { learned: ['penmanship_1'], quillWorking: true, playerId: 'player', paper: 1 };

function fakeEngine({ skill = true, quill = true, paper = 2 } = {}) {
  const inv = {};
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  if (quill) addItem(inv, 'quill', 1);
  if (paper) addItem(inv, 'paper', paper);
  const log = [];
  return {
    inv,
    toolState,
    learnedSkills: skill ? ['penmanship_1'] : [],
    log,
    saves: 0,
    dropTsid: 'GA5101HF7F429V5',
    refreshPack: () => {},
    toast: (t) => log.push(t),
    pushActivity: (t) => log.push(typeof t === 'string' ? t : t?.base),
    playSound: () => {},
    setData: () => {},
    save() { this.saves += 1; },
    updateHud: () => {},
    param: () => null,
  };
}

const quillUses = (engine) => engine.toolState.condition?.quill?.uses ?? 0;

afterEach(() => feature.restore({}));

describe('I202: Copy on a note (the rules, js/street-furniture.js)', () => {
  it('is offered on a note that can be read, refused in order: skill, Quill, Paper', () => {
    assert.equal(typeof furniture.noteCopyVerb, 'function', 'noteCopyVerb exists');
    const ok = furniture.noteCopyVerb(LETTER, PEN);
    assert.deepEqual([ok.id, ok.label, ok.enabled, ok.reason], ['copy', 'Copy', true, '']);
    assert.equal(furniture.noteCopyVerb(LETTER, { ...PEN, learned: [] }).reason, 'You need to learn Penpersonship.');
    assert.equal(furniture.noteCopyVerb(LETTER, { ...PEN, quillWorking: false }).reason, 'You need a working quill.');
    assert.equal(furniture.noteCopyVerb(LETTER, { ...PEN, paper: 0 }).reason, 'You need a sheet of Paper to copy onto.');
    assert.equal(furniture.noteCopyVerb({ title: 'Untitled' }, PEN).reason, NOTE_TEXT.blank, 'a blank note has nothing to copy');
    // A street note's own words count (initial text).
    assert.equal(furniture.noteCopyVerb({ initialTitle: 'Notice', initialText: 'Hello' }, PEN).enabled, true);
  });

  it('is absent on Teleportation Scripts, hints and the puzzle and seasonal notes', () => {
    for (const classTsid of ['teleportation_script', 'teleportation_script_imbued', 'note_hint', 'note_manor_mystery', 'note_pole', 'glitchmas_card', 'glitchmas_cracker_joke', 'glitchmas_cracker_factoid']) {
      assert.equal(furniture.noteCopyVerb(LETTER, { ...PEN, classTsid }), null, classTsid);
      assert.equal(furniture.copyNote(LETTER, { ...PEN, classTsid }).ok, false, classTsid);
    }
    assert.ok(furniture.noteCopyVerb(LETTER, { ...PEN, classTsid: 'note' }));
  });

  it('makes a note with the same words and first writer, named as copied, and leaves the original alone', () => {
    const original = structuredClone(LETTER);
    const out = furniture.copyNote(original, PEN);
    assert.equal(out.ok, true);
    assert.deepEqual(out.costs, { paper: 1, quillWear: 1 });
    assert.deepEqual(original, LETTER, 'the original is untouched');
    const view = noteView(out.note, PEN);
    assert.equal(view.title, LETTER.title);
    assert.equal(view.body, LETTER.body);
    assert.equal(out.note.lastEditor, 'player:7', 'the writer stays Ada');
    assert.equal(out.note.authorName, 'Ada');
    assert.equal(out.note.copiedBy, 'player');
    assert.equal(furniture.copyByline(out.note), 'Written by Ada · copied by you');
    // Write on refuses it, as on Ada's own note.
    assert.equal(noteWriteVerb(out.note, PEN), null);
    assert.equal(editNote(out.note, { title: 'Mine now', body: 'x' }, PEN).error, NOTE_TEXT.notYours);
    assert.equal(view.disabledReason, NOTE_TEXT.notYours);
    // A copy of the copy keeps the first writer.
    const again = furniture.copyNote(out.note, PEN).note;
    assert.equal(again.lastEditor, 'player:7');
    assert.equal(again.authorName, 'Ada');
  });

  it('a copy of a note nobody wrote is not yours to write on either; a copy of your own note is', () => {
    const street = furniture.copyNote({ initialTitle: 'Notice', initialText: 'Hello there' }, PEN).note;
    assert.equal(noteWriteVerb(street, PEN), null);
    assert.equal(editNote(street, { title: 'x', body: 'y' }, PEN).error, NOTE_TEXT.notYours);
    assert.equal(furniture.copyByline(street), 'Left by someone who passed this way · copied by you');
    const mine = furniture.copyNote({ title: 'Mine', body: 'My words', lastEditor: 'player' }, PEN).note;
    assert.equal(noteWriteVerb(mine, PEN)?.enabled, true);
    assert.equal(furniture.copyByline(mine), 'Written by you · copied by you');
  });
});

describe('I202: Copy in the game (features/street-furniture-feature.js)', () => {
  it('in the pack: Copy beside Read, greyed with the reason when something is missing', () => {
    const none = fakeEngine({ skill: false });
    giveCarriedNote(none, LETTER);
    assert.deepEqual(feature.packVerbs('note', none, { copy: 0 }).find((v) => v.id === 'copy_note'), { id: 'copy_note', label: 'Copy', tooltip: NOTE_TEXT.copyTooltip, enabled: false, reason: 'You need to learn Penpersonship.' });
    feature.restore({});
    const noPaper = fakeEngine({ paper: 0 });
    giveCarriedNote(noPaper, LETTER);
    assert.equal(feature.packVerbs('note', noPaper, { copy: 0 }).find((v) => v.id === 'copy_note').reason, 'You need a sheet of Paper to copy onto.');
  });

  it('in the pack: one Paper and one Quill use make a second note, with Ada still its writer, and it survives a save', () => {
    const engine = fakeEngine();
    giveCarriedNote(engine, LETTER);
    const before = structuredClone(carriedNoteList(engine)[0]);
    const uses = quillUses(engine);
    assert.equal(feature.packVerbs('note', engine, { copy: 0 }).find((v) => v.id === 'copy_note')?.enabled, true);
    assert.equal(feature.runPackVerb('note', 'copy_note', engine, { copy: 0 }), true);
    assert.equal(countItem(engine.inv, 'paper'), 1, 'one Paper used');
    assert.equal(quillUses(engine), uses + 1, 'one Quill use');
    assert.equal(countItem(engine.inv, 'note'), 2);
    const [orig, copy] = carriedNoteList(engine);
    assert.deepEqual(orig, before, 'the note copied is unchanged');
    assert.equal(copy.title, LETTER.title);
    assert.equal(copy.body, LETTER.body);
    assert.equal(copy.authorName, 'Ada');
    assert.equal(copy.copiedBy, 'player');
    assert.ok(engine.saves > 0, 'saved');
    assert.ok(engine.log.includes(`You copied a note onto a sheet of Paper: ${LETTER.title}`));
    // No Write on for the copy.
    assert.equal(feature.packVerbs('note', engine, { copy: 1 }).some((v) => v.id === 'write_on_note'), false);
    // The save round trip (solo; online saves carry the same slice and copy words).
    const slice = JSON.parse(JSON.stringify(feature.save()));
    const tags = JSON.parse(JSON.stringify(engine.toolState));
    feature.restore({});
    const next = fakeEngine({ paper: 0 });
    Object.assign(next.toolState, tags);
    bindToolInventory(next.toolState, next.inv);
    next.inv.note = 2;
    feature.restore(slice, next);
    const back = carriedNoteList(next)[1];
    assert.equal(back.body, LETTER.body);
    assert.equal(back.authorName, 'Ada');
    assert.equal(back.lastEditor, 'player:7');
    assert.equal(back.copiedBy, 'player');
  });

  it('on the ground (your own drop, a home too): Copy beside Read; the note stays on the ground as it was', () => {
    const engine = fakeEngine();
    const ground = createDroppedItemState();
    engine.droppedItems = ground;
    addItem(engine.inv, 'note', 1);
    const down = dropInventoryStack(ground, engine.inv, engine.dropTsid, 'note', 1, { x: 10, y: 0 }, { tags: [{ id: 'n9', ...LETTER }] });
    const target = { classId: 'dropped_item', worldItemId: down.stack.id, state: { id: down.stack.id, classTsid: 'note', count: 1 } };
    const verbs = feature.decorateVerbs(target, [{ id: 'pickup', label: 'pick up', enabled: true }], engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.enabled]), [['pickup', true], ['note_read', true], ['note_copy', true]]);
    const lying = structuredClone(ground.streets[engine.dropTsid]);
    assert.equal(feature.runVerbOverride(target, 'note_copy', engine), true);
    assert.deepEqual(ground.streets[engine.dropTsid], lying, 'the note on the ground is untouched');
    assert.equal(carriedNoteList(engine)[0].authorName, 'Ada');
    assert.equal(countItem(engine.inv, 'paper'), 1);
  });

  it('online: a note another player left on the shared ground, its words as this page shows them', () => {
    const engine = fakeEngine();
    const words = { title: 'From Ada', body: 'Meet me at the shrine.', ...ADA };
    const shown = structuredClone(words);
    engine.query = (q, id) => (q === 'sharedGroundNoteWords' && id === 'drop-00000000000000a1' ? shown : null);
    const target = { classId: 'dropped_item', worldItemId: 'drop-00000000000000a1', state: { id: 'drop-00000000000000a1', classTsid: 'note', count: 1, shared: true } };
    const verbs = feature.decorateVerbs(target, [{ id: 'pickup', label: 'pick up', enabled: true }], engine);
    assert.ok(verbs.some((v) => v.id === 'note_copy' && v.enabled), 'Copy on the shared note');
    assert.equal(feature.runVerbOverride(target, 'note_copy', engine), true);
    assert.deepEqual(shown, words, 'the street keeps it as it was');
    const [copy] = carriedNoteList(engine);
    assert.equal(copy.body, 'Meet me at the shrine.');
    assert.equal(copy.lastEditor, 'player:7');
    assert.equal(copy.authorName, 'Ada');
  });

  it('Copy refused costs nothing', () => {
    const engine = fakeEngine({ quill: false });
    giveCarriedNote(engine, LETTER);
    feature.runPackVerb('note', 'copy_note', engine, { copy: 0 });
    assert.equal(countItem(engine.inv, 'paper'), 2);
    assert.equal(countItem(engine.inv, 'note'), 1);
    assert.ok(engine.log.includes('You need a working quill.'));
  });
});

describe('I202 follow-up: reading never says "This is not your note."', () => {
  it('a copy, and any other player\'s note, read with no refusal; Write on keeps it', () => {
    const copy = furniture.copyNote(LETTER, PEN).note;
    for (const note of [copy, LETTER]) {
      const view = noteView(note, PEN);
      assert.equal(view.readReason, '', 'nothing in the reading window');
      assert.equal(view.disabledReason, NOTE_TEXT.notYours, 'still the reason it can\'t be written on');
      assert.equal(view.canEdit, false);
    }
    // A note of your own still says why it can't be written on now.
    assert.equal(noteView({ title: 'Mine', body: 'x', lastEditor: 'player' }, { ...PEN, quillWorking: false }).readReason, NOTE_TEXT.needQuill);
  });
});

describe('I202 follow-up: a full pack', () => {
  const FILL = ['cherry', 'apple', 'meat', 'plum', 'orange', 'lemon', 'spinach', 'hatchet', 'pick', 'hoe', 'shovel', 'scraper', 'watering_can'];
  /** A 16-slot pack: Quill, Paper, a note to copy and 13 other stacks; packRoom as bags-feature answers it. */
  function fullEngine(paper) {
    const engine = fakeEngine({ paper });
    giveCarriedNote(engine, LETTER);
    for (const c of FILL) addItem(engine.inv, c, 1);
    const opts = { capacity: PACK_CAPACITY, catalog: ITEM_CATALOG, isTool: isToolItem };
    engine.query = (hook, cls, n, e) => (hook === 'packRoom' ? roomFor(e.inv, {}, cls, n, opts) : null);
    return engine;
  }

  it('Paper in a stack of more than one: refused with paper.js\'s line before anything is taken', () => {
    const engine = fullEngine(3);
    const uses = quillUses(engine);
    const verb = feature.packVerbs('note', engine, { copy: 0 }).find((v) => v.id === 'copy_note');
    assert.deepEqual([verb.enabled, verb.reason], [false, 'Your bag is full.']);
    feature.runPackVerb('note', 'copy_note', engine, { copy: 0 });
    assert.equal(countItem(engine.inv, 'paper'), 3, 'no Paper taken');
    assert.equal(quillUses(engine), uses, 'no Quill use');
    assert.equal(countItem(engine.inv, 'note'), 1, 'no copy, nothing lost');
    assert.ok(engine.log.includes('Your bag is full.'));
  });

  it('the last sheet of Paper frees its own slot: the copy fits', () => {
    const engine = fullEngine(1);
    assert.equal(feature.packVerbs('note', engine, { copy: 0 }).find((v) => v.id === 'copy_note').enabled, true);
    feature.runPackVerb('note', 'copy_note', engine, { copy: 0 });
    assert.equal(countItem(engine.inv, 'paper'), 0);
    assert.equal(countItem(engine.inv, 'note'), 2);
  });
});

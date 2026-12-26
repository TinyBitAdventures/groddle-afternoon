/**
 * I476 (ours): a saved Teleportation Point has a short private note. Glitch's nearest thing was the custom
 * note on a Teleportation Script, which these never reach.
 * Run: node --test tests/teleport-note-i476.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TARGET_NOTE_MAX, createScript, createTeleportState, listTargets, normalizeTeleportState, setTarget, setTargetNote, teleportToPoint } from '../public/js/teleportation.js?v=b12c1319';

const LEARNED = ['teleportation_1', 'teleportation_2', 'teleportation_3', 'teleportation_4', 'penmanship_1'];
const HECHEY = { tsid: 'GLI2V0UN7RD1T2J', x: 100, y: 50, label: 'Hechey Track' };
const SYLVAN = { tsid: 'GLI2BR7FPDD1ONU', x: 300, y: 50, label: 'Sylvan Grove' };
const ctx = { learned: LEARNED };

describe('I476: a note on a teleport point', () => {
  it('is kept through a save, sixty characters of plain text at most', () => {
    assert.equal(TARGET_NOTE_MAX, 60);
    let s = setTarget(createTeleportState(), 1, HECHEY, ctx).state;
    assert.equal('note' in s.targets[1], false);
    s = setTargetNote(s, 1, '  So many\nwood trees! ').state;
    s = normalizeTeleportState(JSON.parse(JSON.stringify(s)));
    assert.equal(s.targets[1].note, 'So many wood trees!');
    assert.equal(listTargets(s, LEARNED)[0].target.note, 'So many wood trees!');
    assert.equal(setTargetNote(s, 1, 'x'.repeat(200)).target.note.length, 60);
    assert.equal(normalizeTeleportState({ targets: { 1: { ...HECHEY, note: 'y'.repeat(500) } } }).targets[1].note.length, 60);
    assert.equal('note' in setTargetNote(s, 1, '  ').target, false, 'blank takes it away');
    assert.equal(setTargetNote(s, 2, 'nothing here').ok, false);
  });

  it('goes when the point moves to another street, stays when it moves along its own', () => {
    let s = setTarget(createTeleportState(), 1, { ...HECHEY, note: 'So many wood trees!' }, ctx).state;
    assert.equal(s.targets[1].note, 'So many wood trees!', 'added while saving the point');
    s = setTarget(s, 1, { ...HECHEY, x: 900 }, ctx).state;
    assert.equal(s.targets[1].note, 'So many wood trees!');
    assert.equal(s.targets[1].x, 900);
    s = setTarget(s, 1, { ...HECHEY, note: '' }, ctx).state;
    assert.equal(s.targets[1].note, undefined, 'the field left blank');
    s = setTarget(setTargetNote(s, 1, 'Back again').state, 1, SYLVAN, ctx).state;
    assert.equal(s.targets[1].note, undefined);
  });

  it('never reaches a Teleportation Script, and a point works as before', () => {
    const s = setTarget(createTeleportState(), 1, { ...HECHEY, note: 'Mine' }, ctx).state;
    const out = createScript(s, { ...HECHEY, note: 'Mine' }, { learned: LEARNED, quillWorking: true, paper: 1, energy: 90 });
    assert.equal(out.ok, true);
    assert.doesNotMatch(JSON.stringify(out.script), /Mine/);
    const go = teleportToPoint(s, 1, { learned: LEARNED, energy: 90, now: 1000, currentTsid: SYLVAN.tsid });
    assert.equal(go.ok, true);
    assert.equal(go.state.targets[1].note, 'Mine');
  });

  it('the card draws it as text and keeps its keys to itself', () => {
    const src = readFileSync(new URL('../public/js/features/teleportation-feature.js', import.meta.url), 'utf8');
    assert.match(src, /words\.textContent = target\.note;/);
    assert.match(src, /input\.maxLength = TARGET_NOTE_MAX;/);
    assert.match(src, /if \(e\.key !== 'Escape' && e\.key !== 'Tab'\) e\.stopPropagation\(\);/);
  });
});

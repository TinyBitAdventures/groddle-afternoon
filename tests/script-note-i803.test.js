/** I803: a Teleportation Script asks for a note, as Glitch's did, and whoever reads it sees it (TeleportationScriptDialog.as 41-42). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { COPY_TAG_RULES, cleanCopyTagOf } from '../public/js/copy-tags.js?v=615eefb8';
import { createScript, createTeleportState, scriptFromTag, scriptTag } from '../public/js/teleportation.js?v=d77a51e6';

const read = (p) => readFileSync(new URL(`../public/js/${p}`, import.meta.url), 'utf8');
const place = { tsid: 'GA5101HF7F429V5', x: 10, y: -20, label: 'Hechey Track', hubId: '58', hubName: 'Groddle Forest' };
const ctx = { learned: ['teleportation_1', 'teleportation_4', 'penmanship_1'], paper: 1, quillWorking: true };

describe('a note on a Teleportation Script', () => {
  it('goes on when it is made, and is read back from the copy', () => {
    const out = createScript(createTeleportState(), place, { ...ctx, note: 'Bring a carrot\nfor the crab!' });
    assert.equal(out.script.note, 'Bring a carrot for the crab!');
    assert.equal(scriptFromTag(scriptTag(out.script)).note, out.script.note);
  });

  it('with none, the script is what it always was', () => {
    const out = createScript(createTeleportState(), place, { ...ctx, note: '  ' });
    assert.ok(!('note' in out.script) && !('note' in scriptTag(out.script)));
  });

  it('is at most 180 characters', () => {
    assert.equal(COPY_TAG_RULES.script.note, 180);
    assert.equal(cleanCopyTagOf('script', { ...place, note: 'a'.repeat(400) }).note.length, 180);
  });

  it('nothing is spent before Create Script, and a read note offers no writing on it', () => {
    const src = read('features/teleportation-feature.js');
    const ask = src.slice(src.indexOf('function askScript('), src.indexOf('function scriptCtx('));
    assert.doesNotMatch(ask, /removeItem|useToolCondition|loseEnergy/);
    const shown = src.slice(src.indexOf('function readScript('), src.indexOf('function scriptRule('));
    assert.doesNotMatch(shown, /editable|onSave/);
  });
});

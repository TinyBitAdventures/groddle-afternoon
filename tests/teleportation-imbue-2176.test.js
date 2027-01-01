/**
 * #2176 / I1353: energy-paid Imbue verb on Teleportation Scripts under Teleportation IV,
 * plus green-seal icon wiring (assets/sprites/icons/teleportation_script_imbued.webp).
 * Run: node --test tests/teleportation-imbue-2176.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { addItem, createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, copyTag, createToolConditionState, setCopyTag } from '../public/js/tools.js?v=4c56dd02';
import { cleanCopyTagOf } from '../public/js/copy-tags.js?v=4883dc8f';
import { copyIcon } from '../public/js/books.js?v=19bce10a';
import { hiresIconUrl } from '../public/js/icon-hires.js?v=06107dec';
import { worldArtFor } from '../public/js/world-art.js?v=a1b0f089';
import {
  SCRIPT_CLASS,
  SCRIPT_IMBUED_ICON,
  TELEPORT_TEXT,
  canImbueScript,
  createTeleportState,
  imbueEnergyCost,
  imbueScript,
  scriptFromTag,
  scriptTag,
  useScript,
} from '../public/js/teleportation.js?v=f2b7d6a2';
import { teleportationFeature as feature } from '../public/js/features/teleportation-feature.js?v=19206cf6';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const T1 = ['teleportation_1'];
const T3 = ['teleportation_1', 'teleportation_2', 'teleportation_3'];
const T4 = ['teleportation_1', 'teleportation_2', 'teleportation_3', 'teleportation_4'];
const T5 = [...T4, 'teleportation_5'];

const DEST_A = { tsid: 'GA5101HF7F429V5', x: 100, y: -68, label: 'Hechey Track', hubId: '58', hubName: 'Groddle Forest' };
const DEST_B = { tsid: 'GCR10NQRPKJ16H6', x: 300, y: -90, label: 'Sylvan Grove', hubId: '58', hubName: 'Groddle Forest' };
const DEST_C = { tsid: 'GA5AAB0VNKR2VRN', x: 1642, y: 790, label: 'Teobocci Shasha', hubId: '86', hubName: 'Xalanga' };

const DASH_RE = /[\u2013\u2014]/;

function fakeEngine(items = {}, over = {}) {
  const inv = createInventory({});
  const toolState = bindToolInventory(createToolConditionState(), inv);
  for (const [cls, n] of Object.entries(items)) addItem(inv, cls, n);
  const log = { toasts: [], activity: [], sounds: [], hudUpdates: 0, packRefreshes: 0, saves: 0 };
  return {
    log,
    started: true,
    inv,
    toolState,
    pc: { energy: 90, mood: 50, xp: 0, imagination: 0 },
    learnedSkills: [...T4],
    player: { x: 500, y: 400, vx: 0, vy: 0, onGround: true, height: 96 },
    street: { label: 'Elsewhere', hubId: '56', hubName: 'Groddle Forest' },
    streetTsid: 'GLI2V0UN7RD1T2J',
    param: () => null,
    setData() {},
    toast: (msg) => log.toasts.push(msg),
    prompt() {},
    pushActivity: (m) => log.activity.push(m),
    playSound: (key, opts) => log.sounds.push({ key, opts }),
    updateHud() { log.hudUpdates += 1; },
    refreshPack() { log.packRefreshes += 1; },
    save() { log.saves += 1; },
    achievement() {},
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    streetExists: () => true,
    travelGate: () => ({ ok: true }),
    closeMap() {},
    busy: () => false,
    query: () => null,
    ...over,
  };
}

describe('canImbueScript and imbueScript pure rules (#2176 / I1353)', () => {
  const state = createTeleportState();
  const plainTag = scriptTag({ destination: DEST_A, imbued: false, note: 'Come visit!' });

  it('requires Teleportation IV (hidden below rank 4)', () => {
    assert.equal(imbueEnergyCost([], 100), null);
    assert.equal(imbueEnergyCost(T3, 100), null);
    assert.equal(imbueEnergyCost(T4, 100), 15);
    assert.equal(imbueEnergyCost(T5, 100), 10);
    assert.equal(imbueEnergyCost(T4, 200), 30);

    for (const skills of [[], T1, T3]) {
      const res = canImbueScript(state, plainTag, { skills, energy: 100 });
      assert.equal(res.ok, false);
      assert.equal(res.hidden, true);
      assert.equal(res.energyCost, null);
    }
  });

  it('hides the verb for missing destination or already-imbued scripts', () => {
    const missing = canImbueScript(state, null, { learned: T4, energy: 100 });
    assert.equal(missing.ok, false);
    assert.equal(missing.hidden, true);

    const blank = canImbueScript(state, { label: 'Smudged' }, { learned: T4, energy: 100 });
    assert.equal(blank.ok, false);
    assert.equal(blank.hidden, true);

    const already = canImbueScript(state, { ...plainTag, imbued: true }, { learned: T4, energy: 100 });
    assert.equal(already.ok, false);
    assert.equal(already.hidden, true);
  });

  it('checks energy against the writer\'s teleport energy cost and gives a clear disabled reason', () => {
    const low4 = canImbueScript(state, plainTag, { skills: T4, energy: 14 });
    assert.equal(low4.ok, false);
    assert.equal(low4.hidden, false);
    assert.equal(low4.energyCost, 15);
    assert.equal(low4.error, 'You need more than 15 energy to imbue this script.');
    assert.doesNotMatch(low4.error, DASH_RE);

    assert.equal(canImbueScript(state, plainTag, { skills: T4, energy: 15 }).ok, false, 'never your last energy');
    const exact4 = canImbueScript(state, plainTag, { skills: T4, energy: 16 });
    assert.equal(exact4.ok, true);
    assert.equal(exact4.hidden, false);
    assert.equal(exact4.energyCost, 15);

    const low5 = canImbueScript(state, plainTag, { learned: T5, energy: 9 });
    assert.equal(low5.ok, false);
    assert.equal(low5.hidden, false);
    assert.equal(low5.energyCost, 10);
    assert.equal(low5.error, 'You need more than 10 energy to imbue this script.');

    const exact5 = canImbueScript(state, plainTag, { learned: T5, energy: 11 });
    assert.equal(exact5.ok, true);
    assert.equal(exact5.energyCost, 10);

    const upgradedTank = canImbueScript(state, plainTag, { learned: T4, energy: 25, tank: 200 });
    assert.equal(upgradedTank.ok, false);
    assert.equal(upgradedTank.energyCost, 30);
    assert.equal(upgradedTank.error, 'You need more than 30 energy to imbue this script.');
  });

  it('imbueScript preserves destination, note, and extra metadata without mutating input, and works for 0-skill/0-energy recipient', () => {
    const original = { ...plainTag, by: 'Bunny' };
    const imbued = imbueScript(original);
    assert.equal(original.imbued, false, 'does not mutate input tag');
    assert.equal(imbued.imbued, true);
    assert.equal(imbued.tsid, DEST_A.tsid);
    assert.equal(imbued.label, DEST_A.label);
    assert.equal(imbued.hubName, DEST_A.hubName);
    assert.equal(imbued.note, 'Come visit!');
    assert.equal(imbued.by, 'Bunny');

    // Clean wire/save round-trip via copy-tags.js preserves imbued: true and note
    const wire = cleanCopyTagOf('script', imbued);
    assert.equal(wire.imbued, true);
    assert.equal(wire.tsid, DEST_A.tsid);
    assert.equal(wire.note, 'Come visit!');

    // Recipient with 0 Teleportation skill and 0 energy can teleport using the imbued script
    const recipientUse = useScript(createTeleportState(), scriptFromTag(wire), {
      learned: [],
      energy: 0,
      currentTsid: 'GOTHER',
      now: 1000,
    });
    assert.equal(recipientUse.ok, true);
    assert.equal(recipientUse.energyCost, 0);
    assert.equal(recipientUse.target.tsid, DEST_A.tsid);

    assert.equal(imbueScript(null), null);
    assert.equal(imbueScript({ tsid: 'bad/tsid' }), null);
  });
});

describe('teleportationFeature Imbue packVerb end-to-end (#2176 / I1353)', () => {
  it('exposes Imbue only on un-imbued scripts with Teleportation IV, deducts energy, and mutates only the chosen copy', () => {
    const engine = fakeEngine({ [SCRIPT_CLASS]: 3 }, { learnedSkills: [...T4], pc: { energy: 50, mood: 50, xp: 0, imagination: 0 } });
    feature.restore({}, engine);
    setCopyTag(engine.toolState, SCRIPT_CLASS, 0, { ...scriptTag({ destination: DEST_A, imbued: false, note: 'First' }), by: 'Bunny' });
    setCopyTag(engine.toolState, SCRIPT_CLASS, 1, { ...scriptTag({ destination: DEST_B, imbued: false, note: 'Meet here!' }), by: 'Bunny' });
    setCopyTag(engine.toolState, SCRIPT_CLASS, 2, scriptTag({ destination: DEST_C, imbued: true }));

    // Copy 1 (un-imbued) shows enabled Imbue verb
    const verbs1 = feature.packVerbs(SCRIPT_CLASS, engine, { copy: 1 });
    const imbue1 = verbs1.find((v) => v.id === 'imbue');
    assert.ok(imbue1, 'Imbue verb present on un-imbued copy under TP IV');
    assert.equal(imbue1.enabled, true);
    assert.equal(imbue1.label, 'Imbue · 15 energy');
    assert.doesNotMatch(imbue1.label, DASH_RE);
    assert.doesNotMatch(imbue1.tooltip, DASH_RE);

    // Copy 2 (already imbued) hides Imbue verb
    const verbs2 = feature.packVerbs(SCRIPT_CLASS, engine, { copy: 2 });
    assert.equal(verbs2.some((v) => v.id === 'imbue'), false, 'Imbue hidden when already imbued');

    // Run Imbue on copy 1
    assert.equal(feature.runPackVerb(SCRIPT_CLASS, 'imbue', engine, { copy: 1 }), true);
    assert.equal(engine.pc.energy, 35, 'deducts 15 energy at Teleportation IV');

    // Only copy 1 is now imbued; its fields are preserved; copy 0 stays un-imbued
    const tag0 = copyTag(engine.toolState, SCRIPT_CLASS, 0);
    const tag1 = copyTag(engine.toolState, SCRIPT_CLASS, 1);
    const tag2 = copyTag(engine.toolState, SCRIPT_CLASS, 2);
    assert.equal(tag0.imbued, false);
    assert.equal(tag1.imbued, true);
    assert.equal(tag1.tsid, DEST_B.tsid);
    assert.equal(tag1.label, DEST_B.label);
    assert.equal(tag1.note, 'Meet here!');
    assert.equal(tag1.by, 'Bunny');
    assert.equal(tag2.imbued, true);

    // Sound, activity, toast, HUD/pack refresh, and save all ran cleanly without em/en dashes
    assert.equal(engine.log.sounds.length, 1);
    assert.equal(engine.log.sounds[0].key, 'SPARKLE_POWDER');
    assert.equal(engine.log.hudUpdates, 1);
    assert.equal(engine.log.packRefreshes, 1);
    assert.equal(engine.log.saves, 1);
    assert.match(engine.log.activity[0], /imbued a Teleportation Script to Sylvan Grove, Groddle Forest\./);
    assert.match(engine.log.activity[0], /-15 energy/);
    assert.doesNotMatch(engine.log.activity[0], DASH_RE);
    assert.doesNotMatch(engine.log.toasts[0], DASH_RE);

    // After imbuing, copy 1 hides Imbue, shows free Teleport, and displays as Imbued
    const afterVerbs = feature.packVerbs(SCRIPT_CLASS, engine, { copy: 1 });
    assert.equal(afterVerbs.some((v) => v.id === 'imbue'), false);
    assert.equal(afterVerbs.find((v) => v.id === 'use').label, 'Teleport to Sylvan Grove');
    const display = feature.itemDisplayName(SCRIPT_CLASS, 1, engine);
    assert.equal(display.label, 'Imbued Teleportation Script to Sylvan Grove, Groddle Forest');
    assert.equal(display.kind, 'Free one-way trip');
  });

  it('hides Imbue without Teleportation IV and disables when energy is insufficient', () => {
    const noTp4 = fakeEngine({ [SCRIPT_CLASS]: 1 }, { learnedSkills: [...T3] });
    feature.restore({}, noTp4);
    setCopyTag(noTp4.toolState, SCRIPT_CLASS, 0, scriptTag({ destination: DEST_A, imbued: false }));
    assert.equal(feature.packVerbs(SCRIPT_CLASS, noTp4, { copy: 0 }).some((v) => v.id === 'imbue'), false);

    const lowEnergy = fakeEngine({ [SCRIPT_CLASS]: 1 }, { learnedSkills: [...T4], pc: { energy: 10, mood: 50, xp: 0, imagination: 0 } });
    feature.restore({}, lowEnergy);
    setCopyTag(lowEnergy.toolState, SCRIPT_CLASS, 0, scriptTag({ destination: DEST_A, imbued: false }));
    const imbue = feature.packVerbs(SCRIPT_CLASS, lowEnergy, { copy: 0 }).find((v) => v.id === 'imbue');
    assert.ok(imbue);
    assert.equal(imbue.enabled, false);
    assert.equal(imbue.reason, 'You need more than 15 energy to imbue this script.');
    assert.doesNotMatch(imbue.reason, DASH_RE);

    // Attempting to run while short on energy leaves tag & energy untouched and toasts reason
    feature.runPackVerb(SCRIPT_CLASS, 'imbue', lowEnergy, { copy: 0 });
    assert.equal(lowEnergy.pc.energy, 10);
    assert.equal(copyTag(lowEnergy.toolState, SCRIPT_CLASS, 0).imbued, false);
    assert.equal(lowEnergy.log.toasts[0], 'You need more than 15 energy to imbue this script.');
    assert.equal(lowEnergy.log.saves, 0);
  });

  it('charges 10 energy at Teleportation V', () => {
    const engine = fakeEngine({ [SCRIPT_CLASS]: 1 }, { learnedSkills: [...T5], pc: { energy: 40, mood: 50, xp: 0, imagination: 0 } });
    feature.restore({}, engine);
    setCopyTag(engine.toolState, SCRIPT_CLASS, 0, scriptTag({ destination: DEST_A, imbued: false }));
    const imbue = feature.packVerbs(SCRIPT_CLASS, engine, { copy: 0 }).find((v) => v.id === 'imbue');
    assert.equal(imbue.label, 'Imbue · 10 energy');
    feature.runPackVerb(SCRIPT_CLASS, 'imbue', engine, { copy: 0 });
    assert.equal(engine.pc.energy, 30);
    assert.equal(copyTag(engine.toolState, SCRIPT_CLASS, 0).imbued, true);
  });
});

describe('green-seal icon wiring for imbued Teleportation Scripts (#2176 / I1353)', () => {
  it('copyIcon returns teleportation_script_imbued.webp only when tag.imbued === true', () => {
    assert.equal(copyIcon(SCRIPT_CLASS, { tsid: DEST_A.tsid, imbued: true }), SCRIPT_IMBUED_ICON);
    assert.equal(SCRIPT_IMBUED_ICON, 'assets/sprites/icons/teleportation_script_imbued.webp');
    assert.equal(copyIcon(SCRIPT_CLASS, { tsid: DEST_A.tsid, imbued: false }), null);
    assert.equal(copyIcon(SCRIPT_CLASS, { tsid: DEST_A.tsid }), null);
    assert.equal(copyIcon(SCRIPT_CLASS, { tsid: DEST_A.tsid, imbued: 'true' }), null);
    assert.equal(copyIcon(SCRIPT_CLASS, null), null);
  });

  it('has 1x, 3x, hires, and world art for the green-seal imbued script', () => {
    assert.ok(existsSync(join(root, 'assets/sprites/icons/teleportation_script_imbued.webp')));
    assert.ok(existsSync(join(root, 'assets/sprites/icons/teleportation_script_imbued@3x.webp')));
    assert.equal(hiresIconUrl(SCRIPT_IMBUED_ICON), 'assets/sprites/icons/teleportation_script_imbued@3x.webp');
    const world = worldArtFor(SCRIPT_CLASS, 1, copyIcon(SCRIPT_CLASS, { tsid: DEST_A.tsid, imbued: true }));
    assert.equal(world?.url, 'assets/sprites/world/teleportation_script_imbued/1@3x.webp');
  });

  it('player-facing TELEPORT_TEXT strings for imbue contain zero em-dashes or en-dashes', () => {
    for (const text of [
      TELEPORT_TEXT.scriptImbued,
      TELEPORT_TEXT.imbueAlready,
      TELEPORT_TEXT.imbueNeedSkill,
      TELEPORT_TEXT.imbueNeedEnergy(15),
      TELEPORT_TEXT.imbueTooltip(15),
    ]) {
      assert.doesNotMatch(text, DASH_RE, text);
    }
  });

  it('enterChoiceIcon in public/game.js resolves copyIcon for dropped teleportation_script stacks', () => {
    const src = readFileSync(join(root, 'game.js'), 'utf8');
    assert.match(src, /if \(dropped && \(cls === 'book' \|\| cls === 'teleportation_script'\)\)/);
  });
});

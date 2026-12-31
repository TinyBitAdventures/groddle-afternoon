// W265 (Call #9): 11 newly wired Tiny Speck CC0 overlays, public-street spinnable letter_block, and Buddy AFK presence.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LETTER_BLOCK_CLASS,
  LETTER_BLOCK_LETTERS,
  LETTER_BLOCK_SPIN_TOOLTIP,
  blockLetterFromTags,
  groundSpinVerb,
  letterBlockSheetUrl,
  nextBlockLetter,
  normalizeBlockLetter,
  withBlockLetterTag,
} from '../public/js/letter-block.js?v=fd0c8619';
import { OVERLAY_USES, machineOutputOverlayKey } from '../public/js/overlays.js?v=924ecd7a';
import { BUDDY_TEXT, applyPresence, applyStatus } from '../public/js/buddies.js?v=b2348885';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'public/assets/sprites/overlays/overlays-more.json'), 'utf8'));

describe('W265: 11 newly wired Tiny Speck CC0 overlays', () => {
  const NEW_KEYS = [
    'rainbow_goodjob',
    'emo_bear_hug',
    'firefly_jar_plus_one',
    'rook_fly_up',
    'sonic_boom',
    'rook_familiar',
    'blockmaker_brick',
    'blockmaker_earth_a_block',
    'blockmaker_earth_aa_block',
    'blockmaker_earth_aaa_block',
    'fuelmaker_fuel_cell',
  ];

  it('all 11 overlays are built in overlays-more.json and registered in OVERLAY_USES', () => {
    for (const key of NEW_KEYS) {
      assert.ok(manifest[key], `${key} in overlays-more.json`);
      assert.ok(OVERLAY_USES[key], `${key} in OVERLAY_USES`);
      assert.match(manifest[key].src, /^glitch-overlays\/.+\.fla$/, `${key} CC0 source`);
    }
    assert.ok(manifest.sonic_boom.states?.attack, 'sonic_boom has attack state');
    assert.ok(manifest.rook_familiar.states?.mocking, 'rook_familiar has mocking state');
    assert.ok(manifest.rook_fly_up.pages?.length >= 2, 'rook_fly_up is paged under 4096 px');
  });

  it('machineOutputOverlayKey maps all 5 Blockmaker and Fuelmaker recipes accurately', () => {
    assert.equal(machineOutputOverlayKey('blockmaker', 'brick'), 'blockmaker_brick');
    assert.equal(machineOutputOverlayKey('blockmaker', '193'), 'blockmaker_brick');
    assert.equal(machineOutputOverlayKey('blockmaker', 'grade_a_earth_block'), 'blockmaker_earth_a_block');
    assert.equal(machineOutputOverlayKey('blockmaker', '189'), 'blockmaker_earth_a_block');
    assert.equal(machineOutputOverlayKey('blockmaker', 'grade_aa_earth_block'), 'blockmaker_earth_aa_block');
    assert.equal(machineOutputOverlayKey('blockmaker', '190'), 'blockmaker_earth_aa_block');
    assert.equal(machineOutputOverlayKey('blockmaker', 'grade_aaa_earth_block'), 'blockmaker_earth_aaa_block');
    assert.equal(machineOutputOverlayKey('blockmaker', '191'), 'blockmaker_earth_aaa_block');
    assert.equal(machineOutputOverlayKey('fuelmaker', 'fuel_cell'), 'fuelmaker_fuel_cell');
    assert.equal(machineOutputOverlayKey('fuelmaker', '192'), 'fuelmaker_fuel_cell');
    assert.equal(machineOutputOverlayKey('woodworker', 'board'), null);
  });

  it('wires all 11 overlays into their gameplay callers', () => {
    const verbs = readFileSync(join(root, 'public/js/features/item-verbs-more-feature.js'), 'utf8');
    const nodes = readFileSync(join(root, 'public/js/features/resource-nodes-feature.js'), 'utf8');
    const rook = readFileSync(join(root, 'public/js/features/rook-attack-feature.js'), 'utf8');
    const pverbs = readFileSync(join(root, 'public/js/features/player-verbs-mp-feature.js'), 'utf8');
    const mrooms = readFileSync(join(root, 'public/js/features/machine-rooms-feature.js'), 'utf8');
    const hmach = readFileSync(join(root, 'public/js/features/home-machines-feature.js'), 'utf8');
    assert.match(verbs, /rainbow_goodjob/); // Rainbow Run shows rainbow_youdidit (inc_quests.js 1284)
    assert.match(nodes, /firefly_jar_plus_one/);
    assert.match(rook, /emo_bear_hug/);
    assert.match(rook, /sonic_boom/);
    assert.match(rook, /rook_familiar/);
    assert.match(rook, /rook_fly_up/);
    assert.match(pverbs, /emo_bear_hug/);
    assert.match(mrooms, /playMachineOutputOverlay/);
    assert.match(hmach, /playMachineOutputOverlay/);
  });
});

describe('W265 / I322: public-street spinnable letter_block', () => {
  it('cycles through A, B, E, M, S, T and wraps cleanly', () => {
    assert.equal(LETTER_BLOCK_CLASS, 'letter_block');
    assert.deepEqual([...LETTER_BLOCK_LETTERS], ['A', 'B', 'E', 'M', 'S', 'T']);
    let cur = 'A';
    const seen = [];
    for (let i = 0; i < 6; i += 1) {
      cur = nextBlockLetter(cur);
      seen.push(cur);
    }
    assert.deepEqual(seen, ['B', 'E', 'M', 'S', 'T', 'A']);
    assert.equal(normalizeBlockLetter('z'), 'A');
  });

  it('reads and writes letter tags on dropped stacks and returns CC0 art URLs', () => {
    assert.equal(blockLetterFromTags(undefined), 'A');
    assert.equal(blockLetterFromTags(['letter:M']), 'M');
    const next = withBlockLetterTag(['other', 'letter:B'], 'S');
    assert.equal(blockLetterFromTags(next), 'S');
    assert.ok(next.includes('other'));
    assert.equal(letterBlockSheetUrl('T'), 'assets/sprites/quests/four-letter/letter-block-T.webp');
    const verb = groundSpinVerb();
    assert.equal(verb.id, 'spin');
    assert.equal(verb.label, 'Spin');
    assert.equal(verb.tooltip, LETTER_BLOCK_SPIN_TOOLTIP);
  });
});

describe('W265: Buddy AFK status indicator', () => {
  it('tracks afk flag across buddy_online, buddy_moved, and buddies_status', () => {
    const online = new Map();
    applyStatus(online, { online: [{ id: 2, name: 'Bo', street: 'GA1', afk: true }, { id: 3, name: 'Cy', street: 'GA2' }] });
    assert.equal(online.get(2).afk, true);
    assert.equal(online.get(3).afk, undefined);
    const ch = applyPresence(online, { t: 'buddy_moved', id: 3, name: 'Cy', street: 'GA2', afk: true });
    assert.equal(ch.afk, true);
    assert.equal(online.get(3).afk, true);
    applyPresence(online, { t: 'buddy_moved', id: 2, name: 'Bo', street: 'GA1', afk: false });
    assert.equal(online.get(2).afk, undefined);
    assert.equal(BUDDY_TEXT.afk, 'AFK');
  });
});

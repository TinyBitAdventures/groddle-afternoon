import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createUserPath, stepUserPath, PATH_STALL_FRAMES } from '../public/js/user-path.js?v=fd8d03b8';
import { stepAvatar } from '../public/js/avatar-step.js?v=a8bbd053';
import { WORLD_DROP_RULES, dropFor } from '../public/js/world-drop.js?v=97e65ea4';
import { animalHusbandryFeature } from '../public/js/features/animal-husbandry-feature.js?v=151b59fc';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Dec 28 /groddle-check bug fixes (#1918 #1982 #1983 #1985 #1986 #1987 #1988)', () => {
  it('#1983: stepUserPath stalls on monotonic headway instead of resetting forever on wall clamp oscillation', () => {
    const p = createUserPath({ kind: 'point', x: 1600 }, { fromX: 1500, tsid: 'RH_HOME_INT', worldW: 2000 });
    // Simulate Lite-mode oscillation between 1500 and 1503 (back-and-forth against home wall clamp)
    let ended = null;
    for (let i = 0; i < PATH_STALL_FRAMES + 5; i += 1) {
      const x = i % 2 === 0 ? 1500 : 1503;
      const r = stepUserPath(p, { x, tsid: 'RH_HOME_INT', dt: 2 });
      if (r.end) { ended = r.end; break; }
    }
    assert.equal(ended, 'wall');
  });

  it('#1983: stepAvatar zeroes horizontal velocity when clamped at a street edge', () => {
    const body = { x: 970, y: 500, vx: 12, vy: 0, onGround: false, facing: 1 };
    stepAvatar(body, { platforms: [], barriers: [], worldW: 1000, worldL: 0, dt: 2, ground: () => 500 });
    assert.equal(body.vx, 0);
  });

  it('#1983: houseBarriers aligns home walls with keepInsideWalls and held-keys releases on dragstart', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /room\.innerLeft \+ 12/);
    assert.match(homes, /room\.innerRight - 12/);
    const held = read('public/js/held-keys.js');
    assert.match(held, /addEventListener\('dragstart'/);
  });

  it('#1982: house-from-tower and /stuck stand up seated avatars and seats-feature keeps sitting on inPlace rebuild', () => {
    const slash = read('public/js/features/slash-commands-feature.js');
    assert.match(slash, /arrive: 'door', inPlace: false/);
    assert.match(slash, /engine\.standPlayer\?\.\('travel'\)/);
    const game = read('public/game.js');
    assert.match(game, /if \(opts\.arrive === 'door' && seat\.active\) standFromSeat\('travel'\)/);
    const seats = read('public/js/features/seats-feature.js');
    assert.match(seats, /if \(!opts\?\.inPlace\) \{\s*sitting = null;\s*remoteSeats\.clear\(\);\s*\}/);
    assert.match(seats, /\^\[shvg\]:/);
  });

  it('#1918: visiting an anonymous Quarter house from its lot keeps fromLot for the return signpost arm', () => {
    const q = read('public/js/features/quarter-feature.js');
    assert.match(q, /fromLot/);
    const n = read('public/js/features/neighbours-mp-feature.js');
    assert.match(n, /cleanFromLot/);
    const hs = read('public/js/features/home-street-mp-feature.js');
    assert.match(hs, /visit\.via === 'lot' \? normalizeHeld\(visit\.fromLot\) : null/);
  });

  it('#1985: open bag defers tight-packing compaction while server drops are pending and drops-mp resets timer on wire send', () => {
    const bags = read('public/js/features/bags-feature.js');
    assert.match(bags, /deferTight/);
    const drops = read('public/js/features/drops-mp-feature.js');
    assert.match(drops, /dropping\.at = Date\.now\(\)/);
    assert.match(drops, /timed out waiting on the server/);
  });

  it('#1986 & #1988: homes-feature handles drag-drop in treehouse yard, bog apartment cellar, and apartment balcony', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /function treehouseYardDropSpot/);
    assert.match(homes, /function bogCellarDropSpot/);
    assert.match(homes, /function apartmentBalconyDropSpot/);
    assert.match(homes, /bogStyle \? \{ bogStyle \} : null/);
  });

  it('#1986 part 2: ground baby critters get Feed + hum_to/smile_at verbs and match world-drop feed_baby rule', () => {
    const rule = WORLD_DROP_RULES.find((r) => r.id === 'feed_baby');
    assert.ok(rule);
    const target = { classId: 'dropped_item', label: 'Piglet', state: { classTsid: 'piglet', count: 1, fed: 1, id: 'd1' } };
    const engine = { inv: { cabbage: 3 }, pc: { mood: 50, energy: 50 }, transientInstance: () => false, streetTsid: 'RH_HOME_TREE' };
    const verbs = animalHusbandryFeature.decorateVerbs(target, [{ id: 'pickup', label: 'Pick up', enabled: true }], engine);
    assert.ok(verbs.some((v) => v.id === 'feed' && v.label === 'Feed (1/3)' && v.enabled));
    assert.ok(verbs.some((v) => v.id === 'hum_to' && v.enabled));
    const match = dropFor('ground:piglet', 'cabbage', verbs, { feedable: (c) => c === 'cabbage' });
    assert.equal(match?.rule?.id, 'feed_baby');
    assert.equal(animalHusbandryFeature.pickerTakesCount(target, 'feed'), false);
  });

  it('#1987, #2071: an extra apartment or treehouse keeps its Patches under its own key, where its herd looks for food', () => {
    // Until #2071 the Patches were under the plain key and yardFood fell back to it; that would now feed one home's herd from another's trees.
    const ah = read('public/js/features/animal-husbandry-feature.js');
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /if \(isBalcony\(state\) \|\| isBogCellar\(state\)\) return Number\(state\?\.homeRoom\) > 0 \? homeRoomKey\('apartment', state\.homeRoom\) : `\$\{APARTMENT_TSID\}_0`;/);
    assert.match(homes, /if \(isTreeYard\(state\)\) return Number\(state\?\.homeRoom\) > 0 \? homeRoomKey\('treehouse', state\.homeRoom\) : `\$\{TREEHOUSE_TSID\}_0`;/);
    assert.match(ah, /const plots = herd === TOWER_HERD \? \{\} : engine\.streetSlot\?\.\('patches', herd\)\?\.plots \|\| \{\};/);
    assert.doesNotMatch(ah, /RH_HOME_\(APT\|TREE\)_/, 'no fallback to another home');
  });
});

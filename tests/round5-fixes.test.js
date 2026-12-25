/**
 * Round 5 fixes:
 * - #1347: Pasha's Place (GLI2HVHUM4F16B0) mailbox reseated into a tree branch/trunk perch.
 * - #1349: Glitchmas snow differed between own home (hubId 'home') and visited home (hubId 'scene').
 * - #1348 (Call 1, Option A): Glitchmas latecomers earn Tree Lighter when lighting their own keepsake tree during Glitchmas.
 *
 * Run: node --test tests/round5-fixes.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import {
  TREE_CANOPY,
  UNDER_CANOPY_HEIGHTS,
  UNDER_CANOPY_WIDTHS,
  buildPlatformCandidates,
  ecologyForStreet,
  hiddenBehindFront,
  onBranchArt,
  planStreetPlacements,
  populationForStreet,
  setStreetEcologyCatalog,
  streetReservedSpots,
} from '../public/js/street-ecology.js?v=c5988860';
import {
  furnitureFor,
  stoneSpotRow,
  streetFurnitureSpots,
} from '../public/js/street-furniture.js?v=a6402d5c';
import { groundAt } from '../public/js/street-arrival.js?v=c6844394';
import { creatureRequests, setCreatureEcology } from '../tools/build-realtime-objects.mjs';

import { indoorReason } from '../public/js/indoors.js?v=78f7e3b1';
import { GAME_HOUR_MS } from '../public/js/game-day.js?v=fe327301';
import { snowRegionKey, snowSpellAt } from '../public/js/snow-spells.js?v=550c1546';
import { snowFalls, snowForTests, snowHubFor } from '../public/js/features/seasons-feature.js?v=1856081d';
import { homePlaceAt } from '../public/js/sky-clock.js?v=1cff67cf';

import { TREE_BADGE, TREE_BADGE_COUNTER } from '../public/js/glitchmas-tree.js?v=5c208abd';
import {
  applyAchievementProgress,
  createAchievementState,
  getAchievementProgress,
} from '../public/js/achievements.js?v=76a74fe2';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=d3c2e85c';
import {
  maybeAwardTreeLighter,
} from '../public/js/features/glitchmas-keepsake-feature.js?v=c759a7a0';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));

setStreetEcologyCatalog(catalog);
setCreatureEcology(catalog);

before(async () => {
  await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
});

const PASHAS_PLACE = 'GLI2HVHUM4F16B0';
const LONKARI_LINE = 'GIF11LLL5KV1CUG';

function loadStreet(tsid) {
  return JSON.parse(readFileSync(join(streetsDir, `${tsid}.json`), 'utf8'));
}

function planStreet(tsid) {
  const street = loadStreet(tsid);
  const pop = populationForStreet(tsid, ecologyForStreet(tsid), {});
  const platforms = platformsScreen(street);
  const worldW = streetWidth(street);
  const reserved = streetReservedSpots(street);
  const plan = planStreetPlacements(platforms, creatureRequests(pop, street, catalog), {
    worldW,
    seed: tsid,
    reserved,
  });
  return { street, platforms, worldW, reserved, plan };
}

describe('#1347 Pasha\'s Place mailbox sits on walkable ground, clear of trees, branches and ladders', () => {
  it('places Pasha\'s Place mailbox on the main ground floor, not up in a tree perch', () => {
    const { street, platforms, worldW, reserved, plan } = planStreet(PASHAS_PLACE);
    const [mb] = plan.groups.furnitureMailbox || [];
    assert.ok(mb, 'Pasha\'s Place has a planned mailbox');

    const cands = buildPlatformCandidates(platforms, { worldW });
    const cand = cands.find((c) => c.id === mb.id);
    assert.ok(cand, 'mailbox sits on a valid platform candidate');
    assert.equal(cand.under || 0, 0, `mailbox must be on ground (under === 0), got under=${cand.under} at (${mb.x}, ${mb.y})`);

    const gY = groundAt(platforms, mb.x, { tsid: PASHAS_PLACE });
    assert.ok(Math.abs(mb.y - gY) <= 5, `mailbox y=${mb.y} should match walkable ground y=${gY}`);

    const fronts = reserved.filter((r) => r.front);
    const branches = reserved.filter((r) => r.branch);
    const ladders = reserved.filter((r) => /^ladder:/.test(r.key || '') && r.block);
    assert.equal(hiddenBehindFront(mb, 'furnitureMailbox', fronts), false, 'not hidden behind front art');
    assert.equal(onBranchArt(cand, branches), false, 'not on branch art');

    const mbW = UNDER_CANOPY_WIDTHS.furnitureMailbox;
    const mbH = UNDER_CANOPY_HEIGHTS.furnitureMailbox;
    for (const ld of ladders) {
      const b = ld.block;
      const overlaps = mb.x - mbW / 2 < b.r && b.l < mb.x + mbW / 2 && mb.y - mbH < b.b && b.t < mb.y;
      assert.equal(overlaps, false, `mailbox overlaps ladder ${ld.key}`);
    }
    for (const tree of plan.groups.trees || []) {
      const halfW = TREE_CANOPY.w / 2;
      const overlapsCanopy = mb.x - mbW / 2 < tree.x + halfW && tree.x - halfW < mb.x + mbW / 2
        && mb.y - mbH < tree.y && tree.y - TREE_CANOPY.h < mb.y;
      assert.equal(overlapsCanopy, false, `mailbox overlaps tree canopy at (${tree.x}, ${tree.y})`);
    }

    const row = stoneSpotRow(furnitureFor(catalog, PASHAS_PLACE), street);
    const spots = streetFurnitureSpots(row, street, {
      planned: (k) => plan.groups[k] || [],
      trees: plan.groups.trees || [],
      platforms,
      worldW,
      tsid: PASHAS_PLACE,
    });
    assert.equal(spots.mailboxes.length, 1);
    assert.ok(Math.abs(spots.mailboxes[0].y - gY) <= 5, 'final mailbox spot remains on walkable ground');
  });

  it('keeps Lonkari Line\'s reseated mailbox on ground rather than jumping onto an elevated ledge', () => {
    const { platforms, worldW, plan } = planStreet(LONKARI_LINE);
    const [mb] = plan.groups.furnitureMailbox || [];
    assert.ok(mb, 'Lonkari Line has a planned mailbox');
    const cands = buildPlatformCandidates(platforms, { worldW });
    const cand = cands.find((c) => c.id === mb.id);
    assert.ok(cand);
    assert.ok((cand.under || 0) < 60, `Lonkari Line mailbox should stay on ground, got under=${cand.under} at (${mb.x}, ${mb.y})`);
  });

  it('reseats a front-covered mailbox to ground instead of a nearer perch, and avoids ladder feet', () => {
    const floor = (id, x1, x2, y) => ({ id, x1, y1: y, x2, y2: y, pcPerm: -1, itemPerm: -1 });
    const platforms = [
      floor('ground', 0, 2000, 900),
      floor('perch', 500, 760, 500),
    ];
    // Front deco hides the left ground stretch (0..450) so a mailbox planned there must reseat;
    // the perch at x=630 is closer in Manhattan distance than clear ground at x=1200, and a ladder sits at x=630.
    const reserved = [
      { key: 'front:0', front: true, block: { l: 0, r: 950, t: 600, b: 920 } },
      { key: 'ladder:1', x: 630, y: 500, clearance: 25, block: { l: 605, r: 655, t: 380, b: 500 } },
    ];
    const plan = planStreetPlacements(platforms, [{ key: 'furnitureMailbox', count: 1, clearance: 80 }], {
      worldW: 2000,
      seed: 'reseat-perch-test',
      reserved,
      unreached: null,
    });
    const [mb] = plan.groups.furnitureMailbox || [];
    assert.ok(mb);
    assert.equal(mb.y, 900, `expected ground y=900, got (${mb.x}, ${mb.y})`);
    assert.ok(mb.x >= 950, `expected clear ground x>=950, got x=${mb.x}`);
  });
});

describe('#1349 Glitchmas snow matches between own home and visited player homes', () => {
  it('resolves own home and visited homes (exterior, yard, apartment, treehouse) to the same snow hub key', () => {
    const homeStreets = [
      { tsid: 'RH_HOME_EXT', hubId: 'home', homePlace: 'street' },
      { tsid: 'RH_HOME_INT', hubId: 'home', homePlace: 'yard' },
      { tsid: 'RH_HOME_APT', hubId: 'home', homePlace: 'balcony' },
      { tsid: 'RH_HOME_TREE', hubId: 'home', homePlace: 'balcony' },
      { tsid: 'MPH_42', hubId: 'scene', homePlace: 'street' },
      { tsid: 'MPH_42_IN', hubId: 'scene', homePlace: 'yard' },
      { tsid: 'MPH_42_APT', hubId: 'scene', homePlace: 'balcony' },
      { tsid: 'MPH_42_TREE', hubId: 'scene', homePlace: 'balcony' },
      { tsid: 'MPH_42', hubId: 'scene' },
      { tsid: 'NB_HOME_1', hubId: 'scene', homePlace: 'street' },
    ];
    for (const s of homeStreets) {
      assert.equal(snowHubFor(s), 'home', `snowHubFor(${JSON.stringify(s)})`);
      assert.equal(snowRegionKey(snowHubFor(s)), 'hub:home');
    }
    assert.equal(snowHubFor({ tsid: 'GLI3272LOTD1B1F', hubId: '56' }), '56');
    assert.equal(snowRegionKey(snowHubFor({ tsid: 'GLI3272LOTD1B1F', hubId: '56' })), 'region:groddle');
    assert.equal(snowHubFor({ tsid: 'QUEST_ROOM_1', hubId: 'scene', outdoors: true }), 'scene');
  });

  it('produces identical snow levels for homeowner and visitor across diverging home vs scene spell slots', () => {
    // Find a timestamp where raw 'home' and raw 'scene' spells disagree (the exact #1349 symptom).
    const base = Date.UTC(2026, 11, 15, 0, 0, 0);
    let divergingAt = null;
    for (let i = 0; i < 400; i += 1) {
      const t = base + i * (GAME_HOUR_MS / 4);
      const homeLv = snowSpellAt('home', t).level;
      const sceneLv = snowSpellAt('scene', t).level;
      if ((homeLv === 0) !== (sceneLv === 0)) {
        divergingAt = t;
        break;
      }
    }
    assert.ok(divergingAt != null, 'found a time where hub:home and hub:scene spells diverge');

    const ownEngine = { mode: 'multiplayer', street: { tsid: 'RH_HOME_EXT', hubId: 'home', homePlace: 'street' } };
    const visitEngine = { mode: 'multiplayer', street: { tsid: 'MPH_99', hubId: 'scene', homePlace: 'street' } };
    assert.equal(
      snowForTests.levelNow(visitEngine, divergingAt),
      snowForTests.levelNow(ownEngine, divergingAt),
      'visitor and homeowner see the exact same snow level at the same moment',
    );
    assert.equal(
      snowForTests.levelNow(visitEngine, divergingAt),
      snowSpellAt('home', divergingAt).level,
    );

    const ownYard = { mode: 'multiplayer', street: { tsid: 'RH_HOME_INT', hubId: 'home', homePlace: 'yard' } };
    const visitYard = { mode: 'multiplayer', street: { tsid: 'MPH_99_IN', hubId: 'scene', homePlace: 'yard' } };
    assert.equal(snowForTests.levelNow(visitYard, divergingAt), snowForTests.levelNow(ownYard, divergingAt));
  });

  it('matches indoorReason between own home and visited home across exterior, yard, balcony, room, and treehouse', () => {
    const pairs = [
      [{ tsid: 'RH_HOME_EXT', hubId: 'home', homePlace: 'street' }, { tsid: 'MPH_7', hubId: 'scene', homePlace: 'street' }, null],
      [{ tsid: 'RH_HOME_INT', hubId: 'home', homePlace: 'yard' }, { tsid: 'MPH_7_IN', hubId: 'scene', homePlace: 'yard' }, 'yard'],
      [{ tsid: 'RH_HOME_INT', hubId: 'home', homePlace: 'room' }, { tsid: 'MPH_7_IN1', hubId: 'scene', homePlace: 'room' }, null],
      [{ tsid: 'RH_HOME_APT', hubId: 'home', homePlace: 'balcony' }, { tsid: 'MPH_7_APT', hubId: 'scene', homePlace: 'balcony' }, 'balcony'],
      [{ tsid: 'RH_HOME_TREE', hubId: 'home', homePlace: 'balcony' }, { tsid: 'MPH_7_TREE', hubId: 'scene', homePlace: 'balcony' }, 'balcony'],
    ];
    for (const [own, visit, split] of pairs) {
      if (split) {
        const outPlace = homePlaceAt(split, { houseX: 600, x: 300, y: 600 });
        const inPlace = homePlaceAt(split, { houseX: 600, x: 900, y: 600 });
        assert.equal(indoorReason({ street: own, place: outPlace }), null);
        assert.equal(indoorReason({ street: visit, place: outPlace }), null);
        assert.ok(indoorReason({ street: own, place: inPlace }) !== null);
        assert.ok(indoorReason({ street: visit, place: inPlace }) !== null);
      } else {
        assert.equal(Boolean(indoorReason({ street: own })), Boolean(indoorReason({ street: visit })));
        assert.equal(snowFalls({ street: own }), snowFalls({ street: visit }));
      }
    }
    // Fallback regex without homePlace still treats visited treehouse and upper floors as indoors.
    assert.ok(indoorReason({ street: { tsid: 'MPH_7_TREE', hubId: 'scene' } }) !== null);
    assert.ok(indoorReason({ street: { tsid: 'MPH_7_IN3', hubId: 'scene' } }) !== null);
  });
});

describe('#1348 (Option A) Tree Lighter badge for Glitchmas latecomers lighting their keepsake tree', () => {
  function makeEngine({ glitchmas = true, serverTree = false, alreadyEarned = false } = {}) {
    const achieveState = createAchievementState();
    const pc = { xp: 0, imagination: 0, giantFavor: {} };
    if (alreadyEarned) applyAchievementProgress(achieveState, TREE_BADGE_COUNTER, 1, pc);
    const calls = [];
    const engine = {
      get unlockedAchievements() {
        return achieveState.unlocked;
      },
      achievement(counter, amount = 1) {
        calls.push({ counter, amount });
        applyAchievementProgress(achieveState, counter, amount, pc);
      },
      query(name, arg) {
        if (name === 'seasonOn' && arg === 'glitchmas') return glitchmas;
        if (name === 'glitchmasTreeLine') return serverTree ? 'The Glitchmas Tree in Groddle Forest Junction is lit.' : null;
        return null;
      },
      param() {
        return null;
      },
    };
    return { engine, achieveState, pc, calls };
  }

  it('awards Tree Lighter (glitchmas_tree:lit +1) when a latecomer lights their keepsake during Glitchmas', () => {
    const { engine, achieveState, pc, calls } = makeEngine({ glitchmas: true });
    assert.equal(achieveState.unlocked.includes(TREE_BADGE), false);

    assert.equal(maybeAwardTreeLighter(engine), true);
    assert.deepEqual(calls, [{ counter: TREE_BADGE_COUNTER, amount: 1 }]);
    assert.equal(achieveState.unlocked.includes(TREE_BADGE), true);
    assert.equal(getAchievementProgress(achieveState, TREE_BADGE).unlocked, true);
    assert.equal(getAchievementProgress(achieveState, TREE_BADGE).conditions[0].current, 1);
    assert.ok(pc.xp > 0, 'badge XP reward granted');
  });

  it('does not double-increment when toggling lights again or if already earned from the town tree', () => {
    const { engine, achieveState, pc, calls } = makeEngine({ glitchmas: true });
    assert.equal(maybeAwardTreeLighter(engine), true);
    const xpAfterFirst = pc.xp;
    assert.equal(maybeAwardTreeLighter(engine), false);
    assert.equal(calls.length, 1);
    assert.equal(getAchievementProgress(achieveState, TREE_BADGE).conditions[0].current, 1);
    assert.equal(pc.xp, xpAfterFirst);

    const townHelper = makeEngine({ glitchmas: true, alreadyEarned: true });
    const townXp = townHelper.pc.xp;
    assert.equal(maybeAwardTreeLighter(townHelper.engine), false);
    assert.equal(townHelper.calls.length, 0);
    assert.equal(getAchievementProgress(townHelper.achieveState, TREE_BADGE).unlocked, true);
    assert.equal(townHelper.pc.xp, townXp);
  });

  it('does not award Tree Lighter outside Glitchmas, unless an online server clock is running Glitchmas', () => {
    const offSeason = makeEngine({ glitchmas: false, serverTree: false });
    assert.equal(maybeAwardTreeLighter(offSeason.engine), false);
    assert.equal(offSeason.calls.length, 0);
    assert.equal(offSeason.achieveState.unlocked.includes(TREE_BADGE), false);

    const reviewServer = makeEngine({ glitchmas: false, serverTree: true });
    assert.equal(maybeAwardTreeLighter(reviewServer.engine), true);
    assert.equal(reviewServer.calls.length, 1);
    assert.equal(reviewServer.achieveState.unlocked.includes(TREE_BADGE), true);
  });

  it('falls back to calendar dates when no seasons feature answers seasonOn', () => {
    const achieveState = createAchievementState();
    const pc = { xp: 0, imagination: 0, giantFavor: {} };
    const mk = (seasondate) => ({
      get unlockedAchievements() { return achieveState.unlocked; },
      achievement(counter, amount = 1) { applyAchievementProgress(achieveState, counter, amount, pc); },
      param(k) { return k === 'seasondate' ? seasondate : null; },
    });
    assert.equal(maybeAwardTreeLighter(mk('2026-07-15')), false);
    assert.equal(achieveState.unlocked.includes(TREE_BADGE), false);
    assert.equal(maybeAwardTreeLighter(mk('2026-12-20')), true);
    assert.equal(achieveState.unlocked.includes(TREE_BADGE), true);
  });
});

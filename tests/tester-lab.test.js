/**
 * The Testers' Lab: 5-Tier Tester Progression Ladder (>25, 100, 250, 500, 1000 pts),
 * dark-room street JSON, tiered hidden & extracted CC0 furniture styles (10/21/37/46),
 * Test Greenhouse Ceiling (T1), Andra & Firebog frames (T3), Cross-Place Finishes (T4),
 * Quarter House Exteriors & Architect of Ur Plaque (T5), per-tier keepsakes (T1-T4),
 * pocket toy verbs (gameserver & depression_button), Weird Door (T4), Radio Lock & Wall Jump (T5).
 *
 * Run: node --test tests/tester-lab.test.js
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  TESTER_LAB_BOUNDS,
  TESTER_LAB_BUTTON_GAGS,
  TESTER_LAB_DOOR,
  TESTER_LAB_FLOOR_Y,
  TESTER_LAB_FRAME_STYLES,
  TESTER_LAB_HIDDEN_GROUPS,
  TESTER_LAB_KEEPSAKES,
  TESTER_LAB_KEEPSAKE_META,
  TESTER_LAB_LABEL,
  TESTER_LAB_MIN_POINTS,
  TESTER_LAB_MP_STREET,
  TESTER_LAB_OLD_GRODDLE_VAULT,
  TESTER_LAB_PROTOTYPES,
  TESTER_LAB_REBOOT_LINE,
  TESTER_LAB_TEXT,
  TESTER_LAB_TSID,
  TESTER_LAB_WALLS,
  TESTER_LAB_WEIRD_ROOMS,
  TESTER_TIERS,
  isTesterLabTsid,
  isWeirdRoomTsid,
  weirdRoomByTsid,
  labWallJumpStep,
  normalizeTesterLabState,
  testerLabAllowed,
  testerLabNextTier,
  testerLabPlaceSubtitle,
  testerLabPreview,
  testerLabStreet,
  testerLabStylesUnlocked,
  testerLabTier,
  testerLabTierInfo,
  testerLabUnlockedTier,
  testerTierForPoints,
} from '../public/js/tester-lab.js?v=80a7d6ca';
import {
  claimKeepsake,
  enterWeirdRoom,
  isLabRadioKeeper,
  returnFromWeirdRoom,
  testerLabFeature,
  toggleWallJumpLab,
  unlockEligibleStyles,
} from '../public/js/features/tester-lab-feature.js?v=dd6abec7';
import { INTERROGATION_FLOOR_Y } from '../public/js/interrogation-room.js?v=f621c3b9';
import {
  FURNITURE_UPGRADES,
  TESTER_LAB_EXTRA_UPGRADES,
  applyUpgrade,
  cleanUpgradeId,
  listUpgrades,
} from '../public/js/furniture-upgrades.js?v=528c4a98';
import { FURNITURE_UPGRADE_COUNTS } from '../public/js/furniture-upgrades-data.js?v=73f8e49c';
import {
  createHomeDecorState,
  listTextures,
  normalizeHomeDecorState,
  setHomeFrameStyle,
  setHomeTexture,
} from '../public/js/home-decor.js?v=db15f807';
import { pieceUrl, roomPieces } from '../public/js/home-wallpaper.js?v=95782d61';
import { labQuarterHouseAllowed, labQuarterHouseChoices, shownHouse } from '../public/js/home-house.js?v=389e2c38';
import { createHomeState, normalizeLotHouse, setHomeLotHouse } from '../public/js/homes.js?v=517cec7b';
import { ARCHITECT_PLAQUE, ownArchitectPlaque, ownStaffPlaque, staffPlaqueView } from '../public/js/staff-plaque.js?v=96cbf8f0';
import { codeAllowed } from '../public/js/code-mode.js?v=c1c98754';
import { createPlayerSave, restorePlayerSave } from '../public/js/player-save.js?v=4b830524';
import { bootDataFrom } from '../public/js/online-boot.js?v=b37d1a34';
import { itemVerbsMoreFeature, runMoreVerb } from '../public/js/features/item-verbs-more-feature.js?v=c7817112';
import { HUB_MAP_STREETS } from '../public/js/hub-maps-data.js?v=ffe222f1';
import { joinableStreet } from '../public/js/shared-street.js?v=db8ffbbe';

const root = join(import.meta.dirname, '..');

function countUnlockedHiddenUpgrades(opts) {
  let count = 0;
  for (const [cls, def] of Object.entries(FURNITURE_UPGRADES)) {
    const piece = { id: 1, classTsid: cls, upgradeId: '', upgradeHistory: [] };
    const list = listUpgrades(piece, cls, opts);
    for (const [id, row] of Object.entries(def.upgrades)) {
      if (!row.art || row.visible) continue;
      if (list.some((o) => o.id === id)) count += 1;
    }
  }
  return count;
}

describe("The Testers' Lab: 5-Tier Ladder & gate helpers", () => {
  it('testerTierForPoints maps >25, 100, 250, 500, 1000 points and admin -> 5', () => {
    assert.equal(TESTER_TIERS.length, 5);
    assert.equal(testerTierForPoints(0), 0);
    assert.equal(testerTierForPoints(25), 0);
    assert.equal(testerTierForPoints(26), 1);
    assert.equal(testerTierForPoints(99), 1);
    assert.equal(testerTierForPoints(100), 2);
    assert.equal(testerTierForPoints(249), 2);
    assert.equal(testerTierForPoints(250), 3);
    assert.equal(testerTierForPoints(499), 3);
    assert.equal(testerTierForPoints(500), 4);
    assert.equal(testerTierForPoints(999), 4);
    assert.equal(testerTierForPoints(1000), 5);
    assert.equal(testerTierForPoints(2500), 5);
    assert.equal(testerTierForPoints(0, true), 5);
    assert.equal(testerLabTierInfo(1)?.label, 'Field Tester');
    assert.equal(testerLabTierInfo(5)?.label, 'Architect of Ur');
    assert.equal(testerLabTierInfo(0), null);
  });

  it('testerLabNextTier calculates points needed and progress accurately', () => {
    const n0 = testerLabNextTier(10);
    assert.equal(n0.tier, 1);
    assert.equal(n0.needed, 16);
    const n1 = testerLabNextTier(63);
    assert.equal(n1.tier, 2);
    assert.equal(n1.needed, 37);
    assert.ok(n1.progress > 0.4 && n1.progress < 0.6);
    const n4 = testerLabNextTier(750);
    assert.equal(n4.tier, 5);
    assert.equal(n4.needed, 250);
    assert.equal(n4.progress, 0.5);
    assert.equal(testerLabNextTier(1000), null);
  });

  it('testerLabTier & testerLabAllowed handle online boot flags and solo ?qa=testerlab&labtier=1..5', () => {
    const mp = { mode: 'multiplayer' };
    assert.equal(testerLabAllowed(mp, { testerLab: true }), true);
    assert.equal(testerLabTier(mp, { testerLab: true }), 1);
    assert.equal(testerLabTier(mp, { admin: true }), 5);
    assert.equal(testerLabTier(mp, { testerPoints: 26 }), 1);
    assert.equal(testerLabTier(mp, { testerPoints: 250 }), 3);
    assert.equal(testerLabTier(mp, { testerTier: 4 }), 4);
    assert.equal(testerLabAllowed(mp, { testerPoints: 25 }), false);
    assert.equal(testerLabAllowed(mp, { testerPoints: 0 }), false);
    assert.equal(testerLabAllowed(mp, {}), false);

    // Solo QA defaults to Tier 5, respects &labtier=1..5
    assert.equal(testerLabTier({ mode: 'solo' }, undefined, { search: '?qa=testerlab' }), 5);
    assert.equal(testerLabTier({ mode: 'solo' }, undefined, { search: '?qa=testerlab&labtier=1' }), 1);
    assert.equal(testerLabTier({ mode: 'solo' }, undefined, { search: '?qa=testerlab&labtier=3' }), 3);
    assert.equal(testerLabTier({ mode: 'solo', param: (k) => (k === 'qa' ? 'testerlab' : k === 'labtier' ? '2' : null) }), 2);
    assert.equal(testerLabAllowed({ mode: 'solo', param: () => null }, undefined, { search: '' }), false);
    assert.equal(testerLabPreview({ mode: 'multiplayer', param: () => 'testerlab' }, { search: '?qa=testerlab' }), false);

    assert.match(testerLabPlaceSubtitle(mp, { testerPoints: 42 }), /Field Tester · 42 pts/);
    assert.match(testerLabPlaceSubtitle(mp, { testerPoints: 1200 }), /Architect of Ur · 1,200 pts/);
  });

  it('online-boot bootDataFrom forwards testerTier and architectPlaque', () => {
    const boot = bootDataFrom({
      account: { urls: { api: '/wp-json/groddle/v1/', nonce: '/nonce' }, nonce: 'abc' },
      session: { player: { id: 7, name: 'Ada' }, testerLab: true, testerPoints: 1100, testerTier: 5, architectPlaque: true },
      save: { version: 1, data: { kind: 'groddle-multiplayer', format: 1, entries: { playerState: '{"player":{"level":1}}' } } },
    });
    assert.equal(boot.testerLab, true);
    assert.equal(boot.testerPoints, 1100);
    assert.equal(boot.testerTier, 5);
    assert.equal(boot.architectPlaque, true);
  });

  it('isTesterLabTsid matches GIFTESTERSLAB01, LIFTESTERSLAB01, and LAB_TESTERS', () => {
    assert.equal(TESTER_LAB_TSID, 'GIFTESTERSLAB01');
    assert.equal(TESTER_LAB_MP_STREET, 'LAB_TESTERS');
    assert.equal(TESTER_LAB_MIN_POINTS, 25);
    assert.equal(isTesterLabTsid('GIFTESTERSLAB01'), true);
    assert.equal(isTesterLabTsid('LIFTESTERSLAB01'), true);
    assert.equal(isTesterLabTsid('LAB_TESTERS'), true);
    assert.equal(isTesterLabTsid('GLI2V0UN7RD1T2J'), false);
    assert.equal(joinableStreet('LAB_TESTERS'), true);
  });

  it('gags, prototypes, 4 keepsakes, and reboot copy meet requirements (no em/en dashes)', () => {
    assert.ok(TESTER_LAB_BUTTON_GAGS.length >= 8);
    for (const gag of TESTER_LAB_BUTTON_GAGS) {
      assert.doesNotMatch(gag, /[—–]/, `gag must not contain em/en dashes: ${gag}`);
    }
    assert.equal(TESTER_LAB_REBOOT_LINE, "You hear a ghostly 'gs4:443 is going down in 10 sec' and the server blinks back online!");
    assert.deepEqual([...TESTER_LAB_KEEPSAKES], [
      'artifact_roll_of_blueprints',
      'artifact_goggles',
      'gameserver',
      'depression_button',
    ]);
    assert.deepEqual(TESTER_LAB_KEEPSAKES.map((k) => TESTER_LAB_KEEPSAKE_META[k].tier), [1, 2, 3, 4]);
    assert.ok(TESTER_LAB_PROTOTYPES.some((p) => p.id === 'climb-lab' && p.extraLinks?.length === 3));
    assert.ok(TESTER_LAB_PROTOTYPES.some((p) => p.id === 'map-maker' && p.href === '/maps/make/'));
  });

  it('testerLabUnlockedTier & normalizeTesterLabState migrate legacy stylesUnlocked cleanly', () => {
    assert.equal(testerLabUnlockedTier({}), 0);
    assert.equal(testerLabStylesUnlocked({}), false);
    assert.equal(testerLabUnlockedTier({ testerLabState: { stylesUnlocked: true } }), 1);
    assert.equal(testerLabStylesUnlocked({ testerLabState: { stylesUnlocked: true } }), true);
    assert.equal(testerLabUnlockedTier({ testerLabState: { unlockedTier: 4 } }), 4);
    assert.deepEqual(normalizeTesterLabState({ stylesUnlocked: true }), {
      unlockedTier: 1,
      stylesUnlocked: true,
      keepsakes: [],
      wallJumpLab: false,
    });
    assert.deepEqual(normalizeTesterLabState({ unlockedTier: 5, wallJumpLab: true, keepsakes: ['gameserver', 'bogus'] }), {
      unlockedTier: 5,
      stylesUnlocked: true,
      keepsakes: ['gameserver'],
      wallJumpLab: true,
    });
  });

  it('M7: testerLabUnlockedTier clamps saved unlockedTier to server-authenticated tier in multiplayer', () => {
    // Non-tester forging unlockedTier: 5 or stylesUnlocked: true in multiplayer gets clamped to 0
    const forgedZero = { mode: 'multiplayer', testerLabState: { unlockedTier: 5, stylesUnlocked: true } };
    assert.equal(testerLabUnlockedTier(forgedZero, { testerTier: 0, testerPoints: 0 }), 0);
    assert.equal(testerLabStylesUnlocked(forgedZero, { testerTier: 0, testerPoints: 0 }), false);

    // Tier 2 tester forging unlockedTier: 5 gets clamped to 2
    const forgedHigher = { mode: 'multiplayer', testerLabState: { unlockedTier: 5, stylesUnlocked: true } };
    assert.equal(testerLabUnlockedTier(forgedHigher, { testerTier: 2, testerPoints: 120 }), 2);
    assert.equal(testerLabStylesUnlocked(forgedHigher, { testerTier: 2, testerPoints: 120 }), true);

    // #1971: Legit Tier 4 tester whose save still says unlockedTier: 2 auto-advances to server tier 4
    const legitLower = { mode: 'multiplayer', testerLabState: { unlockedTier: 2, stylesUnlocked: true } };
    assert.equal(testerLabUnlockedTier(legitLower, { testerTier: 4, testerPoints: 600 }), 4);

    // Admin keeps full Tier 5 when unlocked
    assert.equal(testerLabUnlockedTier(forgedZero, { admin: true }), 5);

    // Solo stays unclamped by MP boot data
    assert.equal(testerLabUnlockedTier({ mode: 'solo', testerLabState: { unlockedTier: 5 } }, {}), 5);
  });
});

describe("The Testers' Lab: dark-room street JSON", () => {
  it('builds a 1650 x 1296 dark-room street with exit door, walls, bulbs, and verified decos', () => {
    const street = testerLabStreet();
    assert.equal(street.tsid, TESTER_LAB_TSID);
    assert.equal(street.label, TESTER_LAB_LABEL);
    assert.deepEqual(street.bounds, { l: -930, r: 720, t: -1296, b: 0 });
    assert.equal(street.bounds.r - street.bounds.l, 1650);
    assert.equal(street.bounds.b - street.bounds.t, 1296);
    assert.equal(TESTER_LAB_FLOOR_Y, INTERROGATION_FLOOR_Y);
    assert.equal(street.platforms[0].y1, INTERROGATION_FLOOR_Y);
    assert.deepEqual(street.barriers.map((b) => b.x), [TESTER_LAB_WALLS.l, TESTER_LAB_WALLS.r]);
    assert.equal(street.ownLight, true);
    assert.equal(street.physics?.setting?.y_cam_offset, 220);

    const allDecos = street.layers.flatMap((l) => l.decos || []);
    const sprites = new Set(allDecos.map((d) => d.sprite));
    for (const req of [
      'door_asset_bureaucratic_hall_int',
      'Teleporter_Base',
      'hanging_lightbulb',
      'bureaucratic_hall_light_ray_1',
      'newxpblack_choosestreetstyle_blueprint_meadow',
      'newxpblack_choosestreetstyle_blueprint_firebog',
      'cubicle_desk',
      'cubicle_wall_double',
      'rook_hall_placeholder_painting_frame',
      'flash_crasher_demon',
    ]) {
      assert.ok(sprites.has(req), `expected deco ${req}`);
      assert.ok(existsSync(join(root, 'public/assets/decos/groddle', `${req}.webp`)), `asset exists: ${req}.webp`);
    }
    const door = allDecos.find((d) => d.sprite === TESTER_LAB_DOOR.sprite);
    assert.equal(door.x, -530);
    assert.equal(door.y, INTERROGATION_FLOOR_Y);
  });

  it('writes GIFTESTERSLAB01.json and is NOT listed on any public hub map', () => {
    const file = join(root, 'public/assets/streets/GIFTESTERSLAB01.json');
    assert.ok(existsSync(file), 'GIFTESTERSLAB01.json exists');
    const json = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(json.tsid, TESTER_LAB_TSID);
    const allHubStreets = Object.values(HUB_MAP_STREETS).flat();
    assert.equal(allHubStreets.includes(TESTER_LAB_TSID), false, 'not on any public hub map');
  });
});

describe('Tiered Furniture Unlocks (10 / 21 / 37 / 46) & 9301-9325 CC0 pieces', () => {
  it('keeps FURNITURE_UPGRADE_COUNTS snapshot untouched while exposing 9301-9325 dynamically', () => {
    assert.deepEqual(
      { ...FURNITURE_UPGRADE_COUNTS },
      { classes: 29, upgrades: 597, free: 115, paid: 482, hidden: 21, withArt: 597 },
    );
    assert.equal(TESTER_LAB_EXTRA_UPGRADES.length, 25);
    assert.equal(TESTER_LAB_EXTRA_UPGRADES[0].upgradeId, '9301');
    assert.equal(TESTER_LAB_EXTRA_UPGRADES[24].upgradeId, '9325');
    for (const row of TESTER_LAB_EXTRA_UPGRADES) {
      assert.equal(cleanUpgradeId(row.cls, row.upgradeId), row.upgradeId);
      assert.ok(existsSync(join(root, 'public', row.art.path)), `art exists: ${row.art.path}`);
    }
  });

  it('unlocks exact cumulative furniture counts per tier: T0=0, T1=10, T2=21, T3=37, T4=46 (and includeHidden=true -> 21)', () => {
    assert.equal(countUnlockedHiddenUpgrades({}), 0);
    assert.equal(countUnlockedHiddenUpgrades({ labTier: 1 }), 10);
    assert.equal(countUnlockedHiddenUpgrades({ labTier: 2 }), 21);
    assert.equal(countUnlockedHiddenUpgrades({ includeHidden: true }), 21);
    assert.equal(countUnlockedHiddenUpgrades({ labTier: 3 }), 37);
    assert.equal(countUnlockedHiddenUpgrades({ labTier: 4 }), 46);
    assert.equal(countUnlockedHiddenUpgrades({ labTier: 5 }), 46);

    const groupedCount = TESTER_LAB_HIDDEN_GROUPS.reduce((n, g) => n + g.items.length, 0);
    assert.equal(groupedCount, 21, 'workbench hidden groups cover all 21 hidden catalog styles');
  });

  it('applyUpgrade enforces required tier for T1, T2, T3 (9301), and T4 (9317)', () => {
    const blocko = { id: 1, classTsid: 'furniture_tabledeco', upgradeId: '', upgradeHistory: [] };
    assert.equal(applyUpgrade(blocko, '373', { baseLabel: 'Table Deco' }).ok, false);
    assert.equal(applyUpgrade(blocko, '373', { baseLabel: 'Table Deco', labTier: 1 }).ok, true);
    assert.equal(blocko.upgradeId, '373');

    const cactus = { id: 2, classTsid: 'furniture_chair', upgradeId: '', upgradeHistory: [] };
    assert.equal(applyUpgrade(cactus, '5', { baseLabel: 'Chair', currants: 100000, labTier: 1 }).ok, false);
    assert.equal(applyUpgrade(cactus, '5', { baseLabel: 'Chair', currants: 100000, labTier: 2 }).ok, true);

    const alphCrest = { id: 3, classTsid: 'furniture_walldeco', upgradeId: '', upgradeHistory: [] };
    assert.equal(applyUpgrade(alphCrest, '9301', { baseLabel: 'Wall Deco', labTier: 2 }).ok, false);
    assert.equal(applyUpgrade(alphCrest, '9301', { baseLabel: 'Wall Deco', labTier: 3 }).ok, true);
    assert.equal(alphCrest.upgradeId, '9301');

    const chest = { id: 4, classTsid: 'bag_furniture_smallcabinet', upgradeId: '', upgradeHistory: [] };
    assert.equal(applyUpgrade(chest, '9317', { baseLabel: 'Small Cabinet', labTier: 3 }).ok, false);
    assert.equal(applyUpgrade(chest, '9317', { baseLabel: 'Small Cabinet', labTier: 4 }).ok, true);
    assert.equal(chest.upgradeId, '9317');
  });
});

describe('T1 Ceiling, T3 Frames, T4 Cross-Place Finishes, T5 Quarter Houses & Architect Plaque', () => {
  it('Tier 1 unlocks Test Greenhouse Ceiling', () => {
    assert.equal(listTextures('ceiling').some((t) => t.key === 'test_greenhouse_ceiling'), false);
    assert.equal(listTextures('ceiling', { labTier: 1 }).some((t) => t.key === 'test_greenhouse_ceiling'), true);
    const state = createHomeDecorState();
    assert.equal(setHomeTexture(state, 'ceiling', 'test_greenhouse_ceiling').ok, false);
    const ok = setHomeTexture(state, 'ceiling', 'test_greenhouse_ceiling', { labTier: 1 });
    assert.equal(ok.ok, true);
    assert.equal(state.ceiling, 'test_greenhouse_ceiling');
  });

  it('Tier 3 unlocks Andra & Firebog house interior frames with verified 2x WebP assets', () => {
    const state = createHomeDecorState();
    assert.equal(setHomeFrameStyle(state, 'andra', { labTier: 2 }).ok, false);
    assert.equal(setHomeFrameStyle(state, 'andra', { labTier: 3 }).ok, true);
    assert.equal(state.frameStyle, 'andra');
    const andraRoom = roomPieces(state, { leftOpen: true });
    assert.ok(andraRoom.pieces.some((p) => p.piece === 'crosssection_top_horizontal_150px_andra1'));
    assert.ok(andraRoom.pieces.some((p) => p.piece === 'crosssection_endwall_andra1'));
    assert.ok(andraRoom.pieces.some((p) => p.piece === 'crosssection_divider_end_andra1'));
    // Graceful Groddle fallback for attic/ground
    assert.ok(andraRoom.pieces.some((p) => p.piece === 'attic_tile'));
    assert.ok(andraRoom.pieces.some((p) => p.piece === 'crosssection_ground_tile_groddle1'));

    assert.equal(setHomeFrameStyle(state, 'firebog', { labTier: 3 }).ok, true);
    const firebogRoom = roomPieces(state, { leftOpen: true });
    assert.ok(firebogRoom.pieces.some((p) => p.piece === 'crosssection_top_horizontal_500px_firebog1'));
    assert.ok(firebogRoom.pieces.some((p) => p.piece === 'crosssection_endwall_firebog1'));

    // Every Andra & Firebog frame piece URL exists on disk
    for (const p of [...andraRoom.pieces, ...firebogRoom.pieces]) {
      if (p.piece.includes('andra1') || p.piece.includes('firebog1')) {
        const url = pieceUrl(p.piece);
        assert.match(url, /^assets\/homes\/frames\/(andra|firebog)\//);
        assert.ok(existsSync(join(root, 'public', url)), `frame asset exists: ${url}`);
      }
    }
    for (const f of TESTER_LAB_FRAME_STYLES) {
      assert.ok(existsSync(join(root, 'public', f.preview)), `preview exists: ${f.preview}`);
    }

    // Saved house decor keeps frameStyle across normalizeHomeDecorState
    const saved = normalizeHomeDecorState({ frameStyle: 'andra' });
    assert.equal(saved.frameStyle, 'andra');
  });

  it('Tier 4 unlocks Cross-Place Interior Finishes (Apartment Suite, Group Hall, Library) in Houses', () => {
    assert.equal(listTextures('wall', { labTier: 3 }).some((t) => t.key === 'apt_suite'), false);
    const t4Walls = listTextures('wall', { labTier: 4 });
    assert.ok(t4Walls.some((t) => t.key === 'apt_suite'), 'Apt Suite wall in T4 house list');
    assert.ok(t4Walls.some((t) => t.key === 'hall_room'), 'Group Hall wall in T4 house list');
    assert.ok(t4Walls.some((t) => t.key === 'library_room'), 'Library wall in T4 house list');

    const state = createHomeDecorState();
    assert.equal(setHomeTexture(state, 'wall', 'apt_suite', { labTier: 3 }).ok, false);
    assert.equal(setHomeTexture(state, 'wall', 'apt_suite', { labTier: 4 }).ok, true);
    assert.equal(setHomeTexture(state, 'floor', 'hall_room_floor', { labTier: 4 }).ok, true);
    assert.equal(setHomeTexture(state, 'ceiling', 'library_room_ceiling', { labTier: 4 }).ok, true);

    // Persists cleanly on reload / visitor normalization and resolves real pieces
    const reloaded = normalizeHomeDecorState(state);
    assert.equal(reloaded.wall, 'apt_suite');
    assert.equal(reloaded.floor, 'hall_room_floor');
    assert.equal(reloaded.ceiling, 'library_room_ceiling');
    const room = roomPieces(reloaded);
    assert.ok(room.pieces.some((p) => p.piece === 'apt_suite_wall_1'));
    assert.ok(room.pieces.some((p) => p.piece === 'hall_room_floor_1'));
    assert.ok(room.pieces.some((p) => p.piece === 'library_room_ceiling_1'));
    assert.match(pieceUrl('apt_suite_wall_1'), /^assets\/homes\/apartment\/apt_suite_wall_1@2x\.webp$/);
  });

  it('Tier 5 unlocks Quarter House Exteriors without a lot and toggleable Architect of Ur Plaque (never clobbering Staff)', () => {
    assert.equal(labQuarterHouseAllowed(4), false);
    assert.equal(labQuarterHouseAllowed(5), true);
    const choices = labQuarterHouseChoices();
    assert.equal(choices.length, 20, '5 Alakol + 15 Meadow Quarter houses');

    const home = createHomeState({ owned: true, style: 'meadow' });
    assert.deepEqual(normalizeLotHouse({ lab: true, sprite: 'door_asset_alakol_1' }), { lab: true, sprite: 'door_asset_alakol_1' });
    assert.equal(normalizeLotHouse({ lab: true, sprite: 'bogus_sprite' }), null);
    const setRes = setHomeLotHouse(home, { lab: true, sprite: 'door_asset_alakol_1' });
    assert.equal(setRes.ok, true);
    const shown = shownHouse(home.house, home.lotHouse, home.style);
    assert.equal(shown.chassis, 'lot');
    assert.equal(shown.config.sprite, 'door_asset_alakol_1');

    // Architect of Ur plaque checks + Staff precedence
    const mp = { mode: 'multiplayer' };
    assert.equal(ownArchitectPlaque(mp, { architectPlaque: true }), true);
    assert.equal(ownArchitectPlaque(mp, { architectPlaque: false }), false);
    assert.equal(ownStaffPlaque(mp, { staffPlaque: true, architectPlaque: true }), true);
    assert.equal(ownArchitectPlaque(mp, { staffPlaque: true, architectPlaque: true }), false, 'Staff always wins over Architect plaque');

    // Pixi view helper draws "Architect of Ur"
    const fakePixi = {
      Container: class { constructor() { this.children = []; } addChild(...c) { this.children.push(...c); } },
      Text: class { constructor(o) { this.text = o.text; this.width = 40; this.scale = { set() {} }; } },
    };
    const v = staffPlaqueView(fakePixi, { x: 0, y: 0, w: 60, h: 16, fontSize: 12, ink: 0x222222, light: false }, { architect: true });
    assert.equal(v.architectPlaque, true);
    assert.equal(v.words, ARCHITECT_PLAQUE.word);
  });
});

describe('Per-Tier Keepsakes (T1-T4), Pocket Toys, Weird Door (T4), Radio Lock & Wall Jump (T5)', () => {
  it('enforces per-tier keepsake claims (T1-T4)', () => {
    testerLabFeature._reset();
    const mkEngine = (tier) => ({
      mode: 'solo',
      param: (k) => (k === 'qa' ? 'testerlab' : k === 'labtier' ? String(tier) : null),
      inv: {},
      testerLabState: normalizeTesterLabState(),
      toast() {},
      pushActivity() {},
      playSound() {},
      refreshPack() {},
      save() {},
    });

    const e1 = mkEngine(1);
    assert.equal(claimKeepsake(e1, 'artifact_roll_of_blueprints'), true);
    assert.equal(e1.inv.artifact_roll_of_blueprints, 1);
    assert.equal(claimKeepsake(e1, 'artifact_goggles'), false);
    assert.equal(claimKeepsake(e1, 'gameserver'), false);
    assert.equal(claimKeepsake(e1, 'depression_button'), false);

    const e4 = mkEngine(4);
    assert.equal(claimKeepsake(e4, 'artifact_goggles'), true);
    assert.equal(claimKeepsake(e4, 'gameserver'), true);
    assert.equal(claimKeepsake(e4, 'depression_button'), true);
    assert.equal(e4.inv.gameserver, 1);
    assert.equal(e4.inv.depression_button, 1);
  });

  it('gameserver (Reboot) and depression_button (Press) work anywhere in Ur without consuming the keepsake', () => {
    itemVerbsMoreFeature._reset();
    const toasts = [];
    const engine = {
      inv: { gameserver: 1, depression_button: 1 },
      pc: { xp: 100, mood: 80, energy: 80 },
      player: { x: 400, y: 500 },
      toast(msg) { toasts.push(msg); },
      pushActivity() {},
      playSound() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      achievement() {},
    };
    const gsVerbs = itemVerbsMoreFeature.packVerbs('gameserver', engine);
    assert.equal(gsVerbs[0]?.id, 'reboot');
    assert.equal(gsVerbs[0]?.label, 'Reboot');
    const r1 = runMoreVerb(engine, 'gameserver', 'reboot');
    assert.equal(r1.ok, true);
    assert.equal(r1.message, TESTER_LAB_REBOOT_LINE);
    assert.equal(engine.inv.gameserver, 1, 'gameserver is non-destructive');

    const btnVerbs = itemVerbsMoreFeature.packVerbs('depression_button', engine);
    assert.equal(btnVerbs[0]?.id, 'press');
    assert.equal(btnVerbs[0]?.label, 'Press');
    const r2 = runMoreVerb(engine, 'depression_button', 'press', { rng: () => 0 });
    assert.equal(r2.ok, true);
    assert.ok(r2.message.includes(TESTER_LAB_BUTTON_GAGS[0]));
    assert.equal(engine.inv.depression_button, 1, 'depression_button is non-destructive');
    assert.equal(toasts.length, 2);
  });

  it('Weird Door (T4) lists all 4 secret/unusual rooms (all JSONs shipped), gates below T4, and returns to Lab', async () => {
    testerLabFeature._reset();
    assert.equal(TESTER_LAB_WEIRD_ROOMS.length, 4);
    for (const rm of TESTER_LAB_WEIRD_ROOMS) {
      assert.equal(isWeirdRoomTsid(rm.tsid), true);
      assert.ok(existsSync(join(root, 'public/assets/streets', `${rm.tsid}.json`)), `weird room JSON exists: ${rm.tsid}`);
    }
    const entered = [];
    const mkEngine = (tier) => ({
      mode: 'solo',
      streetTsid: TESTER_LAB_TSID,
      param: (k) => (k === 'qa' ? 'testerlab' : k === 'labtier' ? String(tier) : null),
      toast() {},
      setData() {},
      save() {},
      async enter(tsid) {
        entered.push(tsid);
        this.streetTsid = tsid;
        return true;
      },
    });
    const e3 = mkEngine(3);
    assert.equal(await enterWeirdRoom(e3, 'GNV1T7PCUM53T25'), false);

    const e4 = mkEngine(4);
    assert.equal(await enterWeirdRoom(e4, 'GNV1T7PCUM53T25'), true);
    assert.equal(e4.streetTsid, 'GNV1T7PCUM53T25');
    assert.equal(await returnFromWeirdRoom(e4), true);
    assert.equal(e4.streetTsid, TESTER_LAB_TSID);
    assert.deepEqual(entered, ['GNV1T7PCUM53T25', TESTER_LAB_TSID]);
  });

  it('#1501: Weird Door Old Groddle Vault lists Curlingwood, all 15 Hub 28 streets, and Old Main Street (T4+ gated, all JSONs shipped)', async () => {
    testerLabFeature._reset();
    assert.equal(TESTER_LAB_OLD_GRODDLE_VAULT.length, 16);
    assert.equal(TESTER_LAB_OLD_GRODDLE_VAULT[0].tsid, 'GLI12K8HL87171B');
    assert.equal(TESTER_LAB_OLD_GRODDLE_VAULT[0].name, 'Curlingwood');
    assert.ok(TESTER_LAB_OLD_GRODDLE_VAULT.some((r) => r.tsid === 'GM4103L52ID23' && r.name === 'Old Main Street'));
    const idx = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;
    const hub28Tsids = Object.entries(idx).filter(([, v]) => String(v.hubId) === '28').map(([k]) => k).sort();
    const vaultHub28 = TESTER_LAB_OLD_GRODDLE_VAULT.filter((r) => r.tsid !== 'GM4103L52ID23').map((r) => r.tsid).sort();
    assert.deepEqual(vaultHub28, hub28Tsids, 'covers every archived Hub 28 Old Groddle Forest street');
    for (const rm of TESTER_LAB_OLD_GRODDLE_VAULT) {
      assert.equal(isWeirdRoomTsid(rm.tsid), true);
      assert.equal(weirdRoomByTsid(rm.tsid)?.name, rm.name);
      assert.ok(existsSync(join(root, 'public/assets/streets', `${rm.tsid}.json`)), `vault street JSON exists: ${rm.tsid}`);
    }
    const mkEngine = (tier) => ({
      mode: 'solo',
      streetTsid: TESTER_LAB_TSID,
      param: (k) => (k === 'qa' ? 'testerlab' : k === 'labtier' ? String(tier) : null),
      toast() {},
      setData() {},
      save() {},
      async enter(tsid) {
        this.streetTsid = tsid;
        return true;
      },
    });
    assert.equal(await enterWeirdRoom(mkEngine(3), 'GLI12K8HL87171B'), false, 'gated below Tier 4');
    const e4 = mkEngine(4);
    assert.equal(await enterWeirdRoom(e4, 'GLI12K8HL87171B'), true);
    assert.equal(e4.streetTsid, 'GLI12K8HL87171B');
    assert.equal(testerLabFeature.skipStreetVisit('GLI12K8HL87171B', e4), true);
    assert.equal(await returnFromWeirdRoom(e4), true);
    assert.equal(e4.streetTsid, TESTER_LAB_TSID);
    assert.equal(await enterWeirdRoom(e4, 'GM4103L52ID23'), true);
    assert.equal(e4.streetTsid, 'GM4103L52ID23');
    assert.equal(testerLabFeature.skipStreetVisit('GM4103L52ID23', e4), true);
    assert.equal(await returnFromWeirdRoom(e4), true);
    assert.equal(e4.streetTsid, TESTER_LAB_TSID);
  });

  it('Tier 5 unlocks Lab Radio Lock and Off The Wall Jump inside The Testers Lab', () => {
    testerLabFeature._reset();
    const e4 = { mode: 'solo', streetTsid: TESTER_LAB_TSID, param: (k) => (k === 'qa' ? 'testerlab' : k === 'labtier' ? '4' : null) };
    const e5 = {
      mode: 'solo',
      streetTsid: TESTER_LAB_TSID,
      param: (k) => (k === 'qa' ? 'testerlab' : k === 'labtier' ? '5' : null),
      testerLabState: normalizeTesterLabState(),
      player: { x: TESTER_LAB_WALLS.l - TESTER_LAB_BOUNDS.l + 4, y: 800, onGround: false },
      toast() {},
      playSound() {},
      floatText() {},
      save() {},
      setData() {},
    };
    assert.equal(isLabRadioKeeper(e4), false);
    assert.equal(isLabRadioKeeper(e5), true);
    assert.equal(testerLabFeature.partyRadioLock(true, e4), null);
    assert.equal(testerLabFeature.partyRadioLock(true, e5), true);
    assert.equal(testerLabFeature._state().radio.locked, true);

    // Wall jump pure helper & feature hook
    assert.equal(labWallJumpStep({ worldX: TESTER_LAB_WALLS.l + 4, onGround: false, wallJumpLab: true, tier: 4 }), null);
    assert.equal(labWallJumpStep({ worldX: TESTER_LAB_WALLS.l + 4, onGround: true, wallJumpLab: true, tier: 5 }), null);
    assert.equal(labWallJumpStep({ worldX: 0, onGround: false, wallJumpLab: true, tier: 5 }), null);
    const kickL = labWallJumpStep({ worldX: TESTER_LAB_WALLS.l + 4, onGround: false, wallJumpLab: true, tier: 5 });
    assert.equal(kickL.ok, true);
    assert.equal(kickL.side, 'left');
    assert.ok(kickL.vx > 0 && kickL.vy < 0);
    const kickR = labWallJumpStep({ worldX: TESTER_LAB_WALLS.r - 4, onGround: false, wallJumpLab: true, tier: 5 });
    assert.equal(kickR.ok, true);
    assert.equal(kickR.side, 'right');
    assert.ok(kickR.vx < 0 && kickR.vy < 0);

    // Off until toggled on in T5
    assert.equal(testerLabFeature.wallJumpAttempt({ jumpVelocity: 12 }, e5), null);
    assert.equal(toggleWallJumpLab(e5, true), true);
    const liveKick = testerLabFeature.wallJumpAttempt({ jumpVelocity: 12 }, e5);
    assert.equal(liveKick?.ok, true);
    assert.equal(liveKick?.side, 'left');

    // Unlock eligible styles advances unlockedTier to 5
    assert.equal(unlockEligibleStyles(e5), true);
    assert.equal(e5.testerLabState.unlockedTier, 5);
    assert.equal(e5.testerLabState.stylesUnlocked, true);
  });
});

describe('/code access & Home panel / save wiring', () => {
  it('codeAllowed allows testerLab: true and admin: true, still refuses plain players', () => {
    assert.equal(codeAllowed({ mode: 'multiplayer' }, { testerLab: true }), true);
    assert.equal(codeAllowed({ mode: 'multiplayer' }, { admin: true }), true);
    assert.equal(codeAllowed({ mode: 'multiplayer' }, { testerLab: false, team: false }), false);
    assert.equal(codeAllowed({ mode: 'multiplayer' }, {}), false);
    assert.equal(codeAllowed({ mode: 'solo', param: (k) => (k === 'qa' ? 'testerlab' : null) }), true);
  });

  it('game.js wires the testerlab card with live tier subtitle and persists 5-tier testerLabState', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /if \(testerLabAllowed\(engine\)\)/);
    assert.match(game, /id: 'testerlab'/);
    assert.match(game, /sub: testerLabPlaceSubtitle\(engine\)/);
    assert.match(game, /pic: 'testerlab'/);
    assert.match(game, /action: 'testerlab'/);
    assert.match(game, /slot\.dataset\.homePlacePic === 'testerlab'/);
    assert.match(game, /action === 'testerlab'\) features\.query\('enterTesterLab', engine\)/);
    assert.match(game, /testerLab: testerLabState/);
    assert.match(game, /wallJumpAttempt/);

    const save = createPlayerSave({
      systems: { testerLab: { unlockedTier: 4, wallJumpLab: true, keepsakes: ['artifact_goggles', 'gameserver', 'bogus_item'] } },
    });
    assert.deepEqual(save.systems.testerLab, {
      unlockedTier: 4,
      stylesUnlocked: true,
      keepsakes: ['artifact_goggles', 'gameserver'],
      wallJumpLab: true,
    });
    const restored = normalizeTesterLabState();
    restorePlayerSave(save, {}, {}, { testerLab: restored });
    assert.deepEqual(restored, {
      unlockedTier: 4,
      stylesUnlocked: true,
      keepsakes: ['artifact_goggles', 'gameserver'],
      wallJumpLab: true,
    });
  });

  it('testerLabFeature reports realtimeStreet LAB_TESTERS, cameraHoldAllowed, snapPlaceHere, and partyRadio', () => {
    const inside = { mode: 'multiplayer', streetTsid: TESTER_LAB_TSID, instanceHold: 'tester_lab' };
    assert.equal(testerLabFeature.realtimeStreet(inside), TESTER_LAB_MP_STREET);
    assert.equal(testerLabFeature.cameraHoldAllowed(inside), true);
    assert.deepEqual(testerLabFeature.snapPlaceHere(inside), { place: 'tester_lab', label: TESTER_LAB_LABEL });
    assert.equal(testerLabFeature.partyRadio(inside)?.mode, 'party');
    assert.equal(testerLabFeature.deadEndRun(inside), 'tester-lab');
    assert.equal(testerLabFeature.travelGate('GLI2V0UN7RD1T2J', inside)?.ok, false);
    assert.equal(testerLabFeature.travelGate(TESTER_LAB_TSID, { mode: 'multiplayer', streetTsid: 'GLI2V0UN7RD1T2J' })?.ok, false);
  });

  it('Blueprint Workbench displays a concise helper hint explaining Change Style in Decoration Mode', () => {
    assert.match(TESTER_LAB_TEXT.workbenchHint, /Change Style/i);
    assert.match(TESTER_LAB_TEXT.workbenchHint, /Decoration Mode/i);
    assert.doesNotMatch(TESTER_LAB_TEXT.workbenchHint, /[—–]/, 'no em-dashes or en-dashes');
    const src = readFileSync(join(root, 'public/js/features/tester-lab-feature.js'), 'utf8');
    assert.match(src, /data-tlab-workbench-hint/);
    assert.match(src, /TESTER_LAB_TEXT\.workbenchHint/);
  });
});

/**
 * Verification for Dec 15 batch:
 * - #1350: Apartment doorway left end wall clip + stone threshold polygon
 * - #1352: Upgraded tools default priority across grinders, axes, shovels, picks, hoes, watering cans
 * - #1353: The Testers' Lab entry banner inside Reports sheet for eligible testers (> 25 points)
 * - Job 33 (#1333 / #1335): Group Hall Vault Change Style (6 styles: default + 5 bespoke looks)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APT_DOOR, APT_LEFT_WALL_CLIP, apartmentRoom } from '../public/js/apartment-style.js?v=6ccc40d5';
import { GRINDER_TOOLS, HOE_TOOLS, WATERING_CAN_TOOLS, createToolConditionState } from '../public/js/tools.js?v=0bf4588a';
import { WOOD_TOOLS } from '../public/js/woodcutting.js?v=75704f4f';
import { STS_TOOLS } from '../public/js/smuggling.js?v=0c9a3870';
import { TOOLS as PENALTY_TOOLS } from '../public/js/quest-rooms/penalty.js?v=3f30cca7';
import { createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { recipeToolChosen } from '../public/js/making.js?v=82f8fd90';
import { createResourceNode, harvestResourceNode } from '../public/js/resource-nodes.js?v=00c3246b';
import { SKILL_TOOL_PACKAGES } from '../public/js/skill-bubbles.js?v=c8b4882b';
import { HALL_TEXT, HALL_VAULT_STYLES, cleanHallVaultStyle, hallRoomDecor, hallVaultArt, hallVaultStyle, setHallVaultStyle } from '../public/js/group-hall-social.js?v=b2750b0a';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DASH = /[—–]/;

describe('#1350 apartment doorway wall clip', () => {
  it('clips custom left end wall and its shadow outside the doorway threshold (x < 85, y > 621)', () => {
    assert.deepEqual(APT_LEFT_WALL_CLIP, [0, 132, 167, 132, 167, 708, 85, 708, 85, 621, 0, 621]);
    assert.ok(APT_DOOR.poly.length >= 30);
    const room = apartmentRoom({ walls: Array(7).fill('brick_red'), floor: 'lava', ceiling: 'apt_suite_ceiling' });
    const leftWall = room.pieces.filter((p) => p.segment === 0 && (p.layer === 'wall' || p.layer === 'shadow'));
    assert.equal(leftWall.length, 2, 'left end wall and its shadow both tagged segment 0');
    const homesSrc = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
    assert.match(homesSrc, /APT_LEFT_WALL_CLIP/);
  });
});

describe('#1352 upgraded tools default priority', () => {
  it('lists the upgraded tool first in every tool family', () => {
    assert.deepEqual(GRINDER_TOOLS, ['grand_ol_grinder', 'ore_grinder']);
    assert.deepEqual(WOOD_TOOLS, ['class_axe', 'hatchet']);
    assert.deepEqual(HOE_TOOLS, ['high_class_hoe', 'hoe']);
    assert.deepEqual(WATERING_CAN_TOOLS, ['irrigator_9000', 'watering_can']);
    assert.deepEqual(STS_TOOLS, ['ace_of_spades', 'shovel']);
    assert.deepEqual(PENALTY_TOOLS, ['ace_of_spades', 'shovel']);
    assert.deepEqual(SKILL_TOOL_PACKAGES.dead_trant_clearing.tools, ['class_axe', 'hatchet']);
    assert.deepEqual(SKILL_TOOL_PACKAGES.wood_tree_harvest.tools, ['class_axe', 'hatchet']);
  });

  it('prefers Grand Ol\' Grinder on Make family tile, while pinned Grinder card still uses Grinder', () => {
    const inv = createInventory({ ore_grinder: 1, grand_ol_grinder: 1, dullite: 20, bag_elemental_pouch: 1 });
    const toolState = createToolConditionState();
    const recipe = { key: 'crush_dullite', tool: 'ore_grinder' };
    const opts = { toolState, learned: ['refining_1'] };
    assert.equal(recipeToolChosen(inv, recipe, { ...opts, useTool: 'ore_grinder' }, 1), 'grand_ol_grinder');
    assert.equal(recipeToolChosen(inv, recipe, { ...opts, useTool: 'ore_grinder', useToolPinned: true }, 1), 'ore_grinder');
  });

  it('prefers Ace of Spades over Shovel on Dirt Pile even when Shovel sits earlier in pack order', () => {
    const inv = { shovel: 1, ace_of_spades: 1 };
    const pc = { energy: 100, maxEnergy: 100, mood: 100, maxMood: 100, xp: 0, imagination: 0, level: 20 };
    const node = createResourceNode('dirt_pile');
    const toolState = createToolConditionState();
    const res = harvestResourceNode(node, inv, pc, {
      skills: ['soil_appreciation_1'],
      toolState,
      toolOrder: [{ cls: 'shovel', copy: 0 }, { cls: 'ace_of_spades', copy: 0 }],
    });
    assert.equal(res.ok, true, String(res.message || ''));
    assert.equal(res.toolUsed, 'ace_of_spades');
  });
});

describe('#1353 Testers\' Lab discoverability in Reports sheet', () => {
  it('wires testerLab banner in reports-sheet.js and bug-report-feature.js', () => {
    const sheetSrc = readFileSync(join(root, 'public/js/ui/reports-sheet.js'), 'utf8');
    const featSrc = readFileSync(join(root, 'public/js/features/bug-report-feature.js'), 'utf8');
    assert.match(sheetSrc, /data-reports-tester-lab/);
    assert.match(sheetSrc, /data-reports-tester-lab-enter/);
    assert.match(featSrc, /testerLabAllowed\(engine\)/);
    assert.match(featSrc, /enterTesterLab/);
  });
});

describe('Job 33 (#1333 / #1335) Group Hall Vault styles', () => {
  it('ships all 6 styles with closed/open 1x and @3x WebP sprites on disk and plain copy', () => {
    assert.equal(HALL_VAULT_STYLES.length, 6);
    assert.deepEqual(HALL_VAULT_STYLES.map((s) => s.id), ['', 'guild', 'timber', 'copper', 'stone', 'gilded']);
    assert.doesNotMatch(HALL_TEXT.vaultStyleVerb, DASH);
    assert.doesNotMatch(HALL_TEXT.vaultStyled('Steampunk Copper Vault'), DASH);
    for (const s of HALL_VAULT_STYLES) {
      assert.ok(existsSync(join(root, 'public', s.art)), `missing ${s.art}`);
      assert.ok(existsSync(join(root, 'public', s.open)), `missing ${s.open}`);
      assert.ok(existsSync(join(root, 'public', s.art.replace('@3x.webp', '.webp'))), `missing 1x ${s.art}`);
      assert.ok(existsSync(join(root, 'public', s.open.replace('@3x.webp', '.webp'))), `missing 1x ${s.open}`);
    }
  });

  it('normalizes, saves, and restores vaultStyle on Group Hall decor', () => {
    assert.equal(cleanHallVaultStyle('copper'), 'copper');
    assert.equal(cleanHallVaultStyle('bogus'), '');
    const decor = {};
    const r = setHallVaultStyle(decor, 'gilded');
    assert.equal(r.ok, true);
    assert.equal(r.styleId, 'gilded');
    assert.equal(hallVaultStyle(decor), 'gilded');
    assert.equal(hallVaultArt('gilded').art, 'assets/sprites/made/group-hall/hall_vault_gilded_closed@3x.webp');
    const norm = hallRoomDecor({ vaultStyle: 'stone' });
    assert.equal(norm.vaultStyle, 'stone');
    setHallVaultStyle(decor, '');
    assert.equal('vaultStyle' in decor, false);
  });

  it('site HallSocial::cleanDecor persists vaultStyle', { skip: skipWithoutSite }, () => {
    const php = readFileSync(sitePath('src/HallSocial.php'), 'utf8');
    assert.match(php, /\$vaultStyle = \$raw\['vaultStyle'\] \?\? null/);
    assert.match(php, /guild\|timber\|copper\|stone\|gilded/);
  });
});

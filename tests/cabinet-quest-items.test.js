/**
 * Cabinets hold Glitch's quest items (Austin 2026-12-09, after #1106 let the reward Paperweight in).
 *
 * Glitch: every cabinet's canContain (items/bag_furniture_cabinet.js 437-444, the same in each
 * bag_cabinet_* and bag_furniture_*cabinet) refused contraband by class, elements, trophies, what could
 * not be taken and no_bag, and no quest-item. Its quests never looked in a cabinet: pc.items_has and the
 * item requirements count the pack and the bags in it (players/inc_items.js 3-7, items/bag.js
 * countItemClass 615-640). So a cabinet takes each quest item, except while a quest of it may still
 * want it from the pack, when it says which (js/keepsakes.js QUEST_ITEM_HOLDS). Contraband stays out.
 * Before: the quest-item tag kept them all out (home-storage-feature metaOf `blocked`).
 *
 * Run: node --test tests/cabinet-quest-items.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../public/js/features/index.js?v=ca1a9014'; // the item catalog
import { ITEM_CATALOG, ensureItem } from '../public/js/inventory.js?v=f2b875a0';
import { metaOf } from '../public/js/features/home-storage-feature.js?v=56261652';
import { STORAGE_TEXT, cabinetPut, cabinetRefusal, cabinetTake, normalizeContents } from '../public/js/home-storage.js?v=e347572d';
import { ITEMS as JUJU_ITEMS } from '../public/js/quest-rooms/juju-camp.js?v=6e72433a';
import { QUEST_ITEM_HOLDS, questHoldReason } from '../public/js/keepsakes.js?v=71c1b6d2';
import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=d3c2e85c';
import { createQuestState } from '../public/js/quests.js?v=9ddec34b';
import { acceptOffer, syncItemRequirements, turnInQuest } from '../public/js/quest-offers.js?v=183b8947';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(root, '..', 'glitch-GameServerJS');
const gsjs = (p) => (existsSync(join(GSJS, p)) ? readFileSync(join(GSJS, p), 'utf8') : null);
const Q1 = 'help_juju_bandits';
const Q2 = 'help_juju_bandits_2';
const SEEKER = 'find_shiny_intrinsic_object';
for (const cls of ['juju_trowel', 'note_hint', 'juju_paperweight']) if (!ITEM_CATALOG[cls]) ensureItem(cls, { ...JUJU_ITEMS[cls], tags: [...JUJU_ITEMS[cls].tags] });
if (!ITEM_CATALOG.small_worthless) ensureItem('small_worthless', { label: 'Small shiny object with no intrinsic value' });

const state = (over = {}) => ({ active: {}, completed: [], offers: {}, ...over });
const refusal = (cls, questState) => cabinetRefusal(cls, metaOf(cls, { questState }));

describe("Glitch's rules, quoted", () => {
  it("canContain has no quest-item test in any cabinet; the trophy cases take trophies only", { skip: !gsjs('items/bag_furniture_cabinet.js') && 'no GSJS' }, () => {
    const files = readdirSync(join(GSJS, 'items')).filter((f) => /^bag_(cabinet_|furniture_(cabinet|smallcabinet|wallcabinet|largecabinet))/.test(f));
    assert.ok(files.length >= 18, files.join(' '));
    for (const f of files) {
      const body = gsjs(`items/${f}`).match(/function canContain\(stack\)\{[^]*?\n\}/)[0];
      assert.match(body, /if \(stack\.class_id == 'contraband'\) return 0;\n\tif \(stack\.getProp\('is_element'\)\) return 0;\n\tif \(stack\.getProp\('is_trophy'\)\) return 0;/, f);
      assert.doesNotMatch(body, /quest|no_drop|no_trade/, f);
    }
    assert.match(gsjs('items/bag_trophycase_ok.js'), /function canContain\(stack\)\{ \/\/ defined by bag_trophycase_base\n\tif \(stack\.getProp\('is_trophy'\)\) return stack\.getProp\('count'\);\n\treturn 0;/);
  });

  it("a quest counts the pack and its bags, never the house (inc_items.js items_has, bag.js countItemClass)", { skip: !gsjs('players/inc_items.js') && 'no GSJS' }, () => {
    assert.match(gsjs('players/inc_items.js'), /function items_has\(class_tsid, num\)\{\n\tif \(!num\) num = 1;\n\n\treturn this\.countItemClass\(class_tsid\) >= num \? true : false;/);
    assert.match(gsjs('items/bag.js'), /\/\/ Counts how much of the item class exists in this bag and its subbags\nfunction countItemClass\(class_tsid, args\)\{\n\tvar items = this\.getContents\(\);/);
    assert.match(gsjs('items/npc_juju_grandma.js'), /if \(pc\.items_has\('juju_paperweight', 1\) \|\| this\.giving_out_quest\) \{/);
    assert.match(gsjs('quests/help_juju_bandits.js'), /var items = this\.owner\.takeItemsFromBag\('note_hint', 1\);/);
  });

  it("every class Glitch tagged quest-item has a rule here, or is not in the game", { skip: !gsjs('items/catalog_tags.js') && 'no GSJS' }, () => {
    const list = gsjs('items/catalog_tags.js').match(/"quest-item" : \[([^\]]*)\]/)[1].match(/'([a-z_]+)'/g).map((s) => s.slice(1, -1));
    assert.deepEqual(list, ['contraband', 'juju_paperweight', 'juju_trowel', 'note_hint', 'note_manor_mystery', 'note_ranger_apology', 'small_worthless']);
    const ruled = new Set([...Object.keys(QUEST_ITEM_HOLDS), 'contraband']);
    // Manor Mystery is unreachable (quests.json solo false, unreachable_in_source); the apology has no item file.
    assert.deepEqual(list.filter((c) => !ruled.has(c)), ['note_manor_mystery', 'note_ranger_apology']);
  });
});

describe('a cabinet takes each quest item unless a quest of it is open, and says why', () => {
  it('the Juju Trowel, a Hint and the Paperweight stay in the pack while Carry That Weight wants them', () => {
    const during = state({ active: { [Q1]: {} } });
    assert.deepEqual(refusal('juju_trowel', during), { reason: 'quest', msg: 'Carry That Weight needs the Juju Trowel in your pack.' });
    assert.deepEqual(refusal('note_hint', during), { reason: 'quest', msg: 'Carry That Weight needs the Secret Juju Hint in your pack.' });
    // Part II under way, offered or put off: Grandma reads the pack to know you brought it (juju-camp.js bumpGrandma).
    for (const s of [state({ active: { [Q2]: {} }, completed: [Q1] }), state({ completed: [Q1], offers: { declined: { [Q2]: 1 } } }), state({ completed: [Q1], offers: { offered: { [Q2]: 1 } } })]) {
      assert.deepEqual(refusal('juju_paperweight', s), { reason: 'quest', msg: 'Carry That Weight II needs the Ancestral Paperweight in your pack.' });
      assert.equal(refusal('juju_trowel', s)?.msg, 'Carry That Weight II needs the Juju Trowel in your pack.');
    }
  });

  it('once the chain is done every one of them goes in', () => {
    const done = state({ completed: [Q1, Q2] });
    for (const cls of ['juju_trowel', 'note_hint', 'juju_paperweight']) assert.equal(refusal(cls, done), null, cls);
  });

  it('a shiny object stays out only while Seeker of the Shiny is under way (its requirement counts the pack)', () => {
    assert.equal(refusal('small_worthless', state({ active: { [SEEKER]: {} } }))?.msg, 'Seeker of the Shiny needs the small shiny object with no intrinsic value in your pack.');
    assert.equal(refusal('small_worthless', state({ offers: { declined: { [SEEKER]: 1 } } })), null, 'offered or put off, it reads the pack again when accepted');
    assert.equal(refusal('small_worthless', state({ completed: [SEEKER] })), null);
  });

  it('what Glitch refused stays refused: contraband, elements, trophies, furniture, the Crafty Bot, and our no_drop keepsakes', () => {
    const free = state({ completed: [Q1, Q2] });
    for (const cls of ['contraband', 'element_red', 'trophy_gem', 'furniture_chair', 'npc_crafty_bot']) {
      assert.deepEqual(cabinetRefusal(cls, metaOf(cls, { questState: free })), { reason: 'cant', msg: STORAGE_TEXT.cantGoIn }, cls);
    }
    ensureItem('furniture_house_radio', { label: 'House Radio', tags: ['no_trade', 'no_drop'] });
    assert.equal(refusal('furniture_house_radio', free)?.reason, 'cant');
    assert.equal(refusal('apple', free), null);
  });

  it('a display box keeps its own rule: no quest item until its quest is done (#996)', () => {
    const src = readFileSync(join(root, 'public/js/features/home-storage-feature.js'), 'utf8');
    assert.match(src, /return \(meta\.blocked \|\| meta\.questItem\) && !displayQuestReward\(cls, engine\?\.questState\?\.completed\);/);
    assert.equal(metaOf('juju_trowel', { questState: state() }).questItem, true);
  });

  it('every way into a cabinet asks it (the window, a drag, the QA lever): cabinetPutFromPack -> accepts', () => {
    const src = readFileSync(join(root, 'public/js/features/home-storage-feature.js'), 'utf8');
    assert.match(src, /function accepts\(cls\) \{\n  const refused = cabinetRefusal\(cls, metaOf\(cls\), win\?\.cls\);\n  if \(refused\) return refused\.msg;/);
    assert.match(src, /const why = accepts\(cls\);\n  if \(why\) \{\n    win\.handle\.note\(why, true\);/);
    assert.equal(questHoldReason('apple', state({ active: { [Q1]: {} } })), '');
  });
});

describe('in and out of a cabinet, and the quests still complete', () => {
  before(async () => {
    resetContentCatalogs();
    await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
  });

  it('a quest item goes in and comes back out whole', () => {
    const slots = normalizeContents('bag_furniture_cabinet', []);
    for (const cls of ['juju_paperweight', 'juju_trowel', 'note_hint', 'small_worthless']) {
      assert.equal(refusal(cls, state({ completed: [Q1, Q2, SEEKER] })), null, cls);
      assert.equal(cabinetPut(slots, cls, 1, { max: 1 }), 1, cls);
    }
    assert.deepEqual(slots.filter(Boolean).map((s) => [s.classTsid, s.count]), [['juju_paperweight', 1], ['juju_trowel', 1], ['note_hint', 1], ['small_worthless', 1]]);
    assert.equal(cabinetTake(slots, 'juju_paperweight', 1).taken, 1);
    assert.equal(cabinetTake(slots, 'small_worthless', 1).taken, 1);
    assert.deepEqual(slots.filter(Boolean).map((s) => s.classTsid), ['juju_trowel', 'note_hint']);
  });

  it('Seeker of the Shiny completes: the cabinet refused the shinies, so the pack still has its 3', () => {
    const qs = createQuestState();
    const pc = { energy: 50, mood: 50, imagination: 0, xp: 0, currants: 0, giantFavor: {}, imaginationUpgrades: [] };
    const inv = {};
    const ctx = { inv, pc, addItem: (bag, id, n) => { bag[id] = (bag[id] || 0) + n; } };
    acceptOffer(qs, SEEKER, ctx);
    qs.active[SEEKER].progress['VERB:cheese_very_stinky:poke'] = 3; // three pokes of Very Stinky Cheese, three shinies found
    inv.small_worthless = 3;
    assert.ok(refusal('small_worthless', qs), 'the cabinet says no while it is under way');
    const sync = syncItemRequirements(qs, inv, ctx);
    assert.deepEqual(sync.completable.map((r) => r.classTsid), [SEEKER]);
    assert.equal(turnInQuest(qs, SEEKER, pc, ctx).ok, true);
    assert.equal(inv.small_worthless || 0, 0, 'remove: true takes them');
    assert.equal(refusal('small_worthless', qs), null, 'done: a cabinet takes the next ones');
  });

  it("Carry That Weight's Recover the Paperweight is met from the pack the cabinet left it in", () => {
    const qs = createQuestState();
    const pc = { energy: 50, mood: 50, imagination: 0, xp: 0, currants: 0, giantFavor: {}, imaginationUpgrades: [] };
    const inv = { juju_paperweight: 1 };
    qs.active[Q1] = { progress: { solve_clue: 3 } };
    assert.ok(refusal('juju_paperweight', qs));
    syncItemRequirements(qs, inv, { inv, pc });
    assert.equal(qs.active[Q1].progress.r358, 1);
  });
});

describe('online: the owner\'s cabinet is their own save\'s; the ledger counts only tradeable things', () => {
  it("LedgerMath::holdings is the same with the quest items in the pack or in a cabinet", { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
    const cabinet = (contents) => ({ decor: { storage: {}, placed: [{ id: 5, classTsid: 'bag_furniture_cabinet', contents }] } });
    const quest = [{ classTsid: 'juju_paperweight', count: 1 }, { classTsid: 'juju_trowel', count: 1 }, { classTsid: 'apple', count: 2 }];
    const save = (inCabinet) => ({
      inventory: inCabinet ? {} : { juju_paperweight: 1, juju_trowel: 1, apple: 2 },
      player: { currants: 0 },
      systems: { features: { homes: cabinet(inCabinet ? quest : []) } },
    });
    const run = (inCabinet) => {
      const entries = JSON.stringify({ playerState: JSON.stringify(save(inCabinet)) });
      const code = `foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\LedgerMath; use Groddle\\Minn\\Economy; echo json_encode(LedgerMath::holdings(json_decode(${JSON.stringify(entries)}, true), Economy::shared()));`;
      return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
    };
    assert.deepEqual(run(true).items, run(false).items, 'putting them away is no loss and taking them out no gain');
    assert.equal(run(true).items.apple, 2);
    assert.equal(run(true).items.juju_paperweight, undefined, 'untradeable: outside the ledger, so nothing takes it back');
  });

  it("a key-holder can't put one in someone else's cabinet (LedgerBoxes::cabinetMove: untradeable)", { skip: skipWithoutSite }, () => {
    const php = readFileSync(join(SITE_DIR, 'src/LedgerBoxes.php'), 'utf8');
    assert.match(php, /if \(!\$economy->tradeable\(\$class\) \|\| \$class === 'contraband' \|\| !isset\(\$pack\['classes'\]\[\$class\]\)/);
  });
});

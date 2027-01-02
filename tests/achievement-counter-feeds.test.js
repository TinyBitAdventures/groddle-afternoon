/**
 * Every badge counter Glitch watched is fed by something in the game (root R62; #859, #860).
 *
 * tools/achievements/counter-feeds.mjs walks every condition's counter key in the badge
 * catalog and finds what in the game increments it. A key nothing feeds can never move,
 * so its badges sit at 0 in the Achievements window for good. Before this lane six keys
 * were unfed: nodes_mined (Mined for ore), tool_units_repaired and cookingtools_repaired
 * (the Tinkertool badges), job_contributions (project phases, granted directly with no
 * progress), has_currants (Pennypincher, Moneybags, Lovable Skinflint) and time_played
 * (Major Player). The rest of the file checks each family's counter with Glitch's rule.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

import { counterFeedReport, DYNAMIC_FEEDS, UNFED, dynamicHolds } from '../tools/achievements/counter-feeds.mjs';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=bb1f539b';
import {
  applyAchievementProgress,
  browseAchievementLog,
  createAchievementState,
  currantsAchievementUpdates,
  getAchievementProgress,
  achievementConditionText,
  syncAchievementGroup,
  timePlayedCounter,
  toolRepairAchievementCounters,
  woodTreeCareBadge,
  worldVerbAchievementCounters,
} from '../public/js/achievements.js?v=2aa959e1';
import {
  createCultivationState,
  cultivate,
  depleteCultivation,
  restoreCultivation,
} from '../public/js/home-cultivation.js?v=4209c752';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const apply = (state, rows, pc = { level: 10 }) => rows.flatMap((r) => applyAchievementProgress(state, r.counter, r.amount, pc));
const progressOf = (state, id) => getAchievementProgress(state, id).conditions[0].current;

before(async () => {
  await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
});

describe('Wood Tree care counts for the tree badges (I1609, wood_tree.js 983 and 993)', () => {
  const care = (state, target, verb) => applyAchievementProgress(state, woodTreeCareBadge(target, verb), 1, { level: 10 });
  const wood = { classId: 'wood_tree', state: {} };
  const enchanted = { classId: 'wood_tree', state: { enchanted: true } };

  it('seven pets earn the first Tree Hugger badge and seven waterings the first Precipitator, Enchanted ones too', () => {
    const state = createAchievementState();
    for (let i = 0; i < 6; i += 1) care(state, i % 2 ? wood : enchanted, 'pet');
    assert.equal(progressOf(state, 'okbutneedsimprovement_tree_hugger'), 6);
    assert.ok(care(state, wood, 'pet').some((u) => u.classTsid === 'okbutneedsimprovement_tree_hugger' && u.unlocked));
    for (let i = 0; i < 7; i += 1) care(state, enchanted, 'water');
    assert.ok(state.unlocked.includes('novice_precipitator'));
    assert.equal(progressOf(state, 'amateur_bean_tree_fondler'), 0, 'only the tree badges, not one kind of tree');
  });

  it('names the class, and nothing else counts', () => {
    assert.equal(woodTreeCareBadge(wood, 'pet'), 'trants_petted:wood_tree');
    assert.equal(woodTreeCareBadge(enchanted, 'water'), 'trants_watered:wood_tree_enchanted');
    for (const [target, verb] of [[wood, 'harvest'], [{ classId: 'trant_bean' }, 'pet'], [{ classId: 'npc_piggy' }, 'pet'], [null, 'pet']]) assert.equal(woodTreeCareBadge(target, verb), null);
  });

  it('game.js counts it as badge progress only, so quests, Feats and hall goals still count wood_tree:<verb> once', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /const woodBadge = woodTreeCareBadge\(target, verbId\);\s*if \(woodBadge\) \{\s*announceAchievementUpdates\(applyAchievementProgressRaw\(achieveState, woodBadge, 1, pc\)\);\s*savePace\.request\(\);/);
    assert.equal(game.split('woodTreeCareBadge(').length, 2, 'one place counts it');
    // The badge events stay empty, so the plain wood_tree:pet game event is still sent.
    assert.deepEqual(worldVerbAchievementCounters('wood_tree', 'pet'), []);
  });
});

describe('every badge counter has a feed (R62)', () => {
  const rows = counterFeedReport({ root });

  it('each key is fed by the game, built from parts in a named file, or listed as unfed with a reason', () => {
    const missing = rows.filter((r) => r.feed === null).map((r) => `${r.key} (${r.badges.slice(0, 3).join(', ')})`);
    assert.deepEqual(missing, [], `badge counters nothing in the game increments:\n${missing.join('\n')}`);
  });

  it('the reported families are fed, not excused (#859 mining, #860 Tinkertool, projects, currants, time played)', () => {
    for (const key of ['nodes_mined', 'tool_units_repaired', 'cookingtools_repaired', 'job_contributions', 'has_currants', 'time_played', 'cultivation:times_restored']) {
      const row = rows.find((r) => r.key === key);
      assert.ok(row, key);
      assert.ok(row.feed === 'scan' || row.feed === 'dynamic', `${key} is ${row.feed}`);
    }
  });

  it('UNFED names only keys the game really leaves alone, and each says why', () => {
    for (const [key, why] of Object.entries(UNFED)) {
      const row = rows.find((r) => r.key === key);
      assert.ok(row, `${key} is not a catalog key any more`);
      assert.equal(row.feed, 'unfed', `${key} is fed now: take it off UNFED`);
      assert.ok(why.length > 10, key);
    }
  });

  it('every DYNAMIC_FEEDS file still holds the words that feed it', () => {
    for (const row of DYNAMIC_FEEDS) {
      const holds = dynamicHolds(row, root);
      if (holds === null) continue; // the server repo isn't here
      assert.equal(holds, true, `${row.file} lost ${row.mark}`);
    }
  });
});

describe('#859 Mined for ore: include/mining.js 355-356', () => {
  it('a swing that got ore counts nodes_mined:<rock type> once and rocks_mined by the chunks', () => {
    const rows = worldVerbAchievementCounters('rock_beryl_2', 'mine', { effects: { items: { beryl: 7 } } });
    assert.deepEqual(rows, [
      { counter: 'nodes_mined:beryl', amount: 1 },
      { counter: 'rocks_mined:beryl', amount: 7 },
    ]);
    assert.deepEqual(worldVerbAchievementCounters('rock_metal_1', 'mine', { effects: { items: { metal_rock: 3, gem_small_ruby: 1 } } })[0], { counter: 'nodes_mined:metal_rock', amount: 1 });
    assert.deepEqual(worldVerbAchievementCounters('rock_metal_1', 'talk_to', { effects: { items: {} } }), []);
    assert.deepEqual(worldVerbAchievementCounters('rock_metal_1', 'mine', { effects: { items: {} } }), []);
  });

  it('eleven swings make OK Hewer, and every swing shows on the Mined for ore rows', () => {
    const state = createAchievementState();
    for (let i = 0; i < 10; i += 1) apply(state, worldVerbAchievementCounters('rock_sparkly_1', 'mine', { effects: { items: { sparkly: 4 } } }));
    assert.equal(progressOf(state, 'ok_hewer'), 10);
    assert.equal(progressOf(state, 'creditable_delver'), 10);
    assert.equal(browseAchievementLog(state, { query: 'mined for ore' }).filter((r) => r.status === 'progress').length, 5);
    apply(state, worldVerbAchievementCounters('rock_dullite_1', 'mine', { effects: { items: { dullite: 5 } } }));
    assert.ok(state.unlocked.includes('ok_hewer'));
  });
});

describe('#860 Tinkertool badges: tinkertool.js onTick 423 and endRepair 362-365', () => {
  it('each repair tick counts tool_units_repaired by its repair per second', () => {
    assert.deepEqual(
      toolRepairAchievementCounters('pick', { ticks: 9, perTick: 6, full: false, startRemaining: 40, capacity: 100 }),
      [{ counter: 'tool_units_repaired:pick', amount: 54 }],
    );
  });

  it('a cooking tool repaired from half or less to full counts cookingtools_repaired', () => {
    const rows = toolRepairAchievementCounters('frying_pan', { ticks: 10, perTick: 6, full: true, startRemaining: 50, capacity: 100 });
    assert.deepEqual(rows, [
      { counter: 'tool_units_repaired:frying_pan', amount: 60 },
      { counter: 'cookingtools_repaired:frying_pan', amount: 1 },
    ]);
    // Over half worn left: no cooking count; a Pick is no cooking tool.
    assert.equal(toolRepairAchievementCounters('frying_pan', { ticks: 4, perTick: 6, full: true, startRemaining: 51, capacity: 100 }).length, 1);
    assert.equal(toolRepairAchievementCounters('pick', { ticks: 4, perTick: 6, full: true, startRemaining: 10, capacity: 100 }).length, 1);
    assert.equal(toolRepairAchievementCounters('frying_pan', { ticks: 4, perTick: 6, full: false, startRemaining: 10, capacity: 100 }).length, 1);
  });

  it('the rows move Executive Flunky, Tinkering Ops and Tinker Trainee, Kitchen Division', () => {
    const state = createAchievementState();
    apply(state, toolRepairAchievementCounters('knife_and_board', { ticks: 17, perTick: 3, full: true, startRemaining: 20, capacity: 100 }));
    assert.equal(progressOf(state, 'executive_flunky_tinkering_ops'), 51);
    assert.equal(progressOf(state, 'tinker_trainee_kitchen_division'), 1);
  });

  it('the game counts them where a repair finishes (game.js finishRepair)', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    const fn = game.slice(game.indexOf('function finishRepair'), game.indexOf('function beginToolRepair'));
    assert.match(fn, /toolRepairAchievementCounters\(classTsid, \{[\s\S]*?ticks: result\.plan\.ticks/);
  });
});

describe('#860 projects: Deeply Concerned Citizen and the phase badges show their count', () => {
  it('the phases already helped with show on every job_contributions badge, without granting', () => {
    const state = createAchievementState();
    const labels = Array.from({ length: 30 }, (_, i) => `job_${i}-street_phase`);
    syncAchievementGroup(state, 'job_contributions', labels);
    assert.equal(progressOf(state, 'deeply_concerned_citizen'), 30);
    assert.equal(progressOf(state, 'up_n_comer'), 30);
    assert.equal(progressOf(state, 'team_player'), 17);
    assert.equal(state.unlocked.length, 0, 'sync shows progress only');
    // A new phase counts once, and a repeat adds nothing.
    syncAchievementGroup(state, 'job_contributions', [...labels, 'job_99-x', 'job_99-x']);
    assert.equal(progressOf(state, 'deeply_concerned_citizen'), 31);
  });

  it('every phase credit and every street entry shows the count (street-jobs-feature creditPhase)', () => {
    const src = readFileSync(join(root, 'public/js/features/street-jobs-feature.js'), 'utf8');
    assert.match(src, /achievementGroup\?\.\('job_contributions', state\.phasesContributed/);
    assert.equal(src.match(/contributionBadgesReached\(/g).length, 1, 'one place grants the phase badges');
    assert.ok((src.match(/creditPhase\(engine, re[sc]\)/g) || []).length >= 4);
  });
});

describe('#860 currants: inc_stats.js stats_add_currants 813-836', () => {
  it('the rows show the currants held and the badge comes with a gain that reaches it', () => {
    const state = createAchievementState();
    const pc = { level: 10 };
    currantsAchievementUpdates(state, 1500, null, pc);
    assert.equal(progressOf(state, 'pennypincher'), 1500);
    assert.equal(progressOf(state, 'lovable_skinflint'), 1500);
    assert.equal(state.unlocked.length, 0);
    // Spending shows the lower balance.
    currantsAchievementUpdates(state, 900, 1500, pc);
    assert.equal(progressOf(state, 'pennypincher'), 900);
    const up = currantsAchievementUpdates(state, 2100, 900, pc);
    assert.deepEqual(up.filter((u) => u.unlocked).map((u) => u.classTsid), ['pennypincher']);
    assert.equal(progressOf(state, 'moneybags'), 2100);
  });

  it('holding enough without a gain grants nothing (Glitch checked on a gain)', () => {
    const state = createAchievementState();
    currantsAchievementUpdates(state, 6000, null, { level: 10 });
    assert.equal(state.unlocked.length, 0);
    assert.equal(progressOf(state, 'moneybags'), 5011);
    const up = currantsAchievementUpdates(state, 6001, 6000, { level: 10 });
    assert.deepEqual(up.filter((u) => u.unlocked).map((u) => u.classTsid).sort(), ['moneybags', 'pennypincher']);
  });

  it('the game looks at the currants held with its time played poll (game.js noteCurrantsBadges)', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /function noteCurrantsBadges\(\) \{[\s\S]*?currantsAchievementUpdates\(achieveState, held, currantsBadgeSeen, pc\)/);
    assert.match(game, /notePlayedTime\(\);\n\s*noteCurrantsBadges\(\);/);
    // #879: the first look runs as the game starts (beginGame), not at the first poll about 6 s in,
    // where it moved three badges into an open Achievements window's list.
    assert.match(game, /async function beginGame\(\) \{[\s\S]*?state\.started = true;\n(?:\s*\/\/.*\n)*\s*noteCurrantsBadges\(\);/);
  });

  it('the row reads Currants', () => {
    const state = createAchievementState();
    currantsAchievementUpdates(state, 1500, null, { level: 10 });
    const c = getAchievementProgress(state, 'pennypincher').conditions[0];
    assert.equal(achievementConditionText(c), 'Currants: 1,500 / 2,022');
  });
});

describe('#860 Major Player: player.js 269-276 time_played', () => {
  it('counts under time_played:<day> and eleven hours make Major Player', () => {
    assert.equal(timePlayedCounter(new Date(2026, 11, 1, 9, 0)), 'time_played:2026-12-1');
    const state = createAchievementState();
    applyAchievementProgress(state, timePlayedCounter(new Date(2026, 11, 1)), 3600 * 5, { level: 10 });
    assert.equal(progressOf(state, 'major_player'), 18000);
    const c = getAchievementProgress(state, 'major_player').conditions[0];
    assert.equal(achievementConditionText(c), 'Hours Played: 5 / 11');
    applyAchievementProgress(state, timePlayedCounter(new Date(2026, 11, 2)), 3600 * 6, { level: 10 });
    assert.ok(state.unlocked.includes('major_player'));
  });

  it('the game feeds it from the time played it already keeps (game.js notePlayedTime)', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    const fn = game.slice(game.indexOf('function notePlayedTime'), game.indexOf('async function maybeNewDay'));
    assert.match(fn, /timePlayedCounter\(/);
  });
});

describe('#860 restored the same cultivated item: quest.js doJobEffects 1890-1902', () => {
  const seed = () => {
    const state = createCultivationState({ yardRight: 4 });
    const made = cultivate(state, { level: 60, imagination: 1e9 }, 'proto_dirt_pile', 600, { now: 1, rng: () => 0 });
    assert.ok(made.ok, made.msg);
    return { state, id: made.item.id };
  };
  const cycle = (state, id, opts) => {
    depleteCultivation(state, id);
    return restoreCultivation(state, id, { rng: () => 0, ...opts });
  };

  it('a restore finished by someone else counts nothing, and the next one by you counts nothing either', () => {
    const { state, id } = seed();
    assert.equal(cycle(state, id).times, 0, 'the first restore sets you as its restorer');
    assert.equal(cycle(state, id, { byMe: false }).times, 0, 'a friend finished it');
    assert.equal(cycle(state, id).times, 0, 'you were not its last restorer');
    assert.equal(cycle(state, id).times, 4, 'you restored it last time too: 1 + (1.15 - 1) / .05');
  });

  it('the badge follows the best item across both yards, not their sum', () => {
    const front = seed();
    const back = seed();
    let gains = 0;
    for (let i = 0; i < 3; i += 1) gains += cycle(front.state, front.id).timesGain;
    assert.equal(gains, 3, 'front yard item restored three times: 2, then 3');
    const best = () => Math.max(front.state.timesRestored, back.state.timesRestored);
    for (let i = 0; i < 3; i += 1) gains += cycle(back.state, back.id, { timesBest: best() }).timesGain;
    assert.equal(gains, 3, 'a back-yard item restored as often adds nothing');
    gains += cycle(back.state, back.id, { timesBest: best() }).timesGain;
    assert.equal(gains, 4);
  });
});

describe('the Achievements window: a badge not started says so', () => {
  it('the filter Glitch never had a word for reads Not started (Austin, from #860)', () => {
    for (const page of ['public/play/index.html', 'public/play/online/index.html']) {
      const html = readFileSync(join(root, page), 'utf8');
      assert.match(html, /data-achieve-status="locked" aria-pressed="false">Not started</, page);
      assert.doesNotMatch(html, />Locked</, page);
    }
  });
});

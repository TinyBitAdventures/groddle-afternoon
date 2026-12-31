import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { GAME_DIR } from '../tools/repos.mjs';
import { loadContentCatalogsFromDir, getQuestCatalog, resetContentCatalogs } from '../public/js/content-catalogs.js?v=a98a51da';
import { playerVerbsMpFeature } from '../public/js/features/player-verbs-mp-feature.js?v=f5c539fc';
import { cubimalRaceFeature } from '../public/js/features/cubimal-race-feature.js?v=c1c64856';
import { cubimalBattleFeature } from '../public/js/features/cubimal-battle-feature.js?v=ac174fc0';
import { meditationFeature } from '../public/js/features/meditation-feature.js?v=a315f849';

const PUB = join(GAME_DIR, 'public');
const read = (rel) => readFileSync(join(PUB, rel), 'utf8');

describe('#2049: Blocks That Rock (play_musicblocks) matches req.name and run.progress[req.name]', () => {
  it('counts valid musicblock plays for fresh players, skips completed blocks and non-series blocks', async () => {
    resetContentCatalogs();
    await loadContentCatalogsFromDir(join(PUB, 'assets/content'));
    const q = getQuestCatalog().play_musicblocks;
    assert.ok(q && q.requirements.length === 25, 'play_musicblocks catalog loaded');
    assert.ok(q.requirements.some((r) => r.name === 'musicblock_b_brown_01_played' && !r.event), 'catalog uses r.name');

    const handlers = {};
    const client = {
      state: 'online',
      me: { id: 10 },
      on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
      send() { return true; },
    };
    const achieved = [];
    const questState = {
      active: { play_musicblocks: { progress: { musicblock_b_brown_02_played: 1 } } },
      completed: {},
      offers: { distinct: {}, failed: {} },
    };
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'HALLCLUB_697',
      pc: { name: 'CS', energy: 500, mood: 500, maxEnergy: 500, maxMood: 500, level: 30, currants: 1000, imagination: 0 },
      inv: {},
      questState,
      setData() {},
      toast() {},
      pushActivity() {},
      playSound() {},
      save() {},
      refreshPack() {},
      achievement(counter, amt) {
        achieved.push([counter, amt]);
        questState.active.play_musicblocks.progress[counter] = (questState.active.play_musicblocks.progress[counter] || 0) + amt;
      },
      query(hook) {
        if (hook === 'realtimeClient') return client;
        return null;
      },
    };
    playerVerbsMpFeature.init(engine);
    playerVerbsMpFeature.onTick?.(16, Date.now(), engine);
    const questCounters = () => achieved.filter(([c]) => c.startsWith('musicblock_') && c.endsWith('_played'));

    // 1. Valid uncompleted block for fresh player -> counts and consumes player 21.
    for (const fn of handlers['msg:verb_done'] || []) {
      fn({ status: 'ok', verb: 'play_for', to: { id: 21, name: 'Flask' }, block: 'musicblock_b_brown_01', ref: 'r1' });
    }
    assert.deepEqual(questCounters(), [['musicblock_b_brown_01_played', 1]]);
    assert.deepEqual(questState.offers.distinct.play_musicblocks.played_for, ['21']);

    // 2. Already-completed block (b_brown_02) for a fresh player (22) -> must NOT count or burn player 22!
    for (const fn of handlers['msg:verb_done'] || []) {
      fn({ status: 'ok', verb: 'play_for', to: { id: 22, name: 'Mogen' }, block: 'musicblock_b_brown_02', ref: 'r2' });
    }
    assert.equal(questCounters().length, 1);
    assert.ok(!questState.offers.distinct.play_musicblocks.played_for.includes('22'));

    // 3. Non-series block (musicblock_trumpets) for player 22 -> must NOT count or burn player 22!
    for (const fn of handlers['msg:verb_done'] || []) {
      fn({ status: 'ok', verb: 'play_for', to: { id: 22, name: 'Mogen' }, block: 'musicblock_trumpets', ref: 'r3' });
    }
    assert.equal(questCounters().length, 1);
    assert.ok(!questState.offers.distinct.play_musicblocks.played_for.includes('22'));

    // 4. Valid uncompleted block (b_brown_03) for player 22 -> counts now!
    for (const fn of handlers['msg:verb_done'] || []) {
      fn({ status: 'ok', verb: 'play_for', to: { id: 22, name: 'Mogen' }, block: 'musicblock_b_brown_03', ref: 'r4' });
    }
    assert.deepEqual(questCounters().at(-1), ['musicblock_b_brown_03_played', 1]);
    assert.deepEqual(questState.offers.distinct.play_musicblocks.played_for, ['21', '22']);
  });
});

describe('#2045: cubimal racing, battles, and meditation work in Group Hall rooms (sceneLeavesFree)', () => {
  it('cubimal-race, cubimal-battle, and meditation allow leave-free rooms like HALLCLUB_697', () => {
    assert.match(read('js/features/cubimal-race-feature.js'), /ignoreInstance: Boolean\(readVisitScene\(engine\.streetTsid\) \|\| engine\.sceneLeavesFree\?\.\(\)\)/);
    assert.match(read('js/features/cubimal-battle-feature.js'), /ignoreInstance: Boolean\(readVisitScene\(engine\.streetTsid\) \|\| engine\.sceneLeavesFree\?\.\(\)\)/);
    assert.match(read('js/features/meditation-feature.js'), /return Boolean\(readVisitScene\(engine\?\.streetTsid\) \|\| engine\?\.sceneLeavesFree\?\.\(\)\);/);
    assert.equal(typeof cubimalRaceFeature.runPackVerb, 'function');
    assert.equal(typeof cubimalBattleFeature.runPackVerb, 'function');
    assert.equal(typeof meditationFeature.packVerbs, 'function');
  });
});

describe('#1973: garden plots never open the full verb menu via recentInteractionTarget or touch hover', () => {
  it('guards rememberInteractionTarget, openMenuOrDoor, pointerover, and runHoverMove for garden plots', () => {
    const g = read('game.js');
    assert.match(g, /function rememberInteractionTarget\(target, \{ asked = false \} = \{\}\) \{\n\s+if \(!target\?\.sprite \|\| target\.sprite\.destroyed \|\| target\.classId === 'garden_plot'\) return;/);
    assert.match(g, /function openMenuOrDoor\(target\) \{\n\s+if \(target\?\.classId === 'garden_plot' && !features\.query\('homeEditMode', engine\)\)/);
    assert.match(g, /spr\.on\('pointerover', \(e\) => \{[\s\S]{0,220}if \(e\?\.pointerType === 'touch' && isGardenThing\(target\)\) return;/);
    assert.match(g, /if \(hit && !\(e\?\.pointerType === 'touch' && isGardenThing\(hit\)\)\) setHoverTarget\(hit, \{ pointer: true \}\);/);
  });
});

describe('#2055: shared patches, visited yards, and shared gardens guard in-flight RTT and refresh verb menus', () => {
  it('exports decorateVerbs + verbRefusedNow + refreshVerbMenu across all 3 features and keeps refreshVerbMenu focus on enabled rows', () => {
    const sp = read('js/features/shared-patches-feature.js');
    assert.match(sp, /decorateVerbs\(target, verbs, engine\)/);
    assert.match(sp, /pendingLandFor\(treeKey\)/);
    assert.match(sp, /engine\.refreshVerbMenu\?\.\(target\)/);

    const yv = read('js/features/yard-verbs-mp-feature.js');
    assert.match(yv, /verbRefusedNow\(target, verbId\)/);
    assert.match(yv, /session\?\.askingTarget\?\.\(target\)/);
    assert.match(yv, /engine\.refreshVerbMenu\?\.\(target\)/);

    const sg = read('js/features/shared-gardens-feature.js');
    assert.match(sg, /decorateVerbs\(target, verbs, engine\)/);
    assert.match(sg, /if \(rec\.target\) engine\.refreshVerbMenu\?\.\(rec\.target\)/);

    const g = read('game.js');
    assert.match(g, /rows\[at\]\.getAttribute\('aria-disabled'\) !== 'true' \? at : null/);
  });
});

describe('#2047: playing an emote while seated stands up cleanly and flushes the standing pose online', () => {
  it('stands from seat in playEmotion before setting emotion/anim and flushes move in realtime-feature emote', () => {
    const g = read('game.js');
    assert.match(
      g,
      /playEmotion\(emotion, delayMs = 0\) \{[\s\S]{0,260}if \(seat\.active\) standFromSeat\('walk'\);[\s\S]{0,160}player\.emotion = emotion;[\s\S]{0,160}setPlayerAnim\('idle'\);/
    );

    const rt = read('js/features/realtime-feature.js');
    assert.match(
      rt,
      /function emote\(e\) \{[\s\S]{0,220}const wasSeated = Boolean\(engine\.playerSeat\?\.\(\)\);[\s\S]{0,120}engine\.playEmotion\?\.\(e\);[\s\S]{0,220}client\.move\(poseOf\(engine\.player\), \{ force: true \}\);[\s\S]{0,80}client\.emote\(e\);/
    );
  });
});

describe('#2058: Levitation closes open phone bag tray / Buffs window like Spinach jump', () => {
  it('exposes engine.clearStreetForBuff and calls it on successful levitation', () => {
    const g = read('game.js');
    assert.match(g, /clearStreetForBuff: \(\) => \{ if \(TOUCH_PHONE\) clearStreetForBuff\(\); \},/);
    const med = read('js/features/meditation-feature.js');
    assert.match(med, /function levitate\(engine\) \{[\s\S]{0,240}state = out\.state;[\s\S]{0,160}engine\.clearStreetForBuff\?\.\(\);/);
  });
});

/**
 * Report #978: Glitch's level-up screen (LevelUpView) rebuilt, only for the level-up that lands on
 * level 60 (Austin 2026-12-04); every other level keeps the award card. And the solo preview link,
 * `/play/?autostart=1&levelpreview=<2-60>`, that shows the screen for a level with the rewards that
 * level pays, grants nothing and leaves the solo save untouched (a practice copy of it).
 *
 * The browser proof (the screens in Chrome, the save's bytes, reduced motion) is
 * tests/level-up-preview-sandbox.test.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import {
  LEVEL_PREVIEW_MAX,
  LEVEL_PREVIEW_MIN,
  LEVEL_SIXTY_SCREEN,
  levelPreviewPayload,
  levelSixtyChips,
  levelUpAwardPayload,
  levelUpScreenFor,
  readLevelPreview,
} from '../public/js/level-up-screen.js?v=998c40df';
import { currantRewardForLevel, favorRewardForLevel, reconcilePlayerProgression, XP_FOR_LEVEL } from '../public/js/progression.js?v=05ff0260';
import { awardButtonLabel } from '../public/js/screen-fx.js?v=60c71dd8';
import { levelSixtyLayout, wordCentre, WORD_SPOTS, SHELF_W } from '../public/js/ui/level-sixty.js?v=48d2e8a8';
import { LEVEL_UP_ART } from '../public/js/ui/level-up-art.js?v=481b1b02';
import { check as artCheck } from '../tools/level-up-art/build.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** A player one XP short of `level`, and what reconcilePlayerProgression answers when it lands. */
function landOn(level, from = level - 1) {
  const pc = { xp: XP_FOR_LEVEL[level - 2], level: from, energy: 10, mood: 10, energyMax: 100 };
  return reconcilePlayerProgression(pc);
}

describe('which level-up screen (#978)', () => {
  it('level 60 picks the rebuilt LevelUpView; 59 and below keep the award card', () => {
    assert.equal(levelUpScreenFor(60), LEVEL_SIXTY_SCREEN);
    for (const level of [2, 12, 30, 58, 59]) assert.equal(levelUpScreenFor(level), 'level', `level ${level}`);
  });

  it('a real level-up to 59 builds today\'s card word for word; to 60 the rebuilt screen', () => {
    const at59 = landOn(59);
    assert.deepEqual(levelUpAwardPayload(at59), {
      kind: 'level',
      title: 'Level 59',
      body: `Energy and mood completely refilled. You also received ${favorRewardForLevel(59)} favor with every Giant.`,
      subtitle: 'Onwards and upwards!',
    });
    assert.equal(levelUpAwardPayload(at59).screen, undefined, 'no screen: the award card');
    assert.equal(levelUpAwardPayload(at59).levelUp, undefined);
    const at60 = levelUpAwardPayload(landOn(60));
    assert.equal(at60.screen, LEVEL_SIXTY_SCREEN);
    assert.equal(at60.title, 'Level 60');
    assert.equal(at60.subtitle, undefined, 'no "Onwards and upwards!" line');
    assert.equal(at60.body, 'Energy and mood completely refilled. You also received 427,240 currants and 2539 favor with every Giant.');
    assert.deepEqual(at60.levelUp, { level: 60, favor: 2539, currants: 427240, refill: { energy: true, mood: true }, levelsGained: 1 });
    assert.equal(awardButtonLabel(at60), 'Sweet sweetness...');
  });

  it('the card\'s words are the ones updateHud wrote before (body, subtitle, a jump\'s count)', () => {
    const p = levelUpAwardPayload({ toLevel: 12, levelsGained: [12], currants: 2700, favor: 85, energyAdded: 4, moodAdded: 0 });
    assert.deepEqual(p, { kind: 'level', title: 'Level 12', body: 'Energy completely refilled. You also received 2,700 currants and 85 favor with every Giant.', subtitle: 'Onwards and upwards!' });
    const jump = levelUpAwardPayload({ toLevel: 9, levelsGained: [7, 8, 9], currants: 0, favor: 0, energyAdded: 0, moodAdded: 0 });
    assert.deepEqual(jump, { kind: 'level', title: 'Level 9', body: '', subtitle: '3 levels gained' });
  });

  it('a jump of several levels that ends on 60 shows the rebuilt screen with a "+3 levels" chip', () => {
    const p = levelUpAwardPayload(landOn(60, 57));
    assert.equal(p.screen, LEVEL_SIXTY_SCREEN);
    assert.equal(p.levelUp.levelsGained, 3);
    const chips = levelSixtyChips(p.levelUp);
    assert.deepEqual(chips.map((c) => [c.kind, c.text]), [['favor', '+2,539'], ['currants', '+427,240'], ['refill', 'Refilled'], ['levels', '+3 levels']]);
    assert.deepEqual(chips.find((c) => c.kind === 'refill').icons, ['energy', 'mood']);
    assert.equal(levelSixtyChips({ ...p.levelUp, levelsGained: 1 }).some((c) => c.kind === 'levels'), false);
  });

  it('updateHud builds its award with levelUpAwardPayload, and showAwardScreen draws levelSixty', () => {
    const game = read('public/game.js');
    const hud = game.slice(game.indexOf('function updateHud()'), game.indexOf("const streetEl = document.getElementById('street-name');"));
    assert.match(hud, /enqueueAward\(levelUpAwardPayload\(levelUpdate\)\)/);
    assert.doesNotMatch(hud, /Onwards and upwards!/, 'the card\'s words come from js/level-up-screen.js only');
    const fx = read('public/js/screen-fx.js');
    assert.match(fx, /payload\.screen === LEVEL_SIXTY_SCREEN && payload\.levelUp\) return showLevelSixtyScreen\(el, payload\)/);
    // It rides the same rules as every award screen: the hold, our button, the QA auto-close.
    assert.match(fx, /holdScreenUntilDismissed\(el, \{ button: view\.button, autoCloseMs: awardAutoCloseMs\(\) \}\)/);
  });
});

describe('the rebuilt screen fits phones (#978)', () => {
  const UI = 110;
  for (const [w, h] of [[402, 812], [812, 402], [1280, 720], [390, 664]]) {
    it(`${w}x${h}: the shelf scales down, the badge and the button stay on screen`, () => {
      const L = levelSixtyLayout(w, h, UI);
      assert.ok(L.s <= 1 && L.s > 0.3, `scale ${L.s}`);
      assert.ok(SHELF_W * L.s <= w, 'the shelf fits across');
      const badgeTop = L.top + 693 * L.s;
      assert.ok(badgeTop >= 0, `badge top ${badgeTop}`);
      assert.ok(L.uiTop + UI <= h, `button bottom ${L.uiTop + UI} <= ${h}`);
      for (let i = 0; i < WORD_SPOTS.length; i += 1) {
        const ww = 257 * L.s; // the widest word (great work!) at full pop
        const c = wordCentre(i, L, ww, w);
        assert.ok(c.x - ww * 0.62 >= 0 && c.x + ww * 0.62 <= w, `word ${i} stays across the screen at ${w}`);
        assert.ok(c.y > 0 && c.y < h, `word ${i} stays on screen`);
      }
    });
  }
  it('full size on a desktop: the shelf\'s bottom 141 px below the middle (LevelUpView draw/animate)', () => {
    const L = levelSixtyLayout(1280, 900, UI);
    assert.equal(L.s, 1);
    assert.equal(L.bottom, 900 / 2 + 141);
  });
});

describe('reduced motion (#978)', () => {
  it('the screen reads prefers-reduced-motion and then stands still: no drop, bounce, turn or pop', () => {
    const src = read('public/js/ui/level-sixty.js');
    assert.match(src, /prefers-reduced-motion: reduce/);
    const start = src.slice(src.indexOf('    start() {'), src.indexOf('    stop() {'));
    const still = start.slice(0, start.indexOf("root.dataset.started = 'true'"));
    assert.match(still, /if \(reduced\) \{/);
    assert.match(still, /return;\n\s*\}/, 'the reduced branch returns before any animation');
    assert.doesNotMatch(still, /\.animate\(|animate\(/, 'nothing animates when motion is reduced');
  });
});

describe('the art (#978)', () => {
  it('ships every piece from the client, sized, listed in the generated module', () => {
    assert.deepEqual(artCheck(), []);
    assert.equal(LEVEL_UP_ART.words.length, 12);
    assert.equal(LEVEL_UP_ART.badge.w / LEVEL_UP_ART.badge.scale, 235);
    assert.deepEqual([LEVEL_UP_ART.shelf.w, LEVEL_UP_ART.shelf.h], [440, 948]);
  });
});

describe('the preview link (#978)', () => {
  it('reads ?levelpreview=<2-60>; other levels are refused with a message; multiplayer refuses it', () => {
    assert.equal(readLevelPreview('?autostart=1'), null);
    assert.deepEqual(readLevelPreview('?autostart=1&levelpreview=12'), { level: 12 });
    assert.deepEqual(readLevelPreview('?levelpreview=60'), { level: 60 });
    assert.equal(LEVEL_PREVIEW_MIN, 2);
    assert.equal(LEVEL_PREVIEW_MAX, 60);
    for (const bad of ['1', '61', '0', '-3', 'abc', '', '12.5']) {
      assert.ok(readLevelPreview(`?levelpreview=${bad}`).refused, `refuses ${JSON.stringify(bad)}`);
    }
    assert.ok(readLevelPreview('?levelpreview=60', { mode: 'multiplayer' }).refused);
  });

  it('pays what that level really pays, computed as the game does', () => {
    for (const level of [2, 12, 26, 30, 59, 60]) {
      const p = levelPreviewPayload(level);
      assert.equal(p.preview, true);
      assert.equal(p.title, `Level ${level}`);
      const real = levelUpAwardPayload(landOn(level));
      assert.equal(p.body, real.body, `level ${level}: the same sentence a real level-up shows`);
      assert.equal(p.screen, real.screen);
    }
    assert.deepEqual(levelPreviewPayload(60).levelUp, { level: 60, favor: favorRewardForLevel(60), currants: currantRewardForLevel(60), refill: { energy: true, mood: true }, levelsGained: 1 });
    assert.equal(levelPreviewPayload(12).screen, undefined, 'level 12 previews the award card');
  });

  it('grants nothing: the preview only queues the screen (no progression, favor, currants or save)', () => {
    const game = read('public/game.js');
    const at = game.indexOf('const levelPreview = readLevelPreview(');
    assert.ok(at > 0, 'game.js reads the preview link');
    const block = game.slice(at, game.indexOf('\n  }\n', game.indexOf('levelPreview?.refused', at)) + 4);
    assert.match(block, /enqueueAward\(levelPreviewPayload\(levelPreview\.level\)\)/);
    assert.doesNotMatch(block, /reconcilePlayerProgression|creditGiantFavor|pc\.|saveGame|persist|grant/i);
    assert.match(block, /mode: GAME_MODE/, 'online play refuses it');
  });

  it('is a practice copy of the player\'s own save: reads through, writes never reach it', () => {
    const source = read('public/js/practice-mode.js');
    const store = (seed = {}) => {
      const m = new Map(Object.entries(seed));
      return {
        getItem: (k) => (m.has(k) ? m.get(k) : null),
        setItem: (k, v) => m.set(k, String(v)),
        removeItem: (k) => m.delete(k),
        key: (i) => [...m.keys()][i] ?? null,
        get length() { return m.size; },
        dump: () => Object.fromEntries(m),
      };
    };
    const real = store({ groddle_player_state_v1: '{"level":30}', 'groddle.avatar.appearance.v1': '{"look":1}', other: 'x' });
    const before = JSON.stringify(real.dump());
    const tab = store({ 'groddle-practice:preview:groddle_player_state_v1': '{"stale":1}', 'groddle-practice:keep': 'restoration' });
    const window = { location: { search: '?autostart=1&levelpreview=60' }, localStorage: real, sessionStorage: tab };
    const document = { documentElement: { dataset: {} }, body: null, getElementById: () => null, addEventListener() {} };
    vm.runInNewContext(source, { window, document, URLSearchParams });
    assert.equal(window.groddlePractice, true);
    const ls = window.localStorage;
    assert.equal(ls.getItem('groddle_player_state_v1'), '{"level":30}', 'opens on the player\'s own save (a stale preview copy is emptied)');
    ls.setItem('groddle_player_state_v1', '{"level":60}');
    ls.removeItem('other');
    ls.setItem('new', '1');
    assert.equal(ls.getItem('groddle_player_state_v1'), '{"level":60}');
    assert.equal(ls.getItem('other'), null);
    assert.equal(ls.length, 3);
    ls.clear();
    assert.equal(ls.length, 0);
    assert.equal(JSON.stringify(real.dump()), before, 'the real save is byte for byte the same');
    assert.equal(tab.getItem('groddle-practice:keep'), 'restoration', 'a /restoration/ practice copy is left alone');

    const online = { location: { search: '?levelpreview=60' }, localStorage: real, sessionStorage: store(), GRODDLE_MODE: 'multiplayer' };
    vm.runInNewContext(source, { window: online, document, URLSearchParams });
    assert.equal(online.groddlePractice, undefined, 'never on a multiplayer page');
  });
});

/**
 * Austin 2026-12-03 (Glitch's way): on the tutorial's new home street and on the practice street the bar
 * shows only the pack, energy and mood. Glitch's newxp_house_exterior.js hideUIOnLoad (36-41) and the
 * practice streets' (skill_quest.js, skillquest_*_v2.js 47-57) hid every part but pack, energy, mood and
 * the furniture bag (imagination and skill learning only after the intro). Before, both stages called
 * hud({}) and showed the whole bar, and every window's key worked there (#925's gate, game.js windowLocked).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tutorialWindowLocked } from '../public/js/newxp.js?v=6601f940';
import { ALWAYS_OPEN_WINDOWS } from '../public/js/window-gate.js?v=8a3ab784';
import { HOME_PRACTICE_HUD, __newxpTest, newxpFeature } from '../public/js/features/newxp-feature.js?v=f06eb47a';

const root = join(import.meta.dirname, '..');
const feature = readFileSync(join(root, 'public/js/features/newxp-feature.js'), 'utf8');
const gsjs = (f) => readFileSync(join(root, '..', 'glitch-GameServerJS', 'locations', f), 'utf8');

describe('the tutorial home street and practice street show only pack, energy and mood', () => {
  it('the house and practice stages hide the bar, not show it all', () => {
    assert.deepEqual({ ...HOME_PRACTICE_HUD }, { meta: true, actions: true, location: true, home: true });
    for (const stage of ['runHouse', 'runSkill']) {
      const body = feature.slice(feature.indexOf(`async function ${stage}(t) {`), feature.indexOf(`async function ${stage}(t) {`) + 200);
      assert.match(body, /hud\(HOME_PRACTICE_HUD\);/, stage);
    }
    assert.match(feature, /body\.nx-hide-location #street-nameplate/);
    assert.match(feature, /body\.nx-hide-home #homes-modes,body\.nx-hide-actions #pack-search-btn\{visibility:hidden\}/);
  });

  it('every window but the always-open ones is locked there; F still eats from the shown pack', () => {
    for (const id of ['map', 'skills', 'quests', 'upgrades', 'imagination', 'badges', 'make', 'camera', 'pack-search', 'street-map', 'player']) {
      assert.equal(tutorialWindowLocked(id, HOME_PRACTICE_HUD, ALWAYS_OPEN_WINDOWS), true, id);
    }
    for (const id of ALWAYS_OPEN_WINDOWS) assert.equal(tutorialWindowLocked(id, HOME_PRACTICE_HUD, ALWAYS_OPEN_WINDOWS), false, id);
    assert.equal(tutorialWindowLocked('eat', HOME_PRACTICE_HUD, ALWAYS_OPEN_WINDOWS), false);
  });

  it('the feature answers from the house and practice stages', () => {
    const was = __newxpTest.save;
    try {
      for (const stage of ['house', 'skill']) {
        __newxpTest.save = { ...was, status: 'active', stage };
        __newxpTest.hud(HOME_PRACTICE_HUD);
        assert.equal(newxpFeature.windowLocked('map'), true, stage);
        assert.equal(newxpFeature.windowLocked('quests'), true, stage);
        assert.equal(newxpFeature.windowLocked('settings'), null, stage);
        assert.equal(newxpFeature.windowLocked('eat'), null, stage);
      }
    } finally {
      __newxpTest.hud({});
      __newxpTest.save = was;
    }
  });

  it('Glitch kept only pack, energy and mood there (GSJS hideUIOnLoad)', { skip: (() => { try { gsjs('newxp_house_exterior.js'); return false; } catch { return 'no GameServerJS beside the repo'; } })() }, () => {
    for (const f of ['newxp_house_exterior.js', 'skill_quest.js', 'skillquest_ezc_v2.js', 'skillquest_lgt_v2.js', 'skillquest_ak_v2.js']) {
      const fn = gsjs(f).slice(gsjs(f).indexOf('function hideUIOnLoad'));
      const shown = [...fn.slice(0, fn.indexOf('return true;')).matchAll(/ui_component == '([a-z_]+)'\) return false/g)].map((m) => m[1]);
      for (const part of ['pack', 'energy', 'mood']) assert.ok(shown.includes(part), `${f}: ${part}`);
      for (const part of ['currants', 'current_location', 'imagination']) assert.ok(!shown.includes(part) || /has_done_intro/.test(fn), `${f}: ${part}`);
    }
  });
});

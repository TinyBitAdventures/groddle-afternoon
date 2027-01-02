/**
 * Gentle Island confusion (chat 2026-12-20, Austin: "a clear back to Gentle Island button"): while the
 * tutorial's way out of home leads back to the island, the Home window, the Map's home card and the home
 * marker say Return to Gentle Island (Glitch's iMG menu named the street in its tooltip, ImgMenuHome.as
 * 54-67), and arriving says how to go home again (newbie_island.js street4_check's iMG menu page).
 *
 * Run: node --test tests/island-way-back-label.test.js
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GENTLE_ISLAND, ISLAND_LEFT_RETURN, ISLAND_WAY, LINES, islandHomeReturn, islandWayBack } from '../public/js/newxp.js?v=da65876b';
import { __newxpTest, newxpFeature } from '../public/js/features/newxp-feature.js?v=775bc7be';
import { WAY_OUT_ISLAND, wayOutTarget } from '../public/js/features/homes-feature.js?v=1490434b';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
const ISLAND = { status: 'active', stage: 'island', island: 'go_home' };

describe('Return to Gentle Island', () => {
  afterEach(() => { __newxpTest.save = { status: 'off' }; });

  it('names the island while the tutorial leads home back to it, with the street as its tip', () => {
    const way = islandWayBack(ISLAND, GENTLE_ISLAND.progress_way, { label: 'Progress Way' });
    assert.equal(way.label, 'Return to Gentle Island');
    assert.equal(way.tip, 'Progress Way, Gentle Island');
    assert.match(way.arrived, /^Back on Gentle Island\. To go home again, press X and pick Home, or type \/home\.$/);
    assert.equal(islandWayBack(ISLAND, GENTLE_ISLAND.doonboggle_trail, { touch: true }).arrived, `${ISLAND_WAY.arrived} ${ISLAND_WAY.homeAgainTouch}`);
  });

  it('is plain Back to Ur once the island is left, with no tutorial, or out in Ur', () => {
    assert.equal(islandWayBack({ status: 'done', stage: 'done', island: 'exited' }, GENTLE_ISLAND.progress_way), null);
    assert.equal(islandWayBack({ status: 'off' }, GENTLE_ISLAND.progress_way), null);
    assert.equal(islandWayBack({ ...ISLAND, island: 'exited' }, GENTLE_ISLAND.progress_way), null);
    assert.equal(islandWayBack(ISLAND, 'LLI32G3NUTD100I'), null);
  });

  it('the feature answers game.js with the saved tutorial', () => {
    __newxpTest.save = { ...ISLAND };
    assert.equal(newxpFeature.homeIslandWay({ tsid: GENTLE_ISLAND.progress_way, label: 'Progress Way' })?.label, 'Return to Gentle Island');
    __newxpTest.save = { status: 'off' };
    assert.equal(newxpFeature.homeIslandWay({ tsid: GENTLE_ISLAND.progress_way }), null);
  });

  it('game.js uses it on the Home window, the Map home card, the marker and the arrival line', () => {
    assert.match(game, /data-home-action="return"\$\{islandWay \? ` title="\$\{escapeHtml\(islandWay\.tip\)\}"` : ''\}>\$\{islandWay \? islandWay\.label : 'Back to Ur'\}/);
    assert.match(game, /button\.textContent = atHome \? \(islandWay\?\.label \|\| 'Back to Ur'\)/);
    assert.match(game, /makeHomeReturnSprite\(homeIslandWay\(way\)\?\.label\)/);
    assert.match(game, /if \(islandWay\) toast\(islandWay\.arrived, 6000\);\n\s+else toast\('Back in Ur\.', 2200\);/);
  });

  it('the home street signpost names the island while home leads back to it', () => {
    assert.deepEqual(wayOutTarget({ label: 'Progress Way', hubName: 'Gentle Island', island: true }), { label: 'Return to Gentle Island', arm: 'Gentle Island', subtitle: 'Progress Way, Gentle Island' });
    assert.equal(WAY_OUT_ISLAND.label, ISLAND_WAY.label, 'one name for the way back');
    assert.equal(wayOutTarget({ label: 'Hechey Track', hubName: 'Groddle Forest' }).arm, 'Back to Ur');
    assert.match(game, /island: !reentrant && Boolean\(homeIslandWay\(\{ tsid: destTsid, label: destLabel \}\)\)/);
  });

  it('the map stays Gentle Island only at home during the island stage, keeping the way back', () => {
    const feat = readFileSync(new URL('../public/js/features/newxp-feature.js', import.meta.url), 'utf8');
    const rule = feat.split('\n').find((l) => l.startsWith('body.nx-island-world'));
    assert.ok(rule, 'a rule for home during the island stage');
    for (const part of ['.map-hub-picker', '.map-quest-teleport', '.map-feature-card:not(.nx-map-card)']) assert.ok(rule.includes(part), part);
    assert.ok(!rule.includes('.map-home-card'), 'the home card (Return to Gentle Island) stays');
    const views = feat.split('\n').find((l) => l.includes('.map-view-toggles'));
    for (const part of ['body.nx-island-map #map-panel .map-view-toggles', 'body.nx-island-map #map-panel .rf-head-btn', 'body.nx-island-world #map-panel .map-view-toggles', 'body.nx-island-world #map-panel .rf-head-btn']) assert.ok(views?.includes(part), part);
    assert.match(feat, /b\.toggle\('nx-island-world', !live && islandHeld\(\)\);/);
    assert.match(feat, /const islandHeld = \(\) => active\(\) && save\.stage === 'island' && save\.island !== 'exited';/);
    assert.match(feat, /classList\.remove\('nx-hide-map', 'nx-hide-currants', 'nx-island-map', 'nx-island-world'\)/, 'cleared when the tutorial ends');
  });

  it('once the island stage is over (skipped at home, or exited), home leads to Hechey Track, never the island', () => {
    const back = { tsid: GENTLE_ISLAND.surveyors_stroll };
    assert.equal(ISLAND_LEFT_RETURN, 'GLI2V0UN7RD1T2J');
    for (const save of [{ status: 'skipped' }, { status: 'done', stage: 'done', island: 'exited' }, { status: 'off' }, { status: 'active', stage: 'island', island: 'exited' }]) {
      assert.deepEqual(islandHomeReturn(save, back), { tsid: ISLAND_LEFT_RETURN }, JSON.stringify(save));
      assert.equal(islandHomeReturn(save, { tsid: 'GA5101HF7F429V' }), null, 'a street in Ur stays the way back');
      assert.equal(islandWayBack(save, ISLAND_LEFT_RETURN), null, 'and the button says Back to Ur');
    }
    // Still on the island stage: back where you left it on the island, else Progress Way.
    assert.equal(islandHomeReturn(ISLAND, back), null);
    assert.deepEqual(islandHomeReturn(ISLAND, { tsid: 'GA5101HF7F429V' }), { tsid: GENTLE_ISLAND.progress_way });
    const feat = readFileSync(new URL('../public/js/features/newxp-feature.js', import.meta.url), 'utf8');
    assert.match(feat, /\} else if \(engine\.homeOwned\?\.\(\)\) \{\n[^\n]*\n\s+await engine\.refreshHomeScene\?\.\(\);/, 'skipping at home redraws the signpost');
  });

  it('the rock points at the same button, and no line has a dash', () => {
    assert.match(LINES.whenReady, /use Return to Gentle Island to go back/);
    for (const text of [...Object.values(ISLAND_WAY), LINES.whenReady]) assert.doesNotMatch(text, /[—–]/);
  });
});

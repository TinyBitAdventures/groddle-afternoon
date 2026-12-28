/**
 * Regression checks for the Dec 27 post-v0.127.0 evening batch:
 *  - #1805: iPad (<=1100px) keeps .hud-favor visible in Modern UI top bar.
 *  - #1943: Take everything off also clears Lab coats / Made-for-you and map outfits.
 *  - #1944: Make panel computes maxMake live, binds input, and flushes deferred refresh on blur.
 *  - #1945: Hair supports "None" (completely bald), sticky Character builder header, scroll restore on Hair/Skin.
 *  - #1946: Saved Outfits render on wornLook and wearAt merges onto wornLook (preset drafts never overwrite saved face).
 *  - #1947: Carry That Weight dig spot clarifies using the Juju Trowel from your pack.
 *  - #1948: iPad (touch-tablet) shows Quests in the hamburger menu.
 *  - #1949: cameraTopSlack lifts Modern UI above y=0 on streets with high signposts (e.g. Semsan Simile).
 *  - #1950: Puzzles & quest instances provide placeReturnTo / homeReturnTo (and homeTripGate for active quest rooms).
 *  - #1952: Cloud Rings threads quoins through ring openings and draws split back+front rings for true pass-through.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NONE_TYPES } from '../public/js/avatar-tiles.js?v=0b399b65';
import { madeForYouFeature } from '../public/js/features/made-for-you-feature.js?v=0a464cd4';
import { puzzlesFeature } from '../public/js/features/puzzles-feature.js?v=1980e935';
import { questInstancesFeature } from '../public/js/features/quest-instances-feature.js?v=dab8be7e';
import { COLOUR_LEVEL_STREETS } from '../public/js/puzzle-triggers.js?v=7a6034de';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('#1805: Giant favor stays visible on iPads (<=1100px)', () => {
  it('style.css does not hide .top-bar .hud-favor in @media (max-width: 1100px)', () => {
    const css = read('public/style.css');
    const idx = css.indexOf('@media (max-width: 1100px)');
    const block = css.slice(idx, idx + 400);
    assert.doesNotMatch(block, /\.top-bar \.hud-favor/);
  });
});

describe('#1948: iPad hamburger menu includes Quests', () => {
  it('topbar.js keeps #menu-quest-btn visible on touch-tablet outside NewXP', () => {
    const src = read('public/js/ui/topbar.js');
    assert.match(src, /touch-tablet.*nx-hide-actions/);
    assert.match(src, /steps\.includes\(step\) \|\| \(tabletQuest && step === 'quest'\)/);
  });
});

describe('#1949: High signposts lift cameraTopSlack in Modern UI', () => {
  it('cameraTopSlack enables top HUD slack for high signposts on tablets and desktop', () => {
    const game = read('public/game.js');
    const start = game.indexOf('function cameraTopSlack()');
    const body = game.slice(start, start + 900);
    assert.match(body, /hasHighSign = !phoneUpright && \(signViewsHere\(\) \|\| \[\]\)\.some\(\(v\) => v && !v\.destroyed && Number\(v\.y\) < 300\)/);
  });
});

describe('#1943 & #1946: Lab coat Take everything off + Saved Outfits wornLook isolation', () => {
  it('madeForYouFeature exposes madeForYouWorn and madeForYouTakeOff', () => {
    assert.equal(typeof madeForYouFeature.madeForYouWorn, 'function');
    assert.equal(typeof madeForYouFeature.madeForYouTakeOff, 'function');
  });

  it('clothing-sets-feature checks madeForYouWorn/wornOutfit in takeOffAll and isolates Saved Outfits to wornLook', () => {
    const src = read('public/js/features/clothing-sets-feature.js');
    assert.match(src, /function hasClothesOn\(/);
    assert.match(src, /engine\?\.query\?\.\('madeForYouWorn'\)/);
    assert.match(src, /engine\.query\?\.\('madeForYouTakeOff', engine\)/);
    assert.match(src, /const previewBase = engine\?\.wornLook \|\| base;/);
    assert.match(src, /const baseLook = engine\?\.wornLook \|\| activeVector\(engine\);/);
  });
});

describe('#1945: Bald hair (None) and Character builder top-clip / scroll fixes', () => {
  it('NONE_TYPES includes hair so completely bald is selectable', () => {
    assert.ok(NONE_TYPES.includes('hair'));
  });

  it('Character builder pins header, resets scroll on open, and preserves scroll on hair/skin', () => {
    const css = read('public/style.css');
    assert.match(css, /:root:not\(\.touch-phone\)\[data-ui="modern"\] #avatar-panel \.glitch-modal-head \{\s*position: sticky;/);
    const game = read('public/game.js');
    const openIdx = game.indexOf('function openAvatarPanel()');
    assert.match(game.slice(openIdx, openIdx + 700), /card\.scrollTop = 0/);
    const paneIdx = game.indexOf("if (tab === 'skin' || tab === 'hair')");
    assert.match(game.slice(paneIdx, paneIdx + 2800), /box\.scrollTop = keepScroll;\s*return;/);
    const tiles = read('public/js/avatar-tiles.js');
    assert.match(tiles, /t\.focus\(\{ preventScroll: true \}\)/);
  });
});

describe('#1944: Make panel live maxMake and mobile input/blur handling', () => {
  it('renderMakePanel computes calcMaxMake live, listens to input, and flushes refresh on blur', () => {
    const game = read('public/game.js');
    const idx = game.indexOf('const calcMaxMake = () =>');
    assert.ok(idx > 0, 'calcMaxMake helper exists');
    const body = game.slice(idx, idx + 12000);
    assert.match(body, /applyQty\(calcMaxMake\(\)\.max \|\| 1\)/);
    assert.match(body, /qtyInput\?\.addEventListener\('input'/);
    assert.match(body, /qtyInput\?\.addEventListener\('blur'/);
    assert.match(body, /makeCountFits\(makeQty, calcMaxMake\(\)\.max\)/);
  });
});

describe('#1946: Looks (except Default) and Costumes apply clothing only, preserving face, hair, and skin', () => {
  it('renderAvatarBuilder routes non-Default Looks and Costumes through applyClothing', () => {
    const game = read('public/game.js');
    const idx = game.indexOf('function renderAvatarBuilder()');
    const slice = game.slice(idx, idx + 1100);
    assert.match(slice, /const keepFace = p\.group === 'costumes' \|\| \(\(!p\.group \|\| p\.group === 'looks'\) && p\.id !== 'vector'\);/);
    assert.match(slice, /applyClothing\(playerAppearance\.vector, p\.appearance\.vector\)/);
  });
});

describe('#1947: Carry That Weight Juju Trowel dig spot hint', () => {
  it('juju-camp onTick reminds players to use their Juju Trowel from their pack', () => {
    const src = read('public/js/quest-rooms/juju-camp.js');
    assert.match(src, /Use your Juju Trowel from your pack to dig here\./);
    assert.match(src, /you need your Juju Trowel in your pack\./);
  });
});

describe('#1950: Teleport Home from puzzles/quest rooms never records puzzle as return location', () => {
  it('puzzlesFeature.placeReturnTo and homeReturnTo return the safe Ur street for colour levels', () => {
    const puzzleTsid = COLOUR_LEVEL_STREETS[0];
    const safeUr = { tsid: 'GLI2V0UN7RD1T2J', x: 120, y: 850 };
    const engine = {
      streetTsid: puzzleTsid,
      street: { label: 'Colour Level' },
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
      streetExists: () => true,
      query: (name) => (name === 'safeWayOut' ? safeUr : null),
    };
    const placeBack = puzzlesFeature.placeReturnTo(engine);
    assert.equal(placeBack?.tsid, safeUr.tsid);
    const healed = puzzlesFeature.homeReturnTo({ tsid: puzzleTsid, x: 50, y: 50 }, engine);
    assert.equal(healed?.tsid, safeUr.tsid);
    assert.equal(puzzlesFeature.homeReturnTo(safeUr, engine), null);
  });

  it('questInstancesFeature exposes homeTripGate, placeReturnTo, and homeReturnTo', () => {
    assert.equal(typeof questInstancesFeature.homeTripGate, 'function');
    assert.equal(typeof questInstancesFeature.placeReturnTo, 'function');
    assert.equal(typeof questInstancesFeature.homeReturnTo, 'function');
  });
});

describe('#1952: Cloud Rings aligned quoin path and pass-through front/back ring layers', () => {
  it('game.js threads cloudRingPickupPoints through CLOUD_RING_POSITIONS and mounts masked front rims at zIndex 60', () => {
    const game = read('public/game.js');
    assert.match(game, /const CLOUD_RING_POSITIONS = Object\.freeze\(/);
    const pickIdx = game.indexOf('function cloudRingPickupPoints(course)');
    assert.match(game.slice(pickIdx, pickIdx + 1200), /cloudRingOpening\(rx, ry\)/);
    const spawnIdx = game.indexOf('function spawnCloudRing(course, index)');
    const spawnBody = game.slice(spawnIdx, spawnIdx + 1800);
    assert.match(spawnBody, /const root = makeHalf\(12\)/);
    assert.match(spawnBody, /const front = makeHalf\(60\)/);
    assert.match(spawnBody, /front\.mask = frontMask/);
    const passIdx = game.indexOf('function passParadiseRingEntry(entry)');
    assert.match(game.slice(passIdx, passIdx + 600), /entry\.front\?\._cloudHoop/);
  });
});

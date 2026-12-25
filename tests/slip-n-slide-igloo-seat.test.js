/**
 * Slip 'N Slide (Austin 2026-12-13, live v0.107.0): the way out was a drawn arch with a down arrow and
 * WAY HOME over it, which read as "fall in to leave", and the log cabins floated over the slopes.
 * Glitch's way out was the igloo's tunnel door at the street's edge (every full-street snap, run
 * 2_VoDg2icFw), entered as any door was: in reach it glowed (DoorView.as 118-147), Enter or a click
 * took it (TSFrontController.as 3600-3607), never a touch, and no arrow was drawn over it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  PARADISE_COURSES,
  PARADISE_EXIT_ART,
  SLIP_N_SLIDE_IGLOO,
  SLIP_N_SLIDE_LANDMARKS,
  SLIP_SEAT_SINK,
  slipLandmarkGroundY,
  slipTerrainY,
} from '../public/js/paradise-flight.js?v=6ef39483';
import { GLITCH_ONE_CLICK_DOORS } from '../public/js/world-context-menu.js?v=6e0061cb';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../public');
const game = () => readFileSync(join(ROOT, 'game.js'), 'utf8');
const fnBody = (src, name) => {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} exists`);
  const next = src.indexOf('\nfunction ', start + 10);
  const nextAsync = src.indexOf('\nasync function ', start + 10);
  const end = [next, nextAsync].filter((n) => n > 0).reduce((a, b) => Math.min(a, b), src.length);
  return src.slice(start, end);
};

/** The hill's own z (buildSlipBackground terrain.zIndex): landmarks above it are drawn in front. */
const hillZ = () => Number(/terrain\.zIndex = (-?\d+);/.exec(fnBody(game(), 'buildSlipBackground'))[1]);

/** Over a landmark's foot: the most it floats over the snow, and how deep its lowest-ground end sits. */
function footFit(spec) {
  const y = slipLandmarkGroundY(spec);
  const width = spec.width ?? spec.w;
  const left = spec.x - width / 2 + width * spec.foot[0];
  const right = spec.x - width / 2 + width * spec.foot[1];
  let float = -Infinity;
  let lowestGround = -Infinity;
  for (let at = left; at <= right; at += 1) {
    const ground = slipTerrainY(at);
    float = Math.max(float, ground - y);
    lowestGround = Math.max(lowestGround, ground);
  }
  return { float, sunk: y - lowestGround };
}

describe("Slip 'N Slide's way out is the igloo door, taken as Glitch's doors were", () => {
  it('is the igloo at the right edge, the tunnel its door, with no arrow and no WAY HOME sign', () => {
    const art = PARADISE_EXIT_ART.slip_n_slide;
    assert.equal(art, SLIP_N_SLIDE_IGLOO);
    assert.equal(art.kind, 'igloo');
    assert.ok(existsSync(join(ROOT, `assets/decos/groddle/${art.sprite}.webp`)), 'Tiny Speck\'s igloo deco ships');
    // The snaps: the tunnel's left edge near 3497, the body past the street's edge.
    const exit = PARADISE_COURSES.slip_n_slide.exit;
    const iglooLeft = exit.x - art.tunnelX * art.w;
    assert.ok(Math.abs(iglooLeft - 3497) <= 10, `tunnel's left edge at ${iglooLeft}`);
    assert.ok(iglooLeft + art.w > PARADISE_COURSES.slip_n_slide.width, 'the street\'s edge cuts the igloo');
    assert.ok(exit.x < PARADISE_COURSES.slip_n_slide.width - 34, 'the avatar can reach the door');
    const src = game();
    const spawn = fnBody(src, 'spawnParadiseExit');
    assert.match(spawn, /art\?\.kind === 'igloo'/);
    assert.match(spawn, /root\._worldHitW = art\.door\.w;/, 'the door box is the tunnel, not the whole igloo');
    // The drawn arch is only for courses with no way out of their own, and draws no arrow on any.
    assert.match(spawn, /if \(!art\) paradiseExitArch\(course, root\);/);
    assert.doesNotMatch(fnBody(src, 'paradiseExitArch'), /↓|arrow/);
    assert.doesNotMatch(src, /paradiseExit\.arrow/);
  });

  it('is taken by Enter or a click, never by walking or falling into it', () => {
    assert.equal(GLITCH_ONE_CLICK_DOORS.paradise_exit, 'leave');
    const src = game();
    assert.match(src, /if \(target\?\.classId === 'paradise_exit' && verbId === 'leave'\) \{\n\s+leaveParadiseAtExit\(\);/);
    // The course tick takes the exit only for the autoplay, as a click would.
    const tick = fnBody(src, 'updateParadiseFlight');
    const takes = tick.match(/leaveParadiseAtExit\(\)/g) || [];
    assert.equal(takes.length, 1);
    assert.match(tick, /if \(!ring && !pickup && leaveParadiseAtExit\(\)\) return;/);
  });

  it('#1323: places a contrasting dark CC0 wooden door in the igloo mouth and a Back to Ur signpost beside it', () => {
    const art = PARADISE_EXIT_ART.slip_n_slide;
    const exit = PARADISE_COURSES.slip_n_slide.exit;
    assert.equal(art.door.sprite, 'door_asset_apartment_hall_right');
    assert.ok(existsSync(join(ROOT, `assets/decos/groddle/${art.door.sprite}.webp`)), 'dark wooden door CC0 deco ships');
    // The door fits cleanly inside the igloo tunnel mouth (cavity x 9..66, y 215..308 at 290x319).
    const doorCenterInIglooX = art.w / 2 + art.door.offsetX;
    assert.ok(doorCenterInIglooX - art.door.artW / 2 >= 8, 'door left stays inside tunnel arch');
    assert.ok(doorCenterInIglooX + art.door.artW / 2 <= 70, 'door right stays inside tunnel arch');
    assert.ok(art.door.artH >= 90 && art.door.artH <= 115, 'door height fills the tunnel arch cleanly');
    assert.ok(art.door.offsetY <= 0 && art.door.offsetY >= -12, 'door bottom meets the tunnel floor');
    // The Back to Ur signpost stands between the snow castle and the igloo, pointing right at the door.
    assert.equal(art.sign.arm, 'Back to Ur');
    assert.doesNotMatch(art.sign.arm, /[—–]/, 'no em-dash or en-dash in player copy');
    const castle = SLIP_N_SLIDE_LANDMARKS.find((l) => l.id === 'way-home-castle');
    const castleRight = castle.x + castle.width / 2;
    const iglooLeft = exit.x - art.tunnelX * art.w;
    const signX = exit.x + art.sign.offsetX;
    assert.ok(signX > castleRight + 10 && signX < iglooLeft - 5, `signpost at ${signX} stands between castle (${castleRight}) and igloo (${iglooLeft})`);
    const src = game();
    const preload = fnBody(src, 'loadParadiseVisualAssets');
    assert.match(preload, /PARADISE_EXIT_ART\.slip_n_slide\.door\?\.sprite/, 'preloads the dark wooden door');
    assert.match(preload, /loadSignpostTextures\(PIXI\)/, 'preloads signpost textures');
    const spawn = fnBody(src, 'spawnParadiseExit');
    assert.match(spawn, /door\.label = 'paradise-exit-igloo-door';/);
    assert.match(spawn, /oneArmSignpost\(PIXI, art\.sign\.arm, \{ left: false \}\)/);
    assert.match(spawn, /label: art\?\.kind === 'signpost' \? art\.arm : art\?\.sign\?\.arm \|\| 'Exit'/);
  });

  it('#1323: guards texture sizing with isLoaded/onLoaded in spawnParadiseExit for both door and igloo', () => {
    const src = game();
    const spawn = fnBody(src, 'spawnParadiseExit');
    assert.match(spawn, /if \(isLoaded\(texture\.source\)\) applySize\(\);\n\s+else onLoaded\(texture\.source, applySize, \{ owner: sprite \}\);/);
    // Neither door nor igloo sets sprite.width directly outside sizeExitSprite.
    assert.doesNotMatch(spawn, /\b(?:door|igloo)\.width\s*=/, 'sizing only happens inside the guarded helper');
    // Both art.kind === 'door' (Starlit Night) and art.kind === 'igloo' (igloo + inner door) route through sizeExitSprite.
    const calls = spawn.match(/sizeExitSprite\(/g) || [];
    assert.equal(calls.length, 3, 'door, igloo, and igloo inner door all use the onLoaded sizing guard');
    // Behavioral check on the sizing helper contract: unloaded sprite stays untouched until onLoaded fires, then updates size and hit box.
    const callbacks = [];
    const loadedSources = new Set();
    const isLoaded = (source) => loadedSources.has(source);
    const onLoaded = (source, fn, opts) => callbacks.push({ source, fn, opts });
    const sizeExitSprite = (sprite, texture, w, h, after) => {
      const applySize = () => {
        sprite.width = w;
        sprite.height = h;
        after?.();
      };
      if (isLoaded(texture.source)) applySize();
      else onLoaded(texture.source, applySize, { owner: sprite });
    };
    const root = { _worldHitW: 0, _worldHitH: 0 };
    const sprite = { width: 1, height: 1 };
    const tex = { source: { id: 'igloo-door' } };
    const syncHit = () => {
      root._worldHitW = SLIP_N_SLIDE_IGLOO.door.w;
      root._worldHitH = SLIP_N_SLIDE_IGLOO.door.h;
    };
    syncHit();
    sizeExitSprite(sprite, tex, SLIP_N_SLIDE_IGLOO.door.artW, SLIP_N_SLIDE_IGLOO.door.artH, syncHit);
    assert.deepEqual([sprite.width, sprite.height], [1, 1], 'does not scale a 1x1 unloaded texture');
    assert.deepEqual([root._worldHitW, root._worldHitH], [100, 140], 'hit box is valid before load');
    assert.equal(callbacks.length, 1);
    assert.equal(callbacks[0].opts.owner, sprite);
    loadedSources.add(tex.source);
    root._worldHitW = 0;
    root._worldHitH = 0;
    callbacks[0].fn();
    assert.deepEqual([sprite.width, sprite.height], [SLIP_N_SLIDE_IGLOO.door.artW, SLIP_N_SLIDE_IGLOO.door.artH], 'sizes once loaded');
    assert.deepEqual([root._worldHitW, root._worldHitH], [100, 140], 'refreshes hit box once loaded');
  });
});

describe("Slip 'N Slide's houses stand on the snow", () => {
  const N = SLIP_SEAT_SINK + 2;
  it(`every landmark drawn in front of the hill touches it within ${N} px and floats nowhere`, () => {
    const front = SLIP_N_SLIDE_LANDMARKS.filter((l) => l.z > hillZ());
    assert.deepEqual(front.map((l) => l.id), ['welcome-snowman', 'first-cabin', 'second-cabin', 'way-home-castle']);
    for (const spec of front) {
      assert.ok(Array.isArray(spec.foot), `${spec.id} has a measured foot`);
      const { float, sunk } = footFit(spec);
      assert.ok(float <= 0, `${spec.id} floats ${float.toFixed(1)} px over the snow`);
      // The castle keeps its buried skirt (groundOffset 18); the rest stand on the line.
      if (!spec.groundOffset) assert.ok(sunk <= N, `${spec.id} sits ${sunk.toFixed(1)} px into the hill`);
    }
    const iglooX = PARADISE_COURSES.slip_n_slide.exit.x + (0.5 - SLIP_N_SLIDE_IGLOO.tunnelX) * SLIP_N_SLIDE_IGLOO.w;
    const igloo = footFit({ ...SLIP_N_SLIDE_IGLOO, x: iglooX });
    assert.ok(igloo.float <= 0 && igloo.sunk <= N, `the igloo floats ${igloo.float.toFixed(1)}, sits ${igloo.sunk.toFixed(1)}`);
  });

  it('the cabins no longer float as they did by their middles (46 and 33 px)', () => {
    for (const id of ['first-cabin', 'second-cabin', 'welcome-snowman']) {
      const spec = SLIP_N_SLIDE_LANDMARKS.find((l) => l.id === id);
      assert.ok(slipLandmarkGroundY(spec) > slipTerrainY(spec.x) + 20, `${id} moved down onto the downhill snow`);
    }
    assert.match(fnBody(game(), 'addSlipRecoveredDeco'), /sprite\.position\.set\(spec\.x, slipLandmarkGroundY\(spec\)\);/);
  });
});

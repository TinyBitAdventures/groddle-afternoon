/**
 * Regression checks for the post-v0.127.0 batch:
 *  - #1937: Make result stays open with Enter guard, and Escape closes panels before snapping the bag shut.
 *  - #1939: Key revocation is silent (no toast on !msg.on), and server guards single-treehouse/estate revokes.
 *  - #1941: Tower exterior mounts smoke on a sibling layer and pins explicit world hit bounds.
 *  - #1942: Lying down enters doze_lie_* when AFK, and active lie/sit verb says "Turn around".
 *  - W185: Key Ring graduated for everyone (no Lab Beta badge, v1->v2 one-time initial sweep).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SERVER_DIR, skipWithoutServer } from '../tools/repos.mjs';
import { seatedPoseFor } from '../public/js/avatar-anims.js?v=6f84ecbc';
import { lyingPose, restKind } from '../public/js/sit-lie.js?v=4f7c842d';
import { dressTower, homeFrontsState, resetHomeFrontsForTests, setHomeStreetOwner, tickHomeFronts } from '../public/js/home-front.js?v=af382e1a';
import { composeTower } from '../public/js/home-tower.js?v=435573f9';
import { keyRingFeature } from '../public/js/features/key-ring-feature.js?v=0b5e4878';
import { TESTER_LAB_PROTOTYPES } from '../public/js/tester-lab.js?v=64b7fbce';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('#1937: Make panel focus/Enter guard and Escape ordering', () => {
  const game = read('public/game.js');

  it('finishMakeCraft shows the result card before updateHud refreshes pack panels', () => {
    const start = game.indexOf('function finishMakeCraft(');
    const body = game.slice(start, start + 6000);
    const showAt = body.indexOf('showMakeResult(');
    const hudAt = body.indexOf('updateHud();');
    assert.ok(showAt > 0 && hudAt > 0 && showAt < hudAt, 'showMakeResult must run before updateHud');
  });

  it('showMakeResult marks Make More with data-enter-choice and arms the Enter guard', () => {
    const start = game.indexOf('function showMakeResult(');
    const body = game.slice(start, start + 6000);
    assert.match(body, /data-mr-more data-enter-choice/);
    assert.match(body, /armEnterCard\(makePanelEl\)/);
  });

  it('Escape closes open modal panels before closing the pack bag unless focus is in the bag', () => {
    const idx = game.indexOf('const focusInPack =');
    assert.ok(idx > 0, 'focusInPack guard present in global Escape handler');
    const block = game.slice(idx, idx + 3000);
    assert.match(block, /document\.activeElement\?\.closest\?\.\('#pack-bar, #pack-bag'\)/);
    assert.match(block, /if \(focusInPack && closePackTray/);
    assert.match(block, /if \(!hadPanelOpen\) closePackTray/);
  });
});

describe('#1939: silent key revocation and legacy pass guard', () => {
  it('neighbours-mp-feature does not show keyTaken toast when a key is revoked', () => {
    const src = read('public/js/features/neighbours-mp-feature.js');
    const idx = src.indexOf("client.on('home_key'");
    const block = src.slice(idx, idx + 900);
    assert.doesNotMatch(block, /keyTaken/);
  });

  it('homes.go ignores single-treehouse/estate revokes on legacy nil-keys passes', { skip: skipWithoutServer }, () => {
    const src = readFileSync(join(SERVER_DIR, 'homes.go'), 'utf8');
    assert.match(src, /case !on && one && at != placeHouse && at != placeApartment:/);
  });
});

describe('#1941: Tower exterior smoke mounts on sibling layer with pinned bounds', () => {
  class Node {
    constructor() { Object.assign(this, { children: [], x: 0, y: 0, alpha: 1, visible: true, parent: null, destroyed: false, rotation: 0, zIndex: 0, width: 0, height: 0 }); }
    addChild(...c) { for (const n of c) { n.parent = this; this.children.push(n); } return c[0]; }
    removeChild(n) { this.children = this.children.filter((c) => c !== n); n.parent = null; }
    destroy() { this.destroyed = true; this.children.forEach((c) => c.destroy?.()); }
    getBounds() { return { minX: 0, minY: 0, maxX: 200, maxY: 300 }; }
  }
  const point = () => ({ set(x, y = x) { this.x = x; this.y = y; } });
  const PIXI = {
    Container: Node,
    Sprite: class extends Node { constructor(t) { super(); this.texture = t; this.anchor = point(); } },
    Graphics: class extends Node { constructor() { super(); this.pivot = point(); this.scale = point(); this.position = point(); } poly() { return this; } fill() { return this; } },
    Texture: { WHITE: { id: 'white' }, from: () => ({ id: 'canvas' }) },
  };

  it('dressTower with place.host puts smoke in a sibling container so box bounds never grow', () => {
    resetHomeFrontsForTests();
    setHomeStreetOwner(0);
    const layer = new Node();
    const box = layer.addChild(new Node());
    box.x = 400;
    box.y = 500;
    const ops = composeTower('base', 0, { floor_top: 3 }, true);
    const f = dressTower(PIXI, box, ops, { host: layer, x: box.x, y: box.y, zIndex: 1 });
    assert.ok(f, 'chimneyed tower gets a front');
    assert.equal(box.children.length, 0, 'smoke container is NOT a child of box');
    assert.equal(layer.children.length, 2, 'smoke container is mounted as a sibling on host');
    tickHomeFronts(1000, { renderer: { screen: { width: 800, height: 600 } } }, { hidden: false });
    box.destroy();
    tickHomeFronts(1500, { renderer: { screen: { width: 800, height: 600 } } }, { hidden: false });
    assert.equal(homeFrontsState().fronts.length, 0, 'sibling front cleans up when box is destroyed');
  });

  it('home-tower-feature passes entityLayer host and pins _worldHitW/_worldHitH', () => {
    const src = read('public/js/features/home-tower-feature.js');
    assert.match(src, /smokePlace = engine\.entityLayer \? \{ host: engine\.entityLayer/);
    assert.match(src, /dressTower\(PIXI, box, ops, smokePlace\)/);
    assert.match(src, /box\._worldHitW =/);
    assert.match(src, /box\._worldHitH =/);
  });
});

describe('#1942: AFK closed eyes while lying down and Turn around verb', () => {
  it('seatedPoseFor maps lie_bed and lie_sofa to doze_lie_* when AFK', () => {
    assert.equal(seatedPoseFor('lie_bed', { afk: false }), 'lie_bed');
    assert.equal(seatedPoseFor('lie_bed', { afk: true }), 'doze_lie_bed');
    assert.equal(seatedPoseFor('lie_sofa', { afk: false }), 'lie_sofa');
    assert.equal(seatedPoseFor('lie_sofa', { afk: true }), 'doze_lie_sofa');
    assert.equal(lyingPose('doze_lie_bed'), true);
    assert.equal(lyingPose('doze_lie_sofa'), true);
    assert.equal(restKind('doze_lie_bed'), 'lie');
    assert.equal(restKind('doze_lie_sofa'), 'lie');
  });

  it('seats-feature labels the active turn verb "Turn around"', () => {
    const src = read('public/js/features/seats-feature.js');
    assert.match(src, /label: turn \|\| lieTurn \? 'Turn around' : v\.label/);
  });
});

describe('W185: Key Ring graduated from Testers Lab', () => {
  it('removed from TESTER_LAB_PROTOTYPES and LAB_FLAGS, and Lab Beta badge gone', () => {
    assert.ok(!TESTER_LAB_PROTOTYPES.some((p) => p.id === 'key-ring'));
    const labSrc = read('public/js/features/tester-lab-feature.js');
    assert.doesNotMatch(labSrc, /'key-ring':/);
    const krSrc = read('public/js/features/key-ring-feature.js');
    assert.doesNotMatch(krSrc, /kring-lab', \)/);
    assert.doesNotMatch(krSrc, /T\.lab/);
  });

  it('save bumps to v:2 and migrating a v:1 off save triggers one-time packRingAll on start', () => {
    keyRingFeature.restore({ v: 1, on: false, auto: true });
    assert.equal(keyRingFeature.save().v, 2);
    assert.equal(keyRingFeature.save().on, true);
    // Clean up module state
    keyRingFeature.restore(undefined);
  });
});

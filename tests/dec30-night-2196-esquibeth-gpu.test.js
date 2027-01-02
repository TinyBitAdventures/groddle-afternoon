/**
 * #2196 (Blastkat — Android phone 384x741, Adreno 750, lite on (auto)):
 * Crashed 3 times on Esquibeth quest right after collecting the 3rd note / zoning into area 2.
 *
 * Two GPU memory spikes caused the WebGL/Adreno OOM:
 *  1. quest-instances-feature.js buildStage called room.build(ctx, stage) (allocating the next
 *     grotto's ~65 recolour RenderTextures) BEFORE engine.enterScene destroyed the outgoing
 *     grotto's bgLayer, and enterScene never evicted departed GPU textures or decoded images
 *     (unloadGpuCopies / unloadUndrawnSince / freeLeftStreet / freeOldStreets).
 *  2. esquibeth.js ghostSheets(ctx) eagerly created all 8 ghost_*.webp sheets simultaneously
 *     (31.9 MB RGBA @1x, 287 MB @3x — including note4/note5 unused in Eastern Grotto) via
 *     sourceFromUrl (shared=true, never released), and collectNote played esquibeth_note_collect
 *     without holdMoreOverlay.
 *
 * Run: node --test tests/dec30-night-2196-esquibeth-gpu.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(import.meta.dirname, '..');
const PUBLIC = join(ROOT, 'public');

function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(readFileSync(join(PUBLIC, 'vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
  return g.PIXI;
}

let PIXI;
let T;
let esq;
const loadedUrls = [];

before(async () => {
  PIXI = loadPixi();
  globalThis.PIXI = PIXI;
  globalThis.Image = class {
    set src(url) {
      this._src = url;
      loadedUrls.push(url);
      this.naturalWidth = 600;
      this.naturalHeight = 700;
      setTimeout(() => this.onload?.(), 0);
    }
    get src() { return this._src; }
  };
  T = await import('../public/js/textures.js?v=11bd5173');
  esq = await import('../public/js/quest-rooms/esquibeth.js?v=a5eca6cf');
});

describe('#2196 fix 1: release outgoing scene GPU textures before building next stage', () => {
  const qiSrc = readFileSync(join(PUBLIC, 'js/features/quest-instances-feature.js'), 'utf8');
  const gameSrc = readFileSync(join(PUBLIC, 'game.js'), 'utf8');

  it('quest-instances buildStage calls engine.releaseSceneGpu() BEFORE room.build(ctx, stage)', () => {
    const start = qiSrc.indexOf('async function buildStage(');
    const end = qiSrc.indexOf('\n}\n', start);
    assert.ok(start > 0 && end > start, 'buildStage exists');
    const body = qiSrc.slice(start, end);
    const releaseAt = body.indexOf('engine.releaseSceneGpu?.()');
    const buildAt = body.indexOf('room.build(ctx, stage)');
    const enterAt = body.indexOf('engine.enterScene(');
    assert.ok(releaseAt > 0, 'buildStage calls engine.releaseSceneGpu?.()');
    assert.ok(releaseAt < buildAt, 'releaseSceneGpu runs BEFORE room.build');
    assert.ok(buildAt < enterAt, 'room.build runs BEFORE engine.enterScene');
  });

  it('game.js exposes engine.releaseSceneGpu and evicts GPU textures on scene release + enterScene', () => {
    assert.match(gameSrc, /releaseSceneGpu:\s*\(\)\s*=>\s*releaseOutgoingSceneGpu\(\)/);
    const helperStart = gameSrc.indexOf('function releaseOutgoingSceneGpu(');
    const helperEnd = gameSrc.indexOf('\n}\n', helperStart);
    assert.ok(helperStart > 0 && helperEnd > helperStart, 'releaseOutgoingSceneGpu defined');
    const helper = gameSrc.slice(helperStart, helperEnd);
    assert.match(helper, /dropSceneMirror\(\)/);
    assert.match(helper, /bgLayer\.destroy\(\{ children: true \}\)/);
    assert.match(helper, /bgLayer = null;/);
    assert.match(helper, /syncStreetFront\(\)/);
    assert.match(helper, /textureUrls\.unloadGpuCopies\(\{ match: STREET_ART_URL/);
    assert.match(helper, /unloadUndrawnSince\(app\?\.renderer, leftStreetGpuStart\)/);
    assert.match(helper, /textureUrls\.nextAskGeneration\(\)/);

    const enterStart = gameSrc.indexOf('  enterScene(scene) {');
    const enterEnd = gameSrc.indexOf('  parkScene(', enterStart);
    assert.ok(enterStart > 0 && enterEnd > enterStart, 'enterScene defined');
    const enterBody = gameSrc.slice(enterStart, enterEnd);
    assert.match(enterBody, /releaseOutgoingSceneGpu\(\{ markGeneration: false \}\)/, 'direct enterScene calls also unload outgoing GPU copies');
    assert.match(enterBody, /if \(LITE_MEMORY\) freeLeftStreet\(askedIn\);\s*else freeOldStreets\(askedIn\);/);
  });
});

describe('#2196 fix 2: lazy-load and release Esquibeth ghost sprite sheets & overlays', () => {
  const esqSrc = readFileSync(join(PUBLIC, 'js/quest-rooms/esquibeth.js'), 'utf8');

  it('stageGhostPoses restricts each stage to its own melody poses (no note4/note5 in Eastern Grotto)', () => {
    assert.deepEqual(esq.stageGhostPoses('waterfall_01'), ['appear', 'idle', 'disappear', 'note1', 'note2', 'note3']);
    assert.deepEqual(esq.stageGhostPoses('waterfall_02'), ['appear', 'idle', 'disappear', 'note1', 'note2', 'note3', 'note5']);
    assert.deepEqual(esq.stageGhostPoses('waterfall_03'), ['appear', 'idle', 'disappear', 'note1', 'note2', 'note3', 'note5', 'note4']);
    assert.deepEqual(esq.stageGhostPoses('waterfall_04_wider'), []);
  });

  it('lazy-loads only the requested ghost pose and frees its TextureSource via R30 releaseTexture', async () => {
    loadedUrls.length = 0;
    const spr = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
    const ctx = { PIXI, data: { playbackGhost: spr } };

    // Requesting only 'appear' must NOT load idle, disappear, or note1..note5.
    const appear = esq.ghostSheet(ctx, 'appear');
    assert.ok(appear, 'appear sheet created');
    await T.whenLoaded(appear.base);
    await new Promise((r) => setTimeout(r, 10));

    assert.deepEqual(loadedUrls, ['assets/sprites/quest-rooms/esquibeth/ghost_appear.webp']);
    assert.equal(appear.frames.length, esq.GHOST_SHEETS.appear[2]);
    assert.equal(Object.keys(ctx.data.ghostSheets).length, 1);
    for (const unused of ['idle', 'disappear', 'note1', 'note2', 'note3', 'note4', 'note5']) {
      assert.equal(T.cachedTexture(`assets/sprites/quest-rooms/esquibeth/ghost_${unused}.webp`), null, `${unused} not loaded`);
    }

    // Assigning frames to the sprite and releasing detaches the sprite and destroys the source.
    spr.textures = appear.frames;
    const released = esq.releaseGhostSheets(ctx);
    assert.equal(released, 1);
    assert.equal(Object.keys(ctx.data.ghostSheets).length, 0);
    assert.equal(appear.released, true);
    assert.equal(appear.frames.length, 0);
    assert.equal(appear.base.destroyed, true, 'TextureSource destroyed via releaseTexture (not pinned shared)');
    assert.deepEqual(spr.textures, [PIXI.Texture.EMPTY], 'ghost sprite detached before texture destruction');

    // Re-requesting the same pose later (e.g. pressing Playback Button again) loads a fresh live source.
    const again = esq.ghostSheet(ctx, 'appear');
    assert.notEqual(again.base, appear.base);
    assert.equal(again.base.destroyed, false);
    await T.whenLoaded(again.base);
    assert.equal(esq.releaseGhostSheets(ctx), 1);
    assert.equal(again.base.destroyed, true);
  });

  it('onLeave, clear and build release all loaded ghost sheets and tracked overlay holds', async () => {
    const spr = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
    let overlayReleased = 0;
    const heldOverlays = new Set([
      { key: 'esquibeth_note_collect', release() { overlayReleased += 1; heldOverlays.delete(this); } },
      { key: 'esquibeth_playback_notes', release() { overlayReleased += 1; heldOverlays.delete(this); } },
    ]);
    const ctx = {
      PIXI,
      questId: esq.MAIN,
      engine: { setCameraLook() {} },
      data: { playbackGhost: spr, heldOverlays },
    };

    const s1 = esq.ghostSheet(ctx, 'note1');
    const s2 = esq.ghostSheet(ctx, 'note2');
    await Promise.all([T.whenLoaded(s1.base), T.whenLoaded(s2.base)]);
    assert.equal(s1.base.destroyed, false);
    assert.equal(s2.base.destroyed, false);

    esq.room.onLeave(ctx, 'abandoned');
    assert.equal(s1.base.destroyed, true, 'onLeave frees note1');
    assert.equal(s2.base.destroyed, true, 'onLeave frees note2');
    assert.equal(overlayReleased, 2, 'onLeave releases tracked overlays');
    assert.equal(heldOverlays.size, 0);

    // Also verified via room.clear (street replaced room without onLeave).
    const s3 = esq.ghostSheet(ctx, 'note3');
    await T.whenLoaded(s3.base);
    esq.room.clear(ctx);
    assert.equal(s3.base.destroyed, true, 'clear frees note3');
  });

  it('esquibeth.js holds esquibeth_note_collect and esquibeth_playback_notes and releases on stage change & playback end', () => {
    assert.doesNotMatch(esqSrc, /function ghostSheets\(ctx\)/, 'no eager all-8 ghostSheets loader');
    assert.match(esqSrc, /holdTrackedOverlay\(ctx, OWN_OVERLAYS\.collect\.key\)/, 'note collect overlay is held and released');
    assert.match(esqSrc, /holdTrackedOverlay\(ctx, OWN_OVERLAYS\.notes\.key\)/, 'playback notes overlay is held and tracked');
    assert.match(esqSrc, /finally \{\s*d\.ghostPose = -1;\s*discs\.release\(\);\s*releaseGhostSheets\(ctx\);/, 'ghostPlayback always releases ghost sheets in finally');
    assert.match(esqSrc, /function leaveGrotto\(ctx\) \{[\s\S]*?releaseEsquibethArt\(ctx\);[\s\S]*?ctx\.gotoStage/, 'leaveGrotto releases art before gotoStage');
    assert.match(esqSrc, /build\(ctx, stage\) \{\s*releaseEsquibethArt\(ctx\);/, 'build releases any remaining previous-stage art');
  });
});

/**
 * #2236: Herb garden visual refresh hardening & home-night RenderLayer check.
 *
 * 1. In runVerbFinish (public/game.js), refreshGardenVisual(gEnt) + updateHud() (and mine-rock /
 *    wood-tree visual syncs) must execute immediately after runVerb() mutates logical state, BEFORE
 *    non-critical speech/float/log FX can throw and leave plot sprites and "Herbs · N ready" frozen.
 * 2. gardenPiece() must rebuild cached textures whose backing TextureSource was destroyed
 *    (`!tex || tex.destroyed || !tex.source || tex.source.destroyed`).
 * 3. drawGardenPlots() must guard per-plot rebuilds so a single plot error or destroyed cell never
 *    blocks rebuilding remaining plots or updating named.gardenTag.text / noteGardenArt().
 * 4. home-night.js liftText() must safely lift a direct-child PIXI.Text on entityLayer (#2187
 *    gardenTag at WORLD_LABEL_Z) without mistakenly attaching an unrelated preceding PIXI.Graphics
 *    sibling on entityLayer, while still lifting [plate, label] pairs inside entity containers.
 *
 * Run: node --test tests/garden-visual-refresh-2236.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import vm from 'node:vm';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(read('public/vendor/pixi/pixi-8.23.0.min.js'), g);
  return g.PIXI;
}

function nullDoc() {
  return {
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext() {
          return {
            globalCompositeOperation: 'source-over',
            fillStyle: null,
            createRadialGradient: () => ({ addColorStop() {} }),
            fillRect() {},
            clearRect() {},
            drawImage() {},
            setTransform() {},
            save() {},
            restore() {},
            translate() {},
            scale() {},
          };
        },
      };
    },
  };
}

describe('#2236: garden visual refresh hardening in public/game.js', () => {
  const game = read('public/game.js');

  it('runVerbFinish refreshes garden, mine rock, and wood tree visuals BEFORE speech/float/log FX', () => {
    const start = game.indexOf('const result = runVerb(target, verbId, {');
    const end = game.indexOf('function enterChoicesHere()');
    assert.ok(start > 0 && end > start, 'found runVerbFinish body');
    const body = game.slice(start, end);

    const gardenIdx = body.indexOf('if (result.gardenChanged)');
    const mineIdx = body.indexOf('if (result.miningChanged)');
    const woodIdx = body.indexOf('if (result.woodTreeChanged)');
    const speechIdx = body.indexOf('showSpeechBubble(target, result.speech)');
    const floatIdx = body.indexOf('if (route.float) floatText(');
    const notifyIdx = body.indexOf('notify.log(');

    assert.ok(gardenIdx > 0, 'gardenChanged refresh exists');
    assert.ok(mineIdx > 0, 'miningChanged refresh exists');
    assert.ok(woodIdx > 0, 'woodTreeChanged refresh exists');
    assert.ok(speechIdx > 0 && floatIdx > 0 && notifyIdx > 0, 'FX blocks exist');

    assert.ok(gardenIdx < speechIdx, 'garden refresh runs before showSpeechBubble');
    assert.ok(gardenIdx < floatIdx, 'garden refresh runs before floatText');
    assert.ok(gardenIdx < notifyIdx, 'garden refresh runs before notify.log');
    assert.ok(mineIdx < speechIdx, 'mine rock refresh runs before FX');
    assert.ok(woodIdx < speechIdx, 'wood tree refresh runs before FX');

    // G207 invariant preserved: rockMined runs immediately before refreshMineRockVisual.
    assert.match(body, /features\.query\('rockMined', target, result, engine\);\s*refreshMineRockVisual\(target\);/);
  });

  it('gardenPiece checks backing TextureSource destruction before reusing cached texture', () => {
    const start = game.indexOf('function gardenPiece(');
    const end = game.indexOf('function harvestLostStreetBeds(');
    assert.ok(start > 0 && end > start);
    const fn = game.slice(start, end);
    assert.match(fn, /if \(!tex \|\| tex\.destroyed \|\| !tex\.source \|\| tex\.source\.destroyed\)/);
  });

  it('drawGardenPlots wraps per-plot rebuild in try/catch and guards destroyed cells so tag always updates', () => {
    const start = game.indexOf('function drawGardenPlots(');
    const end = game.indexOf('function shareGardenName(');
    assert.ok(start > 0 && end > start);
    const fn = game.slice(start, end);

    assert.match(fn, /if \(!cell \|\| cell\.destroyed\) continue;/);
    assert.match(fn, /try \{[\s\S]*gardenPiece\(name, m\.scale\)[\s\S]*\} catch \(err\)/);
    // Tag update and noteGardenArt sit outside the per-plot loop so one bad plot never blocks them.
    const catchIdx = fn.indexOf('} catch (err)');
    const tagIdx = fn.indexOf('named.gardenTag.text =');
    const noteIdx = fn.indexOf('noteGardenArt();');
    assert.ok(catchIdx > 0 && tagIdx > catchIdx && noteIdx > tagIdx);
  });

  it('secondary floatText loops in runVerbFinish guard target.sprite before reading target.sprite.x', () => {
    const start = game.indexOf('const result = runVerb(target, verbId, {');
    const end = game.indexOf('function enterChoicesHere()');
    const body = game.slice(start, end);
    assert.match(body, /if \(target\.sprite && !target\.sprite\.destroyed\) \{\s*floatText\(target\.sprite\.x, resultFloatY/);
    assert.match(body, /if \(result\.effects\?\.items && target\.sprite && !target\.sprite\.destroyed\)/);
  });
});

describe('#2236: home-night RenderLayer interaction with #2187 gardenTag on entityLayer', () => {
  it('lifts direct-child gardenTag without grabbing unrelated entityLayer Graphics, and cleans up on day/destroy', async () => {
    const PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    try {
      const { createHomeNightView, enableHomeNight } = await import('../public/js/home-night.js?fresh=2236');
      enableHomeNight(true);

      const world = new PIXI.Container();
      const entities = new PIXI.Container();
      const fx = new PIXI.Container();
      world.addChild(entities, fx);

      // Unrelated Graphics directly on entityLayer sorted right before gardenTag (e.g. hover outline/highlight).
      const unrelatedGfx = new PIXI.Graphics();
      const gardenTag = new PIXI.Text({ text: 'Herbs · 3 ready' });

      // Normal entity nameplate container with [plate Graphics, Text].
      const npcBox = new PIXI.Container();
      const plate = new PIXI.Graphics();
      const npcLabel = new PIXI.Text({ text: 'Glitch' });
      npcBox.addChild(plate, npcLabel);

      entities.addChild(unrelatedGfx, gardenTag, npcBox);

      let t = 0;
      const makeTexture = (cv) => new PIXI.Texture({
        source: new PIXI.TextureSource({ width: Math.max(1, cv.width), height: Math.max(1, cv.height) }),
      });
      const view = createHomeNightView({ PIXI, world, before: fx, doc: nullDoc(), now: () => t, makeTexture });
      const layer = world.children.find((c) => c.label === 'home-night-text');
      assert.ok(layer, 'home-night-text RenderLayer exists');

      const opts = { active: true, hour: 23.5, bounds: { l: 0, r: 1200, t: 0, b: 600 }, avatars: [], textRoots: [entities] };
      view.update(opts);

      assert.ok(layer.renderLayerChildren.includes(gardenTag), 'gardenTag on entityLayer is lifted');
      assert.ok(!layer.renderLayerChildren.includes(unrelatedGfx), 'unrelated Graphics directly on entityLayer is NOT lifted');
      assert.ok(layer.renderLayerChildren.includes(plate), 'entity nameplate backing Graphics IS lifted');
      assert.ok(layer.renderLayerChildren.includes(npcLabel), 'entity nameplate Text IS lifted');
      assert.equal(layer.renderLayerChildren.length, 3);

      // Mutating gardenTag.text while attached to RenderLayer works cleanly.
      gardenTag.text = 'Herbs · 2 ready';
      t += 16;
      view.update(opts);
      assert.equal(gardenTag.text, 'Herbs · 2 ready');

      // Transition to day detaches cleanly.
      t += 600;
      view.update({ ...opts, hour: 12 });
      assert.equal(layer.renderLayerChildren.length, 0);
      assert.equal(gardenTag.parentRenderLayer, null);

      // Transition back to night, then destroy gardenTag (as root.once('destroyed') does).
      t += 600;
      view.update(opts);
      assert.ok(layer.renderLayerChildren.includes(gardenTag));
      gardenTag.parent?.removeChild(gardenTag);
      gardenTag.destroy();
      t += 16;
      assert.doesNotThrow(() => view.update(opts));
      assert.equal(layer.renderLayerChildren.length, 2, 'destroyed gardenTag released cleanly');
    } finally {
      delete globalThis.PIXI;
    }
  });
});

/**
 * #1157: at night the words in a home (name plates, "Herbs · 4 ready" tags) draw over the dark through a
 * RenderLayer (js/home-night.js liftText). A place change takes the entity layer's children off without
 * destroying them (game.js before features.streetClear), and decorating rebuilds a room the same way, so the
 * layer kept drawing the old place's labels in the new one (balcony herb tags floating in the house after
 * /house) and kept the detached objects in memory.
 *
 * - A lifted label (a Text and the plate before it) whose parent is taken off the world, not destroyed, is
 *   let go on the very next frame: the layer's children drop to the live labels, its parentRenderLayer is
 *   cleared, and the view's text count says so. Labels still in the room stay lifted.
 * - A whole place change (every entity off) leaves the layer empty until the new place's labels arrive.
 * - A label hidden (not removed) stays lifted: only leaving the world releases it.
 * Run: node --test tests/night-labels-1157.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(import.meta.dirname, '..');

function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(readFileSync(join(ROOT, 'public/vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
  return g.PIXI;
}

/** A canvas whose context takes the light map's calls and keeps nothing. */
function nullDoc() {
  return {
    createElement() {
      const c = {
        width: 0,
        height: 0,
        getContext: () => ({
          globalCompositeOperation: 'source-over',
          fillStyle: null,
          createRadialGradient: () => ({ addColorStop() {} }),
          fillRect() {}, save() {}, restore() {}, translate() {}, scale() {}, drawImage() {},
        }),
      };
      return c;
    },
  };
}

/** A labelled thing as the game draws one: a box with a plate (Graphics) and its words (Text) on top. */
function labelled(PIXI, words, x) {
  const box = new PIXI.Container();
  box.x = x;
  const plate = new PIXI.Graphics();
  const label = new PIXI.Text({ text: words });
  box.addChild(plate, label);
  return { box, plate, label };
}

describe('#1157 night labels leave with their place', () => {
  it('a label taken off the world (not destroyed) is released at once; live ones stay lifted', async () => {
    const PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    const { createHomeNightView, enableHomeNight } = await import('../public/js/home-night.js?fresh=labels1157');
    enableHomeNight(true);
    const world = new PIXI.Container();
    const bg = new PIXI.Container();
    const entities = new PIXI.Container();
    const fx = new PIXI.Container();
    world.addChild(bg, entities, fx);
    const herbs = labelled(PIXI, 'Herbs · 4 ready', 200);
    const plate = labelled(PIXI, 'A name plate', 600);
    entities.addChild(herbs.box, plate.box);

    let t = 0;
    const makeTexture = (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: Math.max(1, cv.width), height: Math.max(1, cv.height) }) });
    const view = createHomeNightView({ PIXI, world, before: fx, doc: nullDoc(), now: () => t, makeTexture });
    const layer = world.children.find((c) => c.label === 'home-night-text');
    assert.ok(layer, 'the vendored Pixi has RenderLayer');
    const opts = { active: true, hour: 23.5, bounds: { l: 0, r: 1200, t: 0, b: 600 }, avatars: [], textRoots: [entities] };

    view.update(opts);
    assert.equal(view.state().text, 4, 'two labels, each with its plate');
    assert.equal(layer.renderLayerChildren.length, 4);

    // Decorating / leaving: the herb pot's box comes off the entity layer, not destroyed.
    entities.removeChild(herbs.box);
    assert.equal(herbs.label.destroyed, false);
    t += 16; // the next frame, well before the next half-second scan
    view.update(opts);
    assert.equal(layer.renderLayerChildren.length, 2, 'only the name plate is drawn over the dark');
    assert.ok(!layer.renderLayerChildren.includes(herbs.label) && !layer.renderLayerChildren.includes(herbs.plate));
    assert.equal(herbs.label.parentRenderLayer, null, 'the old label belongs to no layer');
    assert.equal(view.state().text, 2);
    t += 600; // a scan: nothing comes back
    view.update(opts);
    assert.equal(layer.renderLayerChildren.length, 2);

    // A hidden label stays lifted (it is still in the room).
    plate.box.visible = false;
    t += 600;
    view.update(opts);
    assert.equal(layer.renderLayerChildren.length, 2, 'hidden is not gone');
    plate.box.visible = true;

    // A place change: every entity off. The layer is empty until the new place's labels arrive.
    for (const c of [...entities.children]) entities.removeChild(c);
    t += 16;
    view.update(opts);
    assert.equal(layer.renderLayerChildren.length, 0, 'no labels from the old place');
    assert.equal(view.state().text, 0);
    const house = labelled(PIXI, 'A house sign', 300);
    entities.addChild(house.box);
    t += 600;
    view.update(opts);
    assert.deepEqual(new Set(layer.renderLayerChildren), new Set([house.plate, house.label]), 'the new place\'s label alone');

    // The herb label put back (a room drawn again with the same piece) is lifted again on the next scan.
    entities.addChild(herbs.box);
    t += 600;
    view.update(opts);
    assert.equal(layer.renderLayerChildren.length, 4);
    delete globalThis.PIXI;
  });

  it('#1827 skips lifting labels across a RenderGroup boundary and drawPasses restores container renderGroup', async () => {
    const PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    const { createHomeNightView, enableHomeNight } = await import('../public/js/home-night.js?fresh=labels1827');
    const { drawPasses } = await import('../public/js/render-probe.js?fresh=probe1827');
    enableHomeNight(true);
    const world = new PIXI.Container();
    const entities = new PIXI.Container();
    const fx = new PIXI.Container();
    world.addChild(entities, fx);
    const sdb = labelled(PIXI, '999₡', 400);
    entities.addChild(sdb.box);

    // Give world and entities separate RenderGroups (what renderer.render({ container: entities }) used to leave behind).
    world.enableRenderGroup();
    entities.enableRenderGroup();
    let t = 0;
    const makeTexture = (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: Math.max(1, cv.width), height: Math.max(1, cv.height) }) });
    const view = createHomeNightView({ PIXI, world, before: fx, doc: nullDoc(), now: () => t, makeTexture });
    const layer = world.children.find((c) => c.label === 'home-night-text');
    const opts = { active: true, hour: 23.5, bounds: { l: 0, r: 1200, t: 0, b: 600 }, avatars: [], textRoots: [entities] };

    view.update(opts);
    assert.equal(layer.renderLayerChildren.length, 0, 'cross-RenderGroup label is not lifted into an incompatible RenderLayer');
    assert.equal(sdb.label.parentRenderLayer, null);

    // Once entities rejoins world's RenderGroup, lifting succeeds normally.
    entities.disableRenderGroup();
    t += 600;
    view.update(opts);
    assert.equal(layer.renderLayerChildren.length, 2, 'same-RenderGroup price tag lifts cleanly');

    // drawPasses restores disableRenderGroup() when renderer.render promotes a plain container,
    // and leaves a container that was already a RenderGroup alone.
    const plain = new PIXI.Container();
    const kept = new PIXI.Container();
    kept.enableRenderGroup();
    const fakeRenderer = {
      render({ container }) { container.enableRenderGroup(); },
    };
    drawPasses(fakeRenderer, [{ container: plain }, { container: kept }], {}, [0, 0, 0, 0]);
    assert.equal(Boolean(plain.renderGroup), false, 'plain container renderGroup is disabled after snapshot');
    assert.equal(Boolean(kept.renderGroup), true, 'pre-existing renderGroup is preserved');
    delete globalThis.PIXI;
  });
});

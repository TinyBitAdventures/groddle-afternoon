import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { flashColorMatrixFilter, reachBackingRegion } from '../public/js/street-render.js?v=19cd6a9e';
import { applyStreetFixes } from '../public/js/street-fixes.js?v=398278a4';
import { barriersScreen, isStandable, lineEndWalled, platformsScreen } from '../public/js/street-model.js?v=d92cdb5d';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

describe('#2252 / #2260 / #2262: evicted remote packs never render destroyed textures', () => {
  it('trimVectorBakes notifies glitchPacksEvicted before retireTextures, and realtime-feature handles eviction + proactive demotion', () => {
    const game = read('public/game.js');
    const rt = read('public/js/features/realtime-feature.js');
    const trimAt = game.indexOf('function trimVectorBakes(');
    const trimBody = game.slice(trimAt, game.indexOf('\n}\n', trimAt));
    const notifyIdx = trimBody.indexOf("features.collect('glitchPacksEvicted'");
    const retireIdx = trimBody.indexOf('retireTextures(');
    assert.ok(notifyIdx > 0 && retireIdx > notifyIdx, 'trimVectorBakes notifies glitchPacksEvicted before retiring textures');
    assert.match(game, /glitchPlaceholderPack\(/, 'engine exposes never-destroyed placeholder pack');
    assert.match(rt, /glitchPacksEvicted\(anims\)/, 'realtime-feature listens to glitchPacksEvicted');
    assert.match(rt, /demoteRemotePack\(r\)/, 'holdPacks proactively demotes unpinned custom packs before releasing them');
    assert.match(rt, /r\.body\?\.texture\?\.source\?\.destroyed/, 'belt-and-suspenders destroyed-source guard in drawRemotes');
  });
});

describe('#2253: Greyving Grays left-shaft pear-bulb slopes sealed against downward black-void leaks', () => {
  it('puzzle-triggers.json sets pc_perm null on plat_1351638699105 and plat_1351638699107', () => {
    const pt = JSON.parse(read('public/assets/content/puzzle-triggers.json'));
    const gg = pt.streets?.GA9U27HN7LD3FVE || pt.GA9U27HN7LD3FVE;
    assert.ok(gg, 'Greyving Grays entry present');
    const perms = new Map((gg.platformPerms || []).map((p) => [p.id, p.pc_perm]));
    assert.equal(perms.get('plat_1351638699105'), null, 'plat_1351638699105 solid both ways');
    assert.equal(perms.get('plat_1351638699107'), null, 'plat_1351638699107 solid both ways');
    assert.equal(isStandable({ pc_perm: null }), true, 'pc_perm null is standable from above');
  });
});

describe('#2263: Group Hall Library caches shelf data across Desk Lamp / decor rebuilds', () => {
  it('hall-library-feature draws cached shelves synchronously in showRoom before async readShelves', () => {
    const src = read('public/js/features/hall-library-feature.js');
    const at = src.indexOf('function showRoom(');
    const body = src.slice(at, src.indexOf('\n}\n', at));
    const cacheDraw = body.indexOf('drawShelves(engine, shelfCache.get(lib.job))');
    const asyncRead = body.indexOf('readShelves(engine)');
    assert.ok(cacheDraw > 0 && asyncRead > cacheDraw, 'cached shelves drawn synchronously before readShelves');
  });
});

describe('#2264: entityLayer middleground filter has padding so unmeasured vendor glows are not clipped', () => {
  it('flashColorMatrixFilter forwards padding option and game.js sets padding on entityLayer.filters', () => {
    const calls = [];
    const fakePixi = {
      defaultFilterVert: 'v',
      GlProgram: { from: () => ({}) },
      GpuProgram: { from: () => ({}) },
      UniformGroup: class { constructor(u) { this.uniforms = { uColorMatrix: u.uColorMatrix.value }; } update() {} },
      Filter: class { constructor(opts) { calls.push(opts); Object.assign(this, opts); } },
    };
    const f = flashColorMatrixFilter(fakePixi, new Array(20).fill(0), { padding: 24 });
    assert.equal(f.padding, 24);
    assert.equal(calls[0].padding, 24);
    const game = read('public/game.js');
    assert.match(game, /flashColorMatrixFilter\(PIXI, bgLayer\.middlegroundMatrix, \{ padding: 24 \}\)/);
  });
});

describe('#2267: Glatour Stooir reach-backing excludes cliff-top grass detached from cliffs and sits above sky layers', () => {
  it('skips elevated grass/snow perched over an excluded cliff box in the same layer', () => {
    const boxes = [
      { sprite: 'cliff_cover_3', x0: 4900, y0: 485, x1: 5600, y1: 880, w: 700, h: 395 },
      { sprite: 'lens_grass_1', x0: 4950, y0: 550, x1: 5400, y1: 630, w: 450, h: 80 },
      { sprite: 'snow_splotch_1', x0: 5000, y0: 560, x1: 5300, y1: 620, w: 300, h: 60 },
      { sprite: 'dirt_ground', x0: 4900, y0: 840, x1: 5600, y1: 940, w: 700, h: 100 },
    ];
    const g = reachBackingRegion({
      layerW: 5640, layerH: 1000, far: true, reachCap: 1,
      streetW: 6000, sourceH: 1000, vpW: 1200, maxInset: 320, groundY: 889, boxes,
    });
    assert.ok(g, 'low ground backing still built');
    const names = g.items.map((b) => b.sprite);
    assert.deepEqual(names, ['dirt_ground'], 'cliff-top grass & snow excluded while low ground stays');
  });
});

describe('#2268: loading strip renderer scales parallax layers horizontally only', () => {
  it('render.html uses lc.scale.set(W / w, 1) and lc.y = H - h', () => {
    const html = read('tools/loading-strips/render.html');
    assert.match(html, /lc\.scale\.set\(W \/ w, 1\);/);
    assert.match(html, /lc\.y = H - h;/);
  });
});

describe('#2269: Unnu Slight dragon nose tip stops overhanging past wall_1305281073629', () => {
  it('applyStreetFixes enables lineEndsAtWalls on GIFUNGIBHQ1243A so x=1096..1099 right of the wall is not standable', () => {
    const street = JSON.parse(read('public/assets/streets/GIFUNGIBHQ1243A.json'));
    const applied = applyStreetFixes(street);
    assert.ok(applied >= 1 && street.lineEndsAtWalls === true, 'lineEndsAtWalls set on Unnu Slight');
    const plats = platformsScreen(street);
    const walls = barriersScreen(street);
    const nose = plats.find((p) => p.id === 'plat_1305281073636');
    assert.ok(nose, 'dragon nose platform exists');
    assert.equal(lineEndWalled(nose, 1096, walls), true, 'x=1096 right of wall_1305281073629 rejected');
    assert.equal(lineEndWalled(nose, 1090, walls), false, 'x=1090 on dragon nose top remains standable');
  });
});

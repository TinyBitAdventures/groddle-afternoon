import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vitalMenuEmpty } from '../public/js/vitals.js?v=5f95ff2b';
import { createRemoteIdles } from '../public/js/remote-idles.js?v=6b4eb708';
import { caveSkyCapColour, extFadeGroundTop, stageSkyColour } from '../public/js/street-render.js?v=6af05fc1';
import { stripDaySky } from '../tools/loading-strips/build.mjs';
import { composeBlockBase, blockOf } from '../public/js/quarter.js?v=73dca239';
import { puzzlesFeature } from '../public/js/features/puzzles-feature.js?v=39eec257';

const ROOT = join(fileURLToPath(import.meta.url), '../..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const readJson = (rel) => JSON.parse(read(rel));

describe('#2273 / #2289: double-stacked Alakol roof gardens Water all', () => {
  it('gardenBedAtHand prefers dry beds and syncWaterAllChip falls back to _chipAnchor', () => {
    const game = read('public/game.js');
    assert.match(game, /const dry = beds\.filter\(\(b\) => waterAllOf\(b\.target\)\);\s*return bedAtHand\(dry\.length \? dry : beds, player\)\?\.target \|\| null;/);
    assert.match(game, /const tag = spr\._labelHit\?\.\(\) \|\| spr\._chipAnchor\?\.\(\);/);
    assert.match(game, /bedFoot\._chipAnchor = \(\) => \{[\s\S]*?root\.gardenNameOn\?\.gardenTag/);
  });
});

describe('#2290: Teleport home never logs RH_HOME_EXT', () => {
  it('puzzlesFeature.placeReturnTo rejects internal home TSIDs', () => {
    const engine = {
      streetTsid: 'GLIC8C63D2212E8',
      homeContext: () => ({ inHome: false }),
      getReturnLocation: () => ({ tsid: 'RH_HOME_EXT', x: 0, y: 0 }),
    };
    const ret = puzzlesFeature.placeReturnTo(engine);
    if (ret) assert.notEqual(ret.tsid, 'RH_HOME_EXT');
  });

  it('game.js homeTripSource ignores isHomePlaceTsid and logs fromPlace.label', () => {
    const game = read('public/game.js');
    assert.match(game, /if \(placeBack\?\.tsid && !isHomePlaceTsid\(placeBack\.tsid\)\)/);
    assert.match(game, /const fromPlace = here\.label && !isHomePlaceTsid\(here\.tsid\) \? here : source;/);
    assert.match(game, /pushActivity\(`Teleported home from \$\{fromPlace\.label\}\.`\)/);
  });
});

describe('#2291: Dead in Hell HUD vitals menu shows dead message', () => {
  it('vitalMenuEmpty returns You are dead :( when dead is true', () => {
    assert.equal(vitalMenuEmpty('energy', { dead: true }), 'You are dead :(');
    assert.equal(vitalMenuEmpty('mood', { dead: true }), 'You are dead :(');
    assert.match(vitalMenuEmpty('energy', { dead: false }), /Nothing to eat in your pack/);
    assert.match(vitalMenuEmpty('mood'), /Nothing in your pack lifts your mood/);
  });

  it('game.js refreshVitalsMenu checks playerIsDead() and suppresses snacks while dead', () => {
    const game = read('public/game.js');
    assert.match(game, /const dead = playerIsDead\(\);\s*\/\/[^\n]*\n\s*const snacks = dead \? \[\] : vitalSnacks/);
    assert.match(game, /vitalMenuEmpty\(stat, \{ dead \}\)/);
  });
});

describe('#2293: remote sitting poses decouple from phone remoteIdles cap', () => {
  it('loads sit pose sheets for every sitting remote even when cap is 1', async () => {
    const loaded = [];
    const dropped = [];
    const makePack = (id) => ({ idleLoader: id, sheets: {} });
    const p1 = makePack('look1');
    const p2 = makePack('look2');
    const p3 = makePack('look3');
    const ctrl = createRemoteIdles({
      cap: 1,
      ensure: async (pack, name) => {
        pack.sheets[name] = { ok: true };
        loaded.push(`${pack.idleLoader}:${name}`);
        return true;
      },
      drop: (pack, name) => {
        delete pack.sheets[name];
        dropped.push(`${pack.idleLoader}:${name}`);
        return true;
      },
    });
    const remotes = [
      { pack: p1, st: 'sit_ground' },
      { pack: p2, st: 'sit_ground' },
      { pack: p3, st: 'sit_ground' },
    ];
    for (let i = 0; i < 4; i++) {
      ctrl.step(remotes, 1000 + i * 100);
      await Promise.resolve();
      await Promise.resolve();
    }
    assert.deepEqual(loaded, ['look1:sit', 'look2:sit', 'look3:sit']);
    // When look2 and look3 stand up, their unslotted sit sheets are dropped cleanly
    ctrl.step([{ pack: p1, st: 'sit_ground' }, { pack: p2, st: 'stand' }, { pack: p3, st: 'stand' }], 5000);
    assert.ok(dropped.includes('look2:sit'));
    assert.ok(dropped.includes('look3:sit'));
    assert.ok(!dropped.includes('look1:sit'));
  });
});

describe('#2281: Switchback and bright-sky underground streets dark cave cap', () => {
  it('uses dark cave cap for bright-sky underground streets and leaves outdoor/dark-rock streets intact', () => {
    const sw = readJson('public/assets/streets/GLI4HC7IO2E1U31.json');
    assert.equal(caveSkyCapColour(sw), '1d1208');
    assert.equal(stageSkyColour(sw), '#1d1208');
    const day = stripDaySky(sw);
    assert.equal(day.top, '1d1208');
    assert.equal(day.bottom, '1d1208');

    const bore = readJson('public/assets/streets/GLIE7307LTG11T2.json');
    assert.equal(caveSkyCapColour(bore), '1d1208');
    assert.equal(stageSkyColour(bore), '#1d1208');

    // Intentional dark-rock cave (#666666 luma 102) stays untouched
    const shiro = readJson('public/assets/streets/GA51UU6VQAH21BE.json');
    assert.equal(caveSkyCapColour(shiro), null);
    assert.equal(stageSkyColour(shiro), '#666666');

    // Outdoor yellow street stays untouched
    const outdoor = readJson('public/assets/streets/GTJ103U2KJK1BLG.json');
    assert.equal(caveSkyCapColour(outdoor), null);
    assert.equal(stageSkyColour(outdoor), '#858200');
  });
});

describe('#2279: two-storey underground street right-edge fade horizon', () => {
  it('caps attachExtFade groundTop at the right-edge ug_wall top on Balcam Stacks and siblings', () => {
    for (const [tsid, expectedMax] of [
      ['GCRHITPKONL1T7J', 697],
      ['GCR1356LOEM1NUI', 697],
      ['GCR10K63BQL14PE', 587],
      ['GCR12NU45AM12BB', 784],
      ['GCRHSGTEION115H', 677],
    ]) {
      const street = readJson(`public/assets/streets/${tsid}.json`);
      const ext = readJson(`public/assets/street-ext/${tsid}.json`);
      const W = street.bounds.r - street.bounds.l;
      const H = street.bounds.b - street.bounds.t;
      const gt = extFadeGroundTop(street, ext, W, H);
      assert.ok(gt <= expectedMax, `${tsid}: expected groundTop <= ${expectedMax}, got ${gt}`);
    }
  });
});

describe('#2284: Alakol Estates / Isalan Interval continuous ground band', () => {
  it('covers y=-166..0 seamlessly across all 6000px with no gap over z=16 flower_bush_7', () => {
    const base = readJson('public/assets/streets/GCR137T2HK123RR.json');
    const block = blockOf('GQRAM1100BLOCK1');
    const composed = composeBlockBase(base, block);
    const mid = composed.layers.find((l) => l.id === 'middleground');
    const slabs = mid.decos.filter((d) => d.sprite === 'evenground_platform_long');
    assert.ok(slabs.length >= 18, `expected continuous ground slabs, got ${slabs.length}`);
    // Check x=1697 (where buried z=16 flower_bush_7 sits at y=-92..-191) is covered by z>=44 slabs across y=-150..0
    const covering = slabs.filter((d) => d.z >= 44 && d.x - d.w / 2 <= 1697 && d.x + d.w / 2 >= 1697);
    const minTop = Math.min(...covering.map((d) => d.y - d.h));
    const maxBot = Math.max(...covering.map((d) => d.y));
    assert.ok(minTop <= -160 && maxBot >= 0, `expected vertical coverage <= -160..0 at x=1697, got ${minTop}..${maxBot}`);
  });
});

describe('#2292: Lite bakeForSnapshot preserves colour filters and parked blur layers without baking tiles', () => {
  it('handles unbaked recoloured layers and parked blurred layers in street-render.js', () => {
    const src = read('public/js/street-render.js');
    assert.match(src, /if \(blurState\.lite\) \{[\s\S]*?lc\.filters = \[lc\.recoloured\.colour\][\s\S]*?layer\.parked\.visible = true/);
  });
});

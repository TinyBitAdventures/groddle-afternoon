/**
 * #543: every street the renderer can draw has a loading-card picture, and the whole set
 * stays light (under 95 MB). Streets with no picture are listed in
 * tools/loading-strips/skipped.json with the reason; their card shows no picture.
 * #749 on the card (2026-12-02): each is a WebP with its sky left out and a small far map.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUDGET_BYTES, STRIP_DIR, STRIP_LOOKS, allStreets, skippedStreets, stripMap } from '../tools/loading-strips/build.mjs';

const pub = join(dirname(fileURLToPath(import.meta.url)), '../public');

describe('loading-card strips for every street (#543)', () => {
  it('every street has a strip or a reason it has none', () => {
    const map = JSON.parse(readFileSync(join(pub, 'assets/content/loading-images.json'), 'utf8'));
    const skipped = skippedStreets();
    const streets = allStreets();
    for (const t of streets) {
      if (skipped[t]) {
        assert.ok(skipped[t].why && skipped[t].why.length > 5, `${t}: skipped with a reason`);
        assert.equal(map[t], undefined, `${t}: skipped, so no card picture`);
        assert.equal(existsSync(join(pub, STRIP_DIR, `${t}.webp`)), false, `${t}: skipped, so no file`);
      } else {
        // #1587a: a street with another look (STRIP_LOOKS) names its strip too.
        const looks = Object.fromEntries(Object.keys(STRIP_LOOKS[t] || {}).map((k) => [k, undefined]));
        assert.deepEqual(
          { ...map[t], day: undefined, ...looks },
          { local: `${STRIP_DIR}/${t}.webp`, tsid: t, far: `${STRIP_DIR}/${t}.far.webp`, day: undefined, ...looks },
          `${t}: in the card map`,
        );
        assert.ok(existsSync(join(pub, map[t].local)), `${t}: strip file`);
        assert.ok(existsSync(join(pub, map[t].far)), `${t}: far map`);
      }
    }
    assert.deepEqual(map, stripMap());
    for (const t of Object.keys(skipped)) assert.ok(streets.includes(t), `${t}: skipped.json names a street`);
    // Only the few streets with nothing to draw are left out (the 82 of G316 were all there were).
    assert.ok(Object.keys(map).length >= streets.length - 40, `${Object.keys(map).length} of ${streets.length} streets have a strip`);
  });

  it('the whole set stays under 95 MB, a picture and a far map per street (and per other look) and nothing else', () => {
    const dir = join(pub, STRIP_DIR);
    const files = readdirSync(dir);
    let total = 0;
    for (const f of files) {
      assert.match(f, /^G[A-Z0-9]+(\.restored)?(\.far)?\.webp$/, f);
      const size = statSync(join(dir, f)).size;
      assert.ok(size < (f.includes('.far.') ? 16 : 400) * 1024, `${f}: ${size} bytes`);
      total += size;
    }
    const looks = Object.values(stripMap()).reduce((n, r) => n + Object.keys(STRIP_LOOKS[r.tsid] || {}).filter((k) => r[k]).length, 0);
    assert.equal(files.length, 2 * (Object.keys(stripMap()).length + looks));
    assert.ok(total < BUDGET_BYTES, `strips total ${(total / 1048576).toFixed(1)} MB`);
    assert.equal(BUDGET_BYTES, 95 * 1024 * 1024);
  });

  it('the render page draws with the game\'s own module copies, so the deco route reaches street-render', () => {
    // A bare './js/textures.js' is a second module copy: its 2x/3x route never reached the copy
    // street-render.js loads with, decos asked for .png files that no longer ship, and a machine
    // room drew all black.
    const html = readFileSync(join(pub, '../tools/loading-strips/render.html'), 'utf8');
    assert.doesNotMatch(html, /from '\.\/js\//);
    const game = readFileSync(join(pub, 'game.js'), 'utf8');
    const names = [...html.matchAll(/keyed\('([a-z-]+)'\)/g)].map((m) => m[1]);
    assert.deepEqual(names.sort(), ['deco-hires', 'pixi-fixes', 'street-model', 'street-render', 'textures']);
    for (const n of names) assert.match(game, new RegExp(`from '\\./js/${n}\\.js\\?v=[0-9a-f]+'`), n);
    const render = readFileSync(join(pub, 'js/street-render.js'), 'utf8');
    const ver = (src, n) => new RegExp(`from '\\./(?:js/)?${n}\\.js(\\?v=[0-9a-f]+)'`).exec(src)?.[1];
    for (const n of ['textures', 'deco-hires', 'street-model']) assert.equal(ver(game, n), ver(render, n), `${n}: game.js and street-render.js load one copy`);
  });

  it('#2377: a room its feature draws (the Hell Bar, Room 4) is in its strip with that art', () => {
    const html = readFileSync(join(pub, '../tools/loading-strips/render.html'), 'utf8');
    for (const [feature, name, room] of [['hell-bar', 'hell-bar', 'HELL_BAR_TSID'], ['tower-rooms', 'tower-challenge-rooms', 'ROOM_4_TSID']]) {
      assert.ok(html.includes(`featureModule('${feature}', '${name}')`), feature);
      assert.ok(html.includes(`[${room}]: { rows:`), room);
      // The renderer finds the module by the key its feature names.
      assert.match(readFileSync(join(pub, `js/features/${feature}-feature.js`), 'utf8'), new RegExp(`from '\\.\\./${name}\\.js\\?v=[0-9a-f]+'`), name);
    }
    assert.match(html, /addRoomArt\(entities, street\);/);
    // With only the street JSON's one lantern the bar's picture was 7.5 KB of dark, Room 4's 1.6 KB of sky.
    for (const t of ['GA5FPUNAI7P2NVF', 'GIF1Q6PMN7123NQ']) assert.ok(statSync(join(pub, `assets/loading-strips/${t}.webp`)).size > 12000, t);
  });

  it('the card still loads one picture per trip, the street\'s own', () => {
    const game = readFileSync(join(pub, 'game.js'), 'utf8');
    // #749 on the card: its strip, painted with the sky at the hour or its own day sky.
    assert.match(game, /const strip = resolveLoadingStrip\(tsid\);\n  const loadingImg = strip\?\.local \|\| null;/);
    const fx = readFileSync(join(pub, 'js/screen-fx.js'), 'utf8');
    // cardimg1203: one snapBox sets the src (show, and #1010's swap); the card shows the street's
    // strip, then the painted copy of it in its place.
    assert.deepEqual(fx.match(/snap\.src = [^;]+;/g), ['snap.src = src;', 'snap.src = src;']);
    assert.deepEqual(fx.match(/box\.(show|swap)\([^,)]+/g), ['box.show(opts.loadingImg', 'box.show(opts.loadingImg', 'box.show(opts.loadingImg', 'box.swap(painted.url']);
  });
});

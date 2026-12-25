/**
 * The loading screen, Watch it grow (Austin 2026-12-23): the logo's scene in a light and a dark look, a
 * tree that grows with the start, and the game there the moment it is full grown (js/boot-scene.js).
 * Run: node --test tests/boot-scene.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { BOOT_SIZES, BOOT_TREES, FINISH_MS, finishBootTree, finishMs, GROWN_MS, nextSize, SIZE_MS, sizeMs, TREE_MS, treeOfDay, treePicture, treeSizeFor } from '../public/js/boot-scene.js?v=ab8a0d88';
import { BOOT_STEPS } from '../public/js/boot-progress.js?v=0f81a3f0';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const PAGES = ['play/index.html', 'play/online/index.html'];

describe('the loading screen, Watch it grow', () => {
  it('every tree has its ten pictures', () => {
    for (const t of BOOT_TREES) for (let i = 1; i <= BOOT_SIZES; i += 1) assert.ok(existsSync(join(root, 'public', treePicture(t, i))), `${t} ${i}`);
  });

  it('a different tree each day, all six in turn', () => {
    const days = Array.from({ length: 6 }, (_, i) => treeOfDay(new Date(2026, 11, 29 + i, 23, 30)));
    assert.deepEqual([...days].sort(), [...BOOT_TREES].sort());
    assert.equal(treeOfDay(new Date(2026, 11, 23, 0, 5)), treeOfDay(new Date(2026, 11, 23, 23, 55)));
  });

  it('grows with the steps, never back, full grown at the last', () => {
    const sizes = BOOT_STEPS.map((s) => treeSizeFor(s));
    assert.deepEqual(sizes, [...sizes].sort((a, b) => a - b));
    assert.equal(sizes[0], 1);
    assert.equal(sizes.at(-1), BOOT_SIZES);
    // Austin 2026-12-23: a slow load is mostly the code, so most of the growing is spread over it.
    assert.deepEqual([0, 0.2, 0.4, 0.6, 0.8, 1, 3].map((x) => treeSizeFor('code', x)), [1, 2, 3, 4, 5, 7, 7]);
    assert.ok(treeSizeFor('code', 1) <= treeSizeFor('screen'), 'the code step never outgrows the next');
  });

  it('a size at a time, or straight there when the pictures are slow', () => {
    assert.equal(nextSize(0, 5), 1);
    assert.equal(nextSize(6, 9, 50), 7);
    assert.equal(nextSize(3, 5, 200), 4);
    assert.equal(nextSize(3, 9, 2000), 9);
    assert.equal(nextSize(9, 9), 0);
  });

  it('both play pages pick the look from the site\'s choice before anything draws', () => {
    for (const page of PAGES) {
      const html = read(page);
      const at = html.indexOf('<script id="boot-look">');
      assert.ok(at > 0 && at < html.indexOf('rel="stylesheet"'), page);
      assert.match(html, /id="boot-tree"/);
      const code = html.slice(html.indexOf('>', at) + 1, html.indexOf('</script>', at));
      const look = (saved, systemDark) => {
        let got = '';
        const w = { localStorage: { getItem: (k) => { assert.equal(k, 'groddle-theme'); if (saved === 'blocked') throw new Error('no'); return saved; } }, matchMedia: () => ({ matches: systemDark }) };
        vm.runInNewContext(code, { window: w, document: { documentElement: { setAttribute: (k, v) => { assert.equal(k, 'data-boot-look'); got = v; } } } });
        return got;
      };
      assert.equal(look('dark', false), 'dark');
      assert.equal(look('light', true), 'light');
      assert.equal(look('system', true), 'dark');
      assert.equal(look(null, false), 'light');
      assert.equal(look('blocked', true), 'dark');
    }
    assert.match(read('site/theme.js'), /const KEY = 'groddle-theme';/);
  });

  it('a fast load takes 3 seconds of even growing; a long one is not held up', () => {
    assert.equal(TREE_MS, 3000);
    assert.ok(Math.abs(9 * SIZE_MS + GROWN_MS - TREE_MS) < 150, 'nine sizes and the full-grown moment fill it');
    assert.equal(finishMs(1200), 1800);
    assert.equal(finishMs(30000), FINISH_MS);
    assert.equal(sizeMs(), SIZE_MS);
    assert.equal(sizeMs(600, 6), 100, 'late: what is left, shared evenly');
    assert.equal(sizeMs(9000, 3), SIZE_MS);
  });

  it('ready: the tree finishes, then the game is there at once', async () => {
    await finishBootTree({ hidden: false }); // no tree on this page: nothing to wait for
    const game = read('game.js');
    const end = game.slice(game.indexOf('const endBoot = '), game.indexOf('// BACKDROP (js/start-backdrop.js)'));
    assert.match(end, /has\('autostart'\)\) await finishBootTree\(bootLoader\);\n\s*document\.body\.classList\.remove\('is-booting'\);/);
    assert.match(end, /!bootLoader\.classList\.contains\('is-error'\)\) bootLoader\.hidden = true;/);
    // Austin 2026-12-23: no transition into the game.
    const css = read('style.css');
    assert.doesNotMatch(css, /boot-open|\.boot-loader \{ transition|\.boot-loader\.is-leaving/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.boot-tree[\s\S]*?\.boot-fly, \.boot-firefly \{ display: none; \}/);
  });

  it('the sun and the moon are always up, in one place: the tree grows in their light (Austin 2026-12-23)', () => {
    const css = read('style.css');
    const at = css.indexOf('\n.boot-orb {');
    assert.ok(at > 0);
    assert.doesNotMatch(css.slice(at, css.indexOf('}', at)), /transform|transition|animation/);
    assert.doesNotMatch(css, /--boot-orb-from|--boot-p[,)]/);
  });

  it('the day\'s seedling is in the page, up before the game\'s code, and is the day\'s tree', () => {
    for (const page of PAGES) {
      const html = read(page);
      const at = html.indexOf('<script id="boot-seedling">');
      assert.ok(at > html.indexOf('id="boot-tree"') && at < html.indexOf('js/boot-progress.js'), page);
      const code = html.slice(html.indexOf('>', at) + 1, html.indexOf('</script>', at));
      const plant = (search) => {
        const got = {};
        const tree = { setAttribute: (k, v) => { got[k] = v; }, appendChild: (i) => { got.src = i.src; } };
        vm.runInNewContext(code, { window: { location: { search } }, document: { getElementById: () => tree, createElement: () => ({}) }, Date, Math });
        return got;
      };
      assert.equal(plant('')['data-tree'], treeOfDay());
      assert.equal(plant('').src, treePicture(treeOfDay(), 1));
      assert.equal(plant('?x=1&boottree=egg')['data-tree'], 'egg');
      assert.equal(plant('?boottree=nope')['data-tree'], treeOfDay());
      // The scene shows without waiting for the drawing library, and the steps without waiting for the game.
      assert.match(html, /<script defer src="vendor\/pixi\//);
      assert.match(html, /<script async type="module" src="js\/boot-progress\.js/);
    }
  });
});

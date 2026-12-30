/** I825: eight pieces of furniture cut from Tiny Speck's old Large 4 house (js/gallery-furniture.js, tools/gallery-furniture). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => join(root, 'public', p);
/** The game's own copies: the keys home-decor.js loads them by, so there is one of each. */
const decorSrc = readFileSync(pub('js/home-decor.js'), 'utf8');
const key = (name) => decorSrc.match(new RegExp(`/${name}\\.js(\\?v=[0-9a-f]{8})?'`))?.[1] || '';
const G = await import(`../public/js/gallery-furniture.js${key('gallery-furniture')}`);
const U = await import(`../public/js/furniture-upgrades.js${key('furniture-upgrades')}`);
const D = await import('../public/js/home-decor.js?fresh=i825');
const N = await import('../public/js/home-night.js?fresh=i825');
const { default: CATALOG } = await import('../public/js/furniture-upgrades-data.js?fresh=i825').then((m) => ({ default: m.FURNITURE_UPGRADES }));

const built = JSON.parse(readFileSync(join(root, 'tools/gallery-furniture/built.json'), 'utf8')).pieces;

test('each is a paid style of its furniture, on sale at once, under an id nothing else has', () => {
  assert.equal(G.GALLERY_FURNITURE.length, 8);
  for (const { cls, id, row } of G.GALLERY_FURNITURE) {
    const own = Object.values(CATALOG[cls].upgrades).filter((r) => r.visible);
    assert.equal(CATALOG[cls].upgrades[id], undefined);
    assert.ok(own.filter((r) => r.credits === row.credits).length >= 4, `${cls} has styles at ${row.credits} credits`);
    assert.equal(U.FURNITURE_UPGRADES[cls].upgrades[id], row);
    assert.equal(Object.keys(U.FURNITURE_UPGRADES[cls].upgrades).filter((k) => CATALOG[cls].upgrades[k]).length, Object.keys(CATALOG[cls].upgrades).length, `${cls} keeps its own styles`);
    const offer = U.listUpgrades({ classTsid: cls }).find((r) => r.id === id);
    assert.ok(offer, `${row.name} is offered`);
    const piece = { classTsid: cls };
    assert.equal(U.applyUpgrade(piece, id, { currants: 0 }).ok, false, 'it is paid for');
    const got = U.applyUpgrade(piece, id, { currants: 1e6 });
    assert.deepEqual([got.ok, got.cost, piece.upgradeId], [true, row.credits * 1000, id]);
    assert.doesNotMatch(row.name, /[\u2013\u2014]|glitch/i);
  }
});

test('the pictures are there, their sizes are the ones the build wrote, and they have not changed since', () => {
  for (const { cls, id, row } of G.GALLERY_FURNITURE) {
    const b = built[`${cls}/${id}`];
    assert.deepEqual([row.art.w, row.art.h], [b.w, b.h]);
    assert.ok(existsSync(pub(row.art.path)));
    assert.equal(Boolean(row.art.lit), Boolean(b.lit), id);
    if (!b.lit) continue;
    const { path, ...box } = row.art.lit;
    assert.ok(existsSync(pub(path)));
    assert.deepEqual(box, b.lit);
  }
  execFileSync('python3', ['-I', join(root, 'tools/gallery-furniture/build.py'), '--check'], { stdio: 'pipe' });
});

test('the two lamps light a room as other lamps do, and only they do', () => {
  for (const { cls, id, row } of G.GALLERY_FURNITURE) {
    const light = N.lightFor(cls, id);
    if (!row.art.lit) {
      assert.equal(light, null, id);
      continue;
    }
    assert.deepEqual([light.kind, light.frame, light.radius], ['lamp', 'lit', N.lightFor(cls).radius]);
    assert.ok(light.fx > 0.3 && light.fx < 0.7);
  }
});

test('the bench and footstool are sat on, and things stand on the side table by its flowers, not on the air under the leaves', () => {
  const at = (cls, id, facingRight = true) => ({ placed: [{ id: 1, classTsid: cls, upgradeId: id, x: 400, y: 500, slot: 'floor', facingRight }] });
  for (const [cls, id] of [['furniture_bench', '9804'], ['furniture_stool', '9808'], ['furniture_sidetable', '9807']]) {
    const [line] = D.furniturePlatforms(at(cls, id));
    assert.ok(line, `${id} has a line to stand and sit on`);
    const h = D.surfaceHeight(cls, id);
    assert.equal(500 - line.y1, h, `${id}: things rest on the line players stand on`);
    const { row } = G.GALLERY_FURNITURE.find((p) => p.id === id);
    assert.ok(h > 40 && h < row.art.h);
  }
  // The table stands right of its picture's middle (the leaves reach left), and turns with it.
  const [line] = D.furniturePlatforms(at('furniture_sidetable', '9807'));
  const [flip] = D.furniturePlatforms(at('furniture_sidetable', '9807', false));
  assert.deepEqual([line.x1, line.x2], [393, 449]);
  assert.deepEqual([flip.x1, flip.x2], [351, 407]);
});

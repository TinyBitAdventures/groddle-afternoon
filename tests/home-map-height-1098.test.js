/**
 * #1098 (live report): in the apartment your street map dot floated up the wall. The dot was placed
 * on the map's height (the street's bounds: the scene's worldH, room and the air under it, 1552) and
 * the picture was drawn at the view's camera height (sourceWorldH: the room's 792), so the picture
 * was stretched to nearly twice its height under the dot. Now the picture and the dots read one
 * height (js/ui/street-minimap.js mapPictureHeight: the street's own, which mapGeometry uses), so a
 * player on the floor shows on the floor in every home: the house, a Tower floor, a party room, the
 * treehouse and the apartment (and on a street, where the two numbers were always one).
 * Run: node --test tests/home-map-height-1098.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mapGeometry, mapPictureHeight, snapshotStreetView, toMap } from '../public/js/ui/street-minimap.js?v=03dc9051';
import { APARTMENT } from '../public/js/apartment.js?v=fd52e92a';
import { TREEHOUSE } from '../public/js/treehouse.js?v=e5647c4e';
import { INTERIOR } from '../public/js/home-decor.js?v=e9618c62';

const root = join(import.meta.dirname, '..');

function node(props = {}) {
  const n = { position: { x: 0, y: 0, set(x, y) { this.x = x; this.y = y; } }, scale: { x: 1, y: 1, set(x, y) { this.x = x; this.y = y ?? x; } }, visible: true, destroyed: false, children: [], parent: null, ...props };
  return n;
}
const PIXI = {
  RenderTexture: { create: (o) => ({ ...o, destroyed: false, destroy() { this.destroyed = true; } }) },
  Matrix: class { constructor() { this.a = 1; this.d = 1; } scale(x, y) { this.a = x; this.d = y; return this; } translate() { return this; } },
};

/**
 * Where a floor at world y shows in the snapshot picture, in map px, and where the dot of a player
 * standing on it is drawn: the game's street bounds (game.js: a home scene's b is its worldH), the
 * map's geometry, and the picture's vertical scale as snapshotStreetView draws it.
 */
function floorAndDot(view, floorY, { left = 0 } = {}) {
  const street = { bounds: { l: 0, r: view.worldW, t: 0, b: view.worldH }, ...(left < 0 ? { mapLeft: left } : {}) };
  const geom = mapGeometry(street);
  const size = { width: Math.round(geom.w), height: Math.round(geom.mapH) };
  let sy = null;
  const renderer = { render: ({ transform }) => { if (sy == null) sy = transform.d; }, extract: { canvas: () => 'picture' } };
  assert.equal(snapshotStreetView(PIXI, renderer, view, size, { W: geom.W, H: geom.H, x0: geom.x0 }), 'picture');
  return { floor: floorY * sy * (geom.mapH / size.height), dot: toMap(geom, 0, floorY).y, geom };
}

const A = APARTMENT;
const KINDS = [
  // [kind, the scene's view as homes-feature builds it, a floor's y]
  ['house', { worldW: 2400, worldH: 900 }, INTERIOR.floorY],
  ['Tower floor', { worldW: 2600, worldH: 900 }, INTERIOR.floorY],
  ['party room', { worldW: 3000, worldH: 1000 }, 820],
  ['treehouse', { worldW: TREEHOUSE.yard.right, worldH: TREEHOUSE.yard.bottom }, TREEHOUSE.yard.floorY, TREEHOUSE.yard.left],
  // In the room (and on the balcony) the camera's height is the room's (sourceWorldH 792); the map is the whole place.
  ['apartment', { worldW: A.width, worldH: A.height + A.air.depth, sourceWorldH: A.height }, INTERIOR.floorY, A.air.left],
  ['street', { worldW: 4000, worldH: 1000, sourceWorldH: 1000 }, 900],
];

describe('#1098: the map\'s picture and its dots read one height', () => {
  for (const [kind, view, floorY, left = 0] of KINDS) {
    it(`${kind}: a player on the floor shows on the floor`, () => {
      const { floor, dot } = floorAndDot(view, floorY, { left });
      assert.ok(Math.abs(floor - dot) <= 1, `${kind}: floor at ${floor.toFixed(1)} map px, dot at ${dot}`);
    });
  }

  it('the reporter\'s apartment: the dot sat 2x above the floor (picture 792, dots 1552)', () => {
    const view = { worldW: A.width, worldH: A.height + A.air.depth, sourceWorldH: A.height };
    assert.equal(mapPictureHeight(view, view.worldH), 1552);
    const { floor, dot } = floorAndDot(view, 620, { left: A.air.left });
    assert.ok(Math.abs(floor - dot) <= 1);
  });

  it('with no street height the view\'s own is used (camera height first)', () => {
    assert.equal(mapPictureHeight({ worldH: 1552, sourceWorldH: 792 }), 792);
    assert.equal(mapPictureHeight({ worldH: 900 }), 900);
    assert.equal(mapPictureHeight({}), 0);
  });

  it('the game maps a home scene by its worldH, and the snapshot is handed that height', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /bounds: \{ l: 0, r: WORLD_W, t: 0, b: Number\(bgLayer\.worldH\) \|\| AUTHORED_VIEW_H \}/);
    const feat = readFileSync(join(root, 'public/js/features/street-minimap-feature.js'), 'utf8');
    assert.match(feat, /snapshotStreetView\(engine\.PIXI, engine\.renderer, engine\.streetView, size, \{\s*W: geom\?\.W,\s*H: geom\?\.H,/);
    const map = readFileSync(join(root, 'public/js/ui/street-minimap.js'), 'utf8');
    assert.match(map, /const H = mapPictureHeight\(view, streetH\);/);
  });
});

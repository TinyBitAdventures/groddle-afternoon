/**
 * Animated furniture styles (idea I394, #1060): the upgrade SWFs Glitch played as loops in rooms play
 * them in the remake (js/furniture-anim.js, data from tools/furniture-anim).
 *
 * - The data: every one of the 33 SWFs with a looping timeline is either a loop of its SWF's frame
 *   count at 30 fps, or listed as still because its frames never move (the eight Fireplaces); the
 *   atlases exist and are as many cells as the loop has different frames; frame 1's band lines up
 *   with the shipped still.
 * - The runtime, on the vendored Pixi: one clock, frames loaded only when a piece is on screen, the
 *   still under reduced motion and lite graphics, and the atlas given back when the room goes.
 * - The wiring: the room's furniture views, the style picker's preview and the cabinet window.
 * Run: node --test tests/furniture-anim.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { FURNITURE_ANIM, FURNITURE_ANIM_STILL } from '../public/js/furniture-anim-data.js?v=bdb23c9e';
import { FIREPLACE_FIRE } from '../public/js/fireplace-fire-data.js?v=5a1c203d';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=2441a970';

const ROOT = join(import.meta.dirname, '..');
const PUBLIC = join(ROOT, 'public');
const ANIM = JSON.parse(readFileSync(join(ROOT, 'tools/furniture-anim/anim.json'), 'utf8'));
const nameOf = (key) => {
  const [cls, id] = key.split('/');
  return FURNITURE_UPGRADES[cls]?.upgrades?.[id]?.name;
};

/** The 33 styles whose SWF has a loop (more than an iconic frame and a placed one), with its frames. */
const LOOPS = {
  'bag_furniture_cabinet/307': ['Spaceship Cabinet', 60],
  'bag_furniture_smallcabinet/308': ['Spaceship Small Cabinet', 60],
  'bag_furniture_wallcabinet/309': ['Spaceship Wall Cabinet', 60],
  'furniture_ceilingdeco/154': ['Fish Mobile', 180],
  'furniture_ceilingdeco/189': ['Wind Chimes', 184],
  'furniture_ceilingdeco/190': ['Disco Ball', 121],
  'furniture_ceilingdeco/379': ['Firebog Hanging Charms', 90],
  'furniture_ceilinglamp/276': ['Smiling Cat Chandelier', 24],
  'furniture_ceilinglamp/357': ['Firebog Lantern', 30],
  'furniture_ceilinglamp/424': ['Firefly Jars', 30],
  'furniture_coffeetable/194': ['Fish Tank Coffee Table', 200],
  'furniture_fireplace/713': ['Wood Burning Stove', 22],
  'furniture_fireplace/714': ['Steel Fire Pit', 22],
  'furniture_fireplace/715': ['Uralia Fireplace', 22],
  'furniture_fireplace/716': ['Cozy Country Fire Oven', 22],
  'furniture_fireplace/717': ['Modern Fireplace', 22],
  'furniture_fireplace/719': ['Hell Ablazing Fireplace', 22],
  'furniture_fireplace/720': ['Camp Fire Pit', 22],
  'furniture_fireplace/721': ['Foresty Fireplace', 22],
  'furniture_floorlamp/355': ['Firefly Jar Floor Lamp', 30],
  'furniture_roomdeco/193': ['Fish Tank', 249],
  'furniture_tabledeco/138': ['Creepy Candlestick', 24],
  'furniture_tabledeco/283': ['Glass Candles Centerpiece', 24],
  'furniture_tabledeco/297': ['Bamboo Tabletop Fountain', 120],
  'furniture_tabledeco/356': ['Firebog Fishbowl', 64],
  'furniture_tabledeco/358': ['Firebog Fire Bowl', 15],
  'furniture_tabledeco/423': ['Firefly Jar', 30],
  'furniture_tabledeco/708': ['Fire', 22],
  'furniture_tablelamp/188': ['Lava Lamp', 200],
  'furniture_tablelamp/425': ['Firefly Jar Table Lamp', 30],
  'furniture_walldeco/191': ['Cyanosphere LCD', 120],
  'furniture_walldeco/192': ['Ur2 Radar LCD', 120],
  'furniture_walldeco/296': ['Lion Head Fountain', 48],
};

/** The plain Fireplace's loop (no upgrade): its base SWF, not a style (tools/furniture-anim/render.py BASE_ID). */
const PLAIN_FIREPLACE = 'furniture_fireplace/base';

/** Frame 1 against the still, mean difference 0-255 (render.py ALIGN_MAX): past it the frames cover the whole still. */
const ALIGN_MAX = 4;

describe('I394: the animated styles', () => {
  it('33 SWF loops: each animated at its loop length, or still because no frame moves', () => {
    assert.equal(Object.keys(LOOPS).length, 33);
    // Beside the styles, the plain Fireplace's base SWF (lane animitems: tests/animitems.test.js).
    const styles = (keys) => keys.filter((k) => k !== PLAIN_FIREPLACE);
    assert.deepEqual(styles(Object.keys(ANIM)).sort(), Object.keys(LOOPS).sort(), 'render.py looked at every loop');
    const anim = styles(Object.keys(FURNITURE_ANIM));
    assert.deepEqual([...anim, ...FURNITURE_ANIM_STILL].sort(), Object.keys(LOOPS).sort());
    for (const [key, [name, frames]] of Object.entries(LOOPS)) {
      assert.equal(nameOf(key), name, key);
      assert.equal(ANIM[key].frames, frames, `${name}: frames`);
      const row = FURNITURE_ANIM[key];
      if (!row) continue;
      assert.equal(row.seq.length, frames, `${name}: the loop plays every frame`);
      assert.equal(row.swfFrames[1] - row.swfFrames[0] + 1, frames);
      assert.equal(row.fps, 30, `${name}: Glitch's stage rate`);
      assert.equal(new Set(row.seq).size, row.cells, `${name}: every cell is used`);
      assert.ok(row.seq.every((c) => c >= 0 && c < row.cells));
    }
  });

  it('the data module is current (tools/furniture-anim/build.mjs --check)', () => {
    execFileSync(process.execPath, [join(ROOT, 'tools/furniture-anim/build.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('the eight Fireplace styles are still (22 frames alike; the fire is its own piece), the other 25 play', () => {
    assert.deepEqual([...FURNITURE_ANIM_STILL].sort(), Object.keys(LOOPS).filter((k) => k.startsWith('furniture_fireplace/')).sort());
    // 25 styles and the plain Fireplace, whose hearth flickers (animitems).
    assert.equal(Object.keys(FURNITURE_ANIM).length, 26);
    assert.ok(FURNITURE_ANIM[PLAIN_FIREPLACE]);
    assert.ok(FURNITURE_ANIM['furniture_tabledeco/708'] && FURNITURE_ANIM['furniture_tabledeco/358'], 'the Fire and the Firebog Fire Bowl burn');
  });

  it('the Fish Tank Coffee Table: 200 frames, 6.7 s at 30 fps, every frame different', () => {
    const row = FURNITURE_ANIM['furniture_coffeetable/194'];
    assert.deepEqual(row.swfFrames, [1, 200]);
    assert.equal(row.cells, 200);
    assert.equal((row.seq.length / row.fps).toFixed(1), '6.7');
  });

  it('the label loops: Firebog Hanging Charms "loop", Wind Chimes "gentle"', () => {
    assert.deepEqual(FURNITURE_ANIM['furniture_ceilingdeco/379'].swfFrames, [1, 90]);
    assert.deepEqual(FURNITURE_ANIM['furniture_ceilingdeco/189'].swfFrames, [117, 300]);
  });

  it('the atlases exist at 1x (2x and 3x where they fit 4096 px), the cell grid fitting each', () => {
    for (const [key, row] of Object.entries(FURNITURE_ANIM)) {
      assert.ok(row.sheets[0], `${key}: 1x`);
      for (const [i, path] of row.sheets.entries()) {
        if (!path) continue;
        assert.ok(existsSync(join(PUBLIC, path)), path);
        const s = ANIM[key].sheets[String(i + 1)];
        assert.equal(s.w, row.cols * row.band[2] * (i + 1), `${path} width`);
        assert.equal(s.h, Math.ceil(row.cells / row.cols) * row.band[3] * (i + 1), `${path} height`);
        assert.ok(s.w <= 4096 && s.h <= 4096, path);
      }
    }
  });

  it("the still and the frames meet without a seam: frame 1 lines up with the still, or the band covers it all", () => {
    for (const [key, a] of Object.entries(ANIM)) {
      if (a.moves === false) continue;
      const [x, y, w, h] = a.band;
      const covers = x <= 0 && y <= 0 && x + w >= a.still[0] && y + h >= a.still[1];
      assert.ok(a.align < ALIGN_MAX || covers, `${key}: frame 1 against the still ${a.align}, band ${a.band}`);
    }
  });
});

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
let A;
let T;
const requested = [];
const atlasAsks = () => requested.filter((u) => u.includes('/furniture/anim/')).length;
before(async () => {
  PIXI = loadPixi();
  globalThis.PIXI = PIXI;
  globalThis.Image = class {
    set src(url) {
      this._src = url;
      requested.push(url);
      this.naturalWidth = 64;
      this.naturalHeight = 32;
      setTimeout(() => this.onload?.(), 0);
    }
    get src() { return this._src; }
  };
  T = await import('../public/js/textures.js?v=fd83a729');
  A = await import('../public/js/furniture-anim.js?v=a0f993d8');
});

const wait = () => new Promise((r) => setTimeout(r, 5));

/** A furniture view as homes-feature furnitureView draws one: a box holding the still, bottom-centre anchored. */
function piece(classTsid, id, { flip = false } = {}) {
  const art = FURNITURE_UPGRADES[classTsid].upgrades[id].art;
  const box = new PIXI.Container();
  const spr = new PIXI.Sprite(T.textureFromUrl(art.path));
  spr.anchor.set(0.5, 1);
  spr.scale.set(flip ? -1 : 1, 1);
  box.addChild(spr);
  const stage = new PIXI.Container();
  stage.addChild(box);
  box.x = 300;
  box.y = 300;
  return { box, spr, stage, handle: A.attachFurnitureAnim(PIXI, box, spr, classTsid, id) };
}

const SCREEN = { width: 1000, height: 600 };

describe('I394: the runtime', () => {
  it('a still style gets no loop; an animated one loads nothing until a tick sees it on screen', () => {
    assert.equal(A.furnitureAnim('furniture_chair', '1'), null);
    assert.equal(A.furnitureAnim('furniture_fireplace', '713'), null, 'a Fireplace stays still');
    const before = atlasAsks();
    const p = piece('furniture_tablelamp', '188');
    assert.ok(p.handle);
    assert.equal(atlasAsks(), before, 'attaching loads nothing');
    p.box.destroy({ children: true });
    A.tickFurnitureAnims(0, { screen: SCREEN });
    assert.equal(A.furnitureAnimState().pieces, 0);
  });

  it('plays on the one clock, a texture swap only when the frame changes, the still hidden but kept for hits', async () => {
    const a = piece('furniture_coffeetable', '194');
    const b = piece('furniture_coffeetable', '194', { flip: true });
    A.tickFurnitureAnims(0, { screen: SCREEN });
    await T.whenLoaded(a.spr.texture);
    await wait();
    A.tickFurnitureAnims(1000, { screen: SCREEN });
    const s = A.furnitureAnimState();
    assert.equal(s.pieces, 2);
    assert.equal(s.playing, 2);
    assert.equal(s.sheets, 1, 'two pieces of a style share one atlas');
    assert.deepEqual(s.frames, ['furniture_coffeetable/194:30', 'furniture_coffeetable/194:30'], '1 s at 30 fps: frame 30, both alike');
    assert.equal(a.spr.renderable, false);
    assert.equal(a.spr.visible, true, 'the still keeps its bounds for hovering and clicking');
    const layer = a.box.children.find((c) => c.label === 'furniture-anim');
    const band = layer.children.at(-1);
    const tex = band.texture;
    A.tickFurnitureAnims(1010, { screen: SCREEN });
    assert.equal(band.texture, tex, 'same frame: no swap');
    A.tickFurnitureAnims(1000 + 20000, { screen: SCREEN });
    assert.equal(A.furnitureAnimState().frames[0], 'furniture_coffeetable/194:30', 'three loops of 6.7 s later, the same frame');
    const row = FURNITURE_ANIM['furniture_coffeetable/194'];
    assert.equal(band.x, row.band[0]);
    assert.equal(band.y, row.band[1]);
    const flipped = b.box.children.find((c) => c.label === 'furniture-anim');
    assert.equal(flipped.scale.x, -1, 'a flipped piece mirrors its loop');
    assert.equal(flipped.x, row.still[0] / 2, "from the still's right edge");
    assert.equal(layer.x, -row.still[0] / 2);
    assert.equal(layer.y, -row.still[1]);
    // Leaving the room frees the frames.
    const loads = A.furnitureAnimState();
    a.stage.destroy({ children: true });
    A.tickFurnitureAnims(9000, { screen: SCREEN });
    assert.equal(A.furnitureAnimState().sheets, 1, 'the other piece still holds it');
    b.stage.destroy({ children: true });
    A.tickFurnitureAnims(9100, { screen: SCREEN });
    const after = A.furnitureAnimState();
    assert.equal(after.pieces, 0);
    assert.equal(after.sheets, 0);
    assert.equal(after.frees, loads.frees + 1, 'the atlas went back through releaseTexture');
  });

  it('a piece off screen, or a hidden tab, stays on its frame', async () => {
    const p = piece('furniture_tablelamp', '188');
    A.tickFurnitureAnims(0, { screen: SCREEN });
    await T.whenLoaded(p.spr.texture);
    await wait();
    A.tickFurnitureAnims(500, { screen: SCREEN });
    const at = A.furnitureAnimState().frames[0];
    A.tickFurnitureAnims(900, { screen: SCREEN, hidden: true });
    assert.equal(A.furnitureAnimState().frames[0], at, 'hidden tab');
    p.box.x = 5000;
    A.tickFurnitureAnims(1200, { screen: SCREEN });
    A.tickFurnitureAnims(1500, { screen: SCREEN });
    assert.equal(A.furnitureAnimState().frames[0], at, 'off screen');
    p.box.x = 300;
    A.tickFurnitureAnims(1800, { screen: SCREEN });
    assert.notEqual(A.furnitureAnimState().frames[0], at, 'back on screen, on the clock again');
    p.stage.destroy({ children: true });
    A.tickFurnitureAnims(2000, { screen: SCREEN });
  });

  it('reduced motion and lite graphics keep the still frame and load nothing', async () => {
    for (const set of [() => A.setFurnitureAnimReducedMotion(true), () => A.setFurnitureAnimLite(true)]) {
      set();
      const before = atlasAsks();
      const p = piece('furniture_ceilinglamp', '424');
      A.tickFurnitureAnims(0, { screen: SCREEN });
      await wait();
      A.tickFurnitureAnims(500, { screen: SCREEN });
      assert.equal(atlasAsks(), before, 'no atlas asked for');
      assert.equal(p.spr.renderable, true);
      assert.equal(A.furnitureAnimState().playing, 0);
      p.stage.destroy({ children: true });
      A.tickFurnitureAnims(600, { screen: SCREEN });
      A.setFurnitureAnimReducedMotion(null);
      A.setFurnitureAnimLite(false);
    }
  });

  it('#1898: in lite graphics a fire flickers, 8 times a second, and the lamp beside it stays still', async () => {
    assert.equal(A.LITE_FIRE_FPS, 8);
    A.setFurnitureAnimLite(true);
    const fire = piece('furniture_tabledeco', '708');
    // A lit plain Fireplace's fire, as js/fireplace-view.js draws it.
    const own = FIREPLACE_FIRE[''];
    const hearth = { stage: new PIXI.Container(), box: new PIXI.Container(), spr: new PIXI.Sprite(T.textureFromUrl(own.path)) };
    hearth.box.addChild(hearth.spr);
    hearth.stage.addChild(hearth.box);
    A.attachFurnitureAnim(PIXI, hearth.box, hearth.spr, 'furniture_fireplace', 'lit', { row: own });
    const lamp = piece('furniture_tablelamp', '188');
    A.tickFurnitureAnims(0, { screen: SCREEN });
    await Promise.all([fire, hearth].map((p) => T.whenLoaded(p.spr.texture)));
    await wait();
    const frames = [];
    for (let t = 1000; t < 2000; t += 16) {
      A.tickFurnitureAnims(t, { screen: SCREEN });
      frames.push(A.furnitureAnimState().frames);
    }
    for (const i of [0, 1]) {
      const changes = frames.filter((f, k) => k && f[i] !== frames[k - 1][i]).length;
      assert.ok(changes >= 7 && changes <= 8, `${frames[0][i]}: ${changes} changes in a second`);
    }
    assert.equal(A.furnitureAnimState().playing, 2);
    assert.ok(frames.every((f) => f[2] === 'furniture_tablelamp/188:-1'), 'the Lava Lamp never plays');
    assert.equal(lamp.spr.renderable, true);
    // Reduced motion wins.
    A.setFurnitureAnimReducedMotion(true);
    A.tickFurnitureAnims(2100, { screen: SCREEN });
    assert.deepEqual([A.furnitureAnimState().playing, A.furnitureAnimState().sheets], [0, 0]);
    assert.equal(fire.spr.renderable, true);
    A.setFurnitureAnimReducedMotion(null);
    A.setFurnitureAnimLite(false);
    // Full graphics: every loop, on the clock as it was.
    A.tickFurnitureAnims(3000, { screen: SCREEN });
    await wait();
    A.tickFurnitureAnims(3300, { screen: SCREEN });
    assert.equal(A.furnitureAnimState().playing, 3);
    for (const p of [fire, hearth, lamp]) p.stage.destroy({ children: true });
    A.tickFurnitureAnims(3400, { screen: SCREEN });
  });

  it('#1898: in lite graphics a room with no fire measures, loads and draws nothing', () => {
    A.setFurnitureAnimLite(true);
    const before = atlasAsks();
    const p = piece('furniture_ceilinglamp', '424');
    let measured = 0;
    p.box.getBounds = () => { measured += 1; return null; };
    for (let t = 0; t < 2000; t += 16) A.tickFurnitureAnims(t, { screen: SCREEN });
    assert.deepEqual([measured, atlasAsks() - before, p.box.children.length], [0, 0, 1]);
    p.stage.destroy({ children: true });
    A.tickFurnitureAnims(2100, { screen: SCREEN });
    A.setFurnitureAnimLite(false);
  });

  it('#1898: fires only: every Fireplace, the Tabletop Fire and the Fire Bowl', () => {
    for (const id of Object.keys(FIREPLACE_FIRE)) assert.equal(A.isFireAnim(`furniture_fireplace/lit${id}`), true);
    assert.deepEqual(Object.keys(FURNITURE_ANIM).filter(A.isFireAnim).sort(), ['furniture_fireplace/base', 'furniture_tabledeco/358', 'furniture_tabledeco/708']);
  });

  it('turning reduced motion on mid-loop gives the frames back and shows the still', async () => {
    const p = piece('furniture_walldeco', '191');
    A.tickFurnitureAnims(0, { screen: SCREEN });
    await T.whenLoaded(p.spr.texture);
    await wait();
    A.tickFurnitureAnims(100, { screen: SCREEN });
    assert.equal(A.furnitureAnimState().playing, 1);
    A.setFurnitureAnimReducedMotion(true);
    A.tickFurnitureAnims(200, { screen: SCREEN });
    const s = A.furnitureAnimState();
    assert.equal(s.playing, 0);
    assert.equal(s.sheets, 0);
    assert.equal(p.spr.renderable, true);
    A.setFurnitureAnimReducedMotion(null);
    p.stage.destroy({ children: true });
    A.tickFurnitureAnims(300, { screen: SCREEN });
  });

  it('picks the nearest atlas density to the back buffer: 1x, 2x, 3x (or the next down)', () => {
    const row = FURNITURE_ANIM['furniture_coffeetable/194'];
    assert.equal(A.animSheetUrl(row, 1), row.sheets[0]);
    assert.equal(A.animSheetUrl(row, 1.33), row.sheets[0], 'a 1280 px window: the nearest density');
    assert.equal(A.animSheetUrl(row, 2), row.sheets[1]);
    assert.equal(A.animSheetUrl(row, 3), row.sheets[2] || row.sheets[1]);
    const mobile = FURNITURE_ANIM['furniture_ceilingdeco/154'];
    assert.deepEqual([mobile.sheets[1], mobile.sheets[2]], [null, null], 'the Fish Mobile replaces its whole still, 180 frames: only 1x fits 4096 px');
    assert.equal(A.animSheetUrl(mobile, 3), mobile.sheets[0], 'so a sharper screen falls back to it');
  });

  it('the still round the band: four pieces inside the still, none over the band', () => {
    const row = FURNITURE_ANIM['furniture_coffeetable/194'];
    const parts = A.stillAroundBand(row);
    const area = parts.reduce((n, r) => n + r.w * r.h, 0);
    const [W, H] = row.still;
    const [bx, by, bw, bh] = row.band;
    const inside = (Math.min(W, bx + bw) - Math.max(0, bx)) * (Math.min(H, by + bh) - Math.max(0, by));
    assert.equal(area + inside, W * H);
  });
});

describe('I394: where furniture is drawn', () => {
  const read = (p) => readFileSync(join(PUBLIC, p), 'utf8');
  it("the room's furniture views (houses, treehouses, apartments, Tower floors) attach the loop and tick it", () => {
    const homes = read('js/features/homes-feature.js');
    const view = homes.slice(homes.indexOf('function furnitureView('), homes.indexOf('function addFramedSnap('));
    assert.match(view, /attachFurnitureAnim\(PIXI, box, spr, item\.classTsid, upgradeId\)/);
    assert.match(homes, /tickFurnitureAnims\(now, \{ screen: engine\.renderer\?\.screen/);
    assert.match(homes, /setFurnitureAnimLite\(engine\.canvas\?\.dataset\?\.liteMemory === '1'\)/);
  });
  it('the encyclopedia: an animated style card carries its key and the page loads the page animator', () => {
    const page = read('encyclopedia/items/furniture_coffeetable/index.html');
    assert.match(page, /data-furn-anim="furniture_coffeetable\/194"/);
    // After the data map and its hook (tests/data-versions.test.js), as the catalog page's own script.
    assert.match(page, /<script src="\.\.\/\.\.\/\.\.\/js\/data-urls\.js\?v=[0-9a-f]{8}"><\/script>[\s\S]*<script type="module" src="\.\.\/anim-preview\.js\?v=[0-9a-f]{8}"><\/script>/);
    // #1060: the page's preview script (encyclopedia/items/anim-preview.js) plays the style cards too.
    assert.match(read('encyclopedia/items/anim-preview.js'), /import \{ animateStyleImgs \} from '\.\.\/\.\.\/js\/furniture-anim-img\.js\?v=[0-9a-f]{8}';[\s\S]*animateStyleImgs\(document, ROOT\);/);
    assert.doesNotMatch(read('encyclopedia/items/furniture_chair/index.html'), /anim-preview\.js/, 'a page with no animated style loads none');
    assert.doesNotMatch(read('js/furniture-anim-img.js'), /textures\.js|pixi/i, 'a page loads no game modules for it');
  });
  it("the style picker's preview and the cabinet window play it too", () => {
    assert.match(read('js/furniture-upgrade-picker.js'), /animateStyleImg\(previewImg, current\.piece\?\.classTsid, chosen\.id\)/);
    assert.match(read('js/features/home-storage-feature.js'), /onArt: \(img\) => animateStyleImg\(img, row\.classTsid, row\.upgradeId\)/);
    assert.match(read('js/ui/storage-windows.js'), /opts\.onArt\?\.\(img\)/);
  });
});

/**
 * I468 (owe #160): Move bags and gift boxes forward and back on house floors across the four
 * furniture depth bands (`bookshelf -65`, `chair -30`, `rug/walk 0`, `front +20`), interleaving
 * cleanly with floor furniture (like the Glitchmas Tree) in `home-furniture` and
 * `home-furniture-front`, and preserving their depth band on reload and visits.
 *
 * Run:
 *   GRODDLE_BROWSER_LOCK=~/.cache/groddle/locks/browser node tools/qa/browser-lock.mjs run -- \
 *     node --test tests/house-floor-bag-depth-i468.test.js
 * Save visual verification screenshot:
 *   I468_SHOT=/tmp/i468-tree-presents.png ...
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

import {
  FLOOR_DEPTH_BANDS,
  INTERIOR,
  PLAT_DEPTH,
  createHomeDecorState,
  floorBandAtY,
  floorBandOfY,
  floorBandSlots,
  isFloorBandStack,
  isFloorDepthBag,
  placeFurniture,
  platLineY,
  renderOrder,
  settleStacks,
  stackSurfaceAt,
} from '../public/js/home-decor.js?v=3b05f44a';
import { hasFloorLineAt, restingStackYAt } from '../public/js/walk-surface.js?v=a5f17b4c';
import { homeLiveParts, changedHomeKinds, homeLivePrints } from '../public/js/home-live.js?v=733b0237';
import { ownerStacksFor } from '../public/js/neighbours-mp.js?v=76d52665';
import { STACK_FIELDS } from '../public/js/home-arrange.js?v=72afa4ce';
import { settleStacksOntoFloor } from '../public/js/features/homes-feature.js?v=b757a89c';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const FLOOR = INTERIOR.floorY;
const BAND_Y = Object.freeze({
  bookshelf: FLOOR + PLAT_DEPTH.bookshelf, // 555
  chair: FLOOR + PLAT_DEPTH.chair,         // 590
  rug: FLOOR + PLAT_DEPTH.rug,             // 620
  front: FLOOR + PLAT_DEPTH.front,         // 640
});

let chromium = null;
try {
  await import('../tools/qa/playwright-env.mjs?v=00000000');
  chromium = (await import('playwright')).chromium;
} catch { /* no Playwright */ }

const HOMES = async () => {
  const idx = await (await fetch('/js/features/index.js')).text();
  return (await import(`/js/features/${idx.match(/homes-feature\.js\?v=[0-9a-f]+/)[0]}`)).homesFeature;
};

describe('I468 unit: bags and gift boxes on house floor depth bands', () => {
  it('isFloorDepthBag matches pack bags and Gift Boxes only', () => {
    for (const cls of [
      'bag_gift_box',
      'bag_gift_box_wrapped',
      'bag_generic',
      'bag_generic_pink',
      'bag_bigger',
      'bag_bigger_blue',
      'bag_toolbox_red',
      'bag_spicerack',
      'bag_alchemistry_kit',
      'bag_cubimal_case',
      'bag_elemental_pouch',
      'bag_greeter_badge',
    ]) {
      assert.equal(isFloorDepthBag(cls), true, cls);
    }
    for (const cls of ['cherry', 'plank', 'note', 'npc_cubimal_chick', 'furniture_chair', 'glitchmas_tree', '']) {
      assert.equal(isFloorDepthBag(cls), false, cls);
    }
  });

  it('floorBandAtY snaps across all four bands matching furniture rules, and floorBandOfY recognizes only band lines', () => {
    assert.deepEqual([...FLOOR_DEPTH_BANDS], ['bookshelf', 'chair', 'rug', 'front']);
    assert.equal(floorBandAtY(500), 'bookshelf');
    assert.equal(floorBandAtY(555), 'bookshelf');
    assert.equal(floorBandAtY(564), 'bookshelf'); // within PLAT_UNDER_ALLOWANCE (10)
    assert.equal(floorBandAtY(566), 'chair');
    assert.equal(floorBandAtY(590), 'chair');
    assert.equal(floorBandAtY(605), 'rug');
    assert.equal(floorBandAtY(620), 'rug');
    assert.equal(floorBandAtY(635), 'front');
    assert.equal(floorBandAtY(640), 'front');
    assert.equal(floorBandAtY(670), 'front');
    assert.equal(floorBandAtY(null), 'rug');

    assert.equal(floorBandOfY(BAND_Y.bookshelf), 'bookshelf');
    assert.equal(floorBandOfY(BAND_Y.chair), 'chair');
    assert.equal(floorBandOfY(BAND_Y.rug), 'rug');
    assert.equal(floorBandOfY(BAND_Y.front), 'front');
    // Fresh takeable_drop (floorY - 20 = 600), Oct floating (546), back yard (680), roof (192) are NOT band lines.
    for (const y of [600, 546, 680, 192]) {
      assert.equal(floorBandOfY(y), null, `y=${y} is not a floor band`);
    }
  });

  it('stackSurfaceAt snaps floor-depth bags to all four bands while keeping tables/shelves and ordinary items intact', () => {
    const state = createHomeDecorState({ storage: { glitchmas_tree: 1, furniture_table: 1 } });
    placeFurniture(state, {}, 'glitchmas_tree', { x: 300, plat: 'chair' });
    const table = placeFurniture(state, {}, 'furniture_table', { x: 700, plat: 'bookshelf' }).item;

    // Behind/around the Glitchmas Tree (no surface): snaps to all four depth bands.
    for (const band of FLOOR_DEPTH_BANDS) {
      const hit = stackSurfaceAt(state, 310, BAND_Y[band], { floorBands: true });
      assert.equal(hit.on, null, band);
      assert.equal(hit.y, platLineY(band), band);
      assert.equal(hit.plat, band, band);
    }
    // Ordinary items (floorBands: false) always land on INTERIOR.floorY.
    assert.equal(stackSurfaceAt(state, 310, BAND_Y.bookshelf).y, FLOOR);
    assert.equal(stackSurfaceAt(state, 310, BAND_Y.front).y, FLOOR);

    // Dragging a bag onto a table top STILL lands on the table.
    const onTable = stackSurfaceAt(state, 700, table.y - 60, { floorBands: true });
    assert.equal(onTable.on, table.id);
    assert.ok(onTable.y < BAND_Y.bookshelf);
  });

  it('settleStacks, settleStacksOntoFloor and restingStackYAt preserve floor-band bags and settle everything else', () => {
    const x0 = 1000;
    const state = createHomeDecorState({ storage: { furniture_chair: 1, furniture_table: 1 } });
    placeFurniture(state, {}, 'furniture_chair', { x: 300, plat: 'chair' });
    const table = placeFurniture(state, {}, 'furniture_table', { x: 600, plat: 'bookshelf' }).item;
    const lines = [
      { id: 'back-yard', x1: 0, y1: 680, x2: x0, y2: 680, pc_perm: -1 },
      { id: 'home-floor', x1: x0, y1: FLOOR, x2: x0 + 1200, y2: FLOOR, pc_perm: -1 },
    ];

    assert.equal(hasFloorLineAt(lines, x0 + 300, FLOOR), true);
    assert.equal(hasFloorLineAt(lines, 500, FLOOR), false);

    const rows = [
      { id: 'g-back', classTsid: 'bag_gift_box_wrapped', count: 1, x: x0 + 300, y: BAND_Y.bookshelf },
      { id: 'g-chair', classTsid: 'bag_bigger', count: 1, x: x0 + 300, y: BAND_Y.chair },
      { id: 'g-front', classTsid: 'bag_gift_box', count: 1, x: x0 + 300, y: BAND_Y.front },
      { id: 'g-fresh', classTsid: 'bag_bigger', count: 1, x: x0 + 400, y: FLOOR - 20 }, // fresh drop at feet-20
      { id: 'g-yard', classTsid: 'bag_bigger', count: 1, x: 500, y: BAND_Y.front },       // outside room in yard
      { id: 'cherry-front', classTsid: 'cherry', count: 5, x: x0 + 420, y: BAND_Y.front },
      { id: 'g-table', classTsid: 'bag_gift_box_wrapped', count: 1, x: x0 + 600, y: 500, on: table.id },
    ];

    // settleStacks must NOT adopt the bookshelf/chair bags onto the nearby chair surface.
    settleStacks(state, rows, x0);
    settleStacksOntoFloor(rows, lines, state, x0);

    assert.equal(rows[0].y, BAND_Y.bookshelf, 'wrapped gift box keeps bookshelf band');
    assert.equal(rows[0].on, undefined, 'not adopted onto chair');
    assert.equal(rows[1].y, BAND_Y.chair, 'bigger bag keeps chair band');
    assert.equal(rows[1].on, undefined);
    assert.equal(rows[2].y, BAND_Y.front, 'gift box keeps front band');
    assert.equal(rows[3].y, FLOOR, 'fresh non-band drop settles onto walk floor');
    assert.equal(rows[4].y, 680, 'yard bag settles onto yard ground');
    assert.equal(rows[5].y, FLOOR, 'ordinary cherry settles onto walk floor');
    assert.equal(rows[6].on, table.id, 'bag on table stays on table');

    // restingStackYAt respects floorBand inside rooms only.
    assert.equal(restingStackYAt(lines, x0 + 300, BAND_Y.bookshelf, { place: 'room', floorBand: true }), BAND_Y.bookshelf);
    assert.equal(restingStackYAt(lines, x0 + 300, BAND_Y.front, { place: 'room', floorBand: true }), BAND_Y.front);
    assert.equal(restingStackYAt(lines, x0 + 300, BAND_Y.bookshelf, { place: 'room', floorBand: false }), FLOOR);
    assert.equal(isFloorBandStack(rows[0], { x0, roomW: 1200 }), true);
    assert.equal(isFloorBandStack(rows[4], { x0, roomW: 1200 }), false);
  });

  it('floorBandSlots interleaves cleanly with rug, bookshelf, chair and front furniture', () => {
    const state = createHomeDecorState({ storage: { furniture_rug: 1, furniture_bookcase: 1, glitchmas_tree: 2 } });
    const rug = placeFurniture(state, {}, 'furniture_rug', { x: 300 }).item;
    const book = placeFurniture(state, {}, 'furniture_bookcase', { x: 200, plat: 'bookshelf' }).item;
    const tree = placeFurniture(state, {}, 'glitchmas_tree', { x: 300, plat: 'chair' }).item;
    const frontTree = placeFurniture(state, {}, 'glitchmas_tree', { x: 350, plat: 'front' }).item;

    const ordered = renderOrder(state);
    const idx = (id) => ordered.findIndex((r) => r.id === id);
    const slots = floorBandSlots(ordered);

    // Order in back layer: rug < bookcase < bookshelf bag < chair Glitchmas Tree < chair bag
    assert.ok(idx(rug.id) < slots.bookshelf, 'bookshelf bag over rug');
    assert.ok(idx(book.id) < slots.bookshelf, 'bookshelf bag after bookshelf furniture');
    assert.ok(slots.bookshelf < idx(tree.id), 'bookshelf bag BEHIND chair Glitchmas Tree');
    assert.ok(idx(tree.id) < slots.chair, 'chair bag IN FRONT OF chair Glitchmas Tree');
    // Front layer: front tree < front bag
    assert.ok(idx(frontTree.id) < slots.front, 'front bag after front furniture');

    // Empty room still keeps bookshelf strictly behind chair.
    const emptySlots = floorBandSlots([]);
    assert.ok(emptySlots.bookshelf < emptySlots.chair);
  });

  it('home-live, STACK_FIELDS, ownerStacksFor and site Neighbours::stackRows preserve floor-band y', () => {
    assert.ok(STACK_FIELDS.includes('y'));
    const save = { systems: { home: { owned: true }, features: { homes: { decor: {} } } } };
    const before = homeLivePrints(save, { RH_HOME_INT: [{ id: 'w1', classTsid: 'bag_gift_box_wrapped', count: 1, x: 1300, y: BAND_Y.rug }] });
    const after = homeLivePrints(save, { RH_HOME_INT: [{ id: 'w1', classTsid: 'bag_gift_box_wrapped', count: 1, x: 1300, y: BAND_Y.bookshelf }] });
    assert.deepEqual(changedHomeKinds(before, after), ['home'], 'depth change triggers live home refresh');
    assert.equal(homeLiveParts(save, { RH_HOME_INT: [{ id: 'w1', classTsid: 'bag_gift_box_wrapped', count: 1, x: 1300, y: BAND_Y.front }] }).home.stacks.RH_HOME_INT[0][4], BAND_Y.front);

    const visitStacks = ownerStacksFor({ owner: { id: 7, name: 'Host' }, stacks: [{ id: 'w1', place: 'house', c: 'bag_gift_box_wrapped', n: 1, x: 300, y: BAND_Y.bookshelf }] }, 'interior', { floor: 0, roomX: 1000, tsid: 'MPH_7_IN' });
    assert.equal(visitStacks[0].y, BAND_Y.bookshelf);

    if (HAS_SITE && HAS_PHP && existsSync(join(SITE_DIR, 'src/Neighbours.php'))) {
      const code = `
        require ${JSON.stringify(join(SITE_DIR, 'src/Neighbours.php'))};
        $dropped = json_decode(${JSON.stringify(JSON.stringify({ streets: { RH_HOME_INT: [
          { id: 'w1', classTsid: 'bag_gift_box_wrapped', count: 1, x: 1300, y: BAND_Y.bookshelf },
          { id: 'w2', classTsid: 'bag_bigger', count: 1, x: 1340, y: BAND_Y.front },
        ] } }))});
        $homes = (object) ['houseX' => 1000];
        echo json_encode(Groddle\\Minn\\Neighbours::stackRows($dropped, $homes));
      `;
      const rows = JSON.parse(execFileSync(PHP, ['-r', code], { encoding: 'utf8' }));
      assert.deepEqual(rows.map((r) => [r.c, r.x, r.y]), [
        ['bag_gift_box_wrapped', 300, BAND_Y.bookshelf],
        ['bag_bigger', 340, BAND_Y.front],
      ]);
    }
  });
});

describe('I468 Chrome: move wrapped Gift Box and Bigger Bag across all 4 depth bands around Glitchmas Tree', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { launchBrowser, openBrowser } = await import('../tools/qa/browser.mjs?v=00000000');
    const { lockStatus } = await import('../tools/qa/browser-lock.mjs?v=00000000');
    const { startServer } = await import('../tools/qa/serve.mjs?v=00000000');
    h.server = await startServer({ root: join(root, 'public') });
    // Reuse the browser lock if an ancestor process (browser-lock.mjs run --) already holds it.
    const heldByAncestor = (ownerPid) => {
      if (!ownerPid) return false;
      let pid = process.ppid;
      for (let i = 0; i < 8 && pid > 1; i++) {
        if (pid === ownerPid) return true;
        try {
          const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
          const rest = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
          pid = Number(rest[1]) || 0;
        } catch { break; }
      }
      return false;
    };
    const st = lockStatus();
    if (st.held && heldByAncestor(st.owner?.pid)) {
      const browser = await launchBrowser();
      h.chrome = { browser, close: () => browser.close().catch(() => {}) };
    } else {
      h.chrome = await openBrowser({ label: 'house-floor-bag-depth-i468', waitMs: 30 * 60_000 });
    }
    h.kill = setTimeout(() => h.chrome.close(), 170_000);
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(20000);
    h.pageErrors = [];
    h.page.on('pageerror', (e) => h.pageErrors.push(String(e.message || e)));
    h.port = h.server.address().port;
  });

  after(async () => {
    clearTimeout(h.kill);
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  /** Walk the full Pixi scene in real draw order and report tree, player, and every dropped bag/box. */
  const probeScene = (treeId) => h.page.evaluate(async ({ treeId, src }) => {
    // eslint-disable-next-line no-eval
    const homes = await (0, eval)(src)();
    const st = homes._state();
    const view = st.scene.furnitureViews.get(treeId);
    const entityLayer = view?.parent?.parent;
    let top = entityLayer;
    while (top?.parent) top = top.parent;
    const order = [];
    const walk = (o) => {
      if (!o || o.visible === false) return;
      order.push(o);
      const kids = o.sortableChildren
        ? o.children.map((c, i) => [c, i]).sort((a, b) => (a[0].zIndex || 0) - (b[0].zIndex || 0) || a[1] - b[1]).map(([c]) => c)
        : o.children;
      for (const c of kids) walk(c);
    };
    walk(top);
    const player = entityLayer?.children.find((c) => c.zIndex === 50 && 'walkPhase' in c) || null;
    const layerOf = (o) => {
      for (let n = o; n; n = n.parent) if (n.parent === entityLayer) return n.label || `z${n.zIndex}`;
      return 'other';
    };
    const drawn = (o) => {
      for (let n = o; n; n = n.parent) if (n.destroyed || n.visible === false || n.culled || n.renderable === false) return false;
      return true;
    };
    const stacks = order.filter((o) => o.label === 'world-item-stack').map((spr) => ({
      id: spr.worldItemId,
      x: Math.round(spr.x),
      y: Math.round(spr.y),
      band: spr.floorBand || '',
      layer: layerOf(spr),
      slot: spr.parent?.label || '',
      order: order.indexOf(spr),
      drawn: drawn(spr),
    }));
    const saved = JSON.parse(localStorage.getItem('groddle_dropped_items_v1') || '{}');
    return {
      treeOrder: order.indexOf(view),
      treeLayer: layerOf(view),
      playerOrder: order.indexOf(player),
      stacks,
      savedRows: (saved.streets?.RH_HOME_INT || []).map((r) => ({ id: r.id, cls: r.classTsid, x: Math.round(r.x), y: Math.round(r.y), on: r.on ?? null })),
    };
  }, { treeId, src: `(${HOMES})` });

  /** Exact client coordinates for a world point using the game's exact canvas frame ratio. */
  const clientAt = (wx, wy) => h.page.evaluate(async ({ wx, wy, src }) => {
    // eslint-disable-next-line no-eval
    const homes = await (0, eval)(src)();
    const st = homes._state();
    const entityLayer = st.scene.furnitureLayer.parent;
    const canvas = document.querySelector('canvas');
    const rect = canvas.getBoundingClientRect();
    const tree = st.decor.placed.find((r) => r.classTsid === 'glitchmas_tree') || st.decor.placed[0];
    const ref = globalThis.groddleHomePiece(tree.id);
    const x0 = st.scene.furnitureLayer.x;
    const gpCenter = entityLayer.toGlobal({ x: tree.x + x0, y: tree.y });
    const gpRight = entityLayer.toGlobal({ x: tree.x + x0 + 135 / 2, y: tree.y });
    const gpLeft = entityLayer.toGlobal({ x: tree.x + x0 - 135 / 2, y: tree.y });
    const k = (gpRight.x - gpLeft.x) / (ref.right - ref.left);
    const gp = entityLayer.toGlobal({ x: wx, y: wy });
    void gpCenter;
    return { x: rect.left + gp.x / k, y: rect.top + gp.y / k };
  }, { wx, wy, src: `(${HOMES})` });

  /** Drag a stack in Decorate from its current center to a target world (wx, wy). */
  const dragStackTo = async (stackId, targetWx, targetWy) => {
    const from = await h.page.evaluate(({ id }) => {
      const saved = JSON.parse(localStorage.getItem('groddle_dropped_items_v1') || '{}');
      const row = (saved.streets?.RH_HOME_INT || []).find((r) => r.id === id);
      return row ? { x: row.x, y: row.y } : null;
    }, { id: stackId });
    assert.ok(from, `stack ${stackId} exists`);
    // Grab near the middle of the stack (20 px above its foot), matching real clicks.
    const grabOffset = 20;
    const start = await clientAt(from.x, from.y - grabOffset);
    const end = await clientAt(targetWx, targetWy - grabOffset);
    await h.page.mouse.move(start.x, start.y);
    await h.page.mouse.down();
    // Move smoothly in steps so DRAG_DIST triggers cleanly and preview updates.
    await h.page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 6 });
    await h.page.mouse.move(end.x, end.y, { steps: 8 });
    await h.page.waitForTimeout(80);
    const mark = await h.page.evaluate(() => document.querySelector('canvas')?.dataset.homePackMark || '');
    await h.page.mouse.up();
    await h.page.waitForTimeout(160);
    return mark;
  };

  it('drags a wrapped Gift Box and Bigger Bag across all 4 bands, keeps depth on horizontal drag, and preserves depth on reload', { timeout: 120_000 }, async () => {
    const base = `http://127.0.0.1:${h.port}/play/?autostart=1&questoffer=off&hstip=0&prompt=off&awardautoclose=1&homedemo=decorate&homesegments=10&timedemo=day`;
    await h.page.goto(`${base}&resetgame=1&fresh=1`);
    await h.page.waitForFunction(() => globalThis.groddleHomePieces?.list?.().length && globalThis.groddleKeepsake?.place, null, { timeout: 40_000 });
    await h.page.waitForTimeout(900);

    // Leave Decorate briefly so groddleKeepsake.place runs, clear starter clutter around x = 420,
    // and stand a lit, strung Glitchmas Tree on the `chair` band (y = 590).
    for (let k = 0; k < 3 && await h.page.evaluate(() => globalThis.groddleHomePieces.mode?.()); k++) {
      await h.page.keyboard.press('Escape');
      await h.page.waitForTimeout(250);
    }
    const setup = await h.page.evaluate(async ({ src }) => {
      // eslint-disable-next-line no-eval
      const homes = await (0, eval)(src)();
      const st = homes._state();
      // Move any existing pieces near x = 250..600 out of the way so the tree & presents are clear.
      for (const p of st.decor.placed) {
        if (p.x >= 220 && p.x <= 620 && p.slot !== 'rug' && p.slot !== 'ceiling') p.x = 880;
      }
      const treeId = globalThis.groddleKeepsake.place(420, true);
      const tree = st.decor.placed.find((r) => r.id === treeId);
      tree.plat = 'chair';
      tree.y = 620 - 30;
      tree.strung = true;
      globalThis.groddleHomePieces.style(treeId, '');
      const x0 = st.scene.furnitureLayer.x;
      return { treeId, x0 };
    }, { src: `(${HOMES})` });

    // Unload game.js first so its pagehide save does not overwrite our seeded droppedItems, then seed
    // wrapped Gift Boxes (with contents) and a named Bigger Bag on the walk line (620).
    await h.page.goto(`http://127.0.0.1:${h.port}/`);
    await h.page.evaluate(({ x0 }) => {
      const dropped = {
        version: 1,
        nextId: 10,
        streets: {
          RH_HOME_INT: [
            { id: 'gift-main', streetTsid: 'RH_HOME_INT', classTsid: 'bag_gift_box_wrapped', count: 1, x: x0 + 380, y: 620, droppedAt: 1, decor: true, contents: [{ classTsid: 'cherry', count: 3 }] },
            { id: 'gift-back', streetTsid: 'RH_HOME_INT', classTsid: 'bag_gift_box_wrapped', count: 1, x: x0 + 455, y: 620, droppedAt: 2, decor: true, contents: [{ classTsid: 'apple', count: 2 }] },
            { id: 'bag-main', streetTsid: 'RH_HOME_INT', classTsid: 'bag_bigger', count: 1, x: x0 + 310, y: 620, droppedAt: 3, decor: true, name: 'Holiday Bag' },
          ],
        },
      };
      localStorage.setItem('groddle_dropped_items_v1', JSON.stringify(dropped));
    }, { x0: setup.x0 });

    // Reload without resetgame so the game loads the seeded stacks and room cleanly in Decorate mode.
    await h.page.goto(base);
    await h.page.waitForFunction(() => globalThis.groddleHomePieces?.list?.().length, null, { timeout: 40_000 });
    await h.page.waitForTimeout(900);

    // Ensure the tree is still on chair and we're in Decorate mode, centered on the tree.
    const info = await h.page.evaluate(async ({ src }) => {
      // eslint-disable-next-line no-eval
      const homes = await (0, eval)(src)();
      const st = homes._state();
      const tree = st.decor.placed.find((r) => r.classTsid === 'glitchmas_tree');
      const x0 = st.scene.furnitureLayer.x;
      return { treeId: tree?.id, treeY: tree?.y, treePlat: tree?.plat, x0, mode: globalThis.groddleHomePieces.mode?.() };
    }, { src: `(${HOMES})` });
    assert.ok(info.treeId, 'Glitchmas Tree persisted across reload');
    assert.equal(info.treePlat, 'chair');
    assert.equal(info.mode, 'decorate');

    // Move camera/player near the tree so the tree and presents are well inside the viewport.
    await h.page.evaluate(({ x }) => globalThis.groddleHomeFloor(0, x), 420);
    await h.page.waitForTimeout(600);
    // Re-enter Decorate after groddleHomeFloor if needed.
    const inDeco = await h.page.evaluate(() => globalThis.groddleHomePieces.mode?.());
    if (inDeco !== 'decorate') {
      await h.page.evaluate(() => document.querySelector('[data-home-action="decorate"], .home-decorate-btn')?.click());
      await h.page.waitForTimeout(500);
    }

    const { treeId, x0 } = info;
    void setup;

    // 1) Drag gift-main vertically to `bookshelf` (555), behind the `chair` Glitchmas Tree!
    const markBack = await dragStackTo('gift-main', x0 + 385, BAND_Y.bookshelf);
    assert.ok(markBack.endsWith(`,${BAND_Y.bookshelf}`), `preview snapped to bookshelf (${markBack})`);
    let p = await probeScene(treeId);
    let gift = p.stacks.find((s) => s.id === 'gift-main');
    assert.equal(gift.y, BAND_Y.bookshelf, 'gift-main moved to bookshelf');
    assert.equal(gift.layer, 'home-furniture', 'bookshelf gift lives in home-furniture');
    assert.equal(gift.slot, 'home-stack-band');
    assert.ok(gift.order < p.treeOrder, `bookshelf gift (${gift.order}) draws BEHIND chair tree (${p.treeOrder})`);
    assert.ok(gift.drawn, 'bookshelf gift is visible and not culled');

    // 2) Drag gift-main HORIZONTALLY while on `bookshelf`: it must keep its chosen `bookshelf` depth!
    await dragStackTo('gift-main', x0 + 365, BAND_Y.bookshelf);
    p = await probeScene(treeId);
    gift = p.stacks.find((s) => s.id === 'gift-main');
    assert.equal(gift.y, BAND_Y.bookshelf, 'horizontal drag preserved bookshelf depth');
    assert.equal(gift.x, x0 + 365, 'horizontal drag moved x');

    // 3) Drag gift-main to `chair` (590): in front of chair tree, behind avatar.
    const markChair = await dragStackTo('gift-main', x0 + 385, BAND_Y.chair);
    assert.ok(markChair.endsWith(`,${BAND_Y.chair}`), `preview snapped to chair (${markChair})`);
    p = await probeScene(treeId);
    gift = p.stacks.find((s) => s.id === 'gift-main');
    assert.equal(gift.y, BAND_Y.chair);
    assert.equal(gift.layer, 'home-furniture');
    assert.ok(gift.order > p.treeOrder, `chair gift (${gift.order}) draws IN FRONT OF chair tree (${p.treeOrder})`);

    // 4) Drag gift-main to `rug`/walk (620): on entityLayer, in front of tree, behind avatar.
    await dragStackTo('gift-main', x0 + 385, BAND_Y.rug);
    p = await probeScene(treeId);
    gift = p.stacks.find((s) => s.id === 'gift-main');
    assert.equal(gift.y, BAND_Y.rug);
    assert.equal(gift.band, 'rug');
    assert.ok(gift.order > p.treeOrder, 'rug gift draws in front of chair tree');

    // 5) Drag gift-main to `front` (640): in `home-furniture-front`, in front of BOTH tree AND avatar!
    const markFront = await dragStackTo('gift-main', x0 + 392, BAND_Y.front);
    assert.ok(markFront.endsWith(`,${BAND_Y.front}`), `preview snapped to front (${markFront})`);
    p = await probeScene(treeId);
    gift = p.stacks.find((s) => s.id === 'gift-main');
    assert.equal(gift.y, BAND_Y.front);
    assert.equal(gift.layer, 'home-furniture-front');
    assert.ok(gift.order > p.treeOrder, 'front gift draws in front of tree');

    // 6) Drag gift-back so it peeks out right behind the Glitchmas Tree's right boughs (`bookshelf` 555)
    //    and drag bag-main across bookshelf -> front -> chair!
    await dragStackTo('gift-back', x0 + 482, BAND_Y.bookshelf);
    await dragStackTo('bag-main', x0 + 345, BAND_Y.bookshelf);
    p = await probeScene(treeId);
    assert.equal(p.stacks.find((s) => s.id === 'bag-main').y, BAND_Y.bookshelf);
    await dragStackTo('bag-main', x0 + 345, BAND_Y.front);
    p = await probeScene(treeId);
    assert.equal(p.stacks.find((s) => s.id === 'bag-main').layer, 'home-furniture-front');
    await dragStackTo('bag-main', x0 + 345, BAND_Y.chair);
    p = await probeScene(treeId);
    assert.equal(p.stacks.find((s) => s.id === 'bag-main').y, BAND_Y.chair);

    // Exit Decorate and stand the avatar right beside the tree (x = 400) so the front gift box draws in front of the avatar!
    for (let k = 0; k < 3 && await h.page.evaluate(() => globalThis.groddleHomePieces.mode?.()); k++) {
      await h.page.keyboard.press('Escape');
      await h.page.waitForTimeout(250);
    }
    await h.page.evaluate(({ x }) => globalThis.groddleHomeFloor(0, x), 398);
    await h.page.waitForTimeout(700);

    p = await probeScene(treeId);
    const frontGift = p.stacks.find((s) => s.id === 'gift-main');
    const backGift = p.stacks.find((s) => s.id === 'gift-back');
    const chairBag = p.stacks.find((s) => s.id === 'bag-main');
    assert.ok(p.playerOrder >= 0, 'avatar is drawn outside Decorate');
    assert.ok(backGift.order < p.treeOrder && p.treeOrder < p.playerOrder, `bookshelf gift (${backGift.order}) < tree (${p.treeOrder}) < avatar (${p.playerOrder})`);
    assert.ok(p.treeOrder < chairBag.order && chairBag.order < p.playerOrder, `tree (${p.treeOrder}) < chair bag (${chairBag.order}) < avatar (${p.playerOrder})`);
    assert.ok(p.playerOrder < frontGift.order, `avatar (${p.playerOrder}) < front gift (${frontGift.order})`);

    if (process.env.I468_SHOT) {
      await h.page.screenshot({ path: process.env.I468_SHOT });
    }

    // 7) Reload the page (without resetgame) and verify every band persisted (NOT snapped back to 620)!
    await h.page.goto(base.replace('homedemo=decorate', 'homedemo=interior'));
    await h.page.waitForFunction((id) => Boolean(globalThis.groddleHomePiece?.(id)), treeId, { timeout: 40_000 });
    await h.page.waitForTimeout(900);
    await h.page.evaluate(({ x }) => globalThis.groddleHomeFloor(0, x), 398);
    await h.page.waitForTimeout(600);

    const afterReload = await probeScene(treeId);
    assert.equal(afterReload.stacks.find((s) => s.id === 'gift-back')?.y, BAND_Y.bookshelf, 'bookshelf gift survived reload');
    assert.equal(afterReload.stacks.find((s) => s.id === 'bag-main')?.y, BAND_Y.chair, 'chair bag survived reload');
    assert.equal(afterReload.stacks.find((s) => s.id === 'gift-main')?.y, BAND_Y.front, 'front gift survived reload');
    assert.ok(afterReload.stacks.find((s) => s.id === 'gift-back').order < afterReload.treeOrder, 'draw order behind tree survived reload');
    assert.ok(afterReload.playerOrder < afterReload.stacks.find((s) => s.id === 'gift-main').order, 'draw order in front of avatar survived reload');
    assert.deepEqual(h.pageErrors, [], 'no page errors');
  });
});

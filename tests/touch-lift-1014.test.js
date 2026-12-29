/**
 * #1014 (a player, 384x748 Brave on Android): one lost touch lift wedged every drag until a refresh.
 * js/drop-targets.js touchLift ended a lift only on that finger's pointerup or pointercancel. Android's
 * own long-press drag of a draggable pack slot (about 400 ms, ahead of the 350 ms lift on a busy phone)
 * takes the finger and sends the page neither, so the lift stayed: its ghost on top of everything
 * (z 2147483000), every new touch dropped (`if (... || touch) return`), and each later long press fired
 * a native dragstart that touchLift refused while the slot's own handler (game.js) went ahead anyway:
 * is-dragging (see-through stacks), a drag holding the pack bar (bags would not switch, the close X
 * dead) and pinning the camera in a home (placeDrag).
 * Now (Glitch: Cursor.as startDragWith calls endDrag() first, removing the dragged picture): a new lift
 * or drag ends a stale one first, ghost and all; a finger's native drag is refused and goes no further
 * (no lift either when it took the finger); the lift ends when no finger is left, when the page is
 * hidden, when a native drag ends and when the street changes; a mouse drag that hears no drag event
 * for 5 s ends; the slot handlers (pack, cabinet) start nothing on a refused dragstart.
 * Browser model (Chrome, real drop-targets.js, CDP touch at 384x748):
 * scratchpad tr1014/touch-lift-native-drag.mjs, wedged on main, clean here.
 * Run: node --test tests/touch-lift-1014.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beginDrag, currentDrag, endDrag, endTouchLifts, installDropRegistry, packStackOf, touchLift, MOUSE_DRAG_SILENT_MS } from '../public/js/drop-targets.js?v=ccad6d32';
import { fakeDoc, fakeRow } from './drop-fake.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

/** A slot that clones into a ghost, as a real one does (the ghosts are counted on the page). */
function ghostSlot(cls, page) {
  const slot = {
    dataset: { tsid: cls, packCount: '1', packContainer: 'pack', packIndex: '0' },
    classList: { add() {}, remove() {}, contains: () => false },
    draggable: true,
    closest() { return slot; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 40, height: 40 }),
    cloneNode() {
      const g = { style: {}, classList: { add() {} }, removeAttribute() {}, remove() { page.ghosts.delete(g); } };
      return g;
    },
  };
  return slot;
}

function page() {
  const doc = fakeDoc();
  const p = { doc, ghosts: new Set() };
  doc.body = { appendChild: (g) => p.ghosts.add(g) };
  doc.visibilityState = 'visible';
  installDropRegistry(doc);
  p.a = ghostSlot('alph_emblem', p);
  p.b = ghostSlot('cosma_emblem', p);
  p.row = fakeRow([p.a, p.b]);
  p.stop = touchLift(p.row, { selector: '.pack-slot', stackOf: (slot) => packStackOf(slot), holdMs: 5, doc });
  p.down = (slot, id) => p.row.fire('pointerdown', { pointerType: 'touch', pointerId: id, clientX: 10, clientY: 10, target: slot });
  p.native = (slot) => {
    let stopped = false;
    const e = p.row.fire('dragstart', { target: slot, stopPropagation() { stopped = true; } });
    return { refused: e.defaultPrevented, stopped };
  };
  return p;
}

describe('#1014: a lost touch lift never wedges the drags after it', () => {
  it('a long-press drag ahead of the lift: refused, stopped before the slot\'s own handler, and the lift carries the stack (#2050, an iPad)', async () => {
    const p = page();
    try {
      p.down(p.a, 77);
      const n = p.native(p.a);
      assert.deepEqual(n, { refused: true, stopped: true }, 'before: allowed until the lift, then refused but the slot handler ran on');
      await tick(20);
      assert.deepEqual([currentDrag()?.input, p.ghosts.size], ['touch', 1], 'before: a refused drag stopped the lift too, so nothing could be dragged');
    } finally { p.stop(); }
  });

  it('one that can not be refused has the finger: no lift on top of it', async () => {
    const p = page();
    try {
      p.down(p.a, 77);
      p.row.fire('dragstart', { target: p.a, preventDefault() {}, stopPropagation() {} });
      await tick(20);
      assert.deepEqual([currentDrag(), p.ghosts.size], [null, 0]);
    } finally { p.stop(); }
  });

  it('a lift whose finger never came up: the next finger ends it (ghost and drag) and lifts its own', async () => {
    const p = page();
    try {
      p.down(p.a, 77);
      await tick(20);
      assert.equal(currentDrag()?.input, 'touch');
      assert.equal(p.ghosts.size, 1);
      // no pointerup or pointercancel for 77, ever
      p.down(p.b, 78);
      assert.equal(p.ghosts.size, 0, 'the stale ghost is gone at once');
      assert.equal(currentDrag(), null, 'and its drag');
      await tick(20);
      assert.equal(currentDrag()?.stack.cls, 'cosma_emblem', 'before: every later touch was dropped');
      p.doc.fire('pointerup', { pointerType: 'touch', pointerId: 78, clientX: 10, clientY: 10 });
      assert.equal(currentDrag(), null);
      assert.equal(p.ghosts.size, 0);
    } finally { p.stop(); }
  });

  it('no finger left on the screen, the page hidden, a native drag ending, the street changing: the lift lets go', async () => {
    const p = page();
    try {
      const lifted = async () => { p.down(p.a, 77); await tick(20); assert.equal(p.ghosts.size, 1); };
      await lifted();
      p.doc.fire('touchend', { touches: [] });
      assert.equal(p.ghosts.size, 1, 'a moment for its own pointerup first');
      await tick(300);
      assert.deepEqual([p.ghosts.size, currentDrag()], [0, null], 'touchend with no touches');
      await lifted();
      p.doc.visibilityState = 'hidden';
      p.doc.fire('visibilitychange');
      p.doc.visibilityState = 'visible';
      assert.deepEqual([p.ghosts.size, currentDrag()], [0, null], 'page hidden');
      await lifted();
      p.doc.fire('dragend');
      assert.deepEqual([p.ghosts.size, currentDrag()], [0, null], 'a native drag ended');
      await lifted();
      assert.equal(endTouchLifts(), 1);
      assert.deepEqual([p.ghosts.size, currentDrag()], [0, null], 'street change (game.js)');
    } finally { p.stop(); }
  });

  it('a mouse drag beginning ends a lift still held, its picture with it (Cursor.as startDragWith)', async () => {
    const p = page();
    try {
      p.down(p.a, 77);
      await tick(20);
      beginDrag(packStackOf(p.b), { input: 'mouse' });
      assert.equal(p.ghosts.size, 0);
      assert.equal(currentDrag()?.input, 'mouse');
      endDrag();
    } finally { p.stop(); }
  });

  it('a mouse drag that hears no drag event for 5 s has lost its pointer and ends', { timeout: 15_000 }, async () => {
    const p = page();
    try {
      assert.equal(MOUSE_DRAG_SILENT_MS, 5000);
      beginDrag(packStackOf(p.a), { input: 'mouse' });
      await tick(3000);
      p.doc.fire('drag', {});
      await tick(3500);
      assert.equal(currentDrag()?.input, 'mouse', 'a drag that still hears its events goes on (begun counts as heard)');
      await tick(3000);
      assert.equal(currentDrag(), null, 'before: it held the pack bar and the camera until a refresh');
    } finally { p.stop(); }
  });
});

describe('#1014: the slot handlers honour the refusal; the street change ends lifts and drags', () => {
  it('game.js pack slot and the cabinet grid start nothing on a refused dragstart', () => {
    const game = read('public/game.js');
    assert.match(game, /slot\.addEventListener\('dragstart', \(event\) => \{\n[^\n]*\n[^\n]*\n        if \(event\.defaultPrevented\) return;\n        closePackPopover\(\);/);
    assert.match(read('public/js/ui/storage-windows.js'), /grid\.addEventListener\('dragstart', \(e\) => \{\n[^\n]*\n    if \(e\.defaultPrevented\) return;/);
    assert.match(game, /endTouchLifts\(\);\n  endDrag\(\);\n  clearHoverGlow\(\);/);
  });
});

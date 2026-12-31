/**
 * I1318 (Austin 2026-12-31): furniture is dragged left and right while a host gets an event's room ready; a press
 * that does not move is still a click.
 * Run: node --test tests/host-event-drag-i1318.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { bindEventDrag, pieceAt } from '../public/js/host-event-drag.js?v=2c23ec31';

const listeners = () => {
  const map = new Map();
  return {
    addEventListener: (type, fn) => map.set(type, fn),
    removeEventListener: (type, fn) => { if (map.get(type) === fn) map.delete(type); },
    fire: (type, e = {}) => {
      const ev = { type, target: { tagName: 'CANVAS' }, pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true, stopped: false, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.stopped = true; }, preventDefault() {}, ...e };
      map.get(type)?.(ev);
      return ev;
    },
    size: () => map.size,
  };
};
const boxes = [{ idx: 0, x: 0, y: 0, w: 100, h: 100, z: 5 }, { idx: 1, x: 50, y: 0, w: 100, h: 100, z: 9 }, { idx: 2, x: 60, y: 0, w: 20, h: 20, z: 9 }];

describe('dragging a piece', () => {
  let root; let win; let log; let active; let drag;
  beforeEach(() => {
    root = listeners();
    win = listeners();
    log = [];
    active = true;
    const note = (name) => (...a) => log.push([name, ...a].join(' '));
    drag = bindEventDrag(root, { active: () => active, boxes: () => boxes, point: (e) => ({ x: e.clientX * 2, y: e.clientY * 2 }), start: note('start'), move: note('move'), drop: note('drop'), cancel: note('cancel'), click: note('click') }, win);
  });

  it('the piece in front is the one taken', () => {
    assert.equal(pieceAt(boxes, { x: 20, y: 50 }).idx, 0);
    assert.equal(pieceAt(boxes, { x: 90, y: 50 }).idx, 1);
    assert.equal(pieceAt(boxes, { x: 70, y: 10 }).idx, 2);
    assert.equal(pieceAt(boxes, { x: 300, y: 10 }), null);
  });

  it('a click opens the piece; a press moved is one drag and one drop, in the room\'s px', () => {
    assert.equal(root.fire('pointerdown', { clientX: 10, clientY: 10 }).stopped, true);
    win.fire('pointermove', { clientX: 12, clientY: 11 });
    win.fire('pointerup', { clientX: 12, clientY: 11 });
    assert.deepEqual(log, ['click 0']);
    log.length = 0;
    root.fire('pointerdown', { clientX: 10, clientY: 10 });
    win.fire('pointermove', { clientX: 30, clientY: 40 });
    win.fire('pointermove', { clientX: 40, clientY: 60 });
    win.fire('pointerup', { clientX: 45, clientY: 60 });
    assert.deepEqual(log, ['start 0', 'move 0 40', 'move 0 60', 'drop 0 70']);
    assert.equal(win.size(), 0, 'nothing left listening');
  });

  it('a finger may wobble more; a second finger changes nothing', () => {
    root.fire('pointerdown', { clientX: 10, clientY: 10, pointerType: 'touch' });
    win.fire('pointermove', { clientX: 18, clientY: 10, pointerType: 'touch' });
    win.fire('pointermove', { clientX: 90, clientY: 10, pointerType: 'touch', pointerId: 2 });
    win.fire('pointerup', { clientX: 18, clientY: 10, pointerType: 'touch' });
    assert.deepEqual(log, ['click 0']);
  });

  it('Escape, a lost pointer or a room that is no longer yours puts it back', () => {
    for (const end of [() => win.fire('keydown', { key: 'Escape' }), () => win.fire('pointercancel'), () => { active = false; win.fire('pointerup', { clientX: 90, clientY: 10 }); }]) {
      active = true;
      log.length = 0;
      root.fire('pointerdown', { clientX: 10, clientY: 10 });
      win.fire('pointermove', { clientX: 40, clientY: 10 });
      end();
      assert.equal(log.at(-1), 'cancel 0');
      assert.ok(!log.some((l) => l.startsWith('drop')));
    }
  });

  it('off every piece, on a window, with another button or when not getting ready: the game\'s own press', () => {
    for (const e of [{ clientX: 300, clientY: 5 }, { clientX: 10, clientY: 10, target: { tagName: 'BUTTON' } }, { clientX: 10, clientY: 10, button: 2 }]) assert.equal(root.fire('pointerdown', e).stopped, false);
    active = false;
    assert.equal(root.fire('pointerdown', { clientX: 10, clientY: 10 }).stopped, false);
    drag.stop();
    assert.equal(root.size(), 0);
    assert.deepEqual(log, []);
  });
});

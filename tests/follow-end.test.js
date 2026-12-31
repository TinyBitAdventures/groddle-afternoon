/**
 * W463 (Austin 2026-12-31): Activity "doesn't stay pinned to the bottom": Social filling the screen and back wraps
 * every line anew, and the log was left far up. A log at its end stays there through any new shape; reading back stays too.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { followEnd } from '../public/js/ui/follow-end.js?v=eab8cf24';

function box({ w = 400, h = 100, all = 1000 } = {}) {
  let on = null;
  return {
    clientWidth: w, clientHeight: h, scrollHeight: all, scrollTop: all - h,
    addEventListener(k, fn) { if (k === 'scroll') on = fn; },
    scroll(top) { if (top !== undefined) this.scrollTop = top; on(); },
    get gap() { return Math.max(0, this.scrollHeight - this.scrollTop - this.clientHeight); },
  };
}

describe('a log keeps to its newest line', () => {
  it('stays there when its width, height or length changes', () => {
    for (const change of [{ clientWidth: 900, scrollHeight: 700 }, { clientWidth: 250, scrollHeight: 1900 }, { clientHeight: 40 }, { scrollHeight: 1400 }]) {
      const log = box();
      const end = followEnd(log);
      end.note();
      Object.assign(log, change);
      assert.equal(end.held(), true, 'it was at its end, whatever the numbers say now');
      log.scroll(300);
      assert.equal(log.gap, 0, JSON.stringify(change));
    }
  });
  it('lets the player read back, and leaves them there', () => {
    let back = 0;
    const log = box();
    const end = followEnd(log, { onBack: () => { back += 1; } });
    end.note();
    log.scroll(200);
    assert.equal(back, 1);
    assert.equal(end.held(), false);
    log.scrollHeight = 1200;
    end.keep();
    assert.equal(log.scrollTop, 200);
  });
  it('keeps a place it was put on purpose, and leaves a list alone', () => {
    const log = box();
    const end = followEnd(log);
    log.scrollTop = 500;
    end.note();
    log.clientHeight = 80;
    log.scroll();
    assert.equal(log.scrollTop, 500, 'the first new line, not the last');
    const list = box();
    const none = followEnd(list, { skip: () => true });
    list.scrollTop = 0;
    none.keep();
    list.scroll();
    assert.equal(list.scrollTop, 0);
  });
});

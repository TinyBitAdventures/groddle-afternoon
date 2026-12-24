// Report #1560: the XP ring's tooltip came back by itself after leaving the Library. The
// full-window #screen-transition cover lifted from under a pointer at rest, the browser sent
// pointerover to the ring, and the bar showed the tooltip the player had dismissed with Escape.
// A hover tooltip now waits for a real pointer move over its control (createHoverGate).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHoverGate } from '../public/js/ui/topbar.js?v=8e406857';

const topbar = readFileSync(join(import.meta.dirname, '..', 'public', 'js', 'ui', 'topbar.js'), 'utf8');
const tooltips = topbar.slice(topbar.indexOf('function installTooltips('), topbar.indexOf('function adoptTitles('));

describe('#1560 top bar tooltips wait for a real pointer move', () => {
  it('a pointerover with the pointer at rest (a cover lifting) shows nothing', () => {
    const gate = createHoverGate();
    const ring = { id: 'player-menu-btn' };
    // The player hovered the ring: pointerover, then a move to the ring's middle.
    gate.moved(10, 10);
    gate.arm(ring);
    assert.equal(gate.take(ring, gate.moved(400, 30)), ring);
    // Escape hides and disarms; the cover comes and goes; the browser re-sends pointerover.
    gate.disarm();
    gate.arm(ring);
    // Chrome may follow with a move at the same spot: still no tooltip.
    assert.equal(gate.take(ring, gate.moved(400, 30)), null);
    assert.equal(gate.armed(), ring, 'still armed for the next real move');
    // The player nudges the mouse: now it shows.
    assert.equal(gate.take(ring, gate.moved(401, 30)), ring);
    assert.equal(gate.armed(), null);
  });

  it('a real move onto a control shows its tooltip, once', () => {
    const gate = createHoverGate();
    const a = { id: 'a' };
    gate.arm(a);
    assert.equal(gate.take(a, gate.moved(5, 5)), a, 'the first move ever counts');
    assert.equal(gate.take(a, gate.moved(6, 5)), null, 'taken: later moves do not reschedule');
  });

  it('a move over some other control, or with nothing armed, shows nothing', () => {
    const gate = createHoverGate();
    const a = { id: 'a' };
    const b = { id: 'b' };
    assert.equal(gate.take(a, gate.moved(1, 1)), null);
    gate.arm(a);
    assert.equal(gate.take(b, gate.moved(2, 2)), null);
    assert.equal(gate.take(null, gate.moved(3, 3)), null);
    assert.equal(gate.armed(), a);
    gate.disarm();
    assert.equal(gate.take(a, gate.moved(4, 4)), null, 'hiding (Escape, a press, leaving) disarms');
  });

  it('installTooltips arms on pointerover, schedules on a moved pointermove, and hides on a scene change', () => {
    assert.match(tooltips, /const gate = createHoverGate\(\);/);
    const over = tooltips.slice(tooltips.indexOf("addEventListener('pointerover'"), tooltips.indexOf("addEventListener('pointerout'"));
    assert.match(over, /gate\.arm\(el\)/);
    assert.doesNotMatch(over, /schedule\(/, 'a pointerover alone never schedules the tooltip');
    assert.match(tooltips, /doc\.addEventListener\('pointermove'[\s\S]*?gate\.moved\(e\.clientX, e\.clientY\)[\s\S]*?schedule\(el\)/);
    // hide() disarms, so Escape keeps a dismissed tooltip down.
    assert.match(tooltips, /const hide = \(\) => \{[\s\S]*?gate\.disarm\(\);/);
    // The room or street change cover takes an open tooltip down.
    assert.match(tooltips, /getElementById\('screen-transition'\)[\s\S]*?if \(!cover\.hidden\) hide\(\)/);
  });

  it('keeps keyboard focus tooltips, touch and the Classic skin rule', () => {
    assert.match(tooltips, /addEventListener\('focusin'[\s\S]*?:focus-visible[\s\S]*?schedule\(el, 120\)/);
    assert.match(tooltips, /e\.pointerType === 'touch' \|\| noHover\(\)/);
    assert.match(tooltips, /e\.pointerType === 'touch' \|\| !gate\.armed\(\)/);
    assert.match(tooltips, /el\.dataset\.tipOnly && el\.dataset\.tipOnly !== doc\.documentElement\.dataset\.ui/);
  });
});

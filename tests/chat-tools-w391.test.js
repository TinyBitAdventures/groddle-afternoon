/** W391 (Austin 2026-12-30): a line's buttons float in one bar over it, so they take no room among the words. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('W391: a chat line\'s buttons', () => {
  const css = read('public/style.css');
  const js = read('public/js/ui/social-drawer.js');
  it('the bar is out of the text\'s flow, and hidden it takes no press', () => {
    const bar = /\n\.line-tools \{([\s\S]*?)\}/.exec(css)[1];
    assert.match(bar, /position: absolute;/);
    assert.match(bar, /opacity: 0;\s*pointer-events: none;/);
  });
  it('every button a line can have goes in it; none has a place of its own in the line', () => {
    const order = /TOOL_ORDER = \[([^\]]*)\]/.exec(js)[1];
    for (const a of ['data-react-add', 'data-thread-reply', 'data-line-quote', 'data-line-edit', 'data-line-pin', 'data-line-delete']) assert.ok(order.includes(`'${a}'`), a);
    for (const c of ['thread-reply', 'line-quote', 'line-edit', 'line-delete']) assert.doesNotMatch(css, new RegExp(`\\n\\.${c}[ ,][^{]*\\{[^}]*inline-grid`), c);
  });
  it('a touch screen shows it by a tap on the line, never by a stuck hover', () => {
    assert.match(css, /@media \(hover: hover\) \{ \.social-msg\.has-tools:hover > \.line-tools/);
    assert.match(js, /matchMedia\?\.\('\(hover: none\)'\)/);
  });
});

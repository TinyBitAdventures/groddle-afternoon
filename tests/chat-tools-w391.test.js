/** W391 (Austin 2026-12-30): a line's buttons float in one bar over it, so they take no room among the words. */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=b7eeae0c';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { memoryStore, page } from './social-fake-dom.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('W391: a chat line\'s buttons', () => {
  const css = read('public/style.css');
  const js = read('public/js/ui/social-drawer.js');
  const saved = { document: globalThis.document, addEventListener: globalThis.addEventListener, location: globalThis.location };
  after(() => { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; });

  it('the bar is out of the text\'s flow, and hidden it takes no press', () => {
    const bar = /\n\.line-tools \{([\s\S]*?)\}/.exec(css)[1];
    assert.match(bar, /position: absolute;/);
    assert.match(bar, /opacity: 0;\s*pointer-events: none;/);
  });
  it('bare icons on the line\'s own last row: no box, only the panel\'s paper behind words that reach them', () => {
    const bar = /\n\.line-tools \{([\s\S]*?)\}/.exec(css)[1];
    assert.doesNotMatch(bar, /^\s*(border|box-shadow|border-radius|top|bottom):/m);
    assert.match(bar, /background: linear-gradient\(to right, transparent, var\(--chat-paper\)/);
    assert.match(read('public/css/classic.css'), /\.line-tools \{ --chat-paper: var\(--c-classic-panel\)/);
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
  it('on a Snap embed message, the bar sits before [data-snap-cards] and anchors at top: 0', () => {
    assert.match(css, /\.social-msg\.has-tools:has\([^)]*> \[data-snap-cards\][^)]*\) > \.line-tools \{ top: 0; margin-top: 0; \}/);
    const p = page();
    globalThis.document = p.doc;
    globalThis.addEventListener = () => {};
    globalThis.location = { host: 'groddleafternoon.com' };
    let drawer = null;
    const notifier = createNotifier({ now: () => 1, clock: () => 1, onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: p.game, dock: p.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 390, canChat: () => true, streetName: () => 'Hechey Track', setData: () => {} });
    drawer.open();
    drawer.channel('global', { label: 'Global' });
    drawer.select('global');
    drawer.setLines('global', [{ name: 'Ada', text: 'Look https://groddleafternoon.com/players/ada/snaps/42/', at: 1e12, playerId: 8, rk: 'l:1' }]);
    const row = p.dock.querySelector('.social-msg.has-tools');
    assert.ok(row, 'snap message row has tools');
    const bar = row.querySelector('[data-line-tools]');
    const snap = row.querySelector('[data-snap-cards]');
    assert.ok(bar && snap, 'both .line-tools and [data-snap-cards] rendered');
    assert.ok(row.childNodes.indexOf(bar) < row.childNodes.indexOf(snap), '.line-tools is inserted before [data-snap-cards]');
  });
});

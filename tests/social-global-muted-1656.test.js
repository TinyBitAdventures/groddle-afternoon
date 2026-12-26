/**
 * #1656 (Amythien): Global stopped showing its red count on the tab. The screenshot's Global view said Unmute: the
 * chat had been muted (groups-feature's Mute), and a muted tab counted nothing and looked like any other tab.
 * Now a muted tab says so (a struck bell, "muted" in its name) and keeps its count, quiet (grey), as a muted chat's
 * row does in the Chats list; unmuted, the count is red again.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore, page } from './social-fake-dom.js';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=9211fff0';
import { createNotifier } from '../public/js/notify.js?v=75337d31';

describe('#1656 a muted Global tab', () => {
  const saved = {};
  let d = null;
  let dock = null;
  before(() => {
    for (const k of ['document', 'addEventListener', 'CSS', 'requestAnimationFrame']) saved[k] = globalThis[k];
    globalThis.addEventListener = () => {};
    globalThis.CSS = { escape: (s) => s };
    globalThis.requestAnimationFrame = (fn) => fn();
    const t = page();
    dock = t.dock;
    globalThis.document = t.doc;
    let drawer = null;
    const notifier = createNotifier({ onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: t.game, dock: t.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 1920, canChat: () => true, streetName: () => 'Your Home Street' });
    d = drawer;
  });
  after(() => { for (const [k, v] of Object.entries(saved)) globalThis[k] = v; });

  const tab = () => dock.querySelector('[data-social-tab="global"]');
  const rail = () => dock.querySelector('[data-social-rail-tab="global"]');
  const badge = (b) => b?.querySelector('.sd-badge');

  it('muted: the tab says so and keeps its count, quietly', () => {
    d.channel('global', { label: 'Global Chat', muted: true });
    d.open();
    d.select('local');
    d.push('global', { name: 'Bo', text: 'hello' });
    d.push('global', { name: 'Cy', text: 'hi' });
    assert.equal(d.unread('global'), 0, 'still not news: not on the Chats total');
    assert.match(tab().className, /\bis-muted\b/);
    assert.ok(tab().querySelector('.social-tab-muted'), 'the struck bell');
    assert.equal(badge(tab())?.className, 'sd-badge is-quiet');
    assert.equal(badge(tab())?.textContent, '2');
    assert.equal(tab().getAttribute('aria-label'), 'Global Chat, muted, 2 new');
    assert.equal(badge(rail())?.className, 'sd-badge is-quiet');
    assert.match(rail().getAttribute('title'), /\(muted\)$/);
  });

  it('unmuted: the count is red again, and no mark', () => {
    d.channel('global', { label: 'Global Chat', muted: false });
    assert.doesNotMatch(tab().className, /is-muted/);
    assert.equal(tab().querySelector('.social-tab-muted'), null);
    assert.equal(badge(tab())?.className, 'sd-badge');
    assert.equal(tab().getAttribute('aria-label'), 'Global Chat, 2 new');
  });
});

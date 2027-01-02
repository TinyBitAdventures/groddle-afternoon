/** W590: a chat line says when it was written: a tooltip, a tap on a phone, and by itself when it came late. */
import { after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fullTime, mountSocialDrawer, sentLabel } from '../public/js/ui/social-drawer.js?v=a4146f47';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { memoryStore, page } from './social-fake-dom.js';

const saved = Object.fromEntries(['document', 'addEventListener', 'location', 'matchMedia'].map((k) => [k, globalThis[k]]));
after(() => { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; });

const MIN = 60_000;
let p;
let drawer;
function mount(touch = false) {
  p = page();
  globalThis.document = p.doc;
  globalThis.addEventListener = () => {};
  globalThis.location = { host: 'groddleafternoon.com' };
  globalThis.matchMedia = (q) => ({ matches: touch && q === '(hover: none)' });
  const notifier = createNotifier({ now: () => 1, clock: () => 1, onChange: () => drawer?.update() });
  drawer = mountSocialDrawer({ root: p.game, dock: p.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 1600, canChat: () => true, streetName: () => 'Hechey Track', setData: () => {} });
  drawer.open();
  drawer.channel('im:7', { label: 'Ada', section: 'private' });
  drawer.select('im:7');
}
const line = (n, ago) => ({ name: 'Ada', text: `line ${n}`, at: Date.now() - ago, playerId: 7, rk: `i:${n}` });
const rows = () => p.dock.querySelectorAll('.social-msg');
const late = () => rows().map((r) => (r.querySelector('[data-line-late]') ? 1 : 0)).join('');

describe('W590: when a line was written', () => {
  beforeEach(() => mount());
  it('the tooltip has the whole date and time', () => {
    const at = new Date(2027, 0, 2, 15, 30).getTime();
    assert.match(fullTime(at), /2027.* at 3:30 PM$/);
    drawer.push('im:7', { name: 'Ada', text: 'hi', at, playerId: 7, rk: 'i:1' });
    assert.equal(rows()[0].getAttribute('title'), fullTime(at));
  });
  it('the label names the day when it was another one', () => {
    const now = new Date(2027, 0, 2, 16, 0).getTime();
    assert.equal(sentLabel(now - 30 * MIN, now), 'sent 3:30 PM');
    assert.equal(sentLabel(now - 24 * 60 * MIN, now), 'sent yesterday, 4:00 PM');
  });
  it('a line that came an hour late says so; the ones right behind it and a fresh one do not', () => {
    drawer.push('im:7', line(1, 0));
    drawer.push('im:7', line(2, 60 * MIN));
    drawer.push('im:7', line(3, 59 * MIN));
    drawer.push('im:7', line(4, 0));
    assert.equal(late(), '0100');
  });
  it('a chat\'s history is not late; what a new connection adds to it is, and stays so', () => {
    const history = [line(1, 90 * MIN), line(2, 80 * MIN)];
    drawer.setLines('im:7', history);
    assert.equal(late(), '00');
    drawer.setLines('im:7', [...history, line(3, 60 * MIN)]);
    assert.equal(late(), '001');
    drawer.setLines('im:7', [...history, line(3, 60 * MIN), line(4, 0)]);
    assert.equal(late(), '0010');
  });
  it('a computer whose clock is an hour fast does not call every line late', () => {
    for (let n = 1; n <= 6; n += 1) drawer.push('im:7', line(n, 60 * MIN));
    drawer.push('im:7', line(7, 60 * MIN));
    assert.equal(late().slice(1), '000000');
  });
  it('a touch screen has the time in the line\'s own bar; a mouse has only the tooltip', () => {
    drawer.push('im:7', line(1, 0));
    assert.equal(p.dock.querySelectorAll('[data-line-when]').length, 0);
    mount(true);
    drawer.push('im:7', line(1, 0));
    assert.equal(rows()[0].querySelector('[data-line-tools]').querySelectorAll('[data-line-when]').length, 1);
  });
  it('the New since you were here line has the class its rules are drawn on, not the new players\' box', () => {
    const src = readFileSync(new URL('../public/js/ui/social-drawer.js', import.meta.url), 'utf8');
    assert.match(src, /newLine = el\('div', \{ class: 'social-new', 'data-social-new': ''/);
  });
});

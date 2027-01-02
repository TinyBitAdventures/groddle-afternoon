/** W589: who you follow, or who follows you, shows in the HUD while Social is folded away, and in Social while it is open. */
import { after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { page } from './social-fake-dom.js';

const savedDoc = globalThis.document;
const savedRt = globalThis.groddleRealtime;
globalThis.window ??= { addEventListener: () => {} };
after(() => { globalThis.document = savedDoc; globalThis.groddleRealtime = savedRt; });

let p; let slot; let open; let client; let engine; let followMpFeature;
let n = 0;
const pills = () => p.doc.body.querySelectorAll('.mp-follow');
const shown = () => pills().filter((n) => !n.hidden).map((n) => `${n.classList.contains('is-hud') ? 'hud' : 'social'}: ${n.textContent}`);
const tick = () => followMpFeature.onTick(16, Date.now(), engine);

describe('W589: the follow pill', () => {
  beforeEach(async () => {
    // The feature keeps one session a page: a fresh copy for each test.
    ({ followMpFeature } = await import(`../public/js/features/follow-mp-feature.js?w589=${n += 1}`));
    p = page();
    globalThis.document = p.doc;
    globalThis.groddleRealtime = { remotes: new Map() };
    slot = p.doc.createElement('div');
    p.dock.append(slot);
    open = false;
    const fns = new Map();
    client = {
      me: { id: 1, name: 'Ada' },
      sent: [],
      on(t, fn) { fns.set(t, [...(fns.get(t) || []), fn]); return () => {}; },
      send(k) { this.sent.push(k); return true; },
      msg(m) { for (const fn of fns.get(`msg:${m.t}`) || []) fn(m); },
    };
    engine = {
      mode: 'multiplayer', started: true, streetTsid: 'GA5A', player: { x: 0, y: 0, vx: 0, vxMax: 4 }, unlockedAchievements: [],
      social: { isOpen: () => open, statusSlot: slot },
      query: (h) => (h === 'realtimeClient' ? client : null),
      prompt: () => 'p', removePrompt() {}, pushActivity() {}, toast() {}, setData() {}, streetExists: () => true, targetVerbs: () => [],
      travel: () => Promise.resolve({ ok: true }), achievement() {}, questFlag() {}, hasBuff: () => false, acting: () => false, save() {},
    };
    tick();
  });

  it('nobody followed: nothing in the HUD', () => {
    assert.deepEqual(shown(), []);
    assert.equal(p.game.children.filter((n) => n.classList.contains('mp-follow')).length, 0);
  });

  it('one pill: in the HUD while Social is closed, back in Social when it opens, and Stop works', () => {
    client.msg({ t: 'follow_started', id: 2, name: 'Bo', streets: 1 });
    assert.deepEqual(shown(), ['hud: Following BoStop']);
    open = true; tick();
    assert.deepEqual(shown(), ['social: Following BoStop']);
    assert.equal(pills()[0].parentElement, slot);
    open = false; tick();
    assert.deepEqual(shown(), ['hud: Following BoStop']);
    assert.equal(pills().length, 1);
    pills()[0].querySelector('[data-follow-stop]').click();
    assert.ok(client.sent.includes('follow_stop'));
    client.msg({ t: 'follow_ended', id: 2, name: 'Bo', why: 'stopped' });
    assert.deepEqual(shown(), []);
  });

  it('a leader sees one name, or how many, with all the names in Social and the tooltip', () => {
    client.msg({ t: 'follow_list', followers: [{ id: 8, name: 'Bo' }], added: 8 });
    assert.deepEqual(shown(), ['hud: Followed by BoStop leading']);
    client.msg({ t: 'follow_list', followers: [{ id: 8, name: 'Bo' }, { id: 9, name: 'Cy' }], added: 9 });
    assert.deepEqual(shown(), ['hud: Followed by 2 playersStop leading']);
    assert.equal(pills()[0].querySelector('[data-follow-pill-text]').title, 'Followed by Bo and Cy');
    open = true; tick();
    assert.deepEqual(shown(), ['social: Followed by Bo and CyStop leading']);
  });

  it('it stands under the minimap and the route card', () => {
    for (const [cls, bottom] of [['street-minimap', 140], ['route-gps', 190]]) {
      const card = p.doc.createElement('div');
      card.className = cls;
      card.rect = { left: 1000, right: 1200, top: bottom - 40, bottom, width: 200, height: 40 };
      p.game.append(card);
    }
    client.msg({ t: 'follow_started', id: 2, name: 'Bo', streets: 1 });
    tick();
    assert.equal(pills()[0].style.getPropertyValue('--follow-top'), '136px', '190 - 60 (the game\'s own top) + 6');
  });

  it('on a phone the notices start under it', () => {
    const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
    assert.match(css, /#game-root > \.mp-follow\.is-hud \{ top: max\(var\(--pr-notice-t/);
    assert.match(css, /#game-root:has\(> \.mp-follow\.is-hud:not\(\[hidden\]\)\) \.notify-notices \{ margin-top: 34px; \}/);
  });
});

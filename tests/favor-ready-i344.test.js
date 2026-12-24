/**
 * I344: the top bar's favor display says "Emblem ready" and stays lit while the street's Giant has an
 * emblem for you, as Glitch's favor meter read "Emblem Earned" at the top (FavorProgressUI.as 141-164).
 * Run: node --test tests/favor-ready-i344.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EMBLEM_READY, favorChip, favorRowText, renderTopBar } from '../public/js/ui/topbar.js?v=e9dedb81';

const cosma = (over = {}) => ({ name: 'Cosma', points: 1000, target: 1000, icon: 'cosma.svg', any: true, ...over });

describe('I344: Emblem ready', () => {
  it('the words the panel marks a ready Giant with, and what to do', () => {
    const f = favorChip(cosma({ ready: true }));
    assert.equal(f.num, 'Emblem ready');
    assert.equal(favorRowText({ ...cosma(), ready: true }).mark, EMBLEM_READY);
    assert.equal(f.sub, 'Walk past a Shrine to Cosma and the emblem is yours');
    assert.match(f.label, /^Favor with Cosma: Emblem ready\. /);
  });

  it('a pack with no room: that line instead', () => {
    const line = 'Cosma is ready to grant an emblem once your pack has room for it.';
    assert.equal(favorChip(cosma({ ready: true, waiting: line })).sub, line);
  });

  it('not ready: the number as before; no Giant here: the star, never lit', () => {
    assert.equal(favorChip(cosma({ points: 990 })).num, '990');
    assert.equal(favorChip(cosma({ points: 990 })).ready, undefined);
    assert.equal(favorChip({ name: '', any: true, ready: true }).ready, undefined);
  });

  it('the display is lit while ready and goes out once you have it; a phone keeps the number', () => {
    const node = () => { const a = {}; return { dataset: {}, hidden: false, textContent: '', a, getAttribute: (k) => a[k] ?? null, setAttribute: (k, v) => { a[k] = v; }, removeAttribute: (k) => { delete a[k]; }, hasAttribute: (k) => k in a, querySelector: () => null, classList: { contains: () => false, toggle() {} } }; };
    const chip = node();
    const num = node();
    let phone = false;
    const doc = { documentElement: { classList: { contains: () => phone } }, getElementById: (id) => (id === 'favor-stat' ? chip : id === 'stat-favor' ? num : null), querySelector: () => null, querySelectorAll: () => [] };
    renderTopBar(doc, { favor: cosma({ ready: true }) });
    assert.equal('data-ready' in chip.a, true);
    assert.equal(num.textContent, 'Emblem ready');
    phone = true;
    renderTopBar(doc, { favor: cosma({ ready: true }) });
    assert.equal(num.textContent, '1,000');
    phone = false;
    renderTopBar(doc, { favor: cosma({ points: 0, target: 1100 }) });
    assert.equal('data-ready' in chip.a, false);
    assert.equal(num.textContent, '0');
  });

  it('the game asks the shrine rules and the pack, not a message that has gone by', () => {
    const src = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    const at = src.indexOf('function favorReadyNow(');
    const body = src.slice(at, src.indexOf('\n}\n', at));
    assert.match(body, /canClaimEmblem\(shrineState, giantId\)/);
    assert.match(body, /query\('packRoom'/);
    assert.match(body, /emblemWaitingLine\(giantId\)/);
  });
});

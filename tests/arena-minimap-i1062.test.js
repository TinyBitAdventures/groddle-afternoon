/**
 * I1062: the small street map stays up, at its full height, in the Game of Crowns and Math Mayhem,
 * with a dot for everybody, as in Glitch (MiniMapView.as colorPC; GSJS inc_games.js games_set_it_map
 * 449-467 and games_show_mayhem_score 1157-1188). Story scenes, the tutorial and the Hog Haul still
 * have none, and the map goes back to how the player had it after the match.
 * Run: node --test tests/arena-minimap-i1062.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createStreetMinimap, markHasMenu } from '../public/js/ui/street-minimap.js?fresh=i1062';
import { minimapRows, stateFor } from '../public/js/features/street-minimap-feature.js?fresh=i1062';
import { crownsFeature } from '../public/js/features/crowns-feature.js?fresh=i1062';
import { mayhemFeature } from '../public/js/features/mayhem-feature.js?fresh=i1062';
import { CROWNS_STREET } from '../public/js/game-of-crowns.js?v=44ed32e6';

const read = (p) => readFileSync(join(import.meta.dirname, '..', p), 'utf8');

/* A small stand-in DOM (as street-minimap-ready.test.js). */
function fakeEl(tag = 'div') {
  const on = {};
  const el = {
    hidden: false, inert: false, dataset: {}, attrs: {}, children: [], sel: new Map(), clientWidth: 192, offsetWidth: 0,
    style: { props: {}, setProperty(k, v) { this.props[k] = v; } },
    classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); }, toggle(c, v) { if (v) this.set.add(c); else this.set.delete(c); } },
    setAttribute(k, v) { el.attrs[k] = String(v); }, getAttribute: (k) => el.attrs[k] ?? null, removeAttribute(k) { delete el.attrs[k]; },
    addEventListener(t, fn) { (on[t] ||= []).push(fn); },
    fire(t, e = {}) { for (const fn of on[t] || []) fn({ target: el, stopPropagation() {}, preventDefault() {}, ...e }); },
    append(...kids) { for (const k of kids) { el.children = el.children.filter((c) => c !== k); el.children.push(k); } },
    get lastElementChild() { return el.children.at(-1) || null; },
    replaceChildren() { el.children = []; }, remove() {}, contains: () => false, closest: () => null, focus() {}, decode: () => Promise.resolve(),
    querySelector(s) { if (!el.sel.has(s)) el.sel.set(s, fakeEl()); return el.sel.get(s); }, querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 192, bottom: 100, width: 192, height: 100 }),
  };
  if (tag === 'canvas') {
    el.getContext = () => ({ createLinearGradient: () => ({ addColorStop() {} }), clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, drawImage() {} });
    el.toDataURL = () => 'data:image/png;base64,AAAA';
  }
  return el;
}
// Taller than the rolled-up map: 192 px wide, 153.6 px high.
const tall = { tsid: CROWNS_STREET, bounds: { l: -1500, r: 1500, t: -2400, b: 0 }, signposts: [], gradient: {} };
function makeView() {
  const view = createStreetMinimap({ createElement: fakeEl, documentElement: { clientWidth: 1280 }, activeElement: null }, fakeEl(), { raf: (fn) => fn(0), reducedMotion: () => true, maxHeight: () => 600 });
  view.setStreet(tall);
  view.setState('shown');
  return view;
}
const height = (view) => Number.parseFloat(view.root.style.props['--mm-h']);

describe('I1062: the map stays open for the match', () => {
  it('opens to its full height, and the pointer leaving, a window over it or a redraw keep it open', () => {
    const view = makeView();
    const rolled = height(view);
    view.holdOpen(true);
    assert.equal(view.expanded, true);
    assert.ok(height(view) > rolled * 1.3 && Math.abs(height(view) - view.geometry.mapH) < 0.01, 'the whole street');
    view.root.fire('pointerleave');
    view.root.fire('focusout');
    assert.equal(view.expanded, true);
    view.setState('hidden');
    assert.equal(view.expanded, false);
    view.setState('shown');
    assert.equal(view.expanded, true, 'open again after the window over it closes');
    view.setStreet(tall, { keepPicture: true });
    assert.equal(view.expanded, true);
    assert.ok(Math.abs(height(view) - view.geometry.mapH) < 0.01);
  });

  it('the player can still roll it up, and after the match it is as it was', () => {
    const view = makeView();
    const rolled = height(view);
    view.holdOpen(true);
    view.root.querySelector('.smm-tab').fire('click');
    assert.equal(view.expanded, false, 'their choice holds');
    view.holdOpen(true);
    assert.equal(view.expanded, false, 'asked every tick: never opened against them');
    view.holdOpen(false);
    assert.equal(view.expanded, false);
    view.holdOpen(true);
    view.holdOpen(false);
    assert.equal(view.expanded, false);
    assert.equal(height(view), rolled);
    view.root.querySelector('.smm-tab').fire('click');
    view.root.fire('pointerleave');
    assert.equal(view.expanded, false, 'rolls up by itself again, as on any street');
  });
});

describe('I1062: when the map shows', () => {
  const engine = (arena, over = {}) => ({ street: tall, started: true, instanceHold: 'x', query: (h) => (h === 'minimapArena' ? arena : null), ...over });
  it('a game that answers keeps it; any other hold, the tutorial and the voice still hide it', () => {
    const arena = { rivals: [], looks: {}, you: '' };
    assert.equal(stateFor(engine(arena)), 'shown');
    assert.equal(stateFor(engine(null)), 'hidden', 'a story scene or the Hog Haul');
    assert.equal(stateFor(engine(arena, { vogOpen: () => true })), 'hidden');
    assert.equal(stateFor(engine(arena, { query: (h) => (h === 'minimapArena' ? arena : h === 'tutorialRunning' ? true : null) })), 'hidden');
  });
  it('the Hog Haul answers nothing', () => {
    for (const f of ['hog-haul-feature', 'hog-haul-mp-feature']) {
      let src = '';
      try { src = read(`public/js/features/${f}.js`); } catch { continue; }
      assert.doesNotMatch(src, /minimapArena/);
    }
  });
});

describe('I1062: a dot for everybody', () => {
  it('no match, no answer; another street, no answer', () => {
    for (const f of [crownsFeature, mayhemFeature]) {
      assert.equal(f.minimapArena({ streetTsid: CROWNS_STREET }), null);
      assert.equal(f.minimapArena({ streetTsid: 'LIF12NLMGEO160J' }), null);
    }
  });

  it('solo: white dots for the computer players, the crown gold; they open no menu', () => {
    const arena = {
      rivals: [{ id: 'Amp', label: 'Amp', x: 1, y: 2 }, { id: 'Lily Linguistic', label: 'Lily Linguistic', x: 3, y: 4 }],
      looks: { Amp: { colorGroup: '#ffd616', label: 'Amp (Crown)', top: true } },
      you: '',
    };
    const rows = minimapRows({ query: () => null }, arena);
    assert.deepEqual(rows.map((r) => [r.kind, r.id, r.label, r.colorGroup || 'white']), [
      ['player', 'local-Amp', 'Amp (Crown)', '#ffd616'],
      ['player', 'local-Lily Linguistic', 'Lily Linguistic', 'white'],
    ]);
    assert.ok(rows.every((r) => !markHasMenu(r)));
  });

  it('online: the players already on the map take their look, and keep their place and menu', () => {
    const engine = { query: (h) => (h === 'minimapPlayers' ? [{ id: 7, label: 'Kim', x: 1, y: 2 }, { id: 9, label: 'Ada', x: 3, y: 4 }] : null) };
    const rows = minimapRows(engine, { rivals: [], looks: { 7: { colorGroup: '#CC0000', gameText: '12' } }, you: '#0C6AE0' });
    assert.deepEqual(rows[0], { kind: 'player', id: 7, label: 'Kim', x: 1, y: 2, colorGroup: '#CC0000', gameText: '12' });
    assert.equal(rows[1].colorGroup, undefined);
    assert.ok(markHasMenu(rows[0]));
  });

  it('the crown draws over the others; your own dot takes a ring and loses it', () => {
    const view = makeView();
    const dots = view.root.querySelector('.smm-dots');
    const you = view.root.querySelector('.smm-you');
    const row = (id, extra = {}) => ({ kind: 'player', id, label: id, x: 10, y: 10, ...extra });
    view.update({ x: 5, y: 5 }, [row('a', { colorGroup: '#ffd616', top: true }), row('b')]);
    view.update({ x: 5, y: 5 }, [row('a', { colorGroup: '#ffd616', top: true }), row('b')], { youRing: '#ffd616' });
    assert.equal(dots.children.length, 2);
    assert.equal(dots.lastElementChild.dataset.mark, 'player:a');
    assert.match(you.style.boxShadow, /#ffd616/);
    view.update({ x: 5, y: 5 }, [row('a')]);
    assert.equal(you.style.boxShadow, '');
    assert.equal(dots.children[0].dataset.colour, '#ffffff');
  });
});

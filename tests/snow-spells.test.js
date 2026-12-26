/**
 * SNOW IN SPELLS (Austin 2026-12-12: "We should make the snow a bit more random. It shouldn't always be on."):
 * the Glitchmas snow comes and goes in spells from the shared game clock, seeded by the time and the region, so
 * everyone on a street sees the same snow. Pins: the schedule is the same for the same clock and region; about
 * 40 % of game time snows, in spells of one to four game hours with gaps; regions differ; a spell fades in and out;
 * the level scales the flakes and their fall; the view lets flakes fall in and out instead of popping; `?snow=`
 * (solo only) forces it.
 * Run: node --test tests/snow-spells.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GAME_EPOCH_MS, GAME_HOUR_MS } from '../public/js/game-day.js?v=7985047b';
import {
  SNOW_DENSITY,
  SNOW_ON_LEVEL,
  SNOW_SLOT_MS,
  SNOW_SPELL,
  snowDensity,
  snowFlag,
  snowLevelWith,
  snowRegionKey,
  snowSpellAt,
  snowSpellIn,
  spellRamp,
} from '../public/js/snow-spells.js?v=55d2e1b2';

const DAY0 = GAME_EPOCH_MS + 40_000 * SNOW_SLOT_MS;

describe('snow spells: the schedule', () => {
  it('is the same for the same clock and region (every client computes the same)', () => {
    for (const hub of ['137', '56', '86', 'home']) {
      for (let i = 0; i < 50; i++) {
        const t = DAY0 + i * 0.37 * GAME_HOUR_MS;
        assert.deepEqual(snowSpellAt(hub, t), snowSpellAt(hub, t), `${hub} ${i}`);
      }
    }
    // Streets of one region share it: Groddle Forest and Groddle Meadow.
    assert.equal(snowRegionKey('56'), snowRegionKey('58'));
    assert.deepEqual(snowSpellAt('56', DAY0 + 3 * GAME_HOUR_MS).spell, snowSpellAt('58', DAY0 + 3 * GAME_HOUR_MS).spell);
  });

  it('snows about 40 % of game time, in spells of one to four game hours with a gap between', () => {
    const slots = 4000;
    let snowing = 0;
    const lens = [];
    let prevEnd = -Infinity;
    for (let s = 0; s < slots; s++) {
      const spell = snowSpellIn('region:groddle', 40_000 + s);
      if (!spell) continue;
      const h = (spell.end - spell.start) / GAME_HOUR_MS;
      lens.push(h);
      snowing += spell.end - spell.start;
      assert.ok(spell.start - prevEnd >= 2 * SNOW_SPELL.marginH * GAME_HOUR_MS - 1, 'a gap before each spell');
      prevEnd = spell.end;
      assert.ok(spell.intensity >= SNOW_SPELL.light && spell.intensity <= 1);
    }
    const share = snowing / (slots * SNOW_SLOT_MS);
    assert.ok(share > 0.36 && share < 0.44, `share ${share}`);
    assert.ok(Math.min(...lens) >= 1 && Math.max(...lens) <= 4);
    assert.ok(lens.some((h) => h < 1.5) && lens.some((h) => h > 3.5), 'short and long spells both come');
  });

  it('differs between regions', () => {
    let differ = 0;
    for (let s = 0; s < 200; s++) {
      const a = snowSpellIn(snowRegionKey('137'), 40_000 + s);
      const b = snowSpellIn(snowRegionKey('86'), 40_000 + s);
      if (Boolean(a) !== Boolean(b) || (a && b && a.start !== b.start)) differ += 1;
    }
    assert.ok(differ > 150, `${differ} of 200 slots differ`);
    // A hub with no weather region (a home street) has its own.
    assert.equal(snowRegionKey('home'), 'hub:home');
    assert.equal(snowRegionKey('137'), 'region:snow');
  });

  it('fades in and out over a quarter of a game hour, never popping', () => {
    const spell = { start: 1000, end: 1000 + 2 * GAME_HOUR_MS, intensity: 0.8 };
    const fade = SNOW_SPELL.fadeH * GAME_HOUR_MS;
    assert.equal(spellRamp(spell, 999), 0);
    assert.equal(spellRamp(spell, 1000), 0);
    assert.equal(spellRamp(spell, 1000 + fade / 2), 0.5);
    assert.equal(spellRamp(spell, 1000 + GAME_HOUR_MS), 1);
    assert.equal(spellRamp(spell, spell.end - fade / 4), 0.25);
    assert.equal(spellRamp(spell, spell.end), 0);
    // Through a real spell the level never jumps more than a little in a game minute.
    let found = null;
    for (let s = 0; !found; s++) found = snowSpellIn('region:snow', 40_000 + s);
    let prev = 0;
    for (let t = found.start - GAME_HOUR_MS; t < found.end + GAME_HOUR_MS; t += GAME_HOUR_MS / 60) {
      const at = snowSpellAt('137', t);
      if (at.spell?.start !== found.start) continue;
      assert.ok(Math.abs(at.level - prev) <= found.intensity / 15 + 0.002, `jump at ${t}: ${prev} -> ${at.level}`);
      prev = at.level;
    }
  });

  it('the level scales the flakes (0.3 to 1.5 of the base) and the fall (0.8 to 1.25)', () => {
    assert.deepEqual(snowDensity(0), { count: 0, speed: SNOW_DENSITY.slow });
    assert.equal(snowDensity(1).count, 1.5);
    assert.equal(snowDensity(1).speed, 1.25);
    assert.ok(snowDensity(0.1).count < snowDensity(0.9).count);
  });

  it('?snow=on|off|<0-1> forces it (solo; game code passes no flag online)', () => {
    assert.equal(snowFlag('on'), 'on');
    assert.equal(snowFlag('off'), 'off');
    assert.equal(snowFlag('0.4'), 0.4);
    assert.equal(snowFlag('2'), null);
    assert.equal(snowFlag(null), null);
    assert.equal(snowLevelWith(0, 'on'), SNOW_ON_LEVEL);
    assert.equal(snowLevelWith(0.3, 'on'), 0.3);
    assert.equal(snowLevelWith(0.9, 'off'), 0);
    assert.equal(snowLevelWith(0, 0.25), 0.25);
    assert.equal(snowLevelWith(0.5, null), 0.5);
  });
});

class StubContainer {
  constructor() { this.children = []; this.parent = null; this.position = { set: (x, y) => { this.x = x; this.y = y; } }; this.visible = true; }
  addChild(...cs) { for (const c of cs) { if (c.parent) c.parent.removeChild(c); c.parent = this; this.children.push(c); } return cs[0]; }
  addChildAt(c, i) { if (c.parent) c.parent.removeChild(c); c.parent = this; this.children.splice(i, 0, c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; return c; }
  getChildIndex(c) { return this.children.indexOf(c); }
  destroy() { this.parent?.removeChild(this); this.destroyed = true; }
}
class StubGraphics extends StubContainer {
  setFillStyle() { return this; }
  circle() { return this; }
  fill() { return this; }
}

describe('snow spells: the view (seasons-feature)', async () => {
  const { snowForTests, snowState } = await import('../public/js/features/seasons-feature.js?v=f8ba5859');
  const make = (extra = {}) => {
    const world = new StubContainer();
    const entity = Object.assign(new StubContainer(), { label: 'entities' });
    world.addChild(entity);
    const stage = new StubContainer();
    stage.addChild(world);
    return { PIXI: { Container: StubContainer, Graphics: StubGraphics }, stage, entityLayer: entity, camera: { x: 0, y: 0, w: 960, h: 408 }, setData() {}, ...extra };
  };
  const showing = () => snowState().bands.reduce((n, b) => n + b.count, 0);
  const falling = () => snowState().bands.reduce((n, b) => n + b.falling, 0);

  it('a light spell shows few flakes, a full one many, from one set made once', () => {
    const engine = make();
    snowForTests.start(engine, 0.1);
    const light = showing();
    const made = snowState().bands.reduce((n, b) => n + b.made, 0);
    snowForTests.level(1);
    const full = showing();
    assert.ok(light < full / 2.5, `${light} vs ${full}`);
    assert.equal(snowState().bands.reduce((n, b) => n + b.made, 0), made, 'no new flakes made');
    assert.equal(snowState().speed, 1.25);
    snowForTests.clear();
  });

  it('easing off, the extra flakes fall on out of view; at 0 the snow ends once the last has gone', () => {
    const engine = make();
    snowForTests.start(engine, 0.8);
    const before = falling();
    snowForTests.level(0);
    assert.equal(showing(), 0);
    assert.equal(falling(), before, 'nothing vanishes at once');
    let frames = 0;
    while (!snowForTests.drained() && frames < 20_000) { snowForTests.tick(50, engine); frames++; }
    assert.ok(snowForTests.drained(), 'every flake fell out of view');
    assert.ok(frames > 20, 'over a while, not at once');
    snowForTests.clear();
  });

  it('rising, new flakes fall in from above the view', () => {
    const engine = make();
    snowForTests.start(engine, 0.1);
    const before = falling();
    snowForTests.level(1);
    assert.ok(falling() > before);
    // The new ones start above the view (not in the snapshot until in).
    const shown = snowState().bands.reduce((n, b) => n + b.flakes.length, 0);
    assert.ok(shown <= 18);
    snowForTests.clear();
  });

  it('online the ?snow= flag is ignored: the clock alone says', () => {
    let spell = null;
    for (let s = 0; !spell || spell.intensity < 0.3; s++) spell = snowSpellIn('region:snow', 40_000 + s);
    const t = spell.start + 0.5 * GAME_HOUR_MS;
    assert.ok(snowSpellAt('137', t).level > 0);
    const street = { hubId: '137' };
    const solo = make({ street, mode: 'solo', param: (k) => (k === 'snow' ? 'off' : null) });
    const online = make({ street, mode: 'multiplayer', param: (k) => (k === 'snow' ? 'off' : null) });
    assert.equal(snowForTests.levelNow(solo, t), 0);
    assert.equal(snowForTests.levelNow(online, t), snowSpellAt('137', t).level);
  });
});

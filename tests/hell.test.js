/**
 * Croaking, Hell One grape penance, resurrection, Pooped, and hell quests.
 * Run: node --test tests/hell.test.js
 */
import { before, describe, it } from 'node:test';
import { imageSize } from '../tools/image-size.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_LOCATION,
  GRAPES_REQUIRED,
  HELL_ACHIEVEMENTS,
  HELL_BUFFS,
  HELL_ITEMS,
  HELL_LOCATION,
  HELL_MUSIC,
  GRAPE_WORLD_FRAME,
  HELL_ONE_GRAPES,
  HELL_ONE_PLATFORMS,
  HELL_QUESTS,
  HELL_SOUNDS,
  HELL_SPRITES,
  HELL_TEXT,
  HOME_TSIDS,
  NARAKA_STREETS,
  achievementEventsFrom,
  canResurrect,
  canTeleport,
  checkLowEnergyWarning,
  checkPooped,
  createHellState,
  croak,
  deathsTodayFor,
  drinkWineOfTheDead,
  energyConsumedTodayFor,
  enforceHellOnEnter,
  ensureHellItems,
  graveMarkerPhase,
  hellEntryPrompt,
  hellHoleFlagForStreet,
  hellHoleOfferText,
  hellNewDay,
  hellPhysics,
  hellQuestOffer,
  isInHell,
  isInHellOne,
  metabolicGate,
  normalizeHellState,
  noteEnergyConsumed,
  noteNarakaVisit,
  onEnergyGained,
  isPooped,
  planHellGrapes,
  recognizeDeath,
  remainingGrapes,
  resolveReloadLocation,
  resurrect,
  shouldCroak,
  shouldWarnLowEnergy,
  squishGrape,
  wineDrinkConditions,
} from '../public/js/hell.js?v=e2ae83c7';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=3be7988a';
import { hellFeature } from '../public/js/features/hell-feature.js?v=0844dc0f';
import { Display, fakePixi } from './fake-scene.js';
import { GAME_DAY_MS, getGameDayKey, getGameDayStartMs } from '../public/js/game-day.js?v=1d62b128';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b4cdcc48';
import {
  applyAchievementProgress,
  createAchievementState,
} from '../public/js/achievements.js?v=2399f37c';

const here = dirname(fileURLToPath(import.meta.url));
const publicRoot = join(here, '../public');
const locationData = join(here, '../../streets/mnt/stos/location_data');

/** Mid-day timestamp so +minutes never crosses a game-day boundary. */
const DAY0 = getGameDayStartMs(Date.UTC(2026, 9, 19, 12)) + GAME_DAY_MS / 2;
const DAY1 = DAY0 + GAME_DAY_MS;
const fixedRng = (value) => () => value;

const STREET = { streetTsid: 'GLI2V0UN7RD1T2J', x: 1840, y: 905, now: DAY0, rng: fixedRng(0) };

function pc(energy = 0, mood = 0) {
  return { energy, mood, energyMax: 100, moodMax: 100, activeBuffs: [] };
}

function croaked(ctx = {}) {
  const r = croak(createHellState(), { ...STREET, ...ctx });
  assert.equal(r.ok, true);
  return r;
}

function squishMany(state, n, now = DAY0) {
  let s = state;
  for (let i = 0; i < n; i += 1) s = squishGrape(s, HELL_ONE_GRAPES[i].id, now).state;
  return s;
}

function pngSize(path) {
  const buf = readFileSync(path);
  return { width: imageSize(buf).w, height: imageSize(buf).h };
}

before(async () => {
  await loadContentCatalogsFromDir(join(publicRoot, 'assets/content'));
});

describe('source constants', () => {
  it('keeps the exact config hell location, spawns, and penance count', () => {
    assert.equal(HELL_LOCATION.sourceTsid, 'LA5PPFP86NF2FOS');
    assert.equal(HELL_LOCATION.tsid, 'GA5PPFP86NF2FOS');
    assert.deepEqual(
      HELL_LOCATION.sourceSpawns.map((p) => [p.x, p.y]),
      [[-910, -357], [-814, -357], [-712, -357]]
    );
    assert.equal(GRAPES_REQUIRED, 11);
    assert.equal(HELL_TEXT.croaked, 'You croaked!');
    assert.equal(HELL_TEXT.aboutToCroak, 'You are about to croak! Find something to eat.');
    assert.equal(HELL_SOUNDS.croak, 'CROAK');
    assert.equal(HELL_SOUNDS.squish, 'SQUISH_GRAPES');
    assert.deepEqual({ ...HELL_BUFFS.pooped.physics }, { speed: 0.5, jump: 0.5 });
  });

  it('maps hell spawns into street screen space on the raised ledge', () => {
    const street = JSON.parse(readFileSync(join(publicRoot, 'assets/streets/GA5PPFP86NF2FOS.json'), 'utf8'));
    assert.deepEqual(street.bounds, { ...HELL_LOCATION.bounds });
    assert.deepEqual(
      street.platforms.map((p) => ({ ...p })),
      HELL_ONE_PLATFORMS.map((p) => ({ ...p }))
    );
    const ledge = street.platforms.find((p) => p.id === 'pl1263890361047');
    for (const spawn of HELL_LOCATION.spawns) {
      assert.equal(spawn.x, spawn.sourceX - street.bounds.l);
      assert.equal(spawn.y, spawn.sourceY - street.bounds.t);
      assert.equal(spawn.groundY, ledge.y1 - street.bounds.t);
      assert.ok(spawn.sourceX > ledge.x1 && spawn.sourceX < ledge.x2);
      assert.ok(spawn.groundY - spawn.y === 13);
    }
    assert.deepEqual(HELL_LOCATION.spawns.map((s) => [s.x, s.y]), [[590, 643], [686, 643], [788, 643]]);
    // The Hell Hole is the only floor gap, under the signpost_hell deco.
    const sign = street.layers.find((l) => l.name === 'middleground').decos.find((d) => d.sprite === 'signpost_hell');
    assert.ok(sign.x > HELL_LOCATION.hellHole.sourceX1 && sign.x < HELL_LOCATION.hellHole.sourceX2);
  });

  it('resolves the default location against the imported Burnabee street', () => {
    const street = JSON.parse(readFileSync(join(publicRoot, `assets/streets/${DEFAULT_LOCATION.tsid}.json`), 'utf8'));
    assert.equal(DEFAULT_LOCATION.x, DEFAULT_LOCATION.sourceX - street.bounds.l);
    assert.equal(DEFAULT_LOCATION.y, DEFAULT_LOCATION.sourceY - street.bounds.t);
  });

  it('lists all seven Naraka streets with the archived 263 grapes', () => {
    assert.equal(NARAKA_STREETS.length, 7);
    assert.equal(NARAKA_STREETS.reduce((sum, row) => sum + row.grapes, 0), 263);
    const index = JSON.parse(readFileSync(join(publicRoot, 'assets/streets/index.json'), 'utf8'));
    for (const row of NARAKA_STREETS) {
      assert.ok(index.streets[row.tsid], `${row.tsid} imported`);
      const xml = join(locationData, `${row.sourceTsid}.xml`);
      if (existsSync(xml)) {
        const count = (readFileSync(xml, 'utf8').match(/label="Bunch of Hellish Grapes"/g) || []).length;
        assert.equal(count, row.grapes, row.label);
      }
    }
    assert.equal(isInHell('LA5RPAFK9OE28GN'), true);
    assert.equal(isInHell('GLI2V0UN7RD1T2J'), false);
    assert.equal(isInHell('GXXXX', '40'), true);
    assert.equal(isInHellOne('LA5PPFP86NF2FOS'), true);
  });
});

describe('grapes', () => {
  it('places 51 Hell One grapes on walkable floor, never over the Hell Hole', () => {
    assert.equal(HELL_ONE_GRAPES.length, 51);
    const ids = new Set(HELL_ONE_GRAPES.map((g) => g.id));
    assert.equal(ids.size, 51);
    for (const g of HELL_ONE_GRAPES) {
      const p = HELL_ONE_PLATFORMS.find((row) => row.id === g.platformId);
      assert.ok(p, g.id);
      assert.ok(g.sourceX >= Math.min(p.x1, p.x2) && g.sourceX <= Math.max(p.x1, p.x2));
      assert.ok(g.sourceX < HELL_LOCATION.hellHole.sourceX1 || g.sourceX > HELL_LOCATION.hellHole.sourceX2);
      assert.equal(g.x, g.sourceX - HELL_LOCATION.bounds.l);
      assert.equal(g.y, g.sourceY - HELL_LOCATION.bounds.t);
      assert.equal(g.variant, GRAPE_WORLD_FRAME);
    }
  });

  // Report #548: a squish took what looked like two to four bunches. Each bunch is one item of
  // count 1 (bunch_of_grapes_hell.js stackmax 1), and Glitch drew a ground item in its count's state
  // (AbstractItemstackView.as 442), so each bunch draws the one-bunch frame. G1118 (Austin
  // 2026-11-21): bunches may overlap and read as piles; since #548 reopened they clump round their
  // spawners (tests/hell-grapes-clumps.test.js).
  it('#548 G1118: every Naraka bunch draws one bunch, stands on its floor, and may overlap another', () => {
    assert.equal(GRAPE_WORLD_FRAME, 0, 'frame 0 is the swf state "1"');
    let overlaps = 0;
    for (const row of NARAKA_STREETS) {
      const street = JSON.parse(readFileSync(join(publicRoot, `assets/streets/${row.tsid}.json`), 'utf8'));
      const grapes = planHellGrapes(street);
      assert.equal(grapes.length, row.grapes, row.label);
      for (const g of grapes) {
        assert.equal(g.variant, GRAPE_WORLD_FRAME, `${row.label} ${g.id}`);
        const p = street.platforms.find((q) => q.id === g.platformId);
        assert.ok(p && (p.pc_perm == null || p.pc_perm === -1), `${row.label} ${g.id} is on walkable floor`);
        assert.ok(g.sourceX >= Math.min(p.x1, p.x2) && g.sourceX <= Math.max(p.x1, p.x2), `${row.label} ${g.id} stands on its platform`);
        const floorY = p.y1 + ((g.sourceX - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1);
        assert.ok(Math.abs(g.sourceY - floorY) <= 1, `${row.label} ${g.id} sits on the floor line`);
      }
      // The one-bunch frame is 49 px wide drawn at 0.8: closer than 39 px, two bunches overlap.
      for (let i = 0; i < grapes.length; i += 1) {
        for (let j = i + 1; j < grapes.length; j += 1) {
          if (Math.abs(grapes[i].x - grapes[j].x) < 39 && Math.abs(grapes[i].y - grapes[j].y) < 31) overlaps += 1;
        }
      }
    }
    assert.ok(overlaps >= 20, `the spawner clumps pile bunches (${overlaps} overlapping pairs)`);
  });

  it('G1118: a squish on overlapping bunches takes the one picked, and the bunch under it stays', () => {
    const saved = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    try {
      const street = JSON.parse(readFileSync(join(publicRoot, 'assets/streets/GA5REO5I9OE2KLS.json'), 'utf8'));
      const targets = [];
      const data = {};
      const engine = {
        PIXI: fakePixi,
        entityLayer: new Display(),
        pc: pc(0, 0),
        inv: {},
        streetTsid: street.tsid,
        street: { ...street, hubId: '40' },
        register: (t) => { targets.push(t); return t; },
        unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
        setData: (k, v) => { data[k] = v; },
        param: () => null,
        achievement() {},
        questFlag() {},
        playSound() {},
        pushActivity() {},
        updateHud() {},
        toast() {},
        save() {},
      };
      hellFeature.restore(croaked().state);
      hellFeature.onStreetEnter(engine.street, engine);
      assert.equal(targets.length, 30);
      // Two bunches drawn over each other: one pile.
      let pile = null;
      for (let i = 0; i < targets.length && !pile; i += 1) {
        for (let j = i + 1; j < targets.length && !pile; j += 1) {
          const [a, b] = [targets[i], targets[j]];
          if (Math.abs(a.sprite.x - b.sprite.x) < 20 && Math.abs(a.sprite.y - b.sprite.y) < 10) pile = [a, b];
        }
      }
      assert.ok(pile, 'Dhuma Maya has a pile');
      const [picked, under] = pile;
      assert.notEqual(picked.grapeId, under.grapeId, 'each bunch in a pile is its own item');
      hellFeature.runVerb(picked, 'squish', engine);
      assert.equal(data.hellGrapes, '1', 'one squish counts one bunch');
      assert.equal(data.hellGrapesOnGround, '29');
      assert.ok(!targets.includes(picked), 'the picked bunch is gone');
      assert.ok(targets.includes(under), 'the bunch under it stays');
      hellFeature.runVerb(picked, 'squish', engine);
      assert.equal(data.hellGrapes, '1', 'the same bunch never counts twice');
    } finally {
      globalThis.PIXI = saved;
      hellFeature.onStreetClear();
      hellFeature.restore({});
    }
  });

  it('is deterministic and uses each street JSON for other Naraka streets', () => {
    const street = JSON.parse(readFileSync(join(publicRoot, 'assets/streets/GA5PV4T79OE2AOA.json'), 'utf8'));
    const a = planHellGrapes(street);
    const b = planHellGrapes(street);
    assert.equal(a.length, 40);
    assert.deepEqual(a, b);
    const hellOne = JSON.parse(readFileSync(join(publicRoot, 'assets/streets/GA5PPFP86NF2FOS.json'), 'utf8'));
    assert.deepEqual(planHellGrapes(hellOne), HELL_ONE_GRAPES.map((g) => ({ ...g })));
  });

  it('registers the hell items in the shared inventory catalog', () => {
    ensureHellItems();
    assert.equal(ITEM_CATALOG.bunch_of_grapes_hell.label, 'Bunch of Hellish Grapes');
    assert.equal(ITEM_CATALOG.bunch_of_grapes_hell.sellable, false);
    assert.equal(ITEM_CATALOG.bunch_of_grapes_hell.stackMax, 1);
    assert.equal(ITEM_CATALOG.wine_of_the_dead.stackMax, 13);
    assert.equal(ITEM_CATALOG.wine_of_the_dead.baseCost, 66);
    assert.equal(ITEM_CATALOG.drink_ticket.label, 'Diabolical Drink Ticket');
  });

  it('ships the recovered CC0 sheets at their measured grids', () => {
    const sheets = [
      HELL_SPRITES.grapesWorld,
      HELL_SPRITES.grapesIcon,
      HELL_SPRITES.wineWorld,
      HELL_SPRITES.wineIcon,
      HELL_SPRITES.drinkTicketIcon,
      HELL_SPRITES.drinkTicketWorld,
      HELL_SPRITES.hellHoleQuestIcon,
      HELL_SPRITES.bartender.idle1,
      HELL_SPRITES.bartender.idle2,
      HELL_SPRITES.bartender.talkLeft,
      HELL_SPRITES.bartender.talkRight,
      HELL_SPRITES.bartender.talkRightOut,
    ];
    for (const sheet of sheets) {
      const size = pngSize(join(publicRoot, sheet.url));
      assert.deepEqual(size, { width: sheet.width, height: sheet.height }, sheet.url);
      if (sheet.cols) {
        const fw = sheet.frameW || HELL_SPRITES.bartender.frameW;
        const fh = sheet.frameH || HELL_SPRITES.bartender.frameH;
        assert.equal(sheet.cols * fw, sheet.width, sheet.url);
        assert.equal(sheet.rows * fh, sheet.height, sheet.url);
      }
    }
    for (const giant of HELL_SPRITES.graveside.giants) {
      const url = HELL_SPRITES.graveside.urlPattern.replace('<giant>', giant);
      assert.deepEqual(pngSize(join(publicRoot, url)), { width: 270, height: 88 });
    }
    for (const item of Object.values(HELL_ITEMS)) assert.ok(existsSync(join(publicRoot, item.icon)), item.icon);
    assert.ok(existsSync(join(publicRoot, HELL_MUSIC.track)));
  });
});

describe('croak to resurrect lifecycle', () => {
  it('croaks at zero energy, squishes 11 grapes, and resurrects to the croak spot', () => {
    const start = createHellState();
    assert.equal(shouldCroak(pc(0), start, { streetTsid: STREET.streetTsid, now: DAY0 }), true);
    assert.equal(shouldCroak(pc(1), start, { streetTsid: STREET.streetTsid, now: DAY0 }), false);

    const r = croak(start, STREET);
    assert.equal(r.state.isDead, true);
    assert.equal(r.state.deathsToday, 1);
    assert.deepEqual(r.state.resurrectLocation, { tsid: STREET.streetTsid, x: 1840, y: 905 });
    assert.deepEqual(
      r.effects.map((e) => e.type),
      ['stop_all_music', 'sound', 'activity', 'metabolics', 'remove_followers', 'remove_buffs', 'buff', 'prompt', 'achievement', 'grave_marker', 'teleport', 'music', 'prompt']
    );
    assert.equal(r.effects.find((e) => e.type === 'sound').key, 'CROAK');
    assert.deepEqual(r.effects.find((e) => e.type === 'metabolics').set, { mood: 0, energy: 0 });
    assert.deepEqual(r.effects.find((e) => e.type === 'remove_buffs').buffs, ['no_no_powder_crash', 'no_no_powder']);
    const grave = r.effects.find((e) => e.type === 'grave_marker');
    assert.equal(grave.y, 905 - 29);
    assert.equal(r.teleport.tsid, 'GA5PPFP86NF2FOS');
    assert.deepEqual([r.teleport.x, r.teleport.y], [590, 643]);
    assert.equal(croak(start, { ...STREET, rng: fixedRng(0.99) }).teleport.spawnIndex, 2);
    const prompt = r.effects.at(-1);
    assert.equal(prompt.text, HELL_TEXT.hellEntryPrompt);
    assert.equal(prompt.delayMs, 1000);

    let s = r.state;
    for (let i = 0; i < 10; i += 1) {
      const step = squishGrape(s, HELL_ONE_GRAPES[i].id, DAY0 + i);
      assert.equal(step.ok, true);
      assert.equal(step.canResurrect, false);
      assert.equal(step.effects[0].key, 'SQUISH_GRAPES');
      assert.equal(step.effects.at(-1).text, 'You squished a Bunch of Hellish Grapes.');
      s = step.state;
    }
    assert.equal(canResurrect(s), false);
    assert.equal(remainingGrapes(s, HELL_ONE_GRAPES).length, 41);
    const last = squishGrape(s, HELL_ONE_GRAPES[10].id, DAY0 + 20);
    assert.equal(last.canResurrect, true);
    assert.equal(last.remaining, 0);
    assert.equal(last.effects.at(-1).type, 'resurrect');

    const up = resurrect(last.state, pc(0, 0), DAY0 + 30);
    assert.equal(up.ok, true);
    assert.equal(up.state.isDead, false);
    // #911: the croak left you Pooped, so you come back at 5% (player.js 1344-1347).
    assert.deepEqual(up.metabolics, { energy: 5, mood: 0, pooped: true });
    assert.deepEqual({ tsid: up.target.tsid, x: up.target.x, y: up.target.y }, { tsid: STREET.streetTsid, x: 1840, y: 905 });
    const types = up.effects.map((e) => e.type);
    assert.deepEqual(types, ['remove_grave_marker', 'music_stop', 'metabolics', 'quest_flag', 'clear_map_path', 'remove_followers', 'teleport']);
    assert.equal(up.effects[1].fadeSeconds, 2);
    assert.equal(up.effects[3].flag, 'resurrected');
    assert.equal(up.state.grapesSquished, 0);
    assert.equal(up.state.resurrectLocation, null);
    assert.equal(up.state.graveMarker, null);
  });

  it('ignores a second squish of the same grape', () => {
    const s = croaked().state;
    const once = squishGrape(s, HELL_ONE_GRAPES[0].id, DAY0);
    const twice = squishGrape(once.state, HELL_ONE_GRAPES[0].id, DAY0);
    assert.equal(twice.ok, false);
    assert.equal(twice.reason, 'already_squished');
    assert.equal(twice.state.grapesSquished, 1);
    assert.equal(squishGrape(createHellState(), HELL_ONE_GRAPES[1].id).reason, 'not_dead');
  });

  it('resets the grape field on the next croak', () => {
    const first = squishMany(croaked().state, 11);
    const alive = resurrect(first, pc(), DAY0).state;
    const again = croak(alive, { ...STREET, now: DAY1 });
    assert.equal(again.ok, true);
    assert.equal(again.state.squishedGrapeIds.length, 0);
    assert.equal(remainingGrapes(again.state, HELL_ONE_GRAPES).length, 51);
    assert.equal(hellEntryPrompt(again.state).delayMs, 30000);
  });

  it('cannot croak while dead, in hell, locked, or Walking Dead', () => {
    const dead = croaked().state;
    assert.equal(croak(dead, STREET).reason, 'dead');
    assert.equal(croak(createHellState(), { ...STREET, streetTsid: 'GA5PPFP86NF2FOS' }).reason, 'in_hell');
    assert.equal(croak(createHellState(), { ...STREET, streetTsid: 'GA5RPAFK9OE28GN' }).reason, 'in_hell');
    assert.equal(croak(createHellState(), { ...STREET, locked: true }).reason, 'locked');
    const zombie = { ...pc(0), activeBuffs: ['walking_dead'] };
    assert.equal(shouldCroak(zombie, createHellState(), { streetTsid: STREET.streetTsid, now: DAY0 }), false);
    const powdered = { ...pc(0), activeBuffs: ['no_no_powder'] };
    assert.equal(shouldCroak(powdered, createHellState(), { streetTsid: STREET.streetTsid, now: DAY0 }), false);
  });

  it('croaks only once per game day, then Pooped takes over', () => {
    // #911: the croak itself leaves you Pooped (player.js 1257-1261); eating over 5% ends it.
    const back = resurrect(squishMany(croaked().state, 11), pc(), DAY0).state;
    assert.equal(isPooped(back, DAY0), 'pooped');
    const s = onEnergyGained(back, pc(6), DAY0).state;
    assert.equal(deathsTodayFor(s, DAY0), 1);
    assert.equal(shouldCroak(pc(0), s, { streetTsid: STREET.streetTsid, now: DAY0 + 60000 }), false);
    const poop = checkPooped(s, pc(5), DAY0 + 60000);
    assert.equal(poop.applied, 'pooped');
    assert.equal(poop.effects.at(-1).text, HELL_TEXT.pooped);
    assert.equal(poop.state.pooped.expiresAt, getGameDayStartMs(DAY0) + GAME_DAY_MS);
    assert.deepEqual(hellPhysics(poop.state, DAY0 + 60000), { speed: 0.5, jump: 0.5 });
    assert.equal(canTeleport(poop.state, 'GLI2V0UN7RD1T2J', DAY0 + 60000).error, HELL_TEXT.teleportPooped);
    // Ticket 823: only a teleport; a signpost, door, teleporter, subway or the trip home still works.
    assert.equal(canTeleport(poop.state, 'GLI2V0UN7RD1T2J', DAY0 + 60000, '', { teleport: false }).ok, true);
    assert.equal(checkPooped(s, pc(6), DAY0).applied, null);
    const recovered = onEnergyGained(poop.state, pc(6), DAY0 + 70000);
    assert.equal(recovered.removed, 'pooped');
    assert.equal(recovered.state.pooped, null);
    const superPoop = checkPooped(poop.state, pc(0), DAY0 + 80000, { energyConsumedToday: 2000 });
    assert.equal(superPoop.applied, 'super_pooped');
    assert.equal(metabolicGate(superPoop.state, 'energy', 'gain', DAY0 + 80000).text, HELL_TEXT.superPoopedEnergyGain);
    // New game day: deaths reset and the croak becomes possible again.
    const tomorrow = hellNewDay(superPoop.state, pc(0), DAY1);
    assert.equal(tomorrow.state.pooped, null);
    assert.equal(shouldCroak(pc(0), tomorrow.state, { streetTsid: STREET.streetTsid, now: DAY1 }), true);
  });

  it('G200: energy lost today counts toward Super Pooped (inc_metabolics.js 134, 149)', () => {
    const gsjs = join(here, '../../glitch-GameServerJS/players/inc_metabolics.js');
    if (existsSync(gsjs)) {
      const src = readFileSync(gsjs, 'utf8');
      assert.match(src, /var change = this\.metabolics\.energy\.apiDec\(x\);[\s\S]{0,200}this\.daily_history_increment\('energy_consumed', change \* -1\);/);
      assert.match(src, /if \(this\.daily_history_get\(current_day_key\(\), 'energy_consumed'\) >= this\.metabolics\.energy\.top \* 20 && !this\.buffs_has\('super_pooped'\)\)\{\s*if \(this\.buffs_has\('pooped'\)\) this\.buffs_remove\('pooped'\);\s*this\.buffs_apply\('super_pooped'/);
    }
    // The count: per game day, only real losses, never while dead, kept through a save.
    let s = createHellState();
    assert.equal(energyConsumedTodayFor(s, DAY0), 0);
    s = noteEnergyConsumed(s, 120, DAY0);
    s = noteEnergyConsumed(s, 0.5, DAY0 + 1000);
    s = noteEnergyConsumed(s, -40, DAY0 + 2000);
    s = noteEnergyConsumed(s, 'x', DAY0 + 2000);
    assert.equal(energyConsumedTodayFor(s, DAY0 + 3000), 120.5);
    assert.equal(energyConsumedTodayFor(normalizeHellState(JSON.parse(JSON.stringify(s))), DAY0), 120.5, 'saved');
    assert.equal(energyConsumedTodayFor(s, DAY1), 0, 'a new game day starts at 0');
    assert.equal(energyConsumedTodayFor(noteEnergyConsumed(s, 30, DAY1), DAY1), 30);
    assert.equal(noteEnergyConsumed(croaked().state, 50, DAY0).energyConsumedToday, 0, 'the dead lose nothing');

    // Croaked today and at 5%: Pooped below 20x the tank, Super Pooped at it.
    const alive = onEnergyGained(resurrect(squishMany(croaked().state, 11), pc(), DAY0).state, pc(6), DAY0).state;
    const under = noteEnergyConsumed(alive, 1999, DAY0);
    assert.equal(checkPooped(under, pc(5), DAY0 + 1000).applied, 'pooped');
    const at = noteEnergyConsumed(under, 1, DAY0);
    const sup = checkPooped(at, pc(5), DAY0 + 1000);
    assert.equal(sup.applied, 'super_pooped', 'the state count is used when no override is given');
    assert.deepEqual(sup.effects.find((e) => e.type === 'prompt'), { type: 'prompt', text: HELL_TEXT.superPooped, timeoutMs: 10000, choices: [{ value: 'ok', label: 'OK' }] });
    // Already Pooped: it upgrades and Pooped goes (buffs_remove('pooped')).
    const pooped = checkPooped(under, pc(5), DAY0 + 1000).state;
    const upgrade = checkPooped(noteEnergyConsumed(pooped, 1, DAY0), pc(4), DAY0 + 2000);
    assert.equal(upgrade.applied, 'super_pooped');
    assert.deepEqual(upgrade.effects[0], { type: 'remove_buff', buff: 'pooped' });
    // A bigger tank needs more: 20x energyMax.
    assert.equal(checkPooped(at, { ...pc(5), energyMax: 150 }, DAY0 + 1000).applied, 'pooped');
    // Yesterday's count does not carry over.
    assert.equal(checkPooped({ ...at, deathsToday: 1, deathsDayKey: getGameDayKey(DAY1) }, pc(5), DAY1).applied, 'pooped');
  });

  it('resurrects at 5% energy when Pooped, and caps mood at half', () => {
    const dead = { ...croaked().state, pooped: { kind: 'pooped', appliedAt: DAY0, expiresAt: DAY0 + 1e6 } };
    assert.equal(resurrect(dead, pc(), DAY0).metabolics.energy, 5);
    // Living player standing in hell: mood above half is capped.
    const alive = resurrect(createHellState(), { ...pc(50, 90) }, DAY0, { inHell: true });
    assert.equal(alive.metabolics.mood, 50);
    assert.equal(resurrect(createHellState(), pc(), DAY0).ok, false);
  });

  it('blocks metabolic changes while dead with the source lines', () => {
    const dead = croaked().state;
    assert.equal(metabolicGate(dead, 'energy', 'gain').text, "You would have gained energy, but you're dead!");
    assert.equal(metabolicGate(dead, 'mood', 'loss').text, "You would have lost some mood, but you're dead!");
    assert.equal(metabolicGate(createHellState(), 'energy', 'gain').allowed, true);
    assert.equal(canTeleport(dead, 'GLI2V0UN7RD1T2J').error, 'You are dead.');
    assert.equal(canTeleport(dead, 'GA5PV4T79OE2AOA').ok, true);
    assert.equal(canTeleport(createHellState(), 'GA5PV4T79OE2AOA').error, HELL_TEXT.teleportToNaraka);
  });
});

describe('resurrect location rules', () => {
  it('uses the current transit stop when croaking on transit', () => {
    const r = croaked({ inTransit: true, transitStop: { tsid: 'GHVSUBWAY1', x: 300, y: 700 } });
    assert.deepEqual(r.state.resurrectLocation, { tsid: 'GHVSUBWAY1', x: 300, y: 700 });
    assert.equal(r.effects.some((e) => e.type === 'grave_marker'), false);
    const up = resurrect(squishMany(r.state, 11), pc(), DAY0);
    assert.equal(up.target.tsid, 'GHVSUBWAY1');
    const lost = croaked({ inTransit: true });
    assert.equal(resurrect(squishMany(lost.state, 11), pc(), DAY0).target.tsid, DEFAULT_LOCATION.tsid);
  });

  it('returns to the home interior and counts Quiet Tragedy only indoors', () => {
    const inside = croaked({ streetTsid: HOME_TSIDS.interior, x: 1030, y: 700, atHome: true });
    assert.deepEqual(achievementEventsFrom(inside.effects), [
      { counter: 'croaked:at_home', amount: 1 },
      { counter: 'player:deaths', amount: 1 },
    ]);
    assert.equal(inside.state.resurrectLocation.home, 'interior');
    const back = resurrect(squishMany(inside.state, 11), pc(), DAY0);
    assert.deepEqual(
      { tsid: back.target.tsid, x: back.target.x, y: back.target.y, home: back.target.home },
      { tsid: HOME_TSIDS.interior, x: 1030, y: 700, home: 'interior' }
    );
    const yard = croaked({ streetTsid: HOME_TSIDS.street, x: 910, y: 700 });
    assert.deepEqual(achievementEventsFrom(yard.effects), [{ counter: 'player:deaths', amount: 1 }]);
    assert.equal(yard.state.resurrectLocation.home, 'street');
  });

  it('falls back to the default location for vanished instances or missing streets', () => {
    const transient = croaked({ transient: true });
    assert.equal(resurrect(squishMany(transient.state, 11), pc(), DAY0).target.tsid, DEFAULT_LOCATION.tsid);
    const exited = croaked({ transient: true, instanceExit: { tsid: 'GCR10K3BPJK1U6F', x: 400, y: 800 } });
    assert.equal(resurrect(squishMany(exited.state, 11), pc(), DAY0).target.tsid, 'GCR10K3BPJK1U6F');
    const gone = resurrect(squishMany(croaked().state, 11), pc(), DAY0, { streetExists: () => false });
    assert.equal(gone.target.fallback, true);
    assert.deepEqual([gone.target.x, gone.target.y], [2532, 889]);
  });

  it('restores a map path saved at croak time', () => {
    const r = croaked({ mapPath: ['GA', 'GB'] });
    const up = resurrect(squishMany(r.state, 11), pc(), DAY0);
    assert.deepEqual(up.effects.find((e) => e.type === 'restore_map_path').path, ['GA', 'GB']);
  });
});

describe('low-energy warning', () => {
  it('warns once at 10% energy, then waits 60 seconds', () => {
    let s = createHellState();
    assert.equal(shouldWarnLowEnergy(pc(11), s, DAY0), null);
    const first = checkLowEnergyWarning(s, pc(10), DAY0);
    assert.equal(first.warn, true);
    assert.equal(first.text, 'You are about to croak! Find something to eat.');
    s = first.state;
    assert.equal(checkLowEnergyWarning(s, pc(8), DAY0 + 30000).warn, false);
    assert.equal(checkLowEnergyWarning(s, pc(8), DAY0 + 60000).warn, false);
    assert.equal(checkLowEnergyWarning(s, pc(8), DAY0 + 60001).warn, true);
    const afterCroak = resurrect(squishMany(croaked().state, 11), pc(), DAY0).state;
    assert.equal(shouldWarnLowEnergy(pc(9), afterCroak, DAY0 + 1000), 'You are extremely low on energy! Find something to eat.');
    assert.equal(shouldWarnLowEnergy(pc(0), croaked().state, DAY0), null);
    assert.equal(shouldWarnLowEnergy({ ...pc(5), activeBuffs: ['walking_dead'] }, s, DAY1), null);
  });
});

describe('persistence', () => {
  it('normalizes saved state and drops junk', () => {
    const fresh = normalizeHellState(null);
    assert.equal(fresh.isDead, false);
    assert.deepEqual(fresh.squishedGrapeIds, []);
    const dead = squishMany(croaked().state, 4);
    const round = normalizeHellState(JSON.parse(JSON.stringify(dead)));
    assert.deepEqual(round, dead);
    const junk = normalizeHellState({ isDead: 'yes', grapesSquished: 9, squishedGrapeIds: ['a', 'a'], pooped: { kind: 'bogus' } });
    assert.equal(junk.isDead, false);
    assert.equal(junk.grapesSquished, 0);
    assert.equal(junk.pooped, null);
  });

  it('resumes inside hell on reload while dead and keeps penance progress', () => {
    const dead = squishMany(croaked().state, 6);
    const saved = JSON.parse(JSON.stringify(dead));
    const resume = resolveReloadLocation(saved, { tsid: 'GA5PPFP86NF2FOS', x: 900, y: 800 }, DAY0 + 1000);
    assert.equal(resume.action, 'resume_hell');
    assert.deepEqual([resume.target.x, resume.target.y], [900, 800]);
    assert.equal(normalizeHellState(saved).grapesSquished, 6);
    const forced = resolveReloadLocation(saved, { tsid: 'GLI2V0UN7RD1T2J', x: 1, y: 2 }, DAY0 + 1000);
    assert.equal(forced.action, 'force_hell');
    assert.equal(forced.target.tsid, 'GA5PPFP86NF2FOS');
    assert.equal(enforceHellOnEnter(saved, 'GLI2V0UN7RD1T2J').tsid, 'GA5PPFP86NF2FOS');
    assert.equal(enforceHellOnEnter(saved, 'GA5PV4T79OE2AOA'), null);
  });

  it('auto-resurrects a player still dead at the next game day', () => {
    const dead = croaked().state;
    assert.equal(resolveReloadLocation(dead, { tsid: 'GA5PPFP86NF2FOS', x: 0, y: 0 }, DAY1).action, 'resurrect');
    const day = hellNewDay(dead, pc(), DAY1);
    assert.equal(day.resurrection.ok, true);
    assert.equal(day.state.isDead, false);
    assert.equal(day.resurrection.target.tsid, STREET.streetTsid);
    assert.equal(hellNewDay(dead, pc(), DAY0 + 1000).resurrection, null);
  });

  it('sends a living player saved in hell back out', () => {
    const r = resolveReloadLocation(createHellState(), { tsid: 'GA5PPFP86NF2FOS', x: 1, y: 2 }, DAY0);
    assert.equal(r.action, 'resurrect');
    assert.equal(r.target.tsid, DEFAULT_LOCATION.tsid);
    assert.equal(resolveReloadLocation(createHellState(), { tsid: 'GLI2V0UN7RD1T2J', x: 1, y: 2 }, DAY0).action, 'none');
  });
});

describe('graves, hell quests, and Wine of the Dead', () => {
  it('offers It\'s Better in a Hell Hole when mourned while in Hell One', () => {
    const dead = croaked().state;
    const quests = { active: {}, completed: [] };
    const r = recognizeDeath(dead, { type: 'mourn', recognizer: 'Mangeclous', streetTsid: 'GA5PPFP86NF2FOS', questState: quests });
    assert.equal(r.offer, 'hell_hole');
    assert.ok(r.effects[1].text.startsWith('Woah! Did you feel that?'));
    assert.ok(r.effects[1].text.includes('Mangeclous just mourned your death at your gravestone.'));
    assert.equal(r.state.graveMarker.state, 'mourn');
    assert.equal(recognizeDeath(r.state, { type: 'celebrate', recognizer: 'X' }).reason, 'already_recognized');
    assert.equal(hellHoleOfferText({ type: 'celebrate', recognizer: 'Pal' }).includes('Pal just celebrated your life'), true);
    assert.equal(HELL_QUESTS.hell_hole.title, "It's Better in a Hell Hole");
  });

  it('offers Beelzebooze elsewhere in Naraka, or hands over a drink ticket', () => {
    const dead = croaked().state;
    const quests = { active: { hell_hole: {} }, completed: [] };
    const naraka = recognizeDeath(dead, { type: 'celebrate', recognizer: 'Pal', streetTsid: 'GA5PV4T79OE2AOA', questState: quests });
    assert.equal(naraka.offer, 'hell_quest');
    assert.equal(HELL_QUESTS.hell_quest.rewards.xp, 250);
    assert.equal(HELL_QUESTS.hell_quest.rewards.currants, 150);
    const done = { active: {}, completed: ['hell_quest'] };
    const ticket = recognizeDeath(dead, { type: 'mourn', recognizer: 'Pal', streetTsid: 'GA5PPFP86NF2FOS', questState: done });
    assert.equal(ticket.offer, null);
    assert.deepEqual(ticket.effects[1], { type: 'grant_item', classTsid: 'drink_ticket', count: 1 });
    assert.equal(ticket.effects[2].text, 'Pal has mourned your passing, you received a drink ticket for Wine of the Dead.');
    assert.equal(hellQuestOffer(dead, { active: {}, completed: [] }, { completedHellHole: true }), 'hell_quest');
    assert.equal(hellHoleFlagForStreet('LA5PV4T79OE2AOA'), 'jump_hell_hole');
    assert.equal(graveMarkerPhase(dead, DAY0 + 46 * 60 * 1000), 'fading');
    assert.equal(graveMarkerPhase(dead, DAY0 + 61 * 60 * 1000), 'gone');
  });

  it('Wine of the Dead unpoops the dead and kills the living', () => {
    const dead = croaked().state;
    assert.equal(wineDrinkConditions(dead).reason, `${HELL_TEXT.wineNotPooped} ${HELL_TEXT.wineNoRevive}`);
    assert.match(HELL_TEXT.wineNoRevive, /squish 11 bunches/);
    // #151: with Beelzebooze under way the refusal says it finishes by drinking once alive.
    assert.equal(wineDrinkConditions(dead, Date.now(), { beelzebooze: true }).reason,
      `${HELL_TEXT.wineNotPooped} To finish Beelzebooze, drink it once you're back among the living. ${HELL_TEXT.wineNoRevive}`);
    assert.equal(drinkWineOfTheDead(dead, { beelzebooze: true }).text, wineDrinkConditions(dead, Date.now(), { beelzebooze: true }).reason);
    assert.doesNotMatch(HELL_TEXT.wineBeelzebooze, /\u2014/);
    const pooped = { ...dead, pooped: { kind: 'pooped', appliedAt: DAY0, expiresAt: DAY0 + 1e7 } };
    const sip = drinkWineOfTheDead(pooped, { now: DAY0 });
    assert.equal(sip.reason, 'unpooped');
    assert.equal(sip.state.dontGetPooped, true);
    assert.equal(sip.effects.some((e) => e.flag === 'drink_wotd'), true);
    const alive = resurrect(squishMany(dead, 11), pc(), DAY0).state;
    const gulp = drinkWineOfTheDead(alive, { ...STREET, now: DAY0 + 1000 });
    assert.equal(gulp.reason, 'died');
    assert.equal(gulp.state.isDead, true);
    assert.equal(gulp.state.deathsToday, 2);
  });
});

describe('achievement events', () => {
  it('emits exact player:deaths counters that unlock Clumsy on the third croak', () => {
    const badges = createAchievementState();
    let s = createHellState();
    const unlocked = [];
    for (let day = 0; day < 3; day += 1) {
      const now = DAY0 + day * GAME_DAY_MS;
      s = hellNewDay(s, pc(), now).state;
      const r = croak(s, { ...STREET, now });
      assert.equal(r.ok, true, `croak day ${day}`);
      for (const event of achievementEventsFrom(r.effects)) {
        for (const update of applyAchievementProgress(badges, event.counter, event.amount)) {
          if (update.unlocked) unlocked.push(update.classTsid);
        }
      }
      s = resurrect(squishMany(r.state, 11, now), pc(), now).state;
    }
    assert.deepEqual(unlocked, ['clumsy1']);
    assert.equal(s.totalDeaths, 3);
    assert.equal(HELL_ACHIEVEMENTS.darwin_award_winner.num, 11);
  });

  it('unlocks Quiet Tragedy for a home-interior croak', () => {
    const badges = createAchievementState();
    const r = croaked({ streetTsid: HOME_TSIDS.interior, atHome: true });
    const ids = achievementEventsFrom(r.effects)
      .flatMap((e) => applyAchievementProgress(badges, e.counter, e.amount))
      .filter((u) => u.unlocked)
      .map((u) => u.classTsid);
    assert.deepEqual(ids, ['quiet_tragedy']);
  });

  it('counts each Naraka street once toward Naraka Completist', () => {
    const badges = createAchievementState();
    let s = createHellState();
    let unlockedAt = -1;
    const visits = [...NARAKA_STREETS.map((r) => r.tsid), 'GA5PPFP86NF2FOS', 'GLI2V0UN7RD1T2J'];
    visits.forEach((tsid, index) => {
      const step = noteNarakaVisit(s, tsid);
      s = step.state;
      for (const e of step.events) {
        if (applyAchievementProgress(badges, e.counter, e.amount).some((u) => u.unlocked && u.classTsid === 'naraka_completist')) {
          unlockedAt = index;
        }
      }
    });
    assert.equal(unlockedAt, 6);
    assert.equal(s.narakaStreetsVisited.length, 7);
  });
});

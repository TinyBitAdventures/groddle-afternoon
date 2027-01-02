/**
 * Regression tests for Batch 3 fixes:
 * - #1958: optimistic jellisac scoop on visited home streets + HomeYard skips visitor decode on scoop
 * - W194: Craftybot Floor 0 remote drop x-coord (- x0), catch-up SFX suppression, tool-wear sourceCounts, craftResume
 * - W195: Random Act of Kindness verb_fx street broadcast + client rainbow listener
 * - W196: buffered Feat capped-entry merge + onStreetClear save, Multiply your Meditation offer priority,
 *         Help Mine mobile relabelOpenDig on rocks/ice_knob, Group Hall reload hallReturnTo persistence,
 *         Large Alakol showcase model home animal pen bounds.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { capHeld, createOwed, oweReport } from '../public/js/feat-owed.js?v=264f574e';
import { homeAnimalBoundsFor } from '../public/js/features/homes-feature.js?v=acbe53ee';
import { relabelOpenDig } from '../public/js/features/help-mine-feature.js?v=636d61b0';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('Batch 3: buffered Feat capped-entry merge (W196)', () => {
  it('merges unasked capped reports with the same cap key instead of evicting at OWED_MAX', () => {
    const q = createOwed();
    const run = { feat: 'animal_love', run: 5400 };
    for (let i = 0; i < 250; i += 1) {
      oweReport(q, { feat: 'animal_love', n: 1, cap: { key: 'piggy:feed:p1', max: 500 } }, run, 1_000 + i);
    }
    assert.equal(q.list.length, 1, 'merged into a single owed entry');
    assert.equal(q.list[0].n, 250);
    assert.equal(capHeld(q, 'piggy:feed:p1'), 250);
  });
});

describe('Batch 3: Large Alakol showcase model home animal bounds (W196)', () => {
  it('constrains animals on public showcase GHV38BSD7G32CMQ to its large-alakol pen', () => {
    const b = homeAnimalBoundsFor('GHV38BSD7G32CMQ');
    assert.ok(b && b.pen === true, 'expected showcase model home pen bounds');
    assert.ok(b.wall > b.left && b.yardFloorY > 0);
  });
});

describe('Batch 3: Help Mine relabelOpenDig supports rocks and ice_knob (W196)', () => {
  it('relabels an open rock verb menu to "help mine" when another player is mining', () => {
    const labelEl = { textContent: 'Mine' };
    const attrs = new Map([['aria-label', 'Mine, 5 energy']]);
    const rowEl = {
      dataset: {},
      querySelector: () => labelEl,
      getAttribute: (k) => attrs.get(k) || '',
      setAttribute: (k, v) => attrs.set(k, v),
    };
    const doc = {
      getElementById: () => ({ hidden: false, querySelector: (sel) => (sel === '.vm-row[data-verb="mine"]' ? rowEl : null) }),
    };
    const rockTarget = { classId: 'rock_beryl_1', state: { rock: { depleted: false } } };
    const engine = {
      mode: 'multiplayer',
      interactionTarget: () => rockTarget,
      query: (q) => (q === 'realtimeClient' ? { me: { id: 1 } } : q === 'sharedMiners' ? [2] : null),
      setData() {},
    };
    const out = relabelOpenDig(engine, doc);
    assert.equal(out, 'help mine');
    assert.equal(labelEl.textContent, 'help mine');
  });
});

describe('Batch 3: wiring checks (Craftybot, RaK, Group Hall reload, Quest priority, #1958)', () => {
  it('wires Craftybot remote x0, catch-up mute, tool-wear sourceCounts, and craftResume', () => {
    const cf = read('public/js/features/craftybot-feature.js');
    assert.match(cf, /x: it\.x - x0 \+ here,/);
    assert.match(cf, /catchingUp = Number\.isFinite\(bot\.clock\) && t - bot\.clock > 2000;/);
    assert.match(cf, /out\[`__wear:\$\{k\}`\] = pts;/);
    const cb = read('public/js/craftybot.js');
    assert.match(cb, /if \(row\.activeSeq != null\) craftStep\(bot, world, row\.activeSeq\);\s*else \{/);
  });

  it('wires RaK verb_fx rainbow listener, Group Hall hallReturnTo persistence, quest priority, and optimistic jellisac scoop', () => {
    assert.match(read('public/js/features/player-verbs-mp-feature.js'), /client\.on\('msg:verb_fx'/);
    const hall = read('public/js/features/group-hall-social-feature.js');
    assert.match(hall, /\.\.\.\(hallReturnTo \? \{ returnTo: \{ \.\.\.hallReturnTo \} \} : \{\}\)/);
    assert.match(hall, /HALL_STREET_JOBS\[hallReturnTo\.job\]\?\.lot === tsid/);
    assert.match(read('public/js/quest-offers.js'), /row\.def\?\.prereqQuests\?\.length > 0/);
    assert.match(read('public/js/features/yard-verbs-mp-feature.js'), /const optimistic = v\.kind === 'node' && verb === 'scoop';/);
  });
});

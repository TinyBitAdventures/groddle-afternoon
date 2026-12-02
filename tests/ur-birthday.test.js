/**
 * Ur-days (js/ur-birthday.js): a character's birthday by Ur's calendar (GSJS common.js isBirthday),
 * the Butler's wishes once a game day (butler_convos.js doConvo, js/butler.js butlerBirthday,
 * features/butler-feature.js) and its hint for a buddy's Ur-day online (butler_hints.js 286-306, the
 * site's buddy list in src/Buddies.php, src/Player.php `imagined`). The words are read against
 * Tiny Speck's butler files when they are beside the repo.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { GAME_DAY_MS, GAME_YEAR_MS } from '../public/js/game-day.js?v=1d62b128';
import {
  ACTIVE_GAME_DAYS,
  BIRTHDAY_LINES,
  BIRTHDAY_REPLIES,
  activeWithinYear,
  buddyBirthdayHint,
  buddyOnUrDay,
  urBirthdayAge,
  whenMs,
} from '../public/js/ur-birthday.js?v=842509c8';
import { BUTLER_HINTS, butlerBirthday, createButlerState, normalizeButlerState, pickHint } from '../public/js/butler.js?v=d131952b';
import { normalizeList } from '../public/js/buddies.js?v=1f136f8a';
import { normalizePlayerSnapshot } from '../public/js/player-save.js?v=a2e39012';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(ROOT, '..', 'glitch-GameServerJS');
const NOW = Date.UTC(2026, 10, 29, 18, 0, 0);

describe('Ur-days (common.js isBirthday)', () => {
  it('is the game month and day the character was made on, its age the game years since', () => {
    assert.equal(urBirthdayAge(NOW - GAME_YEAR_MS, NOW), 1);
    assert.equal(urBirthdayAge(NOW - 3 * GAME_YEAR_MS, NOW), 3);
    assert.equal(urBirthdayAge(NOW, NOW), 0, 'the day it was made is never celebrated (age 0 is false)');
    assert.equal(urBirthdayAge(NOW - GAME_YEAR_MS - GAME_DAY_MS, NOW), 0, 'a day past');
    assert.equal(urBirthdayAge(NOW - GAME_YEAR_MS + GAME_DAY_MS, NOW), 0, 'a day to go');
    assert.equal(urBirthdayAge(0, NOW), 0, 'unknown');
    assert.equal(GAME_YEAR_MS / 86_400_000, 51.333333333333336, 'a game year is about 51 real days');
  });

  it('reads a time as ms, seconds or an ISO date', () => {
    assert.equal(whenMs('2026-11-29T18:00:00Z'), NOW);
    assert.equal(whenMs(NOW / 1000), NOW);
    assert.equal(whenMs(NOW), NOW);
    assert.equal(whenMs(''), 0);
    assert.equal(whenMs('nope'), 0);
  });

  it('a buddy counts while seen within a game year (isPlayerActive)', () => {
    assert.equal(ACTIVE_GAME_DAYS, 308);
    assert.equal(activeWithinYear(NOW - 300 * GAME_DAY_MS, NOW), true);
    assert.equal(activeWithinYear(NOW - 308 * GAME_DAY_MS, NOW), false);
    assert.equal(activeWithinYear('', NOW), false);
    const iso = (ms) => new Date(ms).toISOString();
    const buddies = [
      { name: 'Gone', imagined: iso(NOW - GAME_YEAR_MS), seen: iso(NOW - 400 * GAME_DAY_MS) },
      { name: 'Not today', imagined: iso(NOW - GAME_YEAR_MS - GAME_DAY_MS), seen: iso(NOW) },
      { name: 'Bo', imagined: iso(NOW - 2 * GAME_YEAR_MS), seen: iso(NOW - GAME_DAY_MS) },
    ];
    assert.deepEqual(buddyOnUrDay(buddies, NOW), { name: 'Bo', age: 2 });
    assert.equal(buddyOnUrDay([], NOW), null);
  });
});

describe('the Butler on an Ur-day', () => {
  it('has the source\'s words', { skip: !existsSync(join(GSJS, 'items/include/butler_strings.js')) && 'no glitch-GameServerJS beside the repo' }, () => {
    const strings = readFileSync(join(GSJS, 'items/include/butler_strings.js'), 'utf8');
    for (let i = 0; i < 3; i += 1) {
      const src = new RegExp(`happyBirthday${i}: "([^"]+)"`).exec(strings)[1].replace('$param', '4');
      assert.equal(BIRTHDAY_LINES[i](4), src);
    }
    const convos = readFileSync(join(GSJS, 'items/include/butler_convos.js'), 'utf8');
    assert.match(convos, /this\.convo_buttons = \["Thanks!", "Wow!", "You're forgiven\."\];/);
    assert.deepEqual(BIRTHDAY_REPLIES, ['Thanks!', 'Wow!', "You're forgiven."]);
    const hints = readFileSync(join(GSJS, 'items/include/butler_hints.js'), 'utf8');
    const line = /hint = "(My buttling diary informs me that )"\+this\.getPlayerNameText\(player, false\)\+"( was imagined into Ur )"\+age\+"( years ago today\.[^"]+)"/.exec(hints);
    assert.ok(line);
    assert.equal(buddyBirthdayHint('Bo', 2), `${line[1]}Bo${line[2]}2${line[3]}`);
  });

  it('wishes its owner once a game day, on the Ur-day only', () => {
    const st = createButlerState();
    assert.equal(butlerBirthday(st, NOW - GAME_DAY_MS, NOW), 0, 'not the day');
    assert.equal(butlerBirthday(st, NOW - GAME_YEAR_MS, NOW), 1);
    assert.equal(butlerBirthday(st, NOW - GAME_YEAR_MS, NOW + 60_000), 0, 'once a game day');
    assert.equal(normalizeButlerState(JSON.parse(JSON.stringify(st))).birthdayDay, st.birthdayDay, 'kept in the save');
    // The next Ur-day, a game year on.
    assert.equal(butlerBirthday(st, NOW - GAME_YEAR_MS, NOW + GAME_YEAR_MS), 2);
  });

  it('hints at a buddy\'s Ur-day when the hint comes up', () => {
    const hint = BUTLER_HINTS.find((h) => h.id === 'buddy_birthday');
    assert.ok(hint);
    assert.equal(hint.when({}), false);
    const st = createButlerState();
    const got = pickHint(st, { level: 20, buddyBirthday: { name: 'Bo', age: 2 } }, { only: 'buddy_birthday' });
    assert.equal(got.text, buddyBirthdayHint('Bo', 2));
  });

  it('the feature asks for its wishes before any hint, hints muffled or not', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/butler-feature.js'), 'utf8');
    assert.match(src, /if \(!maybeBirthday\(engine\) && !st\.hintsOff && !maybeRookAlert\(engine\)\) maybeHint\(engine\);/);
    assert.match(src, /buddyBirthday: buddyOnUrDay\(engine\.query\?\.\('buddyUrDays', engine\) \|\| \[\], now\(\)\)/);
  });

  it('knows when its owner was made: the site online, the save solo', async () => {
    const { ownerImagined } = await import('../public/js/features/butler-feature.js?v=5459a1ba');
    const saved = globalThis.GRODDLE_MP_BOOT;
    try {
      globalThis.GRODDLE_MP_BOOT = { player: { id: 7, name: 'Ada', imagined: '2026-11-29T18:00:00Z' } };
      assert.equal(ownerImagined({ mode: 'multiplayer', pc: { imaginedAt: 5 } }), NOW);
      assert.equal(ownerImagined({ mode: 'solo', pc: { imaginedAt: NOW - 1000 } }), NOW - 1000);
      globalThis.GRODDLE_MP_BOOT = { player: { id: 7, name: 'Ada' } };
      assert.equal(ownerImagined({ mode: 'multiplayer', pc: { imaginedAt: NOW - 5 } }), NOW - 5, 'an older site: the save');
    } finally {
      globalThis.GRODDLE_MP_BOOT = saved;
    }
  });

  it('the save keeps when a solo character was first played; the game sets it', () => {
    assert.equal(normalizePlayerSnapshot({ imaginedAt: NOW }).imaginedAt, NOW);
    assert.equal('imaginedAt' in normalizePlayerSnapshot({}), false);
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(game, /if \(!\(Number\(pc\.imaginedAt\) > 0\)\) pc\.imaginedAt = now;/);
  });

  it('the buddy list keeps each buddy\'s day of making and last save', () => {
    const l = normalizeList({ buddies: [{ id: 2, name: 'Bo', addedAt: '', mutual: true, imagined: '2026-01-01T00:00:00Z', seen: '2026-11-28T00:00:00Z' }] });
    assert.equal(l.buddies[0].imagined, '2026-01-01T00:00:00Z');
    assert.equal(l.buddies[0].seen, '2026-11-28T00:00:00Z');
  });

  it('the site sends them', { skip: skipWithoutSite }, () => {
    const player = readFileSync(sitePath('src/Player.php'), 'utf8');
    assert.match(player, /'imagined' => SaveShape::time\(\$made\)/);
    const buddies = readFileSync(sitePath('src/Buddies.php'), 'utf8');
    assert.match(buddies, /'imagined' => SaveShape::time\(\$made\[\$id\] \?\? null\), 'seen' => SaveShape::time\(\$seen\[\$id\] \?\? null\)/);
    assert.match(readFileSync(sitePath('src/Characters.php'), 'utf8'), /public function madeOf\(array \$ids\): array/);
  });
});

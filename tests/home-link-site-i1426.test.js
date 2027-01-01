/**
 * I1426: a profile's Visit Home Street (groddle-afternoon-site src/HomeLink.php): who it shows for, and the same rule
 * asked again when the game asks for the visit, since anybody can write such a link. The game's side is
 * tests/home-link-i1426.test.js. Drawn and asked by tests/fixtures/profiles/home-link.php.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HOME_LINK_VIA, homeLinkFrom } from '../public/js/home-link.js?v=daeadf23';
import { dbSkip, engineDir, runFixture } from './php-db.js';

describe('Visit Home Street on a profile (throwaway MariaDB)', { skip: dbSkip }, () => {
  let out;
  before(() => { out = runFixture('profiles/home-link.php', [engineDir, SITE_DIR, `${GAME_DIR}/public`]); });

  it('runs', () => assert.equal(out.error, undefined, out.error));

  it('is there for a listed player with a home, and not when either blocks the other', () => {
    assert.deepEqual(out.ada, [2], 'not their own, an unlisted one, no home, the tutorial, blocked either way, suspended, nobody');
    assert.deepEqual(out.bea, [1, 6, 7]);
    assert.deepEqual(out.eve, [], 'nobody visits from Gentle Island');
    assert.deepEqual(out.out, [1, 2, 6, 7], 'signed out: the game asks who you are, then asks again');
  });

  it('is drawn on the profile, and its link is one the game reads', () => {
    assert.match(out.pages.ada, /^<p class="profile-visit"><a class="profile-visit-btn" href="\/play\/online\/#home=2">Visit Home Street<\/a><\/p>$/);
    assert.equal(out.pages.out, out.pages.ada);
    assert.equal(homeLinkFrom('#home=2'), 2);
    for (const who of ['own', 'blocked', 'blocks', 'homeless', 'tutorial']) assert.equal(out.pages[who], 'none', who);
    assert.equal(out.pages.unlisted, 'miss');
  });

  it('a link written by hand is held to the same rule, and every no is the same', () => {
    assert.deepEqual(out.link[2], { status: 200, name: 'Zz Bea' });
    assert.deepEqual(out.link[1], { status: 200, name: 'Zz Ada' }, 'your own');
    const no = { status: 404, code: 'groddle_home_player', words: 'Could not find that player.' };
    for (const id of [3, 4, 5, 6, 7, 8, 9]) assert.deepEqual(out.link[id], no, `player ${id}`);
    assert.deepEqual(out.eveLinks, no);
  });

  it('a visit any other way is as it was', () => {
    assert.deepEqual(Object.values(out.menu).map((v) => v.status), [200, 200, 200]);
  });

  it('both sides use the same word for it', () => {
    assert.match(readFileSync(join(SITE_DIR, 'src/HomeLink.php'), 'utf8'), new RegExp(`VIA = '${HOME_LINK_VIA}'`));
  });
});

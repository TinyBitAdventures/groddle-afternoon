/**
 * I1406: the website's Groups page, /chat/groups/ (groddle-afternoon-site src/GroupsPage.php): your invitations and
 * your groups, a search, Popular groups and New groups, and starting one. A private group is in no list and no search
 * but its own members' and, as an invitation, the invited player's. The pages are drawn by tests/fixtures/groups/groups-page.php.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

describe('the Groups page (I1406)', { skip: dbSkip }, () => {
  let r;
  before(() => { r = runFixture('groups/groups-page.php', [engineDir, SITE_DIR, `${GAME_DIR}/public`]); });
  const ids = (page, key) => (page.sections[key] || []).map((g) => g[0]);

  it('your invitations and your groups come first, then the popular and the new', () => {
    assert.deepEqual(Object.keys(r.cy.sections), ['invites', 'yours', 'popular', 'new']);
    assert.deepEqual(ids(r.cy, 'yours'), [15, 11]);
    assert.deepEqual(ids(r.cy, 'popular'), [11, 12, 16, 17], 'the biggest first');
    assert.deepEqual(ids(r.cy, 'new'), [16, 17, 12, 11], 'the newest first');
    assert.deepEqual(r.cy.sections.new[0], [16, 'Loud Ones', '1 member · Made today']);
    assert.deepEqual(r.cy.sections.popular[0], [11, 'Piggy Route', '4 members · Group Hall']);
    assert.equal(r.cy.sections.popular[1][2], '3 members · By request');
    assert.deepEqual(r.cy.do, ['accept', 'decline', 'accept', 'decline']);
    assert.match(r.cy.rail, /title="2 invitations">2</);
    assert.ok(r.cy.start && r.cy.noindex);
    assert.equal(r.cy.cache, 'private, no-store');
  });

  it('an invitation names who asked, but not somebody blocked', () => {
    assert.deepEqual(r.cy.sections.invites, [[16, 'Loud Ones', 'You are invited · 1 member'], [14, 'Night Miners', 'Zz Bea invited you · 2 members']]);
  });

  it('a private group is in nobody else\'s lists, search or rail', () => {
    assert.deepEqual(r.eve.secret, ['Piggy Secrets'], 'its own member sees it, under Your groups');
    for (const key of ['popular', 'new']) assert.ok(!ids(r.eve, key).includes(13) && !ids(r.cy, key).some((id) => [13, 14, 15].includes(id)));
    assert.deepEqual(r.cy.secret, ['Night Miners', 'My Own Secret'], 'an invitation and a membership, no more');
    assert.deepEqual(r.staff.secret, [], 'an account with no character');
    assert.deepEqual(ids(r.find, 'found'), [11], 'Piggy Secrets is not found');
    assert.deepEqual(r.none.sections, { found: [] });
    assert.ok(!r.none.secret.includes('Night Miners'));
  });

  it('only a signed-in player sees groups', () => {
    for (const page of [r.out, r.outFinds]) {
      assert.deepEqual([page.sections, page.do, page.rail, page.start, page.secret], [[], [], null, false, []]);
      assert.match(page.text, /Sign in to see groups/);
    }
  });

  it('a search is plain letters, needs two of them, and is slowed down', () => {
    assert.deepEqual(r.wild.map((p) => ids(p, 'found')), [[], [], [17]]);
    assert.deepEqual(r.short, ['yours', 'popular', 'new']);
    assert.equal(r.list, 200);
    assert.deepEqual(r.slow[0].found.length, 1);
    assert.deepEqual(r.slow[1].sections, { found: [] });
    assert.match(r.slow[1].text, /Wait a minute/);
  });

  it('the game\'s Find Groups answers as before', () => {
    assert.deepEqual(r.game, [[['Piggy Route', 4, true, true], ['Herb Helpers', 3, false, false], ['Loud Ones', 1, false, false], ['100_percent', 1, false, false]], [['Piggy Route', 4, true, true]], []]);
  });

  it('starting a group keeps the game\'s own rules', () => {
    const m = r.make;
    assert.deepEqual(m.ok, { status: 303, to: '/chat/groups/N/?said=made', said: '', made: 1, kept: false });
    assert.deepEqual(r.admin, { mode: 'request', role: 'admin' });
    assert.deepEqual(Object.fromEntries(Object.entries(m).filter(([k]) => k !== 'ok').map(([k, v]) => [k, [v.status, v.made]])), { taken: [409, 0], bad: [400, 0], mode: [400, 0], nonce: [403, 0], out: [401, 0], staff: [403, 0], lists: [400, 0] });
    assert.ok(m.bad.kept, 'what was typed is kept, escaped');
  });

  it('it is in the community\'s own rail, not in the site\'s menu', () => {
    const read = (p) => readFileSync(join(SITE_DIR, p), 'utf8');
    assert.match(read('src/CommunityPages.php'), /href="' \. GroupsPage::BASE/);
    assert.match(read('src/Extension.php'), /new GroupsPage\(\$minn\)/);
  });
});

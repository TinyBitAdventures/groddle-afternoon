/**
 * I557: a map ten other players voted for adds 10 Lab points, for up to two maps. The site decides it
 * (src/MapLabPoints.php, src/TesterLab.php), run here on a throwaway database with made-up maps
 * (tests/fixtures/minn-accounts/map-lab-points.php); the game's Clearance board shows it
 * (js/tester-lab-maps.js).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { labMapWords, labMapsRule, mapsYouMadeCard, readLabMaps } from '../public/js/tester-lab-maps.js?v=be0e7b3f';
import { testerLabPlaceSubtitle, testerLabPoints } from '../public/js/tester-lab.js?v=c52fcb43';
import { dbSkip, engineDir, runFixture } from './php-db.js';

describe('the points a map adds, on the site', { skip: dbSkip }, () => {
  let r;
  const lab = (points, labPoints, tier) => ({ testerPoints: points, testerLabPoints: labPoints, testerTier: tier, testerLab: tier > 0 });
  before(() => {
    r = runFixture('minn-accounts/map-lab-points.php', [engineDir, SITE_DIR]);
    assert.equal(r.error, undefined, r.error);
  });

  it('nothing before ten votes from other players: the maker\'s own and a linked login\'s are not counted', () => {
    assert.deepEqual(r.none, { maps: [], me: lab(95, 95, 1) });
    assert.deepEqual(r.nine, { maps: [{ id: 'orchard', title: 'The Lantern Orchard', votes: 9, points: 0 }], me: lab(95, 95, 1) });
    assert.equal(r.alt[0].votes, 9);
  });

  it('ten votes: 10 Lab points, once however often it is read, for every character of the player', () => {
    assert.deepEqual(r.ten.me, lab(95, 105, 2));
    assert.deepEqual(r.ten.again, r.ten.me);
    assert.deepEqual(r.ten.other, r.ten.me);
    assert.deepEqual(r.ten.linked, lab(0, 105, 2));
    assert.deepEqual([r.ten.tier, r.ten.labPoints, r.ticketTier], [2, 105, 2], 'the realtime ticket signs the same tier');
  });

  it('two maps count at most; private maps, put away maps and clothes never do', () => {
    const { body, cache } = r.many.route;
    assert.deepEqual([body.needed, body.points, body.mapsMax], [10, 10, 2]);
    assert.deepEqual(body.maps.map((m) => [m.id, m.votes, m.points]), [['second', 14, 10], ['orchard', 10, 10], ['third', 10, 0], ['coming', 3, 0]]);
    assert.equal(cache, 'private, no-store');
    assert.equal(r.many.same, true);
    assert.deepEqual(r.many.me, lab(95, 115, 2));
  });

  it('follows the votes: a map no longer shared or under ten stops counting', () => {
    assert.deepEqual(r.unshared, lab(95, 115, 2), 'the third map takes its place');
    assert.deepEqual(r.back, lab(95, 105, 2));
    assert.deepEqual(r.suspended, []);
  });

  it('report points stay as they were: the board, the honor roll and the login\'s sum', () => {
    assert.equal(r.boardSame, true);
  });

  it('a map alone does not open the Lab', () => {
    assert.deepEqual(r.alone, { newbie: lab(25, 25, 0), nobody: lab(0, 0, 0), eligible: false });
    assert.deepEqual(r.opened, lab(26, 36, 1));
  });
});

describe('the rule stays in one place', { skip: skipWithoutSite }, () => {
  it('the route is the caller\'s own and only reads; ReportCredits knows nothing of maps', () => {
    const php = readFileSync(sitePath('src/TesterLab.php'), 'utf8');
    assert.match(php, /#\[Route\(Method::Get, self::MAPS_ROUTE, policy: new Policy\(Access::SignedIn\)\)\]\n {4}public function maps/);
    assert.doesNotMatch(readFileSync(sitePath('src/MapLabPoints.php'), 'utf8'), /->execute\(|INSERT|UPDATE |DELETE /);
    assert.doesNotMatch(readFileSync(sitePath('src/ReportCredits.php'), 'utf8'), /MapLabPoints/);
  });

  it('the Guide says the numbers the site uses', () => {
    const php = readFileSync(sitePath('src/MapLabPoints.php'), 'utf8');
    const n = (k) => Number(php.match(new RegExp(`const ${k} = (\\d+);`))[1]);
    assert.deepEqual([n('VOTES'), n('POINTS'), n('MAPS_MAX')], [10, 10, 2]);
    for (const f of ['public/guide/testers-lab/index.html', 'tools/guide/topics/testers-lab.mjs']) {
      assert.match(readFileSync(join(GAME_DIR, f), 'utf8'), /When 10 other players have voted for it, it adds 10 points, for up to two maps\./, f);
    }
  });
});

describe('Maps you made, on the Clearance board', () => {
  const node = (tag, attrs = {}, children = []) => ({
    tag, attrs, children: [].concat(children).filter(Boolean), gone: false,
    replaceChildren(...c) { this.children = c; },
    remove() { this.gone = true; },
    get text() { return [this.attrs.text, ...this.children.map((c) => c.text)].filter(Boolean).join(' | '); },
  });
  const answer = {
    needed: 10, points: 10, mapsMax: 2,
    maps: [{ id: 'a', title: 'The Lantern Orchard', votes: 14, points: 10 }, { id: 'b', title: '<b>Cloud</b> Stairs', votes: 3, points: 0 }, { id: 'c', title: 'Third', votes: 11, points: 0 }],
  };

  it('says each map\'s votes and points, as plain text', async () => {
    const card = mapsYouMadeCard(node, async () => answer);
    await card.ready;
    assert.equal(card.text, 'Maps you made | +10 points once 10 other players have voted for a map. Up to 2 maps count. | The Lantern Orchard | 14 votes, +10 points | <b>Cloud</b> Stairs | 3 of 10 votes | Third | 11 votes');
    assert.equal(card.gone, false);
  });

  it('no maps, no answer, and a site without the list', async () => {
    const none = mapsYouMadeCard(node, async () => ({ ...answer, maps: [] }));
    await none.ready;
    assert.match(none.text, /You have not shared a map yet\.$/);
    const down = mapsYouMadeCard(node, async () => { throw new Error('HTTP 502'); });
    await down.ready;
    assert.match(down.text, /can’t be reached just now/);
    const old = mapsYouMadeCard(node, async () => null);
    await old.ready;
    assert.equal(old.gone, true);
  });

  it('reads odd answers safely', () => {
    assert.equal(readLabMaps({ maps: 'x' }), null);
    assert.deepEqual(readLabMaps({ needed: 10, points: 10, maps: [null, { title: 5 }, { title: ' ', votes: -3, points: 'x' }] }).maps, [{ title: 'Your map', votes: 0, points: 0 }]);
    assert.equal(labMapWords({ votes: 1, points: 0 }, 1), '1 vote');
    assert.equal(labMapsRule({ needed: 5, points: 3, mapsMax: 1 }), '+3 points once 5 other players have voted for a map. Up to 1 map counts.');
  });

  it('the Lab goes by the site\'s Lab points, or report points from an older site', () => {
    assert.equal(testerLabPoints({ testerPoints: 95, testerLabPoints: 105 }), 105);
    assert.equal(testerLabPoints({ testerPoints: 95 }), 95);
    assert.equal(testerLabPoints(null), 0);
    assert.match(testerLabPlaceSubtitle({ mode: 'multiplayer' }, { testerPoints: 95, testerLabPoints: 105, testerTier: 2 }), /105 pts$/);
    for (const f of ['public/js/minn-account-core.js', 'public/js/online-boot.js']) assert.match(readFileSync(join(GAME_DIR, f), 'utf8'), /testerLabPoints: Number\(/, f);
  });
});

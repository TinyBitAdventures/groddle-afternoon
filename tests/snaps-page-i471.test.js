/**
 * I471: everyone's snaps on the website (/snaps/, groddle-afternoon-site src/SnapsPage.php), and the mark
 * that puts one there: only the button whose words name the page (src/Snaps.php share).
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';

import { SNAP_COPY, snapStanding, viewerActions } from '../public/js/snaps.js?v=6b6ed85c';
import { addSnapsLink } from '../tools/site-nav/add-snaps-link.mjs';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const snap = (more) => ({ id: 4, public: true, page: '/players/ada/snaps/4/', download: '/players/9/snaps/4/download', ...more });

describe('the album in the game says what Make public does', () => {
  it('the words beside Make public name the Snaps page', () => {
    assert.match(snapStanding({ public: false }).note, /website's Snaps page/);
    assert.match(SNAP_COPY.savedNote, /website's Snaps page/);
  });

  it('a snap from before is not on the page and can be added; one on it says so; an older site says neither', () => {
    assert.deepEqual(viewerActions(snap({ snapsPage: false })), ['download', 'copy', 'page', 'private', 'delete']);
    assert.match(snapStanding(snap({ snapsPage: false })).note, /not on the website's Snaps page/);
    assert.deepEqual(viewerActions(snap({ snapsPage: true })), ['download', 'copy', 'private', 'delete']);
    assert.match(snapStanding(snap({ snapsPage: true })).note, /and the website's Snaps page/);
    assert.deepEqual(viewerActions(snap({})), ['download', 'copy', 'private', 'delete']);
    assert.equal(snapStanding(snap({})).note, SNAP_COPY.publicNote);
    assert.ok(!viewerActions(snap({ snapsPage: false, hidden: true })).includes('page'));
    assert.ok(!viewerActions(snap({ public: false, snapsPage: false })).includes('page'));
  });

  it('no dashes in the words', () => {
    for (const w of [SNAP_COPY.privateNote, SNAP_COPY.savedNote, SNAP_COPY.onPageNote, SNAP_COPY.offPageNote, SNAP_COPY.addToPage, SNAP_COPY.addedToPage]) assert.doesNotMatch(w, /[\u2013\u2014]/);
  });
});

describe('the menu link (tools/site-nav/add-snaps-link.mjs)', () => {
  const link = (label, url) => `<!-- wp:navigation-link {"label":"${label}","url":"${url}","kind":"custom"} /-->`;
  const menu = (inner) => `<!-- wp:navigation-submenu {"label":"Multiplayer","url":"/players/","kind":"custom"} -->\n${inner}\n<!-- /wp:navigation-submenu -->`;
  it('goes after Players, once', () => {
    const out = addSnapsLink(menu(`${link('Players', '/players/')}\n\n${link('Homes', '/homes/')}`));
    assert.equal(out.changed, true);
    assert.equal(out.markup, menu(`${link('Players', '/players/')}\n\n${link('Snaps', '/snaps/')}\n\n${link('Homes', '/homes/')}`));
    assert.equal(addSnapsLink(out.markup).changed, false);
  });
  it('refuses a menu it does not know', () => {
    assert.throws(() => addSnapsLink(menu(link('Homes', '/homes/'))), /Players/);
    assert.throws(() => addSnapsLink(link('Snaps', '/snaps/')), /Multiplayer/);
  });
});

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the Snaps page on a throwaway database', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/snaps/snaps-page-i471.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 90000, maxBuffer: 32 * 1024 * 1024 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('sharing works before the column is there, and says nothing about the page', () => {
    assert.deepEqual(r.noColumn, { share: { status: 200, public: true, snapsPage: 'left out' }, private: { status: 200, public: false, snapsPage: 'left out' }, page: [] });
  });

  it('only the press that names the page puts a snap there: never a snap public from before, nor an older game', () => {
    const c = r.consent;
    assert.deepEqual(c['older game'], { status: 200, public: true, snapsPage: false });
    assert.deepEqual(c['not shown'], []);
    assert.equal(c['not a true'].snapsPage, false);
    assert.equal(c['not yours'].status, 404);
    assert.deepEqual(c.yes, { status: 200, public: true, snapsPage: true });
    assert.equal(c.shown, true);
    assert.equal(c['asked twice'], true, 'asking again does not move it to the top');
    assert.equal(c['older game again'].snapsPage, true);
    assert.deepEqual(c.private, { status: 200, public: false, snapsPage: false });
    assert.deepEqual(c.gone, []);
    assert.equal(c['old game public after private'].snapsPage, false, 'private took the mark off');
  });

  it('newest first, four a player a day with a link to the rest, and nobody who may not be shown', () => {
    assert.equal(r.page.status, 200);
    assert.deepEqual(r.page.ids, r.page.want);
    assert.match(r.page.html, /<a class="snaps-more" href="\/players\/zz-ada\/snaps\/">2 more from Zz Ada<\/a>/);
    assert.match(r.page.html, /<span class="profile-count">7 snaps from 2 players<\/span>/);
    assert.match(r.page.html, /<span class="profile-count">1 snap from 1 player<\/span>/);
    assert.match(r.page.html, /Six &lt;b&gt;bold&lt;\/b&gt;/);
    assert.doesNotMatch(r.page.html, /Hidden by moderators|Private with a mark|Not for Bea/);
    assert.equal(r.page.cache, 'private, no-cache');
    assert.match(r.page.html, /<meta name="robots" content="noindex"/);
  });

  it('leaves the street out for an owner who hides it', () => {
    assert.match(r.page.html, /<b class="snaps-by">Zz Bea<\/b> · Somewhere in Ur/);
    assert.doesNotMatch(r.page.html, new RegExp(r.page.street));
  });

  it('blocks hold both ways, and the Buddies tab is only buddies', () => {
    assert.equal(r.page.cy, true);
    assert.equal(r.page.ada, false);
    assert.equal(r.page.buddies, true);
    assert.match(r.page['no buddies'], /None of your buddies have put a snap here yet/);
    assert.equal(r.page.junk, true);
  });

  it('nobody but a signed-in player sees a snap or a count', () => {
    for (const html of [r.page['signed out'], r.page['no character']]) {
      assert.match(html, /Sign in to see the snaps/);
      assert.doesNotMatch(html, /data-snap-open|snaps from|Zz Ada/);
    }
  });

  it('a reported snap waits off the page until its report is closed', () => {
    assert.deepEqual(r.reported, { open: false, closed: true, reporter: false });
  });

  it('pages have every card once, in order, whatever their size; the day read has an index', () => {
    assert.deepEqual(r.paging, { 1: true, 2: true, 3: true, 5: true });
    assert.ok(r.pagingTotal >= 10);
    assert.equal(r.index, true);
  });
});

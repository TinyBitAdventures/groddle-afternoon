/**
 * I202 follow-up (Austin: "the writer keeps the credit"): online, a copy of Ada's note keeps Ada as its
 * writer wherever it goes, and names who copied it, without the copier's game being believed.
 *
 * A copy is made in the copier's game (features/street-furniture-feature.js copyToPack); the site hears of
 * it only when it is dropped, pinned or handed on. The game says it is a copy (js/ground-notes.js
 * noteDropWire: copied, copier), the realtime server passes that on (groddle-afternoon-server
 * drops_notes.go cleanNoteClaim, TestACopy*), and the site credits Ada only when Ada's very words are on
 * its own record of notes left in the open, a note on the ground or a board's (NoteTrail::published),
 * stamping the copier on the stack (GroundNotes::settledTag, copier). Words Ada never left anywhere are
 * the dropper's, as before.
 *
 * The site's half runs on a throwaway database (tests/fixtures/i202/note-copy.php). All fail on
 * d6ba94b5ec0 (site main 8568efc).
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/note-copy-online-i202.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { cleanGroundNote, noteCopyWords, noteDropWire } from '../public/js/ground-notes.js?v=5a17c768';
import { copyByline, copyNote, noteFromWords } from '../public/js/street-furniture.js?v=217e175f';

const root = join(import.meta.dirname, '..');
const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const PEN = { learned: ['penmanship_1'], quillWorking: true, playerId: 'player', paper: 1 };

describe('I202 online: the game\'s half (js/ground-notes.js)', () => {
  it('a copy of Ada\'s note goes down saying it is a copy; Ada still named as its writer', () => {
    const shown = noteCopyWords({ title: 'For you', body: 'The view', author: { id: 7, name: 'Ada' } }, 9);
    const copy = copyNote(noteFromWords(shown), PEN).note;
    assert.deepEqual(noteDropWire(copy), { title: 'For you', body: 'The view', author: 7, copied: true });
    // A copy someone else made, picked up: its copier goes too, for the site to check.
    const handed = noteCopyWords({ title: 'For you', body: 'The view', author: { id: 7, name: 'Ada' }, copier: { id: 9, name: 'Bo' } }, 11);
    assert.deepEqual(noteDropWire(handed), { title: 'For you', body: 'The view', author: 7, copied: true, copier: 9 });
    // A note of your own (or nobody's) is no copy on the wire.
    assert.equal(noteDropWire(copyNote({ title: 'Mine', body: 'x', lastEditor: 'player' }, PEN).note).copied, undefined);
  });

  it('the stack the site sends names the copier; each reader sees the writer and the copier', () => {
    const t = { title: 'For you', body: 'The view', author: { id: 7, name: 'Ada' }, copier: { id: 9, name: 'Bo' } };
    assert.deepEqual(cleanGroundNote(t).copier, { id: 9, name: 'Bo' });
    assert.equal(copyByline(noteFromWords(noteCopyWords(t, 11))), 'Written by Ada · copied by Bo', 'Cy');
    assert.equal(copyByline(noteFromWords(noteCopyWords(t, 7))), 'Written by you · copied by Bo', 'Ada');
    assert.equal(copyByline(noteFromWords(noteCopyWords(t, 9))), 'Written by Ada · copied by you', 'Bo');
    // No copier on a note nobody wrote.
    assert.equal(cleanGroundNote({ title: 'x', body: 'y', author: null, copier: { id: 9, name: 'Bo' } }).copier, undefined);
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

const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('I202 online: the site credits a copy\'s writer from its own records', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/i202/note-copy.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_i202_[0-9a-f]{8}$/);
    assert.equal(r.droppedDb, true);
  });

  it('Bo\'s copy of Ada\'s note on the ground is Ada\'s, copied by Bo, for everyone there', () => {
    assert.deepEqual(r.boCopy, { title: 'For you', body: 'The view is worth the climb.', author: 7, copier: 9 });
    assert.deepEqual(r.boCopyView, { title: 'For you', body: 'The view is worth the climb.', author: { id: 7, name: 'Ada' }, copier: { id: 9, name: 'Bo' } });
  });

  it('words Ada never left anywhere are Bo\'s, whatever his game says', () => {
    assert.deepEqual(r.forged, { title: 'For you', body: 'Ada owes Bo a hundred currants.', author: 9 });
    assert.equal(r.forgedPlain.author, 9);
  });

  it('a copy handed on keeps its copier only when that copier\'s copy is on record', () => {
    assert.deepEqual(r.cyAgain, { title: 'For you', body: 'The view is worth the climb.', author: 7, copier: 9 });
    assert.deepEqual(r.cyNamesDi, { title: 'For you', body: 'The view is worth the climb.', author: 7, copier: 11 });
  });

  it('a note on a board counts as left in the open (a pin, a gift, a trade find it too)', () => {
    assert.equal(r.boardReached, true);
    assert.equal(r.boardNotReached, false);
    assert.deepEqual(r.fromBoard, { title: 'Board words', body: 'Pinned for all', author: 13, copier: 9 });
    assert.deepEqual(r.notOnGround, { title: 'For you', body: 'The view is worth the climb.', author: 7 }, 'the writer, no copier off the ground');
  });
});

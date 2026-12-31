/**
 * I964 (Austin 2026-12-30, "smaller"): the groups a player is in on their page, and one button that downloads all your
 * own snaps (groddle-afternoon-site src/PlayerGroups.php, PlayerPages::group, Snaps::all, players/snaps-all.js).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { CREST_COLOURS, CREST_SHAPE_ART } from '../public/js/hall-extras.js?v=e54c2720';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

describe('the page (throwaway MariaDB)', { skip: dbSkip }, () => {
  let out;
  before(() => { out = runFixture('profiles/groups-i964.php', [engineDir, SITE_DIR, `${GAME_DIR}/public`]); });
  const names = (p) => [...String(p.section || '').matchAll(/<b>(.*?)<\/b>/g)].map((m) => m[1]);
  const buttons = (p) => [...String(p.section || '').matchAll(/class="profile-group-btn"[^>]*>(.*?)</g)].map((m) => m[1]);

  it('runs', () => assert.equal(out.error, undefined));
  it('a signed-in player sees the groups anybody can join or ask to join, never a private one', () => {
    assert.deepEqual(names(out.bea), ['Mushroom Hunters', 'The Slow &lt;Kettle&gt;']);
    assert.deepEqual(buttons(out.bea), ['Join', 'Ask to join']);
    assert.match(out.bea.section, /1 member\. Anyone can join\./);
    assert.match(out.bea.section, /1 member\. By request\./);
    assert.match(out.bea.section, /crest_heater_face@3x\.webp/);
    assert.match(out.bea.section, /is-plain" aria-hidden="true">T</);
    assert.equal(out.bea.cache, 'private, no-cache');
  });
  it('nobody signed out, blocked or without a character sees them', () => {
    for (const who of ['out', 'blocked', 'staff']) assert.deepEqual([out[who].status, out[who].section], [200, null], who);
  });
  it('the owner sees what shows and can leave one off; the private one is not named', () => {
    assert.deepEqual(names(out.own), ['Mushroom Hunters', 'The Slow &lt;Kettle&gt;']);
    assert.deepEqual(buttons(out.own), ['Leave off my page', 'Leave off my page']);
    assert.deepEqual(out['not hers'], [], 'nobody else can');
    assert.match(out['own off'].section, /Mushroom Hunters is off your page\./);
    assert.deepEqual(buttons(out['own off']), ['Show on my page', 'Leave off my page']);
    assert.deepEqual(names(out['bea after']), ['The Slow &lt;Kettle&gt;']);
    assert.deepEqual(names(out['back on']), ['Mushroom Hunters', 'The Slow &lt;Kettle&gt;']);
  });
  it('joins and asks by the groups\' own rules, and says so', () => {
    assert.deepEqual([out.join.status, out.join.to, out.join.in], [303, '/players/zz-ada/?did=join&group=11#groups', true]);
    assert.match(out.joined.section, /You joined Mushroom Hunters\./);
    assert.match(out.joined.section, /You are in it/);
    assert.deepEqual([out.ask.status, out.ask.in], [303, false]);
    assert.match(out.asked.section, /You asked to join The Slow/);
    assert.doesNotMatch(out.lie.section, /You joined/, 'an address alone says nothing');
  });
  it('refuses with words: a stale nonce, a group not on the page, the wrong way in', () => {
    assert.deepEqual([out['bad nonce'].status, out['bad nonce'].in], [403, false]);
    assert.equal(out['signed out'].status, 303);
    for (const k of ['private', 'not theirs', 'blocked join']) assert.deepEqual([out[k].status, out[k].in], [404, false], k);
    assert.deepEqual([out['wrong way'].status, out['wrong way'].in], [403, false]);
    assert.match(out['wrong way'].section, /data-tone="bad">That group is by request\. Ask to join it\./);
    assert.equal(out['hidden join'].status, 404, 'left off the page: not pressed from it');
  });
  it('the zip\'s list: your own, private ones too, named by date and street, a few times a day', () => {
    const [one, , three, four, bea, none, staff] = out.zip;
    assert.deepEqual(one.files.map((f) => f.name.slice(0, 10)), ['2026-11-24', '2026-11-24', '2026-11-24']);
    assert.equal(new Set(one.files.map((f) => f.name)).size, 3);
    assert.ok(one.files[1].name.endsWith(' (2).jpg'));
    assert.equal(one.files[2].name, '2026-11-24 Somewhere in Ur.jpg');
    assert.ok(one.files.every((f) => f.url.startsWith('/players/1/snaps/')));
    assert.equal(three.status, 200);
    assert.equal(four.status, 429);
    assert.equal(bea.files.length, 1);
    assert.deepEqual(none.files, []);
    assert.notEqual(staff.status, 200);
    assert.match(out.button[0], /hidden="".*Download all my snaps.*all 3, public and private/);
    assert.equal(out.button[1], false, 'not on somebody else\'s tab');
  });
});

describe('the crest is the game\'s', { skip: !HAS_SITE && 'no site repo' }, () => {
  it('same colours, same place for the symbol', () => {
    const src = readFileSync(join(SITE_DIR, 'src/PlayerGroups.php'), 'utf8');
    for (const c of CREST_COLOURS) assert.ok(src.includes(`'${c.key}' => '${c.hex}'`), c.key);
    for (const [k, v] of Object.entries(CREST_SHAPE_ART)) assert.ok(src.includes(`'${k}' => ${v.cy}`), k);
  });
});

describe('the zip (players/snaps-all.js)', { skip: !HAS_SITE && 'no site repo' }, () => {
  it('a real zip tool reads it, names and bytes', async () => {
    const { crc32, load, zipParts } = await import(join(SITE_DIR, 'players/snaps-all.js'));
    assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
    const seen = [];
    const tries = {};
    const files = await load([{ name: '2026-11-24 Hechey Track.jpg', url: 'a' }, { name: 'gone.jpg', url: 'b' }, { name: '2026-11-24 Hechey Track (2).jpg', url: 'c' }], (n) => seen.push(n), async (url) => {
      tries[url] = (tries[url] || 0) + 1;
      return url === 'b' || (url === 'c' && tries.c === 1) ? { ok: false } : { ok: true, arrayBuffer: async () => new TextEncoder().encode(`picture ${url}`).buffer };
    });
    assert.deepEqual([files.length, seen, tries.b, tries.c], [2, [1, 2, 3], 2, 2]);
    const dir = mkdtempSync(join(tmpdir(), 'snapzip-'));
    try {
      writeFileSync(join(dir, 'a.zip'), Buffer.from(await new Blob(zipParts(files, new Date(2026, 11, 30, 9, 8, 6))).arrayBuffer()));
      const said = JSON.parse(execFileSync('python3', ['-I', '-c', 'import sys,zipfile,json\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps([[i.filename,list(i.date_time),z.read(i).decode()] for i in z.infolist()]))', join(dir, 'a.zip')]).toString());
      assert.deepEqual(said, [['2026-11-24 Hechey Track.jpg', [2026, 12, 30, 9, 8, 6], 'picture a'], ['2026-11-24 Hechey Track (2).jpg', [2026, 12, 30, 9, 8, 6], 'picture c']]);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});

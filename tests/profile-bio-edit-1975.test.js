/**
 * Report #1975, "How do we write on our profile page?": the words on /players/<name>/ could only be
 * written inside the game. The page's owner, signed in as that very character, now has "Edit bio"
 * there (groddle-afternoon-site src/PlayerPages.php bioControl(), players/bio.js), saved through the
 * game's own route (PUT groddle/v1/profile, src/Profiles.php). Seen on a throwaway database
 * (tests/fixtures/profiles/bio-edit.php): who the page draws it for, that a login which has switched
 * to another character writes nothing, and what is kept. Beside it, the guidelines for clothes
 * players send in (/clothes/guidelines/, src/MapsPages.php guideBody()).
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { PROFILE_ABOUT_MAX, PROFILE_COPY, aboutLength, cleanAbout } from '../public/js/profiles.js?v=de7bfb6f';
import { GAME_DIR, HAS_SITE, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const site = (rel) => readFileSync(join(SITE_DIR, rel), 'utf8');
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

describe('the page\'s script (players/bio.js)', { skip: skipWithoutSite }, () => {
  it('counts and cleans as the game\'s editor does', () => {
    const js = site('players/bio.js');
    const cut = js.slice(js.indexOf('const clean ='), js.indexOf('/** The description on the page'));
    const mine = vm.runInNewContext(`${cut}; ({ clean, lengthOf })`);
    for (const t of ['', '  Hi\r\nthere\u0007\n\n\n\nyou  ', '🙂🙂', 'é'.repeat(501), 'a\rb', null]) {
      assert.equal(mine.clean(t), cleanAbout(t));
      assert.equal(mine.lengthOf(t), aboutLength(t));
    }
  });

  it('puts the words on the page as text, and names the character it writes', () => {
    const js = site('players/bio.js');
    assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|outerHTML/);
    assert.match(js, /body: JSON\.stringify\(\{ id, about, \.\.\.\(was \? \{ was: was\.value \} : \{\}\) \}\)/);
    assert.match(js, /'X-WP-Nonce': nonce/);
  });

  it('lint', { skip: phpSkip() }, () => {
    for (const f of ['src/PlayerPages.php', 'src/Profiles.php', 'src/MapsPages.php', 'src/CommunityClothes.php']) {
      const r = spawnSync(PHP, ['-l', join(SITE_DIR, f)], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    }
  });
});

describe('the Clothing maker', () => {
  it('links the guidelines', () => {
    const html = readFileSync(join(GAME_DIR, 'public/clothing-maker/index.html'), 'utf8');
    assert.equal(html.match(/href="\/clothes\/guidelines\/"/g)?.length, 2, 'beside Post it, and at the foot');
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
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('#1975 on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/profiles/bio-edit.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('is drawn for the character signed in alone: not signed out, not for the login\'s other character, not for anyone else', () => {
    for (const [who, p] of Object.entries(r.pages)) {
      assert.equal(p.edit, who === 'owner', who);
      assert.equal(p.script, who === 'owner', who);
      assert.equal(p.cache, who === 'signed out' ? 'no-cache' : 'private, no-cache', `${who}: a page with someone's button is theirs alone`);
    }
    assert.equal(r['skills tab'].edit, false, 'only where the bio is');
    assert.deepEqual(r.pure.slice(0, 3), ['', '', ''], 'no viewer, another viewer, no nonce');
  });

  it('keeps the words as text with their line breaks', () => {
    assert.deepEqual(r.save, { status: 200, about: 'Hello <b>there</b>\nsecond line' });
    for (const p of Object.values(r.after)) assert.match(p.bio, /^<p class="profile-bio">Hello &lt;b&gt;there&lt;\/b&gt;<br>\s*second line<\/p>$/);
    assert.equal(r.after.owner.area, 'Hello &lt;b&gt;there&lt;/b&gt;\nsecond line');
    assert.equal(r.after['signed out'].edit, false);
    assert.doesNotMatch(r.pure[3], /<script>|"Ada"/, 'escaped in the form too');
  });

  it('writes nothing when the login has switched to another character', () => {
    assert.deepEqual(r.switched, { status: 409, code: 'groddle_profile_other' });
    assert.deepEqual(r['text id'], { status: 409, code: 'groddle_profile_other' });
    assert.deepEqual(r.kept, ['Hello <b>there</b>\nsecond line', null]);
  });

  it('holds the cap and the word filter, and the game\'s call without an id still works', () => {
    assert.equal(PROFILE_ABOUT_MAX, 500);
    assert.deepEqual(r.long, [200, { status: 400, code: 'groddle_profile_about' }]);
    assert.match(r.filtered.about, /^well [^a-z]{4}$/);
    assert.deepEqual(r.game, { status: 200, about: 'from the game' });
  });

  it('empty goes back to the line for none', () => {
    const [save, page] = r.emptied;
    assert.deepEqual(save, { status: 200, about: '' });
    assert.match(page.bio, /profile-empty">Zz Ada hasn&#0?39;t written anything about themselves yet\./);
  });

  it('uses the words of the game\'s own editor', () => {
    const form = r.pure[3];
    for (const k of ['label', 'placeholder', 'save']) assert.ok(form.includes(PROFILE_COPY[k]), k);
    const js = site('players/bio.js');
    assert.ok(js.includes(PROFILE_COPY.saved) && js.includes('That is over ${max} characters.'));
  });

  it('I806: the name they had in Glitch, saved beside the bio, theirs to claim and marked as a claim', () => {
    const w = r.was;
    assert.deepEqual(w.before, [{ hidden: true, words: 'In Glitch I was Their own words. The game cannot check it.', form: false }, null], 'none yet: nobody else sees a thing');
    assert.deepEqual([w.saved, w.kept, w['bio only']], [200, "Bog whistle's", [200, "Bog whistle's"]], 'a call that does not say it leaves it');
    for (const [k, v] of Object.entries(w.refused)) assert.deepEqual([v.status, v.code], [400, 'groddle_profile_was'], k);
    assert.deepEqual(w['after refusals'], ['Hello', "Bog whistle's"], 'a refused name keeps the bio as it was too');
    const words = "In Glitch I was Bog whistle's Their own words. The game cannot check it.";
    assert.deepEqual(w.lines, { owner: { hidden: false, words, form: false }, player: { hidden: false, words: `${words}Not true?Tell the team`, form: true }, 'signed out': { hidden: false, words, form: false } });
  });

  it('I806: a signed-in player can tell the team it is not true, once', () => {
    const w = r.was;
    assert.deepEqual(w.reports, ['/players/zz-ada/?reported=failed', '/players/zz-ada/?reported=failed', 0, '/players/zz-ada/?reported=sent', 1]);
    assert.match(w.report[1], /The old name on their profile: "In Glitch I was Bog whistle's"\. The reporter says it is not true\./);
    assert.match(w.thanks.words, /Thank you\. The team will look at it\.$/);
  });

  it('guidelines for clothes: open with the clothes, short, no dashes, and true to who may post and what the box says', () => {
    assert.deepEqual([r['guide open'], r['guide closed']], [200, 404]);
    for (const k of ['first', 'after']) {
      const t = words(r.guide[k]);
      assert.doesNotMatch(t, /[—–]/, k);
      const n = t.split(' ').length;
      assert.ok(n >= 250 && n <= 370, `${k}: ${n} words`);
      for (const w of ['I look at every piece', 'public domain (CC0)', 'over 25 report points', 'whose reports have helped the game', r.guide.title]) assert.ok(t.includes(w), `${k}: ${w}`);
    }
    assert.match(words(r.guide.first), /It waits until I've looked at it/);
    assert.match(words(r.guide.after), /straight away/);
    assert.match(site('src/CommunityClothes.php'), /everyone whose reports have helped the game/);
    assert.match(site('src/MadeForYou.php'), /testers with over 25 report points/);
    assert.match(readFileSync(join(GAME_DIR, 'public/clothing-maker/index.html'), 'utf8'), /I give it to the public domain \(CC0\)/);
  });
});

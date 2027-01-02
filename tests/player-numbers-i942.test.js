/**
 * I942 (Austin 2026-12-30, "smaller"): streets seen and quests done at the top of a player's page, by the
 * leaderboards' own rules, and Nearly there for the page's owner alone (groddle-afternoon-site src/NearBadges.php).
 */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { achievementOutOfReach, browseAchievementLog } from '../public/js/achievements.js?v=42bea578';
import { badgeProgress, sortBadgeRows } from '../public/js/badge-sort.js?v=ffa3070a';
import { setContentCatalogs } from '../public/js/content-catalogs.js?v=cf9474b6';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const defs = JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/content/achievements.json'), 'utf8'));
setContentCatalogs({ achievements: defs });

/** Made-up saves: some badges begun, some earned, some at nothing. The same every run. */
function cases() {
  let s = 942;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const all = Object.values(defs);
  return Array.from({ length: 60 }, () => {
    const kept = { progress: {}, unlocked: [] };
    for (const def of all) {
      if (rnd() > 0.05) continue;
      if (rnd() < 0.2) kept.unlocked.push(def.classTsid);
      kept.progress[def.classTsid] = { progress: Object.fromEntries((def.conditions || []).filter(() => rnd() < 0.8).map((c) => [c.name, Math.floor(rnd() * c.num * 1.02)])) };
    }
    return kept;
  });
}

describe('the site (throwaway MariaDB)', { skip: dbSkip }, () => {
  let out;
  let dir;
  const saves = cases();
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'near-'));
    writeFileSync(join(dir, 'cases.json'), JSON.stringify(saves));
    out = runFixture('profiles/numbers-i942.php', [engineDir, SITE_DIR, `${GAME_DIR}/public`], [join(dir, 'cases.json'), process.env.SHOW_I942 || '']);
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('Nearly there is the Achievements window\'s Closest to done', () => {
    assert.equal(out.error, undefined);
    let some = 0;
    saves.forEach((kept, i) => {
      const rows = sortBadgeRows(browseAchievementLog({ ...kept, groups: {} }), 'closest')
        .filter((r) => !r.unlocked && !r.redacted && !achievementOutOfReach(r.def) && badgeProgress(r)?.part > 0).slice(0, 5);
      some += rows.length;
      assert.deepEqual(out.near[i].map(([id, left]) => [id, left]), rows.map((r) => [r.def.classTsid, badgeProgress(r).left]), `save ${i}`);
    });
    assert.ok(some > 200);
  });
  it('the counts are the leaderboards\', each linking to its board', () => {
    for (const who of ['own', 'bea', 'out']) {
      assert.match(out[who].stats, /<a href="\/players\/\?board=streets"><strong>3<\/strong><span>Streets seen<\/span><\/a>/, who);
      assert.match(out[who].stats, /<a href="\/players\/\?board=quests"><strong>1<\/strong><span>Quest done<\/span><\/a>/, who);
    }
  });
  it('who the leaderboards leave out has no counts, nor has a count of none', () => {
    assert.equal(out.low.status, 404);
    for (const who of ['low own', 'staff', 'new']) assert.doesNotMatch(out[who].stats, /Street|Quest/, who);
  });
  it('Nearly there is for the page\'s owner alone; no earned or unknown badge, no ranks', () => {
    for (const who of ['bea', 'out', 'staff', 'new']) assert.equal(out[who].near, '', who);
    assert.match(out.own.near, /Only you see this part/);
    assert.match(out.own.near, /20 of 23/);
    assert.equal(out.own.near.match(/<li>/g).length, 1);
    assert.doesNotMatch(`${out.own.near.replace(/style="[^"]*"/g, '')}${out.own.stats}`, /%|[Rr]ank/);
    assert.match(out['low own'].near, /20 of 23/);
  });
});

describe('the two lists agree', { skip: !HAS_SITE && 'no site repo' }, () => {
  it('badges nobody can earn yet', () => {
    const php = readFileSync(join(SITE_DIR, 'src/NearBadges.php'), 'utf8');
    const said = [...php.match(/OUT_OF_REACH = \[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
    assert.deepEqual(said, Object.values(defs).filter(achievementOutOfReach).map((d) => d.classTsid).sort());
  });
});

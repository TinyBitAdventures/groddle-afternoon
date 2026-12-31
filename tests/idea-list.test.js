/**
 * The Idea List (Austin 2026-12-20, Explainer dec-20-public-ideas): /chat/idea-list/ shows players every idea
 * collected from their reports and where it stands, with a Yours tab of their own (ours: Glitch had no such page).
 * No names ever go live: the reports an idea came from are ticket numbers, read only on the server for the
 * signed-in player who sent them.
 *
 * The PHP group runs the site's classes on a throwaway MariaDB database
 * (tests/fixtures/idea-list/idea-list.php; makes and drops test_groddle_ideas_<hex> only).
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/idea-list.test.js
 */
import assert from 'node:assert/strict';
import { describe, it, before } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const src = (p) => readFileSync(sitePath(p), 'utf8');

function mysql() {
  const env = process.env.GRODDLE_TEST_MYSQL;
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => (text.match(new RegExp(`define\\(\\s*'${k}'\\s*,\\s*'([^']*)'`)) || [])[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}

const db = mysql();
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipWithoutSite || (!HAS_PHP && 'no php') || (!db && 'no database') || (!reachable && 'database not reachable') || (!existsSync(join(ENGINE, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)');

describe('The Idea List: the store, the Yours join and the checks (php, throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(root, 'tests/fixtures/idea-list/idea-list.php'), ENGINE, SITE_DIR, db.host, db.user, db.pass], { timeout: 120000 }).toString());
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true, 'throwaway database dropped');
  });

  it('counts every idea and each status', () => {
    assert.deepEqual(r.counts, { all: 4, built: 1, list: 2, glitch: 0, no: 1 }, 'what the Explainer calls planned is On the list');
  });

  it('Yours shows a player only the ideas from their own reports, never another player\'s', () => {
    assert.equal(r.countAda, 2);
    assert.equal(r.countBea, 2);
    assert.equal(r.countNobody, 0);
    assert.deepEqual(r.yoursAda.map((x) => Number(x.num)), [2, 1]);
    assert.deepEqual(r.yoursAda.map((x) => Number(x.mine)), [102, 101], 'each links to the player\'s own report, never Bea\'s 201');
    assert.deepEqual(r.yoursBea, [2, 3]);
  });

  it('filters by status, area and words; a search is literal (% and _ are not wildcards)', () => {
    assert.deepEqual(r.all, [2, 3, 1, 4], 'the most asked for first, the newest first between equals');
    assert.deepEqual(r.list, [2, 3]);
    assert.deepEqual(r.map, [4]);
    assert.deepEqual(r.search, [2]);
    assert.deepEqual(r.searchLiteral, [2]);
    assert.deepEqual(r.searchUnderscore, [2]);
    assert.deepEqual(r.pageTwo, [4]);
    assert.equal(r.total, 4);
  });

  it('orders by how many asked, newest, oldest and A to Z, and shows only the ones with pictures when asked', () => {
    assert.deepEqual(r.orders, { asked: [2, 3, 1, 4], new: [4, 3, 2, 1], old: [1, 2, 3, 4], name: [2, 1, 3, 4] });
    assert.deepEqual(r.withPictures, [2]);
    assert.deepEqual(r.sorts, ['new', 'asked', 'asked'], 'an unknown order is the usual one');
    assert.deepEqual(r.asked, ['', 'Asked by 1 player', 'Asked by 1,400 players']);
  });

  it('All leaves out what is already in the game until asked, and a search says how many it left out (Austin 2026-12-30)', () => {
    assert.deepEqual(r.notInGame, { nums: [4, 3, 2], total: 3 });
    assert.deepEqual(r.hiddenWords, ['1 more match is already in the game.', '1,200 more matches are already in the game.']);
    const page = src('src/IdeaListPages.php');
    assert.ok(page.includes("$unbuilt = $tab === 'all' && !$built;"), 'In the game and Yours always show it');
    assert.ok(page.includes('name="built" value="1" data-idea-built=""'));
  });

  it('an idea shows today and then the idea, from the list\'s own folder only', () => {
    assert.deepEqual(r.picturesOf.map((p) => p.label), ['Today', 'The idea']);
    assert.deepEqual(r.picturesOfBuilt, ['Before', 'The idea']);
    assert.equal(r.picturesOf[1].src, '/wp-content/uploads/idea-list/2-1-idea-bbbbbbbbbbbb.webp');
    assert.equal(r.picturesOf[1].thumb, '/wp-content/uploads/idea-list/2-1-idea-bbbbbbbbbbbb-s.webp');
    assert.deepEqual(r.picturesOfBad, []);
    assert.match(r.rowPictures, /<a class="cidea-pic" href="\/wp-content\/uploads\/idea-list\/2-1-idea-bbbbbbbbbbbb\.webp"/, 'a link to the picture without the script');
    assert.match(r.rowPictures, /aria-label="2 pictures of A shared idea/);
    assert.equal(r['ok with pictures'], null);
  });

  it('keeps only real pictures of the right size, under a name made from their bytes, and clears only its own', (t) => {
    if (!r.save) { t.skip('php without gd'); return; }
    for (const k of ['escape', 'otherBytes', 'php', 'size', 'noThumb']) assert.equal(typeof r.save[k], 'string', `${k} is refused`);
    assert.deepEqual(r.save['nothing kept'], []);
    assert.equal(r.save.ok, null);
    assert.equal(r.save.held, true);
    assert.equal(r.save.kept, true);
    assert.deepEqual(r.save.pruned, ['keep-me.webp'], 'a file it did not name is left alone');
  });

  it('a report page lists the ideas it became, linked to the list', () => {
    assert.deepEqual(r.ofReport201, [2, 3]);
    assert.deepEqual(r.ofReport999, []);
    assert.match(r.section, /Saved as an idea on the <a href="\/chat\/idea-list\/">Idea List<\/a>/);
    assert.match(r.section, /In the game · v0\.100\.0/);
    assert.equal(r.sectionNone, '');
  });

  it('a publish replaces the whole list and its report links', () => {
    assert.deepEqual(r.afterReplace, [7]);
    assert.equal(r.reportsAfter, 1);
  });

  it('refuses public words that read as private or break the house style', () => {
    const f = r.refusals;
    assert.equal(f.ok, null);
    for (const k of ['dash', 'enDash', 'report', 'hash', 'gap', 'versionWords', 'path', 'link', 'team', 'status', 'area', 'planned', 'versionNotBuilt', 'versionShape', 'reportsShape', 'shortTitle', 'longNote', 'num', 'picsOther', 'picsPath', 'picsShape']) {
      assert.equal(typeof f[k], 'string', `${k} is refused`);
    }
  });

  it('opens on Yours for a player with ideas, else All; unknown tabs and areas fall back', () => {
    assert.deepEqual(r.tabs, { 'none-hasYours': 'yours', 'none-noYours': 'all', 'yours-noYours': 'all', built: 'built', bad: 'all' });
    assert.deepEqual(r.areas, ['homes', '', '']);
  });

  it('a row escapes its words, shows how many asked (never who) and links Yours rows to the report', () => {
    assert.match(r.rowMine, /Fish &lt;b&gt;tanks&lt;\/b&gt;/);
    assert.match(r.rowMine, /Asked by 3 players/);
    assert.match(r.rowMine, /href="\/chat\/support\/101\/">From your report #101/);
    assert.match(r.rowMine, /data-status="built"[^>]*>In the game · v0\.100\.0/);
    assert.doesNotMatch(r.rowOther, /Asked by/, 'an idea of our own shows no count');
    assert.doesNotMatch(r.rowOther, /From your report/, 'only Yours links reports');
  });
});

describe('The Idea List is wired into the site', { skip: skipWithoutSite }, () => {
  it('the routes are registered before the boards, and the tables are declared', () => {
    const ext = src('src/Extension.php');
    assert.ok(ext.indexOf('new IdeaListPages($minn)') > 0);
    const restLine = ext.slice(ext.indexOf('$rest = ['), ext.indexOf('$minn->rest('));
    assert.ok(restLine.includes('new IdeaList($minn)'), 'IdeaList publish route must be mounted under $rest');
    const tables = JSON.parse(src('minn.json')).tables;
    assert.ok(tables.groddle_idea_list && tables.groddle_idea_reports);
    assert.ok(!tables.groddle_idea_list.some((c) => /\bwho\b|name/i.test(c)), 'no column for players\' names');
  });

  it('the publish route is administrators only', () => {
    assert.match(src('src/IdeaList.php'), /Route\(Method::Post, '\/groddle\/v1\/admin\/idea-list', policy: new Policy\(Access::Cap, 'manage_options'\)\)/);
  });

  it('the pictures\' routes are administrators only, and the game reads the same page anyone can', () => {
    const list = src('src/IdeaList.php');
    for (const verb of ['Get', 'Post']) assert.ok(list.includes(`Route(Method::${verb}, '/groddle/v1/admin/idea-list/pictures', policy: new Policy(Access::Cap, 'manage_options'))`), verb);
    assert.ok(list.includes("Route(Method::Get, '/groddle/v1/idea-list', policy: new Policy(Access::Public))"));
    assert.doesNotMatch(src('src/IdeaListPages.php').split('function asJson')[1].split('private function read')[0], /who|reports/, 'no names and no report lists in the answer');
  });

  it('a sketch goes out only once somebody has looked at that very file, and our own passes are not players', () => {
    const bin = src('bin/idea-list.php');
    assert.match(bin, /if \(\$sha === \(string\) \$i\['w_picture'\]\)/);
    const re = new RegExp(bin.match(/preg_match\('\/(\^Glitch.*?)\/', \$who\)/)[1].replace(/\\'/g, "'"));
    for (const who of ['Glitch CC0 & Photo Audit', 'Glitch Deep Video Review', 'Glitch GSJS & Engine Audit', 'Glitch Media Deep Loop R5', 'Glitch Ref Review', 'Austin', 'Aeghor', "Neon's review of old recordings", 'Somebody (con)']) assert.match(who, re);
    for (const who of ['Glitchy', 'Austina', 'Neon Moon', 'Glitch Refugee', 'Conrad']) assert.doesNotMatch(who, re, who);
  });

  it('the rail puts Announcements and the Idea List in From the team, first, and a report page shows its ideas', () => {
    const pages = src('src/CommunityPages.php');
    const shell = pages.slice(pages.indexOf('private function shell('), pages.indexOf('private function groupsRail('));
    assert.match(shell, /if \(in_array\(\$b\['slug'\], CommunityText::STAFF_BOARDS, true\)\) \{\s*\$team \.= \$boardRow\(\$b\);/, 'Announcements moves out of Boards');
    assert.match(shell, /\$team \.= IdeaListPages::railRow\(/);
    assert.ok(shell.indexOf('$rail = \'<section class="cx-sec" aria-labelledby="cx-sec-team">') < shell.indexOf('id="cx-sec-channels"'), 'From the team comes before the channels');
    assert.match(pages, /'teamRail' => 'From the team'/);
    assert.match(src('src/SupportPages.php'), /IdeaListPages::reportSection\(IdeaList::ofReport\(\$this->minn->db, \$id\)\)/);
  });

  it('the page and publisher copy have no em or en dashes', () => {
    for (const f of ['src/IdeaListPages.php', 'src/IdeaList.php']) {
      const copy = src(f).match(/'[^'\n]*'/g).join(' ');
      assert.doesNotMatch(copy, /[–—]/, f);
    }
  });
});

describe('The area picker is an autocomplete (Austin 2026-12-22)', { skip: skipWithoutSite }, () => {
  it('names that start with what was typed come first, then words, then anywhere', async () => {
    const { areaMatches } = await import(sitePath('community/area-combo.js'));
    const all = ['Every area', 'Homes', 'Map', 'Items', 'Street projects', 'Economy', 'New players', 'Phones'].map((label) => ({ value: label === 'Every area' ? '' : label, label }));
    const names = (q) => areaMatches(all, q).map((o) => o.label);
    assert.deepEqual(names(''), all.map((o) => o.label));
    assert.deepEqual(names('p'), ['Phones', 'Street projects', 'New players', 'Map']);
    assert.deepEqual(names('ECO'), ['Economy']);
    assert.deepEqual(names('zzz'), []);
  });

  it('the select stays in the form, so the page works without the script', () => {
    const page = src('src/IdeaListPages.php');
    assert.match(page, /<select name="area" aria-label="Area" data-idea-area="">/);
    // A script tag in the page never runs when chat-nav.js swaps the view in, so community.js wires it once a view.
    assert.doesNotMatch(page, /<script/);
    const wire = src('community/community.js').split('function wirePage()')[1];
    assert.match(wire, /select\[data-idea-area\][\s\S]{0,200}area-combo\.js\$\{v\}[\s\S]{0,120}wireAreaCombos\(document\)/);
    const js = src('community/area-combo.js');
    assert.doesNotMatch(js, /innerHTML/);
    assert.doesNotMatch(js, /name:/, 'the typed words are never sent');
  });
});

describe('An idea\'s pictures open over the page, on the site and in the game (Austin 2026-12-30)', () => {
  it('goes round the ends, and shows only the list\'s own pictures', async () => {
    const { ideaPictureAt, ideaPicturesOf } = await import('../public/js/ui/idea-pictures.js?v=f83385d3');
    assert.deepEqual([ideaPictureAt(0, -1, 2), ideaPictureAt(1, 1, 2), ideaPictureAt(0, 1, 3), ideaPictureAt(0, 1, 0)], [1, 0, 1, 0]);
    const good = { src: '/wp-content/uploads/idea-list/7-1-idea-aaaaaaaaaaaa.webp', thumb: '/wp-content/uploads/idea-list/7-1-idea-aaaaaaaaaaaa-s.webp', label: 'The idea', alt: 'x' };
    assert.deepEqual(ideaPicturesOf([good, { ...good, src: 'https://else.test/a.webp' }, { ...good, thumb: 'javascript:1' }, null]), [good]);
    assert.deepEqual(ideaPicturesOf('no'), []);
  });

  it('neither module writes markup from the site\'s words', () => {
    for (const f of ['public/js/ui/idea-pictures.js', 'public/js/ui/idea-list-window.js']) {
      const js = readFileSync(join(root, f), 'utf8');
      assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML/, f);
      assert.doesNotMatch(js, /[–—]/, f);
    }
  });

  it('the site wires them once a view, and picks take effect at once', { skip: skipWithoutSite }, () => {
    const wire = src('community/community.js').split('function wirePage()')[1];
    assert.match(wire, /import\('\/js\/ui\/idea-pictures\.js'\)[\s\S]{0,120}wireIdeaPictures\(ideaPictures\)/);
    assert.match(wire, /data-idea-sort[\s\S]{0,300}requestSubmit\(\)/);
    assert.match(src('community/area-combo.js'), /select:is\(\[data-idea-area\], \[data-idea-sort\]\):not\(\[hidden\]\)/, 'both pickers are autocompletes');
    assert.ok(src('src/Extension.php').includes("'/js/ui/idea-pictures.js',"));
  });
});

describe('The Idea List in the game (Austin 2026-12-30)', () => {
  const read = (f) => readFileSync(join(root, f), 'utf8');
  it('asks for only what is not the list\'s usual, and links the same page on the site', async () => {
    const { ideaQuery, ideaPageHref, isIdeaListLink } = await import('../public/js/ui/idea-list-window.js?v=734ebf28');
    assert.equal(ideaQuery(), 'idea-list');
    assert.equal(ideaQuery({ tab: 'all', sort: 'asked', page: 1, q: '  ' }), 'idea-list?tab=all');
    assert.equal(ideaQuery({ tab: 'list', area: 'UI', q: ' a&b ', sort: 'new', pics: true, page: 3 }), 'idea-list?tab=list&area=UI&q=a%26b&sort=new&pics=1&page=3');
    assert.equal(ideaQuery({ tab: 'all', built: true }), 'idea-list?tab=all&built=1');
    assert.equal(ideaPageHref({ tab: 'built' }), '/chat/idea-list/?tab=built');
    const link = (href) => ({ getAttribute: () => href });
    const base = 'https://groddle.localhost/';
    for (const href of ['chat/idea-list/', '/chat/idea-list', '/chat/idea-list/?tab=yours#idea-3']) assert.equal(isIdeaListLink(link(href), base), true, href);
    for (const href of ['/chat/', '/chat/idea-list/x/', 'https://else.test/chat/idea-list/', '', null]) assert.equal(isIdeaListLink(link(href), base), false, String(href));
  });

  it('the Menu\'s row and Reports\' line open it over the game, and stay links without it', () => {
    assert.match(read('public/play/index.html'), /<a id="idea-list-btn"[^>]*href="chat\/idea-list\/"[^>]*data-opens-here/);
    assert.match(read('public/js/ui/reports-sheet.js'), /href: IDEA_LIST_PATH[^}]*'data-opens-here': ''/);
    assert.match(read('public/game.js'), /installIdeaListWindow\(\{/);
  });

  it('ends where the Social drawer starts and is not modal, so chat stays usable', () => {
    const js = read('public/js/ui/idea-list-window.js');
    assert.match(js, /inset: 0 var\(--inset-r, 0px\) 0 0/);
    assert.match(js, /'aria-modal': false/);
    assert.match(js, /getElementById\('game-root'\)\?\.append\(sw\.shade\)/);
  });
});

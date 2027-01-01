/**
 * Player profiles (register G338): js/profiles.js (the pure rules),
 * features/profiles-feature.js (multiplayer only, the Account panel's Your
 * profile), the minn-account.js profile calls, and the site side
 * (groddle-afternoon-site src/Profiles.php, ProfilePng.php, PlayerPages.php:
 * the routes, the table, escaping, what is never shown), read from the site
 * repo like tests/minn-account.test.js does; ProfilePng and the pure parts of
 * Profiles run through php when the engine is on this machine.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

import {
  AVATAR_STILL, AVATAR_TILE, FAILURE_BACKOFF_MS, HOME_BACKDROP, HOME_MAX, HOME_MAX_BYTES, HOME_QUALITY, HOME_REFRESH_MS, HOME_RESOLUTION, HOME_TYPES, HOME_WIDTHS,
  PROFILE_ABOUT_MAX, PROFILE_COPY, RETRY_MS,
  aboutCounter, aboutLength, avatarKeyOf, base64Bytes, cleanAbout, homeKeyOf, homeSizes, imageBase64, pngBase64, profileSlug, shortHash, shouldUpload, stillTransform,
} from '../public/js/profiles.js?v=de7bfb6f';
import { createMinnAccount } from '../public/js/minn-account.js?v=d29d2312';
import { FEATURES } from '../public/js/features/index.js?v=d478d61c';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { loadContentCatalogsFromDir, getSkillCatalog } from '../public/js/content-catalogs.js?v=77ef8470';
import { skillTitle } from '../public/js/skill-tree.js?v=cf505e20';
import { skillArtFor } from '../public/js/familiar.js?v=3e8b85a8';
import { CARD_ART_LAYERS } from '../public/js/imagination-data.js?v=97e742bd';
import { PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const site = (rel) => readFileSync(join(SITE_DIR, rel), 'utf8');

describe('profile rules (js/profiles.js)', () => {
  it('counts and cleans a description as the site does', () => {
    assert.equal(cleanAbout('  Hi\r\nthere\u0007\n\n\n\nyou  '), 'Hi\nthere\n\nyou');
    assert.equal(aboutLength('é'.repeat(10)), 10);
    assert.equal(aboutLength('🙂🙂'), 2, 'code points, as mb_strlen counts');
    assert.equal(PROFILE_ABOUT_MAX, 500);
    assert.deepEqual(aboutCounter('a'.repeat(501)), { n: 501, max: 500, over: true, label: '501 / 500' });
    assert.equal(aboutCounter('abc').over, false);
  });

  it('makes the same paths as the site (Profiles::slug)', () => {
    assert.deepEqual(['Zz Prof A 12', 'bo-peep', 'Bo_ Peep', '-x-', 'Review Glitch'].map(profileSlug), ['zz-prof-a-12', 'bo-peep', 'bo-peep', 'x', 'review-glitch']);
  });

  it('keys pictures by what they were made from', () => {
    assert.match(shortHash('abc'), /^[0-9a-f]{8}$/);
    assert.notEqual(avatarKeyOf('hair=a'), avatarKeyOf('hair=b'));
    assert.equal(avatarKeyOf('x'), avatarKeyOf('x'));
    assert.match(avatarKeyOf('hair=a|skin={}'), /^[A-Za-z0-9:._-]{1,64}$/, 'a key the site takes');
    const t = 1_800_000_000_000;
    assert.equal(homeKeyOf('meadow', t), homeKeyOf('meadow', t + 1000));
    assert.notEqual(homeKeyOf('meadow', t), homeKeyOf('firebog', t));
    assert.notEqual(homeKeyOf('meadow', t), homeKeyOf('meadow', t + HOME_REFRESH_MS));
    assert.match(homeKeyOf('<script>', t), /^h3-script-/);
    assert.match(homeKeyOf('', t), /^h3-meadow-/);
    assert.match(homeKeyOf('meadow', t), /^[A-Za-z0-9:._-]{1,64}$/, 'a key the site takes');
  });

  it('a home picture from before the sharp one (h1, 960 PNG) is out of date, so the next visit home replaces it', () => {
    const t = 1_800_000_000_000;
    const old = `h1-meadow-${Math.floor(t / HOME_REFRESH_MS).toString(36)}`;
    assert.equal(shouldUpload({ held: { key: old }, key: homeKeyOf('meadow', t), now: t }), true);
  });

  it('draws the home at 2x, up to 1920 x 1080, WebP then JPEG, within the site\'s limits (HomePicture)', () => {
    assert.equal(HOME_RESOLUTION, 2);
    assert.deepEqual(HOME_WIDTHS, [1920, 1440, 1280, 960]);
    assert.deepEqual(HOME_MAX, { w: 1920, h: 1080 });
    assert.deepEqual(HOME_TYPES, ['image/webp', 'image/jpeg']);
    assert.ok(HOME_QUALITY >= 0.8 && HOME_QUALITY <= 0.9);
    assert.equal(HOME_BACKDROP, '#8ec8e8', 'the renderer background (game.js app.init)');
    assert.match(read('public/game.js'), /const STAGE_CLEAR = 0x8ec8e8;/);
    assert.match(read('public/game.js'), /background: STAGE_CLEAR,/);
    // A 1280 x 800 window: the view is 1280 x 668, 2560 x 1336 at 2x.
    assert.deepEqual(homeSizes(2560, 1336), [{ w: 1920, h: 1002 }, { w: 1440, h: 752 }, { w: 1280, h: 668 }, { w: 960, h: 501 }]);
    // A 1920 x 1080 window's wide view (3360 x 1440 at 2x): every size keeps the shape.
    assert.deepEqual(homeSizes(3360, 1440)[0], { w: 1920, h: 823 });
    // A tall view is held to 1080 high, each size once.
    const tall = homeSizes(1920, 1440);
    assert.deepEqual(tall[0], { w: 1440, h: 1080 });
    assert.equal(new Set(tall.map((s) => s.w)).size, tall.length);
    for (const { w, h } of [...homeSizes(2560, 1336), ...tall, ...homeSizes(3360, 1440), ...homeSizes(1920, 816)]) {
      assert.ok(w <= 1920 && h <= 1080 && w >= 240 && h >= 80, `${w}x${h}`);
    }
    // A view smaller than a width is never blown up.
    assert.deepEqual(homeSizes(1000, 500).map((s) => s.w), [1000, 960]);
    assert.deepEqual(homeSizes(0, 10), []);
  });

  it('uploads only when the site holds another picture, throttled', () => {
    const now = 10_000_000;
    assert.equal(shouldUpload({ held: null, key: 'k', now }), true, 'none yet');
    assert.equal(shouldUpload({ held: { key: 'k' }, key: 'k', now }), false, 'same look');
    assert.equal(shouldUpload({ held: { key: 'j' }, key: 'k', now }), true, 'new look');
    assert.equal(shouldUpload({ held: null, key: 'k', now, lastTry: now - RETRY_MS + 1 }), false, 'one try a minute');
    assert.equal(shouldUpload({ held: null, key: 'k', now, failedAt: now - FAILURE_BACKOFF_MS + 1 }), false, 'backs off after a failure');
    assert.equal(shouldUpload({ held: null, key: '', now }), false);
  });

  it('draws the still as PNGUtil did: 172x248 at scale 1.76 facing left, feet on the bottom, the tile at 100/172', () => {
    assert.deepEqual([AVATAR_STILL.w, AVATAR_STILL.h, AVATAR_STILL.scale], [172, 248, 1.76]);
    assert.deepEqual([AVATAR_TILE.w, AVATAR_TILE.h], [100, Math.round(248 * 100 / 172)]);
    const [a, , , d, tx, ty] = stillTransform([-30, -110, 30, 0]);
    assert.equal(d, 1.76);
    assert.equal(a, -1.76, 'flipped');
    assert.equal(tx, 86);
    assert.equal(ty, 248 - 4);
    const tall = stillTransform([-30, -200, 30, 0]);
    assert.ok(tall[3] < 1.76 && -200 * tall[3] + tall[5] >= 4 - 1e-9, 'a tall hat shrinks to fit');
    const x2 = stillTransform([-30, -110, 30, 0], { resolution: 2 });
    assert.deepEqual([x2[3], x2[4], x2[5]], [3.52, 172, 496 - 8]);
  });

  it('reads base64 out of a PNG data URL only (the avatar), and out of WebP, JPEG or PNG for the home', () => {
    assert.equal(pngBase64('data:image/png;base64,QUJD'), 'QUJD');
    assert.equal(pngBase64('data:image/jpeg;base64,QUJD'), '');
    assert.deepEqual(imageBase64('data:image/webp;base64,QUJD'), { type: 'image/webp', b64: 'QUJD' });
    assert.deepEqual(imageBase64('data:image/jpeg;base64,QUJD'), { type: 'image/jpeg', b64: 'QUJD' });
    assert.deepEqual(imageBase64('data:image/png;base64,QUJD'), { type: 'image/png', b64: 'QUJD' });
    assert.deepEqual(imageBase64('data:image/gif;base64,QUJD'), { type: '', b64: '' });
    assert.deepEqual(imageBase64(null), { type: '', b64: '' });
    assert.equal(base64Bytes('QUJD'), 3);
    assert.equal(base64Bytes('QUI='), 2);
    assert.equal(HOME_MAX_BYTES, 600 * 1024);
  });

  it('copy is short and plain', () => {
    for (const v of Object.values(PROFILE_COPY)) {
      const text = typeof v === 'function' ? v(500) : v;
      assert.doesNotMatch(text, /—/, 'no em-dashes');
    }
  });
});

describe('profile calls (js/minn-account.js)', () => {
  function fakeFetch(answers) {
    const calls = [];
    const fn = async (url, init = {}) => {
      calls.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : undefined, headers: init.headers });
      const a = answers.shift() || { status: 200, body: {} };
      return { status: a.status, ok: a.status >= 200 && a.status < 300, headers: new Map(), json: async () => a.body, text: async () => JSON.stringify(a.body) };
    };
    return { fn, calls };
  }

  it('reads, writes the description and uploads both pictures to groddle/v1/profile', async () => {
    const profile = { id: 7, name: 'Zz', url: '/players/zz/', about: '', aboutMax: 500, avatar: null, home: null };
    const { fn, calls } = fakeFetch([{ status: 200, body: profile }, { status: 200, body: profile }, { status: 200, body: profile }, { status: 200, body: profile }]);
    const account = createMinnAccount({ baseUri: 'https://groddle.localhost/play/online/', fetch: fn, nonce: '0123456789' });
    assert.deepEqual(await account.profile(), profile);
    await account.saveAbout('Hello');
    await account.uploadAvatar({ key: 'a1-x', avatar: 'QUJD', tile: 'QUJD' });
    await account.uploadHome({ key: 'h1-x', home: 'QUJD' });
    assert.deepEqual(calls.map((c) => `${c.method} ${c.url.replace('https://groddle.localhost/play/online/wp-json/groddle/v1/', '')}`), ['GET profile', 'PUT profile', 'PUT profile/avatar', 'PUT profile/home']);
    assert.deepEqual(calls[1].body, { about: 'Hello' });
    assert.deepEqual(calls[2].body, { key: 'a1-x', avatar: 'QUJD', tile: 'QUJD' });
    assert.equal(calls[0].headers['X-WP-Nonce'], '0123456789');
  });

  it('a refusal throws with the site\'s words', async () => {
    const { fn } = fakeFetch([{ status: 400, body: { code: 'groddle_profile_about', message: 'Descriptions are at most 500 characters.' } }]);
    const account = createMinnAccount({ baseUri: 'https://groddle.localhost/', fetch: fn, nonce: '0123456789' });
    await assert.rejects(account.saveAbout('x'), (err) => err.status === 400 && err.code === 'groddle_profile_about' && /500 characters/.test(err.message));
  });
});

describe('the profiles feature', () => {
  const src = read('public/js/features/profiles-feature.js');

  it('is registered before the account feature that asks it', () => {
    const ids = FEATURES.map((f) => f.id);
    assert.ok(ids.includes('profiles'));
    assert.ok(ids.indexOf('profiles') < ids.indexOf('account-backup'));
    assert.match(read('public/js/features/index.js'), /profiles-feature\.js\?v=[0-9a-f]{8}/);
  });

  it('does nothing in solo: no state, no account section, no upload', () => {
    const f = FEATURES.find((x) => x.id === 'profiles');
    const engine = { mode: 'solo', started: true, setData() {}, homeContext: () => ({ inHome: true, room: 'street' }) };
    f.init(engine);
    f.onTick(16, 0, engine);
    assert.equal(f.accountProfile({}, engine), null);
    // Only the QA hook (&homelayoutdemo=1, reads the stage, sends nothing) comes before the multiplayer gate.
    assert.match(src, /init\(engine\) \{\n\s*\/\/ QA[^\n]*\n\s*\/\/ [^\n]*\n\s*if \(engine\.param\?\.\('homelayoutdemo'\)[^\n]*\{\n[\s\S]*?\n    \}\n\s*if \(engine\.mode !== 'multiplayer'/);
    assert.match(src, /onTick\(dtMs, now, engine\) \{\n\s*if \(!state \|\| engine\.mode !== 'multiplayer'/);
  });

  it('the account panel asks for the section and drops the host when nobody answers', () => {
    const acct = read('public/js/features/account-backup-feature.js');
    assert.match(acct, /if \(!engine\.query\?\.\('accountProfile', profile, engine\)\) profile\.remove\(\);/);
  });

  it('draws with the game\'s own compositor and uploads through minn-account', () => {
    assert.match(src, /from '\.\.\/avatar-compositor\.js\?v=[0-9a-f]{8}'/, 'the same module instance game.js uses');
    assert.match(src, /s\.account\.uploadAvatar\(pictures\)/);
    assert.match(src, /s\.account\.uploadHome\(\{ key, home \}\)/);
    assert.match(src, /engine\.snapshotView\?\.\(\{ resolution: HOME_RESOLUTION, \.\.\.\(frame \? \{ frame \} : \{\}\) \}\)/);
    assert.match(read('public/game.js'), /snapshotView\(\{ resolution = 1, frame = null \} = \{\}\) \{\n\s*if \(!app\?\.renderer \|\| !app\.stage\) return null;/);
    // The Pixi stage only: the HUD (top bar, pack, chat) is DOM, never in the picture.
    assert.match(read('public/game.js'), /const shot = \(w, h\) => withSnapPhantomVisibility\(\(\) => withoutHighlights\(\(\) => stageCanvas\(w, h, resolution\)\)\);/);
  });

  it('writes WebP, and JPEG where the canvas cannot (Safari hands back a PNG for WebP)', () => {
    assert.match(src, /async function encodeCanvas\(canvas, type, quality = HOME_QUALITY\) \{/);
    assert.match(src, /canvas\.toBlob\(resolve, type, quality\)/);
    assert.match(src, /if \(!blob \|\| blob\.type !== type\) return null;/);
    assert.match(src, /for \(const type of HOME_TYPES\)/);
    assert.match(src, /ctx\.fillStyle = HOME_BACKDROP;/, 'flattened on the sky, so a JPEG has no black');
  });

  it('sets the description as text and links the page in a new tab', () => {
    assert.doesNotMatch(src, /innerHTML/, 'nothing the player wrote is parsed as HTML');
    assert.match(src, /target: '_blank', rel: 'noopener'/);
  });
});

describe('the site side (groddle-afternoon-site)', { skip: skipWithoutSite }, () => {
  it('declares groddle_profiles and bumps the version', () => {
    const manifest = JSON.parse(site('minn.json'));
    const cols = manifest.tables.groddle_profiles.join('\n');
    for (const c of ['user_id bigint(20) unsigned NOT NULL', "about varchar(500) NOT NULL DEFAULT ''", 'avatar mediumblob NULL', 'tile mediumblob NULL', 'home mediumblob NULL', 'avatar_key varchar(64)', 'home_key varchar(64)', "home_type varchar(16) NOT NULL DEFAULT 'image/png'", 'home_w smallint(5) unsigned NOT NULL DEFAULT 0', 'home_h smallint(5) unsigned NOT NULL DEFAULT 0', 'home_small mediumblob NULL', 'updated_at datetime NOT NULL', 'PRIMARY KEY  (user_id)']) {
      assert.ok(cols.includes(c), c);
    }
  });

  it('registers the REST routes signed-in and the pages public', () => {
    const ext = site('src/Extension.php');
    assert.match(ext, /new Profiles\(\$minn\)[,)]/);
    assert.match(ext, /\$minn->routes\(new PlayerPages\(\$minn, \$root\)\);/);
    const routes = (f) => [...site(`src/${f}`).matchAll(/#\[Route\(Method::(\w+), '([^']+)', policy: new Policy\(Access::(\w+)\)\)\]/g)].map((m) => `${m[1]} ${m[2]} ${m[3]}`).sort();
    assert.deepEqual(routes('Profiles.php'), [
      'Get /groddle/v1/profile SignedIn',
      'Put /groddle/v1/profile SignedIn',
      'Put /groddle/v1/profile/avatar SignedIn',
      'Put /groddle/v1/profile/home SignedIn',
      'Put /groddle/v1/profile/home-layout SignedIn',
      'Put /groddle/v1/profile/tower SignedIn',
    ]);
    // G1326: the game's Open Profile Page asks this instead of fetching the page; a REST route, so it is
    // never among PlayerPages' page routes (v0.54.0 had it there and it answered only outside /wp-json/).
    assert.deepEqual(routes('PlayerPageListing.php'), ['Get /groddle/v1/players/{id:[1-9][0-9]{0,18}}/page Public']);
    assert.match(ext, /\$rest = \[[^\]]*new PlayerPageListing\(\$minn\)[^\]]*\];[\s\S]*?\$minn->rest\(self::banGuard\(\$minn, \$rest\), \.\.\.\$rest\);/);
    assert.deepEqual(routes('PlayerPages.php'), [
      'Get /players Public',
      'Get /players/ Public',
      'Get /players/{id:\\d+}/snaps/{snap:\\d+}/{kind:picture|small|download|original} Public',
      'Get /players/{id:\\d+}/{kind:avatar|tile|home|home-small|tower-image} Public',
      'Get /players/{slug:[a-z0-9][a-z0-9.-]*} Public',
      'Get /players/{slug:[a-z0-9][a-z0-9.-]*}/ Public',
      'Get /players/{slug:[a-z0-9][a-z0-9.-]*}/snaps/{snap:\\d+} Public',
      'Get /players/{slug:[a-z0-9][a-z0-9.-]*}/snaps/{snap:\\d+}/ Public',
      'Get /players/{slug:[a-z0-9][a-z0-9.-]*}/{place:home-street|tower} Public',
      'Get /players/{slug:[a-z0-9][a-z0-9.-]*}/{place:home-street|tower}/ Public',
      'Get /players/{slug:[a-z0-9][a-z0-9.-]*}/{tab:snaps|skills|achievements|buddies} Public',
      'Get /players/{slug:[a-z0-9][a-z0-9.-]*}/{tab:snaps|skills|achievements|buddies}/ Public',
      'Get /snaps Public', // I471: the Snaps page, whose list is for signed-in players only
      'Get /snaps/ Public',
      'Post /players/{slug:[a-z0-9][a-z0-9.-]*}/buddy/ Public',
      'Post /players/{slug:[a-z0-9][a-z0-9.-]*}/groups/{gid:\\d+}/ Public',
      'Post /players/{slug:[a-z0-9][a-z0-9.-]*}/report-name/ Public',
    ]);
  });

  it('writes the caller\'s own row only, never a user from the request', () => {
    const p = site('src/Profiles.php');
    assert.match(p, /\$id = \$this->minn->reader->userId;/);
    assert.doesNotMatch(p, /json\(\)\['(?:id|user|user_id)'\]/);
    for (const m of p.matchAll(/UPDATE ' \. \$db->table\(self::TABLE\) \. '[^']*'/g)) assert.match(m[0], /WHERE user_id = \?/);
    assert.match(p, /FROM_BASE64\(\?\)/, 'blobs through text the database door takes');
  });

  it('serves pictures as their stored type (only the three HomePicture keeps) with nosniff and a versioned cache', () => {
    const pages = site('src/PlayerPages.php');
    assert.match(pages, /\$contentType = in_array\(\$row\['type'\] \?\? null, HomePicture::TYPES, true\) \? \$row\['type'\] : 'image\/png';/);
    assert.match(pages, /'Content-Type' => \$contentType,/);
    assert.match(site('src/HomePicture.php'), /public const TYPES = \['png' => 'image\/png', 'jpeg' => 'image\/jpeg', 'webp' => 'image\/webp'\];/);
    assert.match(pages, /'X-Content-Type-Options' => 'nosniff'/);
    // An hour, never immutable: a suspended player's pictures must leave caches (G744).
    assert.match(pages, /\$request->query\('v'\) === \$stamp \? 'public, max-age=' \. self::IMAGE_KEEP/);
    assert.match(pages, /public const IMAGE_KEEP = 3600;/);
    assert.doesNotMatch(pages, /immutable'/);
  });

  it('a suspended player is off the Players page, and their page and pictures answer 404 briefly cached', () => {
    const pages = site('src/PlayerPages.php');
    assert.match(pages, /\$listed \.= ' AND NOT ' \. AdminConsole::bannedSql\(\$db, 'c\.user_id'\);/);
    // The profile's rule (shown(), G1326), which every page of a profile and groddle/v1/players/<id>/page read.
    const tab = pages.slice(pages.indexOf('private function tab('), pages.indexOf('public function buddy('));
    assert.match(tab, /self::shown\(\$db, \$id, \$this->minn->reader->userId\) \?\? throw new RouteMiss\(\);/);
    const shown = pages.slice(pages.indexOf('public static function shown('), pages.indexOf('public function listing('));
    assert.match(shown, /if \(AdminConsole::banned\(\$db, \$id\) !== null\) \{\s+return null;/);
    const image = pages.slice(pages.indexOf('public function image('), pages.indexOf('private function find('));
    assert.match(image, /AdminConsole::banned\(\$db, \(int\) \$id\) !== null\) \{\s+return new Response\(404, \[[^\]]*'Cache-Control' => 'public, max-age=' \. self::MISS_KEEP/);
    assert.match(pages, /public const MISS_KEEP = 60;/);
    assert.match(site('src/Snaps.php'), /' AND NOT ' \. AdminConsole::bannedSql\(\$db, 's\.user_id'\)/, 'the Camera never offers a suspended player\'s Snap');
    // The ban covers the login (a row on it or on any of its characters), as AdminConsole::banned reads it.
    const admin = site('src/AdminConsole.php');
    const sql = admin.slice(admin.indexOf('public static function bannedSql('), admin.indexOf('public static function banLogin('));
    assert.match(sql, /COALESCE\(\(SELECT bl\.login_id FROM \{\$logins\} bl WHERE bl\.user_id = \{\$col\}\), \{\$col\}\)/);
    assert.match(sql, /bb\.user_id = \{\$login\} OR bb\.user_id IN \(SELECT bs\.user_id FROM \{\$logins\} bs WHERE bs\.login_id = \{\$login\}\)/);
  });

  it('escapes what players wrote and never shows an email or a username', () => {
    const pages = site('src/PlayerPages.php');
    assert.match(pages, /nl2br\(Html::esc\(\$about\), false\)/);
    assert.match(pages, /Html::esc\(\$name\)/);
    assert.doesNotMatch(pages, /user_email|user_login|display_name|->email\b/);
    assert.doesNotMatch(site('src/Profiles.php'), /user_email|user_login|->email\b/);
  });

  it('draws the page in the site\'s look: the header menu with the theme button, the stylesheets, the footer', () => {
    const pages = site('src/PlayerPages.php');
    assert.match(pages, /SiteNav::nav\(SiteNav::links\(\$this->minn, 0\), \$path, SiteNav::badges\(\$this->minn\)\)/);
    assert.match(pages, /Extension::head\(\)/);
    assert.match(site('src/Extension.php'), /'<script src="' \. self::keyed\('\/site\/theme\.js'\) \. '"><\/script>'/);
    assert.match(site('style.css'), /\.players-grid \{/);
  });

  it('runs no WordPress function (the engine\'s classes only)', () => {
    for (const f of ['Profiles.php', 'ProfilePng.php', 'PlayerPages.php']) {
      assert.doesNotMatch(site(`src/${f}`), /\b(?:get_option|wp_[a-z_]+|current_user_can|get_current_user_id|esc_[a-z]+|\$wpdb)\s*\(/, f);
    }
  });

  const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
  it('ProfilePng takes well formed PNGs within limits and refuses the rest; Profiles cleans text (php)', { skip: !existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)' }, () => {
    let out;
    try {
      out = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/profiles/profile-png.php'), engine, SITE_DIR], { encoding: 'utf8' }));
    } catch (err) {
      if (err.code === 'ENOENT') return; // no php here
      throw err;
    }
    assert.equal(out.avatar, 'ok:344x496:344x496:png');
    assert.equal(out['avatar data url'], 'ok:344x496:344x496:png');
    assert.equal(out.tile, 'ok:200x288:200x288:png');
    for (const k of ['jpeg data url', 'jpeg bytes', 'html']) assert.equal(out[k], 'groddle_profile_image:415', k);
    for (const k of ['not a string', 'not base64', 'bad crc', 'cut short', 'bytes after IEND']) assert.equal(out[k], 'groddle_profile_image:400', k);
    for (const k of ['too wide', 'too small']) assert.equal(out[k], 'groddle_profile_size:400', k);
    for (const k of ['unknown kind', 'home is HomePicture\'s']) assert.equal(out[k], 'groddle_profile_kind:400', k);
    assert.equal(out['too many bytes'], 'groddle_profile_too_large:413');
    if (out.gd === 'yes') assert.equal(out['a text chunk is dropped by the re-encode'], 'ok:dropped');
    assert.equal(out['about trims and keeps lines'], 'ok:Hello\nthere\n\nfriend');
    assert.equal(out['about 500'], 'ok:500');
    for (const k of ['about 501', 'about not text', 'about bad utf8']) assert.equal(out[k], 'groddle_profile_about:400', k);
    assert.equal(out.slug, 'zz-prof-a-12,bo-peep,bo-peep,x,review-glitch');
    // No .png: Kinsta's nginx answers a missing .png file itself, so PHP never saw those (2026-10-29).
    assert.equal(out['image url'], '/players/57/tile?v=1793037600');
  });

  it('HomePicture takes well formed WebP, JPEG and PNG within limits, keeps what GD writes with a phone copy, and refuses crafted files (php)', { skip: !existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)' }, () => {
    let out;
    try {
      out = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/profiles/home-picture.php'), engine, SITE_DIR], { encoding: 'utf8' }));
    } catch (err) {
      if (err.code === 'ENOENT') return; // no php here
      throw err;
    }
    if (out.gd !== 'yes') return; // the good pictures are made with GD's WebP
    const kept = out['gd writes webp'] === 'yes' ? 'image/webp' : 'image/jpeg';
    const fmt = kept.slice(6);
    for (const k of ['webp 1920', 'webp data url', 'jpeg 1920', 'png 1920', 'jpeg said to be png']) {
      assert.equal(out[k], `ok:${kept}:1920x1002:${fmt}:1920x1002:small=1080x564:${fmt}:1080x564`, k);
    }
    assert.equal(out['webp lossless (VP8L)'], `ok:${kept}:1280x668:${fmt}:1280x668:small=1080x564:${fmt}:1080x564`);
    assert.equal(out['webp 1920x1080'], `ok:${kept}:1920x1080:${fmt}:1920x1080:small=1080x608:${fmt}:1080x608`);
    assert.equal(out['png 960 (the old game)'], `ok:${kept}:960x501:${fmt}:960x501:small=none`, 'no phone copy of a picture already that small');
    assert.equal(out['exif is dropped'], 'ok:dropped');
    // Wrong magic: the bytes decide, never the data URL.
    for (const k of ['gif', 'gif data url', 'svg data url', 'html', 'riff wave']) assert.equal(out[k], 'groddle_profile_image:415', k);
    for (const k of ['not a string', 'not base64']) assert.equal(out[k], 'groddle_profile_image:400', k);
    assert.equal(out['too many bytes'], 'groddle_profile_too_large:413');
    // Dimensions from the headers.
    for (const k of ['too wide', 'too tall', 'too small']) assert.equal(out[k], 'groddle_profile_size:400', k);
    for (const k of ['vp8x canvas is not the image', 'animated flag', 'anim chunk', 'unknown chunk', 'two images', 'bytes after the riff', 'riff size lies', 'webp cut short', 'vp8 not a key frame', 'jpeg cut short', 'bytes after the jpeg', 'bytes after the png']) {
      assert.equal(out[k], 'groddle_profile_image:400', k);
    }
  });

  it('the profile page offers the phone copy by width, with the picture\'s size (no jump as it loads)', () => {
    const pages = site('src/PlayerPages.php');
    assert.match(pages, /'home-small' => \['home_small', 'home_at', 'home_type'\]/);
    assert.match(pages, /home_small IS NOT NULL AS home_has_small/);
    assert.match(pages, /\$srcset = Profiles::imageUrl\(\$id, 'home-small', \$at\) \. ' ' \. HomePicture::SMALL_W \. 'w, ' \. \$full \. " \{\$w\}w";/);
    assert.match(pages, /private const HOME_SIZES = '\(min-width: 1160px\) 1096px, \(min-width: 641px\) calc\(100vw - 64px\), calc\(100vw - 32px\)';/);
    const hp = site('src/HomePicture.php');
    assert.match(hp, /public const SMALL_W = 1080;/);
    assert.match(hp, /public const MAX_W = 1920;\n\s+public const MAX_H = 1080;/);
    assert.match(hp, /public const MAX_BYTES = \d+ \* 1024;/);
    const max = Number(/public const MAX_BYTES = (\d+) \* 1024;/.exec(hp)[1]) * 1024;
    assert.equal(HOME_MAX_BYTES, max, 'the game and the site agree on the limit');
    const p = site('src/Profiles.php');
    assert.match(p, /\$home = HomePicture::accept\(\$body\['home'\] \?\? null\);/);
    assert.match(p, /home_type = \?, home_w = \?, home_h = \?, home_small = FROM_BASE64\(\?\)/);
  });
});

describe('only characters from level 5 are public (Austin 2026-10-26)', () => {
  it('the grid lists level 5 and up; a lower page and its pictures are the owner\'s alone', { skip: skipWithoutSite }, () => {
    const prof = readFileSync(join(SITE_DIR, 'src/Profiles.php'), 'utf8');
    const pages = readFileSync(join(SITE_DIR, 'src/PlayerPages.php'), 'utf8');
    assert.match(prof, /public const LISTED_LEVEL = 5;/);
    // By the level stored beside each save (perfk: never parsed out of every save per view).
    assert.match(pages, /JOIN \{\$saves\} s ON s\.user_id = c\.user_id AND s\.level >= " \. Profiles::LISTED_LEVEL;/);
    assert.match(pages, /if \(\$facts\['level'\] < Profiles::LISTED_LEVEL && \$reader !== \$id\) \{\n\s+return null;/, 'shown(), the profile\'s rule (G1326)');
    assert.match(pages, /if \(!\$listed && \$this->minn->reader->userId !== \(int\) \$id\) \{\n\s+throw new RouteMiss\(\);/);
    assert.match(pages, /!\$listed \? 'private, no-store'/);
  });
});


describe('a profile\'s pages: skills, badges and buddies (G338, Glitch\'s /profiles/<tsid>/skills/, achievements/, friends/)', { skip: skipWithoutSite }, () => {
  const pages = () => readFileSync(join(SITE_DIR, 'src/PlayerPages.php'), 'utf8');

  it('every page of a profile goes through one door with the level rule', () => {
    const src = pages();
    // G1240: the Snaps a player made public have a tab of their own.
    assert.match(src, /private const TABS = \['' => 'Profile', 'snaps' => 'Snaps', 'skills' => 'Skills', 'achievements' => 'Badges', 'buddies' => 'Buddies'\];/);
    assert.match(src, /public function profile\(Request \$request, string \$slug\): Response\n\s+\{\n\s+return \$this->tab\(\$request, \$slug, ''\);/);
    assert.match(src, /public function subpage\(Request \$request, string \$slug, string \$tab\): Response\n\s+\{\n\s+return \$this->tab\(\$request, \$slug, \$tab\);/);
    assert.equal([...src.matchAll(/Profiles::LISTED_LEVEL && \$reader !== \$id\)/g)].length, 1, 'one level check (shown()), shared by all four pages and groddle/v1/players/<id>/page');
  });

  it('lists only buddies who are public, and never one who ignores the player or whom they ignore', () => {
    const src = pages();
    const fn = src.slice(src.indexOf('private function buddies('), src.indexOf('private function skillCatalog('));
    assert.match(fn, /JOIN ' \. \$db->table\(MultiplayerSave::TABLE\) \. ' s ON s\.user_id = b\.buddy_id AND s\.level >= ' \. Profiles::LISTED_LEVEL/);
    assert.match(fn, /MultiplayerSave::fillLevels\(\$db\);/, 'saves from before the stored level get theirs first');
    assert.match(fn, /JOIN " \. \$db->table\(Characters::TABLE\) \. ' c ON c\.user_id = b\.buddy_id/);
    assert.match(fn, /NOT EXISTS \(SELECT 1 FROM \{\$ignores\} i WHERE \(i\.user_id = b\.buddy_id AND i\.ignored_id = b\.user_id\) OR \(i\.user_id = b\.user_id AND i\.ignored_id = b\.buddy_id\)\)/);
    assert.match(fn, /WHERE b\.user_id = \?/);
    assert.doesNotMatch(fn, /user_email|user_login|display_name/);
  });

  it('shows the CC0 art the game already ships: badge pictures and skill card art', () => {
    const src = pages();
    assert.match(src, /<img src="\/assets\/badges\/' \. Html::attr\(\$badge\) \. '\.webp"/);
    assert.match(src, /"\/assets\/imagination\/cards\/\{\$art\}\.svg"/);
    assert.match(src, /Html::esc\(\$title\)/);
    assert.match(readFileSync(join(SITE_DIR, 'style.css'), 'utf8'), /\.profile-skills \{/);
  });

  const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
  it('names and pictures each skill as the game does (php against js/skill-tree.js skillTitle, js/familiar.js skillArtFor)', { skip: !existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)' }, async () => {
    let out;
    try {
      out = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/profiles/profile-pages.php'), engine, SITE_DIR, join(root, 'public')], { encoding: 'utf8' }));
    } catch (err) {
      if (err.code === 'ENOENT') return; // no php here
      throw err;
    }
    await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
    const catalog = getSkillCatalog();
    assert.ok(Object.keys(catalog).length > 100);
    for (const [id, def] of Object.entries(catalog)) {
      assert.deepEqual(out.skills[id], [skillTitle(def), `/${skillArtFor(id, CARD_ART_LAYERS)}`], id);
    }
    assert.equal(out.skills.not_a_skill_1, undefined, 'a skill the game does not know is left out');
    assert.deepEqual(out.ids, ['refining_1', 'mining_1', 'alchemy_1'], 'newest first, once each, only well formed ids');
    assert.deepEqual(out['ids not a list'], []);
  });
});

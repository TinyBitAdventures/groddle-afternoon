/**
 * The Patch Hoodie (lane devlook, Austin 2026-12-12: "a unique look for the administrator"; inventions
 * patch-hoodie): Tiny Speck's plain hoodie in the team's colour with a chest print, worn by an administrator's
 * Glitch for everyone online.
 * - team only: the site decides (groddle-afternoon-site src/PatchHoodie.php, as the Staff plaque) and tells the
 *   game in /me (patchHoodie) and the realtime ticket (hood, put on the player by the server); solo never, but
 *   the QA preview on this machine;
 * - never offered: in no catalog, store, wardrobe picker, preset, random or NPC look, and a look a player
 *   saves or sends cannot name it, so it cannot be copied;
 * - drawn over the look: the team article is plain_hoodie with the print on every frame of its front.
 * js/patch-hoodie.js, tools/patch-hoodie/build.mjs, js/avatar-compositor.js articleBase, game.js, realtime-feature.
 *
 * Run: node --test tests/patch-hoodie-devlook.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';

import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { PATCH_HOODIE, ownPatchHoodie, patchHoodieLook, remotePatchHoodie, teamPreview, withPatchHoodie } from '../public/js/patch-hoodie.js?v=1e60a1e9';
import { expandCatalog, lookKey, normalizeVectorFields, randomVectorFields, resolveLook } from '../public/js/avatar-looks.js?v=6dbb14ca';
import { articleBase } from '../public/js/avatar-compositor.js?v=ce07d837';
import { APPEARANCE_PRESETS, normalizeAppearance } from '../public/js/character-builder.js?v=d7393e58';
import { bootDataFrom } from '../public/js/online-boot.js?v=aebae3af';
import { PRINT, buildArticle, pngSize } from '../tools/patch-hoodie/build.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const catalog = expandCatalog(json('public/assets/avatar/catalog.json'));
const LOCAL = { hostname: 'groddle.localhost' };
const HOSTED = { hostname: 'groddleafternoon.com' };
const preview = (on) => ({ mode: 'solo', param: (k) => (k === 'teamlook' && on ? '1' : null) });

describe('team only: the site decides, the game draws what it is told', () => {
  it('your own Glitch: online when /me said patchHoodie; solo never, but the preview on this machine', () => {
    assert.equal(ownPatchHoodie({ mode: 'multiplayer' }, { patchHoodie: true }), true);
    assert.equal(ownPatchHoodie({ mode: 'multiplayer' }, { patchHoodie: false }), false);
    assert.equal(ownPatchHoodie({ mode: 'multiplayer' }, { staffPlaque: true, admin: true }), false, 'only its own word');
    assert.equal(ownPatchHoodie({ mode: 'multiplayer' }, undefined), false);
    assert.equal(ownPatchHoodie({ mode: 'multiplayer', param: () => '1' }, {}, LOCAL), false, 'no preview online');
    assert.equal(ownPatchHoodie(preview(false), undefined, LOCAL), false);
    assert.equal(ownPatchHoodie(preview(true), undefined, LOCAL), true);
    assert.equal(ownPatchHoodie(preview(true), undefined, HOSTED), false, 'never on the hosted game');
    assert.equal(teamPreview(preview(true), { hostname: '127.0.0.1' }), true);
  });

  it('another player\'s Glitch: only the server\'s hood on the player, never anything in their look', () => {
    assert.equal(remotePatchHoodie({ hood: true }), true);
    assert.equal(remotePatchHoodie({ hood: 'true' }), false);
    assert.equal(remotePatchHoodie({ look: { hood: true, vector: { outfit: { coat: 'patch_hoodie' } } } }), false);
    assert.equal(remotePatchHoodie(null), false);
  });

  it('the boot data carries the site\'s words only when true', () => {
    const base = { account: { urls: { api: '/wp-json/groddle/v1/', nonce: '/n' }, nonce: 'x' }, save: { version: 0, data: null } };
    assert.deepEqual([bootDataFrom({ ...base, session: { player: { id: 1 }, patchHoodie: true, team: true } }).patchHoodie, bootDataFrom({ ...base, session: { player: { id: 1 }, patchHoodie: true, team: true } }).team], [true, true]);
    const player = bootDataFrom({ ...base, session: { player: { id: 9 }, patchHoodie: 'yes', team: 1 } });
    assert.equal('patchHoodie' in player, false);
    assert.equal('team' in player, false);
  });

  it('the realtime client keeps hood from the server\'s player only; realtime-feature asks for the pack with it (source)', () => {
    const client = read('public/js/realtime-client.js');
    assert.match(client, /\.\.\.\(p\.hood === true \? \{ hood: true \} : \{\}\),/);
    const feature = read('public/js/features/realtime-feature.js');
    assert.match(feature, /const hood = remotePatchHoodie\(p\);\n {4}const pack = engine\.glitchPack\(p\.look, \{ hood, player: p\.id \}\);/);
    assert.match(feature, /engine\.glitchPack\(r\.look, \{ hood: r\.hood, player: r\.id \}\)/);
    assert.match(feature, /r\.hood = remotePatchHoodie\(p\);\n {4}r\.pack = engine\.glitchPack\(p\.look, \{ hood: r\.hood, player: p\.id \}\);/);
    const game = read('public/game.js');
    assert.match(game, /const look = madeLook\(patchHoodieLook\(resolveLook\(app\.vector, avatarCatalog\), hood\), made\);/);
    assert.match(game, /return ownPatchHoodie\(engine\);/);
    assert.match(game, /glitchPack\(look, \{ hood = false, player: of = 0 \} = \{\}\) \{/);
  });
});

describe('never offered to players, never copied', () => {
  it('in no catalog type, and no file of the wardrobe folder names it', () => {
    for (const [type, list] of Object.entries(catalog.types)) assert.ok(!list.some((i) => i.name === PATCH_HOODIE.name), type);
    assert.ok(!existsSync(join(root, 'public/assets/avatar/articles/coat/patch_hoodie.json')));
    assert.ok(!read('public/assets/avatar/catalog.json').includes('patch_hoodie'));
  });

  it('a saved or sent look naming it is cleaned to the catalog\'s', () => {
    const f = normalizeVectorFields({ outfit: { coat: 'patch_hoodie', shirt: 'tied_shoulder_top' } }, catalog);
    assert.equal(f.outfit.coat, undefined);
    const look = resolveLook({ outfit: { coat: 'patch_hoodie' } }, catalog);
    assert.notEqual(look.outfit.coat?.name, 'patch_hoodie');
    // A sent look (realtime) goes through normalizeAppearance before it is drawn.
    const app = normalizeAppearance({ vector: { outfit: { coat: 'patch_hoodie' }, path: 'team/patch_hoodie' } });
    assert.notEqual(resolveLook(app.vector, catalog).outfit.coat?.name, 'patch_hoodie');
  });

  it('no random look, preset or costume wears it', () => {
    let seed = 7;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 400; i += 1) assert.notEqual(randomVectorFields(catalog, rng).outfit?.coat, 'patch_hoodie');
    for (const [id, p] of Object.entries(APPEARANCE_PRESETS)) assert.notEqual(p.appearance?.vector?.outfit?.coat, 'patch_hoodie', id);
  });

  it('nothing outside its own files names it: no store, vendor, catalog page, wardrobe, NPC look or trade', () => {
    // data-versions.js keys every file's URL, the team article's among them (not an offer).
    const allowed = new Set(['public/js/patch-hoodie.js', 'public/assets/avatar/team/patch_hoodie.json', 'public/js/data-versions.js']);
    const hits = [];
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) { if (!['node_modules', 'streets', 'vendor'].includes(name)) walk(p); continue; }
        if (!/\.(js|json|html|mjs)$/.test(name) || st.size > 8e6) continue;
        if (readFileSync(p, 'utf8').includes('patch_hoodie')) hits.push(relative(root, p));
      }
    };
    walk(join(root, 'public'));
    assert.deepEqual(hits.filter((h) => !allowed.has(h)), []);
  });

  it('the compositor takes a team path only from team/, never another folder', () => {
    assert.equal(articleBase('coat', { name: 'patch_hoodie', path: 'team/patch_hoodie' }), 'team/patch_hoodie');
    assert.equal(articleBase('coat', { name: 'plain_hoodie' }), 'articles/coat/plain_hoodie');
    assert.equal(articleBase('coat', { name: 'x', path: '../secret' }), 'articles/coat/x');
    assert.equal(articleBase('coat', { name: 'x', path: 'team/../../x' }), 'articles/coat/x');
  });
});

describe('the look: plain hoodie, team colour, chest print', () => {
  it('withPatchHoodie swaps the coat for it and keeps the rest; the look bakes as its own', () => {
    const look = resolveLook({}, catalog);
    const worn = withPatchHoodie(look);
    assert.equal(worn.outfit.coat.name, 'patch_hoodie');
    assert.equal(worn.outfit.coat.path, 'team/patch_hoodie');
    assert.deepEqual(Object.keys(worn.outfit.coat.colors).sort(), ['color_1', 'color_2']);
    assert.deepEqual(worn.outfit.shirt, look.outfit.shirt);
    assert.notEqual(lookKey(worn), lookKey(look));
    assert.equal(patchHoodieLook(look, false), look);
    assert.equal(look.outfit.coat?.name === 'patch_hoodie', false, 'the input is not changed');
  });

  it('its colour is no colourway of any article, and more than the builder\'s one flat tint can make', () => {
    const c = PATCH_HOODIE.colors;
    assert.notEqual(c.color_1.tintColor, c.color_2.tintColor);
    for (const list of Object.values(catalog.types)) {
      for (const item of list) for (const v of item.variants || []) assert.ok(!(v.colors?.color_1?.tintColor === c.color_1.tintColor && v.colors?.color_2?.tintColor === c.color_2.tintColor), item.name);
    }
    // The builder's own pick (avatar-looks.js tintColor) sets color_1 alone, flat (contrast 0).
    assert.notEqual(c.color_1.contrast, '0');
  });

  it('the team article is plain_hoodie with the print on every frame of its front, at the star\'s place', () => {
    const base = json('public/assets/avatar/articles/coat/plain_hoodie.json');
    const team = json('public/assets/avatar/team/patch_hoodie.json');
    assert.equal(team.name, 'patch_hoodie');
    assert.deepEqual(Object.keys(team.parts), Object.keys(base.parts));
    const front = team.parts.coatClose;
    assert.equal(front.variants.length, base.parts.coatClose.variants.length);
    for (const ops of front.variants) assert.deepEqual(ops.at(-1), { s: PRINT.shape, m: [1, 0, 0, 1, PRINT.box[0], PRINT.box[1]] });
    for (const part of Object.keys(base.parts).filter((p) => p !== 'coatClose')) assert.deepEqual(team.parts[part], base.parts[part], part);
    assert.equal(team.bitmaps[String(PRINT.id)], 'team/patch-print.png');
    assert.equal(team.shapes[String(PRINT.shape)].p[0].f.t, 'b');
    // Its idle frames use the front's core variants, so the print rides on them too.
    assert.deepEqual(json('public/assets/avatar/team/patch_hoodie.idle.json'), json('public/assets/avatar/articles/coat/plain_hoodie.idle.json'));
  });

  it('the print is a file drop: the article fits whatever size the PNG is, and --check says when to rebuild', () => {
    const png = readFileSync(join(root, 'public/assets/avatar/team/patch-print.png'));
    const { w, h } = pngSize(png);
    const team = json('public/assets/avatar/team/patch_hoodie.json');
    assert.deepEqual(team.shapes[String(PRINT.shape)].p[0].f.m, [Math.round((PRINT.box[2] / w) * 1e4) / 1e4, 0, 0, Math.round((PRINT.box[3] / h) * 1e4) / 1e4, 0, 0]);
    const bigger = Buffer.from(png);
    bigger.writeUInt32BE(w * 4, 16);
    bigger.writeUInt32BE(h * 4, 20);
    const rebuilt = buildArticle(json('public/assets/avatar/articles/coat/plain_hoodie.json'), bigger);
    assert.equal(rebuilt.shapes[String(PRINT.shape)].p[0].f.m[0], Math.round((PRINT.box[2] / (w * 4)) * 1e4) / 1e4);
    const r = spawnSync(process.execPath, [join(root, 'tools/patch-hoodie/build.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });
});

// —— The site: who wears it and who is on the team, the console's switch, its refusal of a player ——
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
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
const skipDb = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site decides (src/PatchHoodie.php), on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(import.meta.dirname, 'fixtures/patch-hoodie/patch-hoodie.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_hoodie_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('worn by default by the team (an administrator and a character of their login); a player never; the team is /code\'s', () => {
    assert.deepEqual(r.byDefault, [7, 8]);
    assert.deepEqual(r.setting, { 0: null, 7: true, 8: true, 9: null });
    assert.deepEqual(r.team, { 0: false, 7: true, 8: true, 9: false });
  });

  it('taken off and put on again per character, each in the console\'s record; the team stays the team', () => {
    assert.equal(r.off.patchHoodie, false);
    assert.deepEqual(r.afterOff, [8]);
    assert.deepEqual(r.wearsAfterOff, { 7: false, 8: true });
    assert.equal(r.teamAfterOff, true, '/code does not go with the hoodie');
    assert.deepEqual(r.afterOn, [7, 8]);
    assert.deepEqual(r.actions.map((a) => [a.kind, a.player, a.detail.wear]), [['hoodie', 7, false], ['hoodie', 7, true]]);
  });

  it('refuses a player (409), nothing stored; a stranger 404', () => {
    assert.deepEqual({ refused: r.player.refused, error: r.player.error, status: r.player.status }, { refused: true, error: 'groddle_admin_not_staff', status: 409 });
    assert.equal(r.playerMeta, null);
    assert.deepEqual(r.playerAfter, []);
    assert.equal(r.nobody.status, 404);
  });

  it('only an administrator may call it: a player 403, signed out 401', () => {
    assert.equal(r.policy.method, 'Post');
    assert.equal(r.policy.access, 'Cap');
    assert.deepEqual(r.policy.caps, ['manage_options']);
    assert.deepEqual(r.gate, { 0: 'signed out (401)', 7: 'allowed', 8: 'rest_forbidden (403)', 9: 'rest_forbidden (403)' });
  });
});

describe('the site\'s answers carry it (source)', { skip: skipWithoutSite }, () => {
  const src = (f) => readFileSync(sitePath(f), 'utf8');
  it('/me the caller\'s own, the ticket its claims, the console its rows, the extension its route', () => {
    assert.match(src('src/Player.php'), /'patchHoodie' => PatchHoodie::wears\(\$this->minn->db, \$user->id\)/);
    assert.match(src('src/Player.php'), /'team' => PatchHoodie::team\(\$this->minn->db, \$user->id\)/);
    assert.match(src('src/RealtimeTicket.php'), /if \(PatchHoodie::wears\(\$this->minn->db, \$user->id\)\) \{\s*\$payload\['hood'\] = true;/);
    assert.match(src('src/AdminConsole.php'), /'patchHoodie' => isset\(\$team\[\$id\]\) \? isset\(\$hoods\[\$id\]\) : null/);
    assert.match(src('src/Extension.php'), /new PatchHoodie\(\$minn\)/);
  });

  it('the console offers it only on an administrator\'s row', async () => {
    const page = globalThis.document;
    delete globalThis.document;
    const mod = await import(join(SITE_DIR, 'console/console.js')).finally(() => { globalThis.document = page; });
    const ids = (p, o) => mod.menuFor(p, o).map((i) => i.id);
    assert.ok(!ids({ id: 9, patchHoodie: null }, { me: 1 }).includes('hoodie'));
    assert.ok(!ids({ id: 9 }, { me: 1 }).includes('hoodie'));
    assert.equal(mod.menuFor({ id: 1, name: 'Austin', admin: true, patchHoodie: true }, { me: 1 }).find((i) => i.id === 'hoodie').label, 'Take off my Patch Hoodie');
    assert.equal(mod.menuFor({ id: 2, name: 'Ada', admin: true, patchHoodie: false }, { me: 1 }).find((i) => i.id === 'hoodie').label, "Put on Ada's Patch Hoodie");
    assert.equal(mod.logWords({ kind: 'hoodie', player: { id: 1, name: 'Austin' }, detail: { wear: false }, delivery: 'stored' }), "took off Austin's Patch Hoodie");
  });
});

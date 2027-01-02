import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HAS_SITE, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs?v=00000000';
import { HAS_PHP, PHP } from './php.js?v=00000000';
import { FIREWORKS_TEXT, parseFireworks, planFireworks, runFireworksCommand } from '../public/js/admin-fireworks.js?v=a77df997';
import { newUrFeature, triggerAdminFireworks } from '../public/js/features/new-ur-feature.js?v=c597ff8b';

const skipPhp = skipWithoutSite || (!HAS_PHP && 'needs the php CLI');

function php(body, input = {}) {
  const code = `
    require ${JSON.stringify(SITE_DIR)} . '/src/AdminFireworks.php';
    use Groddle\\Minn\\AdminFireworks;
    $in = json_decode(stream_get_contents(STDIN), true);
    ${body}`;
  return JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify(input) })));
}

describe('AdminFireworks names the street it fires on (W557)', () => {
  it('reads the label from the built game, and is null for a street it does not have', { skip: skipPhp }, () => {
    const out = php(`
      require ${JSON.stringify(SITE_DIR)} . '/src/StaticRoot.php';
      require ${JSON.stringify(SITE_DIR)} . '/src/TeleportPlace.php';
      echo json_encode([AdminFireworks::labelIn($in['dir'], 'GM5NOWMODEL0001'), AdminFireworks::labelIn($in['dir'], 'nope_123')]);`, { dir: new URL('../public', import.meta.url).pathname });
    const index = JSON.parse(readFileSync(new URL('../public/assets/streets/index.json', import.meta.url), 'utf8'));
    assert.deepEqual(out, [index.streets.GM5NOWMODEL0001.label, null]);
    // The one lookup the page uses, through the folder StaticRoot really has.
    assert.match(readFileSync(sitePath('src/AdminFireworks.php'), 'utf8'), /self::labelIn\(StaticRoot::fromSite\(\$this->minn\)->dir, /);
  });
});

describe('admin /fireworks chat command (js/admin-fireworks.js)', () => {
  it('parses /fireworks and plans street vs all scopes', () => {
    assert.equal(parseFireworks('/fireworks'), '');
    assert.equal(parseFireworks('/fireworks   all'), 'all');
    assert.equal(parseFireworks('/FIREWORKS here'), 'here');
    assert.equal(parseFireworks('/tp Unnu Slight'), null);

    assert.deepEqual(planFireworks('', { streetTsid: 'GIFUNGIBHQ1243A' }), { kind: 'street', tsid: 'GIFUNGIBHQ1243A' });
    assert.deepEqual(planFireworks('here', { streetTsid: 'GIFUNGIBHQ1243A' }), { kind: 'street', tsid: 'GIFUNGIBHQ1243A' });
    assert.deepEqual(planFireworks('all', { streetTsid: '' }), { kind: 'all' });
    assert.equal(planFireworks('', { streetTsid: '' }).kind, 'error');
    assert.equal(planFireworks('nonsense', { streetTsid: 'GIFUNGIBHQ1243A' }).kind, 'error');
  });

  it('keeps /fireworks stealthy for non-admins (403 -> unknown) and fires for admins', async () => {
    let unknownCalled = 0;
    const said = [];
    const nonAdminOutcome = await runFireworksCommand('all', {
      engine: { streetTsid: 'GIFUNGIBHQ1243A' },
      baseUri: 'https://groddle.localhost/play/online/',
      nonce: '0123456789',
      fetch: async () => ({ status: 403, ok: false, headers: new Headers(), json: async () => ({ code: 'rest_forbidden' }) }),
      say: (l) => said.push(l),
      unknown: () => { unknownCalled += 1; },
    });
    assert.equal(nonAdminOutcome, 'refused');
    assert.equal(unknownCalled, 1);
    assert.equal(said.length, 0);

    const posted = [];
    const adminOutcome = await runFireworksCommand('', {
      engine: { streetTsid: 'GIFUNGIBHQ1243A' },
      baseUri: 'https://groddle.localhost/play/online/',
      nonce: '0123456789',
      fetch: async (_url, opts) => {
        if (opts.method === 'GET') return { status: 200, ok: true, headers: new Headers(), json: async () => ({ ok: true }) };
        posted.push(JSON.parse(opts.body));
        return { status: 200, ok: true, headers: new Headers(), json: async () => ({ delivery: 'live', text: 'Fireworks and sparkles are going off on Unnu Slight (17 players there).' }) };
      },
      say: (l) => said.push(l),
      unknown: () => { unknownCalled += 1; },
    });
    assert.equal(adminOutcome, 'street:live');
    assert.deepEqual(posted, [{ scope: 'street', tsid: 'GIFUNGIBHQ1243A', party: true }]);
    assert.match(said[0], /Unnu Slight/);
    for (const v of Object.values(FIREWORKS_TEXT)) assert.doesNotMatch(v, /—|–/);
  });
});

describe('site AdminFireworks.php and Console Fireworks card', { skip: skipPhp }, () => {
  const src = HAS_SITE ? readFileSync(sitePath('src/AdminFireworks.php'), 'utf8') : '';

  it('requires manage_options, calls signed fireworks service, logs action, and wires console', () => {
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/fireworks', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/fireworks', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /private const ADMIN = 'manage_options';/);
    assert.match(src, /\(new RealtimeCall\(\$this->minn\)\)->post\('fireworks', \$payload\)/);
    assert.match(src, /AdminConsole::recordAction\(\$this->minn->db, \$admin->id, 0, 'fireworks', \$detail, \$delivery\);/);
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new AdminFireworks\(\$minn\)/);
    assert.match(readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8'), /fireworks\.js\?v=" \. self::FIREWORKS_ASSET_KEY/);
  });

  it('validates bodies, maps delivery status, and writes plain text without dashes', () => {
    const out = php(`echo json_encode([
      array_map(fn ($b) => AdminFireworks::callOf($b), $in['bodies']),
      array_map(fn ($a) => AdminFireworks::deliveryOf($a), $in['answers']),
      [
        AdminFireworks::text('all', '', 'live', 34),
        AdminFireworks::text('street', 'Unnu Slight', 'live', 17),
        AdminFireworks::text('all', '', 'busy', 0),
        AdminFireworks::text('all', '', 'down', 0),
      ]
    ]);`, {
      bodies: [
        { scope: 'all' },
        { scope: 'street', tsid: 'GIFUNGIBHQ1243A', party: true },
        { scope: 'street', tsid: '../bad' },
        { scope: 'other' },
      ],
      answers: [{ status: 'sent' }, { status: 'busy' }, { status: 'refused' }, null],
    });
    assert.deepEqual(out[0], [
      { street: '', party: true },
      { street: 'GIFUNGIBHQ1243A', party: true },
      null,
      null,
    ]);
    assert.deepEqual(out[1], ['live', 'busy', 'down', 'down']);
    assert.equal(out[2][0], 'Fireworks and sparkles are going off for everyone online (34 players online).');
    assert.equal(out[2][1], 'Fireworks and sparkles are going off on Unnu Slight (17 players there).');
    for (const line of out[2]) assert.doesNotMatch(line, /—|–/);
  });

  it('formats activity log words for fireworks', async () => {
    const con = await import(pathToFileURL(sitePath('console/console.js')).href);
    assert.equal(con.fireworksLogWords({ scope: 'all', players: 34 }, 'live'), 'fired fireworks for everyone online (34 players online)');
    assert.equal(con.fireworksLogWords({ scope: 'street', street: { label: 'Unnu Slight' }, players: 12 }, 'live'), 'fired fireworks on Unnu Slight (12 players there)');
    assert.match(con.fireworksLogWords({ scope: 'all' }, 'busy'), /just gone off/);
  });
});

describe('Feat popup hold during New Ur and admin fireworks shows', () => {
  it('newUrFeature.holdFeatCards returns true while an admin fireworks show is active and clears on street exit', () => {
    const engine = { started: true, param: () => '', playSound: () => {} };
    newUrFeature.onStreetClear();
    assert.equal(newUrFeature.holdFeatCards(engine), null);
    assert.equal(triggerAdminFireworks(engine, { id: 'fw-0123456789abcdef', party: true }), true);
    assert.equal(triggerAdminFireworks(engine, { id: 'fw-0123456789abcdef', party: true }), false, 'dedupes same id');
    assert.equal(newUrFeature.holdFeatCards(engine), true);
    newUrFeature.onStreetClear();
    assert.equal(newUrFeature.holdFeatCards(engine), null);
  });

  it('solo-feats-feature defers msg:feat_ended toast while featCardsHeld() is true', () => {
    const src = readFileSync(new URL('../public/js/features/solo-feats-feature.js', import.meta.url), 'utf8');
    assert.match(src, /if \(engine\.featCardsHeld\?\.\(\)\) \{\s*s\.heldEnded = line;/);
    assert.match(src, /if \(mp\?\.heldEnded\) \{/);
  });
});

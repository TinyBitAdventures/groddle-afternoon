/**
 * Supporting Groddle with Stripe (Austin 2026-12-05: "players that want to support Groddle directly ... donate one
 * time and also recurring support ... On Console I should be able to add Stripe test key pairs"), and live mode
 * (Austin 2026-12-07: "I want live keys wired in this release").
 *
 * groddle-afternoon-site: src/StripeKeys.php (a test set and a live set of keys and the active mode, a key of the
 * other mode refused, live refused until its three keys are saved, secrets sealed at rest), src/StripeApi.php
 * (the few Stripe calls, through an injected client), src/Supports.php (amounts, Checkout params, the records and the
 * settling), src/StripeWebhook.php (the signed webhook, idempotent by event id), src/DonatePages.php (/contribute/
 * support/: the chooser, Checkout, thanks, cancelled, Manage support), src/AdminStripe.php + console/stripe.js (the
 * console's Stripe panel), src/Contribute.php (Support opens the chooser while keys are ready and the switch is on).
 *
 * Austin 2026-12-06: the console's switch (off by default; the chooser, Checkout, thanks and cancelled are the site's
 * 404 until keys are ready AND it is on; the webhook and Manage support keep working), and our own two emails
 * (src/PlayerMail.php supportThanks / supportStopped, sent by Supports once per support, to the address given to
 * Stripe or the account's own, never logged).
 *
 * Austin 2026-12-06 too: support gives nothing back, so no supporter is ever named (no naming box in the chooser, a
 * form's old "named" ignored and stored as 0, no "named" in Stripe's metadata, no names on the Contribute page even
 * for a row that holds named 1, and a ledger source of "Stripe (one time)" or "Stripe (monthly)" only).
 *
 * The pure parts run through php -r; the whole flow runs against a throwaway MariaDB database with Stripe answered
 * by Minn's Http\Fake (tests/fixtures/stripe/stripe-support.php): nothing here reaches the network.
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/stripe-support.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const site = (rel) => (HAS_SITE ? readFileSync(join(SITE_DIR, rel), 'utf8') : '');
const skipPure = (!HAS_SITE && 'no site repo') || phpSkip();

// Made-up keys, put together here so no key-shaped literal sits in the file.
const PK = `pk${'_test_'}${'P'.repeat(24)}`;
const SK = `sk${'_test_'}${'S'.repeat(20)}k4242`;
const RK = `rk${'_test_'}${'R'.repeat(24)}`;
const WH = `whsec${'_'}${'W'.repeat(24)}w9999`;
const LIVE = [`sk${'_live_'}${'L'.repeat(24)}`, `pk${'_live_'}${'L'.repeat(24)}`, `rk${'_live_'}${'L'.repeat(24)}`];
// A live set (Austin 2026-12-07): publishable, secret, webhook signing secret.
const LPK = `pk${'_live_'}${'M'.repeat(24)}`;
const LSK = `sk${'_live_'}${'N'.repeat(20)}n7777`;
const LWH = `whsec${'_'}${'Z'.repeat(24)}z5555`;

/** Runs the site's Stripe classes under plain PHP (no engine, no database) on one op. */
function php(op, args = []) {
  const code = `
    spl_autoload_register(function ($c) { $p = 'Groddle\\\\Minn\\\\'; if (str_starts_with($c, $p) && is_file($f = ${JSON.stringify(SITE_DIR)} . '/src/' . substr($c, strlen($p)) . '.php')) require $f; });
    require ${JSON.stringify(join(engineDir(), 'src/Minn/Autoloader.php'))}; Minn\\Autoloader::register();
    use Groddle\\Minn\\{StripeKeys, StripeWebhook, Supports, DonatePages, StripeApi, AdminStripe, PlayerMail, SiteMail};
    $in = json_decode(stream_get_contents(STDIN), true);
    $a = $in['args'];
    $out = match ($in['op']) {
      'key' => array_map(fn ($p) => StripeKeys::checkKey($p[0], $p[1], $p[2] ?? 'test'), $a),
      'save' => StripeKeys::checkSave($a[0], $a[1], $a[2] ?? 'test'),
      'modes' => (function () use ($a) {
        [$material, $tk, $lk] = $a;
        $k = StripeKeys::fromArray([], $material);
        $s1 = $k->saved(['publishable' => $tk[0], 'secret' => $tk[1], 'webhook' => $tk[2]], 1765000000, 'test');
        $k1 = StripeKeys::fromArray($s1, $material);
        $s2 = $k1->saved(['publishable' => $lk[0], 'secret' => $lk[1]], 1765000100, 'live');
        $k2 = StripeKeys::fromArray($s2, $material);
        $refused = $k2->withMode('live');
        $s3 = $k2->saved(['webhook' => $lk[2]], 1765000200, 'live');
        $k3 = StripeKeys::fromArray($s3, $material);
        $s4 = $k3->withMode('live');
        $k4 = StripeKeys::fromArray($s4, $material);
        $swapped = $s4;
        [$swapped['secret'], $swapped['live']['secret']] = [$s4['live']['secret'], $s4['secret']];
        $k5 = StripeKeys::fromArray($swapped, $material);
        return ['mode0' => $k1->mode(), 'missing0' => $k1->missing('live'), 'refused' => $refused, 'missing1' => $k2->missing('live'), 'mode1' => $k3->mode(),
          'mode2' => $k4->mode(), 'ready' => [$k4->ready('test'), $k4->ready('live'), $k4->ready()], 'active' => [$k4->publishable(), $k4->secret() === $lk[1], $k4->webhookSecret() === $lk[2]],
          'test' => [$k4->publishable('test'), $k4->secret('test') === $tk[1], $k4->webhookSecret('test') === $tk[2]], 'view' => $k4->view(),
          'stored' => $s4, 'swappedOpens' => [$k5->secret('test'), $k5->secret('live')], 'backToTest' => StripeKeys::fromArray($k4->withMode('test'), $material)->mode(),
          'testSetCarriesOver' => StripeKeys::fromArray(['publishable' => $tk[0], 'secret' => 'plain:' . $tk[1]], '')->ready('test')];
      })(),
      'claimed' => array_map(fn ($b) => StripeWebhook::claimedMode($b), $a),
      'sameMode' => array_map(fn ($p) => [Supports::sameMode($p[0], $p[1]), Supports::liveOf($p[0], $p[1])], $a),
      'mask' => array_map(fn ($k) => StripeKeys::mask($k), $a),
      'seal' => (function () use ($a) {
        $k = StripeKeys::fromArray([], $a[0]);
        $s = $k->seal('secret', $a[1]);
        $other = StripeKeys::fromArray([], $a[0] . 'x');
        [$tag, $b64] = explode(':', $s, 2); $raw = base64_decode($b64); $raw[strlen($raw) - 1] = chr(ord($raw[strlen($raw) - 1]) ^ 1); $flip = $tag . ':' . base64_encode($raw);
        $none = StripeKeys::fromArray([], '');
        return ['sealed' => $s, 'opens' => $k->open('secret', $s), 'asWebhook' => $k->open('webhook', $s), 'otherKey' => $other->open('secret', $s), 'tampered' => $k->open('secret', $flip),
          'twice' => $k->seal('secret', $a[1]) !== $s, 'plain' => $none->seal('secret', $a[1]), 'plainOpens' => $none->open('secret', $none->seal('secret', $a[1])), 'sealing' => [$k->sealing(), $none->sealing()]];
      })(),
      'view' => (function () use ($a) {
        $k = StripeKeys::fromArray([], $a[0]);
        $stored = $k->saved(['publishable' => $a[1], 'secret' => $a[2], 'webhook' => $a[3]], 1765000000);
        $k2 = StripeKeys::fromArray($stored, $a[0]);
        return ['stored' => $stored, 'view' => $k2->view(), 'ready' => $k2->ready(), 'secret' => $k2->secret() === $a[2], 'webhook' => $k2->webhookSecret() === $a[3],
          'otherSite' => StripeKeys::fromArray($stored, $a[0] . 'other')->view()];
      })(),
      'verify' => array_map(fn ($p) => StripeWebhook::verify($p[0], $p[1], $p[2], $p[3]), $a),
      'sign' => StripeWebhook::sign($a[0], $a[1], $a[2]),
      'choice' => array_map(fn ($f) => Supports::choice($f), $a),
      'dollars' => array_map(fn ($d) => Supports::dollars($d), $a),
      'params' => Supports::checkoutParams(...$a),
      'gift' => array_map(fn ($k) => Supports::giftSource($k), $a),
      'origin' => array_map(fn ($p) => DonatePages::sameOrigin(...$p), $a),
      'portal' => array_map(fn ($u) => DonatePages::portalLogin($u), $a),
      'scrub' => array_map(fn ($m) => StripeApi::scrub($m), $a),
      'invoice' => array_map(fn ($i) => [Supports::invoiceSubscription($i), Supports::invoiceSupportId($i)], $a),
      'dashboard' => array_map(fn ($r) => Supports::dashboardUrl($r), $a),
      'body' => DonatePages::chooserBody($a[0]),
      'thanks' => array_map(fn ($p) => DonatePages::thanksBody($p[0], $p[1], 'n0nce00000'), $a),
      'words' => AdminStripe::listWords($a),
      'mail' => array_map(fn ($p) => $p[0] === 'stopped' ? PlayerMail::supportStopped(...array_slice($p, 1)) : PlayerMail::supportThanks(...array_slice($p, 1)), $a),
      'closed' => DonatePages::chooserBody($a[0]),
      'failureLine' => array_map(fn ($p) => Supports::failureLine(...$p), $a),
      'compose' => array_map(fn ($p) => SiteMail::compose(...$p), $a),
      'termsText' => DonatePages::termsText(),
      'receiptRef' => array_map(fn ($r) => Supports::receiptRef($r), $a),
      'receiptUrl' => array_map(fn ($d) => Supports::receiptUrl($d), $a),
      'paid' => array_map(fn ($p) => DonatePages::paymentWords($p), $a),
      'consts' => ['once' => [Supports::ONCE_PRESETS, Supports::ONCE_MIN, Supports::ONCE_MAX], 'month' => [Supports::MONTH_PRESETS, Supports::MONTH_MIN, Supports::MONTH_MAX], 'tolerance' => StripeWebhook::TOLERANCE, 'live' => StripeKeys::LIVE, 'test' => StripeKeys::TEST, 'copy' => DonatePages::COPY],
    };
    echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);`;
  return JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify({ op, args }) })));
}

function engineDir() {
  return process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
}

describe('the Stripe keys (StripeKeys): a test set and a live set, a secret never shown again, sealed at rest', { skip: skipPure || (!existsSync(join(engineDir(), 'src/Minn/Autoloader.php')) && 'Minn Engine not found') }, () => {
  it('refuses live keys in every test box, saying where they go', () => {
    const live = php('consts').live;
    assert.equal(live, 'That is a live key: paste it in the Live keys boxes.');
    const r = php('key', [['publishable', LIVE[1]], ['secret', LIVE[0]], ['secret', LIVE[2]], ['webhook', LIVE[0]]]);
    for (const x of r) assert.deepEqual(x, { error: live });
  });

  it('takes test keys for their own box and says which box a key belongs in', () => {
    assert.deepEqual(php('key', [['publishable', ` ${PK} `], ['secret', SK], ['secret', RK], ['webhook', WH]]), [PK, SK, RK, WH]);
    const [swapped, wrongBox, junk, short] = php('key', [['publishable', SK], ['secret', PK], ['webhook', 'hello'], ['secret', `sk${'_test_'}short`]]);
    assert.match(swapped.error, /looks like a secret key, in the wrong box\. The publishable key starts pk_test_/);
    assert.match(wrongBox.error, /looks like a publishable key, in the wrong box\. The secret key starts sk_test_/);
    assert.match(junk.error, /not a Stripe test key\. The webhook signing secret starts whsec_/);
    assert.ok(short.error);
  });

  it('a save needs the pair the first time; a blank box keeps the saved key', () => {
    assert.match(php('save', [{ publishable: PK }, {}]), /Add a secret key \(sk_test_\.\.\.\) too/);
    assert.match(php('save', [{}, {}]), /Paste a key/);
    assert.deepEqual(php('save', [{ publishable: PK, secret: SK, webhook: '' }, {}]), { publishable: PK, secret: SK });
    assert.deepEqual(php('save', [{ webhook: WH }, { publishable: true, secret: true }]), { webhook: WH });
    assert.equal(php('save', [{ webhook: WH, secret: LIVE[0] }, { publishable: true, secret: true }]), php('consts').live);
  });

  it('masks a key to its prefix and last four', () => {
    assert.deepEqual(php('mask', [SK, PK, WH, RK]), ['sk_test_…4242', 'pk_test_…PPPP', 'whsec_…9999', 'rk_test_…RRRR']);
  });

  it('seals a secret so another site key, the other field or a flipped byte cannot open it; plain only without a site key', () => {
    const material = 'a site secret for the test '.repeat(3);
    const r = php('seal', [material, SK]);
    assert.match(r.sealed, /^(box1|gcm1):[A-Za-z0-9+/=]+$/);
    assert.ok(!r.sealed.includes(SK.slice(8)));
    assert.equal(r.opens, SK);
    assert.equal(r.asWebhook, null, 'the field is bound in');
    assert.equal(r.otherKey, null);
    assert.equal(r.tampered, null);
    assert.equal(r.twice, true, 'a fresh nonce each time');
    assert.equal(r.plain, `plain:${SK}`);
    assert.equal(r.plainOpens, SK);
    assert.deepEqual(r.sealing, [true, false]);
  });

  it('the console\'s view never holds a secret: masks, times, sealed, and whether they still open', () => {
    const material = 'a site secret for the test '.repeat(3);
    const r = php('view', [material, PK, SK, WH]);
    const text = JSON.stringify(r.view);
    assert.ok(!text.includes(SK) && !text.includes(SK.slice(8, 28)) && !text.includes(WH) && !text.includes(WH.slice(6, 26)));
    const { sets, liveMissing, ...top } = r.view;
    assert.deepEqual(top, { ready: true, mode: 'test', publishable: 'pk_test_…PPPP', secret: 'sk_test_…4242', webhook: 'whsec_…9999', setAt: 1765000000, webhookSetAt: 1765000000, sealed: true, sealing: true, opens: true, missing: [] });
    assert.deepEqual(sets.test, top, 'the active set is the test set');
    assert.deepEqual([sets.live.publishable, sets.live.secret, sets.live.webhook, sets.live.ready], [null, null, null, false]);
    assert.deepEqual(liveMissing, ['publishable', 'secret', 'webhook']);
    assert.ok(!JSON.stringify(r.stored).includes(SK.slice(8, 28)), 'the stored option holds no secret in the clear');
    assert.equal(r.secret, true);
    assert.equal(r.webhook, true);
    assert.equal(r.otherSite.opens, false, 'a changed wp-config key says the keys must be added again');
    assert.equal(r.otherSite.ready, false);
  });
});

describe('live mode (Austin 2026-12-07: "I want live keys wired in this release"): the mode, the two sets, per-mode events', { skip: skipPure || (!existsSync(join(engineDir(), 'src/Minn/Autoloader.php')) && 'Minn Engine not found') }, () => {
  it('a key whose prefix is not its set\'s mode is refused: live keys in the test boxes, test keys in the live boxes', () => {
    const { live, test } = php('consts');
    assert.equal(test, 'That is a test key: paste it in the Test keys boxes.');
    assert.deepEqual(php('key', [['publishable', LPK, 'live'], ['secret', LSK, 'live'], ['secret', LIVE[2], 'live'], ['webhook', LWH, 'live']]), [LPK, LSK, LIVE[2], LWH]);
    for (const x of php('key', [['publishable', PK, 'live'], ['secret', SK, 'live'], ['secret', RK, 'live']])) assert.deepEqual(x, { error: test });
    for (const x of php('key', [['publishable', LPK, 'test'], ['secret', LSK, 'test']])) assert.deepEqual(x, { error: live });
    const [swapped] = php('key', [['publishable', LSK, 'live']]);
    assert.match(swapped.error, /looks like a secret key, in the wrong box\. The publishable key starts pk_live_/);
    assert.equal(php('save', [{ publishable: LPK, secret: SK }, {}, 'live']), test, 'a save with one key of the other mode writes nothing');
    assert.match(php('save', [{ publishable: LPK }, {}, 'live']), /Add a secret key \(sk_live_\.\.\.\) too/);
    assert.deepEqual(php('save', [{ webhook: LWH }, { publishable: true, secret: true }, 'live']), { webhook: LWH });
  });

  it('mode selection: test by default; live refused until its publishable key, secret key and webhook secret are saved; the sets stay apart', () => {
    const r = php('modes', ['a site secret for the test '.repeat(3), [PK, SK, WH], [LPK, LSK, LWH]]);
    assert.equal(r.mode0, 'test');
    assert.deepEqual(r.missing0, ['publishable', 'secret', 'webhook']);
    assert.equal(r.refused, 'Live mode needs the live webhook signing secret saved first.', 'names what is missing');
    assert.deepEqual(r.missing1, ['webhook']);
    assert.equal(r.mode1, 'test', 'saving live keys does not switch the mode');
    assert.equal(r.mode2, 'live');
    assert.deepEqual(r.ready, [true, true, true]);
    assert.deepEqual(r.active, [LPK, true, true], 'the active set is the live one');
    assert.deepEqual(r.test, [PK, true, true], 'the test set is kept beside it');
    assert.equal(r.view.mode, 'live');
    assert.equal(r.view.publishable, 'pk_live_…MMMM');
    assert.equal(r.view.secret, 'sk_live_…7777');
    assert.equal(r.view.sets.test.secret, 'sk_test_…4242');
    assert.deepEqual(r.view.liveMissing, []);
    const text = JSON.stringify([r.view, r.stored]);
    for (const secret of [LSK.slice(8, 28), LWH.slice(6, 26), SK.slice(8, 28)]) assert.ok(!text.includes(secret), 'no secret in the view or the option');
    assert.equal(r.stored.mode, 'live');
    assert.ok(r.stored.live && r.stored.publishable === PK, 'the test set stays at the top level, the live set under "live"');
    assert.deepEqual(r.swappedOpens, ['', ''], 'a sealed test secret and a sealed live secret can\'t be swapped');
    assert.equal(r.backToTest, 'test');
    assert.equal(r.testSetCarriesOver, true, 'a test set saved before live mode existed still reads');
  });

  it('the webhook picks the signing secret by the mode the event claims; an object of the other mode is not a row\'s', () => {
    assert.deepEqual(php('claimed', ['{"livemode":true}', '{"livemode":false}', '{}', 'nope', '{"livemode":"true"}']), ['live', 'test', 'test', 'test', 'test']);
    assert.deepEqual(php('sameMode', [[{ livemode: true }, { livemode: 1 }], [{ livemode: false }, { livemode: 1 }], [{}, { livemode: 1 }], [{ livemode: true }, { livemode: 0 }], [{}, {}]]),
      [[true, true], [false, false], [true, true], [false, true], [true, false]]);
    const hook = site('src/StripeWebhook.php');
    assert.match(hook, /\$secret = \$keys->webhookSecret\(\$mode\);/);
    assert.ok(!/ignored live/.test(site('src/Supports.php')), 'live events are no longer ignored');
  });

  it('the copy no longer claims test only, and the chooser\'s test card line shows only in test mode', () => {
    for (const f of ['src/StripeKeys.php', 'src/AdminStripe.php', 'src/DonatePages.php', 'src/StripeWebhook.php', 'src/Supports.php', 'console/stripe.js', 'readme.md']) {
      assert.ok(!/TEST MODE|test keys only|Test keys only|not accepted yet/.test(site(f)), f);
    }
    assert.match(site('src/DonatePages.php'), /'test' => !\$closed && \$this->keys\(\)->mode\(\) === 'test',/);
  });
});

describe('the webhook signature (StripeWebhook::verify)', { skip: skipPure }, () => {
  const now = 1765000000;
  const body = JSON.stringify({ id: 'evt_test123456', type: 'checkout.session.completed', livemode: false, data: { object: { id: 'cs_test_abcdefghijkl' } } });
  let good;
  before(() => { good = php('sign', [body, WH, now]); });

  it('is Stripe\'s scheme: HMAC-SHA256 of "<t>.<body>" with the whole whsec_ string', async () => {
    const { createHmac } = await import('node:crypto');
    assert.equal(good, `t=${now},v1=${createHmac('sha256', WH).update(`${now}.${body}`).digest('hex')}`);
  });

  it('accepts a good signature, any matching v1 among several, within five minutes either way', () => {
    assert.equal(php('consts').tolerance, 300);
    const v1 = good.split('v1=')[1];
    const [a, b, c, d] = php('verify', [
      [body, good, WH, now],
      [body, `t=${now},v1=${'0'.repeat(64)},v1=${v1},v0=abc`, WH, now],
      [body, good, WH, now + 300],
      [body, good, WH, now - 299],
    ]);
    for (const x of [a, b, c, d]) assert.equal(x.id, 'evt_test123456');
  });

  it('refuses a bad, a missing, a stale and a tampered signature, and a body that is no event', () => {
    const bad = php('sign', [body, `${WH}x`, now]);
    const notEvent = JSON.stringify({ hello: 'world' });
    assert.deepEqual(php('verify', [
      [body, bad, WH, now],
      [body, '', WH, now],
      [body, `t=${now}`, WH, now],
      [body, good, WH, now + 301],
      [body, good, WH, now - 3600],
      [body.replace('cs_test_abcdefghijkl', 'cs_test_zzzzzzzzzzzz'), good, WH, now],
      [notEvent, php('sign', [notEvent, WH, now]), WH, now],
      [body, good, '', now],
    ]), ['bad signature', 'no signature', 'no signature', 'stale', 'stale', 'bad signature', 'bad body', 'no signature']);
  });
});

describe('amounts and Checkout params (Supports): checked on the server, never a price from the browser', { skip: skipPure }, () => {
  it('presets and ranges', () => {
    const c = php('consts');
    assert.deepEqual(c.once, [[500, 1000, 2500], 200, 50000]);
    assert.deepEqual(c.month, [[300, 500, 1000], 200, 10000]);
  });

  it('reads dollars as typed', () => {
    assert.deepEqual(php('dollars', ['5', '$7.50', '12.5', '1,000', ' 3 ', '0.5']), [500, 750, 1250, 100000, 300, 50]);
    for (const bad of ['', 'five', '1.005', '-3', '1e3', '$', '9999999']) assert.equal(php('dollars', [bad])[0], null, bad);
  });

  it('takes a preset or a custom amount in range; an old form\'s "named" is ignored, never refused (Austin 2026-12-06: support names no one)', () => {
    const r = php('choice', [
      { kind: 'once', amount: '1000' },
      { kind: 'month', amount: 'custom', custom: '7.50', named: '1' },
      { kind: 'once', amount: '2500', named: '1' },
      { kind: 'once', amount: '777' },
      { kind: 'once', amount: '300' },
      { kind: 'month', amount: '2500' },
      { kind: 'once', amount: 'custom', custom: '1.99' },
      { kind: 'once', amount: 'custom', custom: '500.01' },
      { kind: 'month', amount: 'custom', custom: '100.01' },
      { kind: 'month', amount: 'custom', custom: 'lots' },
      { kind: 'yearly', amount: '500' },
      { amount: '500', cents: 1, unit_amount: 1 },
    ]);
    assert.deepEqual(r.slice(0, 3), [{ kind: 'once', cents: 1000 }, { kind: 'month', cents: 750 }, { kind: 'once', cents: 2500 }]);
    assert.deepEqual(r.slice(3), ['Choose an amount.', 'Choose an amount.', 'Choose an amount.', 'Choose an amount from $2 to $500.', 'Choose an amount from $2 to $500.', 'Choose an amount from $2 to $100 a month.',
      'Type an amount in dollars, like 15 or 7.50.', 'Choose one time or monthly.', 'Choose one time or monthly.']);
  });

  it('builds price_data in USD (recurring monthly), the site\'s success and cancel pages, and the support id everywhere', () => {
    const once = php('params', [{ kind: 'once', cents: 1000 }, 7, 'https://groddle.test/']);
    assert.deepEqual(once, {
      mode: 'payment',
      line_items: [{ price_data: { currency: 'usd', unit_amount: 1000, product_data: { name: 'Support Groddle Afternoon (one time)' } }, quantity: 1 }],
      success_url: 'https://groddle.test/contribute/support/thanks/?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://groddle.test/contribute/support/cancelled/',
      metadata: { groddle: '1', support_id: '7', user_id: '0' },
      submit_type: 'pay',
      payment_intent_data: { metadata: { groddle: '1', support_id: '7', user_id: '0' } },
    });
    const month = php('params', [{ kind: 'month', cents: 500 }, 8, 'https://groddle.test', 42, 'p@groddle.test', '']);
    assert.equal(month.mode, 'subscription');
    assert.deepEqual(month.line_items[0].price_data.recurring, { interval: 'month' });
    assert.equal(month.line_items[0].price_data.product_data.name, 'Support Groddle Afternoon (monthly)');
    assert.deepEqual(month.subscription_data, { metadata: { groddle: '1', support_id: '8', user_id: '42' } });
    assert.equal(month.client_reference_id, '42');
    assert.equal(month.customer_email, 'p@groddle.test');
    assert.ok(!('submit_type' in month) && !('customer_creation' in month));
    const again = php('params', [{ kind: 'once', cents: 500 }, 9, 'https://groddle.test', 42, 'p@groddle.test', 'cus_abc123']);
    assert.equal(again.customer, 'cus_abc123', 'a known customer is reused');
    assert.ok(!('customer_email' in again));
    assert.equal(php('params', [{ kind: 'once', cents: 500 }, 9, 'https://groddle.test', 42, 'p@groddle.test', '']).customer_creation, 'always');
  });

  it('an invoice\'s subscription and our support id, in the API\'s older and newer shapes', () => {
    assert.deepEqual(php('invoice', [
      { id: 'in_1', subscription: 'sub_older1' },
      { id: 'in_2', parent: { subscription_details: { subscription: 'sub_newer1', metadata: { support_id: '12' } } } },
      { id: 'in_3', subscription_details: { metadata: { support_id: '13' } }, subscription: { id: 'sub_object1' } },
      { id: 'in_4' },
    ]), [['sub_older1', 0], ['sub_newer1', 12], ['sub_object1', 13], ['', 0]]);
  });

  it('a payment as a ledger gift says where it came from and never who (Austin 2026-12-06: support names no one)', () => {
    assert.deepEqual(php('gift', ['once', 'month']), ['Stripe (one time)', 'Stripe (monthly)']);
    const src = site('src/Supports.php');
    assert.match(src, /public static function giftSource\(string \$kind\): string\n    \{\n        return \$kind === 'month' \? 'Stripe \(monthly\)' : 'Stripe \(one time\)';\n    \}/, 'the source is the kind alone: no name goes in');
    assert.ok(!/namedSupporters|, from ' \. \$name/.test(src), 'nothing reads supporters\' names for the page or the ledger');
  });

  it('links a support to the test dashboard', () => {
    assert.deepEqual(php('dashboard', [{ subscription_id: 'sub_1', payment_intent: 'pi_1' }, { payment_intent: 'pi_2' }, { customer_id: 'cus_3' }, { livemode: 1, payment_intent: 'pi_4' }, {}, { payment_intent: 'pi_<x>' }]),
      ['https://dashboard.stripe.com/test/subscriptions/sub_1', 'https://dashboard.stripe.com/test/payments/pi_2', 'https://dashboard.stripe.com/test/customers/cus_3', 'https://dashboard.stripe.com/payments/pi_4', null, null]);
  });
});

describe('the pages\' checks and words (DonatePages)', { skip: skipPure }, () => {
  it('a visitor\'s form must come from this site', () => {
    assert.deepEqual(php('origin', [
      ['https://groddle.test', null, 'groddle.test'],
      [null, 'https://groddle.test/contribute/support/', 'groddle.test'],
      ['https://evil.test', 'https://groddle.test/', 'groddle.test'],
      [null, null, 'groddle.test'],
      ['null', 'https://groddle.test/x', 'groddle.test'],
      ['https://groddle.test.evil.test', null, 'groddle.test'],
      ['https://localhost:8443', null, 'localhost:8443'],
    ]), [true, true, false, false, true, false, true]);
  });

  it('only Stripe\'s portal login link is shown to supporters', () => {
    assert.deepEqual(php('portal', ['https://billing.stripe.com/p/login/test_abc123', ' https://billing.stripe.com/p/login/abc123 ', 'https://evil.test/p/login/abc', 'javascript:alert(1)', '']),
      ['https://billing.stripe.com/p/login/test_abc123', 'https://billing.stripe.com/p/login/abc123', '', '', '']);
  });

  it('cuts a whole key in a Stripe message down to its mask', () => {
    assert.deepEqual(php('scrub', [`Invalid API Key provided: ${SK}`, `No such webhook ${WH}`, 'Fine words']), ['Invalid API Key provided: sk_test_…4242', 'No such webhook whsec_…9999', 'Fine words']);
  });

  it('house style: plain words, no em-dashes, support never a donation or gift, tax only to say it is not deductible, the test card while in test mode', () => {
    const copy = php('consts').copy;
    for (const [k, v] of Object.entries(copy)) {
      assert.ok(!/—/.test(v), `${k} has an em-dash`);
      assert.ok(!/donat|donor|gift|\bgave\b|\bgive\b/i.test(v), `${k} reads as a donation or gift`);
      if (k !== 'terms') assert.ok(!/tax/i.test(v), `${k} mentions tax`);
    }
    // Austin 2026-12-06: Anchor Development LLC is a for-profit S corp in PA. Support is voluntary, buys nothing in the game.
    assert.equal(copy.terms, 'Support is voluntary and isn\'t tax-deductible. It doesn\'t buy anything in the game.');
    assert.equal(copy.company, 'Groddle Afternoon is a project of Anchor Development LLC.');
    assert.match(copy.test, /4242 4242 4242 4242/);
    assert.match(copy.stripe, /card details never reach this site/);
  });

  it('the chooser: two forms posting a choice (never a price), the nonce only for a signed-in player, no naming option for anyone', () => {
    const anon = php('body', [{ signedIn: false, nonce: '', mine: [], sponsors: 'https://github.com/sponsors/x', portalLogin: '', test: true }]);
    assert.equal((anon.match(/<form class="donate-card" method="post" action="\/contribute\/support\/checkout\/"/g) || []).length, 2);
    assert.ok(!/_wpnonce/.test(anon));
    assert.ok(!/name="(price|cents|unit_amount)"/.test(anon));
    assert.deepEqual([...anon.matchAll(/name="amount" value="(\w+)"/g)].map((m) => m[1]), ['500', '1000', '2500', 'custom', '300', '500', '1000', 'custom']);
    assert.match(anon, /GitHub Sponsors<\/a>/);
    assert.match(anon, /reply to the receipt or write to us/);
    assert.match(anon, /<p class="donate-terms" data-donate-terms>Support is voluntary and isn&#039;t tax-deductible\. It doesn&#039;t buy anything in the game\. Groddle Afternoon is a project of Anchor Development LLC\.<\/p>/);
    const player = php('body', [{ signedIn: true, nonce: 'abcdef0123', manageable: true, mine: [{ id: 3, kind: 'month', cents: 500, status: 'active', cancel_at_end: 0, named: 1, created_at: '2026-12-05 10:00:00' }], sponsors: '', portalLogin: '', test: true }]);
    assert.equal((player.match(/name="_wpnonce" value="abcdef0123"/g) || []).length, 3, 'both choices and Manage support');
    assert.match(player, /\$5 a month, active, from 5 Dec 2026<\/li>/, 'a row from before 2026-12-06 with named 1 gets no tag');
    // Austin 2026-12-06: support gives nothing back, so nothing on the page offers to name anyone.
    for (const page of [anon, player]) {
      assert.ok(!/name="named"|donate-named|donate-tag|Contribute page as a supporter|character named|be named|name me/i.test(page), 'no naming option');
    }
    const copy = php('consts').copy;
    assert.ok(!('named' in copy) && !('namedOut' in copy) && !('thanksNamed' in copy));
    for (const [k, v] of Object.entries(copy)) assert.ok(!/\bnamed?\b.*(contribute|supporter)|character'?s name/i.test(v), `${k} offers naming`);
    assert.match(player, /action="\/contribute\/support\/manage\/"/);
  });

  it('switched off, a supporter with something to manage sees Your support alone: no forms, no test note', () => {
    const closed = php('closed', [{ signedIn: true, nonce: 'abcdef0123', manageable: true, closed: true, test: false, mine: [{ id: 3, kind: 'month', cents: 500, status: 'active', cancel_at_end: 0, named: 0, created_at: '2026-12-05 10:00:00' }], sponsors: '', portalLogin: '' }]);
    assert.ok(!/donate-card/.test(closed));
    assert.ok(!/Test mode/.test(closed));
    assert.match(closed, /data-donate-closed>The site isn&#039;t taking new support right now\. You can still manage the monthly support you have\.</);
    assert.match(closed, /action="\/contribute\/support\/manage\/"/);
  });

  it('a payment in words: the day it came in and the amount', () => {
    assert.deepEqual(php('paid', [{ cents: 500, paid_at: '2026-12-06 14:02:00' }, { cents: 750, paid_at: '2027-01-06 00:10:00' }, { cents: 2500, paid_at: 'nonsense' }]),
      ['6 Dec 2026, $5', '6 Jan 2027, $7.50', '$25']);
  });

  it('which Stripe call holds a payment\'s receipt: an invoice for a month, a payment_intent for one time, none for anything else', () => {
    assert.deepEqual(php('receiptRef', ['in_1QabcDEF234', 'pi_3QabcDEF234', 'cs_test_fixture000001', 'in_../x', 'pi_', '', 'ch_3QabcDEF234']),
      [['invoice', 'in_1QabcDEF234'], ['payment_intent', 'pi_3QabcDEF234'], null, null, null, null, null]);
  });

  it('the receipt link from both of Stripe\'s shapes, and only ever a Stripe https address', () => {
    const inv = 'https://invoice.stripe.com/i/acct_1Fixture/test_YWNjdF8x';
    const rcpt = 'https://pay.stripe.com/receipts/payment/CAcaFwoVYWNjdF8x';
    assert.deepEqual(php('receiptUrl', [
      { object: 'invoice', id: 'in_1', status: 'paid', hosted_invoice_url: inv },
      { object: 'payment_intent', id: 'pi_1', latest_charge: { object: 'charge', id: 'ch_1', receipt_url: rcpt } },
      { object: 'payment_intent', id: 'pi_1', latest_charge: 'ch_1' },
      { object: 'payment_intent', id: 'pi_1', charges: { data: [{ object: 'charge', receipt_url: rcpt }] } },
      { object: 'invoice', id: 'in_1', hosted_invoice_url: null },
      { object: 'invoice', id: 'in_1', hosted_invoice_url: 'https://invoice.stripe.com.evil.test/i/x' },
      { object: 'payment_intent', latest_charge: { receipt_url: 'http://pay.stripe.com/receipts/x' } },
      { object: 'payment_intent', latest_charge: { receipt_url: 'javascript:alert(1)' } },
      { object: 'customer', hosted_invoice_url: inv },
      {},
    ]), [inv, rcpt, '', rcpt, '', '', '', '', '', '']);
  });

  it('Your support lists each support\'s payments, newest first, twelve at most, a Receipt link where Stripe has one, never a Stripe id', () => {
    const month = { id: 3, kind: 'month', cents: 500, status: 'active', cancel_at_end: 0, named: 0, created_at: '2026-01-06 10:00:00' };
    const once = { id: 4, kind: 'once', cents: 2500, status: 'paid', cancel_at_end: 0, named: 0, created_at: '2026-03-02 10:00:00' };
    const monthly = Array.from({ length: 14 }, (_, i) => ({ id: 100 + i, support_id: 3, ref: `in_fixture${String(i).padStart(4, '0')}`, cents: 500, paid_at: `2026-${String(i % 12 + 1).padStart(2, '0')}-06 10:00:00`.replace(/^2026-(0[1-2])-(.*)$/, (m, mm, rest) => (i >= 12 ? `2027-${mm}-${rest}` : m)) }));
    const payments = [...monthly].reverse().concat([{ id: 50, support_id: 4, ref: 'pi_fixture0004', cents: 2500, paid_at: '2026-03-02 10:05:00' }, { id: 51, support_id: 9, ref: 'cs_test_fixture000009', cents: 300, paid_at: '2026-03-03 10:05:00' }]);
    const b = php('body', [{ signedIn: true, nonce: 'abcdef0123', manageable: true, mine: [month, once, { id: 9, kind: 'once', cents: 300, status: 'paid', cancel_at_end: 0, named: 0, created_at: '2026-03-03 10:00:00' }], payments, sponsors: '', portalLogin: '', test: true }]);
    const lists = [...b.matchAll(/<ul class="donate-paid"[^>]*>(.*?)<\/ul>/g)].map((m) => m[1]);
    assert.equal(lists.length, 3, 'one list under each support');
    const items = [...lists[0].matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
    assert.equal(items.length, 12);
    assert.equal(items[0], '6 Feb 2027, $5 Receipt', 'newest first');
    assert.equal(items[11], '6 Mar 2026, $5 Receipt');
    assert.match(b, /<p class="donate-paid-more">and 2 earlier payments<\/p>/);
    assert.match(lists[0], /<a href="\/contribute\/support\/receipt\/113\/" rel="nofollow noopener" data-donate-receipt>Receipt<\/a>/);
    assert.match(lists[1], /2 Mar 2026, \$25 <a href="\/contribute\/support\/receipt\/50\/"/);
    assert.equal(lists[2], '<li>3 Mar 2026, $3</li>', 'no receipt link when Stripe has no receipt call for it');
    assert.ok(!/in_fixture|pi_fixture|cs_test_/.test(b), 'Stripe ids stay on the server');
    assert.ok(!/stripe\.com\/(i|receipts)\//.test(b), 'no receipt address on our page: they are fetched on click');
    assert.match(b, /<p class="donate-receipts">Each Receipt opens Stripe&#039;s page for that payment, which has the official receipt\.<\/p>/);
    const single = php('body', [{ signedIn: true, nonce: 'abcdef0123', manageable: false, mine: [once], payments: [payments.at(-2)], sponsors: '', portalLogin: '', test: true }]);
    assert.ok(!/donate-paid-more/.test(single));
    const none = php('body', [{ signedIn: true, nonce: 'abcdef0123', manageable: false, mine: [], payments: [], sponsors: '', portalLogin: '', test: true }]);
    assert.ok(!/donate-paid|donate-receipts/.test(none));
    const anon = php('body', [{ signedIn: false, nonce: '', mine: [], payments, sponsors: '', portalLogin: '', test: true }]);
    assert.ok(!/donate-paid|data-donate-receipt/.test(anon), 'a visitor sees no payments');
  });

  it('switched off, a one-time supporter sees their payments with words that fit them', () => {
    const once = { id: 4, kind: 'once', cents: 2500, status: 'paid', cancel_at_end: 0, named: 0, created_at: '2026-03-02 10:00:00' };
    const closed = php('closed', [{ signedIn: true, nonce: 'abcdef0123', manageable: false, closed: true, test: false, mine: [once], payments: [{ id: 50, support_id: 4, ref: 'pi_fixture0004', cents: 2500, paid_at: '2026-03-02 10:05:00' }], sponsors: '', portalLogin: '' }]);
    assert.match(closed, /data-donate-closed>The site isn&#039;t taking new support right now\. Your past support and its receipts are below\.</);
    assert.ok(!/action="\/contribute\/support\/manage\/"/.test(closed));
    assert.match(closed, /data-donate-receipt>Receipt</);
  });

  it('thanks in words for each outcome', () => {
    const row = (kind, status, cents, named = 0, user = 0) => ({ kind, status, cents, named, user_id: user });
    const [none, paid, active, mineActive, processing] = php('thanks', [[null, 0], [row('once', 'paid', 1000), 0], [row('month', 'active', 300, 1, 5), 0], [row('month', 'active', 300, 1, 5), 5], [row('once', 'processing', 500), 0]]);
    assert.match(none, /If your payment went through, Stripe emails you a receipt/);
    assert.match(paid, /Your support of \$10 one time came through/);
    assert.match(active, /Your monthly support of \$3 a month is set up/);
    for (const t of [active, mineActive]) assert.ok(!/name is on the Contribute page|named/i.test(t), 'a row with named 1 is thanked like any other');
    assert.ok(!/#yours/.test(active), 'Manage only for the supporter themselves');
    assert.match(mineActive, /href="\/contribute\/support\/#yours"/);
    assert.match(processing, /still confirming/);
    for (const t of [none, paid, active, mineActive, processing]) assert.match(t, /data-donate-terms>Support is voluntary and isn&#039;t tax-deductible\./);
  });
});

describe('the supporters\' emails (PlayerMail::supportThanks, ::supportStopped)', { skip: skipPure || (!existsSync(join(engineDir(), 'src/Minn/Autoloader.php')) && 'Minn Engine not found') }, () => {
  const H = 'https://groddle.test';
  let once; let month; let monthAnon; let monthNoPortal; let stopped; let visitor;
  before(() => {
    [once, month, monthAnon, monthNoPortal, stopped, visitor] = php('mail', [
      ['thanks', H, 'no-reply@mg.groddle.test', 'Zz Tester', 'once', 1000, '', true],
      ['thanks', H, '', 'Zz Tester', 'month', 750, `${H}/contribute/support/#yours`, true],
      ['thanks', H, '', '', 'month', 300, 'https://billing.stripe.com/p/login/test_abc123', false],
      ['thanks', H, '', '', 'month', 300, '', false],
      ['stopped', H, '', 'Zz Tester', 500, `${H}/contribute/support/`],
      ['thanks', H, '', '', 'once', 2500, '', false],
    ]);
  });
  const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  it('subjects in plain words, sent as HTML from Groddle Afternoon', () => {
    assert.equal(once[0], 'Thank you for supporting Groddle Afternoon');
    assert.equal(month[0], 'Thank you for supporting Groddle Afternoon');
    assert.equal(stopped[0], 'Your monthly support has stopped');
    assert.deepEqual(once[2], ['Content-Type: text/html; charset=UTF-8', 'From: Groddle Afternoon <no-reply@mg.groddle.test>']);
    assert.deepEqual(month[2], ['Content-Type: text/html; charset=UTF-8', 'From: Groddle Afternoon <noreply@groddle.test>']);
  });

  it('one time: the amount, thanks, and that Stripe sends the official receipt', () => {
    const t = text(once[1]);
    assert.match(t, /Hi Zz Tester ,/);
    assert.match(t, /Your support of \$10 came through\. Thank you!/);
    assert.match(t, /Stripe emails you the official receipt/);
    assert.match(once[1], /href="https:\/\/groddle\.test\/contribute\/"/);
    assert.match(text(visitor[1]), /Hi, Your support of \$25 came through/);
  });

  it('monthly: the amount a month, Stripe\'s receipts each month, and Manage support', () => {
    const t = text(month[1]);
    assert.match(t, /Your monthly support of \$7\.50 a month is set up/);
    assert.match(t, /Stripe charges your card once a month and emails you the official receipt each time/);
    assert.match(month[1], /href="https:\/\/groddle\.test\/contribute\/support\/#yours"[^>]*>Manage support</);
    assert.match(monthAnon[1], /href="https:\/\/billing\.stripe\.com\/p\/login\/test_abc123"[^>]*>Manage support</);
    assert.match(text(monthAnon[1]), /sign in with this email address/);
    assert.match(text(monthNoPortal[1]), /reply to any receipt from Stripe, or write to us from the bug button/);
  });

  it('stopped: the amount, a kind line, a way to start again, and Stripe\'s receipts', () => {
    const t = text(stopped[1]);
    assert.match(t, /Your monthly support of \$5 a month for Groddle Afternoon has stopped/);
    assert.match(t, /Thank you for every month of support\. It really helped/);
    assert.match(stopped[1], /href="https:\/\/groddle\.test\/contribute\/support\/"[^>]*>Support again</);
    assert.match(t, /Stripe sends the official receipts/);
  });

  it('both emails carry the voluntary line, word for word as the support pages say it', () => {
    const terms = 'Support is voluntary and isn\'t tax-deductible. It doesn\'t buy anything in the game. Groddle Afternoon is a project of Anchor Development LLC.';
    assert.equal(php('termsText'), terms, 'DonatePages::termsText, the pages\' words');
    for (const [, html] of [once, month, monthAnon, monthNoPortal, stopped, visitor]) {
      assert.equal(text(html).split('Support is voluntary and isn&#039;t tax-deductible.').length, 2, 'once in each email');
      assert.ok(text(html).includes(terms.replace(/'/g, '&#039;')));
    }
  });

  it('house style: the email layout (inline styles, tables, light), no em-dashes, no tax claim, no stylesheet or script', () => {
    for (const [, html] of [once, month, monthAnon, monthNoPortal, stopped, visitor]) {
      assert.ok(!/[\u2014\u2013]/.test(html), 'no em or en dashes');
      assert.ok(!/tax/i.test(text(html).replace('isn&#039;t tax-deductible', '')), 'no tax claim beyond the voluntary line');
      assert.ok(!/<style|<link|<script|class="/i.test(html));
      assert.match(html, /<meta name="color-scheme" content="light">/);
      assert.match(html, /<table role="presentation"/);
    }
  });

  it('a character name is escaped', () => {
    const [x] = php('mail', [['thanks', H, '', '<b>Zz</b>', 'once', 500, '', true]]);
    assert.ok(!x[1].includes('<b>Zz</b>') && x[1].includes('&lt;b&gt;Zz&lt;/b&gt;'));
  });

  it('a failed send\'s log line: the support and the reason, never an address (SiteMail\'s reasons carry none; any that slips in is blanked)', () => {
    const [a, b, c] = php('failureLine', [
      ['thanks', 7, 'the SMTP server could not be reached or did not take it', 'zz@groddle.test'],
      ['stopped', 9, 'refused  <zz@groddle.test>\nand other.person@example.com too', 'zz@groddle.test'],
      ['thanks', 3, 'x'.repeat(400), ''],
    ]);
    assert.equal(a, 'Groddle Afternoon: support thanks email failed for support #7: the SMTP server could not be reached or did not take it');
    assert.equal(b, 'Groddle Afternoon: support stopped email failed for support #9: refused <[address]> and [address] too');
    assert.ok(c.endsWith('x'.repeat(200) + '...') && !c.includes('x'.repeat(201)));
  });

  it('sent without the WordPress layer, the email is still HTML from Groddle Afternoon (SiteMail::compose, the engine\'s Composer)', () => {
    const [m] = php('mail', [['thanks', H, 'no-reply@mg.groddle.test', 'Zz Tester', 'once', 1000, '', true]]);
    const [smtp, mail] = php('compose', [
      ['smtp', 'no-reply@mg.groddle.test', 'Groddle Afternoon', 'zz@groddle.test', m[0], m[1]],
      ['mail', 'no-reply@mg.groddle.test', 'Groddle Afternoon', 'zz@groddle.test', m[0], m[1]],
    ]);
    assert.match(smtp.headers, /^To: zz@groddle\.test\r$/m);
    assert.match(smtp.headers, /^From: Groddle Afternoon <no-reply@mg\.groddle\.test>\r$/m);
    assert.match(smtp.headers, /^Subject: Thank you for supporting Groddle Afternoon\r$/m);
    assert.match(smtp.headers, /^Content-Type: text\/html; charset=UTF-8\r$/m);
    // One long HTML line goes out quoted-printable, as the reference's mailer sends it.
    assert.match(smtp.headers, /^Content-Transfer-Encoding: quoted-printable\r$/m);
    const qp = (b) => Buffer.from(b.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
    assert.equal(qp(smtp.body).trim(), m[1]);
    assert.ok(smtp.message.startsWith(smtp.headers) && smtp.message.endsWith(smtp.body));
    assert.ok(!/^(To|Subject):/m.test(mail.headers), 'PHP mail() takes To and Subject as arguments');
    assert.equal(mail.subject, 'Thank you for supporting Groddle Afternoon');
    assert.match(mail.headers, /^Content-Type: text\/html; charset=UTF-8\r$/m);
  });
});

describe('declared: tables, routes, console panel (minn.json, Extension.php, AdminConsolePage.php)', { skip: !HAS_SITE && 'no site repo' }, () => {
  it('three new tables, additive, with no column for card details; Stripe\'s API is the one new host', () => {
    const m = JSON.parse(site('minn.json'));
    const cols = (t) => m.tables[t].filter((c) => !/KEY/.test(c)).map((c) => c.split(' ')[0]);
    assert.deepEqual(cols('groddle_supports'), ['id', 'kind', 'cents', 'currency', 'status', 'user_id', 'named', 'session_id', 'payment_intent', 'subscription_id', 'customer_id', 'livemode', 'cancel_at_end', 'paid_cents', 'payments', 'created_at', 'updated_at', 'settled_at', 'email', 'thanks_mailed_at', 'stop_mailed_at']);
    assert.ok(m.tables.groddle_supports.includes('UNIQUE KEY session_id (session_id)'));
    assert.ok(m.tables.groddle_support_payments.includes('UNIQUE KEY ref (ref)'), 'one row a Stripe payment');
    assert.ok(m.tables.groddle_stripe_events.includes('PRIMARY KEY  (event_id)'), 'one row an event');
    assert.ok(!JSON.stringify([m.tables.groddle_supports, m.tables.groddle_support_payments]).match(/card|last4|brand|exp_/i));
    assert.ok(m.needs.http.includes('https://api.stripe.com/v1/'));
  });

  it('receipts: a route of ours taking a payment id, asking Stripe on click; no receipt address is ever stored', () => {
    const src = site('src/DonatePages.php');
    assert.match(src, /public const RECEIPT = '\/contribute\/support\/receipt\/';/);
    assert.match(src, /#\[Route\(Method::Get, self::RECEIPT \. '\{id:\[1-9\]\[0-9\]\{0,18\}\}\/', policy: new Policy\(Access::Public\)\)\]\n    public function receipt\(Request \$request, string \$id\): Response/);
    const m = JSON.parse(site('minn.json'));
    assert.deepEqual(m.tables.groddle_support_payments.filter((c) => !/KEY/.test(c)).map((c) => c.split(' ')[0]), ['id', 'support_id', 'ref', 'cents', 'currency', 'paid_at', 'gift_id', 'livemode'], 'livemode added at the end (2026-12-07): additive, so a rollback still runs');
    assert.ok(m.tables.groddle_support_payments.includes('livemode tinyint(1) unsigned NOT NULL DEFAULT 0'));
    assert.ok(!/receipt|hosted_invoice/i.test(JSON.stringify(m.tables)));
    const api = site('src/StripeApi.php');
    assert.match(api, /'invoices\/' \. \$id/);
    assert.match(api, /'payment_intents\/' \. \$id, \[\], '', \['expand' => \['latest_charge'\]\]/);
    assert.ok(!/receipt_url|hosted_invoice_url/.test(site('src/Supports.php').replace(/\/\*\*\n     \* PURE: the receipt address[\s\S]*?\n    \}\n/, '')), 'only the pick reads them');
  });

  it('the console\'s routes are administrators only; the webhook is open and signed; the pages are registered', () => {
    const src = site('src/AdminStripe.php');
    const routes = [...src.matchAll(/#\[Route\(Method::(\w+), self::BASE( \. '[^']+')?, policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/g)].map((m) => `${m[1]} ${m[2] ? m[2].slice(4, -1) : ''}`);
    assert.deepEqual(routes, ['Get ', 'Put /keys', 'Delete /keys', 'Post /test', 'Put /mode', 'Put /settings']);
    assert.equal((src.match(/#\[Route\(/g) || []).length, routes.length);
    assert.match(src, /private const ADMIN = 'manage_options';/);
    assert.match(site('src/StripeWebhook.php'), /#\[Route\(Method::Post, self::PATH, policy: new Policy\(Access::Public\)\)\]/);
    const ext = site('src/Extension.php');
    assert.match(ext, /new AdminStripe\(\$minn\), new StripeWebhook\(\$minn\)/);
    assert.match(ext, /\$minn->routes\(new DonatePages\(\$minn, \$root\)\);/);
  });

  it('the switch is its own option, off unless it is \'1\', saved never autoloaded; the webhook never asks it', () => {
    const sup = site('src/Supports.php');
    assert.match(sup, /public const ENABLED_OPTION = 'groddle_stripe_enabled';/);
    assert.match(sup, /return \(\$site->option\(self::ENABLED_OPTION\) \?\? ''\) === '1';/);
    assert.match(site('src/AdminStripe.php'), /setOption\(Supports::ENABLED_OPTION, \$on \? '1' : '0', 'off'\)/);
    assert.ok(!/offered|switchedOn|ENABLED_OPTION/.test(site('src/StripeWebhook.php')));
    assert.match(site('src/Contribute.php'), /\$stripe = Supports::offered\(\$minn->site\);/);
    assert.match(sup, /TODO: a daily catch-up check .*\n.*scheduled-job seam/);
  });

  it('the ledger toggle is gone: no option read, no setting, no checkbox; the import adds the gifts owed', () => {
    for (const f of ['src/Supports.php', 'src/AdminStripe.php', 'console/stripe.js']) assert.ok(!/LEDGER_OPTION|groddle_stripe_ledger_gifts|ledgerGifts|data-cst-ledger/.test(site(f)), f);
    assert.match(site('src/AdminContribute.php'), /->giftsOwed\(/);
    assert.match(site('src/Supports.php'), /AND gift_id = 0/, 'a gift is claimed once per payment row');
  });

  it('no WordPress functions, no logging but a failed email\'s line, private no-store answers', () => {
    for (const f of ['StripeKeys', 'StripeApi', 'StripeWebhook', 'Supports', 'DonatePages', 'AdminStripe', 'PlayerMail', 'SiteMail']) {
      // The one log line: a failed email's support id and reason, never the address (Supports::failureLine).
      const src = site(`src/${f}.php`).replace('error_log(self::failureLine(', '');
      assert.ok(!/\b(get_option|update_option|wp_remote_|wp_verify_nonce|esc_html|add_action|apply_filters|error_log|var_dump|print_r)\s*\(/.test(src), f);
    }
    assert.match(site('src/DonatePages.php'), /'Cache-Control', 'private, no-store'/);
    assert.match(site('src/StripeWebhook.php'), /'Cache-Control', 'private, no-store'/);
    assert.match(site('src/AdminStripe.php'), /'Cache-Control', 'private, no-store'/);
  });

  it('the console loads the Stripe panel after the ledger, with its own key', () => {
    const page = site('src/AdminConsolePage.php');
    assert.match(page, /STRIPE_ASSET_KEY = 'stripe-\d+'/);
    const contribute = page.indexOf('contribute.js?v=');
    const stripe = page.indexOf('stripe.js?v=" . self::STRIPE_ASSET_KEY');
    assert.ok(contribute > 0 && stripe > contribute);
    assert.match(page, /stripe\.css\?v=" \. self::STRIPE_ASSET_KEY/);
  });
});

describe('the console\'s Stripe panel script (console/stripe.js)', { skip: !HAS_SITE && 'no site repo' }, () => {
  let mod;
  before(async () => { mod = await import(pathToFileURL(join(SITE_DIR, 'console/stripe.js')).href); });

  it('says what is wrong with a key before sending it, live keys first', () => {
    assert.equal(mod.keyProblem('publishable', PK), '');
    assert.equal(mod.keyProblem('secret', SK), '');
    assert.equal(mod.keyProblem('secret', RK), '');
    assert.equal(mod.keyProblem('webhook', WH), '');
    assert.equal(mod.keyProblem('secret', ''), '');
    for (const k of LIVE) assert.equal(mod.keyProblem('secret', k), mod.LIVE);
    assert.match(mod.keyProblem('publishable', SK), /starts pk_test_/);
    assert.match(mod.keyProblem('webhook', 'nope'), /starts whsec_/);
  });

  it('live mode in the panel: per-set key checks, the mode\'s name, what live still needs, the five events', () => {
    assert.equal(mod.keyProblem('publishable', LPK, 'live'), '');
    assert.equal(mod.keyProblem('secret', LSK, 'live'), '');
    assert.equal(mod.keyProblem('secret', SK, 'live'), mod.TEST);
    assert.equal(mod.keyProblem('publishable', PK, 'live'), mod.TEST);
    assert.equal(mod.keyProblem('secret', LSK, 'test'), mod.LIVE);
    assert.match(mod.keyProblem('publishable', 'pk_live_short', 'live'), /starts pk_live_/);
    assert.deepEqual([mod.modeName('live'), mod.modeName('test'), mod.modeName(undefined)], ['Live mode', 'Test mode', 'Test mode']);
    assert.equal(mod.missingWords(['publishable', 'webhook']), 'Live mode needs the live publishable key and the live webhook signing secret saved first.');
    assert.equal(mod.missingWords([]), '');
    assert.deepEqual(mod.EVENTS, ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'invoice.paid', 'customer.subscription.updated', 'customer.subscription.deleted']);
    const js = site('console/stripe.js');
    assert.match(js, /b\.classList\.toggle\('cst-live', live\)/, 'Live in the warning tone, on the head and the supports list');
    assert.match(site('console/stripe.css'), /\.cst-mode\.cst-live \{/);
  });

  it('the CLI line, and a support as a row of words with no card detail', () => {
    assert.equal(mod.listenCommand('https://groddle.localhost/wp-json/groddle/v1/stripe/webhook'), 'stripe listen --forward-to https://groddle.localhost/wp-json/groddle/v1/stripe/webhook');
    assert.deepEqual(mod.supportCells({ created: '2026-12-05 10:00:00', cents: 750, kind: 'month', status: 'active', cancelAtEnd: true, named: true, signedIn: true, name: 'Zz', paidCents: 1500, payments: 2 }),
      ['2026-12-05', 'test', '$7.50', 'monthly', 'active, ends this month', 'Zz', '$15 (2)'], 'no named column (Austin 2026-12-06)');
    assert.deepEqual(mod.supportCells({ created: '2026-12-05 10:00:00', cents: 500, kind: 'once', status: 'open', signedIn: false, paidCents: 0, payments: 0, live: true }),
      ['2026-12-05', 'live', '$5', 'one time', 'at Checkout', 'not signed in', '']);
  });

  it('the ledger in words: automatic, and waiting for the import before it is in the database', () => {
    assert.equal(mod.ledgerWords(true), 'Every payment is added to the Contribute ledger as "Stripe (one time)" or "Stripe (monthly)", without the supporter\'s name.');
    assert.match(mod.ledgerWords(false), /when the ledger is imported/);
  });

  it('the switch in words', () => {
    assert.match(mod.switchWords(true, true), /^On: the Contribute page's Support opens the chooser/);
    assert.match(mod.switchWords(true, false), /^On, but waiting for keys/);
    assert.match(mod.switchWords(false, true), /^Off: the chooser is hidden .* The webhook and Manage support keep working/);
    assert.equal(mod.switchWords(false, false), mod.switchWords(false, true));
  });

  it('the activity log words never carry a key', async () => {
    const con = await import(pathToFileURL(join(SITE_DIR, 'console/console.js')).href);
    assert.equal(con.contributeLogWords({ op: 'stripe_keys', keys: { secret: 'sk_test_…4242' } }), 'saved Stripe test keys (sk_test_…4242)');
    assert.equal(con.contributeLogWords({ op: 'stripe_remove', only: 'all' }), 'removed the Stripe keys');
    assert.equal(con.contributeLogWords({ op: 'stripe_settings', ledgerGifts: true }), 'changed the Stripe settings (payments as ledger gifts on)');
    assert.equal(con.contributeLogWords({ op: 'stripe_settings', enabled: false }), 'changed the Stripe settings (support off)');
  });
});

// == The whole flow against a throwaway database, Stripe answered by a fake ==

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
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir(), 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the whole flow in a throwaway database, Stripe faked (tests/fixtures/stripe/stripe-support.php)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/stripe/stripe-support.php'), engineDir(), SITE_DIR, join(GAME_DIR, 'public/contribute/data.json'), db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });
  const html = (x) => x?.html || '';
  const said = (x) => (html(x).match(/role="alert">([^<]*)</) || [])[1] || '';

  it('nothing reaches the network but the fake Stripe API', () => {
    assert.deepEqual(r.network, ['api.stripe.com']);
  });

  it('before any key: the chooser is the site\'s 404, the webhook says it is not set up, the console shows nothing saved', () => {
    assert.deepEqual(r.before.chooser, { status: 404, miss: true });
    assert.equal(r.before.webhook.status, 503);
    assert.equal(r.before.state.keys.ready, false);
    assert.equal(r.before.state.keys.secret, null);
    assert.equal(r.before.state.webhookUrl, 'https://groddle.test/wp-json/groddle/v1/stripe/webhook');
    assert.equal(r.before.state.enabled, false, 'the switch is off by default');
    assert.equal(r.before.onWithoutKeys.enabled, true);
    assert.equal(r.before.onWithoutKeys.offered, false);
    assert.match(r.before.onWithoutKeys.text, /waits for a test publishable and secret key/);
    assert.equal(r.before.chooserOnWithoutKeys, 404, 'the switch alone opens nothing');
  });

  it('the switch: off by default with keys saved, every page the site\'s 404 and nothing sent to Stripe; on opens them', () => {
    assert.deepEqual([r.switch.state.keys.ready, r.switch.state.enabled, r.switch.state.offered, r.switch.offered], [true, false, false, false]);
    for (const k of ['chooser', 'playerChooser', 'checkout', 'thanks', 'cancelled']) assert.deepEqual(r.switch[k], { status: 404, miss: true }, k);
    assert.equal(r.switch.sent, 0);
    assert.deepEqual([r.switch.on.enabled, r.switch.on.offered, r.switch.offeredAfter], [true, true, true]);
    assert.match(r.switch.on.text, /^Support is on/);
    assert.equal(r.switch.autoload, 'off');
    assert.deepEqual(r.switch.log, { op: 'stripe_settings', enabled: true });
  });

  it('the console refuses live keys and a lone publishable key, saves a test pair, and never sends a secret back', () => {
    for (const x of r.keys.live) assert.deepEqual([x.status, x.code], [400, 'groddle_stripe_invalid']);
    assert.equal(r.keys.live[0].message, 'That is a live key: paste it in the Live keys boxes.');
    assert.equal(r.keys.swapped.status, 400);
    assert.equal(r.keys.alone.status, 400);
    assert.equal(r.keys.save.status, 200);
    assert.equal(r.keys.save.headers['Cache-Control'], 'private, no-store');
    assert.deepEqual(r.keys.state.body.keys, { ...r.keys.state.body.keys, ready: true, publishable: 'pk_test_…PPPP', secret: 'sk_test_…4242', webhook: 'whsec_…9999', sealed: true, opens: true });
    assert.deepEqual(r.keys.leak, { ...r.keys.leak, secretInAnswers: false, webhookInAnswers: false, secretInOption: false, webhookInOption: false, autoload: 'off', opens: true, otherKeyOpens: '', inLog: false });
    const keyLog = r.keys.leak.log.filter((x) => JSON.parse(x.detail).op === 'stripe_keys');
    assert.equal(keyLog.length, 1, 'one save, one line (the two switch lines before it are settings)');
    assert.equal(keyLog[0].kind, 'contribute');
    assert.equal(r.keys.replaceWebhook.webhook, 'whsec_…1111', 'a blank box keeps the pair');
    assert.equal(r.keys.replaceWebhook.secret, 'sk_test_…4242');
  });

  it('Test connection says ok, or Stripe\'s own words with the key cut to its mask', () => {
    assert.deepEqual([r.test.ok.ok, r.test.ok.text], [true, 'Connected to Stripe in test mode.']);
    assert.equal(r.test.refused.ok, false);
    assert.equal(r.test.refused.text, 'Stripe said: Invalid API Key provided: sk_test_…zzzz');
  });

  it('the chooser is open while keys are saved, private and no-store', () => {
    assert.equal(r.chooser.anon.status, 200);
    assert.equal(r.chooser.anon.headers['Cache-Control'], 'private, no-store');
    assert.match(html(r.chooser.anon), /Test mode: payments go to Stripe/);
    assert.match(html(r.chooser.player), /name="_wpnonce"/);
    assert.ok(!/name="_wpnonce"/.test(html(r.chooser.anon)));
  });

  it('Checkout starts only from our page, for an amount we allow, at the price the server sets', () => {
    assert.deepEqual([r.checkout.noOrigin.status, said(r.checkout.noOrigin)], [403, 'That form did not come from this page. Choose again here.']);
    assert.equal(r.checkout.otherOrigin.status, 403);
    assert.deepEqual([r.checkout.badNonce.status, said(r.checkout.badNonce)], [403, 'That page was open a long time. Choose again and it will go through.']);
    assert.deepEqual([r.checkout.notPreset.status, said(r.checkout.notPreset)], [422, 'Choose an amount.']);
    assert.equal(said(r.checkout.tooSmall), 'Choose an amount from $2 to $500.');
    assert.equal(said(r.checkout.tooBig), 'Choose an amount from $2 to $100 a month.');
    assert.equal(r.checkout.sentBeforeGood, 1, 'only the good one reached Stripe');
    assert.deepEqual([r.checkout.priceField.status, r.checkout.priceField.headers.Location], [303, 'https://checkout.stripe.com/c/pay/cs_test_fixture000001']);
    assert.equal(r.checkout.anonParams.line_items[0].price_data.unit_amount, '500', 'the preset, not the unit_amount the form tried');
    assert.equal(r.checkout.anonParams.mode, 'payment');
    assert.equal(r.checkout.anonParams.submit_type, 'pay');
    assert.ok(!('client_reference_id' in r.checkout.anonParams));
    assert.ok(r.checkout.anonHeaders.includes('Idempotency-Key: groddle-support-1'));
    assert.equal(r.checkout.player.status, 303);
    assert.equal(r.checkout.playerParams.mode, 'subscription');
    assert.equal(r.checkout.playerParams.line_items[0].price_data.unit_amount, '750');
    assert.deepEqual(r.checkout.playerParams.line_items[0].price_data.recurring, { interval: 'month' });
    assert.equal(r.checkout.playerParams.client_reference_id, '2');
    assert.ok(!('named' in r.checkout.playerParams.metadata), 'the form sent named=1: no naming goes to Stripe');
    assert.deepEqual(Object.keys(r.checkout.playerParams.metadata).sort(), ['groddle', 'support_id', 'user_id']);
    assert.equal(r.checkout.anonNamed.status, 303, 'a Referer from our page will do; its named=1 is ignored, not refused');
    assert.deepEqual([r.checkout.stripeDown.status, said(r.checkout.stripeDown)], [502, 'Stripe isn&#039;t answering right now, so nothing was charged. Try again in a little while.']);
    assert.deepEqual(r.checkout.rows.map((x) => [x.kind, x.cents, x.status, x.user_id, x.named]), [['once', 500, 'open', 0, 0], ['month', 750, 'open', 2, 0], ['once', 2500, 'open', 0, 0], ['once', 500, 'failed', 0, 0]], 'every new support is stored with named 0, whatever the form sent');
    assert.deepEqual(r.checkout.throttle, [303, 303, 303, 303, 303, 303, 303, 303, 429]);
  });

  it('the webhook: a good signature settles once; replayed, bad, stale, tampered and unsigned change nothing', () => {
    assert.deepEqual([r.webhook.good.status, r.webhook.good.body.outcome], [200, 'paid']);
    assert.deepEqual([r.webhook.replayed.status, r.webhook.replayed.body.outcome], [200, 'duplicate']);
    assert.deepEqual([r.webhook.badSignature.status, r.webhook.badSignature.body.outcome], [400, 'bad signature']);
    assert.deepEqual([r.webhook.stale.status, r.webhook.stale.body.outcome], [400, 'stale']);
    assert.deepEqual([r.webhook.tampered.status, r.webhook.tampered.body.outcome], [400, 'bad signature']);
    assert.deepEqual([r.webhook.noHeader.status, r.webhook.noHeader.body.outcome], [400, 'no signature']);
    assert.equal(r.webhook.otherType.body.outcome, 'ignored');
    assert.deepEqual([r.webhook.live.status, r.webhook.live.body.outcome], [503, 'not configured'], 'a live event is checked against the live signing secret, not saved yet');
    assert.equal(r.webhook.notOurs.body.outcome, 'unknown');
    assert.equal(r.webhook.sameIntent.body.outcome, 'unchanged', 'the same payment under another event is not counted again');
    assert.deepEqual([r.webhook.row.status, r.webhook.row.payment_intent, r.webhook.row.paid_cents, r.webhook.row.payments], ['paid', 'pi_fixture0001', 500, 1]);
    assert.deepEqual(r.webhook.payments, [{ support_id: 1, ref: 'pi_fixture0001', cents: 500 }]);
    assert.deepEqual(r.webhook.events.map((e) => e.event_id), ['evt_fixture001', 'evt_fixture005', 'evt_fixture006']);
    assert.match(html(r.webhook.thanks), /data-donate-thanks="paid"><p>Your support of \$5 one time came through/);
  });

  it('a settled one-time support emails thanks once, to the address given to Stripe, whatever replays', () => {
    assert.deepEqual(r.webhook.mails, [{ to: 'zz-anon@groddle.test', subject: 'Thank you for supporting Groddle Afternoon' }], 'the replay, the same payment under another event and the thanks page send nothing more');
    assert.match(r.webhook.mailBody, /Your support of <strong>\$5<\/strong> came through/);
    assert.match(r.webhook.mailBody, />Hi,</, 'a visitor: no name, never the name on the card');
    assert.ok(!/Zz Card Name/.test(r.webhook.mailBody));
    assert.equal(r.webhook.mailFrom, 'Groddle Afternoon <noreply@groddle.test>');
  });

  it('the thanks page settles a monthly support without a webhook, reading the session once', () => {
    assert.match(html(r.thanks.unknown), /data-donate-thanks="unknown"/);
    assert.match(html(r.thanks.player), /Your monthly support of \$7\.50 a month is set up/);
    assert.equal(r.thanks.reads, 1);
    assert.equal(r.thanks.readsAfter, 1, 'a settled support is not read again');
    assert.deepEqual([r.thanks.row.status, r.thanks.row.subscription_id, r.thanks.row.customer_id, r.thanks.row.paid_cents, r.thanks.row.payments], ['active', 'sub_fixture0001', 'cus_fixture0001', 750, 1]);
    assert.equal(r.thanks.webhookAfter.body.outcome, 'unchanged');
  });

  it('a monthly support\'s thanks: a failed send is logged and lets the claim go; the thanks page loaded again sends it once, to the account\'s email and the character\'s name', () => {
    assert.equal(r.thanks.mailsAfterFail.length, 1, 'the failed send is not counted');
    assert.equal(r.thanks.claimAfterFail, null, 'the claim is let go');
    assert.deepEqual(r.thanks.errorLogAfterFail, [`Groddle Afternoon: support thanks email failed for support #${r.thanks.monthlyId}: the SMTP server could not be reached or did not take it`]);
    assert.equal(r.thanks.again, 200);
    assert.deepEqual(r.thanks.mailsAfterAgain.at(-1), { to: 'p2@groddle.test', subject: 'Thank you for supporting Groddle Afternoon' }, 'the thanks page sends it, with no webhook');
    assert.equal(r.thanks.mailsAfterAgain.length, 2);
    assert.equal(r.thanks.mailsAfterTwice, 2, 'loaded once more: nothing more');
    assert.deepEqual(r.thanks.mails, r.thanks.mailsAfterAgain, 'the webhook after the thanks page sends nothing again');
    assert.match(r.thanks.mailBody, /Hi <strong>Zz Tester<\/strong>,/);
    assert.ok(!/player-2/.test(r.thanks.mailBody), 'never the username');
    assert.match(r.thanks.mailBody, /Your monthly support of <strong>\$7\.50 a month<\/strong> is set up/);
    assert.match(r.thanks.mailBody, /href="https:\/\/groddle\.test\/contribute\/support\/#yours"/);
    assert.equal(r.invoices.mails, 2, 'later invoices send no more thanks');
    assert.equal(r.invoices.row.email, 'zz-billing@groddle.test', 'the address an invoice gives Stripe is kept for the next email');
  });

  it('each month\'s invoice counts once, whichever shape it comes in', () => {
    assert.equal(r.invoices.first.body.outcome, 'duplicate payment', 'the first invoice was counted from the session');
    assert.equal(r.invoices.second.body.outcome, 'payment');
    assert.equal(r.invoices.secondAgain.body.outcome, 'duplicate payment');
    assert.deepEqual([r.invoices.row.paid_cents, r.invoices.row.payments], [1500, 2]);
  });

  it('Your support lists a supporter\'s own payments with a Receipt link each; never another person\'s', () => {
    const [in1, in2, pi1] = r.receipts.ids;
    const page = html(r.receipts.list);
    assert.match(page, new RegExp(`href="/contribute/support/receipt/${in2}/"[^>]*>Receipt</a>`));
    assert.match(page, new RegExp(`href="/contribute/support/receipt/${in1}/"[^>]*>Receipt</a>`));
    assert.ok(!page.includes(`/receipt/${pi1}/`), 'a visitor\'s payment is not on a player\'s page');
    assert.equal((page.match(/data-donate-receipt>/g) || []).length, 2, 'two months paid');
    assert.match(page, /\$7\.50 Receipt|, \$7\.50 <a/);
  });

  it('Receipt: 404 with no detail for anyone but the payment\'s owner, before Stripe is asked', () => {
    for (const k of ['otherPlayer', 'visitor', 'visitorsPayment', 'missing']) assert.deepEqual(r.receipts[k], { status: 404, miss: true }, k);
    assert.equal(r.receipts.callsAfterRefusals, 0);
  });

  it('Receipt: the owner goes straight to Stripe\'s page, read live (an invoice\'s hosted page; a payment\'s charge receipt)', () => {
    assert.deepEqual([r.receipts.mine.status, r.receipts.mine.headers.Location, r.receipts.mine.headers['Cache-Control']], [303, 'https://invoice.stripe.com/i/acct_fixture/test_in_fixture0002', 'private, no-store']);
    assert.deepEqual(r.receipts.invoiceUrl, ['https://api.stripe.com/v1/invoices/in_fixture0002']);
    assert.deepEqual([r.receipts.intent.status, r.receipts.intent.headers.Location], [303, 'https://pay.stripe.com/receipts/payment/test_pi_fixture0031']);
    assert.equal(r.receipts.intentUrl, 'https://api.stripe.com/v1/payment_intents/pi_fixture0031?expand%5B0%5D=latest_charge');
    assert.equal(r.receipts.stored, false, 'no receipt address in any table');
  });

  it('Receipt: Stripe down or no keys shows the chooser with a short message; clicking again and again is throttled', () => {
    assert.deepEqual([r.receipts.stripeDown.status, said(r.receipts.stripeDown)], [502, 'Stripe isn&#039;t answering right now, so the receipt can&#039;t be shown. Try again in a little while.']);
    assert.deepEqual(r.afterRemove.receipt, { status: 404, miss: true });
    assert.deepEqual([r.afterRemove.receiptOwner.status, said(r.afterRemove.receiptOwner)], [503, 'Receipts can&#039;t be shown right now. Stripe&#039;s emails to you have them too.']);
    assert.equal(r.receipts.throttle.last, 429);
    assert.equal(r.receipts.throttle.calls, r.receipts.throttle.limit, 'every try counts, none past the limit reaches Stripe');
  });

  it('Receipt works with the switch off, and a supporter with nothing left to manage still sees their payments', () => {
    assert.deepEqual([r.off.receipt.status, r.off.receipt.headers.Location], [303, 'https://invoice.stripe.com/i/acct_fixture/test_in_fixture0001']);
    assert.equal(r.subscription.chooserAfterEnd.status, 200);
    assert.match(html(r.subscription.chooserAfterEnd), /Your past support and its receipts are below/);
    assert.ok(!/donate-card|action="\/contribute\/support\/manage\/"/.test(html(r.subscription.chooserAfterEnd)));
    assert.equal((html(r.subscription.chooserAfterEnd).match(/data-donate-receipt>/g) || []).length, 2);
    assert.deepEqual(r.subscription.otherAfterEnd, { status: 404, miss: true }, 'nothing of their own: still the 404');
    assert.equal(r.subscription.receiptAfterEnd.status, 303);
  });

  it('the Contribute page names no supporter, even one whose row says named=1; Support opens the chooser; without keys it is GitHub Sponsors', () => {
    assert.ok(r.shrine.legacyNamed >= 1, 'a live support row with named 1 is in the database');
    assert.match(r.shrine.block, /<a class="ct-shrine" id="ct-shrine" href="\/contribute\/support\/" data-ct-shrine>/, 'the block, drawn through its seam, with Stripe on');
    for (const page of [r.shrine.block, r.shrine.html, r.shrine.sponsors]) {
      assert.ok(!/Zz Tester|Zz Other|ct-supporters|data-ct-supporters|supporters:/i.test(page), 'no supporter names on the page');
    }
    assert.match(r.shrine.html, /<a class="ct-shrine" id="ct-shrine" href="\/contribute\/support\/" data-ct-shrine>/);
    assert.match(r.shrine.html, /<a class="ct-menu-row" role="menuitem" href="\/contribute\/support\/" aria-keyshortcuts="1">/);
    assert.match(r.shrine.html, /href="\/contribute\/support\/#yours">Manage your support<\/a>/);
    assert.match(r.shrine.sponsors, /href="https:\/\/github\.com\/sponsors\/[^"]+" target="_blank" rel="noopener" data-ct-shrine>/);
    assert.ok(!/ct-support-more/.test(r.shrine.sponsors));
    // Austin 2026-12-06: with Stripe, nothing on the street sends people to GitHub first; without it, the line under it does.
    assert.match(r.shrine.html, /<p class="ct-menu-foot">Opens the support page: support the game once or monthly/);
    assert.ok(!/Opens GitHub Sponsors|Or go straight to/.test(r.shrine.html));
    assert.match(r.shrine.sponsors, /<p class="ct-sponsors-line">Or go straight to <a href="https:\/\/github\.com\/sponsors\/[^"]+" target="_blank" rel="noopener">GitHub Sponsors<\/a>\.<\/p>/);
  });

  it('Manage support: a Customer Portal session for the player\'s own customer, nonce checked', () => {
    assert.match(html(r.manage.mine), /\$7\.50 a month, active/);
    assert.deepEqual([r.manage.go.status, r.manage.go.headers.Location], [303, 'https://billing.stripe.com/p/session/test_fixture']);
    assert.deepEqual(r.manage.portalParams, { customer: 'cus_fixture0001', return_url: 'https://groddle.test/contribute/support/' });
    assert.equal(r.manage.badNonce.status, 403);
    assert.deepEqual([r.manage.nothing.status, said(r.manage.nothing)], [404, 'There is no monthly support on this account to manage.']);
    assert.deepEqual([r.manage.anon.status, r.manage.anon.headers.Location], [303, '/contribute/support/#yours']);
    assert.equal(r.manage.portalCalls, 1);
  });

  it('switched off: the pages are the 404 for everyone but a supporter managing their support, and Manage support works', () => {
    assert.deepEqual(r.off.anonChooser, { status: 404, miss: true });
    assert.deepEqual(r.off.otherChooser, { status: 404, miss: true });
    assert.equal(r.off.playerChooser.status, 200);
    assert.match(html(r.off.playerChooser), /data-donate-closed/);
    assert.ok(!/donate-card/.test(html(r.off.playerChooser)));
    assert.match(html(r.off.playerChooser), /\$7\.50 a month, active/);
    assert.deepEqual([r.off.manage.status, r.off.manage.headers.Location], [303, 'https://billing.stripe.com/p/session/test_fixture']);
    assert.deepEqual(r.off.checkout, { status: 404, miss: true });
  });

  it('subscription changes: ending at the period\'s end, then cancelled', () => {
    assert.deepEqual([r.subscription.rowEnding.status, r.subscription.rowEnding.cancel_at_end], ['active', 1]);
    assert.equal(r.subscription.deleted.body.outcome, 'canceled');
    assert.equal(r.subscription.rowDeleted.status, 'canceled');
    assert.equal(r.subscription.manageAfter, 404);
  });

  it('the end of a monthly support emails once, with the switch off, to the address last given to Stripe', () => {
    assert.deepEqual(r.subscription.mails.slice(2), [{ to: 'zz-billing@groddle.test', subject: 'Your monthly support has stopped' }]);
    assert.match(r.subscription.mailBody, /Hi <strong>Zz Tester<\/strong>,/);
    assert.match(r.subscription.mailBody, /Your monthly support of <strong>\$7\.50 a month<\/strong> for Groddle Afternoon has stopped/);
    assert.match(r.subscription.mailBody, /href="https:\/\/groddle\.test\/contribute\/"[^>]*>Support again</, 'switched off: the Contribute page, not the 404');
    assert.equal(r.subscription.deletedAgain.body.outcome, 'canceled');
    assert.equal(r.subscription.mailsAfterAgain, 3);
  });

  it('every email: thanks once per settled support, none without an address, and no address in the logs', () => {
    assert.deepEqual(r.mails.map((m) => m.to), ['zz-anon@groddle.test', 'p2@groddle.test', 'zz-billing@groddle.test', 'p2@groddle.test', 'p2@groddle.test']);
    assert.deepEqual(r.mailLeak, [], 'no address in the admin log, the events or the error log');
    assert.equal(r.errorLog.length, 1, 'the one failed send, and nothing else');
  });

  it('Groddle sends them itself, with no WordPress layer: the site\'s own transport, never the wp_mail seam', () => {
    assert.deepEqual(r.layer, { booted: false, wpMail: false, handoffMails: 0 });
    assert.ok(r.mails.length > 0);
  });

  it('every payment is a Contribute ledger gift: owed until the import, which adds them; no toggle any more', () => {
    assert.deepEqual([r.ledger.oldToggle.status, r.ledger.oldToggle.message], [400, 'Nothing to change.'], 'ledgerGifts is no setting now');
    assert.equal(r.ledger.owedBefore, 3, 'the visitor\'s $5 and two months of $7.50, recorded before the ledger was imported');
    assert.equal(r.ledger.import, 200);
    assert.match(r.ledger.importText, /^Imported \d+ costs and \d+ payments\. The page reads the database now\. Added 3 Stripe payments that came in before\.$/);
    assert.equal(r.ledger.importLog.stripe, 3);
    assert.deepEqual(r.ledger.backfilled.map((g) => [g.source, g.cents]), [['Stripe (one time)', 500], ['Stripe (monthly)', 750], ['Stripe (monthly)', 750]], 'oldest first, never named (the monthly one\'s form sent named=1)');
    assert.ok(r.ledger.backfilled.every((g) => g.given_on === r.ledger.today), 'dated the day each came in');
    assert.equal(r.ledger.owedAfter, 0);
    assert.match(r.ledger.importAgain, /already in the database/);
    assert.equal(r.ledger.afterAgain, 3, 'a second import adds nothing');
  });

  it('after the import each payment is a gift at once, once per Stripe reference, never named', () => {
    assert.equal(r.ledger.afterOne, 1, 'the replay and the same payment under another event add no second gift');
    assert.ok(!('ledgerGifts' in r.ledger.settings));
    assert.equal(r.ledger.settings.ledgerImported, true);
    assert.equal(r.ledger.badPortal.status, 400);
    assert.deepEqual(r.ledger.gifts, [{ source: 'Stripe (one time)', cents: 1000 }, { source: 'Stripe (one time)', cents: 2500 }, { source: 'Stripe (one time)', cents: 500 }, { source: 'Stripe (monthly)', cents: 750 }]);
    assert.ok(r.ledger.pageIn.every((g) => g.source === 'Stripe (one time)' || g.source === 'Stripe (monthly)'), 'no gift source carries a name');
    assert.equal(r.ledger.onGifts, 4, 'the thanks page and the webhook for the same payment make one gift; the same invoice twice makes one');
    assert.equal(r.ledger.owedAtEnd, 0);
    assert.equal(r.ledger.dupGiftIds, 0);
    assert.equal(r.ledger.pageIn.length, 7, 'the Contribute page draws every one');
    assert.deepEqual(Object.keys(r.ledger.pageIn[0]).sort(), ['cents', 'date', 'source']);
    assert.match(html(r.ledger.chooserAnon), /data-donate-portal-login/);
  });

  it('the console lists supports with the dashboard link and never a card detail', () => {
    const s = r.console.supports;
    assert.ok(s.length >= 10);
    assert.deepEqual(Object.keys(s[0]).sort(), ['cancelAtEnd', 'cents', 'created', 'dashboard', 'id', 'kind', 'live', 'name', 'paidCents', 'payments', 'signedIn', 'status']);
    const monthly = s.find((x) => x.kind === 'month');
    assert.equal(monthly.dashboard, 'https://dashboard.stripe.com/test/subscriptions/sub_fixture0001');
    assert.equal(s.find((x) => !x.signedIn).name, '', 'a visitor has no name');
  });

  it('the Contribute page counts who gives every month now: one person once, no open or stopped support', () => {
    // The site is in test mode here, so its one test support counts too; on the live site only real money does (Supports::counts).
    assert.deepEqual(r.monthlyNow, { test: true, count: { people: 3, cents: 4300 } });
  });

  it('live mode: refused without its three keys (naming them), a key of the other mode refused, never a secret back', () => {
    const m = r.modes;
    assert.equal(m.start.body.mode, 'test', 'test by default');
    assert.deepEqual([m.liveNoKeys.status, m.liveNoKeys.message], [400, 'Live mode needs the live publishable key, the live secret key and the live webhook signing secret saved first.']);
    assert.equal(m.badMode.status, 400);
    assert.deepEqual([m.testKeyInLive.status, m.testKeyInLive.message], [400, 'That is a test key: paste it in the Test keys boxes.']);
    assert.deepEqual([m.liveKeyInTest.status, m.liveKeyInTest.message], [400, 'That is a live key: paste it in the Live keys boxes.']);
    assert.equal(m.livePair.status, 200);
    assert.deepEqual([m.liveNoWebhook.status, m.liveNoWebhook.message], [400, 'Live mode needs the live webhook signing secret saved first.']);
    assert.equal(m.stillTest, 'test');
    assert.deepEqual([m.testLiveConnection.ok, m.testLiveConnection.text], [true, 'Connected to Stripe in live mode.']);
    assert.equal(m.switchOnline.status, 200);
    assert.match(m.switchOnline.body.text, /^Live mode: Checkout now takes real payments/);
    assert.deepEqual([m.state.mode, m.state.keys.mode, m.state.keys.publishable, m.state.keys.secret, m.state.keys.webhook, m.state.offered], ['live', 'live', 'pk_live_…MMMM', 'sk_live_…7777', 'whsec_…5555', true]);
    assert.equal(m.state.keys.sets.test.secret, 'sk_test_…4242');
    assert.deepEqual([m.removeLive.status, m.removeLiveWebhook.status], [400, 400], 'live keys stay while live mode is on');
    assert.deepEqual(m.leak, { liveSecretInAnswers: false, liveWebhookInAnswers: false, liveSecretInOption: false, liveWebhookInOption: false, opens: true });
    assert.ok(m.log.some((x) => x.op === 'stripe_mode' && x.mode === 'live'));
    assert.ok(m.log.some((x) => x.op === 'stripe_keys' && x.mode === 'live' && x.keys.secret === 'sk_live_…7777'), 'the log names the set and masks only');
  });

  it('live mode: Checkout with the live key makes a live support; the chooser drops the test card line', () => {
    const m = r.modes;
    assert.equal(m.chooser.status, 200);
    assert.ok(!/Test mode: payments go to Stripe/.test(m.chooser.html), 'no test card in live mode');
    assert.equal(m.checkout.status, 303);
    assert.match(m.checkout.headers.Location, /^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_live_/);
    assert.equal(m.checkoutLiveKey, true);
    assert.equal(m.liveRow.livemode, 1, 'the support row is marked live');
    assert.match(html(m.chooserTest), /Test mode: payments go to Stripe/, 'back in test mode, the line is back');
  });

  it('webhook verification per mode: each event against its own mode\'s secret, the claim inside the signature', () => {
    const w = r.modes.webhook;
    assert.deepEqual([w.liveSignedTest.status, w.liveSignedTest.body.outcome], [400, 'bad signature'], 'a live event signed with the test secret');
    assert.deepEqual([w.testSignedLive.status, w.testSignedLive.body.outcome], [400, 'bad signature'], 'a test event signed with the live secret');
    assert.deepEqual([w.liveClaimFlipped.status, w.liveClaimFlipped.body.outcome], [400, 'bad signature'], 'flipping livemode breaks the signature');
    assert.deepEqual([w.testEventForLiveRow.status, w.testEventForLiveRow.body.outcome], [200, 'unknown'], 'a test event can\'t settle a live support');
    assert.deepEqual([w.live.status, w.live.body.outcome], [200, 'paid']);
    assert.deepEqual([w.test.status, w.test.body.outcome], [200, 'paid'], 'a test support left open still settles after the switch to live');
  });

  it('live-only ledger gifts: in live mode a live payment is a gift and gets its thanks; a test payment never reaches the ledger and sends nothing', () => {
    const m = r.modes;
    assert.deepEqual(m.rows.live, { status: 'paid', livemode: 1, paid_cents: 2500 });
    assert.deepEqual({ ...m.rows.test, thanks_mailed_at: m.rows.test.thanks_mailed_at === null }, { status: 'paid', livemode: 0, paid_cents: 1000, thanks_mailed_at: true });
    assert.deepEqual(m.payments, [{ ref: 'pi_fixturelive1', cents: 2500, livemode: 1, gifted: 1 }, { ref: 'pi_fixturetest9', cents: 1000, livemode: 0, gifted: 0 }]);
    assert.deepEqual(m.newGifts, [{ source: 'Stripe (one time)', cents: 2500 }], 'one gift: the live payment');
    assert.deepEqual(m.newMails, ['zz-live@groddle.test'], 'thanks for the live support only');
    assert.equal(m.owedInLive, 0, 'the import\'s owed gifts skip the test payment in live mode');
    const live = m.console.supports.find((x) => x.live);
    assert.equal(live.dashboard.startsWith('https://dashboard.stripe.com/payments/'), true, 'a live row links to the live dashboard');
    assert.equal(m.console.supports.filter((x) => x.live).length, 1);
    assert.equal(m.backToTest.status, 200);
    assert.equal(m.removeLiveAfter.status, 200, 'the live set can go once back in test mode');
    assert.equal(m.testKeysKept, true);
  });

  it('removing the webhook secret stops the webhook; removing every key closes the chooser', () => {
    assert.equal(r.removeWebhook.webhook, null);
    assert.equal(r.removeWebhook.ready, true);
    assert.equal(r.webhookWithout.status, 503);
    assert.match(r.removeAll.text, /goes to GitHub Sponsors again/);
    assert.equal(r.afterRemove.chooser, 404);
    assert.deepEqual(r.afterRemove.checkout, { status: 404, miss: true });
    assert.equal(r.afterRemove.option, null);
    assert.deepEqual(r.afterRemove.cancelled, { status: 404, miss: true });
  });
});

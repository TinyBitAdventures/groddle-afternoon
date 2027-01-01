/**
 * Regression test: auction delivery frog clock-skew & 409-early loop (Riscy global chat report 2026-12-30).
 *
 * Verifies:
 *  1. adjustDeliveryAt() converts server deliver_at to the client's local clock with a safety buffer
 *     when the delivery is still in the future, preventing fast PC clocks from spawning the red frog early.
 *  2. Already-due deliveries map to local time without extra delay, and slow PC clocks don't wait extra.
 *  3. Source wiring in auctions-feature.js, mail-courier-feature.js, and LedgerAuction.php handles
 *     409 early refusals by pushing deliveryAt forward (with server at/now) and honoring moved deliveryAt
 *     in scheduleTick() instead of respawning frogs repeatedly.
 *
 * Run: node --test tests/auction-frog-clock-skew.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adjustDeliveryAt } from '../public/js/features/auctions-feature.js?v=42a72de2';
import { dueAuctions, nextAuction } from '../public/js/mail-courier.js?v=bb683bcb';
import { HAS_SITE, sitePath } from '../tools/repos.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('Auction delivery frog clock-skew & early-collect backoff', () => {
  it('shifts future server delivery timestamps by client/server clock offset plus buffer (fast PC clock)', () => {
    // Riscy's real case: PC clock is +80s fast; delivery is 600s in the future on the server.
    const serverNow = 1_798_646_068_000;
    const serverAt = serverNow + 600_000;
    const localNow = serverNow + 80_000; // PC clock 80s ahead of UTC

    const localAt = adjustDeliveryAt(serverAt, serverNow, localNow);
    // Expected: localNow + 600_000 + 1_500 = serverAt + 80_000 + 1_500
    assert.equal(localAt, localNow + 601_500);

    // At 8m58s real elapsed (when Riscy's fast clock already passed raw serverAt!), delivery is NOT due yet.
    const msg = {
      id: 'auc-4105f2b052626603',
      ledger: 'auc-4105f2b052626603-d',
      auction: 'purchased',
      express: true,
      inMailbox: false,
      attachmentsClaimed: false,
      attachment: { classTsid: 'cherry', count: 1 },
      deliveryAt: localAt,
    };
    const at8m58sLocal = localNow + 538_000;
    assert.equal(dueAuctions([msg], at8m58sLocal).length, 0, 'must not spawn frog 62s early on fast PC clock');
    assert.ok(nextAuction([msg], at8m58sLocal, { future: true }), 'still scheduled for future');

    // Once full 10m + 1.5s real time has elapsed, delivery IS due!
    const at10m02sLocal = localNow + 602_000;
    assert.equal(dueAuctions([msg], at10m02sLocal).length, 1, 'spawns frog once server deliver_at has truly passed');
  });

  it('handles slow PC clocks and already-due deliveries without adding extra delay', () => {
    const serverNow = 1_798_646_068_000;
    const localNow = serverNow - 90_000; // PC clock 90s slow
    assert.equal(adjustDeliveryAt(serverNow + 600_000, serverNow, localNow), localNow + 601_500);

    // Already due on server (30s ago): maps to localNow - 30s with zero extra buffer.
    assert.equal(adjustDeliveryAt(serverNow - 30_000, serverNow, localNow), localNow - 30_000);
    // Missing serverNow falls back cleanly to raw serverAt.
    assert.equal(adjustDeliveryAt(serverNow + 60_000, 0, localNow), serverNow + 60_000);
  });

  it('wires 409-early backoff in auctions-feature.js, mail-courier-feature.js, and LedgerAuction.php', () => {
    const aucSrc = readFileSync(join(ROOT, 'public/js/features/auctions-feature.js'), 'utf8');
    assert.match(aucSrc, /r\.data\?\.why === 'early'/);
    assert.match(aucSrc, /adjustDeliveryAt\(d\.at, sNow, localNow\)/);
    assert.match(aucSrc, /clockOffset = localNow - sNow/);

    const frogSrc = readFileSync(join(ROOT, 'public/js/features/mail-courier-feature.js'), 'utf8');
    assert.match(frogSrc, /sameMsgMoved/);
    assert.match(frogSrc, /if \(!ok\) \{\s*failed \+= 1;/);

    if (HAS_SITE) {
      const phpSrc = readFileSync(sitePath('src/LedgerAuction.php'), 'utf8');
      assert.match(phpSrc, /self::refused\('early', self::TEXT_EARLY\) \+ \['at' => \$deliverAt \* 1000, 'now' => \$now \* 1000\]/);
    }
  });
});

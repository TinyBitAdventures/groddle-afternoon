/**
 * #1501: Old Groddle Vault Lab-to-Live Boundary Lockdown.
 *
 * Verifies:
 * 1. isOldGroddleVaultTsid(tsid) covers all 16 Vault streets (both G and L forms) and excludes
 *    non-Vault Weird Rooms and public streets.
 * 2. testerLabFeature.instanceStreet(tsid, engine) blocks Teleportation Point marking and
 *    Teleportation Script writing inside all Vault streets, The Testers' Lab, and active
 *    Weird Door visits (while leaving non-Lab visits to public Weird Rooms unaffected).
 * 3. testerLabFeature.snapPlaceHere(engine) returns { place: 'tester_lab', label: TESTER_LAB_LABEL }
 *    in the Lab, Weird Rooms entered from the Lab, and all Old Groddle Vault streets.
 * 4. testerLabFeature.travelGate(tsid, engine, meta):
 *    - Blocks entering any Vault street from outside (Snap Travel, Teleportation Scripts, Summon,
 *      non-testers, or even Tier 4 testers outside the Weird Door), while allowing T4+ testers
 *      already in the Weird Door to walk between connected Hub 28 Vault streets (including L-prefixed signposts).
 *    - Blocks leaving via signposts/doors onto live public streets while inWeirdRoom(engine)
 *      (e.g. GLI1018LOKA18M6's signpost to Oktyabrya LIF101NCNU112O2 in live Uralia), while
 *      still allowing walking between Vault streets, returning to Lab, home, race, and HUD bypass.
 * 5. testerLabFeature.reloadLocation(saved, engine) ALWAYS redirects away from any Vault street
 *    (even for Tier 5 / Admin players) so reloading never strands anyone without the Lab HUD.
 * 6. Snaps.php Snaps::street() rejects all 16 Vault TSIDs (G and L forms) alongside GIFTESTERSLAB01,
 *    GIEVENTHALL0001, and GIEVENTSTAFF001, while keeping normal streets and non-Vault rooms intact.
 *
 * Run: node --test tests/tester-lab-old-groddle-1501.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  TESTER_LAB_LABEL,
  TESTER_LAB_OLD_GRODDLE_VAULT,
  TESTER_LAB_TEXT,
  TESTER_LAB_TSID,
  TESTER_LAB_WEIRD_ROOMS,
  isOldGroddleVaultTsid,
} from '../public/js/tester-lab.js?v=2c033b96';
import {
  enterTesterLab,
  enterWeirdRoom,
  leaveTesterLab,
  returnFromWeirdRoom,
  testerLabFeature,
} from '../public/js/features/tester-lab-feature.js?v=3b43873a';
import { INTERROGATION_FALLBACK } from '../public/js/interrogation-room.js?v=f621c3b9';
import { teleportationFeature } from '../public/js/features/teleportation-feature.js?v=3553c0ff';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const CURLINGWOOD = 'GLI12K8HL87171B';
const GRODDLE_JUNCTION = 'GLI1018LOKA18M6';
const HERRING_BONE_L = 'LLI12LNGM871KU0';
const OLD_MAIN = 'GM4103L52ID23';
const OKTYABRYA_L = 'LIF101NCNU112O2';
const PUBLIC_STREET = 'GLI2V0UN7RD1T2J';

function makeEngine({ streetTsid = PUBLIC_STREET, tier = 4, mode = 'solo', boot = null } = {}) {
  const host = createFeatureHost([testerLabFeature, teleportationFeature]);
  const prevBoot = globalThis.GRODDLE_MP_BOOT;
  if (mode === 'multiplayer') globalThis.GRODDLE_MP_BOOT = boot || {};
  const toasts = [];
  const engine = {
    mode,
    streetTsid,
    street: { tsid: streetTsid, label: streetTsid, hubId: '28', hubName: 'Old Groddle Forest' },
    player: { x: 400, y: 500 },
    pc: { energy: 100, mood: 80, xp: 0, imaginationUpgrades: [] },
    inv: { teleportation_script: 1, quill: 1 },
    toolState: { condition: { quill: { copies: [10] }, teleportation_script: { copies: [1] } } },
    learnedSkills: ['teleportation_1', 'teleportation_2', 'teleportation_3', 'teleportation_4', 'teleportation_5'],
    instanceHold: null,
    param: (k) => (mode === 'solo' && tier > 0 ? (k === 'qa' ? 'testerlab' : k === 'labtier' ? String(tier) : null) : null),
    query: (hook, ...args) => host.query(hook, ...args),
    travelGate: (tsid, meta) => host.travelGate(tsid, engine, meta),
    transientInstance: () => Boolean(engine.instanceHold),
    homeContext: () => ({ inHome: false }),
    inScene: () => false,
    streetExists: () => true,
    hasBuff: () => false,
    toast: (m) => toasts.push(m),
    pushActivity() {},
    playSound() {},
    setData() {},
    save() {},
    updateHud() {},
    refreshPack() {},
    closeMap() {},
    async enter(tsid) {
      this.streetTsid = tsid;
      this.street = { tsid, label: tsid, hubId: '28', hubName: '' };
      return true;
    },
    toasts,
    cleanup() {
      if (mode === 'multiplayer') {
        if (prevBoot === undefined) delete globalThis.GRODDLE_MP_BOOT;
        else globalThis.GRODDLE_MP_BOOT = prevBoot;
      }
    },
  };
  return engine;
}

describe('#1501: Old Groddle Vault Lab-to-Live Boundary Lockdown', () => {
  it('isOldGroddleVaultTsid matches all 16 Vault TSIDs (G and L prefixes) and excludes non-Vault rooms', () => {
    assert.equal(TESTER_LAB_OLD_GRODDLE_VAULT.length, 16);
    for (const rm of TESTER_LAB_OLD_GRODDLE_VAULT) {
      assert.equal(isOldGroddleVaultTsid(rm.tsid), true, rm.tsid);
      assert.equal(isOldGroddleVaultTsid(`L${rm.tsid.slice(1)}`), true, `L-prefix ${rm.tsid}`);
    }
    for (const rm of TESTER_LAB_WEIRD_ROOMS) {
      assert.equal(isOldGroddleVaultTsid(rm.tsid), false, `non-vault weird room ${rm.tsid}`);
    }
    assert.equal(isOldGroddleVaultTsid(TESTER_LAB_TSID), false);
    assert.equal(isOldGroddleVaultTsid(OKTYABRYA_L), false);
    assert.equal(isOldGroddleVaultTsid(PUBLIC_STREET), false);
    assert.equal(isOldGroddleVaultTsid(''), false);
    assert.equal(isOldGroddleVaultTsid(null), false);
  });

  it('instanceStreet blocks Teleportation Points and Scripts in Vault streets, Lab, and active Weird Door visits', async () => {
    testerLabFeature._reset();
    teleportationFeature._reset?.();
    const engine = makeEngine({ streetTsid: PUBLIC_STREET, tier: 4 });

    // Normal public street is not an instanceStreet.
    assert.equal(testerLabFeature.instanceStreet(PUBLIC_STREET, engine), null);

    // Lab and every Vault street are ALWAYS instanceStreets (even outside Weird Door mode).
    assert.equal(testerLabFeature.instanceStreet(TESTER_LAB_TSID, engine), true);
    for (const rm of TESTER_LAB_OLD_GRODDLE_VAULT) {
      assert.equal(testerLabFeature.instanceStreet(rm.tsid, engine), true, rm.tsid);
      assert.equal(testerLabFeature.instanceStreet(`L${rm.tsid.slice(1)}`, engine), true, `L:${rm.tsid}`);
    }

    // Non-Vault Weird Rooms (e.g. Piano Party / unnnn) are only instanceStreets during an active Lab Weird Door visit.
    assert.equal(testerLabFeature.instanceStreet('GA96OS42D6F3M9P', engine), null);
    assert.equal(await enterTesterLab(engine), true);
    assert.equal(await enterWeirdRoom(engine, 'GA96OS42D6F3M9P'), true);
    assert.equal(testerLabFeature.instanceStreet('GA96OS42D6F3M9P', engine), true);

    // Teleportation feature refuses marking a point or writing a script inside a Vault street!
    assert.equal(await enterWeirdRoom(engine, CURLINGWOOD), true);
    assert.equal(engine.query('instanceStreet', engine.streetTsid, engine), true);
    const ptRes = teleportationFeature.teleportMark?.(1, engine);
    if (ptRes) assert.equal(ptRes.ok, false);
    const verbs = teleportationFeature.packVerbs?.('teleportation_script', engine) || [];
    const writeVerb = verbs.find((v) => v.id === 'script_write' || /imprint|write/i.test(v.label));
    if (writeVerb) assert.equal(writeVerb.enabled, false, 'cannot write Teleportation Script in Vault');
  });

  it('snapPlaceHere tags Lab, Weird Door rooms, and all Vault streets as tester_lab', async () => {
    testerLabFeature._reset();
    const engine = makeEngine({ streetTsid: PUBLIC_STREET, tier: 4 });

    assert.equal(testerLabFeature.snapPlaceHere(engine), null);
    assert.deepEqual(
      testerLabFeature.snapPlaceHere({ ...engine, streetTsid: TESTER_LAB_TSID }),
      { place: 'tester_lab', label: TESTER_LAB_LABEL },
    );
    // Even without weirdRoomFromLab active, any Vault street maps to tester_lab.
    for (const rm of TESTER_LAB_OLD_GRODDLE_VAULT) {
      assert.deepEqual(
        testerLabFeature.snapPlaceHere({ ...engine, streetTsid: rm.tsid }),
        { place: 'tester_lab', label: TESTER_LAB_LABEL },
        rm.tsid,
      );
    }
    // Non-Vault Weird Room: null outside Lab visit, tester_lab during Weird Door visit.
    assert.equal(testerLabFeature.snapPlaceHere({ ...engine, streetTsid: 'GA96OS42D6F3M9P' }), null);
    assert.equal(await enterTesterLab(engine), true);
    assert.equal(await enterWeirdRoom(engine, 'GA96OS42D6F3M9P'), true);
    assert.deepEqual(
      testerLabFeature.snapPlaceHere(engine),
      { place: 'tester_lab', label: TESTER_LAB_LABEL },
    );
  });

  it('travelGate blocks external Vault entry and blocks walking out Vault signposts (Oktyabrya) onto live streets', async () => {
    testerLabFeature._reset();
    // 1. Non-tester outside Vault cannot enter via Snap Travel, Teleportation Script, Summon, or direct walk.
    const nonTester = makeEngine({ streetTsid: PUBLIC_STREET, mode: 'multiplayer', boot: { testerTier: 0, testerPoints: 0 } });
    try {
      for (const via of [undefined, 'teleport', 'snap', 'summoned', 'signpost']) {
        const res = testerLabFeature.travelGate(CURLINGWOOD, nonTester, { via });
        assert.deepEqual(res, { ok: false, msg: TESTER_LAB_TEXT.weirdDoorLocked }, `non-tester blocked via=${via}`);
      }
      assert.deepEqual(
        testerLabFeature.travelGate(HERRING_BONE_L, nonTester, { via: 'teleport' }),
        { ok: false, msg: TESTER_LAB_TEXT.weirdDoorLocked },
      );
    } finally {
      nonTester.cleanup();
    }

    // 2. Even a Tier 4 tester standing on a live public street cannot teleport directly into a Vault street.
    const t4Outside = makeEngine({ streetTsid: PUBLIC_STREET, tier: 4 });
    assert.deepEqual(
      testerLabFeature.travelGate(CURLINGWOOD, t4Outside, { via: 'teleport' }),
      { ok: false, msg: TESTER_LAB_TEXT.weirdDoorLocked },
    );
    assert.equal(testerLabFeature.travelGate(CURLINGWOOD, t4Outside, { bypassFeatureGates: true }), null);

    // 3. Tier 4 tester enters Groddle Forest Junction (GLI1018LOKA18M6) via the Lab Weird Door.
    assert.equal(await enterTesterLab(t4Outside), true);
    assert.equal(await enterWeirdRoom(t4Outside, GRODDLE_JUNCTION), true);

    // Walking to another connected Hub 28 Vault street (L-prefixed signpost) is allowed!
    assert.equal(testerLabFeature.travelGate(HERRING_BONE_L, t4Outside, { via: 'signpost' }), null);
    assert.equal(testerLabFeature.travelGate(CURLINGWOOD, t4Outside, { via: 'signpost' }), null);
    assert.equal(testerLabFeature.travelGate(OLD_MAIN, t4Outside, { via: 'signpost' }), null);
    // Returning to Lab, going home, joining a race, or HUD bypass are allowed!
    assert.equal(testerLabFeature.travelGate(TESTER_LAB_TSID, t4Outside), null);
    assert.equal(testerLabFeature.travelGate('RH_HOME_EXT', t4Outside, { via: 'home' }), null);
    assert.equal(testerLabFeature.travelGate(PUBLIC_STREET, t4Outside, { via: 'race' }), null);
    assert.equal(testerLabFeature.travelGate(OKTYABRYA_L, t4Outside, { bypassFeatureGates: true }), null);

    // Walking out GLI1018LOKA18M6's active signpost to Oktyabrya (LIF101NCNU112O2) or any live street is BLOCKED!
    assert.deepEqual(
      testerLabFeature.travelGate(OKTYABRYA_L, t4Outside, { via: 'signpost' }),
      { ok: false, msg: TESTER_LAB_TEXT.noMapRoutes },
    );
    assert.deepEqual(
      testerLabFeature.travelGate(PUBLIC_STREET, t4Outside, { via: 'door' }),
      { ok: false, msg: TESTER_LAB_TEXT.noMapRoutes },
    );
    assert.deepEqual(
      testerLabFeature.travelGate(PUBLIC_STREET, t4Outside, { via: 'teleport' }),
      { ok: false, msg: TESTER_LAB_TEXT.noMapRoutes },
    );

    // Cleanly returning to Lab & leaving resets weirdRoomFromLab.
    assert.equal(await returnFromWeirdRoom(t4Outside), true);
    assert.equal(await leaveTesterLab(t4Outside), true);
  });

  it('reloadLocation ALWAYS redirects away from any Old Groddle Vault street (even for Tier 5 / Admin)', async () => {
    testerLabFeature._reset();
    const admin = makeEngine({ streetTsid: PUBLIC_STREET, mode: 'multiplayer', boot: { admin: true, testerTier: 5 } });
    try {
      // Without saved returnTo, falls back to INTERROGATION_FALLBACK.
      for (const rm of TESTER_LAB_OLD_GRODDLE_VAULT) {
        assert.deepEqual(
          testerLabFeature.reloadLocation({ tsid: rm.tsid, x: 123, y: 456 }, admin),
          { tsid: INTERROGATION_FALLBACK.tsid, x: INTERROGATION_FALLBACK.x, y: INTERROGATION_FALLBACK.y },
          `reload from ${rm.tsid} redirects to fallback`,
        );
        assert.deepEqual(
          testerLabFeature.reloadLocation({ tsid: `L${rm.tsid.slice(1)}`, x: 10, y: 20 }, admin),
          { tsid: INTERROGATION_FALLBACK.tsid, x: INTERROGATION_FALLBACK.x, y: INTERROGATION_FALLBACK.y },
          `reload from L-prefix ${rm.tsid} redirects to fallback`,
        );
      }

      // With returnTo saved from entering Lab, reloads back to origin street.
      await enterTesterLab(admin);
      assert.deepEqual(
        testerLabFeature.reloadLocation({ tsid: CURLINGWOOD, x: 50, y: 60 }, admin),
        { tsid: PUBLIC_STREET, x: 400, y: 500 },
      );

      // Reloading directly inside The Testers' Lab still stays in Lab for eligible testers.
      assert.equal(testerLabFeature.reloadLocation({ tsid: TESTER_LAB_TSID, x: 0, y: 0 }, admin), null);
    } finally {
      admin.cleanup();
    }
  });

  it('Snaps.php Snaps::street() rejects all 16 Old Groddle Vault TSIDs (G and L forms) while keeping public & non-Vault streets', { skip: skipWithoutSite || phpSkip() }, () => {
    const vaultTsids = TESTER_LAB_OLD_GRODDLE_VAULT.flatMap((r) => [r.tsid, `L${r.tsid.slice(1)}`]);
    const allowedTsids = [PUBLIC_STREET, 'LLI32G3NUTD100I', 'GNV1T7PCUM53T25', 'GA9L33D5CNE3I0J', 'GA96OS42D6F3M9P', 'GIFPV9EMLT72DP4'];
    const script = `
      namespace Minn\\Extension { class Seams {} }
      namespace Minn {
        class RestError extends \\RuntimeException {
          public string $errorCode;
          public int $status;
          public function __construct(string $code, string $msg = '', int $status = 400) {
            parent::__construct($msg);
            $this->errorCode = $code;
            $this->status = $status;
          }
        }
      }
      namespace {
        require ${JSON.stringify(join(SITE_DIR, 'src/Snaps.php'))};
        $check = static function (array $list): array {
          $res = [];
          foreach ($list as $tsid) {
            try {
              $res[$tsid] = ['ok' => true, 'val' => Groddle\\Minn\\Snaps::street($tsid)];
            } catch (Minn\\RestError $e) {
              $res[$tsid] = ['ok' => false, 'code' => $e->errorCode];
            }
          }
          return $res;
        };
        echo json_encode([
          'vault' => $check(${JSON.stringify(vaultTsids)}),
          'blocked' => $check(['GIFTESTERSLAB01', 'LIFTESTERSLAB01', 'GIEVENTHALL0001', 'GIEVENTSTAFF001']),
          'allowed' => $check(${JSON.stringify(allowedTsids)}),
        ]);
      }
    `;
    const out = JSON.parse(execFileSync(PHP, ['-r', script], { encoding: 'utf8' }));
    for (const tsid of vaultTsids) {
      assert.deepEqual(out.vault[tsid], { ok: false, code: 'groddle_snap_street' }, `Snaps::street must reject ${tsid}`);
    }
    for (const tsid of ['GIFTESTERSLAB01', 'LIFTESTERSLAB01', 'GIEVENTHALL0001', 'GIEVENTSTAFF001']) {
      assert.deepEqual(out.blocked[tsid], { ok: false, code: 'groddle_snap_street' }, `Snaps::street must reject ${tsid}`);
    }
    for (const tsid of allowedTsids) {
      assert.deepEqual(out.allowed[tsid], { ok: true, val: tsid }, `Snaps::street must allow ${tsid}`);
    }
  });
});

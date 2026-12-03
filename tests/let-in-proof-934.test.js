/**
 * #934 (R31): a visitor let into a house (no key) who stayed inside past ten minutes saw the house go
 * bare at the owner's next change. The let-in proof (server homes.go insideProof, homeInLife 10 min)
 * was renewed only with a new visit pass (home_pass_ok "inside"), and the game asked for one only 25
 * minutes in (site Neighbours::PASS_TTL 1800 s, neighbours-mp.js VISIT_PASS_EARLY_MS). From minute 10
 * to 25 insideProof() was '', so refreshHome's read went out without ?in=, the site's forVisitor
 * stripped the decor, and rebuildRoom drew a bare house. Now the keeper asks for a fresh proof before
 * it runs out (the pass sent again; the server answers with a fresh "inside" while you are let in),
 * and a read without the house never replaces the furnished one (only home_out does).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import * as mp from '../public/js/neighbours-mp.js?v=c66d993b';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const MIN = 60 * 1000;

/** A proof shaped as homes.go insideProof signs it (the game reads only the claims). */
function proof(owner, visitor, nowMs, lifeS, at = 'house') {
  const iat = Math.floor(nowMs / 1000);
  const body = Buffer.from(JSON.stringify({ k: 'house_in', sub: visitor, o: owner, at, iat, exp: iat + lifeS })).toString('base64url');
  return `${body}.c2ln`;
}

describe('#934: a let-in visitor keeps the house while still inside', () => {
  it('the proof is asked for again before the server\'s life for it runs out', { skip: skipWithoutServer }, () => {
    const go = readFileSync(serverPath('homes.go'), 'utf8');
    const inLifeMin = Number(go.match(/homeInLife\s*=\s*(\d+)\s*\*\s*time\.Minute/)[1]);
    assert.ok(mp.INSIDE_PROOF_EARLY_MS > mp.VISIT_PASS_RETRY_MS * mp.VISIT_PASS_TRIES, 'every ask fits before it runs out');
    assert.ok(mp.INSIDE_PROOF_EARLY_MS < inLifeMin * MIN);
  });

  it('eleven minutes inside, the game still holds a let-in proof to read the house with', async () => {
    let t = 10_000_000_000;
    const fetched = [];
    const keeper = mp.createVisitPassKeeper({
      now: () => t,
      fetchView: async (owner) => { fetched.push(owner); return { pass: 'p2', passTtl: 1800 }; },
      onView: (owner) => mp.rememberInside(owner, proof(owner, 9, t, 600), t),
    });
    // Let in: home_let_in brings the proof (10 minutes), the visit pass is 30 minutes.
    assert.equal(mp.rememberInside(7, proof(7, 9, t, 600), t), true);
    keeper.start(7, { pass: 'p1', passTtl: 1800 });
    t += 11 * MIN;
    keeper.tick(); // every frame of the visit
    await new Promise((r) => setTimeout(r, 0));
    assert.notEqual(mp.insideProof(7, t), '', `no let-in proof at minute 11 (pass renewals asked: ${fetched.length}): the owner's next home refresh reads the house from outside`);
    mp.forgetInside(7);
  });

  it('the pass held is sent again two minutes before the proof runs out, and the fresh proof lasts the visit', async () => {
    let t = 20_000_000_000;
    let resent = 0;
    let fetched = 0;
    let serverLetsIn = true;
    const keeper = mp.createVisitPassKeeper({
      now: () => t,
      fetchView: async () => { fetched += 1; return { pass: 'p2', passTtl: 1800 }; },
      onView: () => {},
      // The server's answer to the pass sent again (homes.go pass: "inside" while let in).
      onResend: (owner) => {
        resent += 1;
        if (serverLetsIn) mp.rememberInside(owner, proof(owner, 9, t, 600), t);
        return true;
      },
    });
    mp.rememberInside(8, proof(8, 9, t, 600), t);
    // An hour's pass (homes.go homePassLife), so the pass itself is not renewed in this test's span.
    keeper.start(8, { pass: 'p1', passTtl: 3600 });
    // Minute 7: nothing yet.
    t += 7 * MIN;
    keeper.tick();
    assert.equal(resent, 0);
    // Every frame from minute 8.5 to 24: always a proof, each renewed about every 8 minutes, no site read.
    for (let m = 8.5; m < 24; m += 0.5) {
      t = 20_000_000_000 + m * MIN;
      keeper.tick();
      assert.notEqual(mp.insideProof(8, t), '', `no proof at minute ${m}`);
    }
    assert.equal(resent, 2, 'at about minutes 8.5 and 16.5');
    assert.equal(fetched, 0, 'the pass held does it, no read of the site');
    // No longer let in (the server sends no "inside"): asked at most three times, 15 s apart, then never.
    serverLetsIn = false;
    const before = resent;
    for (let s = 0; s < 20 * 60; s += 1) {
      t += 1000;
      keeper.tick();
    }
    assert.equal(keeper.fresh, true, 'still within the pass');
    assert.equal(resent - before, mp.VISIT_PASS_TRIES);
    keeper.stop();
    mp.forgetInside(8);
  });

  it('nothing is asked for a key-holder or anyone not let in (no proof held)', () => {
    let t = 30_000_000_000;
    let asked = 0;
    const keeper = mp.createVisitPassKeeper({ now: () => t, fetchView: async () => { asked += 1; return null; }, onView: () => {}, onResend: () => { asked += 1; return true; } });
    keeper.start(11, { pass: 'p1', passTtl: 1800 });
    for (let m = 0; m < 20; m += 1) {
      t += MIN;
      keeper.tick();
    }
    assert.equal(asked, 0);
  });

  it('a proof that ran out is never used, and the soonest end is what the keeper watches', () => {
    const t = 40_000_000_000;
    mp.rememberInside(12, proof(12, 9, t, 600), t);
    mp.rememberInside(12, proof(12, 9, t - 5 * MIN, 600, 'apartment'), t - 5 * MIN);
    assert.equal(mp.insideProofUntil(12), (Math.floor((t - 5 * MIN) / 1000) + 600) * 1000);
    assert.equal(mp.insideProof(12, t + 6 * MIN, mp.INSIDE_APARTMENT), '');
    assert.equal(mp.insideQuery(12, '?', t + 11 * MIN), '');
    assert.ok(mp.insideProofUntil(12) > 0, 'kept, so it is replaced rather than forgotten');
    mp.forgetInside(12);
    assert.equal(mp.insideProofUntil(12), 0);
  });

  it('a read without the house never takes a furnished house away (only home_out does)', () => {
    const shown = { inside: true, insideApartment: false };
    assert.equal(mp.lostInside(shown, { inside: false, insideApartment: false }), true);
    assert.equal(mp.lostInside(shown, { inside: true, insideApartment: false }), false);
    assert.equal(mp.lostInside({ inside: false, insideApartment: true }, { inside: false, insideApartment: false }), true);
    assert.equal(mp.lostInside({ inside: false, insideApartment: false }, { inside: false, insideApartment: false }), false);
    // neighbours-mp-feature's refreshHome holds such a read back.
    const src = readFileSync(new URL('../public/js/features/neighbours-mp-feature.js', import.meta.url), 'utf8');
    const refresh = src.slice(src.indexOf('async function refreshHome('), src.indexOf('async function rebuildRoom('));
    assert.ok(refresh.indexOf('lostInside(visit.view, view)') > 0 && refresh.indexOf('lostInside(visit.view, view)') < refresh.indexOf('visit.view = view'), 'refreshHome checks before it takes the read');
  });
});

/**
 * #818: a shrine picture that stalled bounced a whole street trip.
 *
 * Live (Firefox, v0.82.0, online): Langden Abbey -> GPS arrow -> Tillymurry Hurry. The access log
 * shows the street file fetched, then Tillymurry's Grendaline shrine sheet asked for, asked again
 * with &retry=2 and &retry=3 (textures.js #768: a picture with no answer in 20 s fails as stalled,
 * then retries). enterStreet awaited spawnShrine -> ensureShrineTextures -> loadTexture with no
 * catch, so the stall threw out of the trip; tripWithRetry (street-trip.js) tried again at once,
 * the picture was still inside its 1 s wait (textures.js retryIfDue) and the same failure came
 * back; R46's restore put the player back on Langden Abbey.
 *
 * Now (js/late-art.js): the street waits a short while for the shrine's sheet and is shown without
 * it, the shrine standing up when its art comes; and the trip waits a moment before its second try
 * (TRIP_RETRY_WAIT_MS), so a picture that had just failed is asked for afresh.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { TRIP_RETRY_WAIT_MS, tripWithRetry } from '../public/js/street-trip.js?v=4167dd6b';
import { LoadTimeout, RETRY_WAITS_MS } from '../public/js/load-retry.js?v=477aa7a7';
import { artWhenItArrives, settledWithin } from '../public/js/late-art.js?v=3c385ba1';

const root = join(import.meta.dirname, '..');
const LANGDEN = 'GCR111KI08O1HLB';
const TILLYMURRY = 'GCR1985LIRK12N4';

/** textures.js's rule for one source: a failed try rejects; asked again inside its wait it hands back the same rejection. */
function pictureSource({ comesOnRetry = false } = {}) {
  let failedAt = 0;
  let promise = null;
  let tries = 0;
  return {
    get tries() { return tries; },
    ask(now = Date.now()) {
      if (!promise || (failedAt && now - failedAt >= RETRY_WAITS_MS[0])) {
        tries += 1;
        if (comesOnRetry && tries > 1) {
          failedAt = 0;
          promise = Promise.resolve('grendaline_open.webp');
        } else {
          promise = Promise.reject(new LoadTimeout(20_000, 'grendaline_open.webp'));
          promise.catch(() => {});
          failedAt = now;
        }
      }
      return promise;
    },
  };
}

function tripModel(enterStreet) {
  const at = { street: LANGDEN };
  const said = [];
  const run = tripWithRetry({
    label: 'Tillymurry Hurry',
    load: () => enterStreet(at, TILLYMURRY),
    snapshot: () => ({ street: at.street }),
    changed: (was) => at.street !== was.street,
    restore: async (was) => { at.street = was.street; },
    say: (line) => said.push(line),
  }).then((v) => v, (err) => err.name);
  return { at, said, run };
}

it('a street whose shrine picture keeps failing is still reached, and the shrine waits for its art', async () => {
  const sheet = pictureSource();
  let placed = 0;
  // game.js enterStreet, cut to what matters: the street is swapped in, the shrine spawned under a short wait.
  const enterStreet = async (at, tsid) => {
    at.street = tsid;
    const shrine = artWhenItArrives(() => sheet.ask(), { gone: () => at.street !== tsid, waits: [5, 5, 5], pause: (ms) => new Promise((r) => setTimeout(r, ms)) })
      .then((ok) => { if (ok) placed += 1; });
    await settledWithin(shrine, 30);
    return tsid;
  };
  const { at, said, run } = tripModel(enterStreet);
  const arrived = await run;
  assert.equal(at.street, TILLYMURRY, `bounced to ${at.street}; said ${JSON.stringify(said)}`);
  assert.equal(arrived, TILLYMURRY);
  assert.deepEqual(said, []);
  assert.equal(placed, 0, 'no shrine without its art');
});

it('the trip waits past the picture\'s retry wait before its second try (the old load shape)', async () => {
  assert.ok(TRIP_RETRY_WAIT_MS > RETRY_WAITS_MS[0], 'the trip\'s wait runs past textures.js\'s first retry wait');
  // A load that awaits the picture bare (the shape before this fix): the second try asks afresh and gets it.
  const sheet = pictureSource({ comesOnRetry: true });
  const enterStreet = async (at, tsid) => { at.street = tsid; await sheet.ask(); return tsid; };
  const { at, said, run } = tripModel(enterStreet);
  const arrived = await run;
  assert.equal(arrived, TILLYMURRY, `said ${JSON.stringify(said)}`);
  assert.equal(at.street, TILLYMURRY);
  assert.equal(sheet.tries, 2, 'the picture was asked for afresh');
});

it('tripWithRetry waits before the second try only', async () => {
  const waits = [];
  let n = 0;
  const out = await tripWithRetry({ load: async () => { n += 1; if (n === 1) throw new Error('Failed to fetch'); return 'ok'; }, wait: async (ms) => { waits.push(ms); } });
  assert.equal(out, 'ok');
  assert.deepEqual(waits, [TRIP_RETRY_WAIT_MS]);
  const none = [];
  await tripWithRetry({ load: async () => 'ok', wait: async (ms) => { none.push(ms); } });
  assert.deepEqual(none, [], 'a trip that works at once never waits');
});

it('enterStreet never lets the shrine\'s art throw out of the trip (source pin)', () => {
  const src = readFileSync(join(root, 'public/game.js'), 'utf8');
  const enter = src.slice(src.indexOf('async function enterStreet('), src.indexOf('async function travelTo('));
  assert.doesNotMatch(enter, /await spawnShrine\(/, 'enterStreet no longer awaits the shrine bare');
  assert.match(enter, /await settledWithin\(spawnShrine\(/, 'it waits a short while for it');
  const spawn = src.slice(src.indexOf('async function spawnShrine('), src.indexOf('function spawnVendorNpc('));
  assert.match(spawn, /artWhenItArrives\(\(\) => ensureShrineTextures\(/, 'the sheet is asked for again until it comes');
  assert.match(spawn, /if \(!ready \|\| gone\(\)\) return null;/, 'a street left meanwhile gets no shrine');
});

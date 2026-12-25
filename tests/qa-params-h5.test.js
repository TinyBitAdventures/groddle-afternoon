/**
 * H5: QA/Demo URL params must be blocked on live multiplayer (/play/online/ on non-local hosts),
 * both by re-stripping location.search in online-boot.js enter() before game.js loads, and via
 * qaParam() / qaSearchParams() backed by qaHandlesAllowed() inside game.js.
 *
 * Run: node --test tests/qa-params-h5.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { qaHandlesAllowed } from '../public/js/qa-gate.js?v=49b01be4';
import { stripOnlineSearch } from '../public/js/online-boot.js?fresh=h5';

const root = join(import.meta.dirname, '..');
const gameSrc = readFileSync(join(root, 'public/game.js'), 'utf8');
const bootSrc = readFileSync(join(root, 'public/js/online-boot.js'), 'utf8');

function buildQaParamHelper({ mode, hostname, search }) {
  const start = gameSrc.indexOf('let cachedSearchRaw = null;');
  const end = gameSrc.indexOf('function dametimeDisplayNow()', start);
  assert.ok(start > 0 && end > start, 'found searchParams / qaParam helper block in game.js');
  const snippet = `${gameSrc.slice(start, end)}\n({ qaParam, qaSearchParams });`;
  return vm.runInNewContext(snippet, {
    URLSearchParams,
    location: { search },
    qaHandlesAllowed: () => qaHandlesAllowed({ mode, hostname }),
  });
}

describe('H5: QA/demo URL params gated on live multiplayer', () => {
  it('qaParam returns null and qaSearchParams is empty on live multiplayer (groddleafternoon.com)', () => {
    const { qaParam, qaSearchParams } = buildQaParamHelper({
      mode: 'multiplayer',
      hostname: 'groddleafternoon.com',
      search: '?maptravel=free&harvestroll=0&animalroll=0&questdemo=winter&jumpdemo=3&homedemo=owned&paradiseticket=all&beardemo=all&leveldemo=1&vitalsdemo=100,100&streetdemo=G1&halldemo=1&quoindemo=currants&quoinclass=fast&raceassist=1&racedemo=1&raceautoplay=1&resetgame=1&qa=testerlab&newday=1&awardqdemo=0',
    });
    for (const k of [
      'maptravel', 'harvestroll', 'animalroll', 'questdemo', 'jumpdemo', 'homedemo',
      'paradiseticket', 'beardemo', 'leveldemo', 'vitalsdemo', 'streetdemo', 'halldemo',
      'quoindemo', 'quoinclass', 'raceassist', 'racedemo', 'raceautoplay', 'resetgame',
      'qa', 'newday', 'awardqdemo',
    ]) {
      assert.equal(qaParam(k), null, `live MP must block ?${k}=`);
      assert.equal(qaSearchParams().has(k), false, `qaSearchParams must not expose ?${k}= on live MP`);
    }
    assert.equal([...qaSearchParams().keys()].length, 0);
  });

  it('qaParam works on localhost multiplayer and in solo everywhere', () => {
    const localMp = buildQaParamHelper({
      mode: 'multiplayer',
      hostname: 'groddle.localhost',
      search: '?maptravel=free&harvestroll=0&questdemo=winter',
    });
    assert.equal(localMp.qaParam('maptravel'), 'free');
    assert.equal(localMp.qaParam('harvestroll'), '0');
    assert.equal(localMp.qaParam('questdemo'), 'winter');

    const soloLive = buildQaParamHelper({
      mode: 'solo',
      hostname: 'groddleafternoon.com',
      search: '?maptravel=free&harvestroll=0&qa=testerlab',
    });
    assert.equal(soloLive.qaParam('maptravel'), 'free');
    assert.equal(soloLive.qaParam('harvestroll'), '0');
    assert.equal(soloLive.qaParam('qa'), 'testerlab');
  });

  it('online-boot.js stripOnlineSearch strips location.search on live hosts, keeps localhost, and runs in enter() before loading game.js', () => {
    const liveCalls = [];
    const liveScope = {
      location: { hostname: 'groddleafternoon.com', pathname: '/play/online/', search: '?maptravel=free&harvestroll=0', hash: '#keep' },
      history: { state: { s: 1 }, replaceState(st, title, url) { liveCalls.push({ st, title, url }); } },
    };
    assert.equal(stripOnlineSearch(liveScope), true);
    assert.deepEqual(liveCalls, [{ st: { s: 1 }, title: '', url: '/play/online/#keep' }]);

    const localCalls = [];
    const localScope = {
      location: { hostname: 'groddle.localhost', pathname: '/play/online/', search: '?qa=1', hash: '' },
      history: { state: null, replaceState(...a) { localCalls.push(a); } },
    };
    assert.equal(stripOnlineSearch(localScope), false);
    assert.equal(localCalls.length, 0);

    const enterAt = bootSrc.indexOf('async function enter(');
    const enterBody = bootSrc.slice(enterAt);
    const stripAt = enterBody.indexOf('stripOnlineSearch(window);');
    const gameScriptAt = enterBody.indexOf("document.createElement('script')");
    assert.ok(stripAt > 0 && gameScriptAt > stripAt, 'enter() calls stripOnlineSearch(window) before injecting game.js');
  });

  it('game.js routes engine.param, bootParams, and sensitive gameplay QA params through qaParam / qaSearchParams', () => {
    assert.match(gameSrc, /param\(name\)\s*\{\s*return qaParam\(name\);\s*\}/);
    assert.match(gameSrc, /const bootParams = qaSearchParams\(\);/);
    assert.match(gameSrc, /if \(qaParam\('maptravel'\) === 'free'\)/);
    assert.match(gameSrc, /const animalRollParam = qaSearchParams\(\)\.get\('animalroll'\);/);
    assert.match(gameSrc, /const harvestRollParam = qaParam\('harvestroll'\);/);
    assert.match(gameSrc, /if \(qaParam\('raceassist'\) === '1'\)/);
    assert.match(gameSrc, /qaParam\('racedemo'\) === '1'/);
    assert.match(gameSrc, /qaParam\('raceautoplay'\) === '1'/);
    assert.match(gameSrc, /const forced = qaParam\('quoinclass'\);/);
    assert.match(gameSrc, /qaSearchParams\(\)\.has\('memqa'\)/);
  });
});

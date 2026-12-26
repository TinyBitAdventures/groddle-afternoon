/**
 * W147 (Austin 2026-12-25, "as in Glitch"): a Chicken squeezed and a Butterfly milked by hand ascend one day.
 * npc_chicken.js removeLifePoints 1641-1672 (2,000 points; a squeeze 1436 one, an egg hatched 926 ten),
 * npc_butterfly.js 1533-1562 (400; a milking 1212 two). The realtime server's half: objects_life_test.go in
 * groddle-afternoon-server. The browser half stands at one with one use left, on a street and at home.
 * Run: node --test tests/animal-life-w147.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { ANIMAL_LIFE, ANIMAL_LIFE_COST, ASCEND, advanceYard, ascendLine, ensureAnimalLife, useAnimalLife } from '../public/js/animal-husbandry.js?v=54ff1ea2';
import { applyYardAct, normalizeYardActs } from '../public/js/yard-verbs-mp.js?v=21dea83a';
import { applyCreatureState } from '../public/js/street-creatures.js?v=de12358c';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const PUBLIC = join(import.meta.dirname, '..', 'public');
const GSJS = join(import.meta.dirname, '..', '..', 'glitch-GameServerJS', 'items');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('the life of a Chicken and a Butterfly', () => {
  it('is the source\'s, and so are its goodbyes', { skip: !existsSync(GSJS) && 'no GameServerJS' }, () => {
    const chicken = readFileSync(join(GSJS, 'npc_chicken.js'), 'utf8');
    const butterfly = readFileSync(join(GSJS, 'npc_butterfly.js'), 'utf8');
    assert.match(chicken, new RegExp(`life_points = "${ANIMAL_LIFE.npc_chicken}"`));
    assert.match(butterfly, new RegExp(`life_points = "${ANIMAL_LIFE.npc_butterfly}"`));
    assert.match(chicken.slice(chicken.indexOf('function onSqueezeComplete')), new RegExp(`^[\\s\\S]{0,400}removeLifePoints\\(pc,${ANIMAL_LIFE_COST['npc_chicken:squeeze']}\\)`));
    assert.match(chicken, new RegExp(`removeLifePoints\\(pc, ${ANIMAL_LIFE_COST['npc_chicken:hatch']}\\)`));
    assert.match(butterfly.slice(butterfly.indexOf('function onMilkComplete')), new RegExp(`^[\\s\\S]{0,400}removeLifePoints\\(pc,${ANIMAL_LIFE_COST['npc_butterfly:milk']}\\)`));
    for (const [src, cls] of [[chicken, 'npc_chicken'], [butterfly, 'npc_butterfly']]) {
      const at = src.indexOf('"ascend_to_higher_plain": [');
      const said = JSON.parse(src.slice(src.indexOf('[', at), src.indexOf(']', at) + 1).replace(/,\s*\]$/, ']'));
      assert.deepEqual([...ASCEND.lines[cls]], said);
    }
  });

  it('every animal from before starts whole, a Butterfly the Milker had worn down too', () => {
    const c = { squeezed: 5000 };
    assert.equal(useAnimalLife('npc_chicken', c, 'squeeze', { home: true }), false);
    assert.equal(c.lifePoints, 1999);
    const b = { lifePoints: 1 };
    assert.equal(useAnimalLife('npc_butterfly', b, 'milk', { home: true }), false);
    assert.equal(b.lifePoints, 398);
    assert.equal(ensureAnimalLife('npc_butterfly', b), 398, 'and is counted from then on');
    const yard = { animals: [{ id: 'a1', classId: 'npc_butterfly', state: { lifePoints: 1 } }], machines: [{ classTsid: 'butterfly_milker', x: 1, inside: 0, nextAt: 1000 }] };
    assert.equal(advanceYard(yard, 1001).some((e) => e.type === 'ascend'), false);
    assert.equal(yard.animals[0].state.lifePoints, 399);
  });

  it('goes at its last use, not one before', () => {
    const s = {};
    let n = 0;
    while (!useAnimalLife('npc_butterfly', s, 'milk', { home: true })) n += 1;
    assert.equal(n, 199);
    assert.equal(s.lifePoints, 0);
    assert.equal(useAnimalLife('npc_butterfly', {}, 'massage', { home: true }), false);
    assert.equal(useAnimalLife('npc_piggy', {}, 'nibble', { home: true }), false);
  });

  it('on a street only while there is another of its class (npc_chicken.js 1649-1653)', () => {
    const s = { lifeSince: 1, lifePoints: 1 };
    assert.equal(useAnimalLife('npc_chicken', s, 'squeeze', { population: 1 }), false);
    assert.equal(s.lifePoints, 1);
    assert.equal(useAnimalLife('npc_chicken', s, 'squeeze', { population: 2 }), true);
  });

  it('the line is plain, and by its name', () => {
    assert.equal(ascendLine('npc_chicken', 'Betty', 'squeeze'), 'Betty ascends to a higher plane, after a long and well-squeezed life.');
    assert.equal(ascendLine('npc_butterfly'), 'The butterfly ascends to a higher plane.');
  });
});

describe('at a home others visit', () => {
  const act = (over) => normalizeYardActs([{ id: 'yd-0000000000000001', kind: 'animal', target: 'a3', verb: 'squeeze', from: { id: 9, name: 'Bo' }, ...over }])[0];
  it("a visitor's use takes life in the owner's game; only the site's word ends it", () => {
    const row = { id: 'a3', classId: 'npc_chicken', state: { lifeSince: 1, lifePoints: 2 } };
    const animals = [row];
    applyYardAct({ animals }, act({}));
    applyYardAct({ animals }, act({}));
    assert.equal(row.state.lifePoints, 1, 'short of that word it stays');
    assert.equal(animals.length, 1);
    const gone = applyYardAct({ animals }, act({ what: 'ascend' }));
    assert.equal(gone.ascended, true);
    assert.equal(animals.length, 0);
    assert.equal(applyYardAct({ animals }, act({ what: 'ascend' })), null, 'once');
  });
  it('no other verb can carry that word', () => {
    assert.equal(act({ verb: 'massage', what: 'ascend' }).ascend, undefined);
    assert.equal(act({ verb: 'squeeze', what: 'anything' }).ascend, undefined);
  });

  it("the site decides from the owner's stored animal and what is waiting", { skip: (!HAS_SITE && 'no site checkout') || (!HAS_PHP && 'no php') }, () => {
    const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["HomePool", "HomeYard"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeYard as Y; ${body}`]).toString());
    const save = (animals) => JSON.stringify({ player: {}, systems: { home: { owned: true }, features: { homes: { cult: { items: [] } } } }, world: { streets: { RH_HOME_EXT: { features: { 'animal-husbandry': { animals } } } } } });
    const judge = (state, waiting, verb, id = 'a3', uses = []) => php(`echo json_encode(Y::judge(Y::rules(), json_decode(${JSON.stringify(save(state)).replaceAll('$', '\\$')}), json_decode('${JSON.stringify(waiting)}', true), json_decode('${JSON.stringify(uses)}', true), ["animalkinship_6"], "animal", "${id}", "${verb}", 1));`);
    const hen = (state) => [{ id: 'a3', classId: 'npc_chicken', x: 100, state }];
    const fly = (state) => [{ id: 'a3', classId: 'npc_butterfly', x: 100, state }];
    const waits = (verb, what = null) => ({ id: 'yd-1', kind: 'animal', target: 'a3', verb, what, took: 0, at_ms: 1 });
    assert.equal(judge(hen({ squeezed: 9000 }), [], 'squeeze').ascend, undefined, 'an animal from before is whole');
    assert.equal(judge(fly({ lifePoints: 1 }), [], 'milk').ascend, undefined);
    assert.equal(judge(hen({ lifeSince: 1, lifePoints: 2 }), [], 'squeeze').ascend, undefined);
    assert.equal(judge(hen({ lifeSince: 1, lifePoints: 1 }), [], 'squeeze').ascend, true);
    assert.equal(judge(hen({ lifeSince: 1, lifePoints: 2 }), [waits('squeeze')], 'squeeze').ascend, true, 'an act still waiting counts');
    assert.equal(judge(fly({ lifeSince: 1, lifePoints: 2 }), [waits('sing_to')], 'milk').ascend, undefined, 'and so does a song');
    assert.equal(judge(fly({ lifeSince: 1, lifePoints: 2 }), [], 'milk').ascend, true);
    assert.equal(judge(fly({ lifeSince: 1, lifePoints: 1 }), [], 'massage').ascend, undefined, 'a massage takes nothing');
    for (const verb of ['squeeze']) assert.equal(judge(hen({ lifeSince: 1, lifePoints: 1 }), [waits('squeeze', 'ascend')], verb).why, 'gone', 'the 50 iMG are paid once');
    // The daily limit still comes first: no request the rules refuse takes any life.
    assert.equal(judge(hen({ lifeSince: 1, lifePoints: 1 }), [], 'squeeze', 'a3', { 'squeeze:a3': 5 }).why, 'limit');
    const left = php(`echo json_encode(count(Y::livingRows(json_decode(${JSON.stringify(save(hen({})))}), json_decode('${JSON.stringify([waits('squeeze', 'ascend')])}', true))));`);
    assert.equal(left, 0, 'no visitor is shown one that has gone');
  });
});

it("a shared street animal's leaving is the server's word", () => {
  const s = {};
  applyCreatureState('npc_chicken', s, { gone: true, going: 4000, name: 'Betty', namer: 1 }, { now: 1000 });
  assert.deepEqual([s.sharedGone, s.sharedGoingAt, s.userName], [true, 5000, 'Betty']);
  applyCreatureState('npc_chicken', s, null, { now: 9000 });
  assert.deepEqual([s.sharedGone, s.sharedGoingAt, s.userName], [undefined, undefined, undefined]);
});

describe('in the game', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: PUBLIC });
    h.chrome = await openBrowser({ label: 'animal-life', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => { await h.chrome?.close(); await h.server?.stop(); });

  const ascend = async (query, where) => {
    const page = await (await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const cls = query.includes('butterfly') ? 'npc_butterfly' : 'npc_chicken';
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&animaldemo=ascend&animallife=1&animalautoplay=1&animalroll=0.5${query}`, { timeout: 120_000 });
    const data = (k) => page.evaluate((key) => document.querySelector('#game-root canvas, canvas').dataset[key], k);
    await page.waitForFunction(() => [...document.querySelectorAll('canvas')].some((c) => c.dataset.animalAscended), null, { timeout: 90_000 });
    assert.equal(await data('animalAscended'), `${cls}:${where}`);
    // The first Feat's and the skills' badge cards come over it: closed as they come.
    await page.evaluate(() => setInterval(() => document.querySelector('[data-award-close], [data-award-next]')?.click(), 100));
    await page.waitForTimeout(1500);
    if (process.env.ASCEND_SHOTS) await page.screenshot({ path: join(process.env.ASCEND_SHOTS, `${cls}-${where}-goodbye.png`) });
    const text = await page.evaluate(() => [...window.groddleQA.notify.entries(), ...window.groddleQA.notify.notices()].map((n) => n.text).join('\n'));
    assert.match(text, /ascends to a higher plane, after a long and well-(squeezed|milked) life/);
    assert.equal(await data('animalCrowdLeaving'), '1');
    await page.waitForTimeout(4100);
    if (process.env.ASCEND_SHOTS) await page.screenshot({ path: join(process.env.ASCEND_SHOTS, `${cls}-${where}-puff.png`) });
    await page.waitForFunction(() => [...document.querySelectorAll('canvas')].some((c) => c.dataset.animalCrowdGone === '1'), null, { timeout: 10_000 });
    if (process.env.ASCEND_SHOTS) await page.screenshot({ path: join(process.env.ASCEND_SHOTS, `${cls}-${where}-gone.png`) });
    const out = { extra: await data('extraAnimals'), errors };
    await page.close();
    return out;
  };
  for (const [name, query, where] of [
    ['a street Chicken squeezed', '', 'street'],
    ['a street Butterfly milked', '&animalascend=butterfly', 'street'],
    ['a Chicken of yours at home', '&homedemo=home', 'own'],
    ['a Butterfly of yours at home', '&homedemo=home&animalascend=butterfly', 'own'],
  ]) {
    it(name, { timeout: 200_000 }, async () => {
      const got = await ascend(query, where);
      assert.deepEqual(got.errors, []);
      if (where === 'own') assert.equal(got.extra, '', 'its row left the save');
    });
  }
});

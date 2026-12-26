/**
 * What is inside a community map (Austin 2026-12-22, js/map-inside.js and the site's /maps/<id>/): the page is
 * worked out from the bundle the map plays from, so nobody writes it and it can't fall out of step.
 * Run: node --test tests/map-inside.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { insideOf } from '../public/js/map-inside.js?v=34c227ab';
import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const ENGINE = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const pic = { sprite: 'gz_u1_x', w: 40, h: 40 };
const at = { x: 0, y: 0, w: 40, h: 40, sprite: 'gz_u1_x' };
const street = (tsid, label, creatures, more = {}) => ({ tsid, label, bounds: { l: -500, r: 500, t: -500, b: 0 }, gradient: { top: 'F6C38C', bottom: 'CF8F84' }, platforms: [{ id: 'plat_1', x1: -500, y1: -50, x2: 500, y2: -50 }], creatures: creatures.map((c, i) => ({ id: `creature_${i + 1}`, ...at, ...c })), ...more });
const BUNDLE = {
  draft: { id: 'm1-abc123', title: 'A Wood' },
  streets: {
    GZAAAAAAAAAAAAA: street('GZAAAAAAAAAAAAA', 'Camp', [
      { name: 'Fire', guide: false, verbs: [{ label: 'Cook', make: 'fire' }, { label: 'Toast it', takes: 'mallow', sets: ['hot'], after: { secs: 5, sets: ['done'] } }, { label: 'Take it out', needs: ['done'], gives: 'golden', sets: ['-done'] }], when: ['map:lit'] },
      { name: 'Cold pit', guide: false, when: ['!map:lit'], verbs: [{ label: 'Light it', takes: { id: 'stick', n: 3 }, sets: ['map:lit'] }, { label: 'Look closer', offers: 'burn' }] },
      { name: 'Dry Stick', guide: false, verbs: [{ label: 'Pick it up', gives: 'stick', every: 'day', gone: true }] },
      { name: 'Keeper', verbs: [{ label: 'Buy and sell', shop: 'stall' }] },
    ], { shrine: { giant: 'spriggan', x: 0 } }),
    GZBBBBBBBBBBBBB: street('GZBBBBBBBBBBBBB', 'Creek', [
      { name: 'Hob', about: 'A beaver', hearts: { max: 5, at: [{ n: 3, teaches: ['stack'] }] }, verbs: [{ label: 'Saw a log', takes: { id: 'stick', n: 2 }, gives: { id: 'plank', n: 3 }, every: 'day', times: 2 }, { label: 'Dig', needs: ['hearts:3'], gives: { id: 'nut', n: 4 }, every: 'day' }] },
      { name: 'Dry Stick', guide: false, verbs: [{ label: 'Pick it up', gives: { id: 'stick', n: 2 }, every: 'day', gone: true }] },
    ]),
  },
  items: [{ id: 'stick', name: 'Dry Stick', plural: 'Dry Sticks', cost: 1, pic }, { id: 'mallow', name: 'Mallow', cost: 3, pic }, { id: 'golden', name: 'Golden Mallow', cost: 6, pic }, { id: 'nut', name: 'Nut', cost: 2, pic }, { id: 'stack', name: 'Stack', cost: 14, pic }],
  stations: [{ id: 'fire', name: 'Fire', pic }],
  recipes: [{ id: 'stack', at: 'fire', takes: [{ id: 'golden', n: 1 }, { id: 'nut', n: 2 }], gives: { id: 'stack' }, secret: true }],
  shops: [{ id: 'stall', name: 'The Stall', sells: [{ id: 'mallow' }] }],
  badges: [{ id: 'warm', name: 'Warm', pic }],
  quests: [{ id: 'burn', title: 'Something to Burn', offer: [{ says: 'Cold.' }], steps: [{ text: 'Sell a stack', count: { sell: 'stack', n: 1 } }], rewards: { img: 50, badge: 'warm', items: [{ id: 'mallow', n: 2 }] } }, { id: 'more', title: 'More', start: ['quest:burn:done', 'map:lit'], steps: [{ text: 'Wait', when: ['map:lit'] }] }],
  wardrobe: [{ id: 'hat', name: 'Hat', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' }, { id: 'bad', name: 'Bad', svg: '<img src=x>' }],
};

describe('what is inside a community map', () => {
  const m = insideOf(BUNDLE);

  it('works an example through: what a quest asks you to sell, from what lies about to the shop and the shrine', () => {
    assert.equal(m.chain.end.id, 'stack');
    assert.deepEqual(m.chain.mid.map((t) => t.id), ['golden'], 'a marshmallow over a fire is a step of the making too');
    assert.deepEqual(m.chain.raw.map((t) => [t.id, t.n, t.note]), [['mallow', 1, 'sold at The Stall'], ['nut', 2, 'from Hob']]);
    assert.equal(m.chain.sells, 9);
    assert.equal(m.chain.shrine.giant, 'Spriggan');
  });

  it('says what each character gives in a day, what for, and what more hearts bring', () => {
    const hob = m.people.find((p) => p.name === 'Hob');
    assert.equal(hob.place, 'Creek');
    assert.equal(hob.hearts, 5);
    assert.deepEqual(hob.gives.map((g) => [g.id, g.n, g.later, g.at, g.wants.map((w) => `${w.n} ${w.id}`).join()]), [['plank', 6, 0, 0, '4 stick'], ['nut', 0, 4, 3, '']]);
    assert.ok(!m.people.some((p) => p.name === 'Fire'), 'things are not characters');
  });

  it('counts what lies about, over the streets', () => {
    assert.deepEqual(m.lying.map((l) => [l.id, l.n, l.places]), [['stick', 3, ['Camp', 'Creek']]]);
  });

  it('says how a place to make things is set up, and who teaches a secret', () => {
    const [fire] = m.stations;
    assert.deepEqual(fire.needs.map((n) => [n.id, n.n]), [['stick', 3]]);
    assert.deepEqual(fire.recipes.map((r) => r.gives.id), ['golden', 'stack']);
    assert.equal(fire.recipes[1].taught, 'Hob, at 3 hearts');
  });

  it('says what starts each quest, and what it pays', () => {
    const [burn, more] = m.quests;
    assert.deepEqual([burn.who, burn.where, burn.verb, burn.badge.name], ['Cold pit', 'Camp', 'Look closer', 'Warm']);
    assert.deepEqual(more.start, ['“Something to Burn” is done', 'you have done “Light it” (Cold pit)']);
  });

  it('a map with none of it has only its streets and characters', () => {
    const plain = insideOf({ draft: { title: 'Plain' }, streets: { GZCCCCCCCCCCCCC: street('GZCCCCCCCCCCCCC', 'One', [{ name: 'Bird', verbs: [{ label: 'Wave', says: 'Tweet' }] }]) } });
    assert.equal(plain.chain, null);
    assert.deepEqual([plain.stations, plain.quests, plain.shops, plain.items, plain.outfits].map((l) => l.length), [0, 0, 0, 0, 0]);
    assert.deepEqual(plain.people.map((p) => [p.name, p.does]), [['Bird', ['Wave']]]);
    assert.doesNotThrow(() => insideOf({}));
    assert.doesNotThrow(() => insideOf(null));
  });

  it('draws players\' words as text, clothes as pictures only, and asks for the map as a guest', () => {
    assert.deepEqual(m.outfits.map((o) => o.name), ['Hat'], 'what is not a drawing is left out');
    const src = readFileSync(join(GAME_DIR, 'public/js/map-inside.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
    assert.match(src, /credentials: 'omit'/, 'reading about a map is not playing it (votes)');
  });

  it('the site draws the frame with every word escaped, and each card links to it', { skip: skipWithoutSite || (HAS_PHP ? (existsSync(ENGINE) ? false : 'no Minn Engine here') : 'no PHP') }, () => {
    const code = `
      define('ABSPATH', sys_get_temp_dir() . '/'); define('MINN_ENGINE_DIR', $argv[1]); require $argv[1] . '/src/Minn/Autoloader.php'; Minn\\Autoloader::register();
      spl_autoload_register(static function (string $c) use ($argv): void { $f = $argv[2] . '/src/' . substr($c, 13) . '.php'; if (str_starts_with($c, 'Groddle\\\\Minn\\\\') && is_file($f)) require $f; });
      $m = ['id' => 'm1-abc123', 'title' => '<b>"Wood" & co', 'author' => ['id' => 2, 'name' => '<i>Ann</i>', 'slug' => null], 'facts' => []];
      echo json_encode(['page' => Groddle\\Minn\\MapsPages::insideBody($m, '<u>Me</u>', 5), 'card' => Groddle\\Minn\\MapsPages::card($m, '', 0, 1)]);`;
    const r = JSON.parse(execFileSync(PHP, ['-r', code, '--', ENGINE, SITE_DIR], { encoding: 'utf8' }));
    for (const html of [r.page, r.card]) assert.doesNotMatch(html, /<b>"Wood"|<i>Ann|<u>Me/);
    assert.match(r.page, /&lt;u&gt;Me&lt;\/u&gt;/);
    assert.match(r.page, /id="map-inside" data-map="m1-abc123" data-v=""/);
    assert.match(r.card, /href="\/maps\/m1-abc123\/">See what&#0?39;s inside|href="\/maps\/m1-abc123\/">See what's inside/);
  });
});

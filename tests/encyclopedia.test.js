/**
 * The Groddle Encyclopedia (tools/encyclopedia/build.mjs -> public/encyclopedia/,
 * spec docs/encyclopedia.md): a page for every entry the inventory keeps and
 * none other, statuses from the inventory, every link resolving, each cross
 * link shown both ways (item pages included), the shared header, our words free
 * of em dashes, and the built files current.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { INVENTORY_DB } from '../tools/catalog/build.mjs';
import { BUILT_SECTIONS, loadEncyclopedia, portrait, readInventoryAll } from '../tools/encyclopedia/data.mjs';
import { CREATURE_STILLS, STILLS_DIR } from '../tools/encyclopedia/creature-stills.mjs';
import { pathOf } from '../tools/encyclopedia/parts.mjs';
import { questStatusOf } from '../tools/encyclopedia/unshipped-quests.mjs';
import { servedByMinn } from './minn-served.js';

const spike = join(import.meta.dirname, '..');
const pub = join(spike, 'public');
const dir = join(pub, 'encyclopedia');
const skipWithoutInventory = existsSync(INVENTORY_DB) ? false : `needs the coverage inventory at ${INVENTORY_DB}`;
const d = skipWithoutInventory ? null : await loadEncyclopedia();
const search = JSON.parse(readFileSync(join(dir, 'search.json'), 'utf8'));
const read = (rel) => readFileSync(join(pub, rel), 'utf8');
const pageOf = (key) => `${pathOf(key)}index.html`;

describe('encyclopedia', () => {
  it('has a page for every entry and no other', { skip: skipWithoutInventory }, () => {
    for (const sec of BUILT_SECTIONS) {
      const want = [...d.entries.values()].filter((e) => e.section === sec).map((e) => e.id).sort();
      assert.ok(want.length >= (sec === 'holidays' ? 6 : 11), `${sec}: only ${want.length}`);
      // Music and sounds keeps its Still missing list beside the entries; Tools and recipes its A to Z list and planner.
      // A person's folded copy (#505, data.mjs personFolds) keeps a folder that only forwards to the page it shares.
      const have = readdirSync(join(dir, sec), { withFileTypes: true }).filter((x) => x.isDirectory() && !(sec === 'sounds' && x.name === 'still-missing') && !(sec === 'streets' && ['with', 'lost'].includes(x.name)) && !(sec === 'recipes' && ['all', 'planner'].includes(x.name)) && !search.folded?.[`${sec}:${x.name}`]).map((x) => x.name).sort();
      assert.deepEqual(have, want, sec);
    }
    for (const name of readdirSync(dir, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name)) {
      // items/ is the Item catalog's (tools/catalog/build.mjs, tests/catalog.test.js); subway/ is one page,
      // the Subway System map (G917, tools/encyclopedia/subway.mjs, tests/encyclopedia-subway-917.test.js);
      // facts/ is each section's facts for the search (#668, tests/encyclopedia-search-668.test.js);
      // how/ is the "How do I…" guides (#668, tools/encyclopedia/guides.mjs, tests/encyclopedia-how-668.test.js);
      // map/ is the World map and each region's map (I400, tools/encyclopedia/map.mjs, tests/encyclopedia-world-map-i400.test.js);
      // furniture/ is one page, every piece of furniture and its styles (I431, tools/encyclopedia/furniture.mjs, tests/encyclopedia-furniture-i431.test.js).
      // foods/ is one page, every food and energy drink ordered by energy (I607, tools/encyclopedia/foods.mjs, tests/encyclopedia-tower-food-i559-i607.test.js).
      assert.ok(BUILT_SECTIONS.includes(name) || ['items', 'subway', 'facts', 'how', 'map', 'furniture', 'foods'].includes(name), `stray section ${name}`);
    }
  });

  it('lists every quest, skill and achievement the inventory keeps, with its status', { skip: skipWithoutInventory }, () => {
    const inv = readInventoryAll();
    const kinds = { quests: 'quest', skills: 'skill', achievements: 'achievement' };
    for (const [sec, kind] of Object.entries(kinds)) {
      if (!BUILT_SECTIONS.includes(sec)) continue;
      const kept = [...inv[kind]].filter(([, r]) => r.status !== 'excluded').map(([id]) => id);
      const built = [...d.entries.values()].filter((e) => e.section === sec);
      // Every kept row with Tiny Speck's data behind it (quests.json, skills.json, achievements.json) is listed.
      assert.ok(built.length >= kept.length - 12, `${sec}: ${built.length} of ${kept.length}`);
      for (const e of built) {
        // Quests Tiny Speck never shipped carry the encyclopedia's own status (unshipped-quests.mjs);
        // permanent New-in-Groddle badges (data.mjs REMAKE_ACHIEVEMENTS) carry 'new_remake'.
        const expectedStatus = kind === 'quest'
          ? questStatusOf(e.id, inv[kind].get(e.id)?.status)
          : (kind === 'achievement' && !inv[kind].has(e.id) && e.status === 'new_remake' ? 'new_remake' : inv[kind].get(e.id).status);
        assert.equal(e.status, expectedStatus, e.key);
        // calls1203: a badge nobody can earn yet (data.mjs cantEarnYet) is marked so, in the not-yet colour.
        assert.match(read(pageOf(e.key)), new RegExp(e.cantEarn ? '<span class="pill st-missing">Can’t be earned yet</span>' : `<span class="pill st-${e.status}">`), e.key);
      }
    }
    for (const e of [...d.entries.values()].filter((x) => x.section === 'animals' || x.section === 'people')) {
      const r = inv.npc.get(e.id) || inv.item.get(e.id);
      if (r) assert.equal(e.status, r.status, e.key);
    }
  });

  it('a quest lists only offer rules that can offer it: not a skill that needs the quest itself (report #166)', async () => {
    const { ownOfferTriggers } = await import('../tools/encyclopedia/data.mjs');
    const quests = JSON.parse(readFileSync(join(pub, 'assets/content/quests.json'), 'utf8'));
    const skills = JSON.parse(readFileSync(join(pub, 'assets/content/skills.json'), 'utf8'));
    // The source's skill-to-quest map names It's Educational for the two skills that need it done.
    assert.deepEqual(quests.rook_hall_start.offerTriggers.map((t) => t.skill || t.type), ['level', 'piety_1', 'martial_imagination_1']);
    assert.deepEqual(skills.piety_1.reqQuests, ['rook_hall_start']);
    assert.deepEqual(skills.martial_imagination_1.reqQuests, ['rook_hall_start']);
    assert.deepEqual(ownOfferTriggers('rook_hall_start', quests.rook_hall_start.offerTriggers, skills), [{ type: 'level', level: 12 }]);
    // Those two rows are the only ones of the kind; every other quest keeps all its rules.
    const cut = Object.entries(quests).filter(([id, q]) => ownOfferTriggers(id, q.offerTriggers, skills).length !== q.offerTriggers.length).map(([id]) => id);
    assert.deepEqual(cut, ['rook_hall_start']);
    const page = read('encyclopedia/quests/rook_hall_start/index.html');
    assert.match(page, /Offered once you reach level 12\./);
    assert.doesNotMatch(page, /Offered when you learn/);
    // Part II keeps its own rule, and the skills still say they need the quest but no longer that they open it.
    assert.match(read('encyclopedia/quests/rook_hall/index.html'), /Offered after you finish <a href="[^"]*quests\/rook_hall_start\/">It(&#39;|')s Educational<\/a>\./);
    if (BUILT_SECTIONS.includes('skills')) for (const id of ['piety_1', 'martial_imagination_1']) {
      const skill = read(`encyclopedia/skills/${id}/index.html`);
      assert.match(skill, /quests\/rook_hall_start\/[\s\S]*?finish it first/, `${id} needs it`);
      assert.doesNotMatch(skill, /offered when you learn it/, `${id} does not open it`);
    }
  });

  it('answers the stuck-player questions on a quest page: how to get it, steps, where, rewards', { skip: skipWithoutInventory }, () => {
    const html = read('encyclopedia/quests/animalkinship_nibble_meat/index.html');
    if (BUILT_SECTIONS.includes('skills')) assert.match(html, /Offered when you learn <a href="\.\.\/\.\.\/\.\.\/encyclopedia\/skills\/animalkinship_3\/">Animal Kinship III<\/a>\./);
    else assert.match(html, /Offered when you learn /);
    assert.match(html, /<ol class="ency-steps"><li><p class="ency-step-title">Collect Meat<\/p>/);
    assert.match(html, /href="\.\.\/\.\.\/\.\.\/encyclopedia\/items\/meat\/"><span class="ency-tile-pic">[\s\S]*?<span class="ency-n">×13<\/span>/);
    assert.match(html, /within 4 h: a countdown runs/);
    // A counter quest hands nothing in: the Magic Rock brings the end of the quest (familiar_turnin).
    assert.match(html, /Nothing to hand in: when the last step is done, your Magic Rock comes to you/);
    assert.doesNotMatch(html, /Hand it in to your Magic Rock/);
    // Legalize It: the card is activated from the pack, never handed to the rock.
    const legalize = read('encyclopedia/quests/card_carrying_qualification/index.html');
    assert.match(legalize, /Nothing to hand in/);
    assert.doesNotMatch(legalize, /Hand it in/);
    // A quest whose steps take items (remove) is still handed in to the rock.
    assert.match(read('encyclopedia/quests/mining_mine_rocks/index.html'), /Hand it in to your Magic Rock, wherever you are\./);
    assert.match(html, /175 iMG[\s\S]*120 currants[\s\S]*15 favor with Humbaba/);
    // Tiny Speck's own words, with their item links pointing at our pages.
    assert.match(html, /<a href="\.\.\/\.\.\/\.\.\/encyclopedia\/animals\/npc_piggy\/">Piggies<\/a> are smarter than dogs you know\./);
  });

  it('resolves every link and picture on every page, anchors included', () => {
    const files = [];
    const walk = (rel) => {
      for (const x of readdirSync(join(pub, rel), { withFileTypes: true })) {
        if (x.isDirectory()) walk(`${rel}/${x.name}`);
        else if (x.name.endsWith('.html')) files.push(`${rel}/${x.name}`);
      }
    };
    walk('encyclopedia');
    assert.ok(files.length > (d ? d.entries.size : 200), `${files.length} pages`);
    const ids = new Map();
    for (const file of files) {
      const html = read(file);
      for (const [, href] of html.matchAll(/ (?:href|src|data-icon)="([^"]+)"/g)) {
        if (/^(?:https?|mailto):/.test(href) || servedByMinn(href)) continue;
        // I958: "See them in the game" starts the game on that item's auctions (js/auctions.js).
        if (/^(\.\.\/)+play\/online\/#auctions=[a-z0-9_]+$/.test(href)) continue;
        const [path, hash] = href.replace(/\?[^#]*/, '').split('#');
        const target = resolve(pub, file, '..', path);
        const f = path.endsWith('/') || path === '' ? join(target, 'index.html') : target;
        assert.ok(existsSync(f), `${file}: ${href}`);
        if (hash) {
          if (!ids.has(f)) ids.set(f, new Set([...readFileSync(f, 'utf8').matchAll(/ id="([^"]+)"/g)].map((m) => m[1])));
          assert.ok(ids.get(f).has(hash), `${file}: ${href}`);
        }
      }
    }
  });

  it('shows each cross link both ways, item pages included', { skip: skipWithoutInventory }, () => {
    // The relations each page draws a way back for (the rest are one-way by design: a creature naming an item in its description, a store's stock, a skill's recipes).
    const SHOWN = {
      quests: null, // every relation of a quest
      animals: ['gives', 'skill'],
      people: ['gives', 'skill'],
      skills: ['needs-skill', 'after'],
      achievements: ['counts', 'rewards'],
      places: ['lives'],
      // A store's stock is one-way, as it was on the People entry it took over (#505, data.mjs foldStoreEntries).
      stores: [],
      sounds: null, // every relation of a sound: its item, creature, person, quest and place pages list it
      // The sections of tools/encyclopedia/sections.mjs: a card's page lists the cards that need it, a buff what comes after it,
      // a Feat the others of its epic, a shrine its Giant;
      // their links to items, skills, quests and achievements are one-way until those pages read them back.
      imagination: ['needs-card'],
      recipes: [],
      buffs: ['after'],
      feats: ['epic'],
      giants: ['shrine'],
      holidays: [],
    };
    let checked = 0;
    const cache = new Map();
    const page = (key) => { if (!cache.has(key)) cache.set(key, read(pageOf(key))); return cache.get(key); };
    for (const e of d.entries.values()) {
      for (const r of e.refs) {
        if (SHOWN[e.section] && !SHOWN[e.section].includes(r.rel)) continue;
        if (r.to.startsWith('item:') && !existsSync(join(pub, pageOf(r.to)))) continue;
        const back = `/${pathOf(e.key)}"`;
        assert.ok(page(r.to).includes(back), `${r.to} does not link back to ${e.key} (${r.rel})`);
        checked += 1;
      }
    }
    assert.ok(checked > 500, `only ${checked} links checked`);
  });

  it('searches every entry of every section, items included', { skip: skipWithoutInventory }, () => {
    // The sections whose rows load after search.json (search-facts.mjs LAZY_ROWS) have them in their own files.
    const all = [...search.entries, ...Object.values(search.rows || {}).flatMap((p) => JSON.parse(readFileSync(join(dir, p), 'utf8')))];
    const keys = new Set(all.map((x) => `${x.s}:${x.id}`));
    for (const e of d.entries.values()) assert.ok(keys.has(e.key), e.key);
    for (const id of d.items.keys()) assert.ok(keys.has(`items:${id}`), id);
    // A recipe opens its result's page at the recipe (#recipe-<key>).
    for (const x of all) assert.ok(existsSync(join(pub, x.h.split('#')[0], 'index.html')), x.h);
  });

  it('carries the site header, the theme script and the shared catalog styles', () => {
    for (const rel of ['encyclopedia/index.html', ...BUILT_SECTIONS.map((s) => `encyclopedia/${s}/index.html`)]) {
      const html = read(rel);
      const p = '../'.repeat(rel.split('/').length - 1);
      assert.ok(html.includes('<nav class="site-nav"'), rel);
      assert.ok(new RegExp(`<script src="${p}site/theme\\.js\\?v=[0-9a-f]{8}"></script>`).test(html), rel);
      assert.ok(html.includes(`<link rel="stylesheet" href="${p}encyclopedia/items/catalog.css`), rel);
      assert.match(html, /<a href="[./]*encyclopedia\/items\/" aria-current="page">Items<\/a>/, rel);
    }
  });

  it('writes no em dashes in its own words', () => {
    for (const f of ['tools/encyclopedia/build.mjs', 'tools/encyclopedia/data.mjs', 'tools/encyclopedia/parts.mjs', 'tools/encyclopedia/sounds.mjs', 'tools/encyclopedia/sections.mjs', 'tools/encyclopedia/imagination.mjs', 'tools/encyclopedia/recipes.mjs', 'tools/encyclopedia/buffs.mjs', 'tools/encyclopedia/feats.mjs', 'tools/encyclopedia/giants.mjs', 'tools/encyclopedia/holidays.mjs', 'public/encyclopedia/sections.css', 'tools/sound/sound-model.mjs', 'public/encyclopedia/encyclopedia.js', 'public/encyclopedia/items/combobox.js', 'docs/encyclopedia.md', 'tools/encyclopedia/streets.mjs', 'tools/encyclopedia/stores.mjs', 'tools/encyclopedia/where-to-find.mjs']) {
      assert.ok(!readFileSync(join(spike, f), 'utf8').includes('—'), f);
    }
    assert.ok(!read('encyclopedia/index.html').includes('—'));
  });

  it('draws the Category, Sold by and section filters as the themed combobox over their selects', () => {
    const items = read('encyclopedia/items/index.html');
    assert.match(items, /<select id="cat">[\s\S]*data-icon="\.\.\/\.\.\/assets\/sprites\/icons\/[a-z0-9_]+\.webp"/);
    if (BUILT_SECTIONS.includes('people')) assert.match(items, /<select id="sold">[\s\S]*<option value="produce" data-icon="\.\.\/\.\.\/assets\/sprites\/icons\/carrot\.webp">Produce Vendor \(\d+\)<\/option>/);
    const js = readFileSync(join(dir, 'items', 'catalog.js'), 'utf8');
    assert.match(js, /combobox\(cat\);\n\s*combobox\(sold\);/);
    const cbx = readFileSync(join(dir, 'items', 'combobox.js'), 'utf8');
    for (const want of ['role="combobox"', 'role="listbox"', 'role="option"', 'aria-activedescendant', "'ArrowDown'", "'ArrowUp'", "'Home'", "'End'", "'Enter'", "'Escape'", "dispatchEvent(new Event('change'"]) {
      assert.ok(cbx.includes(want), `combobox.js: ${want}`);
    }
    if (BUILT_SECTIONS.includes('quests')) assert.match(read('encyclopedia/quests/index.html'), /<select id="grp" data-group>/);
  });

  it('is current (node tools/encyclopedia/build.mjs --check)', { skip: skipWithoutInventory }, () => {
    const run = spawnSync(process.execPath, [join(spike, 'tools/encyclopedia/build.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr || run.stdout);
  });
});

describe('report 133: animals and creatures show their own art', () => {
  const NAMED = ['npc_piggy', 'npc_chicken', 'npc_crab', 'npc_firefly', 'npc_sloth', 'npc_flamingo', 'npc_swoonerfly', 'npc_dustbunny', 'npc_juju_bandit', 'npc_squid'];

  it('each one the report names has a still of its own, not its Cubimal or nothing', () => {
    for (const id of NAMED) {
      const p = portrait(id);
      assert.ok(p, `${id} has a picture`);
      assert.equal(p.src, `${STILLS_DIR}/${id}.webp`, id);
      assert.equal(p.caption, '', `${id} has no Cubimal caption`);
      assert.ok(CREATURE_STILLS[id], id);
    }
  });

  it('every still is on disk and small, from Tiny Speck art only (the tool header says so)', () => {
    const tool = readFileSync(resolve(import.meta.dirname, '../tools/encyclopedia/creature-stills.mjs'), 'utf8');
    assert.match(tool, /Tiny Speck's CC0 art/);
    for (const [id, row] of Object.entries(CREATURE_STILLS)) {
      const file = resolve(import.meta.dirname, '../public', STILLS_DIR, `${id}.webp`);
      assert.ok(existsSync(file), id);
      assert.ok(row.sheet || row.swf, id);
      assert.ok(readFileSync(file).length < 40_000, `${id} stays small`);
    }
    const run = spawnSync(process.execPath, ['tools/encyclopedia/creature-stills.mjs', '--check'], { cwd: resolve(import.meta.dirname, '..'), encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });

  it('every person in People has their own picture, not a Cubimal or an empty box', { skip: skipWithoutInventory }, async () => {
    const { entries } = await loadEncyclopedia();
    const people = [...entries.values()].filter((e) => e.section === 'people');
    assert.ok(people.length > 40);
    for (const e of people) {
      assert.ok(e.icon, `${e.id} has a picture`);
      assert.doesNotMatch(e.icon.src, /npc_cubimal_/, `${e.id} is not its Cubimal`);
      assert.doesNotMatch(e.icon.caption || '', /Cubimal/, e.id);
    }
    for (const id of ['npc_quest_widget', 'npc_quest_giver_widget']) assert.equal(portrait(id).src, `${STILLS_DIR}/npc_widget.webp`, id);
  });

  it('no animal or creature page is left with an empty box or a stand-in Cubimal', { skip: skipWithoutInventory }, async () => {
    const { entries } = await loadEncyclopedia();
    const animals = [...entries.values()].filter((e) => e.section === 'animals');
    assert.ok(animals.length > 20);
    for (const e of animals) {
      assert.ok(e.icon, `${e.id} has a picture`);
      assert.doesNotMatch(e.icon.caption || '', /Cubimal/, e.id);
    }
  });
});

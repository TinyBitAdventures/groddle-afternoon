import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { servedByMinn } from './minn-served.js';
import { landingStats, landingBars, stampStats } from '../public/landing/stats.js?v=3327db9c';

const pub = join(import.meta.dirname, '..', 'public');
const read = (p) => readFileSync(join(pub, p), 'utf8');
const refs = (html) => [...html.matchAll(/(?:href|src)="([^"#]+)"/g)].map((m) => m[1])
  .filter((u) => !/^(https?:|mailto:|data:)/.test(u))
  .map((u) => u.split('?')[0]);

describe('home page and /play/', () => {
  const home = read('index.html');
  const play = read('play/index.html');

  it('sends old game links (/?autostart=1...) to /play/ with the same query', () => {
    assert.match(home, /if \(location\.search\) location\.replace\('play\/' \+ location\.search \+ location\.hash\);/);
    assert.ok(home.indexOf('location.replace') < home.indexOf('<link rel="stylesheet"'), 'redirect runs before styles load');
  });

  it('links to the game, the reports and its own assets, all of which exist', () => {
    const list = refs(home);
    for (const want of ['play/', 'restoration/', 'compare/', 'landing/landing.css', 'landing/landing.js', 'landing/hero.webp', 'assets/sprites/icons/magic_rock@3x.webp']) {
      assert.ok(list.includes(want), want);
    }
    for (const ref of list.filter((r) => !servedByMinn(r))) {
      const target = resolve(pub, ref);
      assert.ok(existsSync(ref.endsWith('/') ? join(target, 'index.html') : target), ref);
    }
  });

  it('reads its numbers from restoration/data.json and uses no em dashes', () => {
    assert.match(read('landing/landing.js'), /fetch\('restoration\/data\.json'/);
    assert.ok(!home.includes('—'));
  });

  it('the game page resolves every asset from the site root through <base href="../">', () => {
    const base = play.indexOf('<base href="../" />');
    assert.ok(base > 0);
    const firstRelative = play.search(/(?:href|src)="(?!https?:)/);
    assert.ok(base < firstRelative, 'base comes before the first relative URL');
    for (const ref of refs(play)) {
      if (ref === '../' || servedByMinn(ref)) continue;
      assert.ok(existsSync(resolve(pub, ref)), ref);
    }
  });

  it('the built page carries the numbers from restoration/data.json (tools/deploy/landing-stats.mjs)', () => {
    const data = JSON.parse(read('restoration/data.json'));
    const stats = landingStats(data);
    const keys = [...home.matchAll(/data-stat="([a-z]+)"/g)].map((m) => m[1]);
    assert.deepEqual(Object.keys(stats).sort(), [...keys].sort(), 'every number on the page comes from the data');
    const stamped = stampStats(home, stats);
    for (const [key, text] of Object.entries(stats)) assert.ok(stamped.includes(`data-stat="${key}">${text}</span>`), key);
    assert.equal(stampStats(stamped, stats), stamped, 'idempotent');
    assert.equal(stampStats(home, {}), home);
    const t = data.tally;
    assert.equal(stats.systems, String(t.source + t.rebuilt + t.solo + t.reimagined), 'the count alone, no "of" total (Austin 2026-11-25)');
    for (const text of Object.values(stats)) assert.doesNotMatch(text, / of /);
    const bars = landingBars(data);
    assert.deepEqual(Object.keys(bars).sort(), ['cards', 'rooms', 'skills', 'systems']);
    const barKeys = [...home.matchAll(/<i data-bar="([a-z]+)" style="--w: [0-9.]+%">/g)].map((m) => m[1]);
    assert.deepEqual(barKeys.sort(), Object.keys(bars).sort(), 'one bar per count with a total');
    const withBars = stampStats(home, stats, bars);
    for (const [key, w] of Object.entries(bars)) assert.ok(withBars.includes(`data-bar="${key}" style="--w: ${w}"`), key);
    assert.equal(bars.rooms, `${Math.round((data.rooms.built / data.rooms.total) * 1000) / 10}%`);
    assert.match(read('landing/landing.js'), /landingStats\(data\)/);
    assert.match(readFileSync(join(pub, '..', 'tools/deploy/kinsta.sh'), 'utf8'), /landing-stats\.mjs" "\$GAME"/);
  });

  it('counts the reimagined wardrobe pieces as the catalog does', () => {
    const catalog = JSON.parse(read('assets/avatar/catalog.json'));
    const n = Object.values(catalog.types).flat().filter((i) => i.reimagined).length;
    const words = { 17: 'seventeen', 18: 'eighteen', 19: 'nineteen', 20: 'twenty', 21: 'twenty-one' };
    const word = words[n];
    assert.ok(word, `add ${n} to the words`);
    assert.match(home, new RegExp(`${word[0].toUpperCase()}${word.slice(1)} pieces in Tiny Speck's wardrobe files`));
    assert.match(home, new RegExp(`All ${word} are in the character builder`));
    for (const w of Object.values(words).filter((x) => x !== word)) assert.ok(!home.toLowerCase().includes(`all ${w} are`), w);
  });

  it('the numbers in the copy come from the data too (data-count, stamped like the stat boxes)', () => {
    const stats = landingStats(JSON.parse(read('restoration/data.json')));
    const counts = [...home.matchAll(/<span data-count="([a-z]+)">([^<]*)<\/span>/g)];
    assert.ok(counts.length >= 4, 'the street projects, rooms, skills and cards in the cards');
    for (const [, key, text] of counts) {
      assert.ok(key in stats, `${key} is a number the data has`);
      assert.equal(text, stats[key], `${key} as stamped (node tools/deploy/landing-stats.mjs public)`);
    }
    assert.match(read('landing/landing.js'), /\[data-count="\$\{key\}"\]/);
    for (const stale of ['22 private quest rooms', '99 skills', '247 of the original', 'Plays on a computer with a keyboard', 'Pixi 8.22']) assert.ok(!home.includes(stale), stale);
  });

  it('A place of your own: each price is the one in its street file, and selling back pays what quarter.js pays', async () => {
    const street = (tsid) => JSON.parse(read(`assets/streets/${tsid}.json`));
    const price = (key) => Number((new RegExp(`<span data-price="${key}">([0-9,]+)</span>`).exec(home) || [])[1]?.replace(/,/g, ''));
    assert.equal(price('lot'), street('GQRII1100BLOCK1').quarter.price, 'Isalan Interval Quarter (Alakol)');
    for (const b of ['GQRMM1100BLOCK1', 'GQRMM1200BLOCK1', 'GQRME1100BLOCK1']) assert.equal(street(b).quarter.price, price('lot'), `${b}: every Quarter lot costs the same`);
    assert.equal(price('apartment'), street('GDOBRLULU2V24DS').quarter.price, 'Gregarious Towers, floor 1');
    const tree = join(pub, 'assets/streets/GTRDW1100BLOCK1.json');
    if (existsSync(tree)) assert.equal(price('treehouse'), street('GTRDW1100BLOCK1').quarter.price, 'Doon Way Treehouses');
    else assert.equal(price('treehouse'), 2000, 'the treehouse price of lane treehome1206 (js/treehouse.js TREEHOUSE_PRICE), until its street file lands');
    const { SELL_BACK } = await import('../public/js/quarter.js?v=3ff09641');
    assert.match(home, new RegExp(`sells back for ${Math.round(SELL_BACK * 100)}% of what you paid`));
    assert.match(home, /home-price">Free</, 'the home street and house stay free (js/homes.js G208)');
  });

  it('Play on your phone: what it says the phone has is in the game', () => {
    assert.match(read('js/touch-controls.js'), /data-touch-stick[\s\S]*data-touch-act[\s\S]*data-touch-jump/, 'the stick, Act and Jump');
    assert.match(read('js/touch-pinch.js'), /pinch/i, 'pinch to zoom');
    const manifest = JSON.parse(read('manifest.webmanifest'));
    assert.ok(['standalone', 'fullscreen'].includes(manifest.display), 'Add to Home Screen opens it as an app');
    assert.match(read('js/phone/companion-data.js'), /full: 'Play the game'/, 'the phone page\'s button is named as the page says');
    for (const name of ['phone-street', 'phone-menu', 'phone-side']) assert.ok(home.includes(`landing/${name}.webp`), name);
  });

  it('every shot the shots tool makes is on the page, and every picture is drawn from a file at least as wide', async () => {
    const { SHOTS, shotFiles } = await import('../tools/landing/shots.mjs');
    const { imageSize } = await import('../tools/image-size.mjs');
    for (const key of Object.keys(SHOTS)) {
      const { page, full } = shotFiles(key);
      assert.ok(home.includes(`landing/${page.path}?`), `${page.path} on the page`);
      assert.ok(home.includes(`data-full="landing/${full.path}"`), `${full.path} in the viewer`);
      assert.deepEqual(Object.values(imageSize(join(pub, 'landing', page.path))).slice(0, 2), page.size, page.path);
      assert.deepEqual(Object.values(imageSize(join(pub, 'landing', full.path))).slice(0, 2), full.size, full.path);
    }
    for (const [tag] of home.matchAll(/<img\b[^>]*src="landing\/[^"]+"[^>]*>/g)) {
      const src = /src="([^"?]+)/.exec(tag)[1];
      const w = Number(/\swidth="(\d+)"/.exec(tag)[1]);
      assert.equal(imageSize(join(pub, src)).w, w, `${src}: its width attribute is its file's`);
    }
  });

  it('the reports link Home and Play', () => {
    for (const page of ['restoration/index.html', 'compare/index.html']) {
      const html = read(page);
      assert.match(html, /<a href="\.\.\/">Home<\/a>/, page);
      assert.match(html, /<a href="\.\.\/play\/">Play Groddle Afternoon<\/a>/, page);
    }
  });
});

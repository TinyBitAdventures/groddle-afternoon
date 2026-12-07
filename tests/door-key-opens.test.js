/**
 * Report #1040 (Austin 2026-12-06): each coloured door key says what it opens. The lines are built
 * from every keyed door in the street data (tools/build-door-key-opens.mjs ->
 * js/door-key-opens-data.js) and shown after Glitch's own description on the Get Info card, on the
 * pack card, under each key in the Keycutter Tonic's key menu and on the Encyclopedia's key pages.
 * A door on a street with no road to it, or on a hidden floor, is only "a hidden door".
 * Browser part: desktop 1660x891, Modern and Classic, solo, potiondemo (it stocks door_key_1 and the
 * tonic). GRODDLE_KEYHINT_SHOTS=<dir> saves the key menu's picture there.
 * Run: node --test tests/door-key-opens.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DOOR_KEYS } from '../public/js/doors.js?v=b91097e9';
import { DOOR_KEY_OPENS } from '../public/js/door-key-opens-data.js?v=f6c89a93';
import { doorKeyIdOf, doorKeyOpensShort, doorKeyOpensText } from '../public/js/door-key-opens.js?v=4b86299e';
import { itemInfoCard } from '../public/js/item-info.js?v=a7a5f84f';
import { keyedDoors, opensWords } from '../tools/build-door-key-opens.mjs';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

describe('#1040 the generated door key lines', () => {
  it('js/door-key-opens-data.js is current (node tools/build-door-key-opens.mjs --check)', () => {
    execFileSync(process.execPath, ['tools/build-door-key-opens.mjs', '--check'], { cwd: root, stdio: 'pipe' });
  });

  it('every key 1-12 has a long and a short "Opens:" line', () => {
    for (const id of Object.keys(DOOR_KEYS)) {
      assert.match(doorKeyOpensText(`door_key_${id}`), /^Opens: .+\.$/, `door_key_${id}`);
      assert.match(doorKeyOpensShort(`door_key_${id}`), /^Opens: \S/, `door_key_${id}`);
    }
    assert.equal(doorKeyOpensText('apple'), '');
    assert.equal(doorKeyIdOf('door_key_12'), 12);
  });

  it('counts every drawn keyed door in the street data, each under its own key', () => {
    const dir = join(pub, 'assets', 'streets');
    const want = {};
    for (const f of readdirSync(dir).filter((x) => /^G[A-Z0-9]+\.json$/.test(x))) {
      for (const d of JSON.parse(readFileSync(join(dir, f), 'utf8')).doors || []) {
        if (d?.key_id && !d.hidden && (d.connect?.street || d.destinations?.length)) want[d.key_id] = (want[d.key_id] || 0) + 1;
      }
    }
    const got = Object.fromEntries(Object.entries(DOOR_KEY_OPENS).map(([k, v]) => [k, v.doors.length]));
    assert.deepEqual(got, Object.fromEntries(Object.entries(want).map(([k, n]) => [String(k), n])));
  });

  it('a hidden door is named by neither its street nor where it leads', () => {
    const doors = keyedDoors();
    const hidden = doors.filter((d) => d.hidden);
    assert.ok(hidden.length >= 1, 'Doonboggle Trail (the Gentle Island copy, no road to it) is hidden');
    for (const d of hidden) {
      const { text, short } = DOOR_KEY_OPENS[d.key];
      assert.match(text, /hidden door/);
      assert.match(short, /hidden door/);
      for (const name of [d.label, d.toLabel].filter(Boolean)) {
        // A hidden door's place may still be named by another, open door of the same key.
        const openElsewhere = doors.some((o) => o.key === d.key && !o.hidden && (o.label === name || o.toLabel === name));
        if (!openElsewhere) assert.ok(!text.includes(name) && !short.includes(name), `${name} is not named for key ${d.key}`);
      }
    }
    assert.doesNotMatch(DOOR_KEY_OPENS[1].text, /Doonboggle|Ethereal Endeavour/);
  });

  it('words: one door, a group into one place, a random door, a party room and hidden ones', () => {
    const base = { hub: 'Groddle Meadow', room: false, hidden: false };
    const w = opensWords([
      { ...base, key: 9, street: 'GA', label: 'Alpha Way', to: ['GZ'], toLabel: 'Snool', toHub: 'Groddle Forest' },
      { ...base, key: 9, street: 'GB', label: 'Beta Way', hub: 'Groddle Forest', to: ['GZ'], toLabel: 'Snool', toHub: 'Groddle Forest' },
      { ...base, key: 9, street: 'GC', label: 'Tower Basement', hub: 'Bortola', room: true, to: ['G1', 'G2'], random: { count: 2, kind: 'Underground Puzzles' } },
      { ...base, key: 9, street: 'GD', label: 'Gamma Gala', hub: 'Party Locations', to: ['GD'], toLabel: 'Gamma Gala', inside: true, party: true },
      { ...base, key: 9, street: 'GE', label: 'Secret', to: ['GF'], toLabel: 'Somewhere', hidden: true },
      { ...base, key: 9, street: 'GG', label: 'Secret 2', to: ['GH'], toLabel: 'Elsewhere', hidden: true },
    ]);
    assert.equal(w.text, 'Opens: 2 locked doors into Snool, from Alpha Way (Groddle Meadow) and Beta Way (Groddle Forest); a locked door in Tower Basement (Bortola), down to one of the 2 Underground Puzzles streets, at random; a locked door inside the Gamma Gala party space; and 2 hidden doors.');
    assert.equal(w.short, 'Opens: Snool, the Underground Puzzles, a door inside Gamma Gala and 2 hidden doors');
    assert.equal(opensWords([{ ...base, key: 1, street: 'GA', label: 'Alpha Way', to: ['GZ'], toLabel: 'Snool', toHub: 'X' }]).text, 'Opens: a locked door in Alpha Way (Groddle Meadow), into Snool.');
    assert.equal(opensWords([]), null);
  });

  it("the Get Info card keeps Glitch's description word for word and adds the line after it", () => {
    for (const [id, k] of Object.entries(DOOR_KEYS)) {
      const card = itemInfoCard(`door_key_${id}`, { desc: k.desc, opens: doorKeyOpensText(`door_key_${id}`) });
      assert.equal(card.body, k.desc);
      assert.equal(card.opens, DOOR_KEY_OPENS[id].text);
    }
    assert.equal(itemInfoCard('apple', { desc: 'An apple.' }).opens, '');
  });

  it('every key page in the Encyclopedia carries its line and the one-key-a-trip line', () => {
    for (const id of Object.keys(DOOR_KEYS)) {
      const html = readFileSync(join(pub, 'encyclopedia', 'items', `door_key_${id}`, 'index.html'), 'utf8');
      const text = DOOR_KEY_OPENS[id].text;
      assert.ok(html.includes(`<li>${esc(text)}</li>`) || html.includes(`<li>${text}</li>`), `door_key_${id} page`);
      assert.ok(html.includes('Each trip through a locked door uses up one key.'), `door_key_${id} trip line`);
    }
  });
});

describe('#1040 the key menu, pack card and Get Info show it (1660x891)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: pub });
    h.chrome = await openBrowser({ label: 'door-key-opens-1040', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: the Keycutter Tonic's key menu, the key's pack card and its Get Info`, { timeout: 50_000 }, async () => {
      const ctx = await h.chrome.browser.newContext({ viewport: { width: 1660, height: 891 } });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* */ } });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      try {
        await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&awardautoclose=1&potiondemo=1&ui=${ui}`);
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.potionDemo === '1', null, { timeout: 30_000 });
        await page.waitForFunction(() => document.querySelectorAll('.pack-slot.pack-bag').length > 0, null, { timeout: 15_000 });
        await page.waitForTimeout(800);
        // The demo's things sit in the starting bags: open each bag until the stack shows.
        const reveal = async (tsid) => {
          const slot = page.locator(`.pack-slot[data-tsid="${tsid}"]:visible`).first();
          const bags = page.locator('.pack-slot.pack-bag');
          const n = await bags.count();
          for (let b = 0; b < n; b += 1) {
            if (await slot.isVisible().catch(() => false)) break;
            await bags.nth(b).click();
            await slot.waitFor({ state: 'visible', timeout: 700 }).catch(() => {});
          }
          return slot;
        };

        // 1. The key menu: a short line under the key.
        await (await reveal('potion_keycutter_tonic')).click();
        await page.waitForTimeout(300);
        await page.locator('[data-feature-pack-verb="quaff"]').first().click();
        await page.waitForFunction(() => !document.getElementById('qi-dialogue')?.hidden, null, { timeout: 5000 });
        const menu = await page.evaluate(() => [...document.querySelectorAll('#qi-dialogue [data-qi-choices] button')].map((b) => ({ hint: b.querySelector('.qi-choice-hint')?.textContent || '', label: b.firstChild?.textContent || '', h: b.getBoundingClientRect().height })));
        console.log(ui, JSON.stringify(menu));
        assert.equal(menu[0].label, DOOR_KEYS[1].label);
        assert.equal(menu[0].hint, DOOR_KEY_OPENS[1].short);
        assert.equal(menu.at(-1).hint, '', 'Cancel has no line');
        const hintBox = await page.locator('#qi-dialogue .qi-choice-hint').first().boundingBox();
        const card = await page.locator('#qi-dialogue .quest-dialogue-card').boundingBox();
        assert.ok(hintBox && card && hintBox.x >= card.x && hintBox.x + hintBox.width <= card.x + card.width + 1, 'the line sits inside the card');
        if (process.env.GRODDLE_KEYHINT_SHOTS) {
          mkdirSync(process.env.GRODDLE_KEYHINT_SHOTS, { recursive: true });
          await page.screenshot({ path: join(process.env.GRODDLE_KEYHINT_SHOTS, `key-menu-${ui}.png`) });
        }
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.getElementById('qi-dialogue')?.hidden, null, { timeout: 5000 });

        // 2. The key's pack card: Glitch's description, then the short line.
        await page.keyboard.press('Escape');
        await (await reveal('door_key_1')).click();
        await page.waitForSelector('#pack-popover [data-key-opens]', { timeout: 5000 });
        const pop = await page.evaluate(() => ({
          desc: document.querySelector('#pack-popover .pack-pop-desc')?.textContent || '',
          opens: document.querySelector('#pack-popover [data-key-opens]')?.textContent || '',
        }));
        assert.equal(pop.desc, DOOR_KEYS[1].desc);
        assert.equal(pop.opens, DOOR_KEY_OPENS[1].short);

        // 3. Get Info: the description, then the whole line.
        await page.locator('#pack-popover [data-item-info-open="door_key_1"]').click();
        await page.waitForSelector('.item-info-opens', { timeout: 5000 });
        const info = await page.evaluate(() => ({
          body: document.querySelector('.item-info-body p')?.textContent || '',
          opens: document.querySelector('.item-info-opens')?.textContent || '',
        }));
        assert.equal(info.body, DOOR_KEYS[1].desc);
        assert.equal(info.opens, DOOR_KEY_OPENS[1].text);
      } finally {
        await ctx.close().catch(() => {});
      }
    });
  }
});

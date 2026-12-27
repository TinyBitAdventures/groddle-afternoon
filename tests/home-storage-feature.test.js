/**
 * Ticket 51 (G404): how the game wires cabinets and the Storage Display Box
 * (features/home-storage-feature.js, js/ui/storage-windows.js) into the house,
 * the pack, the furniture sales and multiplayer. The rules have their own
 * tests (home-storage.test.js), the site's ledger too (home-storage-ledger.test.js).
 *
 * Run: node --test tests/home-storage-feature.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { saleVerbs } from '../public/js/home-street-mp.js?v=04157618';
import { homeStorageFeature } from '../public/js/features/home-storage-feature.js?v=6909ec51';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const feature = read('public/js/features/home-storage-feature.js');
const windows = read('public/js/ui/storage-windows.js');
const index = read('public/js/features/index.js');
const street = read('public/js/features/home-street-mp-feature.js');
const homes = read('public/js/features/homes-feature.js');

describe('the storage feature is registered and gated', () => {
  it('is registered once, before street-objects', () => {
    const at = index.indexOf('home-storage-feature.js');
    assert.ok(at > 0 && index.indexOf('home-storage-feature.js', at + 1) < 0);
    assert.ok(at < index.indexOf('street-objects-feature.js'));
    assert.equal(homeStorageFeature.id, 'home-storage');
  });

  it('talks to the site and the realtime server only in multiplayer', () => {
    assert.match(feature, /const mp = \(engine\) => engine\?\.mode === 'multiplayer' && Boolean\(engine\.query\?\.\('realtimeClient'\)\);/);
    for (const fn of ['loadOwn', 'sdbCollect']) {
      const body = feature.slice(feature.indexOf(`function ${fn}(`), feature.indexOf(`function ${fn}(`) + 300);
      assert.match(body, /mp\(engine\)/, fn);
    }
    assert.match(feature, /homeStorageVisit\(info, engine\) \{\s+if \(engine\?\.mode !== 'multiplayer'/);
    // A slice only in multiplayer, and only with something the server has not answered.
    assert.deepEqual(homeStorageFeature.save(), undefined);
    homeStorageFeature.restore({ pending: [{ t: 'sdb_buy', op: 'sdb-0123456789abcdef', at: 1 }] }, { mode: 'solo' });
    assert.equal(homeStorageFeature.save(), undefined, 'solo keeps no pending ops');
    homeStorageFeature.restore({ pending: [{ t: 'sdb_buy', op: 'sdb-0123456789abcdef', at: 1 }, { t: 'evil', op: 'x' }] }, { mode: 'multiplayer' });
    assert.deepEqual(homeStorageFeature.save().pending.map((p) => p.op), ['sdb-0123456789abcdef']);
    homeStorageFeature.restore(null, { mode: 'multiplayer' });
  });
});

describe('every purchase and move is the server\'s and the site\'s, applied once', () => {
  it('sends the price the store showed and its own op, and applies the answer through ledgerReceipt', () => {
    assert.match(feature, /const frame = \{ owner: visit\.owner, uid: visitUid\(uid\), op: newOpId\('sdb'\), count: n, price, \.\.\.\(Array\.isArray\(points\) \? \{ points: points\.slice\(0, n\) \} : \{\}\), \.\.\.\(key \? \{ key \} : \{\}\) \};/);
    assert.match(feature, /client\.send\('sdb_buy', frame\)/);
    const bought = feature.slice(feature.indexOf('function bought('), feature.indexOf('function setVisitCount('));
    assert.match(bought, /engine\.query\?\.\('ledgerReceipt', op, engine\) !== false && cls && n/);
    assert.ok(bought.indexOf('ledgerReceipt') < bought.indexOf('addItem(engine.inv, cls, n)'), 'nothing arrives before the receipt');
    assert.match(bought, /for \(const \[at, badge\] of BIG_SPENDERS\) if \(total >= at\)/);
    assert.match(feature, /\[\[1009, 'big_spender'\], \[2003, 'el_big_spenderino'\], \[5003, 'moneybags_magoo'\]\]/);
  });

  it('the owner applies their side of each op once, and saves at once', () => {
    const apply = feature.slice(feature.indexOf('function applyOwnerOps('), feature.indexOf('// ~~ Cabinets'));
    assert.match(apply, /\^\(sdb\|cab\)-\[0-9a-f\]\{16\}-o\$/);
    assert.match(apply, /if \(engine\.query\?\.\('ledgerReceipt', op, engine\) !== true\) continue;/);
    assert.match(apply, /flush\(engine\);/);
  });

  it('asks again on a new connection what the server never answered (the site settles each op once)', () => {
    assert.match(feature, /client\.on\('hello', \(\) => \{[\s\S]{0,200}client\.send\(t, frame\);/);
  });

  it('a key-holder\'s cabinet moves go through cabinet_move; the owner\'s are their own save\'s', () => {
    assert.match(feature, /if \(win\.owner\) return keyHolderMove\(engine, 'put', cls, n, slot\);/);
    // #108: a key-holder's take of a stored bag with things in it is refused before it is sent.
    assert.match(feature, /if \(win\.owner\) \{\n(?:.*\n){1,6}?\s+return keyHolderMove\(engine, 'take', s\.classTsid, k, slot\);/);
    assert.match(feature, /client\.send\('cabinet_move', frame\)/);
  });
});

describe('it joins the house and the furniture sales without a second hit box', () => {
  it('cabinets and boxes get the furniture sale verbs on their own target', () => {
    assert.match(street, /const storage = isStorageClass\(row\.classTsid\)/);
    assert.match(street, /const target = box \? addTarget\(/);
    assert.match(street, /extraVerbs\(target\) \{\s+if \(!session\) return null;\s+if \(target\?\.classId === VISIT_DOOR_CLASS\) return session\.apartmentDoorVerbs\(\);\s+(?:\/\/.*\n\s+)?if \(target\?\.classId !== 'home_storage'\) return session\.coveredSaleVerbs\(target\);\s+return session\.storageSaleVerbs\(target\.state\?\.uid\);/);
    assert.match(street, /runVerbOverride\(target, verbId\) \{[\s\S]*?if \(session && target\?\.classId === VISIT_DOOR_CLASS && verbId === GO_APARTMENT\) return session\.goApartment\(\) \? true : null;\s+if \(!session \|\| !String\(verbId\)\.startsWith\('furn_'\)\) return null;\s+if \(target\?\.classId !== 'home_storage'\) return session\.coveredSaleRun\(target, verbId\) \? true : null;\s+return session\.storageSaleRun\(target\.state\?\.uid, verbId\) \? true : null;/);
    assert.match(street, /engine\.query\?\.\('homeStorageVisit', info, engine\);/);
  });

  it('a box or a cabinet with things in it can\'t go up for sale (canSell)', () => {
    const [set] = saleVerbs({ owner: true, full: true });
    assert.equal(set.enabled, false);
    assert.equal(set.reason, 'This item must be emptied before it can be sold.');
    assert.equal(saleVerbs({ owner: true }).at(0).enabled, true);
  });

  it('a box with currants on it stays put, and a visited box\'s count can be kept up to date', () => {
    assert.match(homes, /engine\.query\?\.\('storagePickupIncome', id, engine\)/);
    // G1287 (#669): no count badge on the box (Glitch named the count in the hover only, Itemstack.as
    // getTooltip 509-521); the hover's subtitle names it, kept up to date for a visited box.
    assert.doesNotMatch(homes, /sdb-count/);
    assert.doesNotMatch(feature, /sdb-count/);
    assert.match(feature, /else if \(row\.display\?\.count\) subtitle = `\$\{row\.display\.count\.toLocaleString\('en-US'\)\} \$\{row\.display\.count === 1 \? labelOf\(row\.display\.classTsid\) : pluralOf\(row\.display\.classTsid\)\}`;/);
    assert.match(feature, /if \(piece\.item\.display\) piece\.item\.display\.count = stock;/);
    assert.match(homes, /refreshFurniture\(engine\) \{\s+if \(scene\?\.furnitureLayer\) renderFurniture\(engine\);/);
  });

  it('no targets while Decoration or Cultivation Mode is on (the builder keeps its own Display)', () => {
    assert.match(feature, /const editing = w === 'own' && ownState\(\)\.mode;/);
    // Apartment keys (2026-11-30): in the apartment its key opens the cabinets, and its boxes sell to nobody.
    assert.match(feature, /const selectable = !editing && \(owner \|\| \(isSdbClass\(row\.classTsid\) && !visit\?\.apartment && !visit\?\.treehouse && !visit\?\.model\) \|\| \(visit\?\.key && visit\.tower == null\)\);/);
  });
});

describe('the windows (CabinetDialog.as, StoreBuyUI.as) in both skins', () => {
  it('draws the grid with rows_display rows shown, Done, Move Here, and leaves the pack uncovered', () => {
    assert.match(windows, /wrap\.style\.maxHeight = `\$\{rowsDisplay \* 52 \+ \(rowsDisplay - 1\) \* 18 \+ 24\}px`;/);
    assert.match(windows, /'Done'/);
    assert.match(windows, /'Move Here'/);
    assert.match(windows, /\.hst-win \{ position: fixed; z-index: calc\(var\(--z-panel\) - 1\);/);
    // #325: it stops at the pack bar's live top (game.js --pack-live-height), not a fixed 230 px.
    assert.match(windows, /max-height: calc\(100dvh - max\(64px, 9vh\) - var\(--safe-t, 0px\) - var\(--pack-live-height, 112px\) - 8px\);/);
    // findDropTarget: an empty slot, or the same class under its stackmax.
    assert.match(windows, /return s\.classTsid === cls && s\.count < \(opts\.stackmax\?\.\(cls\) \?\? Infinity\);/);
  });

  it('#325: fits a small phone (360 wide, 365 tall): no sideways scroll, the shelves wrap and a short window scrolls from its top', () => {
    const css = (sel) => {
      const at = windows.indexOf(sel);
      assert.ok(at >= 0, sel);
      return windows.slice(at, windows.indexOf('}', at));
    };
    // The picture gives way first; the shelves never push the window wider than the screen.
    assert.match(css('.hst-art {'), /flex: 0 1 96px; min-width: 56px;/);
    assert.match(css('.hst-grid-wrap {'), /min-width: 0; overflow-x: hidden;/);
    const narrow = windows.slice(windows.indexOf('@media (max-width: 480px)'), windows.indexOf('@media (max-height: 520px)'));
    assert.match(narrow, /\.hst-win:not\(\.hst-dialog\) \{ width: calc\(100vw - 24px\); \}/);
    assert.match(narrow, /\.hst-grid \{ grid-template-columns: repeat\(auto-fill, 50px\);/);
    assert.match(narrow, /\.hst-win header small \{ order: 2; flex-basis: 100%; \}/);
    const short = windows.slice(windows.indexOf('@media (max-height: 520px)'));
    assert.match(short, /\.hst-body \{ align-items: flex-start; \}/);
    assert.match(short, /\.hst-grid-wrap \{ max-height: none !important; overflow: visible; \}/);
    // Up and down keys go by the slots a row shows now.
    assert.match(windows, /ArrowUp: -shown, ArrowDown: shown/);
    // The cabinet's own width (cols) still sets the shelves on a wider screen.
    assert.match(windows, /wrap\.style\.setProperty\('--cols', String\(cols\)\);/);
  });

  it('dresses the Classic skin in the original dialog\'s blocker colour (0x213036, the token nearest it)', () => {
    assert.match(windows, /:root\[data-ui="classic"\] \.hst-win \{ background: var\(--c-navy-30\);/);
    assert.match(read('public/style.css'), /--c-navy-30: #24303a;/);
  });

  it('says what the original said, with no em-dashes', () => {
    for (const s of [feature, windows]) {
      const strings = [...s.matchAll(/'([^'\n]{3,})'|`([^`\n]{3,})`/g)].map((m) => m[1] || m[2]).filter((x) => /[a-z] [a-z]/i.test(x));
      for (const x of strings) assert.doesNotMatch(x, /—/, x);
    }
  });
});

describe('names from neighbours-mp.js are imported wherever a feature calls them', () => {
  // A key-holder walking into a friend's house threw "possessive is not defined": this feature
  // called it for a visitor's cabinet and display-box subtitles and never imported it.
  it('no feature calls one of its exports without importing or defining it', () => {
    const names = [...read('public/js/neighbours-mp.js').matchAll(/^export (?:async )?function (\w+)/gm)].map((m) => m[1]);
    assert.ok(names.includes('possessive'));
    const dir = join(root, 'public/js/features');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
      const code = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      const imported = new Set([...code.matchAll(/import\s*\{([^}]*)\}\s*from/g)]
        .flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop())).filter(Boolean));
      for (const n of names) {
        if (!new RegExp(`(?<![.\\w$])${n}\\(`).test(code)) continue;
        if (new RegExp(`(?:function|const|let|var)\\s+${n}\\b`).test(code)) continue;
        assert.ok(imported.has(n), `${f} calls ${n}() without importing it`);
      }
    }
  });
});

describe('#511 (G1027): the display box lists every item it takes', () => {
  it('no cap at 80: items late in the alphabet are offered', async () => {
    const { depositChoices } = await import('../public/js/features/home-storage-feature.js?v=6909ec51');
    const { ITEM_CATALOG } = await import('../public/js/inventory.js?v=f2b875a0');
    // 120 plain things in the pack (the catalog in node holds only the starter items).
    const added = [];
    for (let i = 0; i < 120; i += 1) {
      const cls = `zz_r511_${String(i).padStart(3, '0')}`;
      if (ITEM_CATALOG[cls]) continue;
      ITEM_CATALOG[cls] = { label: `Thing ${String(i).padStart(3, '0')}`, icon: '' };
      added.push(cls);
    }
    const inv = Object.fromEntries(added.map((cls) => [cls, 2]));
    const engine = { inv, mode: 'solo' };
    const row = { id: 'b1', classTsid: 'bag_furniture_sdb' };
    let all;
    try {
      all = depositChoices(engine, row);
    } finally {
      for (const cls of added) delete ITEM_CATALOG[cls];
    }
    assert.equal(all.length, 120, `${all.length} choices`);
    assert.equal(all.at(-1).label, 'Thing 119', 'the 120th by name is there');
    const labels = all.map((c) => c.label);
    assert.deepEqual(labels, [...labels].sort((a, b) => a.localeCompare(b)), 'by name');
    assert.doesNotMatch(read('public/js/features/home-storage-feature.js'), /\.slice\(0, 80\)/);
  });

  it('a row\'s count never clips: the button is border-box and the name gives way', () => {
    const css = read('public/js/ui/storage-windows.js');
    assert.match(css, /\.hst-list button \{ box-sizing: border-box; width: 100%; min-width: 0;/);
    // A long name's own width never widens the column (the browser check: scrollWidth was 412 in 354).
    assert.match(css, /\.hst-list \{ list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax\(0, 1fr\);/);
    assert.match(css, /\.hst-list \.hst-label \{ flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/);
    assert.match(css, /\.hst-list \.hst-n \{ margin-left: auto; flex: none;/);
    assert.match(css, /el\('span', \{ class: 'hst-label' \}, it\.label\)/);
  });
});

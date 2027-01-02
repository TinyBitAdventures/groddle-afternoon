/**
 * #2122: Visiting a Tier 5 Architect of Ur player's Home Street (`MPH_576`) must show their picked
 * Lab Quarter exterior instead of falling back to Meadow, never flip the owner back to Meadow via
 * stale `holdings` / `askHeld` / `house-picker` race, broadcast `lotHouse` live via `home-live.js`,
 * keep `Quarter::look` and `Quarter::lotHouse` consistent on `room = 0`, and position `APT_MARK`
 * clear above the house roof/gable so hovering the house never hits `"<Owner>'s apartment"`.
 *
 * Run: node --test tests/lab-lot-house-visit-2122.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { changedHomeKinds, homeLiveParts, homeLivePrints } from '../public/js/home-live.js?v=40923b85';
import { visitLotHouse } from '../public/js/neighbours-mp.js?v=f4321834';
import { houseLot, shownHouse } from '../public/js/home-house.js?v=f74f5080';
import { openHousePicker } from '../public/js/ui/house-picker.js?v=df061b7d';
import { APT_MARK_CLASS, homeStreetMpFeature } from '../public/js/features/home-street-mp-feature.js?v=698ab879';
import { homesFeature } from '../public/js/features/homes-feature.js?v=9d98b838';
import { visitSceneTsid } from '../public/js/neighbours-mp.js?v=f4321834';
import { pointInHitBox, spriteWorldHitBox, targetPad } from '../public/js/pick.js?v=458da753';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const quarterFeatureSrc = readFileSync(join(root, 'public/js/features/quarter-feature.js'), 'utf8');
const quarterPhpSrc = skipWithoutSite ? '' : readFileSync(join(SITE_DIR, 'src/Quarter.php'), 'utf8');
const neighboursPhpSrc = skipWithoutSite ? '' : readFileSync(join(SITE_DIR, 'src/Neighbours.php'), 'utf8');

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('#2122: Lab Tier 5 lotHouse live broadcast, picker race, Quarter sync, PHP validation, and APT_MARK clearance', () => {
  it('home-live.js includes systems.home.lotHouse in homeLiveParts().home and publishes "home" on changes', () => {
    const baseSave = {
      systems: { home: { owned: true, style: 'meadow', house: { chassis: 'cottage', config: {}, facingRight: true }, lotHouse: null }, features: { homes: { decor: { placed: [] } } } },
      world: { streets: {} },
    };
    const labSave = structuredClone(baseSave);
    labSave.systems.home.lotHouse = { lab: true, sprite: 'door_asset_alakol_4', picked: true };
    const labSave2 = structuredClone(baseSave);
    labSave2.systems.home.lotHouse = { lab: true, sprite: 'door_asset_alakol_2', picked: true };

    assert.equal(homeLiveParts(baseSave).home.lotHouse, undefined);
    assert.deepEqual(homeLiveParts(labSave).home.lotHouse, { lab: true, sprite: 'door_asset_alakol_4', picked: true });
    assert.deepEqual(changedHomeKinds(homeLivePrints(baseSave), homeLivePrints(labSave)), ['home']);
    assert.deepEqual(changedHomeKinds(homeLivePrints(labSave), homeLivePrints(labSave2)), ['home']);
    assert.deepEqual(changedHomeKinds(homeLivePrints(labSave2), homeLivePrints(baseSave)), ['home']);
  });

  it('visitLotHouse accepts Neighbours::labLotHouse output ({ lab: true, sprite }) and renders that Alakol exterior', () => {
    const normalized = visitLotHouse({ lab: true, sprite: 'door_asset_alakol_4' });
    assert.deepEqual(normalized, { sprite: 'door_asset_alakol_4' });
    const shown = shownHouse({ chassis: 'cottage', config: {}, facingRight: true }, normalized, 'meadow');
    assert.equal(shown.chassis, 'lot');
    assert.equal(shown.config.sprite, 'door_asset_alakol_4');
  });

  it('house-picker.js selecting a Lab exterior while a Quarter lot is active does not let async setLotHouse(false) clobber setLabLotHouse', async () => {
    const savedDoc = globalThis.document;
    const savedWin = globalThis.window;
    const host = new FakeEl('div');
    const doc = {
      head: new FakeEl('head'),
      body: host,
      createElement: (tag) => {
        const el = new FakeEl(tag);
        el.style.setProperty = (k, v) => { el.style[k] = v; };
        return el;
      },
      createTextNode: (t) => ({ text: t }),
      getElementById: () => null,
      querySelector: () => null,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    globalThis.document = doc;
    globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener: () => {}, removeEventListener: () => {} };
    try {
      let lotOn = true;
      let labSprite = '';
      let resolveLotOff;
      const calls = [];
      const opened = openHousePicker({
        getHouse: () => ({ chassis: 'cottage', config: {}, facingRight: true }),
        onChange: () => ({ ok: true }),
        changed: () => false,
        onClose: () => {},
        lotCard: () => ({ sprite: 'door_asset_house_large_01', name: 'Meadow House', label: '1105 Mien Evoke', on: lotOn }),
        setLotHouse: (show) => {
          calls.push(['setLotHouse', show]);
          return new Promise((resolve) => {
            resolveLotOff = () => {
              lotOn = show === true;
              // Simulate a buggy/stale callback that cleared lotHouse before guard
              labSprite = '';
              resolve(true);
            };
          });
        },
        labLotCards: () => [{ sprite: 'door_asset_alakol_4', name: 'Alakol 4', on: labSprite === 'door_asset_alakol_4' }],
        setLabLotHouse: (sprite) => {
          calls.push(['setLabLotHouse', sprite]);
          labSprite = sprite || '';
          return true;
        },
      });
      assert.equal(opened, true);
      const btn = host.all().find((n) => n.dataset?.hpLabLot === 'door_asset_alakol_4');
      assert.ok(btn, 'Lab exterior button rendered');
      btn.fire('click');
      // Immediately active before async setLotHouse(false) even settles
      assert.equal(labSprite, 'door_asset_alakol_4');
      assert.ok(resolveLotOff, 'setLotHouse(false) was called');
      resolveLotOff();
      await wait(5);
      // Even if setLotHouse(false) cleared it on resolve, house-picker restores the selected Lab exterior
      assert.equal(labSprite, 'door_asset_alakol_4');
    } finally {
      if (savedDoc === undefined) delete globalThis.document;
      else globalThis.document = savedDoc;
      if (savedWin === undefined) delete globalThis.window;
      else globalThis.window = savedWin;
    }
  });

  it('quarter-feature.js guards active Lab lotHouse in syncLotHouse and syncs holdings in setLotHouseShown', () => {
    assert.match(quarterFeatureSrc, /function syncLotHouse\(engine\)\s*\{[\s\S]{0,160}if \(engine\.homeContext\?\.\(\)\?\.lotHouse\?\.lab === true\) return;/);
    assert.match(quarterFeatureSrc, /const saved = await online\.account\.quarterLook\(\{ homeHouse: want \}\);[\s\S]{0,260}holdings = holdings\.map\(/);
  });

  it('Neighbours.php defines labLotHouse and wires it before Quarter::lotHouse; Quarter.php scopes room = 0 for home_house', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
    assert.match(neighboursPhpSrc, /'lotHouse' => self::labLotHouse\(\$this->minn, \$owner, \$theirs\) \?\? Quarter::lotHouse\(\$this->minn, \$owner, \$me\)/);
    assert.match(quarterPhpSrc, /elseif \(\$kind === self::KIND_LOT && array_key_exists\('home_house', \$read\['change'\]\)\)[\s\S]{0,220}AND room = 0/);

    // Static check of Neighbours::labLotHouse behavior via PHP reflection & fake Seams/Db stub
    const phpCheck = `
      namespace Minn {
        class Db {
          public int $tierPoints = 0;
          public function table(string $name): string { return 'wp_' . $name; }
          public function row(string $sql, array $args = []): ?array { return null; }
          public function rows(string $sql, array $args = []): array { return []; }
          public function value(string $sql, array $args = []): mixed { return null; }
        }
      }
      namespace Minn\\Extension {
        class Seams { public \\Minn\\Db $db; public function __construct(\\Minn\\Db $db) { $this->db = $db; } }
      }
      namespace Groddle\\Minn {
        class TesterLab {
          public static int $fakeTier = 5;
          public static function access(\\Minn\\Db $db, int $userId): array {
            return ['points' => 0, 'labPoints' => 0, 'tier' => self::$fakeTier, 'eligible' => self::$fakeTier >= 1, 'linkedMain' => 0];
          }
        }
      }
      namespace {
        require_once $argv[1] . '/src/Neighbours.php';
        $minn = new \\Minn\\Extension\\Seams(new \\Minn\\Db());
        $make = static fn($lotHouse) => (object) ['systems' => (object) ['home' => (object) ['lotHouse' => $lotHouse]]];

        \\Groddle\\Minn\\TesterLab::$fakeTier = 5;
        $okAlakol = \\Groddle\\Minn\\Neighbours::labLotHouse($minn, 576, $make((object) ['lab' => true, 'picked' => true, 'sprite' => 'door_asset_alakol_4']));
        $okMeadow = \\Groddle\\Minn\\Neighbours::labLotHouse($minn, 576, $make((object) ['lab' => true, 'picked' => true, 'sprite' => 'door_asset_house_large_03']));
        $badSprite = \\Groddle\\Minn\\Neighbours::labLotHouse($minn, 576, $make((object) ['lab' => true, 'picked' => true, 'sprite' => 'not_a_house']));
        $unpicked = \\Groddle\\Minn\\Neighbours::labLotHouse($minn, 576, $make((object) ['lab' => true, 'picked' => false, 'sprite' => 'door_asset_alakol_4']));
        $notLab = \\Groddle\\Minn\\Neighbours::labLotHouse($minn, 576, $make((object) ['lab' => false, 'picked' => true, 'sprite' => 'door_asset_alakol_4']));

        \\Groddle\\Minn\\TesterLab::$fakeTier = 4;
        $lowTier = \\Groddle\\Minn\\Neighbours::labLotHouse($minn, 576, $make((object) ['lab' => true, 'picked' => true, 'sprite' => 'door_asset_alakol_4']));

        echo json_encode(compact('okAlakol', 'okMeadow', 'badSprite', 'unpicked', 'notLab', 'lowTier'));
      }
    `;
    const res = JSON.parse(execFileSync(PHP, ['-r', phpCheck, SITE_DIR], { encoding: 'utf8' }));
    assert.deepEqual(res.okAlakol, { lab: true, sprite: 'door_asset_alakol_4' });
    assert.deepEqual(res.okMeadow, { lab: true, sprite: 'door_asset_house_large_03' });
    assert.equal(res.badSprite, null);
    assert.equal(res.unpicked, null);
    assert.equal(res.notLab, null);
    assert.equal(res.lowTier, null);
  });
});

describe('#2122, #2308, #2314: the apartment mark is over the door, and hovering the house round it never names the apartment', () => {
  const saved = {};
  let engine;
  let answers;
  let registered;
  const ME = { id: 1, name: 'Bo' };
  const KID = { id: 576, name: 'Kid Timecard' };
  const door = { x: 1400, y: 870, height: 150 };

  before(() => {
    for (const k of ['document', 'fetch', 'groddleHomeStreet', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    answers = {};
    registered = [];
    globalThis.fetch = async (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => answers[path] || {} };
    };
    const client = { state: 'online', me: ME, on: () => () => {}, send: () => true };
    const entityLayer = new Display();
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer,
      data: {},
      streetTsid: 'GLI32N0F1UD114O',
      player: { x: 100, y: 870 },
      inv: [],
      pc: { name: ME.name, currants: 100000 },
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      param: () => null,
      homeContext: () => ({ inHome: false, room: 'street', style: 'meadow' }),
      setData() {},
      toast() {},
      pushActivity() {},
      achievement() {},
      save() {},
      register(t) { registered.push(t); return t; },
      unregister(t) { registered = registered.filter((r) => r !== t); },
      clear() {
        for (const s of [...entityLayer.children]) entityLayer.removeChild(s);
        registered = [];
        homesFeature.onStreetClear(engine);
        homeStreetMpFeature.onStreetClear(engine);
      },
    };
    homeStreetMpFeature.onTick(16, 1, engine);
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('only the small picture itself is the apartment, at window height on a house of three floors too', async () => {
    answers = { [`homes/${KID.id}/street`]: { signpost: [], poles: [], restores: [], sales: [], quarter: null, apartment: { street: 'GDOBRNDMU2V2Q34', lot: 260 } } };
    const view = {
      owner: KID,
      home: { owned: true, style: 'meadow', lotHouse: { sprite: 'door_asset_alakol_4' } },
      homes: { decor: { placed: [] }, cult: { items: [] } },
      key: false,
      pass: '',
      random: false,
      butler: null,
    };
    engine.clear();
    engine.streetTsid = visitSceneTsid(KID.id, 'street');
    assert.equal(homeStreetMpFeature.homeStreetVisit({ owner: KID.id, name: KID.name, room: 'street', key: false, view, spots: { door } }, engine), true);
    await wait(5);

    const [t] = registered.filter((r) => r.classId === APT_MARK_CLASS);
    assert.ok(t, 'apartment mark registered');
    const { x, y } = t.sprite;
    assert.equal(y, door.y - door.height - 20, 'just over the door, not in the sky over the roof');
    const box = spriteWorldHitBox({ x, y, _worldHitW: t.sprite._worldHitW, _worldHitH: t.sprite._worldHitH }, targetPad(t));
    assert.equal(pointInHitBox(box, door.x, y - 20), true, 'the picture');
    assert.ok(box.right - box.left <= 60 && box.bottom - box.top === 40, 'no room round it');
    assert.ok(box.bottom < door.y - door.height, 'the door is the door');
    const roofY = door.y + houseLot('lot', { sprite: 'door_asset_alakol_4' }, false).bounds.t;
    for (const [px, py] of [[door.x, y - 50], [door.x, roofY + 20], [door.x - 45, y - 20], [door.x + 45, y - 20]]) assert.equal(pointInHitBox(box, px, py), false, `the house at ${px}, ${py}`);
  });
});

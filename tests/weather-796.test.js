/**
 * #796 (a player's weather design; ours, solo preview only): rain, fog, snow, Firebog smoke and
 * embers, and Naraka fire behind `?weather=<name>` or `?weather=auto` on /play/.
 * - the presets and the auto region table (js/weather.js), its seeded three-game-hour roll, where
 *   weather may show (the day/night skies' rule with its two differences) and the particle budget;
 * - the online guard: /play/online/ never loads or starts it (online-boot.js holds GRODDLE_WEATHER
 *   'off' before game.js, game.js's weatherRequest refuses multiplayer and that flag, and nothing
 *   imports the weather modules statically, so a page without the parameter pays nothing);
 * - in Chrome: every preset starts and draws (particles or fog) with its sound (a bed, the crackle
 *   or both), the storm's rumble after a flash, silence on Mute; a page without the parameter
 *   and the online page never fetch the weather modules.
 * Run: node --test tests/weather-796.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CAVE_WORDS,
  FIRE_PRESETS,
  FLASH_MS,
  MAX_PARTICLES,
  WEATHER_NAMES,
  WEATHER_PERIOD_MS,
  WEATHER_PRESETS,
  WEATHER_REGIONS,
  autoWeather,
  flashLevel,
  nextFlashAt,
  particleBudget,
  particleCount,
  weatherPeriod,
  weatherPlace,
  weatherPreset,
  weatherRegionOf,
} from '../public/js/weather.js?v=077baf98';
import { GAME_EPOCH_MS, GAME_HOUR_MS } from '../public/js/game-day.js?v=72598839';
import { startWeather, WEATHER_SOUNDS } from '../public/js/weather-view.js?v=27b328a2';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const street = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));

describe('#796: the weather presets', () => {
  it('every preset Austin asked for exists, with a label', () => {
    for (const name of ['light-rain', 'rain', 'thunderstorm', 'fog', 'flurries', 'blizzard', 'smoky-haze', 'embers', 'firebog', 'naraka']) {
      assert.ok(WEATHER_NAMES.includes(name), name);
      assert.ok(WEATHER_PRESETS[name].label, `${name} label`);
    }
    assert.equal(weatherPreset('Light Rain').name, 'light-rain');
    assert.equal(weatherPreset('nope'), null);
    assert.equal(weatherPreset('auto'), null, 'auto is a mode, not a preset');
  });

  it('rain gets heavier from light rain to the storm; the storm is darker and is the only one that flashes', () => {
    const d = (n) => WEATHER_PRESETS[n].particles[0].density;
    assert.ok(d('light-rain') < d('rain') && d('rain') < d('thunderstorm'));
    assert.ok(WEATHER_PRESETS.thunderstorm.tint.alpha > WEATHER_PRESETS.rain.tint.alpha);
    for (const n of WEATHER_NAMES) assert.equal(Boolean(WEATHER_PRESETS[n].flashes), n === 'thunderstorm', n);
  });

  it('the blizzard is dense, wind-blown and pales the street; flurries are light', () => {
    const b = WEATHER_PRESETS.blizzard;
    const f = WEATHER_PRESETS.flurries;
    assert.equal(b.particles[0].kind, 'snow');
    assert.ok(b.particles[0].density >= 3.5 * f.particles[0].density);
    assert.ok(b.particles[0].wind > 200, 'blown sideways');
    assert.equal(b.tint.mode, 'normal', 'a pale white wash (multiply cannot lighten)');
    assert.ok(b.tint.color >= 0xf0f0f0);
  });

  it('fog lies low; Firebog is smoky haze and rising embers together; Naraka is embers and a warm glow', () => {
    assert.equal(WEATHER_PRESETS.fog.fog.low, true);
    assert.deepEqual(WEATHER_PRESETS.fog.particles, []);
    const fb = WEATHER_PRESETS.firebog;
    assert.equal(fb.particles[0].kind, 'ember');
    assert.ok(fb.fog && fb.tint, 'the haze and its brown-grey tint');
    assert.deepEqual(fb.particles[0], WEATHER_PRESETS.embers.particles[0]);
    assert.equal(fb.fog.color, WEATHER_PRESETS['smoky-haze'].fog.color);
    for (const n of ['embers', 'firebog', 'naraka']) assert.ok(WEATHER_PRESETS[n].particles[0].speed[1] < 0, `${n} embers rise`);
    assert.ok(WEATHER_PRESETS.naraka.glow && WEATHER_PRESETS.naraka.particles[0].density > WEATHER_PRESETS.embers.particles[0].density);
  });

  it("Austin's ruling 2026-11-29: fog and the Firebog's smoky haze a third lighter, flurries a third denser", () => {
    // Signposts must read clearly through the haze; flakes must show against white snow.
    const P = WEATHER_PRESETS;
    assert.deepEqual([P.fog.fog.alpha, P.fog.tint.alpha], [0.24, 0.05]); // was 0.36, 0.08
    assert.deepEqual([P['smoky-haze'].fog.alpha, P['smoky-haze'].tint.alpha], [0.28, 0.2]); // was 0.42, 0.3
    assert.deepEqual([P.firebog.fog.alpha, P.firebog.tint.alpha], [0.25, 0.17]); // was 0.38, 0.26
    assert.equal(P.flurries.particles[0].density, 175); // was 130
    for (const [now, was] of [[P.fog.fog.alpha, 0.36], [P['smoky-haze'].fog.alpha, 0.42], [P.firebog.fog.alpha, 0.38]]) {
      assert.ok(Math.abs(now / was - 2 / 3) < 0.03, `about a third lighter: ${was} to ${now}`);
    }
    assert.ok(Math.abs(P.flurries.particles[0].density / 130 - 4 / 3) < 0.03, 'about a third denser');
    // The fireplace crackle under the fire presets stays as it was (the sound test below pins it).
    // A flake has a cool grey rim, so it shows over white snow.
    assert.match(read('public/js/weather-view.js'), /dot\(ATLAS\.snow, \[[^\n]*rgba\(150,166,190,0\.55\)/);
  });

  it('lightning is gentle: several seconds apart at least, a soft double flash under a third of full white', () => {
    const f = WEATHER_PRESETS.thunderstorm.flashes;
    assert.ok(f.minGapMs >= 5000, 'never a strobe');
    for (let i = 0; i < 50; i++) assert.ok(nextFlashAt(f, 1000, Math.random) >= 1000 + f.minGapMs);
    let peak = 0;
    for (let t = 0; t <= FLASH_MS + 50; t += 5) peak = Math.max(peak, flashLevel(t, f.peak));
    assert.ok(peak <= f.peak + 1e-9 && f.peak <= 0.34);
    assert.equal(flashLevel(FLASH_MS, f.peak), 0);
    assert.equal(flashLevel(-1, f.peak), 0);
    assert.equal(nextFlashAt(null, 0), Infinity);
  });

  it('particles are capped by screen area and device: phones far fewer, reduced motion fewer again', () => {
    assert.equal(particleBudget({ cssWidth: 1440, cssHeight: 900 }), 1);
    assert.equal(particleBudget({ cssWidth: 2560, cssHeight: 1440 }), 1, 'a bigger screen gets no more');
    assert.equal(particleBudget({ cssWidth: 640, cssHeight: 400 }), 0.5, 'a small window gets half');
    const phone = particleBudget({ cssWidth: 393, cssHeight: 852, phone: true });
    assert.ok(phone <= 0.2);
    assert.ok(particleBudget({ cssWidth: 1440, cssHeight: 900, reduced: true }) <= 0.35);
    const blizzard = WEATHER_PRESETS.blizzard.particles[0];
    assert.ok(particleCount(blizzard, phone) <= 120, `a phone's blizzard: ${particleCount(blizzard, phone)}`);
    assert.equal(particleCount({ density: 99999 }, 1), MAX_PARTICLES);
  });

  it('the fire presets keep Tiny Speck\'s Fireplace_1.1 crackle (the other presets: our beds, tests/weather-sound-796.test.js)', () => {
    assert.deepEqual(Object.keys(WEATHER_SOUNDS).sort(), [...FIRE_PRESETS].sort());
    const keys = JSON.parse(read('public/assets/content/sound-keys.json')).keys;
    const row = keys.AMBIENT_FIREPLACE;
    assert.equal(row.origin, 'sounds-zip');
    assert.equal(row.zipFile, '1350094056-Fireplace_1.1.mp3');
    assert.equal(row.category, 'music', 'never a synth stand-in while it loads');
    for (const k of Object.values(WEATHER_SOUNDS)) assert.equal(k, 'AMBIENT_FIREPLACE');
  });
});

describe('#796: ?weather=auto rolls by region', () => {
  it("the player's regions: Firebog, snow, Naraka, Groddle, the conifer forests", () => {
    assert.equal(weatherRegionOf(72), 'firebog'); // Chakra Phool
    assert.equal(weatherRegionOf('63'), 'firebog'); // Shimla Mirch
    assert.equal(weatherRegionOf('137'), 'snow'); // Nottis
    assert.equal(weatherRegionOf('141'), 'snow'); // Drifa
    assert.equal(weatherRegionOf('40'), 'naraka');
    assert.equal(weatherRegionOf('58'), 'groddle'); // Groddle Meadow
    assert.equal(weatherRegionOf('75'), 'conifer'); // Bortola
    assert.equal(weatherRegionOf('143'), null); // Vortex of Random
    const states = (r) => WEATHER_REGIONS[r].states.map(([p]) => p).sort();
    assert.deepEqual(states('groddle'), ['clear', 'fog', 'light-rain']);
    assert.ok(states('conifer').includes('rain') && states('conifer').includes('thunderstorm'));
    assert.ok(states('snow').every((p) => ['flurries', 'blizzard', 'clear'].includes(p)));
    assert.ok(states('firebog').includes('firebog'));
    assert.deepEqual(states('naraka'), ['naraka']);
    for (const r of Object.values(WEATHER_REGIONS)) for (const [p] of r.states) assert.ok(p === 'clear' || WEATHER_PRESETS[p], p);
    const hubs = Object.values(WEATHER_REGIONS).flatMap((r) => r.hubs);
    assert.equal(new Set(hubs).size, hubs.length, 'a hub is in one region');
  });

  it('a roll holds three game hours, is the same on every page and every street of a region, and changes', () => {
    assert.equal(WEATHER_PERIOD_MS, 3 * GAME_HOUR_MS);
    const start = GAME_EPOCH_MS + 5000 * WEATHER_PERIOD_MS;
    assert.equal(weatherPeriod(start), 5000);
    const a = autoWeather('58', start + 1);
    const b = autoWeather('64', start + WEATHER_PERIOD_MS - 1); // Groddle Heights, the last ms of it
    assert.equal(a.preset, b.preset);
    assert.equal(a.until, start + WEATHER_PERIOD_MS);
    assert.deepEqual(autoWeather('58', start + 1), a, 'deterministic');
    const seen = new Set();
    for (let i = 0; i < 60; i++) seen.add(autoWeather('58', start + i * WEATHER_PERIOD_MS).preset);
    assert.deepEqual([...seen].sort(), ['clear', 'fog', 'light-rain'], 'each Groddle state comes up');
    for (let i = 0; i < 20; i++) assert.equal(autoWeather('40', start + i * WEATHER_PERIOD_MS).preset, 'naraka', 'Naraka always burns');
    assert.notDeepEqual(
      Array.from({ length: 12 }, (_, i) => autoWeather('75', start + i * WEATHER_PERIOD_MS).preset),
      Array.from({ length: 12 }, (_, i) => autoWeather('75', start + i * WEATHER_PERIOD_MS, 7).preset),
      'weatherseed shifts the rolls',
    );
    assert.equal(autoWeather('143', start).preset, 'clear');
  });
});

describe('#796: where weather shows (the day/night skies rule, sky-clock.js ownSkyReason)', () => {
  it('open sky yes; indoors, a home room, quest rooms and own-light places no', () => {
    assert.deepEqual(weatherPlace(street('GA983PEN5DT21G9')), { ok: true, reason: 'open sky' }); // Gavad Park, Bortola
    assert.equal(weatherPlace(street('GA983PEN5DT21G9'), { interior: true }).ok, false);
    assert.equal(weatherPlace(street('GA983PEN5DT21G9'), { place: 'room' }).ok, false);
    assert.equal(weatherPlace({ label: 'Quest', hubId: '61', gradient: { top: '88ccff', bottom: 'ffffff' } }).ok, false);
    assert.equal(weatherPlace({ label: 'Memory', hubId: '58', ownLight: true, gradient: { top: '88ccff', bottom: 'ffffff' } }).ok, false);
    assert.equal(weatherPlace(null).ok, false);
  });

  it("caves never; Tiny Speck's night-painted snow and bog streets still get weather", () => {
    assert.equal(weatherPlace(street('GHV1U1OJ7DB3RGF')).ok, true, 'Frysta Virki, Nottis, a night sky of its own');
    const cavern = street('GHFA15VS0UC3ITS'); // Drifa's Dark Cavern
    assert.match(cavern.label, CAVE_WORDS);
    assert.deepEqual(weatherPlace(cavern), { ok: false, reason: 'a cave' });
    for (const hub of ['50', '78', '51']) {
      assert.equal(weatherPlace({ label: 'Somewhere', hubId: hub, gradient: { top: '88ccff', bottom: 'ffffff' } }).ok, false, `hub ${hub}`);
    }
  });

  it('Naraka has no sky but burns: the fire presets only', () => {
    const naraka = street('GA5PV4T79OE2AOA'); // Mahatam Audarika
    for (const p of FIRE_PRESETS) assert.equal(weatherPlace(naraka, { preset: p }).ok, true, p);
    assert.equal(weatherPlace(naraka, { preset: 'rain' }).ok, false);
  });
});

/** game.js's weatherRequest on its own, from its source. */
function gateFromGame() {
  const src = read('public/game.js');
  const m = src.match(/function weatherRequest\(search, mode, scope\) \{[\s\S]*?\n\}/);
  assert.ok(m, 'game.js has weatherRequest');
  return new Function(`${m[0]}; return weatherRequest;`)();
}

describe('#796: never in the multiplayer game', () => {
  it("game.js's gate: a solo page with ?weather= only; multiplayer and GRODDLE_WEATHER 'off' never", () => {
    const gate = gateFromGame();
    assert.deepEqual(gate('?weather=rain', 'solo', {}), { name: 'rain', seed: 0 });
    assert.deepEqual(gate('?autostart=1&weather=auto&weatherseed=3', 'solo', {}), { name: 'auto', seed: 3 });
    assert.equal(gate('?autostart=1', 'solo', {}), null, 'no parameter, nothing');
    assert.equal(gate('?weather=rain', 'multiplayer', {}), null);
    assert.equal(gate('?weather=rain', 'solo', { GRODDLE_WEATHER: 'off' }), null);
    assert.equal(gate('?weather=<script>', 'solo', {}), null);
  });

  it('the weather modules load only through that gate: no static import anywhere, nothing in the features list', () => {
    const game = read('public/game.js');
    const imports = [...game.matchAll(/import\(['"]\.\/js\/weather[^'"]*['"]\)/g)];
    assert.equal(imports.length, 1, 'one dynamic import');
    const at = game.indexOf(imports[0][0]);
    // #799: the import sits in loadWeatherView, which runs only from the ?weather= gate or a
    // community map's Time and weather panel, each behind weatherRequest's solo check.
    const before = game.slice(Math.max(0, at - 400), at);
    assert.match(before, /function loadWeatherView\(request\) \{[\s\S]*weatherLoading = $/);
    const calls = [...game.matchAll(/loadWeatherView\(/g)].map((m) => m.index).filter((i) => !game.slice(i - 9, i).includes('function'));
    assert.equal(calls.length, 2, 'two callers');
    assert.match(game.slice(calls[0] - 200, calls[0]), /const weatherAsk = weatherRequest\(location\.search, GAME_MODE, globalThis\);\s*if \(weatherAsk\) \{\s*$/);
    assert.match(game.slice(calls[1] - 300, calls[1]), /if \(!weatherRequest\('\?weather=auto', GAME_MODE, globalThis\)\) return null;[\s\S]*const run = await $/);
    assert.match(game.slice(calls[1] - 2000, calls[1]), /if \(draftStart\?\.kind === 'map' && communityMap\(\)\) \{/);
    const files = [];
    const walk = (dir) => {
      for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) { if (!/vendor|assets/.test(e.name)) walk(p); } else if (/\.(js|html)$/.test(e.name)) files.push(p);
      }
    };
    walk('public');
    for (const f of files) {
      if (f === 'public/js/weather.js' || f === 'public/js/weather-view.js') continue;
      const src = read(f);
      assert.ok(!/^\s*import\s+[^(;][^;]*['"][^'"]*\/weather(-view)?\.js/m.test(src), `${f} imports weather statically`);
      if (f !== 'public/game.js') assert.ok(!/\/weather(-view)?\.js/.test(src), `${f} names the weather modules`);
    }
  });

  it("online-boot holds GRODDLE_WEATHER 'off' before it adds game.js, and the online page drops ?weather=", async () => {
    const boot = read('public/js/online-boot.js');
    const enter = boot.slice(boot.indexOf('async function enter('));
    const hold = enter.indexOf('holdWeatherOff(window);');
    const script = enter.indexOf("document.createElement('script')");
    assert.ok(hold > 0 && script > hold, 'held before the game script is made');
    const src = boot.match(/export function holdWeatherOff\(scope = globalThis\) \{[\s\S]*?\n\}/)[0];
    const holdWeatherOff = new Function(`${src.replace('export ', '')}; return holdWeatherOff;`)();
    const scope = {};
    assert.equal(holdWeatherOff(scope), 'off');
    try { scope.GRODDLE_WEATHER = 'on'; } catch { /* strict mode throws */ }
    assert.equal(scope.GRODDLE_WEATHER, 'off', 'not writable');
    assert.equal(holdWeatherOff(scope), 'off', 'a second boot keeps it');
    assert.equal(gateFromGame()('?weather=rain', 'solo', scope), null);
    const online = read('public/play/online/index.html');
    assert.match(online, /strips location\.search/);
    assert.doesNotMatch(online, /weather/i);
  });

  it('startWeather itself refuses a multiplayer page or the online flag', () => {
    const host = { PIXI: {}, world: {}, atmosphere: {}, request: { name: 'rain' } };
    assert.equal(startWeather({ ...host, mode: 'multiplayer' }), null);
    try {
      globalThis.GRODDLE_WEATHER = 'off';
      assert.equal(startWeather({ ...host, mode: 'solo' }), null);
    } finally {
      delete globalThis.GRODDLE_WEATHER;
    }
    assert.equal(startWeather({ ...host, mode: 'solo', request: { name: 'nope' } }), null);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#796 in Chrome (1440x900): each preset starts and draws; no parameter, no weather', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'weather-796 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('all ten presets on fitting streets, auto, a plain page and the online page', { timeout: 300_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 900 } });
    const tab = await ctx.newPage();
    const fetched = [];
    tab.on('request', (r) => { if (/\/js\/weather(-view)?\.js/.test(r.url())) fetched.push(r.url()); });
    const q = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&qurazy=off';
    const ready = () => tab.waitForFunction(() => !document.body.classList.contains('is-booting') && window.groddleQA, null, { timeout: 60_000 });
    // A plain page: no weather module fetched, no weather drawn.
    await tab.goto(`${base}${q}&streetdemo=GA983PEN5DT21G9`);
    await ready();
    await tab.waitForTimeout(1500);
    assert.deepEqual(fetched, [], 'no parameter, no weather module');
    assert.equal(await tab.evaluate(() => document.querySelector('canvas').dataset.weather ?? null), null);
    const where = {
      'light-rain': 'GCR10157DMK1L0G', rain: 'GA983PEN5DT21G9', thunderstorm: 'GA9EAH3R8DT2R18', fog: 'GCR10157DMK1L0G',
      flurries: 'GHV7EKEL4MA3L56', blizzard: 'GHF468KKJGD3IMD', 'smoky-haze': 'GA97L62229522GS', embers: 'GIF102S56SV16TJ',
      firebog: 'GA95U14319524O9', naraka: 'GA5PV4T79OE2AOA',
    };
    for (const [name, tsid] of Object.entries(where)) {
      await tab.goto(`${base}${q}&streetdemo=${tsid}&weather=${name}`);
      await ready();
      await tab.waitForFunction((n) => document.querySelector('canvas').dataset.weather === n, name, { timeout: 20_000 });
      const s = await tab.evaluate(() => window.groddleWeather.state());
      assert.equal(s.shown, true, `${name} shows (${s.where})`);
      assert.ok(s.particles > 0 || s.fog > 0, `${name} draws: ${JSON.stringify(s)}`);
      if (WEATHER_PRESETS[name].particles.length) assert.ok(s.particles > 0, `${name} particles`);
      if (WEATHER_PRESETS[name].fog) assert.ok(s.fog > 0, `${name} fog`);
      assert.equal(s.particleContainer, true, 'Pixi ParticleContainer');
      if (name === 'thunderstorm') {
        assert.equal(await tab.evaluate(() => window.groddleWeather.flash()), true);
        await tab.waitForFunction(() => Number(document.querySelector('canvas').dataset.weatherFlashes) >= 1, null, { timeout: 5000 });
      }
      // Each preset's sound (tests/weather-sound-796.test.js has the beds): the crackle, a bed or both.
      const fire = FIRE_PRESETS.includes(name);
      const want = [fire ? 'AMBIENT_FIREPLACE' : '', ['embers', 'firebog'].includes(name) ? '' : `bed:${name}`].filter(Boolean).join('+');
      await tab.waitForFunction((w) => document.querySelector('canvas').dataset.weatherSound === w, want, { timeout: 5000 });
    }
    // With sound on: the storm's bed plays and every flash brings a rumble.
    await tab.goto(`${base}${q}&streetdemo=${where.thunderstorm}&weather=thunderstorm&sound=1`);
    await ready();
    await tab.waitForFunction(() => document.querySelector('canvas').dataset.weatherSound === 'bed:thunderstorm', null, { timeout: 20_000 });
    assert.equal(await tab.evaluate(() => window.groddleWeather.flash()), true);
    await tab.waitForFunction(() => Number(document.querySelector('canvas').dataset.weatherThunder) >= 1, null, { timeout: 5000 });
    const loud = await tab.evaluate(() => window.groddleWeather.state());
    // The bed (a small fixed pool of drop voices), the waterfall hint, a roll and the drops ringing now.
    assert.ok(loud.soundNodes > 0 && loud.soundNodes <= 64, `nodes ${loud.soundNodes}`);
    assert.equal(loud.soundCandidate, 'c', 'the default rain: drops over a hint of the waterfall');
    assert.equal(await tab.evaluate(() => document.querySelector('canvas').dataset.weatherSoundCandidate), 'c');
    // The QA switch: &weathersound=a is the waterfall rain, made from Tiny Speck's recording.
    await tab.goto(`${base}${q}&streetdemo=${where.rain}&weather=rain&sound=1&weathersound=a`);
    await ready();
    await tab.waitForFunction(() => document.querySelector('canvas').dataset.weatherSoundCandidate === 'a', null, { timeout: 20_000 });
    await tab.waitForFunction(() => window.groddleWeather.state().rain?.recording === 'full', null, { timeout: 20_000 });
    await tab.goto(`${base}${q}&streetdemo=${where.naraka}&weather=naraka&sound=1`);
    await ready();
    await tab.waitForFunction(() => document.querySelector('canvas').dataset.weatherSound === 'AMBIENT_FIREPLACE+bed:naraka', null, { timeout: 20_000 });
    // Mute (the mute button): every weather node goes (the crackle too).
    await tab.evaluate(() => document.getElementById('mute-btn').click());
    await tab.waitForFunction(() => document.querySelector('canvas').dataset.weatherSound === 'none', null, { timeout: 5000 });
    assert.equal((await tab.evaluate(() => window.groddleWeather.state())).soundNodes, 0);
    await tab.evaluate(() => document.getElementById('mute-btn').click());
    // Auto on a Naraka street is always Naraka fire.
    await tab.goto(`${base}${q}&streetdemo=GA5PV4T79OE2AOA&weather=auto`);
    await ready();
    await tab.waitForFunction(() => document.querySelector('canvas').dataset.weather === 'naraka', null, { timeout: 20_000 });
    assert.equal(await tab.evaluate(() => document.querySelector('canvas').dataset.weatherRegion), 'naraka');
    // The online page with ?weather=: its gate never fetches the weather modules.
    fetched.length = 0;
    await tab.goto(`${base}/play/online/?weather=rain`);
    await tab.waitForTimeout(2500);
    assert.equal(new URL(tab.url()).search, '', 'the query is stripped');
    assert.deepEqual(fetched, []);
    await ctx.close();
  });
});

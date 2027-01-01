/**
 * #1471: home music double-play fixes (single-voice invariant, synchronous stop(0), pooled <audio>
 * listener dedupe, loadedmetadata resume seek, Vine/House Radio medley 2s gap stability,
 * cancelAndHoldAtTime in fadeGain, playCue token race & musicblock gain disconnect, Metalmaker
 * music street-music hold, treehouse House Radio) + #1467 ceilingExit glow hook in game.js.
 *
 * Run: node --test tests/home-music-1471.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMusicVoice } from '../public/js/music-voice.js?v=de904e14';
import { fadeGain } from '../public/js/audio-buses.js?v=d6463138';
import { HOME_TREEHOUSE_TSID } from '../public/js/homes.js?v=739f72ec';
import { SAME_AS_STREET } from '../public/js/house-radio.js?v=38b3635f';
import { setAmbientMusicConfig } from '../public/js/ambient-music.js?v=e3e11f77';
import { radioFeature, visitHomeKey } from '../public/js/features/vine-radio-feature.js?v=d07bf2b8';
import { machineRoomsFeature } from '../public/js/features/machine-rooms-feature.js?v=98ec1fbe';
import { RECIPE_CATALOG, ensureMakingItems, loadRecipeCatalogFromFile } from '../public/js/making.js?v=909c6639';
import { platformsScreen } from '../public/js/street-model.js?v=df7f514c';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const game = read('public/game.js');
setAmbientMusicConfig(JSON.parse(read('public/assets/content/ambient-music.json')));

before(async () => {
  await loadRecipeCatalogFromFile(join(root, 'public/assets/content/recipes.json'));
  ensureMakingItems();
});

function makeVoiceRig({ refuse = false } = {}) {
  const log = [];
  const winListeners = new Map();
  const win = {
    addEventListener(type, fn, opts) {
      const list = winListeners.get(type) || [];
      list.push({ fn, capture: Boolean(opts?.capture ?? opts) });
      winListeners.set(type, list);
    },
    removeEventListener(type, fn, opts) {
      const cap = Boolean(opts?.capture ?? opts);
      const list = winListeners.get(type) || [];
      winListeners.set(type, list.filter((e) => !(e.fn === fn && e.capture === cap)));
    },
    count() {
      let n = 0;
      for (const list of winListeners.values()) n += list.length;
      return n;
    },
  };
  const el = {
    paused: true,
    ended: false,
    currentTime: 12.5,
    src: 'assets/audio/ambient/home.mp3',
    play() {
      log.push('el.play');
      if (refuse) return Promise.reject(new Error('NotAllowedError'));
      this.paused = false;
      return Promise.resolve();
    },
    pause() { log.push('el.pause'); this.paused = true; },
    removeAttribute(k) { if (k === 'src') { this.src = ''; log.push('el.src-dropped'); } },
    load() { log.push('el.load'); },
  };
  const node = { disconnect() { log.push('node.disconnect'); } };
  const param = {
    value: 0.26,
    cancelScheduledValues(t) { log.push(`cancel:${t}`); },
    setValueAtTime(v, t) { log.push(`set:${v}@${t}`); },
  };
  const gain = { gain: param, disconnect() { log.push('gain.disconnect'); } };
  const ctx = {
    currentTime: 50,
    createBufferSource() {
      return {
        buffer: null,
        loop: false,
        connect() { log.push('buffer.connect'); },
        start(at, offset) { log.push(`buffer.start:${at}:${offset}`); },
        stop() { log.push('buffer.stop'); },
      };
    },
  };
  const voice = createMusicVoice({ url: 'assets/audio/ambient/home.mp3', el, node, gain, ctx, win });
  return { voice, el, node, gain, param, ctx, win, log };
}

describe('#1471 music-voice.js synchronous stop(0), retry cleanup, and holdGain release', () => {
  it('stop(0) tears down synchronously without setTimeout and fires onTeardown immediately', () => {
    const { voice, el, log } = makeVoiceRig();
    let torn = 0;
    voice.onTeardown = () => { torn += 1; };
    voice.play();
    voice.handOver({ duration: 4 });
    log.length = 0;
    voice.stop(0);
    assert.equal(voice.stopped, true);
    assert.equal(torn, 1, 'onTeardown runs synchronously');
    assert.ok(log.includes('buffer.stop'), 'looper stopped synchronously');
    assert.ok(log.includes('gain.disconnect'), 'gain disconnected synchronously');
    assert.equal(el.src, '', 'element src cleared synchronously');
  });

  it('a subsequent stop(0) cancels a pending fade timer and tears down once right away', async () => {
    const { voice, log } = makeVoiceRig();
    let torn = 0;
    voice.onTeardown = () => { torn += 1; };
    voice.play();
    log.length = 0;
    voice.stop(0.05);
    assert.equal(torn, 0, 'not torn down yet during fade');
    voice.stop(0);
    assert.equal(torn, 1, 'stop(0) cancels fade timer and tears down immediately');
    assert.ok(log.includes('gain.disconnect'));
    const disconnects = log.filter((x) => x === 'gain.disconnect').length;
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(torn, 1, 'cancelled fade timer does not fire later');
    assert.equal(log.filter((x) => x === 'gain.disconnect').length, disconnects);
  });

  it('removes attached autoplay retry listeners on stop() and on handOver()', async () => {
    const a = makeVoiceRig({ refuse: true });
    a.voice.play();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(a.win.count(), 3, 'three gesture listeners attached');
    a.voice.stop(0);
    assert.equal(a.win.count(), 0, 'stop() removes all retry listeners from win');

    const b = makeVoiceRig({ refuse: true });
    b.voice.play();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(b.win.count(), 3);
    b.voice.handOver({ duration: 8 });
    assert.equal(b.win.count(), 0, 'handOver() removes all retry listeners from win');
  });

  it('release() holds gain at 0 via holdGain even on a suspended ctx and protects pooled element from later stop(0)', () => {
    const { voice, param, el, log } = makeVoiceRig();
    let torn = 0;
    voice.onTeardown = () => { torn += 1; };
    const released = voice.release();
    assert.ok(released);
    assert.equal(param.value, 0, 'param.value set directly to 0 by holdGain');
    assert.ok(log.includes('cancel:0') && log.includes('set:0@50'));
    assert.equal(torn, 1);
    assert.equal(el.src, 'assets/audio/ambient/home.mp3', 'pooled element keeps src');
    // A stray stop(0) after release must NOT destroy the pooled item.
    voice.stop(0);
    assert.equal(el.src, 'assets/audio/ambient/home.mp3');
    assert.ok(!log.includes('gain.disconnect'));
  });
});

describe('#1471 audio-buses.js fadeGain cancelAndHoldAtTime', () => {
  it('prefers cancelAndHoldAtTime(t) when supported', () => {
    const calls = [];
    const param = {
      value: 0.26,
      cancelAndHoldAtTime(t) { calls.push(`hold:${t}`); },
      cancelScheduledValues(t) { calls.push(`cancel:${t}`); },
      setValueAtTime(v, t) { calls.push(`set:${v}@${t}`); },
      linearRampToValueAtTime(v, t) { calls.push(`ramp:${v}@${t}`); },
    };
    fadeGain(param, 0, 0.85, { currentTime: 10 });
    assert.deepEqual(calls, ['hold:10', 'ramp:0@10.85']);
  });

  it('falls back to cancelScheduledValues + setValueAtTime when cancelAndHoldAtTime is absent', () => {
    const calls = [];
    const param = {
      value: 0.26,
      cancelScheduledValues(t) { calls.push(`cancel:${t}`); },
      setValueAtTime(v, t) { calls.push(`set:${v}@${t}`); },
      linearRampToValueAtTime(v, t) { calls.push(`ramp:${v}@${t}`); },
    };
    fadeGain(param, 0, 0.5, { currentTime: 4 });
    assert.deepEqual(calls, ['cancel:4', 'set:0.26@4', 'ramp:0@4.5']);
  });
});

describe('#1471 game.js single-voice invariant, listener dedupe, resume seek, medley gap, playCue', () => {
  const fnBody = (head) => {
    const at = game.indexOf(head);
    assert.ok(at >= 0, `${head} present`);
    const next = game.slice(at + head.length).search(/\n(async )?function /);
    return game.slice(at, next < 0 ? undefined : at + head.length + next);
  };
  const methodBody = (head) => {
    const at = game.indexOf(head);
    assert.ok(at >= 0, `${head} present`);
    return game.slice(at, game.indexOf('\n  },', at) + 4);
  };

  it('tracks audio.liveVoices and hard-stops older fading voices in startStreetTrack, rebuildStreetMusic, and syncStreetMusic', () => {
    assert.match(game, /liveVoices:\s*new Set\(\)/);
    assert.match(game, /medleyGapTimer:\s*null/);
    const start = fnBody('function startStreetTrack(');
    assert.match(start, /clearMedleyGap\(\);/);
    assert.match(start, /stopLiveVoices\(prev && !prev\.stopped \? prev : null\);/);
    assert.match(start, /audio\.liveVoices\.add\(voice\);/);
    assert.match(start, /voice\.onTeardown = \(\) => audio\.liveVoices\.delete\(voice\);/);

    const sync = fnBody('function syncStreetMusic(');
    assert.match(sync, /if \(step === 'stop'\) stopLiveVoices\(\);/);
    assert.match(sync, /if \(!allowed\) \{\n\s*clearMedleyGap\(\);\n\s*stopLiveVoices\(voice\);/);

    const rebuild = fnBody('function rebuildStreetMusic(');
    assert.match(rebuild, /voice\.stop\(0\);\n\s*stopLiveVoices\(\);/);
  });

  it('dedupes pooled <audio> timeupdate/ended listeners with AbortController', () => {
    const start = fnBody('function startStreetTrack(');
    assert.match(start, /voice\.el\._trackListeners\?\.abort\?\.\(\);/);
    assert.match(start, /new AbortController\(\)/);
    assert.match(start, /voice\.el\.addEventListener\('timeupdate',[\s\S]*?, listenOpts\);/);
    assert.match(start, /voice\.el\.addEventListener\('ended',[\s\S]*?, listenOpts\);/);

    // Verify AbortController behavior on a pooled EventTarget across multiple rounds.
    const el = new EventTarget();
    let ticks = 0;
    for (let round = 0; round < 3; round += 1) {
      el._trackListeners?.abort();
      const ac = new AbortController();
      el._trackListeners = ac;
      el.addEventListener('timeupdate', () => { ticks += 1; }, { signal: ac.signal });
    }
    el.dispatchEvent(new Event('timeupdate'));
    assert.equal(ticks, 1, 'only the latest round listener fires on a pooled element');
  });

  it('waits for loadedmetadata before setting currentTime on musicResume when readyState < 1', () => {
    const start = fnBody('function startStreetTrack(');
    const resumeBlock = start.slice(start.indexOf('if (audio.musicResume?.url === url'), start.indexOf('audio.musicResume = null;'));
    assert.match(resumeBlock, /if \(el\.readyState >= 1\) applyResume\(\);/);
    assert.match(resumeBlock, /el\.addEventListener\('loadedmetadata', applyResume, onceOpts\);/);
  });

  it('clears audio.music and audio.trackGain on voice.release() and stabilizes the medley 2s gap', () => {
    const start = fnBody('function startStreetTrack(');
    assert.match(start, /const released = voice\.release\(\);\n\s*if \(released\) streetMusicNext\.keep\(released\);[\s\S]*?audio\.music = null;\n\s*audio\.trackGain = null;\n\s*audio\.trackTarget = null;/);
    assert.match(start, /audio\.medleyGapTimer = setTimeout\(next, list\.gapSec \* 1000\);/);

    const setAmb = fnBody('function setAmbientForStreet(');
    assert.match(setAmb, /audio\.medleyGapTimer !== null/);
    assert.match(setAmb, /clearMedleyGap\(\);/);

    const sync = fnBody('function syncStreetMusic(');
    assert.match(sync, /if \(step !== 'start' \|\| audio\.medleyGapTimer !== null\) return;/);
  });

  it('guards engine.playCue with monotonic cuePlayToken, stopped flag, and immediate gain.disconnect()', () => {
    assert.match(game, /let cuePlayToken = 0;/);
    const cue = methodBody('  async playCue(url, {');
    assert.match(cue, /const token = \+\+cuePlayToken;/);
    assert.match(cue, /if \(token !== cuePlayToken\) \{\n\s*letGo\(\);\n\s*return \(\) => \{\};/);
    assert.match(cue, /const prevGain = audio\.musicblockGain;[\s\S]*?prevGain\?\.disconnect\(\);/);
    assert.match(cue, /audio\.musicblockGain = gain;/);
    assert.match(cue, /let stopped = false;/);
    assert.match(cue, /if \(stopped\) return;\n\s*stopped = true;/);
    assert.match(cue, /src\.onended = \(\) => \{[\s\S]*?gain\.disconnect\(\);/);
  });
});

describe('#1471 Metalmaker music holds street music instead of layering over it', () => {
  it('engine.holdStreetMusic takes and releases an audio.cueHolds hold', () => {
    const hold = game.slice(game.indexOf('  holdStreetMusic() {'), game.indexOf('  async playCue('));
    assert.match(hold, /const hold = audio\.cueHolds\.take\(\);\n\s*applyMute\(\);/);
    assert.match(hold, /if \(audio\.cueHolds\.release\(hold\)\) applyMute\(\);/);
  });

  it('machine-rooms-feature takes holdStreetMusic while METALMAKER loops and releases on mute/done/clear', () => {
    const prevPixi = globalThis.PIXI;
    const realNow = Date.now;
    let clock = 1_000_000;
    Date.now = () => clock;
    class Obj {
      constructor() { this.anchor = { set() {} }; this.children = []; }
      addChild(c) { this.children.push(c); return c; }
    }
    class Gfx extends Obj {
      clear() { return this; }
      roundRect() { return this; }
      circle() { return this; }
      fill() { return this; }
      stroke() { return this; }
    }
    const fakePixi = { Sprite: Obj, Container: Obj, Graphics: Gfx, ImageSource: class { on() {} emit() {} }, Texture: class { constructor(o) { Object.assign(this, o); } } };
    globalThis.PIXI = fakePixi;
    try {
      machineRoomsFeature._reset();
      const holds = [];
      let activeHolds = 0;
      const registered = [];
      const slots = {};
      const street = JSON.parse(read('public/assets/streets/GA9MU59GB792T80.json'));
      let station = null;
      const engine = {
        PIXI: fakePixi,
        streetTsid: 'GA9MU59GB792T80',
        street,
        platforms: platformsScreen(street),
        inv: { tin: 1, plain_metal: 1 },
        pc: { energy: 100, mood: 50, xp: 0, imagination: 0, level: 5, energyMax: 100, imaginationUpgrades: ['metalmaking_music'] },
        learnedSkills: ['metalwork_1', 'engineering_1'],
        player: { x: 600, y: 570 },
        entityLayer: new Obj(),
        streetSlot: (id, t) => ((slots[`${id}:${t}`] ||= {})),
        param: () => null,
        setData() {},
        toast() {},
        pushActivity() {},
        say() {},
        floatText() {},
        save() {},
        refreshPack() {},
        updateHud() {},
        query: () => null,
        register(t) { registered.push(t); return t; },
        unregister() {},
        openMakeStation(opts) { station = opts; },
        holdStreetMusic() {
          activeHolds += 1;
          holds.push('take');
          let released = false;
          return () => {
            if (released) return;
            released = true;
            activeHolds -= 1;
            holds.push('release');
          };
        },
        playSoundLoop(key) {
          return { key, stop() {} };
        },
      };
      machineRoomsFeature.onStreetEnter(street, engine);
      const mm = registered.find((t) => t.classId === 'metalmaker');
      machineRoomsFeature.runVerb(mm, 'use', engine);
      station.startJob({ key: 'metal_rod', recipe: RECIPE_CATALOG.metal_rod, qty: 1 });
      assert.equal(activeHolds, 1, 'street music held while METALMAKER plays');
      machineRoomsFeature.runVerb(mm, 'music_off', engine);
      assert.equal(activeHolds, 0, 'street music released when METALMAKER music is turned off');
      machineRoomsFeature.runVerb(mm, 'music_on', engine);
      assert.equal(activeHolds, 1, 'street music held again when METALMAKER music is turned back on');
      machineRoomsFeature.onStreetClear(engine);
      assert.equal(activeHolds, 0, 'street music released on leaving machine room');
      assert.deepEqual(holds, ['take', 'release', 'take', 'release']);
    } finally {
      globalThis.PIXI = prevPixi;
      Date.now = realNow;
      machineRoomsFeature._reset();
    }
  });

  it('home-machines-feature takes and releases holdStreetMusic for METALMAKER', () => {
    const src = read('public/js/features/home-machines-feature.js');
    assert.match(src, /if \(loopKey === 'METALMAKER' && want !== 'METALMAKER'\) releaseMusicHold\(\);/);
    assert.match(src, /if \(want === 'METALMAKER' && !musicHold\) musicHold = engine\.holdStreetMusic\?\.\(\) \|\| null;/);
    assert.match(src, /loop = null;\n\s*loopKey = '';\n\s*releaseMusicHold\(\);/);
  });
});

describe('#1471 treehouse House Radio (HOME_TREEHOUSE_TSID)', () => {
  it('vine-radio-feature recognizes HOME_TREEHOUSE_TSID in radioHere and _TREE in visitHomeKey', () => {
    const house = {
      state: { owned: true, on: true, pick: SAME_AS_STREET },
      owned: true,
      placed: true,
      here: true,
      treehouse: true,
      street: { on: true, pick: 'region:76' },
      streetOut: true,
      piece: null,
    };
    const engine = {
      started: true,
      streetTsid: HOME_TREEHOUSE_TSID,
      street: { tsid: HOME_TREEHOUSE_TSID },
      inv: {},
      pc: { currants: 0 },
      homeContext: () => ({ inHome: true, room: 'interior', place: 'treehouse', owned: true }),
      query(name) { return name === 'homeHouseRadio' ? house : null; },
      setData() {},
      param: () => null,
      refreshStreetMusic() {},
      streetMusicNow: () => null,
      setStreetMusicNear() {},
    };
    const out = radioFeature.streetMusicOverride({ tsid: HOME_TREEHOUSE_TSID }, engine);
    assert.ok(out, 'House Radio plays in your own treehouse');
    assert.equal(out.key, 'region:76');
    assert.equal(visitHomeKey('MPH_42_TREE'), 'MPH_42', 'visitHomeKey strips _TREE for treehouse visits');
  });
});

describe('#1467 Open Loft ceilingExit glow hook in game.js', () => {
  it('inGlowReach allows climbing targets with state.ceilingExit === true while blocking normal ladder glows', () => {
    const rule = game.slice(game.indexOf('function inGlowReach('), game.indexOf('function syncHoverRims('));
    assert.match(rule, /reachGlowOff\(\) \|\| climb\.active && target\?\.state\?\.ceilingExit !== true/);
  });
});

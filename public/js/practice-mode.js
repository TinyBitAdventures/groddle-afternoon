/**
 * Practice mode (?practice=1): a solo copy of the game that never touches the
 * player's saved game.
 *
 * Direct links on /restoration/ open a system, quest room or Paradise course
 * with demo parameters (and often &resetgame=1). With practice=1 every
 * localStorage read and write the game makes goes to a per-tab store in
 * sessionStorage instead, so those routes can reset and seed freely. Two keys
 * are read through from the real save so the practice copy still looks like
 * you: the avatar look and the mute setting. Writes never reach the real save.
 *
 * This is the storage layer under the solo save store (js/save-store.js reads
 * window.localStorage on every call, so it sees this per-tab store), which is
 * why it stays a plain Storage swap rather than a save-store client. The two
 * read-through keys are save-store's 'appearance' key and audio-pref's mute key.
 *
 * A level builder play-test (?draft=<id>, js/builder/draft-play.js, spec 6.8) is always a
 * practice copy: `draft` implies practice=1, so a draft street never reaches the real save.
 * So is a house file link (?housefile=, G1285): the house it lays in never replaces the player's own.
 *
 * A community map (?mapdraft=<id>, a player's own draft, and later ?map=<id>, a published one;
 * community maps plan 2.6) is a practice copy too, under its own prefix (groddle-practice:map:)
 * and fresh every time: the store is emptied on entry, so nothing carries from one map, or from a
 * /restoration/ practice link, into the next, and closing the tab ends it. A visit as the player's
 * online character (&as=online, js/map-visit.js) is the same store, seeded from the online save
 * after it is emptied; its badge says the character is untouched.
 *
 * What such a map remembers of a visit (js/map-memory.js: its quests and what it gave) is no part of the save: its
 * keys (groddle-map:*) pass through to the real store, so they outlive the tab.
 *
 * One entered from a solo game (&as=solo, js/map-gates.js) reads the player's own save through, as the level-up
 * preview below does, and writes only to the copy.
 *
 * A level-up preview (?levelpreview=<level>, js/level-up-screen.js, #978) is a practice copy of the
 * player's own solo game: every key reads through to the real save until the preview writes it, under
 * its own prefix (groddle-practice:preview:), emptied on entry, so the preview opens on the player's
 * own street and level and nothing it does (moving, the clock, the screen itself) reaches the save.
 *
 * The edge review (?edgereview=1, js/edge-review-qa.js, lane edgeview 2026-12-07) is a practice copy
 * too, under its own prefix (groddle-practice:edge:), fresh every time. Its link is filled out here,
 * before any module reads the address: solo start, no quest offers, Qurazy Quoins or tips, daytime. Its own keys
 * (groddle.edgereview.*: the marked streets) pass through to the real store, so marks outlive the tab.
 *
 * The climb lab (?climblab=<tier>, js/climb-lab.js, lane climblab 2026-12-12; ours) is a practice copy
 * too, under its own prefix (groddle-practice:lab:), fresh every time, its link filled out here like
 * the edge review's: solo start, no quest offers, season notice or Qurazy Quoins. Its own keys
 * (groddle.climblab.*: summit personal bests and clear counts) pass through to the real store so
 * climb records persist across reloads without touching the solo or online save. The lab's street is
 * built on the page and exists nowhere else.
 *
 * The Housing Style Showroom (?showroom=<place>, js/housing-showroom.js, #1536) is a disposable
 * practice copy under its own prefix (groddle-practice:showroom:), emptied on entry with no
 * pass-through keys so nothing ever writes to real localStorage.
 *
 * The Guide (?guide=1, /guide/, tools/guide/): the game in a frame on the website, showing one window or screen
 * for real. A practice copy under its own prefix (groddle-practice:guide:), fresh every time, with nothing passed
 * through and no badge in a frame (the page round it says what it is). Its link is filled out here like the lab's.
 *
 * Pretend multiplayer (?guide=1&pretend=1, tools/guide/PRETEND.md): the one practice copy that is not solo. A Guide
 * demo about chat, buddies, groups, auctions, trades or mail needs the online windows, so js/guide-pretend.js is loaded
 * here, before any module: it takes the page's fetch, WebSocket and the rest for itself, shuts the page to the site's
 * routes, and only then declares multiplayer against pretend players who live in the page. If it does not load, the
 * copy stays solo. Only ever with guide=1: `pretend` on any other link does nothing.
 *
 * Classic script, loaded in play/index.html before the game modules so no
 * module sees the real localStorage first. If a shared multiplayer world is
 * ever added, practice links stay solo and nothing done in them counts there.
 */
(function practiceMode() {
  let params;
  try {
    params = new URLSearchParams(window.location.search);
  } catch {
    return;
  }
  // A house file (?housefile=, js/house-file-loader.js) is laid into a practice copy's house too.
  const mapPlay = params.has('mapdraft') || params.has('map');
  // A visit from a solo game, through a map's entrance (js/map-gates.js): the player's own save, copied as it is read.
  const own = mapPlay && params.get('as') === 'solo' && !params.has('draft');
  const preview = params.has('levelpreview') && !mapPlay && !params.has('draft');
  const edge = params.has('edgereview') && !mapPlay && !preview && !params.has('draft');
  const lab = params.has('climblab') && !mapPlay && !preview && !edge && !params.has('draft');
  const showroom = params.has('showroom') && !mapPlay && !preview && !edge && !lab && !params.has('draft');
  const guide = params.get('guide') === '1' && !mapPlay && !preview && !edge && !lab && !showroom && !params.has('draft') && !params.has('housefile');
  if (params.get('practice') !== '1' && !params.has('draft') && !params.has('housefile') && !mapPlay && !preview && !edge && !lab && !showroom && !guide) return;
  // Practice copies are solo only (js/game-mode.js): a multiplayer entry page never practises. The Guide's pretend
  // multiplayer (below) is the exception, and it is not multiplayer yet here: its script says so once the page is shut.
  if (window.GRODDLE_MODE === 'multiplayer') return;
  if (edge) {
    // qurazy=off: no Qurazy Quoin (nor its banner) on any street, so each view is clear.
    const want = { autostart: '1', fresh: '1', resetgame: '1', questoffer: 'off', qurazy: 'off', hstip: '0', prompt: 'off', timedemo: 'day' };
    let changed = false;
    // A start given as a TSID boots there (edge-review-qa.js then only steps to the end).
    const at = String(params.get('street') || '').toUpperCase();
    if (/^[GL][A-Z0-9]{14}$/.test(at)) want.streetdemo = at;
    for (const [k, v] of Object.entries(want)) if (!params.has(k)) { params.set(k, v); changed = true; }
    if (changed) {
      try { history.replaceState(history.state, '', `${location.pathname}?${params}${location.hash}`); } catch { /* the page keeps its own link */ }
    }
  }

  if (guide) {
    // Steady and quiet: no quest offers, Qurazy Quoins, season notices or tips, daytime and no weather, unless the demo says so.
    const want = { autostart: '1', fresh: '1', resetgame: '1', questoffer: 'off', seasonnotice: 'off', season: 'none', qurazy: 'off', hstip: '0', prompt: 'off', timedemo: 'day' };
    let changed = false;
    for (const [k, v] of Object.entries(want)) if (!params.has(k)) { params.set(k, v); changed = true; }
    if (changed) {
      try { history.replaceState(history.state, '', `${location.pathname}?${params}${location.hash}`); } catch { /* the page keeps its own link */ }
    }
  }

  if (lab || showroom) {
    const asOnline = params.get('as') === 'online';
    const want = asOnline
      ? { autostart: '1', questoffer: 'off', seasonnotice: 'off', qurazy: 'off', hstip: '0', prompt: 'off' }
      : { autostart: '1', fresh: '1', resetgame: '1', questoffer: 'off', seasonnotice: 'off', qurazy: 'off', hstip: '0', prompt: 'off' };
    let changed = false;
    for (const [k, v] of Object.entries(want)) if (!params.has(k)) { params.set(k, v); changed = true; }
    if (asOnline && (params.has('fresh') || params.has('resetgame'))) {
      params.delete('fresh');
      params.delete('resetgame');
      changed = true;
    }
    if (changed) {
      try { history.replaceState(history.state, '', `${location.pathname}?${params}${location.hash}`); } catch { /* the page keeps its own link */ }
    }
  }

  // A map play keeps its own store (a level builder ?draft= keeps the plain one, as before).
  const PREFIX = guide ? 'groddle-practice:guide:' : showroom ? 'groddle-practice:showroom:' : lab ? 'groddle-practice:lab:' : edge ? 'groddle-practice:edge:' : mapPlay && !params.has('draft') ? 'groddle-practice:map:' : preview ? 'groddle-practice:preview:' : 'groddle-practice:';
  // The Guide's pictures and demos show the same Glitch to everyone; it only keeps your mute.
  const READ_THROUGH = new Set(guide ? ['groddle.audio.muted'] : ['groddle.avatar.appearance.v1', 'groddle.audio.muted']);
  // A map with quests or items of its own is remembered in this browser (js/map-memory.js), its own keys only.
  const mapMemory = mapPlay || params.has('draft');
  const passThrough = (k) => (mapMemory && k.startsWith('groddle-map:')) || (edge && k.startsWith('groddle.edgereview.')) || (lab && k.startsWith('groddle.climblab.'));
  let real = null;
  let tab = null;
  try { real = window.localStorage; } catch { real = null; }
  try { tab = window.sessionStorage; } catch { tab = null; }
  const memory = new Map();

  const rawGet = (k) => (tab ? tab.getItem(PREFIX + k) : memory.has(k) ? memory.get(k) : null);
  const rawSet = (k, v) => (tab ? tab.setItem(PREFIX + k, v) : memory.set(k, v));
  const rawRemove = (k) => (tab ? tab.removeItem(PREFIX + k) : memory.delete(k));
  const keys = () => {
    if (!tab) return [...memory.keys()];
    const out = [];
    for (let i = 0; i < tab.length; i += 1) {
      const k = tab.key(i);
      // The plain copy never lists a map play's keys (they share the first part of the prefix).
      if (k && k.startsWith(PREFIX) && (PREFIX !== 'groddle-practice:' || !/^groddle-practice:(?:map|preview|edge|lab|showroom|guide):/.test(k))) out.push(k.slice(PREFIX.length));
    }
    return out;
  };
  // A preview, or a solo visit, reads every key the copy has not written (or removed) from the real save.
  const copied = preview || own;
  const gone = new Set();
  const realKeys = () => {
    if (!copied || !real) return [];
    try {
      const out = [];
      for (let i = 0; i < real.length; i += 1) {
        const k = real.key(i);
        if (k && !gone.has(k)) out.push(k);
      }
      return out;
    } catch {
      return [];
    }
  };
  const allKeys = () => (copied ? [...new Set([...keys(), ...realKeys()])] : keys());

  // A map play and a preview start fresh: whatever an earlier one left in this tab goes.
  if (PREFIX !== 'groddle-practice:') {
    if (tab) { for (const k of keys()) rawRemove(k); } else memory.clear();
  }

  // A Guide demo's own settings (guideseed, a small object of words): the zoom, a lab switch. In the copy only.
  if (guide) {
    try {
      const seed = JSON.parse(params.get('guideseed') || '{}');
      for (const [k, v] of Object.entries(seed).slice(0, 12)) if (/^groddle[\w.-]{0,80}$/.test(k) && typeof v === 'string' && v.length < 4000) rawSet(k, v);
    } catch { /* a link cut short starts plain */ }
  }

  const store = {
    getItem(key) {
      const k = String(key);
      if (passThrough(k)) { try { return real ? real.getItem(k) : null; } catch { return null; } }
      const v = rawGet(k);
      if (v !== null && v !== undefined) return v;
      if (gone.has(k)) return null;
      if ((copied || READ_THROUGH.has(k)) && real) {
        try { return real.getItem(k); } catch { return null; }
      }
      return null;
    },
    setItem(key, value) {
      if (passThrough(String(key))) { try { real?.setItem(String(key), String(value)); } catch { /* full or blocked */ } return; }
      gone.delete(String(key)); rawSet(String(key), String(value));
    },
    removeItem(key) {
      if (passThrough(String(key))) { try { real?.removeItem(String(key)); } catch { /* blocked */ } return; }
      rawRemove(String(key)); if (copied) gone.add(String(key));
    },
    clear() { for (const k of allKeys()) { rawRemove(k); if (copied) gone.add(k); } },
    key(index) { return allKeys()[index] ?? null; },
    get length() { return allKeys().length; },
  };

  try {
    Object.defineProperty(window, 'localStorage', { configurable: true, get: () => store });
  } catch {
    return;
  }
  window.groddlePractice = true;
  if (guide) window.groddleGuide = true;
  document.documentElement.dataset.practice = '1';

  // The Guide's pretend multiplayer: its two classic scripts, written into the page so they run next, before the game's
  // modules. The import()s are never run: they are how tools/module-keys/build.mjs keeps the files' ?v= keys here.
  if (guide && params.get('pretend') === '1') {
    const files = [() => import('./guide-pretend-world.js?v=5b07fe3c'), () => import('./guide-pretend.js?v=c4976fb5')];
    for (const f of files) {
      const url = /import\(\s*['"]\.\/([^'"]+)['"]/.exec(String(f))?.[1];
      if (url) document.write(`<script src="js/${url}"><\/script>`);
    }
  }

  const framed = (() => { try { return window.top !== window; } catch { return true; } })();
  const badge = () => {
    if (guide && framed) return;
    if (document.getElementById('practice-badge')) return;
    const note = document.createElement('div');
    note.id = 'practice-badge';
    note.setAttribute('role', 'status');
    note.textContent = guide ? 'Guide · your saved game is untouched' : showroom ? 'Housing Showroom · your character and bags are untouched'
      : lab && params.get('as') === 'online' ? 'Climb lab · your character is untouched'
      : own || (mapPlay && params.get('as') === 'online') ? 'Visit · your character is untouched'
      : edge ? 'Edge review · your saved game is untouched'
      : lab ? 'Climb lab · your saved game is untouched'
      : preview ? 'Preview · your saved game is untouched' : 'Practice copy · your saved game is untouched';
    note.style.cssText = [
      'position:fixed', 'left:50%', 'bottom:6px', 'transform:translateX(-50%)', 'z-index:9999',
      'padding:3px 10px', 'border-radius:999px', 'font:600 11px/1.4 "Trebuchet MS",system-ui,sans-serif',
      'background:rgba(48,70,44,0.82)', 'color:#fbfaf2', 'pointer-events:none', 'white-space:nowrap',
    ].join(';');
    document.body.append(note);
  };
  if (document.body) badge();
  else document.addEventListener('DOMContentLoaded', badge, { once: true });
})();

/**
 * Feature host: the contract that lets one feature live in one file instead of
 * threading through game.js. game.js builds an `engine` API object (world,
 * player, HUD, audio, travel) and calls the host at fixed points; each feature
 * implements only the hooks it needs.
 *
 * Feature shape (every hook optional except `id`):
 * {
 *   id: 'hell',
 *   init(engine),                         // once, after the engine exists
 *   ecologyOverride(street, engine)       // -> ecology entry | null, before population
 *   prepareStreet(street, engine),        // mutate labels/hub before the street is built
 *   onStreetEnter(street, engine, opts),  // spawn world entities
 *   onStreetClear(engine),                // drop references before entities are destroyed
 *   onSceneEnter(engine),                 // a scene takes the street's place (a home, the house, treehouse,
 *                                         //    apartment, a hall room, a race, a quest room): no onStreetEnter
 *                                         //    follows, so let go of what only your street carries (a place
 *                                         //    hold). Runs after onStreetClear, before the scene is drawn:
 *                                         //    engine.streetTsid is still the street you left.
 *   onTick(dtMs, now, engine),            // every frame (#1043: a feature with onStreetEnter is not
 *                                         //    ticked while a street is arriving, see streetClear)
 *   onNewDay(now, engine),
 *   onEvent(counter, amount, engine, detail) // every badge counter the game emits; detail is optional ({ animal } on feeds)
 *   verbsFor(target, engine)              // -> verb list | null for targets it owns
 *   runVerb(target, verbId, engine)       // -> true when handled
 *   travelGate(tsid, engine, meta)        // -> { ok:false, msg } blocks travel (meta.via: 'signpost' | undefined)
 *   enterGate(tsid, engine)               // -> { tsid, spawnX, spawnY } redirects an enter
 *   homeTripGate(engine)                  // -> { ok:false, msg } holds a teleport home (engine.query;
 *                                         //    no opinion is null), #770 newxp-feature
 *   labelFor(tsid)                        // -> { street, hub, hubId } public street name
 *   placementGroups(population, street)   // -> [{ key, count, clearance }] extra planner groups;
 *                                         //    read the points with engine.placement(key)
 *   reloadLocation(saved, engine)         // -> { tsid, x, y } overrides the saved start
 *                                         //    (#821: a scene's saved.back is its way back; a scene
 *                                         //    nobody claims starts there, js/scene-reload.js)
 *   metabolicGate(stat, direction, engine)// -> { ok:false, msg } blocks a gain/loss
 *   physics(engine)                       // -> { speed, jump, gravity } multipliers, plus optional
 *                                         //    vyMax (terminal-speed multiplier, min wins), accel,
 *                                         //    airAccel, friction, frictionThresh, tripleJump (multiply), airDrag
 *                                         //    (per second, max wins), airFriction (signed
 *                                         //    friction_air, max wins), jetpack (any true)
 *   packVerbs(classTsid, engine, opts)    // -> [{ id, label, enabled, reason, tooltip, primary, first }]
 *                                         //    extra buttons on that item's pack popover (first: the
 *                                         //    default verb, listed before every feature's rows;
 *                                         //    sortVerb, sortOn, sortGroup: js/pack-verb-order.js);
 *                                         //    opts.copy: which of the class's copies the menu is
 *                                         //    about (js/tools.js, its place in pack order), or null
 *   runPackVerb(classTsid, verbId, engine, opts) // -> true when handled (opts as packVerbs)
 *   packKindNote(classTsid, engine)       // -> a short line on the item's pack card and slot tooltip (#503)
 *   packOwnDrop(classTsid, engine)        // -> true when the class's packVerbs carry its own drop:
 *                                         //    the popover's general Drop row is left out (engine.query)
 *   packDrop(classTsid, at, engine)       // -> { ok, msg } when the feature puts that class down itself
 *                                         //    (Drop, or a Decoration Mode drag to world point `at`),
 *                                         //    else null and the general drop rules run (engine.query)
 *   mapCards(engine)                      // -> [HTMLElement] cards shown above the Map canvas
 *   furnitureRow(street, base, engine)    // -> street furniture row (base = the archived row or null),
 *                                         //    row.at[classTsid] = fixed screen points (engine.query)
 *   onSaved(save, engine)                 // game.js savePlayerState, the save it captured (when it changed;
 *                                         //    G944 features/home-live-feature.js)
 *   save()                                // -> JSON-safe slice (a throw keeps the last good slice)
 *   restore(slice, engine)                // slice may be undefined on a fresh game; a throw keeps
 *                                         //    the raw slice, saved back unchanged
 * }
 *
 * Targets a feature registers carry `featureId`, so verbs route back to it.
 */

/**
 * The page's error event for an error the game caught and survived: the console shows it
 * (reportError logs it as uncaught) and the report form's error list hears it
 * (bug-report-feature's window 'error' listener, which names `where` from err.groddleWhere).
 */
export function reportPageError(where, err) {
  try {
    if (err && typeof err === 'object') err.groddleWhere = where;
  } catch { /* a frozen error keeps its own words */ }
  console.error(`[groddle] ${where} threw; the game goes on.`);
  if (typeof globalThis.reportError === 'function') globalThis.reportError(err);
  else console.error(err);
}

/**
 * Report 116: one throw in a per-frame call used to stop the game loop for good (Pixi's ticker
 * asks for the next frame only after its listeners return), freezing the view while the page
 * around it went on. A guard reports each error once per place and message (`where`, e.g. a
 * feature id and hook) and lets the frame go on; a call that throws every frame is reported
 * once, not 60 times a second. At most `limit` different errors are reported.
 */
export function createErrorOnce({ report = reportPageError, limit = 40 } = {}) {
  const seen = new Set();
  const once = (where, err) => {
    const key = `${where}|${err?.message ?? err}`;
    if (seen.has(key) || seen.size >= limit) return false;
    seen.add(key);
    try {
      report(where, err);
    } catch { /* the reporter itself never stops the loop */ }
    return true;
  };
  once.seen = seen;
  return once;
}

/**
 * R30 (#513, players froze in a Party Space while the HUD went on): the frame ran inside one guard,
 * so a stage early in it that threw every frame (the tool copies, the current action, input or
 * physics) skipped every stage after it, movement included, and was reported once as "game loop".
 * Each stage now runs in its own guard: `stage(name, fn)` calls fn() and returns what it returns;
 * a throw is reported once per stage and message as `frame <name>` (createErrorOnce, so the console
 * and the report form's error list name it) and the frame goes on to the next stage.
 * `stage.throws()` gives { name: count } of every stage that has thrown; `onFirst(name)` hears
 * a stage's first throw (game.js puts it on the canvas for QA).
 */
export function createFrameStages({ report = reportPageError, limit = 40, onFirst = null } = {}) {
  const failed = createErrorOnce({ report, limit });
  const counts = new Map();
  const stage = (name, fn) => {
    try {
      return fn();
    } catch (err) {
      const n = (counts.get(name) || 0) + 1;
      counts.set(name, n);
      failed(`frame ${name}`, err);
      if (n === 1 && onFirst) {
        try { onFirst(name, err); } catch { /* never stops the frame */ }
      }
      return undefined;
    }
  };
  stage.throws = () => Object.fromEntries(counts);
  return stage;
}

/**
 * #1228/#1229 (v0.105.0): the host indexes each hook's features once (23b83a5d23b), so a feature whose
 * hooks change after boot has to say so. The hall gate (js/group-hall-lot.js hallGatedFeature) hides a
 * hall feature's hooks until the realtime server's hello opens it, after the boot: the index built
 * before then left the halls' boxes, shrine, board and Library undrawn for good. Whatever changes a
 * feature's hooks calls featureHooksChanged(); every host re-indexes before its next call.
 */
let hookEpoch = 0;

/** A feature's hooks appeared or went after boot: every host re-indexes on its next call (one number compared per call). */
export function featureHooksChanged() {
  hookEpoch += 1;
  return hookEpoch;
}

/** #1045: the physics factors a feature may set, listed once (physics() runs every movement step; walked by index, no iterator). */
const PHYSICS_FACTORS = ['speed', 'jump', 'gravity', 'accel', 'airAccel', 'friction', 'frictionThresh', 'tripleJump'];
const NO_PHYSICS = Object.freeze({});

/**
 * @param {object[]} features
 * @param {{ onError?: (where: string, err: unknown) => void }} [opts] who hears a feature's
 *   per-frame throw (default reportPageError)
 * @returns {object}
 */
export function createFeatureHost(features = [], { onError } = {}) {
  const list = [];
  const byId = new Map();
  for (const feature of features) {
    if (!feature || typeof feature.id !== 'string' || !feature.id) {
      throw new Error('Every feature needs a string id.');
    }
    if (byId.has(feature.id)) throw new Error(`Duplicate feature id: ${feature.id}`);
    byId.set(feature.id, feature);
    list.push(feature);
  }

  /** Hook name -> the features that have it, as they were when indexed (#1228: rebuilt by rehook). */
  let byHook = new Map();
  let indexedAt = -1;
  const listOf = (hook) => {
    let cached = byHook.get(hook);
    if (!cached) {
      cached = [];
      for (let i = 0; i < list.length; i += 1) {
        if (typeof list[i][hook] === 'function') cached.push(list[i]);
      }
      byHook.set(hook, cached);
    }
    return cached;
  };
  // The hot hooks' lists, indexed up front; every other hook on its first use.
  let onTickAll;
  let onTickNonStreet;
  let physicsList;
  let extraVerbsList;
  let decorateVerbsList;
  let travelGateList;
  let metabolicGateList;
  let packVerbsList;
  const rehook = () => {
    byHook = new Map();
    indexedAt = hookEpoch;
    onTickAll = listOf('onTick');
    onTickNonStreet = onTickAll.filter((feature) => typeof feature.onStreetEnter !== 'function');
    physicsList = listOf('physics');
    extraVerbsList = listOf('extraVerbs');
    decorateVerbsList = listOf('decorateVerbs');
    travelGateList = listOf('travelGate');
    metabolicGateList = listOf('metabolicGate');
    packVerbsList = listOf('packVerbs');
  };
  rehook();
  /**
   * #1231: the street entered last (its street, engine and opts) and the features whose onStreetEnter
   * ran for it; null between a clear and the next street's onStreetEnter, and in a scene (a home).
   */
  let entered = null;
  /**
   * #1231: online the hall gate opens with the server's hello, after the first street was entered, so
   * a hall feature's onStreetEnter for that street never ran (no Library, Bookcase or shrine until
   * the player walked off and back). Once re-indexed, a feature that has onStreetEnter now and did not
   * run it for the street you stand on runs it once, late; the features that already entered it don't.
   */
  const enterLate = () => {
    if (!entered || arriving) return;
    const targets = listOf('onStreetEnter');
    for (let i = 0; i < targets.length; i += 1) {
      const feature = targets[i];
      if (entered.ran.has(feature)) continue;
      entered.ran.add(feature);
      try {
        feature.onStreetEnter(entered.street, entered.engine, { ...entered.opts, late: true });
      } catch (err) {
        failed(`${feature.id}.onStreetEnter`, err);
      }
    }
  };
  /** #1228: re-index when a feature's hooks changed since (featureHooksChanged). */
  const fresh = () => {
    if (indexedAt === hookEpoch) return;
    rehook();
    enterLate();
  };
  const hookList = (hook) => {
    fresh();
    return listOf(hook);
  };

  const each = (hook, ...args) => {
    const targets = hookList(hook);
    for (let i = 0; i < targets.length; i += 1) {
      targets[i][hook](...args);
    }
  };
  // Every-frame hooks: one feature's throw is reported once (with its id) and the rest still run.
  const failed = createErrorOnce(onError ? { report: onError } : {});
  /** Feature id -> its last slice known good (restored from, or saved), for a save() that throws. */
  const lastGood = new Map();
  /** Feature id -> the saved slice its restore() could not take, written back unchanged. */
  const kept = new Map();
  /** #1043: a street is on its way in (cleared, its onStreetEnter not run yet). */
  let arriving = false;
  const first = (hook, ...args) => {
    const targets = hookList(hook);
    for (let i = 0; i < targets.length; i += 1) {
      const out = targets[i][hook](...args);
      if (out != null) return out;
    }
    return null;
  };
  const owner = (target) => (target?.featureId ? byId.get(target.featureId) || null : null);

  return {
    features: list,
    get(id) {
      return byId.get(id) || null;
    },
    init(engine) {
      each('init', engine);
    },
    ecologyOverride(street, engine) {
      return first('ecologyOverride', street, engine);
    },
    prepareStreet(street, engine) {
      each('prepareStreet', street, engine);
    },
    streetEnter(street, engine, opts = {}) {
      arriving = false;
      const targets = hookList('onStreetEnter');
      // #1231: who entered this street (a feature whose hook comes later enters it then: enterLate).
      entered = { street, engine, opts, ran: new Set(targets) };
      for (let i = 0; i < targets.length; i += 1) {
        targets[i].onStreetEnter(street, engine, opts);
      }
    },
    /**
     * The street's entities go. `arriving`: a street is on its way in (game.js enterStreet), and its
     * features' onStreetEnter comes once it is built; any other clear (a home, a quest room) is a
     * scene with no onStreetEnter, whose features tick as before, and onSceneEnter runs for it.
     * Lane homehold (2026-12-12): every scene comes through here (game.js clearWorldEntities), so a
     * feature always hears that its street was left; a Party Space's hold carried home (no
     * onStreetEnter there) sent the home's Chickens away for good.
     */
    streetClear(engine, { arriving: next = false, inPlace = false } = {}) {
      arriving = next === true;
      entered = null;
      each('onStreetClear', engine, { inPlace: inPlace === true });
      if (arriving) return;
      const targets = hookList('onSceneEnter');
      for (let i = 0; i < targets.length; i += 1) {
        try {
          targets[i].onSceneEnter(engine);
        } catch (err) {
          failed(`${targets[i].id}.onSceneEnter`, err);
        }
      }
    },
    /**
     * #1043: frames run while a street loads (enterStreet awaits its files after the old street is
     * cleared). A feature with onStreetEnter owns street content, so it is not ticked until that
     * street has arrived: its tick drew the street's animals then, and onStreetEnter drew them again.
     */
    tick(dtMs, now, engine) {
      fresh();
      const targets = arriving ? onTickNonStreet : onTickAll;
      for (let i = 0; i < targets.length; i += 1) {
        const feature = targets[i];
        try {
          feature.onTick(dtMs, now, engine);
        } catch (err) {
          failed(`${feature.id}.onTick`, err);
        }
      }
    },
    /**
     * #1228: index every hook again now. featureHooksChanged() does this for every host on its next
     * call; this is for a caller that changed one host's features itself.
     */
    rehook() {
      rehook();
      enterLate();
    },
    /** QA: true between a street's clear and its features' onStreetEnter (#1043). */
    arriving() {
      return arriving;
    },
    /** QA: the per-frame errors caught so far (`<feature>.<hook>|<message>`). */
    caught() {
      return [...failed.seen];
    },
    newDay(now, engine) {
      each('onNewDay', now, engine);
    },
    /** A game event counter (`group:label`, the badge counters) and amount. */
    event(counter, amount, engine, detail) {
      each('onEvent', counter, amount, engine, detail);
    },
    /**
     * Verb list for a feature-owned target, or null when no feature owns it.
     * Other features may add rows to it with extraVerbs(target, engine) (a
     * quest's verb on any NPC, as the source's npc base verbs were: G447).
     */
    verbsFor(target, engine) {
      const feature = owner(target);
      if (!feature || typeof feature.verbsFor !== 'function') return null;
      const own = feature.verbsFor(target, engine) || [];
      let out = own;
      fresh();
      for (let i = 0; i < extraVerbsList.length; i += 1) {
        const other = extraVerbsList[i];
        if (other === feature) continue;
        const rows = other.extraVerbs(target, engine);
        if (Array.isArray(rows) && rows.length) out = [...out, ...rows];
      }
      return out;
    },
    /**
     * A target's own (content.js) verb list passed through every feature's
     * decorateVerbs(target, verbs, engine), which returns a new list or null
     * to leave it alone (tree poison adds and hides tree verbs).
     */
    decorateVerbs(target, verbs, engine) {
      fresh();
      let out = verbs;
      for (let i = 0; i < decorateVerbsList.length; i += 1) {
        const next = decorateVerbsList[i].decorateVerbs(target, out, engine);
        if (Array.isArray(next)) out = next;
      }
      return out;
    },
    runVerb(target, verbId, engine) {
      const feature = owner(target);
      if (!feature || typeof feature.runVerb !== 'function') return false;
      return feature.runVerb(target, verbId, engine) === true;
    },
    travelGate(tsid, engine, meta = {}) {
      fresh();
      for (let i = 0; i < travelGateList.length; i += 1) {
        const gate = travelGateList[i].travelGate(tsid, engine, meta);
        if (gate && gate.ok === false) return gate;
      }
      return { ok: true };
    },
    enterGate(tsid, engine) {
      return first('enterGate', tsid, engine);
    },
    /** Concatenated array answers from every feature implementing `hook`. */
    collect(hook, ...args) {
      const targets = hookList(hook);
      const out = [];
      for (let i = 0; i < targets.length; i += 1) {
        const rows = targets[i][hook](...args);
        if (Array.isArray(rows)) out.push(...rows);
      }
      return out;
    },
    /**
     * First non-null answer from any feature implementing `hook`. "No opinion" is null: a feature
     * that answers false here hides every later feature's answer (R58, #771).
     */
    query(hook, ...args) {
      return first(hook, ...args);
    },
    /**
     * A hold-type question (holdQuestOffers): true when any feature answers true, so one feature's
     * false or null never hides another's hold (R58, #771).
     */
    held(hook, ...args) {
      const targets = hookList(hook);
      for (let i = 0; i < targets.length; i += 1) {
        if (targets[i][hook](...args) === true) return true;
      }
      return false;
    },
    metabolicGate(stat, direction, engine) {
      fresh();
      for (let i = 0; i < metabolicGateList.length; i += 1) {
        const gate = metabolicGateList[i].metabolicGate(stat, direction, engine);
        if (gate && gate.ok === false) return gate;
      }
      return { ok: true };
    },
    physics(engine) {
      fresh();
      const out = { speed: 1, jump: 1, gravity: 1 };
      // Street-physics extras (location-events) appear only when a feature sets them.
      for (let fi = 0; fi < physicsList.length; fi += 1) {
        const p = physicsList[fi].physics(engine) || NO_PHYSICS;
        for (let i = 0; i < PHYSICS_FACTORS.length; i += 1) {
          const key = PHYSICS_FACTORS[i];
          if (Number.isFinite(p[key])) out[key] = (out[key] ?? 1) * p[key];
        }
        if (Number.isFinite(p.vyMax) && p.vyMax > 0) out.vyMax = out.vyMax == null ? p.vyMax : Math.min(out.vyMax, p.vyMax);
        if (Number.isFinite(p.airDrag) && p.airDrag > 0) out.airDrag = Math.max(out.airDrag || 0, p.airDrag);
        // A street's signed friction_air (js/avatar-step.js airFriction); the most drag wins.
        if (Number.isFinite(p.airFriction)) out.airFriction = out.airFriction == null ? p.airFriction : Math.max(out.airFriction, p.airFriction);
        if (p.jetpack === true) out.jetpack = true;
      }
      return out;
    },
    /** Pack popover verbs every feature offers for one item class. */
    packVerbs(classTsid, engine, opts = {}) {
      fresh();
      const out = [];
      for (let i = 0; i < packVerbsList.length; i += 1) {
        const feature = packVerbsList[i];
        for (const verb of feature.packVerbs(classTsid, engine, opts) || []) {
          if (verb && typeof verb.id === 'string') out.push({ ...verb, featureId: feature.id });
        }
      }
      // A verb marked `first` is the item's default (GSJS is_default), listed before the other features' rows
      // (#781: the pack Machine Stand's Place before supply's Assemble a <machine>).
      return [...out.filter((v) => v.first === true), ...out.filter((v) => v.first !== true)];
    },
    /** Route a pack verb to the feature that offered it (or the first that handles it). */
    runPackVerb(classTsid, verbId, engine, featureId = '', opts = {}) {
      const owners = featureId && byId.has(featureId) ? [byId.get(featureId)] : list;
      for (const feature of owners) {
        if (typeof feature.runPackVerb !== 'function') continue;
        if (feature.runPackVerb(classTsid, verbId, engine, opts) === true) return true;
      }
      return false;
    },
    /**
     * { [featureId]: slice } for the player save (G737). Each feature is guarded on its own: one
     * whose save() throws is reported once and its last good slice (the one it was restored from,
     * or its last save) goes in instead, so the rest still save and its own data is not lost. A
     * feature whose restore() threw is never asked: the slice it could not take goes back as it came.
     */
    save() {
      const out = {};
      for (const feature of list) {
        if (kept.has(feature.id)) {
          out[feature.id] = kept.get(feature.id);
          continue;
        }
        if (typeof feature.save !== 'function') continue;
        try {
          const slice = feature.save();
          if (slice === undefined) continue;
          out[feature.id] = JSON.parse(JSON.stringify(slice));
          lastGood.set(feature.id, out[feature.id]);
        } catch (err) {
          failed(`${feature.id}.save`, err);
          if (lastGood.has(feature.id)) out[feature.id] = lastGood.get(feature.id);
        }
      }
      return out;
    },
    /**
     * Each feature takes its own slice (G737). One that throws is reported once and the rest still
     * restore; its raw slice is kept and written back unchanged by every save of this page.
     */
    restore(slices = {}, engine) {
      for (const feature of list) {
        const raw = slices?.[feature.id];
        if (raw !== undefined) lastGood.set(feature.id, raw);
        if (typeof feature.restore !== 'function') continue;
        try {
          feature.restore(raw, engine);
        } catch (err) {
          failed(`${feature.id}.restore`, err);
          if (raw !== undefined) kept.set(feature.id, raw);
        }
      }
    },
    /** QA and tests: the features whose saved slice is held as it was because their restore threw. */
    keptSlices() {
      return [...kept.keys()];
    },
  };
}

/**
 * Normalize the saved feature map: keep plain-object slices under safe ids.
 * Each feature still normalizes its own slice in restore().
 */
export function normalizeFeatureSlices(seed = {}) {
  const out = {};
  if (!seed || typeof seed !== 'object' || Array.isArray(seed)) return out;
  for (const [id, slice] of Object.entries(seed)) {
    if (!/^[a-z][a-z0-9-]{0,40}$/.test(id)) continue;
    if (!slice || typeof slice !== 'object') continue;
    out[id] = JSON.parse(JSON.stringify(slice));
  }
  return out;
}

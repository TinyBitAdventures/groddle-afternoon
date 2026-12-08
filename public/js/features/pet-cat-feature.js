/**
 * The staff pet cat (ours, inventions staff-pet-cat; Austin 2026-12-06). Rules and copy: js/pet-cat.js.
 *
 * Online only. On a home street (home-street-mp-feature homeStreetOrigin: your own, or one you visit) it asks
 * the site for the owner's cat (groddle/v1/pet-cat/<owner>, src/PetCat.php: none unless the owner is an
 * administrator who keeps one) and draws it: a Heli Kitty (heli-kitties-feature's sheets and clips) walking
 * the street from a spot beside the house on the shared kitties' path (js/street-creatures.js kittyWalkAt,
 * seeded from the owner's id, on the realtime server's clock when the street objects have it), so the owner
 * and their visitors see it in about the same place doing the same thing.
 *
 * Pet is a Heli Kitty's (js/heli-kitties.js petKitty) for anyone there; the others on the street see it curl
 * up through the emote word PET_CAT_WORD. Its owner names and renames it (the Name Me! / Rename Me! card,
 * heli-kitties-feature openKittyNameCard) through the site, which keeps the name, then says PET_CAT_NAME_WORD
 * so every visitor reads it again. A visitor's Rename is greyed out ("Only its owner can name this cat.").
 * Solo, and anywhere but a home street, nothing here draws.
 *
 * QA: canvas data petCat (own|visit:name:state, '' when none here), petCatLast; window.groddlePetCat in
 * multiplayer: state(), verbs(), run(verb), name(value), reload().
 */
import { createMinnAccount } from '../minn-account.js?v=d71db200';
import { createSheetLoader, pixiSpeed } from '../sprite-sheets.js?v=68263bd4';
import { followPath, kittyWalkAt, walkerSpan } from '../street-creatures.js?v=e8e4e122';
import { nearestSurfaceY } from '../walk-surface.js?v=fae97aef';
import { filterText } from '../word-filter.js?v=9a7a7ebb';
import { slugsFromEffects } from '../speech-slugs.js?v=2fb98575';
import { itemZ } from '../item-bands.js?v=66a98f62';
import { KITTY_ID, KITTY_MOTION, KITTY_PET, createKitty, petKitty, rollScare, sanitizeKittyName } from '../heli-kitties.js?v=e4af4096';
import { KITTY_SHEETS, openKittyNameCard, sharedKittyFloorY } from './heli-kitties-feature.js?v=06ab905f';
import {
  PET_CAT_FEATURE_ID,
  PET_CAT_NAME_WORD,
  PET_CAT_TEXT as T,
  PET_CAT_WORD,
  normalizePetCat,
  petCatLabel,
  petCatMayRun,
  petCatPlace,
  petCatSeed,
  petCatSpotX,
  petCatVerbs,
} from '../pet-cat.js?v=73d0ca2f';

const KITTY_SCALE = 0.86;
const LOOP_CLIPS = new Set(['3fly', '3sleep', '3chew', '3jump']);
const HOP_MS = 800;
const HOP_PX = 60;
/** How often the home street under the player is looked at again (the house moves when the street grows). */
const LOOK_EVERY_MS = 500;

let loader = null;
let account = null;
let online = null; // { client, stop }
let place = null; // petCatPlace of the home street drawn for
let cat = null; // { name } the site's
let entity = null; // { kitty, sprite, target, clip, home, seed, ... }
let asking = 0;
let lookedAt = 0;
let lastAction = '';

function multiplayer(engine) {
  return engine?.mode === 'multiplayer';
}

function accountFor() {
  if (!account) {
    const boot = globalThis.GRODDLE_MP_BOOT || {};
    account = createMinnAccount({ baseUri: globalThis.document?.baseURI || '/', nonce: boot.nonce || '' });
  }
  return account;
}

/** The realtime client, listened to once: a pet or a rename on this street by someone else. */
function ensureOnline(engine) {
  if (online) return online;
  const client = engine.query?.('realtimeClient');
  if (!client?.on) return null;
  const stop = client.on('overlay', (msg) => {
    if (!entity || !place) return;
    if (msg?.e === PET_CAT_WORD) {
      sleepFor(entity);
      lastAction = 'pet:seen';
      publish(engine);
    } else if (msg?.e === PET_CAT_NAME_WORD && !place.own) {
      lastAction = 'name:seen';
      ask(engine, place);
    }
  });
  online = { client, stop };
  return online;
}

function clearCat(engine) {
  if (entity) {
    engine?.unregister?.(entity.target);
    if (entity.sprite && !entity.sprite.destroyed) entity.sprite.destroy();
  }
  entity = null;
}

function setClip(e, clip) {
  if (e.clip === clip || !e.sprite || e.sprite.destroyed) return;
  let frames = [];
  try {
    frames = loader.clip(KITTY_SHEETS[clip] || KITTY_SHEETS['3fly']);
  } catch {
    // No picture to switch to yet (a sheet that cannot load): the clip shown holds and the next tick asks again.
  }
  if (!frames.length) return;
  e.clip = clip;
  e.sprite.textures = frames;
  e.sprite.loop = LOOP_CLIPS.has(clip);
  e.sprite.animationSpeed = pixiSpeed(30);
  e.sprite.gotoAndPlay(0);
}

/** Its walk on this street: the run of floor from its spot beside the house (as a shared street kitty's). */
function homeFor(engine, p) {
  const worldW = Number(engine.worldW) || 0;
  const x0 = petCatSpotX(p.houseX, worldW);
  const y0 = nearestSurfaceY(engine.platforms, x0, Number(engine.groundY) || 0) ?? (Number(engine.groundY) || 0);
  const span = walkerSpan(engine.platforms, x0, y0, { worldW, up: 40, down: 70, edge: KITTY_MOTION.edgeInset });
  return { l: span.l, r: span.r, x0, y0, dir: -1 };
}

function clockNow(engine) {
  const t = engine.query?.('sharedClockNow', engine);
  return Number.isFinite(t) ? t : Date.now();
}

function build(engine, p) {
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  const home = homeFor(engine, p);
  const seed = petCatSeed(p.owner);
  const at = kittyWalkAt(home, clockNow(engine), seed);
  const kitty = createKitty({ key: `cat:${p.owner}`, x: at.x, y: home.y0, name: cat?.name || '' });
  const frames = loader.frames(KITTY_SHEETS['3appear']);
  const spr = new PIXI.AnimatedSprite(frames.length ? frames : [PIXI.Texture.EMPTY]);
  spr.anchor.set(0.57, 0.92);
  spr.zIndex = itemZ(KITTY_ID, 3);
  spr._worldHitW = 62;
  spr._worldHitH = 92;
  spr.loop = false;
  spr.animationSpeed = pixiSpeed(30);
  spr.play();
  engine.entityLayer.addChild(spr);
  const target = engine.register({
    classId: KITTY_ID,
    featureId: PET_CAT_FEATURE_ID,
    label: petCatLabel(cat),
    subtitle: p.own ? T.own : T.theirs,
    sprite: spr,
    airborne: true,
    petCat: p.owner,
    state: {},
  });
  entity = { kitty, sprite: spr, target, clip: '3appear', home, seed, appearUntil: Date.now() + KITTY_MOTION.appearMs, sleepUntil: 0, sleepStartUntil: 0, hopAt: 0, hopY: 0, colliding: false };
  draw(entity);
}

/** The site's word on this street's cat, then (still here) the cat drawn or taken away. */
function ask(engine, p) {
  const mine = ++asking;
  accountFor()
    .petCat(p.owner)
    .then((answer) => {
      if (mine !== asking || place?.key !== p.key) return;
      cat = normalizePetCat(answer);
      if (!cat) {
        clearCat(engine);
      } else if (entity) {
        entity.kitty.name = cat.name;
        entity.target.label = petCatLabel(cat);
      } else {
        // Its sheets first; a sheet that cannot load still draws the cat (its clip asks again, setClip).
        return Promise.resolve()
          .then(() => loader.loadAll(Object.values(KITTY_SHEETS)))
          .catch(() => null)
          .then(() => {
            if (mine === asking && place?.key === p.key && cat && !entity) build(engine, p);
            publish(engine);
          });
      }
      publish(engine);
      return null;
    })
    .catch((err) => {
      if (mine === asking) lastAction = `error:${err?.status ?? ''}`;
      publish(engine);
    });
}

/** Look at the home street under the player: a different one (or the house moved) asks again. */
function look(engine) {
  const p = multiplayer(engine) ? petCatPlace(engine.query?.('homeStreetOrigin', engine)) : null;
  if (p?.key === place?.key) return;
  clearCat(engine);
  cat = null;
  place = p;
  asking += 1;
  if (p) {
    ensureOnline(engine);
    ask(engine, p);
  }
  publish(engine);
}

function sleepFor(e) {
  const at = Date.now();
  e.sleepStartUntil = at + KITTY_PET.sleepStartMs;
  e.sleepUntil = at + KITTY_PET.totalMs;
}

function step(engine, e, dtMs) {
  const { kitty } = e;
  const at = Date.now();
  const p = kittyWalkAt(e.home, clockNow(engine), e.seed);
  const asleep = e.sleepUntil > at;
  if (!asleep) {
    const fromX = kitty.x;
    kitty.x = followPath(kitty.x, p.x, Math.max(1, dtMs / (1000 / 60)), 1.4);
    const y = sharedKittyFloorY(engine.platforms, kitty.x, Number.isFinite(kitty.y) ? kitty.y : e.home.y0, fromX);
    if (y != null) kitty.y = y;
    kitty.dir = p.dir < 0 ? 'left' : 'right';
  }
  const f = e.hopAt ? (at - e.hopAt) / HOP_MS : 1;
  e.hopY = f >= 0 && f < 1 ? -Math.sin(Math.PI * f) * HOP_PX : 0;
  if (f >= 1) e.hopAt = 0;
  if (asleep) {
    kitty.state = at < e.sleepStartUntil ? 'sleepStart' : 'sleep';
    kitty.clip = at < e.sleepStartUntil ? '3sleepStart' : '3sleep';
  } else {
    kitty.state = p.pose === 'walk' ? 'move' : 'pause';
    kitty.clip = e.appearUntil > at ? '3appear' : e.hopAt ? '3jump' : p.pose === 'walk' ? '3fly' : p.pose;
  }
}

function draw(e) {
  const { kitty, sprite } = e;
  if (!sprite || sprite.destroyed) return;
  sprite.x = kitty.x;
  sprite.y = kitty.y + 2 + (e.hopY || 0);
  sprite.scale.set(KITTY_SCALE * (kitty.dir === 'left' ? -1 : 1), KITTY_SCALE);
  if (kitty.clip !== e.clip) setClip(e, kitty.clip);
}

/** A bump: a startled hop where it stands (as a shared street kitty's), on this screen only. */
function bump(engine) {
  const pl = engine.player;
  if (!entity || !pl || !engine.started) return;
  const k = entity.kitty;
  const touching = Math.abs(pl.x - k.x) <= 38 && pl.y >= k.y - 90 && pl.y <= k.y + 30;
  if (touching && !entity.colliding && entity.sleepUntil <= Date.now() && rollScare(k, engine.learnedSkills)) {
    entity.hopAt = Date.now();
    engine.say?.(entity.target, KITTY_MOTION.mewBubble, KITTY_MOTION.mewBubbleMs, { exact: true });
    engine.playSound?.('FLYING_KITTY_MEW', { volume: 0.5 });
    lastAction = 'scared';
  }
  entity.colliding = touching;
}

function pet(engine) {
  const e = entity;
  const result = petKitty(e.kitty, engine.pc);
  if (!result.ok) {
    engine.toast?.(result.msg, 1800);
    return;
  }
  sleepFor(e);
  // Everyone else on the street sees it curl up (the server relays the word to the street).
  online?.client?.emote?.(PET_CAT_WORD);
  engine.say?.(e.target, result.bubble, KITTY_PET.bubbleMs, { slugs: slugsFromEffects({ energy: result.energy, mood: result.mood, xp: result.xp }), exact: true });
  engine.playSound?.('FLYING_KITTY_PURR', { volume: 0.6 });
  // animal_love for the first 3 pets of each kitty (G143), this cat one more kitty.
  engine.featsIncrement?.('animal_love', 1, { cap: { key: `petcat:${place?.owner}`, max: 3 } });
  engine.pushActivity?.({ base: `You petted ${e.kitty.name ? filterText(e.kitty.name) : 'a Heli Kitty'}`, effects: { energy: result.energy, mood: result.mood, xp: result.xp } });
  engine.floatText?.(e.kitty.x, e.kitty.y - 110, `+${result.mood} mood`, 0xffd0e8);
  lastAction = `pet:${result.energy}:${result.mood}:${result.xp}`;
  engine.updateHud?.();
  engine.save?.();
  publish(engine);
}

/** The owner names their cat: through the site, which keeps it; then the street hears it. */
async function nameCat(engine, value) {
  const p = place;
  if (!entity || !p?.own) return false;
  const name = sanitizeKittyName(value);
  if (!name.trim() || name === entity.kitty.name) {
    lastAction = 'name:unchanged';
    publish(engine);
    return false;
  }
  let answer;
  try {
    answer = await accountFor().namePetCat(name);
  } catch (err) {
    engine.toast?.(err?.message || T.failed, 2600);
    lastAction = `name:error:${err?.status ?? ''}`;
    publish(engine);
    return false;
  }
  if (place?.key !== p.key || !entity) return false;
  cat = normalizePetCat(answer) || { name };
  entity.kitty.name = cat.name;
  entity.target.label = petCatLabel(cat);
  online?.client?.emote?.(PET_CAT_NAME_WORD);
  engine.say?.(entity.target, `And they shall call me "${filterText(cat.name)}"`, 5000, { exact: true });
  engine.pushActivity?.(T.named(filterText(cat.name)));
  lastAction = `named:${cat.name}`;
  publish(engine);
  return true;
}

function publish(engine) {
  if (!engine?.setData) return;
  engine.setData('petCat', entity && place ? `${place.own ? 'own' : 'visit'}:${entity.kitty.name}:${entity.kitty.state}` : '');
  engine.setData('petCatLast', lastAction);
}

function qa(engine) {
  if (typeof window === 'undefined' || !multiplayer(engine)) return;
  window.groddlePetCat = {
    state: () => ({ place, cat, drawn: Boolean(entity), name: entity?.kitty.name ?? null, kittyState: entity?.kitty.state ?? null, x: entity ? Math.round(entity.kitty.x) : null, label: entity?.target.label ?? null, lastAction }),
    verbs: () => (entity ? petCatFeature.verbsFor(entity.target, engine) : []),
    run: (verb) => (entity ? petCatFeature.runVerb(entity.target, verb, engine) : false),
    name: (value) => nameCat(engine, value),
    reload: () => {
      place = null;
      look(engine);
    },
  };
}

export const petCatFeature = {
  id: PET_CAT_FEATURE_ID,

  init(engine) {
    if (!multiplayer(engine)) return;
    loader = createSheetLoader(engine.PIXI);
    qa(engine);
  },

  onStreetEnter(street, engine) {
    if (!multiplayer(engine)) return;
    lookedAt = 0;
    look(engine);
  },

  onStreetClear(engine) {
    clearCat(engine);
    place = null;
    cat = null;
    asking += 1;
  },

  onTick(dtMs, now, engine) {
    if (!multiplayer(engine) || !loader) return;
    const t = Date.now();
    if (t - lookedAt >= LOOK_EVERY_MS) {
      lookedAt = t;
      look(engine);
    }
    if (!entity) return;
    step(engine, entity, dtMs);
    draw(entity);
    bump(engine);
  },

  verbsFor(target, engine) {
    if (!entity || target !== entity.target) return null;
    return petCatVerbs(cat, { own: place?.own === true, flying: entity.kitty.flying }).map((v) => ({ ...v, durationMs: 0 }));
  },

  runVerb(target, verbId, engine) {
    if (!entity || target !== entity.target) return false;
    const own = place?.own === true;
    // A visitor never names or renames it, whatever they know (ours: the owner's own pet).
    if (!petCatMayRun(verbId, { own })) {
      engine.toast?.(T.notYours, 2200);
      lastAction = `refused:${verbId}`;
      publish(engine);
      return true;
    }
    if (verbId === 'pet') pet(engine);
    else openKittyNameCard(verbId === 'name' ? 'Name Me!' : 'Rename Me!', entity.kitty.name || '', (value) => nameCat(engine, value));
    return true;
  },

  /** Tests. */
  _state() {
    return { place, cat, entity, lastAction };
  },
  _reset() {
    online?.stop?.();
    online = null;
    loader = null;
    account = null;
    place = null;
    cat = null;
    entity = null;
    asking = 0;
    lookedAt = 0;
    lastAction = '';
  },
  _setAccount(a) {
    account = a;
  },
  /** Tests: the Name Me! card answered with `value` (the card itself is heli-kitties-feature's). */
  _name(engine, value) {
    return nameCat(engine, value);
  },
};

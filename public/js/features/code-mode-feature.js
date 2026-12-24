/**
 * /code (lane devlook, Austin 2026-12-12: "The /code command put my avatar in sit mode with a laptop out and
 * coding happening"; ours, inventions code-command): the team's laptop sit. js/code-mode.js holds the rules;
 * this draws it.
 *
 * - Your own: /code (features/slash-commands-feature.js asks codeCommand) sits you on the ground where you
 *   stand (engine.seatPlayer with js/code-mode.js codeSeat: the sit_ground pose, seat id "code"); while that
 *   seat holds, a laptop is open on your lap with its glow and effects. Getting up any way a sit ends (jump,
 *   walk, /stand, travel) takes it away; /code again puts it away and stands you up.
 * - Everyone else's: the seat message carries f "code" (features/seats-feature.js sendSeat; the realtime
 *   server takes it from the team only, groddle-afternoon-server seats.go), so seats-feature's other seats
 *   (remoteSeatsNow) name who sits at a laptop, and the laptop is drawn on their Glitch (engine.query
 *   remoteAvatar), facing their way (the seat's side). Their pose comes from their moves as any sit's does.
 * - The look: the laptop's lid opens (closed picture, then open), a soft screen glow breathes and flickers
 *   with typing, a little code glyph or spark rises now and then, and once in a while a tiny bug pops out and
 *   hops off (js/code-mode.js codeFxStep, codeFxAt, codeGlowAlpha). The same in Modern and Classic (it is
 *   drawn in the world) and on touch (/code is typed in chat like any command). Facing left everything is
 *   mirrored about the seat.
 *
 * QA (solo, this machine only): ?autostart=1&fresh=1&teamlook=1&codedemo=1 sits your Glitch at the laptop
 * once it stands still (&posefacing=left: facing left first); /code typed works with teamlook=1. Canvas:
 * codeMode ('on' or ''), codeRemote (ids at a laptop), codeFx (effects shown so far). window.groddleCode (QA):
 * state(), run().
 */
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { createKeptTextures } from '../textures.js?v=70e1b100';
import { CODE_ART, CODE_FX, CODE_PLACE, CODE_TEXT, codeAllowed, codeFxAt, codeFxStep, codeGlowAlpha, codePlan, codeSeat, isCodeSeat } from '../code-mode.js?v=02c5c8bb';

export const CODE_MODE_ID = 'code-mode';
const MINE = 'me';

/**
 * The art loaded so far: { open, closed, glyphs: { file: texture }, bug }, a picture null until it is
 * in; null before the first ask. R77: a picture that failed is not kept as missing (the kept cache asks
 * again after its wait, and onTick asks while any is out), so a laptop drawn without its lid or a
 * glyph gets them when they land (stepView reads the art each frame).
 */
let art = null;
let artLoading = null;
const artFiles = createKeptTextures();
const ART_FILES = [CODE_ART.laptopOpen, CODE_ART.laptopClosed, CODE_ART.bug, ...CODE_ART.glyphs];
/** Laptops drawn now: key ('me' or a player id) -> view. */
const views = new Map();
let tipShown = false;
let fxCount = 0;
let demoDone = false;
let demoAt = 0;

const artUrl = (f) => `${CODE_ART.dir}${f}`;

/** Every picture in (nothing left to ask for). */
function artWhole() {
  return Boolean(art?.open && art.closed && art.bug) && CODE_ART.glyphs.every((f) => art.glyphs?.[f]);
}

function loadArt() {
  if (artLoading) return artLoading;
  if (artWhole()) return Promise.resolve(art);
  artLoading = Promise.all(ART_FILES.map((f) => artFiles.get(artUrl(f)))).then((tex) => {
    const by = Object.fromEntries(ART_FILES.map((f, i) => [f, tex[i] || artFiles.peek(artUrl(f))]));
    art = { open: by[CODE_ART.laptopOpen], closed: by[CODE_ART.laptopClosed], bug: by[CODE_ART.bug], glyphs: by };
    return art;
  }).finally(() => { artLoading = null; });
  return artLoading;
}

/** A laptop view: a container on `parent` at the seat's contact point, mirrored for `facing` -1. */
function makeView(engine, parent, facing) {
  const { PIXI } = engine;
  const root = new PIXI.Container();
  root.label = 'code-laptop';
  root.eventMode = 'none';
  const glow = new PIXI.Graphics();
  glow.ellipse(0, 0, CODE_PLACE.glow.rx, CODE_PLACE.glow.ry).fill({ color: CODE_PLACE.glow.color, alpha: 1 });
  glow.x = CODE_PLACE.screen.x - 4;
  glow.y = CODE_PLACE.screen.y;
  glow.alpha = 0;
  glow.blendMode = 'add';
  const laptop = new PIXI.Sprite(art?.closed || PIXI.Texture.EMPTY);
  laptop.scale.set(CODE_ART.scale);
  laptop.anchor?.set?.(0, 1);
  laptop.x = CODE_PLACE.laptop.x;
  laptop.y = CODE_PLACE.laptop.y + 0;
  const fx = new PIXI.Container();
  root.addChild(glow, laptop, fx);
  root.scale.x = facing < 0 ? -1 : 1;
  parent.addChild(root);
  return { root, glow, laptop, fx, live: [], t: 0, step: null, facing: facing < 0 ? -1 : 1, open: false };
}

function dropView(key) {
  const v = views.get(key);
  if (!v) return;
  views.delete(key);
  if (!v.root.destroyed) v.root.destroy({ children: true });
}

function clearViews() {
  for (const key of [...views.keys()]) dropView(key);
}

/** One frame of a laptop: the lid, the glow, the effects. */
function stepView(engine, v, dtMs) {
  v.t += dtMs;
  if (!v.open && v.t >= CODE_FX.openMs && art?.open) {
    v.open = true;
    v.laptop.texture = art.open;
  } else if (!v.open && art?.closed && v.laptop.texture !== art.closed) v.laptop.texture = art.closed;
  v.glow.alpha = codeGlowAlpha(v.t);
  const { state, spawn } = codeFxStep(v.step, dtMs);
  v.step = { ...state, live: v.live.length };
  if (spawn && art) {
    const tex = spawn.kind === 'bug' ? art.bug : art.glyphs[spawn.art];
    if (tex) {
      const s = new engine.PIXI.Sprite(tex);
      s.anchor?.set?.(0.5, 0.5);
      // A glyph reads the right way round whichever way the Glitch faces.
      s.scale.set(CODE_ART.scale * v.facing, CODE_ART.scale);
      v.fx.addChild(s);
      v.live.push({ ...spawn, sprite: s, t: 0 });
      fxCount += 1;
      engine.setData?.('codeFx', String(fxCount));
    }
  }
  for (const f of [...v.live]) {
    f.t += dtMs;
    const at = codeFxAt(f, f.t);
    if (!at) {
      v.live.splice(v.live.indexOf(f), 1);
      if (!f.sprite.destroyed) f.sprite.destroy();
      continue;
    }
    f.sprite.x = CODE_PLACE.screen.x - 2 + at.x;
    f.sprite.y = CODE_PLACE.screen.y - 6 + at.y;
    f.sprite.alpha = at.alpha;
    f.sprite.scale.set(CODE_ART.scale * at.scale * v.facing, CODE_ART.scale * at.scale);
  }
}

/** Your own laptop: drawn while your seat is the laptop sit, at your Glitch, in front of it. */
function syncMine(engine, dtMs) {
  const seat = engine.playerSeat?.() || null;
  const p = engine.player;
  if (!isCodeSeat(seat) || !p || !engine.entityLayer) {
    dropView(MINE);
    return;
  }
  let v = views.get(MINE);
  const facing = seat.facing < 0 ? -1 : 1;
  if (v && (v.root.destroyed || v.root.parent !== engine.entityLayer)) {
    dropView(MINE);
    v = null;
  }
  if (!v) {
    v = makeView(engine, engine.entityLayer, facing);
    views.set(MINE, v);
  }
  if (v.facing !== facing) {
    v.facing = facing;
    v.root.scale.x = facing;
  }
  v.root.x = seat.x;
  v.root.y = seat.y;
  v.root.zIndex = (Number(p.zIndex) || 50) + 1;
  stepView(engine, v, dtMs);
}

/** Everyone else's: a laptop on each Glitch whose seat is the laptop sit (seats-feature's other seats). */
function syncRemotes(engine, dtMs) {
  const rows = engine.mode === 'multiplayer' ? engine.query?.('remoteSeatsNow') || [] : [];
  const want = new Map(rows.filter((r) => isCodeSeat(r)).map((r) => [String(r.id), r]));
  for (const key of [...views.keys()]) if (key !== MINE && !want.has(key)) dropView(key);
  for (const [key, r] of want) {
    const root = engine.query?.('remoteAvatar', r.id);
    let v = views.get(key);
    if (!root) {
      if (v) dropView(key);
      continue;
    }
    const facing = r.side < 0 ? -1 : 1;
    if (v && (v.root.destroyed || v.root.parent !== root)) {
      dropView(key);
      v = null;
    }
    if (!v) {
      v = makeView(engine, root, facing);
      // Over their Glitch (the root's first child), under their name plate.
      root.setChildIndex?.(v.root, Math.min(1, root.children.length - 1));
      views.set(key, v);
    }
    if (v.facing !== facing) {
      v.facing = facing;
      v.root.scale.x = facing;
    }
    stepView(engine, v, dtMs);
  }
  engine.setData?.('codeRemote', [...views.keys()].filter((k) => k !== MINE).join(','));
}

/**
 * /code (features/slash-commands-feature.js; js/slash-commands.js has checked the team, death and a busy
 * hand): { ok, how: 'code' | 'stand' | 'refused', line }.
 */
function runCode(engine) {
  if (!codeAllowed(engine)) return { ok: false, how: 'refused', line: '' };
  const p = engine.player;
  if (!p || !engine.seatPlayer) return { ok: false, how: 'refused', line: '' };
  const seated = engine.playerSeat?.() || null;
  const plan = codePlan({ seated, body: engine.seatBody?.() || {} });
  let out;
  if (plan.stand) out = { ok: engine.standPlayer?.('walk') === true, how: 'stand', line: '' };
  else if (plan.say) out = { ok: false, how: 'refused', line: plan.say };
  else {
    // From a seat: down where you got on (as /sit's ground sit does).
    const from = seated ? { x: seated.standX, y: seated.standY } : { x: p.x, y: p.y };
    const facing = p.facing === 'left' ? -1 : 1;
    if (seated) engine.standPlayer?.('walk');
    const ok = engine.seatPlayer(codeSeat({ x: from.x, y: from.y, facing })) === true;
    if (ok) loadArt();
    if (ok && !tipShown) {
      tipShown = true;
      engine.toast?.(CODE_TEXT.standTip, 2600);
    }
    out = { ok, how: 'code', line: '' };
  }
  engine.setData?.('codeCommand', `${out.ok ? out.how : 'refused'}`);
  return out;
}

/** QA &codedemo=1 (with teamlook=1): at the laptop once your Glitch stands still where it landed. */
function codeDemo(engine, now) {
  if (demoDone || String(engine.param?.('codedemo') || '') !== '1' || !engine.started || !engine.player || !engine.seatBody) return;
  if (!codeAllowed(engine)) return;
  if (codePlan({ seated: null, body: engine.seatBody() }).say) {
    demoAt = 0;
    return;
  }
  if (!demoAt) demoAt = now;
  if (now - demoAt < 600) return;
  const face = String(engine.param?.('posefacing') || '');
  if (face === 'left' || face === 'right') engine.player.facing = face;
  demoDone = runCode(engine).ok;
}

/** QA: each laptop's place in page px (screenshots crop around it). */
function pageSpots() {
  const canvas = globalThis.document?.querySelector?.('canvas');
  const rect = canvas?.getBoundingClientRect?.();
  const k = rect && canvas.width ? rect.width / (canvas.width / (Number(canvas.dataset.renderResolution) || 1)) : 1;
  const out = {};
  for (const [id, view] of views) {
    const g = view.root?.toGlobal?.({ x: 0, y: 0 });
    if (g) out[id] = { x: Math.round((rect?.left || 0) + g.x * k), y: Math.round((rect?.top || 0) + g.y * k) };
  }
  return out;
}

export const codeModeFeature = {
  id: CODE_MODE_ID,

  init(engine) {
    exposeQA('groddleCode', {
      state: () => ({ mine: views.has(MINE), remotes: [...views.keys()].filter((k) => k !== MINE), fx: fxCount, art: artWhole(), at: pageSpots() }),
      run: () => runCode(engine),
    });
  },

  onTick(dtMs, now, engine) {
    codeDemo(engine, now);
    if (!views.size && !isCodeSeat(engine.playerSeat?.()) && !(engine.query?.('remoteSeatsNow') || []).some(isCodeSeat)) {
      engine.setData?.('codeMode', '');
      return;
    }
    if (!artWhole()) loadArt();
    const dt = Math.min(100, Math.max(0, Number(dtMs) || 0));
    syncMine(engine, dt);
    syncRemotes(engine, dt);
    engine.setData?.('codeMode', views.has(MINE) ? 'on' : '');
  },

  codeCommand(engine) {
    return runCode(engine);
  },

  onStreetClear() {
    clearViews();
  },
};

/** Tests: forget everything. */
export function _resetCodeMode() {
  clearViews();
  art = null;
  artLoading = null;
  tipShown = false;
  fxCount = 0;
  demoDone = false;
  demoAt = 0;
}

/** Tests: the art as given (no loading). */
export function _setCodeArt(a) {
  art = a;
}

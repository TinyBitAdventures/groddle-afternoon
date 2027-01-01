/**
 * #1276: one Mailbox sprite for the street's furniture and your home street's, so the two can't drift.
 * Glitch set has_mail at home as on any street (GameServerJS items/npc_mailbox.js doIdle 239-243): the
 * 73-frame has_mail wobble loops while mail waits, idle otherwise (js/street-furniture.js mailboxClip,
 * MAILBOX_SHEETS). mailboxRight (the home's, npc_mailbox.js variant) is mailboxLeft's art mirrored.
 *
 * It makes no sound of its own (Austin 2027-01-01: the wobble is enough). Glitch looped HAS_MAIL here while
 * mail waited (setPCState 331-343); the recording is on its Encyclopedia page, and new mail still chimes once.
 */
import { createSheetLoader, pixiSpeed } from './sprite-sheets.js?v=c1e7c6b1';
import { standOnFeet } from './sprite-feet.js?v=c11b1587';
import { MAILBOX_SHEETS, mailboxClip } from './street-furniture.js?v=5276c1a4';

/** The wobble plays at 30 fps (the street's), so a has_mail loop is 73 / 30 s long. */
export const MAILBOX_FPS = 30;
let shared = null;
let sharedPixi = null;

/** The one sheet loader for Mailbox clips (street and home share the frames). */
export function mailboxLoader(PIXI) {
  if (!shared || sharedPixi !== PIXI) {
    shared = createSheetLoader(PIXI);
    sharedPixi = PIXI;
    try {
      Promise.resolve(shared.loadAll(Object.values(MAILBOX_SHEETS))).catch(() => null);
    } catch {
      // Nothing loads here (a test without textures): the clip shown holds.
    }
  }
  return shared;
}

/**
 * Shows `clip` (idle, has_mail, interact, all_done) on a Mailbox sprite: has_mail loops, the rest play once.
 * While a clip's sheet loads (lite mode) the one shown holds; returns false then (and when nothing changes).
 */
export function showMailboxClip(sprite, clip, loader = shared) {
  if (!sprite || sprite.destroyed || sprite._mailboxClip === clip || !loader) return false;
  let frames = [];
  try {
    frames = loader.clip(MAILBOX_SHEETS[clip] || MAILBOX_SHEETS.idle);
  } catch {
    frames = [];
  }
  if (!frames.length) return false;
  sprite._mailboxClip = clip;
  sprite.textures = frames;
  sprite.loop = clip === 'has_mail';
  sprite.animationSpeed = pixiSpeed(MAILBOX_FPS);
  sprite.gotoAndPlay(0);
  return true;
}

/** A Mailbox: a PIXI.AnimatedSprite on its feet, facing 1 (mailboxLeft) or -1 (mailboxRight), showing `clip`. */
export function createMailboxSprite(PIXI, { facing = 1, clip = 'idle' } = {}) {
  const loader = mailboxLoader(PIXI);
  const frames = loader.frames(MAILBOX_SHEETS.idle);
  const spr = new PIXI.AnimatedSprite(frames.length ? frames : [PIXI.Texture.EMPTY]);
  spr._mailboxClip = 'idle';
  standOnFeet(spr);
  if (facing < 0) spr.scale.x = -1;
  showMailboxClip(spr, clip, loader);
  return spr;
}

/** PURE: your home street's Mailbox's clip, chosen as the street's are (mailboxClip): has_mail while mail waits. */
export function homeMailboxClip(unread = 0) {
  return mailboxClip(null, unread);
}

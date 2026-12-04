/**
 * Which level-up screen a level-up shows, and the award payload for it (report #978).
 *
 * Every level-up shows the award card (js/screen-fx.js showAwardScreen) except the one that lands
 * on level 60, the top level: that one shows Glitch's own LevelUpView rebuilt (js/ui/level-sixty.js:
 * the roped shelf, the silver badge, the turning rays, the cheer words and the reward slugs).
 * Austin 2026-12-04: "Let's make these changes for the level-up screen but only when turning level 60."
 * A jump of several levels that ends on 60 shows it too (Glitch's screen only ever named the final level).
 *
 * The same payload is built for a real level-up (game.js updateHud, from reconcilePlayerProgression)
 * and for the solo preview link (`?levelpreview=<2-60>`, levelPreviewPayload), so a preview shows
 * exactly what reaching that level pays: currantRewardForLevel and favorRewardForLevel, the same
 * functions reconcilePlayerProgression uses.
 *
 * PURE: no DOM, no game state.
 */
import { currantRewardForLevel, favorRewardForLevel, XP_FOR_LEVEL } from './progression.js?v=05ff0260';

/** The level whose level-up shows the rebuilt LevelUpView. */
export const LEVEL_UP_REBUILT_LEVEL = 60;
/** The award screen kind of the rebuilt view (showAwardScreen's payload.screen). */
export const LEVEL_SIXTY_SCREEN = 'levelSixty';
/** The levels a preview link can show: a level-up lands on 2 at the least, 60 at the most (XP_FOR_LEVEL holds levels 2-60). */
export const LEVEL_PREVIEW_MIN = 2;
export const LEVEL_PREVIEW_MAX = XP_FOR_LEVEL.length + 1;
/** The preview link's parameter (the repo's `<topic>preview=<value>` QA convention: racepreview, paradisepreview). */
export const LEVEL_PREVIEW_PARAM = 'levelpreview';

/** 'levelSixty' for a level-up that lands on 60, else 'level' (the award card). */
export function levelUpScreenFor(toLevel) {
  return Math.floor(Number(toLevel)) === LEVEL_UP_REBUILT_LEVEL ? LEVEL_SIXTY_SCREEN : 'level';
}

/** The refill line (inc_stats.js 363-370: dead, nothing refills; Super Pooped, only mood). */
export function levelUpRefillText({ energyAdded = 0, moodAdded = 0 } = {}) {
  if (!(energyAdded > 0) && !(moodAdded > 0)) return '';
  if (energyAdded > 0 && moodAdded > 0) return 'Energy and mood completely refilled.';
  return moodAdded > 0 ? 'Mood completely refilled.' : 'Energy completely refilled.';
}

/**
 * The award payload for a level-up (`update` is reconcilePlayerProgression's answer, or the
 * preview's copy of it). Levels 2-59 get today's card word for word; 60 gets the rebuilt
 * view: the same title and sentence (the dialog's heading and what a screen reader hears), its
 * reward slugs in `levelUp`, a "+N levels" chip for a jump, and no "Onwards and upwards!" line
 * (Glitch's level-up never had one; it is the new day's button).
 */
export function levelUpAwardPayload(update = {}) {
  const toLevel = Math.max(1, Math.floor(Number(update.toLevel) || 1));
  const currants = Math.max(0, Math.floor(Number(update.currants) || 0));
  const favor = Math.max(0, Math.floor(Number(update.favor) || 0));
  const gained = Array.isArray(update.levelsGained) ? update.levelsGained.length : 1;
  const rewardBits = [];
  if (currants) rewardBits.push(`${currants.toLocaleString()} currants`);
  if (favor) rewardBits.push(`${favor} favor with every Giant`);
  const rewardText = rewardBits.length ? ` You also received ${rewardBits.join(' and ')}.` : '';
  const refill = levelUpRefillText(update);
  const payload = {
    kind: 'level',
    title: `Level ${toLevel}`,
    body: `${refill}${rewardText}`.trim(),
    subtitle: gained > 1 ? `${gained} levels gained` : 'Onwards and upwards!',
  };
  if (levelUpScreenFor(toLevel) !== LEVEL_SIXTY_SCREEN) return payload;
  payload.screen = LEVEL_SIXTY_SCREEN;
  delete payload.subtitle;
  payload.levelUp = {
    level: toLevel,
    favor,
    currants,
    // Which stats came back full (the refill chip shows their two slug icons).
    refill: { energy: Number(update.energyAdded) > 0, mood: Number(update.moodAdded) > 0 },
    levelsGained: Math.max(1, gained),
  };
  return payload;
}

/**
 * The reward chips of the rebuilt view, in Glitch's slug order (favor, currants; LevelUpView.as
 * displaySlugs draws the payload's rewards), then the refill and a jump's "+N levels".
 * Each: { kind, text, label } where label is what a screen reader hears for it.
 */
export function levelSixtyChips(levelUp = {}) {
  const chips = [];
  const favor = Math.max(0, Math.floor(Number(levelUp.favor) || 0));
  const currants = Math.max(0, Math.floor(Number(levelUp.currants) || 0));
  if (favor) chips.push({ kind: 'favor', text: `+${favor.toLocaleString()}`, label: `${favor.toLocaleString()} favor with every Giant` });
  if (currants) chips.push({ kind: 'currants', text: `+${currants.toLocaleString()}`, label: `${currants.toLocaleString()} currants` });
  const energy = Boolean(levelUp.refill?.energy);
  const mood = Boolean(levelUp.refill?.mood);
  if (energy || mood) {
    chips.push({
      kind: 'refill',
      text: 'Refilled',
      icons: [energy && 'energy', mood && 'mood'].filter(Boolean),
      label: energy && mood ? 'Energy and mood refilled' : energy ? 'Energy refilled' : 'Mood refilled',
    });
  }
  const levels = Math.floor(Number(levelUp.levelsGained) || 1);
  if (levels > 1) chips.push({ kind: 'levels', text: `+${levels} levels`, label: `${levels} levels gained` });
  return chips;
}

/**
 * What a level-up to `level` pays, as reconcilePlayerProgression would answer it for a living
 * player one level below (energy and mood both come back full), for the preview.
 */
export function levelPreviewUpdate(level) {
  const toLevel = Math.floor(Number(level));
  return {
    leveledUp: true,
    fromLevel: toLevel - 1,
    toLevel,
    levelsGained: [toLevel],
    currants: currantRewardForLevel(toLevel),
    favor: favorRewardForLevel(toLevel),
    energyAdded: 1,
    moodAdded: 1,
  };
}

/**
 * Reads the preview link: `?levelpreview=<level>`. Solo only: in multiplayer it is refused.
 * Returns null (no preview asked), { level } (show it), or { refused: <words for the player> }.
 */
export function readLevelPreview(search = '', { mode = 'solo' } = {}) {
  let params;
  try {
    params = new URLSearchParams(search);
  } catch {
    return null;
  }
  if (!params.has(LEVEL_PREVIEW_PARAM)) return null;
  if (mode === 'multiplayer') return { refused: 'Level previews only play in solo.' };
  const raw = String(params.get(LEVEL_PREVIEW_PARAM) || '').trim();
  const level = /^\d{1,3}$/.test(raw) ? Number(raw) : NaN;
  if (!(level >= LEVEL_PREVIEW_MIN && level <= LEVEL_PREVIEW_MAX)) {
    return { refused: `Level previews go from level ${LEVEL_PREVIEW_MIN} to ${LEVEL_PREVIEW_MAX}.` };
  }
  return { level };
}

/** The award payload a preview link shows: what reaching `level` pays, marked as a preview. */
export function levelPreviewPayload(level) {
  return { ...levelUpAwardPayload(levelPreviewUpdate(level)), preview: true };
}

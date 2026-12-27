/**
 * The Steward's Qualification (ours: Austin 2026-12-12, simplified Nudgery plan, Dr Flavius's idea;
 * inventions entry stewards-qualification). Nudgery III, Steward (js/nudgery.js) asks for its badge,
 * as Glitch's Bureaucratic Arts II asks for You Have Papers (inc_data_skills.js: reqAchievements).
 *
 * It follows the Bureaucratic Hall's own paperwork, in Tiny Speck's style:
 * - Glitch's Card-Carrying Qualification is a document bought from the Bureaucrocs that, used from
 *   the pack, gives a badge of the same name (items/card_carrying_qualification.js). The Steward's
 *   Qualification is the same kind of thing: a document of the same name, bought in a hall, signed
 *   from the pack for the badge, and used up.
 * - It is asked for at the counter like the store's other documents (npc_bureaucrat.js talk_to and
 *   its purchasing steps, js/bureaucratic-hall.js), with one difference of ours: in place of the
 *   one random question, the bureaucrat asks the short form below (any answers do, as any answer
 *   does to Glitch's question). It is not sold by the clerk on the street: the form is filled in
 *   inside the hall, which gives a reason to visit the Bureaucrocs.
 * - Who may ask (ours): a holder of the Card-Carrying Qualification badge who has learned Nudgery II
 *   and has no Steward's badge yet. Bureaucratic Arts is not asked for (the plan replaced it with
 *   this qualification), so such a holder is not sent away at the counter as Glitch sent a card
 *   holder without Bureaucratic Arts I (npc_bureaucrat.js helping_onEnter).
 *
 * The fee (STEWARD_FEE) and the form's words are ours. PURE.
 */
import { NUDGERY_2, STEWARD_BADGE } from './nudgery.js?v=e2d15ea3';

export const STEWARD_DOC = STEWARD_BADGE;
export const STEWARD_DOC_LABEL = "Steward's Qualification";
/** The fee at the counter (ours; Your Papers is 100, a General Building Permit 500). */
export const STEWARD_FEE = 250;
export const CARD_BADGE = 'card_carrying_qualification';

export const STEWARD_DOC_DESC = 'A stamped form, in triplicate, declaring that the bearer may be trusted with other people\'s furniture. Sign it and it is yours for good.';

export const STEWARD_TEXT = Object.freeze({
  sign: 'Sign',
  signTip: 'Sign the form and become a qualified Steward',
  signed: "You signed the Steward's Qualification. You may now learn Nudgery III.",
  noForm: "You have no Steward's Qualification to sign.",
  already: 'You are already a qualified Steward.',
  needCard: 'You need the Card-Carrying Qualification to sign this.',
  hallOnly: "Steward's Qualifications are issued inside a Bureaucratic Hall. There is a form.",
  formIntro: 'Very well. The Steward\'s Qualification has a short form. Three sections. Please answer each one.',
});

/** The form (ours): three sections, any answer does. */
export const STEWARD_FORM = Object.freeze([
  Object.freeze({ txt: 'Section A. Have you ever moved a sofa that was not yours?', options: Object.freeze(['Yes', 'No', 'Define "sofa"']) }),
  Object.freeze({ txt: "Section B. A friend's rug is crooked. You:", options: Object.freeze(['Straighten it', 'Fill in a form first']) }),
  Object.freeze({ txt: 'Section C. Please state the correct number of throw pillows.', options: Object.freeze(['Three', 'Eleven', 'There is no correct number']) }),
]);

/** The hall store's row for it (js/bureaucratic-hall.js HALL_STORE's shape). */
export const STEWARD_STORE_ROW = Object.freeze({ classTsid: STEWARD_DOC, label: STEWARD_DOC_LABEL, cost: STEWARD_FEE, form: true });

/** Whether the bureaucrats offer the form to this player: the card's badge, Nudgery II, no Steward's badge yet. */
export function stewardFormOffered(learned = [], achievements = []) {
  const l = Array.isArray(learned) ? learned : [];
  const a = Array.isArray(achievements) ? achievements : [];
  return a.includes(CARD_BADGE) && l.includes(NUDGERY_2) && !a.includes(STEWARD_BADGE);
}

/** Signing from the pack: the document in the pack, the card's badge, not yet a Steward. */
export function signCheck(count, achievements = []) {
  const a = Array.isArray(achievements) ? achievements : [];
  if (!(count > 0)) return { ok: false, reason: 'missing', msg: STEWARD_TEXT.noForm };
  if (a.includes(STEWARD_BADGE)) return { ok: false, reason: 'done', msg: STEWARD_TEXT.already };
  if (!a.includes(CARD_BADGE)) return { ok: false, reason: 'card', msg: STEWARD_TEXT.needCard };
  return { ok: true, badge: STEWARD_BADGE };
}

/** The badge (achievements.json's shape, added by tools/achievement-overrides.mjs DESIGNED_ACHIEVEMENTS). */
export const STEWARD_BADGES = Object.freeze({
  [STEWARD_BADGE]: Object.freeze({
    classTsid: STEWARD_BADGE,
    name: "Steward's Qualification",
    desc: "Filled in the Steward's Qualification at a Bureaucratic Hall, and signed it.",
    statusText: 'Three sections, one signature and a stamp. The Bureaucrocs agree: you may be trusted with other people\'s furniture. Mind the rugs.',
    category: 'player',
    url: 'stewards-qualification',
    isSecret: false,
    conditions: Object.freeze([]),
    rewards: Object.freeze({}),
    icons: Object.freeze({}),
  }),
});

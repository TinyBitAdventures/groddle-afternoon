/**
 * Your own names for your homes (idea I893; Austin 2026-12-29: "the private version", ours). A name is yours alone: it is
 * kept in your save (features/home-names-feature.js), which only you are sent, so a friend with a key sees the address.
 *
 * A name belongs to the home at an address (its kind, street and lot), never to a room number or a place in a list: those
 * are given out again when a home is sold. So a sold home's name can't pass to the next one, and a home that moves takes
 * its name to the new address (moveHomeName). Your house is the one on your home street, whichever lot shows it.
 *
 * Pure: no DOM, no engine.
 */
import { ROOM_KINDS } from './home-kinds.js?v=c82a73fb';
import { sanitizeObjectName } from './object-names.js?v=7bf96d88';

/** Letters in a name, as a Tower's (js/home-tower.js TOWER_NAME_MAX). */
export const HOME_NAME_MAX = 25;
/** Names kept: far more than the homes one player can hold. */
const NAMES_KEPT = 60;
/** The homes with an address: an extra Quarter lot, and each kind with rooms of its own. */
const KINDS = Object.freeze(['lot', ...ROOM_KINDS]);

export const HOME_NAMES_TEXT = Object.freeze({
  edit: (what) => `Name ${what}`,
  rename: (name) => `Rename ${name}`,
  title: 'Name this home',
  label: 'Your name for it',
  hint: 'Only you see this name. Leave it empty to show the address again.',
  save: 'Save',
  cancel: 'Cancel',
});

/** What a home's name is kept by: 'house', or '<kind>:<street>:<lot>'; '' for no home there is. PURE. */
export function homeNameKey(home) {
  if (home?.kind === 'house') return 'house';
  const lot = Number(home?.lot);
  const street = String(home?.street || '');
  if (!KINDS.includes(home?.kind) || !/^[GL][A-Z0-9]{8,23}$/.test(street) || !Number.isInteger(lot) || lot < 1) return '';
  return `${home.kind}:G${street.slice(1)}:${lot}`; // a street's G and L ids are one street
}

function readKey(key) {
  if (key === 'house') return true;
  const [kind, street, lot] = String(key).split(':');
  return homeNameKey({ kind, street, lot: Number(lot) }) === key;
}

/** What was typed as a name, cleaned: { name, stripped, ok }; `ok` with a letter or number in it, or nothing typed at all. PURE. */
export function readHomeName(raw) {
  const r = sanitizeObjectName(raw, { max: HOME_NAME_MAX });
  return { ...r, name: r.ok ? r.name : '', ok: r.ok || !String(raw ?? '').trim() };
}

/** The save's names, checked: { key: name }. PURE. */
export function cleanHomeNames(saved) {
  const out = {};
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return out;
  for (const [key, raw] of Object.entries(saved).slice(-NAMES_KEPT)) {
    const name = typeof raw === 'string' ? readHomeName(raw).name : '';
    if (name && readKey(key)) out[key] = name;
  }
  return out;
}

/** Your name for a home, '' with none. PURE. */
export function homeNameOf(names, home) {
  const key = homeNameKey(home);
  return key && names && Object.hasOwn(names, key) ? names[key] : '';
}

/** The names with this home called `name`; '' takes its name away. PURE. */
export function withHomeName(names, home, name) {
  const key = homeNameKey(home);
  if (!key) return names;
  const { [key]: _was, ...rest } = names || {};
  return name ? { ...rest, [key]: name } : rest;
}

/** A home of `kind` moved: its name goes along, and one left from a home you once had at the new address does not stay. PURE. */
export function moveHomeName(names, kind, from, to) {
  const a = { kind, ...from };
  const b = { kind, ...to };
  if (!homeNameKey(a) || !homeNameKey(b) || homeNameKey(a) === homeNameKey(b)) return names;
  return withHomeName(withHomeName(names, a, ''), b, homeNameOf(names, a));
}

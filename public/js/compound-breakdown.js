/**
 * I465: "Break down" on the Test Tube's compounds. Rules only, no DOM and no save.
 *
 * Ours: Glitch had no way back from a compound (items/humbabol.js and the other fifteen have no verb of their
 * own). A compound gives back nine tenths of each of its Elements, counted over everything broken at once and
 * rounded down, so every Element in it loses at least one and breaking can never pay.
 *
 * Abbasidose is made together with a Diabolic Acid from the same twelve Elements (recipe 148). Its share is what
 * is left when that acid's own Elements are taken out, so breaking both still gives less than the pair cost.
 *
 * The site checks the same sums on every save (groddle-afternoon-site src/LedgerMath.php breakdowns, from the same recipes).
 */
import { RECIPE_CATALOG, ensureMakingItems } from './making.js?v=5a1cac5b';

export const BREAKDOWN_TOOL = 'test_tube';
/** Of every ten, nine come back. */
export const BREAKDOWN_KEEP = 9;
export const BREAKDOWN_OF = 10;

const ELEMENT = /^element_(blue|green|red|shiny)$/;

let rows = null;

/** { [compound]: { [element]: how many one of it is worth } }, from the Test Tube's own recipes. */
export function compoundElements() {
  if (rows) return rows;
  ensureMakingItems();
  const recipes = Object.values(RECIPE_CATALOG).filter((r) => r?.tool === BREAKDOWN_TOOL
    && r.inputs?.length && r.inputs.every((i) => ELEMENT.test(i.classTsid)));
  const made = new Map(recipes.map((r) => [r.outputs[0].classTsid, r]));
  const out = {};
  for (const [cls, recipe] of made) {
    if (recipe.outputs[0].qty !== 1) continue;
    const row = {};
    for (const i of recipe.inputs) row[i.classTsid] = (row[i.classTsid] || 0) + i.qty;
    for (const extra of recipe.outputs.slice(1)) {
      for (const i of made.get(extra.classTsid)?.inputs || []) row[i.classTsid] = (row[i.classTsid] || 0) - i.qty * extra.qty;
    }
    for (const [el, n] of Object.entries(row)) if (n <= 0) delete row[el];
    out[cls] = Object.freeze(row);
  }
  if (!made.size) return out; // the recipes have not loaded yet
  rows = Object.freeze(out);
  return rows;
}

export function isCompound(classTsid) {
  return Object.hasOwn(compoundElements(), classTsid);
}

/** What breaking `count` of a compound gives back: { [element]: n }, only what comes to at least one. */
export function breakdownOf(classTsid, count) {
  const row = compoundElements()[classTsid];
  const n = Math.floor(Number(count) || 0);
  if (!row || n < 1) return {};
  const out = {};
  for (const [el, each] of Object.entries(row)) {
    const back = Math.floor((each * n * BREAKDOWN_KEEP) / BREAKDOWN_OF);
    if (back > 0) out[el] = back;
  }
  return out;
}

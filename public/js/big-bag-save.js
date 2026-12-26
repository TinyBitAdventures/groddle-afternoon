/**
 * A bag of more than 16 slots lying on the ground, as the save keeps it (I699, ours: the Big Toolbox holds 32;
 * every bag Glitch had held 16 at most). Pure: no DOM, no engine.
 *
 * A game from before the Big Toolbox reads the first 16 stacks of a dropped bag and forgets the rest
 * (js/world-items.js cleanContents then), so a page left open over a release, or an older copy, would lose
 * tools. So the save writes the first 16 in the bag, as always, and every stack past them as a row of its own
 * at the same spot, marked `in: <the bag's row id>`. This game puts them back in the bag as it loads. An older
 * game drops the mark it does not know and shows them lying by the box: nothing is lost, nothing is there
 * twice, and the site's ledger counts them as it counts any dropped row (LedgerMath::holdings).
 */
import { bagCapacity } from './pack-slots.js?v=6fbee0de';

/** The stacks of a dropped bag every released game reads. */
export const PLAIN_BAG_CONTENTS = 16;
/** How far apart the loose rows lie, for an older game that draws them (1x px). */
const SPREAD = 14;

const eachStreet = (state, fn) => {
  const streets = state?.streets && typeof state.streets === 'object' && !Array.isArray(state.streets) ? state.streets : null;
  if (!streets) return state;
  const out = {};
  for (const [tsid, rows] of Object.entries(streets)) out[tsid] = Array.isArray(rows) ? fn(rows) : rows;
  return { ...state, streets: out };
};

/** The dropped-item state as it is saved: no bag lists more than PLAIN_BAG_CONTENTS stacks. */
export function splitBigBags(state) {
  return eachStreet(state, (rows) => {
    const out = [];
    for (const row of rows) {
      if (!Array.isArray(row?.contents) || row.contents.length <= PLAIN_BAG_CONTENTS) {
        out.push(row);
        continue;
      }
      out.push({ ...row, contents: row.contents.slice(0, PLAIN_BAG_CONTENTS) });
      row.contents.slice(PLAIN_BAG_CONTENTS).forEach((held, i) => {
        out.push({
          ...held,
          id: `${row.id}-in${i}`,
          streetTsid: row.streetTsid,
          x: (Number(row.x) || 0) + ((i % 8) - 3.5) * SPREAD,
          y: row.y,
          droppedAt: row.droppedAt,
          ...(row.on ? { on: row.on } : {}),
          in: row.id,
        });
      });
    }
    return out;
  });
}

/** A saved state read back: every row marked `in` goes into its bag, while the bag is there and has a slot. */
export function joinBigBags(state) {
  return eachStreet(state, (rows) => {
    if (!rows.some((r) => typeof r?.in === 'string')) return rows;
    const bags = new Map();
    const out = [];
    for (const row of rows) {
      if (!row || typeof row !== 'object' || typeof row.in === 'string') continue;
      const kept = bagCapacity(row.classTsid) > PLAIN_BAG_CONTENTS && Number(row.count) === 1
        ? { ...row, contents: Array.isArray(row.contents) ? [...row.contents] : [] }
        : row;
      if (kept !== row) bags.set(row.id, kept);
      out.push(kept);
    }
    for (const row of rows) {
      if (typeof row?.in !== 'string') continue;
      const { in: at, ...loose } = row;
      const bag = bags.get(at);
      if (bag && bag.contents.length < bagCapacity(bag.classTsid)) {
        const { classTsid, count, points, tags } = loose;
        bag.contents.push({ classTsid, count, ...(points ? { points } : {}), ...(tags ? { tags } : {}) });
      } else out.push(loose);
    }
    return out;
  });
}

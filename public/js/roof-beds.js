/**
 * I1366 (Austin 2026-12-31): what lies over the soil in the two roof garden beds of a large Alakol estate. Ours: Glitch's
 * model homes had their drawn soil and nothing to choose. Each bed has its own, kept with the home's room (`roofBeds`,
 * js/home-decor.js), seen by everyone who visits; the site keeps only what is listed here (src/HomeRooms.php ROOF_COVERS).
 *
 * A cover is a picture cut to the soil's shape (tools/roof-beds/build.py, from Tiny Speck's art), drawn with the home right
 * over the beds' own drawing, so it is under every garden, tree and piece, and takes the hour's light as the roof does. It is only
 * looks: gardens, trees and the walk lines are the same on all of them. Free, as every wall, floor and ceiling is. PURE.
 */
export const ROOF_BED_ART = 'assets/homes/roof-beds/';
/** The home that has them, and the deco they are drawn in. */
export const ROOF_BED_LAYOUT = 'alakol-large';
const BED_DECO = 'alakol_house_garden_bed';

/** The beds, by the garden spot in each (tools/model-home/layouts/large-alakol.json `gardens`): where its picture stands in the deco, px (tools/roof-beds/built.json). */
export const ROOF_BEDS = Object.freeze({
  roof_1: Object.freeze({ label: 'Left bed', x: 171, y: 6, w: 502, h: 99 }),
  roof_2: Object.freeze({ label: 'Right bed', x: 747, y: 6, w: 406, h: 98 }),
});

/** What may lie on one. Soil is the home's own drawing, and is not kept. */
export const ROOF_COVERS = Object.freeze({ meadow: 'Meadow', boards: 'Boards', cobbles: 'Cobbles' });
export const ROOF_SOIL = 'soil';

export const ROOF_BED_TEXT = Object.freeze({
  tab: 'Roof beds',
  strip: 'What covers the roof beds',
  note: 'Free. Your gardens and trees stay where they are.',
  tip: (cover, bed) => `${cover} on the ${bed.toLowerCase()}`,
  done: (cover, bed) => `You put ${cover.toLowerCase()} on the ${bed.toLowerCase()} of your roof.`,
  bare: (bed) => `You went back to soil on the ${bed.toLowerCase()} of your roof.`,
});

/** The covers a home keeps: { roof_1?, roof_2? }, or null (every bed its soil, or a home with none). */
export function cleanRoofBeds(layout, beds) {
  if (layout !== ROOF_BED_LAYOUT || !beds || typeof beds !== 'object') return null;
  const out = {};
  for (const bed of Object.keys(ROOF_BEDS)) if (Object.hasOwn(beds, bed) && typeof beds[bed] === 'string' && Object.hasOwn(ROOF_COVERS, beds[bed])) out[bed] = beds[bed];
  return Object.keys(out).length ? out : null;
}

/** Put a cover (or soil) on a bed of a home's room. True when it changed. */
export function setRoofBed(decor, bed, cover) {
  if (decor?.layout !== ROOF_BED_LAYOUT || !Object.hasOwn(ROOF_BEDS, bed) || (cover !== ROOF_SOIL && !Object.hasOwn(ROOF_COVERS, cover))) return false;
  if ((decor.roofBeds?.[bed] || ROOF_SOIL) === cover) return false;
  const next = cleanRoofBeds(decor.layout, { ...decor.roofBeds, [bed]: cover });
  if (next) decor.roofBeds = next;
  else delete decor.roofBeds;
  return true;
}

/** A home's file (or its street) with the covers drawn over its beds; the same one with none. */
export function withRoofBeds(file, beds) {
  const kept = cleanRoofBeds(file?.home?.layout, beds);
  if (!kept) return file;
  const over = (d) => (d.sprite !== BED_DECO ? [d] : [d, ...Object.entries(kept).map(([bed, cover]) => {
    const at = ROOF_BEDS[bed];
    return { sprite: `roof_bed_${bed}`, src: `${ROOF_BED_ART}${cover}_${bed}@3x.webp`, x: d.x - d.w / 2 + at.x + at.w / 2, y: d.y - d.h + at.y + at.h, w: at.w, h: at.h, z: d.z, r: 0 };
  })]);
  return { ...file, layers: file.layers.map((l) => (l.decos?.some((d) => d.sprite === BED_DECO) ? { ...l, decos: l.decos.flatMap(over) } : l)) };
}

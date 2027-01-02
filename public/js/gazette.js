/**
 * The Groddle Gazette (ours; Austin 2026-12-06: "the random paper to actually acquire a treehouse and also
 * the random place to look for the location of the random paper"; inventions: treehouse-gazette). Glitch sold
 * houses through its Realty pages and had no paper; this is the remake's own. PURE (no DOM, no engine).
 *
 * - Each Groddle day (four real hours, js/treehouse-listing.js listingDay) one copy of the day's Gazette lies
 *   on one street of Groddle Forest, Groddle Meadow or Groddle Heights, the same spot for everyone in a world
 *   (the seed: "groddle-online" online, "groddle-solo" solo, as the listing): GAZETTE_SPOTS[fnv(seed +
 *   "|gazette|" + day) % length]. Each player may pick up one copy a day; it stays for the others.
 * - A copy is the day it was printed (its pack tag). Read it: the treehouse listing, every lot for sale and those
 *   sold today (Austin 2026-12-07: no daily limit, every free lot is for sale). Any copy reads the same, whatever
 *   day it was printed (Austin 2026-12-07: "The paper is still good for treehouse purpose, even on a different
 *   day"); the pack still names an earlier day's an old one.
 * - Recycle (Austin 2026-12-07, idea I383; ours: Glitch's papers had only pick up, give, drop, read and write
 *   on, its one recycle on Gift Boxes) takes a copy out of the pack for nothing; today's asks first.
 * - Buying a treehouse needs a copy in the pack, any day's (features/treehouse-feature.js buyWhy 'paper'); a
 *   settled purchase uses up one copy, the oldest (Austin 2026-12-07; gazette-feature gazetteUseForPurchase). Without one the lot says which region today's copy blew into (the place to look), never
 *   the street. Recycle asks first while you hold no treehouse (the copy is your way to buy one).
 *
 * Art: Tiny Speck's note_hint item icon (glitch-items misc/note/note_hint, CC0), in the pack and on the ground.
 */

import { LISTING_SEEDS, fnv1a, listingDay } from './treehouse-listing.js?v=34ac8358';
import { TREEHOUSE_QUARTERS, TREEHOUSE_TEXT, treehouseLotName, treehouseQuarterOf } from './treehouse.js?v=9294dde3';
import { closedRoadText } from './home-quarter-road.js?v=f1255842';

export const GAZETTE_CLASS = 'groddle_gazette';

/** Tiny Speck's note_hint icon (CC0): 47 x 37 px, a 3x copy for the ground. */
export const GAZETTE_ART = Object.freeze({ icon: 'assets/sprites/icons/note_hint.webp', hires: 'assets/sprites/icons/note_hint@3x.webp', w: 47, h: 37 });

export const GAZETTE_ITEM = Object.freeze({
  classTsid: GAZETTE_CLASS,
  label: 'Groddle Gazette',
  namePlural: 'Groddle Gazettes',
  desc: 'The Groddle Gazette: the treehouses for sale in Groddle Forest and Bortola. Any copy lets you buy one, and buying uses it up. A copy blows onto a different street every Groddle day.',
  baseCost: 0,
  stackMax: 1,
  sellable: false,
  donatable: false,
  icon: GAZETTE_ART.icon,
});

/** The regions a copy can blow into (the hubs of GAZETTE_SPOTS). */
export const GAZETTE_HUBS = Object.freeze({ 56: 'Groddle Forest', 58: 'Groddle Meadow', 64: 'Groddle Heights' });

/**
 * Where a copy can lie: [street tsid, world x, world y (the floor there), hub id]. Measured once from the
 * streets' walk lines (the lowest line at a point a quarter to three quarters along each street, by
 * fnv(tsid)) over every street of the three hubs on the signpost graph, less the indoor ones (subway
 * stations, machine rooms, towers, villas, quarters, halls, the treehouses themselves) and the deep ones.
 * tests/gazette.test.js checks each still stands on its street's floor.
 */
export const GAZETTE_SPOTS = Object.freeze([
  ["GCR10157DMK1L0G",180,-43,56], ["GCR10199TPJ1DA3",-840,-80,64], ["GCR101SU5VL1P09",-900,-40,56],
  ["GCR101UN0NJ1QPQ",360,-65,56], ["GCR103T98QJ1SC9",60,-96,64], ["GCR103UREMK11MT",1020,-25,56],
  ["GCR10B6U5NJ1VMA",-720,-52,58], ["GCR10H9E3QJ1E2P",1440,-202,64], ["GCR10K0NLRK1GKE",1500,-111,58],
  ["GCR10K3BPJK1U6F",-1440,-79,58], ["GCR10K63BQL14PE",0,-44,64], ["GCR10M2FUJK177P",-240,-32,58],
  ["GCR10NQRPKJ16H6",-660,-51,56], ["GCR10S7GVKJ1ABI",-120,-100,56], ["GCR10U5VHMK112O",-300,-110,58],
  ["GCR111KI08O1HLB",-1440,-90,58], ["GCR113VN08O1116",-1440,-98,58], ["GCR117DK18O11FF",-1020,-87,58],
  ["GCR11CD34KK1AN1",420,-47,58], ["GCR11DNA3EL10TD",1020,-86,58], ["GCR11EIB3EL15ID",-840,-21,58],
  ["GCR11JA67NJ15N3",720,-45,58], ["GCR11SBEGQL13D9",360,-71,56], ["GCR12NU45AM12BB",240,-78,64],
  ["GCR12SD8J4K1PCV",-330,-49,64], ["GCR131F8U1K1PF9",420,-102,64], ["GCR1356LOEM1NUI",760,50,56],
  ["GCR13CE52PK1L81",-1320,-38,56], ["GCR13JCI5MK1EF4",360,-60,56], ["GCR13KDF9MK1QJK",60,-36,56],
  ["GCR13L1JQEM1OSG",-180,-62,64], ["GCR13M5UQEM15TA",-240,-180,56], ["GCR13NMUQEM1A2R",-780,-54,56],
  ["GCR13O9VQEM1M3P",-720,-136,56], ["GCR13R31REM1A4S",-180,-193,58], ["GCR13VM1REM1GHI",1380,-41,58],
  ["GCR14062REM1QIR",960,-76,58], ["GCR143M18PK1774",-180,-16,56], ["GCR144H8APK1OJS",420,-88,58],
  ["GCR1460502K1790",-1260,-269,64], ["GCR14K7RQBK119B",-80,-35,58], ["GCR14T7ECHM18G8",-150,-156,64],
  ["GCR1516SFHM122V",15,-105,64], ["GCR15ST40FM1M1I",-378,-257,56], ["GCR167RSRSL1VPP",-120,-138,64],
  ["GCR168ITRSL1498",1260,-121,64], ["GCR169AURSL1G9O",420,-200,64], ["GCR169OSLQL13JR",-680,-52,58],
  ["GCR16AUURSL1KTM",-240,-137,64], ["GCR16BA1SSL1P7K",-1440,-35,64], ["GCR16VUKOQL18DU",-160,-45,64],
  ["GCR17BAC6OL11L8",1000,-40,58], ["GCR195Q63RK143M",360,-79,56], ["GCR1985LIRK12N4",180,-106,58],
  ["GCR199KIJRK1I2B",1320,-103,58], ["GCR1IDDEB2M17RC",-920,-51,56], ["GCR1OU9H34K19OE",-45,-32,64],
  ["GCR1UERKPIN1G7N",-1320,-26,56], ["GCR1UJAMSIN1D0G",-1020,-133,58], ["GCR202JSVIN1STL",-600,-103,58],
  ["GCR3MQK9NPJ191K",440,-136,64], ["GCR7C1EG6LL1197",900,-138,58], ["GCR7KJGL6LL1SSO",-1320,-53,56],
  ["GCRHITPKONL1T7J",-760,49,56], ["GCRHJHOFQNL1PHP",520,-35,64], ["GCRHSGTEION115H",-800,-58,58],
  ["GCRO4M7LH5L1QOO",-780,-114,58], ["GCRTTKP69DO1MG0",-1020,-167,56], ["GCRVT5V0BDO1HLF",-900,-50,58],
  ["GLI1BQA9PUH16A0",1440,-50,56], ["GLI23D3LDHD1FQA",840,-98,56], ["GLI23FELDHD1O3C",900,-78,56],
  ["GLI23Q4NDHD11EK",-1320,-427,56], ["GLI23TBNDHD19F2",-600,-212,56], ["GLI23UJNDHD1A4V",60,-166,56],
  ["GLI2HHRC84F1TJ6",-600,-37,56], ["GLI2HVHUM4F16B0",780,-133,56], ["GLI2V0UN7RD1T2J",-300,-84,56],
  ["GLI2V30ECRD1GAU",-1380,-79,56], ["GLI3272LOTD1B1F",720,-116,56], ["GLI32G3NUTD100I",1200,-45,58],
  ["GLI32HBOUTD1GQV",1380,-258,58], ["GLI32IDPUTD1F2R",0,-100,58], ["GLI32J0SVTD114U",-1440,-280,58],
  ["GLI32KHF0UD1AOK",-600,-214,58], ["GLI32N0F1UD114O",180,-66,58], ["GLI334UG2UD1IKQ",720,-62,58],
  ["GLI33CQJ3UD1G5J",-720,-60,58], ["GLI3ABTPR2J1SH9",780,-134,64], ["GLI4HC7IO2E1U31",1260,-72,56],
  ["GLICFILAMTI11QV",325,-112,56], ["GLID3PL336E1RN1",-60,-177,58], ["GLIERMJ93DE1H25",-840,-62,58],
  ["GLIF37ASJFE1AVQ",-720,-35,56], ["GLIF3AQTOFE19OR",180,-31,56], ["GLIF6R3R9GE1GQB",720,-78,56],
  ["GLIFIG7BP8G1MU9",-1200,-112,58],
].map((s) => Object.freeze(s)));

/** The Groddle day now (the listing's). */
export const gazetteDay = (ms = Date.now()) => listingDay(ms);

/** Where day D's copy lies in this world: { tsid, x, y, hub, hubName }. PURE. */
export function gazetteSpot(day, seed = LISTING_SEEDS.solo) {
  const [tsid, x, y, hub] = GAZETTE_SPOTS[fnv1a(`${seed}|gazette|${day}`) % GAZETTE_SPOTS.length];
  return { tsid, x, y, hub, hubName: GAZETTE_HUBS[hub] || '' };
}

/** A copy's day from its pack tag ('' or junk: null). */
export function gazetteTagDay(tag) {
  const d = Number(tag);
  return Number.isInteger(d) && d >= 0 && String(tag) === String(d) ? d : null;
}

/** The pack has a copy of this day's paper among these tags. PURE. */
export const hasTodaysGazette = (tags, day) => (tags || []).some((t) => gazetteTagDay(t) === day);

export const GAZETTE_TEXT = Object.freeze({
  pickVerb: 'pick up',
  pickTip: 'Pick up today\'s Groddle Gazette',
  readVerb: 'read',
  readTip: 'Read the treehouse listings',
  recycleVerb: 'recycle',
  recycleTip: 'Recycle this copy (nothing comes back for it)',
  usedUp: 'Your Groddle Gazette went with the paperwork.',
  recycled: 'You recycled an old Groddle Gazette.',
  recycledToday: 'You recycled today\'s Groddle Gazette.',
  recycleTitle: 'Recycle this Groddle Gazette?',
  recycleAsk: 'Buying a treehouse takes a copy of the Groddle Gazette, and you can only pick up one a day. Recycle it anyway?',
  recycleYes: 'Recycle it',
  recycleNo: 'Keep it',
  spotLabel: 'Groddle Gazette',
  spotSub: 'Today\'s paper, blown here by the wind',
  picked: (street) => `You picked up today's Groddle Gazette${street ? ` on ${street}` : ''}.`,
  already: 'You already have today\'s Groddle Gazette. One copy a day each.',
  kicker: 'Groddle Gazette',
  title: 'Treehouses for sale',
  // Lane treeq + Vuos Bosca: every open treehouse quarter, Doon Way's first; names each open quarter's hub.
  leadLine: (quarters = TREEHOUSE_QUARTERS) => {
    const hubs = [...new Set(quarters.map((q) => q.hubName).filter(Boolean))];
    const where = hubs.length > 1
      ? `Treehouse quarters in ${hubs.join(', ').replace(/, ([^,]+)$/, ' and $1')}`
      : `${hubs[0] || 'Groddle Forest'}'s treehouse quarters`;
    return `${where}, past the signposts on ${quarters.map((q) => q.parentLabel).join(', ').replace(/, ([^,]+)$/, ' and $1')}. Every treehouse nobody holds is for sale.`;
  },
  // A block open to walk round before it sells (its `soon`, js/treehouse.js; Austin 2027-01-01).
  soonLine: (block) => `${block.label}: coming soon. You can look around, but none there is for sale yet.`,
  lotLine: (lot, sold, street = null) => `${treehouseLotName(lot, street)}: ${sold ? 'sold' : 'for sale'}`,
  noLots: 'Every treehouse has an owner right now.',
  checking: 'Checking with the realty office...',
  howLine: 'Bring this copy to a lot with a For Sale board to buy it. The copy goes with the paperwork.',
  needPaper: (hubName) => `Buying a treehouse takes a Groddle Gazette. Today's copy blew somewhere into ${hubName || 'the Groddle region'}.`,
  cardTip: (hubName) => `Tip: treehouses here are bought with a Groddle Gazette. Today's copy lies somewhere in ${hubName || 'the Groddle region'}.`,
});

/**
 * A copy's page as text: { title, body } for js/note-view.js. listing: the treehouse listing now ({ listed, sold },
 * js/treehouse-listing.js) or null while it is asked for. Every copy reads alike, whatever day it was printed
 * (Austin 2026-12-07), so `day`, `today` and `now` are kept for callers and unused. `closed`: quarters closed now
 * (js/home-quarter-road.js closedHomeQuarters). PURE.
 */
export function gazettePage({ listing = null, closed = [] } = {}) {
  // Austin 2026-12-09: a quarter whose parent street is still a street project (js/home-quarter-road.js closedHomeQuarters) is
  // not named as a way in, its lots are not printed, and the page says its road is not open yet.
  const shut = new Set((closed || []).map((q) => q?.id));
  const open = TREEHOUSE_QUARTERS.filter((q) => !shut.has(q.id));
  const lines = [GAZETTE_TEXT.leadLine(open)];
  for (const q of TREEHOUSE_QUARTERS) if (shut.has(q.id)) lines.push(closedRoadText(q));
  for (const q of open) for (const b of q.blocks) if (b.soon) lines.push(GAZETTE_TEXT.soonLine(b));
  if (!listing) lines.push('', GAZETTE_TEXT.checking);
  else {
    // Lane treeq: quarter by quarter (Doon Way's first), then by lot.
    const order = (r) => { const q = treehouseQuarterOf(r.street); return q ? TREEHOUSE_QUARTERS.indexOf(q) : TREEHOUSE_QUARTERS.length; };
    const rows = [...(listing.listed || []).map((r) => ({ ...r, sold: false })), ...(listing.sold || []).map((r) => ({ ...r, sold: true }))].filter((r) => !shut.has(treehouseQuarterOf(r.street)?.id)).sort((a, b) => order(a) - order(b) || a.lot - b.lot);
    lines.push('', ...(rows.length ? rows.map((r) => GAZETTE_TEXT.lotLine(r.lot, r.sold, r.street)) : [GAZETTE_TEXT.noLots]));
  }
  lines.push('', GAZETTE_TEXT.howLine);
  return { title: GAZETTE_TEXT.title, body: lines.join('\n') };
}

/**
 * The Quarter: a shared street of player house lots (register G1186, Austin 2026-11-23: option A
 * of research/coverage/neighbourhoods-2026-11-23.md). Pure rules and the street builder (no Pixi,
 * no DOM); tools/build-rebuilt-rooms.mjs writes the street JSON and the QUARTER signpost on the
 * parent street, features/quarter-feature.js draws the lots, and the claims are the site's
 * (groddle-afternoon-site src/Quarter.php) and the realtime server's (quarter.go).
 *
 * What survives of Glitch's quarters (GameServerJS, CC0):
 * - groups/quarter.js: a quarter is a grid of block streets off one parent street. A block is
 *   named "<Name> Quarter, <x><y>00 block" (generate_label 444-460) and its houses
 *   "<x><y>## <Name> Quarter" (generate_pol_label 462-476), ## the lot's number on the template.
 * - locations/quarter.js create_pols_from_markers 91: each lot_marker on the block's template
 *   becomes a numbered house; its signposts all lead back to the quarter's exit
 *   (get_exit_position 63-84).
 * - The parent street's QUARTER signpost: glitch-client SignpostView.as render 211-238 (the
 *   signpost_quarter_arm board, 85 tall and at least 150 wide, with the quarter's name and the
 *   signpost_quarter_grid on it), QuarterInfo.as (style, label, rows, cols).
 * - locations/inc_pols.js pols_canBuy 15-63 (one house per player: has_other) and
 *   players/inc_houses.js houses_familiar_no_owner 318-361 (the familiar's "This location is for
 *   sale!" at a house with no owner).
 * - The lot numbers: a block of ten numbered x5 (Koita Clutter Quarter, 3300 block, houses 3305
 *   to 3395: reference video zOpNCk8f-fs).
 *
 * What does not survive: every live quarter street (they were made at run time and deleted in
 * 2012) and 54 of the 55 templates. So each of Marylpole Mount Quarter's blocks is laid on one of the twelve archived meadow lot
 * streets of hub 28 Old Groddle Forest (tinyspeck/glitch-locations, CC0): its sky, hills, trees and
 * ground as they are, its meadow house decos as the lots' For Sale houses, in its own order. The
 * 1100 block is Whipping Cross Crossing (GLI11TJJ7871GF3), the 1200 block Herring Bone Hatch
 * (GLI12LNGM871KU0): of the other eleven, the floor that sits flattest under ten lots 565 px
 * apart with nothing raised over it (four are too short; Lapulapu Caverns, Chadwick Mews, Pants
 * Place and both Maharlikas have ledges over the floor; Curlingwood and Chad Gallows tilt more)
 * (QUARTER_BLOCKS).
 * The lots are spaced 565 px apart, room for a player's house (G796, js/home-house.js, up to 562 px
 * wide), which lots showed until #775.
 *
 * Mien Evoke Quarter's block (Bortola) has no such street to lay it on: it is composed from Mien
 * Evoke's own art made flat (composeBlockBase; inventions: bortola-quarter-block).
 * Isalan Interval Quarter's block (Alakol) likewise, from Isalan Interval's own art, with Tiny Speck's
 * five Alakol house decos (pol_ext_alakol) where the Glitchen wiki's picture of the block stands them
 * (inventions: alakol-quarter-block).
 *
 * The remake's own (inventions: shared-quarter-lots):
 * - Marylpole Mount Quarter, 1100 and 1200 blocks: Marylpole Mount (Groddle Meadow) had a quarter
 *   (a player's snap of its 3400 block), so the remake's quarter hangs off the same street; the
 *   blocks are the grid's (1,1) and (1,2), and its QUARTER signpost offers both (the grid of
 *   LocationSelectorDialog.as showQuarters, as a menu of blocks).
 * - The home street's quarter arm: the owner's lot on the top row of their signpost, pointing
 *   right, opposite Back to Ur (inventions: home-quarter-arm).
 * - A claimed lot leads to its owner's home street through the visit (G328): no second house, no
 *   interior. Its picture is its owner's one house style, the one on their home street (Austin
 *   2026-12-05): one of Glitch's ten, or the lot's own house deco without its For Sale sign (#775; quarter.js
 *   create_pols_from_markers 91-113) when they picked it in Customize your house. One lot (and one apartment) per player, and giving one up puts it
 *   back on sale.
 * - Prices (Austin 2026-11-30, research/plans/housing-prices-2026-11-30.md, "Go with your
 *   recommendations"): a lot costs currants as Glitch's houses did (pols_canBuy 15-63 no_money,
 *   pols_buyHouse 65-95), each quarter at its closest template's price in inc_data_pols_prod.js
 *   (QUARTERS `pol`, written into each block's street JSON as `quarter.price`, the one place the game
 *   and the site read it), and selling it back pays 80% of what was paid (pols_sellHouse 126-158,
 *   factor 0.8). Lots claimed while they were free stay free (paid 0, nothing back); the home street
 *   and house stay free, as Glitch 2012's (homestreet_ticket_dispenser.js base_cost 0). Ours, not
 *   Glitch's: no Your Papers (pols_canBuy no_papers; G208 dropped papers for the free home street).
 * - Mien Evoke Quarter, 1100 block (Austin 2026-11-28: players asked for a place in Bortola): its
 *   QUARTER signpost on Mien Evoke, the same claim rules.
 * - One of each kind (Austin 2026-11-30): a player holds at most one Quarter lot across every block
 *   of every quarter and one apartment across every floor (pols_canBuy has_other, one location in
 *   all in Glitch, judged per kind: homeKind), first come first served. Both quarters have an 1100
 *   block, so a lot is its street and its number.
 * - Solo: your own lot and the For Sale houses, no made-up neighbours.
 */

import { cleanRoomNo } from './home-rooms.js?v=6bb87bd6';
import { homeKindRow, isRoomOf } from './home-kinds.js?v=c82a73fb';
import { TOWERS, towerFloorDoorSpots } from './tower-floors.js?v=f3c6975a';
import { DOOR_PLATES, doorPlateDigits } from './door-plate-art.js?v=65132bed';
import { doorSaleArt } from './door-sign-art.js?v=e9759562';
import { ALAKOL_HOUSES, MEADOW_HOUSES, QUARTER_HOUSES, lotHouseName, SNOW_HOUSE_PICKS, snowHouseSprite } from './lot-houses.js?v=7cf712c4';
import { BOG_QUARTERS } from './bog-quarters.js?v=8857e634';
import { WINTER_QUARTERS } from './winter-block.js?v=7a9b0ce0';
import { QUARTER_LOT_HOUSES } from './quarter-lot-houses.js?v=225f037f';
import {
  BOG_APARTMENT_BUILDINGS,
  BOTTLETREE_APARTMENT_DOOR,
} from './bog-apartments.js?v=1f5b2a60';

/**
 * Apartments (Austin 2026-11-29, his four picks; a third tower 2026-12-30): three of the five abandoned towers (js/tower-floors.js,
 * G144) reopen as apartment quarters, one entry each in QUARTERS with style 'apartment'. What Glitch had:
 * - groups/quarter.js 450-487: an apartment quarter's blocks are a tower's floors, labelled
 *   "<Name>, floor <y>" (generate_label) and their homes "<y>## <Name>" (generate_pol_label), ## the
 *   home's number on the template (generate_pol_floor adds y00). The lift's quarter group
 *   (tower.quarter) is that quarter.
 * - The live hall (apartment_8units): the 2011 picture of Louise Pasture Villa's floor 1
 *   (research/community-2026-11-22/glitchen/images/Louise_Pasture_Villa.jpg, reference only) shows
 *   its eight doors numbered 110, 120, 130, 140 | 160, 170, 180, 190, the lift taking slot 150, each
 *   number painted on the door's upper panel (the deco's showNumber, DoorView.as 233-235) and a For
 *   Sale plaque on every unsold door (its `sign`, 228-232). So the 8-unit template's markers were 10..90
 *   by tens, the lift's left out (APARTMENT_SLOTS), and floor 2's fourth door is 240. A 2011 player
 *   card's "201 Froughtful Villa Apartments" is the same rule on a template whose markers ran 01..
 *   (research/wayback/raw/blog-images/player_info_1306935526.png).
 * - locations/inc_pols.js pols_canBuy 31-35 (has_other): one home, a house or an apartment.
 * - location.js is_apartment_lobby 4124: the lobby is hidden on the map (the floors are noMap here).
 * - What is lost: every apartment interior's geometry and the hall templates (the interior's art is
 *   not: js/apartment.js, Austin 2026-11-30).
 * The remake's own (inventions: tower-apartments): an apartment's door opens the apartment itself
 * (js/apartment.js; it led to its owner's home street until 2026-11-30, pick 1); Apartment 1's price
 * since 2026-11-30 (was free, pick 2); one home across quarters and apartments together (pick 4) until
 * 2026-11-30, when Austin ruled one of each: a Quarter lot and an apartment (homeKind). Glitch's: every reopened floor
 * is the live hall itself, clean, its eight doors at their bays (tower-floors.js apartmentTowerLayout,
 * Austin 2026-11-29), whatever its 2012 panorama shows. Opening another tower is one more
 * apartmentQuarter({ id, tower }) line and node tools/build-tower-floors.mjs, then the realtime
 * server's tools/build-realtime-quarters.mjs.
 */

/** The apartment door (Tiny Speck's door_asset_apartment_pol, bldg_int_apt.swf and groddle1.swf, CC0), drawn this size (its stage, 140 x 195, at the hall doors' 190 tall). */
export const APARTMENT_DOOR = Object.freeze({ sprite: 'door_asset_apartment_pol', w: 137, h: 190 });
/** Its SWF stage (tools/deco-pipeline/recovered.json), the space door-plates' digits are laid out in. */
const APARTMENT_DOOR_STAGE = Object.freeze({ w: 140.2, h: 195 });
/**
 * The Coming Soon note on a door of a floor kept for something new: Tiny Speck's jethimadh_tower_sign_comingsoon
 * (412 x 258, CC0; Jethimadh's tower streets draw it 206 x 129), a little narrower than the door, its middle on
 * the For Sale plaque's, under the number plate (door stage x 70.2 + dx, its foot `bottom` stage px down from the door's top).
 */
const SOON_NOTE = Object.freeze({ sprite: 'jethimadh_tower_sign_comingsoon', w: 104, h: 65, dx: 1, bottom: 170 });

/**
 * What a home costs (Austin 2026-11-30: Glitch's own prices), each quarter's closest pol type in
 * GameServerJS inc_data_pols_prod.js pol_types (its uid, label and cost; tests/housing-prices.test.js
 * reads the file and checks each):
 * - A Groddle quarter's lot: "GF Quarter LHang 01" .. "Ground 03" (gf01..gf09, Groddle Forest Quarter)
 *   and "GH 01".."04" (Groddle Heights) are the pol types named for a quarter in Groddle, every one
 *   4,000. Marylpole Mount Quarter is in Groddle Meadow, laid on an Old Groddle Forest lot street; its
 *   own groddle_meadow quarter templates are lost with their lots, so the Groddle quarter price stands.
 * - Mien Evoke Quarter (Bortola): Bortola's six quarter templates (bortola_meadow_01..04,
 *   bortola_forest_01..02) are lost with their lots and no pol type is named for Bortola, so the
 *   closest priced quarter lot is the same Groddle quarter lot, 4,000.
 * - An apartment: "Apartment 1" (apt01), door_asset_apartment_pol, the very door the floors draw, in
 *   the apartment_8units quarter template the halls follow: 1,500.
 */
export const QUARTER_POL = Object.freeze({ uid: 'gf01', label: 'GF Quarter LHang 01', price: 4000 });
/** A Bottletree home's (js/bog-quarters.js): one of the two middle sizes Shimla Mirch's quarters sold, at what a Quarter lot costs (Austin 2026-12-29: the same rules and price). */
export const BOTTLETREE_HOME_POL = Object.freeze({ uid: 'sm_medium_01', label: 'SM Medium 01', cost: 5000, price: QUARTER_POL.price });
/**
 * A snow home's (js/winter-block.js): Glitch's snowy houses were its Aranna ones, 5,000 to 10,000; ours are
 * all one size, with twice the floor of a Medium Alakol (120,000), and any of four looks. The price is a Medium's
 * (Austin 2026-12-31: "these are a bit more remote and niche. Let's lower price to 120k").
 */
export const SNOW_HOME_POL = Object.freeze({ uid: 'ara_l1', label: 'Aranna Large 01', cost: 10000, price: 120000 });
export const APARTMENT_POL = Object.freeze({ uid: 'apt01', label: 'Apartment 1', price: 1500 });

/** pols_sellHouse 126-158: selling back pays Math.floor(cost * 0.8); 4/5 in whole numbers, so no float rounding. */
export const SELL_BACK = 0.8;
/** A Quarter lot has no row in js/home-kinds.js (it has no inside of its own), so its share stands here. */
const LOT_SELL_BACK = Object.freeze([4, 5]);

/** The share of what was paid that giving up a home of `kind` ('lot' or a kind of js/home-kinds.js) returns, [top, bottom], or null. PURE. */
export const sellBackShare = (kind = 'lot') => (kind === 'lot' ? LOT_SELL_BACK : homeKindRow(kind)?.sellBack || null);

/** What selling a home of `kind` that cost `paid` brings back; 0 for a kind nobody sells. PURE. */
export function sellBack(paid, kind = 'lot') {
  const share = sellBackShare(kind);
  const p = Math.max(0, Math.floor(Number(paid) || 0));
  return share ? Math.floor((p * share[0]) / share[1]) : 0;
}

/** The share in words: "80%", "half". PURE. */
export function sellBackWords(kind = 'lot') {
  const share = sellBackShare(kind);
  if (!share) return '';
  return share[0] * 2 === share[1] ? 'half' : `${Math.round((share[0] * 100) / share[1])}%`;
}

/** A price in words: "4,000". */
export const currantsText = (n) => Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('en-US');

/**
 * What a lot costs, from its block's street JSON (the one place it lives): the lot's own `price`
 * where it has one, else the block's `quarter.price`; 0 for a street that names none.
 */
export function lotPrice(street, lot) {
  const q = street?.quarter;
  const spot = (q?.lots || []).find((l) => l.lot === lot);
  const p = spot && Number.isInteger(spot.price) ? spot.price : q?.price;
  return Number.isInteger(p) && p >= 0 ? p : 0;
}

/** The 8-unit hall's door markers (the ## of y##), left to right: tens, the lift's 50 left out (Louise Pasture Villa's picture). */
export const APARTMENT_SLOTS = Object.freeze([10, 20, 30, 40, 60, 70, 80, 90]);

/**
 * An apartment quarter: a tower of js/tower-floors.js TOWERS reopened, every floor a block (x 1, y the
 * floor) whose homes are its eight doors, left to right (`nums`, the ## of y##: APARTMENT_SLOTS).
 * `soon`: floors kept for something new (Austin 2026-12-12: Sabudana Drama Towers' floor 1, a coffee shop
 * to come). Such a floor's block carries `soon: true` and keeps its eight doors and numbers, but none is
 * for sale: its street JSON's `quarter.soon` (apartmentQuarterField), the server's data/quarters.json and
 * the site's claim all read that one flag, and the game sells it through judgeClaim's `closed`. Players
 * still ride the lift up and walk it.
 */
function apartmentQuarter({ id, tower, soon = [] }) {
  const t = TOWERS.find((x) => x.id === tower);
  if (!t) throw new Error(`no tower ${tower}`);
  return Object.freeze({
    id,
    name: t.label,
    style: 'apartment',
    tower: t.id,
    parent: t.lobby,
    parentLabel: t.label,
    hubId: t.hub.hubId,
    hubName: t.hub.hubName,
    had: `${t.label} was an apartment tower (its lobby lift's quarter ${t.quarter})`,
    pol: APARTMENT_POL,
    blocks: Object.freeze(t.floors.map((f) => Object.freeze({
      tsid: f.tsid,
      quarter: id,
      x: 1,
      y: f.n,
      floor: f.source,
      nums: APARTMENT_SLOTS.slice(0, towerFloorDoorSpots({ ...f, tower: t }, { open: true }).length),
      ...(soon.includes(f.n) ? { soon: true } : {}),
    }))),
  });
}

/**
 * A quarter of Bottletree homes (js/bog-quarters.js, I875): an apartment quarter whose doors stand on a street (`outdoors`).
 * `single` as on a Bog Apartment building: Bottletree rooms behind each door, no lift and no lobby.
 */
const bogQuarter = (b) => Object.freeze({
  id: b.id,
  name: b.name,
  style: 'apartment',
  single: true,
  outdoors: true,
  tower: b.tower,
  parent: b.parent,
  parentLabel: b.parentLabel,
  parentSignX: b.parentSignX,
  hubId: b.hubId,
  hubName: b.hubName,
  had: b.had,
  pol: BOTTLETREE_HOME_POL,
  door: BOTTLETREE_APARTMENT_DOOR,
  blocks: Object.freeze(b.blocks.map((block) => Object.freeze({ tsid: block.tsid, quarter: b.id, x: block.x, y: block.y, nums: Object.freeze(block.homes.map((h) => h.num)), signX: block.signX, bog: block }))),
});

/**
 * A block of homes on a snowy street (js/winter-block.js, I1315): each a home of its own, as on the Alakol Estates, whose owner
 * picks which of the four winter houses it is (SNOW_HOUSE_PICKS). While it waits, the Coming soon sign stands on its parent street
 * (soonSignAt), as the Alakol Estates' did.
 */
const winterQuarter = (q) => Object.freeze({
  id: q.id,
  name: q.name,
  style: 'normal',
  kind: 'model',
  parent: q.parent,
  parentLabel: q.parentLabel,
  parentSignX: q.parentSignX,
  hubId: q.hubId,
  hubName: q.hubName,
  had: q.had,
  pol: SNOW_HOME_POL,
  blocks: Object.freeze(q.blocks.map((block) => Object.freeze({ tsid: block.tsid, quarter: q.id, x: block.x, y: block.y, nums: Object.freeze(block.lots.map(([num]) => num)), lotXs: Object.freeze(block.lots.map(([, x]) => x)), signX: block.signX, layout: block.layout, winter: block }))),
});

const ALAKOL_FLAT = Object.freeze({
  base: 'GCR137T2HK123RR',
  width: 6000,
  floorY: -100,
  cutX: 0,
  houseSet: 'alakol',
  drop: Object.freeze(['penaltybox_cell_background', 'penaltybox_platform_left', 'heights_bandaid_2', 'heights_mound_3', 'heights_topper_2', 'heights_topper_stone_1', 'heights_face_rock_2', 'tree_dead_1', 'tree_dead_2']),
  dropIn: Object.freeze({ middleplus: Object.freeze(['heights_mound_2', 'heights_mound_3', 'heights_bandaid_1', 'heights_bandaid_2', 'crosssection_heights_underside', 'groddle_shadow_spot_1']) }),
  ground: Object.freeze([]),
  band: Object.freeze([]),
});

/**
 * The quarters (G1186; Marylpole Mount Quarter 2026-11-23, its 1200 block 2026-11-27, Mien Evoke
 * Quarter in Bortola 2026-11-28). One entry per quarter: its id (the tsid's letters), its name and
 * style (groups/quarter.js init), the parent street its QUARTER signpost stands on (tsid, name, hub)
 * and that signpost's world x, and its blocks. A block: a remake tsid (no quarter street survives),
 * the grid cell (groups/quarter.js: x the column, y the row, as generate_label writes
 * "<x><y>00 block"), what it is laid on (`template`: an archived lot street, its CC0 geometry and
 * decos; or `compose`: a street of the quarter's own region made flat, composeBlockBase), the first
 * lot's foot and the block's signpost back to the parent (world x). The next block or quarter is
 * one more entry here and `node tools/build-rebuilt-rooms.mjs` (then the realtime server's
 * tools/build-realtime-quarters.mjs): the street, its lots, the QUARTER signpost and its grid, the
 * claims on the server and the site all follow from this list. Nothing opens a block by itself when
 * one fills (Austin: blocks open by hand).
 * Marylpole Mount Quarter (Groddle Meadow):
 * - 1100: Whipping Cross Crossing (GLI11TJJ7871GF3), one flat floor at y -84.
 * - 1200: Herring Bone Hatch (GLI12LNGM871KU0), 8000 px of one rolling floor from end to end; the
 *   lots start where the ten tilt least (at most 20 px across a house's middle 360 px). Its nine
 *   meadow houses, the first again for the tenth.
 * Mien Evoke Quarter (Bortola, hub 75): players asked for a place in Bortola. Bortola had six quarter
 * templates (inc_data_pols_prod.js), all lost; snaps name Vuos Bosca Quarter (a house's cave
 * interior, 5229) and Mien Evoke Quarter (a whole-street picture on the Glitch Forever wiki and its
 * 1400 block: a row of meadow houses on flat grass under Bortola's pines and teal sky). So the quarter
 * hangs off Mien Evoke, and its block is Mien Evoke's own look made flat (composeBlockBase):
 * - 1100: Mien Evoke's sky, hills, pines, filters and ground decos, the raised mounds left out and
 *   the rest set on one flat floor, widened to 6000 px by repeating a stretch of each layer; ten
 *   meadow house decos as the For Sale houses (the wiki's 1400 block shows the same meadow houses).
 * Isalan Interval Quarter (Alakol, hub 76; Austin 2026-12-04, I208: players asked for Alakol, where they
 * lived). Alakol's three quarter templates (alakol_01..03) are lost; players' houses name quarters off
 * Isalan Interval (4422), Jadraan Fix (5491), Stora Rede (4479) and Ojan Repine (5208), and the Glitchen
 * wiki keeps a picture of a whole Isalan Interval Quarter block: seven white Alakol houses in a row on a
 * flat terrace, a signpost and mailbox between the third and the fourth. So:
 * - 1100: Isalan Interval's sky, layers, filters and decos, 6000 px as it is, the cave at its left end, the
 *   rock face at its right end and its fallen logs left out, the rest on one flat floor at y -100; seven
 *   lots where the picture's houses stand, numbered by that place along the block in hundredths (`nums`,
 *   `lotXs`: 08, 22, 79 and 91 are attested), each the picture's Alakol house (ALAKOL_HOUSES).
 * - 1200 (Austin 2026-12-07: "Let's open a second block for Isalan Interval Quarter."): a clone of the 1100
 *   block's composition, as Glitch's blocks were clones of their quarter's templates (groups/quarter.js
 *   add_street 170-183 sets any template on any block, so two blocks may share one): the same Isalan Interval
 *   art with the same pieces left out, 6000 px as it is, seven lots as the 1100 block has (Austin
 *   2026-12-07: "Isalan's 1200 block: add 7 more lots"; his 12-04 call, seven lots a block) of all five Alakol
 *   houses, numbered by their place along it as the 1100's are. Its signpost between the third and fourth
 *   house, as the 1100 block's, leads back to Isalan Interval and to the 1100 block, and the 1100 block's signpost gains an arm to
 *   here (`links`: the other blocks its signpost has an arm to; locations/quarter.js set_quarter_signposts
 *   58-87 made every signpost on a block a quarter signpost, the way to its other blocks).
 * - 1300 (Austin 2026-12-08: "Yes I'd like another block added to Isalan Interval Quarter for the next release
 *   (7 new properties)."): the 1100 block's composition once more, laid as the 1200 block is (seven lots 756 px
 *   apart, its signpost between the third and the fourth house), in another order of the five Alakol houses.
 *   Every block's signpost has an arm to each of the quarter's other blocks, as set_quarter_signposts made
 *   every one a quarter signpost; the 1100 and 1200 blocks' lots and posts stay where they stand.
 */
export const QUARTERS = Object.freeze([
  Object.freeze({
    id: 'MM',
    name: 'Marylpole Mount Quarter',
    style: 'normal',
    parent: 'GLI32HBOUTD1GQV',
    parentLabel: 'Marylpole Mount',
    hubId: '58',
    hubName: 'Groddle Meadow',
    had: "Marylpole Mount had a quarter (a player's snap of its 3400 block)",
    pol: QUARTER_POL,
    // On Marylpole Mount's flat left end, clear of signpost_2 at -2865.
    parentSignX: -2300,
    blocks: Object.freeze([
      // Each block's signpost has an arm to the others (#1917), as the Isalan blocks' do (set_quarter_signposts).
      Object.freeze({ tsid: 'GQRMM1100BLOCK1', quarter: 'MM', x: 1, y: 1, template: 'GLI11TJJ7871GF3', lotX0: -2400, signX: -2750, links: Object.freeze(['GQRMM1200BLOCK1', 'GQRMM1300BLOCK1']) }),
      Object.freeze({ tsid: 'GQRMM1200BLOCK1', quarter: 'MM', x: 1, y: 2, template: 'GLI12LNGM871KU0', lotX0: -2970, signX: -3680, links: Object.freeze(['GQRMM1100BLOCK1', 'GQRMM1300BLOCK1']) }),
      // 1300 block (Austin 2026-12-28): ten more starter lots on Whipping Cross Crossing's flat template.
      Object.freeze({ tsid: 'GQRMM1300BLOCK1', quarter: 'MM', x: 1, y: 3, template: 'GLI11TJJ7871GF3', lotX0: -2400, signX: -2750, links: Object.freeze(['GQRMM1100BLOCK1', 'GQRMM1200BLOCK1']) }),
    ]),
  }),
  Object.freeze({
    id: 'ME',
    name: 'Mien Evoke Quarter',
    style: 'normal',
    parent: 'GHVLCNLR783251B',
    parentLabel: 'Mien Evoke',
    hubId: '75',
    hubName: 'Bortola',
    had: "Mien Evoke had a quarter (the Glitch Forever wiki's picture of the whole street and a player's snap of its 1400 block)",
    pol: QUARTER_POL,
    // On Mien Evoke's open right half (its floor -122 to -130 from 1400 to 1700, nothing raised over it).
    parentSignX: 1500,
    blocks: Object.freeze([
      Object.freeze({
        tsid: 'GQRME1100BLOCK1',
        quarter: 'ME',
        x: 1,
        y: 1,
        compose: Object.freeze({
          base: 'GHVLCNLR783251B',
          width: 6000,
          floorY: -120,
          // The stretch repeated to widen each layer ends here (base world x; a layer's own x in proportion).
          cutX: 1600,
          // Mien Evoke's raised dirt mounds and their mossy tops (the platforms over its floor) and the low hills.
          drop: Object.freeze(['mound_dirt_3', 'mound_dirt_4', 'ground_forest_terrain_plat_01', 'ground_forest_terrain_plat_02', 'ground_forest_terrain_plattop_02', 'heights_mound_3']),
          // Its ground band, laid again end to end along the flat floor: [sprite, foot below the floor, z], as
          // Mien Evoke lays them where its floor is flat (x 160 and 1260: the horizon 15 px under the floor,
          // the two dirt strips 39 and 91, the cross-section 188). The base's own band pieces are left out.
          ground: Object.freeze([['dirt_horizon', 15, 7], ['dirt_platform_long', 91, 8], ['dirt_platform_long', 39, 9], ['dirt_crosssection_long', 188, 54], ['dirt_crosssection_long_curvy', 188, 55]]),
          band: Object.freeze(['dirt_horizon', 'dirt_platform_long', 'dirt_mound_1', 'dirt_crosssection_long', 'dirt_crosssection_long_curvy', 'dirt_crosssection_short_1', 'dirt_crosssection_short_3']),
          // Ten of Tiny Speck's fifteen meadow house decos (pol_ext_meadow, CC0), small, medium and large mixed as on the wiki's picture.
          houses: Object.freeze(['door_asset_house_medium_04', 'door_asset_house_small_05', 'door_asset_house_large_02', 'door_asset_house_small_02', 'door_asset_house_medium_01', 'door_asset_house_large_03', 'door_asset_house_small_04', 'door_asset_house_medium_03', 'door_asset_house_small_01', 'door_asset_house_large_05']),
        }),
        lotX0: -2400,
        signX: -2750,
        links: Object.freeze(['GQRME1200BLOCK1']),
      }),
      // 1200 block (Austin 2026-12-28): ten more Bortola lots, composed like 1100 in a fresh meadow house order.
      Object.freeze({
        tsid: 'GQRME1200BLOCK1',
        quarter: 'ME',
        x: 1,
        y: 2,
        compose: Object.freeze({
          base: 'GHVLCNLR783251B',
          width: 6000,
          floorY: -120,
          cutX: 1600,
          drop: Object.freeze(['mound_dirt_3', 'mound_dirt_4', 'ground_forest_terrain_plat_01', 'ground_forest_terrain_plat_02', 'ground_forest_terrain_plattop_02', 'heights_mound_3']),
          ground: Object.freeze([['dirt_horizon', 15, 7], ['dirt_platform_long', 91, 8], ['dirt_platform_long', 39, 9], ['dirt_crosssection_long', 188, 54], ['dirt_crosssection_long_curvy', 188, 55]]),
          band: Object.freeze(['dirt_horizon', 'dirt_platform_long', 'dirt_mound_1', 'dirt_crosssection_long', 'dirt_crosssection_long_curvy', 'dirt_crosssection_short_1', 'dirt_crosssection_short_3']),
          houses: Object.freeze(['door_asset_house_small_03', 'door_asset_house_large_01', 'door_asset_house_medium_02', 'door_asset_house_small_01', 'door_asset_house_large_04', 'door_asset_house_medium_05', 'door_asset_house_small_05', 'door_asset_house_medium_04', 'door_asset_house_large_02', 'door_asset_house_small_02']),
        }),
        lotX0: -2400,
        signX: -2750,
        links: Object.freeze(['GQRME1100BLOCK1']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'II',
    name: 'Isalan Interval Quarter',
    style: 'normal',
    parent: 'GCR137T2HK123RR',
    parentLabel: 'Isalan Interval',
    hubId: '76',
    hubName: 'Alakol',
    had: "Isalan Interval had a quarter (the Glitchen wiki's picture of the whole block, a player's house 4422 and a snap on Isalan Interval of \"my old housing quarters\")",
    pol: QUARTER_POL,
    // On Isalan Interval's flat middle (its floor -99 to -102 from -803 to -407, nothing raised over it), clear of its three signposts.
    parentSignX: -600,
    blocks: Object.freeze([
      Object.freeze({
        tsid: 'GQRII1100BLOCK1',
        quarter: 'II',
        x: 1,
        y: 1,
        // The wiki's picture (720 x 120 of a 6000 px street, as Isalan Interval's own): seven houses whose
        // middles stand 8, 22, 34, 51, 64, 80 and 93 hundredths along it, and the attested Alakol house
        // numbers 4422, 4479, 5208 and 5491 (## 08, 22, 79, 91): ## is the house's place along the block.
        nums: Object.freeze([8, 22, 34, 51, 64, 79, 91]),
        lotXs: Object.freeze([-2520, -1680, -960, 60, 840, 1740, 2460]),
        compose: Object.freeze({
          base: 'GCR137T2HK123RR',
          width: 6000,
          floorY: -100,
          cutX: 0,
          houseSet: 'alakol',
          // The cave at its left end (its penalty-box rock, cliff and ledge, whose platforms are not kept),
          // the rock face at its right end and the fallen logs where house 34 stands: the picture shows houses end to end.
          drop: Object.freeze(['penaltybox_cell_background', 'penaltybox_platform_left', 'heights_bandaid_2', 'heights_mound_3', 'heights_topper_2', 'heights_topper_stone_1', 'heights_face_rock_2', 'tree_dead_1', 'tree_dead_2']),
          // The cave's front pieces in the layer before the middleground.
          dropIn: Object.freeze({ middleplus: Object.freeze(['heights_mound_2', 'heights_mound_3', 'heights_bandaid_1', 'heights_bandaid_2', 'crosssection_heights_underside', 'groddle_shadow_spot_1']) }),
          ground: Object.freeze([]),
          band: Object.freeze([]),
          // The picture's houses, left to right: Tiny Speck's Alakol house decos (pol_ext_alakol, CC0).
          houses: Object.freeze(['door_asset_alakol_1', 'door_asset_alakol_4', 'door_asset_alakol_3', 'door_asset_alakol_2', 'door_asset_alakol_5', 'door_asset_alakol_1', 'door_asset_alakol_5']),
        }),
        // The picture's signpost, between the third house and the fourth (43 hundredths along).
        signX: -444,
        // An arm on it to the 1200 block (2026-12-07), 1300 block (2026-12-08) and 1400 block (2026-12-28).
        links: Object.freeze(['GQRII1200BLOCK1', 'GQRII1300BLOCK1', 'GQRII1400BLOCK1', 'GQRII1500BLOCK1']),
      }),
      Object.freeze({
        tsid: 'GQRII1200BLOCK1',
        quarter: 'II',
        x: 1,
        y: 2,
        // Seven lots as the 1100 block has (Austin 2026-12-07), 756 px apart (1008 across the signpost between
        // the third and the fourth, as the 1100 block's stands), numbered by their place along the block in
        // hundredths as the 1100 block's are.
        nums: Object.freeze([10, 23, 35, 52, 65, 77, 90]),
        lotXs: Object.freeze([-2394, -1638, -882, 126, 882, 1638, 2394]),
        compose: Object.freeze({
          base: 'GCR137T2HK123RR',
          width: 6000,
          floorY: -100,
          cutX: 0,
          houseSet: 'alakol',
          drop: Object.freeze(['penaltybox_cell_background', 'penaltybox_platform_left', 'heights_bandaid_2', 'heights_mound_3', 'heights_topper_2', 'heights_topper_stone_1', 'heights_face_rock_2', 'tree_dead_1', 'tree_dead_2']),
          dropIn: Object.freeze({ middleplus: Object.freeze(['heights_mound_2', 'heights_mound_3', 'heights_bandaid_1', 'heights_bandaid_2', 'crosssection_heights_underside', 'groddle_shadow_spot_1']) }),
          ground: Object.freeze([]),
          band: Object.freeze([]),
          // All five of Tiny Speck's Alakol houses, two of them twice, in another order than the 1100 block's,
          // the large one never beside itself.
          houses: Object.freeze(['door_asset_alakol_3', 'door_asset_alakol_1', 'door_asset_alakol_4', 'door_asset_alakol_2', 'door_asset_alakol_5', 'door_asset_alakol_1', 'door_asset_alakol_4']),
        }),
        // Its signpost between the third house and the fourth, as the 1100 block's: back to Isalan Interval,
        // and an arm to the 1100 block (and since 2026-12-08 the 1300 block).
        signX: -378,
        links: Object.freeze(['GQRII1100BLOCK1', 'GQRII1300BLOCK1', 'GQRII1400BLOCK1', 'GQRII1500BLOCK1']),
      }),
      Object.freeze({
        tsid: 'GQRII1300BLOCK1',
        quarter: 'II',
        x: 1,
        y: 3,
        // Seven more lots (Austin 2026-12-08: "7 new properties"), laid as the 1200 block's: 756 px apart, 1008
        // across the signpost between the third and the fourth, numbered by their place along the block in hundredths.
        nums: Object.freeze([10, 23, 35, 52, 65, 77, 90]),
        lotXs: Object.freeze([-2394, -1638, -882, 126, 882, 1638, 2394]),
        compose: Object.freeze({
          base: 'GCR137T2HK123RR',
          width: 6000,
          floorY: -100,
          cutX: 0,
          houseSet: 'alakol',
          drop: Object.freeze(['penaltybox_cell_background', 'penaltybox_platform_left', 'heights_bandaid_2', 'heights_mound_3', 'heights_topper_2', 'heights_topper_stone_1', 'heights_face_rock_2', 'tree_dead_1', 'tree_dead_2']),
          dropIn: Object.freeze({ middleplus: Object.freeze(['heights_mound_2', 'heights_mound_3', 'heights_bandaid_1', 'heights_bandaid_2', 'crosssection_heights_underside', 'groddle_shadow_spot_1']) }),
          ground: Object.freeze([]),
          band: Object.freeze([]),
          // All five Alakol houses, two of them twice, in an order neither the 1100 nor the 1200 block has,
          // the large one never beside itself.
          houses: Object.freeze(['door_asset_alakol_2', 'door_asset_alakol_5', 'door_asset_alakol_1', 'door_asset_alakol_3', 'door_asset_alakol_4', 'door_asset_alakol_1', 'door_asset_alakol_3']),
        }),
        // Its signpost between the third house and the fourth, as the other blocks': back to Isalan Interval,
        // and an arm to each of the other Isalan blocks.
        signX: -378,
        links: Object.freeze(['GQRII1100BLOCK1', 'GQRII1200BLOCK1', 'GQRII1400BLOCK1', 'GQRII1500BLOCK1']),
      }),
      Object.freeze({
        tsid: 'GQRII1400BLOCK1',
        quarter: 'II',
        x: 1,
        y: 4,
        // Seven more Alakol lots (Austin 2026-12-28), laid as the 1200 and 1300 blocks are.
        nums: Object.freeze([10, 23, 35, 52, 65, 77, 90]),
        lotXs: Object.freeze([-2394, -1638, -882, 126, 882, 1638, 2394]),
        compose: Object.freeze({
          ...ALAKOL_FLAT,
          houses: Object.freeze(['door_asset_alakol_4', 'door_asset_alakol_2', 'door_asset_alakol_1', 'door_asset_alakol_5', 'door_asset_alakol_3', 'door_asset_alakol_2', 'door_asset_alakol_1']),
        }),
        signX: -378,
        links: Object.freeze(['GQRII1100BLOCK1', 'GQRII1200BLOCK1', 'GQRII1300BLOCK1', 'GQRII1500BLOCK1']),
      }),
      Object.freeze({
        tsid: 'GQRII1500BLOCK1',
        quarter: 'II',
        x: 1,
        y: 5,
        // Seven more (Austin 2026-12-30), laid as the 1200 to 1400 blocks are, in an order none of them has.
        nums: Object.freeze([10, 23, 35, 52, 65, 77, 90]),
        lotXs: Object.freeze([-2394, -1638, -882, 126, 882, 1638, 2394]),
        compose: Object.freeze({
          ...ALAKOL_FLAT,
          houses: Object.freeze(['door_asset_alakol_3', 'door_asset_alakol_1', 'door_asset_alakol_5', 'door_asset_alakol_2', 'door_asset_alakol_4', 'door_asset_alakol_3', 'door_asset_alakol_5']),
        }),
        signX: -378,
        links: Object.freeze(['GQRII1100BLOCK1', 'GQRII1200BLOCK1', 'GQRII1300BLOCK1', 'GQRII1400BLOCK1']),
      }),
    ]),
  }),
  // Alakol Estates (Austin 2026-12-28: open for sale, 4 large at 200,000 and 7 medium at 120,000; as many again 2026-12-29).
  Object.freeze({
    id: 'AM',
    name: 'Alakol Estates',
    style: 'normal',
    kind: 'model',
    parent: 'GCR241CP4Q129I1',
    parentLabel: 'Torpan Cleft',
    hubId: '76',
    hubName: 'Alakol',
    had: 'Glitch sold the houses of its Alakol home templates in Alakol\'s quarters (inc_data_pols_prod.js al_l1 to al_m3)',
    homes: 'Model Houses',
    // On Torpan Cleft's lower floor (y -126), between the Wood Tree at 2285 and signpost_1 at 2850 (Austin 2026-12-27: at 2300 the tree stood in front of it).
    parentSignX: 2475,
    blocks: Object.freeze([
      Object.freeze({
        tsid: 'GQRAM1100BLOCK1',
        quarter: 'AM',
        x: 1,
        y: 1,
        layout: 'alakol-large',
        pol: Object.freeze({ uid: 'al_l1', label: 'Alakol Large 01', cost: 50000, price: 200000 }),
        nums: Object.freeze([16, 38, 62, 84]),
        lotXs: Object.freeze([-2050, -700, 700, 2050]),
        compose: Object.freeze({ ...ALAKOL_FLAT, houses: Object.freeze(['door_asset_alakol_1', 'door_asset_alakol_4', 'door_asset_alakol_1', 'door_asset_alakol_4']) }),
      }),
      // Four more large ones (Austin 2026-12-29), laid as the 1100 block's with the two houses the other way round.
      Object.freeze({
        tsid: 'GQRAM1200BLOCK1',
        quarter: 'AM',
        x: 1,
        y: 2,
        layout: 'alakol-large',
        pol: Object.freeze({ uid: 'al_l1', label: 'Alakol Large 01', cost: 50000, price: 200000 }),
        nums: Object.freeze([16, 38, 62, 84]),
        lotXs: Object.freeze([-2050, -700, 700, 2050]),
        compose: Object.freeze({ ...ALAKOL_FLAT, houses: Object.freeze(['door_asset_alakol_4', 'door_asset_alakol_1', 'door_asset_alakol_4', 'door_asset_alakol_1']) }),
      }),
      Object.freeze({
        tsid: 'GQRAM2100BLOCK1',
        quarter: 'AM',
        x: 2,
        y: 1,
        layout: 'alakol-medium',
        pol: Object.freeze({ uid: 'al_m1', label: 'Alakol Medium 01', cost: 30000, price: 120000 }),
        nums: Object.freeze([12, 25, 37, 50, 63, 75, 88]),
        lotXs: Object.freeze([-2300, -1530, -765, 0, 765, 1530, 2300]),
        compose: Object.freeze({ ...ALAKOL_FLAT, houses: Object.freeze(['door_asset_alakol_2', 'door_asset_alakol_3', 'door_asset_alakol_5', 'door_asset_alakol_2', 'door_asset_alakol_3', 'door_asset_alakol_5', 'door_asset_alakol_2']) }),
      }),
      // Seven more medium ones (Austin 2026-12-29), laid as the 2100 block's with its houses in another order.
      Object.freeze({
        tsid: 'GQRAM2200BLOCK1',
        quarter: 'AM',
        x: 2,
        y: 2,
        layout: 'alakol-medium',
        pol: Object.freeze({ uid: 'al_m1', label: 'Alakol Medium 01', cost: 30000, price: 120000 }),
        nums: Object.freeze([12, 25, 37, 50, 63, 75, 88]),
        lotXs: Object.freeze([-2300, -1530, -765, 0, 765, 1530, 2300]),
        compose: Object.freeze({ ...ALAKOL_FLAT, houses: Object.freeze(['door_asset_alakol_3', 'door_asset_alakol_5', 'door_asset_alakol_2', 'door_asset_alakol_3', 'door_asset_alakol_5', 'door_asset_alakol_2', 'door_asset_alakol_3']) }),
      }),
    ]),
  }),
  // Apartments (Austin 2026-11-29): Sabudana Drama Towers (Aranna, four floors) and Gregarious Towers
  // (Groddle Meadow, three floors and since 2026-12-31 a fourth of ours, entered from Gregarious Grange and Louise Pasture Villa). Hauki Seeks Manor and
  // Hakusan Heaps Towers stay abandoned.
  // Austin 2026-12-12: Sabudana's floor 1 is kept for a coffee shop, so it shows Coming soon (nobody ever bought there).
  apartmentQuarter({ id: 'SD', tower: 'sabudana', soon: [1] }),
  apartmentQuarter({ id: 'GT', tower: 'gregarious' }),
  // Egret Taun Towers (Besara, three floors; Austin 2026-12-30: one more tower). Outside it stays the 2012 ruin, as Sabudana Drama's does.
  apartmentQuarter({ id: 'ET', tower: 'egret' }),
  // Bog Apartments (Austin 2026-12-15 #1324/#1328; expanded 2026-12-21 to Chakra Phool, Jethimadh and Kalavana):
  // single-street hollow Bottletree buildings built from Tiny Speck's archived SM Apartment 01 template (GCR18H2DTFS17FB),
  // each entered from its parent street's Bottletree balcony.
  ...BOG_APARTMENT_BUILDINGS.map((b) => Object.freeze({
    id: b.id,
    name: b.name,
    style: 'apartment',
    single: true,
    tower: b.tower,
    parent: b.parent,
    parentLabel: b.parentLabel,
    hubId: b.hubId,
    hubName: b.hubName,
    had: b.had,
    pol: APARTMENT_POL,
    door: BOTTLETREE_APARTMENT_DOOR,
    blocks: Object.freeze([
      Object.freeze({
        tsid: b.tsid,
        quarter: b.id,
        x: 1,
        y: 1,
        template: 'GCR18H2DTFS17FB',
        spots: b.spots,
      }),
    ]),
  })),
  ...BOG_QUARTERS.filter((b) => b.open).map(bogQuarter),
  ...WINTER_QUARTERS.filter((q) => q.open).map(winterQuarter),
]);

/**
 * The one switch for everything that opens on the day the Alakol Estates do (Austin 2026-12-26): the signposts at
 * the ends of the older quarters' blocks (quarterEnds), the two Alakol model homes as a row (js/model-home.js) and
 * their two arms off Torpan Cleft's signpost. While it is false every built street is as it was. To open: set it true,
 * move the entry of WAITING_QUARTERS to the end of QUARTERS' street quarters, and run the builders
 * (tools/model-home/readme.md, "After adding one").
 */
export const QUARTER_ENDS_OPEN = true;

/**
 * Quarters that are ready and not open (own-a-model-home). Nothing that lists streets reads this: no index row, sign,
 * map, server or site data names them. Only a look-up by street or by id finds one (blockOf, quarterById), so a page given
 * their streets (tools/waiting-streets.mjs) runs them. An entry is a QUARTERS entry, with:
 *   kind    'model' (js/home-kinds.js): each lot is a home of its own to live in, never the front of a home street
 *   homes   the row of model homes its sign leads to first (js/model-home.js `row`): what the arm says
 *   blocks  each with its own `pol` and `layout` (the empty home behind its doors, assets/home-interiors/<layout>.json).
 *           Column 1 holds the large homes and column 2 the medium ones, so a later 1200 is x 1, y 2, and goes between
 *           the 1100 and the 2100 on the signs by itself (blockOrder)
 *
 * Alakol Estates (ours; Austin 2026-12-26: "Let's do 4X the price of Glitch"): Glitch's Alakol houses were pol types
 * of their own (inc_data_pols_prod.js al_l1, al_l2: 50,000, template LIFE3C0NLA32547; al_m1 to al_m3: 30,000, template
 * LIFE42L6PA32MUJ). The streets are composed as Isalan Interval Quarter's blocks are, and a lot's number is its house's
 * place along the block in hundredths, as there. The large street has the two houses Glitch sold as Alakol Large, the
 * medium one its three Alakol Mediums.
 */
export const WAITING_QUARTERS = Object.freeze([...BOG_QUARTERS.filter((b) => !b.open).map(bogQuarter), ...WINTER_QUARTERS.filter((q) => !q.open).map(winterQuarter)]);

/** Every block of every quarter, in the list's order (the server and site name none). */
export const QUARTER_BLOCKS = Object.freeze(QUARTERS.flatMap((q) => q.blocks));
const WAITING_BLOCKS = Object.freeze(WAITING_QUARTERS.flatMap((q) => q.blocks));

/**
 * The sign that says a waiting quarter is on its way (Austin 2026-12-27: "ship them closed. Maybe says 'coming soon'"):
 * on its parent street, where its QUARTER signpost will stand, with its name and no way in. `at`: the parent, as built
 * (its file holds none of this, unless the quarter's model homes are open already: then its signpost stands there with them
 * on it, soonSignpost, and only the note is wanted, `posted`). Null on every other street, and once the quarter is open. Never for a quarter of Bottletree
 * homes (Austin 2026-12-29: "keep in development only"): players are told nothing of it.
 */
export function soonSignAt(at) {
  const tsid = String(at?.tsid || '').slice(1);
  const q = tsid ? WAITING_QUARTERS.find((w) => !w.outdoors && w.parent.slice(1) === tsid) : null;
  const post = q && at.signposts?.find((s) => s.quarter);
  // Where a development site has laid the street (tools/waiting-streets.mjs), its signpost leads there: nothing is on its way.
  const y = q && (!post || post.quarter.soon) ? groundYAt(at.platforms, q.parentSignX) : null;
  return y == null ? null : { name: q.name, x: q.parentSignX, y, ...(post ? { posted: true } : {}) };
}

/** A quarter by its id, or null (one that waits too). */
export function quarterById(id) {
  return QUARTERS.find((q) => q.id === id) || WAITING_QUARTERS.find((q) => q.id === id) || null;
}

/** The quarter a block belongs to. */
export function quarterOfBlock(block) {
  return quarterById(block?.quarter) || null;
}

/** groups/quarter.js init: a quarter's name and style; its grid holds every block it has. */
export function quarterGrid(q = QUARTERS[0]) {
  return Object.freeze({
    name: q.name,
    style: q.style,
    cols: Math.max(...q.blocks.map((b) => b.x)),
    rows: Math.max(...q.blocks.map((b) => b.y)),
    block: Object.freeze({ x: q.blocks[0].x, y: q.blocks[0].y }),
  });
}

/** The first quarter, Marylpole Mount's, as the one-quarter code named it. */
export const QUARTER = quarterGrid(QUARTERS[0]);
/** The parent street of the first quarter: Marylpole Mount, Groddle Meadow. */
export const QUARTER_PARENT_TSID = QUARTERS[0].parent;

/** The first block (1100), as the one-block code named it. */
export const QUARTER_TSID = QUARTER_BLOCKS[0].tsid;
/** The archived lot street the first block is laid on. */
export const QUARTER_TEMPLATE_TSID = QUARTER_BLOCKS[0].template;

/** The template's lot numbers (##): ten, x5 as on Koita Clutter Quarter's 3300 block. */
export const QUARTER_LOT_NUMBERS = Object.freeze([5, 15, 25, 35, 45, 55, 65, 75, 85, 95]);

/** The first block's ground (Whipping Cross Crossing's one platform, y -84). */
export const QUARTER_GROUND_Y = -84;
/**
 * The first block's first lot and the step between lots: a house reaches at most 282 px either
 * side of its foot (the Shipwreck, home-house.js houseLot), so two never touch whichever way they face.
 */
export const QUARTER_LOT_X0 = QUARTER_BLOCKS[0].lotX0;
export const QUARTER_LOT_STEP = 565;
/** The first block's signpost back to Marylpole Mount (its left end, as the template's signpost_2). */
export const QUARTER_SIGN_X = QUARTER_BLOCKS[0].signX;
/** Marylpole Mount's QUARTER signpost (each quarter's is its parentSignX). */
export const QUARTER_PARENT_SIGN_X = QUARTERS[0].parentSignX;
export const QUARTER_PARENT_SIGN_ID = 'signpost_quarter';
export const QUARTER_BLOCK_SIGN_ID = 'signpost_quarter_exit';

/**
 * Glitch's words, and the remake's where Glitch had none.
 */
export const QUARTER_TEXT = Object.freeze({
  forSale: 'This location is for sale!', // inc_houses.js:336
  // inc_houses.js:344, the kind named: one Quarter lot and one apartment each (Austin 2026-11-30).
  hasOther: "This location is for sale. You already own a Quarter lot, which you'll need to sell before you can buy a new one.",
  hasModel: "This location is for sale. Your estate takes the place of a Quarter lot, so you'll need to sell it before you can buy this one.", // ours
  noMoney: (price) => `This location is for sale for ${currantsText(price)} currants (more than you have right now!)`, // inc_houses.js:348
  notEnough: 'Not enough currants!', // inc_pols.js:83 (pols_buyHouse; the site's refusal)
  noHome: 'You need a home street first.', // ours (groddle-afternoon-site Neighbours TEXT_NO_HOME)
  newxp: "You can't do that until you finish the tutorial.", // inc_houses.js admin_houses_visit 'newxp_us'
  taken: 'Someone else has just claimed that lot.', // ours
  none: "You don't have a lot in the Quarter.", // ours
  off: 'The Quarter can not be reached right now.', // ours
  busy: 'Wait a moment, the Quarter is still answering.', // ours
  claimed: (label, paid = 0, { room = 0 } = {}) => `${label} is yours!${paid > 0 ? ` You paid ${currantsText(paid)} currants.` : ''} ${room > 0 ? 'Go in at its door to furnish your new house.' : 'Its front leads to your home street.'}`, // ours
  released: (label, back = 0) => (back > 0 ? `You sold ${label} for ${currantsText(back)} currants. It is for sale again.` : `You gave up ${label}. It is for sale again.`), // ours
  owned: (name) => `Owned by ${name}`, // doors.js doorTooltip: "Owned by <owner_label>"
  claimVerb: 'Buy this lot', // ours (the familiar's choice was "Purchase location for N currants")
  claimTip: (price) => (price > 0 ? `Purchase location for ${currantsText(price)} currants` : 'This location is for sale!'), // inc_houses.js:339, 336
  // The buy's question (Glitch bought from the familiar's choice, inc_houses.js 333-356): ours, and its two answers.
  buyAsk: (price) => `Buy this lot for ${currantsText(price)} currants?`, // ours
  buyYes: 'Buy it', // ours
  buyNo: 'Just walk away', // inc_houses.js:353
  giveUpVerb: 'Give up this lot', // ours (a lot claimed free: nothing comes back)
  sellVerb: 'Sell this lot', // ours (Glitch's word, inc_houses.js:344)
  // What giving it up brings (pols_sellHouse, factor 0.8): ours.
  sellTip: (paid) => (paid > 0 ? `Sell it back for ${currantsText(sellBack(paid))} currants, ${sellBackWords()} of the ${currantsText(paid)} you paid.` : 'You got it free, so giving it up brings nothing back.'),
  sellAsk: (label, paid) => (paid > 0 ? `Sell ${label} back for ${currantsText(sellBack(paid))} currants?` : `Give up ${label}? You got it free, so nothing comes back.`),
  sellYes: (paid) => (paid > 0 ? 'Sell it' : 'Give it up'), // ours
  sellNo: 'Keep it', // ours
  homeVerb: 'Go to your home street', // ours
  // #1046: the owner's way to Customize your house from their lot (ours): one house style, here and at home.
  houseVerb: 'Change your house', // ours
  houseTip: 'Pick your house. It shows on this lot and on your home street.', // ours
  // The home street's quarter arm (ours): its verb and tip, the arm's words being the lot's label.
  armVerb: (label) => `Go to ${label}`, // ours
  armTip: (name, label) => `${name}'s lot, ${label}`, // ours
});

/**
 * An apartment's words where a lot's differ (ours; Glitch's own were "Purchase location for N
 * currants" and the familiar's lines, inc_houses.js 318-361, for both).
 */
export const APARTMENT_TEXT = Object.freeze({
  taken: 'Someone else has just claimed that apartment.', // ours
  hasOther: "This location is for sale. You already own an apartment, which you'll need to sell before you can buy a new one.", // inc_houses.js:344, the kind named
  none: "You don't have an apartment here.", // ours
  claimed: (label, paid = 0) => `${label} is yours!${paid > 0 ? ` You paid ${currantsText(paid)} currants.` : ''} Its door leads to your apartment.`, // ours (js/apartment.js)
  claimVerb: 'Buy this apartment', // ours
  buyAsk: (price) => `Buy this apartment for ${currantsText(price)} currants?`, // ours
  giveUpVerb: 'Give up this apartment', // ours
  sellVerb: 'Sell this apartment', // ours
  // #1024 (Austin 2026-12-05): a friend's house door leads to their apartment too (ours). `whose`: "Ada's", "Bess'".
  friendVerb: (whose) => `Go to ${whose} apartment`, // ours
  friendTip: (label) => `Travel to the door of ${label}`, // ours
  friendMark: (whose) => `${whose} apartment`, // ours: #1026, the tower mark over their door, as their Tower is named
});

/** A model home's words where a lot's differ (own-a-model-home; ours). It is the home itself, bought empty, and gives back half. */
export const MODEL_TEXT = Object.freeze({
  taken: 'Someone else has just claimed that home.',
  hasOther: "This location is for sale. You already own an estate, which you'll need to sell before you can buy a new one.",
  needSlot: "This location is for sale. You already have a house, so you'll need an extra abode slot before you can buy an estate.",
  none: "You don't have an estate here.",
  claimed: (label, paid = 0) => `${label} is yours!${paid > 0 ? ` You paid ${currantsText(paid)} currants.` : ''} Its door leads inside.`,
  claimVerb: 'Buy this home',
  claimTip: (price) => (price > 0 ? `Purchase location for ${currantsText(price)} currants. Its size is fixed, and selling it later gives you ${sellBackWords('model')} back.` : 'This location is for sale!'),
  buyAsk: (price, { size = '' } = {}) => [
    `Buy this ${size ? `${size} ` : ''}home for ${currantsText(price)} currants?`,
    "It stays the size you see: it can't be made bigger later, or swapped for another size. It's one more home, so it doesn't replace your house or your Quarter lot.",
    "It comes empty: every room and the yard are yours to fill. Its look can't be changed. It counts as a house and uses an extra abode slot.",
    `If you sell it, you get only ${sellBackWords('model')} back: ${currantsText(sellBack(price, 'model'))} currants.`,
  ].join('<br><br>'),
  giveUpVerb: 'Give up this home',
  sellVerb: 'Sell this home',
  sellTip: (paid) => (paid > 0 ? `Sell it back for ${currantsText(sellBack(paid, 'model'))} currants, ${sellBackWords('model')} of the ${currantsText(paid)} you paid.` : 'You got it free, so giving it up brings nothing back.'),
  sellAsk: (label, paid) => (paid > 0 ? `Sell ${label} back for ${currantsText(sellBack(paid, 'model'))} currants?` : `Give up ${label}? You got it free, so nothing comes back.`),
});

/** A snow home's words where a model home's differ (js/winter-block.js): it is no estate, and its owner picks which of four houses it is. */
export const SNOW_TEXT = Object.freeze({
  hasOther: "This location is for sale. You'll need an extra abode slot before you can buy it.",
  needSlot: "This location is for sale. You already have a house, so you'll need an extra abode slot before you can buy it.",
  none: "You don't have a home here.",
  buyAsk: (price) => [
    `Buy this home in the snow for ${currantsText(price)} currants?`,
    "It's one more home, so it doesn't replace your house or your Quarter lot. It counts as a house and uses an extra abode slot.",
    'It comes empty: a snowy yard, a great room, a loft and an ice cave to fill. It stands as the house you see, and you can change it for any of the four winter houses, free.',
    `If you sell it, you get only ${sellBackWords('model')} back: ${currantsText(sellBack(price, 'model'))} currants.`,
  ].join('<br><br>'),
  enterVerb: 'Enter your home',
  houseVerb: 'Change your house',
  houseTip: 'An igloo, a snow castle, a log cabin or a gingerbread house',
  houseTitle: 'Change your house',
  houseOwn: 'As you bought it',
  houseNote: 'A click changes your house on this street. It is free, and you can change it again any time.',
  houseGroup: 'Winter houses',
  houseChanged: (name) => `Your home here is now ${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}.`,
});

/**
 * The kinds the solo slice keeps one of (one of each per player, Austin 2026-11-30). homeKind: a street's kind of home,
 * 'apartment' on a floor, 'model' on a street of model homes, else 'lot'.
 */
export const HOME_KINDS = Object.freeze(['lot', 'apartment']);
export function homeKind(street) {
  return isApartmentStreet(street) ? 'apartment' : isModelStreet(street) ? 'model' : 'lot';
}

/** The abode slot a home of `kind` takes: a model home takes the Quarter lot's (js/home-kinds.js `slot`). '' for a kind that takes none. PURE. */
export const homeSlot = (kind) => (kind === 'lot' ? 'lot' : homeKindRow(kind)?.slot || '');

/** True on a street whose lots are model homes to live in (either tsid prefix). */
export function isModelStreet(tsid) {
  return quarterOfStreet(tsid)?.kind === 'model';
}

/** The empty home behind a model street's doors ('alakol-large': assets/home-interiors/<layout>.json), or ''. */
export const modelLayoutOf = (tsid) => (isModelStreet(tsid) ? blockOf(tsid).layout : '');

/** True on a street of snow homes (js/winter-block.js): model homes whose owner picks which of the four winter houses theirs is. */
export const isSnowStreet = (tsid) => Boolean(blockOf(tsid)?.winter);

/** PURE: the look an owner picked for a model home on `street`, as kept in `treeStyle` (SNOW_HOUSE_PICKS), or '' for the house it was sold as. */
export const pickedHouse = (street, style) => (isSnowStreet(street) && typeof style === 'string' && Object.hasOwn(SNOW_HOUSE_PICKS, style) ? style : '');

/** The house a model home stands as on its street: the one its owner picked, else its lot's own; '' for no such lot. */
export function modelHouseOf(street, lot, style = '') {
  const block = blockOf(street);
  const at = block && isModelStreet(street) ? blockLots(block).indexOf(Number(lot)) : -1;
  return at < 0 ? '' : snowHouseSprite(pickedHouse(street, style)) || block.compose?.houses?.[at] || block.winter?.lots[at]?.[2] || '';
}

/** PURE: how big the homes of a model street are, for the question before you buy: 'large', 'medium' or ''. */
export const modelSizeOf = (tsid) => /-(large|medium)$/.exec(modelLayoutOf(tsid))?.[1] || '';

/** True on an apartment floor (either tsid prefix). */
export function isApartmentStreet(tsid) {
  return quarterOfStreet(tsid)?.style === 'apartment';
}

/** True on a street whose apartments have their doors outside, on the street itself (js/bog-quarters.js; either tsid prefix). */
export function isOutdoorHomes(tsid) {
  return quarterOfStreet(tsid)?.outdoors === true;
}

/**
 * The apartment quarter a tower's lobby or floor belongs to (either tsid prefix), or null: the
 * lift's quarter group (its floors are its blocks, its lobby its parent).
 */
export function apartmentQuarterAt(tsid) {
  const s = String(tsid || '').slice(1);
  if (!s) return null;
  return QUARTERS.find((q) => q.style === 'apartment' && !q.outdoors && (q.parent.slice(1) === s || q.blocks.some((b) => b.tsid.slice(1) === s))) || null;
}

/**
 * A floor kept for something new (apartmentQuarter's `soon`; Austin 2026-12-12): its words (ours). The
 * door's tip and every refusal there, the door's subtitle and its one greyed verb, and the lift's note.
 */
export const SOON_TEXT = Object.freeze({
  refusal: 'This floor is not for sale. Something new is coming soon.', // ours
  // The brake on a street of lots or model homes (`soon` on its block): sales stop, and whoever lives there stays. Ours.
  street: 'Nothing on this street is for sale right now. Come back later.',
  subtitle: 'Coming soon', // ours
  verb: 'Coming soon', // ours
  lift: 'coming soon', // ours
});

/** True on a floor kept for something new (either tsid prefix): its block's `soon`. */
export function isSoonFloor(tsid) {
  return blockOf(tsid)?.soon === true;
}

/** The lift's note on a floor (ours): "3 for sale", "none for sale", "coming soon" on a floor kept for something new, or '' when not known. */
export function liftFloorNote(free, { soon = false } = {}) {
  if (soon) return SOON_TEXT.lift;
  if (!Number.isInteger(free) || free < 0) return '';
  return free ? `${free} for sale` : 'none for sale';
}

/** The words for a home on `street`: QUARTER_TEXT, with APARTMENT_TEXT's on an apartment floor and MODEL_TEXT's on a street of model homes. */
export function quarterTextFor(street) {
  return { lot: QUARTER_TEXT, apartment: { ...QUARTER_TEXT, ...APARTMENT_TEXT }, model: { ...QUARTER_TEXT, ...MODEL_TEXT, ...(isSnowStreet(street) ? SNOW_TEXT : {}) } }[homeKind(street)];
}

/**
 * PURE (W465, ours): what the Modern card says before you buy the home on `lot` of `street` (js/ui/dialog-card.js): the same facts as
 * the kind's buyAsk, which Classic shows whole, as a short line, a few facts and the price on the button.
 */
export function homeBuyCard({ street, lot, price = 0, have = 0, art = '' } = {}) {
  const kind = homeKind(street);
  const snow = isSnowStreet(street);
  const size = modelSizeOf(street);
  const house = snow ? lotHouseName(modelHouseOf(street, lot) || '').toLowerCase() : '';
  const back = { icon: 'back', text: `Sells back for ${sellBackWords(kind) === 'half' ? 'half: ' : ''}${currantsText(sellBack(price, kind))}` };
  const own = [{ icon: 'home', text: 'One more home, on top of yours' }, { icon: 'slot', text: 'Uses 1 extra abode slot' }];
  const said = snow
    ? { title: `Buy this ${house}?`, lead: 'It comes empty: a snowy yard, a great room, a loft and an ice cave to fill. Change it for any of the four winter houses, free.', facts: [...own, back] }
    : kind === 'model'
      ? { title: `Buy this ${size ? `${size} ` : ''}home?`, lead: 'It comes empty: every room and the yard are yours to fill. It keeps this size and this look for good.', facts: [...own, back] }
      : kind === 'apartment'
        ? { title: 'Buy this apartment?', lead: 'Its door will lead to your apartment.', facts: [back] }
        : { title: 'Buy this lot?', lead: 'Its front will lead to your home street.', facts: [back] };
  return { ...said, art, ...buyButton(price, have) };
}

/** PURE: the price on the yes, and what you have and keep under it. */
export function buyButton(price, have) {
  return { yes: `Buy for ${currantsText(price)}`, coin: true, foot: have >= price ? `You have ${currantsText(have)}. That leaves ${currantsText(have - price)}.` : '' };
}

const pad2 = (n) => String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0');

/** generate_label: "<Name> Quarter, <x><y>00 block"; an apartment quarter's "<Name>, floor <y>". */
export function blockLabel(name = QUARTER.name, x = QUARTER.block.x, y = QUARTER.block.y, style = 'normal') {
  return style === 'apartment' ? `${name}, floor ${y}` : `${name}, ${x}${y}00 block`;
}

/** generate_pol_floor + the template number: the number on the door (1105; an apartment's 204). */
export function lotNumber(num, x = QUARTER.block.x, y = QUARTER.block.y, style = 'normal') {
  return Number(style === 'apartment' ? `${y}${pad2(num)}` : `${x}${y}${pad2(num)}`);
}

/** generate_pol_label with ## filled: "1105 Marylpole Mount Quarter". */
export function lotLabel(lot, name = QUARTER.name) {
  return `${lot} ${name}`;
}

/** The first block's lot numbers on its doors: 1105 .. 1195. */
export const QUARTER_LOTS = Object.freeze(QUARTER_LOT_NUMBERS.map((n) => lotNumber(n)));

/** A block's lot numbers (1205 .. 1295 for the 1200 block; 210 .. 240, 260 .. 290 for an apartment floor 2; explicit spots for single-street Bog Apartments). */
export function blockLots(block) {
  if (Array.isArray(block?.spots)) return block.spots.map((s) => s.lot);
  const q = quarterOfBlock(block);
  const style = q && !q.outdoors ? q.style : 'normal'; // a door on a street is numbered as a lot is
  return (block.nums || QUARTER_LOT_NUMBERS).map((n) => lotNumber(n, block.x, block.y, style));
}

/**
 * Every lot number some block has, each once. Within a quarter no two blocks share one (<x><y>##,
 * x and y 1 to 9); two quarters do (both have an 1100 block, as Glitch's quarters all did), so a
 * lot is its street and its number (the site's key is the street and the lot).
 */
export const QUARTER_ALL_LOTS = Object.freeze([...new Set(QUARTER_BLOCKS.flatMap((b) => blockLots(b)))]);

/** A lot number some block has (or one of `lots`). */
export function isQuarterLot(lot, lots = QUARTER_ALL_LOTS) {
  return Number.isInteger(lot) && lots.includes(lot);
}

/**
 * Whether a street that waits is laid on this copy of the game: tools/waiting-streets.mjs --local lists its file in the
 * copy's js/data-versions.js, and the game's own list never has it. Off anywhere else, a server that sells it or not.
 */
export function streetLaidHere(tsid) {
  return Object.hasOwn(globalThis.GRODDLE_DATA_VERSIONS?.files || {}, `assets/streets/${tsid}.json`);
}

/** The block a street is (either tsid prefix), or null. The snowy block (js/winter-block.js) while it waits is one only where it is laid. */
export function blockOf(tsid) {
  const s = String(tsid || '');
  if (s.length < 2) return null;
  const is = (b) => b.tsid.slice(1) === s.slice(1);
  return QUARTER_BLOCKS.find(is) || WAITING_BLOCKS.find((b) => is(b) && (!b.winter || streetLaidHere(b.tsid))) || null;
}

/**
 * The block a lot is on: on `street` when it is given (null when that block has no such lot), else
 * the first block in the list with that number (Marylpole Mount's: what a lot with no street meant
 * before there were two quarters, as an old solo save holds it).
 */
export function blockOfLot(lot, street = null) {
  if (street != null) {
    const block = blockOf(street);
    return block && blockLots(block).includes(lot) ? block : null;
  }
  return QUARTER_BLOCKS.find((b) => blockLots(b).includes(lot)) || null;
}

/** True for any block's street under either tsid prefix. */
export function isQuarterTsid(tsid) {
  return blockOf(tsid) != null;
}

/** The quarter a block street is in (either tsid prefix), or null. */
export function quarterOfStreet(tsid) {
  return quarterOfBlock(blockOf(tsid));
}

/** A lot's name on its street: "1105 Mien Evoke Quarter" (generate_pol_label with ## filled). */
export function lotName(lot, street) {
  return lotLabel(lot, (quarterOfStreet(street) || QUARTERS[0]).name);
}

/**
 * The lots as the site or server lists them ({ lot, owner: { id, name } | null, house, style }),
 * as a Map lot -> { owner, house, style } of the claimed ones on this block. Rows for lots the
 * block does not have, or with no owner, are dropped.
 */
export function normalizeLots(rows, lots = QUARTER_ALL_LOTS) {
  const out = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const lot = Number(row?.lot);
    const id = Number(row?.owner?.id);
    if (!isQuarterLot(lot, lots) || !Number.isInteger(id) || id <= 0 || out.has(lot)) continue;
    // Austin 2026-12-01: an owner who hides their name comes with none and `hidden` (src/Quarter.php withoutName).
    const hidden = row.owner.hidden === true;
    const name = hidden ? '' : typeof row.owner.name === 'string' && row.owner.name ? row.owner.name.slice(0, 32) : 'Someone';
    const house = row.house && typeof row.house === 'object' && typeof row.house.chassis === 'string' ? row.house : null;
    const style = typeof row.style === 'string' ? row.style : 'meadow';
    // The Staff plaque (js/staff-plaque.js): the site marks an administrator's house, a hidden name or not.
    const owner = hidden ? { id, name, hidden } : { id, name };
    if (row.owner.staff === true) owner.staff = true;
    // R99: which of its owner's apartments it is (only the owner's page uses it; the site leaves out 0).
    const room = cleanRoomNo(row.room);
    out.set(lot, { owner, house, style, ...(room ? { room } : {}) });
  }
  return out;
}

/** The lot `me` holds, or 0. */
export function lotOf(lots, me) {
  for (const [lot, row] of lots || []) if (row?.owner?.id === me) return lot;
  return 0;
}

/** Every lot `me` holds on this block (I502: a player with bonus slots may hold multiple on one block). */
export function myLotsOnBlock(lots, me) {
  const out = [];
  for (const [lot, row] of lots || []) if (row?.owner?.id === me) out.push(lot);
  return out;
}

/** Base abode slots per kind (I502, simplified Austin 2026-12-27: 1 house + 1 apartment + 1 treehouse). */
export const ABODE_BASE_SLOTS = Object.freeze({ lot: 1, apartment: 1, treehouse: 1 });
export const ABODE_ALL_KINDS = Object.freeze(['lot', 'apartment', 'treehouse', 'model']);

/**
 * PURE (I502, simplified Austin 2026-12-27): mirrors src/Quarter.php slotSummary.
 * Three abode kinds: house (`lot` slot), apartment, and treehouse — everyone starts with 1 of each (3 base total).
 * Everyone already has 1 house (their home street, whether off-Quarter or placed on 1 Quarter lot). Each estate
 * (`model`) and each additional Quarter lot past the first adds another house and consumes 1 extra abode slot.
 */
export function abodeSlotSummary(holdings = [], bonusUnlocked = 0, unlockedTiers = null) {
  let room0Lots = 0;
  let extraLotRows = 0;
  let modelRows = 0;
  const counts = { lot: 0, apartment: 0, treehouse: 0 };
  for (const h of Array.isArray(holdings) ? holdings : []) {
    const kind = typeof h === 'string' ? h : String(h?.kind || 'lot');
    if (kind === 'lot') {
      if (typeof h === 'object' && h !== null && cleanRoomNo(h.room) > 0) extraLotRows += 1;
      else room0Lots += 1;
    } else if (kind === 'model') modelRows += 1;
    else if (kind === 'apartment' || kind === 'treehouse') counts[kind] += 1;
  }
  counts.lot = Math.max(1, room0Lots) + extraLotRows + modelRows;
  const bonus = Math.max(0, Math.floor(Number(bonusUnlocked) || 0));
  let bonusUsed = 0;
  for (const c of Object.values(counts)) if (c > 1) bonusUsed += c - 1;
  const bonusRemaining = Math.max(0, bonus - bonusUsed);
  const canClaim = {
    lot: room0Lots === 0 || bonusRemaining > 0,
    apartment: counts.apartment === 0 || bonusRemaining > 0,
    treehouse: counts.treehouse === 0 || bonusRemaining > 0,
    model: bonusRemaining > 0,
  };
  const tierSet = Array.isArray(unlockedTiers) ? new Set(unlockedTiers.map(Number)) : null;
  const tiers = [
    { tier: 1, id: 'abode_deed_1', slots: 1, price: 25000, quest: 'real_estate_deed_1', minLevel: 25, unlocked: tierSet ? tierSet.has(1) : bonus >= 1 },
    { tier: 2, id: 'abode_deed_2', slots: 2, price: 75000, quest: 'real_estate_deed_2', minLevel: 35, unlocked: tierSet ? tierSet.has(2) : bonus >= 3 },
  ];
  return {
    base: { ...ABODE_BASE_SLOTS },
    counts,
    totalHeld: counts.lot + counts.apartment + counts.treehouse,
    totalCapacity: 3 + bonus,
    bonusUnlocked: bonus,
    bonusUsed,
    bonusRemaining,
    canClaim,
    tiers,
  };
}

/** Normalize the site's `holdings` array (I502). */
export function normalizeHoldings(rows) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const r of rows) {
    const street = typeof r?.street === 'string' ? r.street : '';
    const lot = Number(r?.lot);
    // A site from before the kinds named none; a kind this page does not know is left out, never read as another.
    const kind = r?.kind == null ? homeKind(street) : r.kind;
    if (!street || !Number.isInteger(lot) || lot <= 0 || !ABODE_ALL_KINDS.includes(kind)) continue;
    // A model home's rooms are numbered from 1: one with no number is no home to go into.
    if (kind === 'model' && !isRoomOf(kind, r.room)) continue;
    out.push({
      street,
      lot,
      kind,
      paid: Math.max(0, Math.floor(Number(r?.paid) || 0)),
      homeHouse: kind === 'lot' && r?.homeHouse === true,
      showName: r?.showName !== false,
      name: typeof r?.name === 'string' ? r.name : '',
      // The look picked for it: a treehouse's style, a snow home's house (pickedHouse).
      treeStyle: kind === 'treehouse' && typeof r?.treeStyle === 'string' ? r.treeStyle : kind === 'model' ? pickedHouse(street, r?.treeStyle) : '',
      // R99 / #2071: which of your rooms of that kind is behind its door (js/homes.js); left out for the first (0).
      ...(cleanRoomNo(r?.room) ? { room: cleanRoomNo(r.room) } : {}),
    });
  }
  return out;
}

/** Normalize the site's `slots` payload (falling back to computing from holdings). */
export function normalizeSlots(raw, holdings = []) {
  if (!raw || typeof raw !== 'object') return abodeSlotSummary(holdings, 0);
  const tiers = Array.isArray(raw.tiers) ? raw.tiers.filter((t) => t?.unlocked === true).map((t) => Number(t.tier)) : null;
  const computed = abodeSlotSummary(holdings, Number(raw.bonusUnlocked) || 0, tiers);
  if (raw.counts && typeof raw.counts === 'object') {
    const c = {
      lot: Math.max(1, Math.floor(Number(raw.counts.lot) || 0)),
      apartment: Math.max(0, Math.floor(Number(raw.counts.apartment) || 0)),
      treehouse: Math.max(0, Math.floor(Number(raw.counts.treehouse) || 0)),
    };
    const bonusUnlocked = Math.max(0, Math.floor(Number(raw.bonusUnlocked) || 0));
    const bonusUsed = Math.max(0, Math.floor(Number(raw.bonusUsed) || 0));
    const bonusRemaining = Math.max(0, Math.floor(Number(raw.bonusRemaining) || 0));
    const rawCan = raw.canClaim && typeof raw.canClaim === 'object' ? raw.canClaim : null;
    return {
      base: { ...ABODE_BASE_SLOTS },
      counts: c,
      totalHeld: c.lot + c.apartment + c.treehouse,
      totalCapacity: 3 + bonusUnlocked,
      bonusUnlocked,
      bonusUsed,
      bonusRemaining,
      canClaim: {
        lot: rawCan && typeof rawCan.lot === 'boolean' ? rawCan.lot : computed.canClaim.lot,
        apartment: rawCan && typeof rawCan.apartment === 'boolean' ? rawCan.apartment : c.apartment === 0 || bonusRemaining > 0,
        treehouse: rawCan && typeof rawCan.treehouse === 'boolean' ? rawCan.treehouse : c.treehouse === 0 || bonusRemaining > 0,
        model: rawCan && typeof rawCan.model === 'boolean' ? rawCan.model : bonusRemaining > 0,
      },
      tiers: computed.tiers,
    };
  }
  return computed;
}

/** Owners per lot, for telling whether two tables differ ("1105:7,1115:9"). */
export function lotsKey(lots, told = false) {
  // `told`: as the realtime server tells the block, which numbers no hidden owner, even for one who may know them.
  return [...(lots || new Map())].sort((a, b) => a[0] - b[0]).map(([lot, r]) => `${lot}:${told && (r.owner.hidden || r.showName === false) ? 'hidden' : r.owner.id}`).join(',');
}

const sameTsid = (a, b) => String(a || '').slice(1) === String(b || '').slice(1);

/**
 * pols_canBuy for a lot here (the site and the server check the same): null when `me` may claim
 * it, else why: 'lot' (no such lot), 'taken' (owned, inc_pols.js 24-29), 'have' (has_other, 31-36,
 * per kind since 2026-11-30: one Quarter lot across every block of every quarter and one apartment
 * across every floor; `mine` is the home of this street's kind `me` holds anywhere (one of the other
 * kind is no bar), as
 * { street, lot } (or a bare number on this street), 0 or null for none; `street` this block),
 * 'currants' (fewer than its `price`: pols_canBuy no_money, 38-43; `currants` the purse, the site's
 * ledger online), 'no_home' (the front leads to a home street: none yet), 'newxp' (still in the
 * tutorial). The site (src/Quarter.php judgeClaim) checks the same, in the same order.
 */
export function judgeClaim({ lots, me, lot, mine = 0, street = null, hasHome = true, tutorial = false, all = QUARTER_ALL_LOTS, currants = Infinity, price = 0, closed = false, bonusRemaining = 0 } = {}) {
  if (!isQuarterLot(lot, all)) return 'lot';
  // Austin 2026-12-09: a block closed with its parent street's project (js/home-quarter-road.js) sells nothing.
  if (closed) return 'closed';
  const held = lots?.get?.(lot);
  if (held && held.owner?.id !== me) return 'taken';
  if (held) return null; // already yours: asking again answers the same
  const mineLot = Number(mine && typeof mine === 'object' ? mine.lot : mine) || 0;
  // 1105 on Marylpole Mount Quarter is not 1105 on Mien Evoke Quarter.
  const here = !(mine && typeof mine === 'object' && mine.street && street) || sameTsid(mine.street, street);
  // Simplified abode slots (Austin 2026-12-27): everyone starts with 1 house (their home street), so a 1st Quarter lot
  // places that house without using an extra slot, while any estate adds another house and requires an extra slot.
  const streetKind = street ? homeKind(street) : 'lot';
  const otherKind = Boolean(mine && typeof mine === 'object' && mine.street && street) && homeKind(mine.street) !== streetKind;
  const needsBonus = streetKind === 'model' || Boolean(lotOf(lots, me)) || (mineLot && !otherKind && !(here && mineLot === lot));
  if (needsBonus && Number(bonusRemaining) <= 0) return 'have';
  if (Number(currants) < Number(price)) return 'currants';
  if (tutorial) return 'newxp';
  if (!hasHome) return 'no_home';
  return null;
}

/**
 * The words for a refusal (an apartment's where they differ, on an apartment floor's `street`).
 * 'currants': the familiar's line with the price when it is known (inc_houses.js:348), else the
 * purchase's own "Not enough currants!" (inc_pols.js:83). `held`: the kind of home that has the slot, so 'have'
 * names it (a lot and a model home take one slot).
 */
export function refusalText(why, street = null, { price = 0, held = '' } = {}) {
  const T = quarterTextFor(street);
  // A floor kept for something new refuses with its own words (the server and site say 'closed' there too).
  if ((why === 'closed' || why === 'soon') && isSoonFloor(street)) return isApartmentStreet(street) ? SOON_TEXT.refusal : SOON_TEXT.street;
  const have = homeKind(street) === 'model'
    ? (held === 'model' ? T.hasOther : T.needSlot)
    : T.hasOther;
  return {
    taken: T.taken,
    have,
    currants: price > 0 ? T.noMoney(price) : T.notEnough,
    no_home: T.noHome,
    newxp: T.newxp,
    none: T.none,
    busy: T.busy,
  }[why] || T.off;
}

/**
 * The lot a player holds as the site says it ({ street, lot }, src/Quarter.php held), checked
 * against the blocks: { street, lot } or null. A row with no street is read as blockOfLot does.
 */
export function normalizeHeld(row) {
  const lot = Number(row?.lot);
  if (!Number.isInteger(lot)) return null;
  const block = blockOfLot(lot, row?.street ?? null);
  return block ? { street: block.tsid, lot } : null;
}

/** One holding as the solo slice keeps it: { street, lot, paid } (lot 0: none). */
function normalizeHolding(row) {
  const held = row?.lot ? normalizeHeld(row) : null;
  const paid = Math.max(0, Math.floor(Number(row?.paid) || 0));
  const room = cleanRoomNo(row?.room);
  const treeStyle = held ? pickedHouse(held.street, row?.treeStyle) : '';
  return held ? { street: held.street, lot: held.lot, paid, ...(room ? { room } : {}), ...(treeStyle ? { treeStyle } : {}) } : { street: '', lot: 0, paid: 0 };
}

/**
 * The solo slice: what you hold of each kind (one of each, Austin 2026-11-30), { lot, apartment },
 * each { street, lot, paid } (lot 0: none). Saved with the Quarter lot at the top ({ street, lot,
 * paid }, the lot's sign and house pick beside it) and the apartment under `apartment`; a save from before held one
 * home at the top, a lot or an apartment, so it goes to the kind of its street. A save from before
 * the second quarter holds only { lot }: Marylpole Mount Quarter's (blockOfLot). `paid`: what it cost
 * (2026-11-30); a home held from before has none, so it stays free (paid 0, nothing back).
 */
export function normalizeQuarterSlice(slice) {
  const out = { lot: normalizeHolding(null), apartment: normalizeHolding(null) };
  const top = normalizeHolding(slice);
  if (top.lot && homeKind(top.street) !== 'model') out[homeKind(top.street)] = top;
  const apt = normalizeHolding(slice?.apartment);
  if (apt.lot && homeKind(apt.street) === 'apartment') out.apartment = apt;
  // A model home (own-a-model-home) under `model`, with its room's number; left out when none is held.
  const model = normalizeHolding(slice?.model);
  if (model.lot && homeKind(model.street) === 'model' && isRoomOf('model', model.room)) out.model = model;
  return out;
}

/** The solo slice as it is saved (normalizeQuarterSlice reads it back): undefined when nothing is held. */
export function quarterSliceSave(slice) {
  const lot = slice?.lot?.lot ? slice.lot : null;
  const apt = slice?.apartment?.lot ? slice.apartment : null;
  const model = slice?.model?.lot ? slice.model : null;
  if (!lot && !apt && !model) return undefined;
  const one = (h) => ({ street: h.street, lot: h.lot, ...(h.paid > 0 ? { paid: h.paid } : {}), ...(h.room ? { room: h.room } : {}), ...(h.treeStyle ? { treeStyle: h.treeStyle } : {}) });
  return { ...(lot ? one(lot) : {}), ...(apt ? { apartment: one(apt) } : {}), ...(model ? { model: one(model) } : {}) };
}

/* ------------------------------------------------------------------ */
/* The street                                                          */
/* ------------------------------------------------------------------ */

const clone = (v) => JSON.parse(JSON.stringify(v));
const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const countWord = (n) => COUNT_WORDS[n] || String(n);

/**
 * The floor at world x: the lowest platform under it (the archived lot streets' ground is one
 * line of platforms end to end), rounded, or null.
 */
export function groundYAt(platforms, x) {
  let best = null;
  for (const p of platforms || []) {
    const a = Math.min(p.x1, p.x2);
    const b = Math.max(p.x1, p.x2);
    if (x < a || x > b) continue;
    const y = b === a ? (p.y1 + p.y2) / 2 : p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1);
    if (best == null || y > best) best = y;
  }
  return best == null ? null : Math.round(best);
}

/** The house decos a block lays (js/lot-houses.js), here as the blocks' builder has always named them. */
export { MEADOW_HOUSES, ALAKOL_HOUSES, QUARTER_HOUSES };

/**
 * A block with no archived lot street to lay it on (block.compose: Mien Evoke Quarter's), made from
 * a street of its quarter's own region (the base, Tiny Speck's, CC0), as a template quarterStreet
 * takes (ours: no Bortola quarter template survives):
 * - the base's sky gradient, layers, filters and decos; in the middleground less the `drop` sprites
 *   (its raised mounds and the like, whose platforms are not kept) and its ground band (`band`);
 * - every other middleground deco moved up or down by the base's floor under it, so it stands on
 *   one flat floor at floorY, and the band laid again along that floor (`ground`: each piece at its
 *   foot under the floor, repeated end to end at nine tenths of its width);
 * - widened to `width`: each layer repeats the stretch just before cutX (a parallax layer its own
 *   stretch, in proportion, and grows in proportion), so its art reads on without a seam;
 * - one platform, the floor, end to end; none of the base's signposts, doors, ladders or walls;
 * - `doors`: the `houses` (MEADOW_HOUSES), one per lot in order, for quarterLots.
 */
export function composeBlockBase(base, block) {
  const c = block.compose;
  const W0 = base.bounds.r - base.bounds.l;
  const W = c.width;
  const grow = W - W0;
  const drop = new Set([...(c.drop || []), ...(c.band || [])]);
  const floorAt = (x) => groundYAt(base.platforms, Math.min(base.bounds.r - 1, Math.max(base.bounds.l + 1, x))) ?? c.floorY;
  const layers = clone(base.layers).map((layer) => {
    const mid = layer.id === 'middleground' || layer.name === 'middleground';
    const gone = mid ? drop : new Set(c.dropIn?.[layer.name] || []);
    const kept = (layer.decos || []).filter((d) => !gone.has(d.sprite));
    if (mid) for (const d of kept) d.y = Math.round(d.y + c.floorY - floorAt(d.x));
    // Middleground x is the street's (centred on 0); a parallax layer's runs 0..w from its left end.
    const w = mid ? W0 : Number(layer.w) || W0;
    const add = mid ? grow : Math.round((w * W) / W0) - w;
    const cut = mid ? c.cutX : Math.round(((c.cutX - base.bounds.l) / W0) * w);
    const shift = mid ? -grow / 2 : 0;
    const decos = [];
    for (const d of kept) {
      decos.push({ ...d, x: Math.round(d.x + shift + (d.x >= cut ? add : 0)) });
      if (d.x >= cut - add && d.x < cut) decos.push({ ...d, x: Math.round(d.x + shift + add) });
    }
    if (mid) {
      for (const [sprite, foot, z] of c.ground || []) {
        const like = (layer.decos || []).find((d) => d.sprite === sprite);
        if (!like) throw new Error(`${base.label} has no ${sprite} to lay its ground with`);
        const step = Math.floor(like.w * 0.9);
        for (let x = -W / 2 - step / 2; x < W / 2 + like.w / 2; x += step) {
          decos.push({ sprite, x: Math.round(x), y: c.floorY + foot, w: like.w, h: like.h, z, r: 0 });
        }
      }
    }
    decos.sort((a, b) => (a.z ?? 0) - (b.z ?? 0) || a.x - b.x);
    const out = { ...layer, decos };
    if (!mid || layer.w != null) out.w = mid ? W : w + add;
    return out;
  });
  return {
    label: base.label,
    tsid: base.tsid,
    hubId: base.hubId,
    swf_file: base.swf_file,
    bounds: { l: -W / 2, r: W / 2, t: base.bounds.t, b: base.bounds.b },
    gradient: { ...base.gradient },
    platforms: [{ id: 'plat_quarter_floor', x1: -W / 2, y1: c.floorY, x2: W / 2, y2: c.floorY, pc_perm: -1, item_perm: -1 }],
    layers,
    doors: c.houses.map((sprite, i) => {
      const size = QUARTER_HOUSES[sprite];
      if (!size) throw new Error(`${sprite} is not a quarter house deco`);
      return { sprite, w: size[0], h: size[1], x: i };
    }),
    composed: { grow, floorY: c.floorY, dropped: [...(c.drop || [])], ...(c.dropIn ? { droppedIn: clone(c.dropIn) } : {}) },
  };
}

/**
 * A block's ten lots: number, foot (on the floor) and the template's meadow house deco (its For
 * Sale art), in the template's order; a template with fewer houses than lots starts again from its
 * first (Herring Bone Hatch has nine).
 */
export function quarterLots(template, block = QUARTER_BLOCKS[0]) {
  const doors = [...(template.doors || [])].sort((a, b) => a.x - b.x);
  if (!doors.length) throw new Error(`${template.label} has no house lots`);
  return blockLots(block).map((lot, i) => {
    const x = block.lotXs ? block.lotXs[i] : block.lotX0 + i * QUARTER_LOT_STEP;
    const y = groundYAt(template.platforms, x);
    if (y == null) throw new Error(`${template.label} has no floor under lot ${lot}`);
    const door = doors[i % doors.length];
    return { lot, x, y, sprite: door.sprite, w: door.w, h: door.h };
  });
}

/**
 * An apartment floor's homes: its eight hall doors (towerFloorDoorSpots open, left to right) numbered
 * y10 .. y40, y60 .. y90 (blockLots), each { lot, x, y (the door's foot on the back wall), ground (the floor line in front of
 * it, where a visit stands), sprite, w, h } in the floor's world space. Never flipped: the door's
 * For Sale sign has words on it.
 */
export function apartmentLots(block) {
  const q = quarterOfBlock(block);
  if (q?.single && Array.isArray(block?.spots)) {
    const door = q.door || BOTTLETREE_APARTMENT_DOOR;
    return block.spots.map((s) => ({ lot: s.lot, x: s.x, y: s.y, ground: s.ground, sprite: door.sprite, w: door.w, h: door.h }));
  }
  const t = TOWERS.find((x) => x.id === q?.tower);
  const f = t?.floors.find((x) => x.n === block.y);
  if (!f) throw new Error(`${block?.tsid} is no apartment floor`);
  const lots = blockLots(block);
  return towerFloorDoorSpots({ ...f, tower: t }, { open: true }).map((d, i) => ({ lot: lots[i], x: d.x, y: d.y, ground: f.arrive.y, sprite: APARTMENT_DOOR.sprite, w: APARTMENT_DOOR.w, h: APARTMENT_DOOR.h }));
}

/**
 * An apartment door as the floor's street JSON draws it (tools/build-tower-floors.mjs: middleground
 * decos, behind the props before the wall, under the floor's colour like the rest of the hall), its
 * k-th door (`at`, apartmentLots' row): the plain door (`apt_door_<lot>`, door_asset_apartment_pol
 * with its `sign` hidden: an owned door), the same door with its For Sale plaque over it
 * (`apt_sale_<lot>`, door-signs' For Sale file: features/quarter-feature.js hides it once the
 * apartment is claimed), and the number in the door's own digits on its plate (`apt_digit_<lot>_<i>`,
 * door-plates' files laid out as showNumber did). z: the doors zBase.., the For Sale doors zBase+12.., the
 * digits zBase+24.. (default zBase 50; Bog Apartments pass zBase 14).
 */
export function apartmentDoorDecos(at, k, { soon = false, zBase = 50 } = {}) {
  const stage = DOOR_PLATES[at.sprite]?.stage;
  const stageW = stage ? stage[0] : APARTMENT_DOOR_STAGE.w;
  const stageH = stage ? stage[1] : APARTMENT_DOOR_STAGE.h;
  const sx = at.w / stageW;
  const sy = at.h / stageH;
  const left = at.x - at.w / 2;
  const top = at.y - at.h;
  const r = (v) => Math.round(v * 10) / 10;
  const sale = doorSaleArt(at.sprite);
  if (!sale) throw new Error(`${at.sprite} has no For Sale art (tools/deco-pipeline/door-signs.py)`);
  const out = [
    { sprite: at.sprite, x: at.x, y: at.y, w: at.w, h: at.h, z: zBase + k, r: 0, id: `apt_door_${at.lot}` },
    // A floor kept for something new (Austin 2026-12-12): no For Sale plaque; Tiny Speck's taped Coming Soon note
    // (jethimadh_tower_sign_comingsoon, CC0, as Jethimadh's tower streets tape it up) where the plaque hangs.
    soon
      ? { sprite: SOON_NOTE.sprite, x: r(at.x + SOON_NOTE.dx * sx), y: r(top + SOON_NOTE.bottom * sy), w: SOON_NOTE.w, h: SOON_NOTE.h, z: zBase + 12 + k, r: 0, id: `apt_soon_${at.lot}` }
      : { sprite: `${at.sprite}__forsale`, src: sale, x: at.x, y: at.y, w: at.w, h: at.h, z: zBase + 12 + k, r: 0, id: `apt_sale_${at.lot}` },
  ];
  for (const [i, g] of doorPlateDigits(at.sprite, at.lot).entries()) {
    out.push({ sprite: `${at.sprite}__digit${g.digit}`, src: g.file, x: r(left + (g.x + g.w / 2) * sx), y: r(top + (g.y + g.h) * sy), w: r(g.w * sx), h: r(g.h * sy), z: zBase + 24 + k, r: 0, id: `apt_digit_${at.lot}_${i}` });
  }
  return out;
}

/**
 * The `quarter` field of an apartment floor's street JSON (towerFloorStreet's `quarter`), or null for a floor no
 * open tower has. A floor kept for something new carries `soon: true` (its lots stay, so doors and numbers resolve).
 */
export function apartmentQuarterField(floorTsid) {
  const block = blockOf(floorTsid);
  const q = quarterOfBlock(block);
  if (!block || q?.style !== 'apartment') return null;
  return { ...quarterInfo(q), block: { x: block.x, y: block.y }, parent: q.parent, ...quarterPriceField(q), ...(q.single ? { single: true } : {}), ...(block.soon ? { soon: true } : {}), lots: apartmentLots(block) };
}

/** A block's price as its street JSON carries it: { price, pol } (the pol type cited, QUARTER_POL / APARTMENT_POL). */
export function quarterPriceField(q, block = null) {
  const pol = block?.pol || q?.pol;
  return pol ? { price: pol.price, pol: pol.uid } : {};
}

/** QuarterInfo as a signpost carries it (style, label, cols, rows), for a quarter (Marylpole Mount's by default). */
export function quarterInfo(q = QUARTERS[0]) {
  const g = quarterGrid(q);
  return { style: g.style, label: g.name, cols: g.cols, rows: g.rows };
}

/** A quarter's blocks in the order its end signs walk them: down column 1 (1100, 1200), then column 2 (2100, 2200). PURE. */
export const blockOrder = (q) => [...q.blocks].sort((a, b) => a.x - b.x || a.y - b.y);

/** The block before and the block after one of a quarter, in blockOrder's order (null at the row's ends). PURE. */
export function quarterEnds(block, q = quarterOfBlock(block)) {
  const row = blockOrder(q);
  const i = row.findIndex((b) => b.tsid === block.tsid);
  return { before: row[i - 1] || null, after: row[i + 1] || null };
}

/** A block's signposts at its ends where it has none of its own there (QUARTER_BLOCK_SIGN_ID is the one it always had). */
export const QUARTER_END_SIGN_IDS = Object.freeze({ left: 'signpost_quarter_back', right: 'signpost_quarter_next' });
/** How far from the street's end an end post stands: halfway between the last house and the end, within these. */
const END_POST = Object.freeze({ least: 90, most: 250 });
/** A post this near an end stands at it, so no second one is added there. */
const AT_END = 600;
/** How far an end post's arms reach, and half the widest house a player's lot can show (QUARTER_LOT_STEP). */
const ARM_REACH = 120;
const HOUSE_HALF = 282;

/**
 * Where a block's end signposts stand (`bounds`, its `lots`, the post it has at `signX`, if any): { left, right }, each
 * the world x of a new post, or null where its own post already stands at that end. PURE.
 */
export function endPostXs({ bounds, lots, signX = null }) {
  const mine = (at) => signX != null && Math.abs(signX - at) <= AT_END;
  const off = (room) => Math.max(END_POST.least, Math.min(END_POST.most, Math.round(room / 20) * 10));
  const left = Math.min(...lots.map((l) => l.x - l.w / 2)) - bounds.l;
  const right = bounds.r - Math.max(...lots.map((l) => l.x + l.w / 2));
  return { left: mine(bounds.l) ? null : bounds.l + off(left), right: mine(bounds.r) ? null : bounds.r - off(right) };
}

/**
 * The signposts that lead on from block to block (ours; Austin 2026-12-26: "streets lead on to each other at their
 * ends"), as the treehouse blocks' (js/treehouse-quarter.js treehouseBlockSignposts): at the left end the way out and the
 * way back (the block before; before the first, the quarter's model homes), at the right end the way on and the way out.
 * An arm names its block by number, for you are in the quarter already. A post the block has at an end keeps its place
 * and gains the arm it lacks. `posts`: the block's own signposts; `ends`: { homes, arrives: { <block tsid>: { x, y } } }.
 */
function withEndSigns(posts, { q, block, template, lots, parentArrive, ends }) {
  const { before, after } = quarterEnds(block, q);
  const at = endPostXs({ bounds: template.bounds, lots, signX: block.signX ?? null });
  const out = () => ({ tsid: `L${q.parent.slice(1)}`, label: q.parentLabel, hub_id: q.hubId, arrive: { ...parentArrive } });
  const arm = (b) => ({ tsid: `L${b.tsid.slice(1)}`, label: `${b.x}${b.y}00 block`, hub_id: q.hubId, arrive: { ...(ends.arrives?.[b.tsid] || { x: 0, y: 0 }) } });
  const back = before ? [arm(before)] : ends.homes ? [ends.homes] : [];
  const on = after ? [arm(after)] : [];
  const post = (id, x, connects) => {
    const y = groundYAt(template.platforms, x);
    if (y == null) throw new Error(`${template.label} has no floor under ${block.tsid}'s ${id}`);
    // With a house in its arms' reach it draws in front of it (js/street-render.js): the lot's own, or a wider one its owner has.
    const front = lots.some((l) => Math.abs(l.x - x) < Math.max(l.w / 2, HOUSE_HALF) + ARM_REACH);
    return { id, x, y, w: 150, h: 200, ...(front ? { front } : {}), connects };
  };
  const own = (arms) => { // the block's post stands at this end
    for (const a of arms) if (!posts[0].connects.some((c) => c.tsid === a.tsid)) posts[0].connects.push(a);
    return [];
  };
  const left = at.left == null ? own(back) : [post(posts.length ? QUARTER_END_SIGN_IDS.left : QUARTER_BLOCK_SIGN_ID, at.left, [out(), ...back])];
  const right = at.right == null ? own(on) : [post(QUARTER_END_SIGN_IDS.right, at.right, [...on, out()])];
  return [...posts, ...left, ...right];
}

/** A model street's words (own-a-model-home): where its art, its houses, its numbers and its price are from. */
function modelStreetWords({ q, block, template, lots, label }) {
  const { base, houses } = block.compose;
  const from = `${template.label}'s sky, layers, filters and decos (${base}, tinyspeck/glitch-locations locations-xml.zip, CC0)`;
  return {
    source: `reconstruction: ${label} (ours; not in tinyspeck/glitch-locations: quarters were made at run time, and ${q.hubName}'s quarter templates are lost); composed as Isalan Interval Quarter's blocks are, from ${from} on one flat floor, its end cave and rock left out, with ${countWord(houses.length)} Alakol house decos (pol_ext_alakol, CC0) as the lots`,
    why: {
      street: `Ours. Glitch had no street of estates for sale: its Alakol houses stood in quarters (${q.had}), whose street templates are lost.`,
      geometry: `${template.label} (hub ${template.hubId}, ${q.hubName}), as Isalan Interval Quarter's blocks are composed from it, on one flat floor at y ${template.composed.floorY}, ${template.bounds.r - template.bounds.l} px wide as it is.`,
      lots: `The house decos Glitch sold as ${block.layout.endsWith('large') ? 'Alakol Large 01 and 02' : 'Alakol Medium 01 to 03'}, ${countWord(lots.length)} in a row. Numbers ## are a house's place along the block in hundredths, as Isalan Interval Quarter's are.`,
      price: `Four times Glitch's (${block.pol.label}: ${currantsText(block.pol.cost)} currants; Austin 2026-12-26). Giving one up brings back ${sellBackWords(q.kind)}.`,
      name: "generate_label: '<Name>, <x><y>00 block', column 1 the large homes and column 2 the medium ones (ours).",
      wayOut: `Its left post leads back and to ${q.parentLabel}, its right one on (ours, as the treehouse blocks').`,
    },
  };
}

/**
 * A block street: its template's layers and ground (or composeBlockBase's), no doors (the lots
 * are features/quarter-feature.js's), one signpost back to its quarter's parent street.
 * @param {object} template the archived lot street's JSON (block.template), or composeBlockBase's
 *   street for a block.compose
 * @param {{ parentArrive: { x: number, y: number }, block?: object, linkArrives?: object }} at where the way
 *   out lands (the parent street's screen space), the block (QUARTER_BLOCKS) and, for each block its
 *   `links` name (by tsid), where that arm lands on it (its screen space; the builder measures them); `ends`
 *   with the signposts at its ends (withEndSigns; none while QUARTER_ENDS_OPEN is false)
 */
export function quarterStreet(template, { parentArrive, block = QUARTER_BLOCKS[0], linkArrives = {}, ends = null }) {
  const q = quarterOfBlock(block) || QUARTERS[0];
  const composed = Boolean(block.compose && template.composed);
  const layers = clone(template.layers);
  const platforms = clone(template.platforms);
  const lots = quarterLots(template, block);
  const label = blockLabel(q.name, block.x, block.y);
  const houses = (template.doors || []).length;
  const n = countWord(houses);
  const again = houses < lots.length ? ` (the first again for the ${countWord(lots.length) === 'ten' ? 'tenth' : `${lots.length}th`})` : '';
  const flat = lots.every((l) => l.y === lots[0].y);
  const signY = block.signX == null ? null : groundYAt(template.platforms, block.signX);
  if (signY == null && block.signX != null) throw new Error(`${template.label} has no floor under the block's signpost`);
  const first = block === q.blocks[0];
  const W = template.bounds.r - template.bounds.l;
  // A block laid with the Alakol houses (Isalan Interval Quarter's) says so; the meadow blocks' words stay as they were.
  const alakol = composed && block.compose.houseSet === 'alakol';
  const N = `${n[0].toUpperCase()}${n.slice(1)}`;
  // A later Alakol block is the first's composition again, widened (a quarter's blocks may share a template).
  const twin = alakol && !first;
  const wide = composed && template.composed.grow > 0 ? `widened to ${W} px` : `${W} px wide as it is`;
  // block.links: the quarter's other blocks the block's signpost has an arm to, after its way out.
  const linkArm = (tsid) => {
    const to = q.blocks.find((b) => b.tsid === tsid);
    if (!to) throw new Error(`${block.tsid} links to ${tsid}, no block of ${q.name}`);
    return { tsid: `L${to.tsid.slice(1)}`, label: blockLabel(q.name, to.x, to.y), hub_id: q.hubId, arrive: { ...(linkArrives[to.tsid] || { x: 0, y: 0 }) } };
  };
  const links = block.links || [];
  const own = block.signX == null ? [] : [{
    id: QUARTER_BLOCK_SIGN_ID,
    x: block.signX,
    y: signY,
    w: 150,
    h: 200,
    connects: [{ tsid: `L${q.parent.slice(1)}`, label: q.parentLabel, hub_id: q.hubId, arrive: { ...parentArrive } }, ...links.map(linkArm)],
  }];
  const signposts = ends ? withEndSigns(own, { q, block, template, lots, parentArrive, ends }) : own;
  const words = q.kind === 'model' ? modelStreetWords({ q, block, template, lots, label }) : null;
  return {
    source: words
      ? words.source
      : twin
      ? `reconstruction: ${label} (not in tinyspeck/glitch-locations: quarters were made at run time, and ${q.hubName}'s quarter templates are lost); composed as the ${blockLabel(q.name, q.blocks[0].x, q.blocks[0].y).slice(q.name.length + 2)} is, from ${template.label}'s sky, layers, filters and decos (${block.compose.base}, tinyspeck/glitch-locations locations-xml.zip, CC0) on one flat floor, its end cave and rock left out, ${wide}, with ${n} Alakol house decos (pol_ext_alakol, CC0) as the lots`
      : alakol
      ? `reconstruction: ${label} (not in tinyspeck/glitch-locations: quarters were made at run time, and ${q.hubName}'s quarter templates are lost); composed from ${template.label}'s sky, layers, filters and decos (${block.compose.base}, tinyspeck/glitch-locations locations-xml.zip, CC0) on one flat floor, its end cave and rock left out, ${wide}, with ${n} Alakol house decos (pol_ext_alakol, CC0) as the lots`
      : composed
      ? `reconstruction: ${label} (not in tinyspeck/glitch-locations: quarters were made at run time, and ${q.hubName}'s quarter templates are lost); composed from ${template.label}'s sky, layers, filters and decos (${block.compose.base}, tinyspeck/glitch-locations locations-xml.zip, CC0) on one flat floor, its raised mounds left out and widened to ${W} px, with ${n} meadow house decos (pol_ext_meadow, CC0) as the lots`
      : `reconstruction: ${label} (not in tinyspeck/glitch-locations: quarters were made at run time); ${template.label}'s geometry and decos (${block.template}, tinyspeck/glitch-locations locations-xml.zip, CC0) with its ${n} meadow house decos as the lots${again}`,
    reconstructed: true,
    tsid: block.tsid,
    label,
    hubId: q.hubId,
    hubName: q.hubName,
    swf_file: template.swf_file,
    bounds: { ...template.bounds },
    gradient: { ...template.gradient },
    platforms,
    layers,
    signposts,
    quarter: { ...quarterInfo(q), block: { x: block.x, y: block.y }, parent: q.parent, ...(q.kind ? { kind: q.kind, layout: block.layout } : {}), ...quarterPriceField(q, block), ...(block.soon ? { soon: true } : {}), lots },
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount: layers.reduce((k, l) => k + (l.decos?.length || 0), 0),
      signpostCount: signposts.length,
      doorCount: 0,
      ladderCount: 0,
      barrierCount: 0,
    },
    why: words ? words.why : {
      street: composed
        ? `groups/quarter.js and locations/quarter.js: quarter blocks were cloned from templates at run time; none was archived, and ${q.hubName}'s quarter templates (inc_data_pols_prod.js) are among the 54 of 55 lost.`
        : 'groups/quarter.js and locations/quarter.js: quarter blocks were cloned from templates at run time; none was archived, and 54 of the 55 templates are lost.',
      geometry: alakol
        ? `${template.label} (hub ${template.hubId}, ${q.hubName}), the parent street, as the Glitchen wiki's picture of ${q.name} shows its block${twin ? ', the same as the 1100 block' : ''}: its sky gradient, hills, trees, filters and ground decos, the cave at its left end, the rock face at its right end and its fallen logs (${template.composed.dropped.join(', ')}; before the middleground ${Object.values(template.composed.droppedIn || {}).flat().join(', ')}) left out and the rest set on one flat floor at y ${template.composed.floorY}, ${wide} (ours).`
        : composed
        ? `${template.label} (hub ${template.hubId}, ${q.hubName}), the parent street: its sky gradient, hills, pines, filters and ground decos, its raised dirt mounds (${template.composed.dropped.join(', ')}) left out and the rest set on one flat floor at y ${template.composed.floorY}, a stretch of each layer repeated to make it ${W} px wide (ours).`
        : `${template.label} (hub 28), an archived meadow street of ${n} numbered house lots: its sky, hills, trees and ${flat ? 'flat' : 'rolling'} ground as they are.`,
      lots: twin
        ? `${N} of Tiny Speck's Alakol house decos (pol_ext_alakol), all five, two of them twice, as the For Sale houses, ${Math.min(...lots.slice(1).map((l, i) => l.x - lots[i].x))} px or more apart so an owner's house fits between two. Numbers ## are a house's place along the block in hundredths, as on the 1100 block (from the Alakol house numbers players kept: 4422 Isalan Interval Quarter, 4479 Stora Rede Quarter, 5208 Ojan Repine Quarter, 5491 Jadraan Fix Quarter).`
        : alakol
        ? `${N} of Tiny Speck's Alakol house decos (pol_ext_alakol), in the order and at the places the wiki's picture of ${q.name} shows them, as the For Sale houses. Numbers ## are a house's place along the block in hundredths, as the picture's houses stand and the Alakol house numbers players kept (4422 Isalan Interval Quarter, 4479 Stora Rede Quarter, 5208 Ojan Repine Quarter, 5491 Jadraan Fix Quarter).`
        : composed
        ? `${n[0].toUpperCase()}${n.slice(1)} of Tiny Speck's meadow house decos (pol_ext_meadow), as the wiki's picture of ${q.name} shows the same houses, as the For Sale houses; spaced 565 px apart for the players' houses (G796). Numbers x5 as on Koita Clutter Quarter, 3300 block (video zOpNCk8f-fs).`
        : `Its ${n} meadow house decos, in order${again}, as the For Sale houses; spaced 565 px apart for the players' houses (G796). Numbers x5 as on Koita Clutter Quarter, 3300 block (video zOpNCk8f-fs).`,
      name: `generate_label: '<Name> Quarter, <x><y>00 block'. ${q.had}; this is the grid's ${first ? 'first block' : `block at column ${block.x}, row ${block.y}`}.`,
      wayOut: `get_exit_position: every signpost on a block leads to the quarter exit, here ${q.parentLabel} beside its QUARTER signpost.`,
      ...(links.length ? { otherBlocks: `locations/quarter.js set_quarter_signposts 58-87: every signpost on a block was a quarter signpost, the way to the quarter's other blocks; here an arm on the block's signpost to ${links.map((t) => linkArm(t).label).join(', ')}.` } : {}),
      ...(ends ? { ends: "Ours: a signpost at each end that had none, on to the quarter's next block and back, and out (Austin 2026-12-26), as the treehouse blocks' are." } : {}),
    },
  };
}

/**
 * A quarter's QUARTER signpost on its parent street (Marylpole Mount's by default): one connect per
 * block, in the list's order (the board opens the grid of blocks, LocationSelectorDialog.as
 * showQuarters: a button per block, laid out by its column and row). `arrives[i]` is where block
 * i's arrival lands (its screen space). `homes`: the arm to the quarter's model homes (tools/model-home/street.mjs
 * wayArm), first on the menu; it is no block, so the menu says its whole name.
 */
export function quarterSignpost({ y, arrives, quarter = QUARTERS[0], homes = null }) {
  return {
    id: QUARTER_PARENT_SIGN_ID,
    x: quarter.parentSignX,
    y,
    w: 150,
    h: 200,
    quarter: quarterInfo(quarter),
    connects: [...(homes ? [homes] : []), ...quarter.blocks.map((b, i) => ({ tsid: `L${b.tsid.slice(1)}`, label: blockLabel(quarter.name, b.x, b.y), hub_id: quarter.hubId, arrive: { ...arrives[i] } }))],
  };
}

/** The QUARTER signpost of a quarter that waits while its model homes are open to everyone (tools/model-home/build.mjs puts them on it): no block on it, and `soon`. */
export function soonSignpost({ platforms, quarter }) {
  const { connects, ...post } = quarterSignpost({ y: groundYAt(platforms, quarter.parentSignX), arrives: [], quarter: { ...quarter, blocks: quarter.blocks.slice(0, 1) } });
  return { ...post, quarter: { ...post.quarter, soon: true }, connects: [] };
}

/**
 * LocationSelectorDialog.as showQuarters: a block's button reads the number from its label
 * ("Marylpole Mount Quarter, 1200 block" -> "1200 block"), at the block's column and row.
 * Null for a connect that is no block (a quarter's Model Houses).
 */
export function blockChoice(connect) {
  const block = blockOf(connect?.tsid);
  if (!block) return null;
  return { tsid: block.tsid, label: `${block.x}${block.y}00 block`, col: block.x, row: block.y };
}

/** Where a lot's arrival stands on its block (screen space, on the floor): { tsid, spawnX, spawnY } or null. */
export function lotArrival(street, lot) {
  const spot = (street?.quarter?.lots || []).find((l) => l.lot === lot);
  if (!spot || !street.bounds) return null;
  // An apartment's door is on the back wall; you stand on the floor line in front of it.
  return { tsid: street.tsid, spawnX: Math.round(spot.x - street.bounds.l), spawnY: Math.round((spot.ground ?? spot.y) - street.bounds.t) };
}

/**
 * The home street's quarter arm (ours, Austin 2026-11-27): for the owner's lot ({ street, lot },
 * normalizeHeld), its words ("1105 Marylpole Mount Quarter" or "1105 Mien Evoke Quarter", the
 * quarter the lot is in: generate_pol_label) and where it leads. A Quarter lot only, never an
 * apartment (Austin 2026-12-01, #854: "they aren't close to each other"; the Map hops between them).
 */
export function homeArm(held) {
  const h = normalizeHeld(held);
  if (!h || homeKind(h.street) !== 'lot') return null;
  return { label: lotName(h.lot, h.street), tsid: h.street, lot: h.lot };
}

/**
 * #1024 (ours, Austin 2026-12-05: "visiting someone's house also gives us a way to go to their
 * apartment"): the apartment a home street's owner holds ({ street, lot }, the site's HomeStreet
 * `apartment`) as their house door's way there: its words ("260 Gregarious Towers"), the floor and
 * door it leads to, and the tower it is in (js/tower-floors.js TOWERS id, for the door's marker).
 * An apartment only: a Quarter lot is the signpost's (homeArm), which stays houses only.
 */
export function friendApartment(held) {
  const h = normalizeHeld(held);
  if (!h || !isApartmentStreet(h.street)) return null;
  return { label: lotName(h.lot, h.street), tsid: h.street, lot: h.lot, tower: quarterOfStreet(h.street)?.tower || '' };
}

export const quarterIndexEntry = (street) => ({
  label: street.label,
  file: `assets/streets/${street.tsid}.json`,
  hubId: street.hubId,
  hubName: street.hubName,
  platforms: street.platforms.length,
  decos: street.stats.decoCount,
  reconstructed: true,
});

/**
 * The house deco a lot on a block stands as (its street JSON's lot `sprite`, here from
 * js/quarter-lot-houses.js, which tools/build-rebuilt-rooms.mjs writes with the blocks), or '' for no
 * such lot or an apartment (doors only). It is its holder's house style everywhere while they pick it in
 * Customize your house (home-house.js the `lot` house; Austin 2026-12-04, one style everywhere 2026-12-05).
 */
export function lotHouseOf(street, lot) {
  const block = blockOf(street);
  // A model home's look is the street's own, and never a house style to pick.
  if (!block || homeKind(block.tsid) !== 'lot') return '';
  // A block that waits (js/winter-block.js) is in no built street, so not in that list: its own plan says.
  const waits = block.winter && !(block.tsid in QUARTER_LOT_HOUSES) ? block.winter.lots[blockLots(block).indexOf(Number(lot))]?.[2] : '';
  return QUARTER_LOT_HOUSES[block.tsid]?.[String(lot)] || waits || '';
}

/** The name a lot's house goes by on the Customize window's card ("Alakol House", "Meadow House"). */
export function lotHouseLabel(street, lot) {
  const sprite = lotHouseOf(street, lot);
  return sprite ? lotHouseName(sprite) : '';
}

/** The block lots' houses (lot number -> sprite) for js/quarter-lot-houses.js, from the built block streets. */
export function quarterLotHousesFrom(streets) {
  const out = {};
  for (const b of QUARTER_BLOCKS) {
    if (homeKind(b.tsid) !== 'lot') continue;
    const s = streets[b.tsid];
    if (!s?.quarter?.lots) continue;
    out[b.tsid] = Object.fromEntries(s.quarter.lots.map((l) => [String(l.lot), l.sprite]));
  }
  return out;
}

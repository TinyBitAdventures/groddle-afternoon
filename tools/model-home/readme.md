# Model homes

Public show houses of the old home streets (I441): anybody may walk through one, nobody owns it, nothing spawns in it and nothing in it can be taken. A home is two things:

1. a row in `MODEL_HOMES` (`public/js/model-home.js`), and
2. a layout, `tools/model-home/layouts/<layout>.json`, in the px of a saved whole-street picture.

`node tools/model-home/build.mjs` turns them into the street JSON, its row in `assets/streets/index.json` and the arm on the signpost that leads to it. The Map card, the empty ecology, the snow mask, "no Completist counts it" and every test in `tests/i441-model-home.test.js` come from the row and the layout. Nothing else names a home.

| File | What it is |
| --- | --- |
| `layouts/*.json` | one measured layout per home |
| `street.mjs` | layout to street JSON (pure) |
| `cottages.mjs`, `cottage-styles.json` | the Groddle Meadow cottages: a size's shell with one style in it (below) |
| `furniture.mjs` | what a furniture piece is, and where each seat is sat on (pure) |
| `build.mjs` | writes the files; `--check` |
| `fit.py` | measures a layout against a saved picture |
| `shots.mjs`, `picture.html` | pictures to look at |

## The registry row

`tsid` and `source` (the same id with G and L; make one up only when Glitch had none, and say so in the layout's `why.street`), `label`, `hubId`, `hubName`, `layout`, `way` (`{ tsid, label, post }`: a street whose road is open to everyone, `js/open-roads.js`, and a signpost of it with an arm free, five at most), `words` (`way` and `here`, the Map card's; no dashes, never the name Glitch), `openAir` (rectangles in picture px where Glitchmas snow falls, never under a roof), and `night` for a home with a lamp (`rooms`, the outlines its light stays inside, off the drawn walls and floor; `bulbs`, those painted in the art): the lamps glow at night as a player's own do (`js/home-night.js`).

One home in a region is the card's title. Two or more share a card called Model Homes, a line each, so write `way` so it reads well under its own name.

`row` puts homes in a row, for a region with many (`js/cottages.js`): the post has one arm for the row, the front door of each leads on to the next one's yard and the last one's back out, a sign in every yard (`sign` in the layout, `arrive` where you come in beside it) goes to the others and out, and the row is one line of the Map card. A row holds five at most.

The four winter homes (`js/snow-homes.js SNOW_SHOW_HOMES`) stand on a street of their own (`SNOW_MODEL_STREET`, laid by `tools/winter-block.mjs`). Each has the front door and a signpost in its yard (`sign` in `layouts/snow-home.json`) back out to it, before its own house. What you walk on outside each house is said by house (`js/snow-homes.js SNOW_ROOFS`, `withSnowHome`), read off its picture, for the model homes and the owners' alike (getting up on the higher roof is an easter egg, a quick Triple Jump from the balcony: no steps, ladder, hint or player-facing word may show it, and a pitched roof stops you at its far eave): a change to a roof's art (`tools/snow-home/art.mjs`) needs its lines read again (`tests/snow-home-roofs-w464.test.js` walks them). The picture is 1400 px tall and stands at the foot of a 1700 px street, for the sky over the ridge. Their roofs on the street are laid with it, and the Snow Castle on it has a hatch into its loft. Over the rooms (`js/snow-hatch.js snowWays`) the castle's loft has a hatch onto its own battlements (I1620), and every chimney but the Gingerbread House's is a way down to the hearth (I1619, `js/snow-chimney.js`).

`LAB_HOMES` are for the Testers' Lab only, and never in `MODEL_HOMES`. Their front door leads back to the Lab, `TESTER_LAB_PROTOTYPES` has the card that goes in, `features/tester-lab-feature.js` turns everyone else back, and the realtime server lets in testers alone (class `lab_home`). Anything new that lists streets must leave out an index row with `unlisted`, or ask `isLabHome`; `tests/i441-lab-cottages.test.js` holds all of it.

## The cottages

Glitch drew each meadow cottage, furniture and all, as one deco, so the fifteen are three shells (`layouts/cottage-<size>.json`: yard, sky, floor, door, with `HOUSE` where the house goes) and a row each in `cottage-styles.json` (`deco`, `glass`, `furniture`, `seats`, `why`, x in the house's own px). To change a yard, edit its shell; to change a room, its row. `shots.mjs` takes a style's name (`small-3`).

## The layout

Everything is in picture px: 0, 0 the top left, one px one world px (check that first: a house piece must land at its own SWF size).

| Part | |
| --- | --- |
| `size` | the picture's width and height |
| `source`, `swfs`, `sky` | provenance, the bundles, the sky's top and bottom colours |
| `layers` | back to front: `g` (the layout's short name, `mg` the middleground, `mp` in front of players), `id`, `name`, `z`, `w` (a far layer's own width), `filters` |
| `floors` | each walk line, `[[x, y], ..]` left to right |
| `drawn` | per floor, `[left, right]`: where the picture's floor ends **at the walk line's own depth** (below) |
| `walls` | `{ id, x, y, h }`: y is the top. One at each end of a floor: low with `jump` (the floor you land on) over a drop, full height against a cliff |
| `ledges` | `{ name: [[x, y], ...] }`: the outer rim of a balcony or roof, just inside the drawn edge, front corner first. As the apartment's balcony: jump up on it, walk along it, and off its end you fall. A railing is walked along its **top** (`handrail`, the drawn rail's upper edge plus 2 px, on round the back as far as it is drawn; Austin: "walk up/down the top of the glass wall"); the floor's own edge at the railing's feet (`balcony`) is there too, closed at the front corner by a wall under the rail (`balcony_glass`). The low wall at the floor's end reaches up to it, so a ledge walk passes over. A low roof drawn flat over a floor, as the stone one over the caves' doors (`door_roof`), is one too, a triple jump up |
| `slabs` | `{ id, x1, x2, y }`: the underside of a roof or ceiling with **no level over it**, so no head goes up through it. Never under a floor: a triple jump goes up a level through it (Austin: "I want to be able to triple jump to higher levels") |
| `ladders` | `{ id, x, b, w, h }` (b the foot), when there are any |
| `doors` | `{ x, b, w, h, sprite, floor, to? }`; `to` names the door you come out of; the one without `to` is the front door, where the sign lands you and which leads back to it |
| `rooms` | boxes to photograph |
| `furniture` | the staging (below) |
| `indoors`, `outdoors` | points the tests hold dry, and snowed on |
| `seats` | seats painted into the house's own art, `{ kind, x, y the seat, b its foot, w, label, face? }`: sat on like the rest, with no picture of their own (`js/deco-seats.js` `paintedDeco`). The builder marks one within Enter's reach of a door `byDoor`: a click sits, Enter takes the door |
| `endShade` | the shade past the street's ends, for a house cut off flush with one |
| `why` | `street`, `bounds`, `floors`, `guessed` at least: what is measured, off what, and what is not |
| `decos` | `{ n, g, x, b, w, h, r?, flip?, seat? }`: x the centre, b the foot, sizes as the picture shows them |

## Measuring one

1. **Look for the template street first.** The Medium Alakol is Alakol Start (`GNV57FNCD0D2059`, a CC0 location file) piece for piece, with a house set on it. Take the region's Start streets and home templates out of `assets/streets/index.json`, draw them and compare. A match gives every yard piece, each far layer's real width and colours, and the yard's walk line, exactly.
2. **Set up a scratch folder** with the emptiest saved picture as `picture.png` and a `fit.json` (`fit.py`'s header has the shape). Pictures are reference only: they never go in the repo. Art that is not shipped yet goes in the folder's `png/` (`java -jar` FFDec at zoom 2, `tools/ffdec.mjs`).
3. **`fit.py find`** says where each named piece stands, by SIFT, to under a pixel. Trust the finds with 15 or more `inl`, or `right` over .9. Do the house first, then the yard; `--rot` only for the few pieces that are turned (it is ten times slower). Rock is the exception: a cave's cliff and ceiling are the same three or four rocks laid end to end at their own size and turned right round (`heights_mound_3` at -42, `heights_bandaid_3` at 75), so try every angle there (`--rots " -90,-80,.."`) and keep the finds at the piece's own size.
4. **`fit.py colour`** reads a layer's brightness, contrast and saturation off one clean piece. A piece found with many `inl` but a low `right` is in another layer.
5. **`fit.py solve`** adds the finds that make the picture, in the right order. **`place`** settles a piece you box by hand. **`fill`** tries loose ground pieces where the picture is still wrong; use it only where nothing better is known. `solve` drops pieces nothing shows of: keep far pieces hidden behind the house (`"keep": 1`), they slide into sight as you walk.
6. **`fit.py show --diff`** until the difference is black.
7. **Floors**: where feet stand in players' Snaps (`research/eleven-snaps`, `research/community-2026-11-22/flickr`, `research/coverage/snaps-round3-2026-10-31`), then dropped things, then the template's own line. Say which in `why.floors`.

8. **Where each floor ends.** Floors, balconies, roofs and cave ledges are drawn in perspective: the side edge runs back and inward, so at the walk line's depth the floor ends well inside its front corner (1979, not 1861, on the Large Alakol's balcony). Taking the front corner lets people stand on air. Cut the picture at the walk line's y, read off where the floor's own art stops there (inside the glass, on the stones and not the rim, at the foot of the rock or the doorway's sill), and write it in `drawn`. End the line 24 px or more inside it, and put a wall there. **Over a drop, make it low** (40 px down to the line, `"jump": "yard"`): it stops a walk, and a jump goes over it and lands on the floor it names (Austin: "I should still be able to jump off"). Against rock or a building's side, from the street's top down, so no triple or spinach jump clears it. Never give a handrail, a beam or a slab's rim a line of its own unless a picture of somebody standing there looks right. Do both ends of every floor, then `shots.mjs --ends`. What stands in front of the walk line (its foot lower than the line: a near pillar, a rail) goes in the front layer (`"g": "mp"`), so people pass behind it.

A far layer is stored at its own width: a whole-street Snap stretches it to the street, so the picture shows its pieces 1/k wide. A piece's proportions give k (one 1.075 times too wide sits in a layer .93 of the street).

New pieces: name them in `SCENE_DECOS` of `tools/deco-pipeline/recover.py` with `(js/model-home.js)` in the note, then `recover.py`, `recover.py --audit`, `build.py`, `small-gpu.py` and `sharp.py` with `--only`, and `--check` each.

## Staging it

`furniture` is drawn over the house in the order listed, always behind players:

    { "n": "furniture_coffeetable/61", "x": 2790, "b": 908 }

`n` is a furniture class and style from the game's own catalog (art and size come with it; `furniture_desk` alone is the plain one), or a street deco with its `w` and `h`, or an old house's own storage or shelf (`bag_cabinet_heights_3_3`, `bag_trophycase_heights`: `BAG_PIECES` in `furniture.mjs`), which is only scenery here. `under` puts a piece below a named one (a rug under the sofa), `flip` turns it, `w` and `h` resize a rug.

- Feet (`b`) go between the back wall and a little in front of the walk line, tables just behind it, so people pass in front.
- Keep a seat's picture more than 100 px from the middle of every door on its floor, and off the ladder: Enter there takes the door, and with a seat in reach it asks which.
- A lamp is drawn lit where Glitch drew it so, and lights its room at night: give the home's row a `night`. A stove has no fire drawn in it, so it lights nothing.
- Leave the doors, the stairs and the walk line clear. A room wants four or five pieces, one of them a colour.
- Seats come by themselves: a furniture chair, stool, armchair, bench, sofa, loveseat or bed is sat on where the game's own furniture lines say, and the house's own seats where `SEATS` in `furniture.mjs` says. `"seat": { .. }` changes a seat, `"seat": false` takes it away. A sofa, bench or bed holds several and is lain on. A bed's line starts at its pillows.
- A chair drawn from the side seats you the way it faces: `DECO_SEAT_FACES` in `public/js/deco-seats.js`.

## A home players can buy

`interior.mjs` makes the empty home behind the doors of a street of homes for sale (`public/js/quarter.js`, a quarter of `kind: 'model'`; each block names its `layout`). It is the model home's own street less its furniture, written by `build.mjs` to `public/assets/home-interiors/`. Three parts of the layout are for it:

- `loose`: the pieces among `decos` that are furniture too (the sofa in the measured house), taken out with `furniture`.
- `home`: `rooms` (one floor height each, 6 px off the walk line at most, so a sloping floor is several that touch; `walls` where a picture may hang, never over a door or glass; `ceiling` where a lamp may; `outdoors`), `gardens` (the spots, each with its own x; `y` only for a bed drawn off the walk line; `tall` where a tree has sky over it), `pen` (flat ground) and `night` where the model home's row has none.
- `inRow`: its yard's `sign` and where you `arrive`, for when the home stands in a row (`opens` in `js/model-home.js`).

`tests/model-home-interior.test.js` checks all of it. The streets that wait to open are in `WAITING_QUARTERS`; `node tools/build-rebuilt-rooms.mjs --waiting=<folder>` writes them, and everything that changes on the day they open, outside the game (`tools/waiting-streets.mjs`; its `routeWaiting(page)` plays them in Chrome). To open them: move the entry into `QUARTERS`, set `QUARTER_ENDS_OPEN` to true, run `tools/build-rebuilt-rooms.mjs`, then the builders under "After adding one" and `tools/build-realtime-quarters.mjs`. Tests that hold a quarter street to one signpost change with it.

## Look at it

    node tools/model-home/shots.mjs <layout> --out <folder> [--rooms] [--ends] [--seats] [--play] [--ref <picture.png>]

`--rooms` draws the whole street and every room (3 seconds, run it after every change), `--ref` puts the saved picture under it, `--ends` walks to both ends of every floor (feet on it, not beside it?), `--seats` sits your Glitch on every seat, two side by side and lying down, `--play` stands you in each room. Look at every one.

## What the shared tests check

`node --test tests/i441-model-home.test.js` runs all of it on every row: the street is what the builder writes; every sprite is art the game has; every floor walks end to end both ways, its last step at each end inside `drawn`, and no jump, triple jump or spinach jump comes to rest off a drawn floor or leaves the world; stairs lead to each other; every floor reaches the front door; the sign and the front door lead to each other, on an open road, on a post of five arms at most (the two Aranna homes are the one exception, by name: all of Aranna is street projects' roads, so theirs opens with Vaaka Kala's); every seat is reachable, seats you on its line and holds two if it is a couch; no furniture stands in front of a door; no snow indoors; nothing spawns. A home with ladders must also be climbed in Chrome, on and off at both ends. A ladder reaches its upper floor's line exactly (`h` is one floor's y less the other's), and that line sits at the top edge of whatever the picture draws in front of the hole (`mp`), so you walk behind its grass and climb down behind it.

## After adding one

These know streets by name and are rebuilt, not edited: `tools/build-signpost-graph.mjs`, `tools/build-street-arrivals.mjs`, `tools/builder/deco-catalog.mjs`, `deco-palette.mjs`, `style-profile.mjs` and `calibrate.mjs` beside it (the last takes four minutes), `tools/badge-parts/build.mjs`, `tools/ground-line/build.mjs` (two minutes), `tools/loading-strips/build.mjs --only <the home>,<the sign's street>`, `tools/street-ext/rekey.mjs --from=HEAD` and `tools/street-ext/build.mjs` (once per commit: the arm changes the sign's street file). Then `tools/data-versions`, `tools/module-keys`, `tools/inventory` (only after module-keys, or it loses the skills), `tools/encyclopedia`, `tools/world-map`, `tools/build-restoration.mjs`, `tools/data-versions` and `tools/module-keys` once more, `tools/play-online`.

The realtime server refuses a street it has not heard of: `tools/build-realtime-streets.mjs`, `-entries`, `-street-ids` and `-projects`, and one more in `streetgate_test.go`'s count. The game's own tests count homes from the registry.

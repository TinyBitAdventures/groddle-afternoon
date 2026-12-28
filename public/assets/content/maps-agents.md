# Building maps with an AI agent

This page is for an AI agent (or a person) building a community map for Groddle Afternoon on behalf of a player. It assumes no other context. Read it all once before you start.

Groddle Afternoon is a web game made from Tiny Speck's art, which they gave to the public domain (CC0). Players can make their own maps of streets in the map maker at `/maps/make/`. With a map key, an agent can do the same work over plain HTTP: make a map, lay out streets, upload its own pictures, check the map and hand back a link to play it.

The map maker is open to every player whose reports have helped the game, plus a few players on a tester list. A key works only while its player can use the map maker and the map maker is on. Nothing you make is public: a map is the player's own until they share it in the map maker, and shared maps are listed at `/maps/`, where anyone can see them and vote.

Two ways to work, used side by side on this page:

- **Raw HTTP**: every route below, with `curl` examples. Enough on its own for layout and art.
- **The command line**: `tools/builder/cli.mjs` in the public game repo, in maps mode. It builds the ops for you (template streets, signposts that face each other, ground pieces), checks the allowlist before sending, and runs the validator. Recommended.

## Contents

1. What a map is
2. Getting a key
3. Setting up
4. The routes
5. The ops
6. Limits and the allowlist
7. Streets that play well
8. Stand it on the ground
9. Making the art
10. The worked loop
11. When something goes wrong

## 1. What a map is

A **map** (the routes call it a draft, or a zone) is one JSON document:

| Part | What it is |
|---|---|
| `id` | made by the site: `m<user id>-<6 hex>`, for example `m7-a1b2c3` |
| `title` | the map's name, 1 to 48 characters |
| `rev` | the revision, one higher after every saved batch of ops |
| `hub` | the region the streets sit in: always hub `899`, named after the map (the site keeps it so) |
| `streets[]` | up to 8 streets: `{key, street, population}` |
| `items`, `badges`, `stations`, `recipes`, `shops`, `buffs`, `quests`, `journal` | the map's own things to find, earn, make, sell and do, and what its journal is called, if you want them |
| `assets{}` | one provenance row for every picture the map uses |

A **street** is a wide picture you walk through from left to right (or climb up), made of:

- **layers**: `sky`, `bg_1`, `bg_2` (far back), `middleground` (where you walk), `middleplus` and `foreground` (in front). Back layers move slower than the middleground when the camera moves (parallax).
- **decos**: the pictures placed on a layer. Each has a `sprite` (the picture's name), `x`, `y`, `w`, `h`, `z` (stacking order within the layer), `r` (degrees) and optionally `flip`, `alpha` (how solid, 0.05 to 1) and `frame` (`[x, y, w, h]`: the part of the picture it shows, in the picture's own px, so one uploaded sheet can hold many pieces; pack small pieces together and a street loads one file instead of forty).
- **platforms**: the lines you stand on. A platform is a line from `x1,y1` to `x2,y2`. Decos are only pictures: without a platform under it, a ledge you can see is not a ledge you can stand on.
- **barriers** (walls) that stop you walking through, and **ladders** you climb with Up.
- **signposts**: the only way between streets. Each arm of a signpost is a **connect** that names another street of the same map by its `tsid`, and where you `arrive` there.
- **population**: what lives there (`npc_piggy`, `trant_fruit`, `rock_metal_1` and more) and how many quoins (the coins that float about). The game places them on the floors at play time.
- **creatures**: your own animals and moving things, drawn as a sheet of frames, that stand, stroll, swim, pass by or climb a tree, and answer a click with a trick and a line.
- **gadgets**: lava, mud or deep water that tosses players back out, steam that lifts them, rafts and lifts that carry them, floors that come and go.
- **emitters** (steam, lava, embers, falling leaves or snow) and a **rumble** (the camera shakes now and then), if you want them.

Coordinates:

| Thing | Space | Anchor |
|---|---|---|
| platforms, walls, ladders, signposts, middleground decos | world: x across, y up is negative. A street's `bounds` are `{l, r, t, b}`, usually `b` 0 and `t` -1000 | a deco's bottom-centre; a signpost's and a ladder's bottom-centre; a wall's top and `h` down |
| decos on every other layer | the layer's own space, 0 to its `w` across and 0 to its `h` down | bottom-centre |
| a connect's `arrive` | screen: `x - bounds.l`, `y - bounds.t` | where the feet land |

So on a street with bounds `l -1500, t -1000`, a floor at y -60 runs along the bottom, and a ledge at y -190 is 130 px above it.

## 2. Getting a key

The player makes the key, never the agent:

1. The player signs in and opens the map maker at `/maps/make/`.
2. They open **Agent access** and press **Make a key**. The key looks like `gmk_0123456789abcdef_` followed by 43 letters, digits, `-` and `_`.
3. It is shown **once**. They copy it and give it to you privately.

A key never expires. A player has one key at a time: **Make a new key** replaces the old one at once, and **Revoke** ends it. The map maker lists when the key was made and last used. A key stops working if the player leaves the tester list or the map maker is turned off.

Treat the key like a password. Keep it in an environment variable, never in a file you commit, a log, a chat message to anyone else, or a URL.

What a key can do: everything the player can do to their own maps in the map maker, through the routes below. What it can never do: touch anyone else's maps, share or unshare a map, make or revoke keys, or reach any other part of the site.

## 3. Setting up

For raw HTTP you need `curl` (or any HTTP client) and the key:

```sh
export GRODDLE_MAP_SITE=https://groddleafternoon.com
export GRODDLE_MAP_KEY=gmk_...        # the player's key
```

Every request carries the key in one header:

```
Authorization: Bearer gmk_...
```

If your HTTP host drops `Authorization`, send `X-Groddle-Map-Key: gmk_...` instead.

For the command line, clone the public game repo and use Node 22 or later:

```sh
git clone https://github.com/TinyBitAdventures/groddle-afternoon
cd groddle-afternoon
node tools/builder/cli.mjs --site "$GRODDLE_MAP_SITE" me
```

The CLI reads the key from `GRODDLE_MAP_KEY` (or the variable `--map-key-env NAME` names). With `GRODDLE_MAP_SITE` set you may leave `--site` out. It remembers the last map you made or named, so `--draft <id>` is only needed to switch maps. Add `--json` to any command for machine-readable output. `node tools/builder/cli.mjs help` lists everything.

The examples below write `cli` for `node tools/builder/cli.mjs --site "$GRODDLE_MAP_SITE"`, and `$API` for `$GRODDLE_MAP_SITE/wp-json/groddle/v1/maps`:

```sh
API="$GRODDLE_MAP_SITE/wp-json/groddle/v1/maps"
AUTH="Authorization: Bearer $GRODDLE_MAP_KEY"
```

## 4. The routes

Every route answers JSON. An error is always `{"code", "message", "data": {"status", ...}}`. Read `message`: it says what to do.

### GET /wp-json/groddle/v1/maps/me

Who the key belongs to here: whether they may make maps, their maps, and the limits.

```sh
curl -s "$API/me" -H "$AUTH"
```

```json
{"enabled": true, "allowed": true, "reason": null, "drafts": [], "maxDrafts": 5,
 "limits": {"streets": 6, "boundsW": 6000, "boundsH": 3000, "opsPerBatch": 200, "...": "..."},
 "hubId": "899", "key": {"id": "0123456789abcdef"}}
```

CLI: `cli me`

### GET /wp-json/groddle/v1/maps/guide

What an agent needs in one answer: the limits and rates, the art rules, the templates, every op and whether a map may use it, the shipped streets' size and layer bands, and where the deco library is (`decoCatalog`, `decoArt`).

```sh
curl -s "$API/guide" -H "$AUTH"
```

```json
{"format": "groddle-maps-guide/1", "readme": "/maps/agents.md",
 "limits": {"...": "..."}, "maxDrafts": 5, "hubId": "899",
 "rates": {"writesPerMinute": 20, "artPerMinute": 10, "artPerHourByKey": 20, "readsPerMinuteByKey": 120},
 "templates": [{"id": "meadow", "name": "Meadow", "height": 1000, "roles": ["sky", "bg", "middleground", "middleplus"]}],
 "ops": [{"op": "deco.add", "allowed": true, "checked": "the sprite is library art or your own upload into this map"},
         {"op": "hub.set", "allowed": false, "why": "A map keeps its own hub: ..."}],
 "layerRoles": {"sky": {"z": [-4, -13, -1], "widthOfStreet": [0.67, 0.75, 0.9], "...": "..."}},
 "decoCatalog": "/assets/content/deco-catalog.json", "decoArt": "/assets/decos/groddle/<name>.webp"}
```

CLI: `cli guide` (and `cli decos <words>` searches the deco library, `cli style` prints the layer bands).

### GET /wp-json/groddle/v1/maps/drafts

The player's maps (not archived).

```sh
curl -s "$API/drafts" -H "$AUTH"
```

```json
{"drafts": [{"id": "m7-a1b2c3", "title": "Mossy Hollow", "rev": 6, "state": "draft",
  "streets": [{"key": "lane", "tsid": "GZ4K2J9QX0TZ3AB", "label": "Mossy Lane"}],
  "hub": {"id": "899", "name": "Mossy Hollow"}, "owner": 7, "basedOn": null, "shared": false,
  "updatedAt": "2026-11-29T12:00:00Z"}], "maxDrafts": 5}
```

CLI: `cli drafts`

### POST /wp-json/groddle/v1/maps/drafts

A new map. The site picks its id and makes its hub. Send `fork` with a shipped street's tsid to start from a copy of one of the game's streets instead of an empty map.

```sh
curl -s -X POST "$API/drafts" -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"title": "Mossy Hollow"}'
```

```json
{"format": "groddle-zone/1", "id": "m7-a1b2c3", "title": "Mossy Hollow", "rev": 1,
 "hub": {"id": "899", "name": "Mossy Hollow"}, "streets": [], "edits": [], "assets": {}}
```

A player may have 5 maps (429 `maps_quota` past that: archive one). A title over 48 characters, with rude words, the word "glitch" or an em dash is 400 `maps_bad_title`.

CLI: `cli new --title "Mossy Hollow"` (or `--fork GLI2V0UN7RD1T2J`)

### GET /wp-json/groddle/v1/maps/drafts/{id}

The whole map. The `ETag` header is its rev in quotes (`"6"`); send `If-None-Match: "6"` and an unchanged map answers 304.

```sh
curl -s -i "$API/drafts/m7-a1b2c3" -H "$AUTH"
```

CLI: `cli pull --out map.json` writes it to a file.

### POST /wp-json/groddle/v1/maps/drafts/{id}/ops

Every change is a batch of ops (section 5), sent with the rev you last read in `If-Match`. A batch is all or nothing.

```sh
curl -s -X POST "$API/drafts/m7-a1b2c3/ops" -H "$AUTH" -H 'Content-Type: application/json' \
  -H 'If-Match: "6"' \
  -d '{"note": "a ledge", "ops": [
    {"op": "platform.add", "street": "lane", "platform": {"x1": 250, "y1": -180, "x2": 450, "y2": -180, "pc_perm": -1}}
  ]}'
```

```json
{"rev": 7, "changed": ["lane/plat_2"]}
```

Answers you will meet:

| Status and code | Meaning | What to do |
|---|---|---|
| 428 `builder_rev_required` | no If-Match | send it |
| 409 `builder_rev_conflict` | the map changed since you read it (`data.rev` is the rev now) | read the map again, rebuild the batch, send it again |
| 422 `builder_invalid` | an op does not apply (`data.op` is its index, `data.reason` why) | fix that op |
| 403 `maps_op_not_allowed` | the allowlist refused it (section 6) | change the op |
| 413 `builder_too_large` | over a limit (the batch, the map's size) | send less |
| 429 `maps_rate` | too many writes (`Retry-After` says when to try again) | wait, then send it again |

CLI: every editing command (`street add`, `place`, `set`, `rm`, `platform`, `wall`, `ladder`, `signpost`, `connect`, `arrivals`, `populate`, `effect`, `rumble`, `ground`, `ops <file.json>`) sends one batch this way, and reads the map again on a 409.

### POST /wp-json/groddle/v1/maps/drafts/{id}/art

Your own picture into the map (section 9 says how to make one). One picture a request, as base64 inside JSON. The site checks it exactly as it checks art from the map maker's Upload art form, and keeps it as WebP.

```sh
FILE2=$(base64 -w0 mossy_stump.png)
curl -s -X POST "$API/drafts/m7-a1b2c3/art" -H "$AUTH" -H 'Content-Type: application/json' \
  -d "{\"name\": \"mossy_stump\", \"file2\": \"$FILE2\", \"dedicateCC0\": true,
       \"tool\": \"the image model you used\", \"prompt\": \"what you asked it for\"}"
```

```json
{"report": {"ok": true, "findings": []}, "kept": true, "name": "gz_u7_mossy_stump",
 "asset": {"origin": "player", "licence": "CC0-1.0", "author": "Zz Ada", "sha256": "9f2c...", "w": 240, "h": 180, "intake": "in-..."},
 "op": {"op": "asset.set", "name": "gz_u7_mossy_stump", "asset": {"...": "..."}},
 "usage": {"pieces": 1, "bytes": 18234}}
```

Body fields: `name` (lowercase words joined by `_`; the site stores it as `gz_u<user id>_<name>`), `file2` (the picture, PNG or WebP), `dedicateCC0` (must be `true`, see below), and optionally `file3` (a 3x copy, exactly 1.5 times `file2`'s size), `tool`, `prompt`, `inputs` (a list) and `role` (the layer it is for: `sky`, `bg`, `middleground`, `middleplus`, `foreground`).

Sending `"dedicateCC0": true` says, for the player: "I made this art, or it is already CC0, and I dedicate it to the public domain (CC0)." Only send it when that is true (section 9).

A picture named `cover` (or ending in `_cover`) is the map's picture on its card at `/maps/`: 1280 by 544 px, no words needed. It does not have to stand on a street.

The upload keeps the picture but does not put it in the map yet: send the answer's `op` through the ops route, then name `gz_u7_mossy_stump` as a deco's sprite.

| Status and code | Meaning |
|---|---|
| 400 `maps_art_cc0` | `dedicateCC0` was not `true` |
| 400 `maps_art_bad_name` | the name is not lowercase words joined by `_` |
| 422 `builder_asset_refused` | a check failed: `data.report` says which and why |
| 409 `builder_asset_name_taken` | that name holds another picture |
| 409 `maps_art_removed` | a moderator removed that picture |
| 413 `maps_art_quota` | the map has 160 pieces or 32 MB of its own art |
| 413 `builder_too_large` | the request is over 7,000,000 bytes (keep a file under about 5 MB) |
| 429 `maps_rate` | more than 10 uploads a minute, or 20 an hour through a key |

CLI: `cli asset add mossy_stump.png --name mossy_stump --dedicate-cc0 --tool "..." --prompt "..."` (uploads, then sends the op).

### GET /wp-json/groddle/v1/maps/drafts/{id}/art

The map's own pictures and how much of the quota they use.

```sh
curl -s "$API/drafts/m7-a1b2c3/art" -H "$AUTH"
```

```json
{"art": [{"name": "gz_u7_mossy_stump", "label": "mossy_stump", "sha256": "9f2c...", "w": 240, "h": 180,
  "bytes": 18234, "url": "/maps-art/m7-a1b2c3/9f2c...", "placed": true}],
 "usage": {"pieces": 1, "bytes": 18234}, "artPieces": 160, "artMB": 32}
```

CLI: `cli assets`

### POST /wp-json/groddle/v1/maps/drafts/{id}/validate

The checks the map maker runs (can every signpost be reached, does anything float, is all the art allowed) are the game's own validator, written in JavaScript. The site does not run it: this route answers 501 with what the validator needs that the map does not hold.

```sh
curl -s -X POST "$API/drafts/m7-a1b2c3/validate" -H "$AUTH" -H 'Content-Type: application/json' -d '{}'
```

```json
{"code": "maps_validate_local", "message": "...", "data": {"status": 501, "how": "...",
  "context": {"rev": 7, "profile": "community", "owner": 7, "artUsage": {"pieces": 1, "bytes": 18234},
              "basedOn": null, "ownLabels": []}}}
```

Run the validator on your machine with the public game repo. The CLI does all of it (asks this route, pulls the map, validates with the community profile):

```sh
cli validate          # exit 0: no errors; exit 1: errors to fix
```

```
rev 7 (checked here, with the community profile): 0 fatals, 1 error, 0 warnings, 4 notes
error PHY-003 lane/signpost_1  Signpost signpost_1 (to Hollow End) cannot be reached from the arrival at 150, 940.
        Lower the ledge under the post to 134 px or less above the floor, or add a ladder.
```

Each finding has a `rule`, a `severity` (`fatal`, `error`, `warn`, `info`), where it is (`at`), a `message` and usually a `fix`. Fix every fatal and error. Warnings are worth a look; notes are style advice.

### GET /wp-json/groddle/v1/maps/drafts/{id}/play

The map as the game loads it to play. The agent uses it to check the map opens; the person plays it in their browser.

```sh
curl -s "$API/drafts/m7-a1b2c3/play" -H "$AUTH"
```

```json
{"draft": {"id": "m7-a1b2c3", "title": "Mossy Hollow", "rev": 7}, "keys": {"lane": "GZ4K2J9QX0TZ3AB", "end": "GZ7M1P0R2S3T4UV"},
 "streets": {"...": "..."}, "art": {"gz_u7_mossy_stump": {"sha256": "9f2c...", "url": "/maps-art/m7-a1b2c3/9f2c..."}}, "edits": []}
```

The play link to hand back to the person (they open it signed in):

```
https://groddleafternoon.com/play/?mapdraft=m7-a1b2c3&street=lane
```

CLI: `cli play --street lane` checks the route and prints the link.

### POST /wp-json/groddle/v1/maps/drafts/{id}/archive

Puts a map away. It leaves the list and no longer counts toward the 5.

```sh
curl -s -X POST "$API/drafts/m7-a1b2c3/archive" -H "$AUTH"
```

```json
{"id": "m7-a1b2c3", "state": "archived"}
```

CLI: `cli archive m7-a1b2c3`

### GET /wp-json/groddle/v1/maps/shared

The maps testers have shared (the player's own included). Useful for ideas; a key can play them but never change them.

```sh
curl -s "$API/shared" -H "$AUTH"
```

```json
{"maps": [{"id": "m8-0f3a9c", "title": "Ember Steps", "author": {"id": 8, "name": "Zz Bea"},
  "basedOn": null, "streets": [{"key": "foot", "tsid": "GZ...", "label": "Ember Foot"}], "updatedAt": "..."}]}
```

CLI: `cli shared`

### Rates

| What | How many |
|---|---|
| writes (new maps and ops batches), shared with the player's own session | 20 a minute |
| uploads | 10 a minute, and 20 an hour through a key |
| every other call with a key | 120 a minute |

Over any of them: 429 `maps_rate` with a `Retry-After` header (seconds). Wait that long and send the same request again. The CLI waits for you.

A key that is not live answers 401 `maps_key_refused` (`data.reason`: `shape`, `unknown` or `revoked`): ask the player for a new one. 403 `maps_not_allowed` means the player is not on the tester list (any more). 404 `maps_disabled` means the map maker is off. 404 `maps_not_found` is a map that is not the player's, or is archived.

## 5. The ops

An op is a small JSON object. A street is named by its `key`, a deco or a line by its `id`. Leave `id` out when adding something and the site gives it the next free one (`plat_3`, `d_12`, `signpost_2`).

**Add a street.** The CLI makes a whole street from a template (`meadow`, `tall`, `forest`, `cave`, `blank`) with its layers, sky colours, a floor and its ground pictures. Do this:

```sh
cli street add --key lane --label "Mossy Lane" --template meadow --width 3000
```

Over raw HTTP, `street.add` takes the whole street. A blank street, 2000 by 1000, with a floor and its ground picture (the `asset.set` gives that picture its provenance row first; `tsid` is yours to pick: `GZ` and 13 capitals or digits, different for every street):

```json
{"ops": [
  {"op": "asset.set", "name": "evenground_platform_long",
   "asset": {"origin": "tinyspeck-cc0", "licence": "CC0-1.0", "source": "groddle1.swf#evenground_platform_long"}},
  {"op": "street.add", "street": "lane", "draftStreet": {"key": "lane", "population": {"counts": {}}, "street": {
    "source": "groddle-builder m7-a1b2c3", "tsid": "GZ4K2J9QX0TZ3AB", "label": "Mossy Lane",
    "hubId": "899", "hubName": "Mossy Hollow",
    "bounds": {"l": -1000, "r": 1000, "t": -1000, "b": 0},
    "gradient": {"top": "69AFC9", "bottom": "FFE552"},
    "platforms": [{"id": "plat_1", "x1": -980, "y1": -60, "x2": 980, "y2": -60, "pc_perm": -1, "item_perm": -1}],
    "layers": [{"id": "middleground", "name": "middleground", "z": 0, "w": 2000, "h": 1000, "decos": [
      {"id": "d_1", "sprite": "evenground_platform_long", "x": -402, "y": -10, "w": 1215, "h": 67, "z": 0, "r": 0},
      {"id": "d_2", "sprite": "evenground_platform_long", "x": 403, "y": -10, "w": 1215, "h": 67, "z": 1, "r": 0}]}],
    "signposts": [],
    "stats": {"platformCount": 1, "layerCount": 1, "decoCount": 2, "signpostCount": 0}}}}
]}
```

**Place a picture** (`deco.add`). Every sprite needs an `assets{}` row: for a Tiny Speck deco, an `asset.set` with origin `tinyspeck-cc0`, licence `CC0-1.0` and its `source` from the deco catalog; for your own art, the `op` the upload answered.

```json
{"op": "deco.add", "street": "lane", "layer": "middleground",
 "deco": {"sprite": "bush_3", "x": 300, "y": -60, "w": 260, "h": 92, "z": 5, "r": 0}}
```

**Somewhere to sit** (`seat` on a deco). A chair, stool or couch you placed can be sat on: `"seat": {"kind": "chair", "y": 0.5, "w": 0.6, "label": "Bar stool"}`. `y` is how far up the picture the seat is (0 its foot, 1 its top), `w` how much of its width is seat, `x` moves it off the middle (-0.5 to 0.5). `kind` is `chair` (one sitter) or `couch` (several, and you can lie down). Stand it on or close behind the floor people walk on, not turned.

CLI: `cli place --street lane --sprite bush_3 --x 300 --y -60` (it adds the asset row and a sensible size).

**Change or remove something:**

```json
{"op": "deco.set", "street": "lane", "id": "d_4", "set": {"sprite": "gz_u7_mossy_stump", "w": 120, "h": 90}}
{"op": "deco.remove", "street": "lane", "id": "d_4"}
{"op": "platform.set", "street": "lane", "id": "plat_2", "set": {"y1": -150, "y2": -150}}
{"op": "street.set", "street": "lane", "set": {"label": "Mossy Lane", "gradient": {"top": "4A6E8F", "bottom": "F2C879"}}}
{"op": "layer.set", "street": "lane", "layer": "bg_1", "set": {"filters": {"blur": 2, "saturation": -20}}}
{"op": "zone.set", "set": {"title": "Mossy Hollow"}}
```

CLI: `cli set lane/d_4 sprite=gz_u7_mossy_stump w=120 h=90`, `cli rm lane/d_4`, `cli set lane label="Mossy Lane"`. Moving a line with `set` carries the signposts standing on it.

**Lines you stand on, walls, ladders:**

```json
{"op": "platform.add", "street": "lane", "platform": {"x1": 250, "y1": -180, "x2": 450, "y2": -180, "pc_perm": -1}}
{"op": "barrier.add", "street": "lane", "barrier": {"x": 1400, "y": -400, "h": 340, "pc_perm": null}}
{"op": "ladder.add", "street": "lane", "ladder": {"x": 600, "y": -60, "w": 60, "h": 300}}
```

`pc_perm` on a platform: `-1` a floor you stand on, `0` soft (you pass through), `1` or `null` a ceiling that stops your head. A ladder is only a climb zone: it draws nothing unless it has a `tiling` or a ladder picture over it (the CLI's `ladder` adds Tiny Speck's wooden ladder tiling).

CLI: `cli platform --street lane --from 250,-180 --to 450,-180`, `cli wall --street lane --x 1400 --y -400 --h 340`, `cli ladder --street lane --x 600 --y -60 --h 300`.

**Signposts between streets.** A signpost stands on a floor; each arm (connect) names another street of this map by tsid, and `arrive` is where you land there, in that street's screen space, on a floor:

```json
{"op": "signpost.add", "street": "lane", "signpost": {"x": 1350, "y": -60, "w": 150, "h": 200, "connects": []}}
{"op": "connect.add", "street": "lane", "signpost": "signpost_1",
 "connect": {"tsid": "GZ7M1P0R2S3T4UV", "label": "Hollow End", "hub_id": "899", "arrive": {"x": 150, "y": 940}}}
```

Every road should go both ways: give the other street a signpost back. The CLI does both posts, on the facing ends, with the arrivals worked out:

```sh
cli connect lane end          # a post at lane's right end and end's left end, each pointing at the other
cli arrivals --posts          # after moving posts or floors: stand posts on their floors, land every arm again
```

**Who lives there:**

```json
{"op": "population.set", "street": "lane", "population": {"counts": {"npc_piggy": 2, "trant_fruit": 1}, "quoins": 6}}
```

Classes: `npc_piggy`, `npc_chicken`, `npc_butterfly`, `npc_salmon`, `npc_firefly`, `npc_sloth`, `npc_fire_dragon`, `trant_fruit`, `trant_bean`, `trant_bubble`, `trant_egg`, `trant_gas`, `trant_spice`, `wood_tree`, `paper_tree`, `rock_metal_1`, `rock_beryl_1`, `rock_dullite_1`, `rock_sparkly_1`, `dirt_pile`, `dust_trap`, `peat_1`, `mortar_barnacle`, `jellisac`, `ice_knob`, `garden`, `street_spirit`.

CLI: `cli populate --street lane npc_piggy=2 trant_fruit=1 --quoins 6`

**Effects:**

```json
{"op": "emitter.add", "street": "lane", "emitter": {"kind": "steam", "x": 800, "y": -60, "rate": 6, "height": 220, "period": [6, 10], "burst": 3}}
{"op": "street.set", "street": "lane", "set": {"rumble": {"every": [14, 30], "duration": 1.6, "strength": 6}}}
```

Leaves, petals or snow drifting down (`fall`): `x`, `y` is the middle of the line they fall from, `w` how wide it is (40 to 6000), `height` how far down they go (up to 3000), `speed` px a second, `sway` px from side to side. `sprite` is one leaf, and `frame` crops it out of a sheet. `rate` is a second over the whole width; only the stretch near the camera is ever drawn, and that is what counts against the 150 alive. Put one on a front layer and one on the middleground for depth.

```json
{"op": "emitter.add", "street": "lane", "emitter": {"kind": "fall", "layer": "middleground", "x": 0, "y": -900, "w": 2000, "height": 840, "rate": 6, "size": 16, "sway": 40, "speed": 55}}
```

CLI: `cli effect --street lane --kind steam --x 800 --y -60`, `cli rumble --street lane`.

**Creatures** (your own animals and moving things). Upload a picture first: one drawing, or a sheet of frames in an even grid, read left to right and down, every frame the same size with the feet at its bottom middle. Then place it:

```json
{"op": "creature.add", "street": "lane", "creature": {
  "sprite": "gz_u7_goat", "x": 300, "y": -70, "w": 120, "h": 90, "z": 25,
  "sheet": {"cols": 8, "rows": 4},
  "clips": {"idle": {"from": 0, "count": 8, "fps": 6}, "walk": {"from": 8, "count": 8, "fps": 12},
            "hello": {"from": 16, "count": 8, "fps": 10}, "eat": {"from": 24, "count": 8, "fps": 8}},
  "move": {"kind": "walk", "from": 180, "to": 420, "speed": 36}, "rest": [4, 10], "habits": ["eat"],
  "name": "Trousers", "about": "Goat, ate the sign", "says": ["There was a sign. It was delicious."],
  "verbs": [{"label": "Offer your map", "clip": "eat", "says": "Tastes like Tuesday."}]}}
```

- `w`, `h` is the size one whole frame is drawn at; draw it facing right. `z` is its place among the layer's decos: a fence at `z` 30 stands in front of a goat at 25, which stands in front of a shed at 12.
- Clips: `idle` loops while it stands, `walk` while it moves, `hello` plays when a player says hello, `come` once as its `when` brings it (a box tumbling off a shelf); any other name is a trick for `habits` (now and then, by itself) and `verbs`.
- `move.kind`: `walk` strolls between two x's and rests; `float` swims or flies to and fro, bobbing `rise` px; `pass` crosses from `from` to `to`, waits, and comes round again (a train, a cloud); with its `x` between the two it starts there, and several with the same speed and the same `rest` (`[2, 2]`) keep their distance, as parcels on a belt. Leave `move` out and it stays put.
- `{"kind": "path", "points": [[x, y, wait], ...], "speed": 90, "loop": "back"}` goes from point to point, 2 to 12 of them, needing no floor (`loop` `round` goes on from the last to the first; `once` stops at the last, and starts over each time its `when` brings it back: a forklift that comes when the pallet is full). On a leg steeper than 60 degrees it plays its `climb` clip, upside down on the way down, and `cling` while it waits on one: draw both facing the trunk on its right. That is a squirrel and its tree. `clips` gives its points work, one for each in the same order: `"clips": [{"wait": "lift", "walk": "carry"}, {"wait": "put"}]` lifts at the first, carries to the second, puts down there and walks back in its own `walk`. A `wait` clip starts as it arrives and is held at its end, or goes round again when the wait is at least twice as long. Two routes whose waits and distances take the same time keep step, so give a loader and its truck the same round. `"ease": true` brakes for the points it waits at and gathers way after them, in the same time: a truck, not a squirrel.
- A `name` makes it someone: a click opens its menu, and the map gets a **field guide** that counts who the player has met (`"guide": false` leaves a named thing, a fountain say, out of it). Without a name it is scenery.
- `"click": true` saves the menu: a click does the first of its verbs that can be done now, and says hello when there is none. Put what matters most first and give each verb `"hide": true`, so there is one thing to do and it is the right one. A right-click or a long press still opens the whole menu. When there is nothing to do yet it says hello, and what it is short of is said with it ("Bring this first: Fig (0 of 2)."): so let its `says` tell where that grows. Say hello is in a menu only for someone with `says` of their own, or with no other verb.
- Do not give every animal the same two verbs. A Piggy wants petting before you nibble it, a Butterfly wants lotion before you milk it, a Chicken only wants squeezing. Let a few do a lot, most do a thing or two in a way of their own (a trance to brush it in, a gamble, a nap, a bow first, something that falls at its feet later), and some do nothing at all but live there. Give every row a price or a pay (`energy`, `mood`, `img`, up or down), and let what one animal does to you matter to the next: a buff (below) is how a lick makes fluff stick to you.
- A player walks right up to an animal before doing anything with it, as near as the clip it plays reaches: a tongue, a paw or a wing in a cropped sheet (`rects`) lands on them.
- `"glow": true` makes it a light: hidden by day, it comes up as the sky darkens (a lamp's glow, drawn on black or transparent). `"flicker": true` with it wavers, as a fire's light does.
- To save space pack the frames yourself: `"sheet": {"w": 300, "h": 220, "rects": [[x, y, w, h, ox, oy], ...]}`, each frame's box in the picture and where it sits in the whole `w` by `h` frame, all in the picture's own pixels.
- Its verbs play and talk, and may give things, cost energy and pay iMG (below). All of it is real while the map is played, and none of it leaves the map. The words follow the same rules as titles.
- `"ground": true` in a `walk`'s `move` makes it go up and down with the floor under it and turn back at a drop.
- Where players start: `{"op": "editor.set", "street": "lane", "editor": {"spawn": {"x": 700, "y": 940}}}` (screen space, on a floor, as an arrival). The first street of the map is the one that opens.
- Indoors: `{"op": "street.set", "street": "lane", "set": {"ownLight": true}}` keeps a street out of the night.

**A routine: animals worth getting to know.** The best animals are not a joke you click once. They want something first, turn you down until they have it, remember you, make something, and only talk to you once they trust you. Everything here is optional and lasts for the visit. A map with quests or a rucksack (below) remembers it in the visitor's own browser; nothing is ever saved to the player.

```json
{"op": "creature.set", "street": "lane", "id": "creature_4", "set": {
  "name": "Mabel", "about": "Hen, reserves judgement", "friend": "trusts",
  "shy": {"run": 240, "back": 3, "hide": "tuck"},
  "near": {"dist": 200, "when": ["has:bun"], "says": ["Is that a bun? Is that for ME?"], "rest": 30},
  "moods": [
    {"when": ["trusts"], "says": ["You came back. With hands and everything."], "about": "Hen, a friend"},
    {"when": ["!trusts"], "says": ["Bawk?", "Bawk."], "refuse": "turn"}],
  "verbs": [
    {"label": "Pet", "clip": "hello", "says": "Bawk.", "sets": ["petted"], "sound": "PET_PIGGY"},
    {"label": "Offer a bun", "clip": "eat", "needs": ["petted"], "takes": "bun",
     "refuse": {"says": "Bawk! (It wants a pet first.)"},
     "says": "Oh. OH.", "sets": ["trusts"], "once": true,
     "after": {"secs": 20, "says": "I made you this.", "gives":
       {"id": "egg", "name": "Spotted egg", "pic": {"sprite": "gz_u7_egg", "w": 30, "h": 36}}}},
    {"label": "Ask a favour", "needs": ["trusts"], "why": "You hardly know each other.", "says": "Go on, then."}]}}
{"op": "creature.set", "street": "lane", "id": "creature_5", "set": {
  "name": "Bun cart", "guide": false, "verbs": [
    {"label": "Take a bun", "gives": {"id": "bun", "name": "Warm bun", "pic": {"sprite": "gz_u7_bun", "w": 34, "h": 30}}}]}}
```

- **Flags** are what it remembers: your own lowercase words (`petted`). `needs` and `when` list what must hold: `"petted"`, `"!asleep"` (not), `"map:bell_rung"` (remembered by the whole map), `"has:bun"` (it is in the visitor's hands). `sets` puts flags up, or takes one down: `"-hungry"`. `met` comes by itself with a hello, `hiding` while it hides.
- **Things.** A visitor holds one thing at a time. `gives` puts one in their hands, `takes` uses it up by its `id`. A thing put down, or swapped, lies where they stood, so nothing is ever lost. `pic` may crop a sheet with `"frame": [x, y, w, h]`.
- **Not yet.** While `needs` are not met: `refuse` (they may try, and are told off), or `why` (the verb is greyed, with this reason), or `"hide": true` (it is not on the menu whenever it can't be done), or `"hide": "needs"` (not on the menu until the needs hold, then greyed while something is still to be brought). When only the thing is missing the game says which one to bring.
- **Later.** `after` happens `secs` seconds on, even if they have left the street; what it `gives` waits at the animal's feet.
- **Moods.** The first whose `when` holds is the one it is in: its lines (`says`), its words under the name (`about`), the clips it stands, walks, greets and refuses in (`idle`, `walk`, `hello`, `refuse`), and `still` to stop it strolling.
- **Manners.** `near` notices a visitor within `dist` px. `shy` hides from anyone running about within `run` px, and comes out once they stand still for `back` seconds: in the clip `hide`, held at its end, or out of sight without one. `friend` names the flag that means you are friends, and the field guide counts them.
- **Swooping.** `"swoop": {"range": 700, "every": [5, 9], "clip": "dive", "mood": -2, "says": ["KRAAK!"]}` makes a bird that will not leave people alone: every 5 to 9 seconds it dives at whoever is within 700 px and goes back to its rounds. A peck costs a little `energy` or `mood` (0 to -20 each, and never the last of it). Whoever keeps moving is often missed, and whoever sits or lies down is left alone (`"sitting": true` if not). Nobody is swooped at while they talk, work or read a window. `"foiled": {"when": ["wearing:saucepan"], "says": ["BONG."]}` lets something protect you. To have it wear out, add `"lasts": 10, "breaks": {"says": ["CRUNCH."], "sets": ["map:flat"]}`: after ten knocks, from any creature on the map, the outfit breaks and comes off, and is as good as new once it is put on again. So let the verb that wears it need `!map:flat`, and give people somewhere to mend it (a verb that needs `map:flat` and sets `-map:flat`). `"at": "creature_3", "hit": "duck"` gives it a bystander to go for as well, who plays that clip. `"when": ["!map:cured"]` ends it. Draw the dive with the beak forward and down, and put the bird on a `float` high up or on a perch. Never more than two or three on a street.
- **A long body.** `long` turns a creature into a dragon, a great snake or an eel: its own picture is only the head (drawn facing right), and a body thousands of px long follows wherever the head has been, in front of things and behind them. Two moods can send it from asleep round a tower to flying about the valley:

  ```json
  {"op": "creature.set", "street": "lane", "id": "creature_3", "set": {
    "long": {"length": 4300, "width": 150, "behind": 60, "neck": [0.42, 0.58], "back": true, "seat": {"at": 330, "w": 150},
      "skins": [{"name": "old", "sprite": "gz_u7_hide_old"}, {"name": "new", "sprite": "gz_u7_hide_new", "whisker": "#e9b448"}],
      "strip": {"w": 1700, "neck": 400, "tail": 900, "fin": 0.11}, "girth": [[0, 0.74], [800, 1], [2300, 1], [4300, 0.12]],
      "limbs": {"sprite": "gz_u7_limbs", "sheet": {"cols": 3, "rows": 2}, "w": 250, "h": 233, "hip": [0.56, 0.33], "on": [{"at": 620, "frame": 0}, {"at": 2300, "frame": 1}, {"at": 4300, "frame": 2, "tail": true}]},
      "ways": {"coil": {"points": [[-760, -178], [60, -385], [640, -668, 1], [450, -770, 1], [-30, -610], [470, -850]]},
               "wake": {"points": [[980, -1330], [-900, -1640], [-640, -268], [-800, -262]], "speed": 430, "wait": 2.6, "sway": 14, "sets": ["map:landed"]}}},
    "moods": [{"when": ["!map:awake"], "way": "coil", "skin": "old"}, {"when": ["map:awake"], "way": "wake", "skin": "new"}]}}
  ```

  A skin is one strip, laid out flat: a fin along its top (`fin`, a share of its height), and under it the hide once round the body, belly to back to belly. Its first `neck` px and last `tail` px come once and the part between them repeats, so that part's ends must meet. A `way` is written tail end first and the head finishes at its last point; a third number of 1 means behind things (at the z in `behind`) from there on. When a mood names another way it goes there from where it lies; two ways with the same last point are the same place to lie, so it stays put, unless the new one is a `"trip": true`: once round and home, for a ride. A change of `skin` runs down the body from the head. `"back": true` makes its back a floor wherever it lies still in front of things and is not too steep, so a carved dragon can be the stairs. A verb with `"pose": "ride"` puts the visitor on its `seat` as its way begins; jump to get off. A clip called `idle_left` beside `idle` is what its other side looks like. One on a street is plenty.
- **Ways out.** `"goes": "signpost_2"` on a verb takes the road of that post, the first of its arms that is open. With `"bare": true` the post is never drawn, so the way out is the thing itself: a tailgate that is down only while the truck stands still, a hatch, a boat. On a `near` it goes as soon as somebody walks up: a thing without a name by the open end of a truck lets them simply walk off.
- `sound` is one of the game's own: the list is `routineSound` in the schema. Up to 12 verbs, 6 moods and 10 flags at a time.
- **Later, more than once.** `after` may be a list of up to 4, each later than the last (golden at 8 seconds, black at 14). `"cancel": true` on another verb drops whatever is still to come from that creature: pulled out in time.
- `"open": "map"` on a verb opens the Map (a trail board you can read), `"journal"` the journal, `"quests"` the quest log.
- The checks tell you when a thing is asked for that nothing gives (CRT-004), a flag waited for that nothing sets (CRT-005), or a verb nobody can ever do (CRT-006).

**Lava, steam lifts and rafts** (gadgets). They move the player and do nothing else: nobody is hurt and nothing is lost.

```json
{"op": "gadget.add", "street": "lane", "gadget": {"kind": "pool", "look": "lava", "x": 900, "y": -40, "w": 600}}
{"op": "gadget.add", "street": "lane", "gadget": {"kind": "mover", "x": 700, "y": -70, "x2": 1100, "y2": -70, "w": 180, "secs": 6}}
{"op": "gadget.add", "street": "lane", "gadget": {"kind": "vent", "x": -300, "y": -60, "w": 130, "rise": 420}}
```

- `x` is always the middle. A `pool` (`look`: `lava`, `mud` or `water`) has its surface at `y`; feet that go under it are tossed back to where they last stood. Leave a gap in the floor for it, with its surface a little lower than the floor.
- A `mover` is a floor `w` wide that goes from `x`, `y` to `x2`, `y2` and back, `secs` a way, waiting `wait` seconds at each end: a raft when it goes across, a lift when it goes up. Stop it 20 to 40 px short of the bank.
- A `vent` lifts whoever steps in, `rise` px up from `y`. End a ledge 20 to 40 px beside its top so they can steer onto it. `on` and `off` make it blow and rest; a floor across the column stops the steam there.
- A `stream` is scenery that rolls past, like the view from a train: its `sprite` laid side by side over `w`, its foot at `y`, at `speed` px a second (-900 to 900, below 0 to the left). Use several, the far ones slow and the near ones fast, behind the thing people ride in. With `runs` (conditions of the map's, `["map:rolling"]`) it rolls only while they hold, and pulls away and brakes gently. One narrower than its street is cut off at the ends of its `w`: put something at each end (a hood, a tunnel mouth) and it runs out of one and into the other.
- Give it your own picture with `sprite`, `pic` (`{"w": 184, "h": 84, "drop": 60}`: the size it is drawn at, and how far its foot is under `y`) and, for moving pictures, `sheet` and `fps` as a creature has. A pool's picture is laid side by side across it, so its left and right edges must join. A vent's is one puff of steam. Without a picture the game draws a plain one.
- The checks know them: a raft counts as a floor along its way, a lift or a vent as a ladder, and lava as nowhere to stand.

**Items, quests and a living: a map on the game's own systems.** For a map people come back to. Your items go in the visitor's real pack, your quests are on the real card and in the real log, your badges are in the badge window, your recipes in the Make window, and your shops are the game's store. A map is always played as a practice copy, so none of it ever reaches a player's saved game. What a visitor did on your map is kept in their own browser, and the journal has a way to start over. A map with `items` of its own starts them with empty bags.

Make the loop easy to see: an animal gives something, the something makes something better, and that can be eaten, sold or given to a shrine. Here is one, worked through:

```json
{"op": "journal.set", "journal": {"name": "Trail journal"}}
{"op": "item.set", "item": {"id": "pinecone", "name": "Pine Cone", "about": "Mostly corners.", "cost": 4, "pic": {"sprite": "gz_u7_cone", "w": 40, "h": 40}}}
{"op": "item.set", "item": {"id": "flapjack", "name": "Trail Flapjack", "cost": 30, "pic": {"sprite": "gz_u7_flapjack", "w": 40, "h": 40},
  "eat": {"verb": "Eat", "energy": 25, "mood": 10, "says": "Chewy. Very chewy."}}}
{"op": "station.set", "station": {"id": "kitchen", "name": "Camp Kitchen"}}
{"op": "recipe.set", "recipe": {"id": "flapjack", "at": "kitchen", "takes": [{"id": "pinecone", "n": 4}, {"id": "grain", "n": 2}],
  "gives": "flapjack", "secs": 3, "energy": 3, "img": 5}}
{"op": "shop.set", "shop": {"id": "stump", "name": "Marten's Stump", "sells": [{"id": "grain", "price": 5}]}}
{"op": "badge.set", "badge": {"id": "baker", "name": "Camp Baker", "about": "Fed somebody.", "pic": {"sprite": "gz_u7_badge", "w": 60, "h": 60}, "rewards": {"img": 50}}}
{"op": "street.set", "street": "lane", "set": {"shrine": {"giant": "pot", "x": 1200}}}
{"op": "creature.set", "street": "lane", "id": "creature_6", "set": {"name": "Tuppence", "about": "Squirrel", "hearts": {"max": 3, "at": [
    {"n": 1, "says": "You are all right, you are.", "gives": {"id": "pinecone", "n": 5}}]}, "verbs": [
  {"label": "Go foraging", "secs": 2, "energy": -3, "img": 2, "every": "day", "times": 5, "gives": {"id": "pinecone", "n": 2}, "maybe": [{"id": "plank", "chance": 0.3}]},
  {"label": "Scratch her ears", "secs": 1, "mood": 2, "hearts": 1, "every": "day"},
  {"label": "Ask what is wrong", "offers": "supper"}]}}
{"op": "creature.set", "street": "lane", "id": "creature_7", "set": {"name": "Kitchen corner", "guide": false, "when": ["!map:kitchen"], "verbs": [
  {"label": "Build the kitchen", "takes": [{"id": "plank", "n": 3}, {"id": "pinecone", "n": 2}], "secs": 4, "energy": -10, "sets": ["map:kitchen"], "once": true}]}}
{"op": "creature.set", "street": "lane", "id": "creature_8", "set": {"name": "Camp kitchen", "guide": false, "when": ["map:kitchen"], "verbs": [{"label": "Cook", "make": "kitchen"}]}}
{"op": "creature.set", "street": "lane", "id": "creature_9", "set": {"name": "Marten", "verbs": [{"label": "Buy and sell", "shop": "stump"}]}}
{"op": "quest.set", "quest": {"id": "supper", "title": "Something for Supper", "from": "Tuppence",
  "about": "The camp has a kitchen corner and no kitchen.",
  "offer": [{"says": "I can smell nothing cooking. That is the problem.", "answer": "Oh dear"}, {"says": "Build us a kitchen and bake two flapjacks?", "answer": "I will"}],
  "steps": [{"text": "Build the kitchen", "when": ["map:kitchen"]}, {"text": "Bake flapjacks", "count": {"make": "flapjack", "n": 2}}, {"text": "Sell one", "count": {"sell": "flapjack", "n": 1}}],
  "rewards": {"img": 100, "currants": 50, "favor": {"giant": "pot", "points": 5}, "badge": "baker"},
  "done": {"says": [{"says": "Now it smells like a camp.", "answer": "You are welcome"}]}}}
{"op": "gadget.add", "street": "lane", "gadget": {"kind": "floor", "x": 900, "y": -70, "w": 260, "when": ["quest:supper:done"]}}
{"op": "connect.set", "street": "lane", "signpost": "signpost_1", "at": 0, "set": {"when": ["quest:supper:done"], "why": "The bridge is out."}}
```

Each of `item.set`, `badge.set`, `station.set`, `recipe.set`, `shop.set`, `buff.set` and `quest.set` puts one in, or replaces the one with the same `id`. `item.remove` and the others take one out by its `id`.

- **Items.** Name your own by their `id`, or use any of the game's by its class (`plank`, `grain`, `egg_plain`). Look through the game's first (`/encyclopedia/items/`): fish is `salmon`, wool is `fiber`, a hot drink may be `coffee`, and most dishes are there with a recipe. Make one of your own only when nothing there will do. `"plank"` is one, `{"id": "plank", "n": 3}` is three. `cost` is what it is worth: a shop pays about two thirds of it, a shrine gives a tenth of it in favor. `stack` is how many fit a slot (50). `"keep": true` makes a keepsake that can't be dropped, sold or given away. `eat` makes it food or drink.
- **A verb that is work.** `secs` is the game's progress bar, with the verb's clip going meanwhile. `energy` (minus costs), `mood` and `img` are felt at the end; without the energy they are told they are too tired. `currants` is what it pays, for a tip or a wage (up to 200, and only in the visit's own purse). `every` is `"day"` (a game day, four hours) or a number of seconds, and `times` how often in it. `"gone": true` with it sends the creature itself away until then: a stick on the path that is there again tomorrow. `maybe` is luck: `chance` 0.3 is three times in ten.
- **What changes hands.** `gives` is one item or a list of up to 4, and goes in the pack. `takes` is one or up to 4, all at once. A thing written out with a `name` and a `pic` is the older kind: held in the hands, one at a time.
- **Buffs.** What can come over a visitor for a while, on the game's own buff tray with its time left. `buff.set` makes one: `{"id": "sticky", "name": "Sticky", "about": "Things stick to you.", "pic": {...}, "secs": 240, "speed": 0.85}`. With `every`, `energy` and `mood` it gives or takes that much every so many seconds; `speed` and `jump` are a share of the usual, 0.5 to 1.5; `"bad": true` marks one nobody wants. A verb with `"buffs": ["sticky"]` puts it on, `["-sticky"]` takes it off, and `buff:sticky` is a condition anywhere: licked by one animal, you come away from the next with fluff on you. 8 a map.
- **Sitting down.** `"pose": "sit"` on a verb sits the visitor down for it, `"pose": "nap"` lays them down asleep until its `secs` are over.
- **Hearts.** `"hearts": 1` on a verb wins one, at most one a game day for each creature. What each brings is in the creature's `hearts.at`, once. `hearts:2` is a condition for that creature.
- **A quest** is offered by a verb with `offers`, which is there only while the quest can be taken (its `start` holds, and it is not under way or done). With a `start` and nobody to offer it, it asks by itself. `offer` is what they say, a card a line, each with its button. `"repeat": "day"` lets it be done again the next game day.
- **Steps** tick when their `when` holds and their `count` is reached, in any order. A count is one of `item` (so many held at once), `make` (an item, or one of your recipes), `sell` and `donate` (an item, or `"any"`), `flag` (times a `map:` flag was put up) and `event` (something of the game's own: `npc_piggy:pet`, `npc_piggy:nibble`, `npc_chicken:squeeze`, `npc_butterfly:massage`, `npc_butterfly:milk`, `trants_harvested:trant_fruit` and the other trees, `trants_harvested:wood_tree`, `quoins_collected`).
- **Recipes** are made at a station, opened by a verb with `make`. 1 to 6 seconds each, of 1 to 7 things. For one of the game's own dishes use the game's own recipe: its page in the encyclopedia has the amounts. `"secret": true` keeps one out of the window until a verb, a heart (`teaches`) or a quest (`rewards.recipes`) teaches it.
- **Shops** are opened by a verb with `shop`. They sell what is in `sells`, for `price` or what it is worth, and buy whatever visitors bring unless `"buys": false`.
- **A shrine**: one a street, the game's own, on the floor under `x` (or at `y`).
- **Conditions** for the whole map: `map:<flag>`, `has:<item>`, `has:<item>:<n>`, `quest:<id>` (under way or done), `quest:<id>:now`, `quest:<id>:done`, `badge:<id>`, `knows:<recipe>`, `buff:<id>`, `wearing:<outfit>` (one of the map's own is on them), `level:<n>`, `skill:<class>`, `time:day`, `time:night`, `round:<seconds>:<from>-<to>`, each with `!` for not. A **round** is a timetable that goes by itself and is the same for everybody: `round:68:0-16` holds for the first 16 seconds of every 68, `round:68:16-36+52-68` for two stretches. Give a stream's `runs`, a driver's moods, a truck and a road their stretches of one round, and you have a truck that stops, drives, stops and comes home. A quest, a gadget, an effect and a signpost's arm take only these; a creature takes its own flags and `hearts:<n>` too.
- **When**: a creature, a gadget or an effect with `when` is there only while it holds, and fades in and out. A signpost's arm with `when` always shows, and says its `why` until it opens.
- **A floor** (gadget): a plain still one, `w` wide with its middle at `x`, `y`; or give it `x2`, `y2` and it slopes from one end to the other (draw the slope: the picture is not turned). With a `when` it is the bridge somebody builds.
- **The journal** is on the visit's banner: the quests, the badges, the field guide, and Makings, which works out from your map where each item comes from, what it makes and what it is worth. You write none of that.
- **Prices that make sense.** Tiny Speck's own recipes make things worth about 1.3 to 1.6 times what goes in. The checks tell you when an item comes from nowhere or goes nowhere (QST-007), and when a recipe loses, pays too well, or prints money with a shop beside it (QST-008).
- They also tell you when a quest can never be done (QST-001), something is never there (QST-002), a name leads nowhere (QST-003), and when a street can only be left by a way that has to be opened first (QST-005).

**The region map.** While a map plays it is a region of its own: the Map (M) opens on it with every street as a road, the player's star on the one they stand on, routes and a free hop back to any street they have walked to. It is not on the World map. All of that comes by itself. To lay the roads out and paint it:

```json
{"op": "hubmap.set", "map": {"color": "#2f5d8a", "bg": "gz_u7_region",
  "streets": [{"tsid": "GZ4K2J9QX0TZ3AB", "name": "Mossy Lane", "x1": 120, "y1": 300, "x2": 300, "y2": 280}]}}
```

- The map is 760 by 460; each street is one line, only the map's own streets, and no `hubs` (ways out). A street you leave out is placed for you.
- `bg` is your own upload, 1520 by 920 px, a bird's-eye picture with no words on it: the game writes the names along the roads.

**Rides.** A truck, a bus, a train, a boat or a balloon that goes round by the clock, the same for everybody. Put it on the region map and the Map shows its route, its stops and where it is this second, with the player's star on it while they ride, and says how long there is to wait:

```json
{"op": "hubmap.set", "map": {"streets": [], "rides": [{"id": "truck", "name": "The Night Truck", "kind": "truck", "color": "#c9502e",
  "round": 68, "inside": "GZ4K2J9QX0TZ3AC", "stops": [
    {"tsid": "GZ4K2J9QX0TZ3AB", "name": "Door 3", "x": 256, "y": 396, "from": 0, "to": 16, "via": [[316, 352], [392, 262]]},
    {"tsid": "GZ4K2J9QX0TZ3AD", "name": "West Spice", "x": 472, "y": 203, "from": 36, "to": 52}]}]}}
```

- `from` and `to` are when it stands at the stop, in seconds of the round. Use the same numbers in the conditions of what should know: the truck on the street is there `"when": ["round:68:36-52"]`, its tailgate opens then, and the post it leaves by has an arm with the same `when`.
- `inside` is the street players ride in (a truck's back, a boat's deck). It gets no road on the map: it is on the move.
- `via` bends the way to the next stop. With two stops, the way back is the way out. 2 to 8 stops, up to 4 rides.
- Let the stop itself be the way on, not a signpost: a named thing with a verb `"goes": "signpost_1"` while the ride stands there, and `"open": "map"` when it does not, so a click shows where it is.
- A vehicle that should not turn round on the street can back out: a picture of it facing the other way on a path to the left (the game turns what walks left), so it is seen to face the way it came.

**Clothes to try on.** A map can lend its visitors outfits, up to twelve. They wear one while they are on your map, and it comes off when they leave. An outfit is one SVG drawn over a guide figure, the way the Clothing Sandbox takes them: read [clothing-maker/claude.md](/clothing-maker/claude.md) and check it with its `check.mjs`. Then put it in the map's wardrobe, and let something on the map offer it:

```json
{"op": "wardrobe.set", "id": "keeper", "outfit": {"name": "Keeper's uniform", "svg": "<svg ...>...</svg>"}}
{"op": "creature.set", "street": "lane", "id": "creature_3", "set": {"verbs": [{"label": "Borrow a uniform", "says": "If anyone asks, you work here.", "wear": "keeper"}]}}
```

- At most 60 KB an outfit. The same `id` again replaces it; `"outfit": null` takes it out.
- `wear` on a creature's verb names the outfit. The same verb reads "Take it off" while it is worn, and the visit's banner has a button for it too. The creature can be a costume rack, a chest or a shopkeeper: anything with a name.
- Sending the SVG inside JSON: build the body with a JSON library and never by hand, or the quotes will break it.

**Changing a real street.** A map can hold copies of the game's own streets, so people can walk through a change you have in mind for them. The real street is never touched.

- `cli street copy GM413RQ6LRG9N` (or "Copy into" on a street opened in the map maker) puts the whole street in under its own name, at its own size, with what lives there. Copy two that are neighbours in Ur and their roads and doors join up by themselves. Signs that lead anywhere else are left out.
- The copy's `source` says which street it is, `(fork of GM413RQ6LRG9N)`. Keep that, and leave alone what you do not mean to change: everything that differs is worked out from it. The map maker shows it on the street, your map's own page lists it, and `node tools/maps/street-changes.mjs <zone.json>` prints it, or writes the changes and the changed street to files.
- Say what it would take: `{"op": "zone.set", "set": {"proposal": "WHO MAY RIDE\n\nA quest from ..."}}` (up to 4,000 letters; a line in capitals is a heading). Anybody can read it on the map's own page. It is the place for a quest you would tie it to, a door it would need, or a price to settle.
- Add what is yours with your own art, creatures and signposts. If the change is ever taken into the game, those are what goes into the real street.

**An entrance on a street of Ur.** An administrator can stand a shared map's entrance on a street of the world, and players walk in through it. Your part:

- Upload the picture as `entrance` (or `<something>_entrance`): a gate, a door, a hole in a tree, whatever leads to your map, with its feet at the bottom edge and twice the size it should stand (a gate 500 wide is 1000 px). It need not be placed on a street of yours. The game puts it up behind the players, with the map's title and one verb, Enter.
- Mark the way out on the street players arrive on, where your own art shows a gate or a door: `{"op": "editor.set", "street": "lane", "editor": {"spawn": {"x": 700, "y": 940}, "wayOut": {"x": 700, "y": 940, "w": 180, "h": 200}}}` (screen space: its foot, and how big a spot is clicked; `editor.set` replaces the street's whole `editor`, so send `spawn` again with it). Leave there takes players back to the street they came in from, or to the maps page. Without one they leave from the banner.

**Past the ends.** On a wide window the view shows a little past a street's ends. By default the game carries on the last sliver of each layer there, which smears a detailed picture. Better: let your ground, hills and a few trees run about 900 px past both ends, and say so with `{"op": "street.set", "street": "lane", "set": {"ownEnds": true}}`. Nobody can walk there.

The full op list is in `GET maps/guide` (`ops`). `cli ops batch.json` sends a file of ops (`{"ops": [...]}`), filling in ids and library asset rows for you.

## 6. Limits and the allowlist

A map is held to these limits on every write:

| Limit | Value |
|---|---|
| maps a player may have | 5 |
| streets in a map | 8 |
| a street's size | 6000 wide, 3000 high at most (the shipped streets are mostly 2500 to 6000 wide, 1000 high; a climb about 2400 high) |
| layers, decos, platforms on a street | 12, 800, 200 |
| a copy of one of the game's streets | as big as that street is, with all its layers, platforms and decos |
| arms on one signpost | 4 (the game draws four) |
| the map document | 512 KB |
| ops in one batch | 200 |
| population on a street | 12 of one class, 40 in all, 30 quoins |
| effects on a street | 10 emitters, 150 particles alive |
| creatures on a street | 60, each up to 240 frames |
| gadgets on a street (lava, steam lifts, rafts, floors, moving scenery) | 16 |
| items, badges, recipes, stations, shops in a map | 48, 16, 32, 6, 6 |
| quests in a map, steps in a quest | 16, 8 |
| rumble | 8 px of shake |
| texture memory on a street | 160 MB (your own art counts) |
| your own art in a map | 160 pieces, 32 MB kept |

The allowlist (the site refuses anything else with 403 `maps_op_not_allowed`):

- Art is Tiny Speck's deco library or pictures uploaded into **this** map by its owner (`gz_u<owner id>_...`). Nothing else: not another map's uploads, not anyone else's art.
- Signposts lead only to the map's own streets. A map is a place of its own: no roads out to the world's streets, and no ways in (`edit.add`, `edit.remove` are refused).
- The hub stays the map's (`hub.set` is refused); every street's `hubId` is `899`.
- The title: 1 to 48 characters, no rude words, no "glitch", no em dash. Street names follow the same rules.

## 7. Streets that play well

The validator checks reach with the game's own movement, for a new player with a plain jump:

- A plain jump rises about 142 px. Keep any ledge you must jump to at most **134 px** above the floor you jump from, or add a ladder.
- A running jump on the flat crosses about 260 px.
- Land a jump at least 15 px from a ledge's ends.
- The avatar is 80 px tall: leave at least 111 px of headroom under a ceiling.
- A signpost must stand on a floor line; the player must be able to walk up to it (within 120 px across, 60 px below).
- Use a ladder where a climb would be a chore. A ladder needs a floor (a deck) at its top.
- A street needs a floor (`STR-003`) and must be at least 1000 by 600, the size of the view.

`cli guide` prints these numbers as the validator uses them.

Things the validator says most often, and the fix:

| Rule | What it means | Fix |
|---|---|---|
| `PHY-003` | a signpost cannot be reached | lower the ledge under it, or add a ladder |
| `PHY-005` | somewhere you can fall into and not get out | add a way up |
| `PHY-006` | a tight jump most players will miss | make the gap smaller or the ledge lower |
| `PHY-009` | a signpost floats over its floor | `cli arrivals --posts` |
| `NAV-002` | an arm lands off the other street's floor | `cli arrivals` |
| `NAV-007` | a road leads out of the map | point it at one of the map's streets |
| `NAV-008` | a ride's stops or times do not add up | each stop on a street of the map, one after the other within the round |
| `AST-008` | art that is not allowed in a community map | use library art or your own upload into this map |
| `ART-001` | a ledge's picture floats in the air | section 8 |

## 8. Stand it on the ground

The first thing people notice in a made street is when everything floats. Tiny Speck's streets are grounded: the floor's earth runs down to the bottom of the street, ledges near the floor sit on rock, trunks or hills, and floating platforms are the exception (sky and cloud places).

- The **floor** picture runs past the street's bottom edge: solid to its bottom, with no underside showing.
- A **low ledge** (its art within 450 px of the surface below) stands on something: a pillar, a buttress, a mound, a trunk. The validator calls a ledge with more than 24 px of open air under its art `ART-001 Floats`.
- A **high ledge** juts out of a wall or cliff face behind it, or is meant to float (then say so: `cli ground --ledges floating`, only for a sky place).

The CLI does the grounding for you, with your own pictures or library ones, and can be run again (it replaces its own pieces):

```sh
cli ground --street lane --floor gz_u7_floor --support gz_u7_pillar --wall gz_u7_cliff
cli ground --street lane --dry-run          # what it would do
cli validate                                # no ART-001 left
```

`--stretch` puts one stretched copy per gap, for a picture that does not tile.

**One picture per piece.** A zone needs these kinds of piece:

| Piece | Kind | Notes |
|---|---|---|
| sky band or haze, 1 or 2 far clouds | object (sky) | soft, low contrast; the game paints the sky gradient itself |
| a far landmark (a mountain, a tower, a tree) | object (sky or bg) | hazy: the place's silhouette |
| a background strip | strip (bg) | seamless left to right; quieter than the play area: less detail, lower contrast |
| a wall or cliff face | wall | what high ledges jut out of; tiles downward |
| the floor | ground | a seamless walkable top, solid to the bottom edge, no underside |
| supports | support | a pillar, buttress or mound under low ledges; tiles downward |
| ledges, small, medium and large (and a variant) | topper | a flat walkable top; grounded means a short underside |
| props, 3 to 6 | object | rocks, plants, vents, signs of life |
| falls or streams | object (stream) | a plain stream that tiles down; its lip and its pool as their own pieces |
| particles, 3 to 6 | particle | small; say the shape (a round puff, an upright wisp) |

## 9. Making the art

You may use Tiny Speck's deco library alone, and many good maps will. When you make pictures of your own (with an image model, or drawn), these rules hold.

**The licence.** Every picture in a map is dedicated to the public domain under **CC0 1.0**, with the player named as its author.

- Upload only pictures the player (or you, for them) made, or pictures that are already CC0.
- Tiny Speck's CC0 decos may be shown to an image model as style references. They are the only pictures you may give it.
- Never give an image model other games' art, screenshots, footage, or any picture you do not have the right to dedicate.
- Name the tool and the prompt in the upload (`tool`, `prompt`) so the provenance is kept. AI tools are allowed and named.

**The style.** Storybook, hand-painted, soft and whimsical, never grim: Tiny Speck's 2011 art. Look at a few decos first: the catalog at `/assets/content/deco-catalog.json` lists every one (name, family, size, the layers it is used on), and `/assets/decos/groddle/<name>.webp` is its picture. Keep one hand across a map: the same outline weight, light from the same side, one palette (12 to 16 colours: an outline, deep, base, mid, light and rim tone for the main material, a second material, the sky's top and horizon, an accent glow).

**One piece per picture.** Image models paint scenes; ask for one object alone:

- on a **transparent** background, or on a **flat magenta** (#FF00FF) background;
- never a painted grey checkerboard (that is not transparency);
- filling the picture, cut off nowhere (strips, floors, walls and streams run off their edges on purpose);
- a ledge with a flat top you could walk on; a floor solid to its bottom edge;
- no text, no frame, no shadow on a ground plane.

A prompt that works, in the shape /groddle-make uses:

```
One mossy tree stump, alone, for a 2D side-scrolling storybook game: hand-painted, soft outlines,
warm light from the upper left, palette deep green #2E4A2B, moss #6A8F3A, bark #7A5233, rim light #F2D98B.
Seen from the side. Flat #FF00FF magenta background, nothing else in the picture. No text.
```

**Sizes.** Art is 2x: a picture's pixel size is twice the size it is drawn at in the street. A stump drawn 120 by 90 is a 240 by 180 file. At most 4096 px a side, at least 8, and a file under about 5 MB (WebP is far smaller than PNG). A 3x copy (`file3`) is optional and must be exactly 1.5 times the 2x file.

Sizes that read well beside Tiny Speck's art (drawn size): a bush about 260 by 90, a rock 100 to 200 wide, a ledge topper 150 to 400 wide and 40 to 70 high, a floor strip as wide as you like and 60 to 120 high, a background strip 1000 or more wide. `GET maps/guide` (`layerRoles`) gives the shipped streets' bands for every layer.

**Cut it out before you upload.** The site checks a picture (a PNG or WebP that decodes, its size, that it has transparency, that its edges are not square, where its bottom sits) but cuts nothing out. With the public game repo:

```sh
node tools/maps/prepare-art.mjs stump-from-model.png --out mossy_stump.webp --kind object --w 120 --h 90
```

It uses the picture's own transparency or keys out a flat magenta, refuses a painted checkerboard, trims, mends a strip's ends, and scales the picture to twice the drawn size you give. `--kind` is one of the kinds in the table above: `object`, `strip`, `topper`, `ground`, `support`, `wall`, `stream`, `particle`. A `.webp` output needs ImageMagick; `.png` needs nothing else.

Read the upload's `report`: a warning that a piece "floats over its anchor" or has "square edges" usually means the model drew the wrong thing. Ask again.

## 10. The worked loop

Build the map with stand-ins first, check it plays, then make the art and swap it in. The CLI and the raw routes do the same steps.

**1. Create.**

```sh
cli me                                        # allowed: true
cli new --title "Mossy Hollow"                # m7-a1b2c3 rev 1
```

HTTP: `POST maps/drafts {"title": "Mossy Hollow"}`.

**2. Lay out with placeholders.** Two streets from templates, joined by signposts, a ledge, a ladder, life. For stand-ins use library decos of about the right shape and size (`cli decos stump --layer middleground`), placed where your own pieces will go.

```sh
cli street add --key lane --label "Mossy Lane" --template meadow --width 3000
cli street add --key end --label "Hollow End" --template forest --width 2000
cli connect lane end
cli platform --street lane --from 250,-180 --to 450,-180
cli place --street lane --sprite heights_topper_2 --x 350 --y -180      # stand-in ledge picture: d_4
cli place --street lane --sprite bush_3 --x -600 --y -60                # stand-in stump: d_5
cli populate --street lane npc_piggy=2 trant_fruit=1 --quoins 6
```

HTTP: `POST maps/drafts/{id}/ops` with `street.add`, `signpost.add`, `connect.add`, `platform.add`, `asset.set`, `deco.add`, `population.set` (section 5), each batch with the rev you last read.

**3. Validate.** Fix every error before you spend time on art.

```sh
cli validate
```

**4. Generate the art.** Write down the pieces the map needs (section 8's table), one prompt each (section 9), and make them with your image model. Cut each one out:

```sh
node tools/maps/prepare-art.mjs out/stump.png --out art/mossy_stump.webp --kind object --w 120 --h 90
node tools/maps/prepare-art.mjs out/ledge.png --out art/mossy_ledge.webp --kind topper --w 220 --h 60
node tools/maps/prepare-art.mjs out/floor.png --out art/mossy_floor.webp --kind ground --w 1200 --h 110
```

**5. Upload.**

```sh
cli asset add art/mossy_stump.webp --name mossy_stump --dedicate-cc0 --tool "<model>" --prompt "<prompt>"
cli asset add art/mossy_ledge.webp --name mossy_ledge --dedicate-cc0 --tool "<model>" --prompt "<prompt>"
cli asset add art/mossy_floor.webp --name mossy_floor --dedicate-cc0 --tool "<model>" --prompt "<prompt>"
cli assets
```

HTTP: `POST maps/drafts/{id}/art` for each, then its `op` through `POST maps/drafts/{id}/ops`.

**6. Swap the placeholders.** Point each stand-in at your picture, at its drawn size (half the file's pixels), and ground the street with your floor:

```sh
cli set lane/d_4 sprite=gz_u7_mossy_ledge w=220 h=60
cli set lane/d_5 sprite=gz_u7_mossy_stump w=120 h=90
cli ground --street lane --floor gz_u7_mossy_floor
```

HTTP: `deco.set` ops (`{"op": "deco.set", "street": "lane", "id": "d_4", "set": {"sprite": "gz_u7_mossy_ledge", "w": 220, "h": 60}}`).

To see it before the person does, render a street on your machine (needs Chrome), with your pictures from their folder:

```sh
cli render --street lane --art art --scale 0.35 --out lane.png
```

**7. Validate again.**

```sh
cli validate                                  # 0 errors, no ART-001
```

**8. The play link.**

```sh
cli play --street lane
https://groddleafternoon.com/play/?mapdraft=m7-a1b2c3&street=lane
```

Hand the link to the person with a short note: what you made, what you are unsure of, and how much of the art quota it uses. They play it signed in, change anything in the map maker, and share it with the other testers when they like it. Sharing is theirs to do, never the agent's.

## 11. When something goes wrong

- **409 on ops:** someone (often the player, in the map maker) changed the map. Read it again, rebuild the batch from what is there now, send it again. Do not overwrite their work.
- **403 maps_op_not_allowed:** read `message`; it names the rule from section 6.
- **422 builder_invalid:** `data.op` is the index of the op that failed in your batch.
- **422 builder_asset_refused:** `data.report.findings` names the check (format, size, transparency, edges, registration).
- **401 maps_key_refused:** the key was revoked or replaced. Ask the player for a new one.
- **429 maps_rate:** wait `Retry-After` seconds.
- **A street looks empty in the play test:** back layers need decos too; the shipped streets put 2 to 30 decos per 1000 px on a back layer.
- **Your picture is missing in the game:** a moderator may have removed it, or it was uploaded but never placed (`GET maps/drafts/{id}/art` shows `placed`).

The map maker at `/maps/make/` shows everything you did, and keeps the map's revisions: the person can always see and undo an agent's work.
## Versions

A map can keep up to 5 versions. Until it has one, players see the draft as it stands. Once it has one, players only get kept versions, and your edits stay private to the map's maker.

- `GET /drafts/{id}/versions` lists them: `{version, versions: [{n, name, note, at, streets, facts, main, newest}], max, next, changed}`. `n` is the order kept; `name` is what players see and link to, like `2` or `2.1` (v2.1). A name is never used again, even once its version is removed; `next` is the one a new version gets unless the player picks another. `changed` is true when the draft differs from the newest version.
- `GET /drafts/{id}/play?v=draft` is the draft you are editing. Without `v` it is the main version; `?v=1` is version 1 and `?v=2.1` is version 2.1.
- A map key cannot keep, change or remove versions (403 `maps_key_scope`). When your work is ready, ask the player to open Versions in the map maker and press "Keep as a new version".
- A picture keeps its name for good, because old versions still draw it. Upload a changed picture under a new name.
- The picture limits count what one version uses. All of a map's versions together may hold 96 MB.

## Making it look like it belongs

Measured on fourteen of the original streets (2026-12-22), a screen has one main colour (about nine tenths of it), wide empty ground (about two fifths of the screen), few hard edges, and three to five things to notice. A made street that feels wrong is usually too busy, not too plain.

- Start from the library's own ground, hills and trees, and leave most of the street empty.
- One main colour a street. Let the animals and the things you can use be the only other colours.
- No lettering but the signposts, and one sign at most. If something needs explaining, let somebody say it.
- Few animals, each wanting something, beat many that only talk. Aim for one or two on a screen.


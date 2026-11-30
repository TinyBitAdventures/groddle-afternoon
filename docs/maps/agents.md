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
| `streets[]` | up to 4 streets: `{key, street, population}` |
| `assets{}` | one provenance row for every picture the map uses |

A **street** is a wide picture you walk through from left to right (or climb up), made of:

- **layers**: `sky`, `bg_1`, `bg_2` (far back), `middleground` (where you walk), `middleplus` and `foreground` (in front). Back layers move slower than the middleground when the camera moves (parallax).
- **decos**: the pictures placed on a layer. Each has a `sprite` (the picture's name), `x`, `y`, `w`, `h`, `z` (stacking order within the layer), `r` (degrees) and optionally `flip`.
- **platforms**: the lines you stand on. A platform is a line from `x1,y1` to `x2,y2`. Decos are only pictures: without a platform under it, a ledge you can see is not a ledge you can stand on.
- **barriers** (walls) that stop you walking through, and **ladders** you climb with Up.
- **signposts**: the only way between streets. Each arm of a signpost is a **connect** that names another street of the same map by its `tsid`, and where you `arrive` there.
- **population**: what lives there (`npc_piggy`, `trant_fruit`, `rock_metal_1` and more) and how many quoins (the coins that float about). The game places them on the floors at play time.
- **emitters** (steam, lava, embers) and a **rumble** (the camera shakes now and then), if you want them.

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
 "limits": {"streets": 4, "boundsW": 6000, "boundsH": 3000, "opsPerBatch": 200, "...": "..."},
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

The upload keeps the picture but does not put it in the map yet: send the answer's `op` through the ops route, then name `gz_u7_mossy_stump` as a deco's sprite.

| Status and code | Meaning |
|---|---|
| 400 `maps_art_cc0` | `dedicateCC0` was not `true` |
| 400 `maps_art_bad_name` | the name is not lowercase words joined by `_` |
| 422 `builder_asset_refused` | a check failed: `data.report` says which and why |
| 409 `builder_asset_name_taken` | that name holds another picture |
| 409 `maps_art_removed` | a moderator removed that picture |
| 413 `maps_art_quota` | the map has 40 pieces or 16 MB of its own art |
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
 "usage": {"pieces": 1, "bytes": 18234}, "artPieces": 40, "artMB": 16}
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

CLI: `cli effect --street lane --kind steam --x 800 --y -60`, `cli rumble --street lane`.

The full op list is in `GET maps/guide` (`ops`). `cli ops batch.json` sends a file of ops (`{"ops": [...]}`), filling in ids and library asset rows for you.

## 6. Limits and the allowlist

A map is held to these limits on every write:

| Limit | Value |
|---|---|
| maps a player may have | 5 |
| streets in a map | 4 |
| a street's size | 6000 wide, 3000 high at most (the shipped streets are mostly 2500 to 6000 wide, 1000 high; a climb about 2400 high) |
| layers, decos, platforms on a street | 12, 800, 200 |
| decos a street copied from the game may keep | 1500 |
| arms on one signpost | 4 (the game draws four) |
| the map document | 512 KB |
| ops in one batch | 200 |
| population on a street | 12 of one class, 40 in all, 30 quoins |
| effects on a street | 10 emitters, 150 particles alive |
| rumble | 8 px of shake |
| texture memory on a street | 120 MB (your own art counts) |
| your own art in a map | 40 pieces, 16 MB kept |

The allowlist (the site refuses anything else with 403 `maps_op_not_allowed`):

- Art is Tiny Speck's deco library or pictures uploaded into **this** map by its owner (`gz_u<owner id>_...`). Nothing else: not another map's uploads, not anyone else's art.
- Signposts lead only to the map's own streets. A map is a place of its own: no roads out to the world's streets, and no ways in (`edit.add`, `edit.remove` are refused).
- The hub stays the map's (`hub.set`, `hubmap.set` are refused); every street's `hubId` is `899`.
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

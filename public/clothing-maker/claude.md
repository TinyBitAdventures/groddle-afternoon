# Drawing clothes for Groddle Afternoon

You are making something for a player to wear in Groddle Afternoon, a cartoon browser game. You draw it as **one SVG** over a guide figure. The Clothing maker pins each part of your drawing to a bone of the game's avatar, so it walks, jumps and climbs. No image generator is needed: shapes and gradients are how the game's own clothes are made.

Work in this order:

1. Look at the figure: [guide.svg](guide.svg). The left one is seen from the side, facing right. The right one is seen from behind, which players see on ladders.
2. Look at one finished outfit for the level of detail to aim for: [cowboy.svg](examples/cowboy.svg) (hat, shirt, vest, trousers, boots), [star-patrol.svg](examples/star-patrol.svg) (a helmet, armour, gloves), [toadstool.svg](examples/toadstool.svg) (a dress with puffed sleeves and long gloves), [sombrero.svg](examples/sombrero.svg) (just a hat).
3. Draw. Only make what was asked for: a hat is one piece, a suit is several.
4. Check it (below) if you can run commands, look at the picture, and fix what looks wrong. Two or three rounds is normal.
5. Hand it over (below).

## The file

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1480" data-groddle-outfit="1" data-name="Rainy day outfit">
  <defs><!-- gradients, clip paths, things to reuse --></defs>
  <g data-piece="hat" data-name="Sou'wester" data-hair="below 500">
    <g data-part="hat"> ...shapes over the left figure's head... </g>
    <g data-part="hat-back"> ...shapes over the right figure's head... </g>
  </g>
  <g data-piece="shirt" data-name="Striped jersey">
    <g data-part="torso"> ... </g>
    <g data-part="torso-back"> ... </g>
    <g data-part="arm-upper"> ... </g>
    <g data-part="arm-lower"> ... </g>
  </g>
</svg>
```

- The `viewBox` must be exactly `0 0 1920 1480`. Everything is drawn in place, where it sits on the figure.
- One `<g data-piece="...">` for each piece of clothing, with a `data-name` of its own (plain words, no brand names).
- Inside it, one `<g data-part="...">` for each part. Shapes outside a part are left out.
- The file is at most 400 KB. The examples are 8 to 20 KB. A map's wardrobe takes at most 60 KB each.

You can use: `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `g`, `use`, `symbol`, `transform`, `opacity`, `clip-path`, linear and radial gradients, strokes (dashes are drawn solid), `style` attributes and simple `.class` rules.

These are left out: text, images, filters, masks, patterns, blend modes, animation, scripts, links. For a check or a stripe, draw the lines and clip them to the garment. For a shadow, draw a darker shape with some opacity.

## The pieces and their parts

You must draw the parts in **bold** that a piece needs. Leave the others out and they are made for you: the far arm and leg from the near ones (a little darker), and the back limbs from the side ones. The body and the head look different from behind, so always draw `torso-back`, `body-back`, `dress-back`, `skirt-back` and `hat-back` yourself.

| Piece | Parts on the left figure (side) | Parts on the right figure (back) |
|---|---|---|
| `hat` | **`hat`** | **`hat-back`** |
| `glasses` | **`glasses`** (both lenses, the bridge and the near arm) | `glasses-back` (only if a strap or the arms' ends show from behind) |
| `bracelet` | **`band`** (on the near wrist) | `band-back` (on the **right** wrist) |
| `shirt` | **`torso`**, `arm-upper`, `arm-lower`, `arm-upper-far`, `arm-lower-far` | **`torso-back`**, `arm-upper-back`, `arm-lower-back` |
| `coat` | **`body`**, `body-far` (inside, behind the figure), `shoulder`, `arm-upper`, `arm-lower` and their `-far` | **`body-back`**, `arm-upper-back`, `arm-lower-back` |
| `dress` | **`dress`**, `dress-far`, `arm-upper`, `arm-lower` and their `-far` | **`dress-back`**, `arm-upper-back`, `arm-lower-back` |
| `skirt` | **`skirt`** | **`skirt-back`** |
| `pants` | **`hips`**, **`leg-upper`**, **`leg-lower`**, `leg-upper-far`, `leg-lower-far`, `tail` | `hips-back`, `leg-upper-back`, `leg-lower-back`, `tail-back` |
| `shoes` | **`shoe`**, `boot` (the part up the shin), `shoe-far`, `boot-far` | `shoe-back`, `boot-back` |
| `gloves` | **`glove`**, `cuff`, `glove-far`, `cuff-far` | `glove-back`, `cuff-back` |
| `necklace` | **`neck`** (worn under a shirt: draw scarves and bandanas on the shirt or coat instead) | `neck-back` |

Behind the figure, draw the **left** arm and leg; the right ones are mirrored from them (the checker calls those `-back-right`). A bracelet is the exception: it is only on the right arm.

- `cuff` is a long glove's sleeve: it covers the lower arm. Anything above the elbow belongs on the sleeve.
- `shoulder` is an epaulette or cape edge that stays on the shoulder, over the arm.
- A `skirt` or `dress` is one shape. Add `data-sway` to its `<g data-piece>` and the cloth below the waist moves with every step, jump and climb, as the original clothes do: `data-sway="fitted"` for one cut close, of any length: it follows the player's own hips and legs. `"slim"` for a straight one to the knee that hangs, `"full"` for a loose or wide one, `"long"` for a loose one to the ankle. Draw it once, standing still. Cut a fitted one to the body, or it looks like a shell over the player: from the side its edges are about 332 to 543 at the hips (1085), 343 to 533 at the waist (990) and 332 to 522 at a knee length hem (1200). Without it the skirt is stiff and swings with the hips.
- For loose ruffles that follow each leg, you can instead make the dress in three pieces instead of one: a `shirt` for the bodice (thin straps are fine), a short `skirt` for the top layer, and `pants` whose `leg-upper` parts are wide ruffles that show below the skirt, one for each leg, with nothing on `leg-lower`. The ruffles then swing with each step and fly out in a jump. Do this whenever somebody asks for a dress that is flouncy, full or ruffled. A `dress` can't be worn with `pants`, so don't mix the two.

What goes over what is fixed, from the bottom: far arm and leg, trousers, shoes, skirt, neckwear, shirt, dress, coat, head, hat, near arm. On an arm, the glove and its `cuff` go under the sleeves, a lower sleeve goes under an upper one, and a bracelet goes over a short sleeve. The order in your file does not change it.

## Where things are

Boxes are left, top, right, bottom. Draw a little past the body, so no skin shows at the edges.

| Side view | Box | Back view | Box |
|---|---|---|---|
| Head | 173, 262, 734, 850 | Head | 1215, 305, 1708, 847 |
| Ear | 120, 560, 290, 760 | Ears | 1130 to 1215 and 1708 to 1790, 580 to 760 |
| Eyes | 420 to 700, 520 to 610 | | |
| Neck | about 395 to 475 at 820 | Neck | about 1410 to 1515 at 805 |
| Body | 332, 800, 536, 1171 | Body | 1349, 800, 1566, 1123 |
| Upper arm | 324, 834, 411, 1002 | Upper arm | 1295, 834, 1428, 1035 |
| Lower arm | 311, 938, 387, 1107 | Lower arm | 1257, 969, 1435, 1150 |
| Hand | 314, 1041, 411, 1167 | Hand | 1279, 1012, 1381, 1137 |
| Hips | 327, 1045, 545, 1180 | Hips | 1340, 1060, 1580, 1170 |
| Upper leg | 344, 1115, 444, 1292 | Upper leg | 1348, 1085, 1465, 1268 |
| Lower leg | 347, 1223, 440, 1359 | Lower leg | 1319, 1217, 1473, 1388 |
| Foot | 345, 1327, 521, 1430 | Foot | 1341, 1333, 1453, 1463 |

- **Joints:** round the ends of each limb part and let neighbours overlap by about 40 at the elbow, wrist and knee, or a gap opens when it bends.
- **Shirts** run from the neck (start at about 795, so no gap shows behind the collar) to the waist (about 1120). **Skirts and dresses** end anywhere from 1200 (short) to 1400 (long) and may flare from 300 to 580 wide at the hem. **Trousers** start around 1070, under the shirt.
- **The front is on the right.** Buttons, buckles, badges and zips go near the right edge of the body, seen at a three quarter turn, not in the middle.
- **Shoes** point right, with a flat sole at about 1430 to 1445.

## Hats and hair

- `data-hair="hide"` for a helmet, hood or anything that covers the head: all hair goes, and the ears should be covered too.
- `data-hair="below 500"` for a hat that sits on top: hair shows only under that line. Use the height of the brim's lower edge at the head. (The figure in the checker's picture has a headband as part of its hair. It shows under a brim; that is fine.)
- A hat sits low on a big head. Its opening at the brim is about 215 to 700 wide and the crown must cover the top of the head (262). Keep the brim, and anything hanging from it, above 510 so the eyes stay clear.
- The head nods and turns, so a hat can be tall (up to about 40) and wide (about -20 to 960 on the left figure, 960 to 1920 on the right).

## Glasses

- They are drawn over the eyes and nose. Hair, the near ear and a hat go over them, so an arm that runs back to the ear (about 245, 610) tucks in behind it by itself.
- The near eye is at about 458, 580 and the far one at 676, 560. The near lens is the wide one (about 190 across). The far one is seen at a turn, so make it narrower (about 130), and let it reach just past the edge of the face.
- Fill clear lenses with white at about 0.3 opacity, so the eyes show, and add one slanted glint. Frames about 20 thick read well at the size of the game.
- They move with the face, and up and down with the Eyes sliders.

## Bracelets

- One bracelet, on the wrist nearest the viewer. The band crosses the lower arm at about 1025 to 1100, between 280 and 400 across. It needs to reach a little past the arm on both sides. Only its near half shows, so draw a band, not a ring.
- From behind, that is the arm on the **right**. Leave `band-back` out and it is made from `band`.
- A sleeve that reaches the wrist hides a bracelet, in the game too. Give an outfit with a bracelet short sleeves.
- It is tiny on screen: one thick band, or a few big beads.

## Making it look right

- Soft, rounded cartoon shapes with gentle light from the top left: a gradient on each large shape, one pale highlight, one soft shadow low down or on the left.
- Thin edges (4 to 6) in a darker tone of the same colour. No heavy black outlines.
- The figure is small on screen. A few bold details read better than many tiny ones: one good buckle, a stripe, a badge, a patch.
- Give it a joke or a story if it suits: a feather in the band, a star on the boot, something on the back that only shows on a ladder.
- **Make it original.** If someone asks for a costume from a film, a game or a brand, make your own version of the idea (a white armoured space trooper with its own helmet and markings, not the one from the film) and say so. No logos, brand names or real people.

## Check it

With Node 20 or later:

```sh
curl -sO https://groddleafternoon.com/clothing-maker/check.mjs
node check.mjs outfit.svg
```

It says what to fix, and draws `preview.svg` (and `preview.png` when it finds a tool that can) with the outfit worn standing, walking, jumping and climbing. Look at the picture. If the page you read this on is not on groddleafternoon.com, get `check.mjs` from beside it and add `--site=` with that address.

Look for: skin at the edges, gaps at the elbows and knees, a hat over the eyes, ears sticking through a helmet, a back that shows the front's buttons.

Without Node, put the contents of `guide.svg` under your drawing in one SVG and render that: everything should sit on the two figures.

## Hand it over

**If you were given a code and can run commands**, send it to the player's open sandbox. It puts itself on within a few seconds:

```sh
node check.mjs outfit.svg --send=THE-CODE
```

(add the same `--site=` as before if you are not on groddleafternoon.com)

or without Node:

```sh
curl -X POST -H "Content-Type: image/svg+xml" --data-binary @outfit.svg https://groddleafternoon.com/wp-json/groddle/v1/clothing/inbox/THE-CODE
```

Use the address this page came from, if it was another one.

Send again after each change they ask for. The code works for a day.

**Otherwise**, give them the whole SVG as a file or in one code block, and tell them to paste it into "Paste what Claude gave you" at https://groddleafternoon.com/clothing-maker/.

Then say in a sentence or two what you made and which parts could change. It is only worn in the sandbox for now: it is not in their game.

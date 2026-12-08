/**
 * Written by tools/house-roof-top/build.py from Grok Bot's job 16 (2026-12-08). Do not edit: rerun it.
 * Each house style's roof top in 1x px: h the pieces' height, overhang how far the left piece reaches past the
 * house's outer wall (it is 150 + overhang wide; the middle and the right piece are 150), surface the flat top's
 * depth in the pieces, body the flat top to the beam's foot, feature the right piece's closing feature (x its
 * left face, top its top). Pieces: assets/sprites/made/house-roof/<style>_<left|mid|right>@2x|@3x.webp.
 */
export const ROOF_TOP_DIR = 'assets/sprites/made/house-roof/';
export const ROOF_TOP_ART = Object.freeze({"cottage":{"h":116,"overhang":27,"surface":41,"body":72.59,"feature":{"x":81,"top":1}},"frog":{"h":130,"overhang":29,"surface":50,"body":72.54,"feature":{"x":81,"top":1}},"creepy":{"h":129,"overhang":31,"surface":50,"body":72.57,"feature":{"x":91,"top":1}},"hominid":{"h":120,"overhang":31,"surface":37,"body":72.65,"feature":{"x":87,"top":0}},"firebog":{"h":169,"overhang":49,"surface":91,"body":72.67,"feature":{"x":82,"top":1}},"whimsy":{"h":150,"overhang":46,"surface":72,"body":72.59,"feature":{"x":70,"top":0}},"orient":{"h":163,"overhang":54,"surface":85,"body":72.55,"feature":{"x":76,"top":1}},"shipwreck":{"h":132,"overhang":45,"surface":54,"body":72.66,"feature":{"x":99,"top":0}},"tipi":{"h":140,"overhang":36,"surface":59,"body":72.54,"feature":{"x":91,"top":0}},"bone":{"h":127,"overhang":66,"surface":49,"body":72.63,"feature":{"x":124,"top":1}}});

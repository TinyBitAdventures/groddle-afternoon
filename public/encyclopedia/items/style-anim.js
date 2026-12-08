/**
 * I394 (#1060): an item page's animated style cards (tools/catalog/styles.mjs marks each with
 * data-furn-anim) play their loops, as the style plays in a room: js/furniture-anim-img.js, which
 * loads nothing until a card's picture has and keeps the still under reduced motion.
 */
import { animateStyleImgs } from '../../js/furniture-anim-img.js?v=b9975d23';

animateStyleImgs(document, '../../../');

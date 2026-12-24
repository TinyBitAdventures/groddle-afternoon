/**
 * A trophy on show at home has its card (the audit's "Trophy Get Info"): every trophy's Examine,
 * "Have a look at the trophies" (trophy_base verbs.examine, items/trophy_gem.js 103-132: ok_states
 * in_location, sort_on 53), sends get_trophy_info, and the client opens TrophyGetInfoDialog.as:
 * the trophy's picture, description, the date it came and the collection's pieces
 * (items/item.js 778-807). game.js draws the card (engine.openTrophyInfo, js/item-info.js
 * trophyInfoCard).
 *
 * Trophies stand in the house through Decorate (js/home-trophies.js); this puts an invisible hit
 * box over each one placed in your own house while you are not decorating, as
 * home-storage-feature does for cabinets, so a click gives its menu.
 */
import { ITEM_INFO_TEXT } from '../item-info.js?v=a569aeff';
import { TROPHY_DECOR, badgeOfTrophy, isTrophyDecor } from '../home-trophies.js?v=32b2753f';
import { furnitureSize } from '../home-decor.js?v=61fa3d1f';
import { homesFeature } from './homes-feature.js?v=d6b33cd4';

export const TROPHY_INFO_ID = 'trophy-info';
export const CLASS_TROPHY = 'home_trophy';
export const TROPHY_EXAMINE = 'examine';

let drawn = [];
let drawnKey = '';

function ownRows(engine) {
  if (!engine.homeContext?.()?.inHome) return null;
  const st = homesFeature._state?.();
  if (st?.scene?.room !== 'interior' || st.scene.construction || st.mode) return null;
  const roomX = st.scene?.background?.houseX || 0;
  const roomY = st.scene?.background?.houseY || 0;
  return (st.decor?.placed || []).filter((p) => isTrophyDecor(p.classTsid)).map((p) => ({ row: p, x: roomX + Number(p.x), y: roomY + Number(p.y) }));
}

function clear(engine) {
  for (const e of drawn) {
    if (e.target) engine.unregister?.(e.target);
    if (e.box && !e.box.destroyed) e.box.destroy({ children: true });
  }
  drawn = [];
}

function redraw(engine) {
  const rows = ownRows(engine) || [];
  const key = `${engine.streetTsid}|${rows.map(({ row, x, y }) => `${row.id}:${row.classTsid}:${Math.round(x)}:${Math.round(y)}`).join(',')}`;
  if (key === drawnKey) return;
  drawnKey = key;
  clear(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  for (const { row, x, y } of rows) {
    const def = TROPHY_DECOR[row.classTsid];
    const { w, h } = furnitureSize(row.classTsid, row.upgradeId);
    const box = new PIXI.Container();
    box.x = Math.round(x);
    box.y = Math.round(y);
    box.zIndex = 13;
    const g = new PIXI.Graphics();
    g.rect(-w / 2, -h, w, h).fill({ color: 0xffffff, alpha: 0.001 });
    box.addChild(g);
    box._worldHitW = w;
    box._worldHitH = h;
    box.rimArt = () => {
      const views = homesFeature._state?.()?.scene?.furnitureViews;
      return (views?.get(row.id) || views?.get(Number(row.id)))?.art || null;
    };
    engine.entityLayer.addChild(box);
    const target = engine.register({
      featureId: TROPHY_INFO_ID,
      classId: CLASS_TROPHY,
      label: def?.label || row.classTsid,
      subtitle: 'Yours',
      sprite: box,
      chooserIcon: def?.art?.path,
      state: { uid: row.id, trophy: row.classTsid },
    });
    drawn.push({ box, target });
  }
  engine.setData?.('trophyInfoTargets', String(drawn.length));
}

/** The card for a trophy class (also the QA route's). */
export function examineTrophy(engine, cls) {
  const def = TROPHY_DECOR[cls];
  if (!def) return false;
  engine.openTrophyInfo?.({ cls, title: def.label, desc: def.desc, badge: badgeOfTrophy(cls) });
  return true;
}

export const trophyInfoFeature = {
  id: TROPHY_INFO_ID,

  onTick(dtMs, now, engine) {
    if (engine.started === false) return;
    redraw(engine);
  },

  onStreetClear(engine) {
    clear(engine);
    drawnKey = '';
  },

  onStreetEnter(street, engine) {
    drawnKey = '';
  },

  verbsFor(target) {
    if (target?.classId !== CLASS_TROPHY) return null;
    return [{ id: TROPHY_EXAMINE, label: ITEM_INFO_TEXT.examine, enabled: true, tooltip: ITEM_INFO_TEXT.examineTip, durationMs: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== CLASS_TROPHY || verbId !== TROPHY_EXAMINE) return false;
    return examineTrophy(engine, target.state?.trophy);
  },
};

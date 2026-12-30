/**
 * I1226 (ours): a Group Hall's sign outside says who the group is and how to join (js/hall-sign-about.js has the words
 * and the rules). The lot's own menu (street-jobs-feature) shows the words (query hallSignWords); this adds Join this
 * group or Ask to join (a question first, since one press too many would join) and About this group, a card with the whole
 * description and Report. A private group's sign says none of it, and an older site says nothing, so the sign is as it was.
 *
 * QA: canvas data hallSignAbout ('about:<gid>', 'join:<gid>', 'ask:<gid>', 'back:<gid>', 'report:<gid>', 'reported:<gid>', '').
 */

import { LOT_CLASS } from '../group-hall-lot.js?v=69600f67';
import { hallDemo } from '../hall-demo.js?v=9c6495fa';
import { GROUP_REPORT_WHY_MAX, SIGN_TEXT as T, SIGN_VERBS as V, signCut, signNote, signVerbs } from '../hall-sign-about.js?v=246a30ae';
import { closeNoteView, noteViewOpen, openNoteView, openReportView } from '../note-view.js?v=8406cba4';

export const HALL_SIGN_ABOUT_FEATURE_ID = 'hall-sign-about';

const mark = (engine, text) => engine.setData?.('hallSignAbout', text);
const demo = (engine) => engine?.mode !== 'multiplayer' && Boolean(hallDemo());

/** The hall whose front you are at ({ gid, job, name, about }), or null (a private group: null). */
const here = (engine) => engine?.query?.('hallSignHere', engine) || null;

/** Your place in that group: { member, admin, invited, asking, full }, or null before your groups have come. */
function placeIn(engine, gid) {
  if (demo(engine)) return { member: !hallDemo().visitor, admin: !hallDemo().visitor && hallDemo().role === 'admin', invited: false, asking: false, full: 0 };
  return engine.query?.('groupPlace', gid, engine) || null;
}

/** The words shown now, kept while the hall's answer is the same one (asked for every frame). */
let words = { about: null, out: null };
/** Our own card (About, Report): only that one goes when you leave the street. */
let open = false;

async function go(engine, row, how) {
  if (demo(engine)) return engine.toast?.(T.demo, 3200);
  mark(engine, `${how}:${row.gid}`);
  const done = await engine.query?.('groupJoinFrom', { id: row.gid, name: row.name, how }, engine);
  if (done) engine.query?.('hallSignReload', row.job, engine);
  return done;
}

function askFirst(engine, row, how) {
  if (!engine.prompt) return go(engine, row, how);
  return engine.prompt({
    modal: true,
    text: how === 'join' ? T.joinAsk(row.name) : T.askAsk(row.name),
    choices: [{ label: how === 'join' ? T.joinYes : T.ask, value: true }, { label: T.no, value: false }],
    onChoice: (v) => { if (v === true) go(engine, row, how); },
  });
}

function openAbout(engine, row) {
  const place = placeIn(engine, row.gid);
  const how = { [V.join]: 'join', [V.ask]: 'ask', [V.takeBack]: 'back' };
  const extra = signVerbs(row.about, place).filter((v) => how[v.id]).map((v) => ({
    label: v.label,
    primary: v.enabled && v.id !== V.takeBack,
    disabled: !v.enabled,
    title: v.enabled ? '' : v.tooltip,
    onClick: () => { closeNoteView(); go(engine, row, how[v.id]); },
  }));
  if (!place?.admin) extra.push({ label: T.report, onClick: () => openReport(engine, row) });
  openNoteView({
    kicker: T.kicker,
    title: row.name,
    body: row.about.text || T.noWords,
    byline: [signNote(row.about), place?.member ? T.yours : ''].filter(Boolean).join('. '),
    extra,
    onClose: () => { open = false; mark(engine, ''); },
  });
  open = true;
  mark(engine, `about:${row.gid}`);
}

function openReport(engine, row) {
  openReportView({
    kicker: row.name,
    title: T.reportTitle,
    label: T.reportLabel,
    hint: T.reportHint,
    send: T.reportSend,
    maxWhy: GROUP_REPORT_WHY_MAX,
    onBack: () => openAbout(engine, row),
    onClose: () => { open = false; },
    onSend: async (why) => {
      if (demo(engine)) {
        engine.toast?.(T.demo, 3200);
        return { ok: true };
      }
      try {
        const a = await engine.query?.('hallSignReport', { gid: row.gid, why }, engine);
        if (!a) return { ok: false, text: T.reportFailed };
        engine.toast?.(a.status === 'already' ? T.reportedAlready : T.reported, 3200);
        mark(engine, `reported:${row.gid}`);
        return { ok: true };
      } catch (err) {
        return { ok: false, text: err?.message || T.reportFailed };
      }
    },
  });
  open = true;
  mark(engine, `report:${row.gid}`);
}

export const hallSignAboutFeature = {
  id: HALL_SIGN_ABOUT_FEATURE_ID,

  onStreetClear() {
    if (open && noteViewOpen()) closeNoteView();
    open = false;
    words = { about: null, out: null };
  },

  /** What hall `job`'s sign says of its group ({ line, note }; line '' when the group has written nothing), or null. */
  hallSignWords(job, engine) {
    const row = here(engine);
    if (!row || row.job !== String(job)) return null;
    if (words.about !== row.about) words = { about: row.about, out: { line: signCut(row.about.text), note: signNote(row.about) } };
    return words.out;
  },

  extraVerbs(target, engine) {
    if (target.classId !== LOT_CLASS) return null;
    const row = here(engine);
    return row ? signVerbs(row.about, placeIn(engine, row.gid)) : null;
  },

  runVerbOverride(target, verbId, engine) {
    if (target?.classId !== LOT_CLASS || !Object.values(V).includes(verbId)) return null;
    const row = here(engine);
    if (!row) return true;
    if (verbId === V.about) openAbout(engine, row);
    else if (verbId === V.takeBack) go(engine, row, 'back');
    else askFirst(engine, row, verbId === V.join ? 'join' : 'ask');
    return true;
  },
};

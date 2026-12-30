/**
 * Quests that need a crowd (idea I787, ours; js/crowd-quests.js has the words and why).
 *
 * Multiplayer only, and only with a realtime server whose hello says "crowd" (groddle-afternoon-server
 * crowd_quests.go): with an older one nothing is sent and no panel is drawn, as an unknown message would be
 * answered bad_frame, which other features read as theirs. The game tells the server which crowd quests are
 * in the log (at each hello and when that changes), so others are counted; while the Quests window is open
 * it asks for the counts, every RECOUNT_MS. The server answers a number, never a name, writes the line itself and
 * lets an account ask once an hour.
 *
 * game.js drawQuestLogCard asks questLogPanel for the card's panel and questLogLines for the hint.
 *
 * QA: canvas data crowdQuests ("<id>:<n>,…|<why>"), window.groddleCrowdQuests.
 */
import { BLOCKS_THAT_ROCK_HINT, BLOCKS_THAT_ROCK_QUEST, CROWD_TEXT, crowdPanel, crowdQuestsIn, readCrowdAnswer } from '../crowd-quests.js?v=b7fb826d';

export const CROWD_QUESTS_FEATURE_ID = 'crowd-quests';
const LOOK_MS = 500;
const RECOUNT_MS = 15_000;

let session = null;

function createSession(engine, client) {
  let answer = null;
  /** The list the server was last sent on this socket (null: none yet). */
  let told = null;
  let askedAt = 0;
  let lookAt = 0;
  let wasOpen = false;
  let busy = false;
  let refocus = '';

  const live = () => client.state === 'online' && client.me?.crowd === true;
  const windowOpen = () => {
    const panel = globalThis.document?.getElementById?.('quest-panel');
    return Boolean(panel && !panel.hidden);
  };

  function redraw() {
    engine.setData?.('crowdQuests', answer ? `${Object.entries(answer.quests).map(([id, r]) => `${id}:${r.n}`).join(',')}|${answer.why}` : '');
    if (!windowOpen()) return;
    engine.updateHud?.();
    if (refocus) globalThis.document.querySelector(`#quest [data-crowd-quest="${refocus}"] button`)?.focus({ preventScroll: true });
    refocus = '';
  }

  /** Whether the button of the panel now on show holds the keyboard: a redraw makes a new one. */
  function holdFocus() {
    const el = globalThis.document?.activeElement?.closest?.('[data-crowd-quest]');
    if (el) refocus = el.dataset.crowdQuest;
  }

  function send(quests, look, now) {
    client.send('crowd_watch', { quests, ...(look ? { look: true } : {}) });
    told = quests.join(',');
    if (look) askedAt = now;
  }

  function tick(now) {
    if (now < lookAt) return;
    lookAt = now + LOOK_MS;
    if (!live()) {
      told = null;
      if (answer) {
        answer = null;
        redraw();
      }
      return;
    }
    const quests = crowdQuestsIn(engine.questState, (id) => Boolean(engine.query?.('questHold', id, engine)));
    const list = quests.join(',');
    const open = windowOpen();
    const opened = open && !wasOpen;
    wasOpen = open;
    const look = open && quests.length > 0 && (opened || list !== told || now - askedAt >= RECOUNT_MS);
    if (look || list !== (told ?? '')) send(quests, look, now);
  }

  client.on('hello', () => {
    told = null;
    busy = false;
    lookAt = 0;
  });
  client.on('msg:crowd_quests', (msg) => {
    answer = readCrowdAnswer(msg);
    holdFocus();
    redraw();
  });
  client.on('msg:crowd_called', (msg) => {
    busy = false;
    engine.toast?.(msg?.ok === true ? CROWD_TEXT.asked : CROWD_TEXT.notAsked, 3200);
  });
  // The words name the street you are on: a new street, new words.
  client.on('roster', () => { if (windowOpen()) askedAt = 0; });

  return {
    tick,
    get answer() { return answer; },
    panel(questId, doc = globalThis.document) {
      if (!live()) return null;
      const p = crowdPanel(answer, questId);
      if (!p || !doc) return null;
      const box = doc.createElement('div');
      box.className = 'q-crowd';
      box.dataset.crowdQuest = questId;
      const add = (cls, text) => {
        const el = doc.createElement('p');
        el.className = cls;
        el.textContent = text;
        box.appendChild(el);
        return el;
      };
      add('q-crowd-count', p.count);
      if (p.line) {
        const line = add('q-crowd-line', `${CROWD_TEXT.says} `);
        const words = doc.createElement('q');
        words.textContent = p.line;
        line.appendChild(words);
      }
      if (p.note) add('q-crowd-line', p.note);
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'content-action-btn';
      btn.textContent = p.button.label;
      if (p.button.off) {
        btn.setAttribute('aria-disabled', 'true');
        btn.title = p.note;
      }
      btn.addEventListener('click', () => {
        if (btn.getAttribute('aria-disabled') === 'true') {
          engine.toast?.(p.note, 3200);
          return;
        }
        if (p.button.id === 'open') {
          engine.query?.('groupsOpenChat', 'global', engine);
          // The chat opens on the server a moment later: ask again then.
          askedAt = Date.now() - RECOUNT_MS + 1500;
          return;
        }
        if (busy) return;
        busy = true;
        // An answer that never comes (a dropped line) must not leave the button dead.
        setTimeout(() => { busy = false; }, 5000);
        client.send('crowd_call', { quest: questId });
      });
      box.appendChild(btn);
      return box;
    },
  };
}

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  session = createSession(engine, client);
  globalThis.groddleCrowdQuests = session;
  return session;
}

export const crowdQuestsFeature = {
  id: CROWD_QUESTS_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    ensure(engine)?.tick(Date.now());
  },

  /** game.js drawQuestLogCard: a panel under an active quest's steps (null: for any other quest). */
  questLogPanel(questId, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.panel(questId) || null;
  },

  /** game.js drawQuestLogCard: our hint under Blocks That Rock's steps. */
  questLogLines(questId) {
    return questId === BLOCKS_THAT_ROCK_QUEST ? [BLOCKS_THAT_ROCK_HINT] : null;
  },
};

/** Tests: forget the session. */
export function resetCrowdQuests() {
  session = null;
}

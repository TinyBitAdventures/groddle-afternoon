/**
 * The colour of a player's name in chat, picked by them (I1309, Austin 2026-12-30): right-click, press
 * or tap your own name on a line you said, pick one of the six colours the chat already uses, and every
 * player sees it in chat and over your bubbles (js/name-colours.js keeps the picks and the rows). Ours:
 * Glitch gave each speaker the next colour in the order they spoke. No colour is kept for the team.
 *
 * - The site keeps the pick and checks it (groddle-afternoon-site src/NameColour.php); all of them are
 *   asked for once the game is online, and again after a reconnect. A site without them (404) leaves the
 *   colours as they were and your own name plain words.
 * - The realtime server tells a change to everybody online (name_colour.go: { t: 'name_colour', id, c }).
 *
 * Multiplayer only. QA: canvas data nameColours (how many picks), nameColour (your slot, '' for none).
 */
import { createMinnAccount } from '../minn-account.js?v=a64983d0';
import { NAME_COLOUR_TEXT, nameColourSaid, namePick, onNamePicks, setNamePick, setNamePicks } from '../name-colours.js?v=9819bb8a';

export const NAME_COLOUR_FEATURE_ID = 'name-colour';

export function createNameColours(engine, client, { account = null } = {}) {
  let ready = false;
  let asked = false;
  let count = 0;
  const site = () => (account ||= createMinnAccount({ baseUri: document.baseURI }));
  const me = () => Number(client.me?.id) || 0;
  const api = {
    get pick() { return namePick(me()); },
    /** Changes your own: 0 to 5, or null for the game's choice; says how it went. Whether it did. */
    async change(c) {
      try {
        const r = await site().setNameColour(c);
        if (!r || r.c !== c) throw new Error(NAME_COLOUR_TEXT.failed);
        setNamePick(me(), c);
        engine.toast?.(nameColourSaid(c), 3200);
        return true;
      } catch (e) {
        engine.toast?.(e?.message || NAME_COLOUR_TEXT.failed, 4000);
        return false;
      }
    },
    async load() {
      if (asked) return;
      asked = true;
      try {
        const r = await site().nameColours();
        if (!r?.picks || typeof r.picks !== 'object') return;
        count = Object.keys(r.picks).length;
        setNamePicks(r.picks);
        if (!ready) {
          ready = true;
          engine.social?.setNameColours?.(api);
        }
      } catch {
        // An older site, or a moment without one: the colours stay as they were; the next connection asks again.
      } finally {
        asked = false;
      }
    },
  };
  onNamePicks(() => {
    engine.setData?.('nameColours', String(count));
    engine.setData?.('nameColour', String(api.pick ?? ''));
  });
  client.on('hello', () => { api.load(); });
  client.on('msg:name_colour', (m) => setNamePick(m?.id, m?.c ?? null));
  if (client.state === 'online') api.load();
  return api;
}

let session = null;

export const nameColourFeature = {
  id: NAME_COLOUR_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (session || engine.mode !== 'multiplayer' || !engine.started) return;
    const client = engine.query?.('realtimeClient');
    if (client) session = createNameColours(engine, client);
  },
};

/**
 * I414: the guestbook of the solo hall demo (js/hall-demo.js, ?halldemo=), this page only, answering as the
 * site's HallGuestbook does. The visitors are the demo's made-up people.
 */

const DAY = 86400000;
let book = null;

function lines() {
  const now = Date.now();
  book ||= {
    signed: false,
    seen: 1,
    pages: [
      { id: 3, by: 'Mabbie Grendel', at: now - 60000, text: 'Came for the party, stayed for the rug.' },
      { id: 2, by: 'Tinker Pot', at: now - DAY, text: 'Nobody home, so I waved at the hall keeper.' },
      { id: 1, by: 'Juniper Sprocket', at: now - 5 * DAY, text: 'How do I join? I bring cheese.' },
    ],
  };
  return book;
}

/** The hall answer's word on the book ({ read, new }). */
export function demoGuestCard(member) {
  const b = lines();
  return { read: true, new: member ? b.pages.filter((p) => !p.mine && p.id > b.seen).length : 0 };
}

/** The site's guestbook routes: `path` is what follows halls/{group}/guestbook. */
export async function demoGuestCall(path = '', { method = 'GET', body } = {}, { group = {}, member = true, lead = true } = {}) {
  const b = lines();
  const refuse = (text, status) => { throw Object.assign(new Error(text), { status }); };
  const answer = () => ({
    group, member, lead, max: 140, new: demoGuestCard(member).new,
    sign: b.signed ? { ok: false, text: 'You have signed today. Come back tomorrow for another line.' } : { ok: true, text: '' },
    pages: b.pages.map((p) => ({ id: p.id, by: { id: p.id, name: p.by }, text: p.text, at: p.at, mine: Boolean(p.mine), remove: lead || Boolean(p.mine), fresh: member && !p.mine && p.id > b.seen })),
  });
  if (path === '/seen') {
    b.seen = Math.max(b.seen, Number(body?.page) || 0);
    return { new: 0 };
  }
  const at = path.match(/^\/(\d+)(\/report)?$/);
  if (at?.[2]) return { status: 'reported' };
  if (at) b.pages = b.pages.filter((p) => p.id !== Number(at[1]));
  if (!path && method === 'POST') {
    const text = String(body?.text || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!text) refuse('Write a line before you sign.', 400);
    if (b.signed) refuse('You have signed today. Come back tomorrow for another line.', 409);
    b.pages.unshift({ id: 1 + Math.max(0, ...b.pages.map((p) => p.id)), by: 'You', at: Date.now(), text, mine: true });
    b.signed = true;
  }
  return answer();
}

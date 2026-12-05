/**
 * #1021: the site's homes/<id>/... routes are asked for a real player only. A window waiting on Play
 * here has no realtime id (client.me is null), and a page that read that id as 0 asked for
 * homes/0/machines, which the site refuses (403), so the house drew empty. Each feature's site helper
 * asks through askHome: an owner that is not a positive whole number is refused here, never sent.
 */
import { characterId } from './character-guard.js?v=510034a7';

export const NO_HOME_CODE = 'groddle_no_home';

/** ask(owner) for a real owner id; otherwise a rejected promise (status 0, NO_HOME_CODE) and no request. */
export function askHome(owner, ask) {
  const id = characterId(owner);
  if (id) return ask(id);
  return Promise.reject(Object.assign(new Error('No home to ask for.'), { status: 0, code: NO_HOME_CODE }));
}

/**
 * Pages groddle.localhost serves from Minn's own content, with no built page
 * behind them: Musicblocks and Street music are Minn pages (tools/musicblocks/
 * to-minn.mjs, tools/streetmusic/to-minn.mjs) over folders that hold only
 * their data, as does Contribute (tools/contribute/to-minn.mjs, its data and shrine script), and the Map maker
 * (tools/map-maker/to-minn.mjs, over a folder of its pictures and its demo, map-maker/demo/), and Group Halls (tools/group-halls-page/to-minn.mjs, over its data and pictures), and Restored animations (tools/anim-showcase/to-minn.mjs, over its data), and Known gaps (tools/gaps/to-minn.mjs, its data in restoration/gaps.json, no folder of its own); Credits (tools/credits/to-minn.mjs) and the privacy policy (a page made in Minn Admin,
 * published 2026-10-29) have no folder at all, and the community boards under chat/ are the site's own
 * pages (groddle-afternoon-site src/CommunityPages.php; the encyclopedia links the Ideas board). Tests that check a built page's links resolve to files skip
 * these. What's New is the site's own page too (src/WhatsNewPage.php).
 */
export const MINN_SECTIONS = ['musicblocks/', 'street-music/', 'credits/', 'privacy-policy/', 'contribute/', 'chat/', 'map-maker/', 'group-halls/', 'restoration/animations/', 'restoration/gaps/', 'whats-new/'];

/** Whether a page-relative link points into a Minn-served section. */
export function servedByMinn(ref) {
  const path = String(ref).replace(/[?#].*$/, '').replace(/^(\.\.\/|\.\/)+/, '').replace(/^\//, '');
  return MINN_SECTIONS.some((section) => path === section || path.startsWith(section));
}

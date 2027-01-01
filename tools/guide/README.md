# The Guide (/guide/)

An interactive guide to Groddle's interface. Each part of a page can hold a **demo**: a real screenshot, and
over it the game's own screens, recorded once from the real game as HTML and CSS (no game runs on the page), with
steps that tick themselves off. The Encyclopedia says what things ARE; the Guide says how the SCREEN works.

    node tools/guide/build.mjs [--check]        the pages (public/guide/) from topics/*.mjs
    node tools/guide/record.mjs [slug[/demo]]   record the demos from the real game (needs Chrome)
    node tools/guide/page-check.mjs [slug]      click through them in the page
    node tools/guide/pictures.mjs [slug]        take the numbered pictures
        --look=<dir>  also save a picture after each step there, to look at

## A topic: topics/<slug>.mjs

```js
export default {
  title: 'Your pack and bags',
  blurb: 'One short sentence for the contents page.',
  lead: 'One or two sentences: what this is and why you would care.',
  parts: [
    {
      id: 'open-a-bag',                 // the #anchor
      h: 'Open a bag',
      p: ['Short paragraphs. `B` in backticks is drawn as a key. **Bold** and [links](/encyclopedia/items/) work.'],
      list: ['optional bullets'],
      keys: [['B', 'Open or close the pack'], ['Shift F', 'Search it']],   // optional table of keys
      typed: [['**two stars**'], ['[words](https://...)', 'a link that reads **words**']],   // optional: chat marks, drawn by the chat's own rule (or by the words given)
      tip: 'optional one-line tip',
      lab: true,                        // optional: marks it "In the Testers' Lab"
      demo: {                           // optional: the live game
        q: 'bagdemo=1',                 // demo parameters (guide=1 fills in a fresh, quiet, daytime copy)
        alt: 'What the picture shows, for someone who cannot see it.',
        online: false,                  // true: multiplayer with pretend players (nothing leaves the page)
        phone: false,                   // true: a phone's screen (390 x 780)
        storage: { 'groddle.zoom': '0.5' },   // optional localStorage before the game loads (practice copy only)
        setup: [{ key: 'b' }],          // optional actions before the picture and before the player starts
        steps: [
          { say: 'Click the red toolbox.', point: '[data-pack-bag="b1"]', done: { see: '.pack-bag-row' } },
          { say: 'Click it again to close it.', point: '[data-pack-bag="b1"]', done: { gone: '.pack-bag-row' } },
        ],
      },
      shot: {                           // instead of a demo (or as well): a picture with numbered spots
        file: 'the-screen-all',         // the picture's name, starting with the topic's slug
        q: 'bagdemo=1', setup: [],      // taken by record.mjs like a demo's (no q: a picture you put in pics/ yourself)
        crop: '#map-panel',             // optional: only this window; narrow: true sets the words beside it
        alt: '...',
        marks: [{ at: '#some-button', h: 'Search', p: 'What it does.', edge: 'left' }],
                                        // `at` a selector: record.mjs measures the spot. edge: left/right/top/bottom.
      },
    },
  ],
  more: [['Bags in the Encyclopedia', '/encyclopedia/items/bag-bigger/']],
};
```

- `point`: a CSS selector in the game's page, or `[x, y]` in % of the frame for something drawn on the street.
- `done`: `{ see: sel }` (on show), `{ gone: sel }`, `{ text: [sel, 'regex'] }`, `{ canvas: ['dataset key', 'regex'] }`
  (the game's canvas publishes a lot of state in `data-*`), or `{ any: true }` (nothing to check: a Next button).
- Actions (`setup`, and a step's `act` when the checker must do something other than click `point`):
  `{ click: sel }`, `{ at: [x, y] }`, `{ key: 'Shift+K' }`, `{ hold: 'ArrowRight', ms: 800 }`, `{ type: 'text' }`,
  `{ drag: [from, to] }`, `{ wait: 500 }`, `{ hover: sel }`.
  `setup` runs in the page as well as in the checker, so it may use only `click`, `key`, `wait`.
- Never use `window.groddleQA`: most of it is off on the live site.
- Two to five steps. Each says one thing to do, in the words on the screen.

## Rules for the words
Plain and short, for someone who has never seen the game. Name buttons exactly as the screen does. No em or en
dashes, no "I" or "we", never "Glitch" for this game, no player names, ticket numbers or versions. Don't promise
what the game doesn't do: check it in the code or, better, by playing the demo. Things not released yet are not in
the Guide unless they are in the Testers' Lab section and say so.

## Before a release
1. `node tools/guide/record.mjs`, `node tools/guide/pictures.mjs`, then `node tools/guide/page-check.mjs` (all with
   the browser lock, one after the other). A step that no longer works fails the recorder: fix the topic's words too.
   To save time, record only the topics whose windows changed: `record.mjs the-map`.
2. `node tools/guide/build.mjs --check`, `node --test tests/guide.test.js`.
3. First release only: after the deploy, `node tools/site-nav/add-guide-link.mjs --live --write`, then deploy the
   menu into the built pages (`tools/deploy/kinsta.sh` again).

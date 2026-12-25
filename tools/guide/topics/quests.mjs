export default {
  title: 'Quests',
  blurb: 'Take a quest from your Magic Rock, keep it on the screen, and see what it still needs.',
  lead: 'Quests are small adventures with a reward at the end. Most of them come from your Magic Rock, and they wait for you in the Quests window until you have time for them.',
  parts: [
    {
      id: 'the-quests-window',
      h: 'The Quests window',
      p: ['Press `Q`, or click the Quests button at the top. The window sits at the side, so you can keep walking and working while it is open.'],
      demo: {
        setup: [{ key: 'q' }],
        alt: 'The Quests window at the left, on its Active tab, with one quest open.',
        steps: [
          { say: 'Active holds the quests you are on. Click Offered to see the ones waiting for you.', point: '#quest-tab-offered', done: { see: '#quest-tab-offered[aria-selected="true"]' } },
          { say: 'Click a name to open its card and read what it is about.', point: '.q-card[data-quest-tab="offered"]:not(.is-open) .qc-head', done: { any: true } },
          { say: 'Done keeps the ones you have finished. Click it to look.', point: '#quest-tab-done', done: { see: '#quest-tab-done[aria-selected="true"]' } },
          { say: 'Go back to Active.', point: '#quest-tab-active', done: { see: '#quest-tab-active[aria-selected="true"]' } },
        ],
      },
      keys: [['Q', 'Open or close Quests']],
    },
    {
      id: 'a-new-quest',
      h: 'A new quest from the Magic Rock',
      p: [
        'When your rock has something for you, the Quests button shows a number and says New Quest Added! There is no hurry. Open Quests when you like.',
        'Now and then a quest is urgent, and the rock speaks up right on the street. People you meet can have quests of their own too.',
      ],
      demo: {
        q: 'questofferdemo=waiting',
        setup: [{ wait: 1500 }, { key: 'q' }],
        alt: 'The Quests window with a yellow line that says you have 3 new quests.',
        steps: [
          { say: 'Click Show me one. Your rock tells you about it.', point: '[data-quest-toast-show]', done: { see: '#quest-dialogue' } },
          { say: 'Not now? Close it with the X. The quest keeps waiting.', point: '#quest-dialogue-close', done: { gone: '#quest-dialogue' } },
          { say: 'It is in Offered, with a Show me button for when you are ready.', point: '#quest-tab-offered', done: { see: '[data-quest-waiting]' } },
        ],
      },
      list: [
        'Answer the rock and the quest moves to Active.',
        '**Not right now** puts a quest in Offered with a **Try it** button. It stays until you want it.',
      ],
    },
    {
      id: 'pin-it',
      h: 'Keep a quest on the screen',
      p: ['Pin a quest and a small card stays at the top left with the step you are on. It counts up by itself as you go. You can pin two.'],
      demo: {
        setup: [{ key: 'q' }],
        alt: 'The Quests window with a Pin to screen button on the open quest.',
        steps: [
          { say: 'Click Pin to screen.', point: '[data-quest-pin]', done: { see: '#quest-pins .tq' } },
          { say: 'Close Quests. The pinned quest stays.', point: '#quest-close', done: { gone: '#quest-panel' } },
          { say: 'Click the little arrow to fold the card to one line.', point: '[data-pins-toggle]', done: { canvas: ['questPinsCollapsed', '1|true'] } },
        ],
      },
      tip: 'Click a pinned quest to open it in Quests. Right-click it to unpin it. On a phone, press and hold.',
    },
    {
      id: 'finish-it',
      h: 'See what it needs, and finish it',
      p: [
        'An open card says what to do, how far you are, and what you get. Click an underlined word, such as an animal or a tool, to read about it.',
        'Most quests finish by themselves the moment the last step is done. If one wants you to go and talk to somebody, its card says so.',
      ],
      demo: {
        q: 'questofferdemo=accept:learn_first_skill',
        setup: [{ wait: 2500 }],
        alt: 'The Quests window with a quest that asks you to start learning a skill.',
        steps: [
          { say: 'This quest wants you to start learning a skill. Press K to open Skills.', act: { key: 'k' }, done: { see: '#skills-panel' } },
          { say: 'Click a skill that says Ready to study.', point: '.skill-row.is-available .skill-row-head', done: { see: '.skill-row.is-available .skill-action' } },
          { say: 'Click **Start learning this skill** at the bottom of its card. That was all this quest asked for, so it is finished.', point: '.skill-row.is-available .skill-action', done: { text: ['#study-chip', '\\d:\\d\\d'] } },
        ],
      },
    },
    {
      id: 'again',
      h: 'Quests with a clock, and doing one again',
      p: [
        'A few quests run against the clock. If time runs out, the card gets a **Try again** button and you can start over whenever you like.',
        'Some quests can be done more than once. Those come from people and places in the world, not from the rock.',
      ],
      demo: {
        q: 'questofferdemo=timed',
        settle: 5000,
        alt: 'The Quests window. A quest that ran out of time has a purple Try again button.',
        steps: [
          { say: 'This quest ran out of time. Click Try again to start it over with a fresh clock.', point: '[data-quest-try]', done: { gone: '#quest-panel' } },
        ],
      },
    },
    {
      id: 'a-long-list',
      h: 'When the list gets long',
      p: ['Once you have 8 quests, a search box and a sort button appear under the tabs. The search looks through names and steps in all three tabs.'],
      demo: {
        q: 'questofferdemo=waiting&questoffercount=8',
        setup: [{ wait: 1500 }, { key: 'q' }, { click: '#quest-tab-offered' }],
        alt: 'The Quests window on its Offered tab, with a search box, a sort button and a long list.',
        steps: [
          { say: 'Click the search box and type rook.', point: '#quest-search', act: [{ click: '#quest-search' }, { type: 'rook' }], done: { canvas: ['questSearch', 'rook'] } },
          { say: 'Press Esc to clear it.', act: { key: 'Escape' }, done: { canvas: ['questSearch', '^$'] } },
          { say: 'Click the sort button and choose another order.', point: '#quest-sort', done: { canvas: ['contextMenu', 'quest-sort'] } },
        ],
      },
      tip: 'Right-click a quest for everything you can do with it in one small menu.',
    },
  ],
  more: [
    ['How does the quest log work?', '/encyclopedia/how/quest-log/'],
    ['All the quests', '/encyclopedia/quests/'],
  ],
};

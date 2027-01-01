// A quiet street: no crab to talk over the windows (an unanswered crab also holds an award screen back).
const AT = 'streetdemo=GLI32N0F1UD114O&streetx=1250&streety=930';

export default {
  title: 'Skills, levels and upgrades',
  blurb: 'Learn skills, spend imagination on upgrade cards, and see how close the next level is.',
  lead: 'Skills teach you to do new things and to do them better. Upgrade cards make you faster, stronger or luckier. Skills take time, and cards cost imagination, which the screen calls iMG.',
  parts: [
    {
      id: 'learn-a-skill',
      h: 'Learn a skill',
      p: ['With nothing being learned, a pill in the top bar says how many skills are ready for you. Click it, or press `K`.',
        'You learn one skill at a time. The clock keeps going while you play, and while you are away. **Pause study** stops it and keeps what you have learned so far.'],
      demo: {
        q: AT,
        setup: [{ click: '#study-chip' }],
        alt: 'The Skills window, open beside the street.',
        steps: [
          { say: 'This is the Skills window. Click its search box and type green.', point: '.skill-tree-search', act: [{ click: '.skill-tree-search' }, { type: 'green' }], done: { text: ['.skill-tree-search', 'green'] } },
          { say: 'Click the first Light Green Thumb to read about it.', point: '.skill-row[data-skill="light_green_thumb_1"] .skill-row-head', done: { see: '.skill-row.is-open[data-skill="light_green_thumb_1"]' } },
          { say: 'Click Start learning this skill. The top bar now counts down the time left.', point: '.skill-row[data-skill="light_green_thumb_1"] .btn-glitch-primary', done: { see: '.skill-study-card.studying' } },
        ],
      },
      tip: 'Starting another skill pauses the one you are on. You can go back and resume it whenever you like.',
    },
    {
      id: 'the-skills-window',
      h: 'What the Skills window shows',
      p: ['The skills are in groups, and skills that build on each other sit together in one box.'],
      shot: {
        file: 'skills-and-imagination-window',
        q: AT,
        setup: [{ key: 'k' }],
        crop: '#skills-panel',
        narrow: true,
        alt: 'The Skills window, with its counts, search box, filters and the first few skills.',
        marks: [
          { at: '#skills-meta', edge: 'left', h: 'The count', p: 'How many skills you have learned, how many are ready, and how many are still locked.' },
          { at: '.skill-brain-line', edge: 'left', h: 'Your brain', p: 'How many skills your brain holds. You can learn more than that, but each one past it takes longer.' },
          { at: '.skill-tree-search', edge: 'left', h: 'Search', p: 'Type part of a skill\'s name.' },
          { at: '.skill-tree-toolbar .combo', edge: 'right', h: 'Categories', p: 'Show one kind of skill, such as Animals or Cooking.' },
          { at: '#skills-body [data-filter="locked"]', edge: 'right', h: 'Filters', p: 'All, Ready, Learning, Learned or Locked.' },
          { at: '.skill-pips', edge: 'right', h: 'Dots', p: 'One for each step of a skill. Filled ones are learned. Rest on a dot for its name.' },
          { at: '.skill-row.is-locked .skill-row-why', edge: 'left', h: 'What it needs', p: 'A locked skill says what is missing.' },
        ],
      },
    },
    {
      id: 'reach-a-locked-skill',
      h: 'Find the way to a locked skill',
      p: ['Open a locked skill to see what it needs. **Path** lists the skills to learn first, in order, and **Leads to** shows what it opens later. Each name is a link you can click.',
        'Some skills also ask for a quest, a badge or an emblem from a Giant. If the emblem is in your pack, the button to spend it is right there.'],
      demo: {
        q: `${AT}&skilltree=mining_3&emblemdemo=zille`,
        setup: [{ wait: 1500 }],
        alt: 'The Skills window open on Mining III, a locked skill, with the path that leads to it.',
        steps: [
          { say: 'Mining III needs an emblem, and this player has one. Click Spend an Emblem of Zille.', point: '.skill-row[data-skill="mining_3"] .skill-emblem-btn', done: { see: '#award-screen [data-award-title]' } },
          { say: 'That earned a badge as well. Click OK, Good!', point: '[data-award-next]', done: { gone: '#award-screen [data-award-title]' } },
          { say: 'The emblem has a tick now. Mining II is still missing, so click its name.', point: '.skill-row[data-skill="mining_3"] .skill-prereqs .skill-link', done: { see: '.skill-row.is-open[data-skill="mining_2"]' } },
          { say: 'Mining II waits on a quest, and its button says so. Click the first Mining skill, the start of the path.', point: '.skill-row[data-skill="mining_2"] .skill-prereqs .skill-link', done: { see: '.skill-row.is-open[data-skill="mining_1"]' } },
        ],
      },
    },
    {
      id: 'when-your-brain-is-full',
      h: 'When your brain is full',
      p: ['Learning past what your brain holds is allowed, only slower. The window tells you how far over you are and how much longer each skill takes. Brain Capacity upgrade cards make more room.',
        'With the Unlearning Ability upgrade card you can also forget a skill. Open one you know and look for **Unlearn** at the bottom. It takes time, you get nothing back, and it asks you to confirm. A skill that other skills of yours build on has no Unlearn button.',
        'Favor with a Giant makes learning faster. See [Giants, favor and buffs](/guide/giants-and-buffs/#learn-faster).'],
      shot: {
        file: 'skills-and-imagination-brain',
        q: `${AT}&skilldemo=mining_1&skillknown=27&skillremaining=500`,
        setup: [{ key: 'k' }, { click: '#skills-body [data-filter="learning"]' }, { click: '.skill-row[data-skill="mining_1"] .skill-row-head' }],
        crop: '#skills-panel',
        narrow: true,
        alt: 'The Skills window for a full brain, with a line that says how much longer each skill takes.',
        marks: [
          { at: '.skill-brain-line', edge: 'left', h: 'Over the limit', p: 'How many skills you know, and how much slower the next ones are.' },
          { at: '.skill-study-card .skill-study-bar', edge: 'left', h: 'What you are learning', p: 'The bar and the time left. It keeps going when the game is closed.' },
        ],
      },
    },
    {
      id: 'the-imagination-menu',
      h: 'The Imagination menu',
      p: ['Press `X` for a ring of shortcuts around you. The pill below says how much iMG you have to spend.'],
      demo: {
        q: AT,
        setup: [{ key: 'x' }],
        alt: 'The Imagination menu: seven round pictures in an arc over the player, from Skills to Back to Ur.',
        steps: [
          { say: 'This is the Imagination menu. Click Upgrades, or press U.', point: '[data-hub-tile="upgrades"]', done: { see: '.img-hand' } },
          { say: 'Close it with the ×, or press Esc.', point: '.img-x', done: { gone: '.img-hand' } },
          { say: 'Now open the menu yourself: click the cloud in the top bar, or press X.', point: '#imagination-btn', done: { see: '[data-hub-tile="skills"]' } },
        ],
      },
      keys: [['X', 'Open or close the menu'], ['S', 'Skills, while the menu is open'], ['Q', 'Quests'], ['U', 'Upgrades (works without the menu too)'], ['L', 'Looks'], ['T', 'Teleport'], ['H', 'Home'], ['B', 'Back to Ur, when you are at home']],
    },
    {
      id: 'upgrade-cards',
      h: 'Pick an upgrade card',
      p: ['Upgrade cards are where your iMG goes. You are dealt three at a time, and each says what it costs in the corner.',
        '**Re-deal cards** swaps them for others, once a day. A Reshuffle Card from your pack lets you do it again. Press the push pin on a card you are saving up for: it turns red and the card stays put.',
        'The daily re-deal asks if you are sure first. So does a card that costs 1,000 iMG or more.'],
      demo: {
        q: `${AT}&imgdemo=1&imglevel=12&imgseed=3`,
        alt: 'The Upgrade window with three cards fanned out, a push pin on each, and Re-deal cards below.',
        steps: [
          { say: 'Click the card in the middle to turn it over and read what it does.', point: '.img-slot:nth-child(2) .img-card', done: { see: '.img-slot:nth-child(2) .img-card.flipped' } },
          { say: 'Click Get Upgrade.', point: '.img-slot:nth-child(2) .img-buy', done: { see: '.img-reveal-btn' } },
          { say: 'It is yours, and it works from now on. Click the button to go back.', point: '.img-reveal-btn', done: { gone: '.img-reveal-btn' } },
          { say: 'Click the push pin on the last card, to keep it for later.', point: '.img-slot:nth-child(3) .img-pin', done: { see: '.img-slot:nth-child(3) .img-pin[aria-pressed="true"]' } },
          { say: 'Click Re-deal cards.', point: '[data-img-redeal]', done: { see: '#quest-dialogue-next' } },
          { say: 'It asks first. Click **Yes, re-deal!** The pinned card stays and the others change.', point: '#quest-dialogue-next', done: { text: ['.img-foot', 'already'] } },
        ],
      },
      keys: [['1 2 3', 'Turn over that card'], ['Enter', 'Get the card that is turned over'], ['Esc', 'Close']],
      list: ['**Your upgrades** shows every card you own, with a search box.', '**Cards waiting on badges** opens a list of cards you can only be dealt once you have earned something first.'],
    },
    {
      id: 'your-level',
      h: 'Your level',
      p: ['The third ring in the top bar is your level, and it fills as you earn iMG. Click it, or press `Z`, for your player card. Spending iMG never takes a level away.'],
      demo: {
        q: AT,
        setup: [{ key: 'z' }],
        alt: 'Your player card: a little dressing room, with your level and how much iMG the next one needs below it.',
        steps: [
          { say: 'The bar at the bottom of this card says how much iMG the next level needs. Click the level ring to close the card.', point: '#player-menu-btn', done: { gone: '#player-menu' } },
          { say: 'Click the ring again to open it.', point: '#player-menu-btn', done: { see: '#player-menu' } },
          { say: 'Things in the room are buttons too. Click the brain for your skills.', point: '#player-menu [data-room-thing="skills"]', done: { see: '#skills-panel' } },
        ],
      },
    },
  ],
  more: [['Why does learning a skill take so long?', '/encyclopedia/how/learning-time/'], ['Every skill', '/encyclopedia/skills/'], ['Every upgrade card', '/encyclopedia/imagination/']],
};

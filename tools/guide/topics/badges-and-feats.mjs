// A quiet street: no crab to talk over the windows (an unanswered crab also holds an award screen back).
const AT = 'streetdemo=GLI32N0F1UD114O&streetx=1250&streety=930';

export default {
  title: 'Badges and Feats',
  blurb: 'Find a badge, see how close you are to it, and join in on the Feat of the day.',
  lead: 'Badges mark the things you have done. Most of them come from things you do anyway, so it is worth a look at what you are close to. Feats are bigger goals, and online everybody works on one together.',
  parts: [
    {
      id: 'earn-a-badge',
      h: 'What earning a badge looks like',
      p: ['There is nothing to sign up for. The game counts as you play, and a badge arrives by itself when the count is reached, often with iMG or favor along with it.'],
      demo: {
        q: `${AT}&achievementdemo=protein_time&vitalsdemo=40,60`,
        setup: [{ click: '.meta-pill.energy' }],
        alt: 'The list of things to eat from the pack, open under the energy ring.',
        steps: [
          { say: 'This player is one bite short of a badge. Click Meat to eat one.', point: '[data-vital-use="meat"]', done: { see: '#award-screen [data-award-title]' } },
          { say: 'There it is. Click OK, Good!', point: '[data-award-next]', done: { gone: '#award-screen [data-award-title]' } },
          { say: 'To see it again, open the Menu.', point: '#more-btn', done: { see: '#achieve-btn' } },
          { say: 'Choose Badges. The new one is first in the list, with a tick.', point: '#achieve-btn', done: { see: '#achieve-panel' } },
        ],
      },
    },
    {
      id: 'the-badges-window',
      h: 'The badges window',
      p: ['Press `B`, or open the Menu and choose Badges. The window is called Achievements.'],
      shot: {
        file: 'badges-and-feats-window',
        q: AT,
        setup: [{ key: 'b' }],
        crop: '#achieve-panel',
        narrow: true,
        alt: 'The Achievements window with its search box, filters and the first badges.',
        marks: [
          { at: '#achieve-search', edge: 'left', h: 'Search', p: 'Looks through badge names and what they ask for.' },
          { at: '[data-achieve-status="progress"]', edge: 'top', h: 'Filters', p: 'All, In progress, Unlocked or Not started.' },
          { at: '.badge-category-select .combo', edge: 'left', h: 'Category', p: 'One kind of badge, such as Cooking or Trophies.' },
          { at: '.badge-sort-select .combo', edge: 'right', h: 'Sort', p: 'Closest to done is the one to try.' },
          { at: '.badge-togo', edge: 'right', h: 'How far', p: 'The bar and the count say what is left.' },
          { at: '.badge-condition', edge: 'left', h: 'What it counts', p: 'Each thing the badge asks for, and how many you have.' },
        ],
      },
      list: ['A badge called **Secret Achievement** shows its name only once you have earned it.', 'A badge marked **Can\'t be earned yet** asks for something that is not in the game.'],
    },
    {
      id: 'find-a-badge',
      h: 'Find one to go for',
      p: ['There are hundreds, so let the window do the looking.'],
      demo: {
        q: AT,
        setup: [{ key: 'b' }],
        alt: 'The Achievements window beside the street.',
        steps: [
          { say: 'Click In progress, to see only the ones you have begun.', point: '[data-achieve-status="progress"]', done: { see: '[data-achieve-status="progress"][aria-pressed="true"]' } },
          { say: 'Open the Sort list.', point: '.badge-sort-select .combo-toggle', done: { see: '[role="option"][data-value="closest"]' } },
          { say: 'Choose Closest to done. The badge you could have soonest is on top.', point: '[role="option"][data-value="closest"]', done: { canvas: ['badgeSort', 'closest'] } },
          { say: 'Click the search box and type fruit.', point: '#achieve-search', act: [{ click: '#achieve-search' }, { type: 'fruit' }], done: { text: ['#achieve-search', 'fruit'] } },
        ],
      },
    },
    {
      id: 'your-feats',
      h: 'Feats of your own',
      p: ['Press `H` for the Feat window. When you play on your own, it holds a list of goals just for you. A finished one opens again later, so you can do it twice.'],
      demo: {
        q: `${AT}&featdemo=animal_love&featprogress=31`,
        alt: 'The street, with the Menu button in the top bar.',
        setup: [{ key: 'h' }],
        steps: [
          { say: 'This is the Feat window. The top half is a Feat you do by talking: three players say three lines in order. Click Gather a chain.', point: '#feat-gather', done: { see: '#feat-say' } },
          { say: 'Two companions joined you, and it is your turn. Click Say line 1. They answer you in the street chat.', point: '#feat-say', done: { gone: '#feat-panel' } },
        ],
      },
    },
    {
      id: 'the-feat-of-the-day',
      h: 'The Feat everybody shares',
      p: ['Online, one Feat runs for the whole world each day, and everything anyone does toward it counts. The names in this picture are made up.', '**The Good Neighbor** counts the packages you leave with other players\' Butlers, once for each Butler. While it runs, a tick stands over a Butler you have given to, and the Feat window lists those homes for you. It also lists the Butlers that were full when you were there, and how long ago that was.'],
      demo: {
        q: `${AT}&featboarddemo=24&featboardplace=9`,
        setup: [{ key: 'h' }],
        alt: 'The Feat window with Today\'s Feat: a bar with three goals, your own count and place, and the top five players.',
        steps: [
          { say: 'The bar fills for everyone, and the marks on it are the goals. Under it are your own count and your place. Click Show all.', point: '[data-world-feat-board="run"] summary', done: { see: '[data-world-feat-board="run"][open]' } },
          { say: 'Scroll down to find yourself in the list.', done: { any: true } },
        ],
      },
    },
  ],
  more: [['Every badge', '/encyclopedia/achievements/'], ['Every Feat', '/encyclopedia/feats/']],
};

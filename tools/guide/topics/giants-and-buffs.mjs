// A quiet street: no crab to talk over the windows (an unanswered crab also holds an award screen back).
const AT = 'streetdemo=GLI32N0F1UD114O&streetx=1250&streety=930';

const SHRINE = 'streetdemo=GHVM1R8OA7B2IRT&streetx=1630&streety=1180';
const GAVE = [{ key: 'Enter' }, { click: '#verb-menu [data-verb="donate_to"]' }, { click: '[data-shrine-donate]' }, { wait: 4000 }, { click: '#giant-meets-panel button' }, { wait: 800 }];

export default {
  title: 'Energy, buffs and Giants',
  blurb: 'Read the rings and effects at the top of the screen, and give to a shrine for favor.',
  lead: 'The top left of the screen says how you are doing. This page is about the numbers there: energy, mood, the effects you are under, and your favor with the Giants.',
  parts: [
    {
      id: 'energy-and-mood',
      h: 'Energy and mood',
      p: ['The first ring is energy, the second is mood. Doing things uses energy, and mood slips away slowly by itself. A ring empties as the number goes down.', 'Energy slips away slowly too, but not while the chat fills the screen (`J`) and you stay put.'],
      demo: {
        q: `${AT}&vitalsdemo=30,55`,
        setup: [{ click: '.meta-pill.energy' }],
        alt: 'The list of things to eat, open under the energy ring in the top bar.',
        steps: [
          { say: 'This list opens when you click the energy ring. The best thing in your pack is on top. Click Meat to eat one, and watch the ring.', point: '[data-vital-use="meat"]', done: { text: ['#vitals-menu .vitals-menu-head', '4\\d/'] } },
          { say: 'Now click the mood ring. It works the same way, but nothing in this pack would help. A drink from a vendor would.', point: '.meta-pill.mood', done: { see: '#vitals-menu[data-stat="mood"]' } },
        ],
      },
      shot: {
        file: 'giants-and-buffs-low',
        q: `${AT}&vitalsdemo=15,12`,
        crop: '#hud-stats',
        alt: 'The top left of the screen when energy and mood are both low: a red-orange ring, a grey face in the rain, and a Low energy pill.',
        marks: [
          { at: '#hud-stats .ring[data-stat="energy"]', edge: 'top', h: 'Energy', p: 'Green when it is high, then yellow, orange and red as it runs out.' },
          { at: '#hud-stats .ring[data-stat="mood"]', edge: 'bottom', h: 'Mood', p: 'Blue and smiling at the top, then green, yellow and brown. Under 20 it goes dark and rains on you.' },
          { at: '#low-energy-btn', edge: 'top', h: 'Low energy', p: 'Appears when you should eat. Click it for the same list.' },
        ],
      },
      tip: 'With the list open, the number keys 1 to 5 eat the thing on that row.',
    },
    {
      id: 'buffs',
      h: 'Effects on you',
      p: ['Some food, drinks and herbs put an effect on you for a while. Each one gets a little picture with the time it has left.'],
      demo: {
        q: `${AT}&buffdemo=rookswort,purple_flower&buffactivate=1`,
        setup: [{ wait: 1500 }],
        alt: 'Two effects at the top of the screen, each a small picture with its time.',
        steps: [
          { say: 'Click an effect to read what it does. Y opens the same window.', point: '#buff-strip .buff-chip', act: { key: 'y' }, done: { see: '#buffs-panel' } },
          { say: 'Some effects can be stopped early. Click End effect.', point: '#buffs-panel .buff-card .content-action-btn', done: { any: true } },
        ],
      },
      list: ['**In** before the time means the effect has not started yet.', 'Rest the pointer on a picture to read about it without opening anything.', 'The lower half of the Buffs window lists things in your pack that would give you an effect.'],
    },
    {
      id: 'give-to-a-shrine',
      h: 'Give to a shrine',
      p: ['A shrine is a stone bowl, and each one belongs to a Giant. Give it something from your pack and you get iMG, mood and favor with that Giant.'],
      demo: {
        q: SHRINE,
        alt: 'The player beside a shrine, a stone bowl on a grassy path.',
        steps: [
          { say: 'You are standing by a shrine. Press Enter.', act: { key: 'Enter' }, done: { see: '#verb-menu [data-verb="donate_to"]' } },
          { say: 'Click Donate.', point: '#verb-menu [data-verb="donate_to"]', done: { see: '#shrine-panel' } },
          { say: 'Each thing says how much favor one of it is worth. Click Butterfly Lotion.', point: '#shrine-list .shrine-tile:nth-child(3)', done: { see: '#shrine-list .shrine-tile:nth-child(3).active' } },
          { say: 'Click Donate. The favor is yours.', point: '[data-shrine-donate]', done: { see: '#giant-meets-panel' } },
          { say: 'After your first gift to a Giant, it introduces itself. Read its tip, then click Pleased to meet you.', point: '#giant-meets-panel button', done: { gone: '#giant-meets-panel' } },
        ],
      },
      tip: 'You can also drag a thing from your pack straight onto the shrine.',
    },
    {
      id: 'favor',
      h: 'See your favor',
      p: ['Once you have favor with any Giant, a small symbol with a number joins the top bar. It shows the Giant of the street you are on. Click it to see all eleven.'],
      demo: {
        q: SHRINE,
        setup: [...GAVE, { click: '#favor-stat' }],
        alt: 'The favor list under the top bar: eleven Giants, each with a bar and a count.',
        steps: [
          { say: 'This list opens when you click the favor symbol. Each bar fills up toward an emblem. Click Zille, and the game finds the closest shrine.', point: '#favor-pop .favor-row[data-giant="zille"]', done: { canvas: ['favorShrine', 'zille@'] } },
          { say: 'The card at the side shows the way there.', done: { any: true } },
        ],
      },
      list: ['When a bar is full, that Giant has an **emblem** for you. Walk past one of their shrines with room in your pack and it is yours.', 'Some skills can only be learned after you spend an emblem. See [Find the way to a locked skill](/guide/skills-and-imagination/#reach-a-locked-skill).'],
    },
    {
      id: 'learn-faster',
      h: 'Spend favor to learn faster',
      p: ['While you are learning a skill, favor can take time off it. Any Giant helps, and the skill\'s own Giant helps the most. The Skills window names that Giant under the skill you are learning.'],
      demo: {
        q: `${SHRINE}&skilldemo=mining_1`,
        setup: GAVE,
        alt: 'The player beside a shrine, with a skill counting down in the top bar.',
        steps: [
          { say: 'You are learning a Mining skill, and you have a little favor. Press Enter by the shrine.', act: { key: 'Enter' }, done: { see: '#verb-menu [data-verb="check_favor"]' } },
          { say: 'Click Check favor.', point: '#verb-menu [data-verb="check_favor"]', done: { see: '#shrine-panel [data-shrine-learn-spend]' } },
          { say: 'The window says how much time your favor would save. Click Spend.', point: '#shrine-panel [data-shrine-learn-spend]', done: { text: ['#quest-dialogue', 'Yes, Spend'] } },
          { say: 'Click Yes, Spend! and look at the clock in the top bar.', point: '#quest-dialogue-next', done: { gone: '#quest-dialogue' } },
        ],
      },
    },
  ],
  more: [['The eleven Giants', '/encyclopedia/giants/'], ['Every effect', '/encyclopedia/buffs/'], ['Food and drink', '/encyclopedia/foods/']],
};

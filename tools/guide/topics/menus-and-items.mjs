// Sylvan Grove: a quiet street, so nothing walks into the picture.
const QUIET = 'streetdemo=GCR10NQRPKJ16H6';
const inPack = (cls) => `#pack-items [data-tsid="${cls}"]`;

export default {
  title: 'Menus, and what you can do with things',
  blurb: 'Click almost anything to see what you can do with it: eat it, drop it, fix it, give it away.',
  lead: 'Nearly everything in the game has a small menu: a tree, a piggy, an apple on the ground, an apple in your pack. They all work the same way, so once you know one you know them all.',
  parts: [
    {
      id: 'things-in-the-street',
      h: 'Things in the street',
      p: [
        'Click a thing to open its menu, or walk up to it and press `E` or `Enter`. Each line is something you can do. Click the line, or press the number in front of it.',
        'A number beside a lightning bolt is the energy it takes. The box at the bottom explains the line you are on.',
      ],
      demo: {
        q: 'caredemo=bean&careskill=1&carereset=1&wateringremaining=20&streetdemo=GCR10NQRPKJ16H6',
        alt: 'A menu over a Fruit Tree with numbered lines: Pet, Water, Harvest and Talk to, and the energy each one takes.',
        setup: [{ key: 'e' }],
        steps: [
          { say: 'The menu is open. Press the `Down` arrow and watch the box at the bottom change.', act: { key: 'ArrowDown' }, point: '#verb-menu', done: { any: true } },
          { say: 'Press `1`, or click the first line, to do it.', act: { key: '1' }, point: '#verb-menu .vm-row', done: { gone: '#verb-menu' } },
        ],
      },
      keys: [
        ['E / Enter', 'Open the menu of the thing beside you, or do the line you are on'],
        ['Up / Down', 'Move along the lines. `W` and `S` work too'],
        ['1', 'Do the first line. `2` to `9` do the others'],
        ['0 / Backspace', 'Back to the first list, when a line has opened a second one'],
        ['Esc', 'Close the menu'],
      ],
      tip: 'Some things act at once when you click them, such as a mailbox or a signpost. Right-click one to see its menu first.',
    },
    {
      id: 'several-at-once',
      h: 'When there are several things, or a line is locked',
      p: [
        'With more than one thing in reach, `E` asks which one you mean. Click it, or use the arrow keys and `Enter`. Clicking the thing itself in the street skips the question.',
        'A line with a small padlock is something you cannot do yet. Rest your pointer on it, or tap it, and the box says why. It is often a skill to learn, a tool to carry, or a full pack.',
      ],
      demo: {
        q: `bagdemo=full&${QUIET}`,
        alt: 'The player beside a signpost, with some plums on the ground and a full pack.',
        steps: [
          { say: 'You are by a signpost, and there are Plums at your feet. Press `E`.', act: { key: 'e' }, done: { see: '[role="option"][aria-label^="Plum"]' } },
          { say: 'The Plum is grey, because there is nothing you can do with it just now. Click it to see why.', point: '[role="option"][aria-label^="Plum"]', done: { see: '#verb-menu [data-verb="pickup"]' } },
          { say: '**Pick up** has a padlock, and the box says why: the pack is full. Press `Esc` to close the menu.', point: '#verb-menu [data-verb="pickup"]', act: { key: 'Escape' }, done: { gone: '#verb-menu' } },
        ],
      },
    },
    {
      id: 'things-in-your-pack',
      h: 'Things in your pack',
      p: [
        'Click a stack in the row at the bottom, or in an open bag, and its menu stands over it. The lines depend on the thing: food can be eaten, a seed planted, a tool repaired. A small arrow at the end means the line asks something first.',
        'These are the ones people miss:',
      ],
      list: [
        '**Show recipes** lists everything you could make with it.',
        '**Create link for chat** puts its name in the chat box, so others can click it and see what you mean.',
        '**Keep this** stops something you treasure being sold, donated, traded, given or dropped by mistake. A small ribbon marks it, and you can still eat and use it. With more than one, the row says **Keep all** and marks every one of them. A bag has it too, for everything inside.',
        '**Find Sellers** looks for other players who sell it. It works when you play online.',
        'The little **book** on the corner opens the item\'s own card.',
      ],
      demo: {
        q: `bagdemo=hero&${QUIET}`,
        alt: 'The menu of an Apple in the pack: Eat one, Eat more, Find Sellers, Create link for chat, Keep this, Show recipes and Drop.',
        setup: [{ click: inPack('apple') }],
        steps: [
          { say: 'This is the Apple\'s menu. Click the Grain beside it to see that one instead.', point: inPack('grain'), done: { text: ['#pack-popover-title', 'Grain'] } },
          { say: 'Click **Show recipes**.', point: '[data-pack-make]', done: { see: '#make-panel' } },
          { say: 'Everything that uses Grain. Click the × to close it.', point: '#make-close', done: { gone: '#make-panel' } },
        ],
      },
    },
    {
      id: 'how-many',
      h: 'How many?',
      p: [
        'Eating more, dropping, giving, feeding, buying and selling all ask how many in the same way. Use − and +, type a number, or click **Max** for the most you can use. **Just One** does it straight away with one.',
        'When you eat or drink, the count goes over every stack of it you carry, and starts with the one you clicked. The line under the number says when more than one stack goes. It never goes past what your energy or mood can take.',
        'Read the lines under the number before you press the button. For food they say what you will get, and when you would be full before you finish.',
      ],
      demo: {
        q: `fooddemo=sammich&foodcount=6&foodenergy=20&foodonly=1&${QUIET}`,
        alt: 'Eat how many Sammiches? A number with minus, plus and Max, what they give, and the buttons Just One and Eat 1.',
        setup: [{ click: inPack('sammich') }, { click: '[data-pack-eat-many]' }],
        steps: [
          { say: 'You are hungry. Click **+** to eat two.', point: '[data-pack-eat-inc]', done: { text: ['[data-pack-eat-num]', '^2$'] } },
          { say: 'It says you would be full after 3. The small buttons at the top are handy amounts, so click **3**.', point: '[data-pack-eat-choice="3"]', done: { text: ['[data-pack-eat-num]', '^3$'] } },
          { say: 'Click **Eat 3**.', point: '[data-pack-eat-confirm]', done: { gone: '[data-pack-eat-confirm]' } },
        ],
      },
      keys: [
        ['Up / Down', 'One more or one fewer. `Page Up` and `Page Down` go by ten'],
        ['Home / End', 'One, or the most you can'],
        ['J', 'Just one, now'],
        ['Enter', 'Do it'],
      ],
    },
    {
      id: 'eat-and-drink',
      h: 'Eat something quickly',
      p: [
        'Press `F` and the food you are carrying comes up over your head, with the best choice for your energy right now already picked. `Enter` eats it, and the arrow keys choose something else.',
        'Even quicker: hold `Shift` and click any food or drink in your pack to have one, with no menu at all.',
      ],
      demo: {
        q: `bagdemo=hero&${QUIET}`,
        alt: 'A window called Eat what? over the player, with pictures of nine foods and the best one picked.',
        setup: [{ key: 'f' }],
        steps: [
          { say: 'The Meat is picked, because it fills you best just now. Press `Enter` to eat one.', act: { key: 'Enter' }, point: '#verb-menu .vm-pick.is-best', done: { see: '#pack-items [aria-label^="Meat × 1"]' } },
          { say: 'Press `F` again whenever you like. That is all there is to it.', act: { key: 'f' }, done: { see: '#verb-menu .vm-pick' } },
        ],
      },
      tip: 'Which foods give the most? [The food list](/encyclopedia/foods/) in the Encyclopedia puts them in order.',
    },
    {
      id: 'the-item-card',
      h: 'What is this thing?',
      p: [
        'The little **book** on the corner of a menu opens the item\'s card: what it is, what it is for, what it is worth, and how many fit in a slot. **Where to find it** names the nearest street that has one, and can set your route there.',
        'Animals, trees, patches and rocks have the book on their menu too, with what they are and what they give.',
        'Names with a line under them open another card. **Back** takes you to the one before.',
      ],
      demo: {
        q: `bagdemo=hero&${QUIET}`,
        alt: 'The card of an Egg: its picture, a description, Where to find it with two buttons, and what it is worth.',
        setup: [{ click: inPack('egg_plain') }, { click: '.pack-pop-info' }],
        steps: [
          { say: 'This is the Egg\'s card. Click the name **Egg Seasoner** in it.', point: '#item-info [data-gi="item:egg_seasoner"]', done: { text: ['#item-info-title', 'Egg Seasoner'] } },
          { say: 'Now you are on that card. Click **Back**.', point: '#item-info [data-item-info-back]', done: { text: ['#item-info-title', '^\\s*Egg\\s*$'] } },
          { say: 'Click **OK!** to close it.', point: '#item-info [data-item-info-ok]', done: { gone: '#item-info' } },
        ],
      },
    },
    {
      id: 'drag-it',
      h: 'Drop it, feed it, sell it, give it: by dragging',
      p: ['You can drag a stack out of your pack and let go of it over whatever it is for. A small label tells you what will happen before you let go.'],
      list: [
        'Onto open ground: it drops at your feet, after asking how many. Anyone can pick up what you drop.',
        'Onto an animal: feeds it.',
        'A tool onto what it works on: a pick onto a rock, a watering can onto a tree.',
        'Onto a shrine: opens its window to donate.',
        'Onto an open vendor window: gets it ready to sell.',
        'Onto another player, when you play online: opens the window to give it. **Give to…** in the stack\'s menu does the same, and works for tools and bags too.',
      ],
      demo: {
        q: `bagdemo=hero&caredemo=bean&careskill=1&carereset=1&${QUIET}`,
        alt: 'A Fruit Tree beside the player, and the pack along the bottom with food and tools in it.',
        steps: [
          { say: 'Drag the Watering Can up onto the tree and let go when it says **Water this Fruit Tree**.', point: inPack('watering_can'), act: { drag: [inPack('watering_can'), [48, 61]] }, done: { canvas: ['worldDropLast', '^ran:.*:water$'] } },
          { say: 'Now drag the Cherries onto the bare ground, further right, and let go.', point: inPack('cherry'), act: [{ wait: 4000 }, { drag: [inPack('cherry'), [80, 76]] }], done: { see: '[data-pack-drop-confirm]' } },
          { say: 'It asks how many. Click **Drop 1**.', point: '[data-pack-drop-confirm]', done: { see: '#pack-items [aria-label^="Cherry × 11"]' } },
        ],
      },
      tip: 'On a phone, hold your finger still on the stack until it lifts, then slide it.',
    },
    {
      id: 'tools',
      h: 'Tools wear out, and you can fix them',
      p: [
        'The little bar under a tool shrinks as you use it. At nothing the tool is broken, and it will not work until it is repaired.',
        'Fixing needs the skill [Tinkering](/encyclopedia/skills/tinkering_1/) and a [Tinkertool](/encyclopedia/items/tinkertool/) in your pack. Click the worn tool and choose **Repair**, or drag the Tinkertool onto it. It takes energy, and the number on the line says how much. Look before you click, for a very worn tool can take nearly all you have.',
        'Lots of worn tools? Choose **Repair all tools** in any worn tool’s menu, or in the Tinkertool’s, for a list of them all. There **Repair all** mends one after another. It stops before your energy gets very low, and you can stop it any time. A tool keeps whatever was mended. A red dot on a bag means a broken tool is inside.',
      ],
      demo: {
        q: `tooldemo=pick&toolremaining=70&${QUIET}`,
        alt: 'A Pick\'s menu: its condition is 70 out of 100, and the first line is Repair with the energy it takes.',
        setup: [{ click: '#pack-items [data-pack-bag="b1"]' }, { click: '#pack-bag [data-tsid="pick"]' }],
        steps: [
          { say: 'Under the name is how worn the Pick is. Click **Repair**, and wait a moment while it is mended.', point: '[data-pack-repair]', done: { see: '#pack-bag [data-tsid="pick"][aria-label*="100 percent"]' } },
          { say: 'The bar under the Pick is full again. Click the × to close the toolbox.', point: '.pack-bag-close', done: { gone: '#pack-bag' } },
        ],
      },
    },
  ],
  more: [
    ['Your pack and bags', '/guide/pack-and-bags/'],
    ['Making things', '/guide/making-things/'],
    ['Every item in the Encyclopedia', '/encyclopedia/items/'],
  ],
};

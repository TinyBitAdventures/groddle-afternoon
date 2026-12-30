const QUIET = 'streetdemo=GCR10NQRPKJ16H6';

export default {
  title: 'Making things',
  blurb: 'Cook, grind, brew and build: pick a tool, pick a recipe, say how many.',
  lead: 'Everything you make, from a bun to a metal rod, is made in one window. Pick a tool, pick a recipe, and say how many.',
  parts: [
    {
      id: 'make-something',
      h: 'Make something',
      p: [
        'Press `N`, or click the hammer at the top of the screen. Each tile is a tool, with how many of its recipes you can make right now. Greyed tiles are tools you do not have.',
        'You can also click a tool in your pack and choose **Make with** it. Making takes a moment each. Close the window and it carries on without you, or click **Cancel** to stop. What is already made is yours.',
      ],
      demo: {
        q: QUIET,
        alt: 'The Make window beside the street, with tiles for each tool in groups: Food, Drinks, Changing and seasoning, Mining and metal.',
        setup: [{ key: 'n' }],
        steps: [
          { say: 'Click the **Knife & Board**.', point: '[data-make-tool="knife_and_board"]', done: { see: '[data-make-recipe="flour"]' } },
          { say: 'These are its recipes. Click **Flour**.', point: '[data-make-recipe="flour"]', done: { see: '[data-make-go]' } },
          { say: 'Click **+** to make two.', point: '#make-panel [data-mq="+"]', done: { text: ['#make-panel [data-mq-val]', '^2$'] } },
          { say: 'Click **Make**, and watch it being made.', point: '[data-make-go]', done: { text: ['#make-result', 'You made 2'] } },
        ],
      },
    },
    {
      id: 'read-a-recipe',
      h: 'Read a recipe',
      p: ['A recipe tells you everything before you spend anything.'],
      shot: {
        file: 'making-things-recipe',
        q: QUIET,
        setup: [{ key: 'n' }, { click: '[data-make-tool="frying_pan"]' }, { click: '[data-make-recipe="bun"]' }],
        crop: '#make-panel',
        narrow: true,
        alt: 'The recipe for a Bun: a Flour you do not have, a Pinch of Salt you do, a number to set, and the Make button.',
        marks: [
          { at: '#make-tools-back', h: 'Back', p: 'One step back: to the recipes, then to the tools. `Backspace` does the same.', edge: 'right' },
          { at: '#make-panel [data-make-why]', h: 'What is wrong', p: 'If you cannot make it now, a red line says why.', edge: 'right' },
          { at: '#make-panel .make-ing-name', h: 'An ingredient', p: 'How many it takes, and how many you have. Click its name for its card, which says where to find it.', edge: 'left' },
          { at: '[data-make-ingredient-make="flour"]', h: 'Make that first', p: 'You can make this ingredient yourself. The picture is the tool it needs.', edge: 'top' },
          { at: '#make-panel [data-mq="max"]', h: 'How many', p: 'Type a number, or click **Max** for as many as you can make now. Set it higher than that to see what you would need.', edge: 'bottom' },
          { at: '[data-make-go]', h: 'Make', p: 'Pale until you have everything. Rest your pointer on it, or tap it, to hear why.', edge: 'right' },
          { at: '#make-meta', h: 'Energy', p: 'What it takes, and what you have.', edge: 'left' },
        ],
      },
    },
    {
      id: 'missing-ingredients',
      h: 'Something is missing',
      p: [
        'When an ingredient is one you can make, there is a **Make** button beside it. It takes you to that recipe, and back again when you are done.',
        'When a vendor sells it, there is a **Find** button. That sets your route to the nearest one, and the Make window stays open.',
      ],
      demo: {
        q: QUIET,
        alt: 'The recipe for a Bun, with a Make button beside the Flour that is missing.',
        setup: [{ key: 'n' }, { click: '[data-make-tool="frying_pan"]' }, { click: '[data-make-recipe="bun"]' }],
        steps: [
          { say: 'A Bun needs Flour, and you have none. Click **Make** beside it.', point: '[data-make-ingredient-make="flour"]', done: { see: '[data-make-for]' } },
          { say: 'This makes Flour out of Grain. Click the big **Make**.', point: '[data-make-go]', done: { text: ['#make-result', 'You made'] } },
          { say: 'Done. Click **← Bun** to go back to your Bun.', point: '#make-tools-back', done: { see: '[data-make-ingredient="flour"]' } },
          { say: 'The red line is gone. Click **Make** for your Bun.', point: '[data-make-go]', done: { text: ['#make-result', 'You made 1 Bun'] } },
        ],
      },
      tip: 'In any home of yours, food in a Refrigerator and things in your Storage Display Boxes on the floor you stand on count as yours. A box that is for sale is left alone. A cabinet counts too, last of all, once you turn on **Use for making** in its window. What you need comes out by itself when you press **Make**.',
    },
    {
      id: 'search-recipes',
      h: 'Find a recipe, or see what you can make now',
      p: [
        'Type in the box at the top of the Make window to search every tool at once, by what it makes or by what goes in. Inside a tool, the box searches only that tool.',
        'Tick **Can make now** to hide everything you are missing something for. It stays ticked until you untick it, so look there first if recipes seem to have gone.',
      ],
      demo: {
        q: QUIET,
        alt: 'The Blender\'s recipes: three it can make now, and others with red lines saying what is missing.',
        setup: [{ key: 'n' }, { click: '[data-make-tool="blender"]' }],
        steps: [
          { say: 'The red lines say what is missing. Tick **Can make now** to hide those.', point: '#make-panel label:has(#make-canmake)', done: { see: '#make-canmake:checked' } },
          { say: 'Only what you can make this minute is left. Click **Show them** to bring the rest back.', point: '[data-make-show-more]', done: { text: ['#make-list', 'Missing'] } },
          { say: 'Now go back to all your tools: click **← Tools**.', point: '#make-tools-back', done: { see: '[data-make-tool="blender"]' } },
          { say: 'Click the search box and type **cherry**.', point: '#make-search', act: [{ click: '#make-search' }, { type: 'cherry' }], done: { text: ['#make-title', 'cherry'] } },
        ],
      },
      list: ['A line at the end, such as **21 recipes you haven\'t learned yet**, folds away the ones you do not know. Click it to see them, and what each one needs.'],
    },
    {
      id: 'why-not',
      h: 'When you cannot make it',
      p: ['The lines on the recipe, and the **Make** button itself, say what is in the way:'],
      list: [
        '**You\'re missing an ingredient!** Look down the list for the red ones.',
        '**You need a Saucepan to make this**, or whichever tool it is. You have to own one, but it can be in any bag.',
        '**You need a working Frying Pan to make this.** Yours is worn out. [Repair it](/guide/menus-and-items/#tools).',
        '**You need** and the name of a skill. Click the name to see it in your Skills.',
        '**You don\'t know how to make this.** You will learn it later, from a quest or by finding it out.',
        '**Unskilled** means it is slower, takes more energy and may not work. Learning the skill for that tool puts that right.',
        '**You need more energy!** Eat something, or make fewer.',
        '**You can make up to 3 now.** The number you asked for is too high.',
      ],
    },
    {
      id: 'machines',
      h: 'Machines',
      p: [
        'A few things, such as metal rods and fuel cells, are made in big machines that stand on the floor. There are some in the [Community Machine Rooms](/encyclopedia/how/community-machine-rooms/) that anyone can use, and you can have your own at home.',
        'Walk up to one and choose **Use**. It is the same Make window with one difference: the machine works on its own while you do something else, and you come back to **Collect** what it made. The window also says how much fuel is in it.',
      ],
      demo: {
        q: 'doordemo=GCR10K3BPJK1U6F&doorindex=0&doorautoplay=1&machineroomdemo=fuelmaker',
        alt: 'A Community Machine Room: a row of big yellow, white, orange and grey machines along the wall.',
        setup: [{ wait: 8000 }],
        steps: [
          { say: 'You are standing between two machines. Press `E`, and it asks which one.', act: { key: 'e' }, done: { see: '[role="option"][aria-label^="Fuelmaker"]' } },
          { say: 'Click the **Fuelmaker**.', point: '[role="option"][aria-label^="Fuelmaker"]', done: { see: '#verb-menu .vm-row' } },
          { say: 'This is the Fuelmaker\'s menu. Click **Use**.', point: '#verb-menu .vm-row', done: { see: '#make-panel' } },
          { say: 'The same window as always. Click **Fuel Cell**.', point: '[data-make-recipe]', done: { see: '[data-make-fuel]' } },
          { say: 'One line says how much fuel it burns, and how much the tank has. The **Make** button is at the bottom: scroll down if you cannot see all of it. Click the × to close the window.', point: '#make-close', done: { gone: '#make-panel' } },
        ],
      },
    },
  ],
  more: [
    ['Menus, eating, dropping and tools', '/guide/menus-and-items/'],
    ['Every recipe in the Encyclopedia', '/encyclopedia/recipes/'],
    ['The Crafty Bot, which makes things for you', '/encyclopedia/how/use-the-crafty-bot/'],
  ],
};

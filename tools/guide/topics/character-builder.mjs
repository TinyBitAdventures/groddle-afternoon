export default {
  title: 'The Character builder',
  blurb: 'Hair, face, clothes, glasses, and outfits you can change into with one click.',
  lead: 'Everything you can look like is in one window, all of it free, and you can change as often as you like. Nothing you try goes on until you click Wear.',
  parts: [
    {
      id: 'open',
      h: 'Open it from your dressing room',
      p: [
        'Click the ring with your level in it, top left, and your dressing room opens. The things in the room are buttons: the mirror and the wardrobe both open the Character builder, the mirror at your hair and the wardrobe at your clothes.',
        'Or press `L` anywhere. On a phone, open the Menu and tap **Look**.',
      ],
      demo: {
        q: '',
        setup: [{ click: '#player-menu-btn' }],
        alt: 'The dressing room at the top left: a small room with a mirror, a wardrobe, a bookcase and a brain on a shelf round your character.',
        steps: [
          { say: 'This is your dressing room. Click the **Wardrobe**.', point: '[data-room-thing="wardrobe"]', done: { see: '#avatar-panel' } },
          { say: 'The Character builder opens. Close it with the ×.', point: '#avatar-close', done: { gone: '#avatar-panel' } },
          { say: 'Now the quick way: press `L`.', act: { key: 'l' }, done: { see: '#avatar-panel' } },
        ],
      },
    },
    {
      id: 'the-window',
      h: 'What is in the window',
      p: ['The tabs come in two rows. **Look** is you: hair, face and skin. **Outfit** is what you have on.'],
      shot: {
        file: 'character-builder-window',
        q: '',
        setup: [{ key: 'l' }, { wait: 1500 }],
        crop: '#avatar-panel .avatar-card',
        alt: 'The Character builder with its picture of you on the left, the tabs at the top and a page of hair styles.',
        marks: [
          { at: '#avatar-preview', h: 'You, as you will look', p: 'It changes with every click. Your character on the street stays as it was until you click Wear.' },
          { at: '.avatar-emotes', h: 'Four faces', p: 'See the new look surprised, angry, happy and sleepy.' },
          { at: '.avatar-preset-groups', h: 'Ready made looks', p: '**Looks**, **Starter** and **Costumes** each hold a row of whole looks to start from.' },
          { at: '.avatar-tab[data-slot="skin"]', edge: 'right', h: 'Look', p: 'Hair, Face and Skin. Under Face are the eyes, nose, mouth and ears, with sliders for their size and place.' },
          { at: '.avatar-tab[data-slot="bracelet"]', edge: 'right', h: 'Outfit', p: 'Top (dresses too), Coat, Bottom, Shoes, Hat, Glasses and Bracelet.' },
          { at: '.avatar-tab[data-slot="fresh"]', edge: 'left', h: 'Start fresh', p: 'A short list with four choices for each part, for when a whole wardrobe is too much.' },
          { at: '.avatar-search', edge: 'right', h: 'Search', p: 'Type a word, such as curl or bandana, to find a style by its name. From three letters it also shows what it finds in the other parts.' },
          { at: '.avatar-page-next', edge: 'right', h: 'More pages', p: 'There are usually several pages of styles.' },
          { at: '#avatar-random', edge: 'left', h: 'Random and Reset', p: 'Random makes a surprise. Reset goes back to the look you are wearing now.' },
          { at: '#avatar-apply', edge: 'right', h: 'Wear', p: 'Puts the look on and closes the window.' },
        ],
      },
    },
    {
      id: 'style-and-colour',
      h: 'Pick a style and a colour',
      p: ['Choose the style first. Under the pictures are its colours: some pieces come in many, some in only one or two.'],
      demo: {
        q: '',
        setup: [{ key: 'l' }, { wait: 800 }, { click: '.avatar-tab[data-slot="top"]' }],
        alt: 'The Character builder on the Top tab: a page of shirts to pick from, with the colours of the one worn underneath.',
        steps: [
          { say: 'Click the red shirt with yellow flowers.', point: '.avatar-style-chip[data-index="3"]', done: { see: '.avatar-style-chip.active[data-index="3"]' } },
          { say: 'Now your hair: click **Hair**.', point: '.avatar-tab[data-slot="hair"]', done: { see: '#avatar-swatches[data-tab="hair"]' } },
          { say: 'Pick a hair colour, any you like.', point: '.avatar-swatch-small[title="#339993"]', done: { gone: '.avatar-swatch-small.active[title="#cacae5"]' } },
          { say: 'Click **Wear** to walk out in it.', point: '#avatar-apply', done: { gone: '#avatar-panel' } },
        ],
      },
      tip: 'Changed your mind? Close the window with the ×, then choose **Leave without saving**.',
    },
    {
      id: 'glasses-and-bracelets',
      h: 'Glasses and a bracelet',
      p: ['The last two tabs in the Outfit row are easy to miss. Click **none** to take a pair of glasses or a bracelet off again.'],
      demo: {
        q: '',
        setup: [{ key: 'l' }, { wait: 800 }, { click: '.avatar-tab[data-slot="glasses"]' }],
        alt: 'The Glasses tab of the Character builder, with five pairs of glasses to try on.',
        steps: [
          { say: 'Try the **Round glasses**.', point: '.avatar-style-chip[data-name="glasses_round"]', done: { see: '.avatar-style-chip.active[data-name="glasses_round"]' } },
          { say: 'Click **Bracelet**.', point: '.avatar-tab[data-slot="bracelet"]', done: { see: '#avatar-swatches[data-tab="bracelet"]' } },
          { say: 'Put the **Fuzzy bracelet** on.', point: '.avatar-style-chip[data-name="fuzzy_bracelet"]', done: { see: '.avatar-style-chip.active[data-name="fuzzy_bracelet"]' } },
        ],
      },
    },
    {
      id: 'outfits-and-looks',
      h: 'Save outfits and looks',
      p: [
        'The window keeps two kinds of thing, further down. A saved **outfit** is only your clothes. A saved **look** is only your face, hair and skin. So you can put on another outfit and still be you, or wear one outfit with two different faces. There is room for 20 of each.',
      ],
      list: [
        '**Save outfit** and **Save look** are beside Wear.',
        'Click an outfit to wear it. **Update** swaps what it holds for what you have on now.',
        'Click a saved look to see it on every outfit. Click its **Wear** to put it on.',
        'Some outfits need their own hair. Click **Hair** under an outfit and it keeps the hair it was saved with.',
        'A piece made for you saves with an outfit too. Wearing the outfit puts it on, or takes it off if the outfit was saved without it. The piece also sits in its own tab, such as **Glasses**, to put on and take off there.',
        '**Your looks**, at the very bottom, needs no saving: it keeps whole looks you have worn for five minutes. `Shift L` opens the window there.',
      ],
      demo: {
        q: 'clothingsetsdemo=3&yourlooksdemo=3',
        setup: [{ key: 'Shift+L' }, { wait: 1200 }],
        alt: 'Three saved outfits in the Character builder, each a picture of you wearing it.',
        steps: [
          { say: 'You have three outfits saved here. Click the second to put it on.', point: '[data-clothing-set-wear="1"]', done: { see: '[data-clothing-set-wear="1"] [data-badge="wearing"]' } },
          { say: 'The clothes changed and your face stayed. Now click **Hair** under the third one, so it brings its own hair.', point: '[data-clothing-set-hair="2"]', done: { see: '[data-clothing-set-hair="2"][aria-pressed="true"]' } },
          { say: 'Click **Save look** to keep the face, hair and skin you have now.', point: '[data-saved-look-save]', done: { text: ['[data-clothing-sets-count="looks"]', '^1 /'] } },
        ],
      },
    },
    {
      id: 'clothing-command',
      h: 'Change clothes without opening the window',
      p: ['Your saved outfits are numbered. Type `/clothing` and a number in chat, and you are dressed. The outfit’s name works too.'],
      demo: {
        q: 'clothingsetsdemo=3',
        alt: 'The chat box with a slash typed in it, and the list of commands that opens above it.',
        setup: [{ key: '/' }],
        steps: [
          { say: 'Pressing `/` opens the chat box with the list of commands. Type **clothing 2** after the slash, then press `Enter`.', act: [{ type: 'clothing 2' }, { key: 'Enter' }], done: { text: ['[data-social-log]', 'Changed into Sunday best'] } },
        ],
      },
      list: [
        '`/clothing` alone lists your outfits and their numbers.',
        '`/clothing save` and a name saves what you have on.',
      ],
    },
    {
      id: 'take-everything-off',
      h: 'Take everything off',
      p: ['One button takes off your hat, glasses, bracelet, coat, top, bottom and shoes. Your face and hair stay. It is a good way to start an outfit from nothing.'],
      demo: {
        q: '',
        setup: [{ key: 'l' }, { wait: 1000 }],
        alt: 'The buttons at the bottom of the Character builder, with Take everything off beside Save look, Save outfit and Wear.',
        steps: [
          { say: 'Click **Take everything off**.', point: '[data-take-off-all]', done: { gone: '[data-take-off-all]:not([data-why-off])' } },
          { say: 'Feeling chilly? Click **Reset** to go back to what you were wearing.', point: '#avatar-reset', done: { see: '[data-take-off-all]:not([data-why-off])' } },
        ],
      },
    },
    {
      id: 'clothing-maker',
      h: 'Clothes players make',
      shot: {
        file: 'character-builder-clothing-maker',
        alt: 'The Clothing maker page: a character on a stage on the left, and pieces of clothing to choose on the right.',
        marks: [
          { x: 24, y: 62.3, h: 'The stage', p: 'Press Walk, Jump or Climb to see how the clothes move.' },
          { x: 49, y: 9.2, h: 'Ask Claude', p: 'Say what you would like to wear, and your own Claude draws it.' },
          { x: 61.7, y: 9.2, h: 'Start from a real piece', p: 'Give something from the wardrobe new colours.' },
          { x: 49.8, y: 14.1, h: 'My Closet', p: 'What you have made, kept in this browser.' },
        ],
      },
      p: [
        'The [Clothing maker](/clothing-maker/) is a page of its own on this website. Describe something to wear and let your own Claude draw it, or give a real piece from the wardrobe new colours, and watch it walk, jump and climb.',
        'Clothes made there are tried on there. They do not go in the Character builder. To see what others have made, and to vote, open [Community Creations](/creations/). People who make maps can lend them to you to wear [while you visit a map](/guide/community-maps/).',
      ],
    },
  ],
  more: [
    ['The whole wardrobe in the Encyclopedia', '/encyclopedia/wardrobe/'],
    ['Clothing maker', '/clothing-maker/'],
  ],
};

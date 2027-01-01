/** The Settings window (js/ui/settings-window.js), tab by tab. */
const STREET = 'streetdemo=GCRVT5V0BDO1HLF&streetx=3480';
const OPEN = [{ key: ',' }];

export default {
  title: 'Settings',
  blurb: 'What every switch does, and which ones are worth knowing about.',
  lead: 'One small window with three tabs, or four when you play online. Nearly every change happens at once, so try a switch and look at the street.',
  parts: [
    {
      id: 'open-it',
      h: 'Open Settings',
      p: ['Press `,` or choose **Settings** at the bottom of the Menu.'],
      demo: {
        q: STREET,
        alt: 'The Menu open at the top right, with Settings at its foot.',
        setup: [{ click: '#more-btn' }],
        steps: [
          { say: 'Click **Settings**.', point: '#settings-btn', done: { see: '#settings-window' } },
          { say: 'Click **Sound**, then **Controls**, to see the other tabs.', point: '#settings-tab-controls', done: { see: '#settings-panel-controls' } },
          { say: 'Click **Done** when you have finished.', point: '.settings-done', done: { gone: '#settings-window' } },
        ],
      },
    },
    {
      id: 'display',
      h: 'Display: how the game looks',
      p: ['The biggest change is **Zoom**: slide it towards Wide to see more of the street at once, or all the way to Farthest on a computer to fit a crowd in.'],
      demo: {
        q: STREET,
        storage: { 'groddle.zoom': '0.4' },
        alt: 'The Settings window on its Display tab, with Interface, Zoom, Night tint and other switches.',
        setup: OPEN,
        steps: [
          { say: 'Drag the Zoom slider all the way to the right, to **Original**.', point: '#settings-zoom', act: { drag: ['#settings-zoom', [70, 32]] }, done: { text: ['[data-zoom-control] output', 'Original'] } },
          { say: 'Scroll the list down a little and turn off **Street map**. The small map at the top right goes away. Turn it on again whenever you like.', point: '#settings-street-map', done: { gone: '#street-minimap' } },
        ],
      },
      list: [
        '**Interface**: Modern, or [Classic](/guide/classic-interface/), the look the game had in 2012.',
        '**Night tint**: the street darkens at dusk and at night.',
        '**Dark side panels**: when your window is wider than the street, plain dark at the sides instead of the street’s colours.',
        '**Sun and moon in the sky**: they cross the sky with the game’s clock.',
        '**Keep screen awake**: your screen does not switch itself off while you play. Meditating keeps it on anyway.',
        '**Need bubbles nearby**: animals and trees near you show what they need, without you pointing at them.',
        '**Street map**: the small map at the top right. `Shift M` does the same.',
        '**Pop-ups stay**: Normal, Longer, Longest, or Until I close it. For anyone who finds the notices too quick.',
      ],
    },
    {
      id: 'graphics',
      h: 'If the game is slow, or the picture breaks',
      p: ['Three switches at the bottom of the Display tab are there for older computers. Try them in this order, and stop at the first that helps.'],
      list: [
        '**Lite graphics**: the same game, using less memory. Auto turns it on for phones and tablets.',
        '**Safe graphics mode**: lower resolution and simpler effects, for a graphics card that keeps giving up.',
        '**Simple graphics (no graphics card)**: slower and plainer, but it works when nothing else does.',
      ],
      // The picture is taken by hand (the list is scrolled to its foot): Settings, the Display tab, Simple graphics on.
      shot: {
        file: 'settings-graphics',
        narrow: true,
        alt: 'The foot of the Display tab: Lite graphics, Safe graphics mode and Simple graphics, with a Reload now button.',
        marks: [
          { x: 3, y: 59, h: 'Lite graphics', p: 'Works at once.' },
          { x: 3, y: 69.7, h: 'Safe graphics mode', p: 'Waits until the page is loaded again.' },
          { x: 3, y: 78, h: 'Simple graphics', p: 'The last one to try. It also waits for a reload.' },
          { x: 58, y: 84, h: 'Reload now', p: 'Shows up when a change is waiting. Click it and the game starts again with the new setting.' },
        ],
      },
    },
    {
      id: 'sound',
      h: 'Sound',
      p: ['**World** is everything that pops and moos. **Buttons and fanfares** is the clicks and the award cards. **Music** is the music. Set them apart, or silence the lot with **Mute everything**.', 'The middle of the **Music** slider is the usual level. Move it right if the music is too quiet for you: a loud tune stops getting louder before a quiet one does.', '**Keep playing sound in the background** lets the music go on while you are in another tab.'],
      demo: {
        q: STREET,
        alt: 'The Settings window on its Sound tab, with sliders for World, Buttons and fanfares, and Music.',
        setup: [{ key: ',' }, { click: '#settings-tab-sound' }],
        steps: [
          { say: 'Turn on **Mute everything**.', point: '#settings-mute', done: { see: '#mute-btn[aria-pressed="true"], #sound-btn[data-muted="true"]' } },
          { say: 'And off again.', point: '#settings-mute', done: { see: '#sound-btn[data-muted="false"]' } },
        ],
      },
      tip: 'The speaker on the top bar opens the same sliders, with Zoom under them.',
    },
    {
      id: 'controls',
      h: 'Controls: keys, bags and routes',
      demo: {
        q: STREET,
        alt: 'The Settings window on its Controls tab, with Zoom keys, Bag packing and Routes.',
        setup: [{ key: ',' }, { click: '#settings-tab-controls' }],
        steps: [
          { say: 'Under **Bag packing**, choose **Fixed slots**. The line under it changes to say what it does.', point: '[data-bag-packing-control] [data-value="fixed"]', done: { text: ['[data-bag-packing-control]', 'stay where you put them'] } },
          { say: 'Choose **Pack tightly** to go back.', point: '[data-bag-packing-control] [data-value="tight"]', done: { text: ['[data-bag-packing-control]', 'move to the end'] } },
        ],
      },
      list: [
        '**Zoom keys**: turn off `-`, `=` and `0` if you keep pressing them by accident.',
        '**Focus follows mouse**: point at the chat to type there, point at the street to walk. Off unless you ask for it.',
        '**Bag packing**: whether things close up to fill a gap, or stay exactly where you put them.',
        '**Routes**: whether the way the Map finds may use the subway and the Moshi Moshi doors, or streets only.',
      ],
      tip: 'On a phone or a tablet this tab also holds the switches for the [on-screen stick and buttons](/guide/phones-and-tablets/).',
    },
    {
      id: 'account',
      h: 'Account: online only',
      p: ['When you play online there is a fourth tab, **Account**.'],
      list: [
        '**Appear offline**: nobody sees you on any online list, buddies included. Players on the same street still see you.',
        '**Profile bio, name, email and password**: write what other players read on your profile page, or change any of the rest.',
        '**Switch character** saves, then lets you pick another of yours.',
        '**Sign out** saves, then takes you back to the sign-in page.',
      ],
    },
    {
      id: 'which-stay',
      h: 'Which ones follow you',
      p: ['Playing online, most choices follow your character: sign in on another computer and Classic, Night tint, Street map, Need bubbles, Zoom keys and Pop-ups stay are as you left them.', 'Sound, zoom and the graphics switches stay with each device, because what suits a big screen rarely suits a small one.'],
    },
  ],
  more: [['Classic interface', '/guide/classic-interface/'], ['Controls and every key', '/guide/controls/'], ['Phones and tablets', '/guide/phones-and-tablets/']],
};

/** The phone's own layout, the touch controls, tablets and the phone page. */
const STREET = 'streetdemo=GCRVT5V0BDO1HLF&streetx=3480';

export default {
  title: 'Phones and tablets',
  blurb: 'The stick, Act, Jump and Hi, playing full screen, and the page that keeps your mail handy.',
  lead: 'The whole game plays on a phone or a tablet, by touch. A computer with a keyboard is still the easiest way to play, and phones are newer, so expect a rough edge now and then.',
  parts: [
    {
      id: 'the-phone-screen',
      h: 'The phone’s screen',
      p: ['It is the same game, arranged for thumbs. It works held upright or sideways.'],
      shot: {
        file: 'phones-and-tablets-screen',
        q: STREET,
        phone: true,
        narrow: true,
        alt: 'The game on a phone held upright: numbers and four buttons at the top, a round stick at the left, Act, Jump and a hand at the right, and the pack along the bottom.',
        marks: [
          { at: '#hud-stats', edge: 'bottom', h: 'Your numbers', p: 'Energy, mood, level, iMG and currants. Tap a ring, as on a computer.' },
          { at: '#fullscreen-btn', edge: 'bottom', h: 'Full screen', p: 'Hides the browser’s own bars.' },
          { at: '#bug-btn', edge: 'bottom', h: 'Report a problem', p: 'Tell the game’s makers what went wrong.' },
          { at: '#social-btn', edge: 'bottom', h: 'Chat and activity', p: 'What the game told you, and online, the chat, with your street above it.' },
          { at: '#more-btn', edge: 'bottom', h: 'The Menu', p: 'Quests, Make, Mail, the Map and everything else.' },
          { at: '#street-nameplate', edge: 'right', h: 'Where you are', p: 'Tap the little picture for the street map. Its **Map** button opens the big Map.' },
          { at: '[data-touch-stick] .touch-stick-base', edge: 'top', h: 'The stick', p: 'Slide it to walk, and up or down to climb.' },
          { at: '[data-touch-act]', edge: 'top', h: 'Act', p: 'Uses what is beside you.' },
          { at: '[data-touch-jump]', edge: 'top', h: 'Jump', p: 'Tap to jump.' },
          { at: '.touch-hi', edge: 'top', h: 'Hi', p: 'Say hi, or show how you feel.' },
          { at: '#pack-bar', edge: 'top', h: 'Your pack', p: 'Slide it sideways to see more.' },
        ],
      },
    },
    {
      id: 'walk-by-touch',
      h: 'Walk, jump and use things',
      p: ['Try it here with your mouse in place of a thumb.'],
      demo: {
        q: STREET,
        phone: true,
        alt: 'The game on a phone, with the round stick at the bottom left.',
        steps: [
          { say: 'Press on the stick and slide it to the right to walk.', point: '[data-touch-stick] .touch-stick-base', act: { drag: ['[data-touch-stick] .touch-stick-base', [34, 82]] }, done: { canvas: ['playerX', '^(?!3480)'] } },
          { say: 'Tap **Jump**.', point: '[data-touch-jump]', done: { canvas: ['playerAnim', 'jump|air|fall|lift'] } },
          { say: 'Tap **Act**. It opens the menu of what is beside you, or lets you choose when there are several things.', point: '[data-touch-act]', done: { see: '#verb-menu, #enter-chooser' } },
        ],
      },
      list: [
        'You can also tap the street itself. Tap a thing to use it, or empty ground to walk there.',
        'Tap a ladder and you climb it to the place you tapped.',
        'With a menu open, **Act** turns into **Choose** and picks the lit row. Slide your thumb up or down on it to light another.',
      ],
    },
    {
      id: 'say-hi',
      h: 'Say hi, or show how you feel',
      p: ['The hand opens a fan of five: Hi, Happy, Surprise, Angry and Away.'],
      demo: {
        q: STREET,
        phone: true,
        alt: 'The hand button opened into a fan of five small round buttons.',
        setup: [{ click: '.touch-hi' }],
        steps: [
          { say: 'Tap **Happy**, and look at your Glitch.', point: '.phone-hi-item[data-phone-hi-action="happy"]', done: { gone: '.phone-hi-item' } },
          { say: 'Tap the hand again whenever you want the others.', point: '.touch-hi', done: { see: '.phone-hi-item' } },
        ],
      },
    },
    {
      id: 'the-phone-menu',
      h: 'Where the buttons went',
      p: ['A phone’s top bar has room for four buttons, so Quests, Make, Mail, the Map and Sound live in the Menu. Windows fill the screen while they are open.'],
      demo: {
        q: STREET,
        phone: true,
        alt: 'The Menu filling a phone’s screen, with big tiles.',
        setup: [{ click: '#more-btn' }],
        steps: [
          { say: 'Tap **Make**.', point: '#menu-make-btn', done: { see: '#make-panel' } },
          { say: 'Tap the cross at the top to close it.', point: '#make-close', done: { gone: '#make-panel' } },
        ],
      },
    },
    {
      id: 'touch-settings',
      h: 'If the stick is not where your thumb is',
      p: ['In Settings, under Controls, **Stick follows your thumb** lets you start walking from anywhere low on the left: the stick appears where your thumb lands.', 'Under Display, the Zoom slider brings the street closer or further away.'],
      demo: {
        q: STREET,
        phone: true,
        alt: 'The Settings window on a phone, on its Controls tab.',
        setup: [{ key: ',' }, { click: '#settings-tab-controls' }],
        steps: [
          { say: 'Turn on **Stick follows your thumb**.', point: '#settings-float-stick', done: { see: '#settings-float-stick[aria-checked="true"]' } },
          { say: 'Tap **Done**, then press anywhere low on the left and slide.', point: '.settings-done', done: { gone: '#settings-window' } },
        ],
      },
    },
    {
      id: 'full-screen',
      h: 'Play full screen',
      list: [
        '**iPhone and iPad**: in Safari, tap Share, then **Add to Home Screen**. Open the game from its new icon and it fills the screen like an app.',
        '**Android**: tap the full screen button at the top, or pick **Install app** or **Add to Home screen** in your browser’s menu.',
      ],
    },
    {
      id: 'tablets',
      h: 'Tablets',
      p: ['A tablet gets the computer’s screen, with the stick, Act and Jump on top of it. The hand is only on phones.', 'Plug in a keyboard and walk with it, and the stick and buttons step aside. To choose for yourself, turn **On-screen controls** on or off in Settings, under Controls.'],
      // Taken by hand (a tablet's screen, 1024 by 768): the checker has only a computer and a phone.
      shot: {
        file: 'phones-and-tablets-tablet',
        alt: 'The game on a tablet: the computer’s top bar and pack row, with the stick at the bottom left and Act and Jump at the bottom right.',
        marks: [
          { x: 7.6, y: 74.5, h: 'The stick', p: 'Slide it to walk and climb.' },
          { x: 87.5, y: 74, h: 'Act', p: 'Uses what is beside you.' },
          { x: 95.1, y: 78, h: 'Jump', p: 'Tap to jump.' },
        ],
      },
    },
    {
      id: 'the-phone-page',
      h: 'The phone page: mail and friends without the game',
      p: ['Open the game on a phone and this light page comes first. **Play the game** starts the game. Or stay on the page and sign in, to keep up with things while you are away from your computer.'],
      list: [
        '**Reports**: read the answers to problems you reported, reply, or send a new one with a photo.',
        '**Mail**: read your letters. Anything sent with them waits at your mailbox in the game.',
        '**Friends**: which of your buddies are playing now, and where.',
        '**Account**: your own details.',
      ],
      tip: 'Already in the game? **Phone page**, at the foot of the Menu, takes you back there.',
    },
  ],
  more: [['Everything on your screen', '/guide/the-screen/'], ['Settings', '/guide/settings/'], ['Controls and every key', '/guide/controls/']],
};

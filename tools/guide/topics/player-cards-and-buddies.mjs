const MENU = [{ click: '#more-btn' }, { click: '#buddies-btn' }, { wait: 700 }];
const RIGHT = [66.2, 65]; // Tansy Pibble, a pretend player on the street
const FAR = [80.2, 65]; // Mossy Quill, another
const verb = (id) => `#verb-menu [data-verb="${id}"]`;

export default {
  title: 'Players and buddies',
  blurb: 'Click someone to meet them, keep a buddy list, and block or report when you need to.',
  lead: 'Every other player on your street is a real person. Click one to see everything you can do together, and add the ones you like to your buddies so you can find them again.',
  parts: [
    {
      id: 'click-a-player',
      h: 'Click a player',
      p: [
        'Click someone on your street and their menu opens. The same menu opens from their name in chat, in a list of who is here, or in your buddy list, so you can use it when they are far away too. Their level is beside their name at the top.',
        'From far away it is a little shorter: **Give**, **Offer to Trade** and **Follow** need you both on the same street.',
      ],
      shot: {
        file: 'player-cards-and-buddies-menu',
        online: true,
        q: '',
        setup: [{ wait: 2500 }, { click: '[data-social-expand]' }, { wait: 400 }, { click: '[data-social-presence]' }, { wait: 500 }, { click: '[data-social-here-who="990002"]' }, { wait: 500 }],
        crop: '#player-ctx-menu',
        narrow: true,
        alt: 'A player\'s menu, with a numbered row for each thing you can do: Open Profile Page, Invite to Party, IM, Follow, View Auctions, Give, Visit Home Street and more.',
        marks: [
          { at: '[data-player-row="profile_page"]', h: 'Open Profile Page', p: 'Their page on the website: how they look, their level, their badges and the groups they are in.', edge: 'right' },
          { at: '[data-player-row="player_im"]', h: 'IM', p: 'A private chat, just the two of you.', edge: 'right' },
          { at: '[data-player-row="gift_give"]', h: 'Give', p: 'Hand them something from your pack. Dragging it onto them does the same.', edge: 'right' },
          { at: '[data-player-row="visit_home_street"]', h: 'Visit Home Street', p: 'Takes you to the street outside their house.', edge: 'right' },
          { at: '[data-player-row="buddy_ignore"]', h: 'Block and Report', p: 'For anyone who is spoiling your day. More on these below.', edge: 'right' },
        ],
      },
      tip: 'The numbers are keys. With the menu open, press `3` to start an IM.',
    },
    {
      id: 'add-a-buddy',
      h: 'Add a buddy',
      p: ['You do not need to ask first. Add anyone you like, and they are told. If they add you back, you are on each other\'s lists.'],
      demo: {
        online: true,
        alt: 'Three players standing on a street, their names over their heads.',
        setup: [{ wait: 3500 }],
        steps: [
          { say: 'Click the player at the far right.', point: FAR, done: { see: verb('buddy_add') } },
          { say: 'Click **Add to Friends**.', point: verb('buddy_add'), done: { canvas: ['buddiesCount', '^6$'] } },
          { say: 'Open the **Buddies** tab at the side to see them on your list.', point: '[data-social-rail-tab="buddies"]', done: { see: '[data-social-buddy="990004"]' } },
        ],
      },
      list: [
        'Know their name? Open the Menu, choose **Buddies**, type the whole name in the search box and press `Enter`. You can add them even when they are offline.',
        'Visiting a home? Its Butler\'s menu has a row to add the owner. Where there is no Butler, click the home\'s name at the top of the screen for the owner\'s menu.',
        'When someone adds you, a message says so. They wait under **Added you** in the People window until you click **Add back**.',
        'A message also tells you when a buddy comes online or goes offline.',
        'To take someone off, open their menu and choose **Remove from Friends**. It asks first.',
      ],
    },
    {
      id: 'say-hi',
      h: 'Say hi',
      p: [
        'Press `5` to wave a hi sign at whoever is near you. A hi is good for a little mood, and most people wave back.',
        'With an [Emotional Bear](/encyclopedia/items/emotional_bear/) in your pack, a player\'s menu also has **Hug** and **High five**.',
      ],
      demo: {
        online: true,
        alt: 'Two players side by side on a street, with a message at the top of the screen.',
        notices: true,
        setup: [{ wait: 3500 }],
        steps: [
          { say: 'Press `5` to say hi.', act: { key: '5' }, done: { text: ['#toast, .toast, .notify-notices', 'You said hi'] } },
          { say: 'Now give it a moment. Someone says hi back.', act: { wait: 100 }, done: { text: ['#toast, .toast, .notify-notices', 'said hi to you'] } },
        ],
      },
      tip: 'On a phone, tap **Hi** at the top of the Local chat tab.',
    },
    {
      id: 'people-window',
      h: 'The People window',
      p: ['Open the Menu and choose **Buddies**. The window stays at the side, so you can keep walking about while it is open.'],
      shot: {
        file: 'player-cards-and-buddies-people',
        online: true,
        q: '',
        setup: [{ wait: 1500 }, ...MENU],
        crop: '.people-win',
        narrow: true,
        alt: 'The People window: a search box, buddies who are online with the street they are on, one player who added you, and one buddy who is offline.',
        marks: [
          { at: '[data-buddies-q]', h: 'Search', p: 'Type a few letters of a buddy\'s name. Type a whole name to find someone who is not a buddy yet.', edge: 'left' },
          { at: '[data-buddies-sort-mode="az"]', h: 'Order', p: 'Who is online first, or everyone from A to Z.', edge: 'right' },
          { at: '[data-buddy-where]', h: 'Where they are', p: 'The street they are on. **Here with you** means yours.', edge: 'right' },
          { at: '[data-buddy-im]', h: 'IM', p: 'Start a private chat. It works when they are offline too: they get it when they are back.', edge: 'top' },
          { at: '[data-buddy-more="990005"]', h: 'The three dots', p: 'Everything else, such as **Visit**, **Set as Destination** and **Pin to top**.', edge: 'right' },
          { at: '[data-buddy-add]', h: 'Add back', p: 'Someone who added you, waiting for you to do the same.', edge: 'top' },
        ],
      },
      demo: {
        online: true,
        alt: 'The People window open at the left of the street, listing buddies and where they are.',
        setup: [{ wait: 1500 }, ...MENU],
        steps: [
          { say: 'Someone has added you. Click **Add back**.', point: '[data-buddy-add="990007"]', done: { gone: '[data-buddy-add="990007"]' } },
          { say: 'One buddy is on another street. Click the three dots beside Nettie Thimble, a pretend player here.', point: '[data-buddy-more="990005"]', done: { see: '[data-buddy-destination="990005"]' } },
          { say: 'Click **Set as Destination**. The game shows you the way to the street they are on.', point: '[data-buddy-destination="990005"]', done: { canvas: ['buddiesDestination', '990005'] } },
        ],
      },
      tip: 'A long list? **Pin to top**, in the three dots or in a buddy\'s own menu, keeps the ones you talk to most above everyone else. Only you can see it.',
    },
    {
      id: 'who-is-online',
      h: 'See who is about, or hide',
      p: [
        'The green dot at the right edge of the screen counts your buddies who are online. Open the Social drawer (the small arrow above it, or `/`) and the line at the top says how many buddies are online, how many players are here with you, and how many are playing.',
        '**Appear offline** hides you from every one of those lists, buddies included. Players on your street still see you, because you are standing right there.',
      ],
      demo: {
        online: true,
        alt: 'The Social drawer open at the right, listing the players on this street with their faces.',
        setup: [{ wait: 2500 }, { click: '[data-social-expand]' }, { wait: 500 }, { click: '[data-social-tab="local"]' }],
        steps: [
          { say: 'Click the line with the faces. It lists everyone here.', point: '[data-social-presence]', done: { see: '[data-social-who-rows]' } },
          { say: 'Every name opens that player\'s menu. Click one.', point: '[data-social-here-who="990003"]', done: { see: '#player-ctx-menu' } },
          { say: 'Now click the **Buddies** tab.', point: '[data-social-tab="buddies"]', done: { see: '#social-appear-offline' } },
          { say: 'Turn on **Appear offline**.', point: '#social-appear-offline', done: { see: '#social-appear-offline:checked' } },
        ],
      },
      tip: 'While you are hidden, a small badge in the drawer says **Appearing offline**. Click it to change your mind.',
    },
    {
      id: 'follow',
      h: 'Follow someone',
      p: [
        'Choose **Follow** and your character walks after another player, from street to street, without you steering. It is the easy way to be shown around. They are asked first.',
        'Any walking key stops it, and so does **Stop following** in their menu. If you are the one being followed, **Evade** and their name in their menu ends it.',
      ],
      demo: {
        online: true,
        alt: 'A player\'s menu open over them on the street, with Follow in it.',
        setup: [{ wait: 3500 }],
        steps: [
          { say: 'Click the player with red hair.', point: RIGHT, done: { see: verb('mp_follow') } },
          { say: 'Click **Follow**, and wait for them to say yes.', point: verb('mp_follow'), done: { canvas: ['followMpState', '^following'] } },
          { say: 'You are following them now. Press an arrow key to stop.', act: { hold: 'ArrowLeft', ms: 500 }, done: { canvas: ['followMpState', '^idle'] } },
        ],
      },
      tip: 'When someone wants to follow you, a small box asks. **No thanks** is a perfectly good answer.',
    },
    {
      id: 'block-and-report',
      h: 'Block and report',
      p: [
        '**Block** makes someone quiet: you do not see their chat or emotes, and they cannot IM you, invite you to a party or trade with you. The game does not announce it, though someone who tries to IM you can tell.',
        '**Report** tells the people who run the game. Pick a reason, and say what happened if you want to. They get the public chat you could see in the last half hour, and never your IMs.',
      ],
      demo: {
        online: true,
        alt: 'The report window: a reason, a box for what happened, a tick box to block the player as well, and Send report.',
        setup: [{ wait: 1500 }, ...MENU, { click: '[data-buddy-more="990005"]' }, { click: '[data-buddy-report="990005"]' }],
        steps: [
          { say: 'This is the report window. You can write what happened, and block them at the same time with the box below. Click **Cancel** this time.', point: '.note-actions button:not(.is-primary)', done: { gone: '[data-note-report]' } },
          { say: 'Blocking is in the same menu. Click the three dots.', point: '[data-buddy-more="990005"]', done: { see: '[data-buddy-ignore="990005"]' } },
          { say: 'Click **Block**.', point: '[data-buddy-ignore="990005"]', done: { see: '.quest-dialogue' } },
          { say: 'It says what blocking does, and asks. Click **Yes**.', point: '.quest-dialogue button', done: { gone: '.quest-dialogue' } },
        ],
      },
      tip: 'Blocked players are at the bottom of the People window, with **Un-Block** beside them.',
    },
  ],
  more: [
    ['Chat, IMs and Live Help', '/guide/chat/'],
    ['Parties and groups', '/guide/parties-and-groups/'],
    ['Trading with another player', '/guide/auctions-and-trades/'],
    ['Every chat command', '/encyclopedia/how/chat-commands/'],
  ],
};

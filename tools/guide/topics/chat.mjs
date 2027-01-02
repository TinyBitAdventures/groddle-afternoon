const TAB = (id) => `[data-social-tab="${id}"]`;
const RAIL = (id) => `[data-social-rail-tab="${id}"]`;
const BOX = '#local-chat-input';
const LAST = '[data-social-log="global"] .social-msg:last-of-type';
const say = (text) => [{ click: BOX }, { type: text }, { key: 'Enter' }];

export default {
  title: 'Chat',
  blurb: 'Talk to your street, to everyone, or to one person, and keep the noise down when you want to.',
  lead: 'All talk lives in one place: the Social drawer, on the right of the screen. You need to be playing online for it. The players in these demos are pretend, so say what you like.',
  parts: [
    {
      id: 'open-the-drawer',
      h: 'Open it, and fold it away',
      p: [
        'Folded, the drawer is a thin strip of buttons. Click the arrow at its top to open it, or click any other button to open it at that page. The arrow in the open drawer folds it again.',
        'The game remembers which way you like it. On a phone it always starts folded.',
      ],
      demo: {
        online: true,
        alt: 'A street with three other players on it. On the right is a thin strip with an arrow and five round buttons, some with red numbers.',
        steps: [
          { say: 'Click the arrow at the top of the strip.', point: '[data-social-expand]', done: { see: '[data-social-collapse]' } },
          { say: 'This is the Social drawer. Click the arrow at its top to fold it away.', point: '[data-social-collapse]', done: { see: '[data-social-expand]' } },
          { say: 'Now click the speech bubble. It opens the drawer at **Local**, where your street talks.', point: RAIL('local'), done: { see: `${TAB('local')}[aria-selected="true"]` } },
        ],
      },
      keys: [['Tab', 'Go to your chat, then your other chat, then back to the street'], ['/', 'Open the drawer at Local, ready for a command'], ['Esc', 'Leave the chat box, so your keys walk again']],
    },
    {
      id: 'fill-the-screen',
      h: 'Let the chat fill the screen',
      p: [
        'Here to talk more than to play? Press `J`, or the button beside the arrow. Every chat is in a list at the left, a second chat stands beside the one you are in, and your street stays on the screen the whole time: large when you talk on it, small in the corner for any other chat.',
        'Your Glitch stays as they are (type `/sit` to sit down), and your energy stops falling while you stay put. Click the street to walk about, and it falls as usual until you are still again. **Back to the game**, or `J` again, brings everything back.',
        'You can still play. Vendors, the Map, quests and badges open over the chat, and it is right there when you close them.',
        'On a phone this is how the chat opens: your street on top, the chat under it. Drag the edge between them, or tap **Game**, to go back.',
      ],
      demo: {
        online: true,
        alt: 'The chat fills the screen: a list of chats at the left, the street across the top with players on it, and two chats under it.',
        steps: [
          { say: 'Press `J`.', act: [{ key: 'j' }], done: { see: '[data-social-big-back]' } },
          { say: 'Click **Global Chat** in the list. The street makes room for it.', point: '.big-row[data-social-chat="global"]', done: { see: '.big-row[data-social-chat="global"].is-on' } },
          { say: 'Now click **Back to the game**.', point: '[data-social-big-back]', done: { gone: '[data-social-big-back]' } },
        ],
      },
      keys: [['J', 'The chat fills the screen, or back to the game'], ['Esc', 'Back to the game, once you have left the box']],
    },
    {
      id: 'say-something',
      h: 'Say something to your street',
      p: ['**Local** reaches everyone on the street you are on. Your words also float over your head for a moment. Walk to another street and you are talking to the people there instead.'],
      demo: {
        online: true,
        alt: 'The Social drawer open at Local, with a box to type in at the bottom and buttons for moods at the top.',
        setup: [{ click: RAIL('local') }, { key: 'Esc' }],
        steps: [
          { say: 'Click the box, type **hi** and press `Enter`.', point: BOX, act: say('hi'), done: { text: ['[data-social-log="local"]', 'You\\s*hi'] } },
          { say: 'Wait a moment. Somebody is typing back.', point: '[data-social-log="local"]', act: [{ wait: 200 }], done: { text: ['[data-social-log="local"]', '(Pibble|Biscuit|Quill)'] } },
          { say: 'No words needed: click **Happy** and watch your character.', point: '[data-emote="happy"]', done: { any: true } },
          { say: 'Click **Who\'s here** for everyone on this street. Click a name there for that player\'s menu.', point: '[data-social-who]', done: { see: '[data-social-who-rows]' } },
        ],
      },
      list: [
        '`Shift Enter` starts a new line, up to eight, for a poem or a list. On a phone or tablet, press the arrow beside **Send**.',
        'Type `@` and a name to call a player. Their name stands out in the line, and they get a notice when they were not looking at that chat. It works in Local, Global, groups and channels, and a list of names opens as you type.',
        'Type `:` and the start of a word for little pictures, such as `:heart:`, `:shrug:` or `:piggy:`. Pick one from the list with the arrow keys and `Enter`, or click it.',
        'The camera beside **Send** shows your Snaps. Pick one and its link goes into your line, where everyone sees the picture. A private Snap asks you first.',
        'A YouTube link alone on a line becomes a small card: press it and the video plays over the game. With any word beside it, it stays a plain link.',
        'A place or an item can go into any chat as a link, in IMs too. On the Map, click a street and pick **Create Link for Chat**. In your pack, click an item and pick **Create link for chat**. Whoever presses it sees the place on the Map, or what the item is.',
        '`Up` and `Down` in the box bring back things you said before.',
        'Three small dots over a player mean they are typing.',
        '**Away** dozes your character off, so people know you have stepped out. Walk to wake up.',
      ],
    },
    {
      id: 'make-words-stand-out',
      h: 'Make words stand out',
      p: [
        'Marks round your words change how they look. They work in every chat, in IMs, on the website and on its boards, and they work inside each other.',
        'A mark has to touch the words it is round, and a mark with no partner stays as you typed it. So a sum, a face or one lonely star is safe.',
      ],
      typed: [
        ['*one star*, or _a line_'],
        ['**two stars**'],
        ['***three stars***'],
        ['~~two waves~~'],
        ['**all of this, and *this* too**'],
        ['`exactly *as* typed`'],
        ['||who did it||', 'A bar that says Spoiler. Each reader clicks it to see. In chat only.'],
        ['> somebody\'s words'],
        ['- jam\n- more jam'],
        ['1. wake up\n2. eat jam'],
        ['[the map](https://groddleafternoon.com/maps/)', 'The words **the map**, as a link.'],
      ],
      demo: {
        online: true,
        alt: 'The Social drawer open at Local, with a box to type in at the bottom.',
        setup: [{ click: RAIL('local') }, { key: 'Esc' }],
        steps: [
          { say: 'Click the box. Type a word with two stars at each end, such as `**jam**`, and press `Enter`.', point: BOX, act: say('I love **jam**'), done: { see: '[data-social-log="local"] .social-msg strong' } },
          { say: 'Now three stars at each end, for both at once.', point: BOX, act: say('I ***really*** do'), done: { see: '[data-social-log="local"] .social-msg strong em' } },
        ],
      },
      list: [
        'A list needs two lines or more. `Shift Enter` starts the next one.',
        'A line that is all one action, with one star at each end, keeps its stars: that is how players wave, hop and sigh.',
        'Three back ticks alone on a line, before and after, keep a whole block exactly as typed.',
      ],
    },
    {
      id: 'the-tabs',
      h: 'What each tab is, and what the numbers mean',
      p: ['Five tabs run along the top of the drawer. A number on one says how many new lines are waiting there.'],
      shot: {
        file: 'chat-drawer',
        online: true,
        q: 'pretendstate=global-now',
        setup: [{ click: RAIL('chats') }, { key: 'Esc' }, { wait: 9000 }],
        crop: '#local-chat-dock',
        narrow: true,
        alt: 'The Social drawer open at Chats: a row of five tabs, some with red numbers, over a list of conversations: Live Help first, then Private and Groups.',
        marks: [
          { at: '[data-social-presence]', h: 'Who is around', p: 'Buddies online, players on your street, and players in the whole world. Click it to see who is here.', edge: 'right' },
          { at: TAB('activity'), h: 'Activity', p: 'What happened to you: things gained, mail, notices. Its magnifier searches them.', edge: 'top' },
          { at: TAB('local'), h: 'Local', p: 'Your street.', edge: 'top' },
          { at: TAB('global'), h: 'Global', p: 'Everyone who is playing, wherever they are.', edge: 'top' },
          { at: TAB('buddies'), h: 'Buddies', p: 'Your buddies, who is online and where.', edge: 'top' },
          { at: TAB('chats'), h: 'Chats', p: 'Every other conversation: one to one, your party, your groups, and Live Help.', edge: 'top' },
          { at: '[data-social-chat="im:990003"]', h: 'A red number', p: 'So many new lines you have not seen. It goes when you open that conversation. The number on **Chats** counts them all.', edge: 'right' },
        ],
      },
    },
    {
      id: 'live-help',
      h: 'Stuck? Ask in Live Help',
      p: ['**Live Help** is a channel where players answer each other\'s questions. It is the first one in Chats. New players share one of their own until level 11, so no question is too small.'],
      demo: {
        online: true,
        alt: 'The Chats list, with Live Help at the top.',
        setup: [{ click: RAIL('chats') }, { key: 'Esc' }],
        steps: [
          { say: 'Click **Live Help**.', point: '[data-social-chat="help"]', done: { see: '[data-social-log="help"]' } },
          { say: 'Ask something. Type **I am stuck** and press `Enter`.', point: BOX, act: say('I am stuck'), done: { text: ['[data-social-log="help"]', 'puts you back'] } },
          { say: 'An answer. Click **Chats** at the top left of the conversation to go back to the list.', point: '[data-social-back]', done: { gone: '[data-social-back]' } },
        ],
      },
      tip: 'Is Live Help missing? Open Menu, **Groups**, and click **Open** beside it. The Trade Channel is there too.',
    },
    {
      id: 'one-to-one',
      h: 'Talk to one person',
      p: [
        'An **IM** is seen by the two of you and nobody else. Start one from the Buddies tab, or click a player and choose **IM**. It then waits for you under **Private**.',
        'You can write to a buddy who is offline. They get it when they are back.',
        'For a few of you at once, click **Chat with buddies** under your chats: up to ten buddies who have added you too, with a name if you like. It is as private as an IM. **People** at its top is where you add someone or leave, and whoever you add can read what was said before.',
      ],
      demo: {
        online: true,
        alt: 'The Buddies tab: five buddies with their faces, where they are, and an IM button beside each.',
        setup: [{ click: RAIL('buddies') }, { key: 'Esc' }],
        steps: [
          { say: 'Each buddy has an **IM** button. Click the first one.', point: 'li[data-social-buddy] button.social-chip', done: { see: '[data-social-back]' } },
          { say: 'Say hello, and press `Enter`.', point: BOX, act: say('hello'), done: { text: ['[data-social-log^="im:"]', 'You\\s*hello[\\s\\S]*(Hi|Hello)'] } },
        ],
      },
    },
    {
      id: 'react-and-reply',
      h: 'React, reply, or fix a slip',
      p: [
        'Rest your pointer on a line and small buttons appear at its end: a smiley to react, and an arrow to reply in a thread. On a phone they are always there.',
        'A thread keeps a side conversation together. The line shows how many replies it has, and the replies stay out of everyone\'s way. Your own lines also get a pencil, to correct them. Anyone can see that a line was edited, and what it said before. For ten minutes you can delete one too.',
        'The quote button puts somebody\'s words in your box, so it is plain what you are answering. Start a line with **/spoiler** to cover it until each reader clicks it. When you come back to a channel or a group, a line across the chat says what is new since you were there.',
        'Is a line in another language? In Local, Global, Live Help and the Trade Channel it can get a **Translate** button, beside the others. The words in your language stand under it, and a second click puts them away. Your own browser does it, so the line goes nowhere else, and the first time it fetches the language. It works in Chrome and Edge on a computer. Other browsers can\'t do it yet, and show no button.',
        'In a group\'s chat or a chat with buddies you can also ask a poll, with the chart button at the top of the drawer. Lines worth keeping can be pinned to the top: by a group\'s officers, or by anyone in a chat with buddies.',
        'Looking for something that was said? The magnifier at the top of Global, Live Help, the Trade Channel and your groups searches them by a word, a player\'s name or both. IMs, chats with buddies, Local and party chat are never searched.',
        'Every player\'s name has one of six colours. To pick yours, right-click your own name on a line you said, or tap it on a phone. Other players see the colour, in chat and over your head.',
      ],
      demo: {
        online: true,
        alt: 'The Global tab: lines from several players, some with small smileys under them, and one that says 2 replies.',
        setup: [{ click: RAIL('global') }, { key: 'Esc' }, { wait: 1200 }],
        steps: [
          { say: 'Rest your pointer on the last line. Click the smiley that appears.', point: LAST, act: [{ hover: LAST }, { wait: 300 }, { click: `${LAST} [data-react-add]` }], done: { see: '[data-react-picker]' } },
          { say: 'Pick one.', point: '[data-react-pick="laugh"]', done: { see: `${LAST} [data-react-chip="laugh"]` } },
          { say: 'This line has a thread. Click **2 replies**.', point: '[data-thread-open]:not([hidden])', done: { see: '[data-social-thread-back]' } },
          { say: 'What you type now goes in the thread. Say something, and press `Enter`.', point: BOX, act: say('Jam!'), done: { text: ['[data-social-thread]', 'Jam!'] } },
          { say: 'Click **Back** to return to the chat.', point: '[data-social-thread-back]', done: { gone: '[data-social-thread-back]' } },
        ],
      },
      tip: 'Click a reaction somebody else left to add yours to it. Click it again to take yours away.',
    },
    {
      id: 'commands',
      h: 'Commands: start with a slash',
      p: ['A line that starts with `/` is for the game, not for people. Nobody sees it. There are commands to go home, to get unstuck, to sit down, and more.'],
      demo: {
        online: true,
        notices: true,
        alt: 'A street with three other players on it, and the folded Social drawer on the right.',
        steps: [
          { say: 'Press `/`. The drawer opens with the slash typed for you, and a list of commands over it.', act: [{ key: '/' }], done: { see: '.command-row' } },
          { say: 'Go on typing: **who**. The list keeps only what fits.', point: BOX, act: [{ type: 'who' }], done: { text: [BOX, '^/who$'] } },
          { say: 'Press `Enter`. The answer shows at the top of the screen, and only you see it.', point: BOX, act: [{ key: 'Enter' }], done: { text: ['.notify-notices', 'are here'] } },
        ],
      },
      list: [
        '**/stuck** takes you back to where you came onto this street, once every five minutes.',
        '**/sit** sits you down where you are, or on a seat close by.',
        '**/dance** has you dance on the spot until you move, and everyone on the street sees it.',
        '**/happy**, **/surprise** and **/angry** do what the buttons over Local do.',
        'Type **/help** for the whole list.',
      ],
    },
    {
      id: 'peace-and-quiet',
      h: 'Mute, close, block and report',
      p: ['Too much going on? Every conversation has buttons at its top, and the three dots there hold the rest.'],
      demo: {
        online: true,
        q: 'pretendstate=global-now',
        alt: 'A group chat open in the drawer, with the button Who is here and three dots over it.',
        setup: [{ click: RAIL('chats') }, { click: '[data-social-chat="group:9901"]' }],
        steps: [
          { say: 'This is a group\'s chat. Click the three dots for more.', point: '[data-groups-more="group:9901"]', done: { see: '[data-player-row="mute"]' } },
          { say: 'Click **Mute**. Its lines still come in, but it stops counting them in red.', point: '[data-player-row="mute"]', done: { see: '[data-groups-more="group:9901"][data-muted="1"]' } },
          { say: 'Click the three dots again.', point: '[data-groups-more="group:9901"]', done: { see: '[data-player-row="mute"]' } },
          { say: 'Click **Unmute** to put it back.', point: '[data-player-row="mute"]', done: { see: '[data-groups-more="group:9901"][data-muted="0"]' } },
          { say: 'Now a name. Click any player\'s name in the chat for their menu. **Block** and **Report** are near the end of it.', point: '[data-social-log="group:9901"] button.social-name', done: { see: '.vm-row[data-vm-tip^="Report "]' } },
        ],
      },
      list: [
        '**Close** takes a conversation out of your list. An IM comes back by itself when there is a new line in it. Open a channel or a group\'s chat again from Menu, **Groups**.',
        '**Block** hides everything that player says. They cannot message you, trade with you or invite you to a party. Your blocked list is in Menu, **Buddies**, where you can un-block them.',
        '**Report** sends what happened to the people who run the game. Use it when someone is unkind, not when they are only annoying.',
        '**Slow mode** is on when a channel says so: one line every 30 seconds each, for up to an hour. The team or one of its chat helpers starts it when a chat runs too hot. A chat helper can also hide a line until the team has looked at it.',
      ],
    },
    {
      id: 'on-the-website',
      h: 'Chat on the website',
      p: [
        'You can talk without opening the game. Under **Multiplayer** in the website\'s menu, [Community](/chat/) has Global Chat, Live Help, the Trade Channel, your IMs, your groups\' chats and your chats with buddies. They are the same conversations, so what you say there shows in the game, with a small globe beside your name. Local and party chat stay in the game.',
        'Reactions, threads, quotes, polls, pins, search and the marks above all work there as they do here. Right-click a line for **Copy link to this line**: whoever opens the link lands on that very line.',
        'The bell at the top of every page tells you when somebody calls you by name, replies to you, sends you an IM or adds you as a buddy. Click one and the chat opens at that message, lit up so you can spot it.',
      ],
      list: [
        'The **boards** are for what should still be there next week: ideas, bugs, trades and talk. Everyone can read them, and the search looks through them all.',
        'A YouTube link alone on a line of a post becomes a video to play. From level 5 a post can carry up to four pictures.',
        '**Appear offline**, over the list of who is around, hides you from everyone, buddies too. You can still chat.',
      ],
    },
    {
      id: 'when-it-goes-quiet',
      h: 'When the connection drops',
      p: [
        'If you lose your connection, the other players vanish and the drawer says **Offline, retrying**. You do not need to do anything. It keeps trying, and everyone comes back when it gets through.',
        'If it says **Playing somewhere else**, you opened the game in another window or on another device. Click **Play here** to carry on in this one.',
      ],
      shot: {
        file: 'chat-offline',
        online: true,
        q: 'pretendstate=reconnecting',
        setup: [{ click: RAIL('local') }, { key: 'Esc' }, { wait: 3000 }],
        crop: '#local-chat-dock',
        narrow: true,
        alt: 'The top of the Social drawer with a red dot and the words Offline, retrying.',
        marks: [{ at: '.mp-state', h: 'Offline, retrying', p: 'The game is trying to get back by itself.', edge: 'right' }],
      },
    },
  ],
  more: [
    ['Every chat command', '/encyclopedia/how/chat-commands/'],
    ['Player cards and buddies', '/guide/player-cards-and-buddies/'],
    ['Parties and groups', '/guide/parties-and-groups/'],
  ],
};

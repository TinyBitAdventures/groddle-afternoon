const FOLD = (id) => ({ click: `[data-sw-fold="${id}"]` }); // a heading of the window, folded so what matters fits
const GROUPS = [{ wait: 1500 }, { click: '#more-btn' }, { click: '#groups-btn' }, { wait: 800 }, FOLD('channels')];
const PARTY = [{ wait: 1800 }, { click: '[data-social-rail-tab="chats"]' }, { wait: 400 }, { click: '[data-social-chat="party"]' }, { wait: 400 }];
const RIGHT = [66.2, 65]; // Tansy Pibble, a pretend player on the street
const verb = (id) => `#verb-menu [data-verb="${id}"]`;
const SEND = '#local-chat-form .social-send';

export default {
  title: 'Parties and groups',
  blurb: 'A party is for this afternoon. A group is for keeps.',
  lead: 'A **party** is a private chat for a few friends, made in a click and gone when everyone leaves. A **group** has a name, members and a chat of its own, and it is still there next month.',
  parts: [
    {
      id: 'start-a-party',
      h: 'Start a party',
      p: ['Invite somebody, and there is your party. The first person to say yes starts it. Anyone in it can invite more.'],
      demo: {
        online: true,
        alt: 'Three players on a street, their names over their heads.',
        setup: [{ wait: 3500 }],
        steps: [
          { say: 'Click the player with red hair.', point: RIGHT, done: { see: verb('party_invite') } },
          { say: 'Click **Invite to Party**, and wait a moment for a yes.', point: verb('party_invite'), done: { canvas: ['partyState', '^in$'] } },
          { say: 'You are in a party. Open **Chats** at the side.', point: '[data-social-rail-tab="chats"]', done: { see: '[data-social-chat="party"]' } },
          { say: 'It is under Private. Click **Party**.', point: '[data-social-chat="party"]', done: { see: '[data-social-conv-head="party"]' } },
        ],
      },
      tip: 'When someone invites you, a small box asks at the bottom of the screen. Click the tick to join. If you do nothing, it goes away after a minute and a half.',
    },
    {
      id: 'the-party-chat',
      h: 'The party\'s chat',
      p: ['Everything about a party is in its chat.'],
      shot: {
        file: 'parties-and-groups-party',
        online: true,
        q: 'pretendstate=party',
        setup: PARTY,
        crop: '#local-chat-dock',
        narrow: true,
        alt: 'The party\'s chat: who is in the party and the street each one is on, a Leave button, an Invite button, and a box to type in.',
        marks: [
          { at: '[data-social-back]', h: 'Back', p: 'To all your chats. The party carries on.', edge: 'left' },
          { at: '[data-party-member="990002"] .party-where', h: 'Where everyone is', p: 'The street each person is on now.', edge: 'right' },
          { at: '[data-party-leave]', h: 'Leave', p: 'It asks first. To come back you have to be invited again.', edge: 'right' },
          { at: '[data-party-invite]', h: 'Invite', p: 'One button for each player on your street who is not in the party yet.', edge: 'right' },
          { at: '#local-chat-input', h: 'Say something', p: 'Only your party sees it.', edge: 'left' },
        ],
      },
      demo: {
        online: true,
        q: 'pretendstate=party',
        alt: 'The party\'s chat open at the right of the street, with three people in the party.',
        setup: PARTY,
        steps: [
          { say: 'Type hello and press `Enter`.', point: '#local-chat-input', act: [{ click: '#local-chat-input' }, { type: 'Hello' }, { key: 'Enter' }], done: { text: ['[data-social-log="party"]', 'hello'] } },
          { say: 'You can invite someone who is far away, too. Type **/invite Nettie Thimble**, a pretend player here, and press `Enter`.', point: '#local-chat-input', act: [{ click: '#local-chat-input' }, { type: '/invite Nettie Thimble' }, { key: 'Enter' }], done: { see: '[data-party-member="990005"]' } },
        ],
      },
      list: [
        '**/p** and some words talks to your party from any chat box, so you need not switch.',
        '**/invite** and a name asks someone who is online, wherever they are.',
        '**/leaveparty** leaves.',
      ],
    },
    {
      id: 'go-together',
      h: 'Go somewhere together',
      p: [
        'Being in a party does not move you. Everyone still walks, rides and teleports for themselves, and the list in the party\'s chat shows where they have got to.',
        'To stay together, one of you leads and the others choose [Follow](/guide/player-cards-and-buddies/#follow) from the leader\'s menu. If the leader is a buddy, **Set as Destination** in their menu shows you the way to them.',
      ],
      tip: 'A [Party Pack](/encyclopedia/items/party_pack_aquarius/) opens a private place that only your party can go into.',
    },
    {
      id: 'join-a-group',
      h: 'Find and join a group',
      p: ['Open the Menu and choose **Groups**. It is the People window again, at its other tab. A public group lets anyone in with one click. A group marked **By request** has **Ask to join** instead: its administrator or an officer says yes or no. You can be in up to 20 groups.'],
      demo: {
        online: true,
        q: 'pretendstate=no-groups',
        alt: 'The People window at its Groups tab: a search box, Make a group, the chat channels, and groups to join.',
        setup: [...GROUPS, FOLD('mine')],
        steps: [
          { say: 'Type **pie** in the search box and press `Enter`.', point: '[data-groups-q]', act: [{ click: '[data-groups-q]' }, { type: 'pie' }, { key: 'Enter' }], done: { gone: '[data-group-join="9902"]' } },
          { say: 'Click **Join**.', point: '[data-group-join="9901"]', done: { see: '[data-groups-found] [data-group-chat="9901"]' } },
          { say: 'You are in. Click **Chat** to say hello.', point: '[data-groups-found] [data-group-chat="9901"]', done: { see: '[data-social-conv-head="group:9901"]' } },
        ],
      },
      list: [
        'The search results are right under the search box. Clear the box to put them away.',
        'A group\'s chat sits with your other chats, under Groups. **Mute** in it keeps it quiet, and **Close** takes it off the list until you open it again from here.',
        'To leave a group, click the three dots on its row and choose **Leave group**.',
      ],
    },
    {
      id: 'make-a-group',
      h: 'Make your own',
      p: ['It costs nothing. You need a name and a line about what the group is for, and one choice: **Public** means anyone can find it and join, **By request** means anyone can find it and ask, **Private** means only people who were invited.'],
      demo: {
        online: true,
        q: 'pretendstate=no-groups',
        alt: 'The Make a group form: a name, a description, Public, By request or Private, and a button that says Make the group.',
        setup: [...GROUPS, { click: '[data-groups-make-open]' }, { wait: 400 }],
        steps: [
          { say: 'Give it a name, such as Tea at Four.', point: '[data-groups-name]', act: [{ click: '[data-groups-name]' }, { type: 'Tea at Four' }], done: { text: ['[data-groups-name]', '\\S{3}'] } },
          { say: 'Click **Private: by invitation**.', point: '[data-groups-mode="private"]', done: { see: '[data-groups-mode="private"]:checked' } },
          { say: 'Click **Make the group**.', point: '[data-groups-create]', done: { see: '[data-groups-mine]' } },
        ],
      },
      tip: 'When somebody asks to join a group by request, a card asks you, and they wait at the top of the Groups tab. The one who makes a group is its administrator. You can change the name, the description and who may join later on.',
    },
    {
      id: 'invitations',
      h: 'Invitations',
      p: [
        'When somebody invites you to a group, a message tells you, and a red number on the Menu button stays until you answer. The invitation waits at the top of the Groups tab.',
        'Any member can invite. The list offers your buddies and the players on your street.',
      ],
      demo: {
        online: true,
        q: 'pretendstate=group-ask',
        alt: 'The Groups tab with an invitation at the top, from a private group, with Join and Decline.',
        setup: GROUPS,
        steps: [
          { say: 'An invitation is waiting at the top. Click **Join**.', point: '[data-group-accept="9903"]', done: { gone: '[data-group-accept="9903"]' } },
          { say: 'Now invite someone. Click the three dots beside Thursday Pie Club, a pretend group here.', point: '[data-group-more="9901"]', done: { see: '[data-group-invite-more="9901"]' } },
          { say: 'Click **Invite**.', point: '[data-group-invite-more="9901"]', done: { see: '[data-group-invite-pick]' } },
          { say: 'Click a name, and their invitation is on its way.', point: '[data-group-invite-pick]', done: { text: ['#toast, .toast, .notify-notices, [data-sw-status]', 'You invited'] } },
        ],
      },
    },
    {
      id: 'run-a-group',
      h: 'Run a group',
      p: ['Three kinds of people are in a group: one **administrator**, any **officers** they name, and the **members**. The administrator can rename the group, change who may join, remove a member, and hand the whole thing over to someone else. What officers do is mostly about the [group\'s hall](/guide/group-halls/#who-may-do-what).'],
      demo: {
        online: true,
        q: 'pretendstate=group-admin',
        alt: 'A group\'s row in the People window with its members listed under it, each with buttons to make them an officer or the administrator.',
        setup: [...GROUPS, { click: '[data-group-more="9901"]' }, { click: '[data-group-members="9901"]' }, { wait: 700 }],
        steps: [
          { say: 'You are this group\'s administrator, and its members are listed. Click **Make officer** beside one.', point: '[data-group-role="990005:promote"]', done: { see: '[data-group-role="990005:demote"]' } },
          { say: 'Open the three dots again.', point: '[data-group-more="9901"]', done: { see: '[data-group-edit="9901"]' } },
          { say: 'Click **Edit group**.', point: '[data-group-edit="9901"]', done: { see: '[data-group-edit-form="9901"]' } },
          { say: 'Click **Private: by invitation** and read the line under it. It says what will change.', point: '[data-group-edit-mode="private"]', done: { text: ['[data-group-edit-mode-line], [data-group-edit-form]', 'need an invitation|leaves Find Groups'] } },
          { say: 'Click **Save**.', point: '[data-group-edit-save="9901"]', done: { gone: '[data-group-edit-form="9901"]' } },
        ],
      },
      list: [
        '**Make administrator** hands the group to that person. You become an officer.',
        '**Manage on the website** opens the same controls on a page, which is roomier for a big group.',
        'On that page the administrator can also write a longer **About** text, with bold lines, lists and links, for rules and routes that do not fit in the description.',
        'The website has a **Groups** page too, **All groups** beside the boards: your groups, your invitations, a search, and the popular and the new ones. Open a group there to see what it is before you join.',
        '**Group board** opens your group\'s own board on the website: topics and replies like the other boards, but only your group reads it. Its administrator and officers can pin and lock topics there.',
        'Your player page lists your groups to other players, with a way to join, except private ones. **Leave off my page** there hides one.',
        '**Remove** takes someone out of the group, after a question. What they gave it stays, and anything in their hall shop boxes goes back to them. You can keep them out as well, and let them back later from **Edit group**. A group with a hall can remove two people a day.',
        'If the administrator leaves, the game names who takes over before it happens. If the last member leaves, the group ends.',
      ],
    },
  ],
  more: [
    ['Group Halls, a home for your group', '/guide/group-halls/'],
    ['Players and buddies', '/guide/player-cards-and-buddies/'],
    ['Chat, IMs and Live Help', '/guide/chat/'],
    ['How do I build a Group Hall?', '/encyclopedia/how/build-a-group-hall/'],
  ],
};

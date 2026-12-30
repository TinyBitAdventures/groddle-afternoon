/**
 * The Guide's pretend players and what they say (?guide=1&pretend=1; tools/guide/PRETEND.md is the page to read first).
 * Plain data, no code: js/guide-pretend.js plays it. Loaded only for a Guide demo that asks for it.
 *
 * Nobody here is a real player. Before adding a name, check it against research/reports/ledger.sqlite.
 * Times are minutes ago (chats, IMs, auctions) or hours ago (mail), so the world is never out of date.
 * `street: 'here'` stands them near you on the street you start on; a street's id puts them there; '' is a secret place.
 */
(function pretendWorld(w) {
  const HECHEY = 'GLI2V0UN7RD1T2J';
  const MEADOW = 'GLIERMJ93DE1H25';
  const CEBARKUL = 'GIF12PMQ5121D68';
  const EGRET = 'GA9I4JIPBE92B8M';
  const [VISITOR, TANSY, BISCUIT, MOSSY, NETTIE, WICK, FIG, MARROW] = [990001, 990002, 990003, 990004, 990005, 990006, 990007, 990008];
  const [PIE, GARDEN, OWLS, PIGGY] = [9901, 9902, 9903, 9904];

  const look = (outfit, variant, skinColor, hairColor) => ({ v: 1, vector: { outfit: { hat: 'none', coat: 'none', ...outfit }, variant, tint: {}, face: {}, skinColor, hairColor } });

  w.groddlePretendWorld = {
    me: { id: VISITOR, name: 'Visitor' },
    /** Where a demo starts when its `q` names no street (streetdemo): a flat, open one with a mailbox. */
    street: { tsid: 'GLI32G3NUTD100I', x: 2870 },
    /** The purse is topped up by this many currants as the demo starts (a player with a home starts with 1,250). Under 2,022 in all: a badge comes up there. */
    currants: 700,

    cast: [
      { id: TANSY, name: 'Tansy Pibble', street: 'here', at: 190, buddy: true, mutual: true,
        look: look({ hair: 'hair_20101116F', eyes: 'eyes_girly_1', mouth: 'mouth_12', nose: 'nose_0001', ears: 'ears_0003', shirt: 'thin_strap_ladies_tank', pants: 'none', skirt: 'gyscy_skirt', shoes: 'converse' }, { shoes: 0, shirt: 2, skirt: 0 }, 1, 29) },
      { id: BISCUIT, name: 'Old Biscuit', street: 'here', at: -210, buddy: true, mutual: true,
        look: look({ hair: 'hair_01', eyes: 'eyes_big_eyebrows', mouth: 'mouth_08', nose: 'nose_0001', ears: 'ears_0003', shirt: 'cyclist_top', pants: 'plain_trousers', shoes: 'cross_strap_sandals' }, { shoes: 3, shirt: 1, pants: 15 }, 72, 76) },
      { id: MOSSY, name: 'Mossy Quill', street: 'here', at: 330,
        look: look({ hair: 'Dreadlocks', eyes: 'eyes_01', mouth: 'mouth_08', nose: 'nose_oblong_1', ears: 'ears_0002', shirt: 'plaid_shirt', pants: 'davie_street_shorts', shoes: 'steampunk_lady_boots' }, { shoes: 0, shirt: 0, pants: 1 }, 33, 10) },
      { id: NETTIE, name: 'Nettie Thimble', street: MEADOW, at: -340, buddy: true,
        look: look({ hair: 'straight_mop', eyes: 'eyes_01', mouth: 'mouth_B0013', nose: 'nose_triangle', ears: 'ears_0002', shirt: 'sash_neck_longsleeve', pants: 'checker_pants', shoes: 'mens_laceup_shoes' }, { shoes: 1, shirt: 0, pants: 0 }, 13, 23) },
      { id: WICK, name: 'Wickerby', street: HECHEY, online: false, at: 460, buddy: true, mutual: true,
        look: look({ hair: 'pigtails', eyes: 'eyes_20101109F', mouth: 'mouth_20101109A', nose: 'nose_oblong_1', ears: 'ears_0003', shirt: 'none', dress: 'plain_trimmed_dress', pants: 'none', shoes: 'ball' }, { shoes: 0, dress: 3 }, 31, 87) },
      { id: FIG, name: 'Fig Dapple', street: CEBARKUL, at: -460, addedYou: true,
        look: look({ hair: 'loopy_bun', eyes: 'eyes_girly_1', mouth: 'mouth_12', nose: 'nose_curl', ears: 'ears_0002', shirt: 'none', dress: 'floral_print_sundress', pants: 'none', shoes: 'pumps_with_heels' }, { shoes: 1, dress: 0 }, 49, 25) },
      { id: MARROW, name: 'Marrow Finch', street: EGRET, at: 600, buddy: true, mutual: true,
        look: look({ hair: 'MopHair', eyes: 'eyes_02', mouth: 'mouth_20101109B', nose: 'nose_20101109B', ears: 'ears_0009', shirt: 'Candy_Cane_Sweater', pants: 'sherwani_pants', shoes: 'steampunk_guys_boots' }, { shoes: 1, shirt: 1, pants: 1 }, 62, 82) },
    ],

    /** Everyone online in the whole world, for "N online" (you not counted). */
    onlineCount: 23,

    groups: [
      { id: PIE, name: 'Thursday Pie Club', mode: 'public', description: 'Pie, chat and a place to sit down. Everyone is welcome, on any day.', hall: '692', mine: true,
        people: [[TANSY, 'admin'], [BISCUIT, 'officer'], [NETTIE, 'member'], [WICK, 'member'], [VISITOR, 'member', true]] },
      { id: GARDEN, name: 'Garden Helpers', mode: 'public', description: 'We water each other\'s gardens and swap seeds. Join us!', people: [[MOSSY, 'admin'], [MARROW, 'member'], [FIG, 'member']] },
      { id: PIGGY, name: 'Piggy Petters United', mode: 'public', description: 'One pet each, every day. The piggies count on us.', people: [[FIG, 'admin'], [TANSY, 'member']] },
      { id: OWLS, name: 'Night Owls', mode: 'private', description: 'For those of us still up when the lamps are lit.', people: [[MARROW, 'admin'], [NETTIE, 'member']] },
    ],
    /** The chats kept open: Live Help shows in Chats; a group's chat opens by itself. */
    chats: { channels: ['global', 'help'], muted: [], closed: [], quiet: [] },

    /** Lines already in each chat when it opens: [minutes ago, who, words, { r: { reaction: [who] }, th: [[minutes ago, who, words]] }]. */
    channels: {
      global: [
        [26, MARROW, 'Good morning, Ur! Who else is up with the chickens?', { r: { smile: [TANSY, NETTIE] } }],
        [24, NETTIE, 'The chickens are always up. They never stop judging me.', { r: { laugh: [MARROW, TANSY, FIG] } }],
        [15, FIG, 'What does everyone do with this many Cherries?', { th: [[14, TANSY, 'Fruit Salad! You can never have too much.'], [13, NETTIE, 'Or sell them at the Auction House.']] }],
        [9, BISCUIT, 'I put some Cheezy Sammiches up for auction. Get them while they are cheezy.'],
        [4, MARROW, 'Off to feed the piggies. Back in a bit!', { r: { heart: [BISCUIT] } }],
      ],
      help: [
        [31, FIG, 'How do I get more room in my pack?'],
        [30, TANSY, 'Bags! Put one in your pack, then put things inside it.', { r: { thanks: [FIG] } }],
        [29, FIG, 'Oh, that is so much better. Thank you!'],
        [8, MOSSY, 'Is there a quick way to open the Map?'],
        [7, NETTIE, 'Press M, or click the map button at the top.'],
      ],
      trade: [
        [40, NETTIE, 'Looking for Planks, I can pay in currants or in pie.'],
        [38, BISCUIT, 'I have Planks. How much pie are we talking about?'],
      ],
      'group:9901': [
        [95, TANSY, 'Pie at the hall today! I brought two, and Biscuit brought a fork.'],
        [93, BISCUIT, 'It is a very good fork.', { r: { laugh: [TANSY, WICK] } }],
        [18, NETTIE, 'Welcome to the club, Visitor!', { r: { tada: [TANSY, BISCUIT] } }],
      ],
      'group:9902': [[52, MOSSY, 'Watered six gardens this morning. My can is tired.']],
      'group:9904': [[70, FIG, 'Remember: pet first, nibble second.']],
      'group:9903': [[200, MARROW, 'Anyone else still awake?'], [198, NETTIE, 'Always.']],
      greeters: [],
    },

    ims: [
      { with: TANSY, unread: 0, lines: [[37, TANSY, 'Hi! I saw you on Gregarious Grange. Need anything?'], [36, VISITOR, 'Just looking around, thanks!'], [35, TANSY, 'Shout if you get lost. There is always someone in Live Help too.']] },
      { with: BISCUIT, unread: 1, lines: [[6, BISCUIT, 'Have you seen the Auction House yet? It is in the Menu.']] },
    ],

    /** id is any 16 letters 0-9a-f; ago in minutes (they last three days). `mine` ones are under Your auctions. */
    auctions: [
      { id: 'a000000000000001', c: 'cheezy_sammich', n: 4, cost: 280, cat: 'food', by: BISCUIT, ago: 9, slip: 'Still warm, more or less.' },
      { id: 'a000000000000002', c: 'cherry', n: 60, cost: 120, cat: 'basic_resource', by: FIG, ago: 22 },
      { id: 'a000000000000003', c: 'plank', n: 25, cost: 300, cat: 'basic_resource', by: TANSY, ago: 48 },
      { id: 'a000000000000004', c: 'fruit_salad', n: 3, cost: 165, cat: 'food', by: TANSY, ago: 75 },
      { id: 'a000000000000005', c: 'hard_bubble', n: 12, cost: 420, cat: 'gassesbubbles', by: MARROW, ago: 130 },
      { id: 'a000000000000006', c: 'beryl', n: 40, cost: 520, cat: 'basic_resource', by: MARROW, ago: 180 },
      { id: 'a000000000000007', c: 'emotional_bear', n: 1, cost: 1450, cat: 'tool', by: NETTIE, ago: 260, r: 3 },
      { id: 'a000000000000008', c: 'musicblock_d_green_01', n: 1, cost: 900, cat: 'collectible', by: MOSSY, ago: 330 },
      { id: 'a000000000000009', c: 'spinach', n: 20, cost: 140, cat: 'croppery_gardening_supplies', by: MOSSY, ago: 610 },
      { id: 'a00000000000000a', c: 'grilled_cheese', n: 2, cost: 240, cat: 'food', by: BISCUIT, ago: 900 },
      { id: 'a00000000000000b', c: 'cubimal_package', n: 1, cost: 3200, cat: 'toys', by: WICK, ago: 1500 },
      { id: 'a00000000000000c', c: 'essence_of_purple', n: 2, cost: 700, cat: 'tinctures_potions', by: NETTIE, ago: 2600 },
      { id: 'a00000000000000d', c: 'apple', n: 10, cost: 90, cat: 'food', by: VISITOR, ago: 200 },
    ],

    /** Letters waiting in the mailbox: ago in hours; `item` and `currants` make it a parcel, taken at a mailbox. */
    mail: [
      { id: 'b000000000000001', from: TANSY, ago: 2, text: 'Welcome! Here are some Cherries to get you going, and a little something for your purse.', item: { c: 'cherry', n: 12 }, currants: 50 },
      { id: 'b000000000000002', from: WICK, ago: 20, text: 'Sorry I missed you at the pie club. Save me a slice next time!' },
      { id: 'b000000000000003', from: NETTIE, ago: 50, read: true, text: 'Thank you for the Paper. I am writing you this on it.' },
      { id: 'b000000000000004', to: NETTIE, ago: 52, text: 'I heard you were out of Paper. Here you go!', item: { c: 'paper', n: 5 }, collected: true },
    ],

    /** What they answer. The first row whose `if` fits the words wins; {name} is your name. One line is picked in turn. */
    replies: {
      local: [
        { if: '^(hi|hello|hey|hiya|good (morning|afternoon|evening))\\b', say: ['Hi, {name}!', 'Hello! Lovely to see you.', 'Hey there, {name}!'] },
        { if: '\\b(bye|see you|good ?night)\\b', say: ['Bye for now!', 'See you around, {name}.'] },
        { if: '\\bthank', say: ['Any time!', 'You are very welcome.'] },
        { if: '\\bpig', say: ['I just gave that piggy a pet. It looked very pleased.'] },
        { if: '\\?$', say: ['Good question. I would try Live Help, in Chats.', 'I think so! Let me know how it goes.'] },
        { say: ['Ha! I like that.', 'I was just telling a piggy the same thing.', 'You are not wrong.'] },
      ],
      global: [
        { if: '^(hi|hello|hey|hiya|good (morning|afternoon|evening))\\b', say: ['Hi, {name}! Welcome to Global Chat.', 'Hello from Egret Taun, {name}!'] },
        { say: ['Well said!', 'I will drink a cup of tea to that.', 'Agreed, {name}.'] },
      ],
      help: [
        { if: '^(hi|hello|hey|hiya)\\b', say: ['Hi, {name}! What can we help with?'] },
        { if: '\\bthank', say: ['Happy to help!'] },
        { if: 'stuck', say: ['Type /stuck in Local chat. It puts you back where you arrived on this street.'] },
        { if: '\\bmap\\b', say: ['Press M for the Map. You can search it for a street.'] },
        { say: ['Good question, {name}. The Encyclopedia is good for that: it is in the Menu.', 'Let me think... try clicking on it. Most things tell you what they do.'] },
      ],
      trade: [{ say: ['I might be! What are you offering?'] }],
      group: [
        { if: '^(hi|hello|hey|hiya)\\b', say: ['Hi, {name}! Pull up a chair.'] },
        { if: '\\bpie\\b', say: ['Did somebody say pie?'] },
        { say: ['Hear, hear!', 'I will bring the fork.'] },
      ],
      party: [
        { if: '^(hi|hello|hey|hiya)\\b', say: ['Hi, party! Where to?'] },
        { say: ['Right behind you!', 'Lead the way, {name}.'] },
      ],
      thread: [{ say: ['Ooh, good idea.', 'That is what I would do.'] }],
      im: [
        { if: '^(hi|hello|hey|hiya)\\b', say: ['Hi, {name}! How is your day going?', 'Hello, you!'] },
        { if: '\\bthank', say: ['Any time!'] },
        { if: '\\?$', say: ['I think so! I will find out and tell you.'] },
        { say: ['Ha! Tell me more when I see you.', 'Sounds good to me.'] },
      ],
    },

    /** What each trader puts in the window when you trade with them (anyone else offers the first). */
    offers: {
      any: { items: [{ c: 'cherry', n: 10 }], currants: 25 },
      [TANSY]: { items: [{ c: 'plank', n: 5 }], currants: 0 },
      [BISCUIT]: { items: [{ c: 'cheezy_sammich', n: 2 }], currants: 0 },
      [NETTIE]: { items: [{ c: 'fruit_salad', n: 1 }], currants: 40 },
    },

    /** The Thursday Pie Club's hall (Archimedes Acres): its room, cabinet and shop. */
    hall: {
      group: PIE,
      job: '692',
      cabinet: [{ classTsid: 'cherry', count: 12 }, { classTsid: 'plank', count: 30 }, { classTsid: 'paper', count: 8 }],
      boxes: [
        { uid: 1, class: 'cherry', stock: 40, price: 4, by: TANSY },
        { uid: 2, class: 'cheezy_sammich', stock: 6, price: 60, by: BISCUIT },
        { uid: 3, class: 'plank', stock: 12, price: 14, by: VISITOR, income: 28 },
        { uid: 4, class: '', stock: 0, price: 0 },
      ],
      placed: [
        { id: 1, classTsid: 'hall_furniture_banner', x: 985, y: 620, plat: 'bookshelf' },
        { id: 2, classTsid: 'hall_furniture_lectern', x: 490, y: 620, plat: 'bookshelf' },
        { id: 3, classTsid: 'furniture_rug', x: 1000, y: 620 },
        { id: 4, classTsid: 'hall_furniture_table', x: 1000, y: 620, plat: 'front' },
        { id: 5, classTsid: 'furniture_chair', x: 610, y: 620, plat: 'bookshelf' },
        { id: 6, classTsid: 'hall_furniture_bench', x: 530, y: 620, plat: 'front' },
      ],
      notes: [[60 * 26, TANSY, 'Thursday: pie. Friday: more pie, if there is any.'], [60 * 3, BISCUIT, 'Please put the fork back in the cabinet.']],
    },

    /**
     * The states a demo can ask for (&pretendstate=party,mail-now): `here` who stands on your street, `set` changes to the
     * world above, `then` what happens by itself, [seconds after you arrive, what, ...].
     */
    states: {
      alone: { about: 'Nobody else on your street.', here: [] },
      crowd: { about: 'Six players on your street.', here: [TANSY, BISCUIT, MOSSY, NETTIE, FIG, MARROW] },
      greeter: { about: 'You are a Greeter, and three new players are online.', greeter: true, fresh: [{ id: NETTIE, level: 2 }, { id: FIG, level: 3, away: true }, { id: MARROW, level: 5 }] },
      away: { about: 'Two new lines in Global Chat and one in the Thursday Pie Club since you were here.', away: { global: 2, 'group:9901': 1 } },
      'small-things': { about: 'Mossy Quill is on the team, two players say what they are up to, a line in Global has a spoiler and one a quote, and Tansy is writing in the Thursday Pie Club.', team: [MOSSY], status: { [TANSY]: 'Baking for tonight. Bring a fork', [NETTIE]: 'Looking for my watering can' }, then: [[0.6, 'channel', 'global', NETTIE, 'I found out who eats the prize pie: ||it was the Butler||'], [0.8, 'channel', 'global', MOSSY, '> Nettie Thimble: I found out who eats the prize pie\nNow I want pie.'], ...Array.from({ length: 12 }, (_, i) => [1 + i * 4, 'typing', 'group:9901', TANSY])] },
      'buddy-chat': { about: 'A private chat with two buddies, Biscuit and Tansy, called Fork search.', few: [{ name: 'Fork search', people: [BISCUIT, TANSY] }], then: [[0.5, 'channel', 'group:1000000001', BISCUIT, 'It is not in the hall. I looked twice.'], [0.8, 'channel', 'group:1000000001', TANSY, 'I may have posted it. By accident.']] },
      'snap-line': { about: 'Four Snaps in your album, one of them private.', snaps: [['guide/pics/camera-mode-look-around.webp', 'First snow', true], ['guide/pics/camera-mode-whole-place.webp', 'I came fourth', false], ['guide/pics/camera-mode-take-a-snap.webp', '', true], ['guide/pics/camera-mode-on-a-phone.webp', 'My favorite corner', true]] },
      'chat-helper': { about: 'You are a chat helper: you may hide a line in Global and slow it down.', chatHelp: true, greeter: true },
      'pie-poll': { about: 'You look after the Thursday Pie Club, which has a pinned line and a poll.', admin: PIE, then: [[0.5, 'pin', 'group:9901', 0], [0.7, 'poll', 'group:9901', TANSY, { q: 'Which pie on Thursday?', options: ['Cherry', 'Hot potato', 'Surprise me'], hours: 72 }, { [TANSY]: [0], [BISCUIT]: [0], [NETTIE]: [2] }]] },
      dancing: { about: 'Three players on your street, dancing.', here: [TANSY, BISCUIT, MOSSY], dance: [TANSY, BISCUIT, MOSSY] },
      chatter: { about: 'The players on your street are chatting.', then: [[2, 'say', TANSY, 'I love this street. So many trees!'], [5, 'say', BISCUIT, 'So many piggies, too.'], [9, 'say', MOSSY, 'I counted six. One of them winked.']] },
      'global-now': { about: 'New lines come in Global while you look at something else (its count goes up).', then: [[3, 'channel', 'global', NETTIE, 'Has anyone seen my watering can?'], [6, 'channel', 'global', MARROW, 'It was in your other pocket last time.']] },
      'im-now': { about: 'An IM comes in from Mossy Quill, who you have not talked to before.', then: [[2.5, 'im', MOSSY, 'Hello! I like your hair. Is it new?']] },
      'no-buddies': { about: 'An empty buddy list.', buddies: [], set: { addedYou: false } },
      'buddy-ask': { about: 'Fig Dapple adds you as a contact a moment after you arrive.', set: { addedYou: false }, then: [[2.5, 'buddy-added', FIG]] },
      'buddy-online': { about: 'Wickerby comes online.', then: [[3, 'online', WICK, HECHEY]] },
      'buddy-offline': { about: 'Nettie Thimble goes offline.', then: [[3, 'offline', NETTIE]] },
      party: { about: 'You are in a party with Tansy Pibble and Old Biscuit.', party: [TANSY, BISCUIT] },
      'party-ask': { about: 'Old Biscuit invites you to a party.', then: [[2.5, 'party-ask', BISCUIT]] },
      'no-groups': { about: 'You are in no group yet (Find Groups lists three).', groups: [] },
      'group-ask': { about: 'An invitation to Night Owls is waiting.', invites: [[OWLS, MARROW]] },
      'group-admin': { about: 'You are the administrator of the Thursday Pie Club.', admin: PIE },
      'trade-ask': { about: 'Tansy Pibble tells the street she would like to trade.', then: [[2.5, 'trade-ask', TANSY]] },
      'trade-open': { about: 'A trade with Tansy Pibble opens.', then: [[1.5, 'trade-open', TANSY]] },
      'follow-ask': { about: 'Mossy Quill asks to follow you, and does if you say OK.', then: [[2.5, 'follow-ask', MOSSY]] },
      'gift-now': { about: 'Tansy Pibble gives you three Cherries.', then: [[3, 'gift', TANSY, { c: 'cherry', n: 3 }]] },
      'no-mail': { about: 'No letters from players (the Post\'s own two are there).', set: { mail: [] } },
      'mail-now': { about: 'A parcel from Nettie Thimble arrives.', then: [[3, 'mail', { from: NETTIE, text: 'I made too much. Help!', item: { c: 'fruit_salad', n: 2 }, currants: 0 }]] },
      delivery: { about: 'An auction you bought (two Grilled Cheeses) has been delivered.', deliveries: [{ id: 'c000000000000001', c: 'grilled_cheese', n: 2, by: BISCUIT, ago: 45 }] },
      'quick-post': { about: 'What you buy, or take off sale, is delivered in a few seconds, not ten minutes.', set: { quickPost: true } },
      sold: { about: 'One of your auctions (ten Apples) has been bought: the game tells you as you arrive.', sold: ['a00000000000000d', NETTIE] },
      reconnecting: { about: 'The connection drops after a moment and stays away (Offline, retrying).', then: [[2, 'drop', 0]] },
      hiccup: { about: 'The connection drops and comes back a few seconds later.', then: [[2, 'drop', 5]] },
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);

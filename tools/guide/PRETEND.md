# Pretend players for the Guide (`online: true`)

Chat, IMs, buddies, player menus, parties, groups, auctions, trades and mail between players exist only in multiplayer.
A demo or picture with `online: true` gets them: the real game, started as multiplayer, with made-up players who live in
the page. Nothing leaves the page, nobody's save or account is touched, and it works on the plain local server.

```js
demo: { online: true, q: 'pretendstate=party', setup: [...], steps: [...] }
shot: { online: true, file: 'parties-window', q: 'pretendstate=party', ... }
```

`q` takes the usual demo parameters too (`streetdemo=`, `bagdemo=1`...). With no `streetdemo` you start on Gregarious
Grange, a flat, open street. `q: 'streetdemo=GLI32G3NUTD100I&streetx=5200'` stands you beside its mailbox (parcels are
taken at a mailbox). To look around by hand: `node tools/qa/serve.mjs public 8941`, then
`http://127.0.0.1:8941/play/?guide=1&pretend=1&pretendstate=crowd`.

## Who is there
You are **Visitor** (level 5, about 1,950 currants, a home of your own, the usual start kit in your pack).

| id | Player | Where | To you |
|---|---|---|---|
| 990002 | Tansy Pibble | on your street, right | buddy |
| 990003 | Old Biscuit | on your street, left | buddy |
| 990004 | Mossy Quill | on your street, far right | not a buddy yet (add them: they add you back) |
| 990005 | Nettie Thimble | online, Marrakesh Meadow | buddy |
| 990006 | Wickerby | offline | buddy |
| 990007 | Fig Dapple | online, Cebarkul | has added you, not your buddy |
| 990008 | Marrow Finch | online, Egret Taun | buddy |

The ids make steady selectors: `[data-social-chat="im:990003"]`, `[data-party-invite="990002"]`, `li[data-buddy="990005"]`.
Never write these names in a topic's words as if they were real players; "a player", "a buddy" or "Old Biscuit, a pretend
player in this demo" is fine.

## What is in it
- **Chat:** lines with reactions and a thread in Global, questions and answers in Live Help, the pie club's group chat.
  Whatever you say in Local, Global, Live Help, a group, a thread or an IM is answered in 2 to 3 seconds (say hi and get
  a hi back; use someone's first name and they are the one who answers). Reactions, edits, Who is here, mute, close and
  report work.
- **IMs:** Tansy (read) and Old Biscuit (one unread).
- **Groups:** you are in the Thursday Pie Club (group 9901, a member who may decorate), which owns the hall on
  Archimedes Acres. Find Groups lists it, Garden Helpers (9902) and Piggy Petters United (9904), open to join. Making,
  editing, inviting, leaving all work.
- **The hall:** `q: 'streetdemo=GLI32N0F1UD114O&streetx=3250&streety=914'` starts at its lot: its shop's boxes, the door, the
  Hall Room with its cabinet, Decorate (you may). The solo demo has more states (building it, the bank, the Library): plain
  `q: 'halldemo=built&hallstart=room'` without `online` (its notes: `public/js/hall-demo.js`).
- **Parties:** invite anyone online: they say yes after 2 seconds and talk. Party Packs stay shut.
- **Auctions:** 12 from the others and one of yours. Browse, search, sort, buy, post and cancel work. As in the game, what
  you buy is delivered in ten minutes (state `delivery` has one that came).
- **Trades:** Offer to Trade on someone on your street: the window opens, they put something in after 2 seconds, and say
  yes 1.5 seconds after you do. The trade goes through.
- **Mail:** three letters (one with 12 Cherries and 50 currants) and one you sent. A letter you send is answered in 7 seconds.
- **Also:** Give, hugs and high fives (they do it back), hi signs, Follow, Block, things dropped on the ground.

## States: `pretendstate=<name>` or several, `pretendstate=crowd,im-now`
What happens by itself happens a few seconds after the demo starts, so a step can wait for it (`done: { see: ... }`).

| State | What it gives |
|---|---|
| `alone` / `crowd` | nobody else / six players on your street |
| `chatter` | the players on your street chat among themselves |
| `away` | two new lines in Global Chat and one in the Thursday Pie Club since you were here |
| `buddy-chat` | a private chat with Biscuit and Tansy, called Fork search |
| `chat-helper` | you are a chat helper: Hide line on others' lines in Global, and Slow mode over it |
| `snap-line` | four Snaps in your album, one of them private (the Snap button beside a chat line) |
| `pie-poll` | you are the administrator of the Thursday Pie Club, which has a pinned line and a poll |
| `small-things` | a player on the team, two statuses, a spoiler and a quote in Global Chat, and somebody writing in the Thursday Pie Club |
| `dancing` | three players on your street, dancing |
| `greeter` | you are a Greeter, and three new players are online |
| `global-now` | two new lines in Global (its count goes up) |
| `im-now` | an IM from Mossy Quill, a new conversation |
| `no-buddies` | an empty buddy list |
| `buddy-ask` | Fig Dapple adds you as a contact |
| `buddy-online` / `buddy-offline` | Wickerby comes online / Nettie goes offline |
| `party` | you are in a party with Tansy and Old Biscuit |
| `party-ask` | Old Biscuit invites you to a party |
| `no-groups` | you are in no group |
| `group-ask` | an invitation to Night Owls (9903) waits |
| `group-admin` | you are the Thursday Pie Club's administrator |
| `trade-ask` | Tansy tells the street she would like to trade |
| `trade-open` | a trade with Tansy opens |
| `follow-ask` | Mossy asks to follow you, and does |
| `gift-now` | Tansy gives you three Cherries |
| `no-mail` / `mail-now` | only the Post's own two letters / a parcel from Nettie arrives |
| `delivery` | an auction you bought is in the mailbox |
| `quick-post` | what you buy or cancel comes in seconds (in the game: ten minutes; say so if you show it) |
| `sold` | your ten Apples were bought: a prompt tells you as you arrive |
| `reconnecting` / `hiccup` | the connection drops and stays away / comes back |

## What is not real here
- No other player has a home to visit, a page on the site or a snap; those rows are there, and going says so or does nothing.
- Trees, animals, quoins and gardens follow the solo rules (yours alone), so do not explain sharing them with a demo.
- The Encyclopedia does not open inside the game here (nothing may load that could call the site).
- No Butler IMs, races, Game of Crowns, Party Spaces, projects or Feats from the server.
- Your own lines, trades and purchases last until the demo is started again.

Something missing that your topic needs? The people and states are data in `public/js/guide-pretend-world.js` (add a state
there: `here`, `set`, `then`); the site and server parts are in `public/js/guide-pretend.js`. Ask its owner before changing
either. The console says `[pretend] no answer written for ...` when the game asked for something nobody answers.
After changing a look, run `node tools/guide/pretend-faces.mjs`; after any change, `node --test tests/guide-pretend.test.js`.

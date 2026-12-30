// Words only so far: no demo here has been written or played. States that open these windows, for whoever adds them:
//   the lot     online, q 'pretendstate=alone&streetdemo=GLI32N0F1UD114O&streetx=3250&streety=914' (E opens the hall's menu)
//   the room    not online, q 'halldemo=built&hallstart=room' (Decorate: [data-hall-decorate], Open house: [data-hall-openhouse])
//   the board   not online, q 'halldemo=built&hallstart=street&hallgoalsopen=board&hallreq=half' (tabs: [data-hall-board-tab="votes"])
//   the bank    not online, q 'halldemo=bank'      the Library: not online, q 'halldemo=built&halllib=built&hallstart=library'
export default {
  title: 'Group Halls',
  blurb: 'Your group\'s own place: the Hall Room, the shop outside, the board, votes and the Library.',
  lead: 'A Group Hall is a home for a whole group. It has a room to decorate, a shop out in front, a board for notes and votes, and a street of its own. This page is about using one. To get one, see [How do I build a Group Hall?](/encyclopedia/how/build-a-group-hall/)',
  parts: [
    {
      id: 'go-in',
      h: 'Go in, and find your way about',
      p: [
        'Stand by the hall on its street and press `E`, or click the building. Members see **Enter Hall**, which leads into the Hall Room, and **Enter Backyard**, which goes straight to the hall\'s own street.',
        'From anywhere else, type **/hall** in chat. It takes you to your group\'s hall, and asks which one if you are in several groups with halls.',
      ],
      list: [
        'The sign outside says what the group is about, who can join and how many are in it. Click it for **Join this group** or **Ask to join**, and **About this group** for all of it. The words are the group\'s description, which its administrator writes in the Menu under **Groups**. A private group\'s sign says none of this.',
        'The Hall Room has three doors. The left one goes back out to the public street, the middle one to the Community Machine Room, and the right one to the hall street.',
        'The bar at the top says whose hall you are in, with the buttons you may use there: **Decorate**, **Hall project** and **Open house**.',
        'Only members can go in, unless there is an open house. The administrator or an officer starts one with **Open house**: the hall is open to everyone for an hour, and Global chat is told.',
      ],
    },
    {
      id: 'the-hall-room',
      h: 'What is in the Hall Room',
      p: ['Click a thing to use it, or stand near it and press `E`. If several things are in reach, `E` shows them all and you pick one.'],
      list: [
        '**Group Cabinet**: a shared cupboard. Drag a stack from your pack onto a slot to put it in, and click a slot to take things out. Any member can do both, and the group\'s chat says who moved what.',
        '**The group\'s vault**: the group\'s bank. Any member can put currants in. The administrator and officers can take them out, with a word about what for. The **Ledger** under it shows every member where the money went.',
        '**Guestbook**: read what visitors wrote, and sign it with a line of your own, one a day. It is on the hall\'s menu out on the street as well, so people passing can sign.',
        '**Hall Radio**: anyone in the room can start it, stop it or **Choose music** from what they have heard, and everyone there hears the same tune together. There is a ten second wait between your changes. The administrator and officers can lock it, and a decorator can put it away.',
      ],
      tip: 'The vault\'s window has more tabs. **Crest** is the badge on your hall\'s sign, and **ID card** is your own card as a member.',
    },
    {
      id: 'the-shop',
      h: 'The shop boxes outside',
      p: [
        'Four boxes stand in front of the hall, on the public street. Click one to see what is in it. Anybody can **Buy**, member or not.',
        'Members who may decorate can put things in an empty box: click it and choose **Stock**. From then on the box is yours. You set the price, take things back out, and use **Collect currants** for what it has earned.',
      ],
      list: [
        'With the price you can write a **Slip for the buyer**, a few words shown to buyers as your own. It goes when the box sells out or you stop selling.',
        'A box can also give things away. Choose **Give it away** in place of **Sell it**, and say how many each player may take a day.',
        'Set the price to 0 to stop selling for now.',
        'Tools go in while they are still unused, so whoever gets one gets all its wear. Used tools, furniture and trophies stay out of the boxes.',
      ],
    },
    {
      id: 'the-board',
      h: 'The board: requests and notes',
      p: [
        'A notice board stands on the hall street. Its **Bulletin** tab has the **Giant\'s Request**, a thing one of the Giants asks of your group. The bar shows how far along you all are, and **Who helped** says who did what.',
        'Some requests want things: type how many and click **Bring**. Others want something done, such as petting Piggies. That counts wherever you do it, so you need not come back to the board.',
      ],
      list: [
        'Finish it together before it ends, and everyone who helped gets favor, some mood and a few things by mail.',
        'Under it are **Member Notes**. Write a short one and click **Post note**. You can delete your own notes, and officers can delete anyone\'s.',
      ],
      tip: 'The board says **your share** when you have reached the most one member can bring for now. The limit lifts by itself, and the board says when.',
    },
    {
      id: 'votes',
      h: 'Decide things with a vote',
      p: [
        'The board\'s other tab is **Motions & Votes**. Any member can ask the group a question, and every member gets one vote. Click a choice to vote for it. You can change your mind until the vote closes.',
        'To ask one yourself, fill in **Propose a Motion**: a title, two to five choices, and a deadline if you want one. Then click **Start vote**.',
        'For a question like "Which nights suit you?", turn on **Members can pick more than one**. Each member can then pick several choices, and pick one again to take it back. The numbers show how many of the members who voted picked each choice.',
      ],
      list: [
        'Votes that are over move down to **Past Decisions**, with the result.',
        '**End vote** closes a vote early. The member who asked can do that, and so can officers.',
        'You can change how many choices members can pick until the first vote is in.',
        'Up to five votes can be open at once.',
      ],
    },
    {
      id: 'decorate-and-library',
      h: 'Decorate the hall, and read in the Library',
      p: [
        '**Decorate** in the bar opens a list of furniture: what is in your pack, what is stored in the room, and what is standing there now. **Place here** puts a piece down where you stand. You can drag anything in the room to move it, and each piece in the list has buttons to flip it or put it away. The vault, the cabinet, the guestbook and the radio move the same way.',
        'A piece you place belongs to the hall from then on, not to you, so the game asks first. Wallpaper, floor and ceiling are at the bottom of the same list.',
        'Books live in the **Bookcase** on the hall street. Once your group has built a **Library**, they are in its reading room, in three bays. Click a bay to read, to **Take out** a book, or to use **Shelve a book** for one of yours. Before you do, **Cover** on a book in your pack sets its colour, and a picture of any item to go on the front.',
        'To find a book, click the **Card Catalog** in the Library, or its button in the bar at the top. It searches every bay by title, author, bay, or any words inside the books.',
      ],
      tip: 'If the bar says **Decorating: ask the group\'s administrator or an officer**, that is who can let you.',
    },
    {
      id: 'who-may-do-what',
      h: 'Who may do what',
      p: ['Roles are set in the Menu under **Groups**, in the group\'s list of **Members**. See [Run a group](/guide/parties-and-groups/#run-a-group).'],
      list: [
        '**Anyone passing** can buy from the shop boxes, and take from the ones that give things away.',
        '**Any member** can go in, use the cabinet, put currants in the bank, help with the request, post notes, start votes and use the books.',
        '**Members who may decorate** can also change the rooms and stock the shop boxes. The administrator or an officer clicks **Let decorate** beside their name.',
        '**Officers** can decorate, take currants out of the bank, change the crest, open the hall to everyone, start its next project, name the Library\'s bays, and free up a member\'s shop box. What was in the box goes back to its owner by mail.',
        '**The administrator** can do all of that, rename the group and name the officers.',
      ],
    },
  ],
  more: [
    ['How do I build a Group Hall?', '/encyclopedia/how/build-a-group-hall/'],
    ['Community Machine Rooms', '/encyclopedia/how/community-machine-rooms/'],
    ['Parties and groups', '/guide/parties-and-groups/'],
    ['Decorating your own home', '/guide/decorating/'],
  ],
};

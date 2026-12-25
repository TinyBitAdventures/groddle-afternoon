export default {
  title: 'Community maps',
  blurb: 'Places other players have made: visit one, vote for it, and see how to make your own.',
  lead: 'Some players build whole streets of their own, with animals to feed, things to make and quests to do. Anybody can visit. The tools for making them are in the hands of testers for now, and all of it is new and may change.',
  parts: [
    {
      id: 'find-a-map',
      h: 'Find one to visit',
      p: ['Maps are on this website, on [Community Creations](/creations/). They share the page with clothes players have made, so press **Maps** to see only maps. **Top** puts the ones with the most votes first.'],
      shot: {
        file: 'community-maps-card',
        narrow: true,
        alt: 'A map on the Community Creations page: a picture, its name, how many streets and animals it has, its votes and a Play button.',
        marks: [
          { x: 92, y: 50, h: 'What is inside', p: 'How many streets there are to walk, animals to meet, quests to do and badges to earn.' },
          { x: 92, y: 68, h: 'Its votes', p: 'How many players have voted for it.' },
          { x: 92, y: 79, h: 'Play', p: 'Opens the map. Signed in, you can choose to go as your own character or as somebody new.' },
          { x: 47, y: 89, h: 'See what’s inside', p: 'A page about the map, with its animals, its quests and its pictures.' },
        ],
      },
    },
    {
      id: 'inside-a-map',
      h: 'Inside a map',
      p: ['You visit with a copy of your character, or as somebody new. Your real pack and your saved game stay as they are: nothing you eat, spend or pick up there changes them, and nothing comes home with you.'],
      shot: {
        file: 'community-maps-inside',
        alt: 'A street in a community map, with a dark banner near the bottom that names the map, and the list of its versions open above it.',
        marks: [
          { x: 2, y: 87.4, h: 'Whose map it is', p: 'The name of the map and who made it. It also says who you are visiting as.' },
          { x: 17.6, y: 87.4, h: 'Version', p: 'Press it to see every version of the map and try another.' },
          { x: 27.1, y: 87.4, h: 'The way back', p: 'Leaves the map.' },
          { x: 38.5, y: 87.4, h: 'Vote for this map', p: 'There when you are signed in.' },
          { x: 48, y: 87.4, h: 'The map’s own quests', p: 'Some maps have a log of their own. This one belongs to a zoo keeper.' },
        ],
      },
      list: [
        '**To leave**, press the way back in the banner, or walk to the way out if the map has one. Trips to the rest of the world, such as going home or taking the subway, do not work from inside.',
        'A quest you finish or a badge you earn there is remembered for that map, in this browser.',
      ],
    },
    {
      id: 'vote',
      h: 'Vote for the good ones',
      p: [
        'Play a map while signed in, then press **Vote for this map** in the banner, or **Vote** on its card. You can only vote up, once for each map. Press it again to take the vote back.',
        'Voting opens at level 5, once your account is three days old.',
      ],
    },
    {
      id: 'versions',
      h: 'Old and new versions',
      p: ['A maker can keep more than one version of a map. A small **v2** button in the banner lists them, and picking one opens it from the beginning. Each version counts its own votes, so vote for the one you like.'],
    },
    {
      id: 'make-one',
      h: 'Make your own',
      p: [
        'The [Map maker](/map-maker/) builds a street by dragging things on to it: ground, trees, animals and signposts. Then you give them something to say, and press Play to try it.',
        'You can [try the Map maker out](/map-maker/demo/) without signing in. To keep and share a map you need to be a tester: send a report from the game, and once it has helped, the Map maker is yours. An AI agent can build one with you too.',
      ],
    },
  ],
  more: [
    ['Community Creations', '/creations/'],
    ['The Map maker', '/map-maker/'],
    ['The Testers’ Lab', '/guide/testers-lab/'],
  ],
};

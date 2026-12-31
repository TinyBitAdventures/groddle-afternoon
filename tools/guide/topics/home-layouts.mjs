/**
 * What each kind of home is like inside and out, where things grow in it and how many animals fit.
 * The numbers: garden spots and room, js/home-cultivation.js and assets/home-interiors/alakol-*.json; animals,
 * js/animal-crowding.js sadnessMax over each place's width (animal-mood-feature.js crowdLimit).
 * The two estate pictures have no `q`: they are the game's own whole-home picture (&homemodel=, &homeshotdemo=1,
 * groddleWholeShot('model')) with every garden spot filled, 2000 px wide. Take them again if an estate's layout changes.
 */
export default {
  title: 'Home layouts, gardens and animals',
  blurb: 'What each kind of home is like inside and out, where a garden can go, and how many animals fit.',
  lead: 'Homes differ in more than looks. This page goes through them one at a time: which floor is which, where a garden or a tree can grow, and how many animals have room.',
  parts: [
    {
      id: 'where-gardens-go',
      h: 'Where a garden can go',
      p: [
        'Everything you grow at home starts with **Cultivate**. There are two kinds of ground, and it helps to know which one you have.',
      ],
      list: [
        '**Open ground**: your home street, a back yard, a treehouse’s yard and a root cellar. Put things anywhere there is room.',
        '**Garden spots**: an estate and an apartment’s balcony. A garden can only go in one of the spots, one thing to a spot. Choose what to plant, then point at a spot: it turns green if it fits.',
        'Crop and Herb Gardens come in three sizes: small has 4 plots, medium 8 and large 15. A Herb Garden fits wherever a Crop Garden of its size does.',
        'To grow a tree, set down a **Patch** and plant a bean in it.',
        'Nothing grows on indoor floors, upstairs in a house, or in a Tower.',
      ],
      tip: 'How Cultivate works, step by step: [Your yard and street](../yard-and-street/#cultivate).',
    },
    {
      id: 'animals',
      h: 'How many animals fit',
      p: [
        'Nothing stops you from bringing in one more animal, but a crowded place makes them unhappy. Click **Animals** at the top of any place you own to see how many live there and how many it holds.',
      ],
      demo: {
        q: 'homedemo=home&animaldemo=remote',
        alt: 'A home street with a few animals on it, and the buttons Cultivate, Change Style and Animals at the top.',
        steps: [
          { say: 'Click **Animals**.', point: '#home-animals-btn', done: { see: '#home-animals-list' } },
          { say: 'Each kind has its own number. Click **Animals** again to close the list.', point: '#home-animals-btn', done: { gone: '#home-animals-list' } },
        ],
      },
      list: [
        '**Home street**: 18 Piggies, 8 Chickens and 8 Butterflies at first. At its longest, 40, 20 and 20.',
        '**House, ground floor and back yard together**: 18, 8 and 8 at first. With both at their biggest, 40, 20 and 20.',
        '**Each upper floor of a house**: 18, 6 and 6. At its widest, 21, 12 and 12.',
        '**Each floor of a Tower**: 18, 6 and 6.',
        '**Apartment in a tower**: 18, 8 and 8.',
        '**Apartment in a Bottletree**: 18, 6 and 6.',
        '**Treehouse, room and yard together**: 21, 12 and 12.',
        '**Medium estate**: 28, 16 and 16.',
        '**Large estate**: 35, 20 and 20.',
      ],
      tip: 'Below seven tenths of a number, crowding bothers nobody. From there some sulk for a few minutes, and from nine tenths some leave for good.',
    },
    {
      id: 'more-animals',
      h: 'Room for a few more',
      p: [
        'Every place counts its own animals, so a full street takes nothing away from the back yard. Batterflies, Piglets, Chicks and Caterpillars have no limit.',
        'Two imagination cards raise the numbers everywhere you own: [Happy Animals](/encyclopedia/imagination/herdkeeping_animal_sadness_1/) by a tenth, and [Super Happy Animals](/encyclopedia/imagination/herdkeeping_animal_sadness_2/) by a fifth instead.',
      ],
    },
    {
      id: 'house',
      h: 'A house on your own street',
      p: [
        'The front door opens onto your home street. Inside, the ground floor is one long room, and its left end is open to the back yard.',
      ],
      list: [
        '**Home street**: open ground on both sides of the house. It can hold about 6 small gardens or Patches at first, and about 25 at its longest. Keep the front door clear.',
        '**Back yard**: open ground, with room for 2 small gardens or one large one at first. At its longest it holds 13 small or 6 large. Keep the way into the house clear.',
        '**Rocks and more**: both also take rocks, Dirt Piles, Peat Bogs, Jellisac Mounds, Barnacle Pods and Firefly Hives, and these use the same ground.',
        '**Indoors**: up to three floors, all the same width, from 7 wall segments up to 20. [How to add a floor](/encyclopedia/how/house-floors/).',
      ],
    },
    {
      id: 'quarter-lot',
      h: 'A Quarter lot',
      p: [
        'Your first Quarter lot is a second front for the house you have. It has no rooms or garden of its own, and its door takes you to your home street.',
        'A lot you buy after that has a house of its own behind the door: a ground floor and a back yard, separate from your first house. The back yard is open ground, just like the one above.',
      ],
    },
    {
      id: 'tower',
      h: 'A Tower',
      p: [
        'A Tower stands on your home street and takes up some of its ground. It has two floors when it is built and can grow to nine. Every floor is the same size, and the elevator is at the left end.',
        'Nothing can be planted in a Tower. Animals can live on any floor, and each floor counts its own.',
      ],
    },
    {
      id: 'apartment',
      h: 'An apartment',
      p: ['There are two kinds, and they grow things in very different places. Neither can be made bigger.'],
      list: [
        '**In a tower** (Sabudana Drama Towers, Gregarious Towers): one room, with a balcony at the left end. The balcony has two garden spots, and each takes a small Crop Garden, a small Herb Garden or a Patch. One small garden is there when you move in. Benches, plants, lamps and other furniture made for outdoors can stand on the stone by the door: drag a piece out there in Decorate, or press it and choose **Carry out to the balcony**.',
        '**In a Bottletree**: rounded rooms underground, and no balcony. The **Layout** tab in Decorate has five room plans to choose from.',
        '**The root cellar**: a ladder goes down to it in every Bottletree plan. It is open ground, and takes everything a back yard does. A small garden and two Patches are there when you move in, with room for one or two more small things. Keep the foot of the ladder clear.',
        'The halls outside the doors have nowhere to plant.',
      ],
    },
    {
      id: 'treehouse',
      h: 'A treehouse',
      p: [
        'The front door is at the right end of one long room. The round door at the left end opens onto a landing, and steps go down from there to a yard on the forest floor. A treehouse on Tii Street stands on the ground, so its yard is just outside the round door.',
      ],
      list: [
        '**The yard**: open ground. A garden of 12 plots and three Patches fill it when you move in. Cleared out, it holds 6 small gardens or 3 large ones, and it takes the same things as a back yard. It can’t be made longer.',
        '**Keep clear**: the foot of the steps, and the Back Gate at the far end, which is a second way out.',
        '**The store under the deck**: a hatch near the front door has a ladder down to it. Things you drop there stay there, and only you can pick them up. Nothing grows there.',
      ],
      tip: 'When the first garden wears out, restore it instead of removing it. A new medium garden has 8 plots, not 12.',
    },
    {
      id: 'large-estate',
      h: 'A large Alakol estate',
      p: [
        'The front door is on the middle floor. The left stairs go down to the yard, and the right stairs go up to the bedroom. There are six garden spots, and the picture shows every one of them planted. Each of the two beds on the roof has room for a second garden behind the first.',
        'Choose Decorate, then Roof beds, to cover the soil of either bed with a meadow, boards or cobbles. It is free, every visitor sees it, and gardens and trees still go there. The stone path between the beds can be walked: jump to get onto it.',
      ],
      shot: {
        file: 'home-layouts-large',
        alt: 'A large white estate cut open on three levels, with a bedroom and roof garden on top, the living floor in the middle, and the yard below with four gardens and a fenced pen of Piggies.',
        marks: [
          { x: 95, y: 47, h: 'Front door', p: 'The middle floor has the Back Rooms here, then the Living Room, then the Balcony at the left end.' },
          { x: 90, y: 28, h: 'Bedroom', p: 'The top floor. Walk left out of it onto the roof.' },
          { x: 52.6, y: 24, h: 'Roof, left bed', p: 'Any garden, even a large one, or a tree. With a garden of 8 plots or fewer in front, a second one fits behind it.' },
          { x: 64.4, y: 24, h: 'Roof, right bed', p: 'The same as the left bed: one garden or a tree, or two gardens of 8 plots or fewer, one behind the other.' },
          { x: 26.5, y: 84, h: 'Yard, far spot', p: 'Any garden, even a large one, or a tree.' },
          { x: 34.7, y: 84, h: 'Yard, near spot', p: 'Any garden up to medium, or a tree. A medium Crop Garden is here when you move in.' },
          { x: 53.3, y: 88, h: 'Under the house, left spot', p: 'Any garden up to medium. No trees: the house is overhead.' },
          { x: 62, y: 88, h: 'Under the house, right spot', p: 'Any garden, even a large one. No trees.' },
          { x: 82, y: 78, h: 'Storage Closet', p: 'Built in, with 32 slots. This lowest level is the yard, under the house.' },
          { x: 7.4, y: 87, h: 'The pen', p: 'Every animal lives here, wherever in the estate you set it free.' },
        ],
      },
      tip: 'An estate takes gardens and Patches only: no rocks, Peat Bogs or Dirt Piles. Its yard can’t be made bigger.',
    },
    {
      id: 'medium-estate',
      h: 'A medium Alakol estate',
      p: [
        'One floor to live on, with the yard below it. There is no bedroom floor and no roof garden. There are four garden spots, all of them in the yard, and only one has the height for a tree.',
      ],
      shot: {
        file: 'home-layouts-medium',
        alt: 'A medium white estate cut open: one floor with a balcony, and below it a yard with four gardens in a row and a fenced pen of Piggies.',
        marks: [
          { x: 94.5, y: 25, h: 'Front door', p: 'The Back Rooms are here, then the Living Room, then the Balcony at the left end.' },
          { x: 74.6, y: 28, h: 'Stairs', p: 'The only stairs. They go down to the yard.' },
          { x: 31.9, y: 77, h: 'First spot', p: 'Any garden, even a large one, or a tree.' },
          { x: 41.5, y: 77, h: 'Second spot', p: 'Any garden up to medium. A medium Crop Garden is here when you move in.' },
          { x: 52.8, y: 75, h: 'Third spot', p: 'Any garden up to medium.' },
          { x: 64.4, y: 78, h: 'Fourth spot', p: 'Any garden up to medium.' },
          { x: 83.8, y: 72, h: 'Storage Closet', p: 'Built in, with 32 slots.' },
          { x: 6.5, y: 80, h: 'The pen', p: 'Every animal lives here, wherever in the estate you set it free.' },
        ],
      },
    },
  ],
  more: [
    ['How do I get a home?', '/encyclopedia/how/get-a-home/'],
    ['How do I get a treehouse?', '/encyclopedia/how/get-a-treehouse/'],
    ['What it costs to buy, widen and expand a home', '/encyclopedia/how/home-costs/'],
    ['What each Tower floor costs', '/encyclopedia/how/tower-costs/'],
    ['Who may come in, stairs and the elevator', '../homes-and-doors/'],
  ],
};

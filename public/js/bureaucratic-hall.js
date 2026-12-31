/**
 * The Bureaucratic Hall: the room, and the bureaucrats' greeting, waiting
 * area, Please Wait and help, shared by every hall (features/bureaucratic-halls-feature.js),
 * Legalize It's application in Gregarious Grange's hall too (game.js legalizeHallScript),
 * so there is one flow.
 *
 * Source (glitch-GameServerJS, CC0):
 * - locations/location.js 1076-1094 hitbox bureaucratic_hall_entered: unless
 *   already started, the nearest free bureaucrat greets you (greetPlayer).
 * - items/npc_bureaucrat.js greeting_onEnter/onMsg 386-465: it walks to
 *   max(pc.x + 100, 384), says "<b>name</b>! We will be with you as soon as
 *   possible. Now please go and wait." (OK); the answer (or closing it) flags
 *   you as waiting and prompts "Please move into the waiting area to your
 *   right." when pc.x < -220, else "... to your left.", then it walks back.
 * - location.js 1096-1138 hitbox waiting_area, only while flagged waiting:
 *   the prompt goes; with the Card-Carrying Qualification badge and no
 *   Bureaucratic Arts I, a 10 s prompt and a bureaucrat helps at once;
 *   otherwise buffs_apply('please_wait'). The flag is cleared either way.
 * - items/catalog_buffs.js 1644-1665 please_wait: 10 s, "Do not move: just
 *   wait."; when it runs out (10 s after it started) the nearest free
 *   bureaucrat helps you (helpPlayer).
 * - players/player.js 1834, 1886-1904: any message but chat, buff ticks,
 *   conversation and prompt choices (and a move_xy that moved) removes the
 *   buff and prompts "You can't do anything while waiting. Just wait!"
 *   (timeout 3, OK); the prompt's callback (players/inc_prompts.js 282-287
 *   prompts_buff_callback) applies the buff again, so the wait starts over.
 * - npc_bureaucrat.js helping_onEnter/onMsg 467-711: the helper walks to
 *   min(450, max(pc.x + 100, one of -205/-105/-5/95)), stopping once it is
 *   within 150 px right of you (and left of 450). At step 1 it calls you
 *   (responses.helping_ready) and reminds you every 8 s (helping_reminder)
 *   until you talk to it; a card holder without Bureaucratic Arts is sent
 *   away. Talk to (verbs.talk_to 182-216, only while it helps you): the
 *   getItems list (store 17) and Nevermind. An item: purchasing_step1 names
 *   another free bureaucrat (getRandomBureaucrat, the first free one); OK and
 *   that one comes over and asks purchasing_step2 (YES), then a random
 *   question (getRandomQuestion); any answer has a 40% chance of a further
 *   transfer (purchasing_step3), else purchasing_confirm: Pay N / Nevermind.
 *   Paying gives the item and showEndPrompt ("Thank you for your business.
 *   To conduct another transaction, you must exit and re-enter the Hall.");
 *   so does Nevermind or closing the conversation.
 * - location.js 810-819: leaving the hall clears all of it and the buff.
 * - npc_bureaucrat.js idle_onMsg 733-745: an idle bureaucrat in a hall has a
 *   25% chance each interval of strolling to x 500-1060 at 20-40 px/s, else
 *   it may turn round; the next interval is 1-10 s away.
 * - npc_bureaucrat.js walks at npc_walk_speed 60 when greeting or helping
 *   (returnToStart's 75 is overwritten by the next pathing start, 60).
 *
 * The room (ours, from Tiny Speck's art): the hall's location XML is not in
 * the locations dump, but its bundle bldg_int_bhall.swf is, with the whole
 * backdrop bureaucratic_hall_bg (stage 2212 x 700): a desk room on the left,
 * the waiting wall with six orange chairs (and one tipped over), and the
 * counter opening on the right. It is drawn 1:1 with the hall's x centred on
 * the backdrop (stage x = hall x + 1106), which puts the source's numbers
 * where the art expects them: the door arrival (-857) in the desk room, the
 * -220 left/right line among the chairs, the greeting point (384) and the
 * helpers' limit (450) just left of the counter, and the bureaucrats' stroll
 * (500-1060) behind it. The floor is the source's path height, y -128, at
 * 700 - 128 = 572. The two hitboxes are lost: ours are the desk room (you
 * are greeted on arrival) and the stretch of floor in front of the chairs.
 * No placement of the signs survives either: they hang where the 2012
 * footage shows them (#734, HALL_DECOS).
 *
 * Sitting (ours, I1373, Austin 2026-12-31: Glitch had the chairs and no way to
 * sit): the seven upright chairs are seats (HALL_SEATS). Walking over to one to
 * sit, sitting down, turning round and staying seated are all part of the wait;
 * getting up starts it over, as any step does. Whoever is still seated when a
 * bureaucrat comes for them gets up first (standUp), so nobody is called or
 * served sitting down.
 */
import { sentenceLabel } from './pc-label.js?v=d54da634';
import { STEWARD_FORM, STEWARD_STORE_ROW, STEWARD_TEXT, stewardFormOffered } from './stewards-qualification.js?v=235b4e02';

export const BUREAUCRAT_CLASS = 'npc_bureaucrat';
export const PLEASE_WAIT_BUFF = 'please_wait';
export const PLEASE_WAIT_MS = 10_000; // catalog_buffs.js please_wait duration 10
export const REMINDER_MS = 8_000; // helping_reminder every 8000 ms
export const HANDOFF_CHANCE = 0.4; // is_chance(0.4) after the random question
export const WALK_SPEED = 60; // npc_walk_speed while greeting / helping
export const TALK_VERB = 'talk_to';

/** Backdrop stage size and the hall's x origin on it (see the header). */
export const HALL = Object.freeze({ width: 2212, height: 700, ground: 572, originX: 1106 });
/** A source hall x on the backdrop. */
export const hallX = (sourceX) => Math.round(Number(sourceX) + HALL.originX);

export const HALL_LAYOUT = Object.freeze({
  /** Door connect arrival (-857, -153) from the street doors (door.connect, hub 69). */
  arrival: Object.freeze({ x: hallX(-857), y: HALL.height - 153 }),
  /** The glass doors on the desk room's side wall (ours). */
  exitX: 72,
  /**
   * #1700 (R89): one-way room end walls keeping the avatar inside the hall instead of clipping
   * into the angled left exit doorframe (door spans x 6.5..137.5) or off the right screen edge.
   */
  walkLeft: 132,
  walkRight: HALL.width - 32,
  /** bureaucratic_hall_entered (ours): the desk room, left of the partition at x 625. */
  enteredBox: Object.freeze([0, 625]),
  /**
   * waiting_area (ours): the floor in front of the chairs, from the tipped one (backdrop x 647)
   * to the right edge of the last of the eight (#734: HALL_EXTRA_CHAIRS ends at 1451), so the
   * Please Wait stand in front of it (1382) is inside too.
   */
  waitingArea: Object.freeze([647, 1451]),
  /** npc_bureaucrat.js 433: left of -220 you are sent right, else left. */
  waitingLine: hallX(-220),
  /** greeting_onEnter: max(pc.x + 100, 384). */
  greetMin: hallX(384),
  /** helping_onEnter: min(450, ...); pathing_check stops left of 450. */
  helpMax: hallX(450),
  helpPoints: Object.freeze([-205, -105, -5, 95].map(hallX)),
  /** idle_onMsg: randInt(500, 1060). */
  stroll: Object.freeze([hallX(500), hallX(1060)]),
  /** The counter's left end (ours, just right of the helpers' limit). */
  counterLeft: hallX(454),
  /** Where the four bureaucrats start, behind the counter (ours, inside the stroll). */
  clerkHomes: Object.freeze([1640, 1810, 1980, 2150]),
  /** Behind the counter the bureaucrats stand a little further back (ours). */
  clerkBackY: 538,
});

/**
 * G1232 (#645): the office behind the counter (a filing cabinet, a grey cubicle with a lizard
 * bureaucrat at a computer playing a farm game, two more cabinets, and grey partitions on to the
 * right wall), from Tiny Speck's own decos (CC0). The halls' XML is lost. W260: every piece stands
 * where a whole-room snap of a hall shows it (Eleven snaps, Bureaucratic Hall, 2210 x 700, the
 * stage's own size), fitted to the pixel; before, the cubicle was set out by the Institute of Ocular
 * Testing's (GNV1T7PCUM53T25.xml, which reuses the hall's set) a hundred pixels to the right, with
 * no partitions. The computer's screen plays the deco's own timeline (bureaucrat_farmgame,
 * js/deco-anim.js), a new picture of the farm every few seconds. The counter and the bureaucrats
 * stand in front of it all (game.js drawHallOffice draws it into the backdrop's layer).
 */
export const HALL_OFFICE = Object.freeze({
  floor: 509,
  /**
   * [deco, x, y offset from the floor, px cut off its top], back to front (the Institute's z order).
   * The last partitions are plain panels in the snap; that deco is lost, so they are the right
   * wall's panel, the same to the pixel, without the fin at its top left corner.
   */
  pieces: Object.freeze([
    ['cubicle_cabinet_stack', 1538, 0],
    ['cubicle_desk', 1684, 8],
    ['cubicle_wall_left', 1796.5, 21],
    ['cubicle_cabinet_stack', 1851.5, 0],
    ['cubicle_cabinet_stack', 1941.5, 0],
    ['bureaucrat_farmgame', 1686, 12],
    ['cubicle_wall_right', 1623, 22],
    ['cubicle_wall_right', 2042, 18],
    ['cubicle_wall_right', 2099, 18, 5.5],
    ['cubicle_wall_right', 2156, 18, 5.5],
    ['cubicle_wall_right', 2213, 18, 5.5],
  ]),
  /**
   * Ours: the partitions carry on over the strip a wide screen shows past the room's right end, where the
   * wall and floor are drawn on (game.js buildSceneEdgeMirror); the row starts again from the last one inside.
   */
  pastEnd: Object.freeze(Array.from({ length: 20 }, (_, i) => 2213 + 57 * i).map((x) => Object.freeze(['cubicle_wall_right', x, 18, 5.5]))),
});

/**
 * #734 (Austin 2026-11-27): the waiting wall's last two chairs. The 2012 footage shows eight
 * chairs (the tipped one, two, three, and two by the counter's dividing wall); the backdrop paints
 * the first six. These two are the rightmost painted chair's own paths copied twice
 * (tools/bureaucratic-hall/build-chairs.mjs), set after the row of three with the footage's gap
 * (a little under the gap between the two and the three) and the row's own spacing (87).
 * x, y, w, h: the SVG's box on the stage; dx: each copy's offset from the painted chair.
 */
export const HALL_EXTRA_CHAIRS = Object.freeze({
  url: 'assets/sprites/bureaucratic-hall/waiting-chairs-right.svg',
  /** The chairs bureaucratic_hall_bg paints: the tipped one, the two and the three. */
  painted: 6,
  dx: Object.freeze([126, 213]),
  x: 1272,
  y: 407,
  w: 179,
  h: 101,
});

/**
 * I1373 (ours): the seven upright chairs to sit on, as seats painted into a scene's art (js/deco-seats.js paintedDeco):
 * the five the backdrop paints upright, then the two of HALL_EXTRA_CHAIRS. The tipped one is left as it lies. x: the
 * chair's middle; y: the middle of its seat; b: its feet; back: up to the top of its back. Drawn front on, so a sitter
 * keeps the way they face.
 */
export const HALL_SEATS = Object.freeze([793, 884, 1020, 1106, 1194, ...HALL_EXTRA_CHAIRS.dx.map((dx) => 1194 + dx)]
  .map((x) => Object.freeze({ kind: 'chair', label: 'Waiting room chair', x, y: 472, w: 74, b: 504, back: 64 })));

/**
 * #734 (Austin 2026-11-27): where the hall's decos hang, read off the 2012 footage of the
 * Gregarious Grange hall (the player's screenshots in report #734, video wo0iNJ0PPS4) against the
 * backdrop's own walls and chairs. The hall's location XML is lost, so each spot is a reading,
 * not a number from Tiny Speck. [deco, x, y, anchor x, anchor y, scale], back to front; the decos
 * ship at 2x, so scale 0.5 is their stage size.
 * - bureaucratic_hall_light_ray_1: the light at the front of the desk room, on the wall over the
 *   pen table, so the Department lettering is lit.
 * - bureaucratic_hall_sign_1: the Department of Administrative Affairs lettering over the pen
 *   table, between the glass doors and the corner pillar.
 * - bureaucratic_hall_light_1: the ceiling light, at the ceiling's back edge (the footage's view
 *   never shows it, so it sits as high as the ceiling goes).
 * - sign_waiting_area: left of the pictogram, over the third chair from the left.
 * - bureaucratic_hall_waitingroom_1: the sitting pictogram, centred in the gap between the two
 *   chairs and the three (chair centres 884 and 1020).
 * - bureaucratic_hall_tv_1: in the waiting room's corner, hung over the pillar's edge, its top
 *   level with the pillar's top (y 108).
 * - bureaucratic_hall_sign_wait_1: the Please Wait stand in front of the rightmost chair, by the
 *   counter, standing behind the walk line like the chairs.
 */
export const HALL_DECOS = Object.freeze([
  Object.freeze(['bureaucratic_hall_light_ray_1', 390, 96, 0.5, 0, 0.5]),
  Object.freeze(['bureaucratic_hall_sign_1', 390, 313, 0.5, 0.5, 0.5]),
  Object.freeze(['bureaucratic_hall_light_1', 1055, 76, 0.5, 0, 0.5]),
  Object.freeze(['sign_waiting_area', 850, 308, 0.5, 0.5, 0.5]),
  Object.freeze(['bureaucratic_hall_waitingroom_1', 952, 308, 0.5, 0.5, 0.5]),
  Object.freeze(['bureaucratic_hall_tv_1', 733, 108, 0.5, 0, 0.5]),
  Object.freeze(['bureaucratic_hall_sign_wait_1', 1382, 532, 0.5, 1, 0.5]),
]);

/** #734: the glass doors' foot, on the desk room's floor where it meets the side wall (bottom centre). */
export const HALL_EXIT_DOOR_Y = 610;

/**
 * #1700 (R89): one-way room boundary walls for every Bureaucratic Hall (Wall.as pc_perm: 1 blocks
 * walking left, -1 blocks walking right), matching #1696 so anyone saved past them can walk back in.
 */
export const HALL_BARRIERS = Object.freeze([
  Object.freeze({ id: 'wall_bhall_left', x: HALL_LAYOUT.walkLeft, y: 0, h: HALL.height, pc_perm: 1, why: 'Bureaucratic Hall left exit door wall (#1700).' }),
  Object.freeze({ id: 'wall_bhall_right', x: HALL_LAYOUT.walkRight, y: 0, h: HALL.height, pc_perm: -1, why: 'Bureaucratic Hall right wall (#1700).' }),
]);

/** items/npc_bureaucrat.js getLabel: titles and names (instances without a label prop). */
export const BUREAUCRAT_TITLES = Object.freeze(['Prefect', 'Chamberlain', 'Deputy', 'Secretary', 'Assistant', 'Associate', 'Representative', 'Magister', 'Manager', 'Director', 'Overseer', 'Administrator', 'Probost']);
export const BUREAUCRAT_NAMES = Object.freeze(['Smithe', 'Wigglesbottom', 'Apfer', 'Naraiwaddleappali', 'Snifflenose', 'Sharpburger', 'Tummyford', 'Piksnixson', 'Nuter', 'Innifekki', 'Candnot', 'Chucklesmouth', 'Earwick']);

export const HALL_TEXT = Object.freeze({
  greeting: (label) => `<b>${sentenceLabel(label)}</b>! We will be with you as soon as possible. Now please go and wait.`,
  waitRight: 'Please move into the waiting area to your right.',
  waitLeft: 'Please move into the waiting area to your left.',
  cardNoSkill: 'You have not learned any of Bureaucratic Arts and already have a Card-Carrying Qualification: the Bureaucrats have nothing for you.',
  justWait: "You can't do anything while waiting. Just wait!",
  goAway: (label) => `Go away, <b>${label}</b>, we don't have time to waste on people who have not learned any Bureaucratic Arts.`,
  approach: 'Please approach the counter for assistance.',
  talkTooltip: 'Attempt what is likely to be a maddening conversation',
  itemsIntro: 'The following items are available to you:',
  noOne: 'Hmmm. It seems no one is able to help you with this. Please come back another time.',
  lips: "Hmmm. I see your lips moving, but I don't understand the words. Maybe come back another time?",
  broke: "Oops, you don't have enough for that. Come back when you do.",
  noRoom: "Oops, you don't have enough space in your inventory. Come back when you do.",
  endPrompt: 'Thank you for your business. To conduct another transaction, you must exit and re-enter the Hall.',
});

/** items/npc_bureaucrat.js var responses (word for word). */
export const HALL_RESPONSES = Object.freeze({
  helping_ready: Object.freeze([
    '{pc_label}! Your turn!',
    '{pc_label}! You’re up!',
    'NEXT, {pc_label}!',
    '{pc_label}! Come forward!',
    '{pc_label}! Step up',
    'Ready for you now, {pc_label}!',
    'Attention, {pc_label}! When you’re ready?',
    'Who’s Next? {pc_label}? Is {pc_label} here?',
    '{pc_label}! Ready for you now!',
  ]),
  helping_reminder: Object.freeze([
    '{pc_label}! It is now your turn. Come speak to me, or you will lose your turn.',
    '{pc_label}! Either come to the counter, or go to the back of the line.',
    'I haven’t got all day, {pc_label}! You can take your turn, or someone else can take theirs.',
    'Did you want something, {pc_label}? Now is your chance. Use it or lose it.',
    '{pc_label}! Come and speak to me now, if you please. Time is currants, {pc_label}!',
    '{pc_label}! Do you want to be seen today or not, {pc_label}? Come speak to me if you do.',
    'Time’s a’wasting, {pc_label}! Come speak to me or lose your place in line.',
    '{pc_label}! If you want your documentation, you need to come speak to me.',
    'Did you hear me, {pc_label}? Come take your turn, or lose your turn. Your choice.',
  ]),
  purchasing_confirm: Object.freeze([
    'Very well. The fee is {item_cost}. We only accept cash.',
    'Acceptable. The fee is {item_cost}. Cash up front, please.',
    'That will do. Your fee is {item_cost}. Cash only.',
    'Excellent. The bureau charges {item_cost}. Cash only, I’m afraid.',
    'Very well. In that case, the fee is {item_cost}, and we only take cash.',
    'I’ll take that. The fee is {item_cost}, and I’ll take that, as well. In cash.',
  ]),
  purchasing_step1: Object.freeze([
    '{pc_label}, as I understand, you are requesting {item_label}. You will have to speak to {bureaucrat_name} about that. Please wait a moment.',
    'I understand you’re hoping to attain {item_label}, {pc_label}. That’s a matter for {bureaucrat_name}. Let me find out if they’re in the office this week.',
    'So you’re requesting {item_label} are you, {pc_label}? {bureaucrat_name} is the official you need to speak to. Please bear with me a moment.',
    '{pc_label}, your request for {item_label} will have to be passed along to the correct department. Please wait while I ascertain the availability of – {bureaucrat_name}.',
    '{pc_label}? If you are seeking {item_label}, you must speak to {bureaucrat_name}. Please wait while I see if they’re taking appointments today.',
    'You wish to be granted {item_label} I understand, {pc_label}. That is a decision for {bureaucrat_name}, if they’re in today. Bear with me please…',
  ]),
  purchasing_step2: Object.freeze([
    'Let’s see here… You are interested in obtaining {item_label}, correct?',
    'I understand you’re here to procure yourself {item_label}, is that right?',
    'What’s this, then? You’re hoping to acquire {item_label}, correct?',
    'I’m led to believe you’re interested in receiving {item_label}, is that correct?',
    'What do we have here, then?… I see. So, it’s {item_label} you’re after, is it?',
    'Right then, let’s see… You’re here hoping to procure {item_label}, are you?',
  ]),
  purchasing_step3: Object.freeze([
    'I see. Perhaps you’d better talk to {bureaucrat_name} about this.',
    'Interesting. Perhaps you’d better talk to {bureaucrat_name} about this.',
    'Ah. In that case, you’ll need to speak with {bureaucrat_name}, this is outside my remit now.',
    'I see. It seems you’d be better off speaking to {bureaucrat_name} about this after all.',
    'Right. In that case, I think you’d better go speak to {bureaucrat_name} on this matter.',
    'Interesting. I believe the department you’re looking for is that of {bureaucrat_name}. Good day.',
  ]),
});

const q = (txt, options) => Object.freeze({ txt, options: Object.freeze(options) });
/** npc_bureaucrat.js getRandomQuestion (word for word, in order). */
export const HALL_QUESTIONS = Object.freeze([
  q('I may be able to help you with that. But first, favorite colour?', ['Blue', 'Other']),
  q('That should be possible. But first, quick question: which number is better?', ['631', '11']),
  q('I may be able to help you with that. But first, which cloud is better?', ['Cirrus', 'Cumulonimbus']),
  q('I should think so, but first: Which is the superior number?', ['81', '19']),
  q('It sounds like the kind of thing I should be able to help with. First: Sandals or Flip-Flops?', ['Sandals', 'Flip-Flops']),
  q('I may be able to help. One question, though. Given the choice: Bowl or Plate?', ['Bowl', 'Plate']),
  q('I should be able to help with that. But first, favorite noise?', ['Duck', 'Not a Duck']),
  q('I may be able to help. Quick question first, though. Is it ever too late?', ['Yes', 'No']),
  q('I imagine we can help. One question first. Which came first?', ['The Chicken', 'The Grain']),
  q('I don’t see why not. But first, answer me this: Who let the dogs out?', ['A man called Graham', 'Someone else']),
  q('I may be able to sort that out for you. First: favorite colour?', ['Orange', 'Other']),
  q('I should think it possible. Before we sign off, quick question: Which is superior?', ['An apple', 'An orange']),
  q('It sounds I should be able to sign this off. First: Which is better?', ['Wool', 'Geometry']),
  q('I should be able to help you. First, however, answer me this. What time is love?', ['2pm', 'Before lunch']),
  q('Shouldn’t be a problem. Quick question first: Which colour is better?', ['Red', 'Taupe']),
  q('I may be able to assist you on this. But first, I have to ask you: which is optimal?', ['Hats', 'Salmon']),
  q('Sounds reasonable. Before we proceed, I must ask, which shelf-height do you prefer?', ['High shelves', 'Ankle-height shelves']),
  q('I don’t see why not. But first, one question. What’s my square root?', ['67?', 'I prefer not to say']),
  q('I may be able to help you out with this. First though, quick question. Which do you prefer?', ['Sailing', 'Ketchup']),
  q('That should be possible. First, however, can you just tell me your preferred shape?', ['Dodecahedron', 'Other']),
  q('I imagine I should be able to sign this off. Quick question though: which is the superior letter?', ['P', 'F']),
  q('I may be able to help you out. But first, which is better?', ['Laughter', 'Pants']),
  q('I think I can help you with this. One question first… Please choose between the following:', ['Daddy', 'Chips']),
  q('Sounds all in order. Answer me this first, please: What is the eminent shape?', ['Circle', 'Rectangle']),
  q('I may be able to help you with that. But first, please choose between the following:', ['Pirates', 'Ninjas']),
  q('That should be possible. Before we proceed, which number is preferable?', ['Six', 'Ninety-four']),
  q('I can’t see why not. One last thing before we proceed: which is the greater?', ['Antelopes', 'Capitalism']),
  q('It sounds like I may be able to help, but first, one more quick question:', ['Scrambled', 'Fried']),
  q('I should be able to help with that. First, however, one question:', ['Innie?', 'Outie?']),
  q('That might be within my jurisdiction. One final thing, which do you prefer?', ['Egg', 'Jasmine']),
  q('Sounds like something we can help with. Before that: your favourite shape?', ['Triangle', 'Dodecahedron']),
  q('I might be able to help with that. Before we proceed: which is superior?', ['Shelving', 'Polenta']),
  q('I may be prepared to sign this off. First, though: your favorite color?', ['Yellow', 'Black']),
  q('I should be able to rubber stamp this. Before that, though, your favorite color?', ['Purple', 'Not Purple']),
  q('This shouldn’t be a problem. One last question. Your favorite color?', ['Beige', 'Other']),
  q('I don’t see any issue with your application. But first, which do you prefer?', ['Velcro', 'Glory']),
  q('I may be able to deal with this. Final question, though, which number is better?', ['13', '44278']),
  q('It should be possible to sign this off. But one quick check, do you prefer:', ['Hairy hats', 'Other hats']),
  q('I may be able to do this for you. One quick question, though: which is better?', ['Logic', 'Swimming']),
  q('I might be able to help. One last thing: which is your preferred destination?', ['Ski Slopes', 'Cowboy Ranch']),
  q('I might be able to help with that. First though, which is superior?', ['Fast bus', 'Slow speedboat']),
  q('I may be able to help with that. One final question. Do you consider honey a dairy product?', ['Yes', 'No']),
  q('Shouldn’t be too much of a problem. Quick question first. Do you prefer:', ['Frozen bananas', 'A cornballer']),
  q('I should be able to help. But one final question before we do: Which is better?', ['Feathers', 'Gratitude']),
  q('Can’t see any issue with your application. One last thing. Your favourite fruit?', ['Lemon', 'Other']),
  q('I should be able to help. One last question: if bacon is wrong, do you want to be right?', ['No', 'The hypothesis is invalid']),
  q('I may be able to deal with this. Quick question, though. Does Sandy Claws exist?', ['Yes', 'No', 'Who?']),
  q('I can probably deal with your application. One final question, which is optimal?', ['Cake', 'Death']),
  q('I might be able to sign this off. One thing: Your favorite fruit?', ['Apples', 'Tomatoes']),
]);

/** Message types that leave Please Wait alone (players/player.js 1834 please_wait_ok_types). */
export const PLEASE_WAIT_OK = Object.freeze(['party_chat', 'groups_chat', 'local_chat', 'buff_tick', 'conversation_choice', 'buff_start', 'prompt_choice']);

/** catalog_stores.js store 17, in store order: class, label (name_single), cost. */
export const HALL_STORE = Object.freeze([
  Object.freeze({ classTsid: 'card_carrying_qualification', label: 'Card-Carrying Qualification', cost: 50 }),
  Object.freeze({ classTsid: 'your_papers', label: 'Your Papers', cost: 100 }),
  Object.freeze({ classTsid: 'general_building_permit', label: 'General Building Permit', cost: 500 }),
]);

/**
 * npc_bureaucrat.js getItems: what the bureaucrats will deal in with you. Glitch dropped the card
 * once you held its badge; ours sells it to badge holders too (G1180, as js/bureaucracy.js
 * clerkOffers), for street projects that ask for Card-Carrying Qualifications.
 */
export function hallItems(learned = [], achievements = []) {
  const out = HALL_STORE.filter((it) => {
    if (it.classTsid !== 'card_carrying_qualification' && !learned.includes('bureaucraticarts_1')) return false;
    if (it.classTsid === 'general_building_permit' && !learned.includes('bureaucraticarts_2')) return false;
    return true;
  });
  // Ours (js/stewards-qualification.js): the Steward's Qualification, after the store's own, for a card
  // holder with Nudgery II and no Steward's badge yet; it asks its short form in place of the question.
  if (stewardFormOffered(learned, achievements)) out.push(STEWARD_STORE_ROW);
  return out;
}

/** Fill a response's tokens. step1/step2 say "a <b>X</b>" unless the label starts "Your"; confirm says "<b>X</b>". */
export function fillHallText(text, { pcLabel = '', item = null, bureaucrat = '', article = false } = {}) {
  let out = String(text || '');
  if (item) {
    const label = `<b>${item.label}</b>`;
    out = out.replace(/{item_label}/g, article && item.label.substring(0, 4) !== 'Your' ? `a ${label}` : label);
    out = out.replace(/{item_cost}/g, `<b>${item.cost}</b>`);
  }
  if (bureaucrat) out = out.replace(/{bureaucrat_name}/g, `<b>${bureaucrat}</b>`);
  // Solo's "friend" starting a sentence is "Friend" (js/pc-label.js sentenceLabel).
  return out.replace(/(^|[.!?]\s+){pc_label}/g, (m, lead) => lead + sentenceLabel(pcLabel)).replace(/{pc_label}/g, pcLabel);
}

/**
 * Which way the greeting's prompt sends you. npc_bureaucrat.js 433-438 split at the -220 line, which
 * fell inside Glitch's waiting area; ours (#734) points at the area itself from either side of it,
 * and keeps the source's line only inside it (where the area takes you at once anyway).
 */
export function waitPromptFor(playerX) {
  const x = Number(playerX);
  const [l, r] = HALL_LAYOUT.waitingArea;
  if (x < l) return HALL_TEXT.waitRight;
  if (x > r) return HALL_TEXT.waitLeft;
  return x < HALL_LAYOUT.waitingLine ? HALL_TEXT.waitRight : HALL_TEXT.waitLeft;
}

export const inWaitingArea = (x) => x >= HALL_LAYOUT.waitingArea[0] && x <= HALL_LAYOUT.waitingArea[1];
export const inEnteredBox = (x) => x >= HALL_LAYOUT.enteredBox[0] && x <= HALL_LAYOUT.enteredBox[1];

/** Behind the counter a bureaucrat stands at the back line; out on the floor, at the floor (ours). */
export function clerkYAt(x) {
  const edge = HALL_LAYOUT.counterLeft;
  const t = Math.max(0, Math.min(1, (x - (edge - 60)) / 60));
  return Math.round(HALL.ground + (HALL_LAYOUT.clerkBackY - HALL.ground) * t);
}
export const clerkBehindCounter = (x) => x > HALL_LAYOUT.counterLeft - 30;

const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
const randInt = (a, b, rng) => a + Math.floor(rng() * (b - a + 1));

/**
 * One hall visit. `host` draws and asks (see features/bureaucratic-halls-feature.js
 * hallHost); `script` (Legalize It) may fix the random picks and hear each step:
 *   pick(kind, list) -> index; question() -> index into HALL_QUESTIONS;
 *   handoff() -> bool; helperFor(reason) -> clerk index; onHelp(i, step);
 *   onTalk(i); onItem(classTsid); onAnswer(index); onPurchase(item) -> result | null;
 *   onEnd(bought) (also when multiplayer takes your turn); onLeave() (out of the hall, called
 *   by features/bureaucratic-halls-feature.js).
 * host: now(), player() {x, y}, pcLabel(), clerkCount, clerkLabel(i), drawClerk(i, pose),
 *   say(i, text), converse(i, { text, choices }) -> Promise<value|null>,
 *   prompt({ text, timeout, timeoutValue, onChoice }) -> uid, removePrompt(uid),
 *   applyBuff(), removeBuff(), acting(), learned(), achievements(), currants(),
 *   buy(item) -> 'ok' | 'broke' | 'room', activity(text), setData(key, value), rng(),
 *   busyWith(i, name) (optional: a bureaucrat busy with another player, multiplayer).
 * `shared` (multiplayer, features/bureaucratic-halls-feature.js over js/halls-mp.js): the
 *   hall's bureaucrats are the realtime server's (halls.go). It decides who greets, helps
 *   or is named next: ask(kind, x) -> Promise<index | -1> (greet and help may wait in the
 *   hall's line), as(i, kind), pose(i, pose), touch(i), done(i, x) (back at its place),
 *   view(i, now) -> { x, dir, anim } | null, row(i) -> the server's row.
 *   Bureaucrats that are not yours are drawn where the server says.
 */
export function createHallFlow(host, { script = null, start = null, shared = null } = {}) {
  const rng = () => (typeof host.rng === 'function' ? host.rng() : Math.random());
  const now = () => host.now();
  const L = HALL_LAYOUT;
  const clerks = [];
  for (let i = 0; i < host.clerkCount; i++) {
    const x = L.clerkHomes[i % L.clerkHomes.length];
    clerks.push({ i, x, dir: 'left', state: 'idle', anim: 'idle', target: null, speed: 0, nextAt: now() + 1000, home: null, willHelp: false, talkUntil: 0 });
  }
  const v = {
    started: false, // pc['!bureaucracy_started']
    waiting: false, // pc['!bureaucracy_waiting']
    waitPrompt: '', // pc['!bureaucracy_waiting_prompt']
    waitText: '', // #734: which way that prompt points
    step: 0, // pc['!bureaucracy_step']
    item: null, // pc['!bureaucracy_item']
    form: null, // ours: the Steward's form's answers (js/stewards-qualification.js)
    formDone: false,
    helperIndex: -1, // pc['!bureaucracy_helper']
    greeter: -1,
    helping: -1, // the bureaucrat in its helping state for you
    helpingStarted: false,
    buffAt: 0, // please_wait args.start
    buffOn: false,
    lastPos: null,
    refusals: 0,
    refusing: false,
    conversing: false,
    done: false,
    ended: false,
    phase: 'arrived',
    last: '',
    lost: false, // multiplayer: the server took your turn (halls.go turn)
  };
  /** Multiplayer: the bureaucrats the server says are yours. */
  const mine = new Set();
  if (start === 'done') {
    v.started = true;
    v.done = true;
    v.phase = 'done';
  }

  const label = (i) => host.clerkLabel(i);
  const pcLabel = () => host.pcLabel();
  const isBusy = (c) => c.state !== 'idle' || c.willHelp;
  const respond = (kind, extra = {}) => {
    const list = HALL_RESPONSES[kind];
    const idx = script?.pick ? script.pick(kind, list) : null;
    const text = Number.isInteger(idx) ? list[idx] : pick(list, rng);
    return fillHallText(text, { pcLabel: pcLabel(), ...extra });
  };
  const publish = () => {
    host.setData?.('hallFlow', v.phase);
    host.setData?.('hallStep', String(v.step));
    host.setData?.('hallHelper', String(v.helping));
    host.setData?.('hallBuff', v.buffOn ? '1' : '0');
    host.setData?.('hallRefusals', String(v.refusals));
    host.setData?.('hallLast', v.last);
    host.setData?.('hallClerks', clerks.map((c) => `${c.state[0]}${Math.round(c.x)}`).join(','));
  };
  const setPhase = (phase, last = '') => {
    v.phase = phase;
    if (last) v.last = last;
    if (shared) for (const i of mine) shared.touch(i);
    publish();
  };

  /**
   * A bureaucrat for you: the nearest free one (greet, help) or the first free one (will).
   * Multiplayer asks the server, which may put you in the line first.
   */
  async function claim(kind) {
    if (!shared) return kind === 'will' ? firstFree() : nearestFree(kind);
    const i = await shared.ask(kind, host.player().x);
    if (v.ended || v.lost || !Number.isInteger(i) || i < 0 || !clerks[i]) return null;
    const c = clerks[i];
    mine.add(i);
    const at = shared.view(i, now());
    if (at) {
      c.x = at.x;
      c.dir = at.dir;
    }
    c.target = null;
    c.state = 'idle';
    c.phase = '';
    return c;
  }
  /** Multiplayer: yours no longer (back at its place, or a promise not needed). */
  function letGo(c) {
    if (!shared || !mine.has(c.i)) return;
    mine.delete(c.i);
    shared.done(c.i, c.x);
  }
  /** The nearest free bureaucrat comes to help (Please Wait over, or a card holder with no Arts). */
  function helpNext() {
    if (!shared) {
      const c = nearestFree('help');
      if (c) help(c);
      else setPhase('stuck', 'no-helper');
      return;
    }
    setPhase('asking', 'ask:help');
    claim('help').then((c) => {
      if (c) help(c);
      else if (!v.ended && !v.lost) setPhase('stuck', 'no-helper');
    });
  }

  /** pc.findCloseStack(is_bureaucrat): the nearest free bureaucrat to you. */
  function nearestFree(reason) {
    if (script?.helperFor) {
      const i = script.helperFor(reason);
      if (Number.isInteger(i) && clerks[i] && !isBusy(clerks[i])) return clerks[i];
    }
    const px = host.player().x;
    let best = null;
    for (const c of clerks) if (!isBusy(c) && (!best || Math.abs(c.x - px) < Math.abs(best.x - px))) best = c;
    return best;
  }
  /** getRandomBureaucrat: the first free one in the room's item order. */
  function firstFree() {
    return clerks.find((c) => !isBusy(c)) || null;
  }

  function walk(c, x, speed = WALK_SPEED, anim = 'walk1') {
    c.target = Math.round(x);
    c.speed = speed;
    c.anim = anim;
  }
  function returnToStart(c) {
    if (!c.home) return;
    c.phase = 'return';
    walk(c, c.home, WALK_SPEED, c.state === 'helping' ? 'walk2' : 'walk1');
  }
  function face(c) {
    c.dir = host.player().x > c.x ? 'right' : 'left';
  }
  function talkAnim(c, ms = 5000) {
    c.anim = 'talk';
    c.talkUntil = now() + ms;
  }

  /** greetPlayer: left_from, then greeting_onEnter's walk. */
  function greet(c) {
    c.home = c.x;
    c.state = 'greeting';
    c.phase = 'go';
    v.greeter = c.i;
    walk(c, Math.max(host.player().x + 100, L.greetMin));
    setPhase('greeting', `greet:${c.i}`);
  }

  async function greetingArrived(c) {
    face(c);
    talkAnim(c, 6000);
    c.phase = 'talk';
    v.conversing = true;
    const answer = await host.converse(c.i, { text: HALL_TEXT.greeting(pcLabel()), choices: [{ label: 'OK', value: 'greeting-ok' }] });
    v.conversing = false;
    if (v.ended || v.lost) return;
    // greeting_onMsg 427-447: OK or closing it flags you as waiting.
    if (answer === 'greeting-ok' || answer === null) {
      v.waiting = true;
      const text = waitPromptFor(host.player().x);
      v.waitText = text;
      v.waitPrompt = host.prompt({ text, choices: [{ label: 'OK', value: 'ok' }] }) || '';
      setPhase('go_wait', text === HALL_TEXT.waitRight ? 'wait:right' : 'wait:left');
    }
    returnToStart(c);
  }

  /** helpPlayer: left_from, then helping_onEnter's walk. */
  function help(c) {
    c.home = c.x;
    c.state = 'helping';
    c.phase = 'go';
    c.willHelp = false;
    v.helping = c.i;
    v.helpingStarted = false;
    const px = host.player().x;
    walk(c, Math.min(L.helpMax, Math.max(px + 100, pick(L.helpPoints, rng))), WALK_SPEED, 'walk2');
    script?.onHelp?.(c.i, v.step);
    setPhase('helped', `help:${c.i}:${v.step}`);
  }

  function endPrompt() {
    host.prompt({ text: HALL_TEXT.endPrompt, choices: [{ label: 'OK', value: 'ok' }], timeout: 10 });
  }

  /** The conversation's 'nevermind' / cancel: step cleared, the helper goes back, the end prompt. */
  function cancel(c, bought = false) {
    v.step = 0;
    v.helping = -1;
    c.willHelp = false;
    // Multiplayer: a bureaucrat promised next and never reached is let go (ours).
    const promised = clerks[v.helperIndex];
    if (shared && promised && promised !== c && promised.willHelp && promised.state === 'idle') {
      promised.willHelp = false;
      letGo(promised);
    }
    returnToStart(c);
    v.done = true;
    endPrompt();
    script?.onEnd?.(bought);
    setPhase('done', bought ? 'bought' : 'nevermind');
  }

  async function ask(c, text, choices) {
    face(c);
    talkAnim(c, 7000);
    v.conversing = true;
    const answer = await host.converse(c.i, { text, choices });
    v.conversing = false;
    return v.ended || v.lost ? undefined : answer;
  }

  async function helpingArrived(c) {
    c.phase = 'talk';
    // I1373: up from the waiting room chair before you are called.
    host.standUp?.();
    face(c);
    if (v.step > 1) {
      // helping_onMsg 504-515: the second bureaucrat asks at once.
      script?.onTalk?.(c.i);
      const text = respond('purchasing_step2', { item: v.item, article: true });
      const answer = await ask(c, text, [{ label: 'YES', value: 'yes' }]);
      if (answer === undefined) return;
      if (answer === 'yes') return question(c);
      return cancel(c);
    }
    // Ours: a card holder the Steward's form is offered to is helped, not sent away (js/stewards-qualification.js).
    if (host.achievements().includes('card_carrying_qualification') && !host.learned().includes('bureaucraticarts_1') && !stewardFormOffered(host.learned(), host.achievements())) {
      const answer = await ask(c, HALL_TEXT.goAway(pcLabel()), [{ label: 'OK', value: 'nevermind' }]);
      if (answer === undefined) return;
      return cancel(c);
    }
    talkAnim(c, 3000);
    host.say(c.i, respond('helping_ready'));
    c.remindAt = now() + REMINDER_MS;
    setPhase('called', `ready:${c.i}`);
  }

  /** Ours (js/stewards-qualification.js): the Steward's short form, once, before the purchase goes on. */
  async function stewardForm(c) {
    setPhase('form', 'form:0');
    const intro = await ask(c, STEWARD_TEXT.formIntro, [{ label: 'OK', value: 'ok' }]);
    if (intro === undefined) return false;
    if (intro !== 'ok') return cancel(c), false;
    for (let k = 0; k < STEWARD_FORM.length; k++) {
      const sec = STEWARD_FORM[k];
      setPhase('form', `form:${k + 1}`);
      const answer = await ask(c, sec.txt, sec.options.map((o, n) => ({ label: o, value: `form-${n}` })));
      if (answer === undefined) return false;
      if (!answer || !String(answer).startsWith('form-')) return cancel(c), false;
      v.form.push(Number(String(answer).slice(5)));
    }
    v.formDone = true;
    return true;
  }

  async function question(c) {
    if (v.item?.form && !v.formDone) {
      // The Steward's form stands in for this bureaucrat's question; a later one asks the usual.
      if (!v.form) v.form = [];
      if (!(await stewardForm(c))) return;
    } else {
      const list = HALL_QUESTIONS;
      const idx = script?.question ? script.question() : Math.floor(rng() * list.length);
      const qn = list[Math.max(0, Math.min(list.length - 1, idx))];
      setPhase('question', `question:${idx}`);
      const answer = await ask(c, qn.txt, qn.options.map((o, k) => ({ label: o, value: `random-${k}` })));
      if (answer === undefined) return;
      if (!answer || !String(answer).startsWith('random-')) return cancel(c);
      script?.onAnswer?.(Number(String(answer).slice(7)));
    }
    const handoff = script?.handoff ? script.handoff() : rng() < HANDOFF_CHANCE;
    if (handoff) {
      const next = await claim('will');
      if (v.ended || v.lost) return;
      let text;
      if (next) {
        next.willHelp = true;
        v.helperIndex = next.i;
        text = respond('purchasing_step3', { bureaucrat: label(next.i) });
      } else text = HALL_TEXT.noOne;
      const ok = await ask(c, text, [{ label: 'OK', value: 'ok' }]);
      if (ok === undefined) return;
      return ok === 'ok' ? passOn(c) : cancel(c);
    }
    const text = respond('purchasing_confirm', { item: v.item });
    setPhase('confirm', 'confirm');
    const pay = await ask(c, text, [
      { label: `Pay ${v.item.cost}`, value: 'purchase' },
      { label: 'Nevermind', value: 'nevermind', cancel: true },
    ]);
    if (pay === undefined) return;
    if (pay !== 'purchase') return cancel(c);
    const result = script?.onPurchase ? script.onPurchase(v.item) : host.buy(v.item);
    if (result === 'ok') return cancel(c, true);
    const sorry = await ask(c, result === 'room' ? HALL_TEXT.noRoom : HALL_TEXT.broke, [{ label: 'OK', value: 'nevermind' }]);
    if (sorry === undefined) return;
    return cancel(c);
  }

  /** choice 'ok' (helping_onMsg 541-552): next step, this one goes back, the named one comes over. */
  function passOn(c) {
    v.step += 1;
    v.helping = -1;
    c.willHelp = false;
    returnToStart(c);
    const next = clerks[v.helperIndex];
    if (next && shared) shared.as(next.i, 'help');
    if (next) help(next);
    else setPhase('stuck', 'no-helper');
  }

  /** verbs.talk_to: enabled only for the bureaucrat helping you, before any step. */
  function talkState(i) {
    const c = clerks[i];
    if (c && !v.step && c.state === 'helping' && v.helping === i && !v.conversing) return { enabled: true, reason: '' };
    return { enabled: false, reason: HALL_TEXT.approach };
  }

  async function talk(i) {
    const c = clerks[i];
    if (!talkState(i).enabled) return false;
    v.helpingStarted = true;
    script?.onTalk?.(i);
    const items = hallItems(host.learned(), host.achievements());
    setPhase('talking', `talk:${i}`);
    const choice = items.length
      ? await ask(c, HALL_TEXT.itemsIntro, [...items.map((it) => ({ label: `${it.label} (${it.cost}c)`, value: it.classTsid })), { label: 'Nevermind', value: 'nevermind', cancel: true }]) // GSJS quote: items/npc_bureaucrat.js 230
      : await ask(c, HALL_TEXT.goAway(pcLabel()), [{ label: 'OK', value: 'nevermind' }]);
    if (choice === undefined) return true;
    const it = items.find((row) => row.classTsid === choice);
    if (!it) {
      cancel(c);
      return true;
    }
    if (!v.step) v.step = 1;
    v.item = it;
    script?.onItem?.(it.classTsid);
    const next = await claim('will');
    if (v.ended || v.lost) return true;
    let text = HALL_TEXT.noOne;
    if (next) {
      next.willHelp = true;
      v.helperIndex = next.i;
      text = respond('purchasing_step1', { item: it, article: true, bureaucrat: label(next.i) });
    }
    setPhase('handoff', `step1:${next ? next.i : -1}`);
    const ok = await ask(c, text, [{ label: 'OK', value: 'ok' }]);
    if (ok === undefined) return true;
    if (ok === 'ok') passOn(c);
    else cancel(c);
    return true;
  }

  function applyWait() {
    host.applyBuff();
    v.buffOn = true;
    v.buffAt = now();
    v.lastPos = null;
    v.refusing = false;
    setPhase('waiting', 'please_wait');
  }

  /** player.js 1886-1904: the buff goes, "Just wait!" (3 s), and its callback starts it again. */
  function interrupt(why) {
    if (!v.buffOn) return false;
    host.removeBuff();
    v.buffOn = false;
    v.refusing = true;
    v.refusals += 1;
    setPhase('refused', `refused:${why}`);
    host.prompt({
      text: HALL_TEXT.justWait,
      choices: [{ label: 'OK', value: 'ok' }],
      timeout: 3,
      timeoutValue: 'ok',
      onChoice: () => !v.ended && applyWait(),
      onTimeout: () => !v.ended && applyWait(),
    });
    return true;
  }

  function stepClerk(c, dtMs) {
    if (c.target == null) return false;
    const d = c.target - c.x;
    const stepPx = (c.speed * dtMs) / 1000;
    c.dir = d > 0 ? 'right' : d < 0 ? 'left' : c.dir;
    if (Math.abs(d) <= stepPx) {
      c.x = c.target;
      c.target = null;
      return true;
    }
    c.x += Math.sign(d) * stepPx;
    // helping pathing_check: stop once within 150 px right of you, left of 450.
    if (c.state === 'helping' && c.phase === 'go' && c.x <= host.player().x + 150 && c.x < L.helpMax) {
      c.target = null;
      return true;
    }
    return false;
  }

  function tickClerk(c, dtMs, t) {
    if (shared && !mine.has(c.i)) {
      // Multiplayer: not yours; the server (or its player) moves it.
      const at = shared.view(c.i, t);
      if (at) {
        c.x = at.x;
        c.dir = at.dir;
        c.anim = at.anim;
      }
      c.state = 'idle';
      c.target = null;
      const row = shared.row(c.i);
      host.busyWith?.(c.i, row && row.by && row.by !== shared.me ? row.who : '');
      host.drawClerk(c.i, { x: c.x, y: clerkYAt(c.x), dir: c.dir, anim: c.anim === 'walk1' || c.anim === 'walk2' || c.anim === 'talk' ? c.anim : 'idle', behind: clerkBehindCounter(c.x) });
      return;
    }
    const arrived = stepClerk(c, dtMs);
    if (arrived) {
      if (c.phase === 'return') {
        // fsm_pop_stack: back to idle.
        c.state = 'idle';
        c.phase = '';
        c.anim = 'idle';
        c.nextAt = t + 1000;
        letGo(c);
      } else if (c.state === 'greeting' && c.phase === 'go') {
        c.anim = 'idle';
        greetingArrived(c);
      } else if (c.state === 'helping' && c.phase === 'go') {
        c.anim = 'idle';
        helpingArrived(c);
      } else if (c.state === 'idle') {
        c.anim = 'idle';
        c.nextAt = t + 1000;
      }
    }
    if (c.anim === 'talk' && c.talkUntil && t >= c.talkUntil) {
      c.anim = 'idle';
      c.talkUntil = 0;
    }
    if (c.state === 'helping' && c.phase === 'talk' && c.remindAt && !v.helpingStarted && t >= c.remindAt) {
      talkAnim(c, 3000);
      host.say(c.i, respond('helping_reminder'));
      c.remindAt = t + REMINDER_MS;
    }
    if (!shared && c.state === 'idle' && c.target == null && t >= c.nextAt) {
      // idle_onMsg interval: a stroll (25%), else maybe turn round.
      if (rng() < 0.25) walk(c, randInt(L.stroll[0], L.stroll[1], rng), randInt(20, 40, rng), 'walk1');
      else {
        if (rng() < 0.1) c.dir = c.dir === 'left' ? 'right' : 'left';
        c.nextAt = t + randInt(1000, 10000, rng);
      }
    }
    const pose = { x: c.x, y: clerkYAt(c.x), dir: c.dir, anim: c.target != null ? c.anim : c.anim === 'talk' ? 'talk' : 'idle', behind: clerkBehindCounter(c.x) };
    if (shared) {
      host.busyWith?.(c.i, '');
      shared.pose(c.i, pose);
    }
    host.drawClerk(c.i, pose);
  }

  return {
    get state() {
      return v;
    },
    clerks,
    talkState,
    talk,
    /** Every frame. */
    tick(dtMs) {
      if (v.ended) return;
      const t = now();
      const p = host.player();
      // I1373: sitting down is no move; getting up is, wherever it leaves you.
      const seated = Boolean(host.seated?.());
      const satDown = seated && !v.seated;
      const gotUp = !seated && v.seated;
      v.seated = seated;
      // bureaucratic_hall_entered.
      if (!v.started && inEnteredBox(p.x)) {
        if (shared) {
          v.started = true;
          claim('greet').then((c) => {
            if (c) greet(c);
          });
        } else {
          const c = nearestFree('greet');
          if (c) {
            v.started = true;
            greet(c);
          }
        }
      }
      // #734 (ours): walk past the area while told to go there and the prompt turns round with you.
      if (v.waiting && v.waitPrompt && !inWaitingArea(p.x)) {
        const text = waitPromptFor(p.x);
        if (text !== v.waitText) {
          host.removePrompt?.(v.waitPrompt);
          v.waitText = text;
          v.waitPrompt = host.prompt({ text, choices: [{ label: 'OK', value: 'ok' }] }) || '';
          setPhase('go_wait', text === HALL_TEXT.waitRight ? 'wait:right' : 'wait:left');
        }
      }
      // waiting_area (only while flagged waiting).
      if (v.waiting && inWaitingArea(p.x)) {
        v.waiting = false;
        if (v.waitPrompt) host.removePrompt?.(v.waitPrompt);
        v.waitPrompt = '';
        // Ours: a card holder the Steward's form is offered to waits as anyone does (js/stewards-qualification.js).
        if (host.achievements().includes('card_carrying_qualification') && !host.learned().includes('bureaucraticarts_1') && !stewardFormOffered(host.learned(), host.achievements())) {
          host.prompt({ text: HALL_TEXT.cardNoSkill, choices: [{ label: 'OK', value: 'ok' }], timeout: 10 });
          if (shared) helpNext();
          else {
            const c = nearestFree('help');
            if (c) help(c);
          }
        } else applyWait();
      }
      if (v.buffOn) {
        const moved = gotUp || (!satDown && !host.goingToSit?.() && v.lastPos && (Math.abs(p.x - v.lastPos.x) > 0.5 || Math.abs(p.y - v.lastPos.y) > 0.5));
        // The avatar's coast after the key comes up is the walk into the area, not a new move.
        if ((t - v.buffAt > 500 || gotUp) && (moved || host.acting?.())) interrupt(moved ? 'move' : 'act');
        else if (t - v.buffAt >= PLEASE_WAIT_MS) {
          // please_wait on_remove after its full 10 s: the nearest free bureaucrat helps.
          host.removeBuff();
          v.buffOn = false;
          helpNext();
        }
        v.lastPos = { x: p.x, y: p.y };
      }
      for (const c of clerks) tickClerk(c, dtMs, t);
      if (t - (v.publishedAt || 0) > 500) {
        v.publishedAt = t;
        publish();
      }
    },
    /** Multiplayer: the bureaucrats the server says are yours. */
    get held() {
      return [...mine];
    },
    /** Multiplayer: every bureaucrat is busy; your place in the hall's line (halls.go hall_wait). */
    inLine(kind, place) {
      if (v.ended || v.lost) return;
      setPhase('line', `line:${kind}:${place}`);
    },
    /**
     * Multiplayer: the server took bureaucrat i from you (your turn ran out, or it let you go
     * while you were away). Its part of the visit ends: you must leave and come back.
     */
    lost(i) {
      if (!mine.has(i)) return false;
      mine.delete(i);
      const c = clerks[i];
      c.target = null;
      c.state = 'idle';
      c.phase = '';
      c.willHelp = false;
      if (v.done || v.ended) return true;
      v.lost = true;
      v.done = true;
      v.helping = -1;
      v.step = 0;
      // The others you held go back to the hall where they stand.
      for (const k of [...mine]) {
        clerks[k].state = 'idle';
        clerks[k].phase = '';
        clerks[k].target = null;
        clerks[k].willHelp = false;
        letGo(clerks[k]);
      }
      // A quest's application (Legalize It) ends with no card, as Nevermind does.
      script?.onEnd?.(false);
      setPhase('done', 'lost');
      return true;
    },
    /** A game event (a verb, a pack use): Please Wait does not allow it. */
    noteAction(kind) {
      if (PLEASE_WAIT_OK.includes(kind)) return false;
      return interrupt(kind || 'act');
    },
    /** location.js 810-819: out of the hall, every flag and the buff go. */
    end() {
      if (v.ended) return;
      v.ended = true;
      mine.clear();
      if (v.waitPrompt) host.removePrompt?.(v.waitPrompt);
      if (v.buffOn) host.removeBuff();
      v.buffOn = false;
      v.waiting = false;
      v.step = 0;
      v.started = false;
      v.phase = 'left';
      publish();
    },
    /** QA: the wait's 10 s are up now. */
    hurryWait() {
      if (v.buffOn) v.buffAt = now() - PLEASE_WAIT_MS;
    },
    /** QA: bureaucrats walking somewhere arrive now. */
    hurryClerks() {
      for (const c of clerks) if (c.target != null) c.x = c.target;
    },
  };
}

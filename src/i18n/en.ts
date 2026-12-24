/** English texts. The same shape as ko.ts (checked by the compiler and by i18n.test.ts). */
import type { Dict } from './ko'
import { META } from './meta'

export const en: Dict = {
  name: META.en.name,

  // ---------------------------------------------------------------- names
  ingredients: {
    bread: { name: 'Bread', short: 'Bread' },
    sauce: { name: 'Sweet sauce', short: 'Sauce' },
    egg: { name: 'Egg mix', short: 'Egg' },
    friedEgg: { name: 'Fried egg', short: 'Fried egg' },
    corn: { name: 'Corn', short: 'Corn' },
    cheese: { name: 'Cheese', short: 'Cheese' },
    ham: { name: 'Ham', short: 'Ham' },
    bacon: { name: 'Bacon', short: 'Bacon' },
    hashbrown: { name: 'Hash brown', short: 'Potato' },
    cabbage: { name: 'Cabbage', short: 'Cabbage' },
  },
  recipes: {
    'ham-cheese-classic': 'Classic Ham & Cheese',
    'fried-egg-morning': 'Fried Egg Morning',
    'bacon-double': 'Double Bacon',
  },
  characters: {
    cheeseCat: 'Cheese Cat',
    strawberryRabbit: 'Strawberry Bunny',
    peachHamster: 'Peach Hamster',
    blueberryPuppy: 'Blueberry Puppy',
    lemonChick: 'Lemon Chick',
    orangeFox: 'Orange Fox',
  },
  views: { top: 'Top view', counter: 'Shop view', board: 'Board view' },

  // ---------------------------------------------------------------- loading and title
  loading: {
    aria: (pct) => `Loading ${pct}%`,
    text: 'Opening the shop…',
  },
  title: {
    tagline: 'Grill it, stack it in order, and serve five customers at a morning toast shop',
    controls: [
      'Tap a bin to pick something up, then tap where it goes',
      "Rub the egg into a square while it's soft",
      'Tap ham, hash browns and bacon to flip them',
    ],
    best: 'My best',
    noBest: 'None yet',
    bestValue: (time, points, rankable) => `${time}, ${points} pts${rankable ? '' : ' (not on leaderboard)'}`,
    ranking: 'Leaderboard',
    start: 'Start',
  },

  // ---------------------------------------------------------------- settings
  settings: {
    title: 'Settings',
    language: 'Language',
    soundOnAria: 'Sound is on. Press to mute',
    soundOffAria: 'Sound is off. Press to unmute',
    soundOff: 'Mute',
    soundOn: 'Unmute',
  },
  dev: { speedAria: 'Timer speed (dev)', speed: 'Speed (dev)' },

  // ---------------------------------------------------------------- order ticket and bottom bar
  ticket: {
    aria: 'Order ticket',
    order: (n, of) => `Order ${n}/${of}`,
    timeLeft: 'Time left in the shift',
    layers: 'Layers, from the bottom up',
    nextAria: (menu) => `Next order: ${menu}`,
    next: 'Next',
    cookEarly: 'Can go on the griddle early',
  },
  tutorial: {
    label: (n, of) => `Guide ${n}/${of}`,
    skip: 'Skip',
    steps: [
      'Tap the bread bin, then tap an empty spot on the griddle',
      'Drag the egg mix onto the griddle to pour it',
      'When the egg turns soft and lumpy, rub it into a square',
      'Put ham on the griddle, then tap it to flip',
      'Tap the golden bread, then tap the board',
      'Stack in ticket order, then Wrap → Serve',
    ],
  },
  held: {
    chip: (what) => `Holding: ${what}`,
    fromGriddle: 'from the griddle',
  },
  actions: {
    trash: 'Trash it',
    putBack: 'Put back',
    popTop: 'Remove top',
    pack: 'Wrap',
    serve: 'Serve',
  },
  hint: {
    packed: 'Wrapped! Tap Serve to hand it over and get the next order',
    heldEgg: (name) => `${name}: tap the griddle or drag it there to pour`,
    heldFriedEgg: 'Fried egg: tap the griddle or drag it there to crack it',
    heldCooked: (name) => `${name}: put it on the griddle, or straight on the board`,
    heldRaw: (name) => `${name}: tap the board or drag it there`,
    heldFromGriddle: 'Drop it on the board to stack, or in the bin to trash (tap anywhere else to put it back)',
    eggSetting: 'Nice square! The egg is setting',
    eggCurd: "The egg is soft! Rub or tap it into a square and it'll set fast",
    eggLiquid: 'The egg will soften soon. Shape it then',
    readyToast: 'the golden bread',
    readySided: (name) => `the ${name.toLowerCase()}, done on both sides`,
    readyFried: 'the cooked fried egg',
    readyEgg: 'the set egg',
    ready: (what) => `Tap to pick up ${what}. Then tap the board (or drag it there)`,
    sided: (name) => `${name}: tap to flip, tap again when both sides are done (drag to pick up anytime)`,
    cooking: "It glows and bounces when it's done. Tap to take it off",
    start: 'Tap (or drag) a bin and put it on the griddle to start grilling',
    stack: 'Stack from the bottom in ticket order. You can also start grilling the next order',
  },
  view: {
    aria: (now, next) => `View: ${now}. Press for ${next}`,
  },

  // ---------------------------------------------------------------- pop-up messages
  message: {
    eggNotSet: "The egg isn't set yet. Rub it into a square and it'll set fast",
    whiteNotSet: 'The white is still clear. Give it a bit longer',
    griddleFull: 'The griddle is full',
    noCooking: (name) => `${name}: no grilling needed, stack it as is`,
    griddleFirst: (name) => `${name}: put it on the griddle first`,
    poppedTop: (points) => `Trashed the top layer (-${points} pts)`,
    trashed: (points) => `Trashed (-${points} pts)`,
  },

  // ---------------------------------------------------------------- cooking gauges (over the griddle)
  gauge: {
    toast: (state) => `Bread: ${state}`,
    sided: (short, state) => `${short}, bottom: ${state}`,
    sidedReady: 'Done, tap to pick up',
    sidedTop: (state) => `Top: ${state}, tap to flip`,
    topFace: 'Top side',
    fried: (state) => `Fried egg: ${state}`,
    egg: (state) => `Egg: ${state}`,
    eggLocked: (pct) => `Shape ${pct}%, set`,
    eggSquare: 'Square! Setting…',
    eggWork: (pct) => `Square ${pct}%, rub it!`,
    callout: 'Tap to pick it up',
  },

  // ---------------------------------------------------------------- judging
  cooked: {
    toast: { raw: 'raw', under: 'underdone', perfect: 'golden', over: 'overdone', burnt: 'burnt' },
    sided: { raw: 'raw', under: 'underdone', perfect: 'done', over: 'overdone', burnt: 'burnt' },
    fried: { raw: 'clear white', under: 'underdone', perfect: 'done', over: 'overdone', burnt: 'burnt' },
    egg: { liquid: 'runny', curd: 'soft', perfect: 'done', over: 'overdone', burnt: 'burnt' },
    shape: { square: 'square', half: 'half square', none: 'no shape' },
  },
  reason: {
    none: 'No points lost',
    notServed: "Time's up, not served",
    notReached: "Time's up, not started",
    layersMissing: (n) => (n === 1 ? '1 layer is missing' : `${n} layers are missing`),
    layersWrong: (n) => (n === 1 ? '1 layer is out of order' : `${n} layers are out of order`),
    layer: (name, place) => (place === null ? name : `${name} (${place})`),
    missing: (layer) => `${layer} is missing`,
    sided: (front, back) => `front ${front}, back ${back}`,
    egg: (state, form) => `${state}, ${form}`,
    cooking: (layer, detail) => `${layer}: ${detail}`,
    slow: (seconds) => `${seconds}s over the target time`,
  },

  // ---------------------------------------------------------------- what the characters say
  lines: {
    order: ['One {menu}, please!', 'Can I get a {menu}?', "Hmm… I'll go with the {menu}!"],
    score: {
      great: ['Whoa, spot on!', "Love it! I'll be back!", 'This is really good!'],
      good: ['Mmm, not bad', "Thanks, I'll enjoy this!", 'Ooh, looks pretty tasty'],
      meh: ['Hmm… could be better', "Well, it's edible…", 'Next time will be better, right?'],
      bad: ['Uh… is this right…?', "This isn't right… could you make it again?", 'Aw, I was looking forward to it…'],
    },
    mistake: {
      eggBurnt: ["The egg's a bit burnt…", 'The egg tastes kinda bitter…'],
      eggShape: ["The egg's kinda round, huh?", 'The egg shape is a little off'],
      burnt: ['Something smells burnt…', 'I think this is too crispy…'],
      raw: ["Uh, I think it's underdone…", 'Could you cook it a bit more…?'],
      layers: ['Huh? Is something missing?', 'The layers look mixed up'],
      slow: ['That took a little while.', 'I was starving over here'],
    },
    timeout: ["I waited too long, I'm heading out…", "Oh… it's closing time…"],
    boss: {
      high: [
        "Wow, you work fast! Starting tomorrow, the griddle's all yours!",
        'Everyone left smiling today. Good work!',
        "You're the ace of this shop now. Nicely done!",
      ],
      mid: [
        "Long day, huh? A bit more practice and you'll get there!",
        'Tasted fine. Just watch the stacking order next time!',
        "Not bad! You're getting a feel for the griddle, right?",
      ],
      low: [
        "It's okay, everyone burns a few at first. One more round?",
        "Let's call today practice. I'll be right next to you!",
        "Take it slow. One at a time and you'll get the hang of it!",
      ],
      manyTrashed: [
        'All that food… still, good call not serving the burnt ones.',
        "The bin's full! Keep a closer eye on the heat next time.",
      ],
      eggShape: [
        'Mmm, tasty, but the egg came out round. Squarer next time!',
        "Fix the egg shape and you're set. Rub it while it's soft!",
      ],
      timeUp: [
        'Oh no, they got tired of waiting. Start grilling early next time!',
        'Ran short on time, huh? Put the next order on the griddle early.',
      ],
    },
  },

  // ---------------------------------------------------------------- order toast and end-of-shift card
  result: {
    order: (n) => `Order ${n}`,
    points: (n) => (n === 1 ? '1 pt' : `${n} pts`),
    aria: 'Shift result',
    served: (n, of) => `Shift result: ${n}/${of} served`,
    verdict: {
      great: 'What a shift!',
      good: 'Your customers are happy',
      meh: 'It could have gone better',
      bad: 'The next shift will go better',
    },
    noTime: '–',
    trashed: (n) => `Trashed: ${n}`,
    penalty: (points) => `-${points} pts`,
    noPenalty: 'No points lost',
    time: 'Time',
    newBest: 'New personal best!',
    notRankable: 'Score 60+ on every order to make the leaderboard',
    again: 'Try again',
  },

  // ---------------------------------------------------------------- ranking
  ranking: {
    title: 'Leaderboard',
    rule: 'Shifts with 60+ on all 5 orders, fastest first',
    loading: 'Loading…',
    close: 'Close',
    empty: 'No records yet',
    no: (n) => `#${n}`,
    now: (n) => ["You're ", `#${n}`, '!'],
    guest: (n) => `Guest#${n}`,
    entry: 'You made the leaderboard!',
    placeholder: 'Nickname (leave blank for Guest#0000)',
    sending: 'Sending…',
    send: 'Submit',
    rules: '2–10 letters or numbers (English or Korean)',
  },
  errors: {
    nicknameLength: 'Use 2–10 characters',
    nicknameChars: 'Use only letters and numbers (English or Korean)',
    nicknameBlocked: "That name has a word you can't use",
    nicknameMissing: 'The nickname is missing',
    badRequest: "That request isn't valid",
    badOrders: "The order scores aren't valid",
    lowOrder: 'Every order needs 60 points or more',
    badTime: "The time isn't valid",
    tooFast: 'That time is too fast',
    badTrashed: "The trashed count isn't valid",
    badVersion: "The game version isn't valid",
    oldVersion: 'A new version is out. Reload the page and play again',
    notReady: "The leaderboard server isn't ready yet",
    rateLimited: 'Try again in a while (up to 5 times per 10 minutes)',
    postOnly: 'POST only',
    offline: "Couldn't load the leaderboard",
  },
}

// Every number that shapes how the game plays lives here.

export const TAU = Math.PI * 2;

// The clearing. Inside the keep the world is bigger, to fit the maze: see Game.arena.
export const ARENA = { radius: 36, spawnRadius: 41 };

export const TIMING = { firstBuild: 14, intermission: 10, hurry: 4 };

// Picking an upgrade. The game stops while the team votes.
export const CHOICE = {
  offers: 3, // how many upgrades to choose from
  time: 30, // seconds to vote before the game picks for you
  grace: 0.7, // nobody can lock in a vote before this, so a held button does not choose by accident
};

export const UNICORN = {
  radius: 1.3,
  maxHp: 100,
  regen: 2, // per second, between waves only
  zapRange: 13,
  zapCooldown: 3.2,
  zapDamage: [6, 4, 3], // chain lightning: first, second, and third orc
  zapChainRange: 5.5,
  ramRange: 4.8,
  ramCooldown: 6,
  ramReach: 3.4,
  ramRadius: 2.8,
  ramDamage: 8,
  ramKnock: 11,
  ramStun: 1.2,
  ramTime: 0.55,
  // The bean does not agree with the unicorn. It hiccups every few seconds, and every so
  // often it has a fit of them, one right after another. None of this does anything.
  hiccup: {
    first: 3, // seconds before the first one
    every: [3.2, 6.8], // seconds from one hiccup to the next
    fitEvery: 4, // every fourth hiccup turns into a fit
    fit: 3, // hiccups in a fit
    gap: 0.5, // seconds between the hiccups of a fit
  },
};

export const PLAYER = {
  radius: 0.5,
  eye: 1.0,
  speed: 6.4,
  backSpeed: 4.6,
  strafeSpeed: 5.4,
  turnSpeed: 2.7,
  turnAccel: 16,
  maxHp: 60,
  regen: 5,
  regenDelay: 4,
  dizzyTime: 8,
  helpTime: 2,
  helpRadius: 2.4,
  recoverHp: 30,
  invuln: 2,
  magnet: 3.6,
  grab: 1.1,
  jumpSpeed: 7.6,
  gravity: 22,
  jumpDodge: 0.55, // higher than this, arrows and warg bites pass underneath
};

// What makes each animal different: a power to use, on its own button, and something it is
// always good at. `cooldown` is how many seconds a power takes to come back. `short` is the
// power in a few words, for the title screen.
export const POWERS = {
  bunny: {
    name: 'Thump', short: 'stuns the orcs all around.', text: 'Leaps high and lands with a thump. Every orc close by is stunned.',
    trait: 'Jumps higher than anyone.', jump: 1.25,
    cooldown: 12, leap: 10.5, radius: 5.5, stun: 2.2, damage: 2, knock: 7, wallDamage: 12,
  },
  kitten: {
    name: 'Yarn Ball', short: 'tangles a whole line of orcs.', text: 'Rolls a ball of yarn. Every orc in its way gets tangled up.',
    trait: 'Shakes off being dizzy twice as fast.', dizzy: 0.5,
    cooldown: 10, speed: 16, life: 1.5, radius: 0.75, stun: 2.6, damage: 2,
  },
  bear: {
    name: 'Big Swipe', short: 'sends orcs flying.', text: 'A mighty swipe that sends the orcs in front flying.',
    trait: 'Has half again as much health, and bear traps do not catch it.', hp: 1.5, trapProof: true,
    cooldown: 10, reach: 4.4, cone: 0.95, damage: 9, knock: 13, stun: 0.8,
  },
  fox: {
    name: 'Decoy', short: 'fools orcs with a fake fox.', text: 'Leaves a fake fox behind. Orcs close by go for it and not the unicorn.',
    trait: 'Sniffs out beans from twice as far.', magnet: 2,
    cooldown: 16, life: 6, lure: 11, hp: 30, trapReach: 3.5,
  },
};

export const PUFF = {
  speed: 34,
  life: 1.0,
  radius: 0.25,
  damage: 1,
  interval: 0.24,
  aimCone: 0.17,
  aimRange: 32,
};

// Ways the animals help each other. None of it does anything for an animal that plays alone.
export const TEAM = {
  // Fluff is soft. Thrown at a friend, it does them good.
  fluff: {
    heal: 3, // health a hurt friend gets back from one fluff
    help: 0.4, // seconds of helping up that one fluff is worth to a dizzy friend
    radius: 0.9, // how close to a friend a fluff has to pass
    cone: 0.2, // aim help finds a friend this close to the middle of the view, with no orc there
    range: 22,
  },
  // A friend who stands close gets a bear trap open sooner. A Bear Cub has it open at once.
  trap: { speed: 4 }, // the trap's time runs this many times as fast
  // Team fluff. When two animals fluff the same orc, one after the other, the fluff hits harder.
  combo: { window: 1.2, damage: 1.5 },
};

// A sidekick changes the fluff its player throws. Out of every `every` fluffs, each sidekick
// makes one special. What the special fluff does depends on the kind of dragon.
export const PET_FLUFF = {
  every: 6,
  ember: { name: 'Fire Fluff', text: 'sets an orc on fire', burn: 3, dps: 0.8 },
  frost: { name: 'Ice Fluff', text: 'freezes an orc for a moment, then slows it', slow: 0.4, time: 2.5, freeze: 0.8, bossFreeze: 0.25 },
  boom: { name: 'Boom Fluff', text: 'bursts and hits every orc close by', splash: 2.4, damage: 2 },
  cyborg: { name: 'Laser Fluff', text: 'goes straight through a whole line of orcs', damage: 2 },
  mother: { name: 'Egg Fluff', text: 'hatches a baby dragon where it lands', extra: 2 }, // babies over her usual brood
};

export const ORCS = {
  grunt: { name: 'Grunt', hp: 8, speed: 2.3, radius: 0.55, hit: 4, hitEvery: 1.2, bonk: 8, beans: 2, score: 10, scale: 1.0 },
  runner: { name: 'Sneak', hp: 4, speed: 4.5, radius: 0.42, hit: 2, hitEvery: 0.8, bonk: 5, beans: 1, score: 15, scale: 0.75 },
  // Brutes and the chief are too big to bother with walking around a wall. They smash through.
  // A brute charges, too, at an animal that stands in front of it: see CHARGE.
  brute: { name: 'Brute', hp: 46, speed: 1.45, radius: 1.0, hit: 10, hitEvery: 1.6, bonk: 18, beans: 8, score: 60, scale: 1.6, smashes: true, charges: true },
  chief: { name: 'Chief Grumblegut', hp: 736, speed: 1.05, radius: 1.5, hit: 12, hitEvery: 1.8, bonk: 25, beans: 0, score: 500, scale: 2.2, boss: true, smashes: true },
  // A warg is a wolf with an orc on its back. It hunts any player it can smell. When the wolf
  // has had enough fluff it runs off, and its rider falls off and fights on foot.
  warg: { name: 'Warg Rider', hp: 6, speed: 5.0, radius: 0.6, hit: 3, hitEvery: 1.0, bonk: 9, beans: 0, score: 10, scale: 1.0, sniff: 13, patience: 9, rest: 7, low: true, rider: 'grunt' },
  // Archers stop and shoot from far off. Mages cast spells. Necromancers hang back and call up bats.
  archer: { name: 'Archer', hp: 6, speed: 2.1, radius: 0.5, hit: 2, hitEvery: 2.4, bonk: 5, beans: 2, score: 20, scale: 0.95, shoots: true },
  mage: { name: 'Mage', hp: 16, speed: 1.6, radius: 0.55, hit: 3, hitEvery: 1.6, bonk: 6, beans: 6, score: 80, scale: 1.1, casts: true },
  necro: { name: 'Necromancer', hp: 14, speed: 1.6, radius: 0.55, hit: 3, hitEvery: 1.6, bonk: 6, beans: 7, score: 90, scale: 1.1, summons: true },
  // A captain leads a squad. Every so often he bellows, and the orcs around him go into a rage.
  captain: { name: 'Captain', hp: 30, speed: 2.0, radius: 0.7, hit: 6, hitEvery: 1.4, bonk: 11, beans: 6, score: 70, scale: 1.3, leads: true },
  // An engineer does not fight unless it has to. It puts up watchtowers, and mends the ones that are hurt.
  engineer: { name: 'Engineer', hp: 10, speed: 2.4, radius: 0.5, hit: 2, hitEvery: 1.4, bonk: 5, beans: 5, score: 40, scale: 0.95, builds: true },
  // A demolition orc runs at whatever the team has built, with a lit barrel of powder: see SAPPER.
  sapper: { name: 'Demolition Orc', hp: 7, speed: 2.9, radius: 0.5, hit: 2, hitEvery: 1.2, bonk: 5, beans: 3, score: 30, scale: 0.95, bombs: true },
  // A giant is far too big to stop for a wall. It has a carriage on its back, with archers in it: see GIANT.
  giant: { name: 'Giant', hp: 75, speed: 1.2, radius: 1.5, hit: 8, hitEvery: 2.2, bonk: 20, beans: 12, score: 150, scale: 2.5, smashes: true, carries: 'archer' },
  // Bats fly over walls, barricades, and everything else, straight to the unicorn.
  bat: { name: 'Bat', hp: 2, speed: 5.2, radius: 0.35, hit: 1, hitEvery: 1.1, bonk: 0, beans: 0, score: 2, scale: 0.6, flies: true },
};

export const RIDER = {
  hp: 0.6, // a rider who has lost his wolf has this share of a grunt's health
  stun: 1.5, // and sits on the ground this long first
};

export const ARROW = {
  range: 12, // how far an archer stands from what it shoots
  playerRange: 13, // archers shoot at players this close, and at the unicorn otherwise
  speed: 15,
  life: 1.6,
  height: 0.95,
  playerDamage: 6,
  aimTime: 0.7, // the draw before each shot
};

export const MAGE = {
  firstCast: 4,
  castEvery: 7,
  castTime: 1.0, // stands still to cast
  hexRange: 18,
  hexTime: 6, // how long a hexed dragon sleeps
  fogRadius: 7.5,
  fogTime: 10,
  fogAhead: 5, // the cloud lands this far in front of the mage
  fogSight: 4, // players can still see orcs this close inside a cloud
  maxFogs: 4,
  // The third spell: a magic shield for the orcs close by. It soaks up harm until it bursts.
  shieldRange: 9,
  shieldCount: 4, // how many orcs one spell covers
  shieldHp: 6,
  shieldBig: 0.3, // or this share of the orc's own health, if that is more
  shieldTime: 14,
  // A mage has an attack of its own, too: a bolt of magic. It throws one at any animal it can
  // see that is close enough, and at the unicorn when no animal is. The bolt is slow, and it
  // bends its way after an animal, but not sharply: step aside late, or put a stone in its way.
  // An animal it hits is hurt, and has heavy paws for a moment.
  bolt: {
    range: 15, every: 4, first: 2, speed: 9.5, turn: 1.5, life: 2.6, radius: 0.45, height: 1.1,
    damage: 6, unicorn: 3, slow: 0.55, slowTime: 2.2,
  },
};

// A demolition orc carries a lit barrel of powder. It runs at the nearest thing the team has
// built: a dragon's roost, a cannon, a barricade. With nothing like that in reach, it runs at
// the unicorn. When it gets there it lights the fuse, and a moment later it all goes up.
// The blast knocks a hole in a wall, flattens a barricade, wrecks a cannon, and leaves a dragon
// seeing stars. It hurts animals, the unicorn, and other orcs too. Fluff the orc first and it
// drops the barrel, which goes off where it lies: so fluff it while it is in among its friends.
export const SAPPER = {
  seek: 18, // how far off it will go for something the team has built
  reach: 1.1, // how close it gets before it lights the fuse
  fuse: 0.9, // seconds from lighting the fuse to the bang
  dropFuse: 1.3, // a barrel that has been dropped takes this long
  radius: 3.6,
  damage: 9, // to an animal
  unicorn: 7,
  orcs: 9, // to other orcs
  knock: 9,
  daze: 3, // seconds a dragon on a roost sees stars, and does nothing
  cannon: 40, // harm to one of the team's cannons
  hole: 1.7, // how wide a hole it knocks in a stone wall, each side
};

// A giant carries archers in a carriage on its back. They shoot from up there, at an animal
// who is close and at the unicorn if not. When the giant falls, they climb out and fight on foot.
export const GIANT = {
  crew: 3, // archers in the carriage
  every: 5, // seconds between one archer's arrows
  range: 13, // how far they shoot
  height: 2.05, // how high up the carriage is, in giants
  stun: 1.6, // how long an archer sits in the wreck before it gets up
};

// A brute that sees an animal close by, right in front of it, puts its head down and charges.
// It runs in a straight line, and it cannot turn. Step aside.
export const CHARGE = {
  range: 8.5, // an animal this close sets it off
  cone: 0.5, // and this near the middle of what the brute is looking at
  windup: 0.75, // it paws the ground for this long first
  time: 1.0, // and then runs for this long
  speed: 9.5,
  every: 10, // seconds before it can do it again
  damage: 1.0, // next to a brute's usual bonk
  knock: 12,
  winded: 1.2, // it stands and puffs for this long afterwards
};

// The powers of the orcs' leaders. A captain's war cry puts the orcs around him in a rage: they
// walk faster and hit harder for a while. The chief stomps when a player comes close, and the
// shock knocks over anyone who has not jumped.
export const LEADER = {
  cryFirst: 5,
  cryEvery: 9,
  cryRadius: 8,
  rageTime: 5,
  rageSpeed: 1.35,
  rageHit: 1.5,
  stompRange: 6.5, // the chief stomps when a player is this close
  stompEvery: 7,
  stompWindup: 0.9, // he lifts his foot for this long first, which is the time to jump
  stompRadius: 7.5,
  stompDamage: 14,
  stompKnock: 12,
};

// Engineers build watchtowers for the orcs, and mend them. In a raid they rebuild the fort's
// towers where they stood. When there is no fort, they put up new ones around the unicorn.
export const ENGINEER = {
  buildTime: 9, // seconds of hammering to put up a tower from nothing
  mend: 1.5, // health a second, when mending a tower or the gate
  startHp: 0.1, // a tower that has just been started has this share of its health
  hp: 0.6, // a tower they put up from nothing is flimsier than the fort's own
  maxBuilt: 3, // no more than this many towers of the engineers' own stand at once
  ring: [13, 15.5], // how far from the unicorn they build one
  beans: 6, // what a tower built by an engineer drops
  score: 60,
  // What an engineer builds when the fort needs nothing, in turn. One that cannot be built
  // just now is passed over. In a raid the engineers have a fort to look after, and when it
  // needs nothing they lay traps in front of the gate.
  plans: ['tower', 'trap', 'bombard', 'trap', 'palisade', 'drum'],
  raidPlans: ['trap'],
  // A bombard tower has a mortar on top. It lobs a slow shell at an animal who is in reach,
  // and a ring on the ground shows where it will land: get out of the ring. With no animal in
  // reach it shells the unicorn, and failing that, a dragon. A dragon that is hit sees stars.
  bombard: {
    max: 1, ring: [17, 21], // how many the orcs keep, and how far from the unicorn
    range: 22, every: 7, flight: 1.9,
    splash: 2.7, damage: 9, unicorn: 4, daze: 3.5, cannon: 14,
  },
  // A drum tower has a drummer on top. An orc that can hear the drum marches in step, and is
  // too busy counting to notice being hurt: it shrugs off a quarter of all harm. Knock it down.
  drum: { max: 1, ring: [15, 19], radius: 12, harm: 0.75, beat: 1.1 },
  // A bear trap lies on the ground and waits. It grabs the first animal that walks onto it, and
  // holds on for a while. Jump over it. The Bear Cub is never caught, and every animal's power
  // sets off the traps it touches. An orc that is knocked flying into one gets caught itself.
  trap: {
    name: 'Bear Trap', time: 3.5, // seconds of work to set one
    max: 4, // traps the orcs keep at once
    ring: [6.5, 12], // how far from the unicorn they are set
    radius: 0.75,
    hold: 2.6, // seconds it holds an animal
    damage: 8,
    clear: 0.3, // an animal this high off the ground is over it
    knock: 2.5, // an orc sliding at least this fast is caught
    orcStun: 2.4,
    orcDamage: 5,
  },
  // A palisade is a wall of sharpened logs, too tall to jump and too thick to throw through.
  // Orcs walk around it. Fluff knocks it down in the end. So does a Brute, who goes through
  // walls and does not care whose they are.
  palisade: {
    name: 'Log Wall', time: 7, max: 2,
    ring: [14, 18], // how far from the unicorn it stands
    length: 6, radius: 0.5, height: 3.2, hp: 22,
  },
};

export const NECRO = {
  firstCast: 3,
  castEvery: 8,
  castTime: 1.0,
  bats: 3, // bats in each swarm
  maxBats: 6, // one necromancer keeps no more than this many in the air
  standoff: 15, // it stops this far from the unicorn, and never comes closer
};

// Orcs do not just run at the unicorn. They gather into squads at the edge of the clearing,
// form up, and march in together. Some squads swing around to come at the unicorn from the side.
export const FORMATION = {
  rally: 31, // squads form up this far from the middle
  stormRally: 6, // in a raid, this far out from the fort's gate
  size: { foot: 7, sneak: 5, pack: 4 }, // the most orcs in one squad of each kind
  join: 6, // a squad takes in new orcs for this many seconds
  muster: 11, // and waits no longer than this for them all to find their places
  wait: 3.5, // it sets off sooner when nobody else is due within this many seconds
  catchUp: 1.5, // an orc that is well out of its place runs this much faster to get back
  patience: 50, // a squad that has marched this long without getting there gives up and charges
  gap: 1.5, // room between orcs in a formation
  charge: 11, // this close to the unicorn, the squad breaks ranks and charges
  flank: [0.75, 1.25], // how far round a flanking squad swings, as an angle
  sneakFlank: [1.5, 2.3], // sneaks swing much wider, and come in from behind
  flankRing: 19, // how far from the middle a flanking squad turns in
  hustle: 1.3, // slow orcs step out this much faster to keep up with a squad
  straggler: 9, // an orc this far behind its place is left to make its own way
  shapes: ['wedge', 'line', 'column'],
  // Which kind of squad each orc joins. The chief and the bats go their own way.
  kinds: { grunt: 'foot', brute: 'foot', captain: 'foot', archer: 'foot', mage: 'foot', necro: 'foot', runner: 'sneak', warg: 'pack' },
  // Who stands where in a squad on foot: brutes in front, then the captain, and spell casters at the back.
  rank: { brute: 0, captain: 0.5, grunt: 1, archer: 2, mage: 3, necro: 3 },
};

export const DRAGON_ORDER = ['ember', 'frost', 'boom', 'cyborg', 'mother'];
// Every game starts with these. The rest are unlocked by picking upgrades: see UPGRADES.
export const START_DRAGONS = ['ember'];

// A dragon on a roost grows twice, so there are three stages. Each has a look of its own, so
// that anybody can tell how far along a dragon is without counting. A tower's level is its stage.
export const STAGES = [
  { name: 'Hatchling', looks: 'Small, and still sitting in its eggshell.' },
  { name: 'Young dragon', looks: 'Out of its shell. Its roost has a gold band.' },
  { name: 'Grown dragon', looks: 'Big, with gold horns, a gold collar, and wide wings.' },
];

// Each list is indexed by tower level: 0, 1, 2.
export const DRAGONS = {
  ember: {
    name: 'Ember Dragon',
    blurb: 'Spits fire at one orc.',
    cost: [20, 25, 40],
    range: [11, 12.5, 14],
    damage: [2, 3.5, 5.5],
    cooldown: [1.0, 0.9, 0.75],
  },
  frost: {
    name: 'Frost Dragon',
    blurb: 'Chills and slows every orc nearby.',
    cost: [25, 30, 45],
    range: [7, 8, 9.5],
    damage: [0.5, 0.9, 1.4],
    cooldown: [1.0, 1.0, 0.9],
    slow: [0.5, 0.42, 0.34],
    slowTime: 1.6,
  },
  boom: {
    name: 'Boom Dragon',
    blurb: 'Lobs a bomb that blasts a crowd.',
    cost: [35, 40, 60],
    range: [14, 15.5, 17],
    damage: [3.6, 5.8, 9],
    cooldown: [2.6, 2.4, 2.1],
    splash: [2.6, 2.9, 3.3],
    minRange: 3,
    flight: 0.9,
  },
  cyborg: {
    name: 'Cyborg Dragon',
    blurb: 'Half machine. Its laser goes through a whole line of orcs. Spells and roars do not bother it.',
    cost: [40, 45, 65],
    range: [13, 14.5, 16],
    damage: [3, 4.5, 7],
    cooldown: [1.8, 1.65, 1.5],
    width: 0.55, // half the width of the beam
    steady: true, // cannot be hexed or scared
  },
  // The mother dragon does not fight. She hatches babies, and they do.
  mother: {
    name: 'Mother Dragon',
    blurb: 'Hatches baby dragons that run out and nip the orcs. An orc can bonk a baby.',
    cost: [35, 40, 60],
    range: [13, 14.5, 16], // how far from her the babies will chase an orc
    damage: [2, 2.6, 3.3], // one nip from a baby
    cooldown: [6, 5, 4], // seconds between hatchings
    brood: [3, 4, 5], // how many babies she keeps at once
    babyHp: [10, 14, 18],
    hatches: true,
  },
};

export const BABY = {
  speed: 6.2,
  radius: 0.3,
  nipEvery: 0.7,
  reach: 0.35, // how close a baby gets before it nips, and how close an orc must be to bonk it
  orcRest: 1.1, // an orc that has just bonked a baby waits this long before the next bonk
};

// Wooden barricades, which players build once they have the upgrade. They are short, low walls.
// Orcs walk around them. Brutes smash them, and so does any orc that cannot find a way around.
export const BARRICADE = {
  name: 'Barricade',
  blurb: 'A wooden wall across the way. Orcs walk around it, or stop to smash it.',
  cost: 10,
  length: 4.4,
  radius: 0.45,
  height: 1.0,
  hp: 24,
  spikedHp: 40,
  prick: 3, // what a spiked barricade does to an orc that hits it
  max: 8,
};

// A fluff cannon. Any animal can build one, from the start. It does nothing by itself: climb
// in, and you aim it. Turn to swing it round, and walk forward or back to throw farther or
// nearer. The middle of your view is where the ball of fluff will land. It bursts, and hits
// every orc close by. Jump to climb out. Left alone, a cannon keeps lobbing at the last spot
// it was aimed at, slowly, whenever there is an orc there.
export const CANNON = {
  name: 'Fluff Cannon',
  blurb: 'A cannon you aim yourself. Build it, then press build again to climb in. It lobs big balls of fluff that burst.',
  cost: 30,
  max: 3, // the team can have this many
  radius: 0.9,
  hp: 40, // only blasts hurt it: a demolition orc, or a bombard tower
  seat: 1.5, // how high up the gunner sits
  range: [6, 30], // how near and how far it throws
  aimSpeed: 13, // how fast the aim moves out and back
  start: 14, // where it is aimed when it is built
  every: 1.5, // seconds between shots, with somebody in it
  auto: 4.5, // and by itself
  damage: 5,
  splash: 3.1,
  flight: [0.55, 0.03], // seconds in the air: this, plus this for each step of the way
};

// A whoopee cushion. It lies on the ground until an orc treads on it. Then it goes off, and
// every orc close by is knocked back, hurt a little, and too embarrassed to move for a moment.
export const CUSHION = {
  name: 'Whoopee Cushion',
  blurb: 'Lay it where the orcs walk. The first orc to tread on it sends every orc close by flying.',
  cost: 8,
  max: 6,
  radius: 0.8,
  splash: 3.4,
  damage: 4,
  knock: 9,
  stun: 1.7,
  bossStun: 0.5,
};

// Powerups. They lie about the place, and an animal that walks over one picks it up. Some
// turn up by themselves, every so often, while there are orcs about. Some are dropped by orcs:
// `drop` is the chance for each kind of orc, and `drops` for any that is not listed. Inside
// the keep, a few are there from the start. One that nobody picks up fades away.
// `time` is how many seconds a powerup lasts once it is picked up.
export const POWERUPS = {
  life: 30, // seconds one lies on the ground
  reach: 1.3, // how close an animal has to come
  every: 40, // seconds between the ones that turn up by themselves
  max: 4, // no more than this many lie about at once
  ring: [7, 27], // how far from the unicorn they turn up
  // With these chances a team picks up about one powerup a minute for each animal in it. They
  // were three times as high at first, and nobody was ever without one.
  drops: 0.012,
  drop: { brute: 0.12, captain: 0.15, mage: 0.2, necro: 0.2, engineer: 0.15, giant: 1, sapper: 0.04, chief: 0, bat: 0, archer: 0.03 },
  kinds: {
    zoom: { name: 'Zoomies', text: 'You run half again as fast.', time: 10, speed: 1.5 },
    storm: { name: 'Fluff Storm', text: 'You throw fluff twice as fast.', time: 9, rate: 0.5 },
    mega: { name: 'Mega Fluff', text: 'Your fluff hits three times as hard.', time: 9, damage: 3 },
    bubble: { name: 'Bubble', text: 'A bubble soaks up the next three knocks.', time: 25, hits: 3 },
    cake: { name: 'Carrot Cake', text: 'All your health back, and a bite for the unicorn.', time: 0, unicorn: 8 },
  },
};
export const POWERUP_ORDER = Object.keys(POWERUPS.kinds);

// What the ground does, in Guard the Unicorn. Every place has tar, and something of its own:
// see `terrain` in PLACES. None of it can be built on.
export const TERRAIN = {
  ring: [9.5, 27], // how far from the middle
  apart: 7.5, // and from each other
  // A tar pit. Anyone who walks into it sinks to the knees: animal or orc. It is slow going,
  // and there is no jumping out. Tar burns. An orc that is on fire sets it alight, and then
  // everything in it is on fire: so a tar pit is a fine place to send a fireball.
  tar: {
    name: 'Tar Pit', r: [2.4, 3.1], speed: 0.38, orcSpeed: 0.45, sink: 0.32,
    burn: 6, // seconds it burns
    rest: 9, // and seconds before it will light again
    dps: 2.2, // what the fire does to an orc each second
    player: 4, // and to an animal, every `tick` seconds
    tick: 0.6,
  },
  // A giant toadstool. Walk onto it and it throws you into the air: over a wall, over an orc,
  // out of reach of clubs and teeth. Orcs are too heavy.
  spring: { name: 'Bouncy Toadstool', r: [1.25, 1.25], bounce: 13.5, rest: 0.35 },
  // A frozen pond. There is no grip on it: an animal keeps going the way it was going, and so does an orc.
  ice: { name: 'Frozen Pond', r: [3.2, 4.2], grip: 0.09, orcGrip: 0.12 },
  // A steam vent. It rumbles, and then it blows, and whatever is standing on it goes up in
  // the air: an animal is scalded a little, and an orc is hurt and lands in a heap.
  vent: {
    name: 'Steam Vent', r: [1.9, 1.9], every: [6.5, 9.5], warn: 1.3,
    damage: 5, launch: 11, orcDamage: 7, orcStun: 1.8, orcKnock: 7,
  },
};

// The upgrades. After every wave, and every time a part of the fort falls, the team picks one
// from a few that are on offer. `needs` lists upgrades that must be picked first, so the
// upgrades make a tree: UPGRADE_TREE, below, lays it out in rows for the players to see.
// `kind` groups them: a new dragon, a new trick for a dragon, or something else.
export const UPGRADES = {
  frost: { name: 'Frost Dragon', kind: 'dragon', text: 'A new dragon to hatch. It chills and slows every orc nearby.' },
  boom: { name: 'Boom Dragon', kind: 'dragon', text: 'A new dragon to hatch. It lobs bombs that blast a crowd.' },
  mother: { name: 'Mother Dragon', kind: 'dragon', text: 'A new dragon to hatch. Her babies run out and nip the orcs.' },
  cyborg: { name: 'Cyborg Dragon', kind: 'dragon', needs: ['boom'], text: 'A new dragon to hatch. Its laser goes through a whole line of orcs.' },
  wildfire: { name: 'Wildfire', kind: 'trick', text: 'Ember Dragons set orcs alight. The fire keeps burning for a few seconds.' },
  twin: { name: 'Twin Flames', kind: 'trick', needs: ['wildfire'], text: 'Every Ember Dragon spits two fireballs at once, at two orcs.' },
  deepfreeze: { name: 'Deep Freeze', kind: 'trick', needs: ['frost'], text: 'Every fourth breath from a Frost Dragon freezes orcs solid for a moment.' },
  brittle: { name: 'Brittle Ice', kind: 'trick', needs: ['deepfreeze'], text: 'An orc that is slowed or frozen takes a quarter more harm from everything.' },
  kettle: { name: 'Fire and Ice', kind: 'trick', needs: ['wildfire', 'deepfreeze'], text: 'An orc that is on fire and chilled at once goes off like a kettle. It hurts, and it whistles.' },
  cluster: { name: 'Cluster Bombs', kind: 'trick', needs: ['boom'], text: 'Each bomb from a Boom Dragon throws out three little bombs where it lands.' },
  bigbang: { name: 'Big Bang', kind: 'trick', needs: ['cluster'], text: 'Bombs blast half again as wide, and throw the orcs back the way they came.' },
  overcharge: { name: 'Overcharge', kind: 'trick', needs: ['cyborg'], text: 'Cyborg lasers are twice as wide and hit harder.' },
  rapid: { name: 'Rapid Fire', kind: 'trick', needs: ['overcharge'], text: 'A Cyborg Dragon follows every other laser with a second one, right away.' },
  brood: { name: 'Big Brood', kind: 'trick', needs: ['mother'], text: 'Mother Dragons keep two more babies, and hatch them sooner.' },
  hicfire: { name: 'Fire Hiccups', kind: 'trick', needs: ['brood'], text: 'Baby dragons hiccup little flames. Every nip sets the orc alight.' },
  sharp: { name: 'Sharp Eyes', kind: 'trick', text: 'Every dragon sees farther, and reaches farther.' },
  brave: { name: 'Brave Hearts', kind: 'trick', needs: ['sharp'], text: 'No roar scares your dragons any more, and one that is put to sleep wakes in half the time.' },
  whisperer: { name: 'Dragon Whisperer', kind: 'trick', needs: ['sharp'], text: 'Each of you can lead four sidekicks, not three.' },
  flock: { name: 'Room for One More', kind: 'trick', needs: ['whisperer'], text: 'The team can have three super dragons, not two.' },
  barricade: { name: 'Barricades', kind: 'build', text: 'Build wooden barricades for 10 beans each. Orcs have to walk around them, or stop and smash them.' },
  spikes: { name: 'Spiked Barricades', kind: 'build', needs: ['barricade'], text: 'Barricades are much tougher, and they prick any orc that hits them.' },
  heavy: { name: 'Heavy Fluff', kind: 'team', text: 'Your fluff hits half again as hard.' },
  sticky: { name: 'Sticky Fluff', kind: 'team', needs: ['heavy'], text: 'Fluff sticks. Any orc you hit is slowed for a moment.' },
  bouncy: { name: 'Bouncy Fluff', kind: 'team', needs: ['sticky'], text: 'Fluff bounces off the orc it hits, and hits another one close by.' },
  wind: { name: 'Second Wind', kind: 'team', text: 'Your animal powers come back much sooner.' },
  encore: { name: 'Big Finish', kind: 'team', needs: ['wind'], text: 'Your animal powers reach a third farther: the thump, the yarn, the swipe, and the fake fox.' },
  magnet: { name: 'Bean Magnet', kind: 'team', text: 'Beans fly to you from twice as far, and every pile has one more bean in it.' },
  piggy: { name: 'Piggy Bank', kind: 'team', needs: ['magnet'], text: 'Whenever the team picks an upgrade, you get an extra bean for every ten you have saved.' },
  horn: { name: 'Storm Horn', kind: 'unicorn', text: "The unicorn's lightning strikes more often, and jumps to five orcs." },
  thunder: { name: 'Thunderclap', kind: 'unicorn', needs: ['horn'], text: "The unicorn's lightning stuns every orc it touches." },
  hide: { name: 'Thick Hide', kind: 'unicorn', text: 'The unicorn has half again as much health, and gets a good rest right now.' },
  hiccups: { name: 'Mighty Hiccups', kind: 'unicorn', needs: ['hide'], text: "The unicorn's hiccups do something at last. Each one knocks back the orcs around it." },
};
export const UPGRADE_ORDER = Object.keys(UPGRADES);

// The tree, in rows, the way the pause card and the upgrade cards show it. In a row, each
// upgrade leads to the next. One that needs something from another row says so.
export const UPGRADE_TREE = [
  { name: 'Ember', ids: ['wildfire', 'twin'] },
  { name: 'Frost', ids: ['frost', 'deepfreeze', 'brittle'] },
  { name: 'Fire and ice', ids: ['kettle'] },
  { name: 'Boom', ids: ['boom', 'cluster', 'bigbang'] },
  { name: 'Cyborg', ids: ['cyborg', 'overcharge', 'rapid'] },
  { name: 'Mother', ids: ['mother', 'brood', 'hicfire'] },
  { name: 'Every dragon', ids: ['sharp', 'brave'] },
  { name: 'Sidekicks', ids: ['whisperer', 'flock'] },
  { name: 'Fluff', ids: ['heavy', 'sticky', 'bouncy'] },
  { name: 'Powers', ids: ['wind', 'encore'] },
  { name: 'Beans', ids: ['magnet', 'piggy'] },
  { name: 'Barricades', ids: ['barricade', 'spikes'] },
  { name: 'Lightning', ids: ['horn', 'thunder'] },
  { name: 'The unicorn', ids: ['hide', 'hiccups'] },
];

// The numbers behind the upgrades.
export const TRICKS = {
  wildfire: { time: 3, share: 0.2 }, // each second, the fire does this share of the fireball's damage
  twin: {},
  deepfreeze: { every: 4, stun: 1.2, bossStun: 0.4 },
  brittle: { harm: 1.25 },
  kettle: { damage: 6, stun: 0.6, rest: 3 }, // an orc cannot go off again for `rest` seconds
  cluster: { count: 3, damage: 0.4, splash: 0.6, spread: 1.0, flight: 0.45 },
  bigbang: { splash: 1.5, knock: 6 },
  overcharge: { width: 2, damage: 1.25 },
  rapid: { gap: 0.35 }, // seconds from a laser to the one that follows it
  brood: { more: 2, sooner: 0.7 },
  hicfire: { time: 2, share: 0.5 }, // each second, the fire does this share of a nip
  sharp: { range: 1.15 },
  brave: { hex: 0.5 },
  whisperer: { more: 1 },
  flock: { more: 1 },
  heavy: { damage: 1.5 },
  sticky: { slow: 0.65, time: 1.5 },
  bouncy: { reach: 4, share: 0.6 }, // the second orc takes this share of the harm
  wind: { cooldown: 0.6 },
  encore: { reach: 1.35 },
  magnet: { reach: 2, beans: 1 },
  piggy: { per: 10, max: 12 }, // a bean for every `per` saved, and no more than `max`
  horn: { cooldown: 2.4, damage: [6, 5, 4, 3, 3] },
  thunder: { stun: 0.7, bossStun: 0.25 },
  hide: { hp: 1.5, heal: 50 },
  hiccups: { radius: 6, knock: 6, stun: 0.5, bossStun: 0.15, damage: 1 },
};

export const TOWER = { radius: 0.9, spacing: 4.5, max: 16, reach: 4.2, keepOut: 5.5, snap: 2.1 };

// A dragon that is grown all the way leaves its roost and follows the player who grew it.
// It fights like a fully grown tower. Each player can lead a few; after that, dragons stay put.
export const SIDEKICK = {
  perPlayer: 3,
  level: 2, // fights with the numbers for this tower level
  speed: 11,
  hover: 1.55,
  // Where each one flies, as [right, forward, up] from its player: out in front, where the
  // player can see them, but off to the sides or overhead so they do not hide the orcs.
  // The fourth is for a team with the Dragon Whisperer upgrade.
  slots: [[2.7, 3.3, 0], [-2.7, 3.3, 0], [0, 4.8, 1.0], [0, 2.4, 2.2]],
};

// A player who leads a full set of sidekicks can merge them into one super dragon. It is huge,
// and it flies in circles over the whole clearing. Each of the dragons that went into it still
// makes its own attack. The team can have only a few.
export const SUPER = {
  name: 'Super Dragon',
  blurb: 'Merge your three sidekicks into one huge dragon. It flies in circles over the whole clearing. Your fluff goes back to plain.',
  needs: 3, // sidekicks it takes
  cost: 50, // and beans
  max: 2, // super dragons the team can have
  level: 2, // each head fights with the numbers for this tower level
  damage: 1.5, // and hits this much harder
  reach: 1.25, // and this much farther
  height: 8.5,
  rings: [17, 10, 24], // how wide a circle each one flies. The third is for a team with Room for One More.
  speed: 6,
  size: 2.6, // how big it is drawn, next to a dragon on a roost
  // Riding. Once the team has a super dragon, anybody can swap to Ride and press build to
  // whistle for it. It swoops down, picks them up, and goes where they steer. Jump to hop off.
  // Up there, clubs and teeth cannot reach, but arrows can.
  ride: {
    name: 'Ride',
    blurb: 'Whistle, and a super dragon swoops down to pick you up. It goes where you steer.',
    speed: 9.5, // how fast it flies with a rider. An animal on foot does 6.4.
    seat: 1.35, // how high the rider sits above the middle of the dragon
    reach: 2.6, // how close it has to come to pick somebody up
    swoop: 2.2, // and how low
    fetchSpeed: 17,
    // Aiming from up there. The rider aims at a spot on the ground, `ahead` of the dragon, and
    // looks straight at it. Aim help takes the orc nearest that spot, out to `radius` from it.
    // An orc it has hold of counts as `sticky` closer, so the aim does not hop about.
    aim: { ahead: 13, radius: 7.5, sticky: 1.2 },
    // The rider's power button is a triple blast: all three heads fire at once, right away.
    blast: { name: 'Triple Blast', cooldown: 8 },
  },
};

// How tough the orcs of each wave are, next to those of the first wave. The team gets stronger
// all game long: more dragons, more upgrades, sidekicks, super dragons. The waves have to keep
// up, or the second half of the game is a stroll. So the orcs toughen faster from the sixth
// wave on. And a bigger team gets stronger faster than a small one, because bombs, frost,
// and lasers all do more to a bigger crowd: `team` is how much tougher the orcs are for a
// team of two. A third and a fourth player each add less than the one before: it goes by the
// square root of how many players there are after the first.
// `npm run balance` shows how hard each wave is, one after another.
export const WAVE_HP = {
  each: [1, 1.1, 1.2, 1.3, 1.4, 1.55, 1.7, 1.85, 2.0, 2.3],
  team: [0, 0, 0, 0, 0, 0.05, 0.09, 0.13, 0.19, 0.26],
};

// A wave is a list of groups. Each group sends `count` orcs of one `type`,
// starting `at` seconds into the wave, one `every` seconds, from gate number `gate`.
export const WAVES = [
  { gates: 1, groups: [{ type: 'grunt', count: 7, at: 0, every: 2.0, gate: 0 }] },
  { gates: 1, groups: [
    { type: 'grunt', count: 10, at: 0, every: 1.6, gate: 0 },
    { type: 'runner', count: 5, at: 6, every: 1.2, gate: 0 },
  ] },
  { gates: 2, groups: [
    { type: 'grunt', count: 11, at: 0, every: 1.4, gate: 0 },
    { type: 'runner', count: 5, at: 4, every: 1.0, gate: 1 },
    { type: 'warg', count: 3, at: 9, every: 2.5, gate: 1 },
  ] },
  { gates: 2, groups: [
    { type: 'grunt', count: 11, at: 0, every: 1.3, gate: 0 },
    { type: 'archer', count: 3, at: 5, every: 2.2, gate: 0 },
    { type: 'captain', count: 1, at: 2, every: 1, gate: 0 },
    { type: 'brute', count: 2, at: 8, every: 7, gate: 1 },
    { type: 'runner', count: 5, at: 10, every: 0.9, gate: 1 },
    { type: 'sapper', count: 1, at: 12, every: 3, gate: 0 },
  ] },
  { gates: 2, groups: [
    { type: 'runner', count: 14, at: 0, every: 0.7, gate: 0 },
    { type: 'grunt', count: 12, at: 3, every: 1.3, gate: 1 },
    { type: 'mage', count: 1, at: 4, every: 1, gate: 1 },
    { type: 'engineer', count: 1, at: 6, every: 1, gate: 1 },
    { type: 'warg', count: 4, at: 8, every: 2.0, gate: 0 },
    { type: 'brute', count: 2, at: 12, every: 6, gate: 0 },
  ] },
  { gates: 2, groups: [
    { type: 'grunt', count: 15, at: 0, every: 1.2, gate: 0 },
    { type: 'necro', count: 1, at: 3, every: 1, gate: 0 },
    { type: 'captain', count: 1, at: 4, every: 1, gate: 0 },
    { type: 'archer', count: 5, at: 6, every: 1.8, gate: 1 },
    { type: 'brute', count: 2, at: 8, every: 6, gate: 1 },
    { type: 'sapper', count: 2, at: 9, every: 4, gate: 1 },
    { type: 'runner', count: 8, at: 11, every: 0.8, gate: 0 },
  ] },
  { gates: 3, groups: [
    { type: 'grunt', count: 17, at: 0, every: 1.05, gate: 0 },
    { type: 'brute', count: 2, at: 5, every: 6, gate: 1 },
    { type: 'giant', count: 1, at: 14, every: 1, gate: 1 },
    { type: 'captain', count: 1, at: 6, every: 1, gate: 1 },
    { type: 'archer', count: 5, at: 7, every: 1.8, gate: 1 },
    { type: 'engineer', count: 1, at: 8, every: 1, gate: 0 },
    { type: 'runner', count: 8, at: 9, every: 0.8, gate: 2 },
    { type: 'warg', count: 5, at: 12, every: 1.6, gate: 2 },
  ] },
  { gates: 3, groups: [
    { type: 'grunt', count: 20, at: 0, every: 0.9, gate: 0 },
    { type: 'mage', count: 2, at: 2, every: 9, gate: 0 },
    { type: 'captain', count: 1, at: 3, every: 1, gate: 0 },
    { type: 'runner', count: 14, at: 4, every: 0.65, gate: 1 },
    { type: 'brute', count: 4, at: 6, every: 5, gate: 2 },
    { type: 'captain', count: 1, at: 7, every: 1, gate: 2 },
    { type: 'sapper', count: 2, at: 8, every: 3, gate: 1 },
    { type: 'archer', count: 6, at: 9, every: 1.6, gate: 2 },
  ] },
  { gates: 3, groups: [
    { type: 'grunt', count: 20, at: 0, every: 0.9, gate: 0 },
    { type: 'necro', count: 2, at: 2, every: 8, gate: 0 },
    { type: 'mage', count: 1, at: 5, every: 1, gate: 1 },
    { type: 'captain', count: 2, at: 4, every: 6, gate: 0 },
    { type: 'warg', count: 7, at: 6, every: 1.4, gate: 1 },
    { type: 'engineer', count: 2, at: 7, every: 5, gate: 2 },
    { type: 'brute', count: 2, at: 8, every: 5, gate: 2 },
    { type: 'giant', count: 1, at: 11, every: 1, gate: 2 },
    { type: 'sapper', count: 2, at: 12, every: 3, gate: 0 },
    { type: 'archer', count: 6, at: 10, every: 1.6, gate: 2 },
    { type: 'runner', count: 10, at: 13, every: 0.7, gate: 1 },
  ] },
  { gates: 4, groups: [
    { type: 'grunt', count: 20, at: 0, every: 0.95, gate: 0 },
    { type: 'chief', count: 1, at: 10, every: 1, gate: 1 },
    { type: 'mage', count: 2, at: 3, every: 10, gate: 1 },
    { type: 'captain', count: 2, at: 4, every: 8, gate: 0 },
    { type: 'necro', count: 1, at: 5, every: 1, gate: 3 },
    { type: 'engineer', count: 1, at: 7, every: 1, gate: 3 },
    { type: 'runner', count: 12, at: 6, every: 0.75, gate: 2 },
    { type: 'warg', count: 6, at: 9, every: 1.5, gate: 2 },
    { type: 'brute', count: 3, at: 14, every: 6, gate: 3 },
    { type: 'giant', count: 1, at: 13, every: 1, gate: 2 },
    { type: 'sapper', count: 2, at: 15, every: 3, gate: 0 },
    { type: 'archer', count: 6, at: 16, every: 1.5, gate: 3 },
  ] },
];

// Long walls in the clearing. They are too wide to ignore: orcs have to walk around the ends,
// which bends their path and bunches them up. Players can jump over a wall, or stand on top.
// Fluff, arrows, and dragon fire all pass over.
export const WALL = {
  count: 5,
  length: [7.5, 10.5],
  radius: 0.55, // half as thick as the wall is
  height: 0.8,
  hp: 30, // what it takes for a brute to smash a hole in one
  hole: 1.0, // a hole is this much wider than the orc that made it, on each side
  stub: 1.5, // a piece of wall shorter than this falls down with the hole
  stuck: 2.5, // an orc that has been held up at a wall for this long starts to smash it
  ring: [12.5, 26], // how far from the middle a wall can be
  apart: 5.5, // walls keep at least this far from each other, so that a brute fits between
  clear: 4.2, // stones and stumps keep this far from a wall
};

// The view from behind. The camera sits `back` from its animal. Inside the keep there are walls
// in the way, so it comes in closer rather than end up on the far side of one: no closer than
// `near`, and it stops `gap` short of the wall. It feels for walls a little to each side as
// well, at the angles in `feel`, and starts to come `in` before one of them is right behind
// the animal. When the wall is gone it eases back `out`. `in` and `out` are how fast, as shares
// of the way each second, more or less.
export const CAMERA = { back: 3.6, near: 0.5, gap: 0.5, feel: [-0.5, -0.25, 0.25, 0.5], in: 9, out: 5 };

// The two ways to play. The story for each lives in src/story.js.
export const MODE_ORDER = ['guard', 'storm', 'delve'];
export const MODES = {
  delve: { name: 'Inside the Keep', goal: 'Take the unicorn through the keep. Find the key, find the throne room, and take the bean from the chief.' },
  guard: { name: 'Guard the Unicorn', goal: 'Protect the unicorn from ten waves of orcs.' },
  storm: { name: 'Storm the Fortress', goal: 'Break down the door of the orc keep, and get inside. Keep the unicorn safe while you do.' },
};

// Storm the Fortress. The orcs have a fort at the north end of the clearing, and it takes up
// nearly half of it: a huge keep in a wide yard, a tall fence of logs around the yard, a gate,
// watchtowers out in front, and two more inside to guard the keep. War parties come out of the
// gate and go for the unicorn until somebody gets into the keep.
// The keep itself cannot be knocked down. Its door can: the keep's health is the door's. When
// the door is down, the first animal to walk in through the doorway wins the raid.
export const FORT = {
  // `door` is half the width of the doorway, which faces the gate. `scale` is how high up fluff is aimed.
  keep: { name: 'Keep door', x: 0, z: -27, radius: 6.5, hp: 600, scale: 2.8, score: 1000, beans: 0, door: 2.1 },
  gate: { name: 'Gate', radius: 3.4, hp: 260, scale: 2.9, score: 300, beans: 20 },
  // Fluff is what knocks a fort down. The logs are thick, and dragon fire only scorches them:
  // anything a dragon does to the fort does this share of its usual harm. Without this, one
  // super dragon knocks the whole fort down by itself while everybody watches.
  dragonHarm: 0.3,
  watch: {
    name: 'Watchtower', radius: 1.25, hp: 70, scale: 2.4, score: 150, beans: 12,
    spots: [[-11, -5], [11, -5], [-23, -13], [23, -13]], // out in front of the fence
    // Two more stand in the yard, either side of the way to the keep. Nothing can reach them
    // until the gate is down, and they shoot at nobody outside.
    yard: [[-9.5, -16.5], [9.5, -16.5]],
    range: 15, // the archer on top shoots at players this close
    every: 2.8,
    height: 4.1,
  },
  // Two trebuchets stand in the yard, behind the fence, where nothing can touch them until the
  // gate is down. Every so often each one flings an orc over the fence at the nearest animal:
  // `fling` in DIFFICULTY says how often. A ring on the ground shows where the orc will come
  // down. Anyone under it is flattened. The orc gets up dizzy, and then goes for whoever is
  // nearest. A trebuchet can throw a long way, but not as far as the unicorn: an animal that
  // stays back to guard is out of reach, and gets no orcs dropped on it.
  treb: {
    name: 'Trebuchet', radius: 1.9, hp: 80, scale: 3.0, score: 200, beans: 15,
    spots: [[-11.5, -21], [11.5, -21]],
    range: 31, near: 9, // how far it throws, and how near
    first: 14, // seconds after the horn before the first orc is flung
    flight: 2.7, scatter: 2.2,
    crush: 2.1, damage: 7, knock: 9, // what landing on an animal does
    stun: 1.5, // how long the orc sits and looks at the stars
    tough: 1, // a flung orc is as tough as one from the first war party, however long the raid has gone on
    types: ['grunt', 'runner', 'grunt'], // who is flung, in turn
    sniff: 15, patience: 12, rest: 5, // a flung orc hunts animals the way a warg does
  },
  // What the engineers build when there is no fort to look after: see ENGINEER.
  bombard: { name: 'Bombard Tower', radius: 1.4, hp: 90, scale: 2.6, score: 120, beans: 9 },
  drum: { name: 'Drum Tower', radius: 1.25, hp: 60, scale: 2.4, score: 80, beans: 6 },
  // And two things that stand about inside the keep: see DELVE.
  sentry: { name: 'Crossbow', radius: 0.75, hp: 12, scale: 1.2, score: 30, beans: 3 },
  keg: { name: 'Powder Keg', radius: 0.6, hp: 1, scale: 0.9, score: 0, beans: 0 },
  // The fence of logs stands this far from the middle of the keep. It runs from one side of the
  // gate, around the front, and off into the trees. `from` and `to` are angles.
  fence: { ring: 17.5, from: 0.2, to: 2.62, steps: 11, radius: 0.6, height: 99 },
  // In a raid the unicorn stands well back from the fort, on the far side of the clearing's middle.
  home: { x: 0, z: 16 },
  keepOut: 15, // nothing else stands this close to the gate
  alone: 1.2, // an animal that raids alone gets this much longer between war parties: 1.2 is a fifth longer
  firstParty: 6, // seconds after the horn. How long between parties depends on how angry the orcs are: see DIFFICULTY.
  // When a watchtower falls, the orcs let the wargs out, and they go for whoever knocked it down.
  // This is how many, for a wolf pack of the smallest size: DIFFICULTY says how many packs.
  dogs: { type: 'warg', count: 1, at: 0.6, every: 0.9 },
  // After the last party in the list, it comes again and again, with this many more orcs in it
  // each time: 0.03 is three in a hundred. So a team that dawdles is in for it in the end, dragons
  // or no dragons. Twice this was tried, and the bots lost nearly every Grim raid.
  grow: 0.03,
  toughest: 14, // the orcs stop getting tougher after this many parties. After that there are only more of them.
  // War parties, in the same form as waves. After the last one, it repeats, and the orcs keep getting tougher.
  parties: [
    [{ type: 'grunt', count: 4, at: 0, every: 1.6 }],
    [{ type: 'grunt', count: 5, at: 0, every: 1.5 }, { type: 'runner', count: 3, at: 3, every: 1.0 }],
    [{ type: 'grunt', count: 5, at: 0, every: 1.4 }, { type: 'warg', count: 2, at: 4, every: 2.5 }],
    [{ type: 'grunt', count: 6, at: 0, every: 1.3 }, { type: 'archer', count: 2, at: 3, every: 2.2 }, { type: 'runner', count: 3, at: 6, every: 0.9 }],
    [{ type: 'brute', count: 1, at: 0, every: 1 }, { type: 'grunt', count: 6, at: 2, every: 1.3 }, { type: 'warg', count: 2, at: 6, every: 2.0 }, { type: 'engineer', count: 1, at: 4, every: 1 }],
    [{ type: 'mage', count: 1, at: 0, every: 1 }, { type: 'captain', count: 1, at: 0.5, every: 1 }, { type: 'grunt', count: 7, at: 1, every: 1.2 }, { type: 'runner', count: 4, at: 5, every: 0.8 }],
    [{ type: 'brute', count: 2, at: 0, every: 5 }, { type: 'archer', count: 3, at: 2, every: 1.8 }, { type: 'grunt', count: 6, at: 3, every: 1.2 }, { type: 'warg', count: 3, at: 7, every: 1.6 }, { type: 'sapper', count: 1, at: 5, every: 3 }],
    [{ type: 'necro', count: 1, at: 0, every: 1 }, { type: 'captain', count: 1, at: 0.5, every: 1 }, { type: 'grunt', count: 7, at: 1, every: 1.2 }, { type: 'archer', count: 3, at: 4, every: 1.8 }, { type: 'engineer', count: 1, at: 5, every: 1 }],
    [{ type: 'giant', count: 1, at: 0, every: 5 }, { type: 'brute', count: 1, at: 3, every: 5 }, { type: 'mage', count: 1, at: 1, every: 1 }, { type: 'grunt', count: 8, at: 2, every: 1.1 }, { type: 'runner', count: 5, at: 5, every: 0.8 }, { type: 'archer', count: 2, at: 8, every: 1.8 }, { type: 'captain', count: 1, at: 3, every: 1 }],
    [{ type: 'brute', count: 3, at: 0, every: 4 }, { type: 'necro', count: 1, at: 1, every: 1 }, { type: 'grunt', count: 8, at: 2, every: 1.1 }, { type: 'warg', count: 4, at: 5, every: 1.5 }, { type: 'archer', count: 3, at: 8, every: 1.8 }, { type: 'captain', count: 1, at: 3, every: 1 }, { type: 'engineer', count: 1, at: 6, every: 1 }, { type: 'sapper', count: 2, at: 7, every: 3 }],
  ],
  // When the keep is half knocked down, the chief comes out with a guard. He has not had
  // eight waves to work himself up, so he is not as tough as usual.
  chiefHp: 0.375,
  lastStand: [{ type: 'chief', count: 1, at: 1.5, every: 1 }, { type: 'grunt', count: 5, at: 0, every: 0.8 }],
};

// Inside the Keep. The team is indoors, in a maze of stone passages: see src/sim/maze.js.
// The unicorn comes too: it will not be left outside, so the team has to see it safely through.
// There are orcs in the passages, a key that one of their captains carries, chests, and a
// locked throne room where the chief sits on the bean. The orcs go for the unicorn, as they
// always do, and if its health runs out the game is lost.
export const DELVE = {
  cells: 9, // the maze is this many cells each way
  size: 7, // and each cell is this wide. The world is made big enough to hold it: see Game.arena.
  wall: { radius: 0.5, height: 6 },
  loops: 0.14, // the share of walls that are taken out, so there is more than one way round
  rooms: 5, // rooms, each four cells big
  throne: { wide: 3, deep: 2 }, // the throne room, in cells
  // An orc stands about until an animal comes this close, in plain sight. Then it goes for the
  // animal, and shouts, and every orc that close to it comes too.
  notice: 11,
  shout: 7,
  // Who stands guard. A post is a cell with orcs in it. `depth` is how far into the maze a post
  // is, from 0 at the way in to 1 at the far end: each list is for posts at least that deep.
  // The posts of a list take its groups in turn. Each group is [kind, how many].
  posts: 0.5, // the share of cells that are posts
  garrison: [
    { depth: 0, groups: [[['grunt', 2]], [['runner', 3]], [['grunt', 1], ['archer', 1]]] },
    { depth: 0.35, groups: [[['grunt', 3]], [['grunt', 2], ['archer', 1]], [['warg', 2]], [['brute', 1]], [['runner', 3], ['grunt', 1]], [['sapper', 1], ['grunt', 2]]] },
    { depth: 0.65, groups: [[['brute', 1], ['grunt', 2]], [['grunt', 3], ['archer', 2]], [['mage', 1], ['grunt', 3]], [['warg', 3]], [['brute', 2]], [['sapper', 2], ['grunt', 2]]] },
  ],
  room: [['captain', 1], ['grunt', 3], ['archer', 1]], // every room has a captain and his squad
  keyGuard: [['captain', 1], ['grunt', 2]], // the first captain here carries the key
  court: [['chief', 1], ['brute', 2], ['archer', 3], ['mage', 1], ['warg', 2]], // who is in the throne room
  hp: 1.1, // how much health every orc in here has, next to an orc of the first wave outside
  tough: 0.9, // and the orcs at the far end have this much more again than the ones by the door
  chiefHp: 1.1, // the chief, next to the chief of the tenth wave
  chests: 6, // each one is worth an upgrade, and some beans
  chestBeans: 15,
  doorReach: 3.6, // an animal this close to the throne room door opens it, if the team has the key
  // What the orcs have left about the place, to make life hard for visitors.
  // Spikes lie across a passage, from wall to wall. They come up out of the floor and go down
  // again, over and over: `down` seconds flat, `warn` seconds of rattling, `up` seconds up.
  // Walk over while they are down, or jump them. They hurt orcs too. The unicorn steps over
  // them without looking: its hooves are harder than they are.
  spikes: { count: 7, depth: 0.9, down: 2.2, warn: 0.6, up: 1.0, damage: 9, orcDamage: 2, orcStun: 0.4, clear: 0.45 },
  // A crossbow on a stand, at the end of a passage. It shoots at any animal it can see. Jump
  // the bolt, or sidestep it, and fluff the crossbow to bits.
  sentries: { count: 4, range: 17, every: 2.3, height: 1.0 },
  // Powder kegs stand about in the passages. One fluff sets a keg off, and the bang takes
  // every orc near it. It takes animals too, so do not stand next to one.
  kegs: { count: 8, fuse: 0.35, radius: 3.4, orcs: 12, damage: 8, unicorn: 4 },
  // A fountain, in a room. The first time an animal comes up to one, everybody gets their
  // health back, and the unicorn gets a good drink. Then it runs dry.
  fountains: { count: 2, reach: 2.2, unicorn: 12 },
  bearTraps: 5, // bear traps, like the ones the engineers set
  powerups: 5, // and powerups, down the dead ends
  // The unicorn follows whichever animal is nearest, and stops this far short of it. When no
  // orc is awake it gets its health back, `rest` each second.
  // It will not walk towards trouble: with an orc awake this close, and in sight, it stays where it is.
  // And in here, with no ring of dragons round it and orcs round every corner, a club does it only
  // this share of the usual harm. `npm run balance delve` shows what a change to it does.
  unicorn: { speed: 5.2, follow: 3.4, rest: 0.6, wary: 13, hide: 0.3 },
  // Half the orcs go for the unicorn, to get their bean back, and so do the brutes and the
  // chief. The other half go for the animals, and so do sneaks and wargs. An orc that is after
  // the bean turns on an animal only if the animal is this much nearer, through the maze.
  bean: 6,
  // A super dragon cannot fly in here. It walks behind the animal that made it, and it can
  // knock a hole in a wall.
  // Anybody can whistle for it and ride it along the floor. It is slower than in the open air,
  // it has to go round the walls like everybody else, and it is low enough that clubs can reach
  // its rider. `girth` is how much room it needs.
  // It walks well behind, a little to one side: far enough back to be out of the way of a camera that follows its animal.
  super: { size: 0.55, behind: 5.4, side: 0.8, hover: 1.7, speed: 11, ride: 0.85, girth: 1.0 },
  rideBlurb: 'Whistle, and a super dragon comes for you to climb on. It carries you down the passages, and bashes walls when you press build.',
  bash: { name: 'Bash a Wall', blurb: 'Your super dragon knocks a hole in the wall in front of you.', cooldown: 25, reach: 5.5 },
};

// How angry the orcs are. `count`, `hp`, `damage`, and `speed` are things to multiply by: how
// many orcs there are, how much health they have, how hard they hit, and how fast they walk.
// `text` tells the players what they are in for.
// `rage` is what Grim orcs have and the others do not: every one of them is in a rage from the
// moment it turns up, as if a captain had just shouted at it, and the rage never wears off.
// See LEADER for what a rage does. It goes on top of `damage` and `speed`, which is why Grim's
// are no more than Normal's. Orcs that fast are on the unicorn before a team has saved up for
// its second dragon, so a Grim game starts with enough beans for two.
// `raid` is for Storm the Fortress: `fort` is how sturdy the fort is, on top of `hp`. `every` is
// the seconds between war parties. `dogs` is how many wargs are let out when a watchtower falls.
// `fling` is the seconds between the orcs that each trebuchet throws. The trebuchets are two more
// things to knock down, and their orcs get in the way, so `fort` is a little lower than it was
// before there were any: a raid takes about as long as it did.
// Normal used to be a stroll, and Grim was not much more: a team that knew the game won nearly
// every time, and so did the bots. `npm run balance` shows what a change here does. With these
// numbers, bots that never stop to rest win a little over half their games of Guard the Unicorn
// on Normal, and about one in four on Grim. Bots that dawdle lose most of both.
export const DIFFICULTY = {
  easy: {
    label: 'Gentle', text: 'Fewer orcs, and softer ones. A good first game.',
    count: 0.75, hp: 0.75, damage: 0.6, speed: 0.95, startBeans: 70, raid: { fort: 0.72, every: 38, dogs: 0, fling: 50 },
  },
  normal: {
    label: 'Normal', text: 'A proper fight. There are plenty of orcs, and they are tough.',
    count: 1.15, hp: 1.2, damage: 1.25, speed: 1.05, startBeans: 35, raid: { fort: 0.92, every: 34, dogs: 0, fling: 28 },
  },
  hard: {
    label: 'Grim', text: 'Every orc is in a rage from the start, and it never wears off. They are much faster, and they hit much harder. A warg can outrun you.',
    count: 1.15, hp: 1.2, damage: 1.25, speed: 1.0, startBeans: 40, rage: true, raid: { fort: 1.05, every: 31, dogs: 2, fling: 26 },
  },
};

// Where the game is played. `obstacles` are the solid things in the clearing: `r` is how wide
// each one is and `h` is how tall. A player can jump over anything shorter than their jump.
// Every place has long walls too: see WALL.
// Every place helps the team in one way and hinders it in another: `buff` and `debuff`.
// Each has a name, a line to tell the players, and the numbers the rules use. Those numbers
// are all things to multiply by:
//   zapRange    how far the unicorn's lightning reaches
//   aimRange    how far away aim help can find an orc
//   dragonRange how far every dragon can reach
//   uniRegen    how fast the unicorn gets its health back when it is resting
//   chillTime   how long an orc stays slowed
//   orcHp       how much health orcs have
//   fire        how hard fire hits: Ember Dragons, fire fluff, and anything that burns
//   orcSpeed    how fast orcs walk
// `terrain` is what the ground does there, in Guard the Unicorn: see TERRAIN.
// The look of each place lives in src/gfx/places.js.
export const PLACE_ORDER = ['forest', 'wasteland', 'tundra', 'volcano'];
export const PLACES = {
  forest: {
    name: 'Haunted Forest',
    blurb: 'Moonlight, tombstones, and rainbows.',
    buff: { name: 'Rainbow Light', text: "The unicorn's lightning reaches farther.", zapRange: 1.3 },
    debuff: { name: 'Dark Woods', text: 'Aim help does not reach as far in the dark.', aimRange: 0.75 },
    terrain: ['tar', 'spring', 'tar', 'spring'],
    obstacles: [
      { kind: 'tomb', r: 0.7, h: 1.15 }, { kind: 'tomb', r: 0.7, h: 1.15 }, { kind: 'rock', r: 1.2, h: 1.0 },
      { kind: 'stump', r: 0.85, h: 0.75 }, { kind: 'tree', r: 0.8, h: 99 },
    ],
  },
  wasteland: {
    name: 'Barren Wasteland',
    blurb: 'Dust, bones, and a low red sun.',
    buff: { name: 'Open Ground', text: 'Dragons can see farther, and reach farther.', dragonRange: 1.15 },
    debuff: { name: 'Nothing Grows', text: 'The unicorn gets its health back at half the speed.', uniRegen: 0.5 },
    terrain: ['tar', 'vent', 'tar'],
    obstacles: [
      { kind: 'rock', r: 1.2, h: 1.0 }, { kind: 'bones', r: 0.9, h: 0.9 }, { kind: 'spire', r: 1.0, h: 99 },
      { kind: 'rock', r: 1.2, h: 1.0 }, { kind: 'tree', r: 0.8, h: 99 },
    ],
  },
  tundra: {
    name: 'Frozen Tundra',
    blurb: 'Snow, ice, and northern lights.',
    buff: { name: 'Bitter Cold', text: 'An orc that is slowed stays slowed for half again as long.', chillTime: 1.5 },
    debuff: { name: 'Thick Furs', text: 'The orcs are wrapped up warm, and have a little more health.', orcHp: 1.06 },
    terrain: ['ice', 'tar', 'ice'],
    obstacles: [
      { kind: 'snowman', r: 0.8, h: 99 }, { kind: 'rock', r: 1.2, h: 1.0 }, { kind: 'stump', r: 0.85, h: 0.75 },
      { kind: 'crystal', r: 0.8, h: 99 }, { kind: 'tree', r: 0.8, h: 99 },
    ],
  },
  volcano: {
    name: 'Smoking Volcano',
    blurb: 'Black rock, glowing cracks, and ash.',
    buff: { name: 'Hot Rock', text: 'Fire burns hotter. Ember Dragons and fire fluff hit harder.', fire: 1.3 },
    debuff: { name: 'Hot Feet', text: 'The orcs hurry over the hot ground, and walk a little faster.', orcSpeed: 1.1 },
    terrain: ['vent', 'tar', 'vent', 'tar'],
    obstacles: [
      { kind: 'rock', r: 1.2, h: 1.0 }, { kind: 'spire', r: 1.0, h: 99 }, { kind: 'bones', r: 0.9, h: 0.9 },
      { kind: 'crystal', r: 0.8, h: 99 }, { kind: 'tree', r: 0.8, h: 99 },
    ],
  },
};

export const ANIMALS = ['bunny', 'kitten', 'bear', 'fox'];
export const ANIMAL_NAMES = { bunny: 'Bunny', kitten: 'Kitten', bear: 'Bear Cub', fox: 'Fox Kit' };

// What a player can build besides dragons, and what each thing is called. Used by the HUD
// and the renderer to name things. `buildSpec` gives the name, the blurb, and the cost.
const OTHER_BUILDS = { barricade: BARRICADE, cannon: CANNON, cushion: CUSHION, super: SUPER };
export const buildSpec = (type) => {
  const d = OTHER_BUILDS[type] || DRAGONS[type];
  return { name: d.name, blurb: d.blurb, cost: Array.isArray(d.cost) ? d.cost[0] : d.cost };
};
export const buildName = (type) => (type === 'ride' ? SUPER.ride.name : type === 'bash' ? DELVE.bash.name : buildSpec(type).name);

// Scarf colors, one per player seat. The first is the lime accent.
export const PLAYER_COLORS = ['#32CD32', '#3FA9F5', '#FFC83D', '#C77DFF'];

// The words of the story. Every place has its own tale, told in three parts: first you guard
// the unicorn, then you storm the orcs' fortress, and then you go inside the keep for the bean.
// The numbers for both live in src/sim/config.js.

export const STORY = {
  forest: {
    chief: 'Chief Grumblegut',
    guard: {
      title: 'The Midnight Snack',
      intro: [
        'The orcs of the Haunted Forest kept a sacred bean on a mossy altar. Last night the unicorn ate it.',
        'The orcs want their bean back, and it is still inside the unicorn.',
      ],
      beats: [
        'Torches flicker between the tombstones.',
        'The orcs have checked the altar again. Still no bean.',
        'Something howls in the graveyard.',
        'The orcs stop asking nicely. They never started.',
        'A cold fog creeps out of the crypts.',
        'Bats pour out of the crypts. Somebody has been reading the wrong sort of book.',
        'The unicorn hiccups. The bean glows.',
        'The whole forest is awake now, and cross.',
        'The orcs have run out of patience. They did not bring much.',
        'The trees shake. Chief Grumblegut has come for his bean.',
      ],
      win: 'The orcs trudge home through the graveyard. The bean is gone for good. The unicorn burps, unrepentant.',
      lose: 'The orcs carry their bean back to its altar. It is a little chewed.',
    },
    storm: {
      title: 'Seconds',
      intro: [
        'The orcs had a spare bean all along. They keep it in a fort at the edge of the forest.',
        'The unicorn found out. It has been staring at the fort since breakfast.',
      ],
      win: 'The door of the keep is down, and you are through it. The spare bean is somewhere inside. The unicorn pushes past you. It can smell it.',
      lose: 'While you were busy at the fort, the orcs fetched the first bean back. Now they have two.',
    },
    delve: {
      title: 'The Crypt',
      intro: [
        'Inside, the keep is all stone passages, cobwebs, and torches. The spare bean is in the throne room, and the throne room is locked.',
        'One of the captains has the key. Chief Grumblegut is sitting on the bean.',
      ],
      win: 'Chief Grumblegut topples off his throne. You carry the spare bean out to the unicorn, who eats it in one bite and looks around for a third.',
      lose: 'The orcs have the unicorn cornered in the crypt, and the first bean back. They shut what is left of the door behind you.',
    },
  },

  wasteland: {
    chief: 'Warlord Dustbelly',
    guard: {
      title: 'The Last Bean',
      intro: [
        'Nothing grows in the Barren Wasteland. The Dustbelly orcs had one bean left, and they were saving it for a feast.',
        'The unicorn found it first. Now the feast is inside the unicorn, and the orcs are coming to dinner.',
      ],
      beats: [
        'Dust rises on the horizon.',
        'The Dustbellies have brought forks.',
        'Wargs lope out of the dunes.',
        'The low sun glints on arrowheads.',
        'A dust devil walks in, carrying a staff.',
        'A thin orc in black whistles, and the red sky fills with bats.',
        'The orcs have not eaten since Tuesday.',
        'Bones rattle. The whole clan is here.',
        'The Dustbellies bang their empty pots. It is nearly dinner time.',
        'Warlord Dustbelly has tucked in his napkin.',
      ],
      win: 'The Dustbellies go home hungry. The unicorn feels a little bad about it, and then it does not.',
      lose: 'The Dustbellies have their feast after all. One bean, shared forty ways.',
    },
    storm: {
      title: 'The Pantry',
      intro: [
        'It turns out the Dustbellies have a pantry. It is a fort of logs and bones, and there is a bean in it.',
        'The unicorn would like a word with the pantry.',
      ],
      win: 'The pantry door is down, and you are in. It is bigger inside than it looks, and the bean is not on the first shelf.',
      lose: 'The pantry stays shut, and the orcs have added the first bean to it.',
    },
    delve: {
      title: 'The Larder',
      intro: [
        'The Dustbellies built their pantry like a maze, so that nobody could raid it at night. Not even the Dustbellies.',
        'A captain has the key to the back room. Warlord Dustbelly is in there with the bean, guarding it from himself.',
      ],
      win: 'Warlord Dustbelly gives up the bean. The unicorn eats it, three onions, and a boot.',
      lose: 'The Dustbellies have their bean back, and the larder is shut again. They have counted everything in it.',
    },
  },

  tundra: {
    chief: 'Jarl Frostbottom',
    guard: {
      title: 'The Thousand-Year Mint',
      intro: [
        'The orcs of the Frozen Tundra kept their sacred bean on ice for a thousand years. The unicorn thought it was a mint.',
        'Now the orcs are marching across the snow, and they are not coming to offer another.',
      ],
      beats: [
        'Footprints appear in the snow. Large ones.',
        'The northern lights flicker. The orcs do not stop to look.',
        'Wargs love the snow. It is the only thing they love.',
        'Arrows whistle out of the white.',
        'The snow starts falling sideways. That is not weather.',
        'Something flaps down out of the northern lights. A lot of somethings.',
        'The unicorn breathes out a little cloud. It smells of bean.',
        'The ice groans under a great many boots.',
        'The wind drops. Every orc on the ice is looking at the unicorn.',
        'Jarl Frostbottom has waited a thousand years for that bean.',
      ],
      win: 'The orcs march home across the snow. A thousand years of careful freezing, gone in one gulp.',
      lose: 'The orcs put their bean back on ice. They will guard it better for the next thousand years.',
    },
    storm: {
      title: 'The Icehouse',
      intro: [
        'The orcs have a second bean in their icehouse, frozen even longer than the first.',
        'The unicorn has heard that the old ones are the best.',
      ],
      win: 'The icehouse door is down, and you are in. It is even colder inside. The bean is in the deep freeze, at the back.',
      lose: 'The icehouse stands, and the first bean is back inside it, next to the second.',
    },
    delve: {
      title: 'The Deep Freeze',
      intro: [
        'The icehouse goes on and on: passage after passage, every one with frost on the walls.',
        'The deep freeze is locked, and a captain has the key. The chief is in there, keeping the bean cold by sitting on it.',
      ],
      win: 'The chief slides off the bean. The unicorn licks it like a lolly, and makes it last.',
      lose: 'The orcs have their bean back on ice, and they slide you out of the door after it.',
    },
  },

  volcano: {
    chief: 'Chief Cinderbelch',
    guard: {
      title: "The Volcano's Dinner",
      intro: [
        'Once a year the orcs feed a sacred bean to the Smoking Volcano, to keep it quiet. This year the unicorn ate the bean first.',
        'The volcano is grumbling, and so are the orcs.',
      ],
      beats: [
        'The ground rumbles. The volcano has noticed.',
        'Ash drifts down. The orcs climb up.',
        'Wargs run across the hot rock without a yelp.',
        'Arrows hiss through the falling ash.',
        'Smoke gathers where no fire burns.',
        'Bats rise out of the smoke, though there is no cave for miles.',
        'The volcano rumbles again. It sounds hungry.',
        'The cracks in the ground glow brighter.',
        'The ash falls thick. The orcs come on through it anyway.',
        'Chief Cinderbelch has to feed the volcano something. He would like it to be the bean.',
      ],
      win: 'The orcs slink off. The volcano grumbles, rolls over, and goes back to sleep. It was never that hungry.',
      lose: 'The orcs toss the bean into the volcano. The volcano says thank you, in its way.',
    },
    storm: {
      title: 'The Roasting House',
      intro: [
        "The orcs keep next year's bean in a fort on the slope, toasting gently.",
        'The unicorn has never tried a toasted one.',
      ],
      win: 'The door is down, and you are in. The roasting house is hot, and it smells wonderful.',
      lose: "The orcs have both beans now. The volcano will eat well this year, and the unicorn will not.",
    },
    delve: {
      title: 'The Oven',
      intro: [
        'The roasting house is a maze of hot stone passages, built so that the smell cannot find its way out.',
        'The bean is toasting in the oven room. A captain has the key, and the chief is turning the bean with a very long fork.',
      ],
      win: 'The chief drops his fork. The bean is warm, crisp, and gone.',
      lose: 'The orcs have their bean back, and they show you the door. It is the hot side of it.',
    },
  },
};

// What each new wave brings, in Guard the Unicorn. These are hints, and are the same in every place.
export const WAVE_HINTS = [
  'The orcs form up at the trees, then march in together.',
  'Sneaks are quick, and they come around the side.',
  'Warg Riders! They hunt fluffy animals. Jump clear of the teeth.',
  'Archers, Brutes, a Captain, and a Demolition Orc with a barrel of powder. Fluff it before it gets to your dragons.',
  'A Mage, with fog, sleep, shields, and bolts of magic. And an Engineer, who builds towers.',
  'A Necromancer. It hangs back and sends bats. Fluff it, and the bats drop.',
  'Three sides, and a Giant, with archers in a carriage on its back.',
  'Two Mages, and more barrels of powder. The orcs are apoplectic.',
  'Everything at once. The orcs are beside themselves.',
  'The chief is here. He is incandescent.',
];

// What each new war party brings, in Storm the Fortress. After the last line, it is all of the above.
export const PARTY_HINTS = [
  'A war party heads for the unicorn. Do not leave it alone.',
  'Sneaks are quick, and they come around the side.',
  'Warg Riders! Jump clear of the teeth.',
  'Archers. Sidestep their arrows.',
  'A Brute, and an Engineer. It can put a fallen watchtower back up, but only once.',
  'A Mage and a Captain. Fog, magic shields, and a great deal of shouting.',
  'A big party, with a Demolition Orc in it. Mind your dragons.',
  'A Necromancer. Fluff it, and its bats drop too.',
  'A Giant, with archers on its back. The orcs are throwing everything they have.',
  'And then some.',
];

// Things the game says when something happens. One line of each list is picked at random.
export const QUIPS = {
  waveClear: [
    'The orcs have gone away to have a think.',
    'The orcs are regrouping. It involves a lot of pointing.',
    'Somewhere in the trees, an orc is being blamed.',
    'The unicorn looks very pleased with itself.',
    'The orcs will be back. They left their lunch.',
    'An orc is writing all of this down. It cannot write.',
  ],
  warCry: [
    'A Captain is shouting. The orcs who heard him are furious.',
    'The Captain said something rude about fluff. The orcs agree, loudly.',
    'The Captain is waving his flag. The orcs near him see red.',
  ],
  shield: [
    'A Mage gave the orcs magic shields. Fluff the Mage, and they all pop.',
    'The orcs have bubbles on. Burst them, or fluff the Mage.',
  ],
  stompMiss: [
    'The chief stomped on nothing. He is pretending he meant to.',
    'A mighty stomp, and nobody under it.',
    'The chief has hurt his foot.',
  ],
  stompHit: ['STOMP. Next time, jump.', 'Flattened. Jump when the ring closes in.'],
  fortStart: [
    'An Engineer is building a watchtower. Nobody said it could.',
    'Hammering. An Engineer is putting up a tower to shoot the unicorn.',
  ],
  fortRebuild: ['An Engineer is putting a watchtower back up. The cheek of it.', 'Hammering at the fort. A watchtower is going back up.'],
  fortBuilt: ['The watchtower is finished. The Engineer is very proud of it.', 'A new watchtower, with an archer on top. Knock it down.'],
  builtDown: [
    'The tower is firewood. The Engineer is taking it personally.',
    'Down it comes. The Engineer had not finished the paperwork.',
    'That tower took ages. It lasted no time at all.',
  ],
  kettle: ['An orc went off like a kettle. Fire and ice do not mix.', 'Whistle! That orc was on fire and frozen at the same time.', 'The orcs are boiling. One of them is, anyway.'],
  hicBlast: ['HIC! The orcs near the unicorn went flying.', 'A mighty hiccup. The unicorn looks as surprised as anyone.', 'HIC! That one had some bean in it.'],
  mount: ['All aboard.', 'Hold on to the spines.', 'Seat belts are not provided.', 'Up, up, and away.'],
  hopOff: ['Wheee!', 'Geronimo!', 'Mind the landing.', 'Thank you for flying.'],
  bash: ['Who needs doors?', 'It was a load-bearing wall. It is not any more.', 'A shortcut.', 'Knock knock.'],
  // The ways the animals help each other, said the first time each one happens.
  teamFluff: ['Team fluff! Two animals on one orc hit half again as hard.', 'Two of you on one orc. That is team fluff, and it hits harder.'],
  friendFluff: ['Fluff is soft. It does a friend good.', 'A faceful of fluff. Just what the doctor ordered.'],
  trapHelp: ['Four paws are better than two.', 'That is what friends are for.', 'Out you come.'],
  trapBear: ['The Bear Cub had it open in no time.', 'Bears know all about these.'],
  trapStart: ['An Engineer is setting a bear trap. Watch where you tread.', 'An Engineer is up to something on the ground. It has teeth.'],
  trapSet: ['A bear trap is set, with a cupcake in it. Jump over it.', 'There is a bear trap out there. The cupcake is not real.'],
  trapped: ['Snap! It was not a real cupcake.', 'Snap! Caught in a bear trap.', 'Snap! Should have jumped.'],
  trapBear: ['Bear traps do not work on bears. Nobody told the orcs.', 'Snap. The Bear Cub has seen these before.', 'The Bear Cub ate the cupcake. It says it was real enough.'],
  trapSprung: ['Snap! That trap is no use to anyone now.', 'One bear trap, set off. Nobody in it.'],
  trapOrc: ['An orc landed in its own bear trap.', 'Snap! That was an orc. The Engineer is in trouble.', 'An orc has found the bear trap, foot first.'],
  wallStart: ['An Engineer is putting up a log wall. Fluff will not go through it.', 'Hammering. An Engineer is building a wall too tall to jump.'],
  wallBuilt: ['A log wall is up. Throw enough fluff at it and it comes down.', 'The Engineer has built a wall. You cannot jump it, but you can knock it over.'],
  wallOwnGoal: ['A Brute walked straight through the log wall. The Engineer is not speaking to it.', 'The orcs knocked down their own wall. Nobody explained it to the Brute.'],
  wallFluffed: ['The log wall is firewood.', 'Down comes the log wall.', 'Timber!'],
  grim: [
    'The orcs are in a rage today, every one of them. They are faster, and they hit harder.',
    'Grim orcs. They got out of bed furious, and they will stay that way.',
    'Every orc out there is seeing red. They run, and they hit hard.',
  ],
  dogs: ['The orcs have let the wargs out.', 'Somebody opened the kennel. Jump!', 'Wargs! The orcs were saving those.'],
  // Powerups, and the things the team builds.
  powerup: ['A powerup! Walk over it to pick it up.', 'Something shiny is lying about. Go and tread on it.'],
  cushion: ['PFFFRRRT. The orcs are mortified.', 'An orc trod on a whoopee cushion. Nobody is owning up.', 'That was the cushion. The orcs say it was the Brute.'],
  cannonDown: ['A cannon has been blown to bits. There is fluff everywhere.', 'One fluff cannon, wrecked. The orcs are pleased with themselves.'],
  // The orcs' new tricks.
  fuse: ['A Demolition Orc has lit its fuse. Run!', 'Fizz. That barrel is about to go. Get away from it.'],
  barrelDrop: ['It dropped its barrel, and the barrel is still lit. Stand back.', 'One barrel of powder, lying about, lit. The orcs near it have not noticed.'],
  spill: ['The Giant is down. The archers are climbing out of the wreck.', 'Timber! There were archers on that Giant, and now there are archers on the ground.'],
  bolt: ['A Mage is throwing bolts of magic. Step aside late, or get behind something.', 'Magic! The bolt bends after you, but it cannot turn sharply.'],
  boltHit: ['A bolt of magic. Your paws feel heavy.', 'Zapped. Everything is slow for a moment.'],
  charge: ['A Brute is pawing the ground. Get out of its way!', 'A Brute has its head down. It charges in a straight line: step aside.'],
  chargeHit: ['Flattened by a Brute. Next time, step aside.', 'Oof. That was a Brute, at full speed.'],
  fling: ['The trebuchets are throwing orcs. Watch for the ring, and do not stand in it.', 'Incoming orc! The red ring is where it lands.'],
  flungHit: ['An orc landed on somebody.', 'Squashed, by an orc out of the sky.'],
  shell: ['A bombard tower is shelling you. Get out of the red ring.', 'Incoming! The ring on the ground is where the shell lands.'],
  bombardStart: ['An Engineer is building a bombard tower. It will shell you from a long way off.', 'Hammering. That is going to be a tower with a mortar on it.'],
  bombardBuilt: ['The bombard tower is finished. Watch for rings on the ground, and knock it down.', 'A mortar, on a tower. The Engineer has outdone itself.'],
  drumStart: ['An Engineer is building a drum tower.', 'Hammering. Something large and round is going up.'],
  drumBuilt: ['A drum tower. Orcs that can hear it shrug off a quarter of all harm. Knock it down.', 'BOOM, boom, boom. The orcs near that drum are harder to hurt.'],
  drum: ['The orcs are marching to a drum. They are harder to hurt while they can hear it.', 'That drum makes the orcs tougher. Knock the tower down.'],
  // What the ground does.
  tarFire: ['The tar pit is on fire, and so is everything in it.', 'Whoosh. Tar burns. So do orcs.'],
  spring: ['Boing! A bouncy toadstool.', 'Wheee! That toadstool is good for getting over things.'],
  vent: ['A steam vent is rumbling. Do not stand on it.', 'Hiss. That hole in the ground is about to blow.'],
  // Inside the keep.
  spiked: ['Spikes! Wait for them to go down, or jump them.', 'Ow. The spikes come up and go down. Time it, or jump.'],
  sentryDown: ['The crossbow is in bits.', 'One crossbow, fluffed to pieces.'],
  dizzy: ['Dizzy!', 'Bonk!', 'Seeing stars!', 'Whoops!', 'Oof!', 'Wobbly!'],
};

// What the orcs say. Every so often one of them gets a caption bubble over its head. Which
// list the line comes from depends on what is happening to that orc. Lists named after a kind
// of orc are things only that kind says. None of it changes the game.
export const BUBBLES = {
  march: [
    'Are we there yet?', 'Left. Left. Left, right, left.', 'I was told there would be snacks.', 'My feet hurt.',
    'Who has the map?', 'It is only a bean.', 'I miss the bean.', 'Why is it always a unicorn?', 'I left the stove on.',
    'This club is new.', 'Has anyone seen my other sock?', 'I could have been a baker.', 'Does this make my head look big?',
    'I need the toilet.', 'Nobody told me it was fluffy.', 'What does a bean even do?', 'I wanted to be in the choir.',
  ],
  muster: ['Is everybody here?', 'Line up. No, a straight line.', 'I am standing in the wrong place.', 'Wait for me!', 'Who is in charge?', 'Stop pushing.'],
  charge: ['CHAAARGE!', 'For the bean!', 'Bean! Bean! Bean!', 'Last one there is a goblin!'],
  burn: ['Hot! Hot! Hot!', 'Is something burning?', 'Ow ow ow ow.', 'Who smells toast?'],
  frozen: ['Brr.', 'I c-c-cannot feel my tusks.', '...'],
  slow: ['So. Cold.', 'My legs have gone to sleep.', 'Why is everything sticky?'],
  shield: ['It tickles!', 'I am in a bubble!', 'Look, no hands.'],
  shieldPop: ['My bubble!', 'Oh.', 'It popped.'],
  rage: ['GRAAAH!', 'I AM VERY CROSS.', 'BEAN!', 'RIGHT. THAT DOES IT.'],
  stun: ['I can see three unicorns.', 'Who turned the stars on?', 'Five more minutes.', 'Ooooh. Birdies.'],
  fluffed: ['Ptooey. Fluff.', 'It is in my nose.', 'So soft. So rude.', 'Achoo!'],
  dragon: ['That is a lot of heads.', 'Do not look up.', 'Nobody said there would be dragons.', 'Is it looking at me?'],
  nip: ['Ow! My ankle!', 'Shoo! Shoo!', 'It bit me!'],
  decoy: ['That fox is not moving.', 'It is made of cardboard!', 'Why does this fox taste of nothing?'],
  smash: ['Door.', 'Knock knock.', 'Found a way in.'],
  dismount: ['Bad dog!', 'Fluffy, come back!', 'I meant to do that.'],
  built: ['Ta-da!', 'And they said it would fall down.', 'I will send you the bill.'],
  cry: ['GET! THE! BEAN!', 'ROAR, EVERYONE!', 'LOUDER!', 'WHAT DO WE WANT?'],
  stomp: ['STOMPY TIME.', 'FOOT!'],
  grunt: ['I am only a Grunt.', 'Grunt. That is my name and my job.'],
  runner: ['Sneaky sneaky.', 'You cannot see me.', 'Shh.', 'Tiptoe, tiptoe.'],
  brute: ['Wall?', 'Smash now?', 'Me walk through.', 'What is a corner?'],
  captain: ['Follow my feather!', 'Chins up, clubs up!', 'I am the loudest, so I am in charge.', 'Mind the flag.'],
  archer: ['Hold still.', 'I was aiming at that.', 'Has anyone seen my arrow?', 'Nearly.'],
  mage: ['Abracadab... no, wait.', 'Pick a card.', 'It is a very tall hat.', 'Now, where did I put that fog?'],
  necro: ['Here, batty batty.', 'I only wear black.', 'The bats are my friends.'],
  engineer: ['Measure twice. Hammer forty times.', 'Stand back. I am a professional.', 'Who took my pencil?', 'This will only take a minute.'],
  sapper: ['Has anyone got a light? Oh. I have.', 'Do not jog my elbow.', 'It is quite safe. Probably.', 'Mind the barrel.'],
  giant: ['Fee. Fi. Fo. Bean.', 'Who is on my back?', 'Small. All of you.', 'Stop wriggling up there.'],
  fuse: ['Ooh. Sparkly.', 'Now, how long was this fuse?', 'Oh dear.'],
  flung: ['Again! Again!', 'I think I left my tummy behind.', 'Nobody said about the landing.', 'Wheee... oof.'],
  chargeGo: ['MOOOVE!', 'COMING THROUGH!', 'HEAD DOWN!'],
  winded: ['Puff. Puff.', 'Where did it go?', 'I need a sit down.'],
  spill: ['My carriage!', 'I get travel sick anyway.', 'Everybody off.'],
  cushion: ['It was not me.', 'It was the Brute.', 'Who did that?', 'How rude.'],
  spiked: ['Who put spikes in OUR floor?', 'Ow! Every time!', 'I always forget those.'],
  shelled: ['Whose side are you on?', 'Watch where you point that!', 'That was MY head.'],
  chief: ['MY BEAN.', 'WHO ATE IT?', 'I AM NOT ANGRY. I AM FURIOUS.'],
  warg: ['Good doggy. Good... doggy?', 'Faster, Fluffy!', 'He only wants to play.'],
  kettle: ['I am a little teapot.', 'Tea is ready!', 'Wheeeee!'],
  blessYou: ['Bless you.', 'Cover your mouth!', 'It did that on purpose.'],
  rider: ['Something fluffy is driving it.', 'Who gave it a dragon?', 'That is cheating.', 'I want a go.'],
  jealous: ['Hmph.', 'I can fly too. Probably.'],
  trapped: ['Who put that there?', 'My foot!', 'He leaves those lying about.'],
  ownGoal: ['My wall!', 'I had only just finished that.', 'Use the ends! THE ENDS!'],
  site: ['Mind the trap.', 'Nobody touch the cupcake.', 'A wall. A proper one this time.', 'This is going to be good.'],
  // And two that are not orcs at all.
  hic: ['Hic!', 'Hic!', 'HIC!'],
  sleep: ['Zzz...'],
};

// Shown on the pause card, one at a time, for anyone who stopped to read.
export const FACTS = [
  'Orc fact: an orc can count to ten, but only if nobody is watching.',
  'Orc fact: the sacred bean was found in a boot. It was declared sacred to stop an argument.',
  'Orc fact: Sneaks practise sneaking at home. Their mothers find it very tiresome.',
  'Orc fact: a Brute does not walk around a wall because nobody has explained corners to it.',
  'Orc fact: the Captain is whoever can shout the longest. Choosing one takes all day.',
  'Orc fact: Engineers measure twice, hammer once, and then hammer forty more times to be sure.',
  'Orc fact: every bear trap has a cupcake in it. The Engineers make them out of mud, and are proud of the icing.',
  'Orc fact: a Brute has never once gone around a log wall. The Engineers have stopped asking.',
  "Orc fact: a Mage's hat is taller than the Mage. This is on purpose.",
  'Orc fact: a magic shield tickles. The orcs would rather you did not know.',
  'Orc fact: Demolition Orcs are chosen for their steady hands. Nobody has checked since.',
  'Orc fact: the archers on a Giant argue all day about who gets the window seat.',
  'Orc fact: a Brute that has started a charge cannot stop. It cannot remember why it started, either.',
  'Orc fact: being flung by a trebuchet is the most popular job in the fort. There is a queue.',
  'Orc fact: the drummer on a drum tower knows one tune. It is quite long.',
  'Fort fact: the spikes in the keep get more orcs than visitors. The orcs have asked for a sign.',
  'Cannon fact: a fluff cannon does not go bang. It goes "poomf", which the orcs find worse.',
  'Cushion fact: no orc has ever admitted to treading on a whoopee cushion.',
  'Tar fact: tar burns. The orcs learn this about once a wave.',
  'Dragon fact: a super dragon has three heads, and they do not always agree about lunch.',
  'Dragon fact: baby dragons nip ankles because that is as high as they can reach.',
  'Dragon fact: a super dragon will give anybody a ride. It draws the line at the unicorn, who is heavier than it looks.',
  'Dragon fact: nobody knows who fitted the saddle. The dragon says it was like that when it got here.',
  'Dragon fact: a Cyborg Dragon is half machine. Nobody knows which half is in charge.',
  'Dragon fact: the Ember Dragon used to be red. It was mistaken for an orc once, and went yellow with rage.',
  'Warg fact: a warg will chase anything fluffy. It is nothing personal.',
  'Fort fact: the logs are too thick for dragon fire. The orcs tested this on a very small dragon, who was fine.',
  'Fort fact: the washing on the keep has been out since spring. Nobody will admit whose pants those are.',
  'Bean fact: only the unicorn knows what a sacred bean tastes like, and it is not telling.',
  'Unicorn fact: it would do it again.',
  'Unicorn fact: a mighty hiccup can knock an orc off its feet. The unicorn would still like them to stop.',
  'Upgrade fact: the tree has thirty-two upgrades on it, and a game is too short to pick them all. The orcs find this a comfort.',
  'Unicorn fact: the hiccups started right after the bean. The unicorn says this is a coincidence.',
  'Unicorn fact: it has tried holding its breath, drinking upside down, and being startled by an orc. Still hiccups.',
];

export const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

// What the signposts inside the keep say. Orcs are not good at signs. Every keep has some of
// the first lot, and each place has a few of its own.
export const SIGNS = {
  any: [
    'Throne room. Not this way.',
    'Mind your head.',
    'No fluff beyond this point.',
    'Wipe your feet.',
    'Lost? So are we.',
    'Staff only.',
    'This way to that way.',
    'Do not feed the wargs.',
    'Bean inspection in progress.',
    'Whoever took my club, give it back.',
    'Wet floor. Probably.',
    'Washing day is cancelled.',
  ],
  forest: ['Crypt 3. Quiet, please.', 'Beware of the cobwebs. They were here first.', 'Pumpkins are not for kicking.'],
  wasteland: ['Larder. Hands off the onions.', 'One ham each. That means you.', 'Count the sacks. Count them again.'],
  tundra: ['Shut the door. You are letting the cold out.', 'Do not lick the walls.', 'The snowman is not a guard. Stop saluting it.'],
  volcano: ['Caution: hot bean.', 'Oven gloves must be worn.', 'If you can read this, you are too warm.'],
};

// A super dragon gets a name, made from the dragons that went into it.
const NAME_BITS = {
  ember: ['Scorch', 'Toasty', 'Sizzle'],
  frost: ['Brr', 'Snowball', 'Shiver'],
  boom: ['Kaboom', 'Wallop', 'Bang'],
  cyborg: ['Beep', 'Bolt', 'Whirr'],
  mother: ['Mama', 'Cuddles', 'Nanny'],
};
const NAME_TITLES = ['the Enormous', 'the Magnificent', 'the Rather Large', 'the Three-Headed', 'the Unreasonable', 'the Very Hungry', 'the Splendid'];
// `n` picks the title. The same dragons with the same number always get the same name.
export function superName(kinds, n = 0) {
  const bits = kinds.map((kind, i) => (NAME_BITS[kind] || NAME_BITS.ember)[i % 3]);
  return `${bits.join('-')} ${NAME_TITLES[Math.abs(n) % NAME_TITLES.length]}`;
}

// The headline on the ending card. One is picked at random.
export const HEADLINES = {
  guard: {
    won: ['The unicorn is safe', 'Not one bean returned', 'The orcs went home', 'Unicorn 1, orcs 0', 'A very fluffy victory', 'The bean stays eaten'],
    lost: ['The bean is lost', 'The orcs got their bean', 'So close'],
  },
  storm: {
    won: ['You are in', 'The door is down', 'Fluff beats logs', 'Knock knock', 'Wipe your paws'],
    lost: ['The raid has failed', 'The unicorn was left alone', 'Back to camp'],
  },
  delve: {
    won: ['The bean is yours', 'Seconds are served', 'The chief is down', 'Bean number two', 'Out of the dark'],
    lost: ['The bean is lost', 'Thrown out', 'Back out in the cold'],
  },
};

// What the ending card says under the headline. The story's own ending for the place is always
// one of the choices. The rest are picked from here. `when` narrows a line to games that fit it.
const ENDINGS = {
  guard: {
    won: [
      { text: 'Ten waves, and not one orc got its bean. The unicorn would like a nap now.' },
      { text: 'The orcs have filed a complaint. Nobody is going to read it.' },
      { text: 'The orcs retreat to think of a new plan. The new plan will also involve shouting.' },
      { text: 'Peace returns. The dragons curl up, the dust settles, and the unicorn looks for something else to eat.' },
      { text: 'The fluffiest army in the land holds the field. The orcs will not be telling this story at home.' },
      { text: 'Not a scratch on the unicorn. The orcs never laid a club on it.', when: (g) => g.unicorn.hp >= g.unicorn.maxHp * 0.98 },
      { text: 'That was close. The unicorn is leaning on a dragon and pretending it is fine.', when: (g) => g.unicorn.hp < g.unicorn.maxHp * 0.3 },
      { text: 'The orcs counted the dragons, counted them again, and went home.', when: (g) => g.towers.length + g.sidekicks.length >= 10 },
      { text: 'The baby dragons chased the last orc all the way to the trees. Their mother is very proud.', when: (g) => g.babies.length >= 3 },
      { text: 'The super dragon does one more lap, to be admired. All three heads take a bow.', when: (g) => g.supers.length >= 1 },
      { text: 'Two super dragons circle overhead. The orcs have decided not to look up any more.', when: (g) => g.supers.length >= 2 },
      { text: 'Nobody got dizzy, not even once. The orcs are going to need bigger clubs.', when: (g) => g.players.every((p) => p.stats.dizzies === 0) },
      { text: 'Everyone got bonked at least once, and everyone got back up. That is what friends are for.', when: (g) => g.players.length > 1 && g.players.every((p) => p.stats.dizzies > 0) },
    ],
    lost: [
      { text: 'The orcs got their bean back on wave {wave}. It was a little chewed.' },
      { text: 'The orcs carry their bean home, singing. They are terrible singers.' },
      { text: 'The unicorn is fine. It is only sulking. The bean, though, is gone.' },
      { text: 'Wave {wave} was one wave too many. The orcs are very pleased with themselves.' },
      { text: 'So close. The chief himself had to come and fetch it.', when: (g) => g.wave >= g.waveCount - 1 },
    ],
  },
  storm: {
    won: [
      { text: 'The door is down and you are inside the keep. It is dark in here, and it smells of socks.' },
      { text: 'The orcs in the yard watch you walk in. One of them starts a slow clap, and is stopped.' },
      { text: 'Fluff beats logs. The orcs will make the next door out of something sturdier.' },
      { text: 'You are in. Somewhere in here is the bean, and somebody very big is sitting on it.' },
      { text: 'The door is firewood. The orcs blame each other, loudly.' },
      { text: 'Not a scratch on the unicorn. It watched the whole raid like a show.', when: (g) => g.unicorn.hp >= g.unicorn.maxHp * 0.98 },
      { text: 'The super dragon lands on the roof of the keep, and all three heads say they did most of it.', when: (g) => g.supers.length >= 1 },
      { text: 'The unicorn was nearly done for back at camp. It says you took your time.', when: (g) => g.unicorn.hp < g.unicorn.maxHp * 0.3 },
      { text: 'You left the watchtowers standing and went straight for the keep. The archers are still up there, feeling silly.', when: (g) => g.forts.some((f) => f.kind === 'watch' && f.hp > 0) },
    ],
    lost: [
      { text: 'The orcs fetched their first bean back while you were busy with the second.' },
      { text: 'A raid needs someone to stay home. The unicorn would like to remind you of that.' },
      { text: 'The keep still stands, and the orcs have two beans again.' },
      { text: 'So close. The door was about to go when the unicorn did.', when: (g) => g.keep && g.keep.hp < g.keep.maxHp * 0.3 },
    ],
  },
};

// The headline and the line under it for a game that has just ended.
ENDINGS.delve = {
  won: [
    { text: 'The chief is down, the bean is out, and the unicorn has eaten it before anyone could object.' },
    { text: 'You come out blinking. The unicorn does not say thank you. It never does.' },
    { text: 'The orcs are beanless. They blame the captain who had the key, loudly.' },
    { text: 'Not a scratch on the unicorn. It trotted through the whole keep as if it owned the place.', when: (g) => g.unicorn.hp >= g.unicorn.maxHp * 0.98 },
    { text: 'The unicorn was nearly done for, and it ate the bean anyway. It has its priorities.', when: (g) => g.unicorn.hp < g.unicorn.maxHp * 0.2 },
    { text: 'Every chest opened. There is nothing left in the keep worth having, which is how the unicorn likes it.', when: (g) => g.chests.every((c) => c.open) },
    { text: 'You went straight past the chests. The orcs will be glad of them, now that they have no bean.', when: (g) => g.chests.every((c) => !c.open) },
    { text: 'The super dragon has left some new doors. The orcs can decide later which walls they wanted.', when: (g) => g.supers.length >= 1 },
  ],
  lost: [
    { text: 'The orcs got to the unicorn in the dark. A passage is a bad place to be surrounded.' },
    { text: 'The unicorn went where you went, and you went into trouble. It would like a word.' },
    { text: 'You never found the key. It was the captain with the gold buttons.', when: (g) => !g.key },
    { text: 'So close. You were in the throne room when the unicorn went down.', when: (g) => g.maze.door.open },
  ],
};

export function ending(game) {
  const result = game.phase === 'won' ? 'won' : 'lost';
  const tale = STORY[game.place][game.mode];
  const lines = ENDINGS[game.mode][result].filter((e) => !e.when || e.when(game)).map((e) => e.text);
  // Lines that fit this game in particular come up more often than the ones that fit any game.
  const special = ENDINGS[game.mode][result].filter((e) => e.when && e.when(game)).map((e) => e.text);
  const text = pickOne([tale[result === 'won' ? 'win' : 'lose'], ...lines, ...special]);
  return {
    title: pickOne(HEADLINES[game.mode][result]),
    text: text.replace('{wave}', String(game.wave + 1)),
  };
}

// The parts of the story, in order: every place, guard and then storm.
export function chapters(placeOrder, modeOrder) {
  return placeOrder.flatMap((place) => modeOrder.map((mode) => ({ place, mode })));
}

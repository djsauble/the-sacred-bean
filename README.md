# The Sacred Bean

The unicorn ate the orcs' sacred bean. The orcs want it back. They are not polite about it.

This is a split-screen, first-person game for one to four players on one computer. You are fluffy animals, each with a power of its own. Your job is to protect a pink unicorn, in a haunted woodland full of rainbows or in one of three other places. You throw fluff, grab beans and powerups, hatch dragon towers, build a fluff cannon and aim it yourself, lead dragon sidekicks, and pick upgrades as you go.

There are three games to play, and they follow one another:

- **Guard the Unicorn.** Outlast ten waves of orcs and the bean is gone for good.
- **Storm the Fortress.** The orcs have a spare bean in a fort. Break down the door of the keep and get inside, while war parties march out to get the unicorn.
- **Inside the Keep.** Indoors, in a maze of stone passages. Take the unicorn through it. Find the captain who has the key, open the throne room, and take the bean from the chief.

It runs in a browser. There is no framework, no build step, and nothing to install but Node.

## Play

```sh
npm start
```

Then open <http://localhost:5173>. Any static file server works too.

Each player joins with their own throw button. Up to four can play: two share the keyboard, and the rest use gamepads.

|               | Left keys | Right keys  | Gamepad      |
| ------------- | --------- | ----------- | ------------ |
| Walk and turn | W A S D   | Arrows      | Sticks       |
| Sidestep      | Q E       | , .         | Left stick   |
| Throw fluff   | Space     | Enter       | A or RT      |
| Jump          | C         | M           | B or LT      |
| Build or grow | F         | Right Shift | X or RB      |
| Swap what you build | R   | /           | Y            |
| Use your power | X        | N           | LB           |

Esc pauses, and the pause card lists the upgrades you have, with an orc fact to read while you rest.

### Getting started

The title page comes in screens, one at a time, so that there is never much to read.

1. **Who is playing.** Press your throw button to join. Turn left or right to pick your animal, and press jump (LT on a gamepad) to switch between looking through your animal's eyes and following it from behind. Each seat shows what its animal can do. Press throw again when you are ready. Build, or B, takes you back a step.
2. **Where to.** When everybody is ready, the team picks its level: the place, the part of the story, and how angry the orcs are. Walk forward or back to pick a row, and turn to change it. Anybody can. The story picks for you to begin with: the first part you have not won yet, marked "next". Throw starts the game, after a count of three. Build goes back. The keys 1, 2, and 3 set the orcs too, and everything can be clicked.
3. **Controls and settings.** Press H, or Start on a gamepad, at any time on the title page. It shows the buttons, and the settings for the camera, the music, and the sound. Press it again to go back to where you were.

### The animals

Every animal has a power, on its own button, and one thing it is always good at. A power takes a few seconds to come back after you use it.

| Animal   | Power     | What it does                                                             | Always                              |
| -------- | --------- | ------------------------------------------------------------------------ | ----------------------------------- |
| Bunny    | Thump     | Leaps high and lands with a thump. Every orc close by is stunned.        | Jumps higher than anyone.           |
| Kitten   | Yarn Ball | Rolls a ball of yarn. Every orc in its way gets tangled up.              | Shakes off being dizzy twice as fast. |
| Bear Cub | Big Swipe | A mighty swipe that sends the orcs in front flying.                      | Has half again as much health, and bear traps do not catch it. |
| Fox Kit  | Decoy     | Leaves a fake fox behind. Orcs close by go for it and not the unicorn.   | Sniffs out beans from twice as far. |

On the second screen you choose:

- **The place.** Haunted Forest, Barren Wasteland, Frozen Tundra, or Smoking Volcano. The game behind the title moves there, so you can look before you pick. Every place helps you in one way and hinders you in another, and the screen says how.
- **The part.** Guard the Unicorn, Storm the Fortress, or Inside the Keep. They are the three parts of each place's story, in that order.
- **The orcs.** How angry they are: Gentle, Normal, or Grim. The screen says what each one means.
  - **Gentle** has fewer orcs, and softer ones. It is a good first game.
  - **Normal** is a proper fight. There are plenty of orcs, they are tough, and a team that stands about will lose.
  - **Grim** is for a team that wins on Normal. Every orc is in a rage from the moment it turns up, and the rage never wears off: see below.

### The places

| Place            | Helps                                                          | Hinders                                                        |
| ---------------- | -------------------------------------------------------------- | -------------------------------------------------------------- |
| Haunted Forest   | Rainbow Light. The unicorn's lightning reaches farther.        | Dark Woods. Aim help does not reach as far.                    |
| Barren Wasteland | Open Ground. Dragons reach farther.                            | Nothing Grows. The unicorn gets its health back at half speed. |
| Frozen Tundra    | Bitter Cold. A slowed orc stays slowed for half again as long. | Thick Furs. The orcs have a little more health.                |
| Smoking Volcano  | Hot Rock. Ember Dragons and fire fluff hit harder.             | Hot Feet. The orcs walk a little faster.                       |

Every place has its own music, too. The Haunted Forest keeps the tune the game has always had, and an owl joins in when things are calm. The Barren Wasteland has a twangy guitar, a horse that is in no hurry, and a jaw harp. The Frozen Tundra has bells and sleigh bells. The Smoking Volcano has big drums, and the volcano itself rumbles along. The title screen says what each tune is called.

### The story

Every place has its own tale, in three parts. In part one you guard the unicorn. In part two you storm that place's fortress. In part three you go inside its keep. A card before each game tells the story so far, says what your job is, and lists everyone's buttons. Press throw to begin.

The story goes in a line. Each place has three parts, and after the third comes the next place. The card before a game shows the three parts of the place you are in, with the one you are about to play picked out, so you always know where you are. The card after a game shows them again, and says what comes next.

Win a part, and pressing throw on the ending card takes you straight on to the next one, with the same team. Lose, and throw lets you try again. Backspace, or B on a gamepad, goes back to camp from either. Winning a part earns a star, which shows on the title page. Nothing is locked, so you can still jump into any part of any place.

### If first-person games make you queasy

Two settings help, and they work together:

- **Steady camera**, a checkbox on the controls and settings screen. It removes the head bob, the shake when you are hurt, and the sway when you are dizzy. A jump lifts the camera only a little.
- **The view from behind.** It is always steady, and your animal stays on screen as a fixed point to look at. Inside the keep the camera comes in closer when there is a wall behind you, and glides there and back.

Both choices are remembered for next time.

## How it works

- **The unicorn** stands in the middle. It zaps orcs with rainbow lightning, and rams any that get close. If its health runs out, the orcs take their bean and you lose. It also has the hiccups, every few seconds, and now and then a fit of three in a row. They do nothing, unless the team picks Mighty Hiccups.
- **Orcs** come in waves from the tree line. A red glow shows where. Grunts are plain, Sneaks are fast, Brutes are tough, Giants are enormous, and Chief Grumblegut leads the last wave. The orcs of each wave are tougher than the last. From the sixth wave on they toughen faster, and faster still for a bigger team, so the end of a game is as hard as the middle.
  - **Leaders have powers.** A Captain wears a tall pink feather and carries a flag. Every so often he bellows, and the orcs who hear him go into a rage: they turn red, walk faster, and hit harder for a few seconds. Fluff him first. On Grim he does not bother to shout, because nobody can get any crosser. The chief stomps when you come close. He lifts his foot, a red ring closes in on him, and then anyone standing on the ground nearby is knocked flying. Jump as the ring closes and you feel nothing.
  - **Squads.** Orcs do not run straight at the unicorn. They gather at the edge of the clearing, form up in a wedge, a line, or a column, and march in together. Brutes take the front and spell casters the back. The first squad comes straight in. The next ones swing left and right, so the unicorn is hit from three sides. Sneaks go in single file and come around the back. Close to the unicorn, a squad breaks ranks and charges.
  - Warg Riders are orcs on wolves. They hunt the nearest player instead of the unicorn. Jump as one lunges and its teeth miss. A warg that cannot catch you gives up after a while. When the wolf has had enough fluff it runs off, and its rider falls off and fights on foot.
  - Necromancers stop well short of the unicorn and call up bats. Bats fly over walls and barricades, straight to the unicorn. Fluff the Necromancer and all of its bats drop with it.
  - Brutes and the chief do not walk around a wall. They smash a hole in it, and the orcs behind them pour through. Any orc that is shut out for long enough will start smashing too.
  - **Brutes charge.** A Brute that sees you close by, right in front of it, paws the ground, puts its head down, and runs at you. A row of red rings shows the way it will go. It cannot turn, so step aside. It is winded for a moment afterwards.
  - Archers stop at a distance and shoot, at you if you are close and at the unicorn if not. Sidestep or jump over an arrow, or stand behind a stone.
  - Mages cast three spells in turn. Fog hides the orcs inside it from your eyes, your aim help, and your radar. A hex puts one dragon tower to sleep. A magic shield goes around each of the four orcs nearest the front, like a soap bubble, and soaks up harm until it bursts. All three spells end when the mage does, so fluff the Mage.
  - **Mages throw bolts of magic,** too, at any animal they can see, and at the unicorn when no animal is close. A bolt is slow, and it bends its way after you, but it cannot turn sharply: step aside late, or put a stone between you. One that hits hurts, and gives you heavy paws for a moment. A jump does not clear it.
  - **Demolition Orcs** wear goggles and carry a lit barrel of powder. One runs at the nearest thing you have built: a dragon's roost, a cannon, a barricade. With nothing like that in reach, it runs at the unicorn. When it gets there it lights the fuse, a red ring shows how far the bang will reach, and a moment later it all goes up. The blast knocks a hole in a wall, flattens a barricade, wrecks a cannon, and leaves a dragon seeing stars for a few seconds. It hurts you, the unicorn, and other orcs. Fluff the orc first and it drops the barrel, which goes off where it lies: so fluff it while it is in among its friends.
  - **Giants** carry three archers in a carriage on their backs. The archers shoot as the giant walks, at you if you are close and at the unicorn if not. A giant goes through walls like a Brute. When it falls, the archers climb out of the wreck and fight on foot. A giant always drops a powerup.
  - Engineers wear yellow hard hats and do not fight unless they have to. They build things, and take turns at what they build. Fluff the Engineer before it finishes.
    - **A watchtower**, within bowshot of the unicorn. It takes a while, and the tower shoots nobody until it is finished. After that, the archer on top shoots at you if you are close and at the unicorn if not. Knock it down. The orcs keep no more than three at once.
    - **A bear trap**, on the ground where you walk, with a cupcake in it for bait. Tread on it and it has you: you cannot walk or jump until it lets go, and it hurts a bit. You can still turn, throw, and use your power. Jump over a trap and it stays where it is. The Bear Cub is never caught. Every animal's power sets off the traps it touches: the thump, the yarn ball, the swipe, and the fake fox. An orc that is knocked flying into a trap gets caught itself. Traps are red crosses on your radar. The orcs keep no more than four.
    - **A bombard tower**, a long way out. It has a mortar on top, and lobs a slow shell at you from farther off than any archer. A red ring on the ground shows where the shell will land: get out of the ring. With no animal in reach it shells the unicorn, and failing that, a dragon, which sees stars. The shell does not care who is under it, and orcs get some too. The orcs keep one.
    - **A drum tower**, with a drummer on top. Every orc that can hear the drum shrugs off a quarter of all harm, and has a dull red ring at its feet to show it. Knock the tower down. The orcs keep one.
    - **A log wall**, across the way between you and the orcs. It is too tall to jump, even for the Bunny, and fluff will not go through it. Orcs walk around the ends. Enough fluff knocks it down, and so does a swipe or a thump. So does a Brute, who goes through walls and does not care whose they are. The orcs keep no more than two.
    - **Grim orcs are always in a rage.** On Grim, every orc is red and steaming from the start, as if a Captain had just shouted at it, and it stays that way: the chief, the bats, and the wargs too. An orc in a rage walks a third faster and hits half again as hard. That makes a warg faster than you are, so you cannot run from one. Jump when it lunges. Ice and sticky fluff slow a furious orc as well as any other, and a slowed orc turns blue, so you can still tell which ones your Frost Dragons have hold of.
  - **Orcs talk.** Every few seconds one of them gets a caption bubble over its head. What it says depends on what is happening to it: marching, on fire, frozen stiff, in a magic bubble, or bitten on the ankle by a baby dragon. The unicorn's hiccups get a bubble too. None of it changes the game.
- **The radar** in the corner of your view shows the orcs as red dots. It turns as you turn, so up is always the way you face. Wargs are orange arrowheads, mages are purple, and fog is a grey patch. A Captain has a gold ring, an Engineer has a yellow middle, a Demolition Orc has an orange ring that blinks once its fuse is lit, and an orc with a shield has a purple ring. A bolt of magic is a purple spot. A red circle is where a shell, or an orc from a trebuchet, is about to land. Powerups are stars, your cannons are brass squares, and your whoopee cushions are pink spots. A super dragon is a big gold diamond. Dragon towers are squares in the dragon's own color. The square grows as the dragon grows, and a fully grown one has a gold edge. No dragon is red, so anything red on the radar is an orc or a part of its fort.
- **Beans** drop from orcs. Walk near to grab them. The whole team shares one pile.
- **Powerups** lie about the place, floating and glowing, with a star on your radar. Walk over one to pick it up. One turns up by itself every so often while there are orcs about, and now and then an orc drops one: the bigger the orc, the better the odds. One that nobody picks up fades away after half a minute. The panel over your power shows what you have, and how long it has left.
  - **Zoomies.** You run half again as fast, for ten seconds.
  - **Fluff Storm.** You throw fluff twice as fast.
  - **Mega Fluff.** Your fluff hits three times as hard.
  - **Bubble.** A soap bubble soaks up the next three knocks.
  - **Carrot Cake.** All your health back, and a bite for the unicorn.
- **Upgrades.** You start with one kind of dragon. After every wave the game stops and the team picks one upgrade from three. Turn left or right to move your marker, and throw to vote. The most votes wins, and a tie is settled by a coin toss. There are thirty-two upgrades, and they make a tree: see below. Each card says what it leads to, and the whole tree is drawn under the cards and on the pause card. You will not get them all in one game, so the team has to choose between going deep and going wide.
- **Dragons** cost beans. Hold the build button to see where the tower will go, then let go to hatch it. Aim at a tower you already have to grow its dragon. Each dragon grows twice. You start with the Ember Dragon and unlock the rest.
  - You can tell how far along a dragon is by looking at it:
    - A **hatchling** is small, and still sits in its eggshell, with a bit of shell on its head for a hat. Its roost is plain stone.
    - A **young dragon** is out of its shell. Its roost has one gold band.
    - A **grown dragon** is big, with gold horns, a gold collar, gold spines, and wide wings. It glints. Its roost has two gold bands and gold battlements.
  - Aim at a dragon and the panel in the corner says which stage it is, with one dot for each.
  - Ember Dragon: spits fire at one orc. It is yellow, like a candle flame.
  - Frost Dragon: chills and slows every orc nearby.
  - Boom Dragon: lobs a bomb that blasts a crowd.
  - Cyborg Dragon: half machine. Its laser goes through every orc in a line, so put it where the orcs queue up. A Mage cannot put it to sleep, and the chief's roar does not scare it.
  - Mother Dragon: does not fight. She hatches baby dragons, and they run out and nip the orcs. An orc can bonk a baby, and then she hatches another.
- **Sidekicks.** Grow a dragon the second time and it leaves its roost to fly beside you. It fights as hard as a fully grown tower, and it goes for whatever you aim at. You can lead three, or four with the Dragon Whisperer upgrade. After that, fully grown dragons stay on their roosts.
- **Special fluff.** A sidekick changes the fluff you throw. Out of every six fluffs, each sidekick makes one special, so three sidekicks make every other fluff special. The panel above your name lists what you have.
  - Ember Dragon, Fire Fluff: sets the orc on fire.
  - Frost Dragon, Ice Fluff: freezes the orc for a moment, then slows it.
  - Boom Dragon, Boom Fluff: bursts, and hits every orc close by.
  - Cyborg Dragon, Laser Fluff: goes straight through a whole line of orcs.
  - Mother Dragon, Egg Fluff: hatches a baby dragon where it lands.
- **Super dragons.** When you lead three sidekicks, press swap until you see Super Dragon, then build. For 50 beans the three merge into one huge dragon with three heads and a crown. It flies in circles over the whole clearing, and each head still makes its own attack, harder and from farther off than before. Every super dragon gets a name, and wears it on a tag over its head for as long as it flies. When it is too high up to see, the tag waits at the top of your view and points at it. The pause card lists the names too. Your sidekicks are gone, so your fluff goes back to plain until you grow more. The team can have two super dragons, or three with Room for One More.
- **Riding.** Once the team has a super dragon, anybody can ride it, whoever made it. Press swap until you see Ride, then build, and you whistle. The nearest super dragon with nobody on it swoops down and picks you up. It has a saddle. Nobody knows who fitted it.
  - It flies where you steer, half again as fast as you can walk, over walls, stones, and orcs. Let go of the stick and it hovers.
  - You aim at a spot on the ground, out in front of the dragon. You look straight down at it, so it is in the middle of your view, with a ring in your color around it. Aim help takes hold of the orc nearest that spot, from a long way around it, so you do not have to point the dragon exactly. That orc gets a bright green ring, and your crosshair jumps onto it.
  - Its three heads keep fighting, and they go for the orc you aim at. You can still throw fluff. It comes down on the orc you aim at, over the heads of any orcs in between. With no orc near, it lands on the spot.
  - From up there, fluff clears stones, walls, and log walls.
  - Your power button is a **Triple Blast** while you ride: all three heads fire at once, right away.
  - Clubs, teeth, and the chief's stomp cannot reach you up there. Arrows can.
  - Jump to hop off. Get knocked dizzy and you fall off. Either way the dragon goes back to its circle, ready for the next rider.
  - A super dragon is big enough to hide the game behind it. So it is drawn see-through for whoever is riding it, and for anybody whose view is close up against it. Everybody else sees it solid.
  - In a raid you can fly it to the fort. It will not set you down in the orcs' yard while the gate stands, and your fluff does nothing to the keep until then.
- **Walls.** Every clearing has a few long, low walls. Orcs cannot climb them. Most walk around the ends, which bends their path and bunches them up. Brutes smash through. You can jump over a wall, or stand on top of one, and your fluff flies over it. Look at where the walls are before you choose where to hatch a dragon.
- **The ground,** in Guard the Unicorn. Every clearing has a few patches that are not plain ground, and they show on your radar. Nothing can be built on them.
  - **Tar pits** are black pools, and every place has them. Walk into one and you sink to the knees: it is slow going, and there is no jumping out. Orcs wade through tar as slowly as you do. Tar burns. A fireball that lands in it sets it alight, and so does an orc that is on fire, and then every orc in the pit is on fire too. So are you, if you are still in it.
  - **Bouncy toadstools**, in the Haunted Forest. Walk onto one and it throws you high into the air: over a wall, over the orcs, out of reach of clubs and teeth.
  - **Frozen ponds**, in the Frozen Tundra. There is no grip on ice. You keep going the way you were going, and so do the orcs.
  - **Steam vents**, in the Barren Wasteland and on the Smoking Volcano. A vent rumbles, a red ring closes in, and then it blows. Whatever is standing on it goes up in the air: you are scalded a little, and an orc is hurt and lands in a heap.
- **Fluff cannons.** Any animal can build one, from the start, for 30 beans: swap to the Fluff Cannon, and build it like a dragon. It does nothing by itself. Face it and press build to climb in, and then you aim it.
  - Turn to swing it round. Walk forward and back to throw farther or nearer. You look at the spot the cannon is aimed at, so the middle of your view is where the ball of fluff will land, and a ring in your color marks it on the ground. Your crosshair lights up when there is an orc there.
  - Throw fires it. The ball goes up and over walls, stones, and the heads of the orcs in front, bursts where it lands, and hits every orc close by. It takes a moment to load. Heavy Fluff, a Fluff Storm, and Mega Fluff all work on a cannon.
  - Clubs and teeth cannot reach you up there. Arrows, bolts, and shells can. Jump to climb out. Get knocked dizzy and you fall out.
  - Left alone, a cannon keeps lobbing at the last spot it was aimed at, slowly, whenever there is an orc there. So aim it at the place where the orcs bunch up before you climb out.
  - Only a blast hurts a cannon: a Demolition Orc, or a shell from a bombard tower. The team can have three. There is a roof inside the keep, so no cannons in there.
- **Whoopee cushions** cost 8 beans, and any animal can lay one from the start. Swap to it, and it goes down a step or two in front of you. Animals are light enough to walk over one. The first orc to tread on it sets it off, and every orc close by is knocked back, hurt a little, and too embarrassed to move for a moment. The team can have six lying about.
- **Barricades** are an upgrade. Once you have it, swap to the barricade and build one like a dragon, for 10 beans. It lies across the way you are facing. Orcs walk around it or stop to smash it. Spiked Barricades are tougher and prick any orc that hits them.
- **Jumping** gets you over walls, arrows, warg bites, and anything low: stumps, stones, tombstones, and bones. You can stand on those too. A warg cannot bite you while you stand on a wall.
- **Dizzy.** An orc's club makes you dizzy for a few seconds.
- **Helping each other.** With more than one animal, there are four ways to help a friend.
  - **Help a friend up.** A friend who stands close to a dizzy animal gets it up sooner. The ring around the dizzy animal shows how close.
  - **Open a trap.** A friend who stands close to an animal in a bear trap gets the trap open four times as fast. The same ring shows how close. A Bear Cub has it open at once.
  - **Fluff a friend.** Fluff is soft. Face a friend who is hurt, with no orc in your aim, and your crosshair turns pink. Now your fluff goes to the friend, and each one gives back a little health. Thrown at a dizzy friend, it gets them up sooner, from all the way across the clearing.
  - **Team fluff.** When two animals fluff the same orc, one after the other, the fluff hits half again as hard. Pick an orc together.
- **Hurry.** Between waves, everyone can hold their throw button to bring the orcs on early.

### The upgrade tree

In each row, an upgrade leads to the one after it. You cannot be offered one until you have the one before.

| Branch | First | Then | Then |
| --- | --- | --- | --- |
| Ember | **Wildfire.** Ember Dragons set orcs alight. | **Twin Flames.** Two fireballs at once, at two orcs. | |
| Frost | **Frost Dragon.** | **Deep Freeze.** Every fourth breath freezes orcs solid. | **Brittle Ice.** A slowed or frozen orc takes a quarter more harm from everything. |
| Fire and ice | **Fire and Ice.** Needs Wildfire and Deep Freeze. An orc that is on fire and chilled at once goes off like a kettle. | | |
| Boom | **Boom Dragon.** | **Cluster Bombs.** Three little bombs follow each big one. | **Big Bang.** Blasts are half again as wide, and throw the orcs back. |
| Cyborg | **Cyborg Dragon.** Needs the Boom Dragon. | **Overcharge.** Wider, harder lasers. | **Rapid Fire.** Every other laser is followed by a second, right away. |
| Mother | **Mother Dragon.** | **Big Brood.** Two more babies, sooner. | **Fire Hiccups.** Every nip from a baby sets the orc alight. |
| Every dragon | **Sharp Eyes.** Every dragon reaches farther. | **Brave Hearts.** No roar scares your dragons, and a hex wears off in half the time. | |
| Sidekicks | **Dragon Whisperer.** Needs Sharp Eyes. Lead four sidekicks, not three. | **Room for One More.** A third super dragon. | |
| Fluff | **Heavy Fluff.** Hits half again as hard. | **Sticky Fluff.** Slows what it hits. | **Bouncy Fluff.** Bounces onto a second orc close by. |
| Powers | **Second Wind.** Powers come back sooner. | **Big Finish.** Powers reach a third farther. | |
| Beans | **Bean Magnet.** Beans fly to you from farther, and there are more of them. | **Piggy Bank.** An extra bean for every ten saved, whenever the team picks an upgrade. | |
| Barricades | **Barricades.** | **Spiked Barricades.** | |
| Lightning | **Storm Horn.** More lightning, to more orcs. | **Thunderclap.** Lightning stuns. | |
| The unicorn | **Thick Hide.** Half again as much health. | **Mighty Hiccups.** The hiccups do something at last: each one knocks back the orcs around the unicorn. | |

### Storm the Fortress

- **Upgrades** come from the fort. Every watchtower you knock down, and the gate, lets the team pick one. That is seven in all.
- **The unicorn stands back.** In this game it is not in the middle. It stands well back on the side away from the fort, so the orcs have a long march and you have a long walk. A dragon or two out in front, where the war parties form up, is worth having.
- **The fort** fills nearly half of the clearing. It shows as red squares on your radar. The keep is huge, and by far the biggest thing there is: a tower on a tower, with a turret at each corner, the orcs' washing on a line, and a green bean glowing in a cage on top. Around it is a wide yard, and around the yard a tall fence of logs that nothing gets over or through.
- **Watchtowers.** Four stand out in front. The archer on each one shoots at any player who comes close. Sidestep the arrows, or knock the tower down. Two more stand inside the yard, either side of the way to the keep. Nothing can touch those until the gate is down, and they shoot at nobody outside.
- **Trebuchets.** Two stand in the yard, behind the fence, and every so often each one flings an orc over the fence at the nearest animal. A red ring on the ground shows where the orc will come down: do not stand in it, because the orc flattens whoever is underneath. It sits and looks at the stars for a moment, and then it goes for whoever is nearest, the way a warg does. A trebuchet throws a long way, but not as far as the unicorn: whoever stays back to guard is out of reach, and whoever goes for the fort gets orcs dropped on them. Nothing can touch a trebuchet until the gate is down. After that, knock them down: each is worth beans, but not an upgrade. They throw more often on Normal than on Gentle, and more often again on Grim.
- **The gate** is the only way in. It has a sign over it with a unicorn's horn crossed out. Throw fluff at it until it falls. Then you can walk into the yard, and reach the keep and the two towers that guard it.
- **The keep** is what you came for, and it is too big to knock down. Its door is not. Throw fluff at the keep until the door gives way. When the door is half broken, the chief storms out. When it falls, the doorway stands open, with a green ring in it.
- **Get inside.** The raid is won when one animal walks in through the doorway. The war parties keep coming until then, so do not hang about. You cannot get in on a dragon: hop off first.
- **Engineers** look after the fort. One will mend a watchtower or the gate that has been hit, and only one works on each. One will put a fallen watchtower back up, where it stood. A tower can be put back up only once, it is flimsier the second time, and knocking it down again wins no second upgrade. An Engineer with nothing to mend lays bear traps in front of the gate.
- **War parties** come out of the gate every so often and march on the unicorn. They get tougher as the raid goes on, and after the tenth, every party is a little bigger than the one before. So do not dawdle. Somebody has to stay back and guard, or leave dragons to do it.
- **Dragons help, a little.** With no orc in reach, a dragon turns on the fort, the keep's door too, and a sidekick will attack whatever part of the fort you aim at. But the logs are thick, and dragon fire does less than a third of its usual harm to them. Fluff is what knocks a fort down. Aim at a part to see how much of it is left.
- **Super dragons stay with the unicorn.** In a raid a super dragon flies its circles around the unicorn, not around the fort. It used to circle the middle of the clearing, close enough to knock the whole fort down by itself while everybody watched.
- **Grim orcs keep wargs.** On Grim, the first time each watchtower falls, the orcs let a pack of wargs out, twice as many as they used to keep, and they go for whoever is closest. They are in a rage like every other Grim orc, so they are faster than you. War parties also come a little more often on Normal than on Gentle, and more often again on Grim.

### Inside the Keep

The third game is indoors. The keep is a maze of stone passages, lit by torches and by the lamp you carry, and it is different every time.

- **Orcs live here.** There are torches in brackets on the walls, banners, rugs in the rooms, cobwebs in the corners, and barrels, crates, and sacks wherever an orc put them down. Somebody has strung the washing across a passage. The chief has a throne at the end of a red carpet, with the bean glowing underneath it. None of this is solid, and none of it changes the game.
- **It is a big place.** The maze is nine passages wide and nine deep, with five rooms, six chests, and a world of its own to fit in, bigger than any clearing.
- **The orcs have left things about,** to make life hard for visitors.
  - **Spikes** lie across a passage, from wall to wall. They rattle, come up out of the floor, and go down again, over and over. Walk across while they are down, or jump them. They hurt orcs too. The unicorn steps over them without looking: its hooves are harder than they are.
  - **Crossbows** stand on tripods with their backs to a wall, each looking down a long passage, with a red lamp on top. One shoots at any animal it can see. Jump the bolt, or sidestep it, and fluff the crossbow to bits.
  - **Powder kegs** are red barrels with a skull painted on. One fluff sets a keg off, and the bang takes every orc near it, so a keg beside a sleeping guard post is a present. It takes animals too: stand well back. One keg sets off the next. Aim help takes a keg that is in the middle of your view over an orc that is off to one side of it. Your dragons leave kegs alone.
  - **Bear traps**, like the ones the Engineers set, lie in a few of the passages.
  - **Fountains** stand in two of the rooms. The first time an animal comes up to one, everybody gets their health back and the unicorn gets a drink. Then it runs dry.
  - **Powerups** wait down some of the dead ends. These ones do not fade away.
- **Every keep is different inside.** The one in the Haunted Forest is a crypt, with tombstones, pumpkins, and glowing mushrooms. The one in the Barren Wasteland is a larder, with onions and hams on the walls. The one in the Frozen Tundra is an icehouse, blue and hung with icicles, and somebody has built a snowman. The one on the Smoking Volcano is an oven, with a floor that glows through the cracks.
- **Signposts.** They stand where passages meet. Walk up to one to read it. They are no help at all.
- **What you are after.** The spare bean is in the throne room, at the far end, in the middle. The chief is sitting on it, and the door is locked. One of the captains has the key. So: find the captain, take the key, find the door, and beat the chief. The strip across the top says which of those you are doing.
- **The map.** The radar is a map in here. It draws the passages you have been down or looked into, and nothing else, so it fills in as you explore. Chests are gold squares. The key is a gold ring, on the captain who carries it or on the floor where he dropped it. The throne room's door is a gold line.
- **Orcs stand guard.** They do not come in waves. They stand about in the passages and rooms until one of them sees you. Then it shouts, the orcs near it come too, and they follow you through the maze, round every corner. Fluff an orc from far off and it wakes up all the same. The deeper into the keep, the tougher the orcs.
- **Walls are walls.** Fluff does not go through them. Nor does dragon fire, an arrow, or your aim help. A corner is a good place to stand.
- **The unicorn comes too.** It will not be left outside, so this is an escort. It follows whichever animal is nearest, round every corner, and stops a little short of them. You can squeeze past it in a passage. It will not walk towards trouble: while an orc it can see is awake and close, it stays where it is, so step out in front and deal with the orc. It still zaps and rams, but not through walls, and it leaves sleeping orcs lie. When no orc is awake, it gets its health back.
- **Who the orcs go for.** Half of them go for the unicorn, to get their bean back, and so do the Brutes and the chief. The other half go for you, and so do Sneaks and wargs. A club does the unicorn less harm in here than it does outside, because in here there is no ring of dragons to hide behind. If the unicorn's health runs out, you lose.
- **Chests.** There are six, mostly down dead ends. Walk into one to open it. Each is worth some beans and an upgrade for the team to pick.
- **Dragons.** You can hatch a dragon anywhere there is room, and grow it. A sidekick comes with you, so growing a dragon all the way is worth more in here than a roost you will walk away from.
- **Super dragons walk.** There is no room to fly. A super dragon shrinks to fit the passage and walks behind the animal that made it, and its three heads go for whatever that animal aims at.
- **Ride it along the floor.** Swap to Ride and build, and a super dragon trots over for you to climb on. Anybody can. It carries you down the passages faster than you can walk, it goes round the walls like everybody else, and your power button is the Triple Blast. You aim the way you do on foot. It is low enough in here that a club can reach you. Jump to hop off.
- **Bash a wall.** A super dragon can knock a hole in a wall, through to the next passage. From the saddle, face the wall and press build. On foot, the animal that made it can swap to Bash a Wall and build. Then the dragon needs a while to get its breath back. It will not do the outside wall, or the throne room's: that takes the key.

## Tinker

Every number that shapes the game lives in `src/sim/config.js`: how angry the orcs are on Gentle, Normal, and Grim, waves and how tough the orcs of each one are, costs, speeds, health, walls, the fort and its trebuchets, squads, the upgrade tree, the animals' powers, the ways animals help each other, special fluff, super dragons, riding them and aiming from them, the orc leaders' powers, demolition orcs, giants, the brute's charge, the mage's bolt, the engineers and their towers, traps, and log walls, powerups, tar and the rest of what the ground does, fluff cannons and whoopee cushions, the spikes, crossbows, kegs, and fountains inside the keep, the unicorn's hiccups, the camera that follows from behind, and what each place helps and hinders. The tunes live in `src/audio/audio.js`, one for each place. The look of each place lives in `src/gfx/places.js`. The words live in `src/story.js`: the story, the lines on the ending card, the names of super dragons, the things the game says when something silly happens, what the orcs say in their caption bubbles, what the signposts inside the keep say, and the orc facts on the pause card.

```sh
npm test                # checks the rules of the game
npm run balance         # bots play many games and report how they went
npm run balance storm   # the same, for Storm the Fortress
npm run balance delve   # and for Inside the Keep
```

For Guard the Unicorn the report has a second table, wave by wave: how much harm the unicorn took in each wave, and how far from the unicorn the orcs were when they fell. A game that is as hard at the end as in the middle has numbers that stay level from the third wave on. If the harm drops to nothing, or the orcs fall farther and farther out, the late waves are too easy.

In a raid the bots are tried two ways: playing as usual, and in a rush, where everyone but the builder goes for the fort and stays there. Bots are slow at knocking a fort down, and they do not plan around super dragons the way people do, so their minutes are a rough guide and no more.

The bots can be told to play other ways, to see what each does to the game: `runBots(game, { bot: { order, wishes, grow, merge, ride } })`. `order` is which dragons to hatch, `wishes` is which upgrades to vote for, `grow` is how many times to grow each dragon, `merge: false` is a team that makes no super dragons, and `ride: true` is a team that rides them. When beans pile up, more than one bot builds, the way people do.

If something goes wrong while you play, the game says so in a box at the bottom of the screen: which part of it failed, what the error was, and where. It carries on if it can. If the same part fails on every frame, the box says the game is stuck, and stays up. A photo of that box is enough to find the bug. Everything that has gone wrong is also kept in `sacredBean.errors`, for the console.

If the graphics card drops the picture, which a driver restart or a waking computer can do, the game waits, says so, and draws everything again when the browser hands the picture back.

Two links help when testing by eye:

- `/?demo=2` starts a game played by two bots. Use 1 to 4.
- `/?demo=2&t=120&view=orbit` skips ahead two minutes and watches from above.
- Add `&mode=storm` for Storm the Fortress or `&mode=delve` for Inside the Keep, `&place=forest`, `wasteland`, `tundra`, or `volcano` to pick the place, `&view=behind` for the view from behind, and `&steady=1` for the steady camera.
- Add `&brief=1` to see the story card first.
- Add `&upgrades=all` to start with every upgrade, or name some: `&upgrades=boom,cyborg,barricade`.

## Where things live

```
index.html, styles.css   the page, the title screen, and the look of the menus
server.mjs               a tiny static server for `npm start`
src/main.js              the loop: title, play, pause, and the ending
src/input.js             keyboards and gamepads
src/story.js             the story of each place, and what the ending card says
src/sim/                 the rules, with no graphics, so tests and bots can run them
src/sim/maze.js          the maze inside the keep
src/gfx/                 the WebGL renderer, shaders, and models
src/gfx/places.js        the sky, light, ground, and scenery of each place
src/gfx/decor.js         what stands about inside the keep, for show
src/audio/audio.js       the techno, with a tune for each place, and every sound effect, made from scratch in code
src/ui/hud.js            health bars, radar, and prompts
test/                    tests for the rules
tools/balance.mjs        the bot report
```

All of the art and sound is made by code. There are no image or audio files.

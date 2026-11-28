# The Sacred Bean

The unicorn ate the orcs' sacred bean. The orcs want it back. They are not polite about it.

This is a split-screen, first-person game for one to four players on one computer. You are fluffy animals. You guard a pink unicorn in a haunted woodland full of rainbows, or in one of three other places. You throw fluff, grab beans, hatch dragon towers, and lead dragon sidekicks. Outlast eight waves of orcs and the bean is gone for good.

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
| Swap dragon   | R         | /           | Y or LB      |

Esc pauses. In the lobby, turn left or right to pick your animal, and press 1, 2, or 3 to set how angry the orcs are.

Before the game starts you also choose:

- **Where to play.** Haunted Forest, Barren Wasteland, Frozen Tundra, or Smoking Volcano. Click one, or press your swap button to step through them. The game behind the title moves there, so you can look before you pick.
- **Your view.** Press your jump button (LT on a gamepad) to switch between looking through your animal's eyes and following it from behind. Each player chooses their own.

### If first-person games make you queasy

Two settings help, and they work together:

- **Steady camera**, a checkbox on the title screen. It removes the head bob, the shake when you are hurt, and the sway when you are dizzy. A jump lifts the camera only a little.
- **The view from behind.** It is always steady, and your animal stays on screen as a fixed point to look at.

Both choices are remembered for next time.

## How it works

- **The unicorn** stands in the middle. It zaps orcs with rainbow lightning, and rams any that get close. If its health runs out, the orcs take their bean and you lose.
- **Orcs** come in waves from the tree line. A red glow shows where. Grunts are plain, Sneaks are fast, Brutes are tough, and Chief Grumblegut leads the last wave.
  - Wargs hunt the nearest player instead of the unicorn. Jump as one lunges and its teeth miss. A warg that cannot catch you gives up after a while.
  - Archers stop at a distance and shoot, at you if you are close and at the unicorn if not. Sidestep or jump over an arrow, or stand behind a stone.
  - Mages cast two spells in turn. Fog hides the orcs inside it from your eyes, your aim help, and your radar. A hex puts one dragon tower to sleep. Both spells end when the mage does.
- **The radar** in the corner of your view shows the orcs as red dots. It turns as you turn, so up is always the way you face. Wargs are orange arrowheads, mages are purple, and fog is a grey patch.
- **Beans** drop from orcs. Walk near to grab them. The whole team shares one pile.
- **Dragons** cost beans. Hold the build button to see where the tower will go, then let go to hatch it. Aim at a tower you already have to grow its dragon. Each dragon grows twice.
  - Ember Dragon: spits fire at one orc.
  - Frost Dragon: chills and slows every orc nearby.
  - Boom Dragon: lobs a bomb that blasts a crowd.
- **Sidekicks.** Grow a dragon the second time and it leaves its roost to fly beside you. It fights as hard as a fully grown tower, and it goes for whatever you aim at. You can lead three. After that, fully grown dragons stay on their roosts.
- **Jumping** gets you over arrows, warg bites, and anything low: stumps, stones, tombstones, and bones. You can stand on those too.
- **Dizzy.** An orc's club makes you dizzy for a few seconds. A friend who stands close gets you up sooner.
- **Hurry.** Between waves, everyone can hold their throw button to bring the orcs on early.

## Tinker

Every number that shapes the game lives in `src/sim/config.js`: waves, costs, speeds, and health. The look of each place lives in `src/gfx/places.js`.

```sh
npm test          # checks the rules of the game
npm run balance   # bots play many games and report how they went
```

Two links help when testing by eye:

- `/?demo=2` starts a game played by two bots. Use 1 to 4.
- `/?demo=2&t=120&view=orbit` skips ahead two minutes and watches from above.
- Add `&place=forest`, `wasteland`, `tundra`, or `volcano` to pick the place, `&view=behind` for the view from behind, and `&steady=1` for the steady camera.

## Where things live

```
index.html, styles.css   the page, the title screen, and the look of the menus
server.mjs               a tiny static server for `npm start`
src/main.js              the loop: title, play, pause, and the ending
src/input.js             keyboards and gamepads
src/sim/                 the rules, with no graphics, so tests and bots can run them
src/gfx/                 the WebGL renderer, shaders, and models
src/gfx/places.js        the sky, light, ground, and scenery of each place
src/audio/audio.js       the techno and every sound effect, made from scratch in code
src/ui/hud.js            health bars, radar, and prompts
test/                    tests for the rules
tools/balance.mjs        the bot report
```

All of the art and sound is made by code. There are no image or audio files.

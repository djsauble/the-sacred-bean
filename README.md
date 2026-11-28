# The Sacred Bean

The unicorn ate the orcs' sacred bean. The orcs want it back. They are not polite about it.

This is a split-screen, first-person game for one to four players on one computer. You are fluffy animals. You guard a pink unicorn in a haunted woodland full of rainbows. You throw fluff, grab beans, and hatch dragon towers. Outlast eight waves of orcs and the bean is gone for good.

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
| Build or grow | F         | Right Shift | X or RB      |
| Swap dragon   | R         | /           | Y or LB      |

Esc pauses. In the lobby, turn left or right to pick your animal, and press 1, 2, or 3 to set how angry the orcs are.

## How it works

- **The unicorn** stands in the middle. It zaps orcs with rainbow lightning, and rams any that get close. If its health runs out, the orcs take their bean and you lose.
- **Orcs** come in waves from the tree line. A red glow shows where. Grunts are plain, Sneaks are fast, Brutes are tough, and Chief Grumblegut leads the last wave.
- **Beans** drop from orcs. Walk near to grab them. The whole team shares one pile.
- **Dragons** cost beans. Hold the build button to see where the tower will go, then let go to hatch it. Aim at a tower you already have to grow its dragon. Each dragon grows twice.
  - Ember Dragon: spits fire at one orc.
  - Frost Dragon: chills and slows every orc nearby.
  - Boom Dragon: lobs a bomb that blasts a crowd.
- **Dizzy.** An orc's club makes you dizzy for a few seconds. A friend who stands close gets you up sooner.
- **Hurry.** Between waves, everyone can hold their throw button to bring the orcs on early.

## Tinker

Every number that shapes the game lives in `src/sim/config.js`: waves, costs, speeds, and health.

```sh
npm test          # checks the rules of the game
npm run balance   # bots play many games and report how they went
```

Two links help when testing by eye:

- `/?demo=2` starts a game played by two bots. Use 1 to 4.
- `/?demo=2&t=120&view=orbit` skips ahead two minutes and watches from above.

## Where things live

```
index.html, styles.css   the page, the title screen, and the look of the menus
server.mjs               a tiny static server for `npm start`
src/main.js              the loop: title, play, pause, and the ending
src/input.js             keyboards and gamepads
src/sim/                 the rules, with no graphics, so tests and bots can run them
src/gfx/                 the WebGL renderer, shaders, and models
src/audio/audio.js       the techno and every sound effect, made from scratch in code
src/ui/hud.js            health bars, radar, and prompts
test/                    tests for the rules
tools/balance.mjs        the bot report
```

All of the art and sound is made by code. There are no image or audio files.

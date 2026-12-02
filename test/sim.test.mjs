// Tests for the game rules. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, wrapAngle, yawTo, wallDist, gateSpot } from '../src/sim/game.js';
import { runBots, botInput, makeBot } from '../src/sim/bots.js';
import {
  ARENA, ARROW, BARRICADE, CHOICE, DRAGONS, DRAGON_ORDER, ENGINEER, FORMATION, FORT, LEADER, MAGE, NECRO, ORCS, PET_FLUFF,
  PLACES, PLACE_ORDER, PLAYER, POWERS, PUFF, RIDER, SIDEKICK, STAGES, START_DRAGONS, SUPER, TEAM, TOWER, TRICKS, UNICORN, UPGRADES,
  UPGRADE_ORDER, UPGRADE_TREE, WALL, WAVES, WAVE_HP, DIFFICULTY, DELVE, CAMERA,
  SAPPER, GIANT, CHARGE, CANNON, CUSHION, POWERUPS, POWERUP_ORDER, TERRAIN,
} from '../src/sim/config.js';
import { Maze } from '../src/sim/maze.js';
import { makeRng } from '../src/sim/rng.js';

import { BUBBLES } from '../src/story.js';
import { menuDir } from '../src/input.js';

const DT = 1 / 60;
const idle = { move: 0, strafe: 0, turn: 0, fire: false, build: false, swap: false, jump: false };
const run = (game, seconds, inputs = []) => {
  for (let i = 0; i < seconds * 60 && !game.over; i++) game.step(DT, typeof inputs === 'function' ? inputs(game) : inputs);
};
const types = (game) => game.events.map((e) => e.type);
// A game with an empty clearing, for tests where walls, stones, and stumps would only get in the way.
// There is no tar on the ground either, and no powerups turn up, so that nothing happens by chance.
const openGame = (opts) => {
  const game = new Game(opts);
  game.obstacles.length = 0;
  game.walls.length = 0;
  game.terrain.length = 0;
  game.powerT = 1e9;
  game.drops = 0;
  return game;
};
// A low wall across the way from (x0, z) to (x1, z).
const lowWall = (x0, x1, z) => ({ kind: 'wall', r: WALL.radius, h: WALL.height, seed: 0, ax: x0, az: z, bx: x1, bz: z });
const tower = (type, x, z, more = {}) => ({ id: 900 + x + z, type, level: 0, x, z, cd: 0, aimYaw: 0, fireAnim: 0, scared: 0, hexed: 0, age: 1, owner: 0, ...more });

test('angles wrap and point the right way', () => {
  assert.ok(Math.abs(wrapAngle(Math.PI * 3) - Math.PI) < 1e-9 || Math.abs(wrapAngle(Math.PI * 3) + Math.PI) < 1e-9);
  assert.ok(Math.abs(yawTo(0, -1)) < 1e-9); // facing -z is yaw 0
  assert.ok(Math.abs(yawTo(-1, 0) - Math.PI / 2) < 1e-9); // turning left raises yaw
});

test('in the menus either stick of a gamepad goes sideways, and a slanted push does one thing', () => {
  assert.deepEqual(menuDir({ turn: 1, strafe: 0, move: 0 }), { x: 1, y: 0 }, 'the right stick, the D-pad, or the turn keys');
  assert.deepEqual(menuDir({ turn: 0, strafe: -1, move: 0 }), { x: -1, y: 0 }, 'the left stick, or the sidestep keys');
  assert.deepEqual(menuDir({ turn: 0, strafe: 0, move: -1 }), { x: 0, y: -1 });
  assert.deepEqual(menuDir({ turn: 0, strafe: 0.6, move: 0.9 }), { x: 0, y: 0.9 }, 'mostly up is up');
  assert.deepEqual(menuDir({ turn: 0, strafe: 0.9, move: 0.6 }), { x: 0.9, y: 0 }, 'mostly sideways is sideways');
  assert.deepEqual(menuDir({}), { x: 0, y: 0 }, 'a device that has not been read yet points nowhere');
});

test('a new game starts in the build phase with everyone around the unicorn', () => {
  const game = new Game({ players: [{}, {}, {}], seed: 3 });
  assert.equal(game.phase, 'build');
  assert.equal(game.players.length, 3);
  assert.equal(game.bank, DIFFICULTY.normal.startBeans);
  for (const p of game.players) {
    const d = Math.hypot(p.x, p.z);
    assert.ok(d > UNICORN.radius + PLAYER.radius && d < 10);
    // Each player faces away from the unicorn.
    assert.ok(-Math.sin(p.yaw) * p.x - Math.cos(p.yaw) * p.z > 0);
  }
});

test('the same seed gives the same game', () => {
  const a = runBots(new Game({ players: [{}, {}], seed: 42 }), { maxSeconds: 90 });
  const b = runBots(new Game({ players: [{}, {}], seed: 42 }), { maxSeconds: 90 });
  assert.equal(a.score, b.score);
  assert.equal(a.orcs.length, b.orcs.length);
  assert.deepEqual(a.players.map((p) => [p.x, p.z]), b.players.map((p) => [p.x, p.z]));
});

test('players walk forward, turn, and stay inside the clearing', () => {
  const game = openGame({ players: [{}], seed: 1 });
  const p = game.players[0];
  const yaw = p.yaw;
  run(game, 0.5, [{ ...idle, turn: 1 }]);
  assert.ok(wrapAngle(p.yaw - yaw) < -0.5, 'turning right lowers yaw');
  game.phaseTimer = 1e9; // hold the orcs back
  run(game, 20, [{ ...idle, move: 1 }]);
  assert.ok(Math.hypot(p.x, p.z) <= ARENA.radius - PLAYER.radius + 1e-6);
  assert.ok(Math.hypot(p.x, p.z) > 15);
});

test('players cannot walk through the unicorn or a tower', () => {
  const game = new Game({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  const p = game.players[0];
  p.yaw = yawTo(-p.x, -p.z); // face the unicorn
  run(game, 4, [{ ...idle, move: 1 }]);
  assert.ok(Math.hypot(p.x, p.z) >= UNICORN.radius + PLAYER.radius - 1e-6);
});

test('holding and letting go of build hatches a dragon and spends beans', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  const p = game.players[0];
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.mode, 'place');
  assert.equal(p.preview.ok, true);
  assert.equal(game.towers.length, 0, 'nothing is built while the button is held');
  game.step(DT, [idle]);
  assert.equal(game.towers.length, 1);
  assert.equal(game.bank, DIFFICULTY.normal.startBeans - DRAGONS[game.towers[0].type].cost[0]);
  assert.ok(types(game).includes('towerBuilt'));
  // The tower is where the preview was: straight ahead of the player.
  const t = game.towers[0];
  const d = Math.hypot(t.x - p.x, t.z - p.z);
  assert.ok(Math.abs(d - TOWER.reach) < 0.2);
});

test('building fails with a reason when it should', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  const p = game.players[0];
  game.bank = 0;
  game.step(DT, [{ ...idle, build: true }]);
  game.step(DT, [idle]);
  assert.equal(game.towers.length, 0);
  assert.equal(game.events.find((e) => e.type === 'buildFail').reason, 'beans');

  game.bank = 500;
  p.x = 0; p.z = 8; p.yaw = yawTo(0, -1); // looking at the unicorn from close by
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.reason, 'unicorn');

  p.yaw = yawTo(0, 1);
  game.step(DT, [{ ...idle, build: true }]);
  game.step(DT, [idle]);
  assert.equal(game.towers.length, 1);
  // A second dragon right next to the first is refused; aiming at the first one grows it instead.
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.mode, 'upgrade');
  game.step(DT, [idle]);
  assert.equal(game.towers[0].level, 1);
});

// Grows the dragon in front of the player once. Returns the events from that step.
const grow = (game) => {
  game.step(DT, [{ ...idle, build: true }]);
  game.events.length = 0;
  game.step(DT, [idle]);
  return types(game);
};
// A solo game with plenty of beans and one dragon hatched in front of the player.
const gameWithDragon = () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  game.bank = 5000;
  grow(game);
  assert.equal(game.towers.length, 1);
  return game;
};

test('a dragon grown all the way leaves its roost and follows the player', () => {
  const game = gameWithDragon();
  const p = game.players[0];
  const type = game.towers[0].type;
  grow(game);
  assert.equal(game.towers[0].level, 1);
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.sidekick, true, 'the preview says what the last growth does');
  assert.ok(grow(game).includes('sidekick'));
  assert.equal(game.towers.length, 0, 'the roost is gone');
  assert.equal(game.sidekicks.length, 1);
  assert.equal(game.sidekicks[0].type, type);
  assert.equal(p.stats.sidekicks, 1);

  // It keeps up as the player crosses the clearing.
  p.yaw += 2;
  run(game, 6, [{ ...idle, move: 1 }]);
  const s = game.sidekicks[0];
  assert.ok(Math.hypot(s.x - p.x, s.z - p.z) < 6, 'the sidekick stayed close');
  assert.ok(s.y > 0.8, 'and it is flying');
});

test('a sidekick fights the orcs near its player', () => {
  for (const type of DRAGON_ORDER) {
    const game = openGame({ players: [{}], seed: 1 });
    game.startWave(0);
    game.spawnQueue.length = 0;
    game.unicorn.zapCd = 1e9;
    game.unicorn.ramCd = 1e9;
    const p = game.players[0];
    p.x = 0; p.z = 20; p.yaw = yawTo(0, 1);
    game.sidekicks.push({ id: 900, type, owner: 0, slot: 0, x: p.x, z: p.z, y: 1, aimYaw: 0, cd: 0, fireAnim: 0, scared: 0, age: 1, speedNow: 0 });
    const orc = game.spawnOrc({ type: 'brute', angle: 0 });
    orc.x = 0; orc.z = 27; orc.stun = 99;
    run(game, 4, [idle]);
    assert.ok(orc.hp < orc.maxHp, `${type} sidekick hurt the orc`);
  }
});

test('each player leads only so many sidekicks, and later dragons stay on their roosts', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  game.bank = 5000;
  const p = game.players[0];
  for (let i = 0; i < SIDEKICK.perPlayer; i++) {
    game.sidekicks.push({ id: 900 + i, type: 'ember', owner: 0, slot: i, x: p.x, z: p.z, y: 1, aimYaw: 0, cd: 1e9, fireAnim: 0, scared: 0, age: 1, speedNow: 0 });
  }
  grow(game);
  grow(game);
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.sidekick, false);
  assert.ok(grow(game).includes('towerUpgraded'));
  assert.equal(game.towers.length, 1);
  assert.equal(game.towers[0].level, 2);
  assert.equal(game.sidekicks.length, SIDEKICK.perPlayer);
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.mode, 'max');
  assert.equal(p.preview.ok, false);
});

test('when one player grows a dragon, a friend looking at the same dragon sees it as it is now', () => {
  const game = openGame({ players: [{}, {}, {}], seed: 3 });
  game.phaseTimer = 1e9;
  game.bank = 5000;
  // The first and third players stand side by side, in front of the same young dragon.
  const [a, , b] = game.players;
  game.towers.push(tower('mother', 12, 0, { level: 1 }));
  a.x = 11.7; a.z = TOWER.reach; a.yaw = 0;
  b.x = 12.3; b.z = TOWER.reach; b.yaw = 0;
  // The third player leads a full set of sidekicks, so the dragon it grows stays on its roost.
  for (let i = 0; i < SIDEKICK.perPlayer; i++) {
    game.sidekicks.push({ id: 800 + i, type: 'ember', owner: 2, slot: i, x: b.x, z: b.z, y: 1, aimYaw: 0, cd: 1e9, fireAnim: 0, scared: 0, age: 1, speedNow: 0 });
  }
  game.step(DT, [idle, idle, { ...idle, build: true }]);
  assert.equal(a.preview.mode, 'upgrade');
  assert.equal(a.preview.sidekick, true);
  game.step(DT, [idle, idle, idle]);
  assert.equal(game.towers[0].level, 2);
  // The first player took its turn before the dragon grew. What it sees must not be left over from then.
  assert.equal(a.preview.mode, 'max', 'a fully grown dragon has no next stage to show');
  assert.ok(STAGES[a.preview.tower.level], 'the stage on screen is a real one');

  // The same goes for a dragon that flies off as somebody else's sidekick.
  game.towers.push(tower('ember', 12, 0, { id: 950, level: 1 }));
  game.towers.shift();
  game.sidekicks.length = 0;
  game.step(DT, [idle, idle, { ...idle, build: true }]);
  assert.equal(a.preview.tower, game.towers[0]);
  game.step(DT, [idle, idle, idle]);
  assert.equal(game.towers.length, 0, 'it left its roost');
  assert.equal(a.preview.tower, null, 'so there is no roost left to grow');
});

test('players jump, come back down, and cannot jump while dizzy', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  const p = game.players[0];
  game.step(DT, [{ ...idle, jump: true }]);
  assert.ok(types(game).includes('jump'));
  let top = 0;
  for (let i = 0; i < 30; i++) { game.step(DT, [{ ...idle, jump: true }]); top = Math.max(top, p.y); }
  assert.ok(top > 1 && top < 2, `a jump is about as high as the animal is tall (${top.toFixed(2)})`);
  run(game, 1, [{ ...idle, jump: true }]);
  assert.equal(p.y, 0, 'holding the button does not keep hopping');
  assert.ok(types(game).includes('land'));

  game.hurtPlayer(p, 999, { x: p.x + 1, z: p.z });
  run(game, 0.5, [{ ...idle, jump: true }]);
  assert.equal(p.y, 0);
});

test('a player can jump onto a stump, stand on it, and step off', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  const p = game.players[0];
  p.x = 0; p.z = 20; p.yaw = yawTo(0, 1);
  game.obstacles.push({ kind: 'stump', r: 0.85, h: 0.75, x: 0, z: 22.2, rot: 0, size: 1 });
  run(game, 1, [{ ...idle, move: 1 }]);
  assert.ok(p.z < 22.2 - 0.85 - PLAYER.radius + 0.01, 'walking into it does nothing');
  game.step(DT, [{ ...idle, move: 1, jump: true }]);
  run(game, 0.22, [{ ...idle, move: 1 }]); // a short hop forward, not a running leap
  run(game, 0.6, [idle]);
  assert.equal(p.y, 0.75, 'standing on top');
  assert.ok(Math.hypot(p.x, p.z - 22.2) < 0.85);
  run(game, 1.5, [{ ...idle, move: 1 }]);
  assert.equal(p.y, 0, 'back on the ground on the far side');
  assert.ok(p.z > 22.2 + 0.85);
});

test('a warg hunts a player, misses one who jumps, and gives up on one it cannot reach', () => {
  const setup = () => {
    const game = openGame({ players: [{}], seed: 1 });
    game.startWave(0);
    game.spawnQueue.length = 0;
    game.unicorn.zapCd = 1e9;
    game.unicorn.ramCd = 1e9;
    const p = game.players[0];
    p.x = 0; p.z = 20;
    const warg = game.spawnOrc({ type: 'warg', angle: 0 });
    warg.x = 0; warg.z = 30;
    return { game, p, warg };
  };
  // It runs at the player, not the unicorn, and bites.
  const a = setup();
  run(a.game, 3, [idle]);
  assert.ok(a.p.hp < PLAYER.maxHp, 'the player was bitten');

  // A player in the air is out of reach of its teeth.
  const b = setup();
  b.warg.x = b.p.x; b.warg.z = b.p.z + 1.2;
  b.p.y = 1; b.p.vy = 2;
  run(b.game, 0.3, [idle]);
  assert.equal(b.p.hp, PLAYER.maxHp);

  // Perched on a stone, the player is safe, and in time the warg goes for the unicorn instead.
  const c = setup();
  c.game.obstacles.push({ kind: 'rock', r: 1.2, h: 1.0, x: 0, z: 20, rot: 0, size: 1 });
  c.p.y = 1.0;
  run(c.game, ORCS.warg.patience + 4, [idle]);
  assert.equal(c.p.hp, PLAYER.maxHp);
  assert.ok(Math.hypot(c.warg.x, c.warg.z) < 14, 'the warg left for the unicorn');
});

test('an archer stops short and shoots the unicorn, and a stone blocks its arrows', () => {
  const setup = () => {
    const game = openGame({ players: [{}], seed: 1 });
    game.startWave(0);
    game.spawnQueue.length = 0;
    game.unicorn.zapCd = 1e9;
    game.unicorn.ramCd = 1e9;
    game.players[0].x = -30; game.players[0].z = 0; // far from the fight
    const archer = game.spawnOrc({ type: 'archer', angle: 0 });
    archer.x = 0; archer.z = 20;
    return { game, archer };
  };
  const a = setup();
  run(a.game, 12, [idle]);
  const d = Math.hypot(a.archer.x, a.archer.z);
  assert.ok(d > ARROW.range - 2 && d <= ARROW.range, `it shoots from a distance (${d.toFixed(1)})`);
  assert.ok(a.game.unicorn.hp < UNICORN.maxHp, 'its arrows hurt the unicorn');

  const b = setup();
  b.game.obstacles.push({ kind: 'spire', r: 1.0, h: 99, x: 0, z: 5, rot: 0, size: 1 });
  b.archer.z = 11; // already in range, with the spire in the way
  let misses = 0;
  for (let i = 0; i < 60 * 12; i++) {
    b.game.step(DT, [idle]);
    misses += b.game.events.filter((e) => e.type === 'arrowMiss').length;
    b.game.events.length = 0;
  }
  assert.ok(misses >= 2);
  assert.equal(b.game.unicorn.hp, UNICORN.maxHp);
});

test('an archer shoots at a player who is close, and a jump clears the arrow', () => {
  const shot = (jump) => {
    const game = openGame({ players: [{}], seed: 1 });
    game.startWave(0);
    game.spawnQueue.length = 0;
    const p = game.players[0];
    p.x = 0; p.z = 20;
    const archer = game.spawnOrc({ type: 'archer', angle: 0 });
    archer.x = 0; archer.z = 29;
    for (let i = 0; i < 60 * 5; i++) {
      const arrow = game.arrows[0];
      const near = arrow && Math.hypot(arrow.x - p.x, arrow.z - p.z) < 4.5;
      game.step(DT, [{ ...idle, jump: jump && near }]);
      if (p.hp < PLAYER.maxHp || (arrow && !game.arrows.length)) break;
    }
    return p.hp;
  };
  assert.ok(shot(false) < PLAYER.maxHp, 'standing still, the player is hit');
  assert.equal(shot(true), PLAYER.maxHp, 'jumping, the arrow passes underneath');
});

test('a mage calls up fog that hides orcs, then puts a dragon to sleep', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.startWave(0);
  game.spawnQueue.length = 0;
  game.unicorn.zapCd = 1e9;
  game.unicorn.ramCd = 1e9;
  const p = game.players[0];
  p.x = 0; p.z = 6; p.yaw = yawTo(0, 1);
  game.towers.push({ id: 1, type: 'ember', level: 0, x: 8, z: 22, cd: 1e9, aimYaw: 0, fireAnim: 0, scared: 0, hexed: 0, age: 1, owner: 0 });
  const mage = game.spawnOrc({ type: 'mage', angle: 0 });
  mage.x = 0; mage.z = 30; mage.hp = mage.maxHp = 1e6;
  const seen = new Set();
  const until = (type) => {
    for (let i = 0; i < 60 * 12 && !seen.has(type); i++) {
      game.step(DT, [idle]);
      for (const t of types(game)) seen.add(t);
      game.events.length = 0;
    }
    assert.ok(seen.has(type), `the mage cast ${type}`);
  };

  until('fog');
  assert.equal(game.fogs.length, 1);
  const fog = game.fogs[0];
  run(game, 1, [idle]); // let the cloud gather
  const grunt = game.spawnOrc({ type: 'grunt', angle: 0 });
  grunt.x = fog.x; grunt.z = fog.z; grunt.stun = 99;
  mage.stun = 99;
  p.yaw = yawTo(grunt.x - p.x, grunt.z - p.z);
  game.step(DT, [idle]);
  assert.equal(game.hiddenInFog(grunt, p), true);
  assert.equal(p.aimLock, false, 'aim help cannot find an orc in the fog');
  p.x = grunt.x; p.z = grunt.z - MAGE.fogSight + 1;
  assert.equal(game.hiddenInFog(grunt, p), false, 'up close, the player can see it');
  mage.stun = 0;

  until('hex');
  const tower = game.towers[0];
  assert.ok(tower.hexed > 0);
  tower.cd = 0;
  const hp = grunt.hp;
  grunt.x = 8; grunt.z = 27; // right beside the sleeping dragon, and out of the fog
  run(game, 2, [idle]);
  assert.equal(grunt.hp, hp, 'a sleeping dragon does not fight');

  // The spells end with the mage.
  game.damageOrc(mage, 1e9, 0);
  assert.equal(tower.hexed, 0);
  assert.ok(game.fogs.every((f) => f.life - f.t <= 1));
  assert.ok(types(game).includes('dispel'));
});

test('every place has its own things in the clearing, and an unknown place is the forest', () => {
  for (const place of PLACE_ORDER) {
    const game = new Game({ players: [{}], seed: 4, place });
    assert.equal(game.place, place);
    assert.ok(game.obstacles.length >= 8);
    const kinds = new Set(PLACES[place].obstacles.map((o) => o.kind));
    for (const o of game.obstacles) {
      assert.ok(kinds.has(o.kind), `${o.kind} belongs in the ${place}`);
      assert.ok(o.h > 0);
    }
  }
  assert.equal(new Game({ place: 'the moon' }).place, 'forest');
  // The place changes what the clearing looks like, not where things are.
  const a = new Game({ seed: 4, place: 'forest' }), b = new Game({ seed: 4, place: 'volcano' });
  assert.deepEqual(a.obstacles.map((o) => [o.x, o.z]), b.obstacles.map((o) => [o.x, o.z]));
});

test('swap cycles through every kind of dragon the team has unlocked, and the other things it can build', () => {
  // A new game has one kind of dragon. A cannon and a whoopee cushion can be built from the start too.
  const plain = new Game({ players: [{}], seed: 1 });
  assert.deepEqual(plain.buildList(), [...START_DRAGONS, 'cannon', 'cushion']);
  assert.equal(plain.players[0].pick, START_DRAGONS[0]);
  plain.step(DT, [{ ...idle, swap: true }]);
  assert.equal(plain.players[0].pick, 'cannon');

  const game = new Game({ players: [{}], seed: 1, upgrades: ['frost', 'boom', 'cyborg', 'mother'] });
  const p = game.players[0];
  const all = game.buildList();
  assert.deepEqual(all, [...DRAGON_ORDER, 'cannon', 'cushion']);
  const seen = new Set([p.pick]);
  for (let i = 0; i < all.length - 1; i++) {
    game.step(DT, [{ ...idle, swap: true }]);
    game.step(DT, [idle]);
    seen.add(p.pick);
  }
  assert.equal(seen.size, all.length);
  assert.ok(DRAGON_ORDER.includes('cyborg') && DRAGON_ORDER.includes('mother'));
  game.step(DT, [{ ...idle, swap: true }]);
  game.step(DT, [{ ...idle, swap: true }]); // holding the button does not keep cycling
  assert.equal(p.pick, [...seen][0]);
});

test('fluff hits an orc straight ahead, and a kill drops beans', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.startWave(0);
  game.spawnQueue.length = 0;
  const p = game.players[0];
  const orc = game.spawnOrc({ type: 'runner', angle: 0 });
  orc.x = p.x - Math.sin(p.yaw) * 8;
  orc.z = p.z - Math.cos(p.yaw) * 8;
  orc.stun = 99; // hold it still
  const hp = orc.hp;
  run(game, 0.6, [{ ...idle, fire: true }]);
  assert.ok(orc.hp < hp, 'the orc was hurt');
  run(game, 3, [{ ...idle, fire: true }]);
  assert.equal(orc.hp, 0);
  assert.equal(game.players[0].stats.kills, 1);
  assert.ok(game.score >= ORCS.runner.score);
});

test('aim help bends a throw toward an orc that is a little off center', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.startWave(0);
  game.spawnQueue.length = 0;
  const p = game.players[0];
  const orc = game.spawnOrc({ type: 'grunt', angle: 0 });
  const off = p.yaw + 0.12;
  orc.x = p.x - Math.sin(off) * 10;
  orc.z = p.z - Math.cos(off) * 10;
  orc.stun = 99;
  game.step(DT, [idle]);
  assert.equal(p.aimLock, true);
  const hp = orc.hp;
  run(game, 0.8, [{ ...idle, fire: true }]);
  assert.ok(orc.hp < hp);
});

test('beans are pulled in and banked when a player is near', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  const p = game.players[0];
  const bank = game.bank;
  game.beans.push({ id: 999, x: p.x + 2, z: p.z, value: 5, age: 0, homing: false });
  run(game, 1.5, [idle]);
  assert.equal(game.beans.length, 0);
  assert.equal(game.bank, bank + 5);
  assert.equal(p.stats.beans, 5);
});

test('the unicorn zaps a chain of orcs and rams one that gets close', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.startWave(0);
  game.spawnQueue.length = 0;
  for (let i = 0; i < 3; i++) {
    const o = game.spawnOrc({ type: 'brute', angle: 0 });
    o.x = 9 + i * 2; o.z = 0; o.stun = 99;
  }
  game.unicorn.zapCd = 0;
  game.step(DT, [idle]);
  const zap = game.events.find((e) => e.type === 'zap');
  assert.ok(zap, 'a zap happened');
  assert.equal(zap.points.length, 3);
  assert.ok(game.orcs.every((o) => o.hp < o.maxHp));

  const near = game.spawnOrc({ type: 'brute', angle: 0 });
  near.x = 0; near.z = 3.5; near.stun = 99;
  game.unicorn.ramCd = 0;
  const hp = near.hp;
  run(game, 1, [idle]);
  assert.ok(types(game).includes('ram'));
  assert.ok(near.hp < hp);
  assert.ok(Math.hypot(near.x, near.z) > 3.5, 'the orc was knocked back');
  assert.equal(game.unicorn.x, 0, 'the unicorn returned home');
});

test('each kind of dragon does its job', () => {
  for (const type of DRAGON_ORDER) {
    const game = openGame({ players: [{}], seed: 1 });
    game.startWave(0);
    game.spawnQueue.length = 0;
    game.unicorn.zapCd = 1e9;
    game.unicorn.ramCd = 1e9;
    game.towers.push({ id: 1, type, level: 0, x: 0, z: 12, cd: 0, aimYaw: 0, fireAnim: 0, scared: 0, age: 1, owner: 0 });
    const orc = game.spawnOrc({ type: 'brute', angle: 0 });
    orc.x = 0; orc.z = 17; orc.stun = 99;
    run(game, 4, [idle]);
    assert.ok(orc.hp < orc.maxHp, `${type} dragon hurt the orc`);
    if (type === 'frost') assert.ok(orc.slow < 1, 'frost slows');
  }
});

test('a scared dragon holds its fire', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.startWave(0);
  game.spawnQueue.length = 0;
  game.unicorn.zapCd = 1e9;
  game.towers.push({ id: 1, type: 'ember', level: 0, x: 0, z: 12, cd: 0, aimYaw: 0, fireAnim: 0, scared: 5, age: 1, owner: 0 });
  const orc = game.spawnOrc({ type: 'brute', angle: 0 });
  orc.x = 0; orc.z = 17; orc.stun = 99;
  run(game, 2, [idle]);
  assert.equal(orc.hp, orc.maxHp);
});

test('orcs walk around obstacles and towers to reach the unicorn', () => {
  const game = new Game({ players: [{}], seed: 9 });
  game.startWave(0);
  game.spawnQueue.length = 0;
  game.unicorn.zapCd = 1e9;
  game.unicorn.ramCd = 1e9;
  // A wall of towers and stones right in the way.
  for (const z of [10, 16, 22]) game.towers.push({ id: z, type: 'frost', level: 0, x: 0, z, cd: 1e9, aimYaw: 0, fireAnim: 0, scared: 1e9, age: 1, owner: 0 });
  game.obstacles.push({ kind: 'rock', r: 1.4, x: 0.3, z: 28, rot: 0, size: 1 });
  const orc = game.spawnOrc({ type: 'grunt', angle: 0 });
  orc.x = 0; orc.z = 36;
  game.players[0].x = -30; game.players[0].z = -5;
  run(game, 40, [idle]);
  assert.ok(Math.hypot(orc.x, orc.z) < UNICORN.radius + orc.def.radius + 0.6, 'the orc arrived');
  assert.ok(game.unicorn.hp < UNICORN.maxHp, 'and started bonking');
});

test('a bonked player gets dizzy, and a friend helps them up sooner', () => {
  const solo = new Game({ players: [{}], seed: 1 });
  solo.phaseTimer = 1e9;
  const p = solo.players[0];
  solo.hurtPlayer(p, 999, { x: p.x + 1, z: p.z });
  assert.ok(p.dizzy > 0);
  const before = [p.x, p.z];
  run(solo, 1, [{ ...idle, move: 1, fire: true }]);
  assert.equal(solo.puffs.length, 0, 'dizzy players cannot throw');
  assert.ok(Math.hypot(p.x - before[0], p.z - before[1]) < 3, 'or walk');
  run(solo, PLAYER.dizzyTime, [idle]);
  assert.equal(p.dizzy, 0);
  assert.ok(p.hp >= PLAYER.recoverHp && p.hp < PLAYER.maxHp);

  const duo = new Game({ players: [{}, {}], seed: 1 });
  duo.phaseTimer = 1e9;
  const [a, b] = duo.players;
  duo.hurtPlayer(a, 999, { x: a.x + 1, z: a.z });
  b.x = a.x + 1; b.z = a.z;
  run(duo, PLAYER.helpTime + 0.2, [idle, idle]);
  assert.equal(a.dizzy, 0);
  assert.equal(b.stats.helps, 1);
});

test('waves grow with the number of players', () => {
  const one = new Game({ players: [{}], seed: 1 });
  const four = new Game({ players: [{}, {}, {}, {}], seed: 1 });
  one.startWave(3);
  four.startWave(3);
  assert.ok(four.spawnQueue.length > one.spawnQueue.length * 1.8);
});

test('every wave lists orcs that exist, and the last wave has the chief', () => {
  for (const w of WAVES) for (const g of w.groups) assert.ok(ORCS[g.type], g.type);
  assert.ok(WAVES.at(-1).groups.some((g) => g.type === 'chief'));
  // The new kinds each turn up somewhere.
  const all = new Set(WAVES.flatMap((w) => w.groups.map((g) => g.type)));
  for (const type of ['warg', 'archer', 'mage', 'necro']) assert.ok(all.has(type), type);
  assert.equal(WAVES.length, 10);
  assert.equal(new Game().waveCount, 10);
});

test('holding fire hurries the next wave, but only if everyone does', () => {
  const game = new Game({ players: [{}, {}], seed: 1 });
  const t = game.phaseTimer;
  run(game, 1, [{ ...idle, fire: true }, idle]);
  assert.ok(Math.abs(t - game.phaseTimer - 1) < 0.05);
  run(game, 1, [{ ...idle, fire: true }, { ...idle, fire: true }]);
  assert.ok(t - game.phaseTimer > 4);
});

test('with nobody defending, the orcs take the bean back', () => {
  const game = new Game({ players: [{}], seed: 5 });
  run(game, 600, [idle]);
  assert.equal(game.phase, 'lost');
  assert.equal(game.unicorn.hp, 0);
  const frozen = game.time;
  game.step(DT, [idle]);
  assert.equal(game.time, frozen, 'a finished game does not move');
});

test('bots can win a gentle game, and every wave ends', () => {
  const game = runBots(new Game({ players: [{}, {}], difficulty: 'easy', seed: 11 }));
  assert.equal(game.phase, 'won');
  assert.equal(game.wave, WAVES.length - 1);
  assert.equal(game.orcs.length, 0);
  assert.ok(game.towers.length >= 6);
  assert.ok(game.score > 5000);
  assert.ok(game.sidekicks.length >= 1, 'the bots earned a sidekick');
});

test('bots never leave the clearing or stand inside something solid', () => {
  const game = new Game({ players: [{}, {}, {}], difficulty: 'normal', seed: 21 });
  const mems = game.players.map(() => makeBot());
  for (let i = 0; i < 60 * 150 && !game.over; i++) {
    game.step(DT, game.players.map((_, k) => botInput(game, k, mems[k], DT)));
    game.events.length = 0;
    if (i % 30) continue;
    for (const p of game.players) {
      assert.ok(Math.hypot(p.x, p.z) <= ARENA.radius, 'inside the clearing');
      for (const o of game.obstacles) assert.ok(p.y >= o.h - 0.05 || Math.hypot(p.x - o.x, p.z - o.z) >= o.r + PLAYER.radius - 0.05, 'not inside a stone');
      for (const t of game.towers) assert.ok(Math.hypot(p.x - t.x, p.z - t.z) >= TOWER.radius + PLAYER.radius - 0.05);
      for (const w of game.walls) assert.ok(p.y >= w.h - 0.05 || wallDist(w, p.x, p.z) >= w.r + PLAYER.radius - 0.05, 'not inside a wall');
    }
    for (const a of game.towers) for (const b of game.towers) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= TOWER.spacing - 1e-6);
  }
});

// ------------------------------------------------------------ cyborg dragons

test('a cyborg dragon fires a laser through a whole line of orcs', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.startWave(0);
  game.spawnQueue.length = 0;
  game.unicorn.zapCd = 1e9;
  game.unicorn.ramCd = 1e9;
  game.towers.push(tower('cyborg', 0, 12));
  const line = [16, 19, 22].map((z) => {
    const orc = game.spawnOrc({ type: 'brute', angle: 0 });
    orc.x = 0; orc.z = z; orc.stun = 99;
    return orc;
  });
  const aside = game.spawnOrc({ type: 'brute', angle: 0 });
  aside.x = 6; aside.z = 19; aside.stun = 99;
  game.events.length = 0;
  run(game, 0.5, [idle]);
  assert.ok(types(game).includes('laser'));
  for (const orc of line) assert.equal(orc.hp, orc.maxHp - DRAGONS.cyborg.damage[0], 'one beam hit every orc in the line');
  assert.equal(aside.hp, aside.maxHp, 'and missed the one standing to the side');
});

test('a cyborg dragon cannot be hexed or scared', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.startWave(0);
  game.spawnQueue.length = 0;
  game.unicorn.zapCd = 1e9;
  game.unicorn.ramCd = 1e9;
  const cyborg = tower('cyborg', 8, 14, { cd: 1e9 });
  const ember = tower('ember', -8, 14, { cd: 1e9 });
  game.towers.push(cyborg);
  const mage = game.spawnOrc({ type: 'mage', angle: 0 });
  mage.x = 6; mage.z = 20; mage.spell = 'hex';
  game.castSpell(mage);
  assert.equal(cyborg.hexed, 0, 'the hex found nothing it could stick to');
  game.towers.push(ember);
  mage.spell = 'hex';
  game.castSpell(mage);
  assert.ok(ember.hexed > 0, 'an ember dragon nods off as usual');
  mage.hp = 0;
  const chief = game.spawnOrc({ type: 'chief', angle: 0 });
  chief.x = 0; chief.z = 16; chief.roarCd = 0;
  run(game, 0.2, [idle]);
  assert.ok(ember.scared > 0, 'the roar spooks the ember dragon');
  assert.equal(cyborg.scared, 0, 'and not the cyborg');
});

// --------------------------------------------------------------------- walls

test('every clearing has long walls, kept apart from each other and from the middle', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const game = new Game({ players: [{}], seed });
    assert.ok(game.walls.length >= 3, 'several walls');
    for (const w of game.walls) {
      assert.ok(Math.hypot(w.bx - w.ax, w.bz - w.az) >= WALL.length[0] - 1e-6, 'each one is long');
      assert.ok(wallDist(w, 0, 0) > TOWER.keepOut + 2, 'clear of the unicorn');
      for (const o of game.obstacles) assert.ok(wallDist(w, o.x, o.z) >= WALL.clear, 'room to walk between a wall and a stone');
    }
  }
});

test('an orc has to walk around a wall', () => {
  const walk = (withWall) => {
    const game = openGame({ players: [{}], seed: 1 });
    game.startWave(0);
    game.spawnQueue.length = 0;
    game.unicorn.zapCd = 1e9;
    game.unicorn.ramCd = 1e9;
    if (withWall) game.walls.push(lowWall(-5, 5, 20));
    game.players[0].x = -30; game.players[0].z = -5;
    const orc = game.spawnOrc({ type: 'grunt', angle: 0 });
    orc.x = 0.5; orc.z = 30;
    let wide = 0, time = 0;
    while (Math.hypot(orc.x, orc.z) > 4 && time < 60) {
      game.step(DT, [idle]);
      time += DT;
      wide = Math.max(wide, Math.abs(orc.x));
      if (withWall) assert.ok(wallDist(game.walls[0], orc.x, orc.z) >= WALL.radius + orc.def.radius - 0.05, 'never inside the wall');
    }
    return { wide, time };
  };
  const open = walk(false), walled = walk(true);
  assert.ok(open.wide < 1.5, 'with nothing in the way, it walks straight in');
  assert.ok(walled.wide > 5, 'it went out past the end of the wall');
  assert.ok(walled.time < 30, 'and still arrived');
  assert.ok(walled.time > open.time + 1, 'but it took longer');
});

test('orcs of every size get past the walls of a real clearing', () => {
  for (const seed of [3, 7, 12]) {
    const game = new Game({ players: [{}], seed });
    game.startWave(0);
    game.spawnQueue.length = 0;
    game.unicorn.zapCd = 1e9;
    game.unicorn.ramCd = 1e9;
    game.unicorn.hp = game.unicorn.maxHp = 1e9;
    game.players[0].dizzy = 1e9; // nobody for the wargs to chase
    const orcs = [];
    for (let i = 0; i < 12; i++) orcs.push(game.spawnOrc({ type: ['grunt', 'runner', 'brute', 'chief'][i % 4], angle: (i / 12) * Math.PI * 2 }));
    run(game, 60, [idle]);
    for (const orc of orcs) assert.ok(Math.hypot(orc.x, orc.z) < 8, `a ${orc.type} reached the unicorn (seed ${seed})`);
  }
});

test('a player is stopped by a wall, can jump over it, and can stand on top', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  game.walls.push(lowWall(-5, 5, 22));
  const p = game.players[0];
  const edge = 22 - WALL.radius - PLAYER.radius;
  p.x = 0; p.z = 20; p.yaw = yawTo(0, 1);
  run(game, 1, [{ ...idle, move: 1 }]);
  assert.ok(p.z < edge + 0.01, 'walking into it does nothing');
  game.step(DT, [{ ...idle, move: 1, jump: true }]);
  run(game, 1.2, [{ ...idle, move: 1 }]);
  assert.equal(p.y, 0);
  assert.ok(p.z > 22 + WALL.radius, 'a running jump clears it');
  // A short hop lands on top.
  p.x = 0; p.z = edge; p.vx = 0; p.vz = 0;
  game.step(DT, [{ ...idle, move: 1, jump: true }]);
  run(game, 0.2, [{ ...idle, move: 1 }]);
  run(game, 0.6, [idle]);
  assert.equal(p.y, WALL.height, 'standing on the wall');
});

test('fluff flies over a low wall, and a dragon cannot be built on one', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.startWave(0);
  game.spawnQueue.length = 0;
  game.unicorn.zapCd = 1e9;
  game.walls.push(lowWall(-5, 5, 22));
  const p = game.players[0];
  p.x = 0; p.z = 18; p.yaw = yawTo(0, 1);
  const orc = game.spawnOrc({ type: 'brute', angle: 0 });
  orc.x = 0; orc.z = 26; orc.stun = 99;
  run(game, 1, [{ ...idle, fire: true }]);
  assert.ok(orc.hp < orc.maxHp, 'the throw went over the wall');
  p.z = 22 - TOWER.reach;
  game.bank = 999;
  game.step(DT, [{ ...idle, build: true }]);
  game.events.length = 0;
  game.step(DT, [idle]);
  assert.deepEqual(game.events.filter((e) => e.type === 'buildFail').map((e) => e.reason), ['blocked']);
});

// ------------------------------------------------------- storm the fortress

const stormGame = (opts = {}) => {
  const game = new Game({ players: [{}], seed: 1, mode: 'storm', ...opts });
  game.phaseTimer = 0;
  game.step(DT, [idle]);
  game.partyTimer = 1e9; // no war parties unless a test asks for them
  game.unicorn.zapCd = 1e9;
  game.unicorn.ramCd = 1e9;
  return game;
};

test('storming the fortress: there is a keep, a gate, watchtowers, and a fence, and no waves', () => {
  const game = new Game({ players: [{}, {}], seed: 4, mode: 'storm' });
  assert.equal(game.mode, 'storm');
  assert.equal(game.forts.filter((f) => f.kind === 'watch').length, FORT.watch.spots.length + FORT.watch.yard.length);
  assert.ok(game.keep && game.gate);
  assert.equal(game.keep.open, false, 'the keep cannot be reached at first');
  // It is a big fort: the yard is wide enough to walk around in, and the keep is the biggest thing in the clearing.
  assert.ok(FORT.fence.ring - FORT.keep.radius > 7 && FORT.keep.radius > 4 && FORT.gate.radius > 2.5);
  const yard = game.forts.filter((f) => f.yard);
  assert.equal(yard.length, FORT.watch.yard.length + FORT.treb.spots.length);
  assert.equal(yard.filter((f) => f.kind === 'treb').length, 2, 'two trebuchets stand in the yard as well');
  for (const f of yard) {
    assert.equal(f.open, false, 'the towers in the yard are out of reach too');
    assert.ok(Math.hypot(f.x - game.keep.x, f.z - game.keep.z) < FORT.fence.ring - 3, 'inside the fence');
  }
  for (const w of game.walls) if (w.kind === 'wall') assert.ok(wallDist(w, game.keep.x, game.keep.z) > FORT.fence.ring, 'no stone wall crosses the fence');
  assert.ok(game.walls.some((w) => w.kind === 'fence' && w.h > 3));
  for (const f of game.forts) assert.ok(Math.hypot(f.x, f.z) < ARENA.radius, 'the whole fort is in the clearing');
  for (const o of game.obstacles) for (const f of game.forts) assert.ok(Math.hypot(o.x - f.x, o.z - f.z) > o.r + f.def.radius);
  assert.equal(new Game({ players: [{}], mode: 'nonsense' }).mode, 'guard');
  assert.equal(new Game({ players: [{}] }).forts.length, 0, 'guarding the unicorn has no fort');
  // A bigger team faces a sturdier fort.
  assert.ok(game.keep.maxHp > new Game({ players: [{}], seed: 4, mode: 'storm' }).keep.maxHp);
});

test('war parties come out of the gate and go for the unicorn', () => {
  const game = stormGame();
  assert.equal(game.phase, 'wave');
  game.partyTimer = 0;
  game.players[0].x = 30; game.players[0].z = 10;
  run(game, 1.5, [idle]);
  assert.equal(game.wave, 0);
  assert.ok(game.orcs.length > 0);
  const gate = gateSpot();
  for (const o of game.orcs) assert.ok(Math.hypot(o.x - gate.x, o.z - gate.z) < 9, 'they start at the gate');
  game.partyTimer = 1e9;
  game.unicorn.hp = game.unicorn.maxHp = 1e6;
  run(game, 40, [idle]);
  assert.ok(game.unicorn.hp < game.unicorn.maxHp, 'and they reach the unicorn');
  assert.equal(game.phase, 'wave', 'clearing a party does not end the raid');
});

test('fluff knocks down a watchtower, which drops beans', () => {
  const game = stormGame();
  const watch = game.forts.find((f) => f.kind === 'watch');
  const p = game.players[0];
  p.invuln = 1e9; // never mind the archer
  p.x = watch.x; p.z = watch.z + 8; p.yaw = yawTo(0, -1);
  game.step(DT, [idle]);
  assert.equal(p.aimTarget, watch, 'aim help finds the tower');
  game.events.length = 0;
  run(game, 40, [{ ...idle, fire: true }]);
  assert.equal(watch.hp, 0);
  assert.ok(types(game).includes('fortDown'));
  assert.ok(game.choice, 'a fallen watchtower is worth an upgrade');
  game.resolveChoice();
  assert.ok(p.stats.smashed >= watch.maxHp);
  assert.ok(game.bank > DIFFICULTY.normal.startBeans || game.beans.length > 0, 'beans fell out');
  // What is left of it is no longer in the way.
  p.x = watch.x; p.z = watch.z + 3; p.yaw = yawTo(0, -1);
  run(game, 1.5, [{ ...idle, move: 1 }]);
  assert.ok(p.z < watch.z);
});

test('a watchtower archer shoots at a player who comes close', () => {
  const game = stormGame();
  const watch = game.forts.find((f) => f.kind === 'watch');
  const p = game.players[0];
  p.x = watch.x; p.z = watch.z + 9;
  game.events.length = 0;
  run(game, 6, [idle]);
  assert.ok(types(game).includes('arrow'));
  assert.ok(types(game).includes('playerHurt'), 'standing still gets you shot');
  // Far away, it holds its fire.
  const far = stormGame();
  far.players[0].x = 0; far.players[0].z = 20;
  far.events.length = 0;
  run(far, 6, [idle]);
  assert.ok(!types(far).includes('arrow'));
});

test('the fence and the gate keep players and fluff out of the yard', () => {
  const game = stormGame();
  const p = game.players[0];
  p.invuln = 1e9;
  const keep = game.keep, gate = game.gate;
  // Straight at the gate: it takes the hits, and the keep takes none.
  p.x = gate.x; p.z = gate.z + 7; p.yaw = yawTo(0, -1);
  run(game, 3, [{ ...idle, fire: true, move: 1 }]);
  assert.ok(gate.hp < gate.maxHp);
  assert.equal(keep.hp, keep.maxHp);
  assert.ok(p.z > gate.z + gate.def.radius, 'the gate is shut');
  // From the side, the fence stops everything, even with a jump.
  const fence = game.walls.find((w) => w.kind === 'fence' && w.ax > 5 && w.az > keep.z);
  const mx = (fence.ax + fence.bx) / 2, mz = (fence.az + fence.bz) / 2;
  const out = Math.hypot(mx - keep.x, mz - keep.z);
  p.x = keep.x + ((mx - keep.x) / out) * (out + 5); p.z = keep.z + ((mz - keep.z) / out) * (out + 5);
  p.yaw = yawTo(keep.x - p.x, keep.z - p.z);
  const before = gate.hp;
  game.step(DT, [{ ...idle, move: 1, jump: true, fire: true }]);
  run(game, 3, [{ ...idle, fire: true, move: 1 }]);
  assert.equal(keep.hp, keep.maxHp);
  assert.equal(gate.hp, before);
  assert.ok(Math.hypot(p.x - keep.x, p.z - keep.z) > out, 'still outside');
});

test('the gate falls, the keep opens, the chief comes out, and getting in through the broken door wins', () => {
  const game = stormGame();
  const p = game.players[0];
  p.invuln = 1e9;
  const keep = game.keep, gate = game.gate;
  assert.equal(game.dragonTarget(gate.x, gate.z + 6, DRAGONS.ember, 0), gate, 'with no orcs about, a dragon turns on the fort');
  // The towers in the yard hold their fire while the gate is shut, and nothing can aim at them.
  const guard = game.forts.find((f) => f.yard);
  p.x = gate.x; p.z = gate.z + 6; p.yaw = yawTo(guard.x - p.x, guard.z - p.z);
  game.events.length = 0;
  run(game, 6, [idle]);
  assert.notEqual(p.aimTarget, guard);
  assert.equal(guard.draw, 0);
  game.damageFort(gate, gate.maxHp, 0);
  assert.equal(keep.open, true);
  assert.equal(guard.open, true, 'and the towers in the yard with it');
  game.step(DT, [idle]);
  assert.ok(game.choice, 'the gate is worth an upgrade too');
  game.resolveChoice();
  p.x = gate.x; p.z = gate.z + 5; p.yaw = yawTo(0, -1);
  run(game, 2.5, [{ ...idle, move: 1 }]);
  assert.ok(p.z < gate.z, 'walked in through the gap');
  game.events.length = 0;
  game.damageFort(keep, keep.maxHp / 2 + 1, 0);
  assert.ok(types(game).includes('lastStand'));
  run(game, 3, [idle]);
  assert.ok(game.orcs.some((o) => o.def.boss), 'the chief is out');
  assert.equal(game.phase, 'wave');
  game.damageFort(keep, keep.maxHp, 0);
  assert.equal(game.breached, true);
  game.step(DT, [idle]);
  assert.equal(game.phase, 'wave', 'the door is down, but nobody is inside yet');
  assert.equal(game.choice, null, 'there is nothing to pick for the door');
  game.orcs.length = 0; game.spawnQueue.length = 0; game.partyTimer = 1e9;
  // The keep still stands. There is no way in through its wall.
  p.x = keep.x + keep.def.radius + 3; p.z = keep.z; p.yaw = yawTo(-1, 0); p.vx = 0; p.vz = 0;
  run(game, 2, [{ ...idle, move: 1 }]);
  assert.equal(game.phase, 'wave');
  assert.ok(Math.hypot(p.x - keep.x, p.z - keep.z) > keep.def.radius);
  // The way in is the doorway, on the side that faces the gate.
  p.x = keep.x; p.z = keep.z + keep.def.radius + 3; p.yaw = yawTo(0, -1); p.vx = 0; p.vz = 0;
  game.events.length = 0;
  run(game, 2, [{ ...idle, move: 1 }]);
  assert.equal(game.phase, 'won');
  assert.ok(types(game).includes('inside'));
  assert.ok(game.score > FORT.keep.score);
});

test('bots can storm a gentle fortress', () => {
  const game = runBots(new Game({ players: [{}, {}], difficulty: 'easy', seed: 11, mode: 'storm' }));
  assert.equal(game.phase, 'won');
  assert.equal(game.keep.hp, 0);
  assert.equal(game.gate.hp, 0);
  assert.ok(game.towers.length + game.sidekicks.length >= 3, 'they built dragons on the way');
});

test('if nobody guards the unicorn during a raid, the orcs take the bean back', () => {
  const game = new Game({ players: [{}], seed: 3, mode: 'storm' });
  run(game, 600, [idle]);
  assert.equal(game.phase, 'lost');
});

// ----------------------------------------------------------------- upgrades

// A quiet game for trying one thing: no walls, no stones, a wave under way with no orcs in it,
// and a unicorn that keeps its horn to itself. One orc is due a very long time from now, so that
// the wave does not end while the test is busy.
const quietGame = (opts = {}) => {
  const game = openGame({ players: [{}], seed: 1, ...opts });
  game.startWave(0);
  game.spawnQueue = [{ t: 1e9, type: 'grunt', angle: 0 }];
  game.unicorn.zapCd = 1e9;
  game.unicorn.ramCd = 1e9;
  return game;
};
// An orc put down at (x, z). It stands still unless `stun` says otherwise.
const orcAt = (game, type, x, z, stun = 99) => {
  const orc = game.spawnOrc({ type, x, z });
  orc.stun = stun;
  return orc;
};
// A stone wall that can be smashed, like the ones every clearing has.
const stoneWall = (x0, x1, z) => ({ ...lowWall(x0, x1, z), hp: WALL.hp, maxHp: WALL.hp });

test('a new game has one kind of dragon, and upgrades unlock the rest', () => {
  const game = new Game({ players: [{}, {}], seed: 1 });
  assert.deepEqual(game.buildList().filter((t) => DRAGONS[t]), ['ember']);
  for (const p of game.players) assert.equal(p.pick, 'ember');
  game.applyUpgrade('frost');
  game.applyUpgrade('barricade');
  assert.deepEqual(game.buildList(), ['ember', 'frost', 'cannon', 'cushion', 'barricade']);
  game.applyUpgrade('frost');
  game.applyUpgrade('nonsense');
  assert.deepEqual(game.upgrades, ['frost', 'barricade'], 'an upgrade counts once, and only if it exists');
});

test('the upgrades make a tree: some are on offer only after others, and all can be had in the end', () => {
  for (const id of UPGRADE_ORDER) {
    for (const need of UPGRADES[id].needs || []) assert.ok(UPGRADES[need] && need !== id, `${id} needs ${need}`);
    assert.ok(UPGRADES[id].name && UPGRADES[id].text);
  }
  for (const type of DRAGON_ORDER) assert.ok(START_DRAGONS.includes(type) || UPGRADES[type].kind === 'dragon', `${type} can be unlocked`);
  const game = new Game({ players: [{}], seed: 8 });
  assert.ok(!game.openUpgrades().includes('cyborg'), 'the cyborg needs the boom dragon first');
  assert.ok(!game.openUpgrades().includes('spikes'));
  let picks = 0;
  while (game.offerChoice()) {
    const { options } = game.choice;
    assert.ok(options.length <= CHOICE.offers && new Set(options).size === options.length);
    for (const id of options) assert.ok((UPGRADES[id].needs || []).every((n) => game.has(n)), `${id} was offered too soon`);
    // While a new dragon can be had, one is on the table.
    if (game.openUpgrades().some((id) => UPGRADES[id].kind === 'dragon')) assert.ok(options.some((id) => UPGRADES[id].kind === 'dragon'));
    game.resolveChoice();
    picks++;
  }
  assert.equal(picks, UPGRADE_ORDER.length);
  assert.equal(game.choice, null);
  assert.deepEqual(game.buildList(), [...DRAGON_ORDER, 'cannon', 'cushion', 'barricade']);
});

test('after a wave the team votes on an upgrade, and the game waits for them', () => {
  const game = openGame({ players: [{}, {}, {}], seed: 2 });
  game.startWave(0);
  game.spawnQueue.length = 0;
  game.step(DT, []);
  assert.equal(game.phase, 'intermission');
  const c = game.choice;
  assert.ok(c, 'clearing the wave put upgrades to the vote');
  assert.equal(c.options.length, CHOICE.offers);
  assert.ok(types(game).includes('choice'));

  // Nothing moves while the vote is on.
  const time = game.time, timer = game.phaseTimer;
  run(game, 1, [{ ...idle, move: 1 }, idle, idle]);
  assert.equal(game.time, time);
  assert.equal(game.phaseTimer, timer);
  assert.ok(game.choice);

  // Turning moves a player's marker one card at a time. Holding the turn does not keep it moving.
  assert.deepEqual(c.picks, [1, 1, 1]);
  run(game, 0.2, [{ ...idle, turn: 1 }, { ...idle, turn: 1 }, { ...idle, turn: -1 }]);
  assert.deepEqual(c.picks, [2, 2, 0]);
  run(game, 0.1, [idle, idle, idle]);
  run(game, 0.1, [{ ...idle, turn: 1 }, idle, idle]);
  assert.equal(c.picks[0], 0, 'the marker wraps around');
  run(game, 0.1, [idle, idle, idle]);
  run(game, 0.1, [{ ...idle, turn: -1 }, idle, idle]);
  assert.deepEqual(c.picks, [2, 2, 0]);

  // Throwing locks a vote in. When everyone has voted, the upgrade with the most votes wins.
  const want = c.options[2];
  game.step(DT, [{ ...idle, fire: true }, idle, idle]);
  assert.deepEqual(c.locked, [true, false, false]);
  run(game, 0.2, [{ ...idle, turn: 1 }, idle, idle]);
  assert.equal(c.picks[0], 2, 'a locked vote stays put');
  game.events.length = 0;
  game.step(DT, [idle, { ...idle, fire: true }, { ...idle, fire: true }]);
  assert.equal(game.choice, null);
  assert.deepEqual(game.upgrades, [want]);
  assert.ok(game.events.some((e) => e.type === 'upgrade' && e.id === want));
  game.step(DT, [idle, idle, idle]);
  assert.ok(game.time > time, 'and the game goes on');
  assert.equal(game.choice, null, 'one pick for each wave');
});

test('a held throw button does not vote by accident, and a team that dithers gets a pick anyway', () => {
  const game = openGame({ players: [{}], seed: 2 });
  game.offerChoice();
  run(game, CHOICE.grace + 1, [{ ...idle, fire: true }]);
  assert.ok(game.choice, 'still held from the fight: no vote');
  assert.equal(game.choice.locked[0], false);
  run(game, CHOICE.time, [{ ...idle, fire: true }]);
  assert.equal(game.choice, null);
  assert.equal(game.upgrades.length, 1);
  // Letting go and pressing again is a vote, and a lone player's vote settles it at once.
  game.offerChoice();
  run(game, CHOICE.grace + 0.1, [idle]);
  game.step(DT, [{ ...idle, fire: true }]);
  assert.equal(game.choice, null);
  assert.equal(game.upgrades.length, 2);
});

test('fluff upgrades: heavy fluff hits harder and sticky fluff slows', () => {
  const hurt = (upgrades) => {
    const game = quietGame({ upgrades });
    const p = game.players[0];
    const orc = orcAt(game, 'brute', p.x - Math.sin(p.yaw) * 8, p.z - Math.cos(p.yaw) * 8);
    game.step(DT, [{ ...idle, fire: true }]);
    run(game, 0.5, [idle]);
    return { lost: orc.maxHp - orc.hp, slow: orc.slow };
  };
  const plain = hurt([]), heavy = hurt(['heavy', 'sticky']);
  assert.equal(plain.lost, PUFF.damage);
  assert.equal(plain.slow, 1);
  assert.equal(heavy.lost, PUFF.damage * TRICKS.heavy.damage);
  assert.equal(heavy.slow, TRICKS.sticky.slow);
});

test('dragon upgrades: wildfire burns, deep freeze freezes, cluster bombs scatter, and overcharge widens the beam', () => {
  // Wildfire: an orc hit by an ember dragon keeps losing health after the fireball lands.
  const fire = quietGame({ upgrades: ['wildfire'] });
  fire.towers.push(tower('ember', 0, 12, { cd: 0 }));
  const lit = orcAt(fire, 'brute', 0, 17);
  run(fire, 0.6, [idle]);
  fire.towers[0].cd = 1e9;
  const after = lit.hp;
  assert.ok(lit.burn > 0, 'it is alight');
  run(fire, 1, [idle]);
  assert.ok(lit.hp < after, 'and still burning');
  run(fire, TRICKS.wildfire.time, [idle]);
  const out = lit.hp;
  run(fire, 1, [idle]);
  assert.equal(lit.hp, out, 'the fire goes out in the end');

  // Deep freeze: every fourth breath stops orcs in their tracks.
  const ice = quietGame({ upgrades: ['frost', 'deepfreeze'] });
  ice.towers.push(tower('frost', 0, 12, { cd: 0 }));
  const cold = orcAt(ice, 'brute', 0, 15, 0);
  let froze = 0;
  for (let i = 0; i < 60 * 6; i++) {
    ice.step(DT, [idle]);
    froze += ice.events.filter((e) => e.type === 'frostPulse' && e.freeze).length;
    ice.events.length = 0;
  }
  assert.ok(froze >= 1, 'a freezing breath came');
  const plainIce = quietGame({ upgrades: ['frost'] });
  plainIce.towers.push(tower('frost', 0, 12, { cd: 0 }));
  orcAt(plainIce, 'brute', 0, 15, 0);
  run(plainIce, 6, [idle]);
  assert.ok(!plainIce.events.some((e) => e.type === 'frostPulse' && e.freeze), 'not without the upgrade');
  assert.ok(cold.hp < cold.maxHp);

  // Cluster bombs: three little bombs follow the big one.
  const boom = quietGame({ upgrades: ['boom', 'cluster'] });
  boom.towers.push(tower('boom', 0, 12, { cd: 0 }));
  orcAt(boom, 'brute', 0, 20);
  run(boom, 2.2, [idle]);
  const lands = boom.events.filter((e) => e.type === 'bombLand');
  assert.equal(lands.filter((e) => !e.mini).length, 1);
  assert.equal(lands.filter((e) => e.mini).length, TRICKS.cluster.count);

  // Overcharge: the laser reaches an orc standing a little to the side, and hits harder.
  const beam = (upgrades) => {
    const game = quietGame({ upgrades });
    game.towers.push(tower('cyborg', 0, 12, { cd: 0 }));
    const mark = orcAt(game, 'brute', 0, 18);
    const side = orcAt(game, 'grunt', DRAGONS.cyborg.width + ORCS.grunt.radius + 0.4, 22);
    run(game, 0.5, [idle]);
    return { mark: mark.maxHp - mark.hp, side: side.maxHp - side.hp };
  };
  const thin = beam(['boom', 'cyborg']), wide = beam(['boom', 'cyborg', 'overcharge']);
  assert.equal(thin.side, 0);
  assert.ok(wide.side > 0);
  assert.equal(wide.mark, thin.mark * TRICKS.overcharge.damage);
});

test('unicorn and team upgrades: storm horn, thick hide, bean magnet, and second wind', () => {
  // Storm horn: the lightning jumps to five orcs.
  const game = quietGame({ upgrades: ['horn'] });
  for (let i = 0; i < 6; i++) orcAt(game, 'brute', 9 + i * 2, 0);
  game.unicorn.zapCd = 0;
  game.step(DT, [idle]);
  assert.equal(game.events.find((e) => e.type === 'zap').points.length, TRICKS.horn.damage.length);
  assert.equal(game.unicorn.zapCd, TRICKS.horn.cooldown);

  // Thick hide: more health, and some of it back at once.
  const hide = new Game({ players: [{}], seed: 1 });
  hide.unicorn.hp = 20;
  hide.applyUpgrade('hide');
  assert.equal(hide.unicorn.maxHp, UNICORN.maxHp * TRICKS.hide.hp);
  assert.equal(hide.unicorn.hp, 20 + TRICKS.hide.heal);

  // Bean magnet: every pile has one more bean, and beans come from farther off.
  const rich = quietGame({ upgrades: ['magnet'] });
  const orc = orcAt(rich, 'grunt', 0, 20);
  rich.damageOrc(orc, 999, 0);
  assert.equal(rich.beans[0].value, ORCS.grunt.beans + TRICKS.magnet.beans);
  const p = rich.players[0];
  p.x = 0; p.z = 20 + PLAYER.magnet * 1.6;
  const bank = rich.bank;
  run(rich, 2, [idle]);
  assert.equal(rich.bank, bank + ORCS.grunt.beans + TRICKS.magnet.beans, 'pulled in from out of the usual reach');

  // Second wind: powers come back sooner.
  const slow = quietGame({ players: [{ animal: 'bear' }] }), fast = quietGame({ players: [{ animal: 'bear' }], upgrades: ['wind'] });
  slow.step(DT, [{ ...idle, power: true }]);
  fast.step(DT, [{ ...idle, power: true }]);
  assert.equal(slow.players[0].powerCd, POWERS.bear.cooldown);
  assert.equal(fast.players[0].powerCd, POWERS.bear.cooldown * TRICKS.wind.cooldown);
});

// ------------------------------------------------------------ mother dragons

test('a mother dragon hatches babies, up to her brood, and they nip the orcs', () => {
  const game = quietGame({ upgrades: ['mother'] });
  const mom = tower('mother', 0, 12, { cd: 0 });
  game.towers.push(mom);
  const M = DRAGONS.mother;
  game.step(DT, [idle]);
  assert.equal(game.babies.length, 1, 'the first egg hatches at once');
  assert.ok(types(game).includes('hatch'));
  run(game, M.cooldown[0] * M.brood[0] + 2, [idle]);
  assert.equal(game.babies.length, M.brood[0], 'she keeps only so many');
  // With no orc about, they stay by the roost.
  for (const b of game.babies) assert.ok(Math.hypot(b.x - mom.x, b.z - mom.z) < 3);

  const orc = orcAt(game, 'brute', 0, 20);
  orc.hp = orc.maxHp = 1e6;
  run(game, 3, [idle]);
  assert.ok(orc.hp < orc.maxHp, 'the babies ran out and nipped it');
  for (const b of game.babies) assert.ok(Math.hypot(b.x - orc.x, b.z - orc.z) < 2.2);
  // An orc beyond her reach is left alone.
  orc.x = 0; orc.z = 12 + M.range[0] + 6; orc.hp = orc.maxHp;
  run(game, 4, [idle]);
  const hp = orc.hp;
  run(game, 2, [idle]);
  assert.equal(orc.hp, hp);

  // Big Brood means more babies.
  game.applyUpgrade('brood');
  run(game, M.cooldown[0] * 3, [idle]);
  assert.equal(game.babies.length, M.brood[0] + TRICKS.brood.more);
});

test('an orc can bonk a baby dragon, and the mother hatches another', () => {
  const game = quietGame({ upgrades: ['mother'] });
  const mom = tower('mother', 0, 12, { cd: 0 });
  game.towers.push(mom);
  game.step(DT, [idle]);
  mom.cd = 1e9; // no more eggs for now
  const baby = game.babies[0];
  const orc = orcAt(game, 'brute', 0, 16, 0);
  orc.hp = orc.maxHp = 1e6;
  game.events.length = 0;
  run(game, 6, [idle]);
  assert.ok(baby.hp <= 0, 'the brute got it');
  assert.equal(game.babies.length, 0);
  assert.ok(types(game).includes('babyDown'));
  mom.cd = 0;
  orc.stun = 99;
  run(game, DRAGONS.mother.cooldown[0] + 1, [idle]);
  assert.ok(game.babies.length >= 1, 'a new one hatched');
});

test('a mother dragon can be a sidekick, and her babies go with her', () => {
  const game = openGame({ players: [{}], seed: 1, upgrades: ['mother'] });
  game.phaseTimer = 1e9;
  game.bank = 5000;
  const p = game.players[0];
  p.pick = 'mother';
  grow(game);
  assert.equal(game.towers[0].type, 'mother');
  run(game, 1, [idle]);
  assert.equal(game.babies.length, 1);
  grow(game);
  assert.ok(grow(game).includes('sidekick'));
  const mom = game.sidekicks[0];
  assert.equal(game.babies[0].mom, mom.id, 'the baby still knows its mother');
  p.yaw += 2;
  run(game, 7, [{ ...idle, move: 1 }]);
  assert.ok(game.babies.length >= 2, 'she kept hatching on the wing');
  for (const b of game.babies) assert.ok(Math.hypot(b.x - mom.x, b.z - mom.z) < 5, 'and the babies kept up');
});

// ---------------------------------------------------- necromancers and riders

test('a necromancer stops well short of the unicorn and calls up bats', () => {
  const game = quietGame();
  game.unicorn.hp = game.unicorn.maxHp = 1e6;
  game.players[0].x = -30; game.players[0].z = 0;
  const necro = orcAt(game, 'necro', 0, 30, 0);
  game.walls.push(lowWall(-12, 12, 8)); // a long wall between the necromancer and the unicorn
  let summoned = false;
  for (let i = 0; i < 60 * 40; i++) {
    game.step(DT, [idle]);
    if (types(game).includes('summon')) summoned = true;
    game.events.length = 0;
    assert.ok(game.orcs.filter((o) => o.type === 'bat').length <= NECRO.maxBats, 'never more than a few bats at once');
  }
  assert.ok(summoned);
  assert.ok(Math.hypot(necro.x, necro.z) > NECRO.standoff - 1, 'it hangs back');
  const bats = game.orcs.filter((o) => o.type === 'bat');
  assert.equal(bats.length, NECRO.maxBats);
  assert.ok(bats.every((b) => b.master === necro.id));
  assert.ok(game.unicorn.hp < game.unicorn.maxHp, 'the bats flew over the wall and bit the unicorn');
  assert.ok(bats.some((b) => Math.hypot(b.x, b.z) < 3));

  // Bats do not bother players, and they drop with their necromancer.
  const p = game.players[0];
  p.x = bats[0].x; p.z = bats[0].z;
  run(game, 1, [idle]);
  assert.equal(p.hp, p.maxHp);
  game.events.length = 0;
  game.damageOrc(necro, 1e9, 0);
  game.step(DT, [idle]);
  assert.equal(game.orcs.length, 0, 'no necromancer, no bats');
  assert.equal(game.phase, 'wave');
  assert.ok(types(game).includes('dispel'));
  assert.equal(game.beans.length, 1, 'only the necromancer drops beans');
});

test('a warg is an orc on a wolf: when the wolf has had enough, the rider fights on foot', () => {
  const game = quietGame();
  assert.equal(ORCS.warg.rider, 'grunt');
  const warg = orcAt(game, 'warg', 0, 25);
  game.players[0].dizzy = 1e9;
  game.events.length = 0;
  game.damageOrc(warg, 999, 0);
  assert.ok(types(game).includes('dismount'));
  game.step(DT, [idle]);
  assert.equal(game.orcs.length, 1);
  const rider = game.orcs[0];
  assert.equal(rider.type, 'grunt');
  assert.ok(rider.stun > 0, 'he lands in a heap');
  const grunt = Math.round(ORCS.grunt.hp * DIFFICULTY.normal.hp);
  assert.ok(rider.maxHp < grunt && rider.maxHp === Math.max(1, Math.round(grunt * RIDER.hp)));
  run(game, 30, [idle]);
  assert.ok(game.unicorn.hp < game.unicorn.maxHp, 'he gets up and walks to the unicorn');
});

// ------------------------------------------------------ walls and barricades

test('a brute smashes a hole in a wall, and the orcs behind it pour through', () => {
  const game = quietGame();
  game.unicorn.hp = game.unicorn.maxHp = 1e6;
  game.players[0].x = -30; game.players[0].z = 0;
  game.walls.push(stoneWall(-9, 9, 20));
  const brute = orcAt(game, 'brute', 0, 26, 0);
  let wide = 0, hurt = false, down = null;
  for (let i = 0; i < 60 * 30 && !down; i++) {
    game.step(DT, [idle]);
    wide = Math.max(wide, Math.abs(brute.x));
    hurt = hurt || types(game).includes('wallHurt');
    down = game.events.find((e) => e.type === 'wallDown') || null;
    game.events.length = 0;
  }
  assert.ok(hurt && down, 'the wall came down');
  assert.ok(wide < 2, 'the brute did not go around');
  // The wall is now two walls, with a gap the brute fits through.
  const pieces = game.walls.filter((w) => w.kind === 'wall');
  assert.equal(pieces.length, 2);
  assert.equal(down.left, 2);
  for (const w of pieces) assert.ok(wallDist(w, down.x, down.z) >= ORCS.brute.radius + WALL.radius, 'room to pass');
  assert.ok(game.wallsVersion > 0, 'and the renderer has been told');
  // A grunt behind the brute takes the gap, and does not walk out to the end.
  const grunt = orcAt(game, 'grunt', 0.5, 27, 0);
  let gruntWide = 0;
  for (let i = 0; i < 60 * 25; i++) {
    game.step(DT, [idle]);
    gruntWide = Math.max(gruntWide, Math.abs(grunt.x));
  }
  assert.ok(Math.hypot(brute.x, brute.z) < 5, 'the brute reached the unicorn');
  assert.ok(Math.hypot(grunt.x, grunt.z) < 5, 'so did the grunt');
  assert.ok(gruntWide < 4, 'through the hole');
});

test('a grunt walks around a wall, but orcs that are shut out smash their way in', () => {
  // A wall that can be broken is still a wall to a grunt: it goes around.
  const open = quietGame();
  open.players[0].x = -30; open.players[0].z = 0;
  open.walls.push(stoneWall(-5, 5, 20));
  const walker = orcAt(open, 'grunt', 0.5, 30, 0);
  run(open, 25, [idle]);
  assert.ok(Math.hypot(walker.x, walker.z) < 5);
  assert.equal(open.walls[0].hp, WALL.hp, 'not a scratch on the wall');

  // Shut in a pen with no way out, it gives up looking and starts hitting.
  const pen = quietGame();
  pen.unicorn.hp = pen.unicorn.maxHp = 1e6;
  pen.players[0].x = -30; pen.players[0].z = 0;
  const wallOf = (ax, az, bx, bz) => ({ kind: 'barricade', r: BARRICADE.radius, h: BARRICADE.height, hp: BARRICADE.hp, maxHp: BARRICADE.hp, seed: 0, ax, az, bx, bz });
  pen.walls.push(wallOf(-2.5, 17.5, 2.5, 17.5), wallOf(-2.5, 22.5, 2.5, 22.5), wallOf(-2.5, 17.5, -2.5, 22.5), wallOf(2.5, 17.5, 2.5, 22.5));
  const shut = orcAt(pen, 'grunt', 0, 20, 0);
  pen.events.length = 0;
  run(pen, 40, [idle]);
  assert.ok(types(pen).includes('wallDown'), 'it broke out');
  assert.equal(pen.walls.length, 3, 'a broken barricade is gone altogether');
  assert.ok(Math.hypot(shut.x, shut.z) < 5, 'and went on to the unicorn');
});

test('with the upgrade, a player builds barricades for beans', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  game.bank = 200;
  const p = game.players[0];
  p.x = 0; p.z = 12; p.yaw = yawTo(0, 1);
  // Not without the upgrade.
  assert.ok(!game.buildList(p).includes('barricade'));
  game.applyUpgrade('barricade');
  // Swap until it comes round.
  for (let i = 0; i < 6 && p.pick !== 'barricade'; i++) {
    game.step(DT, [idle]);
    game.step(DT, [{ ...idle, swap: true }]);
  }
  assert.equal(p.pick, 'barricade');
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.type, 'barricade');
  assert.equal(p.preview.ok, true);
  game.events.length = 0;
  game.step(DT, [idle]);
  assert.ok(types(game).includes('barricadeBuilt'));
  assert.equal(game.bank, 200 - BARRICADE.cost);
  const b = game.walls[0];
  assert.equal(b.kind, 'barricade');
  assert.equal(b.hp, BARRICADE.hp);
  // It lies across the way the player faces, a little in front.
  assert.ok(Math.abs(b.az - b.bz) < 1e-6 && Math.abs(Math.abs(b.ax - b.bx) - BARRICADE.length) < 1e-6);
  assert.ok(Math.abs(b.az - (12 + TOWER.reach)) < 1e-6);
  // The player cannot walk through it, but can jump it. An orc has to go around.
  run(game, 1.5, [{ ...idle, move: 1 }]);
  assert.ok(p.z < b.az - BARRICADE.radius);
  // No building one on top of another, or next to the unicorn.
  p.x = 0; p.z = 12.5;
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.reason, 'blocked');
  p.x = 0; p.z = 3; p.yaw = yawTo(0, -1);
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.reason, 'unicorn');
  // And only so many.
  for (let i = 1; i < BARRICADE.max; i++) {
    const a = (i / BARRICADE.max) * Math.PI * 2;
    p.x = Math.sin(a) * 20; p.z = Math.cos(a) * 20; p.yaw = yawTo(p.x, p.z);
    grow(game);
  }
  assert.equal(game.walls.length, BARRICADE.max);
  p.x = 0; p.z = -24; p.yaw = yawTo(0, -1);
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.reason, 'many');
});

test('a brute breaks a barricade, and spikes make it pay', () => {
  const smash = (upgrades) => {
    const game = quietGame({ upgrades });
    game.unicorn.hp = game.unicorn.maxHp = 1e6;
    game.bank = 100;
    const p = game.players[0];
    p.x = 0; p.z = 16; p.yaw = yawTo(0, 1);
    p.pick = 'barricade';
    grow(game);
    assert.equal(game.walls.length, 1);
    p.x = -30; p.z = 0;
    p.dizzy = 1e9;
    const brute = orcAt(game, 'brute', 0, 26, 0);
    let time = 0;
    while (game.walls.length && time < 60) { game.step(DT, [idle]); time += DT; }
    return { time, hurt: brute.maxHp - brute.hp, down: !game.walls.length };
  };
  const plain = smash(['barricade']), spiked = smash(['barricade', 'spikes']);
  assert.ok(plain.down && spiked.down);
  assert.equal(plain.hurt, 0);
  assert.ok(spiked.hurt >= BARRICADE.prick, 'the spikes pricked it');
  assert.ok(spiked.time > plain.time, 'and held it up for longer');
  // Barricades that are already up get their spikes when the upgrade is picked.
  const game = quietGame({ upgrades: ['barricade'] });
  game.bank = 100;
  game.players[0].pick = 'barricade';
  game.players[0].x = 0; game.players[0].z = 16; game.players[0].yaw = yawTo(0, 1);
  grow(game);
  game.applyUpgrade('spikes');
  assert.equal(game.walls[0].hp, BARRICADE.spikedHp);
  assert.equal(game.walls[0].spiked, true);
});

// ---------------------------------------------------------------- formations

test('orcs form up in squads at the edge of the clearing and march in together', () => {
  const game = openGame({ players: [{}], seed: 4 });
  game.unicorn.zapCd = 1e9;
  game.unicorn.ramCd = 1e9;
  game.unicorn.hp = game.unicorn.maxHp = 1e6;
  game.players[0].dizzy = 1e9;
  game.startWave(0);
  const total = game.spawnQueue.length;
  let marched = null, charged = null, apart = 0, mustered = 0;
  for (let i = 0; i < 60 * 60 && !charged; i++) {
    game.step(DT, [idle]);
    for (const e of game.events) {
      if (e.type === 'march' && !marched) {
        marched = e;
        // Before they set off, they are all standing together at the edge.
        const sq = game.squads.find((s) => s.state === 'march');
        mustered = sq.members.length;
        for (const o of sq.members) assert.ok(Math.hypot(o.x, o.z) > FORMATION.rally - 6, 'formed up at the edge');
      }
      if (e.type === 'charge') charged = e;
    }
    game.events.length = 0;
    const sq = game.squads.find((s) => s.state === 'march');
    if (sq && sq.members.length > 1 && Math.hypot(sq.x, sq.z) < 26) {
      // On the march, nobody is far from the middle of the squad.
      for (const o of sq.members) apart = Math.max(apart, Math.hypot(o.x - sq.x, o.z - sq.z));
    }
  }
  assert.ok(marched && charged, 'a squad marched, then charged');
  assert.ok(mustered >= 3, 'several orcs set off together');
  assert.ok(apart > 0 && apart < 7, 'and kept together on the way');
  assert.ok(Math.abs(Math.hypot(charged.x, charged.z) - FORMATION.charge) < 1, 'they broke ranks close to the unicorn');
  // Once they charge, they fight like any orc.
  run(game, 12, [idle]);
  assert.ok(game.unicorn.hp < game.unicorn.maxHp);
  assert.ok(total >= mustered);
});

test('later squads swing around to hit the unicorn from the side, and sneaks come from behind', () => {
  const game = openGame({ players: [{}], seed: 4 });
  game.unicorn.zapCd = 1e9;
  game.unicorn.ramCd = 1e9;
  game.unicorn.hp = game.unicorn.maxHp = 1e6;
  game.players[0].dizzy = 1e9;
  game.startWave(1); // grunts and sneaks, all from one side
  const gate = game.gates[0];
  const from = { x: Math.sin(gate), z: Math.cos(gate) };
  const sides = new Set(), charges = [];
  let seen = 0;
  for (let i = 0; i < 60 * 90; i++) {
    game.step(DT, [idle]);
    for (const e of game.events) {
      if (e.type === 'march') { sides.add(`${e.kind}:${e.side}`); seen++; }
      if (e.type === 'charge') charges.push({ kind: e.kind, along: (e.x * from.x + e.z * from.z) / Math.hypot(e.x, e.z) });
    }
    game.events.length = 0;
  }
  assert.ok(seen >= 3);
  assert.ok(sides.has('foot:0'), 'one squad came straight in');
  assert.ok(sides.has('foot:-1') || sides.has('foot:1'), 'another went around');
  assert.ok([...sides].some((s) => s.startsWith('sneak:')), 'the sneaks made a squad of their own');
  // The straight squad arrives from the gate side. The sneaks arrive from somewhere else altogether.
  assert.ok(charges.some((c) => c.kind === 'foot' && c.along > 0.9));
  assert.ok(charges.some((c) => c.kind === 'sneak' && c.along < 0.3), 'sneaks came in from the side or the back');
});

test('in a squad, brutes take the front and spell casters the back', () => {
  const game = openGame({ players: [{}], seed: 4 });
  game.startWave(3);
  game.spawnQueue.length = 0;
  const spawn = (type) => game.spawnOrc({ type, angle: game.gates[0], gate: 0 });
  const mage = spawn('mage'), grunt = spawn('grunt'), brute = spawn('brute'), archer = spawn('archer');
  const sq = mage.squad;
  assert.ok(sq && [grunt, brute, archer].every((o) => o.squad === sq), 'they are all one squad');
  assert.deepEqual(sq.members, [brute, grunt, archer, mage]);
  // The chief and the bats belong to no squad.
  assert.equal(spawn('chief').squad, null);
  assert.equal(game.spawnOrc({ type: 'grunt', x: 0, z: 20 }).squad, null, 'nor does an orc that just turns up');
  // Sneaks and wargs keep to their own kind.
  assert.notEqual(spawn('runner').squad, sq);
  assert.equal(spawn('warg').squad.kind, 'pack');
});

// ------------------------------------------------------------- animal powers

test('every animal has a power and something it is good at', () => {
  for (const animal of Object.keys(POWERS)) {
    const P = POWERS[animal];
    assert.ok(P.name && P.text && P.trait && P.cooldown > 0, animal);
  }
  const hp = (animal) => new Game({ players: [{ animal }] }).players[0].maxHp;
  assert.equal(hp('bear'), PLAYER.maxHp * POWERS.bear.hp);
  assert.equal(hp('bunny'), PLAYER.maxHp);

  // The bunny jumps higher than the rest.
  const peak = (animal) => {
    const game = openGame({ players: [{ animal }], seed: 1 });
    game.phaseTimer = 1e9;
    let top = 0;
    game.step(DT, [{ ...idle, jump: true }]);
    for (let i = 0; i < 90; i++) { game.step(DT, [idle]); top = Math.max(top, game.players[0].y); }
    return top;
  };
  assert.ok(peak('bunny') > peak('fox') * 1.3);

  // The kitten is dizzy for half as long.
  const dizzy = (animal) => {
    const game = new Game({ players: [{ animal }] });
    const p = game.players[0];
    game.hurtPlayer(p, 999, { x: p.x + 1, z: p.z });
    return p.dizzy;
  };
  assert.equal(dizzy('kitten'), PLAYER.dizzyTime * POWERS.kitten.dizzy);
  assert.equal(dizzy('bear'), PLAYER.dizzyTime);

  // The fox pulls beans in from farther off.
  const grab = (animal) => {
    const game = quietGame({ players: [{ animal }] });
    const p = game.players[0];
    p.x = 0; p.z = 20;
    game.beans.push({ id: 1, x: 0, z: 20 + PLAYER.magnet * 1.5, value: 3, age: 0, homing: false });
    run(game, 2, [idle]);
    return game.beans.length;
  };
  assert.equal(grab('fox'), 0);
  assert.equal(grab('bear'), 1);
});

test('a power has to recharge, and a dizzy animal cannot use it', () => {
  const game = quietGame({ players: [{ animal: 'bear' }] });
  const p = game.players[0];
  game.step(DT, [{ ...idle, power: true }]);
  assert.ok(types(game).includes('power'));
  assert.equal(p.stats.powers, 1);
  game.step(DT, [idle]);
  game.events.length = 0;
  game.step(DT, [{ ...idle, power: true }]);
  assert.ok(types(game).includes('powerFail'));
  assert.equal(p.stats.powers, 1);
  run(game, POWERS.bear.cooldown, [idle]);
  game.step(DT, [{ ...idle, power: true }]);
  assert.equal(p.stats.powers, 2);
  p.powerCd = 0;
  p.dizzy = 5;
  game.step(DT, [idle]);
  game.step(DT, [{ ...idle, power: true }]);
  assert.equal(p.stats.powers, 2);
});

test("the bunny's thump stuns the orcs around where it lands", () => {
  const game = quietGame({ players: [{ animal: 'bunny' }] });
  const p = game.players[0];
  p.x = 0; p.z = 20;
  const near = orcAt(game, 'grunt', 2.5, 21, 0), far = orcAt(game, 'grunt', 0, 20 + POWERS.bunny.radius + 4, 0);
  near.hp = near.maxHp = 100; far.hp = far.maxHp = 100;
  game.step(DT, [{ ...idle, power: true }]);
  assert.ok(p.vy > PLAYER.jumpSpeed, 'a great leap');
  assert.equal(near.stun, 0, 'nothing happens until it lands');
  game.events.length = 0;
  let top = 0;
  for (let i = 0; i < 120 && !types(game).includes('thump'); i++) { game.step(DT, [idle]); top = Math.max(top, p.y); }
  assert.ok(types(game).includes('thump'));
  assert.ok(top > 2);
  assert.ok(near.stun > 0 && near.hp < near.maxHp);
  assert.equal(far.stun, 0);
  assert.equal(far.hp, far.maxHp);
});

test("the kitten's yarn ball tangles every orc in a line", () => {
  const game = quietGame({ players: [{ animal: 'kitten' }] });
  const p = game.players[0];
  p.x = 0; p.z = 10; p.yaw = yawTo(0, 1);
  const line = [14, 18, 22].map((z) => orcAt(game, 'grunt', 0, z, 0));
  const aside = orcAt(game, 'grunt', 5, 18, 0);
  for (const o of [...line, aside]) o.hp = o.maxHp = 100;
  game.step(DT, [{ ...idle, power: true }]);
  assert.equal(game.yarns.length, 1);
  run(game, 1, [idle]);
  for (const o of line) assert.ok(o.stun > 0 && o.hp === 100 - POWERS.kitten.damage, 'tangled, once');
  assert.equal(aside.stun, 0);
  run(game, POWERS.kitten.life, [idle]);
  assert.equal(game.yarns.length, 0, 'the ball rolls away');
});

test("the bear's swipe sends the orcs in front flying", () => {
  const game = quietGame({ players: [{ animal: 'bear' }] });
  const p = game.players[0];
  p.x = 0; p.z = 10; p.yaw = yawTo(0, 1);
  const front = orcAt(game, 'grunt', 0.5, 13, 0), behind = orcAt(game, 'grunt', 0, 7, 0);
  front.hp = front.maxHp = 100; behind.hp = behind.maxHp = 100;
  game.step(DT, [{ ...idle, power: true }]);
  assert.equal(front.hp, 100 - POWERS.bear.damage);
  assert.equal(behind.hp, 100, 'the one behind is out of the way');
  run(game, 0.4, [idle]);
  assert.ok(front.z > 14, 'knocked back');
});

test("the fox's decoy draws orcs off the unicorn until it is found out", () => {
  const game = quietGame({ players: [{ animal: 'fox' }] });
  const p = game.players[0];
  p.x = 8; p.z = 14;
  const grunt = orcAt(game, 'grunt', 0, 18, 0);
  const archer = orcAt(game, 'archer', 2, 20, 0);
  game.step(DT, [{ ...idle, power: true }]);
  assert.equal(game.decoys.length, 1);
  const decoy = game.decoys[0];
  p.x = -30; p.z = 0; // the real fox slips away
  p.dizzy = 1e9;
  run(game, 4, [idle]);
  assert.ok(Math.hypot(grunt.x - decoy.x, grunt.z - decoy.z) < 2, 'the grunt went for the fake fox');
  assert.ok(decoy.hp < POWERS.fox.hp, 'and clubbed it');
  assert.equal(game.unicorn.hp, game.unicorn.maxHp);
  assert.ok(Math.hypot(archer.x - decoy.x, archer.z - decoy.z) > 4, 'the archer was not fooled');
  game.events.length = 0;
  run(game, POWERS.fox.life, [idle]);
  assert.equal(game.decoys.length, 0, 'it does not last');
  assert.ok(types(game).includes('decoyGone'));
  run(game, 15, [idle]);
  assert.ok(game.unicorn.hp < game.unicorn.maxHp, 'then the grunt remembers the unicorn');
});

test('bots vote, and a whole game of ten waves can be won with what they pick', () => {
  const game = runBots(new Game({ players: [{ animal: 'bunny' }, { animal: 'kitten' }, { animal: 'bear' }, { animal: 'fox' }], difficulty: 'easy', seed: 17 }));
  assert.equal(game.phase, 'won');
  assert.equal(game.wave, 9);
  assert.equal(game.upgrades.length, 9, 'one upgrade after each wave but the last');
  assert.ok(game.buildList().length > 1, 'they unlocked more dragons');
  for (const p of game.players) assert.ok(p.stats.powers > 0, `the ${p.animal} used its power`);
  const storm = runBots(new Game({ players: [{}, {}], difficulty: 'easy', seed: 11, mode: 'storm' }));
  assert.equal(storm.phase, 'won');
  assert.ok(storm.upgrades.length >= 1 && storm.upgrades.length <= FORT.watch.spots.length + FORT.watch.yard.length + 1, 'one upgrade for each part of the fort they knocked down');
});

// ------------------------------------------------------------ the newest rules

// A game in the middle of a quiet wave, with the unicorn minding its own business.
const calm = (opts = {}) => {
  const game = openGame({ players: [{}], seed: 1, ...opts });
  // Nothing is coming, but the wave is not over either.
  if (game.storm) { game.startRaid(); game.partyTimer = 1e9; } else { game.startWave(0); game.spawnQueue = [{ t: 1e9, type: 'grunt', angle: 0 }]; }
  game.unicorn.zapCd = 1e9;
  game.unicorn.ramCd = 1e9;
  return game;
};
const pet = (game, type, slot = 0, more = {}) => {
  const p = game.players[0];
  const s = { id: 900 + slot, type, owner: 0, slot, x: p.x, z: p.z, y: 1, aimYaw: 0, cd: 1e9, fireAnim: 0, scared: 0, age: 1, speedNow: 0, ...more };
  game.sidekicks.push(s);
  return s;
};
// A puff of the given kind, about to land on (x, z).
const throwAt = (game, kind, x, z, petId = 0) => {
  game.puffs.push({ id: game.nextId++, owner: 0, x, z: z + 1.2, y: 0.8, vx: 0, vz: -PUFF.speed, vy: 0, life: 1, kind, pet: petId, seen: null });
  run(game, 0.2, [idle]);
};
const still = (game, type, x, z) => {
  const o = game.spawnOrc({ type, angle: 0 });
  o.x = x; o.z = z; o.stun = 99;
  return o;
};

test('in a raid the unicorn stands well back from the fort, and the game is played around it', () => {
  const game = new Game({ players: [{}, {}], seed: 4, mode: 'storm' });
  const u = game.unicorn, gate = gateSpot();
  assert.deepEqual(game.home, FORT.home);
  assert.equal(u.x, FORT.home.x);
  assert.equal(u.z, FORT.home.z);
  assert.ok(Math.hypot(u.x - gate.x, u.z - gate.z) > 25, 'a long march from the gate');
  assert.ok(Math.hypot(u.x, u.z) + 13 < ARENA.radius, 'with room to fight behind it');
  for (const p of game.players) assert.ok(Math.hypot(p.x - u.x, p.z - u.z) < 8, 'the animals start beside it');
  for (const o of game.obstacles) assert.ok(Math.hypot(o.x - u.x, o.z - u.z) >= 10, 'nothing solid on top of it');
  for (const w of game.walls) assert.ok(wallDist(w, u.x, u.z) >= 9 - 1e-9);
  assert.deepEqual(new Game({ players: [{}], seed: 4 }).home, { x: 0, z: 0 }, 'in the other game it is in the middle');

  // A dragon cannot be hatched on top of the unicorn, but can in the middle of the clearing.
  const open = calm({ mode: 'storm' });
  const p = open.players[0];
  open.bank = 500;
  p.x = FORT.home.x; p.z = FORT.home.z + 7; p.yaw = yawTo(0, -1);
  open.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.reason, 'unicorn');
  p.x = 0; p.z = 4; p.yaw = yawTo(0, -1);
  open.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.ok, true);

  // The orcs go where the unicorn is, and it rams and comes back to its own spot.
  const grunt = open.spawnOrc({ type: 'grunt', angle: 0 });
  grunt.x = 0; grunt.z = -10;
  p.x = 30; p.z = 0;
  open.unicorn.ramCd = 0;
  let rammed = false;
  for (let i = 0; i < 60 * 25 && !rammed; i++) {
    open.step(DT, [idle]);
    rammed = types(open).includes('ram');
    open.events.length = 0;
  }
  assert.ok(rammed, 'the grunt walked to the unicorn, and the unicorn rammed it');
  assert.ok(grunt.hp <= 0 || Math.hypot(grunt.x - FORT.home.x, grunt.z - FORT.home.z) < 12);
  run(open, 1, [idle]);
  assert.equal(open.unicorn.x, FORT.home.x);
  assert.equal(open.unicorn.z, FORT.home.z);
});

test('a sidekick makes one fluff in six special, and more sidekicks make more', () => {
  const game = calm();
  const p = game.players[0];
  const kinds = (n) => {
    const out = [];
    for (let i = 0; i < n; i++) { game.firePuff(p, null); out.push(game.puffs[game.puffs.length - 1].kind); }
    game.puffs.length = 0;
    return out;
  };
  assert.ok(kinds(12).every((k) => k === null), 'with no sidekick, fluff is plain');
  pet(game, 'ember', 0);
  const one = kinds(PET_FLUFF.every * 2);
  assert.equal(one.filter((k) => k === 'ember').length, 2);
  assert.equal(one.filter((k) => k === null).length, PET_FLUFF.every * 2 - 2);
  pet(game, 'frost', 1);
  pet(game, 'boom', 2);
  const three = kinds(PET_FLUFF.every);
  for (const type of ['ember', 'frost', 'boom']) assert.equal(three.filter((k) => k === type).length, 1, `one ${type} fluff in six`);
  assert.equal(three.filter((k) => k === null).length, PET_FLUFF.every - 3);
  for (const type of DRAGON_ORDER) assert.ok(PET_FLUFF[type].name && PET_FLUFF[type].text, `${type} fluff has a name`);
});

test('fire fluff burns, ice fluff freezes, boom fluff bursts, laser fluff goes through, and egg fluff hatches', () => {
  let game = calm();
  let orc = still(game, 'brute', 0, 20);
  throwAt(game, 'ember', 0, 20);
  assert.ok(orc.burn > 0 && orc.burnDps > 0, 'the orc is on fire');
  const hp = orc.hp;
  run(game, 2, [idle]);
  assert.ok(orc.hp < hp - 1, 'and it keeps burning');

  game = calm();
  orc = still(game, 'brute', 0, 20);
  orc.stun = 0;
  throwAt(game, 'frost', 0, 20);
  assert.ok(orc.frozen > 0 && orc.stun > 0, 'frozen for a moment');
  assert.ok(orc.slow < 1 && orc.slowT > 0, 'and slowed after that');

  game = calm();
  orc = still(game, 'brute', 0, 20);
  const beside = still(game, 'brute', 2.5, 20), far = still(game, 'brute', 9, 20);
  throwAt(game, 'boom', 0, 20);
  assert.equal(orc.hp, orc.maxHp - PUFF.damage - PET_FLUFF.boom.damage);
  assert.equal(beside.hp, beside.maxHp - PET_FLUFF.boom.damage, 'the orc beside it was caught in the burst');
  assert.equal(far.hp, far.maxHp);

  game = calm();
  const line = [20, 17, 14].map((z) => still(game, 'brute', 0, z));
  game.puffs.push({ id: game.nextId++, owner: 0, x: 0, z: 23, y: 0.8, vx: 0, vz: -PUFF.speed, vy: 0, life: 1, kind: 'cyborg', pet: 0, seen: null });
  run(game, 0.6, [idle]);
  for (const o of line) assert.equal(o.hp, o.maxHp - PUFF.damage - PET_FLUFF.cyborg.damage, 'laser fluff went through every orc in the line, once');

  game = calm();
  const mom = pet(game, 'mother', 0);
  orc = still(game, 'brute', 0, 20);
  throwAt(game, 'mother', 0, 20, mom.id);
  assert.equal(game.babies.length, 1, 'a baby hatched where the egg landed');
  assert.equal(game.babies[0].mom, mom.id);
  assert.ok(Math.hypot(game.babies[0].x, game.babies[0].z - 20) < 3);
  // She can only mind so many.
  for (let i = 0; i < 20; i++) throwAt(game, 'mother', 0, 20, mom.id);
  const most = DRAGONS.mother.brood[SIDEKICK.level] + PET_FLUFF.mother.extra;
  assert.ok(game.babies.length <= most);
});

test('three sidekicks and some beans make a super dragon, and the special fluff goes with them', () => {
  const game = calm({ players: [{}, {}] });
  const p = game.players[0];
  game.bank = SUPER.cost - 1;
  pet(game, 'ember', 0);
  pet(game, 'frost', 1);
  assert.equal(game.canMerge(p), false, 'two are not enough');
  assert.ok(!game.buildList(p).includes('super'));
  pet(game, 'boom', 2);
  assert.equal(game.canMerge(p), true);
  assert.ok(game.buildList(p).includes('super'), 'it is one of the things to swap to');
  assert.ok(!game.buildList(game.players[1]).includes('super'), 'but only for the player who leads them');

  p.pick = 'super';
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.mode, 'merge');
  assert.equal(p.preview.reason, 'beans', 'merging costs beans');
  game.step(DT, [idle]);
  assert.equal(game.supers.length, 0);
  game.bank = SUPER.cost + 5;
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.ok, true);
  game.events.length = 0;
  game.step(DT, [idle]);
  assert.ok(types(game).includes('superDragon'));
  assert.equal(game.bank, 5);
  assert.equal(game.supers.length, 1);
  assert.equal(game.sidekicks.length, 0, 'the sidekicks are part of it now');
  assert.deepEqual(game.supers[0].heads.map((h) => h.type), ['ember', 'frost', 'boom']);
  assert.equal(p.stats.supers, 1);
  game.step(DT, [idle]);
  assert.notEqual(p.pick, 'super', 'there is nothing left to merge');
  for (let i = 0; i < 12; i++) game.firePuff(p, null);
  assert.ok(game.puffs.every((f) => f.kind === null), 'the fluff is plain again');
});

test('a super dragon is big, flies in circles over the clearing, and fights with all three heads', () => {
  const game = calm();
  const p = game.players[0];
  game.bank = 1000;
  ['ember', 'boom', 'cyborg'].forEach((type, i) => pet(game, type, i));
  const sup = game.mergePets(p);
  assert.ok(SUPER.size > 2);
  run(game, 8, [idle]);
  assert.ok(sup.y > SUPER.height - 1, 'it flies high');
  // Round and round: it visits every quarter of the clearing, and never leaves it.
  const seen = new Set();
  for (let i = 0; i < 60 * 40; i++) {
    game.step(DT, [idle]);
    assert.ok(Math.hypot(sup.x, sup.z) < ARENA.radius);
    if (Math.hypot(sup.x, sup.z) > 5) seen.add(`${sup.x > 0}${sup.z > 0}`);
  }
  assert.equal(seen.size, 4);
  assert.ok(Math.abs(Math.hypot(sup.x, sup.z) - sup.ring) < 1.5, 'on its circle');

  // Each head still makes its own attack.
  const orc = game.spawnOrc({ type: 'brute', angle: 0 });
  orc.hp = orc.maxHp = 1e6; orc.stun = 1e9;
  const fired = new Set();
  for (let i = 0; i < 60 * 30; i++) {
    orc.x = sup.x + 5; orc.z = sup.z;
    game.step(DT, [idle]);
    for (const t of types(game)) fired.add(t);
    game.events.length = 0;
  }
  for (const t of ['emberShot', 'bombShot', 'laser']) assert.ok(fired.has(t), `the super dragon made a ${t}`);
  assert.ok(orc.hp < orc.maxHp);

  // The team can have two, and no more.
  ['frost', 'frost', 'frost'].forEach((type, i) => pet(game, type, i));
  assert.ok(game.mergePets(p));
  assert.notEqual(game.supers[0].ring, game.supers[1].ring, 'the second flies its own circle');
  ['ember', 'ember', 'ember'].forEach((type, i) => pet(game, type, i));
  assert.equal(game.supers.length, SUPER.max);
  assert.equal(game.canMerge(p), false);
  assert.equal(game.mergePets(p), null);
  assert.equal(game.sidekicks.length, 3, 'and the third set of sidekicks stays as it is');
});

test('a mother dragon in a super dragon still hatches babies, and they still know her', () => {
  const game = calm();
  const p = game.players[0];
  const mom = pet(game, 'mother', 0, { cd: 0 });
  pet(game, 'ember', 1);
  pet(game, 'ember', 2);
  run(game, 1, [idle]);
  assert.ok(game.babies.length >= 1);
  const baby = game.babies[0];
  const sup = game.mergePets(p);
  assert.equal(game.momOf(baby.mom), sup.heads[0]);
  assert.equal(sup.heads[0].id, mom.id);
  run(game, 30, [idle]);
  assert.ok(game.babies.length >= DRAGONS.mother.brood[SUPER.level], 'she kept hatching');
});

test('every place helps in one way and hinders in another', () => {
  for (const key of PLACE_ORDER) {
    const P = PLACES[key];
    for (const part of [P.buff, P.debuff]) {
      assert.ok(part.name && part.text, `${key} says what it does`);
      assert.ok(Object.values(part).some((v) => typeof v === 'number'), `${key} has a number behind it`);
    }
    const fx = new Game({ players: [{}], place: key }).fx;
    const changed = Object.values(fx).filter((v) => v !== 1);
    assert.equal(changed.length, 2, `${key} changes two things`);
    assert.ok(changed.some((v) => v > 1) || fx.uniRegen < 1 || fx.aimRange < 1);
  }
  const at = (place) => calm({ place });

  // Haunted Forest: the unicorn's lightning reaches farther, and aim help not so far.
  for (const [place, zaps] of [['forest', true], ['tundra', false]]) {
    const game = at(place);
    game.unicorn.zapCd = 0;
    const orc = still(game, 'brute', 0, UNICORN.zapRange * 1.15);
    run(game, 0.5, [idle]);
    assert.equal(orc.hp < orc.maxHp, zaps, `${place}: lightning at a long reach`);
    const p = game.players[0];
    p.x = 0; p.z = orc.z - PUFF.aimRange * 0.9; p.yaw = yawTo(0, 1);
    game.unicorn.zapCd = 1e9;
    game.step(DT, [idle]);
    assert.equal(p.aimLock, !zaps, `${place}: aim help at a long reach`);
  }

  // Barren Wasteland: dragons reach farther, and the unicorn rests more slowly.
  const waste = at('wasteland'), tundra = at('tundra');
  assert.ok(waste.dragonTarget(0, 10, DRAGONS.ember, 0) === null);
  const edge = still(waste, 'grunt', 0, 10 + DRAGONS.ember.range[0] * 1.1);
  assert.equal(waste.dragonTarget(0, 10, DRAGONS.ember, 0), edge);
  const edge2 = still(tundra, 'grunt', 0, 10 + DRAGONS.ember.range[0] * 1.1);
  assert.equal(tundra.dragonTarget(0, 10, DRAGONS.ember, 0), null, `${edge2.type} is out of reach anywhere else`);
  for (const g of [waste, tundra]) { g.orcs.length = 0; g.phase = 'intermission'; g.phaseTimer = 1e9; g.unicorn.hp = 10; run(g, 2, [idle]); }
  assert.ok(Math.abs((waste.unicorn.hp - 10) - (tundra.unicorn.hp - 10) / 2) < 0.01);

  // Frozen Tundra: slows last longer, and the orcs are tougher.
  const cold = at('tundra'), warm = at('wasteland');
  const a = still(cold, 'brute', 0, 20), b = still(warm, 'brute', 0, 20);
  assert.ok(a.maxHp > b.maxHp, 'a little tougher: it shows on the big ones');
  cold.chill(a, 0.5, 2); warm.chill(b, 0.5, 2);
  assert.ok(Math.abs(a.slowT - b.slowT * 1.5) < 1e-9);

  // Smoking Volcano: fire hits harder, and the orcs walk faster.
  const hot = at('volcano');
  assert.ok(hot.orcPace > warm.orcPace);
  hot.dragonFire('ember', 0, 0, 10, 2.5, still(hot, 'brute', 0, 15), {});
  warm.dragonFire('ember', 0, 0, 10, 2.5, still(warm, 'brute', 0, 15), {});
  assert.ok(hot.shots[0].damage > warm.shots[0].damage);
});

test('Grim orcs are in a rage from the start, and it never wears off', () => {
  assert.ok(DIFFICULTY.hard.rage && !DIFFICULTY.normal.rage && !DIFFICULTY.easy.rage);
  const walk = (difficulty) => {
    const game = calm({ difficulty });
    const o = game.spawnOrc({ type: 'grunt', angle: 0 });
    o.x = 0; o.z = 30;
    run(game, 3, [idle]);
    return { game, o, went: 30 - o.z };
  };
  const grim = walk('hard'), plain = walk('normal');
  assert.ok(grim.o.rage > 0, 'still in a rage after a while');
  assert.equal(plain.o.rage, 0);
  assert.equal(grim.game.hitOf(grim.o), ORCS.grunt.hit * LEADER.rageHit, 'it hits as hard as an orc a captain has shouted at');
  // And walks as fast as one, whatever else the two kinds of orc have for speed.
  const pace = (DIFFICULTY.hard.speed * LEADER.rageSpeed) / DIFFICULTY.normal.speed;
  assert.ok(Math.abs(grim.went / plain.went - pace) < 0.05, `${grim.went} against ${plain.went}`);
  // Every kind of orc is in one: the chief, the bats, and a rider who has lost his wolf.
  for (const type of Object.keys(ORCS)) assert.ok(grim.game.spawnOrc({ type, angle: 1 }).rage > 0, type);
  run(grim.game, 60, [idle]);
  assert.ok(grim.game.orcs.length > 0 && grim.game.orcs.every((o) => o.rage > 0), 'a minute on, they are all still furious');

  // Nobody can get any crosser, so a Grim captain saves his breath.
  const game = calm({ difficulty: 'hard' });
  const cap = game.spawnOrc({ type: 'captain', angle: 0 });
  cap.x = 0; cap.z = 28;
  const near = game.spawnOrc({ type: 'grunt', angle: 0 });
  near.x = 2; near.z = 28;
  let cried = false;
  for (let i = 0; i < 60 * (LEADER.cryFirst + LEADER.cryEvery) && !cried; i++) {
    game.step(DT, [idle]);
    cried = types(game).includes('warCry');
    game.events.length = 0;
  }
  assert.ok(!cried);
});

test("a captain's war cry puts the orcs around him in a rage", () => {
  const game = calm();
  const cap = game.spawnOrc({ type: 'captain', angle: 0 });
  cap.x = 0; cap.z = 28;
  const near = game.spawnOrc({ type: 'grunt', angle: 0 });
  near.x = 2; near.z = 28;
  const far = game.spawnOrc({ type: 'grunt', angle: 0 });
  far.x = 0; far.z = -28;
  assert.ok(ORCS.captain.leads);
  let cried = false;
  for (let i = 0; i < 60 * (LEADER.cryFirst + 1) && !cried; i++) {
    game.step(DT, [idle]);
    cried = types(game).includes('warCry');
    game.events.length = 0;
  }
  assert.ok(cried, 'the captain bellowed');
  assert.ok(near.rage > 0 && cap.rage > 0);
  assert.equal(far.rage, 0, 'an orc out of earshot is as calm as ever');
  assert.equal(game.hitOf(near), ORCS.grunt.hit * LEADER.rageHit, 'an orc in a rage hits harder');
  assert.equal(game.hitOf(far), ORCS.grunt.hit);
  // And walks faster.
  near.z = 28; far.x = 2; far.z = -28;
  const z0 = near.z, z1 = far.z;
  run(game, 2, [idle]);
  assert.ok(z0 - near.z > (far.z - z1) * 1.15);
  // The rage wears off.
  game.damageOrc(cap, 1e9, 0);
  run(game, LEADER.rageTime, [idle]);
  assert.equal(near.rage, 0);

  // A captain with nobody to shout at saves his breath.
  const alone = calm();
  const c2 = alone.spawnOrc({ type: 'captain', angle: 0 });
  c2.x = 0; c2.z = 28;
  run(alone, LEADER.cryFirst + 2, [idle]);
  assert.ok(!types(alone).includes('warCry'));
});

test("the chief's stomp flattens a player on the ground, and misses one who jumps", () => {
  const setup = () => {
    const game = calm();
    const chief = game.spawnOrc({ type: 'chief', angle: 0 });
    chief.x = 0; chief.z = 25; chief.stompCd = 0; chief.roarCd = 1e9;
    const p = game.players[0];
    p.x = 0; p.z = 25 - LEADER.stompRange + 1.5; p.yaw = yawTo(0, -1);
    game.events.length = 0;
    game.step(DT, [idle]);
    assert.ok(types(game).includes('stompStart'), 'he lifts his foot');
    assert.ok(chief.stomp > 0);
    return { game, chief, p };
  };
  // Standing still.
  let { game, chief, p } = setup();
  const z = chief.z;
  run(game, LEADER.stompWindup + 0.1, [idle]);
  assert.ok(types(game).includes('stomp'));
  assert.ok(p.hp < p.maxHp, 'the player was hurt');
  assert.ok(Math.abs(chief.z - z) < 0.5, 'he stood still to do it');
  assert.ok(chief.stompCd > LEADER.stompEvery - 2, 'and has to get his breath back');
  // Jumping at the right moment.
  ({ game, chief, p } = setup());
  p.invuln = 0;
  run(game, LEADER.stompWindup - 0.3, [idle]);
  run(game, 0.5, [{ ...idle, jump: true }]);
  assert.ok(types(game).includes('stomp'));
  assert.equal(p.hp, p.maxHp, 'the player jumped clear');
  // A stunned chief forgets what he was doing.
  ({ game, chief, p } = setup());
  chief.stun = 3;
  game.events.length = 0;
  run(game, LEADER.stompWindup + 0.5, [idle]);
  assert.ok(!types(game).includes('stomp'));
});

test('an engineer puts up a watchtower near the unicorn, and it shoots until it is knocked down', () => {
  const game = calm();
  const p = game.players[0];
  p.x = -30; p.z = 0; // out of the way
  const eng = game.spawnOrc({ type: 'engineer', angle: 0 });
  eng.x = 0; eng.z = 24;
  let started = false;
  for (let i = 0; i < 60 * 15 && !started; i++) {
    game.step(DT, [idle]);
    started = types(game).includes('fortStart');
    game.events.length = 0;
  }
  assert.ok(started, 'the engineer broke ground');
  assert.equal(game.forts.length, 1);
  const tower = game.forts[0];
  assert.equal(tower.kind, 'watch');
  assert.ok(tower.built && tower.rising);
  const d = Math.hypot(tower.x, tower.z);
  assert.ok(d >= ENGINEER.ring[0] - 0.01 && d <= ENGINEER.ring[1] + 0.01, 'within bowshot of the unicorn');
  assert.ok(tower.hp < tower.maxHp * 0.3, 'it starts small');
  const hp = game.unicorn.hp;
  run(game, ENGINEER.buildTime * 0.5, [idle]);
  assert.ok(tower.hp > tower.maxHp * 0.4 && tower.rising, 'and goes up as the engineer hammers');
  assert.equal(game.unicorn.hp, hp, 'a tower that is not finished shoots nobody');
  game.events.length = 0;
  run(game, ENGINEER.buildTime * 0.6, [idle]);
  assert.ok(types(game).includes('fortBuilt'));
  assert.equal(tower.rising, false);
  assert.equal(tower.hp, tower.maxHp);
  game.damageOrc(eng, 1e9, 0);
  run(game, 8, [idle]);
  assert.ok(game.unicorn.hp < hp, 'the archer on top shoots the unicorn');

  // Knocking it down clears it away. It is worth beans, but not an upgrade.
  game.damageFort(tower, tower.maxHp * 0.5, 0);
  assert.equal(game.forts.length, 1);
  game.damageFort(tower, 1e9, 0);
  assert.equal(game.forts.length, 0);
  assert.equal(game.pendingChoice, 0);
  assert.ok(game.beans.some((b) => b.value === ENGINEER.beans));

  // Engineers stop when there are enough towers standing.
  const busy = calm();
  busy.players[0].x = -30;
  for (let i = 0; i < ENGINEER.maxBuilt + 2; i++) {
    const e = busy.spawnOrc({ type: 'engineer', angle: i * 1.3 });
    e.hp = e.maxHp = 1e6;
  }
  run(busy, 60, [idle]);
  assert.equal(busy.builtTowers().length, ENGINEER.maxBuilt);
  run(busy, 20, [idle]);
  assert.equal(busy.forts.filter((f) => f.kind === 'watch').length, ENGINEER.maxBuilt);
});

test('in a raid an engineer mends the fort, and puts a fallen watchtower back up once', () => {
  const game = calm({ mode: 'storm' });
  game.players[0].x = 30; game.players[0].z = 10;
  const watch = game.forts.find((f) => f.kind === 'watch');
  const full = watch.maxHp;
  game.damageFort(watch, 1e9, 0);
  assert.equal(game.pendingChoice, 1, 'the first fall is worth an upgrade');
  game.pendingChoice = 0;
  const eng = game.spawnOrc({ type: 'engineer', x: watch.x, z: watch.z + 4 });
  run(game, ENGINEER.buildTime + 6, [idle]);
  assert.equal(watch.rising, false);
  assert.equal(watch.hp, watch.maxHp, 'the tower stands again');
  assert.ok(watch.maxHp < full, 'though it is flimsier than it was');
  assert.equal(game.forts.filter((f) => f.kind === 'watch').length, FORT.watch.spots.length + FORT.watch.yard.length, 'in the same place, not a new one');

  // Mending: a scratched tower gets its health back.
  game.damageFort(watch, watch.maxHp * 0.5, 0);
  const hurt = watch.hp;
  run(game, 12, [idle]); // it had wandered off, and has to walk back
  assert.ok(watch.hp > hurt + ENGINEER.mend * 2);

  // The second fall is for good, and wins no second prize.
  game.damageFort(watch, 1e9, 0);
  assert.equal(game.pendingChoice, 0);
  run(game, ENGINEER.buildTime + 6, [idle]);
  assert.equal(watch.hp, 0);
  assert.equal(game.towerSite(eng), null, 'and in a raid, engineers build nowhere else');
});

test('a mage gives magic shields to the orcs close by, and they end when the mage does', () => {
  const game = calm();
  game.players[0].x = -30;
  const mage = game.spawnOrc({ type: 'mage', angle: 0 });
  mage.x = 0; mage.z = 30; mage.hp = mage.maxHp = 1e6; mage.spell = 'shield'; mage.castCd = 0;
  const grunts = Array.from({ length: MAGE.shieldCount + 2 }, (_, i) => still(game, 'grunt', -3 + i, 27 - (i % 2)));
  const brute = still(game, 'brute', 0, 24);
  const far = still(game, 'grunt', 0, -25);
  let cast = false;
  for (let i = 0; i < 60 * 4 && !cast; i++) {
    game.step(DT, [idle]);
    cast = types(game).includes('shield');
    game.events.length = 0;
  }
  assert.ok(cast, 'the mage cast its third spell');
  const shielded = game.orcs.filter((o) => o.shield > 0);
  assert.equal(shielded.length, MAGE.shieldCount, 'only so many at a time');
  assert.ok(shielded.includes(brute), 'the orcs at the front come first');
  assert.equal(far.shield, 0);
  assert.equal(mage.shield, 0, 'the mage does not shield itself');
  assert.ok(brute.shield > MAGE.shieldHp, 'a big orc gets a big shield');

  // A shield soaks up harm until it bursts.
  const g = shielded.find((o) => o.type === 'grunt');
  const hp = g.hp;
  game.damageOrc(g, MAGE.shieldHp - 1, 0);
  assert.equal(g.hp, hp);
  assert.ok(g.shield > 0);
  game.damageOrc(g, 5, 0);
  assert.equal(g.shield, 0);
  assert.equal(g.hp, hp, 'the hit that bursts it does no more');
  assert.ok(types(game).includes('shieldPop'));
  game.damageOrc(g, 1, 0);
  assert.equal(g.hp, hp - 1);

  // The spells take turns.
  assert.equal(mage.spell, 'fog');

  // Fluff the mage, and every shield goes with it.
  game.events.length = 0;
  game.damageOrc(mage, 1e9, 0);
  assert.ok(game.orcs.every((o) => o.shield === 0));
  assert.ok(types(game).includes('dispel'));
});

test('a shield wears off after a while', () => {
  const game = calm();
  const g = still(game, 'grunt', 0, 25);
  g.shield = g.shieldMax = 5; g.shieldT = 1;
  run(game, 1.2, [idle]);
  assert.equal(g.shield, 0);
});

test('every wave and war party still lists orcs that exist, with captains and engineers among them', () => {
  const all = [...WAVES.flatMap((w) => w.groups), ...FORT.parties.flat()];
  for (const g of all) assert.ok(ORCS[g.type], `${g.type} is a kind of orc`);
  for (const type of ['captain', 'engineer']) {
    assert.ok(WAVES.some((w) => w.groups.some((g) => g.type === type)), `${type}s come in the waves`);
    assert.ok(FORT.parties.some((party) => party.some((g) => g.type === type)), `${type}s come in war parties`);
  }
  assert.ok(!WAVES[0].groups.some((g) => g.type !== 'grunt'), 'the first wave is still plain grunts');
});

test('bots merge their sidekicks into super dragons, and knock down what the engineers build', () => {
  const game = runBots(new Game({ players: [{}, {}], difficulty: 'easy', seed: 5 }));
  assert.equal(game.phase, 'won');
  assert.ok(game.supers.length >= 1, 'a super dragon flew');
  assert.ok(game.supers.length <= game.superRoom());
  assert.ok(game.builtTowers().length <= ENGINEER.maxBuilt);
});

test('the unicorn hiccups every few seconds, has a fit of them now and then, and it changes nothing', () => {
  const game = openGame({ players: [{}], seed: 1 });
  game.phaseTimer = 1e9;
  const at = [];
  for (let i = 0; i < 60 * 40; i++) {
    game.step(DT, [idle]);
    for (const e of game.events) if (e.type === 'hiccup') at.push(game.time);
    game.events.length = 0;
  }
  assert.ok(at.length >= 8 && at.length <= 20, `${at.length} hiccups in forty seconds`);
  // A fit: three in a row, each hard on the heels of the last.
  const H = UNICORN.hiccup;
  const quick = at.filter((t, i) => i > 0 && t - at[i - 1] < H.gap + 0.1).length;
  assert.ok(quick >= H.fit - 1, 'it had a fit of hiccups');
  assert.ok(at.every((t, i) => i === 0 || t - at[i - 1] > H.gap - 0.1));
  assert.equal(game.unicorn.hp, game.unicorn.maxHp);
  // The hiccups roll no dice, so they cannot change how a game plays out.
  const a = openGame({ players: [{}], seed: 9 }), b = openGame({ players: [{}], seed: 9 });
  b.unicorn.hicCd = 1e9;
  run(a, 30, [idle]); run(b, 30, [idle]);
  assert.equal(a.rng(), b.rng());
});

test('every kind of orc that walks has something to say for itself', () => {
  for (const [type, def] of Object.entries(ORCS)) {
    if (def.flies) continue; // bats do not talk
    assert.ok(Array.isArray(BUBBLES[type]) && BUBBLES[type].length >= 2, `${type} has lines of its own`);
  }
  for (const [key, lines] of Object.entries(BUBBLES)) {
    assert.ok(lines.length > 0, key);
    for (const line of lines) assert.ok(line.length > 0 && line.length <= 40, `"${line}" fits in a bubble`);
  }
});

test('dragon fire only scorches the fort: fluff is what knocks it down', () => {
  const game = stormGame();
  const watch = game.forts.find((f) => f.kind === 'watch');
  game.damageFort(watch, 10, -1); // a dragon
  assert.ok(Math.abs(watch.maxHp - watch.hp - 10 * FORT.dragonHarm) < 1e-9);
  const before = watch.hp;
  game.damageFort(watch, 10, 0); // a player
  assert.ok(Math.abs(before - watch.hp - 10) < 1e-9);
  assert.ok(FORT.dragonHarm < 0.5);

  // A super dragon cannot knock the fort down by itself while everybody stands and watches.
  const lazy = new Game({ players: [{}, {}], difficulty: 'hard', seed: 3, mode: 'storm' });
  const p = lazy.players[0];
  ['ember', 'boom', 'cyborg'].forEach((type, i) => pet(lazy, type, i));
  lazy.bank = SUPER.cost;
  assert.ok(lazy.mergePets(p));
  for (let i = 0; i < 60 * 240 && !lazy.over; i++) {
    lazy.step(DT, [idle, idle]);
    if (lazy.choice) lazy.resolveChoice();
  }
  assert.ok(lazy.keep.hp > lazy.keep.maxHp * 0.9, 'the keep has barely been touched');
  assert.notEqual(lazy.phase, 'won');
});

test('in a raid a super dragon circles the unicorn, not the fort', () => {
  const game = calm({ mode: 'storm' });
  const p = game.players[0];
  ['ember', 'frost', 'boom'].forEach((type, i) => pet(game, type, i));
  const sup = game.mergePets(p);
  run(game, 20, [idle]);
  const H = FORT.home;
  for (let i = 0; i < 60 * 20; i++) {
    game.step(DT, [idle]);
    assert.ok(Math.abs(Math.hypot(sup.x - H.x, sup.z - H.z) - sup.ring) < 1.5, 'on its circle around the unicorn');
  }
});

test('war parties keep growing after the last one in the list, and Grim orcs let the wargs out', () => {
  const game = stormGame();
  const size = (index) => {
    game.spawnQueue.length = 0;
    game.sendParty(FORT.parties[FORT.parties.length - 1], index, 1 + FORT.grow * Math.max(0, index - (FORT.parties.length - 1)));
    return game.spawnQueue.length;
  };
  assert.ok(size(FORT.parties.length + 10) > size(FORT.parties.length - 1) * 1.2);
  // The orcs stop getting tougher after a while. There are only more of them.
  game.wave = FORT.toughest + 20;
  const late = game.spawnOrc({ type: 'grunt', x: 0, z: 0 });
  game.wave = FORT.toughest;
  assert.equal(late.maxHp, game.spawnOrc({ type: 'grunt', x: 0, z: 0 }).maxHp);

  const grim = stormGame({ difficulty: 'hard' });
  grim.spawnQueue.length = 0;
  grim.damageFort(grim.forts.find((f) => f.kind === 'watch'), 1e9, 0);
  assert.ok(types(grim).includes('dogs'));
  assert.ok(grim.spawnQueue.length > 0 && grim.spawnQueue.every((q) => q.type === 'warg'));
  const gentle = stormGame({ difficulty: 'easy' });
  gentle.spawnQueue.length = 0;
  gentle.damageFort(gentle.forts.find((f) => f.kind === 'watch'), 1e9, 0);
  assert.equal(gentle.spawnQueue.length, 0, 'gentle orcs keep no wargs at home');
});

test('engineers take turns at what they build: a watchtower, a bear trap, a bombard tower, a log wall, a drum tower', () => {
  const game = calm();
  game.players[0].x = -30;
  game.players[0].invuln = 1e9; // the bombard tower will have a go at them
  game.unicorn.maxHp = game.unicorn.hp = 1e6;
  const eng = game.spawnOrc({ type: 'engineer', x: 0, z: 22 });
  eng.hp = eng.maxHp = 1e6;
  const seen = [];
  for (let i = 0; i < 60 * 240 && seen.length < ENGINEER.plans.length; i++) {
    game.step(DT, [idle]);
    for (const e of game.events) {
      if (e.type === 'fortBuilt') seen.push(e.kind === 'watch' ? 'tower' : e.kind);
      if (e.type === 'trapSet') seen.push('trap');
      if (e.type === 'palisadeBuilt') seen.push('palisade');
    }
    game.events.length = 0;
  }
  assert.deepEqual(seen, ENGINEER.plans);
  assert.deepEqual([...new Set(ENGINEER.plans)].sort(), ['bombard', 'drum', 'palisade', 'tower', 'trap']);
  assert.equal(game.traps.length, 2);
  const trap = game.traps[0];
  const d = Math.hypot(trap.x, trap.z);
  assert.ok(d >= ENGINEER.trap.ring[0] - 0.01 && d <= ENGINEER.trap.ring[1] + 0.01, 'where the animals walk');
  const wall = game.walls.find((w) => w.kind === 'palisade');
  assert.ok(wall && wall.h > 2.6, 'too tall for even the bunny to jump');
  assert.ok(Math.abs(Math.hypot(wall.bx - wall.ax, wall.bz - wall.az) - ENGINEER.palisade.length) < 1e-6);

  // They keep no more than a few of each.
  const busy = calm();
  busy.players[0].x = -30;
  for (let i = 0; i < 8; i++) {
    const e = busy.spawnOrc({ type: 'engineer', angle: i * 0.8 });
    e.hp = e.maxHp = 1e6;
  }
  run(busy, 90, [idle]);
  assert.equal(busy.traps.length, ENGINEER.trap.max);
  assert.equal(busy.walls.filter((w) => w.kind === 'palisade').length, ENGINEER.palisade.max);
  assert.equal(busy.builtTowers().length, ENGINEER.maxBuilt);
});

test('a bear trap catches an animal that walks onto it, and lets go after a while', () => {
  const T = ENGINEER.trap;
  const game = calm({ players: [{ animal: 'bunny' }] });
  const p = game.players[0];
  const setTrap = (x, z) => { const t = { id: game.nextId++, x, z, age: 1, held: null, hold: 0 }; game.traps.push(t); return t; };
  p.x = 0; p.z = 10; p.yaw = yawTo(0, -1);
  setTrap(0, 8);
  game.events.length = 0;
  run(game, 0.6, [{ ...idle, move: 1 }]);
  assert.ok(types(game).includes('trap'));
  assert.ok(p.trapped > 0);
  assert.ok(Math.abs(p.hp - (p.maxHp - T.damage * DIFFICULTY.normal.damage)) < 0.01);
  const held = { x: p.x, z: p.z };
  run(game, 1, [{ ...idle, move: 1, jump: true }]);
  assert.deepEqual({ x: p.x, z: p.z }, held, 'it cannot walk or jump away');
  assert.equal(p.y, 0);
  run(game, T.hold, [{ ...idle, move: 1 }]);
  assert.equal(p.trapped, 0);
  assert.ok(p.z < held.z - 1, 'and then it can');
  assert.equal(game.traps.length, 0, 'a trap works once');

  // A jump clears it.
  p.x = 0; p.z = 10; p.yaw = yawTo(0, -1); p.hp = p.maxHp; p.vx = 0; p.vz = 0;
  setTrap(0, 7.5);
  game.step(DT, [{ ...idle, move: 1 }]);
  for (let i = 0; i < 80; i++) game.step(DT, [{ ...idle, move: 1, jump: p.z < 8.9 && p.z > 8.6 }]);
  assert.ok(p.z < 6.5 && p.trapped === 0, 'over it and away');
  assert.equal(game.traps.length, 1, 'the trap is still waiting');
});

test('bears are never caught, every power sets traps off, and an orc sent flying into one is caught', () => {
  const setTrap = (game, x, z) => { const t = { id: game.nextId++, x, z, age: 1, held: null, hold: 0 }; game.traps.push(t); return t; };
  const bear = calm({ players: [{ animal: 'bear' }] });
  let p = bear.players[0];
  p.x = 0; p.z = 10; p.yaw = yawTo(0, -1);
  setTrap(bear, 0, 8);
  bear.events.length = 0;
  run(bear, 1, [{ ...idle, move: 1 }]);
  assert.equal(p.trapped, 0);
  assert.equal(p.hp, p.maxHp);
  assert.equal(bear.traps.length, 0, 'it shut on thin air');
  assert.ok(bear.events.some((e) => e.type === 'trapSprung' && e.proof));

  const bunny = calm({ players: [{ animal: 'bunny' }] });
  p = bunny.players[0];
  p.x = 0; p.z = 10;
  setTrap(bunny, 2, 10); setTrap(bunny, 0, 13);
  run(bunny, 2.5, (g) => [{ ...idle, power: g.time < 60.1 || true }]);
  assert.equal(bunny.traps.length, 0, 'the thump set them both off');

  const kitten = calm({ players: [{ animal: 'kitten' }] });
  p = kitten.players[0];
  p.x = 0; p.z = 10; p.yaw = yawTo(0, -1);
  setTrap(kitten, 0, 4);
  kitten.step(DT, [{ ...idle, power: true }]);
  run(kitten, 1, [idle]);
  assert.equal(kitten.traps.length, 0, 'the yarn rolled over it');

  const fox = calm({ players: [{ animal: 'fox' }] });
  p = fox.players[0];
  p.x = 0; p.z = 10;
  setTrap(fox, 2.5, 10);
  fox.step(DT, [{ ...idle, power: true }]);
  assert.equal(fox.traps.length, 0, 'the decoy set it off');

  // The bear's swipe sends a grunt sliding into a trap behind it.
  const game = calm({ players: [{ animal: 'bear' }] });
  p = game.players[0];
  p.x = 0; p.z = 10; p.yaw = yawTo(0, -1);
  const grunt = game.spawnOrc({ type: 'grunt', x: 0, z: 6.2 });
  grunt.hp = grunt.maxHp = 100; // a grunt that can take a swipe
  grunt.stun = 0.01;
  setTrap(game, 0, 3.6);
  game.events.length = 0;
  game.step(DT, [{ ...idle, power: true }]);
  run(game, 1, [idle]);
  assert.ok(types(game).includes('trapOrc'), 'snap');
  assert.ok(grunt.stun > 1 && grunt.hp < 100 - POWERS.bear.damage);
  assert.equal(game.traps.length, 0);
});

test('a log wall stops animals and fluff until enough fluff knocks it down, and a brute walks through it', () => {
  const P = ENGINEER.palisade;
  const logWall = (game, x0, x1, z) => {
    const w = { id: game.nextId++, kind: 'palisade', r: P.radius, h: P.height, hp: P.hp, maxHp: P.hp, seed: 1, ax: x0, az: z, bx: x1, bz: z };
    game.walls.push(w);
    return w;
  };
  const game = calm({ players: [{ animal: 'bunny' }] });
  const p = game.players[0];
  const wall = logWall(game, -3, 3, 6);
  const grunt = game.spawnOrc({ type: 'grunt', x: 0, z: -3 });
  grunt.stun = 1e9;
  p.x = 0; p.z = 10; p.yaw = yawTo(0, -1);
  // Not over it, not even with the bunny's great leap. The thump at the end of the leap shakes it, though.
  run(game, 1.5, (g) => [{ ...idle, move: 1, jump: true, power: true }]);
  run(game, 2, [{ ...idle, move: 1, jump: true }]);
  assert.ok(p.z > 6 + P.radius, 'still on this side');
  assert.equal(wall.hp, P.hp - POWERS.bunny.wallDamage);
  // Fluff stops at the wall, and wears it down.
  p.powerCd = 1e9;
  game.step(DT, [{ ...idle, fire: true }]);
  run(game, 1, [idle]);
  assert.equal(grunt.hp, grunt.maxHp);
  assert.ok(wall.hp < P.hp - POWERS.bunny.wallDamage);
  game.events.length = 0;
  run(game, 8, [{ ...idle, fire: true }]);
  assert.ok(!game.walls.includes(wall), 'down it comes');
  assert.ok(game.events.some((e) => e.type === 'wallDown' && e.kind === 'palisade' && e.by === 'animals'));
  assert.ok(grunt.hp < grunt.maxHp, 'and now the fluff gets through');

  // Grunts walk around it. A brute does not care whose wall it is.
  const own = calm();
  own.players[0].x = -30;
  logWall(own, -3, 3, 12);
  const brute = own.spawnOrc({ type: 'brute', x: 0, z: 16 });
  own.unicorn.hp = own.unicorn.maxHp = 1e6;
  own.events.length = 0;
  run(own, 25, [idle]);
  assert.ok(own.events.some((e) => e.type === 'wallDown' && e.kind === 'palisade' && e.by === 'orcs'));
  assert.ok(Math.hypot(brute.x, brute.z) < 5, 'and on to the unicorn');
});

test('in a raid, one engineer mends each part of the fort, and the rest lay traps in front of the gate', () => {
  const game = calm({ mode: 'storm' });
  game.players[0].x = 30; game.players[0].z = 10;
  const gate = game.gate;
  game.damageFort(gate, gate.maxHp * 0.5, 0);
  const engs = [0, 1, 2].map((i) => {
    const e = game.spawnOrc({ type: 'engineer', x: gate.x - 2 + i * 2, z: gate.z + 5 });
    e.hp = e.maxHp = 1e6;
    return e;
  });
  run(game, 12, [idle]);
  assert.equal(engs.filter((e) => e.job === gate).length <= 1, true, 'they do not all crowd round the gate');
  assert.ok(game.traps.length >= 1, 'somebody laid a trap');
  for (const t of game.traps) assert.ok(t.z > gate.z + 4 && t.z < gate.z + 14 && Math.abs(t.x - gate.x) <= 10, 'in front of the gate');
  assert.ok(!game.walls.some((w) => w.kind === 'palisade'), 'no log walls in a raid');
});

// A game with a super dragon in it, made from three sidekicks of the first player.
const superGame = (opts = {}, kinds = ['ember', 'frost', 'boom']) => {
  const game = calm(opts);
  kinds.forEach((type, i) => pet(game, type, i));
  const sup = game.mergePets(game.players[0]);
  run(game, 6, [idle]); // up to where it flies
  return { game, sup, p: game.players[0] };
};
// Swap to Ride, whistle, and wait to be picked up.
const mountUp = (game, p) => {
  p.pick = 'ride';
  game.step(DT, [{ ...idle, build: true }]);
  game.step(DT, [idle]);
  for (let i = 0; i < 60 * 12 && p.riding == null; i++) game.step(DT, [idle]);
};

test('a super dragon can be whistled for and ridden: it swoops down, and goes where its rider steers', () => {
  const { game, sup, p } = superGame();
  const R = SUPER.ride;
  assert.ok(game.buildList(p).includes('ride'), 'ride is one of the things to swap to');
  assert.ok(!openGame({ players: [{}], seed: 1 }).buildList().includes('ride'));
  p.pick = 'ride';
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.mode, 'ride');
  assert.equal(p.preview.cost, 0);
  const bank = game.bank;
  game.events.length = 0;
  game.step(DT, [idle]);
  assert.ok(types(game).includes('whistle'));
  assert.equal(sup.fetch, 0);
  assert.equal(game.bank, bank, 'a ride is free');
  assert.ok(!game.buildList(p).includes('ride'), 'it is on its way already');
  for (let i = 0; i < 60 * 12 && p.riding == null; i++) game.step(DT, [idle]);
  assert.equal(p.riding, sup.id);
  assert.equal(sup.rider, 0);
  assert.ok(types(game).includes('mount'));
  assert.equal(p.stats.rides, 1);
  // Up it goes, with the rider on its back.
  run(game, 4, [idle]);
  assert.ok(Math.abs(sup.y - SUPER.height) < 0.5);
  assert.ok(Math.abs(p.y - (sup.y + R.seat)) < 1e-6);
  const at = { x: sup.x, z: sup.z };
  run(game, 2, [idle]);
  assert.ok(Math.hypot(sup.x - at.x, sup.z - at.z) < 0.5, 'it hovers when nobody steers');
  // It flies the way the rider faces, faster than an animal can walk, over anything.
  p.yaw = yawTo(0, -1);
  game.obstacles.push({ kind: 'tree', r: 0.8, h: 99, x: p.x, z: p.z - 6, rot: 0, size: 1 });
  const z0 = p.z;
  run(game, 2, [{ ...idle, move: 1 }]);
  assert.ok(z0 - p.z > PLAYER.speed * 2 * 0.8, 'faster than walking');
  assert.equal(sup.x, p.x);
  assert.equal(sup.z, p.z);
  // And not out of the clearing.
  run(game, 12, [{ ...idle, move: 1 }]);
  assert.ok(Math.hypot(p.x, p.z) <= ARENA.radius);
  // There is nothing to build from up there.
  game.events.length = 0;
  game.step(DT, [{ ...idle, build: true }]);
  game.step(DT, [idle]);
  assert.ok(game.events.some((e) => e.type === 'buildFail' && e.reason === 'riding'));
  assert.equal(game.towers.length, 0);
});

test('a rider is out of reach of clubs and stomps, hops off with a jump, and falls off when dizzy', () => {
  const { game, sup, p } = superGame();
  mountUp(game, p);
  run(game, 3, [idle]);
  const grunt = game.spawnOrc({ type: 'grunt', x: p.x, z: p.z + 0.5 });
  grunt.stun = 0;
  run(game, 2, [idle]);
  assert.equal(p.hp, p.maxHp, 'a club cannot reach');
  // An arrow can.
  grunt.hp = 0;
  const archer = game.spawnOrc({ type: 'archer', x: p.x - 8, z: p.z - 1 }); // not with the unicorn in the way
  archer.hp = archer.maxHp = 1e6; // never mind the dragon's three heads
  archer.stun = 0;
  game.events.length = 0;
  run(game, 6, [idle]);
  assert.ok(p.hp < p.maxHp || types(game).includes('playerHurt'), 'but an arrow can');
  archer.hp = 0;
  game.step(DT, [idle]);
  // Jump to hop off. The dragon goes back to its circle.
  game.events.length = 0;
  game.step(DT, [{ ...idle, jump: true }]);
  assert.equal(p.riding, null);
  assert.equal(sup.rider, null);
  assert.ok(types(game).includes('hopOff'));
  run(game, 3, [idle]);
  assert.equal(p.y, game.groundAt(p), 'back on the ground');
  run(game, 12, [idle]);
  assert.ok(Math.abs(Math.hypot(sup.x - game.home.x, sup.z - game.home.z) - sup.ring) < 1.5, 'and the dragon is back on its circle');
  assert.ok(game.buildList(p).includes('ride'), 'ready for the next rider');

  // Knocked dizzy on a dragon, a rider falls off.
  mountUp(game, p);
  assert.equal(p.riding, sup.id);
  game.hurtPlayer(p, 1e9, { x: p.x + 1, z: p.z });
  game.step(DT, [idle]);
  assert.equal(p.riding, null);
  assert.equal(sup.rider, null);
});

test('the rider throws fluff from up there, and the power button is a triple blast', () => {
  const { game, sup, p } = superGame({}, ['ember', 'boom', 'cyborg']);
  mountUp(game, p);
  run(game, 3, [idle]);
  p.yaw = yawTo(0, -1);
  const grunt = orcAt(game, 'grunt', p.x, p.z - 9);
  grunt.hp = grunt.maxHp = 1000;
  for (const h of sup.heads) h.cd = 1e9; // the heads hold their fire, so the fluff can be seen to land
  run(game, 1.5, [{ ...idle, fire: true }]);
  assert.ok(grunt.hp < 1000, 'fluff dives down onto the orc');
  // The blast: every head at once, though none of them was ready.
  const before = grunt.hp;
  game.events.length = 0;
  game.step(DT, [{ ...idle, power: true }]);
  const blast = game.events.find((e) => e.type === 'blast');
  assert.ok(blast && blast.count === 3);
  assert.ok(types(game).includes('laser') && types(game).includes('emberShot') && types(game).includes('bombShot'));
  run(game, 1.5, [idle]);
  assert.ok(grunt.hp < before);
  assert.ok(p.powerCd > 0 && p.powerCd <= SUPER.ride.blast.cooldown);
  game.events.length = 0;
  game.step(DT, [{ ...idle, power: true }]);
  assert.ok(types(game).includes('powerFail'));
});

test('one rider to a dragon, anybody can ride, and nobody is set down in the orcs\u2019 yard', () => {
  const game = calm({ players: [{}, {}], mode: 'storm' });
  ['ember', 'frost', 'boom'].forEach((type, i) => pet(game, type, i));
  const sup = game.mergePets(game.players[0]);
  run(game, 6, [idle, idle]);
  const [a, b] = game.players;
  // The second player whistles, though the first one made the dragon.
  b.pick = 'ride';
  game.step(DT, [idle, { ...idle, build: true }]);
  game.step(DT, [idle, idle]);
  assert.equal(sup.fetch, 1);
  assert.ok(!game.buildList(a).includes('ride'), 'it is spoken for');
  for (let i = 0; i < 60 * 12 && b.riding == null; i++) game.step(DT, [idle, idle]);
  assert.equal(b.riding, sup.id);
  // Over the yard, with the gate still up, there is no getting off.
  run(game, 3, [idle, idle]);
  b.x = FORT.keep.x + 7; b.z = FORT.keep.z + 3;
  game.step(DT, [idle, idle]);
  game.events.length = 0;
  game.step(DT, [idle, { ...idle, jump: true }]);
  assert.equal(b.riding, sup.id);
  assert.ok(types(game).includes('rideFail'));
  // Fluff from up there does nothing to the keep while the gate stands.
  b.yaw = yawTo(FORT.keep.x - b.x, FORT.keep.z - b.z);
  run(game, 2, [idle, { ...idle, fire: true }]);
  assert.equal(game.keep.hp, game.keep.maxHp);
  // A rider knocked dizzy over the yard is dropped outside the gate.
  game.hurtPlayer(b, 1e9, { x: b.x + 1, z: b.z });
  game.step(DT, [idle, idle]);
  assert.equal(b.riding, null);
  assert.ok(b.z > gateSpot().z, 'outside');
});

test('the upgrade tree has every upgrade on it once, in rows that run from first to last', () => {
  const seen = UPGRADE_TREE.flatMap((row) => row.ids);
  assert.deepEqual([...seen].sort(), [...UPGRADE_ORDER].sort());
  assert.equal(new Set(seen).size, seen.length);
  for (const row of UPGRADE_TREE) {
    assert.ok(row.name);
    row.ids.forEach((id, i) => {
      // Anything it needs from its own row comes before it. The upgrade just before it is one of them.
      for (const need of UPGRADES[id].needs || []) if (row.ids.includes(need)) assert.ok(row.ids.indexOf(need) < i, `${need} comes before ${id}`);
      if (i > 0) assert.ok((UPGRADES[id].needs || []).includes(row.ids[i - 1]), `${row.ids[i - 1]} leads to ${id}`);
    });
  }
  // It is a tree worth the name: some upgrades are three picks deep, and one needs two others.
  const depth = (id) => 1 + Math.max(0, ...(UPGRADES[id].needs || []).map(depth));
  assert.ok(UPGRADE_ORDER.filter((id) => depth(id) >= 3).length >= 6);
  assert.ok(UPGRADE_ORDER.some((id) => (UPGRADES[id].needs || []).length >= 2));
  assert.ok(UPGRADE_ORDER.length >= 30);
  for (const id of UPGRADE_ORDER) assert.ok(TRICKS[id] || UPGRADES[id].kind === 'dragon' || id === 'barricade' || id === 'spikes', `${id} has its numbers`);
});

test('more dragon tricks: twin flames, brittle ice, fire and ice, big bang, rapid fire, and fire hiccups', () => {
  // Twin Flames: two fireballs for two orcs, and only one when there is only one orc.
  const twin = quietGame({ upgrades: ['wildfire', 'twin'] });
  twin.towers.push(tower('ember', 0, 12, { cd: 0 }));
  orcAt(twin, 'brute', 0, 17); orcAt(twin, 'brute', 3, 17);
  twin.step(DT, [idle]);
  assert.equal(twin.shots.filter((sh) => sh.kind === 'fire').length, 2);
  assert.notEqual(twin.shots[0].target, twin.shots[1].target);
  const lone = quietGame({ upgrades: ['wildfire', 'twin'] });
  lone.towers.push(tower('ember', 0, 12, { cd: 0 }));
  orcAt(lone, 'brute', 0, 17);
  lone.step(DT, [idle]);
  assert.equal(lone.shots.length, 1);

  // Brittle Ice: a chilled orc takes a quarter more harm.
  const ice = quietGame({ upgrades: ['frost', 'deepfreeze', 'brittle'] });
  const warm = orcAt(ice, 'brute', 0, 15), cold = orcAt(ice, 'brute', 5, 15);
  ice.chill(cold, 0.5, 5);
  ice.damageOrc(warm, 4, -1); ice.damageOrc(cold, 4, -1);
  assert.equal(warm.maxHp - warm.hp, 4);
  assert.equal(cold.maxHp - cold.hp, 4 * TRICKS.brittle.harm);

  // Fire and Ice: on fire and chilled at once, it goes off like a kettle, and the fire goes out.
  const both = quietGame({ upgrades: ['wildfire', 'frost', 'deepfreeze', 'kettle'] });
  const pot = orcAt(both, 'brute', 0, 15);
  pot.burn = 3; pot.burnDps = 0.01;
  both.chill(pot, 0.5, 5);
  both.events.length = 0;
  both.step(DT, [idle]);
  assert.ok(types(both).includes('kettle'));
  assert.ok(pot.maxHp - pot.hp >= TRICKS.kettle.damage);
  assert.equal(pot.burn, 0);
  pot.burn = 3; pot.burnDps = 0.01;
  both.events.length = 0;
  run(both, 1, [idle]);
  assert.ok(!types(both).includes('kettle'), 'not again so soon');
  const plain = quietGame({ upgrades: ['wildfire', 'frost'] });
  const dry = orcAt(plain, 'brute', 0, 15);
  dry.burn = 3; plain.chill(dry, 0.5, 5);
  run(plain, 0.5, [idle]);
  assert.ok(!types(plain).includes('kettle'));

  // Big Bang: a wider blast that throws the orcs back.
  const land = (upgrades) => {
    const game = quietGame({ upgrades });
    game.towers.push(tower('boom', 0, 12, { cd: 0 }));
    const mark = orcAt(game, 'brute', 0, 20);
    const edge = orcAt(game, 'grunt', DRAGONS.boom.splash[0] + ORCS.grunt.radius + 0.6, 20);
    run(game, 1.2, [idle]);
    return { hurt: edge.maxHp - edge.hp, pushed: Math.hypot(edge.kx, edge.kz) > 0.5 || edge.x > DRAGONS.boom.splash[0] + ORCS.grunt.radius + 0.7, mark };
  };
  const small = land(['boom', 'cluster']), big = land(['boom', 'cluster', 'bigbang']);
  assert.equal(small.hurt, 0);
  assert.ok(big.hurt > 0, 'the blast reaches farther');
  assert.ok(big.pushed && !small.pushed, 'and throws it back');

  // Rapid Fire: two lasers close together, then the usual wait.
  const lasers = (upgrades) => {
    const game = quietGame({ upgrades });
    game.towers.push(tower('cyborg', 0, 12, { cd: 0 }));
    const mark = orcAt(game, 'brute', 0, 18);
    mark.hp = mark.maxHp = 1e6;
    let n = 0;
    for (let i = 0; i < 60; i++) { game.step(DT, [idle]); n += game.events.filter((e) => e.type === 'laser').length; game.events.length = 0; }
    return n;
  };
  assert.equal(lasers(['boom', 'cyborg', 'overcharge']), 1);
  assert.equal(lasers(['boom', 'cyborg', 'overcharge', 'rapid']), 2);

  // Fire Hiccups: a baby's nip sets the orc alight.
  const nest = quietGame({ upgrades: ['mother', 'brood', 'hicfire'] });
  nest.towers.push(tower('mother', 0, 12, { cd: 0 }));
  const ankle = orcAt(nest, 'brute', 0, 16);
  ankle.hp = ankle.maxHp = 1e6;
  run(nest, 4, [idle]);
  assert.ok(ankle.burn > 0 && ankle.burnDps > 0);
});

test('upgrades for every dragon: sharp eyes, brave hearts, a fourth sidekick, and a third super dragon', () => {
  const far = quietGame({ upgrades: ['sharp'] }), near = quietGame();
  assert.ok(Math.abs(far.fx.dragonRange - near.fx.dragonRange * TRICKS.sharp.range) < 1e-9);
  const reach = DRAGONS.ember.range[0];
  for (const g of [far, near]) orcAt(g, 'brute', 0, 12 + reach + ORCS.brute.radius + 0.6);
  assert.ok(far.dragonTarget(0, 12, DRAGONS.ember, 0));
  assert.equal(near.dragonTarget(0, 12, DRAGONS.ember, 0), null);

  // Brave Hearts: the chief's roar scares nobody, and a hex wears off in half the time.
  const brave = quietGame({ upgrades: ['sharp', 'brave'] });
  brave.towers.push(tower('ember', 6, 0, { cd: 1e9 }));
  const chief = brave.spawnOrc({ type: 'chief', x: 12, z: 0 });
  chief.roarCd = 0;
  run(brave, 1, [idle]);
  assert.equal(brave.towers[0].scared, 0);
  chief.hp = 0;
  const mage = brave.spawnOrc({ type: 'mage', x: 14, z: 0 });
  mage.spell = 'hex';
  brave.castSpell(mage);
  assert.equal(brave.towers[0].hexed, MAGE.hexTime * TRICKS.brave.hex);

  // Dragon Whisperer: room for a fourth sidekick. Room for One More: a third super dragon.
  const game = quietGame({ upgrades: ['sharp', 'whisperer'] });
  assert.equal(game.petRoom(), SIDEKICK.perPlayer + 1);
  assert.equal(quietGame().petRoom(), SIDEKICK.perPlayer);
  assert.ok(SIDEKICK.slots.length >= game.petRoom(), 'there is a place for it to fly');
  const p = game.players[0];
  for (let i = 0; i < 3; i++) pet(game, 'ember', i);
  game.towers.push(tower('frost', 0, 12, { level: 1 }));
  game.bank = 500;
  p.x = 0; p.z = 12 + TOWER.reach; p.yaw = yawTo(0, -1);
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.sidekick, true);
  game.step(DT, [idle]);
  assert.equal(game.sidekicksOf(p), 4);
  // With four sidekicks, four fluffs in six are special, each a different throw.
  const kinds = [];
  for (let i = 0; i < PET_FLUFF.every; i++) { game.firePuff(p, null); kinds.push(game.puffs[game.puffs.length - 1].kind); }
  assert.equal(kinds.filter(Boolean).length, 4);
  assert.equal(quietGame({ upgrades: ['sharp', 'whisperer', 'flock'] }).superRoom(), SUPER.max + 1);
  assert.equal(quietGame().superRoom(), SUPER.max);
  assert.ok(new Set(SUPER.rings).size >= SUPER.max + 1, 'each super dragon has a circle of its own');
});

test('upgrades for the team and the unicorn: bouncy fluff, big finish, piggy bank, thunderclap, and mighty hiccups', () => {
  // Bouncy Fluff: the orc next to the one that was hit is hit too.
  const bounce = (upgrades) => {
    const game = quietGame({ upgrades });
    const p = game.players[0];
    p.x = 0; p.z = 12; p.yaw = yawTo(0, -1);
    const first = orcAt(game, 'brute', 0, 6), second = orcAt(game, 'brute', 3, 6);
    game.step(DT, [{ ...idle, fire: true }]);
    run(game, 0.5, [idle]);
    return { first: first.maxHp - first.hp, second: second.maxHp - second.hp, events: types(game) };
  };
  const flat = bounce(['heavy', 'sticky']), boing = bounce(['heavy', 'sticky', 'bouncy']);
  assert.ok(flat.first > 0 && flat.second === 0);
  assert.ok(Math.abs(boing.second - boing.first * TRICKS.bouncy.share) < 1e-9);
  assert.ok(boing.events.includes('bounce'));

  // Big Finish: the bunny's thump reaches an orc that it could not reach before.
  const thump = (upgrades) => {
    const game = quietGame({ players: [{ animal: 'bunny' }], upgrades });
    const p = game.players[0];
    p.x = 0; p.z = 12;
    const orc = orcAt(game, 'brute', POWERS.bunny.radius + ORCS.brute.radius + 0.8, 12, 0);
    orc.def = { ...orc.def, speed: 0 };
    game.step(DT, [{ ...idle, power: true }]);
    run(game, 2, [idle]);
    return orc.maxHp - orc.hp;
  };
  assert.equal(thump(['wind']), 0);
  assert.ok(thump(['wind', 'encore']) > 0);

  // Piggy Bank: a bean for every ten saved, up to a few, when a wave is cleared.
  const rich = quietGame({ upgrades: ['magnet', 'piggy'] });
  rich.bank = 57;
  rich.spawnQueue.length = 0;
  rich.events.length = 0;
  rich.step(DT, [idle]);
  const bonus = rich.events.find((e) => e.type === 'waveClear').bonus;
  assert.equal(rich.bank, 57 + bonus + Math.min(TRICKS.piggy.max, Math.floor((57 + bonus) / TRICKS.piggy.per)));
  assert.ok(types(rich).includes('interest'));

  // Thunderclap: the unicorn's lightning stuns.
  const storm = quietGame({ upgrades: ['horn', 'thunder'] });
  const zapped = orcAt(storm, 'brute', 0, 8, 0);
  storm.unicorn.zapCd = 0;
  storm.step(DT, [idle]);
  assert.ok(zapped.stun >= TRICKS.thunder.stun - DT);

  // Mighty Hiccups: at last, the hiccups do something.
  const hic = quietGame({ upgrades: ['hide', 'hiccups'] });
  const close = orcAt(hic, 'brute', 0, 4, 0), away = orcAt(hic, 'brute', 0, 20, 0);
  hic.unicorn.hicCd = 0;
  hic.events.length = 0;
  hic.step(DT, [idle]);
  const blast = hic.events.find((e) => e.type === 'hicBlast');
  assert.ok(blast && blast.count === 1);
  assert.ok(close.hp < close.maxHp && close.stun > 0 && close.kz > 0, 'knocked back, away from the unicorn');
  assert.equal(away.hp, away.maxHp);
});

// ------------------------------------------------- aiming from a dragon's back

test('a rider aims at a spot on the ground, and aim help takes the orc nearest to it', () => {
  const { game, sup, p } = superGame();
  const A = SUPER.ride.aim;
  mountUp(game, p);
  run(game, 3, [idle]);
  for (const h of sup.heads) h.cd = 1e9; // the heads hold their fire
  p.yaw = yawTo(0, -1);
  const spot = game.rideSpot(p);
  assert.ok(Math.abs(spot.x - p.x) < 1e-9 && Math.abs(spot.z - (p.z - A.ahead)) < 1e-9, 'the spot is out in front');
  // On foot, aim help wants an orc nearly dead ahead. From up here, it finds one well off to the side.
  const side = orcAt(game, 'grunt', spot.x + A.radius - 1.5, spot.z);
  side.hp = side.maxHp = 1000;
  assert.ok(Math.abs(wrapAngle(yawTo(side.x - p.x, side.z - p.z) - p.yaw)) > PUFF.aimCone * 2);
  game.step(DT, [idle]);
  assert.equal(p.aimTarget, side);
  // An orc nearer the spot takes its place, and one too far from the spot is left alone.
  const near = orcAt(game, 'grunt', spot.x - 1, spot.z + 1);
  near.hp = near.maxHp = 1000;
  const far = orcAt(game, 'grunt', spot.x, spot.z - A.radius - 3);
  game.step(DT, [idle]);
  assert.equal(p.aimTarget, near);
  near.hp = 0; side.hp = 0;
  game.orcs = game.orcs.filter((o) => o.hp > 0);
  game.step(DT, [idle]);
  assert.equal(p.aimTarget, null, 'too far from the spot');
  assert.equal(far.hp, far.maxHp);
});

test('fluff from a dragon comes down on what the rider aims at, over the heads of orcs in between', () => {
  const { game, sup, p } = superGame();
  mountUp(game, p);
  run(game, 3, [idle]);
  for (const h of sup.heads) h.cd = 1e9;
  p.yaw = yawTo(0, -1);
  const spot = game.rideSpot(p);
  // With no orc about, the fluff lands on the spot.
  game.events.length = 0;
  game.step(DT, [{ ...idle, fire: true }]);
  run(game, 1, [idle]);
  const miss = game.events.find((e) => e.type === 'puffMiss');
  assert.ok(miss && Math.hypot(miss.x - spot.x, miss.z - spot.z) < 1.2, 'it lands where the rider was looking');
  // An orc under the flight of the fluff is not hit. The one aimed at is.
  const mark = orcAt(game, 'grunt', spot.x, spot.z);
  const under = orcAt(game, 'grunt', p.x, p.z - 3);
  mark.hp = mark.maxHp = 1000; under.hp = under.maxHp = 1000;
  mark.stun = 1e9; under.stun = 1e9;
  run(game, 1.5, [{ ...idle, fire: true }]);
  assert.equal(p.aimTarget, mark);
  assert.ok(mark.hp < 1000, 'the orc aimed at is hit');
  assert.equal(under.hp, 1000, 'the fluff went over this one');
});

// ---------------------------------------------------------------- team help

test('a friend who stands close opens a bear trap sooner, and a bear cub opens it at once', () => {
  const T = ENGINEER.trap;
  const caught = (friend) => {
    const game = calm({ players: [{ animal: 'bunny' }, { animal: friend }] });
    const [a, b] = game.players;
    a.x = 0; a.z = 10;
    b.x = 20; b.z = 20;
    game.traps.push({ id: game.nextId++, x: 0, z: 10, age: 1, held: null, hold: 0 });
    game.step(DT, [idle, idle]);
    assert.ok(a.trapped > 0);
    return { game, a, b };
  };
  // Alone, it holds for its full time.
  const alone = caught('kitten');
  run(alone.game, T.hold * 0.5, [idle, idle]);
  assert.ok(alone.a.trapped > 0);
  // With a friend beside it, it opens several times as fast, and the friend gets the thanks.
  const helped = caught('kitten');
  helped.b.x = 1; helped.b.z = 10;
  helped.game.events.length = 0;
  run(helped.game, T.hold / TEAM.trap.speed + 0.1, [idle, idle]);
  assert.equal(helped.a.trapped, 0);
  assert.equal(helped.b.stats.helps, 1);
  const free = helped.game.events.find((e) => e.type === 'trapFree');
  assert.ok(free && free.helper === 1);
  // A friend who is in a trap too is no help.
  const both = caught('kitten');
  both.b.x = 1; both.b.z = 10; both.b.trapped = 99;
  run(both.game, T.hold * 0.5, [idle, idle]);
  assert.ok(both.a.trapped > 0);
  // A bear cub has it open at once.
  const bear = caught('bear');
  bear.b.x = 1; bear.b.z = 10;
  bear.game.step(DT, [idle, idle]);
  assert.equal(bear.a.trapped, 0);
  assert.equal(bear.b.stats.helps, 1);
});

test('fluff thrown at a friend gives a hurt one health back, and gets a dizzy one up sooner', () => {
  const game = calm({ players: [{}, {}] });
  const [a, b] = game.players;
  a.x = 0; a.z = 10; a.yaw = yawTo(0, -1);
  b.x = 0; b.z = 4;
  // A friend who is fine is not aimed at, and fluff goes straight past.
  game.step(DT, [idle, idle]);
  assert.equal(a.aimFriend, null);
  // A hurt friend is, when there is no orc to aim at.
  b.hp = 20; b.sinceHurt = 0;
  game.step(DT, [idle, idle]);
  assert.equal(a.aimFriend, b);
  game.events.length = 0;
  game.step(DT, [{ ...idle, fire: true }, idle]);
  run(game, 0.4, [idle, idle]);
  assert.ok(Math.abs(b.hp - (20 + TEAM.fluff.heal)) < 1e-9);
  assert.ok(types(game).includes('friendFluff'));
  // An orc comes first.
  const grunt = orcAt(game, 'grunt', 0, 6);
  grunt.stun = 1e9;
  game.step(DT, [idle, idle]);
  assert.equal(a.aimTarget, grunt);
  assert.equal(a.aimFriend, null);
  grunt.hp = 0;
  game.orcs.length = 0;
  // A dizzy friend gets up sooner, from all the way over there, and the thrower gets the thanks.
  game.hurtPlayer(b, 999, { x: b.x, z: b.z - 1 });
  b.x = 0; b.z = 4; b.kx = 0; b.kz = 0;
  assert.ok(b.dizzy > 0);
  run(game, 3, [{ ...idle, fire: true }, idle]);
  assert.equal(b.dizzy, 0, 'up well before the dizziness would have worn off');
  assert.equal(a.stats.helps, 1);
  // Fluff does nothing for the one who throws it, or for anyone when thrown at an orc.
  assert.equal(game.needsFluff(a), false);
});

test('team fluff: two animals on one orc hit harder than one animal twice', () => {
  const C = TEAM.combo;
  const hitBy = (owners, gap = 0.1) => {
    const game = calm({ players: [{}, {}] });
    const grunt = orcAt(game, 'grunt', 0, 20);
    grunt.hp = grunt.maxHp = 1000;
    grunt.stun = 1e9;
    for (const owner of owners) {
      game.puffs.push({ id: game.nextId++, owner, x: 0, z: 22, y: 0.8, vx: 0, vz: -PUFF.speed, vy: 0, life: 1, kind: null, pet: 0, seen: null, sky: false, pal: -1 });
      run(game, gap, [idle, idle]);
    }
    return { harm: 1000 - grunt.hp, events: types(game) };
  };
  const solo = hitBy([0, 0]);
  assert.ok(Math.abs(solo.harm - PUFF.damage * 2) < 1e-9);
  assert.ok(!solo.events.includes('teamFluff'));
  const team = hitBy([0, 1]);
  assert.ok(Math.abs(team.harm - PUFF.damage * (1 + C.damage)) < 1e-9);
  assert.ok(team.events.includes('teamFluff'));
  // Too long after the first fluff, the second is only a fluff.
  const late = hitBy([0, 1], C.window + 0.3);
  assert.ok(Math.abs(late.harm - PUFF.damage * 2) < 1e-9);
});

// ------------------------------------------------------------ growth stages

test('a dragon on a roost has three stages, one for each level, and each has a name and a look', () => {
  assert.equal(STAGES.length, 3);
  for (const d of Object.values(DRAGONS)) assert.equal(d.cost.length, STAGES.length);
  for (const s of STAGES) assert.ok(s.name && s.looks);
  assert.equal(new Set(STAGES.map((s) => s.name)).size, STAGES.length);
});

// ------------------------------------------------------------------ balance

test('orcs get tougher wave by wave, faster in the second half, and tougher still for a team', () => {
  assert.equal(WAVE_HP.each.length, WAVES.length);
  assert.equal(WAVE_HP.team.length, WAVES.length);
  for (let w = 1; w < WAVES.length; w++) {
    assert.ok(WAVE_HP.each[w] > WAVE_HP.each[w - 1], 'every wave is tougher than the last');
    assert.ok(WAVE_HP.team[w] >= WAVE_HP.team[w - 1]);
  }
  const early = WAVE_HP.each[4] - WAVE_HP.each[3], late = WAVE_HP.each[8] - WAVE_HP.each[7];
  assert.ok(late > early, 'the steps get bigger');
  const grunt = (players, wave) => {
    const game = openGame({ players: Array.from({ length: players }, () => ({})), seed: 1 });
    game.wave = wave;
    return game.spawnOrc({ type: 'grunt', x: 0, z: 20 }).maxHp;
  };
  const last = WAVES.length - 1;
  assert.equal(grunt(1, 0), grunt(4, 0), 'a team is not picked on to begin with');
  assert.ok(grunt(1, last) > grunt(1, 0) * 2);
  assert.ok(grunt(2, last) > grunt(1, last));
  assert.ok(grunt(4, last) > grunt(2, last));
  assert.ok(grunt(4, last) - grunt(2, last) < 2 * (grunt(2, last) - grunt(1, last)), 'each extra player adds less than the one before');
});

test('bots can be told how to play: which dragons, how far to grow them, and whether to merge', () => {
  const play = (bot) => runBots(new Game({ players: [{}, {}], seed: 7 }), { maxSeconds: 200, bot });
  const usual = play({});
  assert.ok(usual.towers.some((t) => t.level > 0) || usual.sidekicks.length > 0, 'the usual bots grow their dragons');
  const small = play({ grow: 0 });
  assert.ok(small.towers.length > 0 && small.towers.every((t) => t.level === 0) && small.sidekicks.length === 0, 'these never do');
  const embers = play({ order: ['ember'] });
  assert.ok(embers.towers.every((t) => t.type === 'ember'));
});

// ---------------------------------------------------------- inside the keep

test('the maze inside the keep has a way to every cell, a locked throne room, and walls all round', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const M = new Maze(makeRng(seed));
    const N = M.n;
    assert.ok(N >= 9 && N % 2 === 1, 'it is a big maze, with a middle');
    const from = M.flow(M.start.i, M.start.j);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      assert.equal(from[j][i] === Infinity, M.inThrone(i, j), `seed ${seed}: every cell but the throne room can be walked to`);
    }
    // No way off the edge.
    for (let k = 0; k < N; k++) {
      assert.ok(!M.way(0, k, -1, 0) && !M.way(N - 1, k, 1, 0) && !M.way(k, 0, 0, -1) && !M.way(k, N - 1, 0, 1));
    }
    // The door opens the throne room, and nothing else does.
    M.door.open = true;
    const open = M.flow(M.start.i, M.start.j);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) assert.ok(open[j][i] !== Infinity);
    // The next step on the way somewhere is always one cell nearer.
    const next = M.step(open, M.throne.i0, 0);
    assert.ok(next && open[next.j][next.i] === open[0][M.throne.i0] - 1);
  }
});

// A game inside the keep, with the orcs taken out of it, for tests that have something else in mind.
// A keep with nobody in it, and none of the things the orcs leave about: see `furnish`.
const emptyKeep = (opts = {}) => {
  const game = new Game({ players: [{}], seed: 4, mode: 'delve', ...opts });
  game.orcs.length = 0;
  game.forts.length = 0;
  game.traps.length = 0;
  game.spikes.length = 0;
  game.powerups.length = 0;
  game.fountains.length = 0;
  game.obstacles.length = 0;
  game.drops = 0;
  return game;
};

test('the room behind an animal in the keep is measured smoothly, for the camera that follows it', () => {
  const game = emptyKeep();
  // One stone wall, four steps north, and a low one to the south that anybody can see over.
  game.walls = [
    { kind: 'stone', r: 0.5, h: 6, ax: -5, az: -4, bx: 5, bz: -4 },
    { kind: 'wall', r: WALL.radius, h: WALL.height, ax: -5, az: 4, bx: 5, bz: 4 },
  ];
  assert.ok(Math.abs(game.roomTo(0, 0, 0, -1, 10) - 3.5) < 0.01, 'up to the face of the wall');
  assert.equal(game.roomTo(0, 0, 0, 1, 10), 10, 'a low wall is no wall');
  assert.equal(game.roomTo(0, 0, 0, -1, 3), 3, 'no farther than was asked');
  assert.equal(game.roomTo(0, 0, 1, 0, 10), 10);
  // Swing the line round a little at a time. The room changes a little at a time too: no steps.
  let last = game.roomTo(0, 0, 0, -1, 4.1), most = 0;
  for (let a = 0; a < 0.7; a += 0.01) {
    const room = game.roomTo(0, 0, Math.sin(a), -Math.cos(a), 4.1);
    assert.ok(!game.fenceBetween(0, 0, Math.sin(a) * (room - 0.01), -Math.cos(a) * (room - 0.01)));
    most = Math.max(most, Math.abs(room - last));
    last = room;
  }
  assert.ok(most < 0.05, `the biggest step was ${most}`);
});

test('the camera behind an animal in the keep glides in front of a wall, and is never on the far side of one', () => {
  const game = emptyKeep();
  const p = game.players[0];
  const C = CAMERA;
  // In the open it sits all the way back.
  game.walls = [];
  p.x = 0; p.z = 0; p.yaw = 0; // facing north, so the camera is to the south
  assert.ok(Math.abs(game.followRoom(p, null, DT) - C.back) < 1e-9);
  // A wall close behind, and it is in front of the wall from the very first frame.
  game.walls = [{ kind: 'stone', r: 0.5, h: 6, ax: -9, az: 2.5, bx: 9, bz: 2.5 }];
  const tight = game.followRoom(p, null, DT);
  assert.ok(Math.abs(tight - (2 - C.gap)) < 0.02, `${tight}`);
  assert.ok(game.followRoom(p, C.back, DT) <= tight + 0.02, 'it does not take its time about a wall right behind');
  // The wall goes away. The camera eases back out: not all at once, but it gets there.
  game.walls = [];
  let back = tight;
  const first = game.followRoom(p, back, DT);
  assert.ok(first > back && first - back < 0.3);
  for (let i = 0; i < 60 * 3; i++) back = game.followRoom(p, back, DT);
  assert.ok(Math.abs(back - C.back) < 0.01);

  // Turn on the spot in a real passage, and walk a real keep. The camera is never past a
  // wall, and it never leaps: the old one, which went by steps, hopped in one frame in ten
  // while its animal turned, and now and then by a yard or two at once.
  for (const seed of [4, 5, 6]) {
    const keep = emptyKeep({ seed });
    const q = keep.players[0];
    let cam = null, hops = 0, frames = 0;
    for (let i = 0; i < 60 * 12; i++) {
      keep.step(DT, [{ ...idle, turn: 1, move: i > 60 * 6 ? 1 : 0 }]);
      const next = keep.followRoom(q, cam, DT);
      assert.ok(next >= C.near - 1e-9 && next <= C.back + 1e-9);
      assert.ok(!keep.fenceBetween(q.x, q.z, q.x + Math.sin(q.yaw) * next, q.z + Math.cos(q.yaw) * next), 'not through a wall');
      if (cam != null) assert.ok(Math.abs(next - cam) < 0.6, `it leapt ${Math.abs(next - cam)}, seed ${seed}`);
      if (cam != null && Math.abs(next - cam) > 0.3) hops++;
      cam = next;
      frames++;
    }
    assert.ok(hops <= frames * 0.01, `${hops} hops in ${frames} frames, seed ${seed}`);
  }
});

test('inside the keep: stone walls, the unicorn at the way in, orcs that sleep, chests, and a captain with the key', () => {
  const game = new Game({ players: [{}, {}], seed: 4, mode: 'delve' });
  assert.equal(game.delve, true);
  assert.equal(game.phase, 'wave');
  assert.deepEqual(game.maze.cellOf(game.unicorn.x, game.unicorn.z), game.maze.start, 'the unicorn comes in with the team');
  assert.ok(game.walls.length > 10 && game.walls.every((w) => w.kind === 'stone' || w.kind === 'door'));
  assert.equal(game.walls.filter((w) => w.kind === 'door').length, 1);
  assert.ok(game.obstacles.every((o) => o.kind === 'fountain'), 'nothing from the clearing is in here');
  assert.equal(game.chests.length, DELVE.chests);
  // The world in here is as big as it has to be to hold the maze: bigger than the clearing.
  assert.ok(game.arena.radius > ARENA.radius && game.arena.radius >= game.maze.half * Math.SQRT2);
  for (const w of game.walls) assert.ok(Math.hypot(w.ax, w.az) <= game.arena.radius && Math.hypot(w.bx, w.bz) <= game.arena.radius);
  assert.ok(game.orcs.length > 20 && game.orcs.every((o) => o.asleep));
  assert.equal(game.orcs.filter((o) => o.hasKey).length, 1);
  assert.equal(game.orcs.filter((o) => o.def.boss).length, 1);
  const chief = game.orcs.find((o) => o.def.boss);
  const c = game.maze.cellOf(chief.x, chief.z);
  assert.ok(game.maze.inThrone(c.i, c.j), 'the chief is in the throne room');
  // Everybody starts in the first cell, and nothing is awake near them.
  for (const p of game.players) assert.deepEqual(game.maze.cellOf(p.x, p.z), game.maze.start);
  run(game, 3, [idle, idle]);
  assert.ok(game.orcs.every((o) => o.asleep), 'nobody has seen them yet');
  assert.equal(game.unicorn.hp, game.unicorn.maxHp);
  // The deeper in, the tougher.
  const grunts = game.orcs.filter((o) => o.type === 'grunt');
  assert.ok(Math.max(...grunts.map((o) => o.maxHp)) > Math.min(...grunts.map((o) => o.maxHp)));
});

test('an orc inside the keep wakes when it sees an animal, shouts, and comes through the maze after it', () => {
  const game = emptyKeep();
  const M = game.maze, p = game.players[0];
  p.invuln = 1e9;
  game.unicorn.zapCd = 1e9; game.unicorn.ramCd = 1e9;
  // One orc in plain sight down the passage, one beside it, and one round a corner, far away.
  const start = M.center(M.start.i, M.start.j);
  const far = M.center(0, 0);
  const seen = game.spawnOrc({ type: 'grunt', x: start.x, z: start.z - M.size - 1 });
  const hears = game.spawnOrc({ type: 'grunt', x: start.x + 1.5, z: start.z - M.size - 2 });
  const away = game.spawnOrc({ type: 'grunt', x: far.x, z: far.z });
  for (const o of [seen, hears, away]) o.asleep = true;
  // Is there a clear line to the first? The maze is different every time, so make one.
  game.walls = game.walls.filter((w) => !(w.az === w.bz && Math.abs(w.az - (start.z - M.size / 2)) < 0.1 && w.ax <= start.x && w.bx >= start.x));
  game.maze.setWay(M.start.i, M.start.j, 0, -1, true);
  game.events.length = 0;
  run(game, 0.5, [idle]);
  assert.equal(seen.asleep, false);
  assert.equal(hears.asleep, false, 'it heard the shout');
  assert.equal(away.asleep, true);
  assert.ok(types(game).includes('alarm'));
  const d0 = Math.hypot(seen.x - p.x, seen.z - p.z);
  run(game, 2, [idle]);
  assert.ok(Math.hypot(seen.x - p.x, seen.z - p.z) < d0 - 2, 'and it is on its way');
  // Fluff wakes one that is asleep, wherever it is.
  game.damageOrc(away, 1, 0);
  assert.equal(away.asleep, false);
  // It finds its way through the maze to the animal, and does not walk through walls to do it.
  // (To the animal or to the unicorn beside it, whichever this orc is after. The unicorn holds its fire.)
  const u = game.unicorn;
  u.zapCd = 1e9; u.ramCd = 1e9;
  let nearest = Infinity;
  for (let i = 0; i < 60 * 40; i++) {
    game.step(DT, [idle]);
    nearest = Math.min(nearest, Math.hypot(away.x - p.x, away.z - p.z), Math.hypot(away.x - u.x, away.z - u.z) - UNICORN.radius);
    assert.ok(game.walls.every((w) => wallDist(w, away.x, away.z) > w.r - 0.05), 'never inside a wall');
  }
  assert.ok(nearest < 2.5, 'it got there');
});

test('inside the keep: chests give upgrades, the key opens the throne room, and the chief\'s fall wins', () => {
  const game = emptyKeep({ players: [{}, {}] });
  const M = game.maze, [p, q] = game.players;
  // A chest.
  const chest = game.chests[0];
  const bank = game.bank;
  p.x = chest.x + 0.5; p.z = chest.z;
  game.events.length = 0;
  game.step(DT, [idle, idle]);
  assert.equal(chest.open, true);
  assert.equal(game.bank, bank + DELVE.chestBeans);
  assert.ok(game.choice, 'and the team picks an upgrade');
  game.resolveChoice();
  // The key. The captain who has it drops it where he falls.
  const captain = game.spawnOrc({ type: 'captain', x: p.x + 3, z: p.z });
  captain.hasKey = true;
  assert.equal(game.delveGoal(), 'key');
  game.damageOrc(captain, 1e6, 0);
  assert.ok(game.key && !game.key.held);
  p.x = game.key.x; p.z = game.key.z;
  game.step(DT, [idle, idle]);
  assert.equal(game.key.held, true);
  assert.equal(game.delveGoal(), 'door');
  // The door. It stays shut for an animal without the key, and the throne room cannot be got into.
  const door = game.doorSpot();
  assert.equal(M.door.open, false);
  assert.ok(game.walls.some((w) => w.kind === 'door'));
  q.x = door.x; q.z = door.z + 2;
  const version = game.wallsVersion;
  game.step(DT, [idle, idle]);
  assert.equal(M.door.open, true, 'the key is the team\'s: anybody can open the door');
  assert.ok(!game.walls.some((w) => w.kind === 'door'));
  assert.ok(game.wallsVersion > version);
  assert.equal(game.delveGoal(), 'chief');
  // The chief.
  const chief = game.spawnOrc({ type: 'chief', x: door.x, z: door.z - 5 });
  game.damageOrc(chief, 1e6, 0);
  assert.equal(game.phase, 'won');
});

test('inside the keep the unicorn follows the team through the maze, hangs back from a fight, and the orcs go for it', () => {
  const game = emptyKeep();
  const M = game.maze, p = game.players[0], u = game.unicorn;
  p.invuln = 1e9;
  // Walk the animal a long way off. The unicorn comes after it, round the walls, and stops a little short.
  const far = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ i, j: M.n - 1 })).concat([{ i: 0, j: 0 }, { i: 6, j: 3 }]).find((c) => M.flow(M.start.i, M.start.j)[c.j][c.i] >= 4);
  const at = M.center(far.i, far.j);
  p.x = at.x; p.z = at.z;
  const start = { x: u.x, z: u.z };
  for (let i = 0; i < 60 * 40; i++) {
    game.step(DT, [idle]);
    assert.ok(game.walls.every((w) => wallDist(w, u.x, u.z) > w.r + UNICORN.radius - 0.1), 'it does not walk through walls');
  }
  assert.ok(Math.hypot(u.x - start.x, u.z - start.z) > 5, 'it left the way in');
  const gap = Math.hypot(u.x - p.x, u.z - p.z);
  assert.ok(gap < DELVE.unicorn.follow + 0.6 && gap > DELVE.unicorn.follow - 1.5, 'and it is beside the animal now, not on top of it');
  assert.deepEqual(game.home, { x: u.x, z: u.z }, 'where the unicorn stands is where the orcs are headed');
  // An animal can squeeze past it in a passage.
  p.x = u.x + 0.3; p.z = u.z;
  game.step(DT, [idle]);
  assert.ok(Math.hypot(u.x - p.x, u.z - p.z) < 1);
  // An orc that is after the bean goes for the unicorn, and its club does less than it would outside.
  const brute = game.spawnOrc({ type: 'brute', x: u.x + 2.6, z: u.z });
  brute.asleep = false;
  const hp = u.hp;
  u.zapCd = 1e9; u.ramCd = 1e9;
  const spot = { x: u.x, z: u.z };
  p.x = at.x; p.z = at.z; // the animal walks off again, but the unicorn stays put while there is an orc about
  run(game, 4, [idle]);
  assert.ok(Math.hypot(u.x - spot.x, u.z - spot.z) < 0.6, 'it does not walk towards trouble, or away with its back turned');
  assert.ok(u.hp < hp, 'the brute got to it');
  const one = ORCS.brute.hit * DELVE.unicorn.hide;
  assert.ok((hp - u.hp) / one >= 1 && (hp - u.hp) / one <= 4.01, 'and each blow did a share of the usual harm');
  // With no orc awake, it gets its health back.
  game.orcs.length = 0;
  const low = u.hp;
  run(game, 3, [idle]);
  assert.ok(u.hp > low);
  // And if its health runs out, the game is lost, as anywhere.
  u.hp = 0.001;
  const grunt = game.spawnOrc({ type: 'grunt', x: u.x + 1.9, z: u.z });
  grunt.asleep = false; grunt.id = 1000; // one of the half that go for the bean
  run(game, 4, [idle]);
  assert.equal(game.phase, 'lost');
});

test('dragons and aim help do not reach through the walls of the keep', () => {
  const game = emptyKeep();
  const M = game.maze, p = game.players[0];
  const a = M.center(0, 3), b = M.center(1, 3);
  M.setWay(0, 3, 1, 0, false);
  game.rebuildWalls();
  const orc = game.spawnOrc({ type: 'grunt', x: b.x, z: b.z });
  orc.asleep = true;
  p.x = a.x; p.z = a.z; p.yaw = yawTo(b.x - a.x, 0);
  game.step(DT, [idle]);
  assert.equal(p.aimTarget, null, 'there is a wall in the way');
  assert.equal(game.dragonTarget(a.x, a.z, DRAGONS.ember, 2), null);
  run(game, 1, [{ ...idle, fire: true }]);
  assert.equal(orc.hp, orc.maxHp, 'and fluff stops at it');
  assert.equal(orc.asleep, true);
  M.setWay(0, 3, 1, 0, true);
  game.rebuildWalls();
  game.step(DT, [idle]);
  assert.equal(p.aimTarget, orc);
  assert.equal(game.dragonTarget(a.x, a.z, DRAGONS.ember, 2), orc);
});

test('inside the keep a super dragon walks behind its maker, knocks a hole in a wall when asked, and can be ridden along the floor', () => {
  const game = emptyKeep();
  const M = game.maze, p = game.players[0];
  ['ember', 'frost', 'boom'].forEach((type, i) => pet(game, type, i));
  const sup = game.mergePets(p);
  assert.ok(sup);
  run(game, 4, [idle]);
  assert.ok(sup.y < 3, 'it does not fly in here');
  assert.ok(Math.hypot(sup.x - p.x, sup.z - p.z) < Math.hypot(DELVE.super.behind, DELVE.super.side) + 1, 'it stays close');
  assert.ok(game.buildList(p).includes('bash') && game.buildList(p).includes('ride'));
  // Face a wall with a cell behind it.
  const at = M.center(1, 4);
  M.setWay(1, 4, 1, 0, false);
  game.rebuildWalls();
  p.x = at.x + 1; p.z = at.z; p.yaw = yawTo(1, 0);
  p.pick = 'bash';
  game.step(DT, [idle]);
  assert.equal(p.preview.mode, 'bash');
  assert.equal(p.preview.ok, true);
  game.events.length = 0;
  game.step(DT, [{ ...idle, build: true }]);
  game.step(DT, [idle]);
  assert.ok(types(game).includes('bash'));
  assert.equal(M.way(1, 4, 1, 0), true, 'there is a way through now');
  // And then it needs a rest.
  game.step(DT, [idle]);
  assert.equal(p.preview.ok, false);
  // The outside wall, and the throne room, are not for bashing.
  sup.bashCd = 0;
  const edge = M.center(0, 4);
  p.x = edge.x - 1; p.z = edge.z; p.yaw = yawTo(-1, 0);
  game.step(DT, [idle]);
  assert.equal(p.preview.reason, 'outside');
  const by = M.center(M.throne.i0 - 1, 0);
  M.setWay(M.throne.i0 - 1, 0, 1, 0, false);
  p.x = by.x + 1; p.z = by.z; p.yaw = yawTo(1, 0);
  game.step(DT, [idle]);
  assert.equal(p.preview.reason, 'throne');

  // Riding. It trots over, and carries its rider along the floor: no higher than the walls,
  // round them and not through them, and low enough for a club to reach.
  const home = M.center(3, 4);
  p.x = home.x; p.z = home.z; p.yaw = yawTo(0, -1);
  mountUp(game, p);
  assert.equal(p.riding, sup.id);
  run(game, 1, [idle]);
  assert.ok(p.y > 1.5 && p.y < DELVE.wall.height - 1, 'on its back, under the roof');
  for (let i = 0; i < 60 * 6; i++) {
    game.step(DT, [{ ...idle, move: 1, turn: i % 120 < 30 ? 1 : 0 }]);
    assert.ok(game.walls.every((w) => wallDist(w, p.x, p.z) > w.r + DELVE.super.girth - 0.05), 'it goes round the walls');
  }
  const orc = game.spawnOrc({ type: 'grunt', x: p.x + 0.6, z: p.z });
  const hp = p.hp;
  p.invuln = 0;
  run(game, 1.5, [idle]);
  assert.ok(p.hp < hp, 'a club reaches the rider in here');
  game.orcs.length = 0;
  // From the saddle, the build button bashes the wall ahead.
  sup.bashCd = 0;
  const cell = M.center(1, 4);
  M.setWay(1, 4, -1, 0, false);
  game.rebuildWalls();
  p.x = cell.x - 1; p.z = cell.z; p.yaw = yawTo(-1, 0); p.vx = 0; p.vz = 0;
  game.events.length = 0;
  game.step(DT, [{ ...idle, build: true }]);
  game.step(DT, [idle]);
  assert.ok(types(game).includes('bash'));
  assert.equal(M.way(1, 4, -1, 0), true);
  // Jump hops off.
  game.step(DT, [{ ...idle, jump: true }]);
  assert.equal(p.riding, null);
});

test('bots can find their way through a gentle keep and take the bean', () => {
  const game = runBots(new Game({ players: [{}, {}], difficulty: 'easy', seed: 5, mode: 'delve' }), { maxSeconds: 900 });
  assert.equal(game.phase, 'won');
  assert.equal(game.maze.door.open, true);
  assert.ok(game.chests.some((c) => c.open));
});

// ------------------------------------------------------------ powerups

test('powerups lie about, an animal that walks over one picks it up, and each kind does its own thing', () => {
  const game = calm();
  const p = game.players[0];
  p.x = 0; p.z = 10; p.yaw = 0;
  const K = POWERUPS.kinds;
  assert.deepEqual(POWERUP_ORDER.slice().sort(), ['bubble', 'cake', 'mega', 'storm', 'zoom']);
  // Zoomies: half again as fast.
  run(game, 1, [{ ...idle, move: 1 }]);
  const plain = p.speedNow;
  game.dropPowerup(p.x, p.z, 'zoom');
  game.events.length = 0;
  run(game, 0.5, [{ ...idle, move: 1 }]);
  assert.equal(game.powerups.length, 0, 'it was picked up');
  assert.ok(types(game).includes('powerup'));
  assert.ok(Math.abs(p.speedNow / plain - K.zoom.speed) < 0.05);
  assert.equal(p.stats.powerups, 1);
  run(game, K.zoom.time, [{ ...idle, turn: 1 }]);
  assert.equal(p.boost.zoom, 0, 'and it wears off');
  // Fluff Storm: twice the fluff. Mega Fluff: three times the harm.
  const count = (seconds) => { const from = p.thrown; run(game, seconds, [{ ...idle, fire: true }]); return p.thrown - from; };
  const slow = count(2);
  game.takePowerup(p, 'storm');
  assert.ok(Math.abs(count(2) / slow - 2) < 0.2);
  p.boost.storm = 0;
  game.takePowerup(p, 'mega');
  p.yaw = 0; p.x = 0; p.z = 10;
  const orc = orcAt(game, 'brute', 0, 4);
  game.puffs.length = 0;
  run(game, 0.3, [{ ...idle, fire: true }]);
  run(game, 0.4, [idle]);
  const hits = Math.round((orc.maxHp - orc.hp) / (PUFF.damage * K.mega.damage));
  assert.ok(hits >= 1 && Math.abs((orc.maxHp - orc.hp) - hits * PUFF.damage * K.mega.damage) < 1e-6, 'every fluff hit three times as hard');
  // A bubble soaks up three knocks, and then it bursts.
  game.takePowerup(p, 'bubble');
  const hp = p.hp;
  for (let i = 0; i < K.bubble.hits; i++) game.hurtPlayer(p, 10, { x: 0, z: 0 });
  assert.equal(p.hp, hp);
  assert.equal(p.bubble, 0);
  game.hurtPlayer(p, 10, { x: 0, z: 0 });
  assert.equal(p.hp, hp - 10);
  // Carrot cake: all your health back, and a bite for the unicorn.
  game.unicorn.hp = 50;
  game.takePowerup(p, 'cake');
  assert.equal(p.hp, p.maxHp);
  assert.equal(game.unicorn.hp, 50 + K.cake.unicorn);
});

test('powerups turn up by themselves while there are orcs about, orcs drop them, and one that is left fades away', () => {
  const game = calm();
  game.players[0].x = -30; game.players[0].z = -10;
  assert.equal(game.powerups.length, 0);
  game.powerT = 0.1;
  run(game, 0.5, [idle]);
  assert.equal(game.powerups.length, 1);
  const u = game.powerups[0];
  const d = Math.hypot(u.x - game.home.x, u.z - game.home.z);
  assert.ok(d >= POWERUPS.ring[0] - 0.01 && d <= POWERUPS.ring[1] + 0.01);
  game.powerT = 1e9;
  run(game, POWERUPS.life + 1, [idle]);
  assert.equal(game.powerups.length, 0, 'nobody came for it');
  // A giant always drops one. A bat never does.
  game.drops = 1;
  assert.equal(POWERUPS.drop.giant, 1);
  const giant = orcAt(game, 'giant', 5, 20);
  game.damageOrc(giant, 1e9, 0);
  assert.equal(game.powerups.length, 1);
  for (let i = 0; i < 40; i++) game.damageOrc(game.spawnOrc({ type: 'bat', x: 8, z: 20 }), 1e9, 0);
  assert.equal(game.powerups.length, 1);
  // Never more than a few at once, by themselves.
  const busy = calm();
  busy.players[0].x = -30;
  for (let i = 0; i < 12; i++) { busy.powerT = 0; busy.step(DT, [idle]); }
  assert.equal(busy.powerups.length, POWERUPS.max);
  // No two games with different seeds are the same, but one seed is.
  const kinds = (seed) => { const g = new Game({ players: [{}], seed }); return Array.from({ length: 8 }, () => g.dropPowerup(0, 0).kind).join(); };
  assert.equal(kinds(3), kinds(3));
});

// ------------------------------------------------------------ new orcs

test('a demolition orc runs at a dragon, lights its fuse, and the bang leaves the dragon seeing stars', () => {
  const game = calm();
  const p = game.players[0];
  p.x = -30; p.z = 0;
  const roost = tower('ember', 12, 0, { cd: 1e9 }); // a dragon that is not shooting just now
  game.towers.push(roost);
  const orc = orcAt(game, 'sapper', 12 + SAPPER.seek - 3, 0, 0);
  assert.ok(ORCS.sapper.bombs);
  game.events.length = 0;
  let fused = false;
  for (let i = 0; i < 60 * 10 && orc.hp > 0; i++) {
    game.step(DT, [idle]);
    if (orc.fuse > 0) fused = true;
  }
  assert.ok(fused, 'it lit the fuse when it got there');
  assert.ok(types(game).includes('fuse') && types(game).includes('kaboom'));
  assert.equal(game.orcs.includes(orc), false, 'and went up with its barrel');
  assert.ok(roost.dazed > SAPPER.daze - 1);
  roost.cd = 0;
  const orcNear = orcAt(game, 'grunt', 14, 0);
  const shots = game.shots.length;
  run(game, 1.5, [idle]);
  assert.equal(game.shots.length, shots, 'a dazed dragon does nothing');
  assert.equal(orcNear.hp, orcNear.maxHp);
  run(game, SAPPER.daze, [idle]);
  assert.ok(orcNear.hp < orcNear.maxHp, 'until it comes round');

  // With nothing built in reach, it goes for the unicorn.
  const plain = calm();
  plain.players[0].x = -30;
  const b = orcAt(plain, 'sapper', 0, 9, 0);
  const hp = plain.unicorn.hp;
  run(plain, 6, [idle]);
  assert.ok(plain.unicorn.hp <= hp - SAPPER.unicorn * plain.diff.damage + 1e-6);
  assert.equal(plain.orcs.includes(b), false);
});

test('a blast flattens a barricade, wrecks a cannon, hurts animals and orcs, and a fluffed demolition orc drops its barrel', () => {
  const game = calm();
  const p = game.players[0];
  p.x = 2; p.z = 20;
  game.walls.push({ id: 5, kind: 'barricade', r: BARRICADE.radius, h: BARRICADE.height, hp: BARRICADE.hp, maxHp: BARRICADE.hp, seed: 1, ax: -2, az: 22, bx: 2, bz: 22 });
  game.walls.push(stoneWall(-6, 6, 18));
  game.cannons.push({ id: 6, x: -2, z: 20, yaw: 0, dist: 14, hp: CANNON.hp, maxHp: CANNON.hp, cd: 0, fireAnim: 0, age: 1, owner: 0, gunner: null, aimed: false, flash: 0 });
  const grunt = orcAt(game, 'grunt', 0.5, 21);
  const far = orcAt(game, 'grunt', 12, 20);
  const hp = p.hp;
  game.events.length = 0;
  game.blast(0, 20, SAPPER);
  assert.equal(game.walls.some((w) => w.kind === 'barricade'), false);
  assert.equal(game.walls.filter((w) => w.kind === 'wall').length, 2, 'a hole in the stone wall, with a piece left each side');
  assert.equal(p.hp, hp - SAPPER.damage * game.diff.damage);
  assert.ok(grunt.hp <= 0 || grunt.hp === grunt.maxHp - SAPPER.orcs, 'orcs get it too');
  assert.equal(far.hp, far.maxHp);
  run(game, 0.1, [idle]);
  assert.equal(game.cannons.length, 0, 'one blast is enough for a cannon');

  // Fluff the orc first, and the barrel goes off where it fell: in among its friends.
  const g2 = calm();
  g2.players[0].x = -30;
  const sap = orcAt(g2, 'sapper', 10, 20);
  const pals = [orcAt(g2, 'grunt', 11, 20), orcAt(g2, 'grunt', 9.2, 20.5)];
  g2.events.length = 0;
  g2.damageOrc(sap, 1e9, 0);
  assert.ok(types(g2).includes('barrelDrop'));
  const keg = g2.forts.find((f) => f.kind === 'keg');
  assert.ok(keg && keg.fuse > 0);
  for (const o of pals) assert.equal(o.hp, o.maxHp, 'not yet');
  run(g2, SAPPER.dropFuse + 0.2, [idle]);
  assert.equal(g2.forts.length, 0);
  for (const o of pals) assert.ok(o.hp < o.maxHp);
  assert.ok(g2.players[0].stats.kills >= 1);
});

test('a giant carries archers in a carriage: they shoot from up there, and climb out when it falls', () => {
  const game = calm();
  const p = game.players[0];
  p.x = -30; p.z = 0;
  const giant = orcAt(game, 'giant', 0, GIANT.range - 2);
  assert.equal(giant.crew, GIANT.crew);
  assert.ok(ORCS.giant.smashes && ORCS.giant.scale > ORCS.brute.scale);
  const hp = game.unicorn.hp;
  giant.stun = 0;
  game.events.length = 0;
  let arrows = 0;
  for (let i = 0; i < 60 * (GIANT.every + 3); i++) {
    game.step(DT, [idle]);
    arrows += game.events.filter((e) => e.type === 'arrow').length;
    game.events.length = 0;
  }
  assert.ok(arrows >= GIANT.crew, 'every archer has had a turn');
  assert.ok(game.unicorn.hp < hp);
  // An animal that is close gets the arrows.
  p.x = 6; p.z = giant.z; p.invuln = 0;
  const php = p.hp;
  giant.stun = 0;
  run(game, GIANT.every + 1, [idle]);
  assert.ok(p.hp < php || p.dizzy > 0);
  // Down it comes, and out they get.
  const before = game.orcs.filter((o) => o.type === 'archer').length;
  game.events.length = 0;
  game.damageOrc(giant, 1e9, 0);
  assert.ok(types(game).includes('spill'));
  const crew = game.orcs.filter((o) => o.type === 'archer' && o.hp > 0);
  assert.equal(crew.length - before, GIANT.crew);
  for (const a of crew) assert.ok(a.stun > 0, 'they sit in the wreck for a moment');
});

test('a mage throws a bolt of magic that bends after an animal, makes its paws heavy, and stops at a stone', () => {
  const B = MAGE.bolt;
  const game = calm();
  const p = game.players[0];
  p.x = 0; p.z = 20; p.yaw = Math.PI;
  const mage = orcAt(game, 'mage', 0, 20 + B.range - 4, 0);
  mage.castCd = 1e9;
  mage.boltCd = 0;
  game.events.length = 0;
  game.step(DT, [idle]);
  assert.equal(game.bolts.length, 1);
  assert.ok(types(game).includes('bolt'));
  // Standing still, it gets you.
  const hp = p.hp;
  mage.boltCd = 1e9;
  run(game, B.life, [idle]);
  assert.equal(p.hp, hp - B.damage * game.diff.damage);
  assert.ok(p.heavy > 0);
  run(game, 0.3, [{ ...idle, move: 1 }]);
  const slowed = p.speedNow;
  p.heavy = 0;
  run(game, 0.6, [{ ...idle, move: 1 }]);
  assert.ok(Math.abs(slowed / p.speedNow - B.slow) < 0.08, 'heavy paws');
  // It bends its way after you: it lands on an animal that has walked a little way off its line.
  p.x = 0; p.z = 20; p.hp = p.maxHp; p.heavy = 0;
  mage.boltCd = 0;
  game.step(DT, [idle]);
  mage.boltCd = 1e9;
  const bolt = game.bolts[0];
  p.x = 2.5;
  const way = Math.atan2(bolt.vx, bolt.vz);
  run(game, 0.5, [idle]);
  assert.ok(Math.abs(Math.atan2(bolt.vx, bolt.vz) - way) > 0.05, 'it turned');
  assert.ok(Math.abs(Math.hypot(bolt.vx, bolt.vz) - B.speed) < 1e-6);
  // A stone in the way stops it.
  game.bolts.length = 0;
  p.x = 0; p.z = 20; p.hp = p.maxHp;
  mage.x = 0; mage.z = 31; mage.stun = 99;
  game.obstacles.push({ kind: 'rock', r: 1.2, h: 99, x: 0, z: 25 });
  mage.stun = 0;
  mage.boltCd = 0;
  game.events.length = 0;
  game.step(DT, [idle]);
  mage.boltCd = 1e9;
  assert.equal(game.bolts.length, 1);
  run(game, B.life, [idle]);
  assert.equal(p.hp, p.maxHp, 'the stone took it');
  assert.ok(types(game).includes('boltFizz'));
  // With no animal in reach, the unicorn gets it. And a bolt in the air ends with the mage.
  const g2 = calm();
  g2.players[0].x = -30;
  const m2 = orcAt(g2, 'mage', 0, B.range - 3, 0);
  m2.castCd = 1e9; m2.boltCd = 0;
  const uhp = g2.unicorn.hp;
  run(g2, 2.5, [idle]);
  assert.ok(g2.unicorn.hp <= uhp - B.unicorn * g2.diff.damage + 1e-6);
  m2.boltCd = 0;
  g2.step(DT, [idle]);
  assert.equal(g2.bolts.length, 1);
  g2.damageOrc(m2, 1e9, 0);
  assert.equal(g2.bolts.length, 0);
});

test('a brute charges in a straight line at an animal in front of it: stand still and be flattened, or step aside', () => {
  const setup = () => {
    const game = calm();
    const p = game.players[0];
    p.x = 0; p.z = 20;
    const brute = orcAt(game, 'brute', 0, 20 + CHARGE.range - 1.5, 0);
    brute.yaw = 0; // it is looking at the animal
    brute.dashCd = 0;
    return { game, p, brute };
  };
  assert.ok(ORCS.brute.charges);
  const { game, p, brute } = setup();
  game.events.length = 0;
  game.step(DT, [idle]);
  assert.ok(brute.rev > 0, 'it paws the ground first');
  assert.ok(types(game).includes('chargeStart'));
  const z0 = brute.z;
  run(game, CHARGE.windup * 0.8, [idle]);
  assert.ok(Math.abs(brute.z - z0) < 0.3, 'and does not move yet');
  const hp = p.hp;
  run(game, CHARGE.windup * 0.3 + CHARGE.time, [idle]);
  assert.ok(types(game).includes('chargeHit'));
  assert.ok(p.hp < hp);
  assert.ok(brute.stun > 0, 'it is winded afterwards');
  assert.ok(brute.dashCd > CHARGE.every - CHARGE.time - CHARGE.windup - 1);

  // Step aside, and it goes straight past.
  const s = setup();
  s.game.step(DT, [idle]);
  assert.ok(s.brute.rev > 0);
  s.p.x = 5;
  const hp2 = s.p.hp;
  s.game.events.length = 0;
  run(s.game, CHARGE.windup + CHARGE.time + 0.1, [idle]);
  assert.equal(s.p.hp, hp2);
  assert.ok(!types(s.game).includes('chargeHit'));
  assert.ok(s.brute.z < 20 + CHARGE.range - 1.5 - 4, 'it ran a good way');
  assert.ok(Math.abs(s.brute.x) < 0.8, 'in a straight line');
});

// ------------------------------------------------------------ the engineers' towers

test('a bombard tower shells an animal in reach, and the ring on the ground is where it lands', () => {
  const B = ENGINEER.bombard;
  const game = calm();
  const p = game.players[0];
  p.x = 0; p.z = 20;
  const f = { id: 700, fort: true, kind: 'bombard', x: 0, z: 20 + B.range - 4, vx: 0, vz: 0, hp: 50, maxHp: 50, flash: 0, def: { name: 'b', radius: FORT.bombard.radius, scale: 2, score: 0, beans: 0, hit: 2 }, open: true, yaw: 0, cd: 0, draw: 0, aimAnim: 0, built: true };
  game.forts.push(f);
  game.events.length = 0;
  game.step(DT, [idle]);
  const shot = game.events.find((e) => e.type === 'shellShot');
  assert.ok(shot && Math.hypot(shot.tx - p.x, shot.tz - p.z) < 0.01 && shot.time === B.flight);
  assert.equal(game.shells.length, 1);
  // Stay put, and it hurts.
  const hp = p.hp;
  run(game, B.flight + 0.1, [idle]);
  assert.equal(p.hp, hp - B.damage * game.diff.damage);
  // Walk out of the ring, and it does not.
  p.hp = p.maxHp; p.sinceHurt = 0;
  f.cd = 0;
  game.step(DT, [idle]);
  const hp2 = p.hp;
  run(game, B.flight + 0.1, [{ ...idle, strafe: 1 }]);
  assert.ok(p.hp >= hp2, 'there was time to get clear');
  // With nobody in reach it shells the unicorn, and a dragon that is hit sees stars.
  p.x = -34; p.z = -5;
  f.x = 0; f.z = B.range - 3; f.cd = 0;
  const roost = tower('ember', 1.5, 0.5);
  game.towers.push(roost);
  const uhp = game.unicorn.hp;
  run(game, B.flight + 0.2, [idle]);
  assert.equal(game.unicorn.hp, uhp - B.unicorn * game.diff.damage);
  assert.ok(roost.dazed > 0);
});

test('orcs that can hear a drum tower shrug off a share of all harm, until it is knocked down', () => {
  const D = ENGINEER.drum;
  const game = calm();
  game.players[0].x = -30;
  const f = { id: 701, fort: true, kind: 'drum', x: 0, z: 20, vx: 0, vz: 0, hp: 50, maxHp: 50, flash: 0, def: { name: 'd', radius: FORT.drum.radius, scale: 2, score: 0, beans: 0, hit: 2 }, open: true, yaw: 0, cd: 0, draw: 0, aimAnim: 0, built: true };
  game.forts.push(f);
  const near = orcAt(game, 'brute', 4, 20), far = orcAt(game, 'brute', 4, 20 - D.radius - 6);
  game.events.length = 0;
  run(game, 0.2, [idle]);
  assert.ok(types(game).includes('drumBeat'));
  game.damageOrc(near, 10, 0);
  game.damageOrc(far, 10, 0);
  assert.ok(Math.abs((near.maxHp - near.hp) - 10 * D.harm) < 1e-6);
  assert.equal(far.maxHp - far.hp, 10);
  game.damageFort(f, 1e9, 0);
  assert.equal(game.forts.length, 0);
  assert.equal(game.pendingChoice, 0, 'it is worth beans, but not an upgrade');
  run(game, 1, [idle]);
  const hp = near.hp;
  game.damageOrc(near, 10, 0);
  assert.equal(hp - near.hp, 10);
});

// ------------------------------------------------------------ the ground

test('every place has tar on the ground in Guard the Unicorn, and something of its own, clear of everything else', () => {
  for (const place of PLACE_ORDER) {
    for (const seed of [1, 2, 3]) {
      const game = new Game({ players: [{}], seed, place });
      const kinds = game.terrain.map((t) => t.kind);
      assert.ok(kinds.includes('tar'), `${place} has a tar pit`);
      assert.ok(kinds.some((k) => k !== 'tar'), `${place} has something else too`);
      for (const k of kinds) assert.ok(TERRAIN[k] && PLACES[place].terrain.includes(k));
      for (const t of game.terrain) {
        assert.ok(Math.hypot(t.x, t.z) + t.r < ARENA.radius);
        assert.ok(Math.hypot(t.x, t.z) - t.r > 6, 'not under the unicorn');
        for (const o of game.obstacles) assert.ok(Math.hypot(o.x - t.x, o.z - t.z) > o.r + t.r);
        for (const w of game.walls) assert.ok(wallDist(w, t.x, t.z) > w.r + t.r);
        for (const q of game.terrain) if (q !== t) assert.ok(Math.hypot(q.x - t.x, q.z - t.z) > q.r + t.r + 4);
      }
    }
  }
  assert.equal(new Game({ players: [{}], seed: 1, mode: 'storm' }).terrain.length, 0);
  assert.equal(new Game({ players: [{}], seed: 1, mode: 'delve' }).terrain.length, 0);
  // The same seed has the walls and stones it always had.
  const a = new Game({ players: [{}], seed: 9 }), b = new Game({ players: [{}], seed: 9 });
  assert.deepEqual(a.terrain, b.terrain);
});

const patch = (game, kind, x, z, r = 3) => {
  const t = { id: 90 + game.terrain.length, kind, x, z, r, rot: 0, fire: 0, rest: 0, tick: 0, cd: 1e9, warn: 0 };
  game.terrain.push(t);
  return t;
};

test('a tar pit is slow going for animals and orcs, there is no jumping out of it, and it burns', () => {
  const T = TERRAIN.tar;
  const game = calm();
  const p = game.players[0];
  const tar = patch(game, 'tar', 0, 20, 3);
  p.x = 0; p.z = 26; p.yaw = 0;
  run(game, 0.4, [{ ...idle, move: 1 }]);
  const fast = p.speedNow;
  p.x = 0; p.z = 21;
  run(game, 0.6, [{ ...idle, move: 1 }]);
  assert.ok(p.inTar);
  assert.ok(Math.abs(p.speedNow / fast - T.speed) < 0.06);
  run(game, 0.3, [{ ...idle, jump: true }]);
  assert.equal(p.y, 0, 'no jumping out');
  // Nothing can be built on it.
  p.x = 0; p.z = 26; p.yaw = 0; game.bank = 500;
  game.step(DT, [{ ...idle, build: true }]);
  p.x = 0; p.z = 20 + TOWER.reach; game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.reason, 'ground');
  // Orcs wade through it too.
  p.x = -30;
  const a = orcAt(game, 'grunt', 0, 21, 0), b = orcAt(game, 'grunt', 9, 21, 0);
  run(game, 1, [idle]);
  const va = Math.hypot(a.vx, a.vz), vb = Math.hypot(b.vx, b.vz);
  assert.ok(Math.abs(va / vb - T.orcSpeed) < 0.08);
  // An orc that is on fire sets the tar alight, and then every orc in it burns.
  const c = orcAt(game, 'grunt', 1, 20), d = orcAt(game, 'grunt', -1, 19.5);
  c.burn = 2; c.burnDps = 0.1;
  game.events.length = 0;
  run(game, 0.5, [idle]);
  assert.ok(tar.fire > 0);
  assert.ok(types(game).includes('tarFire'));
  assert.ok(d.burn > 0 && d.burnDps >= T.dps * game.fx.fire - 1e-9);
  // An animal that is still in it gets singed.
  p.x = 0.5; p.z = 20.5; p.vx = 0; p.vz = 0;
  const hp = p.hp;
  run(game, T.tick * 2, [idle]);
  assert.ok(p.hp < hp);
  // It burns out, and will not light again straight away.
  p.x = -30;
  run(game, T.burn, [idle]);
  assert.equal(tar.fire, 0);
  game.lightTar(0, 20);
  assert.equal(tar.fire, 0);
  run(game, T.rest + 0.5, [idle]);
  game.orcs.length = 0;
  game.lightTar(0, 20); // a fireball lands in it
  assert.ok(tar.fire > 0);
});

test('a toadstool throws an animal into the air, there is no grip on ice, and a steam vent blows', () => {
  const game = calm();
  const p = game.players[0];
  // The toadstool.
  patch(game, 'spring', 0, 20, 1.25);
  p.x = 0; p.z = 20;
  game.events.length = 0;
  let top = 0;
  for (let i = 0; i < 90; i++) { game.step(DT, [idle]); top = Math.max(top, p.y); }
  assert.ok(types(game).includes('spring'));
  const jump = PLAYER.jumpSpeed ** 2 / (2 * PLAYER.gravity);
  assert.ok(top > jump * 2, 'much higher than a jump');
  // Ice.
  game.terrain.length = 0;
  patch(game, 'ice', 0, 20, 6);
  const stopIn = (x, z) => {
    p.x = x; p.z = z; p.y = 0; p.vy = 0; p.yaw = Math.PI / 2; p.vx = 0; p.vz = 0; p.kx = 0; p.kz = 0;
    run(game, 0.2, [{ ...idle, move: 1 }]);
    return p.speedNow;
  };
  const onIce = stopIn(3, 20), onGrass = stopIn(3, 5);
  assert.ok(onIce < onGrass * 0.4, 'it takes a long time to get going');
  p.x = 0; p.z = 20; p.vx = 6; p.vz = 0;
  run(game, 0.3, [idle]);
  assert.ok(p.speedNow > 4, 'and a long time to stop');
  // The vent.
  game.terrain.length = 0;
  const vent = patch(game, 'vent', 0, 20, 1.9);
  const V = TERRAIN.vent;
  p.x = 0.5; p.z = 20; p.y = 0; p.vx = 0; p.vz = 0; p.hp = p.maxHp;
  const orc = orcAt(game, 'grunt', -0.8, 20);
  vent.cd = 0;
  game.events.length = 0;
  game.step(DT, [idle]);
  assert.ok(vent.warn > 0 && types(game).includes('ventWarn'), 'it rumbles first');
  assert.equal(p.hp, p.maxHp);
  run(game, V.warn + 0.05, [idle]);
  assert.ok(types(game).includes('vent'));
  assert.equal(p.hp, p.maxHp - V.damage * game.diff.damage);
  assert.ok(p.y > 0 && orc.hp === orc.maxHp - V.orcDamage);
  // Step off in time, and nothing happens.
  run(game, 3, [idle]);
  p.hp = p.maxHp;
  vent.cd = 0;
  game.step(DT, [idle]);
  p.x = 6;
  run(game, V.warn + 0.1, [idle]);
  assert.equal(p.hp, p.maxHp);
});

// ------------------------------------------------------------ what the team builds

const builds = (game, p, type) => {
  for (let i = 0; i < 8 && p.pick !== type; i++) { game.step(DT, [idle]); game.step(DT, [{ ...idle, swap: true }]); }
  assert.equal(p.pick, type);
  game.step(DT, [{ ...idle, build: true }]);
  game.step(DT, [idle]);
};

test('a fluff cannon is built for beans, climbed into, aimed by hand, and lobs fluff that bursts where it is aimed', () => {
  const game = calm();
  const p = game.players[0];
  game.bank = 100;
  p.x = 0; p.z = 12; p.yaw = Math.PI; // facing +z, away from the unicorn
  builds(game, p, 'cannon');
  assert.equal(game.cannons.length, 1);
  assert.equal(game.bank, 100 - CANNON.cost);
  const c = game.cannons[0];
  assert.ok(Math.abs(c.z - (12 + TOWER.reach)) < 1e-6);
  // It is solid, and another cannot go right beside it.
  p.z = 12.5;
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.mode, 'man', 'facing a cannon, build climbs in');
  game.step(DT, [idle]);
  assert.equal(p.manning, c.id);
  assert.equal(c.gunner, 0);
  assert.equal(p.y, CANNON.seat);
  // Turn to swing it, and walk forward and back to throw farther and nearer.
  const d0 = p.aimDist;
  run(game, 0.5, [{ ...idle, move: 1 }]);
  assert.ok(p.aimDist > d0 + 3);
  assert.ok(Math.hypot(p.x - c.x, p.z - c.z) < 1e-9, 'the gunner stays put');
  run(game, 10, [{ ...idle, move: 1 }]);
  assert.equal(p.aimDist, CANNON.range[1]);
  run(game, 10, [{ ...idle, move: -1 }]);
  assert.equal(p.aimDist, CANNON.range[0]);
  const yaw = p.yaw;
  run(game, 0.3, [{ ...idle, turn: 1 }]);
  assert.ok(p.yaw !== yaw && c.yaw === p.yaw);
  // Fire. The ball comes down on the spot, and every orc close to it is hit.
  p.yaw = Math.PI; p.turnVel = 0; p.aimDist = 12;
  game.step(DT, [idle]);
  const spot = game.cannonSpot(c);
  assert.ok(Math.abs(spot.x - c.x) < 1e-6 && Math.abs(spot.z - (c.z + 12)) < 1e-6);
  const hit = [orcAt(game, 'brute', spot.x + 1, spot.z), orcAt(game, 'brute', spot.x - 1.5, spot.z + 1)];
  const miss = orcAt(game, 'brute', spot.x + CANNON.splash + 3, spot.z);
  game.step(DT, [idle]);
  assert.equal(p.aimLock, true, 'the crosshair lights up when there is an orc there');
  game.events.length = 0;
  game.step(DT, [{ ...idle, fire: true }]);
  assert.ok(types(game).includes('cannonShot'));
  assert.equal(game.shots.filter((s) => s.fluff).length, 1);
  run(game, 1.2, [idle]);
  for (const o of hit) assert.equal(o.maxHp - o.hp, CANNON.damage);
  assert.equal(miss.hp, miss.maxHp);
  // It takes a moment to load.
  const n = () => game.events.filter((e) => e.type === 'cannonShot').length;
  game.events.length = 0;
  run(game, CANNON.every * 3 + 0.2, [{ ...idle, fire: true }]);
  assert.ok(n() >= 3 && n() <= 4);
  // Clubs cannot reach up there. Jump climbs out.
  const grunt = orcAt(game, 'grunt', c.x + 1.2, c.z, 0);
  const hp = p.hp;
  run(game, 2, [idle]);
  assert.equal(p.hp, hp);
  game.damageOrc(grunt, 1e9, 0);
  game.step(DT, [{ ...idle, jump: true }]);
  assert.equal(p.manning, null);
  assert.equal(c.gunner, null);
  run(game, 1, [idle]);
  assert.ok(p.y === 0 && Math.hypot(p.x - c.x, p.z - c.z) >= CANNON.radius + PLAYER.radius - 1e-6);

  // Left alone, it keeps lobbing at the last spot it was aimed at, slowly, when there is an orc there.
  for (const o of [...hit, miss]) o.hp = o.maxHp;
  game.events.length = 0;
  run(game, CANNON.auto * 2 + 1, [idle]);
  assert.ok(n() >= 2 && n() <= 3);
  assert.ok(hit[0].hp < hit[0].maxHp);
  for (const o of hit) game.damageOrc(o, 1e9, 0);
  game.events.length = 0;
  run(game, CANNON.auto * 2, [idle]);
  assert.equal(n(), 0, 'with nothing there, it saves its fluff');
  // No more than a few, and none inside the keep.
  assert.ok(!new Game({ players: [{}], seed: 1, mode: 'delve' }).buildList().includes('cannon'));
  game.bank = 1000;
  for (let i = 1; i < CANNON.max; i++) game.cannons.push({ ...c, id: 800 + i, x: -20 + i * 6, z: -20 });
  p.x = 10; p.z = 14; p.yaw = Math.PI;
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.reason, 'guns');
});

test('a gunner who is knocked dizzy falls out of the cannon, and so does one whose cannon is wrecked', () => {
  const game = calm();
  const p = game.players[0];
  const c = { id: 6, x: 0, z: 20, yaw: 0, dist: 14, hp: CANNON.hp, maxHp: CANNON.hp, cd: 0, fireAnim: 0, age: 1, owner: 0, gunner: null, aimed: false, flash: 0 };
  game.cannons.push(c);
  assert.ok(game.climbIn(p, c));
  game.step(DT, [idle]);
  game.events.length = 0;
  c.hp = 0;
  game.step(DT, [idle]);
  assert.equal(game.cannons.length, 0);
  assert.equal(p.manning, null);
  assert.ok(types(game).includes('cannonDown'));
  const c2 = { ...c, id: 7, hp: CANNON.hp };
  game.cannons.push(c2);
  game.climbIn(p, c2);
  p.invuln = 0;
  game.hurtPlayer(p, 1e9, { x: 5, z: 20 });
  game.step(DT, [idle]);
  assert.ok(p.dizzy > 0);
  assert.equal(p.manning, null);
  assert.equal(c2.gunner, null);
  // Two cannot sit in one.
  const two = calm({ players: [{}, {}] });
  const c3 = { ...c, id: 8, hp: CANNON.hp };
  two.cannons.push(c3);
  assert.equal(two.climbIn(two.players[0], c3), true);
  assert.equal(two.climbIn(two.players[1], c3), false);
});

test('a whoopee cushion waits for an orc to tread on it, and then every orc close by goes flying', () => {
  const game = calm();
  const p = game.players[0];
  game.bank = 50;
  p.x = 0; p.z = 12; p.yaw = Math.PI;
  builds(game, p, 'cushion');
  assert.equal(game.cushions.length, 1);
  assert.equal(game.bank, 50 - CUSHION.cost);
  const c = game.cushions[0];
  // An animal can walk over it.
  p.x = c.x; p.z = c.z;
  run(game, 0.5, [idle]);
  assert.equal(game.cushions.length, 1);
  p.x = -30;
  const near = orcAt(game, 'grunt', c.x + 2, c.z), far = orcAt(game, 'grunt', c.x + CUSHION.splash + 4, c.z);
  const walker = orcAt(game, 'grunt', c.x, c.z + 3, 0);
  game.events.length = 0;
  run(game, 4, [idle]);
  assert.equal(game.cushions.length, 0);
  const e = game.events.find((q) => q.type === 'cushion');
  assert.ok(e && e.count === 2);
  assert.equal(near.maxHp - near.hp, CUSHION.damage);
  assert.ok(near.x > c.x + 2.2, 'knocked back');
  assert.equal(far.hp, far.maxHp);
  assert.ok(walker.hp < walker.maxHp);
  // No more than a few.
  game.bank = 1000;
  for (let i = 0; i < CUSHION.max; i++) game.cushions.push({ id: 500 + i, x: -20 + i * 3, z: -22, owner: 0, age: 1 });
  p.x = 0; p.z = 12;
  game.step(DT, [{ ...idle, build: true }]);
  assert.equal(p.preview.reason, 'cushions');
});

// ------------------------------------------------------------ trebuchets

test('the trebuchets stand in the yard, out of reach, and fling orcs over the fence at the nearest animal', () => {
  const T = FORT.treb;
  const game = stormGame();
  const p = game.players[0];
  const trebs = game.forts.filter((f) => f.kind === 'treb');
  assert.equal(trebs.length, T.spots.length);
  for (const f of trebs) {
    assert.ok(f.yard && !f.open);
    assert.ok(Math.hypot(f.x - FORT.keep.x, f.z - FORT.keep.z) < FORT.fence.ring - 2);
    for (const o of game.forts) if (o !== f) assert.ok(Math.hypot(o.x - f.x, o.z - f.z) > o.def.radius + f.def.radius);
  }
  game.partyTimer = 1e9;
  p.x = 0; p.z = 6; p.invuln = 0;
  trebs[0].cd = 0; trebs[1].cd = 1e9;
  game.events.length = 0;
  game.step(DT, [idle]);
  const e = game.events.find((q) => q.type === 'fling');
  assert.ok(e, 'away it goes');
  assert.equal(game.flung.length, 1);
  assert.ok(Math.hypot(e.tx - p.x, e.tz - p.z) <= T.scatter * Math.SQRT2 + 0.01, 'at the animal');
  assert.equal(trebs[0].cd, game.diff.raid.fling * FORT.alone);
  // It goes up, and comes down on the spot. Whoever is under it is flattened.
  let top = 0;
  p.x = e.tx; p.z = e.tz;
  const hp = p.hp;
  const orcs = game.orcs.length;
  for (let i = 0; i < 60 * T.flight + 2; i++) { game.step(DT, [idle]); top = Math.max(top, game.flung[0] ? game.flung[0].y : 0); }
  assert.ok(top > 8, 'over the fence');
  assert.equal(game.flung.length, 0);
  assert.equal(game.orcs.length, orcs + 1);
  assert.equal(p.hp, hp - T.damage * game.diff.damage);
  const orc = game.orcs[game.orcs.length - 1];
  assert.ok(orc.stun > 0 && orc.flung);
  // It gets up, and goes for the animal, not the unicorn.
  p.x = orc.x + 8; p.z = orc.z; p.invuln = 1e9;
  orc.stun = 0;
  const d0 = Math.hypot(orc.x - p.x, orc.z - p.z);
  run(game, 2, [idle]);
  assert.ok(Math.hypot(orc.x - p.x, orc.z - p.z) < d0 - 2);
  // An animal that stays back with the unicorn is out of reach. The trebuchet waits, loaded, until somebody comes closer.
  game.orcs.length = 0;
  p.x = game.home.x + 3; p.z = game.home.z;
  assert.ok(Math.hypot(p.x - trebs[0].x, p.z - trebs[0].z) > T.range, 'the unicorn stands out of reach');
  trebs[0].cd = 0;
  game.events.length = 0;
  run(game, 3, [idle]);
  assert.ok(!types(game).includes('fling'));
  p.x = 0; p.z = 0;
  game.step(DT, [idle]);
  assert.ok(types(game).includes('fling'), 'and lets fly as soon as one does');
  game.flung.length = 0;
  // Nothing touches a trebuchet until the gate is down. Knocking one down is worth beans, but not an upgrade.
  game.damageFort(game.gate, 1e9, 0);
  game.pendingChoice = 0;
  assert.ok(trebs.every((f) => f.open));
  game.damageFort(trebs[0], 1e9, 0);
  assert.equal(game.pendingChoice, 0);
  assert.ok(game.beans.some((b) => b.value === T.beans));
  trebs[0].cd = 0;
  game.events.length = 0;
  run(game, 1, [idle]);
  assert.ok(!types(game).includes('fling'), 'a broken trebuchet throws nobody');
  // Grim orcs are flung more often than Gentle ones.
  assert.ok(DIFFICULTY.hard.raid.fling < DIFFICULTY.normal.raid.fling && DIFFICULTY.normal.raid.fling < DIFFICULTY.easy.raid.fling);
});

// ------------------------------------------------------------ more inside the keep

test('the keep is bigger, and the orcs have left things about: spikes, crossbows, kegs, fountains, traps, and powerups', () => {
  for (const seed of [2, 4, 7]) {
    const game = new Game({ players: [{}, {}], seed, mode: 'delve' });
    const M = game.maze;
    assert.equal(M.n, DELVE.cells);
    assert.ok(DELVE.cells * DELVE.size > ARENA.radius * 1.6, 'much bigger than it was');
    assert.equal(M.rooms.length, DELVE.rooms);
    assert.equal(game.spikes.length, DELVE.spikes.count);
    assert.equal(game.fountains.length, DELVE.fountains.count);
    assert.equal(game.forts.filter((f) => f.kind === 'keg').length, DELVE.kegs.count);
    const sentries = game.forts.filter((f) => f.kind === 'sentry');
    assert.ok(sentries.length >= 2 && sentries.length <= DELVE.sentries.count);
    assert.equal(game.traps.length, DELVE.bearTraps);
    assert.equal(game.powerups.length, DELVE.powerups);
    assert.ok(game.powerups.every((u) => u.keep));
    const start = M.center(M.start.i, M.start.j);
    // Nothing nasty within a cell of the way in, and everything is inside the maze, in a cell that can be walked to.
    const from = M.flow(M.start.i, M.start.j);
    for (const q of [...game.spikes, ...game.forts, ...game.traps, ...game.powerups, ...game.fountains]) {
      assert.ok(Math.abs(q.x) < M.half && Math.abs(q.z) < M.half);
      const c = M.cellOf(q.x, q.z);
      assert.ok(from[c.j][c.i] !== Infinity);
      assert.ok(Math.hypot(q.x - start.x, q.z - start.z) > M.size * 0.9);
    }
    // Spikes go from wall to wall, across a straight piece of passage.
    for (const k of game.spikes) {
      const c = M.cellOf(k.x, k.z);
      assert.equal(M.ways(c.i, c.j), 2);
      assert.ok(Math.abs(Math.hypot(k.bx - k.ax, k.bz - k.az) - (M.size - 2 * DELVE.wall.radius)) < 1e-6);
      const ew = M.way(c.i, c.j, 1, 0);
      assert.equal(ew, Math.abs(k.bz - k.az) > 1, 'they lie across the way, not along it');
    }
    // A crossbow has its back to a wall, and a passage to look down.
    for (const f of sentries) {
      const ahead = { x: f.x - Math.sin(f.yaw) * M.size * 1.5, z: f.z - Math.cos(f.yaw) * M.size * 1.5 };
      assert.ok(!game.fenceBetween(f.x, f.z, ahead.x, ahead.z), 'it can see down the passage');
    }
    // Every chest and the key can still be reached.
    for (const ch of game.chests) assert.ok(from[ch.j][ch.i] !== Infinity);
  }
});

test('spikes come up and go down: they hurt an animal that is on them, a jump clears them, and the unicorn does not care', () => {
  const S = DELVE.spikes;
  const game = emptyKeep();
  const M = game.maze, p = game.players[0];
  const at = M.center(M.start.i, M.start.j);
  const k = { id: 1, x: at.x, z: at.z - 2, ax: at.x - 3, az: at.z - 2, bx: at.x + 3, bz: at.z - 2, state: 'down', lift: 0, hit: new Set(), phase: 0 };
  game.spikes.push(k);
  game.time = 0;
  p.x = at.x; p.z = at.z - 2; p.invuln = 0;
  const hp = p.hp;
  run(game, S.down - 0.1, [idle]);
  assert.equal(k.state, 'down');
  assert.equal(p.hp, hp, 'they are flat, and safe to stand on');
  run(game, S.warn, [idle]);
  assert.equal(k.state, 'warn');
  assert.equal(p.hp, hp, 'they rattle first');
  game.events.length = 0;
  run(game, 0.3, [idle]);
  assert.equal(p.hp, hp - S.damage * game.diff.damage);
  assert.ok(types(game).includes('spikes') && types(game).includes('spiked'));
  // Only once each time they come up.
  p.x = at.x; p.z = at.z - 2; p.kx = 0; p.kz = 0;
  run(game, 0.2, [idle]);
  assert.equal(p.hp, hp - S.damage * game.diff.damage);
  // An animal in the air is over them.
  p.hp = p.maxHp; p.sinceHurt = 0;
  const period = S.down + S.warn + S.up;
  while ((game.time % period) < S.down + S.warn - 0.2 || (game.time % period) > S.down + S.warn - 0.1) game.step(DT, [idle]);
  p.x = at.x; p.z = at.z - 2; p.kx = 0; p.kz = 0; p.y = 0; p.vy = 0;
  const full = p.hp;
  run(game, 0.35, [{ ...idle, jump: true }]);
  assert.equal(k.state, 'up');
  assert.ok(p.y > S.clear);
  assert.equal(p.hp, full);
  // Orcs get spiked too. The unicorn steps over them without looking.
  p.x = at.x; p.z = at.z + 2;
  game.unicorn.zapCd = 1e9; game.unicorn.ramCd = 1e9;
  const orc = game.spawnOrc({ type: 'brute', x: at.x + 1, z: at.z - 2 });
  orc.stun = 99; orc.asleep = false;
  game.home.x = at.x - 1; game.home.z = at.z - 2; game.unicorn.x = at.x - 1; game.unicorn.z = at.z - 2;
  const uhp = game.unicorn.hp;
  run(game, period, [idle]);
  const harm = orc.maxHp - orc.hp;
  assert.ok(harm >= S.orcDamage && harm <= S.orcDamage * 2 && harm % S.orcDamage === 0, 'once each time they come up');
  assert.equal(game.unicorn.hp, uhp);
});

test('a crossbow shoots at an animal it can see, fluff breaks it, and one fluff sets off a powder keg', () => {
  const game = emptyKeep();
  const M = game.maze, p = game.players[0];
  const at = M.center(M.start.i, M.start.j);
  // A clear passage north of the way in.
  game.maze.setWay(M.start.i, M.start.j, 0, -1, true);
  game.rebuildWalls();
  const f = { id: 900, fort: true, kind: 'sentry', x: at.x, z: at.z - M.size, vx: 0, vz: 0, hp: 10, maxHp: 10, flash: 0, def: { name: 'c', radius: FORT.sentry.radius, scale: 1.2, score: 30, beans: 3, hit: 2 }, open: true, yaw: Math.PI, cd: 0, draw: 0, aimAnim: 0, minor: true };
  game.forts.push(f);
  // The unicorn waits round the corner, out of the way, and keeps its lightning to itself.
  game.unicorn.zapCd = 1e9; game.unicorn.ramCd = 1e9;
  const side = M.center(M.start.i + 2, M.start.j);
  game.home.x = side.x; game.home.z = side.z; game.unicorn.x = side.x; game.unicorn.z = side.z;
  p.x = at.x; p.z = at.z + 1; p.yaw = 0; p.invuln = 0;
  game.events.length = 0;
  run(game, 2, [idle]);
  assert.ok(types(game).includes('arrow'), 'it saw the animal, and shot');
  assert.ok(p.hp < p.maxHp);
  // Round the corner, it cannot see anybody.
  p.x = side.x; p.z = side.z;
  assert.ok(game.fenceBetween(f.x, f.z, p.x, p.z));
  game.arrows.length = 0;
  game.events.length = 0;
  run(game, 4, [idle]);
  assert.ok(!types(game).includes('arrow'));
  // Fluff knocks it to bits. No upgrade for that.
  p.x = at.x; p.z = at.z + 1; p.yaw = 0; p.invuln = 1e9;
  game.step(DT, [idle]);
  assert.equal(p.aimTarget, f, 'aim help takes hold of it');
  run(game, 4, [{ ...idle, fire: true }]);
  assert.equal(game.forts.includes(f), false);
  assert.equal(game.pendingChoice, 0);

  // A keg: one fluff, and everything near it goes up. Dragons leave kegs alone.
  const K = DELVE.kegs;
  const keg = game.dropKeg(at.x, at.z - 6, null, { radius: K.radius, damage: K.damage, unicorn: K.unicorn, orcs: K.orcs, knock: 8 });
  const next = game.dropKeg(at.x + 2.5, at.z - 6, null, keg.bang);
  const orc = game.spawnOrc({ type: 'brute', x: at.x - 1.5, z: at.z - 6 });
  const safe = game.spawnOrc({ type: 'brute', x: at.x + 2.5 + K.radius + 3, z: at.z - 6 + 0 });
  orc.asleep = true; safe.asleep = true;
  assert.equal(game.dragonTarget(at.x, at.z - 3, DRAGONS.ember, 2, true), orc, 'a dragon goes for the orc');
  orc.hp = 0; safe.hp = 0;
  assert.equal(game.dragonTarget(at.x, at.z - 3, DRAGONS.ember, 2, true), null, 'and never for a keg');
  orc.hp = orc.maxHp; safe.hp = safe.maxHp;
  p.x = at.x; p.z = at.z + 2; p.yaw = 0; p.invuln = 0; p.hp = p.maxHp;
  game.events.length = 0;
  run(game, 0.6, [{ ...idle, fire: true }]);
  assert.ok(types(game).includes('kaboom'));
  assert.equal(game.forts.includes(keg), false);
  assert.ok(orc.maxHp - orc.hp >= K.orcs, 'the bang took a good bite out of the orc beside it');
  assert.equal(safe.hp, safe.maxHp);
  assert.equal(orc.asleep, false, 'nobody sleeps through that');
  assert.equal(p.hp, p.maxHp, 'the animal stood well back');
  // One keg sets off the next.
  run(game, 0.5, [idle]);
  assert.equal(game.forts.includes(next), false);
});

test('a fountain gives everybody their health back, once, and the keep has bear traps and powerups in it', () => {
  const game = new Game({ players: [{}, {}], seed: 4, mode: 'delve' });
  const [a, b] = game.players;
  const f = game.fountains[0];
  a.hp = 5; b.hp = 7; game.unicorn.hp = 20;
  game.orcs.length = 0;
  a.x = f.x + 1.6; a.z = f.z;
  b.x = f.x + 1.6; b.z = f.z + 1;
  game.home.x = a.x + 1; game.home.z = a.z; game.unicorn.x = game.home.x; game.unicorn.z = game.home.z;
  game.events.length = 0;
  game.step(DT, [idle, idle]);
  assert.ok(types(game).includes('fountain'));
  assert.equal(a.hp, a.maxHp);
  assert.equal(b.hp, b.maxHp);
  assert.ok(game.unicorn.hp >= 20 + DELVE.fountains.unicorn);
  a.hp = 5;
  run(game, 0.2, [idle, idle]);
  assert.ok(a.hp < 10, 'it has run dry');
  assert.ok(Math.hypot(a.x - f.x, a.z - f.z) >= 1.0 + PLAYER.radius - 1e-6, 'and it is solid');
  // A bear trap in here is a bear trap.
  const t = game.traps[0];
  a.x = t.x; a.z = t.z; a.y = 0; a.hp = a.maxHp;
  game.step(DT, [idle, idle]);
  assert.ok(a.trapped > 0);
  // And a powerup is a powerup.
  const u = game.powerups[0];
  b.x = u.x; b.z = u.z;
  const n = game.powerups.length;
  run(game, POWERUPS.life + 2, [idle, idle]);
  assert.ok(b.stats.powerups >= 1);
  assert.equal(game.powerups.length, n - 1, 'the rest are still there: these do not fade');
});

test('every wave, war party, and post in the keep lists orcs that exist, with the new ones among them', () => {
  const all = [...WAVES.flatMap((w) => w.groups), ...FORT.parties.flat(), ...FORT.lastStand, FORT.dogs];
  for (const g of all) assert.ok(ORCS[g.type], g.type);
  for (const tier of DELVE.garrison) for (const group of tier.groups) for (const [type] of group) assert.ok(ORCS[type], type);
  for (const type of ['sapper', 'giant']) {
    assert.ok(WAVES.some((w) => w.groups.some((g) => g.type === type)), `${type} turns up in a wave`);
    assert.ok(FORT.parties.some((party) => party.some((g) => g.type === type)), `${type} turns up in a war party`);
  }
  assert.ok(DELVE.garrison.some((tier) => tier.groups.some((group) => group.some(([type]) => type === 'sapper'))));
  for (const type of FORT.treb.types) assert.ok(ORCS[type]);
});

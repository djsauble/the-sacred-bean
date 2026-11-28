// Tests for the game rules. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, wrapAngle, yawTo, wallDist, gateSpot } from '../src/sim/game.js';
import { runBots, botInput, makeBot } from '../src/sim/bots.js';
import {
  ARENA, ARROW, DRAGONS, DRAGON_ORDER, FORT, MAGE, ORCS, PLACES, PLACE_ORDER, PLAYER, SIDEKICK, TOWER, UNICORN, WALL, WAVES,
  DIFFICULTY,
} from '../src/sim/config.js';

const DT = 1 / 60;
const idle = { move: 0, strafe: 0, turn: 0, fire: false, build: false, swap: false, jump: false };
const run = (game, seconds, inputs = []) => {
  for (let i = 0; i < seconds * 60 && !game.over; i++) game.step(DT, typeof inputs === 'function' ? inputs(game) : inputs);
};
const types = (game) => game.events.map((e) => e.type);
// A game with an empty clearing, for tests where walls, stones, and stumps would only get in the way.
const openGame = (opts) => {
  const game = new Game(opts);
  game.obstacles.length = 0;
  game.walls.length = 0;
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

test('swap cycles through every kind of dragon', () => {
  const game = new Game({ players: [{}], seed: 1 });
  const p = game.players[0];
  const seen = new Set([p.dragon]);
  for (let i = 0; i < DRAGON_ORDER.length - 1; i++) {
    game.step(DT, [{ ...idle, swap: true }]);
    game.step(DT, [idle]);
    seen.add(p.dragon);
  }
  assert.equal(seen.size, DRAGON_ORDER.length);
  assert.ok(DRAGON_ORDER.includes('cyborg'));
  game.step(DT, [{ ...idle, swap: true }]);
  game.step(DT, [{ ...idle, swap: true }]); // holding the button does not keep cycling
  assert.equal(p.dragon, [...seen][0]);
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
  for (const type of ['warg', 'archer', 'mage']) assert.ok(all.has(type), type);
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
      for (const o of game.obstacles) assert.ok(Math.hypot(p.x - o.x, p.z - o.z) >= o.r + PLAYER.radius - 0.05);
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

test('orcs of every size get around the walls of a real clearing', () => {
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
  assert.equal(game.forts.filter((f) => f.kind === 'watch').length, FORT.watch.spots.length);
  assert.ok(game.keep && game.gate);
  assert.equal(game.keep.open, false, 'the keep cannot be reached at first');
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

test('the gate falls, the keep opens, the chief comes out, and knocking down the keep wins', () => {
  const game = stormGame();
  const p = game.players[0];
  p.invuln = 1e9;
  const keep = game.keep, gate = game.gate;
  assert.equal(game.dragonTarget(gate.x, gate.z + 6, DRAGONS.ember, 0), gate, 'with no orcs about, a dragon turns on the fort');
  game.damageFort(gate, gate.maxHp, 0);
  assert.equal(keep.open, true);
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
  assert.equal(game.phase, 'won');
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

// Simple computer players. They are used by tests, the balance tool, and the
// demo that plays behind the title screen. They press the same buttons a person would.

import { TAU, ARENA, DRAGONS, DRAGON_ORDER, TOWER, PUFF, PLAYER } from './config.js';
import { wrapAngle, yawTo } from './game.js';
import { makeRng } from './rng.js';

const BUILD_ORDER = ['ember', 'frost', 'ember', 'boom', 'ember', 'frost', 'boom', 'ember', 'ember', 'boom', 'frost', 'ember'];

function buildSpots() {
  const spots = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5;
    spots.push({ x: Math.sin(a) * 9, z: Math.cos(a) * 9 });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    spots.push({ x: Math.sin(a) * 15.5, z: Math.cos(a) * 15.5 });
  }
  return spots;
}
const SPOTS = buildSpots();

export function makeBot() {
  return { hold: 0, stuckT: 0, lx: 0, lz: 0, dodge: 0, dodgeDir: 1, swapTick: 0 };
}

function spotFree(game, s) {
  if (Math.hypot(s.x, s.z) > ARENA.radius - 2) return false;
  if (game.obstacles.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < o.r + TOWER.radius + 2.2)) return false;
  if (game.towers.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < TOWER.spacing + 0.3)) return false;
  return true;
}

// Decide what the team's builder should do next, or null to save up.
function nextBuild(game) {
  const towers = game.towers;
  const spot = towers.length < TOWER.max && towers.length < BUILD_ORDER.length
    ? SPOTS.find((s) => spotFree(game, s)) : null;
  const upgradable = towers.filter((t) => t.level < 2)
    .sort((a, b) => DRAGONS[a.type].cost[a.level + 1] - DRAGONS[b.type].cost[b.level + 1])[0];
  const type = BUILD_ORDER[towers.length % BUILD_ORDER.length];
  const placeCost = DRAGONS[type].cost[0];
  const wantPlace = spot && (towers.length < 4 || !upgradable || placeCost <= DRAGONS[upgradable.type].cost[upgradable.level + 1]);
  if (wantPlace) return game.bank >= placeCost ? { kind: 'place', x: spot.x, z: spot.z, type } : null;
  if (upgradable) {
    const cost = DRAGONS[upgradable.type].cost[upgradable.level + 1];
    return game.bank >= cost ? { kind: 'upgrade', x: upgradable.x, z: upgradable.z, tower: upgradable } : null;
  }
  return null;
}

export function botInput(game, index, mem, dt = 1 / 60) {
  const p = game.players[index];
  const inp = { move: 0, strafe: 0, turn: 0, fire: false, build: false, swap: false, jump: false };
  if (!p || p.dizzy > 0 || game.over) return inp;

  // Hop over an arrow that is about to land.
  for (const a of game.arrows) {
    const dx = p.x - a.x, dz = p.z - a.z;
    const d = Math.hypot(dx, dz);
    if (d < 5.5 && d > 2.5 && dx * a.vx + dz * a.vz > 0.9 * d * Math.hypot(a.vx, a.vz)) inp.jump = true;
  }

  const face = (yaw) => {
    const e = wrapAngle(yaw - p.yaw);
    inp.turn = Math.max(-1, Math.min(1, -e * 5));
    return Math.abs(e);
  };
  const goTo = (x, z, stop = 0.3) => {
    const dx = x - p.x, dz = z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < stop) return d;
    const err = face(yawTo(dx, dz));
    if (err < 0.7) inp.move = Math.min(1, d / 1.5 + 0.35);
    return d;
  };

  // Shake loose if something is in the way.
  const moved = Math.hypot(p.x - mem.lx, p.z - mem.lz);
  mem.lx = p.x; mem.lz = p.z;
  const finish = () => {
    if (inp.move > 0.3 && moved < 0.01) mem.stuckT += dt; else mem.stuckT = Math.max(0, mem.stuckT - dt);
    if (mem.stuckT > 0.4) { mem.dodge = 0.6; mem.dodgeDir = -mem.dodgeDir; mem.stuckT = 0; }
    if (mem.dodge > 0) { mem.dodge -= dt; inp.strafe = mem.dodgeDir; }
    return inp;
  };

  // 1. Help a dizzy friend.
  const friend = game.players.find((q) => q !== p && q.dizzy > 0);
  if (friend && goTo(friend.x, friend.z, 1.6) >= 0) {
    if (Math.hypot(friend.x - p.x, friend.z - p.z) < 6) return finish();
  }

  // 2. The builder builds. The lowest-numbered player who is on their feet has the job.
  const builder = game.players.find((q) => q.dizzy <= 0);
  const plan = builder === p ? nextBuild(game) : null;
  if (plan) {
    const out = Math.hypot(plan.x, plan.z) || 1;
    const sx = plan.x - (plan.x / out) * TOWER.reach;
    const sz = plan.z - (plan.z / out) * TOWER.reach;
    if (plan.kind === 'place' && DRAGON_ORDER[p.dragon] !== plan.type) {
      mem.swapTick++;
      inp.swap = mem.swapTick % 2 === 0;
    }
    const d = goTo(sx, sz, 0.3);
    if (d < 0.3) {
      const err = face(yawTo(plan.x - p.x, plan.z - p.z));
      const pv = p.preview;
      const right = pv && pv.ok && (plan.kind === 'upgrade' ? pv.mode === 'upgrade' : pv.mode === 'place' && pv.type === plan.type);
      if (err < 0.12 && right) {
        mem.hold++;
        inp.build = mem.hold < 4; // hold for a few frames, then let go to confirm
        if (mem.hold >= 4) mem.hold = 0;
      } else {
        mem.hold = 0;
      }
    }
    return finish();
  }
  mem.hold = 0;

  // 3. Fight the orc that is closest to the unicorn, and gather beans in the lulls.
  // A warg that is hunting this bot comes first.
  let foe = null, fd = Infinity, hunted = false;
  for (const o of game.orcs) {
    const mine = o.def.sniff && o.tired <= 0 && Math.hypot(o.x - p.x, o.z - p.z) < 9;
    const d = mine ? Math.hypot(o.x - p.x, o.z - p.z) - 100 : Math.hypot(o.x, o.z);
    if (d < fd) { fd = d; foe = o; hunted = mine; }
  }
  if (hunted) fd = 0;
  let bean = null, bd = 14;
  for (const b of game.beans) {
    const d = Math.hypot(b.x - p.x, b.z - p.z);
    if (d < bd) { bd = d; bean = b; }
  }
  if (bean && !hunted && (!foe || fd > 12 || bd < 4)) {
    goTo(bean.x, bean.z, 0.2);
    return finish();
  }
  if (foe) {
    const dx = foe.x - p.x, dz = foe.z - p.z;
    const d = Math.hypot(dx, dz);
    const err = face(yawTo(dx, dz));
    inp.fire = err < 0.2 && d < PUFF.aimRange;
    const safe = foe.def.radius + 4.5;
    // A warg is faster than a bot walking backward, so jump as it lunges.
    if (hunted && d < foe.def.radius + PLAYER.radius + 0.9) inp.jump = true;
    if (d < safe) inp.move = -1;
    else if (d > 16) inp.move = err < 0.6 ? 1 : 0;
    return finish();
  }

  // 4. Nothing to do. Wait near the unicorn, at this bot's own post.
  const post = (index / Math.max(1, game.players.length)) * TAU + game.time * 0.05;
  goTo(Math.sin(post) * 7, Math.cos(post) * 7, 1.2);
  return finish();
}

// Play a game with bots until it ends or time runs out. Returns the game.
// `idle` is the share of the time each bot spends doing nothing, from 0 to 1.
// It stands in for people who are still learning the game.
export function runBots(game, { maxSeconds = 1500, dt = 1 / 60, onStep, idle = 0 } = {}) {
  const mems = game.players.map(() => makeBot());
  const rng = makeRng(game.seed + 99);
  const nap = game.players.map(() => ({ until: 0, off: false }));
  const none = { move: 0, strafe: 0, turn: 0, fire: false, build: false, swap: false, jump: false };
  const steps = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < steps && !game.over; i++) {
    const inputs = game.players.map((_, k) => {
      const n = nap[k];
      if (game.time >= n.until) { n.off = rng() < idle; n.until = game.time + rng.range(1.5, 3); }
      const inp = botInput(game, k, mems[k], dt);
      return n.off ? none : inp;
    });
    game.step(dt, inputs);
    if (onStep) onStep(game);
    game.events.length = 0;
  }
  return game;
}

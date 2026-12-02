// Simple computer players. They are used by tests, the balance tool, and the
// demo that plays behind the title screen. They press the same buttons a person would.

import { TAU, DELVE, DRAGONS, ENGINEER, FORT, POWERS, TOWER, PUFF, PLAYER, SUPER } from './config.js';
import { wrapAngle, yawTo, wallDist, gateSpot } from './game.js';
import { makeRng } from './rng.js';

const BUILD_ORDER = ['ember', 'frost', 'ember', 'boom', 'cyborg', 'mother', 'frost', 'boom', 'ember', 'cyborg', 'boom', 'frost', 'mother', 'ember'];

// Which upgrade a bot votes for: the first of these that is on offer.
const WISHES = [
  'frost', 'boom', 'heavy', 'cyborg', 'wildfire', 'horn', 'mother', 'deepfreeze', 'cluster', 'hide',
  'twin', 'sharp', 'brittle', 'thunder', 'kettle', 'bigbang', 'magnet', 'overcharge', 'rapid', 'brood', 'hicfire',
  'sticky', 'bouncy', 'brave', 'whisperer', 'flock', 'hiccups', 'piggy', 'wind', 'encore', 'barricade', 'spikes',
];

// A bot that is not the builder starts to build too when the team has this many beans saved
// for each bot that is building ahead of it.
const HELP_BUILD = 70;

// Where the builder puts dragons: two rings around the unicorn.
function buildSpots(home) {
  const spots = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5;
    spots.push({ x: home.x + Math.sin(a) * 9, z: home.z + Math.cos(a) * 9 });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    spots.push({ x: home.x + Math.sin(a) * 15.5, z: home.z + Math.cos(a) * 15.5 });
  }
  return spots;
}
// In a raid the unicorn is a long way from the fort. After the first few dragons at home, the
// builder puts a pair out in front, where they can reach the war parties as they form up.
const FORWARD = [{ x: -5.5, z: 1 }, { x: 5.5, z: 1 }, { x: 0, z: 5 }];
const stormSpots = buildSpots(FORT.home);
const SPOTS = { guard: buildSpots({ x: 0, z: 0 }), storm: [...stormSpots.slice(0, 3), ...FORWARD, ...stormSpots.slice(3)] };

// `rush` makes a bot play a raid the way a team in a hurry does: it goes for the fort and stays
// there, and leaves the unicorn to the dragons and to whoever is building them, until the
// unicorn is in real trouble.
// The rest are for trying out other ways to play, to see how the game holds up: see tools/balance.mjs.
//   order   which dragons the builder hatches, in turn
//   wishes  which upgrades the bots vote for, best first
//   grow    how many times the builder grows each dragon: 0, 1, or 2
//   merge   false for a team that never makes a super dragon
//   ride    true for bots that ride a super dragon whenever one is free
export function makeBot({ rush = false, order = BUILD_ORDER, wishes = WISHES, grow = 2, merge = true, ride = false } = {}) {
  return { hold: 0, stuckT: 0, lx: 0, lz: 0, dodge: 0, dodgeDir: 1, swapTick: 0, hop: false, voteTick: 0, building: false, rush, order, wishes, grow, merge, ride };
}

function spotFree(game, s) {
  if (Math.hypot(s.x, s.z) > game.arena.radius - 2) return false;
  if (game.terrain.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < t.r + TOWER.radius + 1.2)) return false;
  if (game.cannons.some((c) => Math.hypot(c.x - s.x, c.z - s.z) < TOWER.spacing + 0.3)) return false;
  if (game.obstacles.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < o.r + TOWER.radius + 2.2)) return false;
  if (game.walls.some((w) => wallDist(w, s.x, s.z) < w.r + TOWER.radius + 2.2)) return false;
  if (game.forts.some((f) => Math.hypot(f.x - s.x, f.z - s.z) < f.def.radius + TOWER.radius + 2.2)) return false;
  if (game.towers.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < TOWER.spacing + 0.3)) return false;
  return true;
}

// Decide what a builder should do next, or null to save up. `skip` is how many other bots are
// building ahead of this one: it leaves the first few jobs to them, and takes the next.
function nextBuild(game, mem, skip = 0) {
  const towers = game.towers;
  const spot = towers.length < TOWER.max && towers.length < BUILD_ORDER.length
    ? SPOTS[game.mode].filter((s) => spotFree(game, s))[skip] : null;
  const upgradable = towers.filter((t) => t.level < mem.grow)
    .sort((a, b) => DRAGONS[a.type].cost[a.level + 1] - DRAGONS[b.type].cost[b.level + 1])[skip];
  // Only the dragons the team has unlocked.
  const can = game.buildList();
  const wanted = mem.order.filter((t) => can.includes(t));
  const order = wanted.length ? wanted : BUILD_ORDER.filter((t) => can.includes(t));
  const type = order[towers.length % order.length];
  const placeCost = DRAGONS[type].cost[0];
  const wantPlace = spot && (towers.length < 4 || !upgradable || placeCost <= DRAGONS[upgradable.type].cost[upgradable.level + 1]);
  if (wantPlace) return game.bank >= placeCost ? { kind: 'place', x: spot.x, z: spot.z, type } : null;
  if (upgradable) {
    const cost = DRAGONS[upgradable.type].cost[upgradable.level + 1];
    return game.bank >= cost ? { kind: 'upgrade', x: upgradable.x, z: upgradable.z, tower: upgradable } : null;
  }
  return null;
}

// What a bot should knock down next: the nearest watchtower, then the gate, then the towers
// and trebuchets in the yard, then the keep's door. A tower the engineers have put back up is
// left alone once the gate is down. Bombard towers and drum towers count as towers.
const TOWERS = ['watch', 'bombard', 'drum', 'treb'];
function siegeTarget(game, p) {
  const gateDown = game.gate && game.gate.hp <= 0;
  let best = null, bd = Infinity;
  for (const f of game.forts) {
    if (f.hp <= 0 || !TOWERS.includes(f.kind) || !f.open || (f.rebuilt && gateDown)) continue;
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    if (d < bd) { bd = d; best = f; }
  }
  if (best || !game.storm) return best;
  if (game.gate.hp > 0) return game.gate;
  return game.keep.hp > 0 ? game.keep : null;
}

export function botInput(game, index, mem, dt = 1 / 60) {
  const p = game.players[index];
  const inp = { move: 0, strafe: 0, turn: 0, fire: false, build: false, swap: false, jump: false, power: false };
  if (!p || game.over) return inp;
  const H = game.home;

  // Voting on an upgrade: tap to move the marker to the best one on offer, then tap throw.
  const c = game.choice;
  if (c) {
    if (c.locked[index]) return inp;
    let want = 0, rank = Infinity;
    c.options.forEach((id, i) => {
      // An upgrade the bots have no opinion about comes after every one they do.
      const wish = mem.wishes.indexOf(id);
      const r = wish >= 0 ? wish : mem.wishes.length + WISHES.indexOf(id);
      if (r < rank) { rank = r; want = i; }
    });
    const tap = mem.voteTick++ % 2 === 0;
    if (c.picks[index] !== want) inp.turn = tap ? 1 : 0;
    else inp.fire = tap;
    return inp;
  }
  if (p.dizzy > 0) return inp;

  // Hop over an arrow that is about to land.
  for (const a of game.arrows) {
    const dx = p.x - a.x, dz = p.z - a.z;
    const d = Math.hypot(dx, dz);
    if (d < 5.5 && d > 2.5 && dx * a.vx + dz * a.vz > 0.9 * d * Math.hypot(a.vx, a.vz)) inp.jump = true;
  }

  // And hop over a bear trap that is underfoot. Bears do not bother.
  if (!POWERS[p.animal].trapProof) {
    const sp = Math.hypot(p.vx, p.vz);
    for (const t of game.traps) {
      const dx = t.x - p.x, dz = t.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < ENGINEER.trap.radius + 1.3 && sp > 1 && dx * p.vx + dz * p.vz > 0.5 * d * sp) inp.jump = true;
    }
  }

  // Inside the keep, hop over the spikes that lie across a passage.
  for (const k of game.spikes) {
    const along = Math.abs(k.bx - k.ax) > 0.1 ? p.z - k.az : p.x - k.ax; // how far this bot is from the line of them
    const toward = Math.abs(k.bx - k.ax) > 0.1 ? p.vz : p.vx;
    if (Math.hypot(p.x - k.x, p.z - k.z) < 4.5 && Math.abs(along) < DELVE.spikes.depth + 1.3 && along * toward < -0.5) inp.jump = true;
  }

  const face = (yaw) => {
    const e = wrapAngle(yaw - p.yaw);
    inp.turn = Math.max(-1, Math.min(1, -e * 5));
    return Math.abs(e);
  };
  const walkTo = (x, z, stop = 0.3) => {
    const dx = x - p.x, dz = z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < stop) return d;
    const err = face(yawTo(dx, dz));
    // Close in, turn first and then walk, or the bot circles the spot for ever.
    if (err < (d < 1.5 ? 0.25 : 0.7)) inp.move = Math.min(1, d / 1.5 + 0.35);
    return d;
  };
  // The fort's yard has one way in and out: the gap where the gate was. A bot on one side of the
  // fence that wants to be on the other walks to the gap first, and then straight through it.
  const gap = game.storm ? gateSpot() : null;
  const inYard = (x, z) => !!gap && z < gap.z + 0.3 && Math.hypot(x - FORT.keep.x, z - FORT.keep.z) < FORT.fence.ring;
  const goTo = (x, z, stop = 0.3) => {
    const here = inYard(p.x, p.z);
    if (!gap || here === inYard(x, z)) return walkTo(x, z, stop);
    const near = { x: gap.x, z: gap.z + (here ? -2.5 : 2.5) }, far = { x: gap.x, z: gap.z + (here ? 2.5 : -2.5) };
    const lined = Math.abs(p.x - gap.x) < 1.2 && Math.abs(p.z - gap.z) < 5;
    walkTo(lined ? far.x : near.x, lined ? far.z : near.z, 0.2);
    return Math.hypot(x - p.x, z - p.z);
  };

  // Shake loose if something is in the way.
  const moved = Math.hypot(p.x - mem.lx, p.z - mem.lz);
  mem.lx = p.x; mem.lz = p.z;
  const finish = () => {
    // A bot that walks into a low wall hops over it.
    const ahead = { x: p.x - Math.sin(p.yaw) * 0.9, z: p.z - Math.cos(p.yaw) * 0.9 };
    const atWall = inp.move > 0.3 && p.y === 0 && game.walls.some((w) => w.h < 2 && wallDist(w, ahead.x, ahead.z) < w.r + 0.25);
    if (atWall && !mem.hop) inp.jump = true;
    mem.hop = atWall;
    // Use this animal's power when it would do some good.
    if (p.powerCd <= 0 && game.phase === 'wave') {
      let close = 0, atHome = 0;
      for (const o of game.orcs) {
        if (o.def.flies) continue;
        if (Math.hypot(o.x - p.x, o.z - p.z) < 4.2) close++;
        if (Math.hypot(o.x - H.x, o.z - H.z) < 12) atHome++;
      }
      const aim = p.aimTarget && !p.aimTarget.fort ? Math.hypot(p.aimTarget.x - p.x, p.aimTarget.z - p.z) : Infinity;
      if (p.animal === 'bunny' || p.animal === 'bear') inp.power = close >= 2;
      else if (p.animal === 'kitten') inp.power = aim > 2 && aim < 14;
      else inp.power = atHome >= 3 || close >= 2;
    }
    if (inp.move > 0.3 && moved < 0.01) mem.stuckT += dt; else mem.stuckT = Math.max(0, mem.stuckT - dt);
    if (mem.stuckT > 0.4) { mem.dodge = 0.6; mem.dodgeDir = -mem.dodgeDir; mem.stuckT = 0; }
    if (mem.dodge > 0) { mem.dodge -= dt; inp.strafe = mem.dodgeDir; }
    return inp;
  };

  // Inside the keep there is nothing to guard. A bot fights what it can see, and otherwise goes
  // for the nearest chest, then the key, then the throne room door, then the chief. It knows the
  // way through the maze, which is more than can be said for most people the first time.
  if (game.delve) {
    const M = game.maze, c = M.cellOf(p.x, p.z);
    // Walk to a spot by way of the maze: straight there in the same cell, and cell by cell otherwise.
    const mazeTo = (x, z, stop = 0.4) => {
      const t = M.cellOf(x, z);
      if (t.i === c.i && t.j === c.j) return walkTo(x, z, stop);
      const key = `${t.i},${t.j},${game.wallsVersion}`;
      if (mem.flowKey !== key) { mem.flowKey = key; mem.flow = M.flow(t.i, t.j); }
      const next = M.step(mem.flow, c.i, c.j);
      if (!next) return Infinity;
      const at = M.center(next.i, next.j);
      walkTo(at.x, at.z, 0.2);
      return Math.hypot(x - p.x, z - p.z);
    };
    const tap = () => { mem.hold++; inp.build = mem.hold < 4; if (mem.hold >= 4) mem.hold = 0; };
    // Fight anything in plain sight: no wall in the way, and nothing solid for the fluff to hit first.
    const skips = mem.skips || (mem.skips = new Map()); // orcs this bot has given up on for now, and until when
    const clear = (o) => {
      if (game.fenceBetween(p.x, p.z, o.x, o.z)) return false;
      const dx = o.x - p.x, dz = o.z - p.z, len2 = dx * dx + dz * dz || 1e-9;
      return !game.obstacles.some((ob) => {
        const t = Math.max(0, Math.min(1, ((ob.x - p.x) * dx + (ob.z - p.z) * dz) / len2));
        return Math.hypot(p.x + dx * t - ob.x, p.z + dz * t - ob.z) < ob.r;
      });
    };
    let foe = null, fd = 15;
    for (const o of game.orcs) {
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (game.time < (skips.get(o.id) || 0)) continue;
      if (d < fd && clear(o)) { fd = d; foe = o; }
    }
    // With no orc in sight, a crossbow that is shooting at this bot will do.
    if (!foe) {
      for (const f of game.forts) {
        if (f.kind !== 'sentry' || f.hp <= 0 || game.time < (skips.get(f.id) || 0)) continue;
        const d = Math.hypot(f.x - p.x, f.z - p.z);
        if (d < fd && clear(f)) { fd = d; foe = f; }
      }
    }
    if (foe) {
      // An orc that can be seen through a crack, but not hit through it, is left for later.
      if (mem.foe !== foe.id || foe.hp < mem.foeHp) { mem.foe = foe.id; mem.foeHp = foe.hp; mem.foeT = 0; }
      mem.foeT += dt;
      if (mem.foeT > 3) { skips.set(foe.id, game.time + 12); mem.foe = 0; }
      const err = face(yawTo(foe.x - p.x, foe.z - p.z));
      inp.fire = err < 0.2;
      if (fd < foe.def.radius + 4.5) inp.move = -1;
      mem.hold = 0;
      return finish();
    }
    const friend = game.players.find((q) => q !== p && q.dizzy > 0);
    if (friend) { mazeTo(friend.x, friend.z, 1.6); return finish(); }
    // The unicorn is coming too, and it is slower than a bot. Do not leave it behind.
    const u = game.unicorn;
    if (Math.hypot(u.x - p.x, u.z - p.z) > 8) { mazeTo(u.x, u.z, 4); return finish(); }
    // With a full set of sidekicks and the beans for it, make a super dragon.
    if (mem.merge && game.canMerge(p) && game.bank >= SUPER.cost) {
      mem.swapTick++;
      if (p.pick !== 'super') inp.swap = mem.swapTick % 2 === 0;
      else if (p.preview && p.preview.mode === 'merge') tap();
      else inp.turn = 1;
      return finish();
    }
    // Dragons: hatch one here and grow it all the way, when the team can pay for the lot and
    // this bot has room for another sidekick. A sidekick comes along. A roost does not.
    const pv = p.preview;
    if (pv && pv.mode === 'upgrade' && pv.ok && pv.tower.level < mem.grow) {
      tap();
      return finish();
    }
    const can = game.buildList();
    const wanted = mem.order.filter((t) => can.includes(t));
    const order = wanted.length ? wanted : can.filter((t) => DRAGONS[t]);
    const type = order[(game.towers.length + game.sidekicks.length + game.supers.length * 3) % order.length];
    const full = DRAGONS[type].cost.slice(0, mem.grow + 1).reduce((a, b) => a + b, 0);
    const rank = game.players.filter((q) => q.dizzy <= 0).indexOf(p);
    const builds = game.time >= (mem.noBuild || 0) && game.sidekicksOf(p) < game.petRoom() && game.bank >= full * (rank + 1) && !game.towers.some((t) => t.level < 2);
    if (builds) {
      // Look around for a spot with room for a roost. If there is none here, try again farther on.
      mem.lookT = (mem.lookT || 0) + dt;
      if (mem.lookT > 3.5) { mem.lookT = 0; mem.noBuild = game.time + 10; }
      if (p.pick !== type) { mem.swapTick++; inp.swap = mem.swapTick % 2 === 0; return finish(); }
      if (pv && pv.mode === 'place' && pv.ok) { tap(); mem.lookT = 0; return finish(); }
      inp.turn = 1;
      return finish();
    }
    mem.hold = 0;
    mem.lookT = 0;
    // Where to next.
    if (mem.myKey !== `${c.i},${c.j},${game.wallsVersion}`) { mem.myKey = `${c.i},${c.j},${game.wallsVersion}`; mem.mine = M.flow(c.i, c.j); }
    const steps = (x, z) => { const t = M.cellOf(x, z); return mem.mine[t.j][t.i]; };
    let goal = null, gd = Infinity;
    const want = (x, z) => { const d = steps(x, z); if (d < gd) { gd = d; goal = { x, z }; } };
    for (const ch of game.chests) if (!ch.open) want(ch.x, ch.z);
    // A powerup that is close by is worth a few steps.
    for (const u of game.powerups) if (steps(u.x, u.z) <= 1) want(u.x, u.z);
    const what = game.delveGoal();
    if (what === 'key') {
      const holder = game.orcs.find((o) => o.hasKey);
      if (game.key) want(game.key.x, game.key.z); else if (holder) want(holder.x, holder.z);
    } else if (!goal && what === 'door') {
      const d = game.doorSpot();
      want(d.x, d.z + 1.5);
    } else if (!goal) {
      const chief = game.orcs.find((o) => o.def.boss);
      if (chief) want(chief.x, chief.z);
    }
    if (goal) mazeTo(goal.x, goal.z, 0.3);
    return finish();
  }

  // On a super dragon: fly at the orc nearest the unicorn, keep the aim on it, and let it have everything.
  if (p.riding != null) {
    let foe = null, fd = Infinity;
    for (const o of game.orcs) {
      if (o.def.flies) continue;
      const d = Math.hypot(o.x - H.x, o.z - H.z);
      if (d < fd) { fd = d; foe = o; }
    }
    if (!foe) {
      // Nothing to fight: hover over the unicorn.
      const d = Math.hypot(H.x - p.x, H.z - p.z);
      if (d > 4) { const err = face(yawTo(H.x - p.x, H.z - p.z)); inp.move = err < 0.6 ? 1 : 0; }
      return inp;
    }
    const dx = foe.x - p.x, dz = foe.z - p.z;
    const d = Math.hypot(dx, dz);
    const err = face(yawTo(dx, dz));
    const ahead = SUPER.ride.aim.ahead;
    if (err < 0.5) inp.move = d > ahead + 2 ? 1 : d < ahead - 3 ? -1 : 0;
    inp.fire = !!p.aimTarget;
    inp.power = p.powerCd <= 0 && !!p.aimTarget;
    return inp;
  }
  // A bot that likes to ride whistles for a super dragon when one is free. The builder stays on the ground.
  if (mem.ride && game.canRide(p) && game.phase === 'wave' && (game.players.length < 2 || game.players.find((q) => q.dizzy <= 0) !== p)) {
    mem.swapTick++;
    if (p.pick !== 'ride') {
      inp.swap = mem.swapTick % 2 === 0;
    } else if (p.preview && p.preview.mode === 'ride') {
      mem.hold++;
      inp.build = mem.hold < 4;
      if (mem.hold >= 4) mem.hold = 0;
    } else {
      inp.turn = 1; // looking at a dragon on its roost: look somewhere else
    }
    return finish();
  }

  // 1. Help a dizzy friend.
  const friend = game.players.find((q) => q !== p && q.dizzy > 0);
  if (friend && goTo(friend.x, friend.z, 1.6) >= 0) {
    if (Math.hypot(friend.x - p.x, friend.z - p.z) < 6) return finish();
  }

  // 2. A bot with a full set of sidekicks merges them into a super dragon, if the team has room.
  // One that is short of beans saves up for it.
  const canMerge = mem.merge && game.canMerge(p);
  const saving = canMerge && game.bank < SUPER.cost;
  if (canMerge && !saving) {
    mem.swapTick++;
    if (p.pick !== 'super') {
      inp.swap = mem.swapTick % 2 === 0;
    } else if (p.preview && p.preview.mode === 'merge') {
      mem.hold++;
      inp.build = mem.hold < 4;
      if (mem.hold >= 4) mem.hold = 0;
    } else {
      inp.turn = 1; // looking at a dragon on its roost: look somewhere else
    }
    return finish();
  }

  // 3. The builder builds. The lowest-numbered player who is on their feet has the job.
  // When beans pile up faster than one builder can walk about and spend them, the next bot
  // along lends a hand, and the next after that. People all build at once, after all.
  const builder = game.players.find((q) => q.dizzy <= 0);
  const rank = game.players.filter((q) => q.dizzy <= 0 && q.riding == null).indexOf(p);
  if (rank > 0 && game.bank >= HELP_BUILD * rank) mem.building = true;
  else if (rank <= 0 || game.bank < HELP_BUILD * 0.4) mem.building = false;
  const plan = (builder === p || mem.building) && !saving && game.time >= (mem.noBuild || 0) ? nextBuild(game, mem, Math.max(0, rank)) : null;
  if (plan) {
    const out = Math.hypot(plan.x - H.x, plan.z - H.z) || 1;
    const sx = plan.x - ((plan.x - H.x) / out) * TOWER.reach;
    const sz = plan.z - ((plan.z - H.z) / out) * TOWER.reach;
    if (plan.kind === 'place' && p.pick !== plan.type) {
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
        mem.waitT = 0;
      } else {
        mem.hold = 0;
        // A spot that turns out to be no good is given up on for a while, or the bot would stand there for ever.
        mem.waitT = (mem.waitT || 0) + dt;
        if (mem.waitT > 3) { mem.waitT = 0; mem.noBuild = game.time + 8; }
      }
    }
    return finish();
  }
  mem.hold = 0;

  // 4. Fight the orc that is closest to the unicorn, and gather beans in the lulls.
  // A warg that is hunting this bot comes first.
  let foe = null, fd = Infinity, hunted = false;
  for (const o of game.orcs) {
    const mine = o.def.sniff && o.tired <= 0 && Math.hypot(o.x - p.x, o.z - p.z) < 9;
    const d = mine ? Math.hypot(o.x - p.x, o.z - p.z) - 100 : Math.hypot(o.x - H.x, o.z - H.z);
    if (d < fd) { fd = d; foe = o; hunted = mine; }
  }
  if (hunted) fd = 0;
  let bean = null, bd = 14;
  for (const b of game.beans) {
    const d = Math.hypot(b.x - p.x, b.z - p.z);
    if (d < bd) { bd = d; bean = b; }
  }
  // A powerup is worth a longer walk than a bean, but not into the fort's yard.
  for (const u of game.powerups) {
    const d = Math.hypot(u.x - p.x, u.z - p.z) * 0.6;
    if (d < bd && inYard(u.x, u.z) === inYard(p.x, p.z)) { bd = d; bean = u; }
  }
  if (bean && !hunted && (!foe || fd > 12 || bd < 4)) {
    goTo(bean.x, bean.z, 0.2);
    return finish();
  }
  // Storming the fort: when no orc is near the unicorn or near this bot, go and knock something down.
  // The builder stays home to guard, unless there is nobody else to do it.
  // In either game, a watchtower the orcs' engineers have put up has to come down too.
  if ((game.storm || game.forts.length) && game.phase === 'wave' && (builder !== p || game.players.length < 2 || !foe)) {
    const nearMe = foe && Math.hypot(foe.x - p.x, foe.z - p.z) < 8;
    const pressed = mem.rush
      ? nearMe || (foe && fd < 15 && game.unicorn.hp < game.unicorn.maxHp * 0.4)
      : foe && (fd < 15 || nearMe || game.orcs.some((o) => o.def.boss));
    // Out at the fort, an orc that is close by comes first: a war party forming up at the gate,
    // or an engineer at work. It is easier to stop them here than to chase them home.
    // A bot in a hurry leaves the war parties to the dragons, and only fights what is on top of it.
    let close = null, cd = mem.rush ? 6 : 14;
    if (!pressed) {
      for (const o of game.orcs) {
        if (o.def.flies) continue;
        const d = Math.hypot(o.x - p.x, o.z - p.z) - (o.def.builds ? 6 : 0);
        if (d < cd) { cd = d; close = o; }
      }
    }
    if (close) { foe = close; fd = 0; }
    const target = pressed || close ? null : siegeTarget(game, p);
    if (!target && !pressed && !close && game.breached) {
      // The door is down. Line up with the doorway, and walk in.
      const K = FORT.keep;
      const lined = Math.abs(p.x - K.x) < 0.9 && p.z < K.z + K.radius + 6;
      if (lined) goTo(K.x, K.z + 1, 0.3); else goTo(K.x, K.z + K.radius + 3.5, 0.5);
      return finish();
    }
    if (target) {
      // Shoot the keep, and the towers in the yard, from just inside the yard. Shoot the gate from
      // off to one side, out of the way of the war parties that come marching out of it.
      const gate = gateSpot();
      let from = null;
      if (target.kind === 'keep' || target.yard) from = { x: gate.x, z: gate.z - 4 };
      else if (target.kind === 'gate') from = { x: gate.x + (index % 2 ? -8 : 8), z: gate.z + 9 };
      if (from && Math.hypot(from.x - p.x, from.z - p.z) > 1.2) {
        goTo(from.x, from.z, 0.6);
        return finish();
      }
      const dx = target.x - p.x, dz = target.z - p.z;
      const d = Math.hypot(dx, dz);
      const err = face(yawTo(dx, dz));
      inp.fire = err < 0.2 && d < PUFF.aimRange;
      if (!from) {
        if (d > 12) inp.move = err < 0.6 ? 1 : 0;
        else if (d < target.def.radius + 5) inp.move = -1;
        // Step from side to side while throwing, so the archers have something harder to hit.
        else inp.strafe = Math.sin(game.time * 2.4 + index * 2) > 0 ? 1 : -1;
      }
      return finish();
    }
  }
  if (foe && inYard(p.x, p.z) !== inYard(foe.x, foe.z) && !hunted) {
    // The fence is in the way. Go round by the gap.
    goTo(foe.x, foe.z, 1);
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

  // 5. Nothing to do. Wait near the unicorn, at this bot's own post.
  const post = (index / Math.max(1, game.players.length)) * TAU + game.time * 0.05;
  goTo(H.x + Math.sin(post) * 7, H.z + Math.cos(post) * 7, 1.2);
  return finish();
}

// Play a game with bots until it ends or time runs out. Returns the game.
// `idle` is the share of the time each bot spends doing nothing, from 0 to 1.
// It stands in for people who are still learning the game.
// `rush` has every bot but the builder go for the fort and stay there: see makeBot.
// `bot` is passed on to makeBot, for bots that play some other way.
export function runBots(game, { maxSeconds = 1500, dt = 1 / 60, onStep, idle = 0, rush = false, bot = {} } = {}) {
  const mems = game.players.map(() => makeBot({ rush, ...bot }));
  const rng = makeRng(game.seed + 99);
  const nap = game.players.map(() => ({ until: 0, off: false }));
  const none = { move: 0, strafe: 0, turn: 0, fire: false, build: false, swap: false, jump: false, power: false };
  const steps = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < steps && !game.over; i++) {
    const inputs = game.players.map((_, k) => {
      const n = nap[k];
      if (game.time >= n.until) { n.off = rng() < idle; n.until = game.time + rng.range(1.5, 3); }
      const inp = botInput(game, k, mems[k], dt);
      return n.off && !game.choice ? none : inp; // even a daydreamer votes
    });
    game.step(dt, inputs);
    if (onStep) onStep(game);
    game.events.length = 0;
  }
  return game;
}

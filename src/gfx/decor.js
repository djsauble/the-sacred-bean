// What stands about inside the keep, for show: clutter in the corners, cobwebs, rugs, washing
// lines, signposts, and the chief's throne. None of it is solid, and none of it is in the
// rules. It is laid out from the maze and the game's seed, so that the same game always has
// the same clutter, and so that the renderer and the HUD agree about where the signs are.

import { makeRng } from '../sim/rng.js';
import { SIGNS } from '../story.js';

const TAU = Math.PI * 2;

// What turns up in the corners, by place. The keep in the forest is a crypt, the one in the
// wasteland is a larder, the one in the tundra is an icehouse, and the one on the volcano is an oven.
const CLUTTER = {
  forest: ['barrel', 'tomb', 'pumpkin', 'mushroom', 'bones', 'crate', 'mushroom'],
  wasteland: ['barrel', 'sack', 'crate', 'sack', 'bones', 'barrel'],
  tundra: ['crate', 'crystal', 'barrel', 'snowman', 'crystal', 'sack'],
  volcano: ['barrel', 'crystal', 'crate', 'bones', 'crystal', 'sack'],
};

export function keepDecor(game) {
  if (game.decor) return game.decor;
  const M = game.maze, N = M.n, S = M.size;
  const rng = makeRng((game.seed % 100000) * 31 + 7);
  const kinds = CLUTTER[game.place] || CLUTTER.forest;
  const out = { props: [], webs: [], rugs: [], lines: [], signs: [], carpet: [], throne: null };
  const taken = new Set(game.chests.map((c) => `${c.i},${c.j}`));
  taken.add(`${M.start.i},${M.start.j}`);
  const words = SIGNS.any.concat(SIGNS[game.place] || []);
  let sign = Math.floor(rng() * words.length);
  // A rug in the middle of every room. A room is four cells, so its middle is where they meet.
  // A room with a fountain in the middle of it has no rug. It would only get wet.
  for (const r of M.rooms) {
    const c = M.center(r.i, r.j);
    const yaw = rng() < 0.5 ? 0 : Math.PI / 2;
    if (!game.fountains.some((f) => Math.hypot(f.x - c.x - S / 2, f.z - c.z - S / 2) < 1)) out.rugs.push({ x: c.x + S / 2, z: c.z + S / 2, yaw });
  }
  // Nothing for show stands where the rules have put something: a crossbow, a powder keg, a fountain.
  const inUse = (x, z) => game.forts.some((f) => Math.hypot(f.x - x, f.z - z) < f.def.radius + 0.9) || game.fountains.some((f) => Math.hypot(f.x - x, f.z - z) < 2.4);
  const onRug = (x, z) => inUse(x, z) || out.rugs.some((r) => Math.hypot(r.x - x, r.z - z) < 3.4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      if (M.inThrone(i, j)) continue;
      const c = M.center(i, j);
      const ways = M.ways(i, j);
      // The four corners of the cell. One with a wall on both sides is a proper corner. One with a
      // wall on one side is the end of a wall, which will do for leaning things against.
      const all = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => ({ sx, sz, walls: (M.way(i, j, sx, 0) ? 0 : 1) + (M.way(i, j, 0, sz) ? 0 : 1) }));
      const corners = all.filter((q) => q.walls > 0);
      const dead = ways === 1 && !taken.has(`${i},${j}`);
      for (const { sx, sz, walls } of corners) {
        // Cobwebs go up in the corner itself. The web is made to spread along +x and +z, so it is turned to face into the cell.
        if (walls === 2 && rng() < (game.place === 'forest' ? 0.7 : 0.35)) {
          const yaw = sx < 0 ? (sz < 0 ? 0 : Math.PI / 2) : sz < 0 ? -Math.PI / 2 : Math.PI;
          out.webs.push({ x: c.x + sx * (S / 2 - 0.5), z: c.z + sz * (S / 2 - 0.5), yaw });
        }
        // Clutter stands on the floor, tucked in. Dead ends are where orcs put things they mean to deal with later.
        const px = c.x + sx * (S / 2 - 1.35), pz = c.z + sz * (S / 2 - 1.35);
        if (rng() < (dead ? 0.9 : walls === 2 ? 0.45 : 0.22) && !onRug(px, pz)) {
          out.props.push({ kind: kinds[Math.floor(rng() * kinds.length)], x: px, z: pz, rot: rng.range(0, TAU), size: rng.range(0.85, 1.15) });
        }
      }
      // A washing line, across a straight piece of passage, from one wall to the other.
      const ew = M.way(i, j, 1, 0) && M.way(i, j, -1, 0) && !M.way(i, j, 0, 1) && !M.way(i, j, 0, -1);
      const ns = M.way(i, j, 0, 1) && M.way(i, j, 0, -1) && !M.way(i, j, 1, 0) && !M.way(i, j, -1, 0);
      if ((ew || ns) && out.lines.length < 3 && rng() < 0.35) out.lines.push({ x: c.x, z: c.z, yaw: ew ? Math.PI / 2 : 0 });
      // A signpost, where passages meet. It points down one of them, and is no help.
      else if (ways >= 3 && !taken.has(`${i},${j}`) && out.signs.length < 6 && rng() < 0.7) {
        // It stands in a corner of the crossing, where four passages can see it, and its arrow points down one of them.
        const { sx, sz } = all[Math.floor(rng() * 4)];
        const x = c.x + sx * (S / 2 - 1.5), z = c.z + sz * (S / 2 - 1.5);
        if (onRug(x, z)) continue;
        out.props = out.props.filter((q) => Math.hypot(q.x - x, q.z - z) > 1);
        out.signs.push({ x, z, yaw: Math.floor(rng() * 4) * (Math.PI / 2), text: words[sign++ % words.length] });
      }
    }
  }
  // The throne stands against the far wall of the throne room, facing the door, with a red carpet up to it.
  const T = M.throne;
  const mid = M.center((T.i0 + T.i1) / 2, 0);
  const back = -M.half + 2.2;
  out.throne = { x: mid.x, z: back, yaw: Math.PI };
  const door = -M.half + (T.j1 + 1) * S;
  for (let z = back + 2.2; z < door - 0.6; z += 1) out.carpet.push({ x: mid.x, z });
  game.decor = out;
  return out;
}

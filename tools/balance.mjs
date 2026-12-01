// Plays many bot games and prints how they went. low-unicorn is the unicorn's
// lowest health during a game, averaged over the games. Use it after changing config.js.
// For Guard the Unicorn there is a second table: how much harm the unicorn took in each wave,
// and how far from the unicorn the orcs of each wave were when they fell. A game that is as
// hard at the end as in the middle has numbers that stay level from the third wave on. If
// the harm drops to nothing, or the orcs fall farther and farther out, the late waves are too easy.
//   npm run balance            guard the unicorn
//   npm run balance storm      storm the fortress
//   npm run balance delve      inside the keep
import { Game } from '../src/sim/game.js';
import { runBots } from '../src/sim/bots.js';

const mode = ['storm', 'delve'].includes(process.argv[2]) ? process.argv[2] : 'guard';
const seeds = [1, 2, 3, 4, 5, 6];
console.log(mode === 'storm' ? 'Storm the Fortress. A "wave" here is a war party.' : mode === 'delve' ? 'Inside the Keep. There are no waves: avg-wave is always 1. The bots know the way through the maze, so people take longer.' : 'Guard the Unicorn.');
// In a raid, the bots are tried twice: playing as usual, and in a rush, where everyone but the
// builder goes for the fort and stays there. Bots are slow at knocking a fort down, so take the
// minutes with a pinch of salt. A game that is not over after 25 minutes counts as not won.
const plays = mode === 'storm' ? ['usual', 'rush'] : ['usual'];
console.log('difficulty players  play   idle  wins  avg-wave  low-unicorn  avg-towers  avg-minutes  dizzies  supers');
const curves = [];
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : NaN);
const cell = (v) => (Number.isNaN(v) ? '-' : v.toFixed(0)).padStart(4);
for (const difficulty of ['easy', 'normal', 'hard']) {
  for (const count of [1, 2, 4]) for (const play of plays) for (const idle of [0, 0.45]) {
    let wins = 0, waves = 0, hp = 0, towers = 0, minutes = 0, dizzies = 0, supers = 0;
    const harm = [], far = []; // for each wave, one number from every game that got that far
    for (const seed of seeds) {
      const game = new Game({ players: Array.from({ length: count }, () => ({})), difficulty, seed, mode });
      let low = game.unicorn.hp, last = game.unicorn.hp;
      const hurt = [], dist = [], falls = [];
      runBots(game, {
        idle, rush: play === 'rush',
        onStep: (g) => {
          const w = g.wave;
          if (g.unicorn.hp < low) low = g.unicorn.hp;
          if (w >= 0 && g.phase === 'wave') {
            hurt[w] = (hurt[w] || 0) + Math.max(0, last - g.unicorn.hp);
            for (const e of g.events) {
              if (e.type !== 'orcDied') continue;
              dist[w] = (dist[w] || 0) + Math.hypot(e.x - g.home.x, e.z - g.home.z);
              falls[w] = (falls[w] || 0) + 1;
            }
          }
          last = g.unicorn.hp;
        },
      });
      hurt.forEach((h, w) => { (harm[w] = harm[w] || []).push(h); });
      falls.forEach((n, w) => { if (n) (far[w] = far[w] || []).push(dist[w] / n); });
      supers += game.supers.length;
      if (game.phase === 'won') wins++;
      waves += game.wave + 1;
      hp += Math.max(0, low);
      dizzies += game.players.reduce((a, p) => a + p.stats.dizzies, 0);
      towers += game.towers.length;
      minutes += game.time / 60;
    }
    const n = seeds.length;
    console.log(
      `${difficulty.padEnd(10)} ${String(count).padEnd(8)} ${play.padEnd(6)} ${String(idle).padEnd(5)} ${`${wins}/${n}`.padEnd(5)} ${(waves / n).toFixed(1).padEnd(9)} ${(hp / n).toFixed(0).padEnd(12)} ${(towers / n).toFixed(1).padEnd(11)} ${(minutes / n).toFixed(1).padEnd(12)} ${(dizzies / n).toFixed(1).padEnd(8)} ${(supers / n).toFixed(1)}`,
    );
    curves.push(`${difficulty.padEnd(10)} ${String(count).padEnd(8)} ${String(idle).padEnd(5)} ${Array.from(harm, (h) => cell(mean(h || []))).join('')}   |${Array.from(far, (d) => cell(mean(d || []))).join('')}`);
  }
}
if (mode === 'guard') {
  console.log('\nWave by wave: the harm the unicorn took in each wave, and then how far out the orcs fell.');
  console.log('difficulty players  idle  harm in waves 1 to 10                      | how far out, waves 1 to 10');
  for (const line of curves) console.log(line);
}

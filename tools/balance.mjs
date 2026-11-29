// Plays many bot games and prints how they went. low-unicorn is the unicorn's
// lowest health during a game, averaged over the games. Use it after changing config.js.
//   npm run balance            guard the unicorn
//   npm run balance storm      storm the fortress
import { Game } from '../src/sim/game.js';
import { runBots } from '../src/sim/bots.js';

const mode = process.argv[2] === 'storm' ? 'storm' : 'guard';
const seeds = [1, 2, 3, 4, 5, 6];
console.log(mode === 'storm' ? 'Storm the Fortress. A "wave" here is a war party.' : 'Guard the Unicorn.');
// In a raid, the bots are tried twice: playing as usual, and in a rush, where everyone but the
// builder goes for the fort and stays there. Bots are slow at knocking a fort down, so take the
// minutes with a pinch of salt. A game that is not over after 25 minutes counts as not won.
const plays = mode === 'storm' ? ['usual', 'rush'] : ['usual'];
console.log('difficulty players  play   idle  wins  avg-wave  low-unicorn  avg-towers  avg-minutes  dizzies  supers');
for (const difficulty of ['easy', 'normal', 'hard']) {
  for (const count of [1, 2, 4]) for (const play of plays) for (const idle of [0, 0.45]) {
    let wins = 0, waves = 0, hp = 0, towers = 0, minutes = 0, dizzies = 0, supers = 0;
    for (const seed of seeds) {
      const game = new Game({ players: Array.from({ length: count }, () => ({})), difficulty, seed, mode });
      let low = game.unicorn.hp;
      runBots(game, { idle, rush: play === 'rush', onStep: (g) => { if (g.unicorn.hp < low) low = g.unicorn.hp; } });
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
  }
}

// Starts the game and runs the loop: title screen, play, pause, and the ending.

import { Game, yawTo } from './sim/game.js';
import { botInput, makeBot } from './sim/bots.js';
import { ANIMALS, ANIMAL_NAMES, DIFFICULTY, PLAYER, PLAYER_COLORS } from './sim/config.js';
import { Renderer, layoutViews } from './gfx/renderer.js';
import { Input, deviceInfo } from './input.js';
import { GameAudio } from './audio/audio.js';
import { Hud } from './ui/hud.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const params = new URLSearchParams(location.search);

let renderer;
try {
  renderer = new Renderer(canvas);
} catch (err) {
  $('lobby').hidden = true;
  $('fatal-text').textContent = err.message;
  $('fatal').hidden = false;
  throw err;
}

const input = new Input();
const audio = new GameAudio();
const hud = new Hud($('hud'));
input.onGesture = () => audio.resume();

const app = {
  mode: 'lobby', // lobby | playing | over
  seats: [null, null, null, null], // { device, animal, ready }
  difficulty: 'normal',
  countdown: 0,
  game: null,
  players: [], // seats in play: { device, animal, color, bot }
  paused: false,
  overTimer: 0,
  demo: null,
  demoBots: [],
  time: 0,
};
window.sacredBean = app; // handy for poking at the game from the console
app.audioState = () => (audio.ctx ? audio.ctx.state : 'off');

// ------------------------------------------------------------ saved bests

function loadBest() {
  try { return JSON.parse(localStorage.getItem('sacred-bean-best')) || {}; } catch { return {}; }
}
function saveBest(game) {
  const best = loadBest();
  const old = best[game.difficulty];
  if (!old || game.score > old.score) {
    best[game.difficulty] = { score: game.score, wave: game.wave + 1, won: game.phase === 'won' };
    try { localStorage.setItem('sacred-bean-best', JSON.stringify(best)); } catch { /* private mode */ }
    return true;
  }
  return false;
}
function showBest() {
  const b = loadBest()[app.difficulty];
  $('best').textContent = b
    ? `Best on ${DIFFICULTY[app.difficulty].label}: ${b.score} points, ${b.won ? 'unicorn saved' : `reached wave ${b.wave}`}.`
    : '';
}

// ------------------------------------------------------------------ lobby

function buildLobby() {
  const box = $('difficulty');
  for (const [key, d] of Object.entries(DIFFICULTY)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = d.label;
    b.dataset.key = key;
    b.setAttribute('aria-pressed', String(key === app.difficulty));
    // Drop focus after a click, so Space and Enter go to the game and not the button.
    b.addEventListener('click', () => { setDifficulty(key); b.blur(); });
    box.appendChild(b);
  }
  $('opt-music').addEventListener('change', (e) => { audio.setMusic(e.target.checked); e.target.blur(); });
  $('opt-sfx').addEventListener('change', (e) => { audio.setSfx(e.target.checked); e.target.blur(); });
  showBest();
  drawSeats();
}

function setDifficulty(key) {
  app.difficulty = key;
  for (const b of $('difficulty').children) b.setAttribute('aria-pressed', String(b.dataset.key === key));
  showBest();
}

function drawSeats() {
  const list = $('seats');
  list.textContent = '';
  app.seats.forEach((seat, i) => {
    const li = document.createElement('li');
    li.className = `seat ${seat ? (seat.ready ? 'ready' : 'joined') : 'empty'}`;
    const who = document.createElement('div');
    who.className = 'who';
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.background = PLAYER_COLORS[i];
    who.append(chip, seat ? ANIMAL_NAMES[seat.animal] : `Seat ${i + 1}`);
    const state = document.createElement('div');
    state.className = 'state';
    if (!seat) {
      state.textContent = 'Empty. Press your throw button to join.';
    } else {
      const k = deviceInfo(seat.device);
      state.textContent = seat.ready
        ? `${k.name}. Ready!`
        : `${k.name}. Turn to pick an animal. Press ${k.fire} when ready. ${k.build} leaves.`;
    }
    li.append(who, state);
    list.appendChild(li);
  });
}

function startDemo() {
  app.demo = new Game({ players: [{ animal: 'bunny' }, { animal: 'fox' }], difficulty: 'easy', seed: (Math.random() * 1e9) | 0 });
  app.demoBots = [makeBot(), makeBot()];
  renderer.setGame(app.demo);
}

function enterLobby() {
  app.mode = 'lobby';
  app.game = null;
  app.paused = false;
  app.countdown = 0;
  for (const s of app.seats) if (s) s.ready = false;
  $('lobby').hidden = false;
  $('hud').hidden = true;
  $('pause').hidden = true;
  $('over').hidden = true;
  audio.setIntensity(0);
  showBest();
  drawSeats();
  startDemo();
}

function updateLobby(dt) {
  let changed = false;
  for (const device of input.devices()) {
    const { edge } = input.poll(device);
    const index = app.seats.findIndex((s) => s && s.device === device);
    const seat = index >= 0 ? app.seats[index] : null;
    if (!seat) {
      if (edge.fire) {
        const free = app.seats.findIndex((s) => !s);
        if (free >= 0) {
          app.seats[free] = { device, animal: ANIMALS[free], ready: false };
          audio.resume();
          audio.play('join');
          changed = true;
        }
      }
      continue;
    }
    if (edge.fire && !seat.ready) { seat.ready = true; audio.play('ready'); changed = true; }
    else if ((edge.build || edge.back) && seat.ready) { seat.ready = false; changed = true; }
    else if (edge.build || edge.back) { app.seats[index] = null; changed = true; }
    else if (!seat.ready && (edge.left || edge.right)) {
      const n = ANIMALS.length;
      seat.animal = ANIMALS[(ANIMALS.indexOf(seat.animal) + (edge.right ? 1 : n - 1)) % n];
      audio.play('swap');
      changed = true;
    }
  }
  if (input.keyPressed('Digit1')) setDifficulty('easy');
  if (input.keyPressed('Digit2')) setDifficulty('normal');
  if (input.keyPressed('Digit3')) setDifficulty('hard');

  const joined = app.seats.filter(Boolean);
  const allReady = joined.length > 0 && joined.every((s) => s.ready);
  const status = $('lobby-status');
  if (allReady) {
    if (app.countdown <= 0) app.countdown = 3;
    const before = Math.ceil(app.countdown);
    app.countdown -= dt;
    if (Math.ceil(app.countdown) !== before) audio.play('tick');
    status.textContent = `Into the woods in ${Math.max(1, Math.ceil(app.countdown))}…`;
    if (app.countdown <= 0) {
      startGame(app.seats.map((s, i) => s && { device: s.device, animal: s.animal, color: PLAYER_COLORS[i] }).filter(Boolean));
      return;
    }
  } else {
    app.countdown = 0;
    status.textContent = joined.length
      ? 'The game starts when everyone is ready.'
      : 'Press Space, Enter, or A on a gamepad to join. Up to four can play.';
  }
  if (changed) drawSeats();

  // The demo game that plays behind the title.
  const demo = app.demo;
  if (demo.over || demo.time > 420) startDemo();
  const steps = Math.max(1, Math.ceil(dt / (1 / 45)));
  for (let i = 0; i < steps; i++) {
    app.demo.step(dt / steps, app.demoBots.map((m, k) => botInput(app.demo, k, m, dt / steps)));
  }
  renderer.handleEvents(app.demo, app.demo.events);
  app.demo.events.length = 0;
}

function orbitCam(t, radius = 16, height = 5.5) {
  const a = t * 0.07;
  const x = Math.sin(a) * radius, z = Math.cos(a) * radius;
  return { x, y: height, z, yaw: yawTo(-x, -z), pitch: -Math.atan2(height - 1.6, radius), roll: 0 };
}

// ------------------------------------------------------------------- play

function startGame(players) {
  app.players = players;
  app.game = new Game({
    players: players.map((p) => ({ animal: p.animal })),
    difficulty: app.difficulty,
    seed: Number(params.get('seed')) || (Date.now() % 2147483647),
  });
  for (const p of players) if (p.bot) p.mem = makeBot();
  renderer.setGame(app.game, players.map((p) => ({ animal: p.animal, color: p.color })));
  hud.setup(app.game, players);
  app.mode = 'playing';
  app.paused = false;
  app.overTimer = 0;
  $('lobby').hidden = true;
  $('over').hidden = true;
  $('hud').hidden = false;
  audio.setIntensity(1);
  hud.announce('Get ready', 'Hatch a dragon before the orcs come.', 4);
}

function musicLevel(game) {
  if (game.phase === 'wave') return game.wave >= game.waveCount - 1 ? 5 : 2 + Math.min(2, Math.floor(game.wave / 2.5));
  return 1;
}

function playerCam(p, t) {
  const run = Math.min(1, p.speedNow / 3);
  const bob = Math.abs(Math.sin(p.walk * 5)) * 0.05 * run;
  if (p.dizzy > 0) {
    return { x: p.x, y: 0.62, z: p.z, yaw: p.yaw + Math.sin(t * 1.7) * 0.25, pitch: 0.12 + Math.sin(t * 2.3) * 0.08, roll: Math.sin(t * 2.9) * 0.3 };
  }
  return { x: p.x, y: PLAYER.eye + bob, z: p.z, yaw: p.yaw, pitch: 0.02, roll: p.hurtFlash * Math.sin(t * 40) * 0.04 };
}

function updatePlaying(dt) {
  const game = app.game;
  let pausePressed = input.keyPressed('Escape') || input.keyPressed('KeyP');
  let quitPressed = input.keyPressed('Backspace');
  let firePressed = false;
  const inputs = app.players.map((p, i) => {
    if (p.bot) return botInput(game, i, p.mem, dt);
    const { now, edge } = input.poll(p.device);
    if (edge.pause) pausePressed = true;
    if (edge.back) quitPressed = true;
    if (edge.fire) firePressed = true;
    return now;
  });

  if (!game.over && pausePressed) {
    app.paused = !app.paused;
    $('pause').hidden = !app.paused;
  }
  if (app.paused) {
    if (quitPressed) enterLobby();
    return;
  }

  const steps = Math.max(1, Math.ceil(dt / (1 / 45)));
  for (let i = 0; i < steps; i++) game.step(dt / steps, inputs);
  renderer.handleEvents(game, game.events);
  audio.handleEvents(game.events);
  hud.handleEvents(game, game.events);
  game.events.length = 0;
  audio.setIntensity(game.over ? 1 : musicLevel(game));
  hud.update(game, dt);

  if (game.over) {
    app.overTimer += dt;
    if (app.overTimer > 2.4 && $('over').hidden) showOver(game);
    if (app.overTimer > 3.4 && firePressed) enterLobby();
  }
}

function showOver(game) {
  const won = game.phase === 'won';
  const isBest = saveBest(game);
  $('over').classList.toggle('lost', !won);
  $('over-title').textContent = won ? 'The unicorn is safe' : 'The bean is lost';
  $('over-text').textContent = won
    ? 'The orcs went home. The bean is gone for good. The unicorn burps, unrepentant.'
    : `The orcs got their bean back on wave ${game.wave + 1}. It was a little chewed.`;
  $('over-score').textContent = `Score: ${game.score}.${isBest ? ' A new best!' : ''}`;
  const table = $('over-stats');
  table.textContent = '';
  const head = table.insertRow();
  for (const h of ['', 'Orcs fluffed', 'Beans grabbed', 'Dragons built', 'Friends helped']) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = h;
    head.appendChild(th);
  }
  game.players.forEach((p, i) => {
    const row = table.insertRow();
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = ANIMAL_NAMES[p.animal];
    th.style.borderLeft = `0.6em solid ${app.players[i].color}`;
    th.style.paddingLeft = '0.4em';
    row.appendChild(th);
    for (const v of [p.stats.kills, p.stats.beans, p.stats.built, p.stats.helps]) row.insertCell().textContent = v;
  });
  $('over-prompt').textContent = 'Press your throw button to go back to camp.';
  $('over').hidden = false;
}

// ------------------------------------------------------------------- loop

let last = performance.now() / 1000;
function frame(ms) {
  const now = ms / 1000;
  const dt = Math.min(0.1, Math.max(0.001, now - last));
  last = now;
  app.time += dt;
  const w = window.innerWidth, h = window.innerHeight;

  if (app.mode === 'lobby') {
    updateLobby(dt);
    if (app.mode === 'lobby') {
      renderer.render(app.demo, [{ x: 0, y: 0, w, h, cam: orbitCam(app.time), player: -1 }], app.time, dt);
    }
  }
  if (app.mode === 'playing') {
    updatePlaying(dt);
  }
  if (app.mode === 'playing') {
    const game = app.game;
    const step = app.paused ? 0 : dt;
    if (app.debugCam) {
      hud.layout([], app.players.length);
      const cam = typeof app.debugCam === 'function' ? app.debugCam(game) : app.debugCam;
      renderer.render(game, [{ x: 0, y: 0, w, h, cam, player: -1 }], app.time, step);
    } else if ((game.over && app.overTimer > 1.2) || params.get('view') === 'orbit') {
      hud.layout([], app.players.length);
      renderer.render(game, [{ x: 0, y: 0, w, h, cam: orbitCam(app.time, Number(params.get('r')) || 19, Number(params.get('h')) || 8), player: -1 }], app.time, step);
    } else {
      const n = app.players.length;
      const rects = layoutViews(n, w, h);
      hud.layout(rects, n);
      const views = rects.map((r, i) => ({
        ...r,
        player: i < n ? i : -1,
        cam: i < n ? playerCam(game.players[i], app.time) : orbitCam(app.time, 20, 9),
      }));
      renderer.render(game, views, app.time, step);
    }
  }
  input.endFrame();
  requestAnimationFrame(frame);
}

buildLobby();
if (params.has('demo')) {
  // Testing aid: ?demo=2 starts a game played by bots. &t=60 skips ahead a minute.
  // &view=orbit watches from above instead of through the players' eyes.
  const n = Math.max(1, Math.min(4, Number(params.get('demo')) || 2));
  if (DIFFICULTY[params.get('difficulty')]) app.difficulty = params.get('difficulty');
  startGame(Array.from({ length: n }, (_, i) => ({ device: i === 0 ? 'kb1' : i === 1 ? 'kb2' : `pad${i - 2}`, animal: ANIMALS[i], color: PLAYER_COLORS[i], bot: true })));
  const skip = Number(params.get('t')) || 0;
  for (let i = 0; i < skip * 60 && !app.game.over; i++) {
    app.game.step(1 / 60, app.players.map((p, k) => botInput(app.game, k, p.mem, 1 / 60)));
    app.game.events.length = 0;
  }
} else {
  enterLobby();
}
requestAnimationFrame(frame);

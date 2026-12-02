// Starts the game and runs the loop: title screen, play, pause, and the ending.

import { Game, yawTo } from './sim/game.js';
import { botInput, makeBot } from './sim/bots.js';
import {
  ANIMALS, ANIMAL_NAMES, CAMERA, DIFFICULTY, FORT, MODES, MODE_ORDER, PLACES, PLACE_ORDER, PLAYER, PLAYER_COLORS,
  POWERS, SUPER, UPGRADES, UPGRADE_ORDER,
} from './sim/config.js';
import { STORY, FACTS, ending, chapters, pickOne } from './story.js';
import { Renderer, layoutViews } from './gfx/renderer.js';
import { Input, deviceInfo } from './input.js';
import { GameAudio, THEMES } from './audio/audio.js';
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
  seats: [null, null, null, null], // { device, animal, view, ready }
  difficulty: 'normal',
  place: 'forest',
  quest: 'guard', // which game: 'guard' the unicorn, or 'storm' the fortress
  briefing: false, // the story card is up, and the game has not begun
  briefTime: 0,
  steady: false, // no camera bob, shake, or sway
  views: {}, // each device's last choice of view: 'eyes' or 'behind'
  countdown: 0,
  screen: 'players', // the title page's screens: 'players', then 'level'
  row: 1, // which row of choices on the level screen the players' buttons are on: place, part, or orcs
  help: false, // the controls and settings are showing
  setting: 0, // which of the settings the players' buttons are on, while they are showing
  chosen: false, // somebody has picked a place or a part by hand, so the story does not pick for them
  game: null,
  players: [], // seats in play: { device, animal, color, view, bot }
  paused: false,
  overTimer: 0,
  demo: null,
  demoBots: [],
  time: 0,
};
window.sacredBean = app; // handy for poking at the game from the console
app.audioState = () => (audio.ctx ? audio.ctx.state : 'off');
app.hud = hud;
app.audio = audio;

// ------------------------------------------------------------ saved bests

function loadBest() {
  try { return JSON.parse(localStorage.getItem('sacred-bean-best')) || {}; } catch { return {}; }
}
// Bests are kept for each game and each level of anger. Guard the Unicorn uses the plain names it always had.
const bestKey = (quest, difficulty) => (quest === 'guard' ? difficulty : `${quest}:${difficulty}`);
function saveBest(game) {
  const best = loadBest();
  const key = bestKey(game.mode, game.difficulty);
  const old = best[key];
  if (!old || game.score > old.score) {
    best[key] = { score: game.score, wave: game.wave + 1, won: game.phase === 'won' };
    try { localStorage.setItem('sacred-bean-best', JSON.stringify(best)); } catch { /* private mode */ }
    return true;
  }
  return false;
}
function showBest() {
  const b = loadBest()[bestKey(app.quest, app.difficulty)];
  const how = !b ? '' : app.quest === 'delve' ? (b.won ? 'bean taken' : 'thrown out') : app.quest === 'storm'
    ? (b.won ? 'got inside the keep' : `held out for ${b.wave} war parties`)
    : (b.won ? 'unicorn saved' : `reached wave ${b.wave}`);
  $('best').textContent = b ? `Best at ${MODES[app.quest].name} on ${DIFFICULTY[app.difficulty].label}: ${b.score} points, ${how}.` : '';
}

// ------------------------------------------------------------ the story so far

const CHAPTERS = chapters(PLACE_ORDER, MODE_ORDER);
const PART_NAMES = ['Part one', 'Part two', 'Part three'];

function loadStory() {
  try { return JSON.parse(localStorage.getItem('sacred-bean-story')) || {}; } catch { return {}; }
}
function saveChapter(place, quest) {
  const done = loadStory();
  done[`${place}:${quest}`] = true;
  try { localStorage.setItem('sacred-bean-story', JSON.stringify(done)); } catch { /* private mode */ }
}
// The part of the story that comes after this one, or null at the very end.
function nextChapter(place, quest) {
  const i = CHAPTERS.findIndex((c) => c.place === place && c.mode === quest);
  return CHAPTERS[i + 1] || null;
}

// ------------------------------------------------------------ saved choices

const VIEW_NAMES = { eyes: 'Through your eyes', behind: 'From behind' };

function loadPrefs() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('sacred-bean-prefs')) || {}; } catch { /* private mode */ }
  if (PLACES[saved.place]) app.place = saved.place;
  if (MODES[saved.quest]) app.quest = saved.quest;
  app.steady = !!saved.steady;
  for (const [device, view] of Object.entries(saved.views || {})) if (VIEW_NAMES[view]) app.views[device] = view;
  // Links can set these too: ?place=tundra&steady=1&view=behind
  if (PLACES[params.get('place')]) app.place = params.get('place');
  if (MODES[params.get('mode')]) app.quest = params.get('mode');
  if (params.has('steady')) app.steady = params.get('steady') !== '0';
}
function savePrefs() {
  try {
    localStorage.setItem('sacred-bean-prefs', JSON.stringify({ place: app.place, quest: app.quest, steady: app.steady, views: app.views }));
  } catch { /* private mode */ }
}

// ------------------------------------------------------------------ lobby

// The settings, in the order they are listed under the controls. Each is a checkbox, for a
// mouse, and the players' buttons can tick it too.
const SETTINGS = [
  { id: 'opt-steady', set: (on) => { app.steady = on; savePrefs(); } },
  { id: 'opt-music', set: (on) => audio.setMusic(on) },
  { id: 'opt-sfx', set: (on) => audio.setSfx(on) },
];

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
  const quests = $('mode');
  for (const key of MODE_ORDER) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = MODES[key].name;
    b.dataset.key = key;
    b.addEventListener('click', () => { app.chosen = true; setQuest(key); b.blur(); });
    quests.appendChild(b);
  }
  const places = $('place');
  for (const key of PLACE_ORDER) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = key;
    b.addEventListener('click', () => { app.chosen = true; setPlace(key); b.blur(); });
    places.appendChild(b);
  }
  setPlace(app.place, false);
  setQuest(app.quest, false);
  $('opt-steady').checked = app.steady;
  SETTINGS.forEach((s, i) => $(s.id).addEventListener('change', (e) => {
    s.set(e.target.checked);
    app.setting = i;
    showScreen();
    e.target.blur();
  }));
  $('help-toggle').addEventListener('click', (e) => { toggleHelp(); e.target.blur(); });
  $('btn-back').addEventListener('click', (e) => { backToPlayers(); e.target.blur(); });
  $('btn-start').addEventListener('click', (e) => { if (app.countdown <= 0) app.countdown = 3; e.target.blur(); });
  showBest();
  drawSeats();
  showScreen();
}

// Which of the title page's screens is showing.
function showScreen() {
  $('screen-players').hidden = app.help || app.screen !== 'players';
  $('screen-level').hidden = app.help || app.screen !== 'level';
  $('screen-help').hidden = !app.help;
  for (const li of $('steps').children) {
    if (!app.help && li.dataset.screen === app.screen) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  }
  $('help-toggle').textContent = app.help ? 'Back to the game' : 'Controls and settings';
  $('help-toggle').setAttribute('aria-pressed', String(app.help));
  $('help-hint').hidden = app.help;
  [...document.querySelectorAll('#screen-level .pick-row')].forEach((row, i) => row.classList.toggle('on', i === app.row));
  SETTINGS.forEach((s, i) => $(s.id).parentElement.classList.toggle('on', i === app.setting));
}

function toggleHelp() {
  app.help = !app.help;
  app.setting = 0;
  app.countdown = 0;
  showScreen();
}

function backToPlayers() {
  app.screen = 'players';
  app.countdown = 0;
  for (const s of app.seats) if (s) s.ready = false;
  drawSeats();
  showScreen();
}

// Everybody is ready. On to the screen where the team picks its level. Unless somebody has
// picked by hand already, the story picks: the first part that has not been won yet.
function toLevelScreen() {
  app.screen = 'level';
  app.row = 1;
  app.countdown = 0;
  if (!app.chosen && !params.has('place') && !params.has('mode')) {
    const done = loadStory();
    const next = CHAPTERS.find((c) => !done[`${c.place}:${c.mode}`]);
    if (next) { setPlace(next.place); setQuest(next.mode); }
  }
  drawTale();
  showScreen();
}

// The players' buttons change one of the rows on the level screen: the place, the part, or the orcs.
function changeRow(row, step) {
  const turn = (list, now) => list[(list.indexOf(now) + step + list.length) % list.length];
  app.chosen = true;
  if (row === 0) setPlace(turn(PLACE_ORDER, app.place));
  else if (row === 1) setQuest(turn(MODE_ORDER, app.quest));
  else setDifficulty(turn(Object.keys(DIFFICULTY), app.difficulty));
}

function setDifficulty(key) {
  app.difficulty = key;
  for (const b of $('difficulty').children) b.setAttribute('aria-pressed', String(b.dataset.key === key));
  drawOrcs();
  showBest();
}

// Picks where to play. The game behind the title moves there too, as a preview.
function setPlace(key, restart = true) {
  const changed = app.place !== key;
  app.place = key;
  audio.setPlace(key); // every place has its own tune
  savePrefs();
  drawTale();
  if (restart && changed && app.mode === 'lobby') startDemo();
}

// Picks which game to play: guard the unicorn, or storm the fortress.
function setQuest(key, restart = true) {
  const changed = app.quest !== key;
  app.quest = key;
  savePrefs();
  drawTale();
  showBest();
  if (restart && changed && app.mode === 'lobby') startDemo();
}

// The goal, the story for the place and game that are picked, and which parts have been won.
function drawTale() {
  const done = loadStory();
  // The parts of this place's story, in order. The first one not yet won is marked as next.
  const nextHere = MODE_ORDER.find((m) => !done[`${app.place}:${m}`]);
  [...$('mode').children].forEach((b, i) => {
    const key = b.dataset.key;
    b.setAttribute('aria-pressed', String(key === app.quest));
    b.textContent = `${i + 1}. ${MODES[key].name}${done[`${app.place}:${key}`] ? ' ★' : ''}`;
    if (key === nextHere) {
      const tag = document.createElement('span');
      tag.className = 'next';
      tag.textContent = 'next';
      b.appendChild(tag);
    }
  });
  for (const b of $('place').children) {
    const key = b.dataset.key;
    b.setAttribute('aria-pressed', String(key === app.place));
    const won = MODE_ORDER.filter((m) => done[`${key}:${m}`]).length;
    b.textContent = PLACES[key].name;
    const pips = document.createElement('span');
    pips.className = 'pips';
    pips.textContent = '★'.repeat(won) + '☆'.repeat(MODE_ORDER.length - won);
    pips.title = `${won} of ${MODE_ORDER.length} parts of the story won here`;
    b.appendChild(pips);
  }
  const tale = STORY[app.place][app.quest];
  $('goal').textContent = MODES[app.quest].goal;
  $('tale-title').textContent = `${PLACES[app.place].name}, ${PART_NAMES[MODE_ORDER.indexOf(app.quest)].toLowerCase()} of three: ${tale.title}${done[`${app.place}:${app.quest}`] ? ' ★' : ''}`;
  $('tale-text').textContent = tale.intro[0];
  drawEffects($('place-effects'), app.place);
  drawOrcs();
  $('tune').textContent = `The music here is called “${THEMES[app.place].name}”.`;
}

// How angry the orcs are, in a line.
function drawOrcs() {
  const d = DIFFICULTY[app.difficulty];
  const b = document.createElement('b');
  b.textContent = `${d.label} orcs.`;
  $('orcs-text').replaceChildren(b, ` ${d.text}`);
}

// What a place does for the team, and what it does to it.
function drawEffects(box, place) {
  const P = PLACES[place];
  box.textContent = '';
  for (const [cls, mark, part] of [['buff', 'Helps', P.buff], ['debuff', 'Hinders', P.debuff]]) {
    const row = document.createElement('span');
    row.className = cls;
    const b = document.createElement('b');
    b.textContent = `${mark}: ${part.name}.`;
    row.append(b, ` ${part.text}`);
    box.appendChild(row);
  }
}

function hint(parent, key, text) {
  const k = document.createElement('kbd');
  k.textContent = key;
  parent.append(k, ` ${text} `);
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
    li.append(who, state);
    if (!seat) {
      state.textContent = 'Empty';
    } else {
      const k = deviceInfo(seat.device);
      state.textContent = seat.ready ? `${k.name}. Ready!` : `${k.name}. ${VIEW_NAMES[seat.view]}.`;
      // What this animal can do, in a line, so that picking one is more than picking a color.
      const P = POWERS[seat.animal];
      const power = document.createElement('div');
      power.className = 'power';
      power.title = P.text;
      const name = document.createElement('b');
      name.textContent = P.name;
      power.append(name, ` ${P.short} ${P.trait}`);
      li.append(power);
      if (!seat.ready) {
        const hints = document.createElement('div');
        hints.className = 'hints';
        hint(hints, k.turn, 'animal');
        hint(hints, k.view, 'view');
        hint(hints, k.fire, 'ready');
        li.append(hints);
      }
    }
    list.appendChild(li);
  });
}

function startDemo() {
  app.demo = new Game({ players: [{ animal: 'bunny' }, { animal: 'fox' }], difficulty: 'easy', place: app.place, mode: app.quest, seed: (Math.random() * 1e9) | 0 });
  app.demoBots = [makeBot(), makeBot()];
  renderer.setGame(app.demo);
}

function enterLobby() {
  app.mode = 'lobby';
  app.game = null;
  app.paused = false;
  app.countdown = 0;
  // Back from a game, the team is still sitting down, so it goes straight to picking a level.
  const seated = app.seats.some(Boolean);
  for (const s of app.seats) if (s) s.ready = seated;
  app.screen = seated ? 'level' : 'players';
  app.help = false;
  $('lobby').hidden = false;
  $('hud').hidden = true;
  $('pause').hidden = true;
  $('over').hidden = true;
  $('brief').hidden = true;
  app.briefing = false;
  audio.setIntensity(0);
  audio.setPlace(app.place);
  showBest();
  drawTale();
  drawSeats();
  showScreen();
  startDemo();
}

function updateLobby(dt) {
  let changed = false;
  let helpPressed = input.keyPressed('KeyH');
  const polls = input.devices().map((device) => ({ device, edge: input.poll(device).edge }));
  for (const { edge } of polls) if (edge.pause) helpPressed = true;
  const helpWas = app.help;
  if (helpPressed) toggleHelp();
  else if (app.help && polls.some(({ edge }) => edge.back || edge.build)) toggleHelp();

  if (app.help !== helpWas) {
    // The button that put the controls up, or away, has done its job. It must not also go
    // back a screen, or take its player out of a seat.
  } else if (app.help) {
    // The controls are showing. Nothing else happens until they are put away, but anybody
    // can change a setting, joined or not: pick one, and throw to tick it or clear it.
    for (const { edge } of polls) {
      if (edge.up || edge.down) {
        app.setting = (app.setting + (edge.down ? 1 : SETTINGS.length - 1)) % SETTINGS.length;
        audio.play('swap');
        showScreen();
      } else if (edge.fire || edge.left || edge.right) {
        const s = SETTINGS[app.setting], box = $(s.id);
        box.checked = !box.checked;
        s.set(box.checked);
        audio.play('swap');
      }
    }
  } else if (app.screen === 'players') {
    for (const { device, edge } of polls) {
      const index = app.seats.findIndex((s) => s && s.device === device);
      const seat = index >= 0 ? app.seats[index] : null;
      if (!seat) {
        if (edge.fire) {
          const free = app.seats.findIndex((s) => !s);
          if (free >= 0) {
            app.seats[free] = { device, animal: ANIMALS[free], view: app.views[device] || 'eyes', ready: false };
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
      } else if (!seat.ready && edge.jump) {
        seat.view = seat.view === 'eyes' ? 'behind' : 'eyes';
        app.views[device] = seat.view;
        savePrefs();
        audio.play('swap');
        changed = true;
      }
    }
    const joined = app.seats.filter(Boolean);
    $('lobby-status').textContent = joined.length
      ? 'Press throw again when you are ready. When everybody is, you pick where to go.'
      : 'Press Space, Enter, or A on a gamepad to join. Up to four can play.';
    if (joined.length > 0 && joined.every((s) => s.ready)) { toLevelScreen(); changed = true; }
  } else {
    // Picking a level. Anybody who has joined can change it, start the game, or go back.
    for (const { device, edge } of polls) {
      if (!app.seats.some((s) => s && s.device === device)) continue;
      if (edge.back || edge.build) {
        if (app.countdown > 0) app.countdown = 0; else backToPlayers();
        changed = true;
      } else if (edge.fire) {
        if (app.countdown <= 0) { app.countdown = 3; audio.play('ready'); }
      } else if (app.countdown > 0) {
        // Too late to change anything now.
      } else if (edge.up || edge.down) {
        app.row = (app.row + (edge.down ? 1 : 2)) % 3;
        audio.play('swap');
        showScreen();
      } else if (edge.left || edge.right) {
        changeRow(app.row, edge.right ? 1 : -1);
        audio.play('swap');
      }
    }
    if (input.keyPressed('Digit1')) setDifficulty('easy');
    if (input.keyPressed('Digit2')) setDifficulty('normal');
    if (input.keyPressed('Digit3')) setDifficulty('hard');
    const status = $('level-status');
    if (app.screen !== 'level') {
      // Somebody went back.
    } else if (app.countdown > 0) {
      const before = Math.ceil(app.countdown);
      app.countdown -= dt;
      if (Math.ceil(app.countdown) !== before) audio.play('tick');
      status.textContent = `Off to the ${PLACES[app.place].name} in ${Math.max(1, Math.ceil(app.countdown))}…`;
      if (app.countdown <= 0) {
        startGame(app.seats.map((s, i) => s && { device: s.device, animal: s.animal, view: s.view, color: PLAYER_COLORS[i] }).filter(Boolean));
        return;
      }
    } else {
      status.textContent = 'Walk forward or back to pick a row, and turn to change it. Throw to start. Build to go back.';
    }
  }
  if (changed) drawSeats();

  // The demo game that plays behind the title.
  const demo = app.demo;
  if (demo.over || demo.time > 420) startDemo();
  const steps = Math.max(1, Math.ceil(dt / (1 / 45)));
  try {
    for (let i = 0; i < steps; i++) {
      app.demo.step(dt / steps, app.demoBots.map((m, k) => botInput(app.demo, k, m, dt / steps)));
    }
    renderer.handleEvents(app.demo, app.demo.events);
  } finally {
    app.demo.events.length = 0; // see the same thing in updatePlaying
  }
}

// A camera that circles slowly around (cx, cz), looking at a spot `look` high.
function orbitCam(t, radius = 16, height = 5.5, cx = 0, cz = 0, look = 1.6) {
  const a = t * 0.07;
  const x = Math.sin(a) * radius, z = Math.cos(a) * radius;
  return { x: cx + x, y: height, z: cz + z, yaw: yawTo(-x, -z), pitch: -Math.atan2(height - look, radius), roll: 0 };
}

// What the story card shows behind it: the thing the game is about. The unicorn you must
// protect, or the keep you must knock down. It swings back and forth so the fort is seen from the front.
// Inside the keep there is a roof, so to speak. The cameras that watch from outside look down
// on the maze from high above it: higher, the bigger the maze is.
const mazeCam = (t, game) => orbitCam(t, game.maze.half * 0.7, game.maze.half * 1.8, 0, 0, 0);

function briefCam(game, t) {
  if (game.delve) return mazeCam(t * 3, game);
  // Both cameras look down past their subject, which lifts it clear of the card.
  if (!game.storm) return orbitCam(t * 3, 8.5, 3.2, game.home.x, game.home.z, -1.5);
  const a = Math.sin(t * 0.25) * 0.7;
  const x = Math.sin(a) * 34, z = Math.cos(a) * 34;
  return { x: FORT.keep.x + x, y: 9, z: FORT.keep.z + z, yaw: yawTo(-x, -z), pitch: -0.2, roll: 0 };
}

// ------------------------------------------------------------------- play

function startGame(players) {
  app.players = players;
  app.game = new Game({
    players: players.map((p) => ({ animal: p.animal })),
    difficulty: app.difficulty,
    place: app.place,
    mode: app.quest,
    seed: Number(params.get('seed')) || (Date.now() % 2147483647),
    upgrades: startUpgrades(),
  });
  for (const p of players) if (p.bot) p.mem = makeBot();
  renderer.setGame(app.game, players.map((p) => ({ animal: p.animal, color: p.color })));
  hud.setup(app.game, players);
  app.mode = 'playing';
  app.paused = false;
  app.overTimer = 0;
  $('lobby').hidden = true;
  $('over').hidden = true;
  audio.setPlace(app.game.place);
  audio.setIntensity(1);
  // People get the story first. Bots do not read.
  if (players.some((p) => !p.bot) || params.get('brief') === '1') showBrief();
  else beginPlay();
}

// A testing aid: ?upgrades=all starts with every upgrade, and ?upgrades=frost,barricade with those.
function startUpgrades() {
  const want = params.get('upgrades');
  if (!want) return [];
  return want === 'all' ? UPGRADE_ORDER : want.split(',').filter((id) => UPGRADES[id]);
}

const GOALS = {
  guard: 'Your job: protect the pink unicorn. Throw fluff at the orcs, and hatch dragons to help. If the unicorn runs out of health, the orcs take their bean back and you lose.',
  delve: 'Your job: take the unicorn through the keep to the bean. The chief is sitting on it, in the throne room at the far end, and the door is locked. Find the captain who has the key. Look out for chests. The unicorn follows whoever is nearest, and the orcs go for it, as they always do. If the unicorn runs out of health, you lose.',
  storm: 'Your job: get inside the keep, where the green bean glows. Knock down the gate, break down the keep\u2019s door, and walk in. Orcs will march out of the gate to get the unicorn, so somebody has to guard it. If the unicorn runs out of health, you lose.',
};

// The parts of a place's story, in a row, with the one being played marked. It goes on the
// story card before a game and on the card after it, so that it is always plain where the
// team is in the story and what comes next.
function drawPath(box, place, here) {
  const done = loadStory();
  box.textContent = '';
  MODE_ORDER.forEach((mode, i) => {
    const li = document.createElement('li');
    const won = !!done[`${place}:${mode}`];
    li.className = mode === here ? 'here' : won ? 'done' : '';
    li.textContent = `${i + 1}. ${MODES[mode].name}${won ? ' \u2605' : ''}`;
    if (mode === here) li.setAttribute('aria-current', 'step');
    box.appendChild(li);
  });
}

// The story card: what has happened, what to do about it, and which buttons do what.
function showBrief() {
  const tale = STORY[app.place][app.quest];
  app.briefing = true;
  app.briefTime = 0;
  $('hud').hidden = true;
  $('brief-part').textContent = `${PLACES[app.place].name}. ${PART_NAMES[MODE_ORDER.indexOf(app.quest)]} of ${['none', 'one', 'two', 'three'][MODE_ORDER.length]}.`;
  drawPath($('brief-path'), app.place, app.quest);
  $('brief-title').textContent = tale.title;
  $('brief-text').textContent = tale.intro.join(' ');
  $('brief-goal').textContent = GOALS[app.quest];
  drawEffects($('brief-effects'), app.place);
  const keys = $('brief-keys');
  keys.textContent = '';
  for (const p of app.players) {
    const k = deviceInfo(p.device);
    const li = document.createElement('li');
    li.append(`${ANIMAL_NAMES[p.animal]}, ${k.name.toLowerCase()}: `);
    hint(li, k.move, 'move');
    hint(li, k.fire, 'throw');
    hint(li, k.build, 'build');
    hint(li, k.swap, 'swap what you build');
    hint(li, k.jump, 'jump');
    hint(li, k.power, POWERS[p.animal].name.toLowerCase());
    keys.appendChild(li);
  }
  $('brief-prompt').textContent = 'Press your throw button to begin.';
  $('brief').hidden = false;
}

function beginPlay() {
  app.briefing = false;
  $('brief').hidden = true;
  $('hud').hidden = false;
  const P = PLACES[app.game.place];
  const here = `${P.buff.name}: ${P.buff.text} ${P.debuff.name}: ${P.debuff.text}`;
  if (app.game.delve) hud.announce('Inside the keep', 'The unicorn is coming with you. Keep it safe, and find the captain who has the key.', 6, STORY[app.game.place].delve.intro[0]);
  else if (app.game.storm) hud.announce('Get ready', 'Hatch a dragon to guard the unicorn. The fort is the red squares on your radar.', 6, here);
  else hud.announce('Protect the unicorn', 'Hatch a dragon before the orcs come.', 6, here);
}

function musicLevel(game) {
  if (game.phase !== 'wave') return 1;
  if (game.delve) {
    // Quiet while the orcs are, and louder with every one that is awake. The chief is the loudest of all.
    const awake = game.orcs.filter((o) => !o.asleep);
    return awake.some((o) => o.def.boss) ? 5 : Math.min(4, 1 + Math.ceil(awake.length / 3));
  }
  if (game.storm) return game.orcs.some((o) => o.def.boss) ? 5 : 2 + Math.min(2, Math.floor(game.wave / 3));
  return game.wave >= game.waveCount - 1 ? 5 : 2 + Math.min(2, Math.floor(game.wave / 2.5));
}

// Where the camera sits for a player on a super dragon, as [how far behind the rider, how far
// above]. Through the rider's eyes it is a little in front, and high enough to see over the
// three heads. The view from behind is from high above the saddle, because from any lower
// the dragon itself hides the orcs that the rider is aiming at.
const RIDE_CAM = { eyes: [-1.7, PLAYER.eye + 2.7], behind: [1, 11.5] };
// And for a player in a cannon, the same way.
const GUN_CAM = { eyes: [0.3, PLAYER.eye + 1.0], behind: [4.4, 4.6] };

// Where a player's camera is. Two things make it gentler for anyone who gets queasy:
// the "steady" setting, which takes out every bob, shake, and sway, and the view from
// behind, which is always steady and keeps the animal on screen as a fixed point to look at.
function playerCam(game, p, seat, t, dt) {
  const behind = seat.view === 'behind';
  if (p.riding != null && !game.delve) {
    // On a super dragon the camera is always steady. It looks straight down at the spot on the
    // ground the rider is aiming at, so the middle of the view is where the fluff will land.
    seat.camY = p.y;
    const ahead = SUPER.ride.aim.ahead;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const [back, up] = behind ? RIDE_CAM.behind : RIDE_CAM.eyes;
    const y = p.y + up;
    return { x: p.x - fx * back, y, z: p.z - fz * back, yaw: p.yaw, pitch: -Math.atan2(y, ahead + back), roll: 0 };
  }
  if (p.manning != null) {
    // In a cannon the camera is steady too, and it looks at the spot on the ground that the
    // cannon is aimed at: the middle of the view is where the fluff will land. Through the
    // gunner's eyes it sits a little above the horn, so the horn does not hide the orcs.
    seat.camY = p.y;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const [back, up] = behind ? GUN_CAM.behind : GUN_CAM.eyes;
    const y = p.y + up;
    return { x: p.x - fx * back, y, z: p.z - fz * back, yaw: p.yaw, pitch: -Math.atan2(y, p.aimDist + back), roll: 0 };
  }
  const steady = app.steady || behind;
  // A steady camera rides only part of the way up a jump, and eases to its new height.
  const ground = game.groundAt(p);
  const want = steady ? ground + (p.y - ground) * 0.35 : p.y;
  if (seat.camY == null || !steady) seat.camY = want;
  else seat.camY += (want - seat.camY) * (1 - Math.exp(-9 * dt));
  const lift = seat.camY;

  if (behind) {
    // Inside the keep, the camera comes in closer rather than end up on the far side of a wall,
    // and it glides there: see followRoom.
    seat.camBack = game.delve ? game.followRoom(p, seat.camBack, dt) : null;
    const back = seat.camBack ?? CAMERA.back;
    let x = p.x + Math.sin(p.yaw) * back, z = p.z + Math.cos(p.yaw) * back;
    const d = Math.hypot(x, z), max = game.arena.radius + 2.2; // stay out of the tree trunks
    if (d > max) { x *= max / d; z *= max / d; }
    return { x, y: 2.4 + lift, z, yaw: p.yaw, pitch: -0.22, roll: 0 };
  }
  if (p.dizzy > 0) {
    if (steady) return { x: p.x, y: 0.62 + lift, z: p.z, yaw: p.yaw, pitch: 0.12, roll: 0 };
    return { x: p.x, y: 0.62 + lift, z: p.z, yaw: p.yaw + Math.sin(t * 1.7) * 0.25, pitch: 0.12 + Math.sin(t * 2.3) * 0.08, roll: Math.sin(t * 2.9) * 0.3 };
  }
  // On a super dragon inside the keep, the rider looks out over its heads, and down a little.
  if (p.riding != null) return { x: p.x, y: PLAYER.eye + p.y + 1.25, z: p.z, yaw: p.yaw, pitch: -0.14, roll: 0 };
  if (steady) return { x: p.x, y: PLAYER.eye + lift, z: p.z, yaw: p.yaw, pitch: 0.02, roll: 0 };
  const run = p.vy === 0 ? Math.min(1, p.speedNow / 3) : 0;
  const bob = Math.abs(Math.sin(p.walk * 5)) * 0.05 * run;
  return { x: p.x, y: PLAYER.eye + lift + bob, z: p.z, yaw: p.yaw, pitch: 0.02, roll: p.hurtFlash * Math.sin(t * 40) * 0.04 };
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

  if (app.briefing) {
    // The card stays up for a moment at least, so that nobody skips it by accident.
    app.briefTime += dt;
    if (quitPressed) enterLobby();
    else if (firePressed && app.briefTime > 0.8) beginPlay();
    return;
  }
  if (!game.over && pausePressed) {
    app.paused = !app.paused;
    $('pause').hidden = !app.paused;
    $('pause-upgrades').textContent = `You have ${game.upgrades.length} of the ${UPGRADE_ORDER.length} upgrades. Here is the whole tree.`;
    $('pause-tree').innerHTML = hud.treeHtml(game);
    $('pause-supers').textContent = game.supers.length ? `Your super ${game.supers.length > 1 ? 'dragons are' : 'dragon is'} ${game.supers.map((sd) => hud.nameOf(sd)).join(' and ')}.` : '';
    if (app.paused) $('pause-fact').textContent = pickOne(FACTS);
  }
  if (app.paused) {
    if (quitPressed) enterLobby();
    return;
  }

  const steps = Math.max(1, Math.ceil(dt / (1 / 45)));
  try {
    for (let i = 0; i < steps; i++) game.step(dt / steps, inputs);
    renderer.handleEvents(game, game.events);
    audio.handleEvents(game.events);
    hud.handleEvents(game, game.events);
  } finally {
    // Whatever went wrong, these events are done with. Left in the list, they would be
    // played again on every frame after this one.
    game.events.length = 0;
  }
  audio.setIntensity(game.over ? 1 : musicLevel(game));
  // The words on screen are kept apart from the rules: a bug in them must not stop the game
  // from ending, or from being left.
  guard('words on screen', () => hud.update(game, dt));

  if (game.over) {
    app.overTimer += dt;
    if (app.overTimer > 2.4 && $('over').hidden) showOver(game);
    if (app.overTimer > 3.4 && quitPressed) enterLobby();
    else if (app.overTimer > 3.4 && firePressed) {
      // On with the story: the next part after a win, and the same part again after a loss.
      if (app.after === 'camp') enterLobby(); else startGame(app.players);
    }
  }
}

function showOver(game) {
  const won = game.phase === 'won';
  const isBest = saveBest(game);
  const end = ending(game);
  $('over').classList.toggle('lost', !won);
  $('over-title').textContent = end.title;
  $('over-text').textContent = end.text;
  $('over-score').textContent = `Score: ${game.score}.${isBest ? ' A new best!' : ''}`;
  // Winning a part of the story marks it, and lines up the next part.
  const next = won ? nextChapter(game.place, game.mode) : null;
  if (won) saveChapter(game.place, game.mode);
  drawPath($('over-path'), game.place, game.mode);
  if (next) { app.place = next.place; app.quest = next.mode; savePrefs(); }
  app.after = next ? 'next' : won ? 'camp' : 'again';
  const table = $('over-stats');
  table.textContent = '';
  const head = table.insertRow();
  const heads = ['', 'Orcs fluffed', 'Beans grabbed', 'Things built', 'Sidekicks', 'Super dragons', 'Dragon rides', 'Powerups', 'Friends helped'];
  if (game.storm) heads.push('Fort smashed');
  for (const h of heads) {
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
    const cells = [p.stats.kills, p.stats.beans, p.stats.built, p.stats.sidekicks, p.stats.supers, p.stats.rides, p.stats.powerups, p.stats.helps];
    if (game.storm) cells.push(Math.round(p.stats.smashed));
    for (const v of cells) row.insertCell().textContent = v;
  });
  const where = next ? `${next.place === game.place ? '' : `the ${PLACES[next.place].name}, `}part ${['one', 'two', 'three'][MODE_ORDER.indexOf(next.mode)]} of three, ${MODES[next.mode].name}` : '';
  $('over-prompt').textContent = next
    ? `Next in the story: ${where}. Press your throw button to go on. Press Backspace or B to go back to camp.`
    : won ? 'That is the whole story. Press your throw button to go back to camp.'
      : 'Press your throw button to try again. Press Backspace or B to go back to camp.';
  $('over').hidden = false;
}

// ------------------------------------------------------------------- loop

// A bug must not stop the game. Each part of a frame runs inside a guard: an error in it is
// logged, the rest of the frame goes on without that part, and the next frame tries again.
// An error that comes back on every frame is logged once, and counted after that.
// It is also said on screen: see tellTrouble. A game that stops moving with nothing on screen
// to say why cannot be mended from a photo of it.
app.errors = new Map(); // what has gone wrong, and how many times: look here from the console
app.trouble = null; // the last thing that went wrong: { part, what, where, count, at, run }
app.runs = new Map(); // for each part, the last frame it failed on, and how many frames in a row that makes
app.frames = 0;
function guard(part, run) {
  try {
    run();
  } catch (err) {
    const stack = String((err && err.stack) || '');
    const key = `${part}: ${stack || err}`;
    const count = (app.errors.get(key) || 0) + 1;
    app.errors.set(key, count);
    if (count === 1) console.error(`The Sacred Bean: something went wrong in the ${part}. The game carries on.`, err);
    // Where it happened: the first line of the stack that names a file, as "hud.js:278, in Hud.update".
    const line = stack.split('\n').find((l) => /\.m?js:\d+/.test(l)) || '';
    const file = (line.match(/([\w.-]+\.m?js):(\d+)/) || []).slice(1).join(':');
    const fn = (line.match(/at ([\w.$<>]+) /) || [])[1];
    // `run` counts the frames in a row on which this part has failed. A long run means it is stuck.
    const was = app.runs.get(part);
    const run = !was || app.frames - was.frame > 1 ? 1 : was.run + (app.frames > was.frame ? 1 : 0);
    app.runs.set(part, { frame: app.frames, run });
    app.trouble = { part, what: String((err && err.message) || err).slice(0, 160), where: file ? `${file}${fn ? `, in ${fn}` : ''}` : '', count, at: app.time, run };
  }
}

// Says on screen what has gone wrong, for a few seconds after it last went wrong. If the game
// is stuck, the message stays, and a photo of it says what to mend.
const TROUBLE = { show: 8, stuck: 45 }; // seconds a message stays up, and failed frames in a row that mean "stuck"
function tellTrouble() {
  const box = $('trouble');
  const t = app.trouble;
  let html = '';
  if (app.lost) {
    html = '<b>The picture was lost.</b> The graphics card let go of it, which is the computer and not the game. The game is waiting to get it back. If nothing happens, reload the page.';
  }
  if (t && app.time - t.at < TROUBLE.show) {
    const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const stuck = t.run >= TROUBLE.stuck;
    html += `${html ? '<br>' : ''}<b>Something went wrong in the ${t.part}${stuck ? ', and it is stuck' : ''}.</b> ${esc(t.what)}${t.where ? ` (${esc(t.where)})` : ''}. ${t.count > 1 ? `That is ${t.count} times. ` : ''}`
      + (stuck && t.part === 'game' ? 'Press Esc and then Backspace to go back to camp. ' : '') + 'A photo of this message will help to mend it.';
  }
  if (box._html !== html) { box._html = html; box.innerHTML = html; box.hidden = !html; }
}

// The graphics card can drop the picture: a driver that restarts, a computer that wakes up, a
// card with too much to do. Everything the renderer made is gone then, and nothing it draws
// shows. The game waits, so that nobody loses a fight they cannot see, and when the browser
// hands the picture back, the renderer is made again from nothing.
app.lost = false;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); // without this the browser never gives it back
  app.lost = true;
  console.warn('The Sacred Bean: the picture was lost. Waiting to get it back.');
});
canvas.addEventListener('webglcontextrestored', () => {
  guard('picture', () => {
    renderer = new Renderer(canvas);
    if (app.mode === 'playing' && app.game) renderer.setGame(app.game, app.players.map((p) => ({ animal: p.animal, color: p.color })));
    else if (app.demo) renderer.setGame(app.demo);
    app.lost = false;
  });
});

let last = performance.now() / 1000;
function frame(ms) {
  // Whatever happens in this frame, there is a next one.
  try {
    const now = ms / 1000;
    const dt = Math.min(0.1, Math.max(0.001, now - last));
    last = now;
    app.time += dt;
    app.frames++;
    const w = window.innerWidth, h = window.innerHeight;

    if (!app.lost) {
      if (app.mode === 'lobby') guard('title page', () => updateLobby(dt));
      if (app.mode === 'lobby') {
        guard('picture', () => {
          // In a raid, the camera swings between the unicorn and the fort, so both are seen.
          const dh = app.demo.home;
          renderer.render(app.demo, [{ x: 0, y: 0, w, h, cam: app.demo.delve ? mazeCam(app.time, app.demo) : orbitCam(app.time, app.demo.storm ? 20 : 16, app.demo.storm ? 7 : 5.5, dh.x * 0.5, dh.z * 0.5), player: -1 }], app.time, dt);
        });
      }
      if (app.mode === 'playing') guard('game', () => updatePlaying(dt));
      if (app.mode === 'playing') guard('picture', () => drawPlaying(dt, w, h));
    }
    guard('trouble notice', tellTrouble);
    input.endFrame();
  } finally {
    requestAnimationFrame(frame);
  }
}

// Draws a frame of the game that is being played.
function drawPlaying(dt, w, h) {
  const game = app.game;
  const step = app.paused ? 0 : dt;
  if (app.briefing) {
    renderer.render(game, [{ x: 0, y: 0, w, h, cam: briefCam(game, app.time), player: -1 }], app.time, dt);
  } else if (app.debugCam) {
    hud.layout([], app.players.length);
    const cam = typeof app.debugCam === 'function' ? app.debugCam(game) : app.debugCam;
    renderer.render(game, [{ x: 0, y: 0, w, h, cam, player: -1 }], app.time, step);
  } else if ((game.over && app.overTimer > 1.2) || params.get('view') === 'orbit') {
    hud.layout([], app.players.length);
    renderer.render(game, [{ x: 0, y: 0, w, h, cam: game.delve ? mazeCam(app.time, game) : orbitCam(app.time, Number(params.get('r')) || 19, Number(params.get('h')) || 8, game.home.x, game.home.z), player: -1 }], app.time, step);
  } else {
    const n = app.players.length;
    const rects = layoutViews(n, w, h);
    hud.layout(rects, n);
    const views = rects.map((r, i) => ({
      ...r,
      player: i < n ? i : -1,
      behind: i < n && app.players[i].view === 'behind',
      steady: app.steady,
      cam: i < n ? playerCam(game, game.players[i], app.players[i], app.time, step) : game.delve ? mazeCam(app.time, game) : orbitCam(app.time, 20, 9, game.home.x, game.home.z),
    }));
    renderer.render(game, views, app.time, step);
    hud.drawLabels(game, (i, x, y, z) => renderer.project(i, x, y, z));
  }
}

loadPrefs();
buildLobby();
if (params.has('demo')) {
  // Testing aid: ?demo=2 starts a game played by bots. &t=60 skips ahead a minute.
  // &view=orbit watches from above instead of through the players' eyes.
  const n = Math.max(1, Math.min(4, Number(params.get('demo')) || 2));
  if (DIFFICULTY[params.get('difficulty')]) app.difficulty = params.get('difficulty');
  const view = params.get('view') === 'behind' ? 'behind' : 'eyes';
  startGame(Array.from({ length: n }, (_, i) => ({ device: i === 0 ? 'kb1' : i === 1 ? 'kb2' : `pad${i - 2}`, animal: ANIMALS[i], color: PLAYER_COLORS[i], view, bot: true })));
  const skip = Number(params.get('t')) || 0;
  for (let i = 0; i < skip * 60 && !app.game.over; i++) {
    app.game.step(1 / 60, app.players.map((p, k) => botInput(app.game, k, p.mem, 1 / 60)));
    app.game.events.length = 0;
  }
} else {
  enterLobby();
}
requestAnimationFrame(frame);

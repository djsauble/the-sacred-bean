// The on-screen display: one shared strip at the top, and a small panel set for each player.

import {
  DRAGONS, STAGES, UPGRADES, UPGRADE_ORDER, UPGRADE_TREE, POWERS, ANIMAL_NAMES, ARENA, SUPER, PET_FLUFF, DELVE, CANNON, POWERUPS, POWERUP_ORDER,
  buildName, buildSpec,
} from '../sim/config.js';
import { deviceInfo } from '../input.js';
import { DRAGON_COLORS, POWERUP_COLORS } from '../gfx/models.js';
import { STORY, WAVE_HINTS, PARTY_HINTS, QUIPS, BUBBLES, pickOne, superName } from '../story.js';
import { keepDecor } from '../gfx/decor.js';

const FAIL_TEXT = {
  beans: 'Not enough beans.',
  blocked: 'Something is in the way.',
  close: 'Too close to another dragon.',
  unicorn: 'Too close to the unicorn.',
  edge: 'Too close to the trees.',
  full: 'There is no room for another dragon.',
  max: 'This dragon is fully grown.',
  many: 'That is as many barricades as you can have.',
  pets: 'It takes three sidekicks to make a super dragon.',
  riding: 'There is nothing to build from up here. Jump to hop off.',
  taken: 'That dragon has gone to fetch somebody else.',
  ground: 'Nothing can be built on that.',
  guns: 'That is as many cannons as you can have.',
  cushions: 'That is as many whoopee cushions as you can have.',
  manned: 'Somebody is in that cannon already.',
  gunner: 'You are in a cannon. Jump to climb out.',
  // Asking a super dragon for a hole in a wall, inside the keep.
  puffed: 'Your super dragon is getting its breath back.',
  outside: 'That is the outside wall. There is nothing behind it but the cold.',
  throne: 'Not that wall. The throne room has to be opened with the key.',
  nowall: 'There is no wall that way. Face a wall.',
  farwall: 'Go closer to the wall.',
};
// What the team is after inside the keep, for the strip across the top.
const DELVE_GOALS = { key: 'Bring the unicorn. Find the captain with the key', door: 'Bring the unicorn to the door of the throne room', chief: 'Take the bean from the chief' };

// What kind of upgrade a card is, written across its top.
const KIND_NAMES = { dragon: 'New dragon', trick: 'Dragon trick', build: 'Something to build', team: 'For your team', unicorn: 'For the unicorn' };
const BARRICADE_COLOR = '#b08a4a';
const SUPER_COLOR = '#ffd24a';
const CANNON_COLOR = '#f0b23c';
const CUSHION_COLOR = '#ff6fa8';
// How far along a dragon is, as dots: one filled for a hatchling, all three for a grown dragon.
const stagePips = (level) => `<span class="pips">${'●'.repeat(level + 1)}${'○'.repeat(STAGES.length - 1 - level)}</span>`;
const buildColor = (type) => (type === 'barricade' ? BARRICADE_COLOR : type === 'cannon' ? CANNON_COLOR : type === 'cushion' ? CUSHION_COLOR
  : type === 'super' || type === 'ride' || type === 'bash' ? SUPER_COLOR : hexCss(DRAGON_COLORS[type]));

const RADAR_PX = 340; // the radar is drawn at this size, then scaled to fit each view

function el(tag, cls, parent, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

function set(e, text) {
  if (e._text !== text) { e._text = text; e.textContent = text; }
}

function setHtml(e, html) {
  if (e._text !== html) { e._text = html; e.innerHTML = html; }
}

function hexCss(n) {
  return `#${n.toString(16).padStart(6, '0')}`;
}

export class Hud {
  constructor(root) {
    this.root = root;
    this.views = [];
    this.announceTimer = 0;
    this.warned = 1; // the share of the unicorn's health at the last warning
    this.said = new Set(); // things that have been pointed out already in this wave
    this.bubbles = []; // what the orcs are saying: { key, orc, x, y, z, text, life }
    this.chatT = 4; // seconds until the next orc pipes up
  }

  // Put a caption bubble over an orc, or over a spot in the world ({ key, x, y, z }).
  // Each speaker has one bubble at a time. A new line takes the place of the old.
  say(who, text, seconds = 2.6) {
    if (!who || !text) return;
    const orc = who.def ? who : null;
    const key = orc ? `orc${orc.id}` : who.key;
    this.bubbles = this.bubbles.filter((b) => b.key !== key);
    this.bubbles.push({ key, orc, x: who.x, y: who.y || 0, z: who.z, text, life: Math.max(seconds, 1.2 + text.length * 0.05) });
  }

  // The orc of a kind that is closest to a spot, for when the game says where something
  // happened but not who it happened to. Bats do not talk.
  orcNear(game, x, z, test = null, reach = 4) {
    let best = null, bd = reach;
    for (const o of game.orcs) {
      if (o.hp <= 0 || o.def.flies || (test && !test(o))) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  // Something for this orc to say, to suit the state it is in.
  lineFor(game, o) {
    const B = BUBBLES, maybe = (chance) => Math.random() < chance;
    if (o.burn > 0) return pickOne(B.burn);
    if (o.frozen > 0) return pickOne(B.frozen);
    if (o.stun > 0) return pickOne(B.stun);
    if (o.shield > 0 && maybe(0.6)) return pickOne(B.shield);
    if (o.rage > 0 && maybe(game.diff.rage ? 0.15 : 0.6)) return pickOne(B.rage); // on Grim they are all in one
    if (o.slowT > 0 && maybe(0.6)) return pickOne(B.slow);
    if (game.supers.some((sd) => sd.rider != null) && maybe(0.2)) return pickOne(B.rider);
    if (game.supers.length && maybe(0.25)) return pickOne(B.dragon);
    if (o.squad && o.squad.state === 'muster' && maybe(0.6)) return pickOne(B.muster);
    if (B[o.type] && maybe(0.55)) return pickOne(B[o.type]);
    return pickOne(B.march);
  }

  // Every few seconds, one orc somewhere has something to say.
  chatter(game, dt) {
    for (const b of this.bubbles) b.life -= dt;
    if (this.bubbles.some((b) => b.life <= 0 || (b.orc && b.orc.hp <= 0))) this.bubbles = this.bubbles.filter((b) => b.life > 0 && (!b.orc || b.orc.hp > 0));
    this.chatT -= dt;
    if (this.chatT > 0) return;
    const quiet = game.orcs.filter((o) => !o.def.flies && Math.hypot(o.x, o.z) < game.arena.radius && !this.bubbles.some((b) => b.orc === o));
    this.chatT = quiet.length ? 1.5 + Math.random() * 2.5 : 1;
    if (!quiet.length || this.bubbles.filter((b) => b.orc).length >= 3) return;
    const o = pickOne(quiet);
    this.say(o, this.lineFor(game, o));
  }

  // The orcs have things to say about what has just happened to them, too.
  remark(game, e) {
    const B = BUBBLES, maybe = (chance) => Math.random() < chance;
    const near = (test, reach) => this.orcNear(game, e.x, e.z, test, reach);
    if (e.type === 'warCry') this.say(near((o) => o.def.leads), pickOne(B.cry));
    else if (e.type === 'stompStart') this.say(near((o) => o.def.boss), pickOne(B.stomp), 1.6);
    else if (e.type === 'dismount') this.say(near((o) => o.stun > 0, 2), pickOne(B.dismount));
    else if (e.type === 'shieldPop' && maybe(0.6)) this.say(near(null, 1.5), pickOne(B.shieldPop));
    else if (e.type === 'fortBuilt') this.say(near((o) => o.def.builds, 6), pickOne(B.built), 3.5);
    else if (e.type === 'charge') this.say(near(null, 6), pickOne(B.charge));
    else if (e.type === 'nip' && maybe(0.12)) this.say(near(null, 1.5), pickOne(B.nip));
    else if (e.type === 'decoyHurt' && maybe(0.2)) this.say(near(null, 2.5), pickOne(B.decoy));
    else if (e.type === 'wallDown') {
      this.say(near((o) => o.smashing || o.def.smashes, 5), pickOne(B.smash));
      if (e.kind === 'palisade' && e.by === 'orcs') this.say(near((o) => o.def.builds, 60), pickOne(B.ownGoal), 4);
    } else if (e.type === 'trapOrc') this.say(game.orcs.find((o) => o.id === e.orc), pickOne(B.trapped), 3);
    else if (e.type === 'siteStart') this.say(near((o) => o.def.builds, 4), pickOne(B.site), 3);
    else if (e.type === 'kettle') this.say(game.orcs.find((o) => o.id === e.orc), pickOne(B.kettle), 2.2);
    else if (e.type === 'hicBlast' && e.count && maybe(0.6)) this.say(near(null, 9), pickOne(B.blessYou), 2.5);
    else if (e.type === 'mount') this.say({ key: 'unicorn', x: game.unicorn.x, y: 3.5, z: game.unicorn.z }, pickOne(B.jealous), 3); // the unicorn was not asked
    else if (e.type === 'puffHit' && maybe(0.04)) this.say(near(null, 1.5), pickOne(B.fluffed));
    else if (e.type === 'hiccup') this.say({ key: 'unicorn', x: game.unicorn.x, y: 3.5, z: game.unicorn.z }, B.hic[Math.min(2, e.n || 0)], 0.9);
    else if (e.type === 'hex') this.say({ key: `nap${Math.round(e.x)},${Math.round(e.z)}`, x: e.x, y: 3.9, z: e.z }, pickOne(B.sleep), 4);
    else if (e.type === 'fuse') this.say(near((o) => o.def.bombs, 2), pickOne(B.fuse), 1.2);
    else if (e.type === 'flungLand') this.say(game.orcs.find((o) => o.id === e.orc), pickOne(B.flung), 2.6);
    else if (e.type === 'chargeStart') this.say(game.orcs.find((o) => o.id === e.orc), pickOne(B.chargeGo), 1.4);
    else if (e.type === 'chargeEnd' && maybe(0.6)) this.say(game.orcs.find((o) => o.id === e.orc), pickOne(B.winded), 2);
    else if (e.type === 'spill') this.say(near((o) => o.def.shoots, 3), pickOne(B.spill), 3);
    else if (e.type === 'cushion' && e.count) this.say(near(null, 4), pickOne(B.cushion), 3);
    else if (e.type === 'spiked' && e.player < 0) this.say(near(null, 1.5), pickOne(B.spiked), 2.2);
    else if (e.type === 'shellLand' && maybe(0.5)) this.say(near(null, 3), pickOne(B.shelled), 2.5);
  }

  // True the first time it is asked about `key` in each wave, so the same news is not told over and over.
  first(key) {
    if (this.said.has(key)) return false;
    this.said.add(key);
    return true;
  }

  // seats: [{ device, animal, color }] in player order.
  setup(game, seats) {
    this.root.textContent = '';
    this.seats = seats;
    this.views = [];
    seats.forEach((seat, i) => {
      const box = el('div', 'pv', this.root);
      const labels = el('div', 'labels', box); // words pinned to things in the world: see drawLabels
      const hurt = el('div', 'hurt', box);
      const cross = el('div', 'cross', box);
      const radarBox = el('div', 'radar', box);
      const radar = el('canvas', '', radarBox);
      radar.width = radar.height = RADAR_PX;
      el('div', 'radar-label', radarBox, 'Orc radar');
      const tag = el('div', 'tag panel', box);
      const chip = el('span', 'chip', tag);
      chip.style.background = seat.color;
      el('span', 'name', tag, ANIMAL_NAMES[seat.animal]);
      const hp = el('div', 'bar hp', tag);
      const hpFill = el('i', '', hp);
      const pick = el('div', 'pick panel', box);
      const power = el('div', 'power panel', box);
      const prompt = el('div', 'prompt panel', box);
      prompt.hidden = true;
      const dizzy = el('div', 'dizzy', box);
      const dizzyPanel = el('div', 'panel', dizzy);
      const dizzyBig = el('div', 'big', dizzyPanel, 'Dizzy!');
      const dizzyText = el('div', '', dizzyPanel);
      dizzy.hidden = true;
      this.views.push({
        box, hurt, cross, radar, radarBox, ctx: radar.getContext('2d'), hp, hpFill, pick, power, prompt, dizzy, dizzyBig, dizzyText,
        keys: deviceInfo(seat.device || 'kb1'), flashText: '', flashTimer: 0, flashBad: false, index: i,
        labels, tags: new Map(), w: 0, h: 0,
      });
    });
    this.spectator = el('div', 'pv', this.root);
    el('div', 'spectator panel', this.spectator, 'The clearing');
    this.spectator.hidden = true;

    this.top = el('div', 'top panel', this.root);
    this.waveLabel = el('span', 'label', this.top);
    const uni = this.uniName = el('span', '', this.top, 'Unicorn ');
    this.uniBar = el('span', 'bar', this.top);
    this.uniBar.style.display = 'inline-block';
    this.uniFill = el('i', '', this.uniBar);
    void uni;
    this.beans = el('span', 'beans', this.top);
    this.score = el('span', 'score', this.top);
    this.timer = el('span', 'timer', this.top);

    // In a raid, this row shows what is left of the fort.
    this.bossRow = el('div', 'boss-row panel', this.root);
    this.fortBox = el('span', 'fort', this.bossRow);
    this.fortName = el('span', 'label', this.fortBox);
    const fb = el('span', 'bar boss', this.fortBox);
    fb.style.display = 'inline-block';
    this.fortFill = el('i', '', fb);
    this.fortNote = el('span', '', this.fortBox);
    this.bossBox = el('span', 'fort', this.bossRow);
    this.bossName = el('span', 'label', this.bossBox);
    const bb = el('span', 'bar boss', this.bossBox);
    bb.style.display = 'inline-block';
    this.bossFill = el('i', '', bb);
    this.bossRow.hidden = true;

    this.announceBox = el('div', 'announce panel', this.root);
    this.announceBig = el('div', 'big', this.announceBox);
    this.announceSub = el('div', 'sub', this.announceBox);
    this.announceTale = el('div', 'tale', this.announceBox);
    this.announceBox.hidden = true;
    this.warned = 1;
    this.said.clear();
    this.bubbles = [];
    this.chatT = 4;

    // The upgrade cards. They cover every view while the team votes.
    this.chooseBox = el('div', 'choose', this.root);
    const sheet = el('div', 'choose-sheet', this.chooseBox);
    el('div', 'big', sheet, 'Pick an upgrade');
    this.chooseHelp = el('div', 'sub', sheet);
    this.chooseCards = el('div', 'cards', sheet);
    // Under the cards, the whole tree, so the team can see where each card leads.
    this.chooseTree = el('div', 'tree', sheet);
    this.chooseBox.hidden = true;
  }

  // Draws the upgrade cards, with each player's marker on the card they have picked.
  drawChoice(game) {
    const c = game.choice;
    this.chooseBox.hidden = !c;
    // News of the last upgrade steps aside while the team reads the cards for the next one.
    this.announceBox.style.visibility = c ? 'hidden' : '';
    if (!c) return;
    const left = Math.max(0, Math.ceil(c.timer));
    const one = game.players.length < 2;
    set(this.chooseHelp, `Turn left or right to choose. Throw to ${one ? 'pick' : 'vote'}. ${left} seconds left.`);
    const cards = c.options.map((id, i) => {
      const up = UPGRADES[id];
      const leads = UPGRADE_ORDER.filter((other) => (UPGRADES[other].needs || []).includes(id)).map((other) => UPGRADES[other].name);
      const voters = game.players.map((p, k) => (c.picks[k] !== i ? '' : (
        `<span class="voter${c.locked[k] ? ' locked' : ''}"><i style="background:${this.seats[k]?.color || '#faf9f6'}"></i>${ANIMAL_NAMES[p.animal]}${c.locked[k] ? ' ✓' : ''}</span>`
      ))).join('');
      return `<div class="ucard${voters ? ' picked' : ''}"><div class="kind">${KIND_NAMES[up.kind]}</div><div class="name">${up.name}</div>`
        + `<div class="text">${up.text}</div>${leads.length ? `<div class="leads">Leads to: ${leads.join(', ')}</div>` : ''}`
        + `<div class="voters">${voters}</div></div>`;
    }).join('');
    setHtml(this.chooseCards, cards);
    setHtml(this.chooseTree, this.treeHtml(game, c.options));
  }

  // The upgrade tree, a row at a time. In a row each upgrade leads to the next. The ones the
  // team has are ticked, the ones on the cards right now are gold, the ones that could be
  // offered next are plain, and the ones that still need something first are dim.
  treeHtml(game, offered = []) {
    const open = new Set(game.openUpgrades());
    const rows = UPGRADE_TREE.map((row) => {
      const chips = row.ids.map((id, i) => {
        const up = UPGRADES[id];
        const state = game.has(id) ? 'have' : offered.includes(id) ? 'offer' : open.has(id) ? 'open' : 'locked';
        // Something it needs from another row is spelled out.
        const other = (up.needs || []).filter((n) => !row.ids.includes(n)).map((n) => UPGRADES[n].name);
        const note = other.length && state === 'locked' ? ` <i>after ${other.join(' and ')}</i>` : '';
        return `${i ? '<span class="arrow">→</span>' : ''}<span class="tchip ${state}">${state === 'have' ? '✓ ' : ''}${up.name}${note}</span>`;
      }).join('');
      return `<div class="trow"><span class="tname">${row.name}</span>${chips}</div>`;
    }).join('');
    return `${rows}<div class="tkey"><span class="tchip have">✓ yours</span> <span class="tchip offer">on the cards</span> <span class="tchip open">could come next</span> <span class="tchip locked">needs the one before it</span></div>`;
  }

  // rects: one per player, plus an optional extra for the spectator view.
  layout(rects, playerCount) {
    this.views.forEach((v, i) => {
      const r = rects[i];
      v.box.hidden = !r;
      if (!r) return;
      v.w = r.w; v.h = r.h;
      const key = `${r.x},${r.y},${r.w},${r.h}`;
      if (v.box._rect === key) return;
      v.box._rect = key;
      Object.assign(v.box.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
      // The radar takes about a third of the shorter side of the view.
      const size = Math.round(Math.max(130, Math.min(210, Math.min(r.w, r.h) * 0.36)));
      v.radar.style.width = v.radar.style.height = `${size}px`;
      v.box.classList.toggle('toprow', r.y < 1);
      // In a grid, keep each radar on the outer edge, clear of the shared strip in the middle.
      v.box.classList.toggle('leftcol', r.x + r.w / 2 < window.innerWidth / 2 - 1);
    });
    const extra = rects.length > playerCount ? rects[playerCount] : null;
    this.spectator.hidden = !extra;
    if (extra) Object.assign(this.spectator.style, { left: `${extra.x}px`, top: `${extra.y}px`, width: `${extra.w}px`, height: `${extra.h}px` });
  }

  // The name of a super dragon. It is made from the dragons that went into it.
  nameOf(sd) {
    return superName(sd.heads.map((h) => h.type), sd.id);
  }

  // Everything in the world that has words pinned to it this frame:
  // { key, x, y, z, text, cls, pin }. A label that is `pin`ned stays at the top of the view
  // when the thing itself is too high up to see.
  worldLabels(game) {
    const list = [];
    // A super dragon wears its name for as long as it flies.
    for (const sd of game.supers) {
      // Whoever is on its back knows what it is called, and has no need of the tag.
      const aboard = sd.rider != null && game.players[sd.rider] ? ` · ${ANIMAL_NAMES[game.players[sd.rider].animal]} aboard` : '';
      list.push({ key: `super${sd.id}`, x: sd.x, y: sd.y + 3.3, z: sd.z, text: this.nameOf(sd) + aboard, cls: 'nametag', pin: true, not: sd.rider });
    }
    // A powerup says what it is, to anybody close enough to care.
    for (const u of game.powerups) list.push({ key: `pu${u.id}`, x: u.x, y: 1.5, z: u.z, text: POWERUPS.kinds[u.kind].name, cls: 'pup', far: 13, wall: true });
    // The signposts inside the keep. What a sign says shows when somebody is close enough to read it.
    if (game.delve) keepDecor(game).signs.forEach((s, i) => list.push({ key: `sign${i}`, x: s.x, y: 2.45, z: s.z, text: s.text, cls: 'sign', far: 9, wall: true }));
    // Caption bubbles. One over an orc goes where the orc goes.
    for (const b of this.bubbles) {
      const o = b.orc;
      if (o) list.push({ key: b.key, x: o.x, y: o.def.scale * (o.def.rider ? 2.3 : 2.05) + 0.45, z: o.z, text: b.text, cls: 'bubble', far: 34, orc: o });
      else list.push({ key: b.key, x: b.x, y: b.y, z: b.z, text: b.text, cls: 'bubble', far: 40 });
    }
    return list;
  }

  // Puts the labels where they belong in each player's view. `project(i, x, y, z)` says where a
  // spot in the world is on view number `i`: see Renderer.project.
  drawLabels(game, project) {
    const list = this.worldLabels(game);
    this.views.forEach((v, i) => {
      if (v.box.hidden) return;
      // On a dragon, the crosshair goes to whatever the aim help has hold of, so there is no
      // doubt which orc that is. With no orc, it marks the spot on the ground being aimed at.
      const p = game.players[i];
      let cx = 0, cy = 0;
      if (p && p.riding != null && !game.delve) {
        const mark = p.aimTarget, spot = mark || game.rideSpot(p);
        const high = !mark ? 0 : mark.fort ? 2 : mark.def.flies ? 1.9 : mark.def.scale * 0.9;
        const at = project(i, spot.x, high, spot.z);
        if (at) {
          cx = Math.round(Math.max(12, Math.min(v.w - 12, at.x)) - v.w / 2);
          cy = Math.round(Math.max(12, Math.min(v.h - 12, at.y)) - v.h / 2);
        }
      }
      if (v.cross._x !== cx || v.cross._y !== cy) {
        v.cross._x = cx; v.cross._y = cy;
        v.cross.style.transform = cx || cy ? `translate(${cx}px, ${cy}px)` : '';
      }
      const seen = new Set();
      const top = v.box.classList.contains('toprow') ? 96 : 34; // clear of the strip across the top
      for (const L of list) {
        if (L.not === i) continue;
        const at = project(i, L.x, L.y, L.z);
        if (!at || at.x < 0 || at.x > v.w || at.y > v.h) continue;
        if (at.y < top && !L.pin) continue;
        if (L.far && at.w > L.far) continue; // too far off to read
        if (L.orc && game.hiddenInFog(L.orc, game.players[i])) continue; // fog hides what an orc says, too
        // Inside the keep, nobody reads a sign, or hears an orc, through a wall.
        if (game.delve && (L.wall || L.orc) && game.players[i] && game.fenceBetween(game.players[i].x, game.players[i].z, L.x, L.z)) continue;
        let e = v.tags.get(L.key);
        if (!e) { e = el('div', '', v.labels); v.tags.set(L.key, e); }
        const above = at.y < top;
        const cls = `wl ${L.cls}${above ? ' above' : ''}${L.far && at.w > 22 ? ' far' : L.far && at.w > 11 ? ' mid' : ''}`;
        if (e._cls !== cls) { e._cls = cls; e.className = cls; }
        set(e, L.text);
        const x = Math.round(at.x), y = Math.round(Math.max(at.y, top));
        if (e._x !== x || e._y !== y) { e._x = x; e._y = y; e.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; }
        seen.add(L.key);
      }
      for (const [key, e] of v.tags) if (!seen.has(key)) { e.remove(); v.tags.delete(key); }
    });
  }

  // `tale` is a line of the story, shown smaller under the rest.
  announce(big, sub = '', seconds = 3.2, tale = '') {
    set(this.announceBig, big);
    set(this.announceSub, sub);
    set(this.announceTale, tale);
    this.announceTale.hidden = !tale;
    this.announceBox.hidden = false;
    this.announceTimer = seconds;
  }

  flash(player, text, bad = false, seconds = 1.6) {
    const v = this.views[player];
    if (!v) return;
    v.flashText = text;
    v.flashBad = bad;
    v.flashTimer = Math.max(seconds, 1 + text.length * 0.035); // long enough to read
  }

  flashAll(text, bad = false) {
    for (let i = 0; i < this.views.length; i++) this.flash(i, text, bad);
  }

  handleEvents(game, events) {
    for (const e of events) {
      const tale = STORY[game.place];
      this.remark(game, e);
      if (e.type === 'waveStart' || e.type === 'party') this.said.clear();
      // Grim orcs are in a rage all game long. The team is told once, when the first of them turn up.
      if (game.diff.rage && ((e.type === 'waveStart' && e.wave === 0) || e.type === 'raidStart')) this.flashAll(pickOne(QUIPS.grim), true);
      if (e.type === 'waveStart') this.announce(`Wave ${e.wave + 1} of ${game.waveCount}`, WAVE_HINTS[e.wave] || '', 4.2, tale.guard.beats[e.wave] || '');
      else if (e.type === 'raidStart') this.announce('Storm the fortress', 'Break down the keep\u2019s door and get inside. Do not leave the unicorn alone.', 4.2);
      else if (e.type === 'party' && e.wave < PARTY_HINTS.length) this.announce(`War party ${e.wave + 1}`, PARTY_HINTS[e.wave], 3);
      else if (e.type === 'fortDown' && e.built) this.flashAll(pickOne(QUIPS.builtDown));
      else if (e.type === 'fortDown' && e.kind === 'sentry') this.flashAll(pickOne(QUIPS.sentryDown));
      else if (e.type === 'fortDown' && e.kind === 'treb') this.announce('Trebuchet down', e.left ? 'One more is still throwing orcs.' : 'That is the last of the flying orcs.', 2.6);
      else if (e.type === 'powerup') {
        const K = POWERUPS.kinds[e.kind];
        this.flash(e.player, `${K.name}! ${K.text}`, false, 3);
      } else if (e.type === 'powerupDrop') { if (this.first('powerupDrop')) this.flashAll(pickOne(QUIPS.powerup)); }
      else if (e.type === 'bubblePop') this.flash(e.player, 'Your bubble has burst.', true);
      else if (e.type === 'fuse') { if (this.first('fuse')) this.flashAll(pickOne(QUIPS.fuse), true); }
      else if (e.type === 'barrelDrop') { if (this.first('barrelDrop')) this.flashAll(pickOne(QUIPS.barrelDrop), true); }
      else if (e.type === 'spill') this.flashAll(pickOne(QUIPS.spill));
      else if (e.type === 'bolt') { if (this.first('bolt')) this.flashAll(pickOne(QUIPS.bolt), true); }
      else if (e.type === 'boltHit') { if (e.player >= 0) this.flash(e.player, pickOne(QUIPS.boltHit), true); }
      else if (e.type === 'chargeStart') { if (this.first('charge')) this.flashAll(pickOne(QUIPS.charge), true); }
      else if (e.type === 'chargeHit') this.flash(e.player, pickOne(QUIPS.chargeHit), true);
      else if (e.type === 'fling') { if (this.first('fling')) this.flashAll(pickOne(QUIPS.fling), true); }
      else if (e.type === 'flungLand') { if (e.count) this.flashAll(pickOne(QUIPS.flungHit), true); }
      else if (e.type === 'shellShot') { if (this.first('shell')) this.flashAll(pickOne(QUIPS.shell), true); }
      else if (e.type === 'drumBeat') { if (this.first('drum')) this.flashAll(pickOne(QUIPS.drum), true); }
      else if (e.type === 'tarFire') this.flashAll(pickOne(QUIPS.tarFire));
      else if (e.type === 'spring') { if (this.first(`spring${e.player}`)) this.flash(e.player, pickOne(QUIPS.spring)); }
      else if (e.type === 'ventWarn') { if (this.first('vent')) this.flashAll(pickOne(QUIPS.vent), true); }
      else if (e.type === 'spiked') { if (e.player >= 0) this.flash(e.player, pickOne(QUIPS.spiked), true); }
      else if (e.type === 'fountain') this.announce('A fountain', 'Everybody is as good as new, and the unicorn has had a long drink. That is the last of the water.', 3.5);
      else if (e.type === 'cannonBuilt') this.flash(e.player, 'Fluff Cannon built! Face it and press build to climb in.', false, 4);
      else if (e.type === 'climbIn') this.flash(e.player, 'Turn to aim. Walk forward and back to throw farther or nearer. The middle of your view is where it lands.', false, 6);
      else if (e.type === 'climbOut') { if (e.fell) this.flash(e.player, 'You fell out of your cannon.', true); }
      else if (e.type === 'cannonDown') this.flashAll(pickOne(QUIPS.cannonDown), true);
      else if (e.type === 'cushionSet') this.flash(e.player, 'Whoopee cushion laid. Now for an orc to tread on it.');
      else if (e.type === 'cushion') { if (e.count) this.flashAll(pickOne(QUIPS.cushion)); }
      else if (e.type === 'dogs') this.flashAll(pickOne(QUIPS.dogs), true);
      else if (e.type === 'fortDown' && e.kind === 'watch') this.announce('Watchtower down', e.left ? `${e.left} still standing.` : 'That was the last one.', 2.6);
      else if (e.type === 'fortDown' && e.kind === 'gate') this.announce('The gate is down', 'The way to the keep is open. Now for its door.', 3.2);
      else if (e.type === 'fortDown' && e.kind === 'keep') this.announce('The door is down', 'Get inside the keep! Walk in through the doorway.', 6);
      else if (e.type === 'lastStand') this.announce(`${tale.chief} storms out`, 'The door is cracking, and he has come to stop you.', 3.6);
      else if (e.type === 'waveClear' && e.wave < game.waveCount - 1) this.announce('Wave cleared', `The team earns ${e.bonus} beans.`, 3, pickOne(QUIPS.waveClear));
      else if (e.type === 'buildFail') this.flash(e.player, FAIL_TEXT[e.reason] || 'Not here.', true);
      else if (e.type === 'upgrade') this.announce(UPGRADES[e.id].name, UPGRADES[e.id].text, 4.5);
      else if (e.type === 'barricadeBuilt') this.flash(e.player, 'Barricade built!');
      else if (e.type === 'interest') this.flashAll(`The piggy bank paid out ${e.beans} ${e.beans === 1 ? 'bean' : 'beans'}.`);
      else if (e.type === 'kettle') { if (this.first('kettle')) this.flashAll(pickOne(QUIPS.kettle)); }
      else if (e.type === 'hicBlast') { if (e.count && this.first('hicBlast')) this.flashAll(pickOne(QUIPS.hicBlast)); }
      else if (e.type === 'whistle') {
        const sd = game.supers.find((q) => q.id === e.dragon);
        this.flash(e.player, `${sd ? this.nameOf(sd) : 'Your dragon'} heard you. Here it comes!`, false, 3);
      } else if (e.type === 'mount') this.flash(e.player, `${pickOne(QUIPS.mount)} Steer it like you walk. ${this.views[e.player] ? this.views[e.player].keys.jump : 'Jump'} to hop off.`, false, 4.5);
      else if (e.type === 'hopOff') this.flash(e.player, e.fell ? 'You fell off your dragon.' : pickOne(QUIPS.hopOff), e.fell);
      else if (e.type === 'rideFail') this.flash(e.player, 'Not here. The dragon will not set you down in the orcs\u2019 yard.', true);
      else if (e.type === 'siteStart') { if (this.first(`start${e.what}`)) this.flashAll(pickOne(e.what === 'trap' ? QUIPS.trapStart : QUIPS.wallStart), true); }
      else if (e.type === 'trapSet') { if (this.first('trapSet')) this.flashAll(pickOne(QUIPS.trapSet), true); }
      else if (e.type === 'trap') { if (this.views[e.player]) this.views[e.player].trapQuip = pickOne(QUIPS.trapped); }
      else if (e.type === 'trapFree') { if (e.helper >= 0) this.flash(e.player, pickOne(game.players[e.helper].animal === 'bear' ? QUIPS.trapBear : QUIPS.trapHelp)); }
      else if (e.type === 'chest') this.announce('A chest!', `${ANIMAL_NAMES[game.players[e.player].animal]} opened it. ${e.beans} beans, and something for the team.`, 2.4);
      else if (e.type === 'keyDrop') this.flashAll('The captain dropped the key. Pick it up!');
      else if (e.type === 'key') this.announce('You have the key', 'Now find the door of the throne room. It is at the far end, in the middle.', 5);
      else if (e.type === 'doorOpen') this.announce('The throne room is open', `${tale.chief} is in there, sitting on the bean.`, 4.5);
      else if (e.type === 'bash') this.flash(e.player, pickOne(QUIPS.bash), false, 2.4);
      else if (e.type === 'alarm') { if (this.first('alarm')) this.flashAll(game.diff.rage ? 'The orcs have seen you, and they are in a rage. They run, and they hit hard. Half of them go for the unicorn.' : 'The orcs have seen you. When one shouts, the rest come running. Half of them go for the unicorn.', true); }
      else if (e.type === 'teamFluff') { if (this.first('teamFluff')) this.flashAll(pickOne(QUIPS.teamFluff), false); }
      else if (e.type === 'friendFluff') { if (this.first(`friendFluff${e.player}`)) this.flash(e.player, pickOne(QUIPS.friendFluff), false, 2.5); }
      else if (e.type === 'trapSprung') { if (e.player >= 0) this.flash(e.player, pickOne(e.proof ? QUIPS.trapBear : QUIPS.trapSprung)); }
      else if (e.type === 'trapOrc') this.flashAll(pickOne(QUIPS.trapOrc));
      else if (e.type === 'palisadeBuilt') this.flashAll(pickOne(QUIPS.wallBuilt), true);
      else if (e.type === 'wallDown' && e.kind === 'palisade') this.flashAll(pickOne(e.by === 'orcs' ? QUIPS.wallOwnGoal : QUIPS.wallFluffed));
      else if (e.type === 'wallDown' && e.kind === 'wall') this.flashAll('The orcs smashed a hole in a wall.', true);
      else if (e.type === 'wallDown') this.flashAll('The orcs smashed a barricade.', true);
      else if (e.type === 'summon') this.flashAll('A Necromancer called up bats. Fluff it, and its bats drop too.', true);
      else if (e.type === 'powerFail') this.flash(e.player, `${game.players[e.player].riding != null ? SUPER.ride.blast.name : POWERS[game.players[e.player].animal].name} is not ready yet.`, true);
      else if (e.type === 'towerBuilt') this.flash(e.player, `${DRAGONS[e.dragon].name} hatched!`);
      else if (e.type === 'towerUpgraded') this.flash(e.player, e.level >= 2 ? `${DRAGONS[e.dragon].name} is fully grown! It has its horns.` : `${DRAGONS[e.dragon].name} grew! It is out of its shell.`, false, 2.4);
      else if (e.type === 'sidekick') this.flash(e.player, `${DRAGONS[e.dragon].name} is your sidekick now! One fluff in ${PET_FLUFF.every} is ${PET_FLUFF[e.dragon].name}.`, false, 3.2);
      else if (e.type === 'superDragon') {
        const sup = game.supers[game.supers.length - 1];
        const name = superName(e.kinds, sup ? sup.id : 0);
        // The name stays up long enough to be read out loud, twice. After that it is on a tag over the dragon.
        if (game.delve) this.announce(name, `${ANIMAL_NAMES[game.players[e.player].animal]} merged three sidekicks into a super dragon. It cannot fly in here, so it walks behind. Swap to Ride, and it will carry you along the floor and knock holes in walls.`, 10);
        else this.announce(name, `${ANIMAL_NAMES[game.players[e.player].animal]} merged three sidekicks into a super dragon. It will circle the whole clearing.`, 10, 'Look up. It has its name on.');
        this.flash(e.player, `Say hello to ${name}.`, false, 6);
      } else if (e.type === 'shield') { if (this.first('shield')) this.flashAll(pickOne(QUIPS.shield), true); }
      else if (e.type === 'warCry') { if (this.first('warCry')) this.flashAll(pickOne(QUIPS.warCry), true); }
      else if (e.type === 'stompStart') this.flashAll(`${tale.chief} lifts his foot. JUMP!`, true);
      else if (e.type === 'stomp') this.flashAll(pickOne(e.count ? QUIPS.stompHit : QUIPS.stompMiss), e.count > 0);
      else if (e.type === 'fortStart') this.flashAll(pickOne(e.kind === 'bombard' ? QUIPS.bombardStart : e.kind === 'drum' ? QUIPS.drumStart : e.built ? QUIPS.fortStart : QUIPS.fortRebuild), true);
      else if (e.type === 'fortBuilt') this.flashAll(pickOne(e.kind === 'bombard' ? QUIPS.bombardBuilt : e.kind === 'drum' ? QUIPS.drumBuilt : QUIPS.fortBuilt), true);
      else if (e.type === 'dizzy' && this.views[e.player]) set(this.views[e.player].dizzyBig, pickOne(QUIPS.dizzy));
      else if (e.type === 'hex') this.flashAll(`A Mage put a ${DRAGONS[e.dragon].name} to sleep.`, true);
      else if (e.type === 'fog') this.flashAll('A Mage called up fog. The radar cannot see into it.', true);
      else if (e.type === 'dispel') this.flashAll('The Mage is gone, and its spells with it.');
      else if (e.type === 'roar') this.announce('ROAR!', 'The dragons are spooked.', 1.6);
    }
  }

  // Say so when the unicorn is in trouble: at three quarters, a half, and a quarter of its health.
  warnUnicorn(game) {
    const share = game.unicorn.hp / game.unicorn.maxHp;
    if (share > this.warned + 0.3) this.warned = 1; // it has had a rest
    for (const [mark, text] of [[0.25, 'The unicorn is nearly done for. Get the orcs off it!'], [0.5, 'The unicorn is down to half its health.'], [0.75, 'Orcs are hitting the unicorn. Protect it!']]) {
      if (share <= mark && this.warned > mark && !game.over) {
        this.warned = mark;
        this.flashAll(text, true);
        break;
      }
    }
  }

  update(game, dt) {
    this.drawChoice(game);
    this.warnUnicorn(game);
    if (!game.choice) this.chatter(game, dt);
    if (this.announceTimer > 0) {
      this.announceTimer -= dt;
      if (this.announceTimer <= 0) this.announceBox.hidden = true;
    }
    const waiting = game.phase === 'build' || game.phase === 'intermission';
    set(this.waveLabel, game.delve ? 'Inside the keep' : game.wave < 0 ? 'Get ready' : game.storm ? `War party ${game.wave + 1}` : `Wave ${game.wave + 1} of ${game.waveCount}`);
    const u = game.unicorn;
    const uf = Math.max(0, u.hp / u.maxHp);
    this.uniFill.style.width = `${(uf * 100).toFixed(1)}%`;
    this.uniBar.classList.toggle('low', uf < 0.3);
    setHtml(this.beans, `Beans <b>${game.bank}</b>`);
    setHtml(this.score, `Score <b>${game.score}</b>`);
    const about = game.orcs.length + game.spawnQueue.length;
    set(this.timer, waiting ? `Orcs in ${Math.ceil(game.phaseTimer)}. Hold fire to hurry.`
      : game.phase !== 'wave' ? '' : game.delve ? `${DELVE_GOALS[game.delveGoal()]}. ${game.chests.filter((ch) => !ch.open).length} chests to find.` : game.storm ? `${about} orcs about` : `${about} orcs left`);

    const boss = game.orcs.find((o) => o.def.boss && !o.asleep); // inside the keep, not until he has seen you
    this.bossRow.hidden = !boss && !game.storm;
    this.bossBox.hidden = !boss;
    if (boss) {
      set(this.bossName, STORY[game.place].chief);
      this.bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100).toFixed(1)}%`;
    }
    this.fortBox.hidden = !game.storm;
    if (game.storm) {
      // The gate first, and the keep once the gate is down.
      const part = game.gate.hp > 0 ? game.gate : game.keep;
      const towers = game.forts.filter((f) => f.kind === 'watch' && f.hp > 0).length;
      set(this.fortName, game.breached ? 'Get inside!' : part.def.name);
      this.fortFill.style.width = `${Math.max(0, (part.hp / part.maxHp) * 100).toFixed(1)}%`;
      set(this.fortNote, towers ? `${towers} ${towers === 1 ? 'watchtower' : 'watchtowers'}` : '');
    }

    this.views.forEach((v, i) => {
      const p = game.players[i];
      if (!p || v.box.hidden) return;
      const hf = p.hp / p.maxHp;
      v.hpFill.style.width = `${(hf * 100).toFixed(0)}%`;
      v.hp.classList.toggle('low', hf < 0.35);
      v.cross.classList.toggle('lock', p.aimLock);
      v.cross.classList.toggle('pal', !!p.aimFriend); // fluff thrown now goes to a friend
      v.cross.hidden = p.dizzy > 0;
      const bw = Math.round(p.hurtFlash * 14);
      if (v.hurt._bw !== bw) { v.hurt._bw = bw; v.hurt.style.borderWidth = `${bw}px`; }

      v.dizzy.hidden = p.dizzy <= 0;
      if (p.dizzy > 0) {
        const alone = game.players.length < 2;
        set(v.dizzyText, p.help > 0 ? 'A friend is helping you up.' : `Back up in ${Math.ceil(p.dizzy)}.${alone ? '' : ' A friend can help you up sooner: by standing close, or by throwing fluff at you.'}`);
      }

      const pv = p.preview;
      const k = v.keys;
      let pick;
      const steed = game.mount(p);
      const gun = game.gunOf(p);
      if (gun) {
        const wait = gun.cd > 0.05;
        pick = `In the <span style="border-bottom:3px solid ${CANNON_COLOR}">${CANNON.name}</span> · <kbd>${k.fire}</kbd> ${wait ? 'loading…' : '<b>fire</b>'} · <kbd>${k.jump}</kbd> climb out<br><span class="small">Turn to aim. Walk forward and back to throw farther or nearer: ${Math.round(gun.dist)} steps. The ring on the ground is where it lands.</span>`;
      } else if (pv && pv.mode === 'man') {
        pick = `<kbd>${k.build}</kbd> Climb into this ${CANNON.name}<br><span class="small">You aim it yourself. Left alone, it keeps lobbing at the last spot you aimed at.</span>`;
      } else if (steed && game.delve) {
        const wait = Math.ceil(steed.bashCd);
        pick = `Riding <span style="border-bottom:3px solid ${SUPER_COLOR}">${this.nameOf(steed)}</span> · <kbd>${k.jump}</kbd> hop off · <kbd>${k.build}</kbd> ${DELVE.bash.name.toLowerCase()}${wait > 0 ? ` in <span class="wait">${wait}</span>` : ''}<br><span class="small">It carries you down the passages. Face a wall and press build, and it knocks a hole in it. Clubs can still reach you in here.</span>`;
      } else if (steed) {
        pick = `Riding <span style="border-bottom:3px solid ${SUPER_COLOR}">${this.nameOf(steed)}</span> · <kbd>${k.jump}</kbd> hop off<br><span class="small">Aim with the ring on the ground. It takes hold of the orc nearest to it. Clubs cannot reach you up here. Arrows can.</span>`;
      } else if (pv && pv.mode === 'upgrade') {
        const level = pv.tower.level;
        pick = `<kbd>${k.build}</kbd> Grow this ${DRAGONS[pv.type].name} · <b class="cost">${pv.cost}</b> beans`;
        // How far along it is, and what it will be next.
        pick += `<br><span class="small">${stagePips(level)} ${STAGES[level].name}. Next: ${STAGES[level + 1].name.toLowerCase()}.`;
        if (pv.sidekick) pick += ' It will leave its roost and follow you.';
        else if (level === 1) pick += ` You lead ${game.petRoom()} sidekicks already, so it stays put.`;
        pick += '</span>';
      } else if (pv && pv.mode === 'max') {
        pick = `This ${DRAGONS[pv.type].name} is fully grown.<br><span class="small">${stagePips(pv.tower.level)} ${STAGES[pv.tower.level].looks}</span>`;
      } else if (p.pick === 'bash') {
        const sd = game.basher(p);
        const wait = sd ? Math.ceil(sd.bashCd) : 0;
        pick = `<kbd>${k.build}</kbd> <span style="border-bottom:3px solid ${SUPER_COLOR}">${DELVE.bash.name}</span> · ${wait > 0 ? `<span class="wait">${wait}</span>` : 'free'} · <kbd>${k.swap}</kbd> swap<br><span class="small">${DELVE.bash.blurb}</span>`;
      } else if (p.pick === 'ride') {
        const sd = game.freeSuper(p);
        const swap = game.buildList(p).length > 1 ? ` · <kbd>${k.swap}</kbd> swap` : '';
        pick = `<kbd>${k.build}</kbd> <span style="border-bottom:3px solid ${SUPER_COLOR}">Ride ${sd ? this.nameOf(sd) : 'a super dragon'}</span> · free${swap}<br><span class="small">${game.delve ? DELVE.rideBlurb : SUPER.ride.blurb}</span>`;
      } else {
        const type = p.pick;
        const d = buildSpec(type);
        const cost = d.cost;
        // With one thing to build, there is nothing to swap to.
        const swap = game.buildList(p).length > 1 ? ` · <kbd>${k.swap}</kbd> swap` : '';
        pick = `<kbd>${k.build}</kbd> <span style="border-bottom:3px solid ${buildColor(type)}">${buildName(type)}</span> · <b class="cost">${cost}</b> beans${swap} · <kbd>${k.jump}</kbd> jump<br><span class="small">${d.blurb}</span>`;
        // Three sidekicks can be something bigger. Say so until the player swaps to it.
        if (type !== 'super' && game.canMerge(p)) pick += `<br><span class="small merge">You lead three sidekicks. Press <kbd>${k.swap}</kbd> until you see ${SUPER.name}, to merge them.</span>`;
        // And a super dragon with nobody on it can be ridden.
        else if (game.canRide(p)) pick += `<br><span class="small merge">Press <kbd>${k.swap}</kbd> until you see Ride, to ride a super dragon.</span>`;
        else if (game.canBash(p)) pick += `<br><span class="small merge">Press <kbd>${k.swap}</kbd> until you see ${DELVE.bash.name}. Your super dragon will knock a hole in a wall.</span>`;
      }
      setHtml(v.pick, pick);
      v.pick.classList.toggle('poor', !!pv && pv.reason === 'beans');

      // This animal's power, and how long until it is back.
      const P = steed ? SUPER.ride.blast : POWERS[p.animal]; // on a dragon, the power button is a triple blast
      const wait = Math.ceil(p.powerCd);
      // Under it, the special fluff this player's sidekicks give.
      const fluffs = game.sidekicks.filter((sk) => sk.owner === i).sort((a, b) => a.slot - b.slot)
        .map((sk) => `<span style="border-bottom:3px solid ${hexCss(DRAGON_COLORS[sk.type])}">${PET_FLUFF[sk.type].name}</span>`);
      const fluffLine = fluffs.length ? `<br><span class="small">${fluffs.join(' · ')}</span>` : '';
      // And over it, the powerups this player has, with the seconds each has left.
      const boosts = POWERUP_ORDER.filter((kind) => (kind === 'bubble' ? p.bubble > 0 : p.boost[kind] > 0))
        .map((kind) => `<span style="border-bottom:3px solid ${hexCss(POWERUP_COLORS[kind])}">${POWERUPS.kinds[kind].name}</span> ${kind === 'bubble' ? '●'.repeat(p.bubble) : Math.ceil(p.boost[kind])}`);
      const boostLine = boosts.length ? `<span class="small boosts">${boosts.join(' · ')}</span><br>` : '';
      setHtml(v.power, `${boostLine}<kbd>${k.power}</kbd> ${P.name} · ${wait > 0 ? `<span class="wait">${wait}</span>` : '<b>ready</b>'}${fluffLine}`);
      v.power.classList.toggle('ready', wait <= 0);

      let text = '', bad = false;
      if (p.trapped > 0) {
        // A bear trap has this player. Say so until it lets go.
        const helped = game.players.some((q) => q.helping === i);
        text = `${v.trapQuip || 'Snap!'} ${helped ? 'A friend is getting it open.' : `It lets go in ${Math.ceil(p.trapped)}.${game.players.length > 1 ? ' A friend close by can open it sooner.' : ''}`}`;
        bad = !helped;
        v.flashTimer = Math.max(0, v.flashTimer - dt);
      } else if (p.inTar) {
        // Up to the knees in a tar pit. Say so until they are out of it.
        const pit = game.groundFor(p).patch;
        text = pit && pit.fire > 0 ? 'The tar is on fire. Get out!' : 'Tar! It is slow going, and there is no jumping out of it.';
        bad = true;
        v.flashTimer = Math.max(0, v.flashTimer - dt);
      } else if (v.flashTimer > 0) {
        v.flashTimer -= dt;
        text = v.flashText;
        bad = v.flashBad;
      } else if (p.helping >= 0 && game.players[p.helping]) {
        const friend = game.players[p.helping];
        text = friend.dizzy > 0 ? `Helping ${ANIMAL_NAMES[friend.animal]} up…` : `Getting ${ANIMAL_NAMES[friend.animal]} out of the trap…`;
      } else if (p.aimFriend && !p.buildHeld) {
        // With no orc in the way, fluff goes to a friend who needs it.
        const friend = p.aimFriend;
        text = friend.dizzy > 0 ? `Throw fluff at ${ANIMAL_NAMES[friend.animal]} to get them up sooner.` : `Throw fluff at ${ANIMAL_NAMES[friend.animal]} to give them health back.`;
      } else if (p.aimTarget && p.aimTarget.fort && !p.buildHeld) {
        const f = p.aimTarget;
        text = f.kind === 'keg' ? `${f.def.name}. One fluff sets it off. Stand well back.` : `${f.def.name} · ${Math.ceil((f.hp / f.maxHp) * 100)}%`;
      } else if (p.buildHeld && pv) {
        if (pv.ok && pv.mode === 'ride') text = 'Let go to whistle for your dragon.';
        else if (pv.ok && pv.mode === 'man') text = 'Let go to climb in.';
        else if (pv.ok && pv.type === 'cushion') text = `Let go to lay it for ${pv.cost} beans.`;
        else if (pv.ok && pv.type === 'cannon') text = `Let go to build it for ${pv.cost} beans.`;
        else if (pv.ok && pv.mode === 'bash') text = 'Let go, and stand back.';
        else if (pv.ok && pv.mode === 'merge') text = `Let go to merge your sidekicks for ${pv.cost} beans.`;
        else if (pv.ok) text = pv.sidekick ? `Let go to make it your sidekick for ${pv.cost} beans.` : pv.mode === 'upgrade' ? `Let go to grow it for ${pv.cost} beans.` : pv.type === 'barricade' ? `Let go to build it for ${pv.cost} beans.` : `Let go to hatch it for ${pv.cost} beans.`;
        else { text = FAIL_TEXT[pv.reason]; bad = true; }
      }
      v.prompt.hidden = !text || p.dizzy > 0;
      set(v.prompt, text);
      v.prompt.classList.toggle('bad', bad);

      this.drawRadar(v, game, p);
    });
  }

  // The radar turns with the player: up is always the way they are facing.
  drawRadar(v, game, p) {
    const c = v.ctx, S = RADAR_PX, R = S / 2 - 8, cx = S / 2, cy = S / 2;
    const range = ARENA.radius + 8;
    const k = R / range;
    const u = S / 220; // sizes below were tuned for a 220 pixel radar
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const at = (wx, wz, clampTo = R) => {
      const dx = wx - p.x, dz = wz - p.z;
      let x = (dx * rx + dz * rz) * k, y = -(dx * fx + dz * fz) * k;
      const d = Math.hypot(x, y);
      if (d > clampTo) { x *= clampTo / d; y *= clampTo / d; }
      return [cx + x, cy + y];
    };
    const dot = (wx, wz, r, color, outline = '') => {
      const [x, y] = at(wx, wz);
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r * u, 0, Math.PI * 2);
      c.fill();
      if (outline) { c.strokeStyle = outline; c.lineWidth = 1.5 * u; c.stroke(); }
    };
    c.clearRect(0, 0, S, S);
    c.save();
    c.beginPath();
    c.arc(cx, cy, R + 4, 0, Math.PI * 2);
    c.clip();
    // The view cone.
    c.fillStyle = 'rgba(250,249,246,0.16)';
    c.beginPath();
    c.moveTo(cx, cy);
    c.arc(cx, cy, R, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6);
    c.fill();
    // Inside the keep the radar is a map. It shows only the parts somebody has been to, or looked into.
    const maze = game.maze;
    const known = (x, z) => { if (!maze) return true; const q = maze.cellOf(x, z); return game.seen.has(q.j * maze.n + q.i); };
    // The edge of the clearing.
    if (!maze) {
      const [ax, ay] = at(0, 0, Infinity);
      c.strokeStyle = 'rgba(250,249,246,0.55)';
      c.lineWidth = 2 * u;
      c.beginPath();
      c.arc(ax, ay, game.arena.radius * k, 0, Math.PI * 2);
      c.stroke();
    }
    // What the ground does: tar is a dark pool with a purple edge, ice a pale one, a toadstool
    // a red spot, and a steam vent an orange ring.
    for (const t of game.terrain) {
      const [x, y] = at(t.x, t.z, Infinity);
      c.beginPath();
      c.arc(x, y, Math.max(3 * u, t.r * k), 0, Math.PI * 2);
      if (t.kind === 'tar') { c.fillStyle = t.fire > 0 ? 'rgba(255,140,40,0.85)' : 'rgba(20,16,28,0.85)'; c.fill(); c.strokeStyle = '#a070ff'; c.lineWidth = 1.5 * u; c.stroke(); }
      else if (t.kind === 'ice') { c.fillStyle = 'rgba(190,230,255,0.6)'; c.fill(); }
      else if (t.kind === 'spring') { c.fillStyle = '#e8402f'; c.fill(); c.strokeStyle = '#faf9f6'; c.lineWidth = 1.5 * u; c.stroke(); }
      else { c.strokeStyle = t.warn > 0 ? '#ffd24a' : '#ff9a3d'; c.lineWidth = 2 * u; c.stroke(); }
    }
    // Where this wave's orcs come out of the trees.
    if (game.phase === 'wave' && game.spawnQueue.length) {
      for (const g of game.spawnMarks()) {
        const [x, y] = at(g.x, g.z);
        c.fillStyle = 'rgba(255,90,77,0.45)';
        c.beginPath();
        c.arc(x, y, 13 * u, 0, Math.PI * 2);
        c.fill();
      }
    }
    // Walls, as lines. The fort's fence is drawn in the orcs' red, and barricades in the color of wood.
    c.lineCap = 'round';
    for (const w of game.walls) {
      c.strokeStyle = w.kind === 'fence' || w.kind === 'palisade' ? 'rgba(255,107,94,0.8)' : w.kind === 'barricade' ? BARRICADE_COLOR : w.kind === 'door' ? SUPER_COLOR : 'rgba(250,249,246,0.6)';
      c.lineWidth = Math.max(3 * u, w.r * 2 * k);
      // A stone wall is drawn a cell's length at a time, and only where a cell beside it is known.
      const len = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1;
      const stone = maze && (w.kind === 'stone' || w.kind === 'door');
      const n = stone ? Math.max(1, Math.round(len / maze.size)) : 1;
      const nx = -(w.bz - w.az) / len, nz = (w.bx - w.ax) / len;
      for (let i = 0; i < n; i++) {
        const xa = w.ax + ((w.bx - w.ax) * i) / n, za = w.az + ((w.bz - w.az) * i) / n;
        const xb = w.ax + ((w.bx - w.ax) * (i + 1)) / n, zb = w.az + ((w.bz - w.az) * (i + 1)) / n;
        if (stone) {
          const mx = (xa + xb) / 2, mz = (za + zb) / 2;
          const inMaze = (x, z) => Math.abs(x) < maze.half && Math.abs(z) < maze.half;
          const side = (s) => inMaze(mx + nx * s, mz + nz * s) && known(mx + nx * s, mz + nz * s);
          if (!side(1.5) && !side(-1.5)) continue;
        }
        const [x0, y0] = at(xa, za, Infinity), [x1, y1] = at(xb, zb, Infinity);
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x1, y1);
        c.stroke();
      }
    }
    if (maze) {
      // Chests are gold squares, and the key is a gold ring: on the floor, or on the captain who has it.
      for (const ch of game.chests) {
        if (ch.open || !known(ch.x, ch.z)) continue;
        const [x, y] = at(ch.x, ch.z);
        c.fillStyle = SUPER_COLOR;
        c.fillRect(x - 4 * u, y - 3 * u, 8 * u, 6 * u);
      }
      const holder = game.key ? (game.key.held ? null : game.key) : game.orcs.find((o) => o.hasKey);
      if (holder && known(holder.x, holder.z)) {
        const [x, y] = at(holder.x, holder.z);
        c.strokeStyle = SUPER_COLOR;
        c.lineWidth = 2.5 * u;
        c.beginPath();
        c.arc(x, y, 9 * u, 0, Math.PI * 2);
        c.stroke();
      }
    }
    // Inside the keep: spikes are a red bar across the passage, bright while they are up, and
    // a fountain that still has water in it is a blue spot.
    for (const sp of game.spikes) {
      if (!known(sp.x, sp.z)) continue;
      const [x0, y0] = at(sp.ax, sp.az, Infinity), [x1, y1] = at(sp.bx, sp.bz, Infinity);
      c.strokeStyle = sp.state === 'up' ? '#ff6b5e' : 'rgba(255,107,94,0.45)';
      c.lineWidth = 3 * u;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    }
    for (const f of game.fountains) if (!f.used && known(f.x, f.z)) dot(f.x, f.z, 5, '#7fe0ff', '#faf9f6');
    // Where an orc from a trebuchet, or a shell from a bombard tower, is about to come down.
    c.strokeStyle = '#ff6b5e';
    c.lineWidth = 2 * u;
    for (const f of [...game.flung, ...game.shells]) {
      const [x, y] = at(f.tx, f.tz);
      c.beginPath(); c.arc(x, y, 6 * u, 0, Math.PI * 2); c.stroke();
    }
    // The fort: red squares, hollow once they are down.
    for (const f of game.forts) {
      if (!known(f.x, f.z)) continue;
      if (f.kind === 'keg') { dot(f.x, f.z, 3, '#ff9a3d', '#343231'); continue; } // a powder keg: a small orange spot
      const [x, y] = at(f.x, f.z, Infinity);
      const h = Math.max(5 * u, f.def.radius * k);
      c.strokeStyle = '#ff6b5e';
      c.lineWidth = 2 * u;
      if (f.hp > 0 || f.kind === 'keep') {
        c.fillStyle = f.kind === 'keep' ? '#ff6b5e' : 'rgba(255,107,94,0.55)';
        c.fillRect(x - h, y - h, h * 2, h * 2);
        if (f.kind === 'keep') { c.fillStyle = '#9dff5a'; c.beginPath(); c.arc(x, y, 3.5 * u, 0, Math.PI * 2); c.fill(); }
      } else {
        c.globalAlpha = 0.5;
        c.strokeRect(x - h * 0.6, y - h * 0.6, h * 1.2, h * 1.2);
        c.globalAlpha = 1;
      }
    }
    for (const t of game.towers) {
      const [x, y] = at(t.x, t.z);
      // The square grows with the dragon, and a fully grown one has a gold edge.
      const half = (3.5 + t.level * 1.5) * u;
      c.fillStyle = hexCss(DRAGON_COLORS[t.type]);
      c.globalAlpha = t.hexed > 0 ? 0.35 : 1;
      c.fillRect(x - half, y - half, half * 2, half * 2);
      if (t.level >= 2) { c.strokeStyle = SUPER_COLOR; c.lineWidth = 2 * u; c.strokeRect(x - half, y - half, half * 2, half * 2); }
      c.globalAlpha = 1;
      if (t.hexed > 0) { c.strokeStyle = '#c77dff'; c.lineWidth = 2 * u; c.strokeRect(x - 7 * u, y - 7 * u, 14 * u, 14 * u); }
    }
    // Bear traps: a small red cross. Tread carefully.
    c.strokeStyle = '#ff6b5e';
    c.lineWidth = 2 * u;
    for (const tr of game.traps) {
      const [x, y] = at(tr.x, tr.z);
      c.beginPath();
      c.moveTo(x - 4 * u, y - 4 * u); c.lineTo(x + 4 * u, y + 4 * u);
      c.moveTo(x + 4 * u, y - 4 * u); c.lineTo(x - 4 * u, y + 4 * u);
      c.stroke();
    }
    for (const b of game.beans) dot(b.x, b.z, 3, '#32cd32');
    // Powerups are stars, in their own colors. The team's cannons are brass squares, and its cushions are pink spots.
    for (const pu of game.powerups) {
      if (!known(pu.x, pu.z)) continue;
      const [x, y] = at(pu.x, pu.z);
      c.fillStyle = hexCss(POWERUP_COLORS[pu.kind]);
      c.strokeStyle = '#343231';
      c.lineWidth = 1 * u;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = (i % 2 ? 3 : 7) * u;
        c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.stroke();
    }
    for (const gun of game.cannons) {
      const [x, y] = at(gun.x, gun.z);
      c.fillStyle = CANNON_COLOR;
      c.strokeStyle = gun.gunner != null ? '#faf9f6' : '#343231';
      c.lineWidth = 1.5 * u;
      c.fillRect(x - 5 * u, y - 5 * u, 10 * u, 10 * u);
      c.strokeRect(x - 5 * u, y - 5 * u, 10 * u, 10 * u);
    }
    for (const cu of game.cushions) dot(cu.x, cu.z, 2.6, CUSHION_COLOR, '#343231');
    for (const o of game.orcs) {
      if (game.hiddenInFog(o, p) || !known(o.x, o.z)) continue;
      const r = 3.5 + o.def.radius * 4;
      if (o.def.sniff) {
        // Wargs are arrowheads, pointing the way they run.
        const [x, y] = at(o.x, o.z);
        const hx = -Math.sin(o.yaw), hz = -Math.cos(o.yaw);
        const a = Math.atan2(-(hx * fx + hz * fz), hx * rx + hz * rz);
        c.fillStyle = '#ff9a3d';
        c.strokeStyle = '#343231';
        c.lineWidth = 1.5 * u;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * 9 * u, y + Math.sin(a) * 9 * u);
        c.lineTo(x + Math.cos(a + 2.5) * 7 * u, y + Math.sin(a + 2.5) * 7 * u);
        c.lineTo(x + Math.cos(a - 2.5) * 7 * u, y + Math.sin(a - 2.5) * 7 * u);
        c.closePath();
        c.fill();
        c.stroke();
      } else if (o.def.flies) {
        dot(o.x, o.z, 2.2, '#c77dff');
      } else if (o.def.summons) {
        // Necromancers are purple like mages, with a green ring, the color of their magic.
        dot(o.x, o.z, r + 1, '#c77dff', '#8dff4a');
      } else if (o.def.casts) {
        dot(o.x, o.z, r + 1, '#c77dff', '#faf9f6');
      } else if (o.def.shoots) {
        dot(o.x, o.z, r, '#ff5a4d', '#343231');
        dot(o.x, o.z, 2, '#faf9f6');
      } else if (o.def.leads) {
        // A captain has a gold ring, like his buttons.
        dot(o.x, o.z, r, '#ff5a4d', '#ffd24a');
      } else if (o.def.builds) {
        // An engineer has a yellow middle, like its hat.
        dot(o.x, o.z, r, '#ff5a4d', '#343231');
        dot(o.x, o.z, 2.4, '#ffd24a');
      } else if (o.def.bombs) {
        // A demolition orc has an orange ring, like the end of its fuse. It blinks when the fuse is lit.
        dot(o.x, o.z, r, o.fuse > 0 && Math.sin(game.time * 30) > 0 ? '#ffd24a' : '#ff5a4d', '#ff9a3d');
      } else {
        dot(o.x, o.z, r, '#ff5a4d', '#343231');
      }
      if (o.shield > 0) {
        const [x, y] = at(o.x, o.z);
        c.strokeStyle = '#c77dff';
        c.lineWidth = 1.5 * u;
        c.beginPath();
        c.arc(x, y, (r + 3) * u, 0, Math.PI * 2);
        c.stroke();
      }
    }
    // Fog covers whatever is under it.
    for (const f of game.fogs) {
      const [x, y] = at(f.x, f.z, Infinity);
      const strength = Math.min(1, f.t / 1.2, (f.life - f.t) / 1.0);
      c.fillStyle = `rgba(190,186,210,${(0.8 * strength).toFixed(2)})`;
      c.beginPath();
      c.arc(x, y, f.r * k, 0, Math.PI * 2);
      c.fill();
    }
    for (const a of game.arrows) dot(a.x, a.z, 1.8, '#faf9f6');
    for (const b of game.bolts) dot(b.x, b.z, 2.6, '#c77dff', '#faf9f6');
    for (const b of game.babies) dot(b.x, b.z, 2.4, hexCss(DRAGON_COLORS.mother));
    for (const dc of game.decoys) dot(dc.x, dc.z, 5, 'rgba(255,154,61,0.5)', '#ff9a3d');
    if (!game.unicorn.away) dot(game.unicorn.x, game.unicorn.z, 8, '#ff8fc8', '#faf9f6');
    // A super dragon: a big gold diamond with a spot for each head.
    for (const sd of game.supers) {
      const [x, y] = at(sd.x, sd.z);
      c.fillStyle = SUPER_COLOR;
      c.strokeStyle = '#343231';
      c.lineWidth = 1.5 * u;
      c.beginPath();
      c.moveTo(x, y - 10 * u); c.lineTo(x + 10 * u, y); c.lineTo(x, y + 10 * u); c.lineTo(x - 10 * u, y);
      c.closePath();
      c.fill();
      c.stroke();
      sd.heads.forEach((h, n) => { c.fillStyle = hexCss(DRAGON_COLORS[h.type]); c.fillRect(x + (n - 1) * 5 * u - 2 * u, y - 2 * u, 4 * u, 4 * u); });
    }
    for (const sk of game.sidekicks) {
      const [x, y] = at(sk.x, sk.z);
      c.fillStyle = hexCss(DRAGON_COLORS[sk.type]);
      c.beginPath();
      c.moveTo(x, y - 5 * u); c.lineTo(x + 5 * u, y); c.lineTo(x, y + 5 * u); c.lineTo(x - 5 * u, y);
      c.closePath();
      c.fill();
    }
    game.players.forEach((q, i) => {
      if (q === p) return;
      dot(q.x, q.z, 6, this.seats[i]?.color || '#faf9f6', '#faf9f6');
      if (q.dizzy > 0) {
        const [x, y] = at(q.x, q.z);
        c.strokeStyle = '#faf9f6';
        c.lineWidth = 2 * u;
        c.beginPath();
        c.arc(x, y, 10 * u, 0, Math.PI * 2);
        c.stroke();
      }
    });
    c.restore();
    // You.
    c.fillStyle = this.seats[v.index]?.color || '#faf9f6';
    c.strokeStyle = '#faf9f6';
    c.lineWidth = 2 * u;
    c.beginPath();
    c.moveTo(cx, cy - 11 * u);
    c.lineTo(cx + 8 * u, cy + 8 * u);
    c.lineTo(cx - 8 * u, cy + 8 * u);
    c.closePath();
    c.fill();
    c.stroke();
  }
}

// All sound is made here with the Web Audio API. There are no audio files.
// The music is a small techno sequencer whose layers build as the waves get harder.
// Every place has its own tune: its own speed, key, and chords, and one or two sounds that
// belong to that place and nowhere else.

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// A tune is four bars of sixteen steps. `roots` is the bass note of each bar and `chords` the
// notes above it. The patterns are sixteen characters, one for each step of a bar: 'x' plays,
// 'o' plays with an accent, and '.' is a rest. `color` adds the sounds that are the place's own.
export const THEMES = {
  // The tune the game has always had: A minor, with a ghostly whistle when the chief comes.
  // When things are calm, an owl joins in.
  forest: {
    name: 'Graveyard Shift', bpm: 130,
    roots: [45, 45, 41, 43], chords: [[0, 3, 7, 12], [0, 3, 7, 12], [0, 4, 7, 12], [0, 4, 7, 12]],
    arp: [0, 2, 1, 3, 2, 1, 3, 2], arpUp: 24, lead: [69, 72, 76, 74], leadKind: 'whistle',
    kick: 'x...x...x...x...', kickCalm: 'x.......x.......', kickTone: [165, 44],
    hat: '..x...x...x...o.', hat2: '.x.x.x.x.x.x.x.x', clap: '....x.......x...',
    bass: '.xxo.xxo.xxo.xxo', bassTitle: '..x...x...x...x.', bassWave: 'sawtooth', bassDull: 700, bassBright: 1300,
    pluckWave: 'square', pluckCut: 2600, stab: '...x.......x....',
    color(a, s, bar, t, I) {
      if (I <= 1 && bar === 3 && (s === 8 || s === 11)) a.hoot(t, s === 8 ? 67 : 64);
    },
  },
  // Slower, and dusty: a twangy guitar over a horse that is in no hurry. The scale has a
  // snake charmer's bend in it. The hooves are two coconut halves.
  wasteland: {
    name: 'Clip-Clop Canyon', bpm: 108,
    roots: [52, 52, 53, 50], chords: [[0, 4, 7, 12], [0, 4, 7, 10], [0, 4, 7, 12], [0, 3, 7, 12]],
    arp: [0, 1, 2, 1, 3, 2, 1, 0], arpUp: 12, lead: [76, 79, 77, 74], leadKind: 'twang',
    kick: 'x.....x.x.......', kickCalm: 'x.......x.......', kickTone: [130, 48],
    hat: 'x.xxx.xxx.xxx.xo', hat2: '.x...x...x...x..', clap: '....x.......x...',
    bass: 'x..x..x.x..x..o.', bassTitle: 'x.......x.......', bassWave: 'sawtooth', bassDull: 420, bassBright: 800,
    pluckWave: 'sawtooth', pluckCut: 1900, pluckBend: 1.035, stab: '..........x.....',
    color(a, s, bar, t, I) {
      if (s === 2 || s === 10) a.clop(t, 760);
      if (s === 3 || s === 11) a.clop(t, 980);
      if (I >= 2 && bar === 3 && s === 12) a.boing(t);
    },
  },
  // Glassy and bright, in D minor, with bells for the tune and sleigh bells all the way through.
  tundra: {
    name: 'Sleigh Bells at Midnight', bpm: 120,
    roots: [50, 46, 41, 48], chords: [[0, 3, 7, 12], [0, 4, 7, 12], [0, 4, 7, 12], [0, 4, 7, 12]],
    arp: [0, 2, 3, 2, 1, 2, 3, 1], arpUp: 24, lead: [74, 77, 81, 79], leadKind: 'glass',
    kick: 'x...x...x...x...', kickCalm: 'x.......x.......', kickTone: [150, 50],
    hat: '..x...x...x...x.', hat2: '', clap: '....x.......x...',
    bass: 'x.x...x.x.x...o.', bassTitle: 'x.......x.......', bassWave: 'triangle', bassDull: 800, bassBright: 1200, bassUp: 12,
    pluckWave: 'bell', pluckCut: 5000, stab: '......x.......x.',
    color(a, s, bar, t, I) {
      if (s % 2 === 0 || I >= 3) a.jingle(t, s % 4 === 0 ? 0.075 : 0.04);
      if (s === 0 && I <= 1) a.bell(t, this.roots[bar] + 24 + 7, 0.05, 1.1);
    },
  },
  // Fast and heavy. Drums like a big orc with two logs, a bass that growls, and the volcano
  // itself, which rumbles along on the first beat because nobody can stop it.
  volcano: {
    name: 'The Volcano Wants Its Dinner', bpm: 142,
    roots: [50, 50, 44, 51], chords: [[0, 3, 7, 12], [0, 3, 7, 10], [0, 3, 6, 12], [0, 4, 7, 12]],
    arp: [0, 3, 2, 1, 3, 1, 2, 0], arpUp: 24, lead: [62, 65, 68, 63], leadKind: 'growl',
    kick: 'x..x..x.x..x..x.', kickCalm: 'x.....x.........', kickTone: [190, 38],
    hat: '..x...x...x...o.', hat2: 'xx.xxx.xxx.xxx.x', clap: '....x.......x..x',
    bass: 'xx.xx.xxxx.xx.xo', bassTitle: 'x..x..x.........', bassWave: 'square', bassDull: 500, bassBright: 950,
    pluckWave: 'sawtooth', pluckCut: 3200, stab: 'x.....x.....x...',
    color(a, s, bar, t, I) {
      if (bar === 0 && s === 0) a.rumble(t);
      if (I >= 2 && 'x..x..x...xx..x.'[s] === 'x') a.tom(t, 150 - s * 5);
      else if (I === 1 && (s === 10 || s === 11 || s === 14)) a.tom(t, 150 - s * 5);
    },
  },
};

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.intensity = 0;
    this.step = 0;
    this.nextTime = 0;
    this.lastPlayed = new Map();
    this.theme = THEMES.forest;
    this.stepLen = 60 / this.theme.bpm / 4; // one sixteenth note, in seconds
  }

  // Browsers only allow sound after a key press or click, so this is called from one.
  resume() {
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  // `ctx` is for testing: an offline context to draw the sound into, with no clock of its own.
  init(given = null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC && !given) return;
    const ctx = (this.ctx = given || new AC());
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(comp).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxOn ? 0.75 : 0;
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicOn ? 0.5 : 0;
    this.musicBus.connect(this.master);
    this.duck = ctx.createGain(); // everything but the kick dips on each beat
    this.duck.connect(this.musicBus);
    this.delay = ctx.createDelay(1);
    this.delay.delayTime.value = this.stepLen * 3;
    const fb = ctx.createGain();
    fb.gain.value = 0.35;
    const wet = ctx.createGain();
    wet.gain.value = 0.3;
    this.delay.connect(fb).connect(this.delay);
    this.delay.connect(wet).connect(this.duck);

    const len = ctx.sampleRate;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.nextTime = ctx.currentTime + 0.1;
    if (!given) this.timer = setInterval(() => this.tick(), 30);
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.05);
  }

  setSfx(on) {
    this.sfxOn = on;
    if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(on ? 0.75 : 0, this.ctx.currentTime, 0.05);
  }

  // 0 is the title screen. 1 is the calm between waves. 2 to 4 are waves. 5 is the last wave.
  setIntensity(n) {
    this.intensity = n;
  }

  // Each place has its own tune. A new tune starts from its first bar.
  setPlace(place) {
    const theme = THEMES[place] || THEMES.forest;
    if (theme === this.theme) return;
    this.theme = theme;
    this.stepLen = 60 / theme.bpm / 4;
    this.step = 0;
    if (this.delay) this.delay.delayTime.setTargetAtTime(this.stepLen * 3, this.ctx.currentTime, 0.05);
  }

  // ---------------------------------------------------------------- music

  tick() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.14) {
      if (this.musicOn) this.playStep(this.step, this.nextTime);
      this.nextTime += this.stepLen;
      this.step = (this.step + 1) % 64;
    }
  }

  playStep(step, t) {
    const T = this.theme, I = this.intensity, STEP = this.stepLen;
    const s = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const root = T.roots[bar], chord = T.chords[bar];
    const on = (pattern) => !!pattern && pattern[s] !== '.';

    if (on(I === 1 ? T.kickCalm : T.kick)) this.kick(t, I === 0 ? 0.55 : 0.9, T.kickTone);
    if (I >= 1 && on(T.hat)) this.hat(t, 0.22, T.hat[s] === 'o' && I >= 3);
    if (I >= 3 && on(T.hat2)) this.hat(t, 0.08, false);
    if (I >= 2 && on(T.clap)) this.clap(t, 0.32);

    // The bass. An accented note jumps up an octave once the orcs are really coming.
    if (on(I === 0 ? T.bassTitle : T.bass)) {
      const up = (s === 14 && bar % 2 === 1) || (I >= 3 && T.bass[s] === 'o') ? 12 : 0;
      this.bass(t, root + up - 12 + (T.bassUp || 0), I >= 2 ? T.bassBright : T.bassDull, T.bassWave);
    }
    if (I >= 2 && (s % 2 === 0 || I >= 4)) {
      const note = root + T.arpUp + chord[T.arp[(step + (s % 2)) % T.arp.length]];
      this.pluck(t, note, I >= 4 ? 0.07 : 0.055, T);
    }
    if (I >= 3 && on(T.stab)) for (const k of chord.slice(0, 3)) this.stab(t, root + 12 + k);
    if (I >= 5 && s === 0) this.lead(t, T.lead[bar], STEP * 14, T.leadKind);
    if (I === 1 && s === 0) for (const k of chord.slice(0, 3)) this.pad(t, root + 12 + k, STEP * 16);
    T.color(this, s, bar, t, I);
  }

  env(gain, t, peak, attack, decay) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  kick(t, vol, tone = [165, 44]) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(tone[0], t);
    o.frequency.exponentialRampToValueAtTime(tone[1], t + 0.13);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.34);
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setValueAtTime(0.35, t);
    this.duck.gain.linearRampToValueAtTime(1, t + this.stepLen * 2);
  }

  noise(t, dur, dest) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur);
    return src;
  }

  hat(t, vol, open) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 8000;
    const g = ctx.createGain();
    this.env(g, t, vol, 0.002, open ? 0.2 : 0.04);
    f.connect(g).connect(this.duck);
    this.noise(t, open ? 0.25 : 0.06, f);
  }

  clap(t, vol) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1500;
    f.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) {
      g.gain.setValueAtTime(vol, t + i * 0.012);
      g.gain.exponentialRampToValueAtTime(vol * 0.2, t + i * 0.012 + 0.01);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    f.connect(g).connect(this.musicBus);
    this.noise(t, 0.22, f);
  }

  // One note through a filter that closes. `bend` starts the note sharp and lets it settle, for a twang.
  voice(t, type, note, dur, peak, cutoff, q, dest, sweep = 1, bend = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    if (bend !== 1) {
      o.frequency.setValueAtTime(midi(note) * bend, t);
      o.frequency.exponentialRampToValueAtTime(midi(note), t + 0.07);
    } else {
      o.frequency.value = midi(note);
    }
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff * sweep), t + dur);
    const g = ctx.createGain();
    this.env(g, t, peak, 0.004, dur);
    o.connect(f).connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    return { o, g };
  }

  bass(t, note, cutoff, wave = 'sawtooth') {
    // A triangle is much quieter than a saw or a square at the same peak, so it is turned up.
    this.voice(t, wave, note, this.stepLen * 0.9, wave === 'triangle' ? 0.5 : wave === 'square' ? 0.26 : 0.34, cutoff, 7, this.duck, 0.2);
  }

  pluck(t, note, vol, T = this.theme) {
    if (T.pluckWave === 'bell') { this.bell(t, note, vol * 1.5, 0.45); return; }
    const twang = T.pluckBend || 1;
    const v = this.voice(t, T.pluckWave, note, twang !== 1 ? 0.22 : 0.14, vol, T.pluckCut, 2, this.duck, 0.4, twang);
    v.g.connect(this.delay);
  }

  stab(t, note) {
    const v = this.voice(t, 'sawtooth', note, 0.2, 0.06, 1800, 3, this.duck, 0.3);
    v.g.connect(this.delay);
  }

  pad(t, note, dur) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = midi(note);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.duck);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // The tune over the top of the last wave. Each place plays it on something of its own:
  // a wobbly, ghostly whistle, a twangy guitar, a glass harp, or a growl.
  lead(t, note, dur, kind = 'whistle') {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = kind === 'twang' || kind === 'growl' ? 'sawtooth' : 'sine';
    o.frequency.setValueAtTime(midi(note) * (kind === 'twang' ? 1.06 : 0.94), t);
    o.frequency.exponentialRampToValueAtTime(midi(note), t + (kind === 'twang' ? 0.09 : 0.18));
    const lfo = ctx.createOscillator();
    lfo.frequency.value = kind === 'growl' ? 9 : kind === 'glass' ? 3.5 : 5.5;
    const depth = ctx.createGain();
    depth.gain.value = kind === 'glass' ? 3 : 7;
    lfo.connect(depth).connect(o.frequency);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = kind === 'growl' ? 1100 : kind === 'twang' ? 2200 : 9000;
    const g = ctx.createGain();
    const peak = kind === 'whistle' || kind === 'glass' ? 0.07 : 0.045;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + (kind === 'twang' ? 0.02 : 0.15));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.duck);
    g.connect(this.delay);
    o.start(t); lfo.start(t);
    o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    if (kind === 'glass') this.bell(t, note + 12, 0.03, dur * 0.6); // a chime an octave up
  }

  // ---- sounds that belong to one place

  // A bell: a pure note with a second, clangy one on top that dies away sooner.
  bell(t, note, vol, dur) {
    const ctx = this.ctx;
    for (const [mult, share, len] of [[1, 1, dur], [2.76, 0.35, dur * 0.4]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = midi(note) * mult;
      const g = ctx.createGain();
      this.env(g, t, vol * share, 0.003, len);
      o.connect(g).connect(this.duck);
      if (mult === 1) g.connect(this.delay);
      o.start(t);
      o.stop(t + len + 0.05);
    }
  }

  // Sleigh bells: a short, very high rattle.
  jingle(t, vol) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 9500;
    f.Q.value = 6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) { // three quick shakes
      g.gain.linearRampToValueAtTime(vol * (1 - i * 0.25), t + i * 0.016 + 0.003);
      g.gain.linearRampToValueAtTime(vol * 0.15, t + i * 0.016 + 0.014);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    f.connect(g).connect(this.duck);
    this.noise(t, 0.14, f);
  }

  // One hoof: half a coconut.
  clop(t, pitch) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(pitch, t);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.82, t + 0.04);
    const g = ctx.createGain();
    this.env(g, t, 0.11, 0.002, 0.05);
    o.connect(g).connect(this.duck);
    o.start(t);
    o.stop(t + 0.1);
  }

  // A jaw harp, because the wasteland would not be the wasteland without one.
  boing(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(82, t);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 9;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(1900, t + 0.12);
    f.frequency.exponentialRampToValueAtTime(420, t + 0.42);
    const g = ctx.createGain();
    this.env(g, t, 0.16, 0.005, 0.45);
    o.connect(f).connect(g).connect(this.duck);
    o.start(t);
    o.stop(t + 0.52);
  }

  // An owl, two notes at a time.
  hoot(t, note) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(midi(note) * 1.04, t);
    o.frequency.exponentialRampToValueAtTime(midi(note), t + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.05);
    g.gain.linearRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(this.duck);
    g.connect(this.delay);
    o.start(t);
    o.stop(t + 0.34);
  }

  // A big, low drum.
  tom(t, pitch) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(pitch, t);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.55, t + 0.16);
    const g = ctx.createGain();
    this.env(g, t, 0.3, 0.003, 0.18);
    o.connect(g).connect(this.duck);
    o.start(t);
    o.stop(t + 0.24);
  }

  // The volcano, clearing its throat.
  rumble(t) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(70, t);
    f.frequency.linearRampToValueAtTime(190, t + 0.5);
    f.frequency.linearRampToValueAtTime(60, t + 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + 1.7);
    f.connect(g).connect(this.musicBus);
    this.noise(t, 1.8, f);
  }

  // -------------------------------------------------------- sound effects

  // A swept tone. o: { type, from, to, dur, vol, delay }
  tone(o) {
    const ctx = this.ctx;
    const t = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.from, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    const g = ctx.createGain();
    this.env(g, t, o.vol, 0.005, o.dur);
    osc.connect(g).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + o.dur + 0.05);
  }

  // A burst of filtered noise. o: { kind, from, to, dur, vol, q, delay }
  hiss(o) {
    const ctx = this.ctx;
    const t = ctx.currentTime + (o.delay || 0);
    const f = ctx.createBiquadFilter();
    f.type = o.kind || 'bandpass';
    f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.from, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    const g = ctx.createGain();
    this.env(g, t, o.vol, 0.004, o.dur);
    f.connect(g).connect(this.sfxBus);
    this.noise(t, o.dur + 0.05, f);
  }

  notes(list, type, vol, gap, dur = 0.14) {
    list.forEach((n, i) => this.tone({ type, from: midi(n), dur, vol, delay: i * gap }));
  }

  play(name) {
    if (!this.ctx || !this.sfxOn || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get(name) || 0) < 0.045) return;
    this.lastPlayed.set(name, now);
    switch (name) {
      case 'puff': this.hiss({ from: 1800, to: 600, dur: 0.07, vol: 0.25 }); this.tone({ from: 620, to: 320, dur: 0.06, vol: 0.12 }); break;
      case 'puffHit': this.tone({ type: 'triangle', from: 330, to: 170, dur: 0.06, vol: 0.2 }); break;
      case 'friendFluff': this.notes([79, 84], 'sine', 0.14, 0.05, 0.1); break;
      case 'teamFluff': this.notes([72, 79], 'triangle', 0.16, 0.04, 0.08); break;
      case 'orcDied': this.tone({ type: 'sawtooth', from: 190, to: 60, dur: 0.24, vol: 0.2 }); this.hiss({ kind: 'lowpass', from: 900, to: 200, dur: 0.2, vol: 0.2 }); break;
      case 'bean': this.notes([84, 91], 'sine', 0.16, 0.06, 0.1); break;
      case 'build': this.notes([60, 64, 67, 72], 'triangle', 0.2, 0.06); this.hiss({ kind: 'lowpass', from: 500, to: 2500, dur: 0.25, vol: 0.12 }); break;
      case 'upgrade': this.notes([67, 72, 76, 79, 84], 'triangle', 0.2, 0.05); break;
      case 'fail': this.tone({ type: 'square', from: 150, to: 110, dur: 0.14, vol: 0.14 }); break;
      case 'swap': this.tone({ type: 'triangle', from: 520, to: 780, dur: 0.05, vol: 0.14 }); break;
      case 'zap': this.tone({ type: 'sawtooth', from: 2200, to: 180, dur: 0.26, vol: 0.2 }); this.hiss({ kind: 'highpass', from: 3000, to: 800, dur: 0.22, vol: 0.2 }); this.notes([88, 95, 100], 'sine', 0.1, 0.04, 0.2); break;
      case 'ram': this.tone({ from: 140, to: 38, dur: 0.3, vol: 0.5 }); this.hiss({ kind: 'lowpass', from: 1200, to: 150, dur: 0.25, vol: 0.3 }); break;
      case 'ember': this.hiss({ from: 500, to: 1800, dur: 0.16, vol: 0.14 }); break;
      case 'emberHit': this.hiss({ kind: 'lowpass', from: 1400, to: 300, dur: 0.14, vol: 0.14 }); break;
      case 'frost': this.tone({ from: 1900, to: 2600, dur: 0.22, vol: 0.05 }); this.hiss({ kind: 'highpass', from: 6000, dur: 0.2, vol: 0.06 }); break;
      case 'bombShot': this.tone({ type: 'triangle', from: 300, to: 700, dur: 0.3, vol: 0.1 }); break;
      case 'boom': this.tone({ from: 110, to: 30, dur: 0.4, vol: 0.5 }); this.hiss({ kind: 'lowpass', from: 2400, to: 120, dur: 0.4, vol: 0.4 }); break;
      case 'unicornHurt': this.tone({ type: 'triangle', from: 980, to: 620, dur: 0.18, vol: 0.2 }); this.tone({ type: 'triangle', from: 760, to: 520, dur: 0.16, vol: 0.14, delay: 0.09 }); break;
      case 'playerHurt': this.tone({ type: 'square', from: 700, to: 380, dur: 0.12, vol: 0.14 }); break;
      case 'dizzy': this.notes([72, 69, 65, 60], 'triangle', 0.2, 0.09); break;
      case 'recovered': this.notes([60, 67, 72, 79], 'sine', 0.2, 0.07); break;
      case 'horn': this.tone({ type: 'sawtooth', from: midi(41), dur: 0.5, vol: 0.2 }); this.tone({ type: 'sawtooth', from: midi(48), dur: 0.7, vol: 0.2, delay: 0.35 }); break;
      case 'clear': this.notes([72, 76, 79, 84], 'triangle', 0.22, 0.1, 0.25); break;
      case 'roar': this.tone({ type: 'sawtooth', from: 120, to: 55, dur: 0.8, vol: 0.4 }); this.hiss({ kind: 'lowpass', from: 700, to: 200, dur: 0.8, vol: 0.3 }); break;
      case 'won': this.notes([72, 76, 79, 84, 79, 84, 88, 96], 'triangle', 0.25, 0.14, 0.3); break;
      case 'lost': this.notes([67, 66, 65, 60], 'sawtooth', 0.16, 0.3, 0.4); break;
      case 'join': this.notes([72, 79], 'triangle', 0.2, 0.07); break;
      case 'ready': this.notes([72, 76, 84], 'triangle', 0.2, 0.06); break;
      case 'tick': this.tone({ type: 'square', from: 880, dur: 0.05, vol: 0.12 }); break;
      case 'jump': this.tone({ type: 'triangle', from: 300, to: 620, dur: 0.12, vol: 0.14 }); break;
      case 'land': this.tone({ from: 150, to: 70, dur: 0.08, vol: 0.2 }); this.hiss({ kind: 'lowpass', from: 700, to: 200, dur: 0.07, vol: 0.12 }); break;
      case 'sidekick': this.notes([72, 76, 79, 84, 88, 91, 96], 'triangle', 0.22, 0.06, 0.2); this.hiss({ kind: 'highpass', from: 2000, to: 7000, dur: 0.5, vol: 0.1 }); break;
      case 'arrow': this.hiss({ from: 2600, to: 900, dur: 0.12, vol: 0.16, q: 3 }); this.tone({ type: 'triangle', from: 190, to: 140, dur: 0.07, vol: 0.12 }); break;
      case 'arrowHit': this.tone({ type: 'square', from: 240, to: 120, dur: 0.07, vol: 0.14 }); break;
      case 'howl': this.tone({ type: 'sawtooth', from: 260, to: 520, dur: 0.35, vol: 0.12 }); this.tone({ type: 'sawtooth', from: 520, to: 300, dur: 0.6, vol: 0.12, delay: 0.33 }); break;
      case 'cast': this.tone({ from: 300, to: 1200, dur: 0.9, vol: 0.1 }); this.tone({ type: 'triangle', from: 450, to: 1800, dur: 0.9, vol: 0.06 }); break;
      case 'hex': this.notes([79, 75, 72, 68, 63], 'square', 0.1, 0.07, 0.16); break;
      case 'fog': this.hiss({ kind: 'lowpass', from: 300, to: 1400, dur: 1.1, vol: 0.22 }); this.tone({ from: 180, to: 90, dur: 0.9, vol: 0.14 }); break;
      case 'dispel': this.notes([68, 72, 75, 80, 84], 'sine', 0.16, 0.05, 0.2); break;
      case 'laser': this.tone({ type: 'sawtooth', from: 1900, to: 320, dur: 0.2, vol: 0.14 }); this.tone({ type: 'square', from: 2400, to: 900, dur: 0.12, vol: 0.06 }); break;
      case 'fortHurt': this.tone({ type: 'triangle', from: 150, to: 90, dur: 0.07, vol: 0.16 }); break;
      case 'choice': this.notes([67, 72, 79], 'triangle', 0.2, 0.09, 0.22); break;
      case 'unlock': this.notes([60, 67, 72, 76, 79, 84, 91], 'triangle', 0.22, 0.07, 0.24); this.hiss({ kind: 'highpass', from: 2500, to: 8000, dur: 0.6, vol: 0.08 }); break;
      case 'thump': this.tone({ from: 160, to: 34, dur: 0.35, vol: 0.55 }); this.hiss({ kind: 'lowpass', from: 1500, to: 120, dur: 0.3, vol: 0.35 }); break;
      case 'swipe': this.hiss({ from: 900, to: 4200, dur: 0.14, vol: 0.3, q: 2 }); this.tone({ type: 'sawtooth', from: 150, to: 70, dur: 0.22, vol: 0.25 }); break;
      case 'yarn': this.tone({ type: 'triangle', from: 420, to: 880, dur: 0.18, vol: 0.16 }); this.tone({ type: 'triangle', from: 880, to: 520, dur: 0.3, vol: 0.1, delay: 0.16 }); break;
      case 'tangle': this.notes([86, 82, 79], 'sine', 0.12, 0.04, 0.1); break;
      case 'decoy': this.hiss({ kind: 'lowpass', from: 400, to: 2400, dur: 0.22, vol: 0.2 }); this.notes([76, 71, 79], 'triangle', 0.14, 0.06, 0.12); break;
      case 'hatch': this.tone({ type: 'square', from: 1300, to: 900, dur: 0.04, vol: 0.1 }); this.notes([88, 93], 'sine', 0.14, 0.07, 0.12); break;
      case 'nip': this.tone({ type: 'triangle', from: 900, to: 600, dur: 0.04, vol: 0.08 }); break;
      case 'babyDown': this.notes([84, 79, 74], 'sine', 0.14, 0.07, 0.14); break;
      case 'summon': this.tone({ type: 'sawtooth', from: 90, to: 220, dur: 0.8, vol: 0.16 }); this.hiss({ kind: 'highpass', from: 5000, to: 2500, dur: 0.7, vol: 0.12 }); this.notes([63, 66, 69], 'square', 0.07, 0.12, 0.2); break;
      case 'dismount': this.tone({ type: 'sawtooth', from: 620, to: 280, dur: 0.28, vol: 0.12 }); this.tone({ from: 130, to: 60, dur: 0.12, vol: 0.25, delay: 0.2 }); break;
      case 'wallDown': this.tone({ from: 130, to: 32, dur: 0.6, vol: 0.5 }); this.hiss({ kind: 'lowpass', from: 2400, to: 120, dur: 0.7, vol: 0.4 }); break;
      case 'drum': this.tone({ from: 110, to: 60, dur: 0.16, vol: 0.3 }); this.tone({ from: 110, to: 60, dur: 0.16, vol: 0.3, delay: 0.22 }); this.tone({ from: 130, to: 60, dur: 0.22, vol: 0.34, delay: 0.44 }); break;
      case 'warcry': this.tone({ type: 'sawtooth', from: 170, to: 260, dur: 0.3, vol: 0.14 }); this.tone({ type: 'sawtooth', from: 200, to: 120, dur: 0.4, vol: 0.14, delay: 0.25 }); break;
      case 'shield': this.tone({ from: 500, to: 1500, dur: 0.5, vol: 0.1 }); this.notes([76, 81, 88], 'sine', 0.12, 0.08, 0.3); break;
      case 'shieldHit': this.tone({ type: 'sine', from: 1300, to: 1700, dur: 0.05, vol: 0.08 }); break;
      case 'pop': this.tone({ type: 'sine', from: 900, to: 2400, dur: 0.06, vol: 0.2 }); this.hiss({ kind: 'highpass', from: 5000, dur: 0.05, vol: 0.12 }); break;
      case 'windup': this.tone({ type: 'sawtooth', from: 70, to: 210, dur: 0.85, vol: 0.2 }); break;
      case 'hammer': this.tone({ type: 'square', from: 900, to: 500, dur: 0.035, vol: 0.1 }); this.tone({ type: 'triangle', from: 220, to: 160, dur: 0.06, vol: 0.14 }); break;
      case 'fortBuilt': this.notes([55, 59, 62], 'sawtooth', 0.12, 0.1, 0.25); break;
      case 'super': this.notes([60, 64, 67, 72, 76, 79, 84, 88, 91, 96], 'triangle', 0.24, 0.07, 0.3); this.tone({ type: 'sawtooth', from: 110, to: 330, dur: 0.9, vol: 0.16 }); this.hiss({ kind: 'highpass', from: 2000, to: 8000, dur: 0.8, vol: 0.1 }); break;
      case 'hic': this.tone({ type: 'triangle', from: 520, to: 1250, dur: 0.07, vol: 0.14 }); this.tone({ type: 'sine', from: 1500, to: 1900, dur: 0.05, vol: 0.08, delay: 0.1 }); break;
      // In a fit of hiccups, each one comes out a little higher than the last.
      case 'hic2': this.tone({ type: 'triangle', from: 620, to: 1480, dur: 0.07, vol: 0.14 }); this.tone({ type: 'sine', from: 1750, to: 2200, dur: 0.05, vol: 0.08, delay: 0.1 }); break;
      case 'hic3': this.tone({ type: 'triangle', from: 740, to: 1760, dur: 0.08, vol: 0.15 }); this.tone({ type: 'sine', from: 2100, to: 2700, dur: 0.06, vol: 0.09, delay: 0.1 }); break;
      case 'kettle': this.tone({ from: 1700, to: 3400, dur: 0.45, vol: 0.1 }); this.hiss({ kind: 'highpass', from: 5000, dur: 0.4, vol: 0.08 }); break;
      case 'bounce': this.tone({ type: 'triangle', from: 480, to: 900, dur: 0.07, vol: 0.14 }); break;
      case 'hicBlast': this.tone({ from: 220, to: 70, dur: 0.22, vol: 0.3 }); this.hiss({ kind: 'lowpass', from: 1400, to: 200, dur: 0.2, vol: 0.2 }); break;
      case 'coins': this.notes([88, 91, 96], 'sine', 0.14, 0.05, 0.1); break;
      case 'whistle': this.tone({ from: 1500, to: 2300, dur: 0.16, vol: 0.14 }); this.tone({ from: 2300, to: 1800, dur: 0.22, vol: 0.14, delay: 0.17 }); break;
      case 'blast': this.tone({ type: 'sawtooth', from: 160, to: 60, dur: 0.6, vol: 0.4 }); this.hiss({ kind: 'lowpass', from: 2400, to: 200, dur: 0.6, vol: 0.35 }); this.notes([72, 79, 84], 'triangle', 0.14, 0.03, 0.2); break;
      case 'snap': this.tone({ type: 'square', from: 1500, to: 260, dur: 0.05, vol: 0.2 }); this.hiss({ kind: 'highpass', from: 4000, dur: 0.05, vol: 0.2 }); this.tone({ type: 'triangle', from: 300, to: 180, dur: 0.12, vol: 0.2, delay: 0.04 }); break;
      case 'fireFluff': this.hiss({ kind: 'lowpass', from: 2000, to: 500, dur: 0.18, vol: 0.16 }); break;
      case 'iceFluff': this.notes([96, 100, 103], 'sine', 0.08, 0.03, 0.08); break;
      case 'boomFluff': this.tone({ from: 150, to: 50, dur: 0.2, vol: 0.3 }); this.hiss({ kind: 'lowpass', from: 1800, to: 200, dur: 0.2, vol: 0.2 }); break;
      case 'powerup': this.notes([76, 83, 88, 95], 'triangle', 0.2, 0.05, 0.16); break;
      case 'fuse': this.hiss({ kind: 'highpass', from: 3000, to: 6500, dur: 0.6, vol: 0.14 }); this.tone({ type: 'square', from: 900, to: 1500, dur: 0.05, vol: 0.08 }); break;
      case 'bolt': this.tone({ from: 950, to: 300, dur: 0.35, vol: 0.12 }); this.tone({ type: 'triangle', from: 1500, to: 500, dur: 0.3, vol: 0.07 }); break;
      case 'boltHit': this.notes([75, 70, 63], 'square', 0.1, 0.05, 0.14); break;
      case 'fling': this.tone({ type: 'triangle', from: 200, to: 900, dur: 0.5, vol: 0.14 }); this.hiss({ kind: 'lowpass', from: 600, to: 2400, dur: 0.45, vol: 0.2 }); break;
      case 'beat': this.tone({ from: 95, to: 50, dur: 0.22, vol: 0.34 }); break;
      case 'whoosh': this.hiss({ kind: 'lowpass', from: 400, to: 2600, dur: 0.6, vol: 0.3 }); this.tone({ from: 120, to: 60, dur: 0.5, vol: 0.2 }); break;
      case 'boing': this.tone({ type: 'triangle', from: 180, to: 760, dur: 0.22, vol: 0.2 }); this.tone({ from: 760, to: 420, dur: 0.18, vol: 0.12, delay: 0.2 }); break;
      case 'steam': this.hiss({ kind: 'highpass', from: 2500, to: 7000, dur: 0.9, vol: 0.28 }); break;
      case 'spikes': this.tone({ type: 'square', from: 1800, to: 500, dur: 0.05, vol: 0.1 }); this.hiss({ kind: 'highpass', from: 5000, dur: 0.06, vol: 0.12 }); break;
      case 'poomf': this.tone({ from: 240, to: 70, dur: 0.22, vol: 0.4 }); this.hiss({ kind: 'lowpass', from: 1200, to: 300, dur: 0.2, vol: 0.3 }); break;
      case 'raspberry': this.tone({ type: 'sawtooth', from: 110, to: 68, dur: 0.55, vol: 0.3 }); this.tone({ type: 'square', from: 74, to: 52, dur: 0.5, vol: 0.2, delay: 0.04 }); this.hiss({ kind: 'lowpass', from: 500, to: 200, dur: 0.5, vol: 0.2 }); break;
      case 'fortDown': this.tone({ from: 120, to: 28, dur: 0.9, vol: 0.5 }); this.hiss({ kind: 'lowpass', from: 2600, to: 100, dur: 1.1, vol: 0.45 }); this.notes([60, 55, 48], 'triangle', 0.14, 0.12, 0.3); break;
      default:
    }
  }

  handleEvents(events) {
    const map = {
      puff: 'puff', puffHit: 'puffHit', orcDied: 'orcDied', bean: 'bean', towerBuilt: 'build',
      towerUpgraded: 'upgrade', buildFail: 'fail', swap: 'swap', zap: 'zap', ram: 'ram',
      emberShot: 'ember', emberHit: 'emberHit', frostPulse: 'frost', bombShot: 'bombShot',
      bombLand: 'boom', unicornHurt: 'unicornHurt', playerHurt: 'playerHurt', dizzy: 'dizzy',
      recovered: 'recovered', waveStart: 'horn', waveClear: 'clear', roar: 'roar', won: 'won', lost: 'lost',
      jump: 'jump', land: 'land', sidekick: 'sidekick', arrow: 'arrow', arrowHit: 'arrowHit',
      castStart: 'cast', hex: 'hex', fog: 'fog', dispel: 'dispel',
      laser: 'laser', fortDown: 'fortDown', raidStart: 'horn', lastStand: 'roar',
      choice: 'choice', choiceMove: 'swap', choiceLock: 'ready', upgrade: 'unlock',
      thump: 'thump', swipe: 'swipe', tangle: 'tangle', decoy: 'decoy', decoyGone: 'puffHit', decoyHurt: 'puffHit',
      hatch: 'hatch', nip: 'nip', babyDown: 'babyDown', babyHurt: 'playerHurt', summon: 'summon', dismount: 'dismount',
      barricadeBuilt: 'build', wallHurt: 'fortHurt', wallDown: 'wallDown', march: 'drum', charge: 'warcry', powerFail: 'fail',
      shield: 'shield', shieldHit: 'shieldHit', shieldPop: 'pop', warCry: 'warcry', stompStart: 'windup', stomp: 'thump',
      hammer: 'hammer', fortStart: 'build', fortBuilt: 'fortBuilt', superDragon: 'super',
      kettle: 'kettle', bounce: 'bounce', interest: 'coins',
      whistle: 'whistle', mount: 'sidekick', hopOff: 'jump', blast: 'blast', rideFail: 'fail',
      trap: 'snap', trapSprung: 'snap', trapOrc: 'snap', trapSet: 'tick', palisadeBuilt: 'fortBuilt', trapFree: 'swap',
      friendFluff: 'friendFluff', teamFluff: 'teamFluff',
      chest: 'unlock', keyDrop: 'coins', key: 'ready', doorOpen: 'fortDown', bash: 'wallDown', alarm: 'warcry',
      powerup: 'powerup', powerupDrop: 'coins', bubbleHit: 'shieldHit', bubblePop: 'pop',
      fuse: 'fuse', barrelDrop: 'fuse', kaboom: 'boom', spill: 'wallDown', bolt: 'bolt', boltHit: 'boltHit',
      chargeStart: 'windup', chargeHit: 'thump', fling: 'fling', flungLand: 'thump', shellShot: 'bombShot', shellLand: 'boom',
      drumBeat: 'beat', tarFire: 'whoosh', spring: 'boing', ventWarn: 'windup', vent: 'steam', spikes: 'spikes', spiked: 'playerHurt',
      fountain: 'recovered', cannonBuilt: 'build', cannonShot: 'poomf', cannonDown: 'wallDown', cushionSet: 'swap', cushion: 'raspberry',
      climbIn: 'jump', climbOut: 'jump',
    };
    const fluff = { ember: 'fireFluff', frost: 'iceFluff', boom: 'boomFluff', cyborg: 'laser', mother: 'hatch' };
    // A fort that is under dragon fire is hit many times a second. One thud in a while is plenty.
    const now = this.ctx ? this.ctx.currentTime : 0;
    for (const e of events) {
      if (map[e.type]) this.play(map[e.type]);
      else if (e.type === 'petFluff') this.play(fluff[e.kind]);
      else if (e.type === 'hicBlast' && e.count) this.play('hicBlast');
      else if (e.type === 'hiccup') this.play(['hic', 'hic2', 'hic3'][Math.min(2, e.n || 0)]);
      else if ((e.type === 'spawn' && e.orcType === 'warg') || e.type === 'dogs') this.play('howl');
      else if (e.type === 'power' && e.animal === 'kitten') this.play('yarn');
      else if (e.type === 'power' && e.animal === 'bunny') this.play('jump');
      else if (e.type === 'fortHurt' && now - (this.lastPlayed.get('fortHurt') || 0) > 0.16) this.play('fortHurt');
    }
  }
}

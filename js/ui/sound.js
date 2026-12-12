/**
 * Music and sound, off by default, with one control.
 *
 * Music: "Reading Room", an original piece for solo piano composed and
 * rendered for this site (tools/music/). It loops by starting each
 * repetition exactly one loop-length after the last, so the previous
 * repetition's reverb rings into the next and there is no seam. It fades in
 * and out, and it keeps playing while books are opened and closed.
 *
 * Effects (pages, the book sliding, the cover) are synthesised with the
 * Web Audio API, set below the music.
 *
 * The visitor's choice is remembered. Browsers only allow audio after a
 * user gesture, so when the choice was "on" the music starts at the first
 * click, tap or key press on the page; nothing tries to get round that.
 */
const PREF = 'rashad-library:sound';
const MUSIC_URL = 'assets/audio/reading-room.m4a';
const LOOP = 87.2727; // seconds: 24 bars of 4/4 at 66 bpm (see tools/music/compose.mjs)
const MUSIC_LEVEL = 0.26;
const EFFECTS_LEVEL = 0.32;

export class Sound {
  constructor(button) {
    this.button = button;
    this.enabled = false;
    this.ctx = null;
    this.noise = null;
    this.music = null; // { buffer, gain, sources, next, timer }
    button?.addEventListener('click', () => this.toggle());

    let saved = null;
    try {
      saved = localStorage.getItem(PREF);
    } catch {
      /* storage unavailable */
    }
    if (saved === 'on') {
      // Show the remembered choice now; start at the first gesture.
      this.enabled = true;
      this.#label();
      const start = (e) => {
        if (e.target?.closest?.('#sound-toggle')) return; // the button handles itself
        window.removeEventListener('pointerdown', start, true);
        window.removeEventListener('keydown', start, true);
        if (this.enabled) this.#start();
      };
      window.addEventListener('pointerdown', start, true);
      window.addEventListener('keydown', start, true);
    }
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.enabled) return;
      if (document.hidden) this.ctx.suspend();
      else this.ctx.resume();
    });
  }

  toggle() {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem(PREF, this.enabled ? 'on' : 'off');
    } catch {
      /* storage unavailable */
    }
    this.#label();
    if (this.enabled) {
      this.#start();
      this.play('reveal');
    } else {
      this.#fadeOutMusic();
    }
  }

  #label() {
    this.button?.setAttribute('aria-pressed', String(this.enabled));
    const label = `Music and sound: ${this.enabled ? 'on' : 'off'}`;
    this.button?.setAttribute('aria-label', label);
    if (this.button) this.button.title = label;
  }

  #start() {
    if (!this.ctx) this.#init();
    if (!this.ctx) return;
    this.ctx.resume();
    this.#startMusic();
  }

  #init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = EFFECTS_LEVEL;
    this.master.connect(this.ctx.destination);
    // One second of white noise, reused by every paper-like sound.
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  /* ------------------------------------------------------------- music */

  async #startMusic() {
    const ctx = this.ctx;
    if (!this.music) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
      this.music = { buffer: null, gain, sources: [], next: 0, timer: 0, fading: 0, loading: null };
    }
    const m = this.music;
    if (!m.buffer) {
      m.loading ??= fetch(MUSIC_URL)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
        .then((data) => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
        .then((buffer) => (m.buffer = buffer))
        .catch(() => null); // music is a nicety: the site works without it
      await m.loading;
      if (!m.buffer || !this.enabled) return;
    }
    // Switched back on during a fade-out: keep the same performance going.
    clearTimeout(m.fading);
    m.fading = 0;
    // Fade in from wherever the level is.
    const now = ctx.currentTime;
    m.gain.gain.cancelScheduledValues(now);
    m.gain.gain.setValueAtTime(m.gain.gain.value, now);
    m.gain.gain.linearRampToValueAtTime(MUSIC_LEVEL, now + 4);
    if (!m.sources.length) {
      m.next = now + 0.15;
      this.#scheduleMusic();
    }
    clearInterval(m.timer);
    m.timer = setInterval(() => this.#scheduleMusic(), 1000);
  }

  /** Keeps one repetition queued ahead, each exactly LOOP after the last. */
  #scheduleMusic() {
    const m = this.music;
    const ctx = this.ctx;
    if (!m?.buffer) return;
    m.sources = m.sources.filter((s) => s.endsAt > ctx.currentTime);
    while (m.next < ctx.currentTime + 4) {
      const src = ctx.createBufferSource();
      src.buffer = m.buffer;
      src.connect(m.gain);
      src.start(m.next);
      src.endsAt = m.next + m.buffer.duration;
      m.sources.push(src);
      m.next += LOOP;
    }
  }

  #fadeOutMusic() {
    const m = this.music;
    if (!m || !this.ctx) return;
    const now = this.ctx.currentTime;
    m.gain.gain.cancelScheduledValues(now);
    m.gain.gain.setValueAtTime(m.gain.gain.value, now);
    m.gain.gain.linearRampToValueAtTime(0, now + 1.6);
    clearInterval(m.timer);
    m.fading = setTimeout(() => {
      m.fading = 0;
      for (const s of m.sources) {
        try {
          s.stop();
        } catch {
          /* already stopped */
        }
      }
      m.sources = [];
    }, 1800);
  }

  /* ----------------------------------------------------------- effects */

  play(name) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    switch (name) {
      case 'page': // a page sweeping over
        this.#rustle(t, { dur: 0.34, from: 1800, to: 5200, q: 0.8, gain: 0.32 });
        break;
      case 'reveal': // paper being handled
        this.#rustle(t, { dur: 0.22, from: 2600, to: 3600, q: 1.2, gain: 0.22 });
        this.#rustle(t + 0.12, { dur: 0.18, from: 3200, to: 2400, q: 1.2, gain: 0.14 });
        break;
      case 'slide': // the book sliding against its neighbours
        this.#rustle(t, { dur: 0.55, from: 500, to: 900, q: 0.7, gain: 0.3 });
        break;
      case 'cover': // the cover swinging open
        this.#rustle(t, { dur: 0.4, from: 900, to: 2200, q: 0.6, gain: 0.18 });
        break;
      case 'settle': // the book coming to rest
        this.#thud(t, { freq: 95, dur: 0.18, gain: 0.35 });
        break;
      case 'seal': // wax cracking
        this.#rustle(t, { dur: 0.05, from: 4000, to: 4000, q: 2, gain: 0.5 });
        this.#rustle(t + 0.06, { dur: 0.08, from: 2500, to: 2500, q: 2, gain: 0.35 });
        this.#thud(t + 0.02, { freq: 140, dur: 0.12, gain: 0.25 });
        break;
      case 'switch': // the lamp's rubber switch clicking over
        this.#rustle(t, { dur: 0.025, from: 5200, to: 5200, q: 3, gain: 0.28 });
        this.#thud(t, { freq: 420, dur: 0.035, gain: 0.08 });
        break;
      case 'draw': // the lamp drawn out from behind the book
        this.#rustle(t, { dur: 0.28, from: 1400, to: 2600, q: 1.4, gain: 0.12 });
        break;
      default:
    }
  }

  #rustle(t, { dur, from, to, q, gain }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  #thud(t, { freq, dur, gain }) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

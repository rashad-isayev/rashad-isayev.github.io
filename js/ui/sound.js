/**
 * Optional sound effects, off by default.
 *
 * Every sound is synthesised with the Web Audio API (filtered noise and short
 * tones), so there are no audio files to download or license. The audio
 * context is only created when the visitor turns sound on, which is also the
 * user gesture browsers require before playing audio.
 */
export class Sound {
  constructor(button) {
    this.button = button;
    this.enabled = false;
    this.ctx = null;
    this.noise = null;
    button?.addEventListener('click', () => this.toggle());
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled && !this.ctx) this.#init();
    this.ctx?.resume?.();
    this.button.setAttribute('aria-pressed', String(this.enabled));
    const label = `Sound effects: ${this.enabled ? 'on' : 'off'}`;
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
    if (this.enabled) this.play('reveal');
  }

  #init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // One second of white noise, reused by every paper-like sound.
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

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

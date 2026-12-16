/** Efek suara sintetis (Web Audio) — tanpa file audio, aman untuk offline. */
class SoundService {
  enabled = true;
  #ctx = null;

  #audio() {
    if (!this.#ctx) this.#ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.#ctx.state === 'suspended') this.#ctx.resume();
    return this.#ctx;
  }

  #tone(freq, duration, { type = 'sine', gain = 0.2, delay = 0 } = {}) {
    if (!this.enabled) return;
    try {
      const ctx = this.#audio();
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration);
    } catch { /* audio tidak tersedia */ }
  }

  tick() { this.#tone(880, 0.12, { type: 'triangle' }); }
  go() { this.#tone(1320, 0.25, { type: 'triangle', gain: 0.25 }); }

  shutter() {
    if (!this.enabled) return;
    try {
      const ctx = this.#audio();
      const len = ctx.sampleRate * 0.12;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      g.gain.value = 0.5;
      src.buffer = buf;
      src.connect(g).connect(ctx.destination);
      src.start();
    } catch { /* abaikan */ }
  }

  success() {
    this.#tone(660, 0.15, { type: 'sine' });
    this.#tone(990, 0.25, { type: 'sine', delay: 0.12 });
  }
}

export const soundService = new SoundService();

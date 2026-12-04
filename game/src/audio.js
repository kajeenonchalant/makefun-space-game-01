// Starlight Salvage — synthesized sound, no audio files.
// One clear job: every bleep, ping and chime the game makes, via WebAudio.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = 0.16;
  }

  ensure() {
    if (this.ctx) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      this.ctx = new Ctor();
      return true;
    } catch {
      return false;
    }
  }

  resume() {
    if (this.ensure() && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  /** A short synthesized tone. `slideTo` glides the pitch; `when` delays it. */
  tone(freq, duration = 0.12, type = 'sine', gain = 1, slideTo = 0, when = 0) {
    if (this.muted || !this.ensure()) return;
    try {
      const t0 = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.exponentialRampToValueAtTime(this.master * gain, t0 + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(amp).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.05);
    } catch {
      // Sound is garnish; a blocked AudioContext must never break the game.
    }
  }

  thrustTick() {
    this.tone(90, 0.08, 'sawtooth', 0.25, 130);
  }

  scanPing() {
    this.tone(880, 0.5, 'sine', 0.8, 220);
    this.tone(1320, 0.3, 'sine', 0.4, 660, 0.08);
  }

  discovery() {
    this.tone(523, 0.14, 'triangle', 0.9);
    this.tone(659, 0.14, 'triangle', 0.9, 0, 0.1);
    this.tone(784, 0.28, 'triangle', 1, 0, 0.2);
  }

  fragment() {
    [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.8, 0, i * 0.09));
  }

  dock() {
    this.tone(330, 0.12, 'square', 0.35);
    this.tone(440, 0.2, 'square', 0.35, 0, 0.1);
  }

  buy() {
    this.tone(988, 0.1, 'sine', 0.7);
    this.tone(1319, 0.18, 'sine', 0.7, 0, 0.08);
  }

  denied() {
    this.tone(180, 0.22, 'square', 0.4, 120);
  }

  win() {
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.85, 0, i * 0.13));
  }

  alarm() {
    this.tone(220, 0.3, 'sawtooth', 0.5, 160);
    this.tone(220, 0.3, 'sawtooth', 0.5, 160, 0.35);
  }
}

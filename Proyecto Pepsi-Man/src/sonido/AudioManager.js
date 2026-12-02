// Sistema de Audio procedural con Web Audio API (SFX + Música arcade dinámica + Mute).
// Se desbloquea automáticamente en la primera interacción del usuario (click o tecla).
export class AudioManager {
  constructor(bus) {
    this.bus = bus;
    this.ctx = null;
    this.muted = false;
    this.musicPlaying = false;
    this.turboMode = false;
    this.chaseMode = false;
    this._step = 0;
    this._nextNoteTime = 0;
    this._timerId = null;

    const unlock = () => this._ensureContext();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    bus.on('can:collected', () => this.playCan());
    bus.on('goldCan:collected', () => this.playGoldCan());
    bus.on('player:jump', () => this.playJump());
    bus.on('player:slide', () => this.playSlide());
    bus.on('player:land', () => this.playLand());
    bus.on('player:hit', () => this.playHit());
    bus.on('player:crushed', () => this.playHit());
    bus.on('player:fell', () => this.playFall());
    bus.on('player:extraLife', () => this.playExtraLife());
    bus.on('checkpoint:reached', () => this.playCheckpoint());
    bus.on('turbo:start', () => { this.turboMode = true; this.playTurbo(); });
    bus.on('turbo:pickup', () => { this.turboMode = true; this.playTurbo(); });
    bus.on('turbo:end', () => { this.turboMode = false; });
    bus.on('chase:start', () => { this.chaseMode = true; this.playSiren(); });
    bus.on('chase:end', () => { this.chaseMode = false; this.playCheckpoint(); });
    bus.on('level:complete', () => this.playVictory());
  }

  _ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.38;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(this.muted ? 0 : 0.38, this.ctx.currentTime);
    }
    return this.muted;
  }

  // ---------- Primitivas de síntesis ----------
  _tone(freq, freqEnd, duration, type = 'triangle', vol = 0.28, delay = 0) {
    const ctx = this._ensureContext();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd && freqEnd !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  _noise(duration, vol = 0.18, highpass = 800, delay = 0) {
    const ctx = this._ensureContext();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  // ---------- Efectos de sonido del juego ----------
  playCan() {
    // Sonido refrescante de lata ("pssht" + "bling" dorado)
    this._noise(0.055, 0.14, 3200, 0);
    this._tone(987.77, 1318.5, 0.09, 'sine', 0.25, 0.01);
    this._tone(1318.5, 1975.5, 0.11, 'triangle', 0.20, 0.05);
  }

  playGoldCan() {
    this._noise(0.08, 0.18, 2800, 0);
    this._tone(783.99, 783.99, 0.09, 'triangle', 0.3, 0.0);
    this._tone(987.77, 987.77, 0.09, 'triangle', 0.3, 0.07);
    this._tone(1318.5, 1567.98, 0.22, 'sine', 0.35, 0.14);
  }

  playJump() {
    this._tone(210, 560, 0.15, 'sine', 0.22, 0);
  }

  playSlide() {
    this._noise(0.18, 0.16, 900, 0);
    this._tone(320, 140, 0.16, 'triangle', 0.18, 0);
  }

  playLand() {
    this._tone(130, 65, 0.06, 'sine', 0.14, 0);
  }

  playHit() {
    this._noise(0.22, 0.35, 180, 0);
    this._tone(180, 52, 0.26, 'sawtooth', 0.32, 0);
  }

  playFall() {
    this._tone(520, 95, 0.45, 'sawtooth', 0.26, 0);
  }

  playExtraLife() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this._tone(n, n, 0.11, 'triangle', 0.28, i * 0.065));
  }

  playCheckpoint() {
    this._tone(587.33, 587.33, 0.10, 'triangle', 0.26, 0);
    this._tone(880.0, 1174.66, 0.20, 'triangle', 0.30, 0.08);
  }

  playTurbo() {
    this._tone(260, 1040, 0.28, 'sawtooth', 0.24, 0);
    this._tone(520, 1560, 0.32, 'triangle', 0.24, 0.06);
  }

  playSiren() {
    this._tone(440, 880, 0.22, 'sawtooth', 0.25, 0);
    this._tone(880, 440, 0.22, 'sawtooth', 0.25, 0.22);
    this._tone(440, 880, 0.24, 'sawtooth', 0.25, 0.44);
  }

  playCountdown(go = false) {
    if (go) {
      this._tone(880, 1318.5, 0.26, 'sawtooth', 0.30, 0);
    } else {
      this._tone(440, 440, 0.12, 'triangle', 0.24, 0);
    }
  }

  playVictory() {
    const melody = [
      [523.25, 0.00, 0.12],
      [659.25, 0.12, 0.12],
      [783.99, 0.24, 0.12],
      [1046.5, 0.36, 0.24],
      [783.99, 0.62, 0.12],
      [1046.5, 0.75, 0.38],
    ];
    for (const [f, d, len] of melody) {
      this._tone(f, f, len, 'triangle', 0.32, d);
    }
  }

  // ---------- Secuenciador de música arcade de fondo ----------
  startMusic() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (this.musicPlaying) return;
    this.musicPlaying = true;
    this._step = 0;
    this._nextNoteTime = ctx.currentTime + 0.05;
    this._timerId = setInterval(() => this._scheduleMusic(), 40);
  }

  stopMusic() {
    this.musicPlaying = false;
    this.turboMode = false;
    this.chaseMode = false;
    if (this._timerId) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
  }

  _scheduleMusic() {
    if (!this.musicPlaying || !this.ctx) return;
    const tempo = this.turboMode ? 172 : (this.chaseMode ? 160 : 142);
    const stepDur = (60 / tempo) / 2; // corcheas

    while (this._nextNoteTime < this.ctx.currentTime + 0.12) {
      this._playStep(this._step, this._nextNoteTime, stepDur);
      this._nextNoteTime += stepDur;
      this._step = (this._step + 1) % 16;
    }
  }

  _playStep(step, t, dur) {
    if (this.muted) return;
    const delay = Math.max(0, t - this.ctx.currentTime);

    // Línea de bajo surf-arcade (walking bass)
    const bassLine = this.chaseMode
      ? [110, 110, 130.8, 146.8, 110, 110, 164.8, 146.8, 98, 98, 116.5, 130.8, 110, 130.8, 146.8, 164.8]
      : [130.8, 164.8, 196.0, 220.0, 130.8, 164.8, 196.0, 220.0, 146.8, 174.6, 220.0, 246.9, 196.0, 164.8, 146.8, 196.0];
    this._tone(bassLine[step], bassLine[step], dur * 0.85, 'triangle', 0.11, delay);

    // Batería ligera (bombo en pares, hi-hat en impares)
    if (step % 2 === 0) {
      this._tone(95, 38, 0.07, 'sine', 0.12, delay);
    } else {
      this._noise(0.03, 0.04, 5000, delay);
    }

    // Riff melódico alegre de viento/brass estilo arcade
    const lead = [523.25, 0, 659.25, 587.33, 523.25, 0, 783.99, 659.25, 587.33, 0, 698.46, 659.25, 587.33, 523.25, 659.25, 783.99];
    if (lead[step] > 0) {
      const f = this.chaseMode ? lead[step] * 0.94 : lead[step];
      this._tone(f, f, dur * 0.75, 'sawtooth', 0.065, delay);
    }
  }
}


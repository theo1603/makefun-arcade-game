// Emberwisp — sound: every effect is synthesised live with WebAudio,
// so the game ships no audio files and plays fully offline.
// A tiny step sequencer hums a bass line under play; M mutes everything.

const NOTE_FREQUENCIES = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0,
};

export class SoundBank {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
    this.noiseBuffer = null;
  }

  // Browsers only let audio start after a gesture; call from the first
  // click or keypress that starts the game.
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
    const length = this.context.sampleRate * 0.5;
    this.noiseBuffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone({ frequency = 440, endFrequency = null, type = 'sine', seconds = 0.12, volume = 0.2, delay = 0 }) {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== null) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  noise({ seconds = 0.2, volume = 0.25, lowpass = 1200, delay = 0 }) {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime + delay;
    const source = this.context.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(start);
    source.stop(start + seconds + 0.02);
  }

  shoot() {
    this.tone({ frequency: 880, endFrequency: 320, type: 'square', seconds: 0.07, volume: 0.08 });
  }

  explode(big = false) {
    this.noise({ seconds: big ? 0.45 : 0.22, volume: big ? 0.35 : 0.2, lowpass: big ? 900 : 1600 });
    this.tone({ frequency: big ? 220 : 160, endFrequency: 40, type: 'sawtooth', seconds: big ? 0.4 : 0.2, volume: 0.16 });
  }

  pickup(combo = 1) {
    const base = NOTE_FREQUENCIES.E5 + combo * 24;
    this.tone({ frequency: base, type: 'sine', seconds: 0.1, volume: 0.16 });
    this.tone({ frequency: base * 1.5, type: 'sine', seconds: 0.14, volume: 0.14, delay: 0.05 });
  }

  sunpetal() {
    [NOTE_FREQUENCIES.C5, NOTE_FREQUENCIES.E5, NOTE_FREQUENCIES.G5, NOTE_FREQUENCIES.C5 * 2].forEach((f, i) => {
      this.tone({ frequency: f, type: 'triangle', seconds: 0.22, volume: 0.16, delay: i * 0.07 });
    });
  }

  hurt() {
    this.tone({ frequency: 320, endFrequency: 60, type: 'sawtooth', seconds: 0.35, volume: 0.25 });
    this.noise({ seconds: 0.25, volume: 0.2, lowpass: 700 });
  }

  dash() {
    this.noise({ seconds: 0.14, volume: 0.12, lowpass: 3200 });
  }

  waveStart() {
    [NOTE_FREQUENCIES.C4, NOTE_FREQUENCIES.G4, NOTE_FREQUENCIES.C5].forEach((f, i) => {
      this.tone({ frequency: f, type: 'triangle', seconds: 0.18, volume: 0.16, delay: i * 0.09 });
    });
  }

  gameOver() {
    [NOTE_FREQUENCIES.A4, NOTE_FREQUENCIES.F4, NOTE_FREQUENCIES.D4, NOTE_FREQUENCIES.C4].forEach((f, i) => {
      this.tone({ frequency: f, type: 'triangle', seconds: 0.4, volume: 0.18, delay: i * 0.22 });
    });
  }

  startMusic() {
    if (!this.context || this.musicTimer) return;
    // A slow eight-step bass walk; one soft triangle note per step.
    const bassLine = ['C3', 'G3', 'A3', 'E3', 'F3', 'C3', 'G3', 'B3'];
    this.musicTimer = window.setInterval(() => {
      if (this.muted) return;
      const note = bassLine[this.musicStep % bassLine.length];
      this.tone({ frequency: NOTE_FREQUENCIES[note] / 2, type: 'triangle', seconds: 0.5, volume: 0.07 });
      if (this.musicStep % 2 === 0) {
        this.tone({ frequency: NOTE_FREQUENCIES[note] * 2, type: 'sine', seconds: 0.3, volume: 0.03 });
      }
      this.musicStep++;
    }, 300);
  }

  stopMusic() {
    if (this.musicTimer) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

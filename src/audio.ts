/* Emberfall audio engine. Music is Toneweft songs from music/ (see src/music.ts); sound effects are synthesized live with Web Audio. */

import { Engine, parseSong, type Song } from 'toneweft';
import { THEME_SONGS, THEME_LOOPS } from './music';

type ThemeId = 'menu' | 'map' | 'ashen' | 'whisper' | 'frost' | 'sanctum' | 'throne';

// Music bus trim, set to the old sequencer's loudness.
const TONEWEFT_TRIM = 0.92;

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private reverb!: ConvolverNode;
  private reverbGain!: GainNode;
  private sfxVerb!: GainNode;
  private noiseBuf!: AudioBuffer;
  private musicLevel = 1; // 0..1, from the music slider (0 when muted)
  private sfxLevel = 1;
  private currentTheme: ThemeId = 'menu';
  private playing = false;
  private intensity = false;
  private started = false;
  private tw: Engine | null = null;
  private twTrim!: GainNode;
  private twSongs = new Map<ThemeId, Song>();
  private twTheme: ThemeId | null = null;

  get ready(): boolean { return this.ctx !== null; }

  async init(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 20;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    this.master.connect(comp).connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.22 * this.musicLevel;
    this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.55 * this.sfxLevel;
    this.sfxBus.connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(2.8, 2.2);
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.5;
    this.reverbGain.connect(this.reverb).connect(this.master);
    this.sfxVerb = ctx.createGain();
    this.sfxVerb.gain.value = this.sfxLevel;
    this.sfxVerb.connect(this.reverbGain);
    this.noiseBuf = this.makeNoise(1.5);
    this.twTrim = ctx.createGain();
    this.twTrim.gain.value = TONEWEFT_TRIM;
    this.twTrim.connect(this.musicBus);
    // Toneweft has its own reverb, so it goes straight to the music bus and skips ours.
    this.tw = new Engine(ctx, { destination: this.twTrim, masterChain: false });
    if (ctx.state === 'suspended') await ctx.resume();
    this.started = true;
    if (this.playing) this.startToneweft(this.currentTheme, this.intensity);
  }

  private makeImpulse(duration: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  private makeNoise(duration: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** Music level 0..1 (slider position, squared so the slider feels even to the ear). */
  setMusicLevel(v: number) {
    this.musicLevel = v * v;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(0.22 * this.musicLevel, this.ctx.currentTime, 0.08);
  }
  /** Sound-effect level 0..1, same curve. */
  setSfxLevel(v: number) {
    this.sfxLevel = v * v;
    if (!this.ctx) return;
    this.sfxBus.gain.setTargetAtTime(0.55 * this.sfxLevel, this.ctx.currentTime, 0.05);
    this.sfxVerb.gain.setTargetAtTime(this.sfxLevel, this.ctx.currentTime, 0.05);
  }

  playMusic(theme: ThemeId, intensity = false): void {
    if (this.currentTheme === theme && this.playing && this.intensity === intensity) return;
    this.currentTheme = theme;
    this.intensity = intensity;
    this.playing = true;
    if (!this.ctx) return;
    this.startToneweft(theme, intensity);
  }

  stopMusic(): void {
    this.playing = false;
    this.tw?.pause();
    this.twTheme = null;
  }

  private startToneweft(theme: ThemeId, intensity: boolean): void {
    const tw = this.tw;
    if (!tw) return;
    if (theme !== this.twTheme) {
      let song = this.twSongs.get(theme);
      if (!song) {
        const parsed = parseSong(THEME_SONGS[theme]);
        if (!parsed.ok) {
          console.error(`toneweft: could not parse the ${theme} song`, parsed.errors);
          return;
        }
        song = parsed.song;
        this.twSongs.set(theme, song);
      }
      tw.load(song);
      const numbered = song.bars.filter((bar) => bar.number >= 1);
      tw.setLoop(
        THEME_LOOPS[theme] ?? {
          fromBar: numbered[0].number,
          toBar: numbered[numbered.length - 1].number,
        },
      );
      tw.setLayerVolume('boss', intensity ? 1 : 0);
      tw.play();
      this.twTheme = theme;
    } else {
      tw.setLayerVolume('boss', intensity ? 1 : 0, 1.5);
      if (!tw.playing) tw.play();
    }
  }

  /* ----------------------------------- SFX ----------------------------------- */

  private sfxTone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine', slide = 0, delay = 0): void {
    if (!this.ctx || this.sfxLevel <= 0) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.sfxBus);
    const send = ctx.createGain(); send.gain.value = 0.25;
    g.connect(send).connect(this.sfxVerb);
    o.start(t); o.stop(t + dur + 0.05);
  }

  private sfxNoise(vol: number, dur: number, freq: number, type: BiquadFilterType = 'bandpass', slide = 0): void {
    if (!this.ctx || this.sfxLevel <= 0) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t);
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t); src.stop(t + dur + 0.05);
  }

  sfx(name: string): void {
    if (!this.ctx || this.sfxLevel <= 0) return;
    switch (name) {
      case 'hit':
        this.sfxNoise(0.16, 0.1, 900, 'bandpass', 0.5);
        this.sfxTone(160, 0.1, 0.16, 'triangle', 0.5);
        break;
      case 'crit':
        this.sfxNoise(0.24, 0.16, 1200, 'bandpass', 0.4);
        this.sfxTone(220, 0.18, 0.2, 'square', 0.35);
        this.sfxTone(110, 0.22, 0.18, 'triangle', 0.5);
        break;
      case 'slash':
        this.sfxNoise(0.14, 0.14, 2600, 'highpass', 0.3);
        break;
      case 'fire':
        this.sfxNoise(0.18, 0.5, 700, 'lowpass', 2.2);
        this.sfxTone(140, 0.4, 0.08, 'sawtooth', 1.6);
        break;
      case 'ice':
        this.sfxTone(1200, 0.25, 0.08, 'sine', 0.5);
        this.sfxTone(1800, 0.2, 0.05, 'sine', 0.6, 0.04);
        break;
      case 'heal':
        [523, 659, 784].forEach((f, i) => this.sfxTone(f, 0.35, 0.08, 'sine', 1.15, i * 0.06));
        break;
      case 'shield':
        this.sfxTone(320, 0.35, 0.12, 'triangle', 1.4);
        this.sfxNoise(0.1, 0.2, 3200, 'highpass');
        break;
      case 'dodge':
        this.sfxNoise(0.12, 0.16, 2400, 'highpass', 0.4);
        break;
      case 'death':
        this.sfxTone(180, 0.6, 0.14, 'sawtooth', 0.3);
        this.sfxNoise(0.12, 0.5, 800, 'lowpass', 0.4);
        break;
      case 'cast':
        this.sfxTone(440, 0.22, 0.06, 'triangle', 1.5);
        break;
      case 'ult':
        this.sfxTone(110, 0.8, 0.18, 'sawtooth', 3.0);
        this.sfxTone(330, 0.9, 0.08, 'triangle', 2.0, 0.05);
        this.sfxNoise(0.2, 0.9, 500, 'lowpass', 3.0);
        break;
      case 'summon':
        this.sfxTone(300, 0.4, 0.1, 'sine', 2.2);
        this.sfxTone(450, 0.3, 0.06, 'triangle', 1.8, 0.1);
        break;
      case 'victory':
        [523, 659, 784, 1047].forEach((f, i) => this.sfxTone(f, 0.6, 0.11, 'triangle', 1, i * 0.12));
        break;
      case 'defeat':
        [392, 330, 262, 196].forEach((f, i) => this.sfxTone(f, 0.5, 0.1, 'sine', 0.95, i * 0.16));
        break;
      case 'levelup':
        [523, 659, 784, 1047, 1319].forEach((f, i) => this.sfxTone(f, 0.4, 0.09, 'sine', 1.02, i * 0.08));
        break;
      case 'click':
        this.sfxTone(700, 0.06, 0.06, 'triangle', 0.9);
        break;
      case 'back':
        this.sfxTone(400, 0.08, 0.05, 'triangle', 0.7);
        break;
      case 'boss':
        this.sfxTone(70, 1.2, 0.2, 'sawtooth', 0.8);
        this.sfxTone(140, 1.0, 0.1, 'triangle', 0.9, 0.1);
        this.sfxNoise(0.15, 1.0, 300, 'lowpass', 0.5);
        break;
      case 'select':
        this.sfxTone(523, 0.15, 0.08, 'triangle', 1.2);
        this.sfxTone(784, 0.25, 0.07, 'sine', 1.1, 0.07);
        break;
    }
  }
}

export const audio = new AudioEngine();
if (new URLSearchParams(location.search).has('audiodebug')) {
  (window as any).__emberfallAudio = audio;
}
export type { ThemeId };

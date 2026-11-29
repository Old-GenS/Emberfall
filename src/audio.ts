/* Emberfall audio engine. Music is Toneweft songs from music/ (see src/music.ts); sound effects are
   Toneweft sounds from sfx/emberfall.sfx. */

import { Engine, Sfx, parseSfx, parseSong, type Song } from 'toneweft';
import { THEME_SONGS, THEME_LOOPS, THEME_GAIN_DB } from './music';
import sfxText from '../sfx/emberfall.sfx?raw';

type ThemeId = 'menu' | 'map' | 'ashen' | 'whisper' | 'frost' | 'sanctum' | 'throne';

// Music bus trim: puts the music (-38.5 LUFS, see tools/music-check.mjs) about 2 LU under the combat SFX.
const TONEWEFT_TRIM = 1.64;

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private reverb!: ConvolverNode;
  private reverbGain!: GainNode;
  private sfxVerb!: GainNode;
  private musicLevel = 1; // 0..1, from the music slider (0 when muted)
  private sfxLevel = 1;
  private currentTheme: ThemeId = 'menu';
  private playing = false;
  private intensity = false;
  private started = false;
  private tw: Engine | null = null;
  private fx: Sfx | null = null;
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
    this.twTrim = ctx.createGain();
    this.twTrim.gain.value = TONEWEFT_TRIM;
    this.twTrim.connect(this.musicBus);
    // Toneweft has its own reverb, so it goes straight to the music bus and skips ours.
    this.tw = new Engine(ctx, { destination: this.twTrim, masterChain: false });
    const sounds = parseSfx(sfxText);
    if (sounds.ok) {
      this.fx = new Sfx(ctx, { destination: this.sfxBus, reverb: this.sfxVerb });
      this.fx.load(sounds.bank);
    } else {
      console.error('toneweft: could not parse sfx/emberfall.sfx', sounds.errors);
    }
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
      this.twTrim.gain.setValueAtTime(TONEWEFT_TRIM * Math.pow(10, THEME_GAIN_DB[theme] / 20), this.ctx!.currentTime);
      tw.play();
      this.twTheme = theme;
    } else {
      tw.setLayerVolume('boss', intensity ? 1 : 0, 1.5);
      if (!tw.playing) tw.play();
    }
  }

  /* ----------------------------------- SFX ----------------------------------- */

  /** Plays a named sound from sfx/emberfall.sfx; unknown names are ignored. */
  sfx(name: string): void {
    if (!this.ctx || this.sfxLevel <= 0) return;
    this.fx?.play(name);
  }
}

export const audio = new AudioEngine();
if (new URLSearchParams(location.search).has('audiodebug')) {
  (window as any).__emberfallAudio = audio;
}
export type { ThemeId };

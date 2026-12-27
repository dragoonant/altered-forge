// Altered Forge — One Audio Module (Web Audio API, 3.0s Equal-Power Crossfade Loop Baking, Safari Unlock, Multi-Take SFX)
import type { LogEventType } from '../engine/types';

export interface AudioManifest {
  sfx: Record<string, string[]>;
  music: Record<string, string>;
}

export const AUDIO_MANIFEST: AudioManifest = {
  "sfx": {
    "play_card": [
      "./audio/sfx/play_card-1.mp3?v=6911cef1",
      "./audio/sfx/play_card-2.mp3?v=3d7f3c7a",
      "./audio/sfx/play_card-3.mp3?v=7595e2ac"
    ],
    "draw": [
      "./audio/sfx/draw-1.mp3?v=94f0e360",
      "./audio/sfx/draw-2.mp3?v=b9c0a2fe",
      "./audio/sfx/draw-3.mp3?v=f8ccfa41"
    ],
    "mana": [
      "./audio/sfx/mana-1.mp3?v=e51b53c6",
      "./audio/sfx/mana-2.mp3?v=136141f3"
    ],
    "boost": [
      "./audio/sfx/boost-1.mp3?v=a04cc9a2",
      "./audio/sfx/boost-2.mp3?v=84587143",
      "./audio/sfx/boost-3.mp3?v=f20e95dc"
    ],
    "status": [
      "./audio/sfx/status-1.mp3?v=a444b0bd",
      "./audio/sfx/status-2.mp3?v=6650c6ca"
    ],
    "token": [
      "./audio/sfx/token-1.mp3?v=e5e87277",
      "./audio/sfx/token-2.mp3?v=9cdf6d79"
    ],
    "sabotage": [
      "./audio/sfx/sabotage-1.mp3?v=4eb34719",
      "./audio/sfx/sabotage-2.mp3?v=f37af795"
    ],
    "resupply": [
      "./audio/sfx/resupply-1.mp3?v=e4845ab7",
      "./audio/sfx/resupply-2.mp3?v=8c332502"
    ],
    "dice": [
      "./audio/sfx/dice-1.mp3?v=de2f09aa",
      "./audio/sfx/dice-2.mp3?v=86d6948e"
    ],
    "advance": [
      "./audio/sfx/advance-1.mp3?v=8df1aba3",
      "./audio/sfx/advance-2.mp3?v=83b84d59"
    ],
    "tumult": [
      "./audio/sfx/tumult-1.mp3?v=df9c5cb5",
      "./audio/sfx/tumult-2.mp3?v=b3e25155"
    ],
    "hero": [
      "./audio/sfx/hero-1.mp3?v=4df2087f",
      "./audio/sfx/hero-2.mp3?v=f07368c0"
    ],
    "support": [
      "./audio/sfx/support-1.mp3?v=065eab69",
      "./audio/sfx/support-2.mp3?v=e1a45e58"
    ],
    "pass": [
      "./audio/sfx/pass-1.mp3?v=0267ec67",
      "./audio/sfx/pass-2.mp3?v=a692fa22"
    ]
  },
  "music": {
    "title": "./audio/music/title.mp3?v=e9227e61",
    "battle": "./audio/music/battle.mp3?v=d2448f1b",
    "tense": "./audio/music/tense.mp3?v=301fcc1f",
    "victory": "./audio/music/victory.mp3?v=1a31bbb7",
    "defeat": "./audio/music/defeat.mp3?v=e30136b4"
  }
};

export type MusicTrack = 'title' | 'battle' | 'tense' | 'victory' | 'defeat';

const LOG_TO_SFX: Partial<Record<LogEventType, string>> = {
  PLAY_CARD: 'play_card',
  BOOST: 'boost',
  STATUS: 'status',
  TOKEN: 'token',
  SABOTAGE: 'sabotage',
  RESUPPLY: 'resupply',
  DRAW: 'draw',
  MORNING_DRAW: 'draw',
  EXPAND_MANA: 'mana',
  DIE_ROLL: 'dice',
  ADVANCE: 'advance',
  RETREAT_EXP: 'sabotage',
  TUMULT_REVEAL: 'tumult',
  HERO_ABILITY: 'hero',
  LANDMARK_ABILITY: 'hero',
  RESERVE_SUPPORT: 'support',
  PASS: 'pass',
  AFTER_YOU: 'support',
  ARENA_START: 'tumult',
  GAME_OVER: 'advance',
};

class AudioManager {
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, AudioBuffer | null>();
  private lastTake = new Map<string, number>();
  private lastPlayAt = new Map<string, number>();
  private currentTrack: MusicTrack | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  private musicLoadToken = 0;
  private sfxVolume = 0.75;
  private musicVolume = 0.45;
  private muted = false;
  private unlocked = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const wake = () => {
        void this.wake();
      };
      window.addEventListener('pointerup', wake, { passive: true });
      window.addEventListener('touchend', wake, { passive: true });
      window.addEventListener('click', wake, { passive: true });
      window.addEventListener('keydown', wake, { passive: true });
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    return this.ctx;
  }

  async wake(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // retry on next gesture
      }
    }
    if (ctx.state === 'running' && !this.unlocked) {
      this.unlocked = true;
      if (this.currentTrack && !this.musicSource) {
        void this.playMusic(this.currentTrack);
      }
    }
  }

  setLevels(sfx: number, music: number, muted: boolean): void {
    this.sfxVolume = sfx;
    this.musicVolume = music;
    this.muted = muted;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(muted ? 0 : music, this.ctx.currentTime, 0.08);
    }
  }

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(url)) return this.bufferCache.get(url) ?? null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) {
        this.bufferCache.set(url, null);
        return null;
      }
      const arr = await res.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr);
      this.bufferCache.set(url, buf);
      return buf;
    } catch {
      this.bufferCache.set(url, null);
      return null;
    }
  }

  /** Trim silence/outro fade and bake a 3.0s equal-power crossfade loop (gundam-forge/weiss-forge M8 lesson) */
  private bakeSeamlessLoop(ctx: AudioContext, buf: AudioBuffer): AudioBuffer {
    const sr = buf.sampleRate;
    const ch = buf.numberOfChannels;
    const data0 = buf.getChannelData(0);
    const threshold = 0.008;
    let start = 0;
    while (start < data0.length && Math.abs(data0[start]) < threshold) start++;
    let end = data0.length - 1;
    while (end > start && Math.abs(data0[end]) < threshold) end--;
    // Trim extra quiet outro fade (~1.2s) if track is long enough
    if (end - start > sr * 12) {
      end -= Math.floor(sr * 1.2);
    }
    const trimmedLen = Math.max(sr * 2, end - start);
    const fadeSamples = Math.min(Math.floor(sr * 3.0), Math.floor(trimmedLen / 4));
    const loopLen = trimmedLen - fadeSamples;
    const out = ctx.createBuffer(ch, loopLen, sr);
    for (let c = 0; c < ch; c++) {
      const src = buf.getChannelData(c);
      const dst = out.getChannelData(c);
      for (let i = 0; i < loopLen; i++) {
        if (i < fadeSamples) {
          const t = i / fadeSamples;
          const fadeIn = Math.sin(t * Math.PI * 0.5);
          const fadeOut = Math.cos(t * Math.PI * 0.5);
          dst[i] = src[start + i] * fadeIn + src[start + loopLen + i] * fadeOut;
        } else {
          dst[i] = src[start + i];
        }
      }
    }
    return out;
  }

  async playMusic(track: MusicTrack): Promise<void> {
    if (this.currentTrack === track && this.musicSource) return;
    this.currentTrack = track;
    const url = AUDIO_MANIFEST.music[track];
    if (!url) {
      this.stopMusic();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    const token = ++this.musicLoadToken;
    await this.wake();
    if (ctx.state !== 'running') return;
    const rawBuf = await this.loadBuffer(url);
    if (!rawBuf || token !== this.musicLoadToken) return;

    this.stopMusic();
    const shouldLoop = track === 'title' || track === 'battle' || track === 'tense';
    const playBuf = shouldLoop ? this.bakeSeamlessLoop(ctx, rawBuf) : rawBuf;

    const src = ctx.createBufferSource();
    src.buffer = playBuf;
    src.loop = shouldLoop;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(this.muted ? 0 : this.musicVolume, ctx.currentTime + 0.6);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    this.musicSource = src;
    this.musicGain = gain;
  }

  stopMusic(): void {
    if (this.musicSource) {
      try {
        this.musicSource.stop();
        this.musicSource.disconnect();
      } catch {
        // ignore
      }
      this.musicSource = null;
    }
    if (this.musicGain) {
      try {
        this.musicGain.disconnect();
      } catch {
        // ignore
      }
      this.musicGain = null;
    }
  }

  playForLogType(type: LogEventType): void {
    const tag = LOG_TO_SFX[type];
    if (tag) void this.playSfx(tag);
  }

  async playSfx(tag: string): Promise<void> {
    if (this.muted || this.sfxVolume <= 0) return;
    const now = performance.now();
    const last = this.lastPlayAt.get(tag) ?? 0;
    if (now - last < 90) return; // rate limit (card-games.md §6)
    this.lastPlayAt.set(tag, now);

    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const takes = AUDIO_MANIFEST.sfx[tag];
    if (takes && takes.length > 0) {
      const prev = this.lastTake.get(tag) ?? -1;
      let idx = Math.floor(Math.random() * takes.length);
      if (takes.length > 1 && idx === prev) idx = (idx + 1) % takes.length;
      this.lastTake.set(tag, idx);
      const buf = await this.loadBuffer(takes[idx]);
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = this.sfxVolume;
        src.connect(g);
        g.connect(ctx.destination);
        src.start();
        return;
      }
    }

    // Gentle tactile synth floor when MP3s are not yet generated/loaded
    this.playSynthFallback(ctx, tag);
  }

  private playSynthFallback(ctx: AudioContext, tag: string): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const vol = this.sfxVolume * 0.14;
    if (tag === 'advance' || tag === 'tumult') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, t);
      osc.frequency.exponentialRampToValueAtTime(660, t + 0.18);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    } else if (tag === 'sabotage') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.14);
      g.gain.setValueAtTime(vol * 0.7, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    } else if (tag === 'boost' || tag === 'hero') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(780, t + 0.12);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.exponentialRampToValueAtTime(200, t + 0.08);
      g.gain.setValueAtTime(vol * 0.75, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    }
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.28);
  }
}

export const audio = new AudioManager();

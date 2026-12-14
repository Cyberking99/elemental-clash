import type { ElementType } from "@elemental-clash/shared";
import type { CombatEvent } from "@elemental-clash/game-core";

export interface AudioSettings {
  readonly muted: boolean;
  readonly volume: number; // 0.0 to 1.0
}

export type MusicMode = "none" | "menu" | "battle" | "victory";

export type AudioClipKey =
  | "bgm-menu"
  | "bgm-battle"
  | "bgm-battle-intense"
  | "bgm-victory"
  | "sfx-ui-confirm"
  | "sfx-jump"
  | "sfx-swing-light"
  | "sfx-swing-heavy"
  | "sfx-hit-light"
  | "sfx-hit-heavy"
  | "sfx-hit-ultimate"
  | "sfx-block"
  | "sfx-cast-fire"
  | "sfx-cast-water"
  | "sfx-cast-earth"
  | "sfx-cast-air"
  | "sfx-ult-activate"
  | "sfx-countdown"
  | "sfx-round-fight"
  | "sfx-ko-gong";

const AUDIO_CLIP_FILES: Record<AudioClipKey, string> = {
  "bgm-menu": "./assets/audio/bgm-menu.ogg",
  "bgm-battle": "./assets/audio/bgm-battle.ogg",
  "bgm-battle-intense": "./assets/audio/bgm-battle-intense.ogg",
  "bgm-victory": "./assets/audio/bgm-victory.ogg",
  "sfx-ui-confirm": "./assets/audio/sfx-ui-confirm.ogg",
  "sfx-jump": "./assets/audio/sfx-jump.ogg",
  "sfx-swing-light": "./assets/audio/sfx-swing-light.ogg",
  "sfx-swing-heavy": "./assets/audio/sfx-swing-heavy.ogg",
  "sfx-hit-light": "./assets/audio/sfx-hit-light.ogg",
  "sfx-hit-heavy": "./assets/audio/sfx-hit-heavy.ogg",
  "sfx-hit-ultimate": "./assets/audio/sfx-hit-ultimate.ogg",
  "sfx-block": "./assets/audio/sfx-block.ogg",
  "sfx-cast-fire": "./assets/audio/sfx-cast-fire.ogg",
  "sfx-cast-water": "./assets/audio/sfx-cast-water.ogg",
  "sfx-cast-earth": "./assets/audio/sfx-cast-earth.ogg",
  "sfx-cast-air": "./assets/audio/sfx-cast-air.ogg",
  "sfx-ult-activate": "./assets/audio/sfx-ult-activate.ogg",
  "sfx-countdown": "./assets/audio/sfx-countdown.ogg",
  "sfx-round-fight": "./assets/audio/sfx-round-fight.ogg",
  "sfx-ko-gong": "./assets/audio/sfx-ko-gong.ogg",
};

const PRIORITY_CLIPS: readonly AudioClipKey[] = [
  "bgm-menu",
  "bgm-battle",
  "bgm-battle-intense",
  "bgm-victory",
  "sfx-ui-confirm",
  "sfx-round-fight",
  "sfx-ko-gong",
];

/**
 * Studio WebAudio sample engine + mastering rack (compressor, stereo hall reverb,
 * pause low-pass ducking, subtle hit pitch randomization, and arcade voice announcer)
 * with graceful procedural fallback in headless/offline environments.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;

  private settings: AudioSettings;
  private unlockBound: (() => void) | null = null;

  private readonly rawBuffers = new Map<AudioClipKey, ArrayBuffer>();
  private readonly decodedBuffers = new Map<AudioClipKey, AudioBuffer>();
  private readonly pendingLoads = new Set<AudioClipKey>();
  private preloadStarted = false;

  private musicMode: MusicMode = "none";
  private battleIntense = false;
  private musicDucked = false;
  private activeMusicKey: AudioClipKey | null = null;
  private activeMusicSource: AudioBufferSourceNode | null = null;
  private speechTimer: ReturnType<typeof setTimeout> | null = null;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private voicesHandler: (() => void) | null = null;

  constructor(initialSettings: AudioSettings = { muted: false, volume: 0.7 }) {
    this.settings = {
      muted: initialSettings.muted,
      volume: Math.max(0, Math.min(1, initialSettings.volume)),
    };
    if (typeof window !== "undefined") {
      if (window.speechSynthesis) {
        this.cachedVoices = window.speechSynthesis.getVoices();
        this.voicesHandler = () => {
          this.cachedVoices = window.speechSynthesis.getVoices();
        };
        window.speechSynthesis.addEventListener?.("voiceschanged", this.voicesHandler);
      }
      this.unlockBound = () => {
        // On iOS Safari 17+, route audio to playback session so silent switch does not mute SFX
        try {
          const nav = navigator as Navigator & { audioSession?: { type: string } };
          if (nav.audioSession && nav.audioSession.type !== "playback") {
            nav.audioSession.type = "playback";
          }
        } catch {
          // Ignore unsupported browsers
        }
        const ctx = this.ensureContext();
        if (ctx) {
          this.decodeAllAvailable();
          if (this.musicMode !== "none" && !this.activeMusicSource) {
            this.syncMusicPlayback();
          }
        }
      };
      window.addEventListener("pointerdown", this.unlockBound, { passive: true });
      window.addEventListener("touchstart", this.unlockBound, { passive: true });
      window.addEventListener("keydown", this.unlockBound, { passive: true });
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden && this.ctx && this.ctx.state !== "running") {
          void this.ctx.resume().catch(() => {});
        }
      });
    }
  }

  preloadAssets(): void {
    if (typeof window === "undefined" || typeof fetch === "undefined") return;
    if (this.preloadStarted) return;
    this.preloadStarted = true;

    const allKeys = Object.keys(AUDIO_CLIP_FILES) as AudioClipKey[];
    const orderedKeys = [
      ...PRIORITY_CLIPS,
      ...allKeys.filter((k) => !PRIORITY_CLIPS.includes(k)),
    ];

    for (const key of orderedKeys) {
      void this.loadClipBuffer(key);
    }
  }

  setSettings(settings: AudioSettings): void {
    this.settings = {
      muted: settings.muted,
      volume: Math.max(0, Math.min(1, settings.volume)),
    };
    if (this.masterGain && this.ctx) {
      const target = this.isSilent() ? 0 : this.settings.volume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    }
    if (this.isSilent()) {
      this.cancelSpeech();
    }
  }

  getSettings(): AudioSettings {
    return this.settings;
  }

  getMusicMode(): MusicMode {
    return this.musicMode;
  }

  startMusic(mode: MusicMode): void {
    this.preloadAssets();
    const sameMode = this.musicMode === mode;
    this.musicMode = mode;

    if (mode === "none") {
      this.stopActiveMusicSource();
      return;
    }

    if (!sameMode || !this.activeMusicSource) {
      this.syncMusicPlayback();
    }
  }

  setBattleIntensity(intense: boolean): void {
    if (this.battleIntense === intense) return;
    this.battleIntense = intense;
    if (this.musicMode === "battle") {
      this.syncMusicPlayback();
    }
  }

  setMusicDucked(ducked: boolean): void {
    this.musicDucked = ducked;
    if (!this.ctx || !this.musicGain || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(ducked ? 0.16 : 0.42, now, 0.08);
    this.musicFilter.frequency.setTargetAtTime(ducked ? 900 : 18500, now, 0.08);
  }

  stopMusic(): void {
    this.musicMode = "none";
    this.stopActiveMusicSource();
  }

  handleCombatEvents(events: readonly CombatEvent[], arenaWidth = 1920): void {
    if (this.isSilent()) return;

    for (const event of events) {
      switch (event.kind) {
        case "hit": {
          const pan = Math.max(-0.48, Math.min(0.48, ((event.impactX / arenaWidth) * 2 - 1) * 0.48));
          if (event.blocked) {
            this.playBlock(pan);
          } else if (event.attackType === "ultimate") {
            this.playUltimateHit(pan);
          } else if (event.attackType === "heavy" || event.attackType === "special") {
            this.playHeavyHit(pan);
          } else {
            this.playLightHit(pan);
          }
          if (!event.blocked && event.comboCount >= 2) {
            this.playComboAccent(event.comboCount);
          }
          break;
        }
        case "projectile-spawn":
          this.playElementalCast(event.element);
          break;
        case "ultimate-activated":
          this.playUltimateActivation(event.element);
          break;
        case "round-start":
          this.playRoundBell();
          this.announce("Fight!");
          break;
        case "ko":
          this.playKoGong();
          break;
        case "match-end":
          this.playVictoryFanfare();
          break;
        case "round-end":
          break;
      }
    }
  }

  announce(phrase: string): void {
    if (this.isSilent() || typeof window === "undefined") return;
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") return;

    if (this.speechTimer !== null) {
      clearTimeout(this.speechTimer);
      this.speechTimer = null;
    }

    const speakNow = () => {
      try {
        if (this.isSilent()) return;
        const utterance = new SpeechSynthesisUtterance(phrase);
        utterance.lang = "en-US";
        utterance.pitch = 0.85;
        utterance.rate = 0.94;
        utterance.volume = Math.min(1, Math.max(0.45, this.settings.volume));

        const voices = this.cachedVoices.length > 0 ? this.cachedVoices : synth.getVoices();
        const preferred =
          voices.find(
            (v) =>
              v.lang.startsWith("en") &&
              /daniel|david|george|male|uk english male|guy/i.test(v.name),
          ) ?? voices.find((v) => v.lang.startsWith("en"));
        if (preferred) {
          utterance.voice = preferred;
        }
        synth.speak(utterance);
      } catch {
        // Safe fallback when speech synthesis is unavailable/blocked
      }
    };

    try {
      // Work around Chromium bug where synchronous cancel() + speak() drops the utterance
      if (synth.speaking || synth.pending) {
        synth.cancel();
        this.speechTimer = setTimeout(() => {
          this.speechTimer = null;
          speakNow();
        }, 45);
      } else {
        speakNow();
      }
    } catch {
      // Ignore
    }
  }

  playUiSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (this.playClip(ctx, "sfx-ui-confirm", { gain: 0.65, pitchJitter: 0.04 })) return;
    this.playTone(ctx, { type: "triangle", startFreq: 520, endFreq: 780, duration: 0.08, gain: 0.14 });
  }

  playSwing(heavy: boolean, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    const key = heavy ? "sfx-swing-heavy" : "sfx-swing-light";
    if (this.playClip(ctx, key, { gain: heavy ? 0.68 : 0.52, pitchJitter: 0.08, pan })) return;

    this.playNoiseBurst(ctx, {
      duration: heavy ? 0.12 : 0.07,
      filterFreq: heavy ? 1150 : 2200,
      gain: heavy ? 0.15 : 0.09,
    });
  }

  playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (this.playClip(ctx, "sfx-jump", { gain: 0.56, pitchJitter: 0.07 })) return;
    this.playTone(ctx, { type: "sine", startFreq: 180, endFreq: 390, duration: 0.11, gain: 0.12 });
  }

  playCountdownTick(isFight: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (isFight) {
      this.playRoundBell();
      return;
    }
    if (this.playClip(ctx, "sfx-countdown", { gain: 0.62, pitchJitter: 0.02 })) return;
    this.playTone(ctx, { type: "triangle", startFreq: 480, endFreq: 440, duration: 0.1, gain: 0.16 });
  }

  playComboAccent(comboCount: number): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    const pentatonic = [587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66];
    const freq = pentatonic[Math.min(pentatonic.length - 1, Math.max(0, comboCount - 2))]!;
    this.playTone(ctx, {
      type: "triangle",
      startFreq: freq,
      endFreq: freq * 1.03,
      duration: 0.13,
      gain: 0.12,
    });
  }

  playLightHit(pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (this.playClip(ctx, "sfx-hit-light", { gain: 0.85, pitchJitter: 0.09, pan })) return;
    this.playTone(ctx, { type: "triangle", startFreq: 220, endFreq: 70, duration: 0.09, gain: 0.28 });
    this.playNoiseBurst(ctx, { duration: 0.06, filterFreq: 1800, gain: 0.2 });
  }

  playHeavyHit(pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (this.playClip(ctx, "sfx-hit-heavy", { gain: 0.94, pitchJitter: 0.07, pan })) return;
    this.playTone(ctx, { type: "sawtooth", startFreq: 160, endFreq: 42, duration: 0.17, gain: 0.34 });
    this.playNoiseBurst(ctx, { duration: 0.11, filterFreq: 1100, gain: 0.3 });
  }

  playUltimateHit(pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (this.playClip(ctx, "sfx-hit-ultimate", { gain: 1.0, pitchJitter: 0.04, pan })) return;
    this.playTone(ctx, { type: "sawtooth", startFreq: 130, endFreq: 32, duration: 0.32, gain: 0.42 });
    this.playNoiseBurst(ctx, { duration: 0.24, filterFreq: 850, gain: 0.36 });
  }

  playBlock(pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (this.playClip(ctx, "sfx-block", { gain: 0.78, pitchJitter: 0.07, pan })) return;
    this.playTone(ctx, { type: "square", startFreq: 880, endFreq: 520, duration: 0.08, gain: 0.18 });
    this.playNoiseBurst(ctx, { duration: 0.05, filterFreq: 3400, gain: 0.16 });
  }

  playElementalCast(element: ElementType, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    const clipMap: Record<ElementType, AudioClipKey> = {
      fire: "sfx-cast-fire",
      water: "sfx-cast-water",
      earth: "sfx-cast-earth",
      air: "sfx-cast-air",
    };
    if (this.playClip(ctx, clipMap[element], { gain: 0.88, pitchJitter: 0.06, pan })) return;

    this.playNoiseBurst(ctx, { duration: 0.18, filterFreq: 1400, gain: 0.22 });
  }

  playUltimateActivation(element: ElementType): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    this.playClip(ctx, "sfx-ult-activate", { gain: 0.92, pitchJitter: 0.02 });
    this.playElementalCast(element);
  }

  playRoundBell(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (this.playClip(ctx, "sfx-round-fight", { gain: 0.9 })) return;
    this.playTone(ctx, { type: "triangle", startFreq: 660, endFreq: 655, duration: 0.32, gain: 0.22 });
  }

  playKoGong(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (this.playClip(ctx, "sfx-ko-gong", { gain: 1.0 })) return;
    this.playTone(ctx, { type: "sawtooth", startFreq: 145, endFreq: 52, duration: 0.55, gain: 0.36 });
  }

  playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (this.activeMusicKey === "bgm-victory") return;
    if (this.playClip(ctx, "bgm-victory", { gain: 0.72 })) return;
    const notes = [293.66, 392.0, 440.0, 587.33];
    notes.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: "triangle",
        startFreq: freq,
        endFreq: freq,
        duration: 0.36,
        gain: 0.16,
        delay: idx * 0.09,
      });
    });
  }

  destroy(): void {
    this.stopMusic();
    this.cancelSpeech();
    if (typeof window !== "undefined") {
      if (this.voicesHandler && window.speechSynthesis?.removeEventListener) {
        window.speechSynthesis.removeEventListener("voiceschanged", this.voicesHandler);
        this.voicesHandler = null;
      }
      if (this.unlockBound) {
        window.removeEventListener("pointerdown", this.unlockBound);
        window.removeEventListener("keydown", this.unlockBound);
        this.unlockBound = null;
      }
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.compressor = null;
    this.sfxGain = null;
    this.reverbNode = null;
    this.reverbSend = null;
    this.musicGain = null;
    this.musicFilter = null;
  }

  private cancelSpeech(): void {
    if (this.speechTimer !== null) {
      clearTimeout(this.speechTimer);
      this.speechTimer = null;
    }
    if (typeof window === "undefined") return;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore
    }
  }

  private isSilent(): boolean {
    return this.settings.muted || this.settings.volume <= 0;
  }

  private async loadClipBuffer(key: AudioClipKey): Promise<void> {
    if (this.decodedBuffers.has(key) || this.rawBuffers.has(key) || this.pendingLoads.has(key)) {
      return;
    }
    this.pendingLoads.add(key);
    try {
      const response = await fetch(AUDIO_CLIP_FILES[key], { cache: "force-cache" });
      if (!response.ok) return;
      const arrayBuf = await response.arrayBuffer();
      this.rawBuffers.set(key, arrayBuf);
      if (this.ctx) {
        await this.decodeClip(this.ctx, key, arrayBuf);
      }
    } catch {
      // Ignore offline/headless fetch errors; procedural synthesis handles playback cleanly
    } finally {
      this.pendingLoads.delete(key);
    }
  }

  private decodeAllAvailable(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const [key, raw] of this.rawBuffers.entries()) {
      if (!this.decodedBuffers.has(key)) {
        void this.decodeClip(ctx, key, raw);
      }
    }
  }

  private async decodeClip(
    ctx: AudioContext,
    key: AudioClipKey,
    raw: ArrayBuffer,
  ): Promise<void> {
    if (this.decodedBuffers.has(key)) return;
    try {
      const audioBuf = await ctx.decodeAudioData(raw.slice(0));
      this.decodedBuffers.set(key, audioBuf);
      // If active music mode needs this buffer right now, start it cleanly
      if (this.desiredMusicClip() === key && !this.activeMusicSource) {
        this.syncMusicPlayback();
      }
    } catch {
      // Ignore decode issues
    }
  }

  private desiredMusicClip(): AudioClipKey | null {
    switch (this.musicMode) {
      case "menu":
        return "bgm-menu";
      case "battle":
        return this.battleIntense ? "bgm-battle-intense" : "bgm-battle";
      case "victory":
        return "bgm-victory";
      case "none":
      default:
        return null;
    }
  }

  private syncMusicPlayback(): void {
    const targetKey = this.desiredMusicClip();
    if (!targetKey) {
      this.stopActiveMusicSource();
      return;
    }

    if (this.activeMusicKey === targetKey && this.activeMusicSource) {
      return;
    }

    const ctx = this.ctx;
    const musicFilter = this.musicFilter;
    if (!ctx || !musicFilter || ctx.state !== "running") return;

    const buffer = this.decodedBuffers.get(targetKey);
    if (!buffer) {
      void this.loadClipBuffer(targetKey);
      return;
    }

    this.stopActiveMusicSource();
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = targetKey !== "bgm-victory";
    src.connect(musicFilter);
    src.onended = () => {
      if (this.activeMusicSource === src) {
        this.activeMusicSource = null;
        this.activeMusicKey = null;
      }
    };
    src.start(ctx.currentTime);
    this.activeMusicSource = src;
    this.activeMusicKey = targetKey;
  }

  private stopActiveMusicSource(): void {
    if (this.activeMusicSource) {
      try {
        this.activeMusicSource.onended = null;
        this.activeMusicSource.stop();
        this.activeMusicSource.disconnect();
      } catch {
        // Already stopped
      }
      this.activeMusicSource = null;
    }
    this.activeMusicKey = null;
  }

  private playClip(
    ctx: AudioContext,
    key: AudioClipKey,
    opts: { gain: number; pitchJitter?: number; pan?: number },
  ): boolean {
    const buffer = this.decodedBuffers.get(key);
    const sfxOut = this.sfxGain;
    if (!buffer || !sfxOut) return false;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if (opts.pitchJitter && opts.pitchJitter > 0) {
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * opts.pitchJitter;
    }

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(opts.gain, ctx.currentTime);

    if (opts.pan && typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, opts.pan)), ctx.currentTime);
      src.connect(voiceGain);
      voiceGain.connect(panner);
      panner.connect(sfxOut);
    } else {
      src.connect(voiceGain);
      voiceGain.connect(sfxOut);
    }

    src.start(ctx.currentTime);
    return true;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.buildMasterRack(this.ctx);
      } catch {
        return null;
      }
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildMasterRack(ctx: AudioContext): void {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(this.isSilent() ? 0 : this.settings.volume, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.16, ctx.currentTime);
    compressor.connect(masterGain);

    const sfxGain = ctx.createGain();
    sfxGain.gain.setValueAtTime(0.88, ctx.currentTime);
    sfxGain.connect(compressor);

    const reverbSend = ctx.createGain();
    reverbSend.gain.setValueAtTime(0.16, ctx.currentTime);
    const reverbNode = ctx.createConvolver();
    reverbNode.buffer = this.createHallImpulse(ctx);
    sfxGain.connect(reverbSend);
    reverbSend.connect(reverbNode);
    reverbNode.connect(compressor);

    const musicGain = ctx.createGain();
    musicGain.gain.setValueAtTime(this.musicDucked ? 0.16 : 0.42, ctx.currentTime);
    musicGain.connect(compressor);

    const musicFilter = ctx.createBiquadFilter();
    musicFilter.type = "lowpass";
    musicFilter.frequency.setValueAtTime(this.musicDucked ? 900 : 18500, ctx.currentTime);
    musicFilter.connect(musicGain);

    this.masterGain = masterGain;
    this.compressor = compressor;
    this.sfxGain = sfxGain;
    this.reverbNode = reverbNode;
    this.reverbSend = reverbSend;
    this.musicGain = musicGain;
    this.musicFilter = musicFilter;
  }

  private createHallImpulse(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.72);
    const buf = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        const decay = Math.exp(-5.5 * (i / length));
        data[i] = (Math.random() * 2 - 1) * decay;
      }
    }
    return buf;
  }

  private playTone(
    ctx: AudioContext,
    opts: {
      type: OscillatorType;
      startFreq: number;
      endFreq: number;
      duration: number;
      gain: number;
      delay?: number;
    },
  ): void {
    const out = this.sfxGain ?? this.masterGain ?? ctx.destination;
    const startAt = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.startFreq, startAt);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), startAt + opts.duration);

    gainNode.gain.setValueAtTime(Math.max(0.001, opts.gain), startAt);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + opts.duration);

    osc.connect(gainNode);
    gainNode.connect(out);

    osc.start(startAt);
    osc.stop(startAt + opts.duration + 0.01);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    opts: { duration: number; filterFreq: number; gain: number },
  ): void {
    const out = this.sfxGain ?? this.masterGain ?? ctx.destination;
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * opts.duration));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(opts.filterFreq, ctx.currentTime);

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(Math.max(0.001, opts.gain), ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + opts.duration);

    source.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(out);

    source.start(ctx.currentTime);
  }
}

let sharedAudioInstance: AudioSystem | null = null;

export function getSharedAudio(initial?: AudioSettings): AudioSystem {
  if (!sharedAudioInstance) {
    sharedAudioInstance = new AudioSystem(initial);
  } else if (initial) {
    sharedAudioInstance.setSettings(initial);
  }
  return sharedAudioInstance;
}

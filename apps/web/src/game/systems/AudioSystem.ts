import type { ElementType } from "@elemental-clash/shared";
import type { CombatEvent } from "@elemental-clash/game-core";

export interface AudioSettings {
  readonly muted: boolean;
  readonly volume: number; // 0.0 to 1.0
}

export type MusicMode = "none" | "menu" | "battle" | "victory";

// D-minor pentatonic frequencies (Hz) for cohesive Eastern martial-arts feel
const MENU_NOTES = [293.66, 349.23, 392.0, 440.0, 523.25, 440.0, 392.0, 349.23];
const BATTLE_BASS = [73.42, 73.42, 87.31, 73.42, 98.0, 98.0, 110.0, 87.31];
const BATTLE_LEAD = [
  293.66, 0, 349.23, 392.0, 440.0, 0, 523.25, 440.0,
  392.0, 349.23, 293.66, 0, 392.0, 440.0, 587.33, 523.25,
];

/**
 * Lightweight procedural WebAudio synthesizer + dynamic BGM sequencer.
 * Works 100% offline, adds zero binary audio weight, and degrades safely
 * when WebAudio is unavailable (e.g. headless tests or restricted environments).
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings;
  private unlockBound: (() => void) | null = null;

  private musicMode: MusicMode = "none";
  private battleIntense = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private stepIndex = 0;

  constructor(initialSettings: AudioSettings = { muted: false, volume: 0.7 }) {
    this.settings = {
      muted: initialSettings.muted,
      volume: Math.max(0, Math.min(1, initialSettings.volume)),
    };
    if (typeof window !== "undefined") {
      this.unlockBound = () => {
        const ctx = this.ensureContext();
        if (ctx && this.musicMode !== "none" && !this.musicTimer) {
          this.restartMusicLoop();
        }
      };
      window.addEventListener("pointerdown", this.unlockBound, { passive: true });
      window.addEventListener("keydown", this.unlockBound, { passive: true });
    }
  }

  setSettings(settings: AudioSettings): void {
    this.settings = {
      muted: settings.muted,
      volume: Math.max(0, Math.min(1, settings.volume)),
    };
  }

  getSettings(): AudioSettings {
    return this.settings;
  }

  getMusicMode(): MusicMode {
    return this.musicMode;
  }

  startMusic(mode: MusicMode): void {
    if (this.musicMode === mode && this.musicTimer) return;
    this.musicMode = mode;
    this.stepIndex = 0;
    this.clearMusicTimer();

    if (mode === "none") return;

    if (mode === "victory") {
      this.playVictoryFanfare();
    }

    this.restartMusicLoop();
  }

  setBattleIntensity(intense: boolean): void {
    if (this.battleIntense === intense) return;
    this.battleIntense = intense;
    if (this.musicMode === "battle") {
      this.restartMusicLoop();
    }
  }

  stopMusic(): void {
    this.musicMode = "none";
    this.clearMusicTimer();
  }

  handleCombatEvents(events: readonly CombatEvent[]): void {
    if (this.settings.muted || this.settings.volume <= 0) return;

    for (const event of events) {
      switch (event.kind) {
        case "hit":
          if (event.blocked) {
            this.playBlock();
          } else if (event.attackType === "ultimate") {
            this.playUltimateHit();
          } else if (event.attackType === "heavy" || event.attackType === "special") {
            this.playHeavyHit();
          } else {
            this.playLightHit();
          }
          if (!event.blocked && event.comboCount >= 2) {
            this.playComboAccent(event.comboCount);
          }
          break;
        case "projectile-spawn":
          this.playElementalCast(event.element);
          break;
        case "ultimate-activated":
          this.playUltimateActivation(event.element);
          break;
        case "round-start":
          this.playRoundBell();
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

  playUiSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    this.playTone(ctx, {
      type: "triangle",
      startFreq: 520,
      endFreq: 780,
      duration: 0.08,
      gain: 0.14,
    });
  }

  playSwing(heavy: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    this.playNoiseBurst(ctx, {
      duration: heavy ? 0.12 : 0.07,
      filterFreq: heavy ? 1150 : 2200,
      gain: heavy ? 0.15 : 0.09,
    });
    this.playTone(ctx, {
      type: "sine",
      startFreq: heavy ? 260 : 420,
      endFreq: heavy ? 95 : 190,
      duration: heavy ? 0.11 : 0.06,
      gain: heavy ? 0.1 : 0.06,
    });
  }

  playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    this.playTone(ctx, {
      type: "sine",
      startFreq: 180,
      endFreq: 390,
      duration: 0.11,
      gain: 0.12,
    });
  }

  playCountdownTick(isFight: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (isFight) {
      this.playRoundBell();
      return;
    }
    this.playTone(ctx, {
      type: "triangle",
      startFreq: 480,
      endFreq: 440,
      duration: 0.1,
      gain: 0.16,
    });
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
      duration: 0.12,
      gain: 0.11,
    });
  }

  playLightHit(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    this.playTone(ctx, {
      type: "triangle",
      startFreq: 220,
      endFreq: 70,
      duration: 0.09,
      gain: 0.28,
    });
    this.playNoiseBurst(ctx, { duration: 0.06, filterFreq: 1800, gain: 0.2 });
  }

  playHeavyHit(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    this.playTone(ctx, {
      type: "sawtooth",
      startFreq: 160,
      endFreq: 42,
      duration: 0.17,
      gain: 0.34,
    });
    this.playNoiseBurst(ctx, { duration: 0.11, filterFreq: 1100, gain: 0.3 });
  }

  playUltimateHit(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    this.playTone(ctx, {
      type: "sawtooth",
      startFreq: 130,
      endFreq: 32,
      duration: 0.32,
      gain: 0.42,
    });
    this.playNoiseBurst(ctx, { duration: 0.24, filterFreq: 850, gain: 0.36 });
  }

  playBlock(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    this.playTone(ctx, {
      type: "square",
      startFreq: 880,
      endFreq: 520,
      duration: 0.08,
      gain: 0.18,
    });
    this.playNoiseBurst(ctx, { duration: 0.05, filterFreq: 3400, gain: 0.16 });
  }

  playElementalCast(element: ElementType): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    if (element === "fire") {
      this.playNoiseBurst(ctx, { duration: 0.18, filterFreq: 950, gain: 0.24 });
      this.playTone(ctx, { type: "sawtooth", startFreq: 240, endFreq: 110, duration: 0.16, gain: 0.16 });
    } else if (element === "earth") {
      this.playTone(ctx, { type: "triangle", startFreq: 110, endFreq: 45, duration: 0.22, gain: 0.32 });
      this.playNoiseBurst(ctx, { duration: 0.16, filterFreq: 420, gain: 0.25 });
    } else if (element === "water") {
      this.playNoiseBurst(ctx, { duration: 0.2, filterFreq: 1600, gain: 0.2 });
      this.playTone(ctx, { type: "sine", startFreq: 360, endFreq: 210, duration: 0.18, gain: 0.15 });
    } else {
      this.playNoiseBurst(ctx, { duration: 0.15, filterFreq: 2600, gain: 0.2 });
      this.playTone(ctx, { type: "sine", startFreq: 520, endFreq: 840, duration: 0.14, gain: 0.12 });
    }
  }

  playUltimateActivation(element: ElementType): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    const baseFreq =
      element === "fire" ? 220 : element === "water" ? 260 : element === "earth" ? 150 : 320;
    this.playTone(ctx, {
      type: "sawtooth",
      startFreq: baseFreq,
      endFreq: baseFreq * 2.2,
      duration: 0.36,
      gain: 0.26,
    });
    this.playTone(ctx, {
      type: "sine",
      startFreq: baseFreq * 0.5,
      endFreq: baseFreq * 1.5,
      duration: 0.38,
      gain: 0.22,
    });
  }

  playRoundBell(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    this.playTone(ctx, { type: "triangle", startFreq: 660, endFreq: 655, duration: 0.32, gain: 0.22 });
    this.playTone(ctx, { type: "sine", startFreq: 990, endFreq: 985, duration: 0.28, gain: 0.14 });
  }

  playKoGong(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
    this.playTone(ctx, { type: "sawtooth", startFreq: 145, endFreq: 52, duration: 0.55, gain: 0.36 });
    this.playTone(ctx, { type: "triangle", startFreq: 290, endFreq: 120, duration: 0.5, gain: 0.22 });
    this.playNoiseBurst(ctx, { duration: 0.28, filterFreq: 700, gain: 0.26 });
  }

  playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isSilent()) return;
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
    this.clearMusicTimer();
    this.musicMode = "none";
    if (typeof window !== "undefined" && this.unlockBound) {
      window.removeEventListener("pointerdown", this.unlockBound);
      window.removeEventListener("keydown", this.unlockBound);
      this.unlockBound = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private isSilent(): boolean {
    return this.settings.muted || this.settings.volume <= 0;
  }

  private clearMusicTimer(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private restartMusicLoop(): void {
    this.clearMusicTimer();
    if (typeof window === "undefined" || this.musicMode === "none") return;

    const stepMs =
      this.musicMode === "battle"
        ? this.battleIntense
          ? 202 // ~148 BPM eighth notes for final round / low-HP climax
          : 224 // ~134 BPM driving battle tempo
        : 325; // ~92 BPM serene sanctuary menu pulse

    this.musicTimer = setInterval(() => {
      this.tickMusicStep();
    }, stepMs);
  }

  private tickMusicStep(): void {
    if (this.isSilent() || !this.ctx || this.ctx.state !== "running") return;
    const ctx = this.ctx;
    const step = this.stepIndex;
    this.stepIndex += 1;

    if (this.musicMode === "menu" || this.musicMode === "victory") {
      // Soft atmospheric sanctuary chime & distant taiko pulse
      if (step % 4 === 0) {
        this.playTone(ctx, {
          type: "sine",
          startFreq: 98,
          endFreq: 55,
          duration: 0.28,
          gain: 0.09,
        });
      }
      if (step % 2 === 0) {
        const note = MENU_NOTES[(step / 2) % MENU_NOTES.length]!;
        this.playTone(ctx, {
          type: "triangle",
          startFreq: note,
          endFreq: note * 0.998,
          duration: 0.42,
          gain: 0.045,
        });
      }
      return;
    }

    if (this.musicMode === "battle") {
      const barStep = step % 8;
      const phraseStep = step % 16;

      // Taiko low drum on beats 1, 4, 5 (and extra drive when intense)
      if (barStep === 0 || barStep === 3 || barStep === 4 || (this.battleIntense && barStep === 6)) {
        this.playTone(ctx, {
          type: "sine",
          startFreq: 128,
          endFreq: 46,
          duration: 0.16,
          gain: 0.14,
        });
      }

      // Snappy wooden clack / rim accent on off-beats
      if (barStep === 2 || barStep === 6) {
        this.playNoiseBurst(ctx, {
          duration: 0.04,
          filterFreq: 2800,
          gain: 0.055,
        });
      }

      // Driving bass ostinato
      const bassFreq = BATTLE_BASS[barStep]!;
      this.playTone(ctx, {
        type: "triangle",
        startFreq: bassFreq,
        endFreq: bassFreq * 0.99,
        duration: 0.19,
        gain: 0.085,
      });

      // Pentatonic combat lead riff
      const leadFreq = BATTLE_LEAD[phraseStep]!;
      if (leadFreq > 0) {
        this.playTone(ctx, {
          type: this.battleIntense ? "sawtooth" : "triangle",
          startFreq: leadFreq,
          endFreq: leadFreq,
          duration: 0.17,
          gain: this.battleIntense ? 0.042 : 0.05,
        });
      }
    }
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
      } catch {
        return null;
      }
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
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
    const startAt = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const scaledGain = Math.max(0.001, opts.gain * this.settings.volume);

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.startFreq, startAt);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), startAt + opts.duration);

    gainNode.gain.setValueAtTime(scaledGain, startAt);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + opts.duration);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(startAt);
    osc.stop(startAt + opts.duration + 0.01);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    opts: { duration: number; filterFreq: number; gain: number },
  ): void {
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
    const scaledGain = Math.max(0.001, opts.gain * this.settings.volume);
    gainNode.gain.setValueAtTime(scaledGain, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + opts.duration);

    source.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);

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

import type { ElementType } from "@elemental-clash/shared";
import type { CombatEvent } from "@elemental-clash/game-core";

export interface AudioSettings {
  readonly muted: boolean;
  readonly volume: number; // 0.0 to 1.0
}

/**
 * Lightweight procedural WebAudio synthesizer for crisp fighting-game SFX.
 * Works 100% offline, adds zero binary asset weight, and degrades safely if
 * WebAudio is unavailable (e.g. headless tests or restricted environments).
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings;
  private unlockBound: (() => void) | null = null;

  constructor(initialSettings: AudioSettings = { muted: false, volume: 0.7 }) {
    this.settings = initialSettings;
    if (typeof window !== "undefined") {
      this.unlockBound = () => this.ensureContext();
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
        case "round-end":
        case "match-end":
          break;
      }
    }
  }

  playUiSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.settings.muted || this.settings.volume <= 0) return;
    this.playTone(ctx, {
      type: "triangle",
      startFreq: 520,
      endFreq: 760,
      duration: 0.08,
      gain: 0.14,
    });
  }

  playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.settings.muted || this.settings.volume <= 0) return;
    this.playTone(ctx, {
      type: "sine",
      startFreq: 180,
      endFreq: 390,
      duration: 0.11,
      gain: 0.12,
    });
  }

  playLightHit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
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
    if (!ctx) return;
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
    if (!ctx) return;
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
    if (!ctx) return;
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
    if (!ctx) return;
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
    if (!ctx) return;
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
    if (!ctx) return;
    this.playTone(ctx, { type: "triangle", startFreq: 660, endFreq: 655, duration: 0.32, gain: 0.22 });
    this.playTone(ctx, { type: "sine", startFreq: 990, endFreq: 985, duration: 0.28, gain: 0.14 });
  }

  playKoGong(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, { type: "sawtooth", startFreq: 145, endFreq: 52, duration: 0.55, gain: 0.36 });
    this.playTone(ctx, { type: "triangle", startFreq: 290, endFreq: 120, duration: 0.5, gain: 0.22 });
    this.playNoiseBurst(ctx, { duration: 0.28, filterFreq: 700, gain: 0.26 });
  }

  destroy(): void {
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
    },
  ): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const scaledGain = Math.max(0.001, opts.gain * this.settings.volume);

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + opts.duration);

    gainNode.gain.setValueAtTime(scaledGain, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + opts.duration + 0.01);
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

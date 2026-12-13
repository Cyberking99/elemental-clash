import { describe, expect, it } from "vitest";
import { AudioSystem } from "../../apps/web/src/game/systems/AudioSystem.js";

describe("AudioSystem graceful degradation and settings", () => {
  it("clamps volume cleanly and handles combat events safely without browser AudioContext", () => {
    const audio = new AudioSystem({ muted: false, volume: 0.8 });
    expect(audio.getSettings()).toEqual({ muted: false, volume: 0.8 });

    audio.setSettings({ muted: false, volume: 2.5 });
    expect(audio.getSettings().volume).toBe(1);

    audio.setSettings({ muted: true, volume: -0.4 });
    expect(audio.getSettings()).toEqual({ muted: true, volume: 0 });

    // Must not throw in headless Node environment where AudioContext is undefined
    expect(() =>
      audio.handleCombatEvents([
        {
          kind: "hit",
          attackerSlot: "p1",
          defenderSlot: "p2",
          attackType: "heavy",
          element: "fire",
          damage: 14,
          blocked: false,
          comboCount: 1,
          impactX: 960,
          impactY: 120,
        },
        { kind: "ko", winnerSlot: "p1", defeatedSlot: "p2" },
        { kind: "match-end", winnerSlot: "p1", score: { p1: 2, p2: 0 } },
      ]),
    ).not.toThrow();

    // Music sequencer, ducking, announcer & dynamic SFX cues degrade cleanly headless
    audio.preloadAssets();
    audio.startMusic("menu");
    expect(audio.getMusicMode()).toBe("menu");
    audio.startMusic("battle");
    audio.setBattleIntensity(true);
    audio.setMusicDucked(true);
    expect(audio.getMusicMode()).toBe("battle");
    expect(() => {
      audio.announce("Round 1! Fight!");
      audio.playSwing(true, -0.3);
      audio.playElementalCast("water", 0.25);
      audio.playCountdownTick(false);
      audio.playComboAccent(3);
      audio.playVictoryFanfare();
    }).not.toThrow();
    audio.setMusicDucked(false);
    audio.stopMusic();
    expect(audio.getMusicMode()).toBe("none");

    audio.destroy();
  });
});

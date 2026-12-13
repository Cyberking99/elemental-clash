import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from "@elemental-clash/shared";
import { useAppStore } from "../../app/store.js";
import { gameBridge } from "../bridge.js";
import { getSharedAudio } from "../systems/AudioSystem.js";

export class CharacterSelectScene extends Phaser.Scene {
  private unsubscribeStart: (() => void) | null = null;
  private unsubscribeMenu: (() => void) | null = null;
  private unsubscribeAudio: (() => void) | null = null;

  constructor() {
    super({ key: "CharacterSelectScene" });
  }

  create(): void {
    const { audioMuted, audioVolume } = useAppStore.getState();
    const audio = getSharedAudio({ muted: audioMuted, volume: audioVolume });
    audio.startMusic("menu");

    this.drawBackdrop();
    gameBridge.emit("scene-changed", { scene: "CharacterSelectScene" });

    this.unsubscribeAudio = gameBridge.on("audio-settings-changed", (settings) => {
      audio.setSettings(settings);
    });

    this.unsubscribeStart = gameBridge.on("start-local-match", () => {
      audio.playUiSelect();
      this.scene.start("ArenaScene");
    });

    this.unsubscribeMenu = gameBridge.on("return-to-menu", () => {
      audio.playUiSelect();
      this.scene.start("MenuScene");
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());
  }

  private drawBackdrop(): void {
    if (this.textures.exists("arena-sanctuary-bg")) {
      this.add
        .image(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2, "arena-sanctuary-bg")
        .setDisplaySize(GAME_DESIGN_WIDTH, GAME_DESIGN_HEIGHT)
        .setTint(0x94a3b8);

      const scrim = this.add.graphics();
      scrim.fillGradientStyle(0x020617, 0x020617, 0x070b14, 0x020617, 0.76, 0.76, 0.72, 0.8);
      scrim.fillRect(0, 0, GAME_DESIGN_WIDTH, GAME_DESIGN_HEIGHT);
    } else {
      const bg = this.add.graphics();
      bg.fillGradientStyle(0x070b14, 0x0b1224, 0x17142b, 0x0c1726, 1);
      bg.fillRect(0, 0, GAME_DESIGN_WIDTH, GAME_DESIGN_HEIGHT);
    }

    // Subtle 4-element ambient glow pillars behind the React selection cards
    const accents = [0xf97316, 0x38bdf8, 0x84cc16, 0xe2e8f0];
    const glow = this.add.graphics();
    accents.forEach((color, idx) => {
      const x = 320 + idx * 425;
      glow.fillStyle(color, 0.08);
      glow.fillCircle(x, 520, 190);
    });
  }

  private cleanup(): void {
    if (this.unsubscribeStart) {
      this.unsubscribeStart();
      this.unsubscribeStart = null;
    }
    if (this.unsubscribeMenu) {
      this.unsubscribeMenu();
      this.unsubscribeMenu = null;
    }
    if (this.unsubscribeAudio) {
      this.unsubscribeAudio();
      this.unsubscribeAudio = null;
    }
  }
}

import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from "@elemental-clash/shared";
import { gameBridge } from "../bridge.js";

export class CharacterSelectScene extends Phaser.Scene {
  private unsubscribeStart: (() => void) | null = null;
  private unsubscribeMenu: (() => void) | null = null;

  constructor() {
    super({ key: "CharacterSelectScene" });
  }

  create(): void {
    this.drawBackdrop();
    gameBridge.emit("scene-changed", { scene: "CharacterSelectScene" });

    this.unsubscribeStart = gameBridge.on("start-local-match", () => {
      this.scene.start("ArenaScene");
    });

    this.unsubscribeMenu = gameBridge.on("return-to-menu", () => {
      this.scene.start("MenuScene");
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());
  }

  private drawBackdrop(): void {
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x070b14, 0x0b1224, 0x17142b, 0x0c1726, 1);
    bg.fillRect(0, 0, GAME_DESIGN_WIDTH, GAME_DESIGN_HEIGHT);

    // Subtle 4-element ambient glow pillars behind the React selection cards
    const accents = [0xf97316, 0x38bdf8, 0x84cc16, 0xe2e8f0];
    accents.forEach((color, idx) => {
      const x = 320 + idx * 425;
      bg.fillStyle(color, 0.08);
      bg.fillCircle(x, 520, 190);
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
  }
}

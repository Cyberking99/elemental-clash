import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from "@elemental-clash/shared";
import { gameBridge } from "../bridge.js";

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super({ key: "PreloadScene" });
  }

  preload(): void {
    gameBridge.emit("scene-changed", { scene: "PreloadScene" });

    const centerX = GAME_DESIGN_WIDTH / 2;
    const centerY = GAME_DESIGN_HEIGHT / 2;
    const barWidth = 460;
    const barHeight = 16;

    const frame = this.add.graphics();
    frame.lineStyle(2, 0x475569, 1);
    frame.strokeRoundedRect(centerX - barWidth / 2, centerY - barHeight / 2, barWidth, barHeight, 8);

    const fill = this.add.graphics();

    this.add
      .text(centerX, centerY - 38, "LOADING ELEMENTAL CLASH...", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "20px",
        color: "#cbd5e1",
        letterSpacing: 4,
      })
      .setOrigin(0.5);

    this.load.on("progress", (value: number) => {
      fill.clear();
      fill.fillStyle(0xf59e0b, 1);
      fill.fillRoundedRect(
        centerX - barWidth / 2 + 2,
        centerY - barHeight / 2 + 2,
        Math.max(8, (barWidth - 4) * value),
        barHeight - 4,
        6,
      );
    });
  }

  create(): void {
    this.scene.start("MenuScene");
  }
}

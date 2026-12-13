import Phaser from "phaser";
import { gameBridge } from "../bridge.js";

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  create(): void {
    gameBridge.emit("scene-changed", { scene: "BootScene" });
    this.scene.start("PreloadScene");
  }
}

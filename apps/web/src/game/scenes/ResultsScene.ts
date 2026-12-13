import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH, type ElementType } from "@elemental-clash/shared";
import { useAppStore } from "../../app/store.js";
import { gameBridge } from "../bridge.js";

const ELEMENT_GLOW: Record<ElementType, number> = {
  fire: 0xf97316,
  water: 0x38bdf8,
  earth: 0x84cc16,
  air: 0xe2e8f0,
};

export class ResultsScene extends Phaser.Scene {
  private unsubscribeStart: (() => void) | null = null;
  private unsubscribeSelect: (() => void) | null = null;
  private unsubscribeMenu: (() => void) | null = null;
  private onKeyDown: ((event: KeyboardEvent) => void) | null = null;

  constructor() {
    super({ key: "ResultsScene" });
  }

  create(): void {
    const summary = useAppStore.getState().matchSummary;
    const glow = summary ? ELEMENT_GLOW[summary.winnerElement] : 0xf59e0b;

    const bg = this.add.graphics();
    bg.fillGradientStyle(0x070b14, 0x090f20, 0x111827, 0x090d1a, 1);
    bg.fillRect(0, 0, GAME_DESIGN_WIDTH, GAME_DESIGN_HEIGHT);

    bg.fillStyle(glow, 0.14);
    bg.fillCircle(GAME_DESIGN_WIDTH / 2, 460, 340);
    bg.lineStyle(2, glow, 0.35);
    bg.strokeCircle(GAME_DESIGN_WIDTH / 2, 460, 380);

    gameBridge.emit("scene-changed", { scene: "ResultsScene" });

    this.unsubscribeStart = gameBridge.on("start-local-match", () => {
      this.scene.start("ArenaScene");
    });

    this.unsubscribeSelect = gameBridge.on("open-character-select", () => {
      this.scene.start("CharacterSelectScene");
    });

    this.unsubscribeMenu = gameBridge.on("return-to-menu", () => {
      this.scene.start("MenuScene");
    });

    this.onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "KeyR" || event.code === "Enter") {
        event.preventDefault();
        this.scene.start("ArenaScene");
      } else if (event.code === "Escape") {
        event.preventDefault();
        this.scene.start("MenuScene");
      }
    };
    window.addEventListener("keydown", this.onKeyDown);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());
  }

  private cleanup(): void {
    if (this.unsubscribeStart) {
      this.unsubscribeStart();
      this.unsubscribeStart = null;
    }
    if (this.unsubscribeSelect) {
      this.unsubscribeSelect();
      this.unsubscribeSelect = null;
    }
    if (this.unsubscribeMenu) {
      this.unsubscribeMenu();
      this.unsubscribeMenu = null;
    }
    if (this.onKeyDown) {
      window.removeEventListener("keydown", this.onKeyDown);
      this.onKeyDown = null;
    }
  }
}

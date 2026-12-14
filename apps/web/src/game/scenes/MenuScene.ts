import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from "@elemental-clash/shared";
import { useAppStore } from "../../app/store.js";
import { gameBridge } from "../bridge.js";
import { attachCenteredDesignCamera, fitCoverBackdrop } from "../rendering/viewport.js";
import { getSharedAudio } from "../systems/AudioSystem.js";

interface AmbientOrb {
  shape: Phaser.GameObjects.Arc;
  baseY: number;
  speed: number;
  amplitude: number;
  phase: number;
}

export class MenuScene extends Phaser.Scene {
  private unsubscribeSelect: (() => void) | null = null;
  private unsubscribeOnline: (() => void) | null = null;
  private unsubscribeStart: (() => void) | null = null;
  private unsubscribeAudio: (() => void) | null = null;
  private onKeyDown: ((event: KeyboardEvent) => void) | null = null;
  private orbs: AmbientOrb[] = [];

  constructor() {
    super({ key: "MenuScene" });
  }

  create(): void {
    attachCenteredDesignCamera(this);
    const { audioMuted, audioVolume } = useAppStore.getState();
    const audio = getSharedAudio({ muted: audioMuted, volume: audioVolume });
    audio.startMusic("menu");

    this.orbs = [];
    this.drawBackdrop();
    this.createAmbientOrbs();

    gameBridge.emit("scene-changed", { scene: "MenuScene" });

    this.unsubscribeAudio = gameBridge.on("audio-settings-changed", (settings) => {
      audio.setSettings(settings);
    });

    this.unsubscribeSelect = gameBridge.on("open-character-select", () => {
      audio.playUiSelect();
      this.scene.start("CharacterSelectScene");
    });

    this.unsubscribeOnline = gameBridge.on("open-online-lobby", () => {
      audio.playUiSelect();
      this.scene.start("OnlineLobbyScene");
    });

    this.unsubscribeStart = gameBridge.on("start-local-match", () => {
      audio.playUiSelect();
      this.scene.start("ArenaScene");
    });

    this.onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Enter") {
        event.preventDefault();
        audio.playUiSelect();
        this.scene.start("CharacterSelectScene");
      }
    };
    window.addEventListener("keydown", this.onKeyDown);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cleanup();
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.cleanup();
    });
  }

  update(time: number): void {
    const seconds = time / 1000;
    for (const orb of this.orbs) {
      orb.shape.y = orb.baseY + Math.sin(seconds * orb.speed + orb.phase) * orb.amplitude;
    }
  }

  private drawBackdrop(): void {
    if (this.textures.exists("arena-sanctuary-bg")) {
      const bg = this.add
        .image(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2, "arena-sanctuary-bg")
        .setTint(0xcbd5e1);
      fitCoverBackdrop(this, bg, 1.04);

      const scrim = this.add.graphics();
      scrim.fillGradientStyle(0x020617, 0x020617, 0x090d1a, 0x020617, 0.66, 0.66, 0.56, 0.72);
      scrim.fillRect(-1600, -1000, GAME_DESIGN_WIDTH + 3200, GAME_DESIGN_HEIGHT + 2000);
      return;
    }

    const bg = this.add.graphics();
    bg.fillGradientStyle(0x090d1a, 0x0b1224, 0x1e1326, 0x0f172a, 1);
    bg.fillRect(-1600, -1000, GAME_DESIGN_WIDTH + 3200, GAME_DESIGN_HEIGHT + 2000);

    // Distant mountain silhouettes for 2.5D atmosphere
    const mountains = this.add.graphics();
    mountains.fillStyle(0x111a2e, 0.9);
    mountains.beginPath();
    mountains.moveTo(0, 820);
    mountains.lineTo(280, 560);
    mountains.lineTo(580, 710);
    mountains.lineTo(960, 480);
    mountains.lineTo(1320, 690);
    mountains.lineTo(1640, 530);
    mountains.lineTo(GAME_DESIGN_WIDTH, 760);
    mountains.lineTo(GAME_DESIGN_WIDTH, GAME_DESIGN_HEIGHT);
    mountains.lineTo(0, GAME_DESIGN_HEIGHT);
    mountains.closePath();
    mountains.fillPath();

    // Subtle glowing elemental horizon divider
    const horizon = this.add.graphics();
    horizon.fillGradientStyle(0xf97316, 0x38bdf8, 0xf97316, 0x38bdf8, 0.16, 0.16, 0, 0);
    horizon.fillRect(0, 760, GAME_DESIGN_WIDTH, 320);

    horizon.lineStyle(2, 0x475569, 0.5);
    horizon.beginPath();
    horizon.moveTo(0, 760);
    horizon.lineTo(GAME_DESIGN_WIDTH, 760);
    horizon.strokePath();
  }

  private createAmbientOrbs(): void {
    const palette = [0xf97316, 0x38bdf8, 0x84cc16, 0xe2e8f0];
    const positions = [
      { x: 260, y: 340, r: 90, color: palette[0]! },
      { x: 1660, y: 360, r: 95, color: palette[1]! },
      { x: 460, y: 690, r: 55, color: palette[2]! },
      { x: 1460, y: 680, r: 55, color: palette[3]! },
    ];

    positions.forEach((item, index) => {
      const shape = this.add.circle(item.x, item.y, item.r, item.color, 0.12);
      this.orbs.push({
        shape,
        baseY: item.y,
        speed: 0.9 + index * 0.25,
        amplitude: 16 + index * 4,
        phase: index * 1.4,
      });
    });
  }

  private cleanup(): void {
    if (this.unsubscribeSelect) {
      this.unsubscribeSelect();
      this.unsubscribeSelect = null;
    }
    if (this.unsubscribeOnline) {
      this.unsubscribeOnline();
      this.unsubscribeOnline = null;
    }
    if (this.unsubscribeStart) {
      this.unsubscribeStart();
      this.unsubscribeStart = null;
    }
    if (this.unsubscribeAudio) {
      this.unsubscribeAudio();
      this.unsubscribeAudio = null;
    }
    if (this.onKeyDown) {
      window.removeEventListener("keydown", this.onKeyDown);
      this.onKeyDown = null;
    }
  }
}

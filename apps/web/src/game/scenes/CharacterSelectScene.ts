import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from "@elemental-clash/shared";
import { useAppStore } from "../../app/store.js";
import { gameBridge } from "../bridge.js";
import { getArenaStage, type StageId } from "../rendering/stages.js";
import { attachCenteredDesignCamera, fitCoverBackdrop } from "../rendering/viewport.js";
import { getSharedAudio } from "../systems/AudioSystem.js";

export class CharacterSelectScene extends Phaser.Scene {
  private unsubscribeStart: (() => void) | null = null;
  private unsubscribeMenu: (() => void) | null = null;
  private unsubscribeAudio: (() => void) | null = null;
  private unsubscribeStage: (() => void) | null = null;

  private stageLayer: Phaser.GameObjects.Container | null = null;
  private renderedStageId: StageId | null = null;

  constructor() {
    super({ key: "CharacterSelectScene" });
  }

  create(): void {
    attachCenteredDesignCamera(this);
    const { audioMuted, audioVolume, selectedStage } = useAppStore.getState();
    const audio = getSharedAudio({ muted: audioMuted, volume: audioVolume });
    audio.startMusic("menu");

    this.stageLayer = this.add.container(0, 0).setDepth(0);
    this.renderSelectedStage(selectedStage, false);

    this.unsubscribeStage = useAppStore.subscribe((state) => {
      if (state.selectedStage !== this.renderedStageId) {
        audio.playUiSelect();
        this.renderSelectedStage(state.selectedStage, true);
      }
    });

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

  private renderSelectedStage(stageId: StageId, animate: boolean): void {
    if (!this.stageLayer) return;
    this.renderedStageId = stageId;
    this.stageLayer.removeAll(true);

    const stage = getArenaStage(stageId);

    if (this.textures.exists(stage.bgTextureKey)) {
      const bg = this.add.image(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2, stage.bgTextureKey);
      fitCoverBackdrop(this, bg, 1.04);
      this.stageLayer.add(bg);
    } else {
      const fallback = this.add.graphics();
      fallback.fillGradientStyle(0x070b14, 0x0b1224, 0x17142b, 0x0c1726, 1);
      fallback.fillRect(-1600, -1000, GAME_DESIGN_WIDTH + 3200, GAME_DESIGN_HEIGHT + 2000);
      this.stageLayer.add(fallback);
    }

    // Showcase each stage's signature Meshy 3D elemental shrine props along the arena flanks
    const propY = 825;
    if (this.textures.exists(stage.leftProp.textureKey)) {
      const leftGlow = this.add
        .circle(135, propY - 140, 120, stage.leftProp.outerGlowColor, 0.22)
        .setBlendMode(Phaser.BlendModes.ADD);
      const leftProp = this.add
        .image(135, propY, stage.leftProp.textureKey)
        .setOrigin(0.5, 0.96)
        .setScale(stage.leftProp.scale * 0.92);
      this.stageLayer.add([leftGlow, leftProp]);
    }

    if (this.textures.exists(stage.rightProp.textureKey)) {
      const rightGlow = this.add
        .circle(GAME_DESIGN_WIDTH - 135, propY - 140, 120, stage.rightProp.outerGlowColor, 0.22)
        .setBlendMode(Phaser.BlendModes.ADD);
      const rightProp = this.add
        .image(GAME_DESIGN_WIDTH - 135, propY, stage.rightProp.textureKey)
        .setOrigin(0.5, 0.96)
        .setScale(stage.rightProp.scale * 0.92);
      this.stageLayer.add([rightGlow, rightProp]);
    }

    // Very light edge-only vignette so the center arena scenery stays bright and unmistakable
    const vignette = this.add.graphics();
    vignette.fillGradientStyle(0x020617, 0x020617, 0x020617, 0x020617, 0.45, 0.45, 0, 0);
    vignette.fillRect(-1600, -1000, GAME_DESIGN_WIDTH + 3200, 1220);
    vignette.fillGradientStyle(0x020617, 0x020617, 0x020617, 0x020617, 0, 0, 0.65, 0.65);
    vignette.fillRect(-1600, GAME_DESIGN_HEIGHT - 280, GAME_DESIGN_WIDTH + 3200, 1280);
    this.stageLayer.add(vignette);

    if (animate) {
      this.stageLayer.setAlpha(0.45);
      this.tweens.add({
        targets: this.stageLayer,
        alpha: 1,
        duration: 220,
        ease: "Cubic.Out",
      });
    }
  }

  private cleanup(): void {
    if (this.unsubscribeStage) {
      this.unsubscribeStage();
      this.unsubscribeStage = null;
    }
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
    this.stageLayer = null;
    this.renderedStageId = null;
  }
}

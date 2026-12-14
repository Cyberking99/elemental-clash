import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH, type StageId } from "@elemental-clash/shared";
import { useAppStore } from "../../app/store.js";
import { onlineClient } from "../../net/onlineClient.js";
import { gameBridge } from "../bridge.js";
import { getArenaStage } from "../rendering/stages.js";
import { attachCenteredDesignCamera, fitCoverBackdrop } from "../rendering/viewport.js";
import { getSharedAudio } from "../systems/AudioSystem.js";

export class OnlineLobbyScene extends Phaser.Scene {
  private unsubscribeMenu: (() => void) | null = null;
  private unsubscribeMatchStart: (() => void) | null = null;
  private unsubscribeLobby: (() => void) | null = null;
  private unsubscribeAudio: (() => void) | null = null;

  private stageLayer: Phaser.GameObjects.Container | null = null;
  private renderedStageId: StageId | null = null;

  constructor() {
    super({ key: "OnlineLobbyScene" });
  }

  create(): void {
    attachCenteredDesignCamera(this);
    const { audioMuted, audioVolume, selectedStage } = useAppStore.getState();
    const audio = getSharedAudio({ muted: audioMuted, volume: audioVolume });
    audio.startMusic("menu");

    this.stageLayer = this.add.container(0, 0).setDepth(0);
    const snap = onlineClient.getSnapshot();
    this.renderStage(snap.roomCode ? snap.stageId : selectedStage);

    this.unsubscribeLobby = onlineClient.subscribeLobby((nextSnap) => {
      const store = useAppStore.getState();
      if (nextSnap.roomCode && store.selectedStage !== nextSnap.stageId) {
        store.setSelectedStage(nextSnap.stageId);
      }
      const targetStage = nextSnap.roomCode ? nextSnap.stageId : store.selectedStage;
      if (targetStage !== this.renderedStageId) {
        this.renderStage(targetStage);
      }
    });

    this.unsubscribeMatchStart = onlineClient.onMatchStart(({ stageId, world }) => {
      audio.playUiSelect();
      const store = useAppStore.getState();
      store.setGameMode("online");
      store.setSelectedStage(stageId);
      store.selectCharacter("p1", world.fighters[0].characterId);
      store.selectCharacter("p2", world.fighters[1].characterId);
      gameBridge.emit("start-online-match", undefined);
      this.scene.start("ArenaScene");
    });

    gameBridge.emit("scene-changed", { scene: "OnlineLobbyScene" });

    this.unsubscribeAudio = gameBridge.on("audio-settings-changed", (settings) => {
      audio.setSettings(settings);
    });

    this.unsubscribeMenu = gameBridge.on("return-to-menu", () => {
      onlineClient.disconnect();
      audio.playUiSelect();
      this.scene.start("MenuScene");
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());
  }

  private renderStage(stageId: StageId): void {
    if (!this.stageLayer) return;
    this.renderedStageId = stageId;
    this.stageLayer.removeAll(true);

    const stage = getArenaStage(stageId);
    if (this.textures.exists(stage.bgTextureKey)) {
      const bg = this.add.image(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2, stage.bgTextureKey);
      fitCoverBackdrop(this, bg, 1.04);
      this.stageLayer.add(bg);
    }

    // Showcase the stage's Meshy 3D elemental shrines on the arena flanks, matching Character Select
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

    // Edge-only vignette so the center arena scenery remains vivid and atmospheric
    const vignette = this.add.graphics();
    vignette.fillGradientStyle(0x020617, 0x020617, 0x020617, 0x020617, 0.5, 0.5, 0, 0);
    vignette.fillRect(-1600, -1000, GAME_DESIGN_WIDTH + 3200, 1240);
    vignette.fillGradientStyle(0x020617, 0x020617, 0x020617, 0x020617, 0, 0, 0.72, 0.72);
    vignette.fillRect(-1600, GAME_DESIGN_HEIGHT - 300, GAME_DESIGN_WIDTH + 3200, 1300);
    this.stageLayer.add(vignette);
  }

  private cleanup(): void {
    if (this.unsubscribeMenu) {
      this.unsubscribeMenu();
      this.unsubscribeMenu = null;
    }
    if (this.unsubscribeMatchStart) {
      this.unsubscribeMatchStart();
      this.unsubscribeMatchStart = null;
    }
    if (this.unsubscribeLobby) {
      this.unsubscribeLobby();
      this.unsubscribeLobby = null;
    }
    if (this.unsubscribeAudio) {
      this.unsubscribeAudio();
      this.unsubscribeAudio = null;
    }
    this.stageLayer = null;
    this.renderedStageId = null;
  }
}

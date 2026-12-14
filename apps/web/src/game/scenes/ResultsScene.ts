import Phaser from "phaser";
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH, type ElementType } from "@elemental-clash/shared";
import { useAppStore } from "../../app/store.js";
import { onlineClient } from "../../net/onlineClient.js";
import { gameBridge } from "../bridge.js";
import { getArenaStage } from "../rendering/stages.js";
import { attachCenteredDesignCamera, fitCoverBackdrop } from "../rendering/viewport.js";
import { getSharedAudio } from "../systems/AudioSystem.js";

const ELEMENT_GLOW: Record<ElementType, number> = {
  fire: 0xf97316,
  water: 0x38bdf8,
  earth: 0x84cc16,
  air: 0xe2e8f0,
};

export class ResultsScene extends Phaser.Scene {
  private unsubscribeStart: (() => void) | null = null;
  private unsubscribeOnlineStart: (() => void) | null = null;
  private unsubscribeOnlineLobby: (() => void) | null = null;
  private unsubscribeSelect: (() => void) | null = null;
  private unsubscribeMenu: (() => void) | null = null;
  private unsubscribeAudio: (() => void) | null = null;
  private onKeyDown: ((event: KeyboardEvent) => void) | null = null;

  constructor() {
    super({ key: "ResultsScene" });
  }

  create(): void {
    attachCenteredDesignCamera(this);
    const { matchSummary: summary, selectedStage, audioMuted, audioVolume } = useAppStore.getState();
    const audio = getSharedAudio({ muted: audioMuted, volume: audioVolume });
    audio.startMusic("victory");

    const stage = getArenaStage(selectedStage);
    const glow = summary ? ELEMENT_GLOW[summary.winnerElement] : 0xf59e0b;

    if (this.textures.exists(stage.bgTextureKey)) {
      const bg = this.add.image(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2, stage.bgTextureKey);
      fitCoverBackdrop(this, bg, 1.04);
      const scrim = this.add.graphics();
      scrim.fillGradientStyle(0x020617, 0x020617, 0x070b14, 0x020617, 0.45, 0.45, 0.55, 0.65);
      scrim.fillRect(-1600, -1000, GAME_DESIGN_WIDTH + 3200, GAME_DESIGN_HEIGHT + 2000);
    } else {
      const bg = this.add.graphics();
      bg.fillGradientStyle(0x070b14, 0x090f20, 0x111827, 0x090d1a, 1);
      bg.fillRect(-1600, -1000, GAME_DESIGN_WIDTH + 3200, GAME_DESIGN_HEIGHT + 2000);
    }

    const halo = this.add.graphics();
    halo.fillStyle(glow, 0.14);
    halo.fillCircle(GAME_DESIGN_WIDTH / 2, 460, 340);
    halo.lineStyle(2, glow, 0.35);
    halo.strokeCircle(GAME_DESIGN_WIDTH / 2, 460, 380);

    gameBridge.emit("scene-changed", { scene: "ResultsScene" });

    this.unsubscribeAudio = gameBridge.on("audio-settings-changed", (settings) => {
      audio.setSettings(settings);
    });

    this.unsubscribeStart = gameBridge.on("start-local-match", () => {
      audio.playUiSelect();
      this.scene.start("ArenaScene");
    });

    this.unsubscribeOnlineLobby = gameBridge.on("open-online-lobby", () => {
      audio.playUiSelect();
      this.scene.start("OnlineLobbyScene");
    });

    this.unsubscribeOnlineStart = onlineClient.onMatchStart(({ stageId, world }) => {
      audio.playUiSelect();
      const store = useAppStore.getState();
      store.setGameMode("online");
      store.setSelectedStage(stageId);
      store.selectCharacter("p1", world.fighters[0].characterId);
      store.selectCharacter("p2", world.fighters[1].characterId);
      gameBridge.emit("start-online-match", undefined);
      this.scene.start("ArenaScene");
    });

    this.unsubscribeSelect = gameBridge.on("open-character-select", () => {
      audio.playUiSelect();
      this.scene.start("CharacterSelectScene");
    });

    this.unsubscribeMenu = gameBridge.on("return-to-menu", () => {
      if (useAppStore.getState().gameMode === "online") {
        onlineClient.disconnect();
      }
      audio.playUiSelect();
      this.scene.start("MenuScene");
    });

    this.onKeyDown = (event: KeyboardEvent) => {
      const mode = useAppStore.getState().gameMode;
      if (event.code === "KeyR" || event.code === "Enter") {
        event.preventDefault();
        audio.playUiSelect();
        if (mode === "online") {
          onlineClient.requestRematch();
        } else {
          this.scene.start("ArenaScene");
        }
      } else if (event.code === "Escape") {
        event.preventDefault();
        audio.playUiSelect();
        if (mode === "online") {
          onlineClient.disconnect();
        }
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
    if (this.unsubscribeOnlineStart) {
      this.unsubscribeOnlineStart();
      this.unsubscribeOnlineStart = null;
    }
    if (this.unsubscribeOnlineLobby) {
      this.unsubscribeOnlineLobby();
      this.unsubscribeOnlineLobby = null;
    }
    if (this.unsubscribeSelect) {
      this.unsubscribeSelect();
      this.unsubscribeSelect = null;
    }
    if (this.unsubscribeMenu) {
      this.unsubscribeMenu();
      this.unsubscribeMenu = null;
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
